// 每日自動複習＋個人化難度：純函式核心（daily-core.js，版本 A）
// 這支測試守的是「規則」：升降級、複習日期、選題優先順序、固定種子、不重複領獎。
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const D = require('../daily-core.js');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const DAY = D.DAY_MS;
const T0 = new Date(2026, 11, 2, 15, 0, 0).getTime();          // 2026-12-02 15:00（本機時間）
const TODAY = '2026-12-02';

console.log('【skillId／questionId／難度】');
ok('單字 skillId：小寫、空白變連字號、去掉符號', D.vocabSkillId(' Environment ') === 'vocab_environment' && D.vocabSkillId('ice cream') === 'vocab_ice-cream' && D.vocabSkillId("don't") === 'vocab_dont' && D.vocabSkillId('') === '');
ok('文法 skillId（中英文都行）', D.grammarSkillId('Past Simple: go') === 'grammar_past-simple-go' && D.grammarSkillId('過去式 不規則') === 'grammar_過去式-不規則');
ok('領域從 skillId 認出來，認不出來是 other', D.domainOfSkill('vocab_x') === 'vocab' && D.domainOfSkill('grammar_x') === 'grammar' && D.domainOfSkill('abc') === 'other');
ok('⭐ questionId：同一題（大小寫、空白不同）算同一個，改了題目就是新的一題', D.questionIdOf('u1', 'Yesterday,  Amy ___ to school.') === D.questionIdOf('u1', 'yesterday, amy ___ to school.') && D.questionIdOf('u1', 'a') !== D.questionIdOf('u1', 'b') && D.questionIdOf('u1', 'a') !== D.questionIdOf('u2', 'a'));
ok('⭐ 舊題沒有 difficultyLevel → 安全預設 2；要打字＝4；認中文＝1；不合法的值不採用', D.inferDifficultyLevel({}) === 2 && D.inferDifficultyLevel({ typed: true }) === 4 && D.inferDifficultyLevel({ kind: 'recognize' }) === 1 && D.inferDifficultyLevel({ difficultyLevel: 3 }) === 3 && D.inferDifficultyLevel({ difficultyLevel: 9 }) === 2 && D.inferDifficultyLevel(null) === 2);

console.log('\n【舊資料／缺欄位都有安全預設】');
const n0 = D.normalizeSkill(null, 'vocab_a');
ok('什麼都沒有 → 預設（等級 2、熟練度 0、沒有複習日）', n0.currentLevel === 2 && n0.mastery === 0 && n0.nextReviewAt === 0 && eq(n0.recentResults, []) && n0.domain === 'vocab');
const n1 = D.normalizeSkill({ currentLevel: 99, mastery: 500, recentResults: ['correct', 'wrong', null, { result: 'correct', difficultyLevel: 3 }] }, 'grammar_x');
ok('數值超範圍會夾住；字串格式的 recentResults 也吃得下', n1.currentLevel === 5 && n1.mastery === 100 && n1.recentResults.length === 3 && n1.recentResults[0].result === 'correct');
ok('所有函式吃得下空輸入、不丟錯', (() => { try {
  D.selectDailySkills({}); D.selectQuestionsForSkills({}); D.buildDailySession({}); D.shouldRefillQuestionPool({}); D.selectFlashcardsToLearn({});
  D.flashcardAdvice({}); D.evaluateDailyCompletion({}); D.summarizeSession({}); D.compactSkillProgress({}, {}); D.pooledAttempts(null); D.calculateNextDifficulty({}); D.applySessionToProgress(null, { questionIds: [] });
  return true; } catch (e) { console.log(e); return false; } })());

console.log('\n【間隔複習】');
ok('⭐ 答錯＝1 天；答對第 1／2／3／4／5 次＝2／4／7／14／14 天', D.reviewDays('wrong', 5) === 1 && [1, 2, 3, 4, 5].map(s => D.reviewDays('correct', s)).join() === '2,4,7,14,14');
ok('用了提示才答對：最多 2 天', D.reviewDays('correct', 4, true) === 2 && D.reviewDays('correct', 1, true) === 2);
ok('日期＝作答時間加天數', D.calculateNextReviewDate({ result: 'correct', correctStreak: 3, answeredAt: T0 }) === T0 + 7 * DAY && D.calculateNextReviewDate({ result: 'wrong', correctStreak: 0, answeredAt: T0 }) === T0 + DAY);

console.log('\n【難度：看同一難度最近的表現，不是看一題】');
const att = (arr, lv = 2) => arr.map(c => ({ result: c === 'c' || c === 'h' ? 'correct' : 'wrong', usedHint: c === 'h', difficultyLevel: lv, at: 1 }));
const nd = (arr, extra = {}) => D.calculateNextDifficulty({ currentLevel: 2, recentAttempts: att(arr), mastery: 80, ...extra });
ok('⭐ 不到 5 題不動（就算全對）', nd(['c', 'c', 'c', 'c']).action === 'hold' && nd(['c', 'c', 'c', 'c']).reason === 'window');
ok('⭐ 5 題全對、沒用提示 → +1', nd(['c', 'c', 'c', 'c', 'c']).level === 3 && nd(['c', 'c', 'c', 'c', 'c']).action === 'up');
ok('90% 以上但用過提示 → 維持（提示不算真的會）', nd(['c', 'c', 'c', 'c', 'c', 'c', 'c', 'c', 'c', 'h']).level === 2);
ok('70~89% → 維持、不加強', (() => { const r = nd(['c', 'c', 'c', 'c', 'w']); return r.level === 2 && !r.support; })());
ok('50~69% → 維持但要加強（support）', (() => { const r = nd(['c', 'c', 'c', 'w', 'w']); return r.level === 2 && r.support === true; })());
ok('⭐ 低於 50% → -1，最低 1 級', nd(['c', 'c', 'w', 'w', 'w']).level === 1 && D.calculateNextDifficulty({ currentLevel: 1, recentAttempts: att(['w', 'w', 'w', 'w', 'w'], 1), mastery: 0 }).level === 1);
ok('⭐ 挑戰題（更高難度）答錯不拿來降級：只算「同一難度」的', (() => {
  const a = att(['c', 'c', 'c', 'c', 'c']).concat(att(['w', 'w', 'w', 'w'], 4));
  return D.calculateNextDifficulty({ currentLevel: 2, recentAttempts: a, mastery: 80 }).level === 3; })());
