/* v858 後台今日概況看得到期末總複習 */
import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire(import.meta.url), R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ES = require('../exam-sprint.js'), EG = require('../exam-grammar.js'); require('../exam-grammar-g6.js'); const WS = require('../exam-wordstudy-g4.js');
let p = 0, f = 0; const ok = (n, c, x) => { if (c) p++; else { f++; console.log('✗', n, JSON.stringify(x)); } };
const it = ES.SIDES[0].id, d1 = new Date(2027, 0, 2).getTime(), d2 = new Date(2027, 0, 3).getTime();
const items = { [ES.keyOf('g4', it, d1)]: { done: null, score: 60 }, [ES.keyOf('g4', it, d2)]: { done: d2, score: 90 }, [EG.keyOf(0, d1)]: { done: null, score: 55 } };
const s = ES.summary(items, 'g4', EG);
ok('單字：兩天取最高分、算過關', s[0].name === '單字' && s[0].did === 1 && s[0].total === 2 && s[0].parts[0].pct === 90, s[0]);
ok('文法：沒過也看得到分數', s[1].name === '文法' && s[1].did === 0 && s[1].total === 3 && s[1].parts[0].tried && s[1].parts[0].pct === 55, s[1]);
ok('Word Study 開放後才出現', (s.length === 3) === WS.OPEN, s.length);
ok('G6 文法五關、G3 只有單字、沒做過的不算', ES.summary({}, 'g6', EG)[1].total === 5 && ES.summary({}, 'g3', EG).length === 1 && !ES.summary(items, 'g6', EG)[0].parts.some(x => x.tried));
ok('G5 沒有總複習', ES.summary({}, 'g5', EG).length === 0);
ok('畫面有接上', /<TbExam students=\{students\} gradeOf=\{gradeOf\}\/>/.test(R('components-dashboard.jsx')));
ok('總複習卡片沒有「從這裡開始」', !/c === exNext \?/.test(R('components-quiz-mode.jsx')));
console.log(`${p} passed, ${f} failed`); process.exit(f ? 1 : 0);
