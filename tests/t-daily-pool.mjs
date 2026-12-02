// 每日練習：題目池轉接器（daily-pool.js，版本 B）——把現有單元轉成統一的題目，不改原本任何單元
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const D = require('../daily-core.js'), P = require('../daily-pool.js');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const cards = [
  { id: 'c1', term: 'environment', zh: '環境', example: 'We should protect the environment.' },
  { id: 'c2', term: 'threaten', zh: '威脅', example: 'Storms threaten the village.' },
  { id: 'c3', term: 'protect', zh: '保護', example: '' },
  { id: 'c4', term: 'energy', zh: '能量' },
  { id: 'c5', term: 'event', zh: '活動' },
];
const fc = { id: 'fcA', type: 'flashcard', title: 'Unit 1', cards };
const fill = { id: 'fb1', type: 'fillblank', title: 'Past simple', group: '過去式', questions: [
  { sentence: '1. Yesterday, Amy ___ to school.', answer: 'went', explain: 'go → went' },
  { sentence: 'Ben ___ his homework last night.', answer: 'finished', skillId: 'grammar_past_regular' },
  { sentence: 'We ___ a movie on Friday.', answer: 'watched' }] };
const quiz = { id: 'qz1', type: 'quiz', title: 'Tense quiz', group: '現在完成式', questions: [
  { q: 'I have ___ there twice.', options: ['been', 'go', 'went'], answer: 0 },
  { q: 'She ___ here since 2020.', options: ['lives', 'has lived', 'lived'], answer: 'has lived', skillId: 'grammar_present-perfect_since-for' },
  { q: 'broken', options: ['only one'], answer: 0 }] };
const ta = { id: 'ta1', type: 'type-answer', title: 'Verb forms', group: '動詞變化', pairs: [{ id: 'p1', prompt: 'Yesterday I (go) to the park.', answer: 'went' }, { id: 'p2', prompt: 'She (be) happy.', answer: 'was', skillId: 'grammar_be_past' }] };
const tr = { id: 'ta2', type: 'type-answer', variant: 'translate', title: '中翻英', pairs: [{ prompt: '我昨天去公園', answer: 'I went to the park yesterday.' }] };
const vq = { id: 'vq1', type: 'vocab-quiz', title: 'Animals', words: [{ en: 'cat', zh: '貓' }, { en: 'dog', zh: '狗' }, { en: 'owl', zh: '貓頭鷹' }] };
const reading = { id: 'rd1', type: 'guided-reading', title: 'Story' };
const ctx = { weekId: 'W1', catId: 'vocab' };

console.log('【單字卡 → 四種難度的題】');
const fe = P.fromItem(fc, ctx);
ok('⭐ 每張卡：認中文(L1)、選單字(L2)、有例句才有情境題(L3)、打字(L4)', fe.filter(q => q.skillId === 'vocab_environment').map(q => q.difficultyLevel + q.kind).join() === '1recognize,2mc,3context,4typed' && fe.filter(q => q.skillId === 'vocab_protect').map(q => q.kind).join() === 'recognize,mc,typed');
ok('skillId 是單字本身；領域是 vocab；原本的單字卡單元 id 帶著', fe.every(q => q.skillId.startsWith('vocab_') && q.domain === 'vocab' && q.itemId === 'fcA' && q.weekId === 'W1'));
ok('⭐ 選擇題的選項：包含正解、不重複、正解位置對、都是同一組的字', fe.filter(q => q.options).every(q => new Set(q.options).size === q.options.length && q.options[q.correct] === q.answer && q.options.length === 4 && q.options.every(o => cards.some(c => c.term === o || c.zh === o))));
ok('⭐ 同一題永遠是同一個樣子（選項順序固定，重新整理不會變）', eq(P.fromItem(fc, ctx), fe));
ok('情境題把單字挖掉、打字題有首字提示', (() => { const c = fe.find(q => q.kind === 'context' && q.skillId === 'vocab_environment'); const t = fe.find(q => q.kind === 'typed' && q.skillId === 'vocab_environment'); return c.q === 'We should protect the ___.' && t.typed && t.hint.startsWith('e ') && t.answer === 'environment'; })());
ok('questionId 不重複、而且跟單元 id 綁在一起', new Set(fe.map(q => q.questionId)).size === fe.length && fe.every(q => q.questionId.startsWith('fcA#')));
ok('少於 2 張卡出不了選擇題（沒有干擾選項）→ 不收；沒有中文的卡不收', P.fromItem({ id: 'x', type: 'flashcard', cards: [cards[0]] }, ctx).length === 0 && P.fromItem({ id: 'y', type: 'flashcard', cards: [{ term: 'a' }, { term: 'b' }] }, ctx).length === 0);
ok('單字測驗（words: en/zh）也能轉', P.fromItem(vq, ctx).length === 9 && P.fromItem(vq, ctx).every(q => q.skillId.startsWith('vocab_')));
ok('單字卡本身沒被改到（轉接器只讀）', (() => { const snap = JSON.stringify(fc); P.fromItem(fc, ctx); return JSON.stringify(fc) === snap; })());

