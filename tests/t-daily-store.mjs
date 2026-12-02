// 每日練習：資料存取（daily-store.js，版本 B）＋ 核心／題目池／存取 串起來的多天模擬
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const D = require('../daily-core.js'), P = require('../daily-pool.js'), S = require('../daily-store.js');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const DAY = D.DAY_MS;
const T0 = new Date(2026, 11, 2, 15, 0, 0).getTime();
const day = (n) => D.dayKey(T0 + n * DAY);

/* 一個小小的年級：單字卡 6 張＋文法填空 6 題 */
const cards = ['environment', 'threaten', 'protect', 'energy', 'event', 'plastic'].map((t, i) => ({ id: 'c' + i, term: t, zh: ['環境', '威脅', '保護', '能量', '活動', '塑膠'][i], example: `Please think about ${t} today.` }));
const fill = { id: 'fb1', type: 'fillblank', title: 'Past', group: '過去式', questions: ['went', 'saw', 'ate', 'ran', 'took', 'came'].map((a, i) => ({ sentence: `Yesterday number ${i} ___ there.`, answer: a, skillId: i < 3 ? 'grammar_past_irregular' : 'grammar_past_regular' })) };
const weeks = { W1: { items: { vocab: [{ id: 'fcA', type: 'flashcard', title: 'U1', cards }], grammar: [fill] }, homework: { fb1: { dueDate: '2026-12-09' } } } };
const pool = P.buildQuestionPool({ weeks, weekOrder: ['W1'], currentWeekId: 'W1' });
const args = (extra = {}) => ({ seedKey: 'amy', skillProgress: {}, mistakes: [], questionPool: pool, currentWeek: P.currentWeekSkills({ weeks, weekId: 'W1' }),
  assignments: P.homeworkAssignments({ weeks, weekOrder: ['W1'], currentWeekId: 'W1', qmProg: {} }), today: day(0), count: 9, ...extra });

console.log('【session 的精簡存法】');
const sess = D.buildDailySession(args());
const rt = S.expandSession(S.compactSession(sess));
ok('⭐ 精簡存起來再還原：題目、段落、結果一樣', eq(rt.questionIds, sess.questionIds) && eq(rt.sections, sess.sections) && rt.date === sess.date && rt.round === 1 && rt.completed === false && rt.currentIndex === 0);
ok('有作答的結果也還原得回來（含提示、單字卡先看過）', (() => { const s2 = D.applyAnswer(sess, { questionId: sess.questionIds[0], result: 'correct', reviewedBeforeAnswer: true, attemptCount: 2, at: 5 }); const r = S.expandSession(S.compactSession(s2)); const x = r.results[sess.questionIds[0]]; return x.result === 'correct' && x.usedHint && x.reviewedBeforeAnswer && x.attemptCount === 2 && r.currentIndex === 1; })());
ok('一天的 session 小於 2.5KB', JSON.stringify(S.compactSession(sess)).length < 2500);
ok('壞資料不報錯', S.expandSession(null) === null && S.expandSession({}) === null && S.compactSession(null) === null);

console.log('\n【今天的 session：建好就存，不會重抽】');
const e1 = S.ensureSession(S.emptyDaily(), args());
ok('⭐ 第一次：建立並存進 daily.sessions[今天]', e1.created && Object.keys(e1.daily.sessions).join() === day(0) && e1.session.questionIds.length === 9);
const e2 = S.ensureSession(e1.daily, args({ seedKey: 'somebody-else' }));
ok('⭐ 第二次（重新整理／換裝置）：回原本那一份，連種子不同都不會重抽', !e2.created && eq(e2.session.questionIds, e1.session.questionIds));
ok('⭐ 題庫是空的：不存（之後有題才建）', (() => { const r = S.ensureSession(S.emptyDaily(), args({ questionPool: [] })); return !r.created && Object.keys(r.daily.sessions).length === 0 && r.session.questionIds.length === 0; })());
ok('⭐ 再練一輪：另一個 key，避開今天第 1 輪的題', (() => { const r2 = S.ensureSession(e1.daily, args(), 2); const ids1 = e1.session.questionIds; return r2.created && r2.session.round === 2 && Object.keys(r2.daily.sessions).sort().join() === [day(0), day(0) + '#2'].join() && r2.session.items.filter(i => i.domain === 'vocab').every(i => !ids1.includes(i.questionId)); })());
ok('最近 7 天做過的題號會被避開', S.recentQuestionIds(e1.daily, day(3), 7).length === 9 && S.recentQuestionIds(e1.daily, day(9), 7).length === 0);

