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

const ts = new Date(2026, 11, 12, 15).getTime();
const k1 = CC.keyOf('g4-2026F-W15', ts, 1);
ok('進度 key 格式', k1 === 'g4-2026F-W15_chal-20261212-1');
ok('今天的輪數', CC.roundsToday({ [k1]: {}, 'g4-2026F-W15_chal-20261211-1': {}, 'g4-2026F-W15_abc': {} }, 'g4-2026F-W15', ts) === 1);
ok('每天最多 2 輪', CC.MAX_PER_DAY === 2);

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
ok('開始過也算一輪（防一直叫 AI）', /chalStartedKey\(user && user\.uid, now\)/.test(qm));
ok('本週作業改名', /📌 本週作業/.test(qm) && !/📌 今天的任務/.test(qm));
ok('上下兩張用同一份順序', /function tpComputePlan/.test(qm) && /tpOrderTasks\(hwItems, categories\)/.test(qm));
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
ok('index.html 載入 challenge.js', /<script src="challenge\.js\?v=\d+">/.test(html));
ok('sw 預先快取 challenge.js', /asset\('\/challenge\.js' \+ q\)/.test(sw));

ok('只考英文、不考課文知識', /tests ENGLISH only/.test(pr.system) && /Never ask about facts/.test(pr.system));
ok('解題時「不只一個答案」回 -1 → 丟掉', /answer -1/.test(CC.solvePrompt(qs).system) && CC.keepSolved(qs, [-1, 0]).length === 1);
console.log(`t-challenge: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
