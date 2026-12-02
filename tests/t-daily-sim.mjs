// 每日練習 版本 C：三種模擬學生（弱／一般／強）連續 14 天，從選題一路走到熟練度、獎勵
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const D = require('../daily-core.js'), S = require('../daily-store.js');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const DAY = D.DAY_MS;
const T0 = new Date(2026, 11, 2, 15, 0, 0).getTime();
const day = (n) => D.dayKey(T0 + n * DAY);

/* 80 個單字知識點，每個 4 題（L1 認字、L2 選英文、L3 語境、L4 打字） */
const SK = Array.from({ length: 80 }, (_, i) => 'vocab_w' + i);
const pool = []; SK.forEach(id => [1, 2, 3, 4].forEach(lv => pool.push({ questionId: id + '#' + lv, skillId: id, domain: 'vocab', difficultyLevel: lv, typed: lv === 4 })));
const week = SK.slice(0, 20).map(id => ({ skillId: id, domain: 'vocab' }));
const assignments = SK.slice(0, 60).map(id => ({ skillId: id, domain: 'vocab', dueDate: '2026-12-30' }));

/* 學生模型：答對機率 = 基礎程度 − 難度懲罰；同一個固定種子，每次跑結果一樣 */
const STUDENTS = { weak: 0.45, avg: 0.78, strong: 0.99 };
function simulate(kind, days) {
  const base = STUDENTS[kind]; const rnd = D.rng('sim|' + kind);
  let daily = S.emptyDaily(); const log = [];
  for (let d = 0; d < days; d++) {
    const date = day(d);
    const built = S.ensureSession(daily, { seedKey: 'stu-' + kind, skillProgress: daily.skills, mistakes: [], questionPool: pool, currentWeek: week, assignments, today: date, count: 9, flashcardsToLearn: [] }, 1);
    daily = built.daily; const s = built.session;
    const rows = [];
    s.items.forEach((it, i) => {
      const p = Math.max(0.05, Math.min(0.995, base - (it.difficultyLevel - 2) * 0.12));
      const good = rnd() < p;
      daily = S.answerQuestion(daily, { date, round: 1, questionId: it.questionId, result: good ? 'correct' : 'wrong', at: T0 + d * DAY + i * 1000 }).daily;
      rows.push({ ...it, good });
    });
    daily = S.completeToday(daily, date, 1, T0 + d * DAY + 20000).daily;
    log.push({ date, items: rows, session: S.getSession(daily, date, 1) });
  }
  return { daily, log };
}
const lv = (daily) => Object.keys(daily.skills).map(id => D.normalizeSkill(daily.skills[id], id));
const by = (day, r) => day.items.filter(x => x.reason === r).length;

console.log('【三種模擬學生（弱 14 天、一般與強 40 天）】');
const R = { weak: simulate('weak', 14), avg: simulate('avg', 40), strong: simulate('strong', 40) };   // 熟練度要練一陣子才會到 85，一般／強的看 40 天
Object.keys(R).forEach(k => {
  ok(`${k}：每天都是 9 題、同一天沒有重複的題`, R[k].log.every(x => x.items.length === 9 && new Set(x.items.map(i => i.questionId)).size === 9));
  ok(`${k}：每天都算完成（第 1 輪）→ 每天都點亮一次`, R[k].log.every(x => D.evaluateDailyCompletion({ session: x.session, checkinDates: {}, today: x.date }).light));
});
const W = R.weak, A = R.avg, G = R.strong;

console.log('\n【程度較弱、錯題很多】');
ok('⭐ 第 2 天起，每天都有錯題／到期複習（不被老師作業吃光）', W.log.slice(1).every(x => by(x, 'mistake') + by(x, 'due') >= 3));
ok('⭐ 作業在整份名單很長時仍然輪替：14 天內碰到的作業知識點遠多於 4 個', new Set(W.log.flatMap(x => x.items.filter(i => i.reason === 'assignment').map(i => i.skillId))).size >= 15);
ok('不會一直往上跳：最後大多數知識點還在 L1～L2', (() => { const l = lv(W.daily); return l.filter(s => s.currentLevel <= 2).length / l.length >= 0.7; })());
ok('有被標成「需要加強」的知識點', lv(W.daily).some(s => s.needsSupport));
ok('⭐ 沒有答對就不會因為「做很多題」而升到 L4', lv(W.daily).every(s => s.currentLevel <= 3));