ok('熟練度太低時不升級', nd(['c', 'c', 'c', 'c', 'c'], { mastery: 30 }).level === 2);
ok('最高 5 級不再升', D.calculateNextDifficulty({ currentLevel: 5, recentAttempts: att(['c', 'c', 'c', 'c', 'c'], 5), mastery: 90 }).level === 5);

console.log('\n【每答一題更新知識點：不會一題就大升大降】');
const U = (prev, o) => D.calculateSkillUpdate({ previousProgress: prev, skillId: 'vocab_a', result: 'correct', difficultyLevel: 2, usedHint: false, attemptCount: 1, answeredAt: T0, ...o });
const a1 = U(null, {});
ok('第一次答對：熟練度 25、連對 1、2 天後複習、等級不動', a1.mastery === 25 && a1.correctStreak === 1 && a1.nextReviewAt === T0 + 2 * DAY && a1.currentLevel === 2 && a1.totalCorrect === 1 && a1.firstSeenAt === T0);
const h1 = U(null, { usedHint: true });
ok('⭐ 用了提示才答對：算對，但連對不增加、熟練度只加一半', h1.correctStreak === 0 && h1.mastery === 12 && h1.recentResults[0].usedHint === true);
ok('第 2 次才答對也一樣當作有輔助', U(null, { attemptCount: 2 }).correctStreak === 0);
const w1 = U(a1, { result: 'wrong' });
ok('⭐ 答錯：連對歸零、明天再出、熟練度扣 25%、單一錯題不降級', w1.correctStreak === 0 && w1.nextReviewAt === T0 + DAY && w1.mastery === 18.8 && w1.currentLevel === 2 && w1.totalWrong === 1);
const m80 = { mastery: 80, currentLevel: 2, correctStreak: 5 };
ok('⭐ 挑戰題（比目前難）答錯只扣一點熟練度', U(m80, { result: 'wrong', difficultyLevel: 4 }).mastery === 73.6 && U(m80, { result: 'wrong', difficultyLevel: 2 }).mastery === 60);
ok('熟練後又答錯：連對歸零、重新安排到明天', (() => { const r = U({ ...m80, nextReviewAt: T0 + 14 * DAY }, { result: 'wrong' }); return r.correctStreak === 0 && r.nextReviewAt === T0 + DAY; })());
const two = U(U(null, {}), {});
ok('⭐ 同一難度連續 2 題都對（沒提示）→ 該知識點升一級，並記住最高通過等級', two.currentLevel === 3 && two.highestPassedLevel === 2 && two.correctStreak === 2 && two.nextReviewAt === T0 + 4 * DAY);
ok('一題答對不升級', a1.currentLevel === 2);
const wtwo = U(U({ currentLevel: 3, mastery: 50 }, { result: 'wrong', difficultyLevel: 3 }), { result: 'wrong', difficultyLevel: 3 });
ok('⭐ 同一難度連續 2 題都錯 → 降一級＋需要加強', wtwo.currentLevel === 2 && wtwo.needsSupport === true);
ok('一題答錯不降級、也不標需要加強（除非熟練度很低又錯很多）', (() => { const r = U({ currentLevel: 3, mastery: 80 }, { result: 'wrong', difficultyLevel: 3 }); return r.currentLevel === 3 && !r.needsSupport; })());
ok('挑戰題連續答對 2 次 → 目前等級跟上', (() => { let p = { currentLevel: 2, mastery: 85 }; p = U(p, { difficultyLevel: 3 }); p = U(p, { difficultyLevel: 3 }); return p.currentLevel === 3 && p.highestPassedLevel === 3; })());
ok('recentResults 只留最近 8 筆', (() => { let p = null; for (let i = 0; i < 12; i++) p = U(p, { answeredAt: T0 + i }); return p.recentResults.length === 8 && p.totalCorrect === 12; })());
ok('熟練度不會變負數、也不會超過 100', U({ mastery: 0 }, { result: 'wrong' }).mastery === 0 && U({ mastery: 99.9 }, {}).mastery <= 100);
ok('常見錯誤標記不重複、最多留 5 個', (() => { let p = null; ['a', 'a', 'b', 'c', 'd', 'e', 'f'].forEach(t => { p = U(p, { result: 'wrong', errorTag: t }); }); return p.commonErrors.length === 5 && new Set(p.commonErrors).size === 5; })());
ok('不會改到傳進去的物件', (() => { const prev = { mastery: 50, recentResults: [] }; const snap = JSON.stringify(prev); U(prev, {}); return JSON.stringify(prev) === snap; })());
ok('領域所有知識點的最近作答可以攤平（領域難度用）', (() => { const m = { vocab_a: U(null, {}), vocab_b: U(null, { answeredAt: T0 + 5 }), grammar_x: U(null, { skillId: 'grammar_x', answeredAt: T0 + 9 }) }; return D.pooledAttempts(m, 'vocab').length === 2 && D.pooledAttempts(m).length === 3; })());

