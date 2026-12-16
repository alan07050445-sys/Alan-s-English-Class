/* today-plan.js — 大廳「今天做這個」的計算（純函式，沒有畫面、不讀寫資料庫）
 *
 * Alan（2026-12-12）：「我希望學生一上線就知道今天要幹嘛」，版面維持原本的。
 * 做法：最上面一條，一顆按鈕永遠指向「現在最該做的那一件」。
 *   1. 平常：這週剩下的單元 ÷ 這週剩下的天數 ＝ 今天的份量，按鈕開下一個沒做的。
 *   2. 今天做完：顯示完成，另外可以複習做錯的題目。
 *   3. Formative 在這週或下週：多一行考前複習（範圍內分數最低、觀念最弱的單元）。
 * 畫面在 components-quiz-mode.jsx 的 TodayPlan。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TodayPlanCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DAY = 86400000;
  const p2 = (n) => String(n).padStart(2, '0');
  const dayKey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const midnight = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

  /* 這週還剩幾天（含今天）。週次還沒開始＝整週的天數；已經過了＝1（剩下的今天做完）。 */
  function daysLeft(now, range) {
    if (!range || !range.start || !range.end) return 1;
    const s = midnight(+range.start), e = midnight(+range.end), t = midnight(now);
    if (t > e) return 1;
    const from = t < s ? s : t;
    return Math.max(1, Math.round((e - from) / DAY) + 1);
  }

  /* tasks：已經照學習順序排好的 [{ id, done, doneAt }]。
     回傳今天的份量、做了幾個、下一個是誰。
     ⚠ 份量用「今天一開始還剩幾個」來算，做完一個份量不會跟著變小（不然永遠做不完）。 */
  function planToday({ tasks, now, range }) {
    const list = Array.isArray(tasks) ? tasks : [];
    const today = dayKey(now);
    const total = list.length;
    const done = list.filter(t => t.done).length;
    const left = total - done;
    const doneToday = list.filter(t => t.done && t.doneAt && dayKey(t.doneAt) === today).length;
    const d = daysLeft(now, range);
    const atStart = left + doneToday;
    const quota = atStart ? Math.min(atStart, Math.max(1, Math.ceil(atStart / d))) : 0;
    const next = list.find(t => !t.done) || null;
    return {
      total, done, left, doneToday, quota, daysLeft: d,
      todayDone: total > 0 && (left === 0 || doneToday >= quota),
      allDone: total > 0 && left === 0,
      nextId: next ? next.id : null,
    };
  }

  /* 週次 id → 第幾週（g4-2026F-W07 → 7）。跟 data.js 的 pacingWeekNo 一樣。 */
  function weekNo(weekId) { const m = /-W(\d{1,3})$/i.exec(String(weekId || '')); return m ? Number(m[1]) : null; }

  /* 下一次 Formative 涵蓋哪幾週（從上一次之後到這一次）。跟 data.js 的 examRange 同一套規則；
     那一份只在老師包裡，學生端用這一份。 */
  function examRange(pace, weekId, side) {
    const n = weekNo(weekId);
    if (!n || !Array.isArray(pace)) return null;
    const rows = pace.filter(w => w && w[side] && w[side].assess).sort((a, b) => a.n - b.n);
    const next = rows.find(w => w.n >= n);
    if (!next) return null;
    const prev = rows.filter(w => w.n < next.n).pop();
    return { side, wk: next.n, name: next[side].assess, from: prev ? prev.n + 1 : 1, to: next.n, in: next.n - n };
  }
  /* 外師、中師哪一個比較近（一樣近就兩個都回）。 */
  function nextExams(pace, weekId) {
    const xs = ['it', 'lt'].map(s => examRange(pace, weekId, s)).filter(Boolean);
    if (!xs.length) return [];
    const min = Math.min(...xs.map(x => x.in));
    return xs.filter(x => x.in === min);
  }
  const examWhen = (inWeeks) => inWeeks <= 0 ? '這週' : inWeeks === 1 ? '下週' : `還有 ${inWeeks} 週`;

  /* 作答紀錄 → 每個觀念的平均分數（只算有分數、有標觀念的），由弱到強。 */
  function skillStats(attempts, { minN } = {}) {
    const m = {};
    (attempts || []).forEach(a => {
      if (!a || !a.skill || typeof a.score !== 'number' || !a.total) return;
      const s = m[a.skill] || (m[a.skill] = { skill: a.skill, n: 0, sum: 0, last: 0 });
      s.n++; s.sum += Math.max(0, Math.min(1, a.score / a.total)); s.last = Math.max(s.last, a.at || 0);
    });
    return Object.values(m).filter(s => s.n >= (minN || 1))
      .map(s => ({ skill: s.skill, n: s.n, pct: Math.round(s.sum / s.n * 100), last: s.last }))
      .sort((a, b) => a.pct - b.pct || b.n - a.n);
  }
  /* 要加強的觀念：平均不到 80 分。 */
  const weakSkills = (attempts, opts) => skillStats(attempts, opts).filter(s => s.pct < 80);

  /* 考前複習要練哪些單元：範圍內的週次，
     ① 做過但沒到 90 分的（觀念越弱越前面，同觀念分數越低越前面）
     ② 老師指定、還沒做的作業
     units：[{ wid, id, skill, homework, playable }]（畫面那邊先攤平）。 */
  function examReview({ units, range, qmProg, weak, limit }) {
    if (!range) return [];
    const rank = {}; (weak || []).forEach((w, i) => { rank[w.skill] = i; });
    const tried = [], todo = [];
    (units || []).forEach(u => {
      const n = weekNo(u.wid);
      if (!u.playable || !n || n < range.from || n > range.to) return;
      const p = (qmProg || {})[u.wid + '_' + u.id];
      const pct = p && p.total && p.score != null ? p.score / p.total : null;
      if (pct != null) { if (pct < 0.9) tried.push({ ...u, pct: Math.round(pct * 100) }); return; }
      if (!(p && p.done) && u.homework) todo.push({ ...u, pct: null });
    });
    const r = (u) => (u.skill in rank ? rank[u.skill] : 99);
    tried.sort((a, b) => r(a) - r(b) || a.pct - b.pct);
    return tried.concat(todo).slice(0, limit || 3);
  }

  /* v803 複習以前的：這週以前（加上這週做過但沒到 90 分）的單元，
     ① 沒到 90 分的，分數低的在前 ② 還沒做的，離現在近的週次在前 ③ 都會了的，最久沒碰的在前。cat 不給＝全部科目。 */
  function pastReview({ units, weekId, qmProg, cat, limit }) {
    const now = weekNo(weekId), low = [], todo = [], known = [];
    (units || []).forEach(u => {
      const n = weekNo(u.wid);
      if (!u.playable || !n || !now || n > now || (cat && u.catId !== cat)) return;
      const p = (qmProg || {})[u.wid + '_' + u.id];
      const pct = p && p.total && p.score != null ? Math.round(p.score / p.total * 100) : null;
      if (pct != null && pct < 90) low.push({ ...u, pct });
      else if (n === now) return;
      else if (p && p.done) known.push({ ...u, pct, ts: p.ts || 0 });
      else todo.push({ ...u, pct: null });
    });
    low.sort((a, b) => a.pct - b.pct);
    todo.sort((a, b) => weekNo(b.wid) - weekNo(a.wid));
    known.sort((a, b) => a.ts - b.ts);
    return low.concat(todo, known).slice(0, limit || 6);
  }

  /* 這 7 天有幾天練習過（家長看的「這週練了幾天」）。 */
  function activeDays(qmProg, attempts, now) {
    const since = midnight(now) - 6 * DAY; const days = new Set();
    Object.values(qmProg || {}).forEach(p => { const t = p && (p.ts || 0); if (t >= since) days.add(dayKey(t)); });
    (attempts || []).forEach(a => { if (a && a.at >= since) days.add(dayKey(a.at)); });
    return days.size;
  }

  return { dayKey, daysLeft, planToday, weekNo, examRange, nextExams, examWhen, skillStats, weakSkills, examReview, pastReview, activeDays };
});
