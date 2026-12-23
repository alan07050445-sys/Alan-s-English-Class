/* v809 大廳只留「這週進度」：作業標籤／期限、漏列的科目、老師按編輯才有六大分類 */
import fs from 'fs';
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const qm = R('components-quiz-mode.jsx'), app = R('app.jsx'), shell = R('components-shell.jsx');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const cut = (name) => { const a = qm.indexOf('function ' + name + '('); return qm.slice(a, qm.indexOf('\n}\n', a) + 2); };
const { swkDue, swkHw } = new Function(cut('swkDue') + cut('swkHw') + 'return { swkDue, swkHw };')();
const now = new Date('2026-12-16T21:30:00').getTime();
ok('晚上看，今天到期還是「今天到期」', swkDue('2026-12-16', now) === '今天到期');
ok('明天／幾天後／過期', swkDue('2026-12-17', now) === '明天到期' && swkDue('2026-12-20', now) === '4 天後到期' && swkDue('2026-12-15', now) === '已過期');
ok('沒有期限 → 空白', swkDue('', now) === '');
const u = { items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }, hw = { a: { dueDate: '2026-12-17' }, b: { dueDate: '2026-12-20' } };
ok('不是作業的單元沒有標籤', swkHw({ items: [{ id: 'z' }] }, hw, 'W', {}) === null && swkHw(u, undefined, 'W', {}) === null);
ok('期限取還沒做完的最早一天', swkHw(u, hw, 'W', {}).due === '2026-12-17' && swkHw(u, hw, 'W', { W_a: { done: 1 } }).due === '2026-12-20');
ok('作業的部分做完就算完成（沒指定的 c 不算）', swkHw(u, hw, 'W', { W_a: { done: 1 }, W_b: { done: 1 } }).done === true);
ok('⭐ 進度表沒列的每一類都會補上', /covered\.has\(c\.id\)/.test(qm) && !/MORE = \['reading', 'mock'\]/.test(qm));
/* ── 老師用講的＋一次一個步驟（跑編譯後的真程式） ── */
const dist = R('dist/components-quiz-mode.js');
const cutD = (a, b) => { const i = dist.indexOf(a), j = dist.indexOf(b, i); if (i < 0 || j < 0) throw new Error('cut ' + a); return dist.slice(i, j); };
const W = { pacingClean: (s) => String(s || '').replace(/^\s*(U\d+W\d+)\s*-\s*/i, '') };
const G = new Function('window', 'getQuizItems', cutD('var QM_TYPE_ZH', 'function qmSyllables') + cutD('function qmUnitName', 'function UnitHub') + cutD('function qmSubGroups', 'function QmDoneNavBtns')
  + cutD('var QM_TYPE_WORDS', 'function qmTermKey') + cutD('function qmTermKey', '\n}') + '\n}\n' + cutD('function qmGroupByArticle', 'function QuizModeCategoryView')
  + cutD('var _swkStrip', 'function SchoolWeekCard(') + cutD('var WG_SUBJ', 'var GF_IMG') + '\nreturn { wgPlan, wgSay, wgNow, wgCards, wgFin };')(W, (l) => l || []);
const C = [['vocab', '外師單字'], ['ltvocab', '中師單字'], ['grammar', '文法'], ['word', '字彙學習'], ['reading', '閱讀寫作'], ['mock', '綜合考卷']].map(([id, titleZh]) => ({ id, titleZh, title: id }));
const set = (p, g) => [{ id: p + 'f', type: 'flashcard', title: g, group: g, cards: [{ term: 'marsh' }, { term: 'rapids' }] }, { id: p + 'm', type: 'def-match', title: g, group: g }];
const MN = 'from Minn of the Mississippi', roots = ['Bio', 'Phon', 'Scope', 'Graph'];
const week = { items: { vocab: [...set('b', MN + ' - part 2'), ...set('c', MN + ' - part 1 + ' + MN + ' - part 2')], word: roots.map((r, i) => ({ id: 'r' + i, type: 'quiz', title: r + ' 相關的字' })), grammar: [{ id: 'g1', type: 'quiz', title: 'Complex Sentences' }] },
  homework: { cf: { dueDate: '2026-12-18' }, cm: { dueDate: '2026-12-18' }, r0: {}, r1: {}, r2: {}, r3: {}, g1: {} } };
