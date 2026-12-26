/* t-vocab-clear — v831 填空題每一格只能有一個合理答案；造句順序打散；聖誕詳解看得到字；封面 ×2。AI 用假的。 */
import fs from 'fs';
import { createRequire } from 'module';
const R = createRequire(import.meta.url), V = R('../vocab-clear.js');
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let bad = 0; const ok = (n, c) => { console.log((c ? '✅ ' : '❌ ') + n); if (!c) bad++; };
const reply = (o) => ({ content: [{ type: 'text', text: JSON.stringify(o) }] });
const W = ['stray (adj.)', 'waifs (n.)', 'frost (n.)'].map(term => ({ term }));
const base = () => [
  { term: 'stray (adj.)', sentence: 'The ___ dog was sad.', answer: 'stray', explain: 'a' },
  { term: 'waifs (n.)', sentence: 'The ___ had no home.', answer: 'waifs', explain: 'b' },
  { term: 'frost (n.)', sentence: 'White ___ covered the cold window.', answer: 'frost', explain: 'c' }];
/* 假 AI：solve(句子) → 說得通的字；write(i) → 新句子 */
const fake = (solve, write) => { const log = []; const ask = async (b, pick) => {
  const u = b.messages[0].content, s = b.system; log.push(s.slice(0, 9));
  if (s.startsWith('You check')) return pick(reply({ m: u.split('Items:\n')[1].split('\n').map(l => solve(l.replace(/^\d+\. /, ''))) }));
  return pick(reply(write(u))); }; ask.log = log; return ask; };

let ask = fake(s => /sad/.test(s) ? [0, 1] : /no owner/.test(s) ? [0] : /home/.test(s) ? [1] : [2], () => ({ r: [{ i: 0, sentence: 'The ___ dog had no owner, so we fed it.', answer: 'stray', explain: '新' }] }));
let out = await V.rows(Promise.resolve(base()), { words: W, grade: 'g6', ask });
ok('兩個字都通的句子會被重寫', /no owner/.test(out[0].sentence) && out[0].explain === '新' && !out[0].near);
ok('本來就清楚的不動', out[1].sentence === base()[1].sentence && out[2].sentence === base()[2].sentence);
ok('重寫後有再檢查一次', ask.log.filter(x => x === 'You check').length === 2);

ask = fake(s => /home|sad|no owner/.test(s) ? [0, 1] : [2], () => ({ r: [{ i: 0, sentence: 'The ___ dog had no owner.', answer: 'stray', explain: '' }] }));
out = await V.rows(Promise.resolve(base()), { words: W, ask });
ok('怎麼改都分不開 → 記下會搞混的字', out[0].near.join() === 'waifs (n.)' && out[1].near.join() === 'stray (adj.)');
ok('沒有比較好就不換句子', out[0].sentence === base()[0].sentence);
out = await V.rows(Promise.resolve(base()), { words: W, ask: async () => { throw new Error('busy'); } });
ok('AI 忙線：原本的題目照交，並標記沒檢查完', out.length === 3 && out._clear.failed && out[0].sentence === base()[0].sentence);
ok('空格和字黏在一起會分開', (await V.rows(Promise.resolve([{ term: 'x', sentence: 'The ___dog ran and ___s.' }]), { words: W })) [0].sentence === 'The ___ dog ran and ___s.');
ok('沒勾填空就不花 AI', (await V.rows(Promise.resolve(base()), { words: W, ask: false })).length === 3);
ok('洩漏答案、沒有空格、答案不是這個字 → 不收', !V.okRow({ sentence: 'A stray ___ ran.', answer: 'stray' }, 'stray (adj.)') && !V.okRow({ sentence: 'No blank.', answer: 'stray' }, 'stray') && !V.okRow({ sentence: 'A ___ ran.', answer: 'homeless' }, 'stray'));

const P = 'A [stray] dog slept. The [frost] was white.';
ask = fake(s => /slept|owner/.test(s) && !/owner/.test(s) ? [0, 1] : /owner/.test(s) ? [0] : [2], () => ({ passage: 'A [stray] dog with no owner slept. The [frost] was white.' }));
const twoAsk = async (b, pick) => { if (!b.system.startsWith('You check')) return ask(b, pick);
  const u = b.messages[0].content, own = /owner/.test(u); return pick(reply({ m: [own ? [0] : [0, 1], [2]] })); };
let st = await V.story({ title: 't', passage: P, fixes: [] }, { words: W, ask: twoAsk });
ok('短文：補線索、空格不變', /no owner/.test(st.passage) && V.marks(st.passage).length === 2 && !st.near.length && !st.unclear.length);
st = await V.story({ passage: P }, { words: W, ask: async (b, pick) => b.system.startsWith('You check') ? pick(reply({ m: [[0, 1], [2]] })) : pick(reply({ passage: 'A [stray] dog and a stray cat. The [frost].' })) });
ok('短文：答案寫在外面就不收，誘答拿掉 waifs', st.passage === P && st.near.join() === 'waifs (n.)');
ok('變化形找得到原形', V.ownerOf('soaring', ['frost', 'soar']) === 1 && V.ownerOf('zebra', ['frost', 'soar']) === -1);
ok('老師的要求放前面，600 字內', V.note('用萬聖節').startsWith('用萬聖節\n') && V.note('用萬聖節').length <= 600 && V.note('あ'.repeat(500)) === 'あ'.repeat(500));
let same = 0; for (let i = 0; i < 300; i++) if (V.mix([1, 2, 3, 4, 5]).join() === '1,2,3,4,5') same++;
ok('打散後一定跟原本順序不同、一個都不少', same === 0 && V.mix([1, 2, 3, 4, 5]).sort().join() === '1,2,3,4,5' && V.mix([1, 2]).join() === '2,1');

const q = rd('components-quiz-mode.jsx'), e = rd('components-editor.jsx'), a = rd('app.jsx'), x = rd('styles-holiday-xmas.css'), s = rd('components-shell.jsx');
ok('三個出題入口都有檢查', (e.match(/VC\.rows\(/g) || []).length === 2 && (e.match(/VC\.stories\(/g) || []).length === 2 && /VC\.rows\(/.test(a) && /VC\.stories\(/.test(a));
ok('選項避開會搞混的字', /q\.near/.test(q) && /\{ near \}/.test(e) && /story\.near/.test(e));
ok('造句：建立和播放都打散', /VocabClear\.mix\(words\)/.test(e) && /VocabClear\.mix\(list\)/.test(q));
ok('聖誕：詳解框還原深色字', /fest-xmas \.dm-review,[\s\S]{0,900}--ink: #15130E/.test(x));
ok('封面有 ×2，只在當天', /doubleOn\(\) && \(\s*<div className="xg-x2-banner"/.test(s));
ok('有載入、離線也有', /vocab-clear\.js\?v=/.test(rd('index.html')) && /vocab-clear\.js/.test(rd('sw.js')));
process.exit(bad ? 1 : 0);
