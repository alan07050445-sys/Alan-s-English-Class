/* t-v748 — 申論批改（iPad 模擬實測）：存檔不被拒絕、草稿不掉、AI 不蓋掉老師的分數 */
import fs from 'fs';
const ROOT = new URL('..', import.meta.url);
const dash = fs.readFileSync(new URL('components-dashboard.jsx', ROOT), 'utf8');
const css = fs.readFileSync(new URL('styles-tune.css', ROOT), 'utf8');
const fnEnd = (s, a) => { const i = s.indexOf(a); const j = s.indexOf('\n}\n', i); return s.slice(i, j + 2); };
const mk = fnEnd(dash, 'function ExamMarking(');
const dense = new Function(fnEnd(dash, 'function mkDense') + '\nreturn mkDense;')();
const sig = new Function(fnEnd(dash, 'function mkSig') + '\nreturn mkSig;')();

let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } };

const sparse = []; sparse[2] = { explain: 3 };
const d = dense({ p1: sparse }).p1;
ok('⭐ 只改第 3 小題：前面的空洞補成 null（Firestore 不收 undefined）',
   d.length === 3 && 0 in d && 1 in d && d[0] === null && d[1] === null && d[2].explain === 3);
ok('⭐ 存檔真的走 mkDense', /saveExamMarks\(cur\.email, cur\.key, \{ byPart: mkDense\(mark\[sel\]\)/.test(mk));
const w = { p1: { qs: [{ a: 'one' }, { a: '', img: 'u1' }] } };
ok('作答一樣指紋一樣', sig(w) === sig(JSON.parse(JSON.stringify(w))));
ok('⭐ 孩子重寫或換圖，指紋就不同（舊草稿不套用）',
   sig(w) !== sig({ p1: { qs: [{ a: 'two' }, { a: '', img: 'u1' }] } })
   && sig(w) !== sig({ p1: { qs: [{ a: 'one' }, { a: '', img: 'u2' }] } }));
ok('⭐ 讀到存過的分數之後才帶分數進畫面', /if \(!ready \|\| mark\[sel\]\) return;/.test(mk) && /!ready \? <p/.test(mk));
ok('⭐ 草稿比存檔新才接著改', /draft\.sig === mkSig\(cur\.written\) && draft\.at > \(had\.at \|\| 0\)/.test(mk));
ok('草稿寫在本機，不是送給學生', !/saveExamMarks[\s\S]*saveExamMarks/.test(mk));
ok('清單與下方都講「還沒存檔」', (mk.match(/還沒存檔/g) || []).length >= 2);
ok('⭐ 整大題 AI：跳過畫圖題', /if \(qs\[k\]\.img\) \{ draw\.push/.test(mk));
ok('⭐ 整大題 AI：不蓋掉老師改過的', /_ai === false\) \{ kept\.push/.test(mk) && /onClick=\{\(\) => aiAll\(pk, max, w\)\}/.test(mk));
ok('打評語也算老師改過', /note: e\.target\.value, _ai: false/.test(mk));
ok('換學生時清掉上一位的訊息', /setSel\(k\); setMsg\(''\);/.test(mk));
ok('直式 iPad 名單是黏在上緣的橫滑一條', /\.mk-side \{ top: -16px; z-index: 6; flex-direction: row;/.test(css));

console.log(`\n${fail ? '❌' : '✅'} t-v748：${pass} 過 / ${fail} 失敗`);
process.exit(fail ? 1 : 0);