console.log('\n【文法題：題目自己的 skillId 優先】');
const gctx = { weekId: 'W1', catId: 'grammar' };
const fb = P.fromItem(fill, gctx);
ok('⭐ 填空：沒寫 skillId 的退回 grammar_單元名（用 group）；題目自己寫的優先', fb.length === 3 && fb[0].skillId === 'grammar_過去式' && fb[1].skillId === 'grammar_past_regular' && fb[2].skillId === 'grammar_過去式');
ok('填空變成選擇題：題號前綴去掉、正解在選項裡、干擾選項來自同單元的其他答案', fb[0].q === 'Yesterday, Amy ___ to school.' && fb[0].options[fb[0].correct] === 'went' && fb[0].options.every(o => ['went', 'finished', 'watched'].includes(o)) && fb[0].explain === 'go → went');
const qz = P.fromItem(quiz, gctx);
ok('選擇題：數字答案、文字答案都認；選項不到 2 個的略過；明確的 skillId 優先', qz.length === 2 && qz[0].options[qz[0].correct] === 'been' && qz[0].skillId === 'grammar_現在完成式' && qz[1].options[qz[1].correct] === 'has lived' && qz[1].skillId === 'grammar_present-perfect_since-for');
ok('⭐ 單元本身有 skillId 也行（整個單元都測同一個能力）', P.fromItem({ ...fill, skillId: 'grammar_past_irregular', questions: [fill.questions[0], fill.questions[2]] }, gctx).every(q => q.skillId === 'grammar_past_irregular'));
const tq = P.fromItem(ta, gctx);
ok('打答案（單句填空）：打字、L4、答案可比對；題目自己的 skillId 優先', tq.length === 2 && tq.every(q => q.typed && q.difficultyLevel === 4) && tq[0].skillId === 'grammar_動詞變化' && tq[1].skillId === 'grammar_be_past');
ok('⭐ 中翻英／改寫／換句型（要 AI 判斷）、閱讀、其他單元一律不收', P.fromItem(tr, gctx).length === 0 && P.fromItem(reading, gctx).length === 0 && P.fromItem({ id: 'z', type: 'spelling', spellWords: [{ word: 'cat' }] }, ctx).length === 0 && P.fromItem(null, ctx).length === 0);
ok('單字分類裡的填空：知識點是答案那個單字', P.fromItem({ id: 'vf', type: 'fillblank', title: 'x', questions: [{ sentence: 'The ___ is big.', answer: 'owl' }, { sentence: 'I see a ___.', answer: 'cat' }] }, ctx).map(q => q.skillId).join() === 'vocab_owl,vocab_cat');

console.log('\n【判分】');
const mc = fb[0], ty = tq[0];
ok('選擇題比選的位置；打字題忽略大小寫、前後空白、句尾標點', P.checkAnswer(mc, mc.correct) && !P.checkAnswer(mc, (mc.correct + 1) % mc.options.length) && P.checkAnswer(ty, ' Went. ') && !P.checkAnswer(ty, 'go') && !P.checkAnswer(ty, ''));
ok('老師標了大小寫是考點的單元：大小寫要對', (() => { const t = { ...ty, caseSensitive: true, answer: 'Taipei', accept: ['Taipei'] }; return P.checkAnswer(t, 'Taipei') && !P.checkAnswer(t, 'taipei'); })());

