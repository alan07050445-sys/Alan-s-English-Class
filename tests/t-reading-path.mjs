/* v812 Reading 闖關路線 */
import { createRequire } from 'module';
import fs from 'fs';
const R = createRequire(import.meta.url)('../reading-path.js');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) pass++; else { fail++; console.log('❌ ' + n); } };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const P = 'Long ago, wolves lived on the island. The farmers were afraid of them. They made the wolves leave. Soon there were too many deer. The deer ate all the young trees. Without trees the river moved and the birds flew away. Then scientists brought twelve wolves back. The deer ran to the hills and the small trees grew again. Today the river is clear and the birds sing every morning.';
/* 切段 */
const para = (n, w) => Array.from({ length: n }, (_, i) => `Part ${i} ` + 'has many words here. '.repeat(w)).join('\n\n');
ok('有空行照空行、太短的合併、字都還在', (() => { const t = para(6, 5), s = R.split(t); return s.length < 6 && s.length >= 2 && s.join(' ').split(/\s+/).length === t.trim().split(/\s+/).length; })());
ok('一大段照句子切開', (() => { const s = R.split('The wolf ran over the big hill again. '.repeat(50)); return s.length >= 3 && s.every(x => /\.$/.test(x)); })());
ok('影片時間碼拿掉', !/\d:\d\d/.test(R.split('0:04 the wolves came back home\n0:09 and the deer ran\n1:12 to the hills').join(' ')));
ok('⭐ 詩的換行留著', /\n/.test(R.split('The wind is a wolf\nIt howls at the door\nThe rain is a drum\nIt taps on the floor')[0]));
ok('空的不會壞', R.split('').length === 0);
/* 技巧 */
const sum = { cards: [{ t: 'Wolves lived on the island.', z: 'begin', quote: 'wolves lived on the island' }, { t: 'Farmers were afraid.', z: 'begin', quote: 'The farmers were afraid of them' }, { t: 'There were too many deer.', z: 'middle', quote: 'there were too many deer' }, { t: 'The birds left.', z: 'middle', quote: 'the birds flew away' }, { t: 'Trees grew again.', z: 'end', quote: 'the small trees grew again' }, { t: 'They brought twelve wolves.', z: 'extra', quote: 'brought twelve wolves back' }, { t: 'Cats came.', z: 'end', quote: 'the cats came to the island' }] };
const b = R.parseSkill('x ' + JSON.stringify(sum), 'summarize', P, 's');
ok('⭐ 摘要：文章裡沒有的卡片丟掉', b && b.chips.length === 6 && !b.chips.some(c => /Cats/.test(c.text)));
ok('少了一格就不算', R.parseSkill(JSON.stringify({ cards: sum.cards.filter(c => c.z !== 'extra') }), 'summarize', P) === null);
const ev = { zones: ['The wolves helped nature.', 'People were scared.'], cards: [{ t: 'The farmers were afraid of them.', z: 1 }, { t: 'They made the wolves leave.', z: 1 }, { t: 'The deer ran to the hills and the small trees grew again.', z: 0 }, { t: 'Today the river is clear and the birds sing every morning.', z: 0 }, { t: 'Then scientists brought twelve wolves back.', z: 0 }, { t: 'Wolves are very good animals.', z: 0 }] };
const e = R.parseSkill(JSON.stringify(ev), 'text-evidence', P);
ok('⭐ 找證據：一定要是文章原句', e && e.chips.length === 5 && e.zones[0].label === 'The wolves helped nature.');
const rh = R.parseSkill(JSON.stringify({ zones: ['door', 'night'], cards: [{ t: 'floor', z: 0 }, { t: 'more', z: 0 }, { t: 'light', z: 1 }, { t: 'bright', z: 1 }, { t: 'door', z: 0 }, { t: 'moon', z: 1 }] }), 'poem-rhyme', 'door floor more night light bright');
ok('押韻：標題的字和詩裡沒有的字不收', rh && rh.chips.map(c => c.text).join() === 'floor,more,light,bright');
/* 總測驗 */
const Q = (i, x) => ({ k: ['main', 'detail', 'infer', 'word', 'why'][i % 5], q: i % 5 === 3 ? `What does "clear" mean in text part ${i}?` : `Question ${i} about wolves?`, options: ['a one', 'b two', 'c three', 'd four'], answer: i % 4, quote: 'the small trees grew again', exp: '看最後一段', ...x });
const t = (l, used) => R.parseTest(JSON.stringify({ qs: l }), P, used);
ok('讀得懂、能力有中文', t([Q(0), Q(3)]).map(x => x.sk).join() === '主旨大意,從上下文猜字');
ok('⭐ 引用不在文章裡、問文章沒有的字、選項重複、以上皆是、做過的都丟掉', t([Q(1, { quote: 'the moon fell down' }), Q(3, { q: 'What does "rocket" mean in this text?' }), Q(1, { options: ['a', 'a', 'b', 'c'] }), Q(1, { options: ['a', 'b', 'c', 'All of the above'] }), Q(2)], ['question 2 about wolves']).length === 0);
/* 整套 */
const log = []; const mode = { bad: '' };
const ask = async (body, parse) => { const s = body.system, u = body.messages[0].content; log.push(body); let o;
  if (mode.bad && s.includes(mode.bad)) throw new Error('壞了');
  if (/Choose the reading skills/.test(s)) o = { skills: ['summarize', 'sequence', 'story'] };
  else if (/Skill: Summarize/.test(s)) o = sum;
  else if (/check a reading activity/.test(s)) { const z = ['begin', 'begin', 'middle', 'middle', 'end', 'extra']; o = { c: z.map(k => [['begin', 'middle', 'end', 'extra'].indexOf(k)]) }; }
  else if (/final reading test/.test(s)) o = { qs: Array.from({ length: 20 }, (_, i) => Q(i)) };
  else { const ns = (u.split('Questions:')[1].match(/^\d+\. .*$/gm) || []).map(x => +x.match(/(\d+)(?: about|\?)/)[1]); o = { m: ns.map((v, i) => (i === 0 ? [0, 1] : [v % 4])) }; }
  const r = parse({ content: [{ type: 'thinking' }, { type: 'text', text: '```' + JSON.stringify(o) }] }); if (!r) throw new Error('x'); return r; };