console.log('\n【今天練哪些：優先順序與比例】');
const sk = (id, o = {}) => D.normalizeSkill({ currentLevel: 2, ...o }, id);
const week = (n, p = 'vocab_w') => Array.from({ length: n }, (_, i) => ({ skillId: p + i, domain: 'vocab' }));
ok('⭐ 優先順序：老師作業 → 最近答錯 → 到期 → 本週', (() => {
  const prog = { vocab_due: sk('vocab_due', { nextReviewAt: T0 - DAY, mastery: 40 }) };
  const r = D.selectDailySkills({ assignments: [{ skillId: 'vocab_hw', domain: 'vocab' }], skillProgress: prog, mistakes: [{ skillId: 'grammar_m', domain: 'grammar', at: 5 }], currentWeek: week(1), today: TODAY, limit: 4, quotas: { main: 0.5, review: 0.5, confirm: 0, challenge: 0 } });
  return eq(r.map(x => x.reason), ['assignment', 'week', 'mistake', 'due']); })());
ok('已完成的老師作業不再排；作業照截止日由近到遠', (() => {
  const r = D.selectDailySkills({ assignments: [{ skillId: 'vocab_a', completed: true }, { skillId: 'vocab_b', dueDate: '2026-12-09' }, { skillId: 'vocab_c', dueDate: '2026-12-03' }], today: TODAY, limit: 5 });
  return eq(r.map(x => x.skillId), ['vocab_c', 'vocab_b']); })());
ok('⭐ 同一個知識點只出現一次，歸給最高優先的那一類（錯題比本週優先）', (() => {
  const r = D.selectDailySkills({ mistakes: [{ skillId: 'vocab_w0', domain: 'vocab', at: 1 }], currentWeek: week(2), today: TODAY, limit: 5 });
  return r.filter(x => x.skillId === 'vocab_w0').length === 1 && r.find(x => x.skillId === 'vocab_w0').reason === 'mistake'; })());
ok('今天以前到期的才算到期；明天到期的不算', (() => {
  const prog = { vocab_a: sk('vocab_a', { nextReviewAt: T0 + 3 * 3600000 }), vocab_b: sk('vocab_b', { nextReviewAt: T0 + DAY + 3600000, mastery: 10 }) };
  return eq(D.selectDailySkills({ skillProgress: prog, today: TODAY, limit: 5 }).map(x => x.skillId), ['vocab_a']); })());
const mixProg = () => {
  const prog = {};
  for (let i = 0; i < 5; i++) prog['vocab_c' + i] = sk('vocab_c' + i, { mastery: 75, lastAnsweredAt: T0 - (20 - i) * DAY, nextReviewAt: T0 + 5 * DAY });
  for (let i = 0; i < 3; i++) prog['vocab_h' + i] = sk('vocab_h' + i, { mastery: 92, correctStreak: 4, lastAnsweredAt: T0 - (3 - i) * DAY, nextReviewAt: T0 + 9 * DAY });
  return prog;
};
const byOf = (r) => (k) => r.filter(x => x.reason === k).length;
ok('⭐ 9 題比例：作業／本週 4、錯題與到期 3、確認 1、挑戰 1（作業、錯題、確認、挑戰同時存在）', (() => {
  const ms = Array.from({ length: 5 }, (_, i) => ({ skillId: 'vocab_m' + i, domain: 'vocab', at: i }));
  const r = D.selectDailySkills({ skillProgress: mixProg(), mistakes: ms, assignments: Array.from({ length: 30 }, (_, i) => ({ skillId: 'vocab_a' + i, domain: 'vocab' })), currentWeek: week(6), today: TODAY, limit: 9 });
  const by = byOf(r);
  return r.length === 9 && by('assignment') === 4 && by('mistake') === 3 && by('confirm') === 1 && by('challenge') === 1; })());
ok('⭐⭐ 326 個未完成作業 ＋ 10 個到期複習：9 題裡仍有到期複習（作業不能占滿）', (() => {
  const prog = {}; for (let i = 0; i < 10; i++) prog['vocab_d' + i] = sk('vocab_d' + i, { mastery: 50, nextReviewAt: T0 - DAY, lastAnsweredAt: T0 - 3 * DAY });
  const asg = Array.from({ length: 326 }, (_, i) => ({ skillId: 'vocab_a' + i, domain: 'vocab' }));
  const r = D.selectDailySkills({ assignments: asg, skillProgress: prog, today: TODAY, limit: 9 });
  const by = byOf(r); return r.length === 9 && by('due') >= 3 && by('assignment') <= 6; })());
ok('⭐⭐ 錯題／到期的字「同時也是老師作業」，仍算複習名額，不被作業搶走', (() => {
  const prog = {}; for (let i = 0; i < 5; i++) prog['vocab_a' + i] = sk('vocab_a' + i, { mastery: 40, nextReviewAt: T0 - DAY });
  const asg = Array.from({ length: 50 }, (_, i) => ({ skillId: 'vocab_a' + i, domain: 'vocab' }));
  const r = D.selectDailySkills({ assignments: asg, skillProgress: prog, today: TODAY, limit: 9 });
  return byOf(r)('due') >= 3; })());
ok('只有作業、沒有別的：作業補滿 9 題（某類為空，其他類補滿）', D.selectDailySkills({ assignments: Array.from({ length: 30 }, (_, i) => ({ skillId: 'vocab_a' + i })), today: TODAY, limit: 9 }).length === 9);
ok('沒有作業：錯題／到期／確認補滿空出來的名額', (() => {
  const ms = Array.from({ length: 9 }, (_, i) => ({ skillId: 'vocab_m' + i, domain: 'vocab', at: i }));
  return D.selectDailySkills({ mistakes: ms, today: TODAY, limit: 9 }).length === 9; })());
ok('⭐ 挑戰比例 0：名額讓給確認或複習', (() => {
  const r = D.selectDailySkills({ skillProgress: mixProg(), today: TODAY, limit: 9, quotas: { main: 0.45, review: 0.33, confirm: 0.11, challenge: 0 } });
  const by = byOf(r); return by('challenge') === 0 && by('confirm') >= 2; })());