console.log('\n【一般程度】');
ok('作業、複習、確認都有出現過', ['assignment', 'due', 'confirm'].every(r => A.log.some(x => by(x, r) > 0)));
ok('熟練度分布：有進步的也有還在練的（不是全部同一級）', new Set(lv(A.daily).map(s => s.currentLevel)).size >= 2);
ok('一般學生的平均題目難度，比弱的高、比強的低', (() => { const m = (R_) => { const a = R_.log.flatMap(x => x.items.map(i => i.difficultyLevel)); return a.reduce((p, c) => p + c, 0) / a.length; }; return m(W) <= m(A) + 1e-9 && m(A) <= m(G) + 1e-9; })());

console.log('\n【高程度、基礎題幾乎全對】');
ok('⭐ 很快就升級：不少知識點到 L3 以上', lv(G.daily).filter(s => s.currentLevel >= 3).length >= 10);
ok('出得到挑戰題（難度比目前高一級）', G.log.some(x => by(x, 'challenge') > 0));
ok('⭐ 基礎題不會一直重複：同一個知識點沒有一直出同一題', (() => { const seen = {}; G.log.forEach(x => x.items.forEach(i => { (seen[i.skillId] = seen[i.skillId] || []).push(i.questionId); })); return Object.values(seen).every(a => a.length < 3 || new Set(a).size > 1); })());
ok('做對的間隔越拉越長（到期日離最後作答至少 2 天）', lv(G.daily).filter(s => s.correctStreak >= 2).every(s => s.nextReviewAt - s.lastAnsweredAt >= 2 * DAY - 1));

console.log('\n【共同規則：重開、再練一輪、獎勵】');
ok('⭐ 同一天重開，題目一樣（已存的 session 直接用）', (() => {
  const d = R.avg.daily; const again = S.ensureSession(d, { seedKey: 'stu-avg', skillProgress: {}, mistakes: [], questionPool: [], currentWeek: [], assignments: [], today: day(39), count: 9 }, 1);
  return !again.created && JSON.stringify(again.session.questionIds) === JSON.stringify(R.avg.log[39].session.questionIds); })());
ok('⭐ 第 2 輪不領獎（evaluate 不會點亮），但熟練度照樣更新', (() => {
  let d = R.avg.daily; const date = day(39); const before = JSON.stringify(d.skills);
  const b = S.ensureSession(d, { seedKey: 'stu-avg', skillProgress: d.skills, mistakes: [], questionPool: pool, currentWeek: week, assignments, today: date, count: 9, flashcardsToLearn: [] }, 2);
  d = b.daily; b.session.items.forEach((it, i) => { d = S.answerQuestion(d, { date, round: 2, questionId: it.questionId, result: 'wrong', at: T0 + 39 * DAY + 90000 + i }).daily; });
  d = S.completeToday(d, date, 2, T0 + 39 * DAY + 99999).daily;
  const s2 = S.getSession(d, date, 2);
  return s2.completed && D.evaluateDailyCompletion({ session: s2, checkinDates: {}, today: date }).light === false && JSON.stringify(d.skills) !== before; })());
ok('⭐ 同一天第 1 輪點亮後不會再點亮第二次', D.evaluateDailyCompletion({ session: R.avg.log[39].session, checkinDates: { [day(39)]: true }, today: day(39) }).light === false);
ok('⭐ 看過單字卡才答對：記成 usedHint，熟練度不會直接升級', (() => {
  let d = S.emptyDaily(); const date = day(0);
  const b = S.ensureSession(d, { seedKey: 'x', skillProgress: {}, mistakes: [], questionPool: pool, currentWeek: week, assignments: [], today: date, count: 3, flashcardsToLearn: [] }, 1); d = b.daily;
  const it = b.session.items[0];
  [0, 1].forEach(n => { /* 第二次同一題不會重複計 */ d = S.answerQuestion(d, { date, round: 1, questionId: it.questionId, result: 'correct', usedHint: true, reviewedBeforeAnswer: true, at: T0 + n }).daily; });
  const sk = D.normalizeSkill(d.skills[it.skillId], it.skillId); const r = S.getSession(d, date, 1).results[it.questionId];
  return r.usedHint && r.reviewedBeforeAnswer && sk.currentLevel === 2 && sk.totalCorrect === 1; })());
ok('⭐ 40 天之後，雲端文件裡的 session 筆數有上限（摘要不留題目）', (() => {
  const p = S.pruneDaily(R.avg.daily, { now: T0 + 60 * DAY }); const keys = Object.keys(p.sessions);
  return keys.length <= 46 * 2 && keys.every(k => p.sessions[k].sum === 1 || k.slice(0, 10) >= day(53)); })());

console.log(fail ? `\n❌ t-daily-sim：${pass} 過 / ${fail} 失敗` : `\n✅ t-daily-sim：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
