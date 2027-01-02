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
  const MAX_PER_DAY = 3;                      // v807：2→3（做完的單元也可以「再練一組」，跟挑戰共用）
  const REVIEW_MAX = 2;                       // 複習前幾週單字，每天幾次（另外算）
  const WANT = 10, MIN_OK = 6;
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const p2 = (n) => String(n).padStart(2, '0');
  const dayStamp = (ts) => { const d = new Date(ts); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`; };

  /* 進度裡的 key：`<週次>_chal-<日期>-<第幾輪>`。不會跟任何單元 id 撞（單元 id 沒有 chal- 開頭的）。 */
  const keyOf = (weekId, ts, n) => `${weekId}_chal-${dayStamp(ts)}-${n}`;
  function roundsToday(progress, weekId, ts, tag) {
    const pre = `${weekId}_chal-${dayStamp(ts)}-${tag || ''}`;
    return Object.keys(progress || {}).filter(k => k.startsWith(pre) && /^\d+$/.test(k.slice(pre.length))).length;   // …-1-r1＝換一組的、…-b1＝複習的，都不算挑戰的輪數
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
        const t = clean(it.aiTopic || String(it.title || '').replace(TYPE_TAIL, '')); if (t) topics.add(t);   // v808：字根單元自己寫好「字根＝意思（例字）」
        (it.questions || []).slice(0, 2).forEach(q => { const s = clean(q && (q.sentence || q.q || q.text)); if (s && samples.length < 8) samples.push(s); });
      }
    }));
    return { words: words.slice(0, 40), topics: Array.from(topics).slice(0, 8), samples };
  }
  const enough = (src) => !!src && (src.words.length >= 4 || src.topics.length >= 1);

  const GRADE = { g1: 'Grade 1 (age 7)', g2: 'Grade 2 (age 8)', g3: 'Grade 3 (age 9, CEFR A1)', g4: 'Grade 4 (age 10, CEFR A1-A2)', g5: 'Grade 5 (age 11, CEFR A2)', g6: 'Grade 6 (age 12, CEFR A2)' };
  /* v803：難度可以選。1＝難一點（原本那一種）、2＝超難。超難也只用列出來的字和文法，難在句子和辨析，不是超出範圍。 */
  /* v807：做過的題目不要再出（這個單元本來的題目＋最近 AI 出過的）。提示詞講一次，程式再擋一次。 */
  const qKey = (q) => String(q || '').toLowerCase().replace(/[^a-z0-9一-鿿]+/g, ' ').trim();
  const dropSeen = (qs, avoid) => { const s = new Set((avoid || []).map(qKey)); return (qs || []).filter(x => !s.has(qKey(x.q))); };
  /* 最近出過的裡面，跟這次的字有關的才要提醒（不然提示詞太長） */
  function avoidFor(src, asked, n) {
    const ws = ((src && src.words) || []).map(w => w.term.toLowerCase());
    const hit = (q) => !ws.length || ws.some(w => String(q).toLowerCase().includes(w));
    return Array.from(new Set(((src && src.avoid) || []).concat((asked || []).filter(hit)))).filter(q => String(q).length >= 12).slice(-(n || 24));
  }
  /* v807 複習前幾週的單字：從這學期、這一週以前的單字卡挑 n 個。
     常錯的、離現在越久的先；三天內複習過的排最後；同一個單元最多 4 個（不要整組都是同一課）。
     cards＝[{ term, zh, def, unit, ago }]；wrong＝{ 字: 錯幾次 }；seen＝{ 字: 上次複習的時間 } */
  function pickReview({ cards, wrong, seen, now, n }) {
    const uniq = new Map();
    (cards || []).forEach(c => { const k = clean(c && c.term).toLowerCase(); if (k && (clean(c.zh) || clean(c.def)) && !uniq.has(k)) uniq.set(k, c); });
    const h = (s) => { let x = 7; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return (x % 97) / 97; };
    const list = Array.from(uniq, ([k, c]) => {
      const t = (seen || {})[k], days = t ? (now - t) / 86400000 : 99;
      return { c, s: Math.min(4, (wrong || {})[k] || 0) * 3 + Math.min(6, c.ago || 0) * 0.5 + (t ? Math.min(3, days / 7) : 3) - (days < 3 ? 30 : 0) + h(k + dayStamp(now)) };
    }).sort((a, b) => b.s - a.s);
    const out = [], per = {};
    for (const cap of [4, 99]) for (const x of list) {
      if (out.length >= (n || 8)) break;
      if (out.includes(x.c) || (per[x.c.unit] || 0) >= cap) continue;
      per[x.c.unit] = (per[x.c.unit] || 0) + 1; out.push(x.c);
    }
    return out;
  }
  const LEVELS = [{ id: 1, zh: '難一點' }, { id: 2, zh: '超難' }];
  /* v807 看作答時間判斷（Alan：「學生亂做→同難度重出一組；真的太難→下一組降一級」）。
     runs＝每題第一次作答 [{ ms, ok, text }]；text＝題目＋選項，字越多需要的時間越久。
     'rush' 亂做：錯的題目大多是「還沒讀完就按了」（答得快但答對＝會，不算）
     'hard' 太難：有花時間、但不到 60 分　'ok' 其他　※ 量到的題數不到一半（中途回來續做）就不判斷 */
  const needMs = (text) => {
    const t = String(text || ''), en = (t.match(/[A-Za-z']+/g) || []).length, zh = (t.match(/[一-鿿]/g) || []).length;
    return Math.min(6000, Math.max(1500, en * 120 + zh * 60));
  };
  function judgeRun(runs, total) {
    const r = (runs || []).filter(x => x && x.ms >= 0), n = total || r.length;
    if (!n || r.length < Math.max(3, n / 2)) return 'ok';
    const bad = r.filter(x => !x.ok), pct = (r.length - bad.length) / r.length;
    if (pct >= 0.8) return 'ok';
    const fast = bad.filter(x => x.ms < needMs(x.text)).length;
    if (bad.length >= 2 && fast / bad.length >= 0.6) return 'rush';
    return pct < 0.6 ? 'hard' : 'ok';
  }
  const MIN_LEVEL = -1;                       // -1＝比作業簡單、0＝跟作業一樣（只有重出時會用到，學生選不到）
  const levelZh = (l) => ({ '-1': '簡單一點', 0: '跟作業一樣' }[l] || (LEVELS.find(x => x.id === l) || LEVELS[0]).zh);
  const nextLevel = (verdict, level) => (verdict === 'hard' ? Math.max(MIN_LEVEL, level - 1) : level);
  const REDO_MAX = 4;                         // 每人每天最多重出幾組（AI 要錢，也免得一直刷）
  const HARD = {
    '-1': { step: 'ONE STEP EASIER than normal homework (this student found the homework too hard)', max: 10,
      means: 'it is NOT hard: very short sentences, one clear clue, one word at a time; wrong options that are clearly different in meaning.' },
    0: { step: 'AT THE SAME LEVEL as normal homework', max: 15,
      means: 'it is NOT extra hard: short clear sentences that test the meaning and everyday use of the listed words, with a clear clue.' },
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
  function makePrompt({ grade, src, n, level, avoid }) {
    const k = n || WANT, hard = HARD[level] || HARD[1];
    const system = `You write ${level <= 0 ? 'PRACTICE questions for a Taiwanese elementary student who needs another try at' : 'CHALLENGE questions for a Taiwanese elementary student who has already finished'} this week's homework.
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
      (avoid || []).length ? 'The student has ALREADY done these questions. Do not repeat them or just change one word; use different sentences and situations:\n' + avoid.map(q => '- ' + clean(q).slice(0, 140)).join('\n') : '',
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
  /* v859「額外單字」不考（Alan）：系統自己挑字時跳過；學生自己點進那一組練不受影響 */
  const isExtra = (it) => /額外單字/.test(String((it && it.title) || ''));
  function subjectSources({ weeks, weekIds, cats, skipExtra }) {
    const out = [];
    (cats || []).forEach(c => {
      for (const wid of (weekIds || [])) {
        const list = ((((weeks || {})[wid] || {}).items || {})[c.id] || []).filter(it => !(skipExtra && isExtra(it)));
        if (!list.length) continue;
        const src = sourceOf({ items: { [c.id]: list } });
        if (enough(src)) { out.push({ id: c.id, title: c.titleZh || c.title, wid, src }); return; }
      }
    });
    return out;
  }

  return { isExtra, REVIEW_MAX, dropSeen, avoidFor, pickReview, needMs, judgeRun, nextLevel, levelZh, REDO_MAX, keepForSource, LEVELS, subjectSources, MAX_PER_DAY, WANT, MIN_OK, keyOf, roundsToday, sourceOf, enough, makePrompt, checkOne, parse, solvePrompt, parseSolved, keepSolved, shuffle, dayStamp };
});