ok('⭐ 作業裡已經熟了、還沒到複習日的字：不佔作業名額，改走「確認」', (() => {
  const prog = { vocab_done: sk('vocab_done', { mastery: 88, lastAnsweredAt: T0 - DAY, nextReviewAt: T0 + 6 * DAY }) };
  const r = D.selectDailySkills({ assignments: [{ skillId: 'vocab_done' }, { skillId: 'vocab_todo' }], skillProgress: prog, today: TODAY, limit: 9 });
  return r.find(x => x.skillId === 'vocab_done').reason !== 'assignment' && r.find(x => x.skillId === 'vocab_todo').reason === 'assignment'; })());
ok('⭐ 沒練過的新單字從這個領域目前的程度開始（程度好的學生不從最簡單的開始）', (() => {
  const att = (n) => Array.from({ length: n }, (_, i) => ({ result: 'correct', difficultyLevel: 2, usedHint: false, at: T0 - (n - i) * 1000 }));
  const prog = { vocab_x: sk('vocab_x', { mastery: 70, nextReviewAt: T0 + 9 * DAY, recentResults: att(6) }) };
  const r = D.selectDailySkills({ currentWeek: [{ skillId: 'vocab_new', domain: 'vocab' }, { skillId: 'grammar_new', domain: 'grammar' }], skillProgress: prog, today: TODAY, limit: 9 });
  return r.find(x => x.skillId === 'vocab_new').level === 3 && r.find(x => x.skillId === 'grammar_new').level === 2; })());
ok('⭐⭐ 隔天會輪替：做過的作業排後面，不會一直抽到同樣的前 4 個', (() => {
  const asg = Array.from({ length: 40 }, (_, i) => ({ skillId: 'vocab_a' + i, domain: 'vocab', dueDate: '2026-12-20' }));
  let prog = {}; const seen = new Set(); let day = TODAY;
  for (let d = 0; d < 5; d++) {
    const r = D.selectDailySkills({ assignments: asg, skillProgress: prog, today: day, limit: 9 });
    const ids = r.map(x => x.skillId); ids.forEach(id => seen.add(id));
    ids.forEach(id => { prog[id] = D.calculateSkillUpdate({ previousProgress: prog[id], skillId: id, result: 'correct', answeredAt: day + 12 * 3600000, difficultyLevel: 2 }); });
    day += DAY;
  }
  return seen.size >= 30; })());
ok('同一份作業裡：弱的、很久沒出現的先排；已熟練的排後面', (() => {
  const prog = { vocab_strong: sk('vocab_strong', { mastery: 90, lastAnsweredAt: T0 - DAY, nextReviewAt: T0 + 9 * DAY }), vocab_weak: sk('vocab_weak', { mastery: 30, lastAnsweredAt: T0 - 2 * DAY, nextReviewAt: T0 + 9 * DAY }) };
  const r = D.selectDailySkills({ assignments: [{ skillId: 'vocab_strong' }, { skillId: 'vocab_weak' }, { skillId: 'vocab_new' }], skillProgress: prog, today: TODAY, limit: 3, quotas: { main: 1, review: 0, confirm: 0, challenge: 0 } });
  return r[r.length - 1].skillId === 'vocab_strong'; })());
ok('⭐ 某一類不夠 → 由其他類補滿；全部都不夠就有多少給多少', (() => {
  const full = D.selectDailySkills({ currentWeek: week(12), today: TODAY, limit: 9 });
  const few = D.selectDailySkills({ currentWeek: week(3), today: TODAY, limit: 9 });
  return full.length === 9 && few.length === 3 && D.selectDailySkills({ today: TODAY, limit: 9 }).length === 0; })());
ok('挑戰題：熟練度高又連對才出，難度比目前高一級；需要加強的題難度低一級', (() => {
  const prog = { vocab_hi: sk('vocab_hi', { mastery: 90, correctStreak: 4, currentLevel: 3, nextReviewAt: T0 + 9 * DAY }), vocab_lo: sk('vocab_lo', { mastery: 30, currentLevel: 3, needsSupport: true, nextReviewAt: T0 - DAY }) };
  const r = D.selectDailySkills({ skillProgress: prog, today: TODAY, limit: 5 });
  return r.find(x => x.skillId === 'vocab_hi').level === 4 && r.find(x => x.skillId === 'vocab_lo').level === 2; })());
ok('沒有任何紀錄的新學生：本週內容照樣排得出來、標成新的', (() => { const r = D.selectDailySkills({ currentWeek: week(3), today: TODAY, limit: 5 }); return r.length === 3 && r.every(x => x.level === 2); })());

