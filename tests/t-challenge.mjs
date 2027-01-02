/* v793 🚀 挑戰更難的＋本週作業編號 */
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const CC = require('../challenge.js');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; } else { fail++; console.log('✗ ' + n); } };

const good = { q: 'Tom was very ____ when he saw the big dog, so he ran away.', options: ['scared', 'scary', 'scare', 'scaring'], answer: 0, explain: '感覺用 -ed' };
ok('合格題目通過', !!CC.checkOne(good));
ok('選項不是 4 個 → 丟掉', !CC.checkOne({ ...good, options: ['a', 'b', 'c'] }));
ok('選項重複 → 丟掉', !CC.checkOne({ ...good, options: ['scared', 'Scared', 'scare', 'scaring'] }));
ok('答案索引超出 → 丟掉', !CC.checkOne({ ...good, answer: 4 }));
ok('答案寫在題目裡 → 丟掉', !CC.checkOne({ q: 'What does brave mean? brave', options: ['brave', 'calm', 'shy', 'tall'], answer: 0 }));
ok('以上皆是 → 丟掉', !CC.checkOne({ ...good, options: ['scared', 'scary', 'scare', 'All of the above'] }));
ok('parse 吃 ```json 包起來的', CC.parse('```json\n' + JSON.stringify({ questions: [good, good] }) + '\n```').length === 1);
ok('parse 壞 JSON → 空', CC.parse('nope').length === 0);
const qs = [good, { ...good, q: 'Which word fits: She is the ____ girl in our class.', options: ['tallest', 'taller', 'tall', 'most tall'], answer: 0 }];
ok('AI 自己解對的才留', CC.keepSolved(qs, CC.parseSolved('{"answers":[0,2]}', 2)).length === 1);
ok('解答數量對不上 → 全丟（寧可不出）', CC.keepSolved(qs, CC.parseSolved('{"answers":[0]}', 2)).length === 0);
const sh = CC.shuffle(good, 'seed');
ok('打亂後答案還是同一個字', sh.options[sh.answer] === 'scared' && sh.options.length === 4);
ok('同一個種子同一個順序', JSON.stringify(CC.shuffle(good, 'seed')) === JSON.stringify(sh));

/* v807 亂做／太難 */
const T = 'What does "floods" mean in this sentence? The river floods every spring. too much water a dry place a small boat a loud noise';
const run = (a) => a.map(([ms, ok]) => ({ ms, ok: !!ok, text: T }));
ok('秒按又大多錯 → 亂做', CC.judgeRun(run([[500, 0], [400, 0], [600, 1], [500, 0], [700, 0]]), 5) === 'rush');
ok('有花時間但大多錯 → 太難', CC.judgeRun(run([[9000, 0], [8000, 0], [7000, 1], [9000, 0], [8000, 1]]), 5) === 'hard');
ok('⭐ 答很快但都對 → 不可以說他亂做', CC.judgeRun(run([[500, 1], [400, 1], [600, 1], [500, 1], [700, 0]]), 5) === 'ok');
ok('60～79 分、有認真 → 不降級', CC.judgeRun(run([[9000, 1], [8000, 1], [7000, 1], [9000, 0], [8000, 0]]), 5) === 'ok');
ok('中途回來續做、量不到一半 → 不判斷', CC.judgeRun(run([[500, 0], [400, 0], [300, 0]]), 10) === 'ok');
ok('亂做難度不變、太難降一級、最低 -1', CC.nextLevel('rush', 2) === 2 && CC.nextLevel('hard', 2) === 1 && CC.nextLevel('hard', -1) === -1);
ok('簡單版提示詞不會說要更難', /EASIER/.test(CC.makePrompt({ grade: 'g4', level: -1, src: { words: [{ term: 'a' }], topics: [], samples: [] } }).system) && !/CHALLENGE|undefined/.test(CC.makePrompt({ grade: 'g4', level: 0, src: { words: [{ term: 'a' }], topics: [], samples: [] } }).system));

const ts = new Date(2026, 11, 12, 15).getTime();
const k1 = CC.keyOf('g4-2026F-W15', ts, 1);
ok('進度 key 格式', k1 === 'g4-2026F-W15_chal-20261212-1');
ok('今天的輪數', CC.roundsToday({ [k1]: {}, 'g4-2026F-W15_chal-20261211-1': {}, 'g4-2026F-W15_abc': {} }, 'g4-2026F-W15', ts) === 1);
ok('每天最多 3 輪', CC.MAX_PER_DAY === 3);
ok('複習的輪數跟挑戰分開算', CC.roundsToday({ 'W_chal-20261212-b1': {}, 'W_chal-20261212-1': {} }, 'W', ts, 'b') === 1 && CC.roundsToday({ 'W_chal-20261212-b1': {} }, 'W', ts) === 0);
const S = { words: [{ term: 'marsh' }], topics: [], samples: [], avoid: ['The turtle hid in the marsh.'] };
ok('做過的題目寫進提示詞、別的單字的不寫', (() => { const a = CC.avoidFor(S, ['Frogs live in a marsh near us.', 'The biology class is fun today.']); const u = CC.makePrompt({ grade: 'g4', level: 0, src: S, avoid: a }).user; return /ALREADY done/.test(u) && /turtle hid/.test(u) && /Frogs live/.test(u) && !/biology/.test(u); })());
ok('AI 還是出了一樣的 → 丟掉', CC.dropSeen([{ q: 'the turtle hid in the marsh' }, { q: 'A new one.' }], S.avoid).length === 1);
const C = (t, unit, ago) => ({ term: t, zh: '中', unit, ago });
const deck = ['a1','a2','a3','a4','a5','a6'].map(t => C(t, 'A', 1)).concat(['b1','b2','b3','b4','b5','b6'].map(t => C(t, 'B', 3)));
const pk = (o) => CC.pickReview({ cards: deck, now: ts, n: 8, ...o }).map(c => c.term);
ok('複習挑 8 個、兩個單元都有', pk({}).length === 8 && pk({}).filter(t => t[0] === 'a').length === 4);
ok('⭐ 常錯的字一定挑到', pk({ wrong: { a6: 3 } })[0] === 'a6');
ok('⭐ 剛複習過的不會馬上又出現', !pk({ seen: { b1: ts - 1000, b2: ts - 1000 } }).some(t => t === 'b1' || t === 'b2'));
ok('字不夠 8 個就有幾個給幾個、不重複', CC.pickReview({ cards: [C('x', 'A', 1), C('X', 'B', 2)], now: ts }).length === 1);

