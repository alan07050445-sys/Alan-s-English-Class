// alan-ai-proxy —— Cloudflare Worker
// 改這個檔案之後，要自己貼到 Cloudflare → Workers → alan-ai-proxy → 編輯 → Deploy
//
// 🔴 v483（2026-10-08）終於查出 403 的真正原因——**跟機房有關，不是跟時間有關**。
//   直接打代理 12 次，cf-ray 的機房代碼與結果 100% 對應：
//     NRT（東京）、TPE（台北）→ 400 ＋ 有 request_id ＝ 真的送到 Anthropic
//     HKG（香港）            → 403、沒有 request_id ＝ 根本沒出得去
//   Worker 在哪個機房執行，它對外的 fetch 就從那裡出去 →
//   **下面那段 Worker 內的重試對這個狀況完全沒用**（在香港重試幾次都還是從香港出去）。
//   台灣的流量本來就常被導到香港，所以老師與學生會常常踩到。
//   ⚠ 2026-10-08 開了 Cloudflare Smart Placement 也沒有改善（量過兩輪，被擋比例還是 1/3~1/2）。
//   → 真正的對策做在**網站那一端**（data.js 的 _AI_403_WAIT）：403 時把重試間隔愈拉愈長，
//     因為 anycast 的路由短時間內是穩定的——150ms 連打永遠落在同一個機房，
//     間隔 6 秒才會換（實測 HKG→HKG→TPE）。
//
// ⚠ v458b 我曾經猜「Worker 的 fetch 沒帶 user-agent，被當成機器人擋掉」——**那個猜測是錯的**。
//   下面補 UA 的程式留著（帶著沒壞處），但它不是解法。
//
// v458b：原本的說明（已證實為誤判，保留當紀錄）
//   實測：代理會間歇性回 403 {"error":{"type":"forbidden","message":"Request not allowed"}}
//   這個 body 是 api.anthropic.com 原樣轉回來的（本 Worker 沒有任何擋人的程式），
//   而且沒有 request_id ＝ 根本沒進到模型。

const UA = 'alans-english-class/1.0 (+https://alan07050445-sys.github.io/Alan-s-English-Class/)';

// 這些狀態代表「現在不讓你過」，不是「你寫錯了」——值得重試
const RETRYABLE = new Set([403, 408, 429, 500, 502, 503, 504, 529]);
const RETRY_WAIT = [250, 700, 1500];   // 毫秒；最多重試 3 次

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 🔒 誰可以用這個代理 ─────────────────────────────────────
// 以前任何人知道網址就能用，花的是 Alan 的錢。現在認兩種身分：
//   ① 網站上登入的人：帶 Firebase 登入憑證（Authorization: Bearer …）
//   ② LINE 通知程式：帶通行密碼 x-proxy-key（兩個 Worker 都設同一個 PROXY_KEY）
// Cloudflare 設定 → Variables：
//   REQUIRE_AUTH = 1   才會真的擋人（沒設＝照舊放行，方便分階段切換）
//   PROXY_KEY          LINE 程式用的通行密碼
// ⚠ 任何 Google 帳號登入後都算通過，所以 Anthropic／OpenAI 後台的花費上限仍然要設。
const PROJECT_ID = 'alan-s-english-class';
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const PER_MINUTE = 90;                 // 每人每分鐘上限（單一機房內的粗略煞車）
const MAX_TOKENS_CAP = 32000;
const MAX_BODY = 20 * 1024 * 1024;     // 考卷照片會很大
let jwks = { at: 0, keys: [] };
const hits = new Map();

const b64urlBytes = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

async function googleKey(kid) {
  const stale = Date.now() - jwks.at > 3600 * 1000;
  if (stale || !jwks.keys.some((k) => k.kid === kid)) {
    if (stale || Date.now() - jwks.at > 60 * 1000) {      // 亂塞 kid 不會讓我們狂抓
      const r = await fetch(JWKS_URL);
      if (r.ok) jwks = { at: Date.now(), keys: (await r.json()).keys || [] };
    }
  }
  return jwks.keys.find((k) => k.kid === kid) || null;
}

// 通過回傳使用者 id，否則回傳 null
async function verifyIdToken(token, now = Date.now()) {
  try {
    const [h, p, s] = String(token).split('.');
    const head = b64urlJson(h), claim = b64urlJson(p);
    const sec = Math.floor(now / 1000);
    if (head.alg !== 'RS256' || claim.aud !== PROJECT_ID) return null;
    if (claim.iss !== 'https://securetoken.google.com/' + PROJECT_ID) return null;
    if (!claim.sub || claim.exp <= sec || claim.iat > sec + 300) return null;
    const jwk = await googleKey(head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const good = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(s), new TextEncoder().encode(h + '.' + p));
    return good ? claim.sub : null;
  } catch (e) { return null; }
}

async function whoIs(request, env) {
  const key = request.headers.get('x-proxy-key');
  if (key && env.PROXY_KEY && key === String(env.PROXY_KEY).trim()) return 'server';
  const m = /^Bearer (.+)$/.exec(request.headers.get('authorization') || '');
  return m ? verifyIdToken(m[1]) : null;
}