console.log('\n【從題庫抽題】');
const Q = (id, skillId, lv, extra = {}) => ({ questionId: id, skillId, domain: D.domainOfSkill(skillId), difficultyLevel: lv, ...extra });
const pool = [Q('a1', 'vocab_a', 1), Q('a2', 'vocab_a', 2), Q('a3', 'vocab_a', 3), Q('a4', 'vocab_a', 4), Q('b1', 'vocab_b', 2), Q('b2', 'vocab_b', 2), Q('g1', 'grammar_g', 2)];
const sel = (o) => D.selectQuestionsForSkills({ questionPool: pool, seed: 's', limit: 9, ...o });
ok('第一版可以把挑戰關掉（比例 0）：熟練的字留給「確認」', (() => { const prog = { vocab_hi: sk('vocab_hi', { mastery: 92, correctStreak: 4, nextReviewAt: T0 + 9 * DAY }) }; const r = D.selectDailySkills({ skillProgress: prog, today: TODAY, limit: 3, quotas: { main: 0.4, review: 0.3, confirm: 0.3, challenge: 0 } }); return r.length === 1 && r[0].reason === 'confirm'; })());
ok('每個知識點先各一題，題目屬於那個知識點', (() => { const r = sel({ selectedSkills: [{ skillId: 'vocab_a', level: 2 }, { skillId: 'vocab_b', level: 2 }, { skillId: 'grammar_g', level: 2 }], limit: 3 }); return r.length === 3 && r[0].skillId === 'vocab_a' && r[1].skillId === 'vocab_b' && r[2].skillId === 'grammar_g'; })());
ok('⭐ 難度貼近目標：目標 3 就抽 3，目標 4 就抽 4', sel({ selectedSkills: [{ skillId: 'vocab_a', level: 3 }], limit: 1 })[0].questionId === 'a3' && sel({ selectedSkills: [{ skillId: 'vocab_a', level: 4 }], limit: 1 })[0].questionId === 'a4');
ok('⭐ 需要加強時，沒有剛好的難度就偏簡單', sel({ selectedSkills: [{ skillId: 'vocab_b', level: 1, need: 'reinforcement' }, { skillId: 'vocab_a', level: 1 }], limit: 2 }).some(x => x.skillId === 'vocab_a' && x.questionId === 'a1'));
ok('⭐ 避開最近做過的題；全部都做過才退而求其次', (() => {
  const r = sel({ selectedSkills: [{ skillId: 'vocab_a', level: 2 }], recentQuestionIds: ['a2'], limit: 1 })[0];
  const r2 = sel({ selectedSkills: [{ skillId: 'vocab_b', level: 2 }], recentQuestionIds: ['b1', 'b2'], limit: 1 })[0];
  return r.questionId !== 'a2' && r2 && r2.wasRecent === true; })());
ok('⭐ 固定種子：同一個種子永遠抽到一樣的題（重新整理、換裝置都不會換）', (() => { const a = sel({ selectedSkills: [{ skillId: 'vocab_b', level: 2 }], seed: 'amy|2026-12-02', limit: 1 }); const b = sel({ selectedSkills: [{ skillId: 'vocab_b', level: 2 }], seed: 'amy|2026-12-02', limit: 1 }); return eq(a, b); })());
ok('不同種子會抽到不同的（同分的題裡面挑）', (() => { const ids = new Set(); for (let i = 0; i < 20; i++) ids.add(sel({ selectedSkills: [{ skillId: 'vocab_b', level: 2 }], seed: 'k' + i, limit: 1 })[0].questionId); return ids.size === 2; })());
ok('沒有題目的知識點跳過、不重複同一題、不超過上限', (() => { const r = sel({ selectedSkills: [{ skillId: 'vocab_none', level: 2 }, { skillId: 'vocab_b', level: 2 }], limit: 5 }); return r.length === 2 && new Set(r.map(x => x.questionId)).size === r.length; })());
ok('知識點比題數少時，第二輪再抽同一個知識點的其他題', sel({ selectedSkills: [{ skillId: 'vocab_a', level: 2 }], limit: 3 }).length === 3);
ok('題庫夠不夠：每個知識點至少 3 題沒做過的', (() => { const r = D.shouldRefillQuestionPool({ questionPool: pool, requiredSkills: ['vocab_a', 'vocab_b', { skillId: 'vocab_new', level: 3 }], threshold: 3, recentQuestionIds: [] }); return r.refill && eq(r.missing.map(m => m.skillId), ['vocab_b', 'vocab_new']) && r.missing[0].need === 1; })());

console.log('\n【單字卡：新單字先看，熟練的不用重看】');
const fcs = [{ id: 'fcA', title: 'Animals', terms: ['cat', 'dog', 'owl', 'bat', 'cow', 'pig'].map(t => ({ term: t, skillId: 'vocab_' + t })) }, { id: 'fcB', title: 'Food', terms: [{ term: 'rice', skillId: 'vocab_rice' }] }];
ok('⭐ 第一次遇到：這組單字卡先看，一次最多 5 個', (() => { const r = D.selectFlashcardsToLearn({ flashcards: fcs, skillProgress: {}, flashcardProgress: {}, limit: 5 }); return r.length === 1 && r[0].flashcardId === 'fcA' && r[0].terms.length === 5; })());
ok('看過的字、已經有紀錄的字不再列；這組都看過就換下一組；全都看過＝沒有', (() => {
  const r = D.selectFlashcardsToLearn({ flashcards: fcs, skillProgress: { vocab_cat: sk('vocab_cat') }, flashcardProgress: { fcA: { viewedTerms: ['dog', 'owl', 'bat', 'cow', 'pig'] } } });
  const r2 = D.selectFlashcardsToLearn({ flashcards: fcs, skillProgress: { vocab_rice: sk('vocab_rice') }, flashcardProgress: { fcA: { viewedTerms: ['cat', 'dog', 'owl', 'bat', 'cow', 'pig'] } } });
  return r.length === 1 && r[0].flashcardId === 'fcB' && r2.length === 0; })());
const NOW = T0;
ok('⭐ 建議：從沒看過＝new；熟練＝skip；很久沒看又錯很多＝suggest（只建議）；其他＝optional', (() => {
  const terms = [{ skillId: 'vocab_x' }, { skillId: 'vocab_y' }];
  const good = { vocab_x: sk('vocab_x', { mastery: 90 }), vocab_y: sk('vocab_y', { mastery: 85 }) };
  const bad = { vocab_x: sk('vocab_x', { mastery: 20, needsSupport: true }), vocab_y: sk('vocab_y', { mastery: 30, needsSupport: true }) };
  const seen = { viewed: true, viewedTerms: ['x'], lastReviewedAt: NOW - 30 * DAY };
  return D.flashcardAdvice({ terms, flashcardProgress: {}, skillProgress: good, now: NOW }) === 'new'
    && D.flashcardAdvice({ terms, flashcardProgress: seen, skillProgress: good, now: NOW }) === 'skip'
    && D.flashcardAdvice({ terms, flashcardProgress: seen, skillProgress: bad, now: NOW }) === 'suggest'
    && D.flashcardAdvice({ terms, flashcardProgress: { ...seen, lastReviewedAt: NOW - DAY }, skillProgress: bad, now: NOW }) === 'optional'; })());
