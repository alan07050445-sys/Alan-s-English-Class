/* v800 🏫 這週學校在上什麼：學校進度 → 網站練習的對應（跑編譯後的真程式） */
import fs from 'fs';
const dist = fs.readFileSync(new URL('../dist/components-quiz-mode.js', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../app.jsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles-tune.css', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) pass++; else { fail++; console.log('✗ ' + n); } };
const a = dist.indexOf('var _swkStrip'), b = dist.indexOf('function SchoolWeekCard(');
ok('編譯後找得到 swkRows', a > 0 && b > a);
const window = { pacingClean: (s) => String(s || '').replace(/^\s*(U\d+W\d+|Skill \d+)\s*-\s*/i, '') };
const getQuizItems = (l) => (l || []).filter(x => x && x.type !== 'link');
const qmTermKey = (id) => { const m = String(id || '').match(/^(.*)-W\d{1,3}$/i); return m ? m[1] : null; };
const swkRows = new Function('window', 'getQuizItems', 'qmTermKey', dist.slice(a, b) + '\nreturn swkRows;')(window, getQuizItems, qmTermKey);
const CATS = ['vocab', 'ltvocab', 'grammar', 'word', 'reading', 'mock'].map(id => ({ id, titleZh: id, title: id }));
const u = (id, title) => ({ id, title, type: 'quiz' });

// G4 W16 真實情況：外師 Minn（這週有單元）、中師 Platypus（單元在 W15）、文法還沒出
const pace = { n: 16,
  it: { reading: 'from Minn of the Mississippi', wordStudy: 'from Minn of the Mississippi Unit Review', assess: 'Formative 2' },
  lt: { reading: 'The Weird and Wonderful Echidna & The Very Peculiar Platypus', vocab: 'Part 2',
        grammarHw: 'U2W2 - Complex Sentences & Subordinating Conjunctions Extension' } };
const weeks = {
  'g4-2026F-W14': { items: { ltvocab: [u('old', 'Some Other Story')] } },
  'g4-2026F-W15': { items: { ltvocab: [u('p1', 'The Very Peculiar Platypus'), u('p2', 'The Very Peculiar Platypus · 字義選擇')] } },
  'g4-2026F-W16': { items: { vocab: [u('m1', 'from Minn of the Mississippi - part 1'), u('m2', 'from Minn of the Mississippi - part 2')],
                              word: [u('w1', 'Bio 相關的字 （生命 life）'), u('w2', 'Phon相關的字'), u('w3', 'Scope相關的字'), u('w4', 'Graph相關的字')] } },
};
const order = Object.keys(weeks);
const qm = { 'g4-2026F-W16_m1': { done: 1 }, 'g4-2026F-W15_p1': { done: 1 } };
const r = swkRows({ pace, week: weeks['g4-2026F-W16'], weekId: 'g4-2026F-W16', categories: CATS, qmProg: qm, weeks, weekOrder: order });
const [itR, itWs] = r.IT, [ltR, ltG] = r.LT;
ok('外師 Reading → 外師單字、這週 1/2', itR.cat.id === 'vocab' && itR.done === 1 && itR.total === 2 && !itR.past);
ok('下一個＝第一個沒做的', itR.next && itR.next.id === 'm2');
ok('Word Study → 字彙學習，副標列出老師出的單元名', itWs.cat.id === 'word' && /Bio 相關的字・Phon相關的字・Scope相關的字…/.test(itWs.sub));
ok('中師 Reading 這週沒單元 → 往回找到 W15 的 Platypus', ltR.cat.id === 'ltvocab' && ltR.past && ltR.wid === 'g4-2026F-W15' && ltR.total === 2 && ltR.done === 1);
ok('往回找只收標題對得上的（W14 別的故事不算）', !ltR.next || ltR.next.id === 'p2');
ok('中師副標帶單字 Part 2', /單字 Part 2/.test(ltR.sub));
ok('文法拿掉 U2W2 前綴、沒有單元＝0（畫面寫老師準備中）', ltG.topic === 'Complex Sentences & Subordinating Conjunctions Extension' && ltG.total === 0);

// G6：頁數拆到副標、整段括號拿掉
const p6 = { it: { reading: 'Horses as Healers Around the World (pp. 137-147)', skill: "Author's Purpose", wordStudy: '(Figurative Language - p194)' }, lt: {} };
const r6 = swkRows({ pace: p6, week: { items: {} }, weekId: 'g6-2026F-W16', categories: CATS, qmProg: {}, weeks: {}, weekOrder: [] });
ok('G6 頁數拆出來', r6.IT[0].topic === 'Horses as Healers Around the World' && /^pp\. 137-147 · Author's Purpose$/.test(r6.IT[0].sub));
ok('G6 整段括號拿掉', r6.IT[1].topic === 'Figurative Language - p194');
ok('沒有中師資料就不列中師', r6.LT.length === 0);

// 沒有進度表 → null（整張不出現）；這個年級沒有的分類 → 那一列不出現
ok('沒匯入進度表＝不顯示', swkRows({ pace: null }) === null);
const r3 = swkRows({ pace, week: { items: {} }, weekId: 'g3-2026F-W16', categories: CATS.filter(c => c.id !== 'ltvocab'), qmProg: {}, weeks: {}, weekOrder: [] });
ok('沒有中師單字分類的年級，那一列直接略過', r3.LT.length === 1 && r3.LT[0].subj === 'Grammar');

// 不跨學期往回找
const wk2 = { 'g4-2026S-W01': { items: { ltvocab: [u('p9', 'The Very Peculiar Platypus')] } }, 'g4-2026F-W01': { items: {} } };
const r4 = swkRows({ pace, week: { items: {} }, weekId: 'g4-2026F-W01', categories: CATS, qmProg: {}, weeks: wk2, weekOrder: ['g4-2026S-W01', 'g4-2026F-W01'] });
ok('不跨學期往回找', r4.LT[0].total === 0);

// 接線
ok('大廳有放卡片、在今天做這個之前', app.indexOf('<window.SchoolWeekCard') > 0 && app.indexOf('<window.SchoolWeekCard') < app.indexOf('<window.TodayPlan'));
ok('練習在前一週 → 跳過去並記住回來的週次', /returnWeekRef\.current = weekIdx; setWeekIdx\(idx\); \}   \/\/ 練習在前一週/.test(app));
ok('窄螢幕一欄、1100 以上才兩欄', /@media \(min-width: 1100px\) \{ \.swk-cols \{ grid-template-columns: repeat\(2/.test(css));
ok('v801：paceWeek 算在 weekId 宣告之後（不然永遠是 null）', app.indexOf('const weekId = viewOrder') > 0 && app.indexOf('const weekId = viewOrder') < app.indexOf('const paceWeek = useAppMemo') && app.indexOf('const [pacing, setPacing]') < app.indexOf('const paceWeek = useAppMemo'));
// v802：「今天做這個」收進進度卡
const jsx = fs.readFileSync(new URL('../components-quiz-mode.jsx', import.meta.url), 'utf8');
ok('v802：今天的份量傳進進度卡', /<window\.SchoolWeekCard[\s\S]{0,400}today=\{todayPlanProps\}/.test(app));
ok('v802：有進度表就不再另外一張「今天做這個」；沒有進度表的年級仍有', /todayPlanProps && !\(paceWeek && window\.SchoolWeekCard\) && <window\.TodayPlan/.test(app));
ok('v802：進度表這週是空的 → 退回原本的今天做這個', /return today \? <TodayPlan \{\.\.\.today\}\/> : null;/.test(jsx));
ok('v802：這週沒有作業時進度卡照樣出現', /if \(!plan \|\| !plan\.total\) return renderIn \? renderIn\(null, null\) : null;/.test(jsx));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