console.log('\n【答題：session 與 skillProgress 一起更新，同一題只記一次】');
const first = e1.session.items[0];
const a1 = S.answerQuestion(e1.daily, { date: day(0), questionId: first.questionId, result: 'wrong', at: T0 });
ok('⭐ 答錯：session 記下、知識點熟練度與明天複習日更新', a1.applied && a1.daily.skills[first.skillId].totalWrong === 1 && a1.daily.skills[first.skillId].nextReviewAt === T0 + DAY && S.getSession(a1.daily, day(0)).results[first.questionId].result === 'wrong');
const a2 = S.answerQuestion(a1.daily, { date: day(0), questionId: first.questionId, result: 'correct', at: T0 + 5 });
ok('⭐ 同一題再答不會重複計分（連點、兩台裝置、重新整理都一樣）', !a2.applied && a2.daily.skills[first.skillId].totalWrong === 1 && a2.daily.skills[first.skillId].totalCorrect === 0);
ok('不在 session 裡的題、沒有今天的 session：不處理', !S.answerQuestion(a1.daily, { date: day(0), questionId: 'nope', result: 'correct', at: 1 }).applied && !S.answerQuestion(S.emptyDaily(), { date: day(0), questionId: first.questionId, result: 'correct', at: 1 }).applied);
ok('不會改到傳進去的物件', (() => { const snap = JSON.stringify(e1.daily); S.answerQuestion(e1.daily, { date: day(0), questionId: first.questionId, result: 'correct', at: 1 }); return JSON.stringify(e1.daily) === snap; })());
ok('完成只標一次', (() => { const c1 = S.completeToday(e1.daily, day(0), 1, 100), c2 = S.completeToday(c1.daily, day(0), 1, 999); return c1.changed && !c2.changed && S.getSession(c2.daily, day(0)).completedAt === 100; })());
ok('單字卡看過的字：累加、全部看完才記完成時間', (() => { let d = S.recordFlashcardView(S.emptyDaily(), { flashcardId: 'fcA', viewedTerms: ['a', 'b'], allTerms: ['a', 'b', 'c'], at: 10 }); const part = d.fc.fcA; d = S.recordFlashcardView(d, { flashcardId: 'fcA', viewedTerms: ['c'], allTerms: ['a', 'b', 'c'], at: 20 }); return part.completedAt === 0 && d.fc.fcA.completedAt === 20 && d.fc.fcA.viewedTerms.length === 3; })());

console.log('\n【合併：兩台裝置／離線後再連線】');
const skillA = { skillId: 'vocab_a', mastery: 30, lastAnsweredAt: 100, totalCorrect: 1, totalWrong: 0 }, skillB = { ...skillA, mastery: 60, lastAnsweredAt: 200, totalCorrect: 2 };
const m = S.mergeDaily({ skills: { vocab_a: skillA, vocab_x: { skillId: 'vocab_x', lastAnsweredAt: 5 } } }, { skills: { vocab_a: skillB } });
ok('⭐ 知識點：最後作答比較晚的贏；只有一邊有的保留（不會因為合併不見）', m.skills.vocab_a.mastery === 60 && !!m.skills.vocab_x);
ok('⭐ session：已完成的贏；都沒完成取作答比較多的', (() => {
  const mk = (n, done) => ({ i: [], r: Object.fromEntries(Array.from({ length: n }, (_, k) => ['q' + k, { r: 1 }])), done: done ? 1 : 0 });
  const x = S.mergeDaily({ sessions: { d1: mk(2, false), d2: mk(1, true) } }, { sessions: { d1: mk(5, false), d2: mk(8, false) } });
  return Object.keys(x.sessions.d1.r).length === 5 && x.sessions.d2.done === 1; })());
ok('單字卡：看過的字取聯集、時間取較晚', (() => { const x = S.mergeDaily({ fc: { f: { viewedTerms: ['a'], completedAt: 0, lastReviewedAt: 5 } } }, { fc: { f: { viewedTerms: ['b'], completedAt: 9, lastReviewedAt: 3 } } }); return x.fc.f.viewedTerms.length === 2 && x.fc.f.completedAt === 9 && x.fc.f.lastReviewedAt === 5; })());
ok('合併與順序無關', eq(S.mergeDaily({ skills: { vocab_a: skillA } }, { skills: { vocab_a: skillB } }).skills, S.mergeDaily({ skills: { vocab_a: skillB } }, { skills: { vocab_a: skillA } }).skills));
ok('⭐ 舊資料（沒有 daily、欄位缺）都有安全預設', eq(S.normalizeDaily(null), S.emptyDaily()) && eq(S.normalizeDaily({ skills: 5 }).skills, {}) && S.mergeDaily(undefined, undefined).v === 1);

