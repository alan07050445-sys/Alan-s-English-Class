/* t-data-split — 課程按週拆分（data-split.js ＋ LINE Worker 的讀法），純 Node、假的 Firestore */
import fs from 'fs';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const j = (v) => JSON.stringify(v);

// ── 假的 Firestore ─────────────────────────────────
const DEL = { op: 'del', isEqual(o) { return !!o && o.op === 'del'; } };
const FV = {
  delete: () => DEL,
  arrayUnion: (...v) => ({ op: 'union', v, isEqual: () => false }),
  arrayRemove: (...v) => ({ op: 'remove', v, isEqual: () => false }),
};
const store = new Map(), listeners = new Map(), writes = [], reads = [];
const copy = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
function merge(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (v && v.op === 'del') delete target[k];
    else if (v && v.op === 'union') target[k] = [...(target[k] || []), ...v.v.filter(x => !(target[k] || []).includes(x))];
    else if (v && v.op === 'remove') target[k] = (target[k] || []).filter(x => !v.v.includes(x));
    else if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) {
      if (!target[k] || typeof target[k] !== 'object' || Array.isArray(target[k])) target[k] = {};
      merge(target[k], v);
    } else target[k] = copy(v);
  }
  return target;
}
const snap = (id) => { const d = copy(store.get(id)); return { exists: d !== undefined, data: () => copy(d), metadata: { fromCache: false } }; };
const fire = (id) => (listeners.get(id) || []).forEach(f => f(snap(id)));
const apply = (op) => {
  writes.push(op.id);
  if (op.type === 'delete') store.delete(op.id);
  else if (op.type === 'update') store.set(op.id, { ...store.get(op.id), ...copy(op.data) });
  else if (op.merge) store.set(op.id, merge(copy(store.get(op.id)) || {}, op.data));
  else store.set(op.id, copy(op.data));
};
const doc = (id) => ({
  id,
  get: async () => { reads.push(id); return snap(id); },
  set: async (data, o) => { apply({ id, data, merge: !!(o && o.merge) }); fire(id); },
  update: async (data) => { apply({ id, type: 'update', data }); fire(id); },
  onSnapshot(a, b) {
    const next = typeof a === 'function' ? a : b;
    reads.push(id);
    if (!listeners.has(id)) listeners.set(id, new Set());
    listeners.get(id).add(next);
    queueMicrotask(() => { if (listeners.get(id).has(next)) next(snap(id)); });
    return () => listeners.get(id).delete(next);
  },
});
const db = {
  collection: () => ({ doc }),
  batch: () => {
    const ops = [];
    return {
      set: (r, data, o) => ops.push({ id: r.id, data, merge: !!(o && o.merge) }),
      delete: (r) => ops.push({ id: r.id, type: 'delete' }),
      commit: async () => { ops.forEach(apply); [...new Set(ops.map(o => o.id))].forEach(fire); },
    };
  },
};
const firestore = () => db;
firestore.FieldValue = FV;
const window = {};
new Function('window', 'firebase', fs.readFileSync(new URL('../data-split.js', import.meta.url), 'utf8'))(window, { firestore });
const tick = () => new Promise(r => setTimeout(r, 5));

const week = (n) => ({ id: n, label: n, items: { vocab: [{ id: n + '-u1', title: 'A' }] }, homework: { [n + '-u1']: { due: '2027-01-01' } } });
const WEEKS = { w1: week('w1'), w2: week('w2'), w3: week('w3') };
const SEEDDOC = { _version: 3, weeks: WEEKS, weekOrder: ['w1', 'w2', 'w3'], leaderboard: { x: [1] } };

console.log('舊格式：行為不變');
store.set('data_g4', copy(SEEDDOC));
const cd = window.courseDoc('data_g4');
let got = null, calls = 0;
const un = cd.onSnapshot(s => { got = s.data(); calls++; });
await tick();
ok(j(got.weeks) === j(WEEKS), '讀到整份舊文件');
await cd.set({ weeks: { w1: { label: 'W1!' } } }, { merge: true });
ok(store.get('data_g4').weeks.w1.label === 'W1!', '存檔寫回舊文件');
await cd.set({ weeks: { w1: { label: 'w1' } } }, { merge: true });

console.log('搬到新格式');
const before = copy(store.get('data_g4').weeks);
const r = await window.courseSplit.migrate('data_g4');
await tick();
ok(r.weeks === 3 && store.has('data_g4__w__w2'), '每週一份文件');
ok(store.get('data_g4__index').split === true && store.get('data_g4__index')._version === 3, '索引切換，帶著 _version');
ok(j(got.weeks) === j(before) && j(got.weekOrder) === j(['w1', 'w2', 'w3']) && got._version === 3, '開著的頁面自動換讀新格式，內容一樣');
ok(j(store.get('data_g4').weeks) === j(before), '舊文件原封不動');
ok((await window.courseSplit.check('data_g4')).oldDocChanged === false, 'check：舊文件沒被改過');
un(); reads.length = 0;                                   // 全部退訂後重新開一次（＝重新整理）
let un2 = cd.onSnapshot(s => { got = s.data(); }); await tick();
ok(reads.includes('data_g4__index') && !reads.includes('data_g4'), '拆週後不再讀舊的大文件');

