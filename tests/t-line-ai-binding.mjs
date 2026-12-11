// LINE Worker 呼叫 AI 代理：有 Service binding 就走它，失敗原因要留得下來
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../line-notify-worker.js', import.meta.url), 'utf8');
const m = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
let bad = 0;
const ok = (c, name) => { console.log((c ? '✅ ' : '❌ ') + name); if (!c) bad++; };

const reply = () => new Response(JSON.stringify({ content: [{ type: 'text', text: '{"intent":"contact"}' }] }), { status: 200 });
let viaNet = 0, sent = null;
globalThis.fetch = async () => { viaNet++; return reply(); };

const bound = { PROXY_KEY: 'k', AI_PROXY: { fetch: async (u, o) => { sent = o; return reply(); } } };
const a = await m.aiUnderstand(bound, '最近跟不上', [], {});
ok(a && a.intent === 'contact' && viaNet === 0, '有 binding → 走 binding、不走網路');
ok(sent && sent.headers['x-proxy-key'] === 'k', 'binding 也帶通行密碼');

const b = await m.aiUnderstand({}, '最近跟不上', [], {});
ok(b && viaNet === 1, '沒有 binding → 照舊用網址');

const h = {};
const c = await m.aiUnderstand({ AI_PROXY: { fetch: async () => new Response('', { status: 401 }) } }, 'x', [], h);
ok(c === null && h.aiErr === 'AI 代理：HTTP 401', '失敗原因記在 hooks.aiErr');
process.exit(bad ? 1 : 0);
