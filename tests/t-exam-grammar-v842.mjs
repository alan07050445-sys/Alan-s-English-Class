/* v842：G4 期末文法總複習——題庫、選題、批改、接線 */
import { createRequire } from 'module'; import fs from 'fs';
const G = createRequire(import.meta.url)('../exam-grammar.js');
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const B = G.banks(), all = B.flat(), bad = [];
all.forEach(q => { if (q.opts && (new Set(q.opts).size !== q.opts.length || !q.opts.includes(q.ans))) bad.push(q.id);
  if (!q.why || /undefined|null/.test(q.why + q.s + q.ans)) bad.push('why ' + q.id);
  if (q.kind === 'tap' && G.words(G.strip(q.s)).filter(w => w === q.ans).length !== 1) bad.push('tap ' + q.id);
  if (q.g === 'mo' && (q.s.match(/\*/g) || []).length !== 2) bad.push('mo ' + q.id);
  if (['cj', 'fo'].some(p => q.id.startsWith(p)) && q.s.split('___').length !== 2) bad.push('blank ' + q.id);
  const c = G.choicesOf(q); if (!c.includes(q.ans) || c.some(x => x.includes(' / '))) bad.push('choices ' + q.id); });
ok('⭐ 每題選項不重複、有正解、有解釋、點字題只有一個對的字', !bad.length); if (bad.length) console.log(bad);
ok('⭐ 連接詞只有老師要考的 7 個，每個至少 3 題選字、2 題合併', Object.keys(G.CONJ).sort().join() === 'after,before,if,unless,until,when,while' && Object.keys(G.CONJ).every(c => B[0].filter(q => q.g === 'cj' && q.c === c).length >= 3 && B[0].filter(q => q.g === 'cb' && q.c === c).length >= 2));
const wh = B[0].filter(q => /\bwhile\b/i.test(q.ans + ' ' + q.s) || q.c === 'while').map(q => q.g === 'cj' ? q.s.replace('___', q.ans) : q.kind === 'mc' && q.g === 'cb' ? q.ans : q.s).concat(G.NOTES[0][1].show.find(r => r.head === 'while').w.map(x => x[0]).join(' '));
ok('⭐ v843 when、while 中文一樣；while 後面都是進行式；兩個不會同時當選項', G.CONJ.when === G.CONJ.while && G.NOTES[0][1].show.filter(r => /^wh/.test(r.head)).every(r => r.zh === '當…的時候') && wh.length >= 8 && wh.every(s => /\bwhile\b [^,.]*\b(is|was|are|were) \w+ing\b/i.test(s)) && B[0].filter(q => q.g === 'cj').every(q => !['when', 'while'].every(w => q.opts.map(o => o.toLowerCase()).includes(w))));
const cm = B[0].filter(q => q.g === 'cm');
ok('⭐ v846 學生看得到的字都寫 adverb、complex sentence，不寫「副詞」「複合句」', !/副詞|複合句/.test(JSON.stringify([B, G.STAGES, G.NOTES])));
ok('⭐ 逗號：連接詞放第一個字要加，放中間不用', cm.every(q => /^(When|Before|After|While|Until|If|Unless) /.test(q.s) === (q.at >= 0) && q.ans.includes(',') === (q.at >= 0)) && cm.filter(q => q.at >= 0).length >= 10);
const irr = ['hard', 'fast', 'straight', 'early', 'wide', 'late', 'near', 'far', 'high'];
{ const n = G.NOTES[1], sh = n[0].show; ok('⭐ v846 副詞重點照 Alan 的順序：描述動詞（箭頭指對字）→ 三大類 → 形容詞、副詞長一樣的字；沒有「-ly 但不是副詞」', sh.length === 2 && sh.map(x => x.arrows[0].map(i => x.w[i][0]).join('>')).join() === 'beautifully.>sings,beautiful.>She' && n[1].show.map(r => r.head).join() === 'How,Where,When,When' && n[3].show[1].say.endsWith('：' + irr.join(', ')) && B[1].filter(q => q.g === 'is').every(q => q.opts.join() === 'adv.,adj.' && (q.ans === 'adj.') === /描述名詞/.test(q.why))); }
ok('⭐ 9 個不加 -ly 的字，比較級、最高級都有', irr.every(w => { const x = B[2].filter(q => q.g === 'er' && q.c === w); return x.length === 2 && x.some(q => / than$/.test(q.ans)) && x.some(q => /^the /.test(q.ans)); }));
let good = true; for (let n = 0; n < 3; n++) { let m = {}; const seen = new Set();
  for (let i = 0; i < 6; i++) { const p = G.pick(n, m); if (p.length !== 20 || new Set(p.map(q => q.id)).size !== 20) good = false; p.forEach(q => seen.add(q.id));
    if (n === 0 && (new Set(p.filter(q => q.g === 'cj').map(q => q.c)).size !== 7 || p.filter(q => q.g === 'cm' && q.at >= 0).length < 2)) good = false;
    if (n === 2 && new Set(p.filter(q => q.g === 'er').map(q => q.c)).size !== 9) good = false; m = G.remember(m, p, []); }
  if (seen.size !== B[n].length) { good = false; console.log('沒出到', n, B[n].filter(q => !seen.has(q.id)).map(q => q.id)); } }
