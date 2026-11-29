/* t-v745 — 「一鍵出單字」加上「AI 造句批改」這一項 */
import fs from 'fs';
const ROOT = new URL('..', import.meta.url);
const ed = fs.readFileSync(new URL('components-editor.jsx', ROOT), 'utf8');

const fnEnd = (s, a) => { const i = s.indexOf(a); const j = s.indexOf('\n}\n', i); return s.slice(i, j + 2); };
const chunk = (list, per) => { const out = []; for (let i = 0; i < list.length; i += per) out.push(list.slice(i, i + per)); return out; };
const win = { QS_MAX_Q: 10, qsChunkEven: chunk, qsPartTitle: (t, i, n) => (n > 1 ? `${t}（${i + 1}/${n}）` : t) };
const build = new Function('window', fnEnd(ed, 'function qsBuildItems') + '\nreturn qsBuildItems;')(win);

let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } };

ok('清單裡有「AI 造句批改」', /\{ id: 'writing',\s+zh: 'AI 造句批改'/.test(ed));
ok('不用開 AI 出題也能勾', /writing: words\.length >= 1,/.test(ed));

const words = Array.from({ length: 12 }, (_, i) => ({ term: 'w' + i, zh: i ? '中' + i : '' }));
const made = build({ words, title: 'U', kinds: ['flashcard', 'writing'], ai: [{ term: 'w0', zh: 'AI中' }], maxQ: 10 });
const wr = made.filter(x => x.type === 'writing-practice');
ok('超過上限會切份', wr.length === 2 && wr[0].writingPrompts.length === 10 && wr[1].writingPrompts.length === 2);
ok('每個字剛好一題', wr.flatMap(x => x.writingPrompts.map(p => p.word)).join() === words.map(w => w.term).join());
ok('不綁單字卡（綁了會每個字造兩次）', wr.every(x => !x.linkedFlashcardId));
ok('同一組', wr.every(x => x.group === 'U'));
ok('老師沒貼中文時用 AI 補的', wr[0].writingPrompts[0].zh === 'AI中');
ok('題目 id 不重複', new Set(wr.flatMap(x => x.writingPrompts.map(p => p.id))).size === 12);
ok('沒勾就不建', !build({ words, title: 'U', kinds: ['flashcard'], ai: [] }).some(x => x.type === 'writing-practice'));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
