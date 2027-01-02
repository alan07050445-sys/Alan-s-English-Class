/* v855：G6 期末文法總複習（Phrases & Clauses） */
import { createRequire } from 'module'; import fs from 'fs';
const rq = createRequire(import.meta.url), G = rq('../exam-grammar-g6.js'), EG = rq('../exam-grammar.js');
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + n); };
const B = G.banks(), all = B.flat(), bad = [];
all.forEach(q => { if (q.opts && (new Set(q.opts).size !== q.opts.length || !q.opts.includes(q.ans) || q.opts.length < 2)) bad.push('opts ' + q.id);
  if (!q.why || /undefined|null/.test(q.why + q.s + q.ans + q.ask)) bad.push('why ' + q.id);
  if (q.kind === 'tap') { const out = G.words(q.s.replace(/\*[^*]+\*/g, ' ')); if (out.filter(w => w === q.ans).length !== 1 || G.words(G.strip(q.s)).filter(w => w === q.ans).length !== 1) bad.push('tap ' + q.id); }
  if (q.s.includes('*') && (q.s.match(/\*/g).length !== 2)) bad.push('mark ' + q.id);
  if (['pp', 'af', 'f3', 'f4'].includes(q.g) && !q.opts.every(o => q.s.includes(o))) bad.push('not in s ' + q.id);
  if (['rp', 'cj'].includes(q.g) && q.s.split('___').length !== 2) bad.push('blank ' + q.id);
  const c = G.choicesOf(q); if (!c.includes(q.ans) || c.length < 2 || c.some(x => x.includes(' / '))) bad.push('choices ' + q.id); });
ok('⭐ 選項不重複、有正解、有解釋；點字題只有一個對的字、而且不在畫線的裡面', !bad.length); if (bad.length) console.log(bad);
ok('⭐ 題號不重複；Phrase 2 關、Clause 3 關，每關剛好 20 題', new Set(all.map(q => q.id)).size === all.length && G.STAGES.map(s => s.grp).join() === 'Phrase,Phrase,Clause,Clause,Clause' && G.STAGES.every(s => Object.values(s.want).reduce((a, b) => a + b) === 20));
const cj = B[3].filter(q => q.g === 'cj');
ok('⭐ 連接詞剛好是考卷上的 10 個，每個至少 2 題選字、1 題合併', Object.keys(G.CONJ).length === 10 && Object.keys(G.CONJ).every(c => cj.filter(q => q.c === c).length >= 2 && B[3].some(q => q.g === 'cb' && q.c === c)));
ok('⭐ while 後面是進行式；so that 和 in order that 不同題', cj.filter(q => q.c === 'while').every(q => /was \w+ing/.test(q.s)) && cj.every(q => !(q.opts.includes('so that') && q.opts.includes('in order that'))));
ok('⭐ 逗號：連接詞放第一個字要加，放中間不用', B[3].filter(q => q.g === 'cm').every(q => /^(Although|If|Because|While|Unless|Until|Before|Since) /.test(q.s) === q.at >= 0 && q.ans.includes(',') === q.at >= 0));
ok('⭐ 合併 adjective clause：給的字一定有用到；that 前面沒有逗號', B[2].filter(q => q.g === 'cw').every(q => new RegExp('\\b' + q.c + '\\b').test(q.ans) && !/, that/.test(q.ans)) && B[2].filter(q => q.g === 'cc' && /\bthat\b/.test(q.s)).every(q => q.ans === '不用加逗號'));
ok('⭐ compound-complex：原本兩句都留著', B[4].filter(q => q.g === 'ad').every(q => { const c = /, (so|or|but|yet|and) /; const p = q.s.split(c); return c.test(q.ans) && q.ans.includes(p[2]); }));
let good = true; G.STAGES.forEach((_, n) => { let m = {}; const seen = new Set();
  for (let i = 0; i < 8; i++) { const p = G.pick(n, m); if (p.length !== 20 || new Set(p.map(q => q.id)).size !== 20) good = false; p.forEach(q => seen.add(q.id));
    if (n === 3 && new Set(p.filter(q => q.g === 'cj').map(q => q.c)).size !== 10) good = false;
    if (n === 4 && ['compound', 'complex', 'compound-complex'].some(c => p.filter(q => q.c === c).length !== 3)) good = false;
    m = G.remember(m, p, []); }
  if (seen.size !== B[n].length) { good = false; console.log('沒出到', n, B[n].length - seen.size); } });
ok('⭐ 每次 20 題不重複；10 個連接詞、3 種句子每次都考；八輪內每題都出過', good);
ok('⭐ 重點：每條有螢光筆或表格，箭頭指到的字都有顏色；不寫「副詞」「複合句」「形容詞」', G.NOTES.length === 5 && G.NOTES.flat().every(n => n.rows || n.show.every(x => x.w.some(w => w[2]) && (x.arrows || []).every(([a, b]) => a !== b && x.w[a][2] && x.w[b][2]))) && !/副詞|複合句|形容詞|子句/.test(JSON.stringify([B, G.STAGES, G.NOTES])));
const T = (x) => Date.parse(x + '+08:00'), k = G.keyOf(0, T('2027-01-02T12:00:00'));
ok('⭐ 只有 G6、到 1/6；G4 沒被影響；G3 沒有', G.isOn('g6', T('2027-01-02T00:00:00')) && !G.isOn('g4', T('2027-01-02T00:00:00')) && !G.isOn('g6', T('2027-01-07T00:00:00')) && EG.forGrade('g4').STAGES.length === 3 && EG.forGrade('g6') === G && EG.forGrade('g3') === null);
ok('過一關換下一關；錯題本認得這種紀錄', /^g6-2026F-W18_chal-gf61-20270102$/.test(k) && G.nextStage({ [k]: { done: 20 } }) === 1);
const qm = R('components-quiz-mode.jsx'), ix = R('index.html');
ok('接線：順序對、離線有檔、不寫死三關、學生還看不到（OPEN=false）', ix.indexOf('exam-grammar.js?') < ix.indexOf('exam-grammar-g6.js?') && /\/exam-grammar-g6\.js/.test(R('sw.js')) && !/st < 2\b/.test(qm) && /<ExamGrammarPlayer grade=\{grade\}/.test(qm) && /const OPEN = false/.test(R('exam-sprint.js')));
console.log(`\n${all.length} 題（${B.map(b => b.length).join('/')}）\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
