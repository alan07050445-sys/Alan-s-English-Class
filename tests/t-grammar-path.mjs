/* v811 Grammar 闖關路線 */
import { createRequire } from 'module';
import fs from 'fs';
const G = createRequire(import.meta.url)('../grammar-path.js'), WR = createRequire(import.meta.url)('../word-roots.js');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) pass++; else { fail++; console.log('❌ ' + n); } };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const pack = { mcq: Array.from({ length: 8 }, (_, i) => ({ q: `I stayed home number ${i} ________ it rained.`, options: ['because', 'so', 'but', 'or'], answer: 0 })),
  fill: [{ prompt: 'We played ________ it was hot.', answer: 'although' }], rw: Array.from({ length: 5 }, (_, i) => ({ wrong: `Because it number ${i} rain, so I go.`, answer: `Because it number ${i} rained, I went.` })) };
const mk = (n, pre = 'x') => ({ points: [{ id: 'a', zh: 'because 的用法' }, { id: 'b', zh: 'although 的用法' }], qs: Array.from({ length: n }, (_, i) => i % 2
  ? { p: 'a', q: `The dog ${pre}${i} ran ________ it was scared.`, options: ['because', 'so', 'but', 'or'], answer: 0, why: '說原因' }
  : { p: 'b', q: 'Which sentence is correct?', options: [`Although it ${pre}${i} rained, we played.`, `Although it ${pre}${i} rained, but we played.`, `We ${pre}${i} play although rained it.`, `Although ${pre}${i} rained we play but.`], answer: 0, why: '不用 but' }) });
const t = G.parseTest('ok:\n' + JSON.stringify(mk(8)), [], false);
ok('讀得懂、標好重點', t.length === 8 && t[1].sk === 'because 的用法' && t[0].q === 'Which sentence is correct?');
const bad = (x) => G.parseTest(JSON.stringify({ points: [{ id: 'a', zh: '甲' }], qs: [{ p: 'a', q: 'I ___ a cat now.', options: ['has', 'have', 'having', 'haves'], answer: 1, ...x }] }), ['I have a dog today.'], false).length;
ok('正常的收', bad({}) === 1);
ok('⭐ 選項重複／只差大小寫／答案超出／沒標重點／兩個空格都丟掉', [{ options: ['has', 'have', 'have', 'x'] }, { options: ['Have', 'have', 'has', 'x'] }, { answer: 4 }, { p: 'z' }, { q: '___ I ___ a cat?' }].every(x => bad(x) === 0));
ok('⭐ 前面做過的句子不能再考', G.parseTest(JSON.stringify(mk(2)), ['The dog x1 ran ________ it was scared.'], false).length === 1);
ok('大小寫的課可以只差大小寫', G.parseTest(JSON.stringify({ points: [{ id: 'a', zh: '大寫' }], qs: [{ p: 'a', q: 'I live in ___.', options: ['Taipei', 'taipei', 'TaiPei', 'tAipei'], answer: 0 }] }), [], true).length === 1);
ok('逗號的課：選項可以只差逗號；空格題選項不能黏標點', bad({ q: 'Which sentence is correct?', options: ['When it rains, I stay home.', 'When it rains I stay home.', 'When, it rains I stay home.', 'When it, rains I stay home.'], answer: 0 }) === 1 && bad({ options: ['has', 'have', 'when,', 'x'] }) === 0);
const mode = { two: false };
let n = 0; const bodies = []; const ask = async (body, parse) => { n++; bodies.push(body); const u = body.messages[0].content, pr = /proofreading/.test(body.system);
  const cnt = (h) => { const m = u.match(new RegExp('PART ' + h + '\\n([\\s\\S]*?)(?=\\nPART |$)')); return m ? m[1].match(/^\d+\. /gm).length : 0; };
  const o = pr ? { m: Array.from({ length: cnt('M') }, (_, i) => (mode.two && i === 0 ? [0, 1] : [0])), f: Array.from({ length: cnt('F') }, () => ({ ok: true, same: ['though'], alt: true, zh: '雖然很熱，我們還是玩了。' })), r: Array.from({ length: cnt('R') }, (_, i) => i !== 1) } : mk(20, 'r' + n);
  const r = parse({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '```json\n' + JSON.stringify(o) + '\n```' }] }); if (!r) throw new Error('x'); return r; };
