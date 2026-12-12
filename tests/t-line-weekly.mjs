/* v795／Worker v10 📊 每週學習報告 */
import fs from 'fs';
const W = await import('../line-notify-worker.js');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) pass++; else { fail++; console.log('✗ ' + n); } };

const today = '2026-12-13';   // 週日
const T = (iso, h = 12) => Date.parse(iso + 'T00:00:00+08:00') + h * 3600e3;
const hw = (id, wkStart, wkEnd, extra) => ({ wid: 'g4-W', itemId: id, key: 'g4-W_' + id, title: id, type: 'quiz', cat: 'vocab', dueDate: wkEnd, wkStart, wkEnd, archived: false, dup: false, ...extra });
const hwList = [
  hw('a', '2026-12-07', '2026-12-13'), hw('b', '2026-12-07', '2026-12-13'), hw('c', '2026-12-07', '2026-12-13'),
  { ...hw('old', '2026-11-30', '2026-12-06'), wid: 'g4-V', key: 'g4-V_old' },
  hw('arch', '2026-12-07', '2026-12-13', { archived: true }),
];
const items = {
  'g4-W_a': { done: T('2026-12-08'), score: 100 },
  'g4-W_b': { done: T('2026-12-10'), score: 90 },
  'g4-W_chal-20261210-1': { done: T('2026-12-10'), score: 90 },
  'g4-W_chal-20261211-1': { done: null, score: 50, ts: T('2026-12-11') },
  'g4-W_chal-20261205-1': { done: T('2026-12-05'), score: 100 },   // 上週，不算
};
const attempts = [
  { at: T('2026-12-12'), skill: 'g_adverb', score: 3, total: 5 },
  { at: T('2026-12-12'), skill: 'g_adverb', score: 2, total: 5 },
  { at: T('2026-12-09'), skill: 'v_meaning', score: 5, total: 5 },
  { at: T('2026-12-01'), skill: 'v_spelling', score: 1, total: 5 },
];
const s = W.weeklyStats({ hwList, items, attempts, today });
ok('週一', s.mon === '2026-12-07');
ok('本週作業 2/3（封存的不算）', s.done === 2 && s.total === 3);
ok('練習天數：8、9、10、11、12 號 → 5 天', s.days === 5);
ok('挑戰題這週 2 輪、1 輪 80 分以上', s.chal === 2 && s.chalPass === 1);
ok('前幾週還沒完成 1 項', s.overdue === 1);
ok('最近要加強：副詞（50 分）最前面、拼寫（20 分）也算（14 天內的資料由呼叫端篩）', s.weak[0].name === '單字拼寫' && s.weak[1].name === '副詞' && s.weak[1].pct === 50);
const plain = W.weeklyPlain('Lucas', s);
ok('純文字版內容', /本週作業：完成 2 \/ 3/.test(plain) && /這週練習：5 天/.test(plain) && /挑戰題：2 輪/.test(plain) && /前幾週還沒完成：1 項/.test(plain) && /12\/7–12\/13/.test(plain));
const b = W.weeklyBubble('Lucas', s);
ok('Flex 卡片可以 JSON 化、有打開練習按鈕', JSON.stringify(b).includes('打開練習') && b.type === 'bubble');
ok('通知列摘要', W.weeklyAlt('Lucas', s).includes('本週作業 2/3'));
const s0 = W.weeklyStats({ hwList: [], items: {}, attempts: [], today });
ok('什麼都沒有 → total/days/overdue 都是 0（呼叫端會跳過、不吵家長）', !s0.total && !s0.days && !s0.overdue);
ok('沒挑戰就不顯示挑戰那行', !/挑戰/.test(W.weeklyPlain('x', { ...s, chal: 0 })));

// 週日晚上＋開關＋沒發過 才發
const kv = (init) => { const m = new Map(Object.entries(init || {})); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, m }; };
const sunEve = Date.parse('2026-12-13T19:00:00+08:00');
ok('不是週日 → 不發', (await W.weeklyMaybe({ LINKS: kv({ 'weekly-auto': 'on' }) }, Date.parse('2026-12-12T19:00:00+08:00'))).skipped === 'not_sunday');
ok('週日早上 → 不發', (await W.weeklyMaybe({ LINKS: kv({ 'weekly-auto': 'on' }) }, Date.parse('2026-12-13T09:00:00+08:00'))).skipped === 'not_evening');
ok('開關沒開（預設）→ 不發', (await W.weeklyMaybe({ LINKS: kv({}) }, sunEve)).skipped === 'auto_off');
ok('今天發過 → 不再發', (await W.weeklyMaybe({ LINKS: kv({ 'weekly-auto': 'on', 'weeklysent:2026-12-13': '1' }) }, sunEve)).skipped === 'already_sent');
const k2 = kv({ 'weekly-auto': 'on' });
const r = await W.weeklyMaybe({ LINKS: k2 }, sunEve);   // 沒有 FIREBASE_SA → weeklyReport 回錯誤，但「發過」已先記下
ok('開了、週日 19:00 → 會跑，而且先記「發過」', k2.m.get('weeklysent:2026-12-13') === '1' && r && r.errors);

const src = fs.readFileSync(new URL('../line-notify-worker.js', import.meta.url), 'utf8');
ok('每天的作業提醒仍然不自動發', !/scheduled\([^)]*\)\s*\{[\s\S]{0,400}runReminders/.test(src));
ok('路由 /weekly 與 /weekly-auto 都要管理密碼', /path === '\/weekly'\) \{\s*if \(!adminOk\)/.test(src) && /'\/weekly-auto'[\s\S]{0,140}if \(!adminOk\)/.test(src));
const dash = fs.readFileSync(new URL('../components-dashboard.jsx', import.meta.url), 'utf8');
ok('後台有每週報告區（預覽／開關）', /lineWeekly\(dry, p\)/.test(dash) && /lineWeeklyAuto\(/.test(dash));

console.log(`t-line-weekly: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