const week = { items: { vocab: [{ type: 'flashcard', cards: [{ term: 'brave', zh: '勇敢' }, { term: 'calm', zh: '冷靜' }, { term: 'Brave', zh: 'x' }] }],
  grammar: [{ type: 'fillblank', title: 'Adverbs of Frequency · 填空', questions: [{ sentence: 'I ___ eat breakfast.' }] }] } };
const src = CC.sourceOf(week);
ok('單字去重', src.words.length === 2);
ok('文法主題去掉題型尾巴', src.topics[0] === 'Adverbs of Frequency');
ok('有東西可出', CC.enough(src) && !CC.enough(CC.sourceOf({ items: {} })));
const pr = CC.makePrompt({ grade: 'g4', src });
ok('提示詞帶單字與主題', /brave/.test(pr.user) && /Adverbs of Frequency/.test(pr.user) && /exactly 1 correct/.test(pr.system));

const data = fs.readFileSync(new URL('../data.js', import.meta.url), 'utf8');
ok('星星規則：挑戰題 80 分 +3', /challenge: 'chal3'/.test(data) && /kind === 'chal3'\)\s*return \(pct != null && pct >= 80\) \? 3 : 0/.test(data));
const qm = fs.readFileSync(new URL('../components-quiz-mode.jsx', import.meta.url), 'utf8');
ok('老師預覽不存檔', /if \(!isTeacher\) saveQuizModeCompletion\(keyRef\.current/.test(qm));
ok('挑戰按鈕只在本週全部做完才出現', /const chalSubs = plan\.allDone && CC/.test(qm) && /\{plan\.allDone && \(<>[\s\S]{0,200}chalSubs\.length > 0 && <Tile ico="🚀"/.test(qm));
ok('開始過也算一輪（防一直叫 AI）', /chalStartedKey\(uid, now\)/.test(qm) && /chalUsedToday\(qmProg, weekId, user && user\.uid\)/.test(qm));
ok('換一組的不算新的一輪', CC.roundsToday({ 'W_chal-20261212-1': {}, 'W_chal-20261212-1-r1': {} }, 'W', new Date(2026, 11, 12, 15).getTime()) === 1);
ok('本週作業改名', /📌 本週作業/.test(qm) && !/📌 今天的任務/.test(qm));
ok('上下兩張用同一份順序', /function tpComputePlan/.test(qm) && /tpOrderTasks\(hwItems, categories\)/.test(qm));
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
ok('index.html 載入 challenge.js', /<script src="challenge\.js\?v=\d+">/.test(html));
ok('sw 預先快取 challenge.js', /asset\('\/challenge\.js' \+ q\)/.test(sw));

ok('只考英文、不考課文知識', /tests ENGLISH only/.test(pr.system) && /Never ask about facts/.test(pr.system));
ok('解題時「不只一個答案」回 -1 → 丟掉', /answer -1/.test(CC.solvePrompt(qs).system) && CC.keepSolved(qs, [-1, 0]).length === 1);
{
  const ex = { type: 'flashcard', title: '中師額外單字', cards: ['detect', 'locate', 'rotten', 'keratin'].map(t => ({ term: t, zh: '字' })) }, mn = { type: 'flashcard', title: 'Echidna & Platypus', cards: ['unique', 'mammal', 'rare', 'burrow'].map(t => ({ term: t, zh: '字' })) };
  const go = (items, skipExtra) => CC.subjectSources({ weeks: { a: { items: { ltvocab: items } } }, weekIds: ['a'], cats: [{ id: 'ltvocab', title: 'x' }], skipExtra }), ws = (r) => r[0].src.words.map(w => w.term).join();
  ok('⭐ v859 系統挑字跳過「額外單字」（locate）', ws(go([ex, mn], true)) === 'unique,mammal,rare,burrow' && go([ex], true).length === 0);
  ok('自己點進額外單字那一組，一樣可以練', ws(go([ex])) === 'detect,locate,rotten,keratin');
  ok('「複習前幾週的單字」也跳過', /n < now - 8 \|\| window\.ChallengeCore\.isExtra\(u\.it\)/.test(qm) && /subjectSources\(\{ skipExtra: true, weeks, weekIds: chalWeeks/.test(qm) && CC.isExtra({ title: 'Prince Francis - 額外單字・填空' }) && !CC.isExtra(mn));
}
console.log(`t-challenge: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