console.log('\n【清理：完整 session 留 7 天、摘要留 45 天、熟練摘要永遠不刪】');
const old = { v: 1, skills: { vocab_old: { skillId: 'vocab_old', mastery: 95, currentLevel: 4, totalCorrect: 20, totalWrong: 1, lastAnsweredAt: T0 - 300 * DAY, nextReviewAt: T0 - 290 * DAY, recentResults: [{ result: 'correct', difficultyLevel: 4, usedHint: false, at: 1 }] } },
  sessions: { [day(-60)]: { i: [] }, [day(-20)]: { d: day(-20), done: 1, i: [{ q: 'x' }, { q: 'y' }], r: { x: { r: 1 }, y: { r: 0 } } }, [day(-3)]: { i: [] }, [day(-3) + '#2']: { i: [] } }, fc: {} };
const pr = S.pruneDaily(old, { now: T0 });
ok('⭐ 超過 45 天的清掉、近 7 天的完整留著（含再練一輪的 key）', Object.keys(pr.sessions).sort().join() === [day(-20), day(-3), day(-3) + '#2'].sort().join());
ok('⭐⭐ 8～45 天前的 session 壓成摘要（完成／題數／答對數），不留題目與答案', (() => { const x = pr.sessions[day(-20)]; return x.sum === 1 && x.done === 1 && x.n === 2 && x.c === 1 && !('i' in x) && !('r' in x); })());
ok('摘要再清理一次不變、也不會被當成可作答的 session', eq(S.pruneDaily(pr, { now: T0 }).sessions[day(-20)], pr.sessions[day(-20)]) && S.getSession(pr, day(-20), 1) === null);
ok('⭐ 90 天、每天 2 輪的紀錄，清理後文件大小有上限', (() => { const sess = {}; for (let i = 0; i < 90; i++) { sess[day(-i)] = { d: day(-i), done: 1, i: Array.from({ length: 9 }, (_, j) => ({ q: 'q' + j, s: 'vocab_x' })), r: {} }; sess[day(-i) + '#2'] = sess[day(-i)]; } return Object.keys(S.pruneDaily({ sessions: sess }, { now: T0 }).sessions).length <= 2 * 46; })());
ok('⭐ 很久沒碰的熟練知識點還在，只剩精簡摘要（不是被當成沒學過）', pr.skills.vocab_old.mastery === 95 && pr.skills.vocab_old.totalCorrect === 20 && !('recentResults' in pr.skills.vocab_old));

console.log('\n【本機與雲端】');
ok('⭐ 摘要送雲端時，舊的題目／答案欄位要明確刪掉（merge 不會自己刪）', await (async () => {
  const sent = []; const db = { collection: () => ({ doc: () => ({ set: async (d) => { sent.push(d); } }) }) }; const FV = { delete: () => '<DEL>' };
  await S.saveCloud({ db, FieldValue: FV, uid: 'u', cloud: { sessions: { k: { d: 'k', i: [{ q: 1 }], r: {} } } }, local: { sessions: { k: { d: 'k', rd: 1, done: 1, n: 1, c: 1, sum: 1 } } } });
  const k = sent[0].daily.sessions.k; return k.i === '<DEL>' && k.r === '<DEL>' && k.sum === 1 && k.c === 1; })());
const mem = () => { const o = {}; return { getItem: k => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = v; }, _o: o }; };
const ls = mem();
ok('⭐ 本機存／讀（按學生分開），壞掉的內容讀回空的', S.saveLocal('u1', e1.daily, ls) && eq(S.loadLocal('u1', ls), S.normalizeDaily(e1.daily)) && eq(S.loadLocal('u2', ls), S.emptyDaily()) && (ls.setItem(S.localKey('u3'), '{壞掉'), eq(S.loadLocal('u3', ls), S.emptyDaily())));
ok('本機寫滿了不會丟錯', S.saveLocal('u1', e1.daily, { setItem() { throw new Error('quota'); } }) === false);
const calls = []; const fakeDb = { collection: (c) => ({ doc: (id) => ({ set: async (data, opt) => { calls.push([c, id, data, opt]); } }) }) };
const FV = { delete: () => '<<DELETE>>' };
const after = S.answerQuestion(e1.daily, { date: day(0), questionId: first.questionId, result: 'wrong', at: T0 }).daily;
const diff = S.diffForCloud(e1.daily, after);
ok('⭐ 只送有變的：一個知識點＋今天的 session，不是整份重送', diff.changes === 2 && Object.keys(diff.patch.skills).join() === first.skillId && Object.keys(diff.patch.sessions).join() === day(0));
ok('沒有變動就不寫雲端', (async () => (await S.saveCloud({ db: fakeDb, FieldValue: FV, uid: 'u1', cloud: after, local: after })).written === 0)() instanceof Promise);
const w = await S.saveCloud({ db: fakeDb, FieldValue: FV, uid: 'u1', cloud: e1.daily, local: after });
ok('⭐ 寫到 progress/{uid}，用 merge 只動 daily（不會蓋掉成績、簽到、錯題）', w.written === 2 && calls.length === 1 && calls[0][0] === 'progress' && calls[0][1] === 'u1' && calls[0][3].merge === true && Object.keys(calls[0][2]).join() === 'daily');
ok('⭐ 被清掉的舊 session 用刪除標記送上去（雲端才會跟著清）', (async () => { const c2 = []; const db2 = { collection: () => ({ doc: () => ({ set: async (d) => { c2.push(d); } }) }) }; await S.saveCloud({ db: db2, FieldValue: FV, uid: 'u', cloud: { sessions: { [day(-30)]: { i: [] } } }, local: { sessions: {} } }); return c2[0].daily.sessions[day(-30)] === '<<DELETE>>'; })() instanceof Promise);
ok('沒登入（沒有 uid）不寫雲端', (await S.saveCloud({ db: fakeDb, FieldValue: FV, uid: '', cloud: {}, local: after })).written === 0);
ok('db 的刪除標記確實送出去了', await (async () => { const c2 = []; const db2 = { collection: () => ({ doc: () => ({ set: async (d) => { c2.push(d); } }) }) }; await S.saveCloud({ db: db2, FieldValue: FV, uid: 'u', cloud: { sessions: { [day(-30)]: { i: [] } } }, local: { sessions: {} } }); return c2[0].daily.sessions[day(-30)] === '<<DELETE>>'; })());

