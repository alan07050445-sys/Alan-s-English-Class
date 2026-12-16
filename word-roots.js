/* word-roots.js — v808 🌱 Word Study 的「字根」路線（Alan 2026-12-16）
 *
 * 字根的意思**只用老師（學校）給的**，AI 不准改；AI 只負責想例字、英文解釋、句子。
 *   ① 老師打 terr = land（後面可以接課本的字）
 *   ② AI 想例字 → 程式檢查（有沒有那個字根、句子有沒有洩漏答案…）
 *   ③ 再叫 AI 不看答案驗一次：這個字真的是從這個字根來的嗎（terrible 不是 terr＝land）、句子會不會有兩個答案
 *   ④ 題目全部由程式組，錯誤選項用這次教的其他字根（Alan：aquatic → land／pull／water／words）
 * 關卡：先學一下 → 字根配意思 → 看單字選意思 → 猜新單字 → 放進句子 → 造句 → 總測驗
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WordRoots = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const low = (s) => clean(s).toLowerCase();
  const isRootTopic = (t) => /\broots?\b|字根/i.test(String(t || ''));

  /* 「terr = land: territory, terrain」一行一個；字根可以寫兩種拼法 dict/dic */
  function parseRoots(text) {
    const out = [], bad = [], seen = new Set();
    String(text || '').split(/\n+/).map(clean).filter(Boolean).forEach(line => {
      const m = line.match(/^([A-Za-z][A-Za-z\/,\s-]*?)-?\s*[=＝:：]\s*(.+)$/);
      if (!m) { bad.push(line); return; }
      const forms = m[1].split(/[\/,\s]+/).map(x => low(x).replace(/-/g, '')).filter(x => x.length >= 2);
      const i = m[2].search(/[:：]/);
      const meaning = clean(i >= 0 ? m[2].slice(0, i) : m[2]).replace(/[.;；。]+$/, '');
      const words = i >= 0 ? m[2].slice(i + 1).split(/[,，、;；]+/).map(low).filter(x => /^[a-z][a-z'-]+$/.test(x)) : [];
      if (!forms.length || !meaning || seen.has(forms[0])) { bad.push(line); return; }
      seen.add(forms[0]); out.push({ root: forms[0], forms, meaning, words });
    });
    return { roots: out, bad };
  }
  /* aqua → aquifer 也算：母音結尾的字根可以少最後一個母音 */
  const formsOf = (r) => r.forms.concat(r.forms.filter(f => f.length >= 4 && /[aeiou]$/.test(f)).map(f => f.slice(0, -1)));
  const hasRoot = (w, r) => formsOf(r).some(f => low(w).includes(f));

  /* 適合小學生的例字（| 後面兩個比較難，拿來「猜新單字」）。AI 自己挑會挑到 indict、edict 這種（12/16 實測）。
     ⚠ 只有字，不含意思——意思一律用老師打的。 */
  const BANK = {
    terr: 'territory terrain terrace terrarium | subterranean extraterrestrial', tract: 'tractor attract subtract distract | extract retract',
    dict: 'dictionary predict dictate prediction | contradict unpredictable', aqua: 'aquarium aquatic aquamarine aqueduct | aquanaut aquifer', rupt: 'erupt interrupt disrupt eruption | rupture bankrupt',
    port: 'transport import export portable | deport porter', spect: 'inspect spectator respect inspector | spectacle spectacular', struct: 'construct structure instruct instructor | destruction reconstruct',
    scrib: 'scribble describe inscribe subscribe | scribe transcribe', script: 'script description manuscript prescription | postscript inscription', vis: 'vision visible visit invisible | visual supervisor',
    aud: 'audio audience audible auditorium | audition inaudible', form: 'form uniform transform formation | reform deform', ject: 'reject inject eject projector | injection interject', mit: 'submit permit transmit admit | emit omit',
    ped: 'pedal pedestrian centipede pedestal | pedometer pedicure', mob: 'mobile automobile mobility immobile | mobilize immobilize', min: 'minimum miniature minus minor | minimize minority',
    bio: 'biology biography biologist antibiotic | autobiography symbiotic', graph: 'photograph autograph paragraph graph | calligraphy seismograph', phon: 'telephone microphone headphones phonics | symphony megaphone', scope: 'telescope microscope stethoscope periscope | kaleidoscope gyroscope',
    tele: 'telephone television telescope telegraph | teleport telecast', photo: 'photograph photographer photocopy photo | photosynthesis photogenic', therm: 'thermometer thermal thermos thermostat | exothermic hypothermia', auto: 'automatic automobile autograph autobiography | autopilot automated',
    micro: 'microscope microphone microwave microbe | microchip microscopic', meter: 'thermometer centimeter speedometer kilometer | barometer odometer', astro: 'astronaut astronomy astronomer astrology | astrophysics astrodome', geo: 'geography geology geometry geologist | geothermal geode', hydr: 'hydrant dehydrated hydrate hydroelectric | hydroplane hydroponics',
  };
  const suggest = (r) => { const k = r.forms.concat(r.forms.map(f => f.slice(0, -1))).find(f => BANK[f]) || Object.keys(BANK).find(b => r.root.startsWith(b) && r.root.length - b.length <= 1);
    const [a, b] = k ? BANK[k].split('|').map(x => x.trim().split(/\s+/)) : [[], []]; return { a, b }; };
  function makePrompt({ roots, grade, note }) {
    return {
      system: `You help a Taiwanese elementary teacher (Grade ${String(grade || 'g4').replace(/\D/g, '') || 4}) teach word roots.
For EACH root give 6 real, common English words that truly come from that root (etymology, not just the same letters: "terrible" does NOT come from terr = land).
First 4 ("new": false) are the easiest and most useful; last 2 ("new": true) are a little harder, for "guess the meaning from the root" practice. Never repeat a word.
If the teacher lists words for a root, they must be included and come first. Then use the suggested words. Only if there are no suggestions choose your own: words a 10-year-old English learner could meet in a school reading book (no law, business or academic words).
def: what the word means in simple English, under 12 words, must NOT contain the word itself. Where natural, use the root's meaning in it.
zh: Traditional Chinese meaning, short.
s: one sentence under 14 words with ___ where the word goes. The sentence has a clear clue, only this word fits, the word itself is not written in it. Use the exact form given in w (no added -s, -ed, -ing), so the sentence must be grammatical with that exact form.
Never change the meaning of the roots. Everyday topics for children.
Output ONLY JSON: {"words":[{"root":"aqua","w":"aquatic","new":false,"def":"...","zh":"...","s":"..."}]}`,
      user: 'Roots (meanings come from the school book):\n' + roots.map(r => `- ${r.forms.join('/')} = ${r.meaning}${r.words.length ? ' ; teacher words: ' + r.words.join(', ') : ''}${suggest(r).a.length ? ` ; suggested: ${suggest(r).a.join(', ')} ; suggested new: ${suggest(r).b.join(', ')}` : ''}`).join('\n')
        + (clean(note) ? '\n\nTeacher note: ' + clean(note).slice(0, 400) : ''),
    };
  }
  const json = (t) => { try { return JSON.parse(String(t || '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()); } catch (e) { return null; } };

  function parseWords(text, roots) {
    const o = json(text), list = Array.isArray(o) ? o : (o && o.words) || [], out = [], seen = new Set();
    list.forEach(x => {
      const w = low(x && x.w), r = roots.find(k => k.forms.includes(low(x && x.root).replace(/-/g, '')));
      if (!r || !/^[a-z][a-z'-]{2,}$/.test(w) || seen.has(w) || !hasRoot(w, r)) return;
      const def = clean(x.def).replace(/\.$/, ''), s = clean(x.s).replace(/_{2,}/g, '___');
      if (!def || def.length > 110 || low(def).split(/[^a-z'-]+/).includes(w)) return;
      const okS = (s.match(/___/g) || []).length === 1 && s.length <= 140 && !low(s).split(/[^a-z'-]+/).includes(w);
      seen.add(w);
      out.push({ root: r.root, w, def, zh: clean(x.zh).slice(0, 24), s: okS ? s : '', isNew: !!x.new && !r.words.includes(w) });
    });
    return out;
  }

  let rng = Math.random;
  const setRandom = (f) => { rng = f || Math.random; };
  const mix = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const withAns = (right, wrongs) => { const o = mix([right].concat(wrongs)); return { options: o, answer: o.indexOf(right) }; };
  const FILL = ['write', 'see', 'life', 'light', 'heat', 'sound', 'star', 'foot', 'carry', 'build'];
  /* 錯誤的意思：先用這次其他字根的；不夠 3 個才用備用的。字裡剛好也有那串字母的（interrupt 裡有 terr）不拿來當錯誤選項 */
  function wrongMeanings(word, r, roots) {
    const me = low(r.meaning);
    const a = mix(roots.filter(k => k !== r && low(k.meaning) !== me && !(word && hasRoot(word, k))).map(k => k.meaning));
    const used = roots.map(k => low(k.meaning)).join(' ');
    return a.concat(mix(FILL.filter(f => !used.includes(f)))).slice(0, 3);
  }
  /* 錯誤的單字：一定來自別的字根，不然「land 有關的字」會有兩個答案 */
  function wrongWords(x, words) { return mix(words.filter(y => y.root !== x.root)).slice(0, 3); }
  const sentenceQ = (x, words) => { const ws = wrongWords(x, words).map(y => y.w); return x.s && ws.length >= 3 ? { q: x.s, ...withAns(x.w, ws) } : null; };

  function checkPrompt(words, roots) {
    const sq = words.map(x => ({ x, q: sentenceQ(x, words) })).filter(y => y.q);
    return {
      sq,
      system: `Check English word-root exercises for children. Be strict.
Part A: for each word, write the root it truly comes from (etymology) out of: ${roots.map(r => r.root).join(', ')}. Write "none" if it only looks similar (e.g. terrible/terror are not from terr = land).
Part B: for each sentence choose the single option that fits (0-based index). If more than one option could fit, or the sentence is not grammatical with it, write -1.
Output ONLY JSON: {"a":["aqua",...],"b":[0,...]}`,
      user: 'Part A\n' + words.map((x, i) => `${i + 1}. ${x.w}`).join('\n') + '\n\nPart B\n'
        + sq.map((y, i) => `${i + 1}. ${y.q.q}\n` + y.q.options.map((o, j) => `   ${j}) ${o}`).join('\n')).join('\n'),
    };
  }
  function parseCheck(text, chk, words) {
    const o = json(text);
    return o && Array.isArray(o.a) && Array.isArray(o.b) && o.a.length === words.length && o.b.length === chk.sq.length ? o : null;
  }
  /* 字根不對的字整個丟掉；句子有問題的只丟句子。老師自己給的字不丟（課本說了算） */
  function applyCheck(words, roots, chk, res) {
    const okS = new Map(); chk.sq.forEach((y, i) => { if (Number(res.b[i]) === y.q.answer) okS.set(y.x.w, y.q); });
    return words.filter((x, i) => low(res.a[i]) === x.root || roots.find(r => r.root === x.root).words.includes(x.w))
      .map(x => { const q = okS.get(x.w); return q ? { ...x, sq: q } : { ...x, s: '', sq: null }; });
  }
  function problems(roots, words) {
    const out = [];
    if (roots.length < 2) out.push('至少要 2 個字根');
    roots.forEach(r => { const n = words.filter(x => x.root === r.root).length; if (n < 2) out.push(`${r.root} 只剩 ${n} 個能用的字`); });
    return out;
  }

  /* 一個單字、一種問法 */
  const Q = {
    root: (r, roots) => {
      const o = mix(roots.filter(k => k !== r && low(k.meaning) !== low(r.meaning))).slice(0, 3).map(k => k.root);
      return o.length ? { id: 'r-' + r.root, sk: 'root', q: `Which root means "${r.meaning}"?`, ...withAns(r.root, o), explain: `${r.root} = ${r.meaning}` } : null;
    },
    rel: (x, r, roots) => ({ id: 'm-' + x.w, sk: 'rel', q: `What is "${x.w}" related to?`, ...withAns('related to ' + r.meaning, wrongMeanings(x.w, r, roots).map(m => 'related to ' + m)), explain: `${r.root} = ${r.meaning}　${x.w}：${x.zh || x.def}` }),
    def: (x, r, words, guess) => {
      const ws = wrongWords(x, words); if (ws.length < 3) return null;
      return guess
        ? { id: 'g-' + x.w, sk: 'def', q: `You see a new word: "${x.w}". Use the root to guess. What does it mean?`, ...withAns(x.def, ws.map(y => y.def)), explain: `${r.root} = ${r.meaning}　${x.w}：${x.zh || x.def}` }
        : { id: 'd-' + x.w, sk: 'def', q: `Which word means "${x.def}"?`, ...withAns(x.w, ws.map(y => y.w)), explain: `${x.w}：${x.zh || x.def}` };
    },
    sent: (x) => (x.sq ? { id: 's-' + x.w, sk: 'sent', q: x.sq.q, options: x.sq.options, answer: x.sq.answer, explain: `${x.w}：${x.zh || x.def}` } : null),
  };
  const SK_ZH = { root: '字根的意思', rel: '看單字想字根', def: '單字的意思', sent: '放進句子' };
  /* 每個字根輪流拿一個，不要整份都是同一個字根 */
  function spread(words, roots, n) {
    const by = roots.map(r => words.filter(x => x.root === r.root)), out = [];
    for (let i = 0; out.length < n && by.some(b => b.length > i); i++) by.forEach(b => { if (b[i] && out.length < n) out.push(b[i]); });
    return out;
  }

  function build({ roots, words, title, stamp }) {
    const st = stamp || Date.now(), rOf = (x) => roots.find(r => r.root === x.root), out = [];
    const base = { group: title, zh: '', duration: '', aiTopic: 'Word roots: ' + roots.map(r => `${r.root} = ${r.meaning} (${words.filter(x => x.root === r.root).slice(0, 5).map(x => x.w).join(', ')})`).join('; ') };
    const core = words.filter(x => !x.isNew), fresh = words.filter(x => x.isNew);
    const add = (id, type, name, todo, x) => out.push({ ...base, id: 'wr' + st + id, type, order: out.length, title: `${title} · ${name}`, todo, zh: todo, ...x });
    const lsId = 'wr' + st + 'ls';
    const steps = roots.map(r => ({ kind: 'learn', say: `${r.root} = ${r.meaning}`,
      examples: words.filter(x => x.root === r.root).slice(0, 3).map(x => ({ en: `${x.w} — ${x.def}`, hl: [x.w], zh: x.zh })) }));
    const gs = roots.map(r => ({ label: `${r.root} = ${r.meaning}`, items: core.filter(x => x.root === r.root && roots.filter(k => hasRoot(x.w, k)).length === 1).slice(0, 3).map(x => x.w) })).filter(g => g.items.length >= 2).slice(0, 3);
    if (gs.length >= 2) steps.push({ kind: 'sort', q: '看字根，把單字分到正確的地方', groups: gs, why: '先找出字根，就猜得到意思' });
    add('ls', 'lesson', '先學一下', '先認識字根，學會了再練習', { srcTopic: title, srcNotes: base.aiTopic, lead: '字根就像單字的種子：認得字根，沒看過的字也猜得到意思。', steps, outro: '' });
    const req = { requires: lsId };
    const quiz = (id, name, todo, qs, x) => { const q = qs.filter(Boolean); if (q.length >= 3) add(id, 'quiz', name, todo, { ...req, questions: q, ...x }); };
    add('dm', 'def-match', '字根配意思', '把字根和它的意思連在一起', { ...req, defPairs: roots.slice(0, 8).map(r => ({ id: 'p' + r.root, word: r.root, def: r.meaning })) });
    quiz('mc', '看單字選意思', '找出字根，選這個字跟什麼有關', spread(core, roots, 8).map(x => Q.rel(x, rOf(x), roots)));
    quiz('gs', '猜新單字', '沒學過也沒關係，用字根猜意思', spread(fresh, roots, 8).map(x => Q.def(x, rOf(x), words, true)));
    quiz('se', '放進句子', '讀句子，選出最適合的單字', spread(core.filter(x => x.sq), roots, 8).map(Q.sent));
    add('wr', 'writing-practice', '造句', '用學會的單字寫句子，照 AI 的建議改好就過關', { ...req, writingPrompts: spread(core, roots, 5).map(x => ({ id: 'w' + x.w, word: x.w, zh: x.zh, instruction: 'Use the word in a sentence' })) });
    const pool = roots.map(r => Q.root(r, roots)).concat(words.map(x => Q.rel(x, rOf(x), roots)), words.map(x => Q.def(x, rOf(x), words)), words.map(Q.sent)).filter(Boolean);
    quiz('ts', '總測驗', '全部混在一起考，80 分過關', pool, { pick: Math.min(10, pool.length) });
    return out;
  }

  /* 總測驗：題庫裡抽 n 題。上次錯的那一種先抽（一半以上），沒考過的優先。（Alan：沒過只補錯的那一種，再考新的題目） */
  function draw(pool, n, mem) {
    const m = mem || {}, seen = new Set(m.seen || []), weak = new Set(m.weak || []);
    const rank = mix(pool).sort((a, b) => (seen.has(a.id) ? 1 : 0) - (seen.has(b.id) ? 1 : 0));
    const out = [], take = (list, k) => { for (const q of list) { if (k <= 0 || out.length >= n) break; if (!out.includes(q)) { out.push(q); k--; } } };
    if (weak.size) take(rank.filter(q => weak.has(q.sk)), Math.ceil(n * 0.6));
    const kinds = Array.from(new Set(rank.map(q => q.sk)));
    for (let g = 0; g < n && out.length < n; g++) kinds.forEach(k => take(rank.filter(q => q.sk === k && !out.includes(q)), 1));
    return mix(out);
  }
  /* 考完記下來：考過哪些、弱的是哪幾種（錯最多的兩種） */
  function remember(mem, asked, wrongIds, poolSize) {
    const wrong = {}; asked.forEach(q => { if (wrongIds.includes(q.id)) wrong[q.sk] = (wrong[q.sk] || 0) + 1; });
    let seen = Array.from(new Set(((mem && mem.seen) || []).concat(asked.map(q => q.id))));
    if (seen.length > poolSize - asked.length) seen = asked.map(q => q.id);   // 快考完一輪了 → 重新開始算
    return { seen, weak: Object.keys(wrong).sort((a, b) => wrong[b] - wrong[a]).slice(0, 2) };
  }
  return { BANK, isRootTopic, parseRoots, hasRoot, makePrompt, parseWords, checkPrompt, parseCheck, applyCheck, problems, build, draw, remember, SK_ZH, setRandom };
});
