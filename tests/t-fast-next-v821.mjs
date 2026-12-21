/* t-fast-next-v821 — Alan 12/21：答對就跟學習模式一樣快換題；最後一題答對直接看成績，不用按「查看成績」 */
import fs from 'fs';
const qm = fs.readFileSync(new URL('../components-quiz-mode.jsx', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } };
ok('有解說也跟學習模式同速（1000 × 倍率）', /QM_AUTO_MS_EXPLAIN = _qmFast\(1000\)/.test(qm));
ok('聽寫／打字／選擇題：最後一題答對不再擋自動', !/if \(!isLast\) scheduleAuto/.test(qm));
ok('選擇題最後一題自動交卷（用剛算好的分數）', /scheduleAuto\(isLast \? \(\) => completeQuiz\(nextFirstRight, wrongList\) : goToNextQuestion/.test(qm));
ok('最後一題有提示「馬上看成績」', /kind === 'last'/.test(qm) && (qm.match(/isLast \? 'last'/g) || []).length >= 3);
ok('交卷前先收掉倒數（不會算兩次）', /const completeQuiz = \(fs = firstRight, finalWrongList = wrongList\) => \{\n    clearAuto\(\);/.test(qm));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