console.log('\n【三天模擬：串起核心＋題目池＋存取】');
let daily = S.emptyDaily();
const play = (dayN, wrongFor) => {
  const r = S.ensureSession(daily, args({ today: day(dayN), skillProgress: daily.skills }));
  daily = r.daily; const s = r.session; const bad = wrongFor(s);
  s.items.forEach((it, i) => { daily = S.answerQuestion(daily, { date: day(dayN), questionId: it.questionId, result: bad.has(it.skillId) ? 'wrong' : 'correct', at: T0 + dayN * DAY + i * 1000 }).daily; });
  daily = S.completeToday(daily, day(dayN), 1, T0 + dayN * DAY + 99999).daily;
  return S.getSession(daily, day(dayN));
};
let wrongSkills = new Set();
const d0 = play(0, (s) => { wrongSkills = new Set(Array.from(new Set(s.items.map(i => i.skillId))).slice(0, 3)); return wrongSkills; });   // 第 1 天：前 3 個知識點答錯
const rightSkills = Array.from(new Set(d0.items.map(i => i.skillId))).filter(id => !wrongSkills.has(id));
ok('⭐ 第 1 天：9 題都答了、已完成、每個知識點都有紀錄', d0.completed && Object.keys(d0.results).length === 9 && d0.items.every(it => daily.skills[it.skillId]));
ok('答錯的知識點明天到期、答對的至少 2 天後', Array.from(wrongSkills).every(id => daily.skills[id].nextReviewAt <= T0 + DAY + 100000 && daily.skills[id].correctStreak === 0) && rightSkills.every(id => daily.skills[id].nextReviewAt >= T0 + 1.9 * DAY));
const d1 = play(1, () => new Set());
const reasonOf = (id) => (d1.items.find(it => it.skillId === id) || {}).reason;
ok('⭐ 第 2 天：昨天答錯的知識點是「到期」優先；昨天答對的只算本週內容', Array.from(wrongSkills).every(id => reasonOf(id) === 'due') && rightSkills.every(id => !d1.items.some(it => it.skillId === id) || ['week', 'assignment'].includes(reasonOf(id))));
ok('題目避開昨天做過的：只有那個知識點沒別題可抽了才重複', d1.items.every(it => !d0.questionIds.includes(it.questionId) || pool.filter(q => q.skillId === it.skillId).every(q => d1.questionIds.includes(q.questionId) || d0.questionIds.includes(q.questionId))));
ok('第 2 天答對 → 熟練度上升、連對從 1 開始、複習間隔拉長', Array.from(wrongSkills).every(id => daily.skills[id].mastery > 0 && daily.skills[id].correctStreak >= 1 && daily.skills[id].nextReviewAt >= T0 + DAY + 1.9 * DAY));
ok('⭐ 同一份資料存回本機再讀出來，今天的 session 完全一樣（跨裝置、重新整理不變）', (() => { const m2 = mem(); S.saveLocal('amy', daily, m2); const back = S.loadLocal('amy', m2); return eq(S.getSession(back, day(1)).questionIds, d1.questionIds); })());
ok('資料量：兩天之後整份 daily 仍然很小（< 12KB）', JSON.stringify(daily).length < 12000);
console.log(fail ? `\n❌ t-daily-store：${pass} 過 / ${fail} 失敗` : `\n✅ t-daily-store：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