ok('⭐ 每次 20 題不重複；7 個連接詞、9 個不規則字、逗號每次都考到；六輪內每題都出過', good);
const w0 = G.pick(0, {}), m0 = G.remember({}, w0, [w0[0].id]);
ok('錯過的下次一定再出現', G.pick(0, m0).some(q => q.id === w0[0].id));
{ const n = G.NOTES[1], has = (t, w) => new RegExp('\\b' + w + '\\b').test(t), when = n[1].show[2].say + ', ' + n[1].show[3].say, deg = n[2].show[0].say, nine = n[3].show[1].say.split('：')[1];
  ok('⭐ v846 重點和題目不矛盾：考到的時間副詞、程度副詞，重點裡都有教', B[1].filter(q => q.g === 'so' && q.ans === 'When').every(q => has(when, q.s.match(/\*(.+)\*/)[1])) && ['very', 'extremely'].every(w => has(deg, w)) && !B[1].some(q => /\b(really|too|rarely)\b/.test(q.s)) && ['always', 'usually', 'often', 'sometimes', 'never'].every(w => B[1].some(q => q.g === 'so' && q.s.includes('*' + w + '*')))
    && B[1].filter(q => q.g === 'mo').every(q => { const w = q.s.match(/\*(.+)\*/)[1]; return has(deg, w) || /ly$/.test(w) || has(when, w) || w === 'away'; }) && /主要描述動詞/.test(n[0].t) && nine.split(', ').length === 9); }
ok('⭐ v846 三關每一條重點都有螢光筆；箭頭指到的字都存在而且有標顏色', G.NOTES.flat().every(n => n.show && n.show.length && n.show.every(x => x.w.some(q => q[2]) && x.w.every(q => !q[2] || 'abc'.includes(q[2])) && (x.arrows || []).every(([f, t]) => f !== t && x.w[f] && x.w[f][2] && x.w[t] && x.w[t][2]))) && G.NOTES.every(st => st.flatMap(n => n.show).filter(x => x.arrows).length >= 6));
const f = B[2].find(q => q.ans === 'farther than'), h = B[2].find(q => q.ans === 'the highest');
ok('⭐ 打字：大小寫、空白、句點不計較；further 也對；少 than／the 會提醒', G.right(f, ' Farther  Than. ') && G.right(f, 'further than') && !G.right(f, 'farther') && /than/.test(G.hint(f, 'farther')) && /the/.test(G.hint(h, 'highest')) && !G.right(h, 'the most high'));
const T = (x) => Date.parse(x + '+08:00'), k = G.keyOf(0, T('2027-01-02T12:00:00'));
ok('⭐ 只有 G4、12/30～1/6；過了一關換下一關（隔天不用重來）', G.isOn('g4', T('2026-12-30T00:00:00')) && !G.isOn('g4', T('2027-01-07T00:00:00')) && !G.isOn('g3', T('2027-01-01T00:00:00')) && G.nextStage({}) === 0 && G.nextStage({ [k]: { done: 0 } }) === 0 && G.nextStage({ [k]: { done: 20 } }) === 1);
const qm = R('components-quiz-mode.jsx');
ok('接線：大廳有入口、離線快取有檔、老師不存紀錄', /<window\.GuideFlow grade=/.test(R('app.jsx')) && /<ExamGrammarPlayer /.test(qm) && /exam-grammar\.js\?v=/.test(R('index.html')) && /\/exam-grammar\.js/.test(R('sw.js')) && /if \(!isTeacher\) \{\n\s*egStore\(sk \+ 'run'/.test(qm));
ok('⭐ v843 老師考到一半也能直接換關，學生不行', /onClick=\{\(\) => go\(i\)\} disabled=\{phase === 'quiz' && !isTeacher\}/.test(qm));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
