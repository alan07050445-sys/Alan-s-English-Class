/* v857 G4 期末 Word Study 總複習（第 3 張卡片）*/
import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire(import.meta.url), R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const WS = require('../exam-wordstudy-g4.js'), EG = require('../exam-grammar.js'); require('../exam-grammar-g6.js');
let p = 0, f = 0; const ok = (n, c, x) => { if (c) p++; else { f++; console.log('✗', n, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } };
const B = WS.banks(), all = B.flat(), by = (g) => all.filter(q => q.g === g);
ok('五關，順序照 Alan 說的', WS.STAGES.map(s => s.name).join('|') === 'Vowel Diphthongs (oi, oy, ou, ow)|Plurals|Irregular Plurals|Latin Roots|Greek Roots');
ok('題號不重複、四個選項不重複、正解在裡面', new Set(all.map(q => q.id)).size === all.length && all.every(q => q.opts.includes(q.ans) && new Set(q.opts).size === q.opts.length && (q.kind !== 'mc' || q.opts.length === 4)), all.filter(q => !q.opts.includes(q.ans) || new Set(q.opts).size !== q.opts.length || (q.kind === 'mc' && q.opts.length !== 4)).map(q => [q.id, q.opts]));
ok('每一題都有說明', all.every(q => q.why && !/undefined/.test(q.why + q.s + q.opts.join())));
ok('⭐ 複數全部自己打字，兩個方向都有', B[1].concat(B[2]).every(q => q.kind === 'type' && q.ok.includes(q.ans)) && by('sp').length === 20 && by('ps').length === 20);
const A = (s) => (all.find(q => q.id[1] !== '0' && /寫出複數/.test(q.ask) && q.s === `*${s}*`) || {}).ans;
ok('⭐ us→i、a→ae、不變', A('cactus') === 'cacti' && A('fungus') === 'fungi' && A('antenna') === 'antennae' && A('larva') === 'larvae' && ['salmon', 'fish', 'moose', 'bison', 'elk', 'deer', 'sheep', 'species'].every(w => A(w) === w));
ok('一般複數', A('donkey') === 'donkeys' && A('journey') === 'journeys' && A('city') === 'cities' && A('virus') === 'viruses' && A('lens') === 'lenses' && A('service') === 'services');
const sheet = 'service city sandwich galaxy donkey class journey virus activity fox family gas customer berry tax colony speech sky lens victory'.split(' '), irr = 'cactus tooth ox antenna shelf mouse half veto child echo life salmon goose foot fish fungus calf woman species loaf person wolf moose leaf bison man elk deer sheep nucleus larva'.split(' ');
const ws = (b) => [...new Set(b.map(q => q.w))].sort().join();
ok('⭐ 只考考卷上有的字（不多也不少）', ws(B[1]) === sheet.sort().join() && ws(B[2]) === irr.sort().join(), [ws(B[1]), ws(B[2])]);
const root = (n, r) => (B[n].find(q => q.g === 'rm' && q.s === `*${r}*`) || {}).ans;
ok('⭐ root 的意思照 Alan', root(3, 'aqua') === 'water' && root(3, 'terr') === 'land' && root(3, 'dict') === 'speak or words' && root(3, 'rupt') === 'break' && root(3, 'tract') === 'pull or draw' && root(4, 'bio') === 'life' && root(4, 'phon') === 'sound' && root(4, 'scope') === 'see' && root(4, 'graph') === 'write' && root(4, 'meter') === 'measure' && root(4, 'tele') === 'far');
ok('「see」不放 television、「far」不放 kilometer', by('rw').every(q => !(q.s === 'see' && q.opts.includes('television')) && !(q.s === 'far' && q.opts.includes('kilometer'))));
ok('唸 ow 的題目，選項只有一個唸 ow', by('dv').every(q => { const s = new Set(by('dv').filter(x => x.c === q.c).map(x => x.w)); return q.opts.filter(o => s.has(o)).length === 1; }));
for (let i = 0; i < 5; i++) for (let k = 0; k < 40; k++) { const t = WS.pick(i, {}); const w = t.map(q => q.w).filter(Boolean);
  if (t.length !== 20 || new Set(t.map(q => q.id)).size !== 20 || new Set(w).size !== w.length) { ok('每次 20 題、同一個字不出兩次', false, [i, t.length, w]); k = 99; } }
ok('每次 20 題（跑 200 次）', true);
ok('文法題庫沒有被影響', EG.pick(0, {}).length === 20 && EG.forGrade('g6').pick(0, {}).length === 20 && EG.forGrade('g4').label === '文法');
ok('不同年級的紀錄不會混', new Set([WS.keyOf(0), EG.keyOf(0), EG.forGrade('g6').keyOf(0)]).size === 3 && /_chal-gw1/.test(WS.keyOf(0)), WS.keyOf(0));
ok('G4 才有', WS.isOn('g4ws', undefined, new Date('2027-01-03T12:00:00')) !== undefined && !EG.forGrade('g3ws') && !EG.forGrade('g6ws'));
ok('⭐ 先只給老師看（Alan 說開放才改）；文法照樣開放', WS.OPEN === false && EG.OPEN === true && EG.forGrade('g6').OPEN === true && /!!WS && \(isTeacher \|\| WS\.OPEN\)/.test(R('components-quiz-mode.jsx')));
ok('三張卡、有載入、有離線快取', /Word Study 總複習/.test(R('components-quiz-mode.jsx')) && /exam-wordstudy-g4\.js\?v=/.test(R('index.html')) && /exam-wordstudy-g4\.js/.test(R('sw.js')));
console.log(`${p} passed, ${f} failed`); process.exit(f ? 1 : 0);