console.log('新格式存檔');
writes.length = 0;
const next = copy(got.weeks); next.w2.label = '改過';
await cd.set({ weeks: next }, { merge: true });
await tick();
ok(j(writes) === j(['data_g4__w__w2']), '只寫改到的那一週：' + j(writes));
ok(got.weeks.w2.label === '改過', '畫面收到新內容');

const n2 = copy(got.weeks); n2.w2.homework = { 'w2-u1': DEL }; // 模擬 weeksWithDeletes 的欄位刪除
n2.w2.homework = { 'w2-u1': DEL };
await cd.set({ weeks: { w2: n2.w2 } }, { merge: true }); await tick();
ok(!('w2-u1' in got.weeks.w2.homework), '週內欄位刪除有效');
ok(Object.keys(got.weeks).length === 3, '這次沒帶到的週次不會被刪掉');

await cd.set({ weeks: { ...got.weeks, w4: week('w4') } }, { merge: true });
await cd.set({ weekOrder: ['w4', 'w1', 'w2', 'w3'] }, { merge: true }); await tick();
ok(got.weeks.w4 && got.weekOrder[0] === 'w4', '新增週次＋排序');

await cd.set({ weeks: { w1: DEL } }, { merge: true }); await tick();
ok(!got.weeks.w1 && !store.has('data_g4__w__w1') && !store.get('data_g4__index').weekIds.includes('w1'), '明確刪除才刪週次');

console.log('缺一週：不送出半套');
const keep = store.get('data_g4__w__w3'); store.delete('data_g4__w__w3');
const cd3got = []; un2();
const un3 = cd.onSnapshot(s => cd3got.push(s)); await tick();
ok(cd3got.length === 0, '缺週時不回呼');
let threw = false;
try { await cd.set({ weeks: { w2: week('w2') } }, { merge: true }); } catch (e) { threw = true; }
ok(threw, '缺週時不准存');
threw = false;
try { await cd.get(); } catch (e) { threw = true; }
ok(threw, 'get 也不回半套');
store.set('data_g4__w__w3', keep); fire('data_g4__w__w3'); await tick();
ok(cd3got.length === 1 && Object.keys(cd3got[0].data().weeks).length === 3, '到齊後才送出');
un3();

console.log('退回舊格式');
const now = (await cd.get()).data().weeks;
await window.courseSplit.rollback('data_g4');
ok(j(store.get('data_g4').weeks) === j(now), '切換後改的內容寫回舊文件（含刪掉的週）');
ok(store.get('data_g4').leaderboard.x[0] === 1, '排行榜沒被動到');
let back = null; const un4 = cd.onSnapshot(s => { back = s.data(); }); await tick();
ok(j(back.weeks) === j(now) && store.get('data_g4__index').split === false, '網站改回讀舊文件');
un4();

console.log('LINE 通知程式');
const src = fs.readFileSync(new URL('../line-notify-worker.js', import.meta.url), 'utf8');
const W = await import('data:text/javascript;base64,' + Buffer.from(src + '\nexport { fetchCourse as _fetchCourse };').toString('base64'));
const enc = (v) => (v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } }
  : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } }
  : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v });
const remote = new Map();
let requests = 0;
globalThis.fetch = async (url, opt) => {
  requests++;
  if (url.endsWith(':batchGet')) {
    const out = JSON.parse(opt.body).documents.map(name => {
      const id = name.split('/documents/class/')[1];
      return remote.has(id) ? { found: { name, fields: enc(remote.get(id)).mapValue.fields } } : { missing: name };
    });
    return { ok: true, json: async () => out };
  }
  const id = url.split('/documents/class/')[1];
  return { ok: remote.has(id), json: async () => ({ fields: enc(remote.get(id)).mapValue.fields }) };
};
remote.set('data_g4', { weeks: WEEKS, weekOrder: ['w1', 'w2', 'w3'] });
let c = await W._fetchCourse('p', 't', 'class/data_g4');
ok(j(c.weeks) === j(WEEKS), '舊格式照讀');
remote.set('data_g4__index', { split: true, weekIds: ['w1', 'w2'], weekOrder: ['w1', 'w2'] });
remote.set('data_g4__w__w1', { week: WEEKS.w1 }); remote.set('data_g4__w__w2', { week: WEEKS.w2 });
requests = 0;
c = await W._fetchCourse('p', 't', 'class/data_g4');
ok(j(c.weeks) === j({ w1: WEEKS.w1, w2: WEEKS.w2 }) && requests === 2, '新格式只用兩次請求');
remote.delete('data_g4__w__w2');
threw = false;
try { await W._fetchCourse('p', 't', 'class/data_g4'); } catch (e) { threw = true; }
ok(threw, '缺週時當作失敗');

console.log(bad ? `\n❌ ${bad} 項失敗` : '\n全部通過');
process.exit(bad ? 1 : 0);
