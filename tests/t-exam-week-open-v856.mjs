/* v856：期末總複習那一週就算沒放單元，學生也看得到；老師的「還沒有內容」橫條不出現；配對配完秒數馬上停 */
import { createRequire } from 'module'; import fs from 'fs';
const ES = createRequire(import.meta.url)('../exam-sprint.js'), R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + n); };
const T = (x) => Date.parse(x + '+08:00'), app = R('app.jsx');
const src = app.slice(app.indexOf('function visibleWeekOrder('), app.indexOf('function bestWeekIdx('));
const see = (at, teacher, weeks, order) => new Function('window', src + '; return visibleWeekOrder;')({ ExamSprint: { weekOpen: (id) => ES.weekOpen(id, T(at)) } })(teacher, order, weeks);
for (const [g, pre] of [['G3', ''], ['G4', 'g4-'], ['G6', 'g6-']]) {
  const o = [17, 18, 19, 20].map(n => pre + '2026F-W' + n), w = Object.fromEntries(o.map((id, i) => [id, { items: i ? {} : { v: [{}] } }]));
  ok(`⭐⭐ ${g}：W18 沒有單元也看得到；W19 到 1/4 才出現；W20 照舊藏著`, see('2027-01-02T12:00:00', false, w, o).join() === o.slice(0, 2).join() && see('2027-01-04T08:00:00', false, w, o).join() === o.slice(0, 3).join());
  ok(`${g}：考完（1/7）空的週又藏回去；老師一直看得到全部`, see('2027-01-07T00:00:00', false, w, o).join() === o[0] && see('2027-01-02T12:00:00', true, w, o).length === 4);
  ok(`${g}：封存的週不會因為這樣跑出來`, !see('2027-01-02T12:00:00', false, { ...w, [o[1]]: { archived: true, items: {} } }, o).includes(o[1]));
}
ok('別的年級不受影響', !ES.weekOpen('g5-2026F-W18', T('2027-01-02T12:00:00')) && !ES.weekOpen('g4-2026F-W17', T('2027-01-02T12:00:00')));
ok('⭐ 老師的黃色橫條：有總複習的那一週不算空的', /weekItems\(week\.id\)\.length === 0\s*&& !\(window\.ExamSprint && window\.ExamSprint\.letter\(week\.id\)\)/.test(R('components-shell.jsx')));
const fc = R('components-flashcard.jsx');
ok('⭐ 配對：全部配完 → 秒數停在成績', /\(stop \|\| t\)\.toFixed\(1\)/.test(fc) && /stop=\{matchTiles\.length > 0 && matchMatched\.size === matchTiles\.length \/ 2 \? matchElapsed : 0\}/.test(fc));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
