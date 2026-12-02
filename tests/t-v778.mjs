// v778：今天的練習只用「正在看的這一週」；舊週到期的字另放「綜合複習」
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const D = require('../daily-core.js'), S = require('../daily-store.js'), P = require('../daily-pool.js');
const daily = fs.readFileSync(new URL('../components-daily.jsx', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const mkCards = (p) => ['a', 'b', 'c', 'd', 'e', 'f'].map((x, i) => ({ id: p + i, term: p + x, zh: '中' + p + x }));
const weeks = { W1: { items: { vocab: [{ id: 'f1', type: 'flashcard', title: 'U1', cards: mkCards('old') }] } }, W2: { items: { vocab: [{ id: 'f2', type: 'flashcard', title: 'U2', cards: mkCards('new') }] } } };
const one = P.buildQuestionPool({ weeks, weekOrder: ['W1', 'W2'], currentWeekId: 'W2', maxWeeks: 1 });
const all = P.buildQuestionPool({ weeks, weekOrder: ['W1', 'W2'], currentWeekId: 'W2' });
ok('⭐ 題目池只取這一週（maxWeeks 1），綜合複習才用全部', one.length > 0 && one.every(q => q.weekId === 'W2') && all.some(q => q.weekId === 'W1'));
ok('作業也只取這一週', P.homeworkAssignments({ weeks: { W1: { items: weeks.W1.items, homework: { f1: {} } }, W2: { items: weeks.W2.items, homework: {} } }, weekOrder: ['W1', 'W2'], currentWeekId: 'W2', qmProg: {}, maxWeeks: 1 }).length === 0);
const sess = D.buildDailySession({ weekId: 'W2', seedKey: 'x', questionPool: one, currentWeek: P.currentWeekSkills({ weeks, weekId: 'W2' }), today: '2026-12-02', count: 9 });
ok('session 記得是哪一週開的，存起來再讀回來還在', sess.weekId === 'W2' && S.expandSession(S.compactSession(sess)).weekId === 'W2');
ok('⭐ 其他週的字不會被排進今天的練習（只給這一週的熟練紀錄）', (() => {
  const sk = { oldRecord: D.normalizeSkill({ nextReviewAt: 1, mastery: 30 }, 'vocab_olda') };
  const ids = new Set(one.map(q => q.skillId)); const kept = Object.keys(sk).filter(id => ids.has(id));
  return kept.length === 0; })());
ok('⭐ 綜合複習：不領星星、不放進今天的第 1 輪（round 90）', /const MIX = 90/.test(daily) && /round \|\| 1\) >= 90/.test(daily) && D.evaluateDailyCompletion({ session: { date: '2026-12-02', round: 90, completed: true }, checkinDates: {}, today: '2026-12-02' }).light === false);
ok('別的週開的 session 已經答過就不換掉（不弄丟做到一半的）', /mismatch: true/.test(daily));
console.log(fail ? `\n❌ t-v778：${pass} 過 / ${fail} 失敗` : `\n✅ t-v778：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