const m = await G.makeTest({ ask, topic: 'x', notes: 'y', grade: 'g4', pack });
ok('一輪就夠 → 只叫兩次 AI', m.test.length === 20 && m.fresh === 20 && n === 2);
ok('⭐ 出題關掉思考、校對開著', bodies[0].thinking.type === 'disabled' && !bodies[1].thinking && bodies[1].max_tokens >= 12000);
mode.two = true; const ck = await G.check({ ask, pack });
ok('⭐ 兩個答案都對的選擇題、沒有錯的改錯題丟掉', ck.checked && ck.mcq.length === 7 && ck.rw.length === 4 && ck.dropped === 2);
ok('⭐ 填空有別的字也通 → 加中文意思，同義字也收', /（雖然很熱，我們還是玩了。）$/.test(ck.fill[0].prompt) && ck.fill[0].accept.includes('though'));
ok('括號裡直接寫答案的拿掉、提示原形的留著', G.fixFill({ prompt: '________ it is cold, I run. (because)', answer: 'Because' }, { zh: '因為很冷，我跑步。', alt: false }).prompt === '________ it is cold, I run.（因為很冷，我跑步。）' && G.fixFill({ prompt: 'He ________ now. (run)', answer: 'is running' }, { zh: '他在跑。', alt: false }).prompt === 'He ________ now. (run)');
const f = await G.makeTest({ ask: async () => { throw new Error('壞了'); }, topic: 'x', notes: 'y', pack });
ok('⭐ AI 壞掉也有總測驗可考（用前面的題目補，剛好一個對的）', f.fresh === 0 && f.test.length === 10 && f.test.filter(x => /^Which/.test(x.q)).every(x => /rained, I went/.test(x.options[x.answer]) && x.options.filter(o => /rained, I went/.test(o)).length === 1));
mode.two = false; const fi = await G.finish({ ask, topic: 'x', notes: 'y', pack });
ok('一次做完：校對＋總測驗', fi.checked && fi.mcq.length === 8 && fi.test.length >= 14 && fi.testFresh === fi.test.length);
ok('校對斷線 → 題目照用，但記下沒校對', (await G.check({ ask: async () => { throw new Error('x'); }, pack })).checked === false);
const qmS = read('components-quiz-mode.jsx'), k = qmS.indexOf('function rwPunctMiss('), miss = new Function(qmS.slice(k, qmS.indexOf('\n}\n', k) + 2) + '; return rwPunctMiss;')();
const W = 'If it rains my dog stays inside.', A = 'If it rains, my dog stays inside.';
ok('⭐ 只差逗號的改錯：沒改不算對、改好才對（句點少打沒關係）', miss(W, A, W) && !miss(W, A, A) && !miss(W, A, 'If it rains , my dog stays inside'));
ok('只差大小寫也一樣；不是標點的錯不受影響', miss('i like it.', 'I like it.', 'i like it.') && !miss('He go home.', 'He goes home.', 'he goes home'));
/* 真的 gnBuildItems 接起來 */
const ed = read('components-editor.jsx'); const i = ed.indexOf('function gnBuildItems('), j = ed.indexOf('\n}\n', i);
globalThis.window = { GrammarPath: G, gnValidStep: (x) => x, qsChunkEven: (l, c) => { const k = Math.ceil(l.length / c), o = []; for (let a = 0; a < k; a++) o.push(l.slice(a * c, a * c + c)); return o; } };
const build = new Function(ed.slice(i, j + 2) + '; return gnBuildItems;')();
const pl = { title: 'Complex Sentences', topic: 'x', lesson: { steps: [{ kind: 'learn' }, { kind: 'pick' }] }, ...pack, write: [{ prompt: 'Write about rain.', must: 'because' }], tr: [], test: m.test, path: true, maxQ: 10 };
const its = build(pl), names = its.map(x => x.title.split(' · ')[1]).join();
ok('⭐ 固定順序：先學→選擇→填空→改錯→造句→總測驗', names === '先學一下,選擇題,填空題,改錯,造句,總測驗' && its.every((x, k) => x.order === k && x.todo));
ok('都要先學完教學、同一個單元', its.slice(1).every(x => x.requires === its[0].id) && its.every(x => x.group === 'Complex Sentences'));
const ts = its[5]; ok('總測驗：題庫抽 10 題、每題有編號和重點', ts.pick === 10 && ts.questions.length === 20 && new Set(ts.questions.map(q => q.id)).size === 20 && ts.questions.every(q => q.sk));
const mem = WR.remember({}, ts.questions.slice(0, 10), ts.questions.slice(0, 10).filter(q => /although/.test(q.sk)).map(q => q.id), 20);
const again = WR.draw(ts.questions, 10, mem);
ok('⭐ 沒過再考：弱的那一種超過一半、以沒考過的為主', mem.weak[0] === 'although 的用法' && again.filter(q => /although/.test(q.sk)).length >= 5 && again.filter(q => mem.seen.includes(q.id)).length <= 4);
ok('自己挑題型照舊（沒有總測驗、標題不變）', build({ ...pl, path: false }).every(x => !/總測驗|改錯/.test(x.title)));
ok('少一關就跳過，編號連續', build({ ...pl, rw: [], write: [] }).map(x => x.order).join() === '0,1,2,3');
ok('網頁和離線快取都有載入', /grammar-path\.js\?v=\d+/.test(read('index.html')) && /grammar-path\.js/.test(read('sw.js')));
ok('弱的重點直接顯示名稱', /SK_ZH\[k\] \|\| k/.test(read('components-quiz-mode.jsx')));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