console.log('\n【整個年級的題目池】');
const weeks = {
  W0: { items: { vocab: [{ ...fc, id: 'fcOld', cards: cards.map(c => ({ ...c, id: c.id + 'o' })) }] }, homework: { fcOld: { dueDate: '2026-11-20' } } },
  W1: { items: { vocab: [fc], grammar: [fill, quiz, ta, tr], reading: [reading] }, homework: { fb1: { dueDate: '2026-12-05' }, qz1: { dueDate: '2026-12-08' } } },
};
const order = ['W0', 'W1'];
const pool = P.buildQuestionPool({ weeks, weekOrder: order, currentWeekId: 'W1' });
ok('⭐ 本週先、再往前；不重複；只收看得懂的單元', pool.length === 17 + 3 + 2 + 2 + 17 && pool[0].weekId === 'W1' && new Set(pool.map(q => q.questionId)).size === pool.length);
ok('maxWeeks 限制往前看幾週', P.buildQuestionPool({ weeks, weekOrder: order, currentWeekId: 'W1', maxWeeks: 1 }).every(q => q.weekId === 'W1'));
ok('本週內容的知識點（不重複）', (() => { const s = P.currentWeekSkills({ weeks, weekId: 'W1' }); return s.length === new Set(s.map(x => x.skillId)).size && s.some(x => x.skillId === 'vocab_threaten') && s.some(x => x.skillId === 'grammar_past_regular'); })());
ok('⭐ 老師作業：沒做完的列出（含前幾週沒補的）、已完成的標 completed；只涵蓋題目池看得懂的單元', (() => {
  const hw = P.homeworkAssignments({ weeks, weekOrder: order, currentWeekId: 'W1', qmProg: { W1_fb1: { done: 3 } } });
  const fbs = hw.filter(h => h.itemId === 'fb1'), old = hw.filter(h => h.itemId === 'fcOld');
  return fbs.length > 0 && fbs.every(h => h.completed) && hw.filter(h => h.itemId === 'qz1').every(h => !h.completed && h.dueDate === '2026-12-08') && old.length === 5 && old.every(h => !h.completed && h.weekId === 'W0'); })());
ok('⭐ 錯題 → 知識點：用題目文字或答案對回題目池，對不上的略過、新的在前', (() => {
  const m = P.mistakeSkills({ pool, progressItems: {
    W1_fb1: { ts: 200, wrongQuestions: [{ q: 'Yesterday, Amy ___ to school.', answer: 'went' }, { q: '完全不存在的題目', answer: 'zzz' }] },
    W1_fcA: { ts: 300, wrongQuestions: [{ q: 'threaten', answer: '威脅' }, { q: '🔊 聽音選字：energy', answer: 'energy' }] },
    W1_unknown: { ts: 999, wrongQuestions: [{ q: 'x', answer: 'y' }] } } });
  return eq(m.map(x => x.skillId), ['vocab_threaten', 'vocab_energy', 'grammar_過去式']) && m[0].at === 300; })());
ok('單字卡組：每組有單元 id、標題、每個字的 skillId', (() => { const g = P.flashcardGroups({ weeks, weekOrder: order, currentWeekId: 'W1' }); return g.length === 2 && g[0].id === 'fcA' && g[0].terms.length === 5 && g[0].terms[0].skillId === 'vocab_environment' && g[1].weekId === 'W0'; })());
ok('沒有資料也不報錯', P.buildQuestionPool({}).length === 0 && P.currentWeekSkills({}).length === 0 && P.homeworkAssignments({}).length === 0 && P.mistakeSkills({ pool: [] }).length === 0 && P.flashcardGroups({}).length === 0);
console.log(fail ? `\n❌ t-daily-pool：${pass} 過 / ${fail} 失敗` : `\n✅ t-daily-pool：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
