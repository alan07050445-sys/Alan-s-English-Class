/* daily-pool.js — 每日練習的「題目池轉接器」（版本 B，v775）
 *
 * 把網站現有的單元（單字卡、填空、選擇題、打答案、單字測驗）轉成統一的題目：
 *   { questionId, skillId, domain, difficultyLevel, kind, typed, itemId, weekId, catId,
 *     q, options, correct, answer, accept, hint, explain, skillName }
 * ⭐ 這是轉接器，不是新題型：原本所有單元與單字卡都不動，這裡只「讀」。
 * ⭐ 純函式、不碰畫面與網路。同一題的選項用題號當種子打亂——重新整理看到的是同一個樣子。
 * ⭐ skillId：題目自己寫了（q.skillId／item.skillId）就優先用；只有沒寫才退回「領域＋單元名」或單字本身。
 *    （同一個文法單元裡不同能力，例如 grammar_past_regular／grammar_past_irregular，要分開記）
 * 不處理的：閱讀、作文、考卷、上傳、聽寫（要播放聲音，之後的畫面版本再接）、
 *    中翻英／改寫／換句型的打答案（要 AI 判斷，不是對答案）。
 */
(function (root, factory) {
  const core = (typeof module === 'object' && module.exports) ? require('./daily-core.js') : root.DailyCore;
  if (typeof module === 'object' && module.exports) module.exports = factory(core);
  else root.DailyPool = factory(core);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/^\s*[(（]?\d+[)）.、:：\s]+/, '').replace(/[^\p{L}\p{N}\s_]/gu, ' ').replace(/\s+/g, ' ').trim();
  const clean = (s) => String(s == null ? '' : s).trim();
  const domainOfCat = (catId) => (catId === 'vocab' || catId === 'ltvocab') ? 'vocab' : (catId === 'grammar' ? 'grammar' : 'other');
  const stripNum = (s) => String(s || '').replace(/^[(（]?\d+[)）.\s、：:]+\s*/, '');

  /* 用題號當種子，挑干擾選項並打亂——同一題永遠是同一個樣子 */
  function makeOptions(correctText, others, seedId, want) {
    const r = D.rng('opt|' + seedId);
    const seen = new Set([norm(correctText)]); const pool = [];
    others.forEach(o => { const k = norm(o); if (k && !seen.has(k)) { seen.add(k); pool.push(clean(o)); } });
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const opts = [clean(correctText)].concat(pool.slice(0, Math.max(1, (want || 4) - 1)));
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    return { options: opts, correct: opts.indexOf(clean(correctText)) };
  }
  const blankOut = (sentence, term) => {
    const s = String(sentence || ''), t = clean(term); if (!s || !t) return '';
    const i = s.toLowerCase().indexOf(t.toLowerCase());
    return i < 0 ? '' : s.slice(0, i) + '___' + s.slice(i + t.length);
  };
  const typedHint = (term) => { const t = clean(term); return t ? t[0] + ' ' + t.slice(1).replace(/[^\s]/g, '_').split('').join(' ') : ''; };

  function entry(base) {
    return Object.assign({ typed: false, options: null, correct: -1, answer: '', accept: [], hint: '', explain: '' }, base);
  }

  /* ── 各種單元 → 題目 ───────────────────────────────────── */
  function fromWordList(item, words, ctx) {
    /* words: [{ term, zh, example?, skillId? }]（單字卡的 cards 與單字測驗的 words 共用） */
    const list = words.filter(w => clean(w.term) && clean(w.zh));
    const out = [];
    if (list.length < 2) return out;
    list.forEach(w => {
      const skillId = D.resolveSkillId({ skillId: w.skillId || item.skillId, domain: 'vocab', answer: w.term });
      if (!skillId) return;
      const mk = (kind, level, extra) => entry(Object.assign({ questionId: D.questionIdOf(item.id, kind + '|' + w.term), skillId, domain: 'vocab', difficultyLevel: level, kind,
        itemId: item.id, weekId: ctx.weekId, catId: ctx.catId, skillName: w.term }, extra));
      const others = list.filter(x => x !== w);
      let id = D.questionIdOf(item.id, 'recognize|' + w.term);
      out.push(mk('recognize', 1, Object.assign({ q: clean(w.term), hint: 'Choose the correct meaning · 選出正確意思' }, makeOptions(w.zh, others.map(x => x.zh), id), { answer: clean(w.zh) })));
      id = D.questionIdOf(item.id, 'mc|' + w.term);
      out.push(mk('mc', 2, Object.assign({ q: clean(w.zh), hint: 'Choose the English word · 選出英文單字' }, makeOptions(w.term, others.map(x => x.term), id), { answer: clean(w.term) })));
      const blank = blankOut(w.example, w.term);
      if (blank) {
        id = D.questionIdOf(item.id, 'context|' + w.term);
        out.push(mk('context', 3, Object.assign({ q: blank, hint: 'Choose the word that fits · 選出適合的單字' }, makeOptions(w.term, others.map(x => x.term), id), { answer: clean(w.term) })));
      }
      out.push(mk('typed', 4, { typed: true, q: clean(w.zh) + (blank ? '\n' + blank : ''), answer: clean(w.term), accept: [clean(w.term)], hint: typedHint(w.term) }));
    });
    return out;
  }

  function fromItem(item, ctx) {
    if (!item || !item.id) return [];
    const catDomain = domainOfCat(ctx.catId);
    const unit = clean(item.group || item.title);
    if (item.type === 'flashcard') return fromWordList(item, (item.cards || []).map(c => ({ term: c.term, zh: c.zh, example: c.example, skillId: c.skillId })), ctx);
    if (item.type === 'vocab-quiz') return fromWordList(item, (item.words || []).map(w => ({ term: w.en, zh: w.zh, skillId: w.skillId })), ctx);
    const out = [];
    if (item.type === 'fillblank') {
      const qs = (item.questions || []).filter(q => q && clean(q.sentence) && clean(q.answer));
      if (qs.length < 2) return out;
      qs.forEach(q => {
        const skillId = D.resolveSkillId({ skillId: q.skillId || item.skillId, domain: catDomain, name: unit, answer: catDomain === 'vocab' ? q.answer : '' });
        if (!skillId) return;
        const id = D.questionIdOf(item.id, 'fill|' + q.sentence);
        out.push(entry(Object.assign({ questionId: id, skillId, domain: D.domainOfSkill(skillId), difficultyLevel: D.inferDifficultyLevel(q.difficultyLevel ? q : { difficultyLevel: item.difficultyLevel }), kind: 'mc',
          itemId: item.id, weekId: ctx.weekId, catId: ctx.catId, skillName: unit, q: stripNum(q.sentence), hint: 'Fill in the blank · 選出正確答案', answer: clean(q.answer), explain: clean(q.explain) },
          makeOptions(q.answer, qs.filter(x => x !== q).map(x => x.answer), id))));
      });
      return out;
    }
    if (item.type === 'quiz') {
      (item.questions || []).forEach(q => {
        const opts = (q && q.options || []).map(clean).filter(Boolean);
        if (!q || !clean(q.q || q.text) || opts.length < 2) return;
        const ci = typeof q.answer === 'number' ? q.answer : opts.indexOf(clean(q.answer));
        if (!(ci >= 0 && ci < opts.length)) return;
        const skillId = D.resolveSkillId({ skillId: q.skillId || item.skillId, domain: catDomain, name: unit });
        if (!skillId) return;
        const id = D.questionIdOf(item.id, 'quiz|' + (q.q || q.text));
        out.push(entry(Object.assign({ questionId: id, skillId, domain: D.domainOfSkill(skillId), difficultyLevel: D.inferDifficultyLevel(q.difficultyLevel ? q : { difficultyLevel: item.difficultyLevel }), kind: 'mc',
          itemId: item.id, weekId: ctx.weekId, catId: ctx.catId, skillName: unit, q: stripNum(q.q || q.text), answer: opts[ci], explain: clean(q.explain) },
          makeOptions(opts[ci], opts.filter((_, i) => i !== ci), id, opts.length))));
      });
      return out;
    }
    /* 打答案：只收「對答案就好」的（單句填空、單字）；中翻英／改寫／換句型要 AI 判斷，不收 */
    if (item.type === 'type-answer' && (!item.variant || item.variant === 'fill' || item.variant === 'word')) {
      (item.pairs || []).forEach(p => {
        if (!p || !clean(p.prompt) || !clean(p.answer)) return;
        const skillId = D.resolveSkillId({ skillId: p.skillId || item.skillId, domain: catDomain === 'other' ? 'grammar' : catDomain, name: unit, answer: catDomain === 'vocab' ? p.answer : '' });
        if (!skillId) return;
        out.push(entry({ questionId: D.questionIdOf(item.id, 'type|' + p.prompt), skillId, domain: D.domainOfSkill(skillId), difficultyLevel: 4, kind: 'typed', typed: true,
          itemId: item.id, weekId: ctx.weekId, catId: ctx.catId, skillName: unit, q: stripNum(p.prompt), answer: clean(p.answer), accept: [clean(p.answer)],
          caseSensitive: !!item.caseSensitive, explain: clean(p.explain) }));
      });
      return out;
    }
    return out;
  }

  /* ── 整個年級的題目池 ───────────────────────────────────── */
  function weekIdsFor(weeks, weekOrder, currentWeekId, maxWeeks) {
    const order = (weekOrder && weekOrder.length ? weekOrder : Object.keys(weeks || {})).filter(id => weeks && weeks[id]);
    const at = order.indexOf(currentWeekId);
    if (at < 0) return currentWeekId && weeks && weeks[currentWeekId] ? [currentWeekId] : order.slice(-maxWeeks).reverse();
    return order.slice(Math.max(0, at - maxWeeks + 1), at + 1).reverse();      // 本週在前、往前推
  }
  function buildQuestionPool({ weeks, weekOrder, currentWeekId, maxWeeks }) {
    const out = []; const seen = new Set();
    weekIdsFor(weeks, weekOrder, currentWeekId, Math.max(1, maxWeeks || 8)).forEach(wid => {
      const w = weeks[wid]; if (!w || !w.items) return;
      Object.keys(w.items).forEach(catId => (w.items[catId] || []).forEach(item => {
        fromItem(item, { weekId: wid, catId }).forEach(q => { if (!seen.has(q.questionId)) { seen.add(q.questionId); out.push(q); } });
      }));
    });
    return out;
  }
  const skillsOf = (pool) => { const m = new Map(); pool.forEach(q => { if (!m.has(q.skillId)) m.set(q.skillId, { skillId: q.skillId, domain: q.domain }); }); return Array.from(m.values()); };

  /* 本週內容的知識點 */
  function currentWeekSkills({ weeks, weekId }) {
    const w = weeks && weeks[weekId]; if (!w || !w.items) return [];
    const pool = []; Object.keys(w.items).forEach(catId => (w.items[catId] || []).forEach(it => fromItem(it, { weekId, catId }).forEach(q => pool.push(q))));
    return skillsOf(pool);
  }
  /* 老師指定、還沒完成的作業（含前幾週沒補完的）。⚠ 每日練習不會把作業標成完成——這裡只是「優先練這些作業涵蓋的知識點」 */
  function homeworkAssignments({ weeks, weekOrder, currentWeekId, qmProg, maxWeeks }) {
    const out = [];
    weekIdsFor(weeks, weekOrder, currentWeekId, Math.max(1, maxWeeks || 8)).forEach(wid => {
      const w = weeks[wid]; if (!w || !w.items || !w.homework) return;
      Object.keys(w.items).forEach(catId => (w.items[catId] || []).forEach(item => {
        const hw = w.homework[item.id]; if (!hw) return;
        const p = qmProg && qmProg[wid + '_' + item.id];
        const completed = !!(p && p.done);
        skillsOf(fromItem(item, { weekId: wid, catId })).forEach(s => out.push({ skillId: s.skillId, domain: s.domain, dueDate: hw.dueDate || '', itemId: item.id, weekId: wid, completed }));
      }));
    });
    return out;
  }
  /* 錯題 → 知識點：用題目文字／答案對回題目池（對不上的略過） */
  function mistakeSkills({ progressItems, pool }) {
    const byItem = new Map();
    pool.forEach(q => { const k = q.itemId; if (!byItem.has(k)) byItem.set(k, []); byItem.get(k).push(q); });
    const out = new Map();
    Object.keys(progressItems || {}).forEach(key => {
      const p = progressItems[key]; const wq = p && p.wrongQuestions; if (!Array.isArray(wq) || !wq.length) return;
      const cands = [key.slice(key.indexOf('_') + 1), key.slice(key.lastIndexOf('_') + 1)];
      const list = cands.map(c => byItem.get(c)).find(Boolean); if (!list) return;
      const at = Number(p.ts || p.done || 0) || 0;
      wq.forEach(w => {
        const q1 = norm((w && w.q || '').replace(/^🔊\s*聽音選字：/, '')), a1 = norm(w && w.answer);
        const hit = list.find(e => norm(e.q) === q1 || (e.kind !== 'mc' && e.kind !== 'context' && (norm(e.answer) === q1 || norm(e.answer) === a1))
          || (e.kind === 'recognize' && norm(e.q) === q1) || (e.kind === 'mc' && e.domain === 'vocab' && norm(e.answer) === a1));
        if (hit && (!out.has(hit.skillId) || out.get(hit.skillId).at < at)) out.set(hit.skillId, { skillId: hit.skillId, domain: hit.domain, at });
      });
    });
    return Array.from(out.values()).sort((a, b) => b.at - a.at);
  }
  /* 單字卡：本週先、再往前；每組給 { id, title, weekId, terms:[{term, skillId}] }（新單字先看的候選） */
  function flashcardGroups({ weeks, weekOrder, currentWeekId, maxWeeks }) {
    const out = [];
    weekIdsFor(weeks, weekOrder, currentWeekId, Math.max(1, maxWeeks || 8)).forEach(wid => {
      const w = weeks[wid]; if (!w || !w.items) return;
      Object.keys(w.items).forEach(catId => (w.items[catId] || []).forEach(it => {
        if (!it || it.type !== 'flashcard' || !(it.cards || []).length) return;
        const terms = it.cards.filter(c => clean(c.term)).map(c => ({ term: clean(c.term), skillId: D.resolveSkillId({ skillId: c.skillId, domain: 'vocab', answer: c.term }) })).filter(t => t.skillId);
        if (terms.length) out.push({ id: it.id, title: clean(it.title), weekId: wid, catId, terms });
      }));
    });
    return out;
  }
  /* 判分：選擇題比較選的位置；打字題忽略大小寫／標點（老師標了大小寫是考點的單元才區分） */
  function checkAnswer(q, given) {
    if (!q) return false;
    if (!q.typed) return Number(given) === q.correct;
    const f = (s) => { const t = String(s == null ? '' : s).trim().replace(/\s+/g, ' '); return q.caseSensitive ? t : t.toLowerCase(); };
    const g = f(String(given).trim().replace(/[.!?]+$/, ''));
    return !!g && (q.accept && q.accept.length ? q.accept : [q.answer]).some(a => f(String(a).trim().replace(/[.!?]+$/, '')) === g);
  }

  return { fromItem, buildQuestionPool, currentWeekSkills, homeworkAssignments, mistakeSkills, flashcardGroups, checkAnswer, makeOptions, domainOfCat, weekIdsFor, skillsOf };
});