ok('單字卡進度：看過的字累加；全部看完才記完成時間；最近複習時間每次更新', (() => {
  const a = D.updateFlashcardProgress(null, { viewedTerms: ['cat', 'dog'], allTerms: ['cat', 'dog', 'owl'], at: 100 });
  const b = D.updateFlashcardProgress(a, { viewedTerms: ['owl', 'cat'], allTerms: ['cat', 'dog', 'owl'], at: 200 });
  const c = D.updateFlashcardProgress(b, { viewedTerms: [], allTerms: ['cat', 'dog', 'owl'], at: 300 });
  return a.completedAt === 0 && eq(b.viewedTerms, ['cat', 'dog', 'owl']) && b.completedAt === 200 && c.completedAt === 200 && c.lastReviewedAt === 300; })());

console.log('\n【今日 Session】');
const bigPool = [];
for (let i = 0; i < 6; i++) { bigPool.push(Q('v' + i + 'a', 'vocab_w' + i, 2), Q('v' + i + 'b', 'vocab_w' + i, 2)); }
for (let i = 0; i < 6; i++) bigPool.push(Q('g' + i, 'grammar_t' + i, 2));
bigPool.push(Q('mm', 'grammar_mis', 2));
const wk = week(6).concat(Array.from({ length: 6 }, (_, i) => ({ skillId: 'grammar_t' + i, domain: 'grammar' })));
const S = (o) => D.buildDailySession({ seedKey: 'amy', skillProgress: {}, mistakes: [{ skillId: 'grammar_mis', domain: 'grammar', at: 9 }], questionPool: bigPool, currentWeek: wk, today: TODAY, count: 9, ...o });
const s1 = S({});
ok('⭐ 9 題、不重複、都屬於題庫；預估約 8 分鐘', s1.questionIds.length === 9 && new Set(s1.questionIds).size === 9 && s1.items.every(i => bigPool.some(q => q.questionId === i.questionId)) && s1.estimatedMinutes === 8);
ok('⭐ 分成清楚的小段：單字 → 文法 → 個人錯題（不是隨機交錯）', (() => { const order = s1.items.map(i => i.section); const idx = k => order.lastIndexOf(k); return order.indexOf('grammar') > idx('vocab') && order.indexOf('mistake') > idx('grammar') && s1.sections.map(s => s.key).join() === 'vocab,grammar,mistake'; })());
ok('小段標題與題數：單字複習／文法練習／個人錯題，加起來等於總題數', s1.sections[0].title === '單字複習' && s1.sections[2].title === '個人錯題' && s1.sections.reduce((a, s) => a + s.count, 0) === 9);
ok('⭐ 同一位學生同一天永遠同一份（用日期字串或時間戳都一樣）', eq(S({}).questionIds, s1.questionIds) && eq(S({ today: T0 }).questionIds, s1.questionIds));
ok('不同學生、不同天會抽到不同的組合', (() => { const sig = new Set(); ['amy', 'ben', 'cat', 'dan'].forEach(k => sig.add(S({ seedKey: k }).questionIds.join())); sig.add(S({ today: '2026-12-03' }).questionIds.join()); return sig.size > 1; })());
ok('有新單字：先排「新單字卡」，單字小段改稱「單字測驗」', (() => { const s = S({ flashcardsToLearn: [{ flashcardId: 'fcA', terms: [{ term: 'cat', skillId: 'vocab_cat' }, { term: 'dog', skillId: 'vocab_dog' }] }] }); return s.sections[0].key === 'flashcard' && s.sections[0].count === 2 && s.sections.find(x => x.key === 'vocab').title === '單字測驗' && s.flashcards.length === 1; })());
ok('題庫是空的：不報錯，回一份空的（讓畫面退回原本的練習）', (() => { const s = S({ questionPool: [] }); return s.questionIds.length === 0 && s.sections.length === 0; })());
ok('剛建立的 session 是未完成、從第 0 題開始', s1.completed === false && s1.currentIndex === 0 && eq(s1.results, {}) && s1.version === 1);

console.log('\n【作答與完成：同一題只記一次】');
const id0 = s1.questionIds[0], id1 = s1.questionIds[1];
const r1 = D.applyAnswer(s1, { questionId: id0, result: 'correct', at: 10 });
ok('記一題：題號往下走，不改到原本的物件', r1.results[id0].result === 'correct' && r1.currentIndex === 1 && !s1.results[id0]);
ok('⭐ 同一題再記一次不會蓋掉（連點、兩台裝置、重新整理都不會重複計）', D.applyAnswer(r1, { questionId: id0, result: 'wrong', at: 20 }).results[id0].result === 'correct');
ok('不在這份 session 的題號忽略', D.applyAnswer(s1, { questionId: 'nope', result: 'correct' }) === s1);
ok('⭐ 先看過單字卡才答對：記成有用提示（之後不會因此升級）', (() => { const r = D.applyAnswer(s1, { questionId: id1, result: 'correct', reviewedBeforeAnswer: true, at: 5 }); return r.results[id1].usedHint === true && r.results[id1].reviewedBeforeAnswer === true; })());
ok('完成判定：全部答完才算；回傳進度', (() => { let s = s1; s1.questionIds.slice(0, 8).forEach(id => { s = D.applyAnswer(s, { questionId: id, result: 'correct', at: 1 }); }); const a = D.isSessionComplete(s); s = D.applyAnswer(s, { questionId: s1.questionIds[8], result: 'wrong', at: 2 }); return !a && D.isSessionComplete(s) && D.sessionProgress(s).answered === 9 && D.sessionProgress(s).done; })());
ok('最低完成題數可以調（例如只要 6 題）', (() => { let s = s1; s1.questionIds.slice(0, 6).forEach(id => { s = D.applyAnswer(s, { questionId: id, result: 'correct', at: 1 }); }); return D.isSessionComplete(s, 6) && !D.isSessionComplete(s, 9) && !D.isSessionComplete(D.buildDailySession({ questionPool: [] })); })());
ok('完成只標一次（再呼叫不改完成時間）', (() => { const a = D.completeSession(s1, 100); const b = D.completeSession(a, 999); return a.completed && b.completedAt === 100; })());
ok('⭐ 整份套進 skillProgress：每題各更新自己的知識點；有輔助的題連對不增加', (() => {
  let s = s1; s1.questionIds.forEach((id, i) => { s = D.applyAnswer(s, { questionId: id, result: 'correct', reviewedBeforeAnswer: i === 0, at: T0 + i }); });
  const m = D.applySessionToProgress({}, s); const first = m[s.items[0].skillId];
  return Object.keys(m).length === 9 && first.correctStreak === 0 && first.totalCorrect === 1 && m[s.items[1].skillId].correctStreak === 1; })());

