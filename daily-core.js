/* daily-core.js — 每日自動複習＋個人化難度：純函式核心（版本 A，v774）
 *
 * ⭐ 這個檔案只有「算」，不碰畫面、不碰 Firebase、不碰 localStorage、不呼叫 AI。
 *    同樣的輸入一定得到同樣的輸出（要隨機的地方都用固定種子），所以可以用測試守住。
 * ⭐ 學生的程度、升降級、複習日期、今天算不算完成——全部由這裡的固定規則決定。AI 只負責出題。
 * ⚠ 版本 A：網站還沒有載入這個檔案（index.html 沒有 script 標籤），學生看不到任何變化。
 *
 * 資料形狀（全部欄位缺少時都有安全預設，舊資料不會壞）：
 *   skillProgress[skillId] = { skillId, domain, mastery 0~100, currentLevel 1~5, highestPassedLevel,
 *       correctStreak, recentResults:[{result,difficultyLevel,usedHint,at}]（最多 8 筆）,
 *       totalCorrect, totalWrong, commonErrors[], lastAnsweredAt, nextReviewAt, needsSupport, firstSeenAt }
 *   question = { questionId, skillId, domain, difficultyLevel, ... }（其他欄位核心不看）
 *   session  = { version, date, seed, questionIds, items[], sections[], flashcards[], currentIndex,
 *                results{questionId→{...}}, completed, completedAt, estimatedMinutes }
 *
 * 預留給之後：difficultyLevel 5（開放式、AI 批改）、commonErrors（針對性出題）、完整 attempts 紀錄。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DailyCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY_MS = 86400000;
  const MIN_LEVEL = 1, MAX_LEVEL = 5, DEFAULT_LEVEL = 2, V1_MAX_LEVEL = 4;
  const RECENT_MAX = 8;          // recentResults 最多留幾筆
  const WINDOW_MIN = 5;          // 同一難度至少做幾題才調整難度
  /* 9 題 ＝ 作業／本週 4 ＋ 錯題與到期 3 ＋ 確認 1 ＋ 挑戰 1（其他題數照比例，用最大餘數分配） */
  const DEFAULT_QUOTAS = { main: 0.45, review: 0.33, confirm: 0.11, challenge: 0.11 };
  const SECTION_ORDER = ['vocab', 'grammar', 'other', 'mistake'];
  const LONG_GAP_DAYS = 60;      // 熟練的內容超過這麼久沒碰 → 低頻確認候選

  /* ── 小工具 ─────────────────────────────────────────────── */
  const num = (v, d, lo, hi) => { const n = Number(v); const x = isFinite(n) ? n : d; return Math.max(lo, Math.min(hi, x)); };
  const int0 = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const clampLevel = (n) => Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(Number(n) || DEFAULT_LEVEL)));
  const p2 = (n) => String(n).padStart(2, '0');

  /* 日期一律用「本機日曆日」（跟網站的 checkinToday 同一個習慣） */
  function dayKey(ts) { const d = new Date(ts); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
  function _parseDay(day) {
    if (typeof day === 'number') return new Date(day);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(NaN);
  }
  function endOfDay(day) { const d = _parseDay(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime(); }
  function toDayKey(day) { return typeof day === 'number' ? dayKey(day) : String(day || ''); }

  /* 32 位元雜湊與固定種子亂數——同一位學生、同一天，在任何裝置都抽到同一份題 */
  function hash32(str) {
    let h = 2166136261 >>> 0; const s = String(str);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function rng(seed) {
    let a = hash32(seed) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ── skillId／questionId／難度 ──────────────────────────── */
  const _slug = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFKC')
    .replace(/[^\p{L}\p{N}']+/gu, '-').replace(/'/g, '').replace(/^-+|-+$/g, '');
  function vocabSkillId(word) { const s = _slug(word); return s ? 'vocab_' + s : ''; }
  function grammarSkillId(name) { const s = _slug(name); return s ? 'grammar_' + s : ''; }
  /* 題目明確寫了 skillId 就用它（例如 grammar_past_irregular）；只有舊題沒寫才退回「領域＋單元名」。
     ⚠ 同一個單元裡不同能力要分開記，不然「規則動詞很熟」會被誤判成整個過去式都熟。 */
  function resolveSkillId({ skillId, domain, name, answer }) {
    const given = String(skillId == null ? '' : skillId).trim().toLowerCase();
    if (/^[a-z][a-z0-9]*_[^\s]+$/.test(given)) return given;
    if (domain === 'vocab' && answer) return vocabSkillId(answer) || '';
    const slug = _slug(name);
    if (!slug) return '';
    return (domain === 'grammar' ? 'grammar' : (domain === 'vocab' ? 'vocab' : 'other')) + '_' + slug;
  }
  function domainOfSkill(skillId) { const m = /^([a-z]+)_/.exec(String(skillId || '')); return m ? m[1] : 'other'; }
  /* 題目沒有穩定的 id（只有單元 id 加順序）→ 用單元 id＋題目文字雜湊。改了題目文字就是新的一題，這是故意的。 */
  function questionIdOf(itemId, text) {
    const norm = String(text == null ? '' : text).toLowerCase().replace(/\s+/g, ' ').trim();
    return String(itemId || 'q') + '#' + hash32(norm).toString(36);
  }
  /* 舊題沒有 difficultyLevel：選擇題／有明顯提示＝較基礎、要自己打字＝較難；拿不準一律用安全預設 2，不讓 AI 猜 */
  function inferDifficultyLevel(q) {
    if (!q) return DEFAULT_LEVEL;
    const given = Number(q.difficultyLevel);
    if (given >= MIN_LEVEL && given <= MAX_LEVEL) return Math.round(given);
    const k = String(q.kind || q.format || '').toLowerCase();
    if (q.typed || k === 'typed' || k === 'spelling' || k === 'type') return 4;
    if (k === 'recognize' || k === 'mc-zh') return 1;
    if (k === 'context' || k === 'cloze-context') return 3;
    return DEFAULT_LEVEL;
  }

  /* ── skillProgress 的安全預設（舊資料、缺欄位、字串格式的 recentResults 都吃得下）── */
  function normalizeSkill(p, skillId, domain) {
    const s = (p && typeof p === 'object') ? p : {};
    const recent = (Array.isArray(s.recentResults) ? s.recentResults : []).map(r => {
      if (typeof r === 'string') return { result: r === 'correct' ? 'correct' : 'wrong', difficultyLevel: DEFAULT_LEVEL, usedHint: false, at: 0 };
      if (!r || typeof r !== 'object') return null;
      return { result: r.result === 'correct' ? 'correct' : 'wrong', difficultyLevel: clampLevel(r.difficultyLevel), usedHint: !!r.usedHint, at: int0(r.at) };
    }).filter(Boolean).slice(-RECENT_MAX);
    return {
      skillId: skillId || s.skillId || '',
      domain: s.domain || domain || domainOfSkill(skillId || s.skillId),
      mastery: num(s.mastery, 0, 0, 100),
      currentLevel: clampLevel(s.currentLevel || DEFAULT_LEVEL),
      highestPassedLevel: Math.max(0, Math.min(MAX_LEVEL, int0(s.highestPassedLevel))),
      correctStreak: int0(s.correctStreak),
      recentResults: recent,
      totalCorrect: int0(s.totalCorrect), totalWrong: int0(s.totalWrong),
      commonErrors: (Array.isArray(s.commonErrors) ? s.commonErrors : []).map(String).slice(-5),
      lastAnsweredAt: int0(s.lastAnsweredAt), nextReviewAt: int0(s.nextReviewAt),
      needsSupport: !!s.needsSupport, firstSeenAt: int0(s.firstSeenAt),
    };
  }

  /* ── 間隔複習 ───────────────────────────────────────────── */
  /* 答錯：1 天；答對第 1 次：2 天；連續 2 次：4 天；3 次：7 天；4 次以上：14 天。
     用了提示才答對：最多 2 天（還不算真的會）。熟練後又答錯＝一樣回到明天。 */
  function reviewDays(result, correctStreak, usedHint) {
    if (result !== 'correct') return 1;
    const st = Math.max(1, int0(correctStreak));
    const days = st >= 4 ? 14 : st === 3 ? 7 : st === 2 ? 4 : 2;
    return usedHint ? Math.min(days, 2) : days;
  }
  function calculateNextReviewDate({ result, correctStreak, usedHint, answeredAt }) {
    return int0(answeredAt) + reviewDays(result, correctStreak, usedHint) * DAY_MS;
  }

  /* ── 難度：看「同一難度」最近的表現，不是看一題 ───────────── */
  /* 至少 5 題才動；90% 以上而且沒用提示 → +1；70~89% → 維持；50~69% → 維持但要加強（support）；低於 50% → -1。
     只算「跟目前難度一樣」的作答——挑戰題（更高難度）答錯很正常，不拿來降級。 */
  function calculateNextDifficulty({ currentLevel, recentAttempts, mastery, minWindow }) {
    const lvl = clampLevel(currentLevel);
    const need = Math.max(1, int0(minWindow) || WINDOW_MIN);
    const at = (Array.isArray(recentAttempts) ? recentAttempts : [])
      .filter(a => a && clampLevel(a.difficultyLevel || lvl) === lvl).slice(-10);
    if (at.length < need) return { level: lvl, action: 'hold', reason: 'window', support: false, accuracy: null, count: at.length };
    const correct = at.filter(a => a.result === 'correct').length;
    const acc = correct / at.length;
    const hints = at.some(a => a.usedHint);
    const m = mastery == null ? 100 : Number(mastery);
    if (acc >= 0.9 && !hints && m >= 60 && lvl < MAX_LEVEL) return { level: lvl + 1, action: 'up', reason: 'accuracy', support: false, accuracy: acc, count: at.length };
    if (acc >= 0.7) return { level: lvl, action: 'hold', reason: acc >= 0.9 ? 'hint-or-mastery' : 'accuracy', support: false, accuracy: acc, count: at.length };
    if (acc >= 0.5) return { level: lvl, action: 'hold', reason: 'accuracy', support: true, accuracy: acc, count: at.length };
    return { level: Math.max(MIN_LEVEL, lvl - 1), action: lvl > MIN_LEVEL ? 'down' : 'hold', reason: 'accuracy', support: true, accuracy: acc, count: at.length };
  }

  /* ── 每答一題，更新那個知識點 ─────────────────────────────── */
  /* 規則（不會因為一題就大升大降）：
     · 答對＋沒提示＋第一次就對 → 連對 +1；用了提示或第 2 次才對 → 算對，但連對不增加、熟練度只加一半
     · 答錯 → 連對歸零；挑戰題（比目前難）答錯只扣一點熟練度
     · 同一難度連續 2 題都對（沒提示）→ 該知識點下次升一級；連續 2 題都錯 → 降一級；單一題不動 */
  function calculateSkillUpdate({ previousProgress, skillId, domain, result, difficultyLevel, usedHint, attemptCount, answeredAt, errorTag }) {
    const prev = normalizeSkill(previousProgress, skillId, domain);
    const at = int0(answeredAt) || Date.now();
    const correct = result === 'correct';
    const level = clampLevel(difficultyLevel || prev.currentLevel);
    const assisted = !!usedHint || int0(attemptCount) > 1;
    const entry = { result: correct ? 'correct' : 'wrong', difficultyLevel: level, usedHint: assisted, at };
    const recent = prev.recentResults.concat([entry]).slice(-RECENT_MAX);
    const challenge = level > prev.currentLevel;

    let mastery = prev.mastery;
    if (correct) mastery += (100 - mastery) * (assisted ? 0.12 : 0.25);
    else mastery -= mastery * (challenge ? 0.08 : 0.25);
    mastery = Math.round(Math.max(0, Math.min(100, mastery)) * 10) / 10;

    const streak = !correct ? 0 : (assisted ? prev.correctStreak : prev.correctStreak + 1);

    let cur = prev.currentLevel, highest = prev.highestPassedLevel;
    const sameLevel = recent.filter(r => r.difficultyLevel === level).slice(-2);
    if (correct && !assisted && sameLevel.length === 2 && sameLevel.every(r => r.result === 'correct' && !r.usedHint)) {
      highest = Math.max(highest, level);
      cur = level === cur ? Math.min(MAX_LEVEL, cur + 1) : Math.max(cur, level);
    } else if (!correct && !challenge && sameLevel.length === 2 && sameLevel.every(r => r.result === 'wrong')) {
      cur = Math.max(MIN_LEVEL, Math.min(cur, level) - 1);
    }

    const totalWrong = prev.totalWrong + (correct ? 0 : 1);
    const lastTwoWrong = recent.slice(-2).length === 2 && recent.slice(-2).every(r => r.result === 'wrong');
    const needsSupport = !correct
      ? (lastTwoWrong || (mastery < 40 && totalWrong >= 2) || prev.needsSupport)
      : (streak >= 2 ? false : prev.needsSupport && mastery < 60);

    const errors = prev.commonErrors.slice();
    if (errorTag && errors.indexOf(String(errorTag)) < 0) errors.push(String(errorTag));

    return {
      skillId: prev.skillId, domain: prev.domain, mastery, currentLevel: cur, highestPassedLevel: highest,
      correctStreak: streak, recentResults: recent,
      totalCorrect: prev.totalCorrect + (correct ? 1 : 0), totalWrong,
      commonErrors: errors.slice(-5), lastAnsweredAt: at,
      nextReviewAt: calculateNextReviewDate({ result: entry.result, correctStreak: streak, usedHint: assisted, answeredAt: at }),
      needsSupport, firstSeenAt: prev.firstSeenAt || at,
    };
  }

  /* 把某個領域所有知識點的最近作答攤平（領域難度用：看整體，不是看一個字） */
  function pooledAttempts(skillProgress, domain, limit) {
    const all = [];
    Object.keys(skillProgress || {}).forEach(id => {
      const s = normalizeSkill(skillProgress[id], id);
      if (domain && s.domain !== domain) return;
      s.recentResults.forEach(r => all.push(r));
    });
    all.sort((a, b) => a.at - b.at);
    return all.slice(-(limit || 30));
  }

  /* ── 今天要練哪些知識點 ─────────────────────────────────── */
  /* 優先順序：老師作業 > 最近答錯 > 今天到期 > 本週內容 > 以前答對的（確認真的記得）> 挑戰。
     大約 40% 作業／本週、30% 錯題與到期、20% 確認、10% 挑戰；某一類不夠就由其他類補滿。 */
  function _allocate(limit, quotas) {
    const q = Object.assign({}, DEFAULT_QUOTAS, quotas || {});
    const keys = ['main', 'review', 'confirm', 'challenge'];
    const sum = keys.reduce((a, k) => a + Math.max(0, +q[k] || 0), 0) || 1;
    const raw = keys.map(k => Math.max(0, +q[k] || 0) / sum * limit);
    const out = raw.map(Math.floor);
    let left = limit - out.reduce((a, b) => a + b, 0);
    raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
    return { main: out[0], review: out[1], confirm: out[2], challenge: out[3] };
  }
  function selectDailySkills({ assignments, skillProgress, mistakes, currentWeek, today, limit, quotas }) {
    const L = Math.max(0, int0(limit) || 9);
    const endToday = endOfDay(today == null ? Date.now() : today);
    const prog = skillProgress || {};
    const P = (id) => normalizeSkill(prog[id], id);
    const claimed = new Set();
    /* 這個領域整體的程度：從 L2 起，看「同一難度」最近的表現，一路往上（或往下）推。
       只用在「從沒練過的新知識點」——程度好的學生，新單字不必從最簡單的開始；練過的知識點仍照它自己的等級。 */
    const domLv = {};
    const domainLevel = (domain) => {
      if (!domain) return DEFAULT_LEVEL;
      if (domLv[domain] != null) return domLv[domain];
      const att = pooledAttempts(prog, domain, 30); let l = DEFAULT_LEVEL;
      for (let i = 0; i < V1_MAX_LEVEL; i++) { const r = calculateNextDifficulty({ currentLevel: l, recentAttempts: att }); if (r.action === 'up' && r.level <= V1_MAX_LEVEL) l = r.level; else { if (r.action === 'down') l = r.level; break; } }
      return (domLv[domain] = l);
    };
    const mk = (id, domain, reason, need) => {
      const s = P(id); const known = !!prog[id];
      let level = known ? s.currentLevel : domainLevel(domain || domainOfSkill(id));
      if (need === 'reinforcement' && s.needsSupport) level = Math.max(MIN_LEVEL, level - 1);
      if (need === 'challenge') level = Math.min(MAX_LEVEL, level + 1);
      return { skillId: id, domain: domain || s.domain || domainOfSkill(id), reason, need: known ? need : (need === 'assignment' || need === 'week' ? need : 'new'), level, mastery: s.mastery };
    };
    const take = (arr, bucket) => { const out = []; arr.forEach(c => { if (c && c.skillId && !claimed.has(c.skillId)) { claimed.add(c.skillId); out.push({ ...c, _b: bucket }); } }); return out; };

    /* 先把每個知識點分到一類。⚠ 錯題／到期要先認領：一個字就算同時是老師作業，只要答錯或到期，就算「複習」的名額，
       不然作業很多的學生，錯題與間隔複習永遠排不進來。老師作業拿的是「固定比例」，不是全部。 */
    /* 老師作業很多時不能每天都抽到同樣的前幾個：先看截止日，再把「還沒熟」的排前面，
       同樣狀況下「最久沒出現」的先出——所以每天會自然輪替 */
    const asg = (assignments || []).filter(a => a && a.skillId && !a.completed)
      .map(a => ({ a, s: P(a.skillId), known: !!prog[a.skillId] }))
      /* 這個字已經熟了、而且還沒到複習日：不再佔「作業」的名額（留給還沒練熟的），讓它走「確認／挑戰」 */
      .filter(x => !(x.known && x.s.mastery >= 70 && !x.s.needsSupport && x.s.nextReviewAt > endToday))
      .sort((x, y) => (x.a.dueDate ? 0 : 1) - (y.a.dueDate ? 0 : 1) || String(x.a.dueDate || '').localeCompare(String(y.a.dueDate || ''))
        || ((x.known && x.s.mastery >= 70) ? 1 : 0) - ((y.known && y.s.mastery >= 70) ? 1 : 0)
        || x.s.lastAnsweredAt - y.s.lastAnsweredAt || x.s.mastery - y.s.mastery)
      .map(x => mk(x.a.skillId, x.a.domain, 'assignment', 'assignment'));
    const mis = (mistakes || []).filter(m => m && m.skillId)
      .slice().sort((a, b) => int0(b.at) - int0(a.at)).map(m => mk(m.skillId, m.domain, 'mistake', 'reinforcement'));
    /* 熟練、沒有需要加強、而且很久沒碰（>60 天）：不是「從沒學過」，也不該佔掉錯題／到期的名額——
       當成低頻的「確認還記不記得」候選 */
    const longGap = (s) => s.mastery >= 70 && !s.needsSupport && s.lastAnsweredAt && endToday - s.lastAnsweredAt > LONG_GAP_DAYS * DAY_MS;
    const due = Object.keys(prog).map(id => P(id)).filter(s => s.nextReviewAt && s.nextReviewAt <= endToday && !longGap(s))
      .sort((a, b) => a.nextReviewAt - b.nextReviewAt).map(s => mk(s.skillId, s.domain, 'due', s.needsSupport ? 'reinforcement' : 'review'));
    const wk = (currentWeek || []).filter(w => w && w.skillId)
      .map(w => ({ w, s: P(w.skillId), known: !!prog[w.skillId] }))
      .sort((a, b) => (a.known ? 1 : 0) - (b.known ? 1 : 0) || a.s.mastery - b.s.mastery)
      .map(x => mk(x.w.skillId, x.w.domain, 'week', 'week'));
    const confirmPool = Object.keys(prog).map(id => P(id))
      .filter(s => s.mastery >= 70 && (!s.nextReviewAt || s.nextReviewAt > endToday || longGap(s)))
      .sort((a, b) => a.lastAnsweredAt - b.lastAnsweredAt).map(s => mk(s.skillId, s.domain, 'confirm', 'confirm'));
    const chPool = Object.keys(prog).map(id => P(id))
      .filter(s => s.mastery >= 85 && s.correctStreak >= 3 && s.currentLevel < MAX_LEVEL && !longGap(s))   // 很久沒碰的先確認還記不記得，不直接升級挑戰
      .sort((a, b) => b.mastery - a.mastery).map(s => mk(s.skillId, s.domain, 'challenge', 'challenge'));

    /* ⚠ take 的順序（先 take 的先認領）：錯題 > 到期 > 作業 > 本週 > 確認 > 挑戰；名額再按比例保留 */
    const tMis = take(mis, 'review'), tDue = take(due, 'review'), tAsg = take(asg, 'main'), tWk = take(wk, 'main');
    /* 挑戰題的候選一定也是「確認」的候選（都是熟練的字）——挑戰要先認領，不然會被確認吃光。
       挑戰比例是 0 的時候（第一版可以關掉）不認領，這些字就留給確認。 */
    const chQuota = quotas && quotas.challenge != null ? +quotas.challenge : DEFAULT_QUOTAS.challenge;
    const tCh = chQuota > 0 ? take(chPool, 'challenge') : [];
    const B = { main: tAsg.concat(tWk), review: tMis.concat(tDue), confirm: take(confirmPool, 'confirm'), challenge: tCh };
    const want = _allocate(L, quotas);
    const order = ['main', 'review', 'confirm', 'challenge'];
    const picked = []; const used = {};
    order.forEach(k => { const n = Math.min(want[k], B[k].length); B[k].slice(0, n).forEach(c => picked.push(c)); used[k] = n; });
    let room = L - picked.length;
    for (let pass = 0; pass < 2 && room > 0; pass++) {
      order.forEach(k => { while (room > 0 && used[k] < B[k].length) { picked.push(B[k][used[k]++]); room--; } });
    }
    return picked.map(({ _b, ...c }) => c);
  }

  /* ── 從題庫抽題 ─────────────────────────────────────────── */
  /* 每個知識點先各一題；避開最近做過的題目；難度盡量貼近目標（需要加強時偏簡單）；
     同分時用固定種子挑——同一位學生同一天永遠抽到同一份。題不夠就回比較少，不硬湊。 */
  function selectQuestionsForSkills({ selectedSkills, questionPool, recentQuestionIds, limit, seed }) {
    const L = Math.max(0, int0(limit) || 9);
    const recent = new Set(recentQuestionIds || []);
    const rnd = rng('pick|' + (seed == null ? '' : seed));
    const bySkill = {};
    (questionPool || []).forEach(q => { if (q && q.questionId && q.skillId) (bySkill[q.skillId] = bySkill[q.skillId] || []).push(q); });
    const used = new Set(); const out = [];
    const choose = (skill) => {
      const cands = (bySkill[skill.skillId] || []).filter(q => !used.has(q.questionId));
      if (!cands.length) return null;
      const fresh = cands.filter(q => !recent.has(q.questionId));
      const from = fresh.length ? fresh : cands;
      const target = clampLevel(skill.level);
      const scored = from.map(q => { const lv = inferDifficultyLevel(q); return { q, d: Math.abs(lv - target), lower: lv <= target ? 0 : 1 }; });
      const bestD = Math.min.apply(null, scored.map(x => x.d));
      let tier = scored.filter(x => x.d === bestD);
      if (skill.need === 'reinforcement') { const lo = tier.filter(x => x.lower === 0); if (lo.length) tier = lo; }
      const pick = tier[Math.floor(rnd() * tier.length)].q;
      used.add(pick.questionId);
      return { questionId: pick.questionId, skillId: skill.skillId, domain: skill.domain || pick.domain || domainOfSkill(skill.skillId),
        difficultyLevel: inferDifficultyLevel(pick), targetLevel: target, reason: skill.reason, need: skill.need, wasRecent: recent.has(pick.questionId) };
    };
    for (const sk of (selectedSkills || [])) { if (out.length >= L) break; const r = choose(sk); if (r) out.push(r); }
    /* 第二輪：知識點比題數少的時候，同一個知識點再抽不同的題 */
    for (let i = 0; i < 3 && out.length < L; i++) {
      let any = false;
      for (const sk of (selectedSkills || [])) { if (out.length >= L) break; const r = choose(sk); if (r) { out.push(r); any = true; } }
      if (!any) break;
    }
    return out;
  }

  /* 題庫夠不夠？（版本 B 之後 AI 背景補題的依據；現在只回報） */
  function shouldRefillQuestionPool({ questionPool, requiredSkills, threshold, recentQuestionIds }) {
    const th = Math.max(1, int0(threshold) || 3);
    const recent = new Set(recentQuestionIds || []);
    const have = {};
    (questionPool || []).forEach(q => { if (q && q.skillId && !recent.has(q.questionId)) have[q.skillId] = (have[q.skillId] || 0) + 1; });
    const missing = [];
    (requiredSkills || []).forEach(s => {
      const id = typeof s === 'string' ? s : (s && s.skillId); if (!id) return;
      const n = have[id] || 0;
      if (n < th) missing.push({ skillId: id, have: n, need: th - n, level: s && s.level ? clampLevel(s.level) : undefined });
    });
    return { refill: missing.length > 0, missing };
  }

  /* ── 單字卡：第一次遇到先看單字卡；熟練的不必重看 ──────────── */
  function selectFlashcardsToLearn({ flashcards, skillProgress, flashcardProgress, limit }) {
    const n = Math.max(1, int0(limit) || 5);
    const fpAll = flashcardProgress || {}; const prog = skillProgress || {};
    for (const fc of (flashcards || [])) {
      if (!fc || !fc.id) continue;
      const seen = new Set((fpAll[fc.id] && fpAll[fc.id].viewedTerms) || []);
      const unseen = (fc.terms || []).filter(t => t && t.term && !seen.has(t.term) && !prog[t.skillId]);
      if (unseen.length) return [{ flashcardId: fc.id, title: fc.title || '', terms: unseen.slice(0, n).map(t => ({ term: t.term, skillId: t.skillId })) }];
    }
    return [];
  }
  /* 'new'＝從沒看過；'skip'＝已經熟練；'suggest'＝很久沒看而且最近錯很多（只建議、不強制）；其餘 'optional' */
  function flashcardAdvice({ terms, flashcardProgress, skillProgress, now }) {
    const fp = flashcardProgress || {}; const prog = skillProgress || {};
    if (!fp.viewed && !(fp.viewedTerms && fp.viewedTerms.length) && !fp.completedAt) return 'new';
    const list = (terms || []).map(t => normalizeSkill(prog[t.skillId || t], t.skillId || t));
    const avg = list.length ? list.reduce((a, s) => a + s.mastery, 0) / list.length : 0;
    const weak = list.filter(s => s.needsSupport).length;
    if (list.length && avg >= 80 && weak === 0) return 'skip';
    const old = int0(now) - int0(fp.lastReviewedAt) > 14 * DAY_MS;
    if (old && (avg < 60 || weak >= 2)) return 'suggest';
    return 'optional';
  }
  function updateFlashcardProgress(prev, { viewedTerms, allTerms, at }) {
    const p = (prev && typeof prev === 'object') ? prev : {};
    const set = new Set((p.viewedTerms || []).concat(viewedTerms || []).map(String));
    const all = (allTerms || []).map(String);
    const complete = all.length > 0 && all.every(t => set.has(t));
    return { viewed: true, viewedTerms: Array.from(set), completedAt: p.completedAt || (complete ? int0(at) : 0), lastReviewedAt: int0(at) };
  }

  /* ── 今日 Session ───────────────────────────────────────── */
  const SECTION_TITLE = { vocab: '單字複習', vocabTest: '單字測驗', grammar: '文法練習', other: '今日練習', mistake: '個人錯題', flashcard: '新單字卡' };
  const estimateMinutes = (nQuestions, nFlashTerms) => Math.max(1, Math.round(nQuestions * 0.9 + (nFlashTerms ? Math.max(1, nFlashTerms / 5) : 0)));

  /* 🆕 新單字保證：今天先看過單字卡（或前幾天看過還沒考的）新字，當天的題目裡至少要有 min（預設 3）個。
   * 不增加總題數——換掉「確認／挑戰／本週／作業」裡最不重要的題；錯題與到期複習不動；還沒考到的字留給明天（pendingNew）。 */
  function newWordCandidates(flashcardsToLearn, pendingNew) {
    const out = []; const seen = new Set();
    const add = (id) => { if (id && !seen.has(id)) { seen.add(id); out.push(id); } };
    (flashcardsToLearn || []).forEach(f => ((f && f.terms) || []).forEach(t => add(t && t.skillId)));
    (pendingNew || []).forEach(add);
    return out;
  }
  const NEW_SWAP_ORDER = ['challenge', 'confirm', 'week', 'assignment'];   // 先換掉哪一類
  function guaranteeNewWords({ picked, newSkillIds, questionPool, recentQuestionIds, seed, min }) {
    const ids = newSkillIds || []; if (!ids.length) return picked;
    const want = Math.max(0, min == null ? 3 : int0(min));
    const have = (pool => ids.filter(id => pool.some(q => q && q.skillId === id)))(questionPool || []);   // 題庫裡有題的才算
    const need = Math.min(want, have.length);
    let out = picked.slice(); const inSet = new Set(have);
    let count = out.filter(it => inSet.has(it.skillId)).length;
    for (const id of have) {
      if (count >= need) break;
      if (out.some(it => it.skillId === id)) continue;
      const usedQ = new Set(out.map(it => it.questionId));
      const add = selectQuestionsForSkills({ selectedSkills: [{ skillId: id, level: MIN_LEVEL, domain: domainOfSkill(id), reason: 'week', need: 'new' }],
        questionPool: (questionPool || []).filter(q => !usedQ.has(q.questionId)), recentQuestionIds, limit: 1, seed: seed + '|new' })[0];
      if (!add) continue;
      let at = -1;
      for (const r of NEW_SWAP_ORDER) { for (let i = out.length - 1; i >= 0; i--) { if (out[i].reason === r && !inSet.has(out[i].skillId)) { at = i; break; } } if (at >= 0) break; }
      if (at >= 0) out[at] = add; else if (out.length < (picked.length || 1)) out.push(add); else continue;
      count++;
    }
    return out;
  }

  function buildDailySession({ weekId, seedKey, assignments, skillProgress, mistakes, questionPool, currentWeek, today, recentQuestionIds, count, quotas, flashcardsToLearn, pendingNew, minNew, round }) {
    const n = Math.max(1, int0(count) || 9);
    const date = toDayKey(today == null ? Date.now() : today);
    const rd = Math.max(1, int0(round) || 1);
    const seed = String(seedKey || '') + '|' + date + (rd > 1 ? '|r' + rd : '');
    const sel = (limit) => selectDailySkills({ assignments, skillProgress, mistakes, currentWeek, today: date, limit, quotas });
    const primary = sel(n); const have = new Set(primary.map(x => x.skillId));
    /* 備用：某些知識點湊不到題目時才往後補（不影響前 n 個的比例） */
    const skills = primary.concat(sel(n + 4).filter(x => !have.has(x.skillId)));
    const picked0 = selectQuestionsForSkills({ selectedSkills: skills, questionPool, recentQuestionIds, limit: n, seed });
    const picked = guaranteeNewWords({ picked: picked0, newSkillIds: newWordCandidates(flashcardsToLearn, pendingNew), questionPool, recentQuestionIds, seed, min: minNew });
    const sectionOf = (it) => it.reason === 'mistake' ? 'mistake' : (it.domain === 'vocab' ? 'vocab' : (it.domain === 'grammar' ? 'grammar' : 'other'));
    const items = picked.map((it, i) => ({ ...it, section: sectionOf(it), _i: i }))
      .sort((a, b) => SECTION_ORDER.indexOf(a.section) - SECTION_ORDER.indexOf(b.section) || a._i - b._i)
      .map(({ _i, ...it }) => it);
    const flash = (flashcardsToLearn || []).filter(f => f && f.flashcardId && (f.terms || []).length);
    const sections = [];
    if (flash.length) sections.push({ key: 'flashcard', title: SECTION_TITLE.flashcard, count: flash.reduce((a, f) => a + f.terms.length, 0), kind: 'flashcard' });
    SECTION_ORDER.forEach(k => {
      const c = items.filter(it => it.section === k).length;
      if (c) sections.push({ key: k, title: k === 'vocab' && flash.length ? SECTION_TITLE.vocabTest : SECTION_TITLE[k], count: c, kind: 'questions' });
    });
    return {
      version: 1, weekId: weekId || '', round: rd, date, seed, questionIds: items.map(i => i.questionId), items, sections, flashcards: flash,
      currentIndex: 0, results: {}, completed: false, completedAt: null,
      estimatedMinutes: estimateMinutes(items.length, flash.reduce((a, f) => a + f.terms.length, 0)),
    };
  }

  /* 記一題的結果。⚠ 同一題只記第一次（重新整理、連點、兩台裝置都不會重複計分） */
  function applyAnswer(session, { questionId, result, usedHint, attemptCount, studentAnswer, at, reviewedBeforeAnswer }) {
    if (!session || !session.results || session.results[questionId]) return session;
    const it = (session.items || []).find(x => x.questionId === questionId);
    if (!it) return session;
    const results = { ...session.results, [questionId]: {
      result: result === 'correct' ? 'correct' : 'wrong', usedHint: !!(usedHint || reviewedBeforeAnswer), reviewedBeforeAnswer: !!reviewedBeforeAnswer,
      attemptCount: Math.max(1, int0(attemptCount) || 1), studentAnswer: studentAnswer == null ? undefined : String(studentAnswer).slice(0, 200),
      skillId: it.skillId, difficultyLevel: it.difficultyLevel, at: int0(at) } };
    const next = (session.questionIds || []).findIndex(id => !results[id]);
    return { ...session, results, currentIndex: next < 0 ? session.questionIds.length : next };
  }
  function sessionProgress(session) {
    const total = ((session && session.questionIds) || []).length;
    const answered = total ? session.questionIds.filter(id => session.results && session.results[id]).length : 0;
    return { answered, total, done: total > 0 && answered >= total };
  }
  /* 「完成今日最低練習」：預設＝每一題都答了 */
  function isSessionComplete(session, minRequired) {
    const p = sessionProgress(session);
    if (!p.total) return false;
    return p.answered >= Math.min(p.total, Math.max(1, int0(minRequired) || p.total));
  }
  function completeSession(session, at) {
    return session && !session.completed ? { ...session, completed: true, completedAt: int0(at) || Date.now() } : session;
  }
  /* 把這份 session 的每一題結果依序套進 skillProgress（回傳新的整張表；同一份重複套用請由呼叫端用 completed 擋住） */
  function applySessionToProgress(skillProgress, session) {
    const out = { ...(skillProgress || {}) };
    (session.questionIds || []).forEach(id => {
      const r = session.results && session.results[id]; if (!r) return;
      out[r.skillId] = calculateSkillUpdate({ previousProgress: out[r.skillId], skillId: r.skillId, domain: domainOfSkill(r.skillId),
        result: r.result, difficultyLevel: r.difficultyLevel, usedHint: r.usedHint, attemptCount: r.attemptCount, answeredAt: r.at });
    });
    return out;
  }

  /* ── 今天算不算完成、要不要點亮、舊簽到還能不能按 ───────────── */
  /* 規則：完成今日練習（或當天完成一項老師指定的完整任務）→ 點亮今天（寫進 checkin 的同一個日期欄位）。
     同一天只會點亮一次（日期是「有／沒有」的標記，重複寫沒有影響）；舊的簽到紀錄完全不動。 */
  function evaluateDailyCompletion({ session, checkinDates, today, homeworkDoneToday, cutoverDate, minRequired }) {
    const day = toDayKey(today == null ? Date.now() : today);
    const dates = checkinDates || {};
    /* 只有第 1 輪算「完成今日練習」；再練一輪的結果照樣更新熟練度與錯題，但不領獎 */
    const complete = !!(session && session.date === day && (session.round || 1) === 1 && (session.completed || isSessionComplete(session, minRequired))) || !!homeworkDoneToday;
    const alreadyLit = !!dates[day];
    return { complete, alreadyLit, light: complete && !alreadyLit, manualCheckinAllowed: isManualCheckinAllowed(day, cutoverDate) };
  }
  /* 改版日（含）之後不能再「按一下就簽到」；改版日之前的日子完全照舊 */
  function isManualCheckinAllowed(today, cutoverDate) {
    if (!cutoverDate) return true;
    return toDayKey(today) < toDayKey(cutoverDate);
  }

  /* 完成畫面要顯示的東西 */
  function summarizeSession({ session, skillProgress, today }) {
    const p = sessionProgress(session);
    const results = Object.keys((session && session.results) || {}).map(id => session.results[id]);
    const correct = results.filter(r => r.result === 'correct').length;
    const tomorrowEnd = endOfDay(addDays(toDayKey(today == null ? Date.now() : today), 1));
    const tomorrow = Object.keys(skillProgress || {}).map(id => normalizeSkill(skillProgress[id], id))
      .filter(s => s.nextReviewAt && s.nextReviewAt <= tomorrowEnd && (s.needsSupport || s.recentResults.slice(-1).some(r => r.result === 'wrong')));
    return { answered: p.answered, total: p.total, correct, wrong: results.length - correct, tomorrowReviewCount: tomorrow.length };
  }
  function addDays(day, n) { const d = _parseDay(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12).getTime(); }

  /* ── 資料太大怎麼辦：壓縮，不刪除 ─────────────────────────
     ⚠ 每個 skillId 的「熟練摘要」永遠保留（很久沒碰的熟練內容正是要安排長期確認的，刪掉就變成「從沒學過」）。
     太久沒碰、或超過 maxFull 個的，只把詳細的 recentResults／commonErrors 拿掉，留下精簡摘要。 */
  const SUMMARY_KEYS = ['skillId', 'domain', 'mastery', 'currentLevel', 'highestPassedLevel', 'totalCorrect', 'totalWrong', 'lastAnsweredAt', 'nextReviewAt', 'correctStreak', 'needsSupport', 'firstSeenAt'];
  function compactSkillProgress(skillProgress, { now, maxFull, coldAfterDays }) {
    const t = int0(now) || Date.now(); const keep = Math.max(20, int0(maxFull) || 400); const cold = (int0(coldAfterDays) || 120) * DAY_MS;
    const ids = Object.keys(skillProgress || {});
    const recentFirst = ids.slice().sort((a, b) => int0(skillProgress[b] && skillProgress[b].lastAnsweredAt) - int0(skillProgress[a] && skillProgress[a].lastAnsweredAt));
    const full = new Set(recentFirst.slice(0, keep));
    const out = {};
    ids.forEach(id => {
      const s = normalizeSkill(skillProgress[id], id);
      if (full.has(id) && !(s.lastAnsweredAt && t - s.lastAnsweredAt > cold)) { out[id] = skillProgress[id]; return; }
      const sum = {}; SUMMARY_KEYS.forEach(k => { sum[k] = s[k]; }); out[id] = sum;
    });
    return out;
  }

  return {
    DAY_MS, MIN_LEVEL, MAX_LEVEL, DEFAULT_LEVEL, V1_MAX_LEVEL, RECENT_MAX, WINDOW_MIN, DEFAULT_QUOTAS,
    dayKey, endOfDay, hash32, rng,
    vocabSkillId, grammarSkillId, domainOfSkill, questionIdOf, inferDifficultyLevel, normalizeSkill,
    reviewDays, calculateNextReviewDate, calculateNextDifficulty, calculateSkillUpdate, pooledAttempts,
    selectDailySkills, selectQuestionsForSkills, shouldRefillQuestionPool,
    selectFlashcardsToLearn, flashcardAdvice, updateFlashcardProgress,
    buildDailySession, applyAnswer, sessionProgress, isSessionComplete, completeSession, applySessionToProgress,
    evaluateDailyCompletion, isManualCheckinAllowed, summarizeSession, compactSkillProgress, resolveSkillId, LONG_GAP_DAYS,
  };
});