function tooMany(who, now = Date.now()) {
  if (who === 'server') return false;
  const slot = Math.floor(now / 60000);
  const h = hits.get(who);
  if (!h || h.slot !== slot) {
    if (hits.size > 5000) hits.clear();
    hits.set(who, { slot, n: 1 });
    return false;
  }
  return ++h.n > PER_MINUTE;
}

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type, authorization',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST') return new Response('POST only', { status: 405, headers: cors });

    const url = new URL(request.url);
    const deny = (status, type, message) => new Response(JSON.stringify({ error: { type, message } }), {
      status, headers: { 'content-type': 'application/json', ...cors },
    });

    if (String(env.REQUIRE_AUTH || '') === '1') {
      const who = await whoIs(request, env);
      if (!who) return deny(401, 'login_required', '請先登入網站再使用');
      if (tooMany(who)) return deny(429, 'rate_limited', '用得太快了，等一分鐘再試');
    }
    if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return deny(413, 'too_large', '內容太大');

    // 朗讀：OpenAI 真人語音（gpt-4o-mini-tts）——自然、有抑揚頓挫、標點會停頓
    if (url.pathname === '/tts') {
      // 想換聲音就改這一行：coral(親切) / nova(清亮) / shimmer(柔) / alloy(中性) / fable(英腔) / sage / ash
      const VOICE = 'fable';
      const STYLE =
        'Read the text aloud like a warm, friendly elementary-school English teacher ' +
        'speaking to young learners. Use a clear, gentle, unhurried pace. Give the words ' +
        'natural, lively intonation — let your pitch rise and fall expressively, never flat ' +
        'and never robotic. Pause briefly at commas and stop fully at periods. ' +
        'Pronounce every word clearly and warmly.';

      const toB64 = async (out) => {
        if (typeof out === 'string') return out;
        if (out && typeof out.audio === 'string') return out.audio;
        let buf;
        if (out instanceof Response) buf = await out.arrayBuffer();
        else if (out instanceof ReadableStream) buf = await new Response(out).arrayBuffer();
        else if (out instanceof ArrayBuffer) buf = out;
        else if (out && out.buffer) buf = out.buffer;
        else throw new Error('unknown audio format');
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        }
        return btoa(bin);
      };

      try {
        const { text } = await request.json();
        const clean = String(text || '').slice(0, 4000);
        if (!clean.trim()) {
          return new Response(JSON.stringify({ error: 'no text' }), {
            status: 400, headers: { 'content-type': 'application/json', ...cors },
          });
        }
        const r = await fetch('https://api.openai.com/v1/audio/speech', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${String(env.OPENAI_API_KEY || '').replace(/\s+/g, '')}`,
            'content-type': 'application/json',
            'user-agent': UA,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini-tts',
            voice: VOICE,
            input: clean,
            instructions: STYLE,
            response_format: 'mp3',
          }),
        });
        if (!r.ok) {
          const detail = await r.text().catch(() => '');
          return new Response(JSON.stringify({ error: 'openai ' + r.status, detail: detail.slice(0, 300) }), {
            status: 502, headers: { 'content-type': 'application/json', ...cors },
          });
        }
        const audio = await toB64(r);
        return new Response(JSON.stringify({ audio }), {
          headers: { 'content-type': 'application/json', ...cors },
        });
      } catch (e) {
        return new Response(JSON.stringify({ error: String(e) }), {
          status: 500, headers: { 'content-type': 'application/json', ...cors },
        });
      }
    }

    // AI 出題／批改代理（Claude）
    const body = await request.text();
    // 只准 Claude 的模型、單次輸出有上限——避免被拿去做別的事
    let asked = null;
    try { asked = JSON.parse(body); } catch (e) {}
    if (!asked || !/^claude-/.test(String(asked.model || '')) || Number(asked.max_tokens) > MAX_TOKENS_CAP) {
      return deny(400, 'bad_request', '不接受的請求');
    }
    const headers = {
      'content-type': 'application/json',
      'accept': 'application/json',
      // 沒有 user-agent 的請求最容易被上游的邊緣防護當成機器人擋掉
      'user-agent': UA,
      'x-api-key': String(env.ANTHROPIC_API_KEY || '').trim(),
      'anthropic-version': '2023-06-01',
    };
    const beta = request.headers.get('anthropic-beta');
    if (beta) headers['anthropic-beta'] = beta;

    let res = null;
    let lastErr = '';
    let tries = 0;

    for (let attempt = 0; attempt <= RETRY_WAIT.length; attempt++) {
      tries = attempt + 1;
      try {
        res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body });
        if (!RETRYABLE.has(res.status)) break;   // 成功，或是我們自己寫錯（400/401）——不用重試
        lastErr = 'status ' + res.status;
      } catch (e) {
        res = null;
        lastErr = String(e);
      }
      if (attempt < RETRY_WAIT.length) await sleep(RETRY_WAIT[attempt]);
    }

    // 連線整個失敗（沒有回應可以轉）
    if (!res) {
      return new Response(JSON.stringify({
        error: { type: 'upstream_unreachable', message: lastErr, tries },
      }), { status: 502, headers: { 'content-type': 'application/json', ...cors } });
    }

    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: {
        'content-type': 'application/json',
        // 方便之後查：這次總共送了幾趟才拿到結果
        'x-proxy-tries': String(tries),
        ...cors,
      },
    });
  },
};
