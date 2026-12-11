/* t-ai-auth — AI 代理的身分檢查與網站端帶憑證（純 Node，不碰網路） */
import fs from 'fs';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const src = fs.readFileSync(new URL('../ai-proxy-worker.js', import.meta.url), 'utf8');
const W = await import('data:text/javascript;base64,' + Buffer.from(src + '\nexport { verifyIdToken };').toString('base64'));

const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const other = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const sec = Math.floor(Date.now() / 1000);
async function token(patch = {}, key = pair.privateKey) {
  const body = b64({ alg: 'RS256', kid: 'k1' }) + '.' + b64({ aud: 'alan-s-english-class', iss: 'https://securetoken.google.com/alan-s-english-class', sub: 'u1', iat: sec - 10, exp: sec + 600, ...patch });
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body));
  return body + '.' + Buffer.from(sig).toString('base64url');
}
const upstream = [];
globalThis.fetch = async (url) => {
  if (String(url).includes('jwk')) return new Response(JSON.stringify({ keys: [jwk] }));
  upstream.push(String(url));
  return new Response('{"content":[]}', { status: 200 });
};
const call = (env, headers = {}, body = { model: 'claude-haiku-4-5', max_tokens: 100 }) =>
  W.default.fetch(new Request('https://proxy.test/', { method: 'POST', headers, body: JSON.stringify(body) }), env);

console.log('登入憑證');
ok(await W.verifyIdToken(await token()) === 'u1', '正確的憑證通過');
ok(await W.verifyIdToken(await token({ exp: sec - 1 })) === null, '過期的不通過');
ok(await W.verifyIdToken(await token({ aud: 'someone-else' })) === null, '別的專案的不通過');
ok(await W.verifyIdToken(await token({}, other.privateKey)) === null, '偽造簽章的不通過');
ok(await W.verifyIdToken('abc') === null, '亂打的不通過');

console.log('代理');
const on = { REQUIRE_AUTH: '1', PROXY_KEY: 'pk-test' };
ok((await call(on)).status === 401 && upstream.length === 0, '沒登入 → 401，沒花到錢');
ok((await call(on, { authorization: 'Bearer ' + await token() })).status === 200, '登入的人可以用');
ok((await call(on, { 'x-proxy-key': 'pk-test' })).status === 200, 'LINE 程式用通行密碼可以用');
ok((await call(on, { 'x-proxy-key': 'wrong' })).status === 401, '密碼錯 → 401');
ok((await call({}, {})).status === 200, '還沒打開 REQUIRE_AUTH 時照舊放行');
ok((await call({}, {}, { model: 'gpt-9', max_tokens: 10 })).status === 400, '非 Claude 模型不接受');
ok((await call({}, {}, { model: 'claude-haiku-4-5', max_tokens: 999999 })).status === 400, '超大輸出不接受');
const pre = await W.default.fetch(new Request('https://proxy.test/', { method: 'OPTIONS' }), on);
ok(/authorization/.test(pre.headers.get('Access-Control-Allow-Headers')), '預檢允許 authorization 標頭');
let last = 200;
const tk = { authorization: 'Bearer ' + await token({ sub: 'u-fast' }) };
for (let i = 0; i < 95; i++) last = (await call(on, tk)).status;
ok(last === 429, '同一人狂打會被限速');

console.log('網站端');
const seen = [];
let failWithHeader = false;
const win = { fetch: async (u, init) => { seen.push({ u, h: (init && init.headers) || {} }); if (failWithHeader && init && init.headers && init.headers.authorization) throw new TypeError('cors'); return 'ok'; } };
let user = { getIdToken: async () => 'TKN' };
new Function('window', 'firebase', fs.readFileSync(new URL('../ai-auth.js', import.meta.url), 'utf8'))(win, { auth: () => ({ currentUser: user }) });
const PROXY = /AI_ENDPOINT = '([^']+)'/.exec(fs.readFileSync(new URL('../line-notify-worker.js', import.meta.url), 'utf8'))[1];
await win.fetch(PROXY, { method: 'POST', headers: { 'content-type': 'application/json' } });
ok(seen.at(-1).h.authorization === 'Bearer TKN' && seen.at(-1).h['content-type'] === 'application/json', '打代理會帶憑證，原本的標頭保留');
await win.fetch(PROXY + '/tts', { method: 'POST' });
ok(seen.at(-1).h.authorization === 'Bearer TKN', '朗讀也帶');
await win.fetch('https://example.com/x', {});
ok(!seen.at(-1).h.authorization, '別的網站絕不帶');
await win.fetch(PROXY + '.evil.test/x', {});
ok(!seen.at(-1).h.authorization, '長得像的網址也不帶');
failWithHeader = true; seen.length = 0;
ok(await win.fetch(PROXY, { headers: {} }) === 'ok' && seen.length === 2 && !seen[1].h.authorization, '代理還是舊版時自動退回原本送法');
user = null; failWithHeader = false;
await win.fetch(PROXY, { headers: {} });
ok(!seen.at(-1).h.authorization, '沒登入就不帶');

console.log(bad ? `\n❌ ${bad} 項失敗` : '\n全部通過');
process.exit(bad ? 1 : 0);
