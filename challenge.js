/* challenge.js — v793 🚀 挑戰更難的（Alan 2026-12-12：「做完之後想要挑戰更難的，有沒有辦法直接出題？」）
 *
 * 本週作業全部做完 → 大廳出現「🚀 挑戰更難的」→ AI 用「這週教過的單字與文法」現場出 10 題、難一級的選擇題。
 *   ① 只給 AI 這週的字與主題（不讓它自己發明範圍）
 *   ② 程式逐題檢查格式（四個不同選項、答案在選項裡、題目不會直接洩漏答案…），不合格的丟掉
 *   ③ 再叫 AI「不看答案」自己解一次，解出來跟答案不一樣的也丟掉（AI 出錯最常見的就是答案標錯）
 *   ④ 剩不到 6 題就不出（寧可說「這次出不好」，也不給小朋友錯的題目）
 * 每人每天最多 2 輪；80 分以上 +3 顆星（data.js AUTO_STAR_KIND.challenge）；學生可以按「這題怪怪的」。
 * 這支檔案只有純函式（有測試）；畫面在 components-quiz-mode.jsx 的 ChallengePlayer。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChallengeCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_PER_DAY = 2;
  const WANT = 10, MIN_OK = 6;
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const p2 = (n) => String(n).padStart(2, '0');
  const dayStamp = (ts) => { const d = new Date(ts); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`; };

  /* 進度裡的 key：`<週次>_chal-<日期>-<第幾輪>`。不會跟任何單元 id 撞（單元 id 沒有 chal- 開頭的）。 */
  const keyOf = (weekId, ts, n) => `${weekId}_chal-${dayStamp(ts)}-${n}`;
  function roundsToday(progress, weekId, ts) {
    const pre = `${weekId}_chal-${dayStamp(ts)}-`;
    return Object.keys(progress || {}).filter(k => k.startsWith(pre)).length;
  }

  /* 這週教過什麼：單字（含中文、例句）、文法與字詞的主題。 */
  const TYPE_TAIL = /\s*[·・|｜]\s*[^·・|｜]*$/;
  function sourceOf(week) {
    const words = [], seen = new Set(), topics = new Set(), samples = [];
    const addW = (term, zh, example) => {
      const t = clean(term); if (!t || seen.has(t.toLowerCase())) return;
      seen.add(t.toLowerCase()); words.push({ term: t, zh: clean(zh), example: clean(example) });
    };
    Object.entries((week && week.items) || {}).forEach(([cat, list]) => (list || []).forEach(it => {
      if (!it) return;
      if (it.type === 'flashcard') (it.cards || []).forEach(c => addW(c.term, c.zh, c.example));
      if (it.type === 'vocab-quiz') (it.words || []).forEach(w => addW(w.en, w.zh));
      if (cat === 'grammar' || cat === 'word') {
        const t = clean(String(it.title || '').replace(TYPE_TAIL, '')); if (t) topics.add(t);
        (it.questions || []).slice(0, 2).forEach(q => { const s = clean(q && (q.sentence || q.q || q.text)); if (s && samples.length < 8) samples.push(s); });
      }
    }));
    return { words: words.slice(0, 40), topics: Array.from(topics).slice(0, 8), samples };
  }
  const enough = (src) => !!src && (src.words.length >= 4 || src.topics.length >= 1);

  const GRADE = { g1: 'Grade 1 (age 7)', g2: 'Grade 2 (age 8)', g3: 'Grade 3 (age 9, CEFR A1)', g4: 'Grade 4 (age 10, CEFR A1-A2)', g5: 'Grade 5 (age 11, CEFR A2)', g6: 'Grade 6 (age 12, CEFR A2)' };
  /* v803：難度可以選。1＝難一點（原本那一種）、2＝超難。超難也只用列出來的字和文法，難在句子和辨析，不是超出範圍。 */
  const LEVELS = [{ id: 1, zh: '難一點' }, { id: 2, zh: '超難' }];
  const HARD = {
    1: { step: 'ONE STEP HARDER than normal homework', max: 25,
      means: 'the word in a new, longer sentence; distractors that look or sound similar; spot the sentence with the mistake; choose the best word for the context.' },
    2: { step: 'TWO STEPS HARDER than normal homework (this student chose the hardest level)', max: 32,
      means: 'longer sentences with two clauses where a clue in one clause decides the answer in the other; two listed words that are easy to confuse; find the ONE correct (or the ONE incorrect) sentence among four similar sentences; the correct form of a listed word. The sentence must contain a clear clue that makes exactly one option right. A correct/incorrect-sentence question must turn on a clear grammar or word-form mistake, or a word whose meaning plainly contradicts the sentence — never on what is merely unusual or unlikely.' },
  };
  /* v804：只有單字（沒有文法主題）時不准出「哪一句對／哪一句有錯」——句子文法都對、只差意思合不合理，
     AI 常出成兩個都說得通（12/16 實測：小龍蝦 burrowed in shallow water 算錯？）。提示詞講了不一定聽，spotSentence 再擋一次。 */
  const NO_SPOT = 'Do NOT write "which sentence is correct / incorrect / has a mistake" questions: with vocabulary only, they end up with more than one true answer.';
  const spotSentence = (q) => /\b(which|find|choose|pick|spot)\b[^.?!:]*\bsentences?\b[^.?!:]*\b(correct(ly)?|incorrect(ly)?|mistakes?|wrong|errors?|right|true)\b|\b(correct|incorrect|wrong)\s+sentence\b/i.test(String(q || ''));
  const keepForSource = (qs, src) => (src && src.topics.length ? qs : (qs || []).filter(x => !spotSentence(x.q)));
  function makePrompt({ grade, src, n, level }) {
    const k = n || WANT, hard = HARD[level] || HARD[1];
    const system = `You write CHALLENGE questions for a Taiwanese elementary student who has already finished this week's homework.
Student: ${GRADE[grade] || GRADE.g4}. Make the questions ${hard.step}, but only with what is listed below.
Hard means: ${hard.means}
Every question tests ENGLISH only (word meaning, word form, grammar, which word fits): it must be answerable from the sentence itself.
The question text must say exactly what to do, e.g. 'What does "floods" mean in this sentence? …' or 'Choose the word that fits: …' — never just a sentence with no task.
Never ask about facts from the reading or the world (what an animal does, what two things have in common) — those have more than one true answer.
Not allowed: words or grammar the list does not contain, trick questions, more than one option that could be correct, culture or trivia knowledge.
${src.topics.length ? '' : NO_SPOT + '\n'}Every question has exactly 4 options and exactly 1 correct answer. Keep sentences under ${hard.max} words, everyday topics (school, family, pets, food, sports).
"explain" is Traditional Chinese, under 30 characters, says why the answer is right.
Output ONLY JSON: {"questions":[{"q":"...","options":["...","...","...","..."],"answer":0,"explain":"..."}]}`;
    const user = [
      src.words.length ? 'This week\'s words:\n' + src.words.map(w => `- ${w.term}${w.zh ? ' (' + w.zh + ')' : ''}${w.example ? ' e.g. ' + w.example : ''}`).join('\n') : '',
      src.topics.length ? 'Grammar / word-study topics this week:\n' + src.topics.map(t => '- ' + t).join('\n') : '',
      src.samples.length ? 'Sample homework sentences (style reference, do not copy):\n' + src.samples.map(s => '- ' + s).join('\n') : '',
      `Write ${k} questions. Mix words and topics.`,
    ].filter(Boolean).join('\n\n');
    return { system, user };
  }

  const stripFence = (t) => String(t || '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  /* 一題合不合格（程式擋得掉的錯都在這裡擋） */
  function checkOne(x) {
    if (!x || typeof x !== 'object') return null;
    const q = clean(x.q), opts = Array.isArray(x.options) ? x.options.map(clean) : [];
    const a = Number(x.answer);
    if (q.length < 8 || q.length > 400) return null;
    if (opts.length !== 4 || opts.some(o => !o || o.length > 120)) return null;
    if (new Set(opts.map(o => o.toLowerCase().replace(/[.!?]+$/, ''))).size !== 4) return null;   // 四個選項都要不一樣
    if (!Number.isInteger(a) || a < 0 || a > 3) return null;
    const ans = opts[a];
    /* 單字題的答案直接出現在題目裡＝送分題（例：「brave 是什麼意思？ brave」） */
    if (!/\s/.test(ans) && ans.length > 2 && new RegExp('\\b' + ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(q.replace(/_{2,}/g, ' '))) return null;
    if (/all of the above|none of the above|以上皆是|以上皆非/i.test(opts.join(' '))) return null;
    return { q, options: opts, answer: a, explain: clean(x.explain).slice(0, 60) };
  }
  function parse(text) {
    let o; try { o = JSON.parse(stripFence(text)); } catch (e) { return []; }
    const list = Array.isArray(o) ? o : (o && Array.isArray(o.questions) ? o.questions : []);
    const out = [], seen = new Set();
    list.forEach(x => { const c = checkOne(x); if (c && !seen.has(c.q.toLowerCase())) { seen.add(c.q.toLowerCase()); out.push(c); } });
    return out;
  }

  /* ③ 第二次：不給答案，叫 AI 自己解 */
  function solvePrompt(qs) {
    return {
      system: 'You are taking an English test for elementary students. For each question choose the single best option. If more than one option could be correct, or the question needs facts outside the sentence, answer -1 for it. Output ONLY JSON: {"answers":[0,2,...]} (0-based index, same order as the questions).',
      user: qs.map((x, i) => `${i + 1}. ${x.q}\n` + x.options.map((o, j) => `   ${j}) ${o}`).join('\n')).join('\n\n'),
    };
  }
  function parseSolved(text, n) {
    let o; try { o = JSON.parse(stripFence(text)); } catch (e) { return null; }
    const a = Array.isArray(o) ? o : (o && o.answers);
    if (!Array.isArray(a) || a.length !== n) return null;
    return a.map(Number);
  }
  const keepSolved = (qs, answers) => (answers ? qs.filter((x, i) => answers[i] === x.answer) : []);

  /* 選項打亂（AI 很愛把答案放第一個）；同一個種子永遠同一個順序 */
  function shuffle(x, seed) {
    let h = 2166136261; const s = String(seed) + '|' + x.q;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    const idx = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return { ...x, options: idx.map(i => x.options[i]), answer: idx.indexOf(x.answer) };
  }

  /* v803：挑戰可以選科目。這週那一科沒有內容 → 往前找最近一週有的（同學期、最多 8 週，weekIds 由新到舊，畫面那邊先濾好）。 */
  function subjectSources({ weeks, weekIds, cats }) {
    const out = [];
    (cats || []).forEach(c => {
      for (const wid of (weekIds || [])) {
        const list = (((weeks || {})[wid] || {}).items || {})[c.id];
        if (!list || !list.length) continue;
        const src = sourceOf({ items: { [c.id]: list } });
        if (enough(src)) { out.push({ id: c.id, title: c.titleZh || c.title, wid, src }); return; }
      }
    });
    return out;
  }

  return { keepForSource, LEVELS, subjectSources, MAX_PER_DAY, WANT, MIN_OK, keyOf, roundsToday, sourceOf, enough, makePrompt, checkOne, parse, solvePrompt, parseSolved, keepSolved, shuffle, dayStamp };
});