const pace = { n: 16, it: { reading: MN, wordStudy: 'x' }, lt: { reading: 'Platypus', grammarHw: 'U2W2 - Complex Sentences' } };
const plan = (prog, w, p) => G.wgPlan({ pace: p === undefined ? pace : p, week: w || week, weekId: 'W16', categories: C, qmProg: prog || {}, weeks: {}, weekOrder: [] });
const p0 = plan(), lab = (p) => p.steps.map(s => s.side + ' ' + s.subj).join('|');
ok('⭐ 順序：外師 Vocabulary → 外師 Word Study → 中師 Grammar', lab(p0) === '外師 Vocabulary|外師 Word Study|中師 Grammar' && p0.cur === 0);
ok('⭐ 沒指定作業的 part 2 收進其他練習', p0.others.length === 1 && /part 2$/.test(p0.others[0].unit.name));
ok('四個小單元合成一個步驟', p0.steps[1].total === 4 && p0.steps[1].unitWord === '組');
const say = G.wgSay(p0, { nextF: { it: { in: 0, name: 'Formative 2 (x)' } } });
ok('⭐ 老師的話：科目用英文', say[0] === '這週外師要考 Formative 2，要準備 Minn of the Mississippi 的 Vocabulary，還有 Word Study 的 Bio、Phon、Scope 等 4 組。' && say.some(l => l === '中師要準備 Grammar 的 Complex Sentences。'));
ok('v827 還沒出題的不寫進信（小朋友看了也不能做什麼）', !say.some(l => /還在準備|用 Week/.test(l)) && say.length === 2);
ok('v827 只有考試、沒東西準備 → 短短一句', G.wgSay({ steps: [], others: [], wait: [{ side: '中師', subj: 'Grammar' }] }, { nextF: { lt: { in: 1, name: 'Formative 2' } } }).join('|') === '中師下週要考 Formative 2。');
ok('v828 這週沒有練習：只講先練哪一週，不會又說「還沒放上來」', G.wgNow({ steps: [], cur: -1, others: [{ pastNo: '16', subj: 'Vocabulary', unit: { next: {} } }] }, '這週') === '這週先練 Week 16 的 Vocabulary。' && G.wgNow({ steps: [], cur: -1, others: [] }) === '');
ok('先從哪裡開始', G.wgNow(p0) === '我們先從外師的 Vocabulary 開始！');
const D = { done: 1 }, p1 = plan({ W16_cf: D, W16_cm: D });
ok('做完一個 → 換下一個', p1.cur === 1 && G.wgNow(p1) === '外師的 Vocabulary 完成了，做得很好！接下來練外師的 Word Study。');
ok('⭐ 完成頁：同一科還有就接下一個，沒有就回去選（進度還沒更新也不會接回自己）', G.wgFin(p0, 'cm').next === null && G.wgFin(p0, 'cm').all === false && G.wgFin(p1, 'r0').next.u.items[0].id === 'r1');
ok('想多練的做完 → 接這科還沒做的作業', G.wgFin(p0, 'bf').next.u.items[0].id === 'cf' && G.wgFin(p0, 'zzz') === null);
const cs = G.wgCards(p0);
ok('⭐ 選科目：三張卡，建議的是第一張；part 2 在同一張卡的「想多練」', cs.map(c => c.subj).join() === 'Vocabulary,Word Study,Grammar' && cs[0].cur && cs[0].extra.length === 1 && cs[1].total === 4 && cs[0].due === '2026-12-18');
const all = {}; Object.keys(week.homework).forEach(i => all['W16_' + i] = D);
ok('全部做完', plan(all).cur === -1 && /太棒了/.test(G.wgNow(plan(all))) && G.wgFin(plan(all), 'g1').all === true);
ok('⭐ 整週沒派作業 → 全部排進來', plan({}, { items: week.items }).steps.length === 4 && plan({}, { items: week.items }).others.length === 0);
ok('⭐ 課表那週沒排、但有出題的也在路線上', lab(plan({}, week, { n: 16, it: { reading: MN }, lt: {} })) === lab(p0));
ok('沒有課表的年級也能用', plan({}, week, null).steps.length === 3 && G.wgSay(plan({}, week, null)).length > 0);
ok('那週什麼都沒有 → 不會壞', plan({}, { items: {} }, null).steps.length === 0 && G.wgNow(plan({}, { items: {} }, null)) === '');
ok('⭐ 六大分類：一般年級只有老師按編輯才出現', /\(slimLobby && !editMode\) \? null : \(\s*<window\.QuizModeBlocks/.test(app));
ok('⭐ 開了每日練習的人也看得到沒補做的作業', /\(<>\s*\{slimLobby && tasksEl\}/.test(app));
ok('暑假、文法專區照舊', /slimLobby = !isSummer && grade !== (window.GRAMMAR_TRACK || 'gr')/.test(app));
ok('新手導覽指到新的卡', /sel: '\.gf-page'/.test(shell));
const dcss = fs.readFileSync(new URL('../dist/css/styles-tune.css', import.meta.url), 'utf8'), tcss = fs.readFileSync(new URL('../dist/css/styles-tune.teacher.css', import.meta.url), 'utf8');
ok('⭐ 四頁的樣式全在學生讀得到的那一份（類別名稱用組的會被分到老師那份）', dcss.includes('.gf-three') && dcss.includes('.gf-four') && !/\.gf[-\s{.]/.test(tcss));
console.log(`\n${pass} passed, ${fail} failed`); if (fail) process.exit(1);