console.log('\n【今天算不算完成、不重複領獎、舊簽到不動】');
const done = D.completeSession(s1, T0);
const ev = (o) => D.evaluateDailyCompletion({ session: done, checkinDates: {}, today: TODAY, ...o });
ok('⭐ 完成今日練習 → 點亮今天（light）', ev({}).complete && ev({}).light);
ok('⭐ 今天已經點亮 → 不再重複（alreadyLit，light 是 false）', (() => { const r = ev({ checkinDates: { [TODAY]: true } }); return r.complete && r.alreadyLit && !r.light; })());
ok('沒完成就不點亮；別天的 session 不算今天', !D.evaluateDailyCompletion({ session: s1, checkinDates: {}, today: TODAY }).light && !D.evaluateDailyCompletion({ session: done, checkinDates: {}, today: '2026-12-03' }).complete);
ok('⭐ 當天完成了老師指定的完整任務也算今日完成', D.evaluateDailyCompletion({ session: null, checkinDates: {}, today: TODAY, homeworkDoneToday: true }).light);
ok('舊的簽到日期完全不會被改（只看今天有沒有）', (() => { const dates = { '2026-08-15': true, '2026-11-30': true }; const snap = JSON.stringify(dates); ev({ checkinDates: dates }); return JSON.stringify(dates) === snap; })());
ok('⭐ 改版日之後不能再按一下就簽到；改版日以前（舊紀錄的日子）照舊；沒設改版日＝照舊', D.isManualCheckinAllowed('2026-12-01', '2026-12-02') && !D.isManualCheckinAllowed('2026-12-02', '2026-12-02') && !D.isManualCheckinAllowed('2026-12-30', '2026-12-02') && D.isManualCheckinAllowed('2026-12-30', null) && ev({ cutoverDate: '2026-12-02' }).manualCheckinAllowed === false);
ok('完成畫面：答對題數、明天要複習幾個需要加強的', (() => {
  let s = s1; s1.questionIds.forEach((id, i) => { s = D.applyAnswer(s, { questionId: id, result: i < 7 ? 'correct' : 'wrong', at: T0 + i }); });
  const prog = D.applySessionToProgress({}, s); const r = D.summarizeSession({ session: s, skillProgress: prog, today: TODAY });
  return r.total === 9 && r.correct === 7 && r.wrong === 2 && r.tomorrowReviewCount === 2; })());

console.log('\n【文法 skillId：題目自己寫的優先，沒寫才退回單元名】');
ok('⭐ 題目明確提供 skillId 就用它（同一個過去式單元分成不同能力）', D.resolveSkillId({ skillId: 'grammar_past_irregular', domain: 'grammar', name: '過去式' }) === 'grammar_past_irregular' && D.resolveSkillId({ skillId: ' Grammar_Past_Negative ', domain: 'grammar', name: '過去式' }) === 'grammar_past_negative');
ok('⭐ 只有舊題沒寫才退回 領域_單元名；單字退回答案本身', D.resolveSkillId({ domain: 'grammar', name: 'Past Tense' }) === 'grammar_past-tense' && D.resolveSkillId({ domain: 'vocab', name: 'Animals', answer: 'Cat' }) === 'vocab_cat' && D.resolveSkillId({ skillId: 'bad id', domain: 'grammar', name: 'X' }) === 'grammar_x' && D.resolveSkillId({}) === '');
ok('⭐⭐ 同單元不同能力分開記：規則動詞很熟，不會讓「不規則動詞」被當成已經熟練', (() => {
  let prog = {};
  for (let i = 0; i < 6; i++) prog.grammar_past_regular = D.calculateSkillUpdate({ previousProgress: prog.grammar_past_regular, skillId: 'grammar_past_regular', result: 'correct', difficultyLevel: 2, answeredAt: T0 + i });
  const pool = [Q('r1', 'grammar_past_regular', 2), Q('r2', 'grammar_past_regular', 2), Q('i1', 'grammar_past_irregular', 2)];
  const wk = [{ skillId: 'grammar_past_regular', domain: 'grammar' }, { skillId: 'grammar_past_irregular', domain: 'grammar' }];
  const picks = D.selectDailySkills({ skillProgress: prog, currentWeek: wk, today: TODAY, limit: 2 });
  const irr = picks.find(x => x.skillId === 'grammar_past_irregular');
  const qs = D.selectQuestionsForSkills({ selectedSkills: picks, questionPool: pool, limit: 2, seed: 's' });
  return !prog.grammar_past_irregular && !!irr && irr.need === 'week' && qs.some(x => x.skillId === 'grammar_past_irregular') && prog.grammar_past_regular.mastery > 70; })());