const guided = async (a) => ({ bySeg: { 0: [{ id: 'a', kind: 'mc', q: 'Question 1 about wolves?', options: ['a', 'b', 'c', 'd'], answer: 0 }] }, final: [{ id: 'f', kind: 'short', q: 'Why?', keyPoints: 'trees' }], blocks: a.skills.map(k => ({ id: k, kind: k, zones: [], chips: [] })) });
const background = async () => ({ lead: 'x', steps: [{ kind: 'learn' }], outro: '' });
const a = { ask, model: 'm', segs: [P, 'The end of the story is here.'], title: 'Wolf Island', grade: 'g4', skills: [], guided, background };
const r = await R.make(a);
ok('沒選技巧 → AI 挑最多兩種', r.auto && r.kinds.join() === 'summarize,sequence' && r.blocks.map(x => x.kind).join() === 'summarize,sequence' && !r.errors.length);
ok('⭐ 總測驗：兩個答案都說得通的、跟分段重複的丟掉', r.test.length === 18 && !r.test.some(x => /Question [01] about/.test(x.q)));
const its = R.build({ title: 'Wolf Island', ...r });
ok('⭐ 固定順序', its.map(x => x.title.split(' · ')[1]).join() === '讀之前先知道,分段閱讀,寫摘要 Summarize,事件排序 Sequencing,總測驗' && its.every((x, i) => !i || x.order > its[i - 1].order));
ok('同一個單元、都要先學讀之前', its.every(x => x.group === 'Wolf Island' && x.todo) && its.slice(1).every(x => x.requires === its[0].id));
ok('分段：段落和題目對得上、最後自己寫', its[1].grSegments.length === 2 && its[1].grSegments[0].questions.length === 1 && its[1].grFinal[0].kind === 'short');
ok('總測驗抽 10 題、看得到文章', its[4].pick === 10 && its[4].passage.includes('twelve wolves') && its[4].questions.every(q => q.sk && q.id));
const own = await R.make({ ...a, skills: ['summarize'], oldQs: ['Question 3?'], background: null });
const sd = R.build({ title: 'W', ...own, lessonId: 'L1', side: true });
ok('照片課本：只補其他關、鎖原本的教學', sd.map(x => x.type).join() === 'reading-skill,quiz' && sd.every(x => x.requires === 'L1'));
mode.bad = 'Skill: Summarize'; const f = await R.make({ ...a, skills: ['summarize'] });
ok('⭐ 一樣失敗不拖垮其他的，而且會說是哪一樣', f.errors.join() === '寫摘要' && f.test.length > 10 && f.blocks.length === 0);
/* 真的 AI 試出來的兩件事（12/17） */
mode.bad = ''; let nth = 0; const thin = async (x) => { const g = await guided({ ...x, skills: x.skills || [] }); if (x.perMcq) return { ...g, final: [] }; nth++; return { final: [{ id: 'w' + nth, kind: 'short', question: nth < 3 ? 'Why did it end?' : 'What changed?', keyPoints: 'k' }] }; };
const w = await R.make({ ...a, skills: ['summarize'], guided: thin });
ok('⭐ 讀完自己寫被刮掉會補到 2 題、不重複', w.final.length === 2 && w.final[0].question !== w.final[1].question && !w.errors.length && w.bySeg[0].length === 1);
ok('補不到會說', (await R.make({ ...a, skills: ['summarize'], guided: async (x) => ({ ...(await guided({ ...x, skills: [] })), final: [] }) })).errors.includes('讀完自己寫的題目'));
ok('不叫學生數段落', t([Q(0, { q: 'What is the main idea of the fourth paragraph?' }), Q(0, { q: 'What is paragraph 2 about?' })]).length === 0);
/* 畫面 */
const qm = read('components-quiz-mode.jsx'), ed = read('components-editor.jsx'), app = read('app.jsx');
ok('播放器認得新技巧', /ReadingPath\.NEW\.forEach/.test(qm) && ['a', 'b', 'c', 'd'].every(x => read('dist/css/styles-quiz-mode.css').includes('.rs-tone-' + x)));
ok('⭐ 學生也會載到（不是只有老師）、離線也有', /<script src="reading-path\.js\?v=\d+"/.test(read('index.html')) && /reading-path\.js/.test(read('sw.js')));
ok('老師兩個入口＋小助手都有', /prebuilt: window\.ReadingPath\.build/.test(ed) && /side: true \}\)/.test(ed) && /RP\.build\(/.test(app) && /GrammarPath\.finish/.test(app));
ok('編輯器的檢查新舊分開', !/!window\.rcValidBlock\(/.test(ed));
ok('同一篇不會出兩份路線', /這一篇已經有總測驗了/.test(ed));
/* v816 畫出你看到的 */
const VP = 'The old house stood on a green hill. Three black cats sat on the roof. Mia felt sad and went home. At night a big yellow moon lit up the river. A small red boat floated under the bridge.';
const sc = (l) => R.parseDraw(JSON.stringify({ scenes: l }), VP, 's');
const S1 = { text: 'The old house stood on a green hill. Three black cats sat on the roof.', see: ['green hill', 'Three black cats', 'the roof'], zh: '畫出山上的老房子。' };
const S2 = { text: 'At night a big yellow moon lit up the river. A small red boat floated under the bridge.', see: ['big yellow moon', 'a purple dragon', 'small red boat', 'Small red boat'], zh: '畫出晚上的河。' };
const v = sc([S2, S1]);
ok('⭐ 畫面：照文章順序排', v && v.kind === 'visualize' && v.chips.map(c => c.text).join('|') === S1.text + '|' + S2.text);
ok('⭐ 要畫的東西一定要在那一段裡、不重複', v.chips[1].see.join() === 'big yellow moon,small red boat');
ok('⭐ 改過的原文、重複的段落丟掉，剩不到 2 段就不算', sc([S1, { ...S2, text: 'At night a huge yellow moon lit up the whole river.' }]) === null && sc([S1, { ...S1 }]) === null);
const PO = 'The wind is a wolf with a long gray tail,\nIt howls at my window and shakes the old rail.\nThe rain is a drummer in silver shoes,\nIt taps on the rooftop and sings me the news.';
const pv = R.parseDraw(JSON.stringify({ scenes: [{ text: 'The wind is a wolf with a long gray tail, It howls at my window', see: ['wolf', 'flying path'], zh: '' }, { text: 'The rain is a drummer in silver shoes, It taps on the rooftop', see: ['silver shoes'], zh: '' }] }), PO, 's');
ok('⭐ 詩的換行留著；AI 亂編的詞只丟詞、不丟整段', pv && pv.chips[0].text === 'The wind is a wolf with a long gray tail,\nIt howls at my window' && pv.chips[0].see.join() === 'wolf');
ok('老師清空一段會擋', R.validBlock(v) && !R.validBlock({ ...v, chips: [v.chips[0], { ...v.chips[1], text: '' }] }) && !R.validBlock({ ...v, chips: [] }));
let vs = ''; const mv = await R.makeSkill({ model: 'm', title: 'T', passage: VP, grade: 'g4', ask: async (body, parse) => { vs = body.system; return parse({ content: [{ type: 'text', text: JSON.stringify({ scenes: [S1, S2] }) }] }); } }, 'visualize', 'x');
ok('出題走自己的提示、不做卡片複查', mv.chips.length === 2 && /visualize/.test(vs));
const vb = R.build({ title: 'T', segs: [VP], bySeg: [[]], final: [], blocks: [mv], test: [], background: null }).find(x => x.type === 'reading-skill');
ok('做成路線裡的一關', /畫出你看到的/.test(vb.title) && vb.rsBlocks[0].kind === 'visualize' && vb.rsPassage);
ok('⭐ 交出去：不打分、不放進待批改的欄位、草稿傳成功才清', /score: null, total: scenes\.length, extra: teacher \? null : \{ draws/.test(read('components-quiz-mode.jsx')) && /setErr\('沒有傳成功，你的畫還在/.test(read('components-quiz-mode.jsx')));
ok('學生的樣式在學生那一份', read('dist/css/styles-quiz-mode.css').includes('.viz-read'));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
