/* daily-store.js — 每日練習的資料存取（版本 B，v775）
 *
 * 存在 progress/{uid}.daily（學生本來就能寫自己的進度文件 → 不用改 firestore.rules）：
 *   { v:1, skills:{skillId→摘要}, sessions:{'YYYY-MM-DD'→精簡 session}, fc:{單字卡 id→{viewedTerms,completedAt,lastReviewedAt}} }
 * 本機鏡像：localStorage 'alans-daily-v1:u:<uid>'（離線也能做，連上網再合併）。
 *
 * ⭐ 全部是純函式（資料進、資料出）；真的讀寫 localStorage／Firestore 的兩個小函式都能傳入假的來測試。
 * ⭐ 同一天的 session 建好就存起來：重新整理、換裝置都是同一份，不會「重開換題」。
 * ⭐ 合併規則（兩台裝置、離線後再連線）：每個知識點取「最後作答比較晚」的；session 取「已完成」或「作答比較多」的；
 *    單字卡看過的字取聯集。
 * ⭐ 熟練摘要永遠不刪，只壓縮（見 daily-core 的 compactSkillProgress）。
 */
(function (root, factory) {
  const core = (typeof module === 'object' && module.exports) ? require('./daily-core.js') : root.DailyCore;
  if (typeof module === 'object' && module.exports) module.exports = factory(core);
  else root.DailyStore = factory(core);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  const KEEP_SESSION_DAYS = 45;   // 摘要留 45 天
  const FULL_SESSION_DAYS = 7;    // 完整題目與答案只留最近 7 天（避免重複出題要看這些），更舊的壓成一行摘要
  const int0 = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);

  function emptyDaily() { return { v: 1, skills: {}, sessions: {}, fc: {} }; }
  function normalizeDaily(d) {
    const x = isObj(d) ? d : {};
    return { v: 1, skills: isObj(x.skills) ? x.skills : {}, sessions: isObj(x.sessions) ? x.sessions : {}, fc: isObj(x.fc) ? x.fc : {} };
  }

  /* ── session 的精簡存法（短欄位名，一天約 1KB） ───────────── */
  function compactSession(s) {
    if (!s) return null;
    const results = {}; Object.keys(s.results || {}).forEach(id => {
      const r = s.results[id];
      results[id] = { r: r.result === 'correct' ? 1 : 0, h: r.usedHint ? 1 : 0, rb: r.reviewedBeforeAnswer ? 1 : 0, a: r.attemptCount || 1, at: r.at || 0, ...(r.studentAnswer ? { sa: r.studentAnswer } : {}) };
    });
    return {
      d: s.date, wk: s.weekId || '', rd: s.round || 1, sd: s.seed, done: s.completed ? 1 : 0, doneAt: s.completedAt || 0, m: s.estimatedMinutes || 0,
      i: (s.items || []).map(it => ({ q: it.questionId, s: it.skillId, l: it.difficultyLevel, t: it.targetLevel, k: it.section, rs: it.reason, n: it.need })),
      sec: (s.sections || []).map(x => ({ k: x.key, t: x.title, c: x.count, kd: x.kind })),
      fl: (s.flashcards || []).map(f => ({ id: f.flashcardId, ti: f.title || '', tm: f.terms })),
      r: results,
    };
  }
  function expandSession(c) {
    if (!isObj(c) || !Array.isArray(c.i)) return null;
    const items = c.i.map(x => ({ questionId: x.q, skillId: x.s, domain: D.domainOfSkill(x.s), difficultyLevel: x.l, targetLevel: x.t, section: x.k, reason: x.rs, need: x.n }));
    const results = {}; Object.keys(c.r || {}).forEach(id => {
      const r = c.r[id]; const it = items.find(i => i.questionId === id);
      results[id] = { result: r.r ? 'correct' : 'wrong', usedHint: !!r.h, reviewedBeforeAnswer: !!r.rb, attemptCount: r.a || 1, studentAnswer: r.sa, skillId: it ? it.skillId : '', difficultyLevel: it ? it.difficultyLevel : 2, at: r.at || 0 };
    });
    const ids = items.map(i => i.questionId); const next = ids.findIndex(id => !results[id]);
    return { version: 1, weekId: c.wk || '', round: c.rd || 1, date: c.d, seed: c.sd, questionIds: ids, items,
      sections: (c.sec || []).map(x => ({ key: x.k, title: x.t, count: x.c, kind: x.kd })),
      flashcards: (c.fl || []).map(f => ({ flashcardId: f.id, title: f.ti, terms: f.tm })),
      currentIndex: next < 0 ? ids.length : next, results, completed: !!c.done, completedAt: c.doneAt || null, estimatedMinutes: c.m || 0 };
  }
  /* 今天可能有好幾輪（第 1 輪＝正式、之後＝再練一輪）：key 是 'YYYY-MM-DD'（第 1 輪）或 'YYYY-MM-DD#2'… */
  const sessionKey = (date, round) => (round > 1 ? date + '#' + round : date);

  /* ── 合併 ──────────────────────────────────────────────── */
  function _skillNewer(a, b) {
    if (!a) return b; if (!b) return a;
    const la = int0(a.lastAnsweredAt), lb = int0(b.lastAnsweredAt);
    if (la !== lb) return la > lb ? a : b;
    return (int0(a.totalCorrect) + int0(a.totalWrong)) >= (int0(b.totalCorrect) + int0(b.totalWrong)) ? a : b;
  }
  function _sessionBetter(a, b) {
    if (!a) return b; if (!b) return a;
    if (!!a.done !== !!b.done) return a.done ? a : b;
    const na = Object.keys(a.r || {}).length, nb = Object.keys(b.r || {}).length;
    return na >= nb ? a : b;
  }
  function mergeDaily(a, b) {
    const x = normalizeDaily(a), y = normalizeDaily(b); const out = emptyDaily();
    new Set(Object.keys(x.skills).concat(Object.keys(y.skills))).forEach(id => { out.skills[id] = _skillNewer(x.skills[id], y.skills[id]); });
    new Set(Object.keys(x.sessions).concat(Object.keys(y.sessions))).forEach(k => { out.sessions[k] = _sessionBetter(x.sessions[k], y.sessions[k]); });
    new Set(Object.keys(x.fc).concat(Object.keys(y.fc))).forEach(id => {
      const p = x.fc[id] || {}, q = y.fc[id] || {};
      out.fc[id] = { viewed: !!(p.viewed || q.viewed), viewedTerms: Array.from(new Set((p.viewedTerms || []).concat(q.viewedTerms || []))),
        completedAt: Math.max(int0(p.completedAt), int0(q.completedAt)), lastReviewedAt: Math.max(int0(p.lastReviewedAt), int0(q.lastReviewedAt)) };
    });
    return out;
  }
  /* 容量控制：最近 7 天留完整 session；更舊的壓成摘要（日期／輪次／完成／答對數）；超過 45 天才丟掉。
     知識點只壓縮、不刪。⚠ 文件大小永遠有上限，不會一直堆題目與答案 */
  function summarizeOld(c) {
    const r = c.r || {}; const ids = Object.keys(r);
    return { d: c.d, rd: c.rd || 1, done: c.done ? 1 : 0, doneAt: c.doneAt || 0, n: Array.isArray(c.i) ? c.i.length : int0(c.n), c: ids.filter(id => r[id].r).length || int0(c.c), sum: 1 };
  }
  function pruneDaily(daily, { now, keepDays, fullDays, maxFull } = {}) {
    const d = normalizeDaily(daily); const t = int0(now) || Date.now(); const keep = int0(keepDays) || KEEP_SESSION_DAYS;
    const cut = D.dayKey(t - keep * D.DAY_MS), fullCut = D.dayKey(t - (int0(fullDays) || FULL_SESSION_DAYS) * D.DAY_MS);
    const sessions = {}; Object.keys(d.sessions).forEach(k => {
      const day = k.slice(0, 10); if (day < cut) return;
      sessions[k] = (day >= fullCut || d.sessions[k].sum) ? d.sessions[k] : summarizeOld(d.sessions[k]);
    });
    return { v: 1, skills: D.compactSkillProgress(d.skills, { now: t, maxFull }), sessions, fc: d.fc };
  }

  /* ── 今天的 session：有就用、沒有才建（建好就存） ─────────── */
  function recentQuestionIds(daily, today, days) {
    const d = normalizeDaily(daily); const from = D.dayKey(D.endOfDay(today) - (days || 7) * D.DAY_MS); const ids = [];
    Object.keys(d.sessions).forEach(k => { if (k.slice(0, 10) >= from) (d.sessions[k].i || []).forEach(it => ids.push(it.q)); });
    return ids;
  }
  function getSession(daily, date, round) { const c = normalizeDaily(daily).sessions[sessionKey(date, round || 1)]; return c ? expandSession(c) : null; }
  function putSession(daily, session) {
    const d = normalizeDaily(daily);
    return { ...d, sessions: { ...d.sessions, [sessionKey(session.date, session.round || 1)]: compactSession(session) } };
  }
  /* buildArgs 就是 D.buildDailySession 要的那些（不含 recentQuestionIds／round）。已經有今天的就回原本那份。 */
  function ensureSession(daily, buildArgs, round) {
    const d = normalizeDaily(daily); const td = buildArgs.today;
    const date = td == null ? D.dayKey(Date.now()) : (typeof td === 'number' ? D.dayKey(td) : String(td));
    const rd = round || 1; const have = getSession(d, date, rd);
    if (have) return { daily: d, session: have, created: false };
    const session = D.buildDailySession({ ...buildArgs, today: date, round: rd, recentQuestionIds: recentQuestionIds(d, date, 7) });
    if (!session.questionIds.length && !session.flashcards.length) return { daily: d, session, created: false };   // 題庫是空的就不存（之後有題再建）
    return { daily: putSession(d, session), session, created: true };
  }

  /* ── 答題、完成、單字卡 ───────────────────────────────────── */
  /* 記一題：session 與 skillProgress 一起更新。同一題只記第一次（applied=false 表示是重複的）。 */
  function answerQuestion(daily, { date, round, questionId, result, usedHint, attemptCount, studentAnswer, reviewedBeforeAnswer, at }) {
    const d = normalizeDaily(daily); const s = getSession(d, date, round || 1);
    if (!s || s.results[questionId]) return { daily: d, applied: false };
    const s2 = D.applyAnswer(s, { questionId, result, usedHint, attemptCount, studentAnswer, reviewedBeforeAnswer, at });
    if (s2 === s || !s2.results[questionId]) return { daily: d, applied: false };
    const r = s2.results[questionId];
    const skills = { ...d.skills, [r.skillId]: D.calculateSkillUpdate({ previousProgress: d.skills[r.skillId], skillId: r.skillId, domain: D.domainOfSkill(r.skillId),
      result: r.result, difficultyLevel: r.difficultyLevel, usedHint: r.usedHint, attemptCount: r.attemptCount, answeredAt: r.at || at }) };
    return { daily: putSession({ ...d, skills }, s2), applied: true };
  }
  function completeToday(daily, date, round, at) {
    const d = normalizeDaily(daily); const s = getSession(d, date, round || 1);
    if (!s || s.completed) return { daily: d, changed: false };
    return { daily: putSession(d, D.completeSession(s, at)), changed: true };
  }
  function recordFlashcardView(daily, { flashcardId, viewedTerms, allTerms, at }) {
    const d = normalizeDaily(daily);
    return { ...d, fc: { ...d.fc, [flashcardId]: D.updateFlashcardProgress(d.fc[flashcardId], { viewedTerms, allTerms, at }) } };
  }

  /* ── 本機 ──────────────────────────────────────────────── */
  const localKey = (uid) => 'alans-daily-v1:u:' + (uid || 'anon');
  function loadLocal(uid, storage) {
    try { return normalizeDaily(JSON.parse((storage || (typeof localStorage !== 'undefined' ? localStorage : null)).getItem(localKey(uid)) || 'null')); }
    catch (e) { return emptyDaily(); }
  }
  function saveLocal(uid, daily, storage) {
    try { (storage || localStorage).setItem(localKey(uid), JSON.stringify(normalizeDaily(daily))); return true; } catch (e) { return false; }
  }

  /* ── 雲端：只送「跟雲端不一樣的」（每個知識點／session 各自一個欄位，不是整份重送）──── */
  const DEL = { __delete: true };
  function diffForCloud(cloud, local) {
    const c = normalizeDaily(cloud), l = normalizeDaily(local); const patch = { skills: {}, sessions: {}, fc: {} }; let n = 0;
    Object.keys(l.skills).forEach(id => { if (JSON.stringify(l.skills[id]) !== JSON.stringify(c.skills[id])) { patch.skills[id] = l.skills[id]; n++; } });
    Object.keys(l.sessions).forEach(k => { if (JSON.stringify(l.sessions[k]) !== JSON.stringify(c.sessions[k])) { patch.sessions[k] = l.sessions[k]; n++; } });
    Object.keys(c.sessions).forEach(k => { if (!(k in l.sessions)) { patch.sessions[k] = DEL; n++; } });       // 太舊被清掉的
    Object.keys(l.fc).forEach(id => { if (JSON.stringify(l.fc[id]) !== JSON.stringify(c.fc[id])) { patch.fc[id] = l.fc[id]; n++; } });
    return { patch, changes: n };
  }
  /* db＝firestore 實例、FieldValue＝firebase.firestore.FieldValue（測試時傳假的）。沒有變動就不寫。 */
  async function saveCloud({ db, FieldValue, uid, cloud, local }) {
    const { patch, changes } = diffForCloud(cloud, local); if (!changes || !uid) return { written: 0 };
    const clean = (o) => { const r = {}; Object.keys(o).forEach(k => {
      const v = o[k];
      if (v && v.__delete) r[k] = FieldValue.delete();
      /* ⚠ set(merge) 會把巢狀欄位「合併」：摘要要把雲端舊的完整題目／答案欄位明確刪掉，不然文件還是一樣大 */
      else if (v && v.sum === 1) { r[k] = { ...v }; ['i', 'r', 'sec', 'fl', 'sd', 'm', 'wk'].forEach(f => { r[k][f] = FieldValue.delete(); }); }
      else r[k] = v;
    }); return r; };
    await db.collection('progress').doc(uid).set({ daily: { v: 1, skills: patch.skills, sessions: clean(patch.sessions), fc: patch.fc } }, { merge: true });
    return { written: changes };
  }

  return { KEEP_SESSION_DAYS, FULL_SESSION_DAYS, emptyDaily, normalizeDaily, compactSession, expandSession, sessionKey, mergeDaily, pruneDaily, recentQuestionIds,
    getSession, putSession, ensureSession, answerQuestion, completeToday, recordFlashcardView, localKey, loadLocal, saveLocal, diffForCloud, saveCloud };
});