console.log('\n【熟練紀錄不刪除：只壓縮、很久沒碰的變成低頻確認】');
ok('⭐ 壓縮不會刪掉任何一個 skillId；太舊的只留精簡摘要（沒有 recentResults）', (() => {
  const old = sk('vocab_old', { mastery: 95, currentLevel: 4, highestPassedLevel: 4, totalCorrect: 30, totalWrong: 2, correctStreak: 6, lastAnsweredAt: T0 - 200 * DAY, nextReviewAt: T0 - 180 * DAY, recentResults: [{ result: 'correct', difficultyLevel: 4 }], commonErrors: ['x'] });
  const fresh = sk('vocab_new', { mastery: 50, lastAnsweredAt: T0 - DAY, recentResults: [{ result: 'wrong', difficultyLevel: 2 }] });
  const r = D.compactSkillProgress({ vocab_old: old, vocab_new: fresh }, { now: T0 });
  const o = r.vocab_old;
  return Object.keys(r).length === 2 && !('recentResults' in o) && !('commonErrors' in o) && o.mastery === 95 && o.currentLevel === 4 && o.highestPassedLevel === 4 && o.totalCorrect === 30 && o.totalWrong === 2 && o.lastAnsweredAt === old.lastAnsweredAt && o.nextReviewAt === old.nextReviewAt && r.vocab_new.recentResults.length === 1; })());
ok('超過 maxFull 個：最舊的變精簡摘要，全部都還在', (() => {
  const big = {}; for (let i = 0; i < 80; i++) big['vocab_' + i] = sk('vocab_' + i, { lastAnsweredAt: T0 - (80 - i) * 1000, recentResults: [{ result: 'correct', difficultyLevel: 2 }] });
  const r = D.compactSkillProgress(big, { now: T0, maxFull: 30 });
  return Object.keys(r).length === 80 && !('recentResults' in r.vocab_0) && ('recentResults' in r.vocab_79); })());
ok('壓縮後的摘要照樣能用（normalize 補回預設、不當成沒學過）', (() => { const r = D.compactSkillProgress({ vocab_x: sk('vocab_x', { mastery: 90, lastAnsweredAt: T0 - 300 * DAY }) }, { now: T0 }); const n = D.normalizeSkill(r.vocab_x, 'vocab_x'); return n.mastery === 90 && eq(n.recentResults, []); })());
ok('⭐ 很久沒碰的熟練內容：成為「低頻確認」候選，不是從沒學過、也不佔錯題／到期的名額', (() => {
  const old = sk('vocab_old', { mastery: 92, lastAnsweredAt: T0 - 120 * DAY, nextReviewAt: T0 - 100 * DAY, correctStreak: 5 });
  const r = D.selectDailySkills({ skillProgress: { vocab_old: old }, mistakes: [{ skillId: 'vocab_m1', domain: 'vocab', at: 1 }, { skillId: 'vocab_m2', domain: 'vocab', at: 2 }], today: TODAY, limit: 3 });
  const o = r.find(x => x.skillId === 'vocab_old');
  return !!o && o.reason === 'confirm' && o.need === 'confirm' && o.mastery === 92 && r.filter(x => x.reason === 'mistake').length === 2; })());
ok('沒有需要加強、才不到 60 天沒碰的到期內容，還是照一般「到期」排', (() => { const s2 = sk('vocab_d', { mastery: 90, lastAnsweredAt: T0 - 20 * DAY, nextReviewAt: T0 - DAY }); return D.selectDailySkills({ skillProgress: { vocab_d: s2 }, today: TODAY, limit: 3 })[0].reason === 'due'; })());

console.log('\n【再練一輪：照樣更新熟練度，但不重複領獎；舊簽到與新獎勵不會同時領】');
ok('⭐ 第 2 輪抽到不同的題（用同一份「最近做過」排除第 1 輪）', (() => {
  const a = S({}); const b = S({ round: 2, recentQuestionIds: a.questionIds });
  return b.round === 2 && b.questionIds.length > 0 && b.items.every(i => !a.questionIds.includes(i.questionId) || i.wasRecent === true) && b.items.filter(i => i.domain === 'vocab').every(i => !a.questionIds.includes(i.questionId)) && b.seed.endsWith('|r2'); })());
ok('⭐ 第 2 輪答完不會點亮今天（只有第 1 輪算完成今日練習）', (() => { const r2 = D.completeSession(S({ round: 2 }), T0); const r = D.evaluateDailyCompletion({ session: r2, checkinDates: {}, today: TODAY }); return !r.complete && !r.light; })());
ok('第 2 輪的作答照樣能更新 skillProgress（熟練度與錯題不因為不領獎就不算）', (() => { const r2 = S({ round: 2 }); let s = r2; r2.questionIds.forEach(id => { s = D.applyAnswer(s, { questionId: id, result: 'wrong', at: T0 }); }); const m = D.applySessionToProgress({}, s); return Object.keys(m).length > 0 && Object.values(m).every(x => x.totalWrong === 1 && x.nextReviewAt === T0 + DAY); })());
ok('⭐ 舊簽到和新獎勵用同一個日期欄位：今天已經用舊方式簽到了，完成練習也不會再點亮一次', (() => { const r = D.evaluateDailyCompletion({ session: done, checkinDates: { [TODAY]: true }, today: TODAY }); return r.complete && r.alreadyLit && !r.light; })());
ok('固定種子亂數：同種子同結果、不同種子不同結果', (() => { const a = D.rng('x'), b = D.rng('x'), c = D.rng('y'); const A = [a(), a(), a()], B = [b(), b(), b()], C = [c(), c(), c()]; return eq(A, B) && !eq(A, C) && A.every(v => v >= 0 && v < 1); })());
console.log(fail ? `\n❌ t-daily-core：${pass} 過 / ${fail} 失敗` : `\n✅ t-daily-core：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
