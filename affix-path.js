/* affix-path.js — v813 🧩 Word Study 的「字首字尾」路線（Alan 2026-12-17）
 *
 * 先學一下 → 字首字尾配意思 → 加上去變什麼意思 → 拼出新字 → 放進句子 → 造句 → 總測驗（80 分，沒過只補弱的）
 *   ① 意思用老師確認過的（內建一份先幫忙填，老師可改），AI 不准改
 *   ② AI 只想例字、解釋、錯的解釋、句子
 *   ③ 程式檢查拼字：happy + -ness 一定要是 happiness（去 e、y 變 i、重複字尾），對不上的字不收
 *   ④ 第二個 AI 不看答案重做：字首是不是真的（uncle 不是 un-）、題目有沒有兩個答案
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AffixPath = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const low = (s) => clean(s).toLowerCase();
  const toks = (s) => low(s).split(/[^a-z'-]+/);
  const json = (t) => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; } };
  const textOf = (d) => (((d && d.content) || []).find(c => c && c.type !== 'thinking' && c.text) || {}).text || '';
  const SK = { af: '字首字尾的意思', mean: '加上去變什麼意思', sp: '拼出新字', sent: '放進句子' };

  /* 意思｜適合小學生的例字（AI 自己挑會挑太難的）。只是先幫忙填，老師可以改 */
  const TABLE = {
    'un-': 'not, the opposite of|unhappy unkind untie unlock unsafe unfair unpack unlucky', 're-': 'again, back|rewrite reread rebuild return refill replay redo reuse',
    'pre-': 'before|preview preschool preheat prepay pretest precook', 'dis-': 'not, the opposite of|dislike disagree disappear disobey dishonest disconnect',
    'mis-': 'wrong, badly|misspell mislead misread misbehave misplace misunderstand misuse mistreat', 'en-': 'to make, to put into|enlarge enrich endanger enable encourage enclose entrust enforce',
    'em-': 'to make, to put into|empower embed embody embolden', 'in-': 'not|incorrect incomplete inactive invisible indirect incapable', 'im-': 'not|impossible impolite impatient imperfect immature improper',
    'ir-': 'not|irregular irresponsible irrelevant irreplaceable', 'il-': 'not|illegal illogical illiterate illegible',
    'non-': 'not|nonstop nonfiction nonsense nontoxic nonliving nonfat', 'over-': 'too much|overeat oversleep overcook overload overheat overpay', 'under-': 'below, not enough|underground underwater undercook underline underpay underage',
    'sub-': 'under, below|subway submarine subzero subtitle substandard subheading', 'inter-': 'between|international interact interstate interschool interconnect', 'trans-': 'across|transplant transform transport transatlantic transcontinental',
    'super-': 'above, more than normal|supermarket superhero superstar superhuman supersonic', 'anti-': 'against|antifreeze antibacterial antisocial antiwar', 'bi-': 'two|bicycle biweekly bilingual bicolor', 'tri-': 'three|tricycle triangle tricolor tripod',
    '-ful': 'full of|helpful careful colorful useful thankful joyful peaceful painful', '-less': 'without|careless helpless homeless useless fearless endless', '-ness': 'the state of being|kindness happiness darkness sadness illness weakness',
    '-ment': 'the act or result of|enjoyment movement agreement payment excitement treatment', '-able': 'can be done|washable readable breakable enjoyable comfortable', '-ible': 'can be done|flexible sensible reversible convertible',
    '-ly': 'in this way|quickly slowly happily gently loudly safely', '-y': 'full of, like|rainy windy sunny sleepy dirty cloudy', '-ty': 'the state of being|safety loyalty certainty cruelty royalty',
    '-ity': 'the state of being|activity ability popularity creativity reality equality', '-ic': 'about, like|heroic poetic historic magnetic artistic athletic', '-al': 'about|musical natural national magical seasonal',
    '-ous': 'full of|dangerous famous nervous joyous poisonous adventurous', '-ive': 'likely to, tending to|active creative attractive protective', '-ion': 'the act or result of|action election celebration collection invention',
    '-tion': 'the act or result of|celebration action invention education', '-ation': 'the act or result of|information invitation transportation imagination', '-er': 'a person who|teacher painter singer writer baker farmer', '-or': 'a person who|actor visitor sailor inventor director',
    '-ist': 'a person who|artist scientist pianist tourist cyclist', '-est': 'the most|fastest biggest happiest largest coldest', '-ed': 'already happened|walked jumped hoped stopped cried planned', '-ing': 'happening now|running making reading swimming writing', '-s': 'more than one|cats books maps trees',
    '-en': 'to make|brighten soften sharpen darken weaken shorten', '-ship': 'the state of being|friendship leadership membership citizenship', '-hood': 'the time or state of being|childhood neighborhood parenthood adulthood', '-ize': 'to make|finalize realize memorize modernize apologize',
  };
  const meanOf = (a) => (TABLE[a] || '').split('|')[0], bankOf = (a) => ((TABLE[a] || '').split('|')[1] || '').split(' ').filter(Boolean);
  function found(topic) {
    const out = [], s = ' ' + low(topic).replace(/[–—]/g, '-') + ' ';
    (s.match(/[\s,&(\/+、，:：]-[a-z]{1,6}(?=[\s,&)\/+、，.;])/g) || []).forEach(x => out.push(x.slice(1)));
    (s.match(/[\s,&(\/+、，:：][a-z]{2,6}-(?=[\s,&)\/+、，.;])/g) || []).forEach(x => out.push(x.slice(1)));
    return Array.from(new Set(out)).sort((a, b) => s.indexOf(a) - s.indexOf(b));   // 照主題寫的順序
  }
  /* 「Final -le, -ture」這種不是在教意思 → 走原本的 Word Study */
  const isAffixTopic = (t) => { const s = String(t || ''); if (/\broots?\b|字根/i.test(s)) return false; const f = found(s);
    return /prefix|suffix|affix|字首|字尾|前綴|後綴/i.test(s) || (f.length > 0 && f.every(x => TABLE[x])); };
  /* 主題有寫是哪幾個 → 先把意思填好給老師看 */
  function prefill(topic) { const f = found(topic); return f.map(a => `${a} = ${a === '-er' && f.includes('-est') ? 'more' : meanOf(a)}`).join('\n'); }

  function parseAffixes(text) {
    const out = [], bad = [], seen = new Set();
    String(text || '').replace(/[–—]/g, '-').split(/\n+/).map(clean).filter(Boolean).forEach(line => {
      const m = line.match(/^([A-Za-z\/,\s-]+?)\s*[=＝:：]\s*(.+)$/);
      const forms = m ? m[1].split(/[\/,\s]+/).map(low).filter(Boolean) : [];
      const pre = forms.length && forms.every(f => /^[a-z]{1,8}-$/.test(f)), suf = forms.length && forms.every(f => /^-[a-z]{1,8}$/.test(f));
      if (!pre && !suf) { bad.push(line); return; }
      const i = m[2].search(/[:：]/), meaning = clean(i >= 0 ? m[2].slice(0, i) : m[2]).replace(/[.;；。]+$/, '');
      const words = i >= 0 ? m[2].slice(i + 1).split(/[,，、;；\s]+/).map(low).filter(x => /^[a-z][a-z-]+$/.test(x)) : [];
      if (!meaning || forms.some(f => seen.has(f))) { bad.push(line); return; }
      forms.forEach(f => seen.add(f));
      out.push({ id: forms[0], forms, label: forms.join(' / '), pre: !!pre, meaning, words });
    });
    return { affixes: out, bad };
  }

  /* 拼字規則 */
  function joins(base, form) {
    const b = low(base), f = form.replace(/-/g, '');
    if (form.endsWith('-')) return [[f + b, ''], [f + '-' + b, '']];
    const o = [[b + f, '']], v = /^[aeiouy]/.test(f);
    if (/e$/.test(b) && v) o.push([b.slice(0, -1) + f, '去掉 e 再加']);
    if (/[^aeiou]y$/.test(b)) o.push([b.slice(0, -1) + 'i' + f, 'y 變 i 再加']);
    if (/y$/.test(b) && /^i/.test(f)) o.push([b.slice(0, -1) + f, '去掉 y 再加']);
    if (v && /[^aeiou][aeiou][bdfglmnprt]$/.test(b)) o.push([b + b.slice(-1) + f, '最後一個字母重複一次再加']);
    if (f === 'ly' && /le$/.test(b)) o.push([b.slice(0, -1) + 'y', '去掉 e 加 y']);
    if (f === 'ly' && /ic$/.test(b)) o.push([b + 'ally', '加 -ally']);
    if (f === 'ity' && /ble$/.test(b)) o.push([b.slice(0, -2) + 'ility', '-ble 變成 -bil 再加']);
    if (f === 's') { if (/(s|x|z|ch|sh|o)$/.test(b)) o.push([b + 'es', '加 -es']); if (/[^aeiou]y$/.test(b)) o.push([b.slice(0, -1) + 'ies', 'y 變 i，加 -es']); }
    if (f === 'ion' || f === 'tion') { if (/(de|se)$/.test(b)) o.push([b.slice(0, -2) + 'sion', '字尾變成 -sion']); if (/te$/.test(b)) o.push([b.slice(0, -1) + 'ion', '去掉 e 再加']); if (/t$/.test(b)) o.push([b + 'ion', '']); }
    return o;
  }
  const split = (base, w, a) => { for (const f of a.forms) { const j = joins(base, f).find(x => x[0] === low(w)); if (j) return { form: f, rule: j[1] }; } return null; };
  const looks = (w, a) => a.forms.some(f => { const x = f.replace(/-/g, ''); return (a.pre ? w.startsWith(x) : w.endsWith(x) || (x === 's' && /s$/.test(w))) && w.length > x.length + 1; });
  /* 錯的拼法：最像小朋友會寫錯的排前面。兩種拼法都對的（judgement／judgment、likeable／likable、travelled）不要拿來當錯的 */
  function misspell(base, w, form) {
    const b = low(base), f = form.replace(/-/g, ''), pre = form.endsWith('-'), c = [];
    const j = pre ? f.length : 0;
    if (!pre) {
      c.push(b + f); if (/e$/.test(b)) c.push(b.slice(0, -1) + f); if (/y$/.test(b)) c.push(b.slice(0, -1) + 'i' + f, b.slice(0, -1) + f);
      if (/[^aeiouwxy]$/.test(b)) c.push(b + b.slice(-1) + f); if (/e$/.test(b)) c.push(b.slice(0, -1) + 'i' + f);
      const i = w.length - f.length; if (i > 1) c.push(w.slice(0, i) + 'e' + w.slice(i), w.slice(0, i - 1) + w.slice(i));
    } else {
      if (w[j] === w[j - 1]) c.push(w.slice(0, j) + w.slice(j + 1)); else c.push(w.slice(0, j) + w[j - 1] + w.slice(j));
      c.push(w.slice(0, j) + w[j] + w.slice(j), w.slice(0, j - 1) + w.slice(j), f + '-' + b.slice(0, -1));
    }
    const dbl = w.match(/([a-z])\1/); if (dbl) c.push(w.replace(dbl[0], dbl[1]));
    for (let i = w.length - 2; i > 1; i--) if (/[aeiou]/.test(w[i]) && /[aeiou]/.test(w[i + 1]) && w[i] !== w[i + 1]) { c.push(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2)); break; }
    for (let i = 2; i < w.length - 1; i++) if (/[bcdfglmnprst]/.test(w[i]) && w[i] !== w[i - 1] && w[i] !== w[i + 1]) c.push(w.slice(0, i) + w[i] + w.slice(i));
    const same = (x) => (/dge$/.test(b) && f === 'ment') || (/e$/.test(b) && /^(able|y)$/.test(f)) ? x === b + f || x === b.slice(0, -1) + f : /l$/.test(b) && (x === b + 'l' + f || x === b + f);
    return Array.from(new Set(c)).filter(x => x !== w && x !== b && /^[a-z]{3,}$/.test(x) && !same(x)).slice(0, 3);
  }

  /* 錯的意思也要跟原本的字有關：有寫到原本的字，或跟正確的解釋共用一個實詞 */
  const PLAIN = /^(the|and|that|with|from|into|someone|something|somebody|thing|things|being|state|very|more|most|than|person|people|make|made|like|about|again|before|have|having|way|not|who|can|done|able)$/;
  const stem = (x) => x.slice(0, Math.max(3, Math.min(5, x.length - 1)));
  function about(v, base, def) { const k = [base].concat(toks(def).filter(x => x.length > 2 && !PLAIN.test(x))).map(stem); return toks(v).some(x => k.some(y => x.startsWith(y))); }   // locked 也算跟 lock 有關

  const PLAINDEF = { '-ed': b => `to ${b}, and it already happened`, '-ing': b => `to ${b}, and it is happening now`, '-s': b => `more than one ${b}`, '-es': b => `more than one ${b}`, '-er': b => `more ${b}`, '-est': b => `the most ${b}` };

  const perOf = (n) => (n <= 2 ? 8 : n === 3 ? 6 : n === 4 ? 5 : 4);
  function makePrompt({ affixes, grade, note }) {
    const n = perOf(affixes.length);
    return { system: `You help a Taiwanese elementary teacher (Grade ${String(grade || 'g4').replace(/\D/g, '') || 4}, English learners) teach prefixes and suffixes.
For EACH prefix or suffix give ${n} real, common English words made of a REAL base word plus it (not "uncle" for un-, not "city" for -ty). The base must be a whole English word the child can know. Easiest words first. Never repeat a word or a base within one prefix or suffix. Never change the meanings the teacher gives.
If the teacher lists words they must all be included and come first. Then use the suggested words when they are good. No academic or business words.
base: the base word, e.g. happy for happiness.
def: what the word means in simple English, under 11 words. Use the meaning of the base and of the prefix or suffix. Do not write the word itself (walked -> "to walk, and it already happened", NOT "walked before now").
wrong: 3 wrong meanings, same style and length as def. EVERY one must be about the base word but use the idea of a DIFFERENT prefix or suffix, so that only a child who knows this one can choose. Write the base word in all 3 and in def. Examples: misspell -> "to spell a word again", "to spell a word before class", "able to spell a word"; safety (def "the state of being safe") -> "not safe at all", "a person who keeps others safe", "to make something safe again". Never write something unrelated to the base word. They must be clearly wrong.
zh: Traditional Chinese meaning of the word, short.
s: one sentence under 14 words with ___ where the word goes, with a clear clue. Only this word fits: the base word alone must NOT make sense, so the sentence has to show the meaning of the prefix or suffix (e.g. "If you ___ a word, the teacher marks it wrong." for misspell; NOT "I will ___ a word on the test."). Use the exact form in w. Do not write the word itself. Everyday topics for children.
Output ONLY JSON: {"words":[{"affix":"mis-","w":"misspell","base":"spell","def":"to spell a word the wrong way","wrong":["","",""],"zh":"...","s":"..."}]}`,
      user: 'Teach these (meanings come from the teacher):\n' + affixes.map(a => `- ${a.label} = ${a.meaning}${a.words.length ? ' ; teacher words: ' + a.words.join(', ') : ''}${a.forms.some(f => bankOf(f).length) && !(a.id === '-er' && /more/i.test(a.meaning)) ? ' ; suggested: ' + a.forms.flatMap(bankOf).join(', ') : ''}`).join('\n')
        + (clean(note) ? '\n\nTeacher note: ' + clean(note).slice(0, 400) : '') };
  }
  function parseWords(text, affixes) {
    const o = json(text), out = [], seen = new Set();
    ((o && o.words) || []).forEach(x => {
      const w = low(x && x.w), base = low(x && x.base), af = low(x && x.affix), a = affixes.find(k => k.forms.includes(af)) || affixes.find(k => k.label === af);
      if (!a || !/^[a-z][a-z-]{2,}$/.test(w) || !/^[a-z]{2,}$/.test(base) || w === base || seen.has(w) || !looks(w, a)) return;
      const sp = split(base, w, a), mine = a.words.includes(w);
      if (!sp && !(mine && w.slice(a.pre ? -3 : 0, a.pre ? undefined : 3) === base.slice(a.pre ? -3 : 0, a.pre ? undefined : 3))) return;   // 老師指定的字可以不規則
      let def = clean(x.def).replace(/\.$/, ''); const plain = sp && PLAINDEF[sp.form === '-er' && !/\bmore\b/i.test(a.meaning) ? '' : sp.form];
      if (plain && toks(def).includes(w)) def = plain(base);      // AI 常寫「walked：walked somewhere already」＝把答案寫進去
      if (!def || def.length > 100 || toks(def).includes(w)) return;
      const wrong = Array.from(new Set((x.wrong || []).map(v => clean(v).replace(/\.$/, '')))).filter(v => v && v.length <= 100 && low(v) !== low(def) && !toks(v).includes(w) && about(v, base, def)).slice(0, 3);   // 跟原本的字無關的錯誤選項一看就知道不對
      const s = clean(x.s).replace(/_{2,}/g, '___'), okS = (s.match(/___/g) || []).length === 1 && s.length <= 140 && !toks(s).includes(w);
      seen.add(w);
      out.push({ a: a.id, w, base, def, wrong, zh: clean(x.zh).slice(0, 24), s: okS ? s : '', form: sp ? sp.form : a.forms[0], rule: sp ? sp.rule : '', odd: !sp });
    });
    return out;
  }

  let rng = Math.random;
  const setRandom = (f) => { rng = f || Math.random; };
  const mix = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const withAns = (right, wrongs) => { const o = mix([right].concat(wrongs)); return { options: o, answer: o.indexOf(right) }; };
  const uniq = (l, not) => { const s = new Set((not || []).map(low)); return l.filter(x => x && !s.has(low(x)) && s.add(low(x))); };
  const others = (x, words) => mix(words.filter(y => y.a !== x.a && y.w !== x.w));
  const eq = (x) => (x.form.endsWith('-') ? `${x.form} + ${x.base}` : `${x.base} + ${x.form}`);
  const exp = (x) => `${eq(x)} = ${x.w}${x.rule ? `（${x.rule}）` : ''}　${x.zh || x.def}`;
  /* 出好等第二個 AI 檢查的兩種題 */
  const sentQ = (x, words, noBase) => { const o = uniq((noBase ? [] : [x.base]).concat(others(x, words).map(y => y.w)), [x.w]).slice(0, 3); return x.s && o.length === 3 ? { q: x.s, ...withAns(x.w, o) } : null; };
  const meanQ = (x) => (x.wrong.length === 3 ? { q: `${eq(x)} = ${x.w}. What does "${x.w}" mean?`, ...withAns(x.def, x.wrong) } : null);
  function checkPrompt(words, affixes, all) {
    const aff = (x) => affixes.find(a => a.id === x.a), qs = []; words.forEach(x => { const s = sentQ(x, all || words), m = meanQ(x); if (s) qs.push({ w: x.w, k: 'sq', q: s });
      const s2 = aff(x).pre ? sentQ(x, all || words, true) : null; if (s2) qs.push({ w: x.w, k: 's2', q: s2 });   /* 原本的字也說得通時的備用選項（I always ___ my keys：place 也對） */ if (m) qs.push({ w: x.w, k: 'mq', q: m }); });
    return { qs, system: `Check English prefix and suffix exercises for children. Be strict.
Part A: for each line answer 1 if the word is really built from that base with that prefix or suffix AND the prefix or suffix has the given meaning in it; otherwise 0 (e.g. uncle is not un- + cle; embark is not em- + bark, because a dog's bark has nothing to do with it; "reward" is not re- = again).
Part B: for each question list EVERY option that a careful teacher could accept (0-based), e.g. [1] or [0,2]; [] if none, or if the sentence is not grammatical with it.
Use the line numbers as keys and answer every line.
Output ONLY JSON, nothing else: {"a":{"1":1,"2":0},"b":{"1":[1],"2":[0,2]}}`,
      user: 'Part A\n' + words.map((x, i) => `${i + 1}. ${x.w} = ${eq(x)} (${affixes.find(a => a.id === x.a).meaning})`).join('\n') + '\n\nPart B\n' + qs.map((y, i) => `${i + 1}. ${y.q.q}\n` + y.q.options.map((o, j) => `   ${j}) ${o}`).join('\n')).join('\n') };
  }
  /* 照編號對答案；少答一兩題就當那一題沒過，少太多才重來 */
  function parseCheck(text, chk, words) {
    const o = json(text); if (!o || !o.a || !o.b) return null;
    const get = (m, i) => (Array.isArray(m) ? m[i] : m[i + 1]), a = words.map((x, i) => get(o.a, i)), b = chk.qs.map((x, i) => get(o.b, i));
    if (Array.isArray(o.a) && o.a.length !== words.length || Array.isArray(o.b) && o.b.length !== chk.qs.length) return null;
    return a.concat(b).filter(x => x === undefined).length <= (a.length + b.length) * 0.15 ? { a, b } : null;
  }
  function applyCheck(words, affixes, chk, res) {
    const ok = {}; chk.qs.forEach((y, i) => { const l = res.b[i]; if (Array.isArray(l) && l.length === 1 && Number(l[0]) === y.q.answer) (ok[y.w] = ok[y.w] || {})[y.k] = y.q; });
    /* -ed／-ing／-s／-est／比較級 -er：拼得起來就一定對，AI 有時候會把 running 整批退掉（真的發生過） */
    const sure = (x) => !x.odd && (/^-(ed|ing|s|es|est)$/.test(x.form) || (x.form === '-er' && /\bmore\b/i.test(affixes.find(a => a.id === x.a).meaning)));
    return words.filter((x, i) => Number(res.a[i]) === 1 || sure(x) || affixes.find(a => a.id === x.a).words.includes(x.w))
      .map(x => ({ ...x, sq: (ok[x.w] || {}).sq || (ok[x.w] || {}).s2 || null, mq: (ok[x.w] || {}).mq || null }));
  }
  /* 老師按 ✕ 拿掉一個字：選項裡有它的句子也不要了 */
  const without = (words, w) => words.filter(x => x.w !== w).map(x => (x.sq && x.sq.options.includes(w) ? { ...x, sq: null } : x));
  function problems(affixes, words) {
    return affixes.map(a => [a, words.filter(x => x.a === a.id).length]).filter(x => x[1] < 2).map(([a, n]) => `${a.label} 只剩 ${n} 個能用的字`);
  }
  async function make({ ask, model, text, grade, note, onProgress }) {
    const { affixes, bad } = parseAffixes(text);
    if (bad.length) throw new Error('這一行看不懂：「' + bad[0] + '」。請寫成：mis- = wrong，或 -ful = full of');
    if (affixes.length < 2) throw new Error('至少要 2 個字首或字尾，一行一個，例如：mis- = wrong');
    let best = null;
    for (let round = 0; round < 2; round++) {
      if (onProgress) onProgress(1);
      const p = makePrompt({ affixes, grade, note });
      const words = await ask({ model, max_tokens: 8000, thinking: { type: 'disabled' }, system: p.system, messages: [{ role: 'user', content: p.user }] },
        d => { const w = parseWords(textOf(d), affixes); return w.length >= affixes.length * 2 ? w : null; }, 120000);
      if (onProgress) onProgress(2);
      const lots = []; for (let i = 0; i < words.length; i += 8) lots.push(words.slice(i, i + 8));   // 一次檢查 8 個字、同時跑：一大包會想太久，數量也容易對不上
      const kept = (await Promise.all(lots.map(async (l) => { const c = checkPrompt(l, affixes, words);
        return applyCheck(l, affixes, c, await ask({ model, max_tokens: 10000, system: c.system, messages: [{ role: 'user', content: c.user }] }, d => parseCheck(textOf(d), c, l), 90000)); }))).flat(), pb = problems(affixes, kept);
      const got = { affixes, words: kept, dropped: words.filter(x => !kept.some(y => y.w === x.w)).map(x => x.w), pb };
      if (!best || pb.length < best.pb.length) best = got;
      if (!pb.length) break;
    }
    if (best.pb.length) throw new Error('檢查後不夠用：' + best.pb.join('、') + '。再按一次，或在那一行後面加冒號、自己給幾個字。');
    const miss = affixes.flatMap(a => a.words.filter(w => !best.words.some(x => x.w === w)));
    return { affixes, words: best.words, dropped: best.dropped, miss };
  }

  function spread(words, affixes, n) {
    const by = affixes.map(a => words.filter(x => x.a === a.id)), out = [];
    for (let i = 0; out.length < n && by.some(b => b.length > i); i++) by.forEach(b => { if (b[i] && out.length < n) out.push(b[i]); });
    return out;
  }
  /* 意思一樣的（-ty、-ity）合成一個，配對才不會有兩個答案 */
  function groups(affixes) { const m = new Map(); affixes.forEach(a => { const k = low(a.meaning); m.set(k, (m.get(k) || []).concat([a])); }); return Array.from(m.values()); }
  const FILL = { pre: ['again', 'before', 'too much', 'between', 'three', 'against'], suf: ['without', 'a person who', 'the most', 'more than one', 'full of', 'in this way'] };
  const near = (a, b) => { const s = new Set(toks(a).filter(x => x.length > 2 && !/^(the|and|state|being|who|that|not)$/.test(x))); return low(a) === low(b) || toks(b).some(x => s.has(x)) || (/\bnot\b|opposite/.test(low(a)) && /\bnot\b|opposite|without/.test(low(b))); };

  const zhKind = (affixes) => (affixes.every(a => a.pre) ? '字首' : affixes.every(a => !a.pre) ? '字尾' : '字首字尾');
  function build({ affixes, words, title, stamp }) {
    const st = 'af' + (stamp || Date.now()), out = [], Z = zhKind(affixes), aOf = (x) => affixes.find(a => a.id === x.a), g = clean(title);
    const base = { group: g, zh: '', duration: '', aiTopic: 'Prefixes and suffixes: ' + affixes.map(a => `${a.label} = ${a.meaning} (${words.filter(x => x.a === a.id).slice(0, 5).map(x => x.w).join(', ')})`).join('; ') };
    const add = (id, type, name, todo, x) => out.push({ ...base, id: st + id, type, order: out.length, title: `${g} · ${name}`, todo, zh: todo, ...x });
    const lsId = st + 'ls', req = { requires: lsId };
    const steps = affixes.map(a => ({ kind: 'learn', say: `${a.label} = ${a.meaning}`, examples: words.filter(x => x.a === a.id).slice(0, 3).map(x => ({ en: `${x.w} — ${x.def}`, hl: [x.w], zh: `${eq(x)}　${x.zh}` })) }));
    const rules = []; words.filter(x => x.rule).forEach(x => { if (!rules.some(r => r.rule === x.rule)) rules.push(x); });
    if (rules.length) steps.push({ kind: 'learn', say: '加字尾的時候，拼字有時候會變', examples: rules.slice(0, 4).map(x => ({ en: `${eq(x)} = ${x.w}`, hl: [x.w], zh: x.rule })) });
    const gs = affixes.map(a => ({ label: `${a.label} = ${a.meaning}`.slice(0, 48), items: words.filter(x => x.a === a.id && affixes.filter(k => looks(x.w, k)).length === 1).slice(0, 3).map(x => x.w) })).filter(x => x.items.length >= 2).slice(0, 3);
    if (gs.length >= 2) steps.push({ kind: 'sort', q: `看${Z}，把單字分到正確的地方`, groups: gs, why: `先找出${Z}，再看原本的字` });
    add('ls', 'lesson', '先學一下', `先認識${Z}，學會了再練習`, { srcTopic: g, srcNotes: base.aiTopic, lead: `認得${Z}和原本的字，長長的單字也猜得到意思。`, steps, outro: '' });
    const quiz = (id, name, todo, qs, x) => { const q = qs.filter(Boolean); if (q.length >= 3) add(id, 'quiz', name, todo, { ...req, questions: q, ...x }); };
    const G = groups(affixes);
    if (G.length >= 2) add('dm', 'def-match', `${Z}配意思`, `把${Z}和它的意思連在一起`, { ...req, defPairs: G.slice(0, 8).map(l => ({ id: 'p' + l[0].id, word: l.map(a => a.label).join(', '), def: l[0].meaning })) });
    const Q = {
      af: (a) => { const o = uniq(mix(affixes.filter(k => k !== a && !near(a.meaning, k.meaning)).map(k => k.meaning)).concat(mix(FILL[a.pre ? 'pre' : 'suf'].filter(f => !near(a.meaning, f) && !affixes.some(k => near(k.meaning, f))))), [a.meaning]).slice(0, 3);
        return o.length === 3 ? { id: 'a-' + a.id, sk: SK.af, q: `What does "${a.label}" mean?`, ...withAns(a.meaning, o), explain: `${a.label} = ${a.meaning}` } : null; },
      has: (x) => { const a = aOf(x), o = others(x, words).filter(y => !near(a.meaning, aOf(y).meaning) && !looks(y.w, a)).slice(0, 3).map(y => y.w);
        return o.length === 3 ? { id: 'h-' + x.w, sk: SK.af, q: `Which word has a ${a.pre ? 'prefix' : 'suffix'} that means "${a.meaning}"?`, ...withAns(x.w, o), explain: exp(x) } : null; },
      mean: (x) => (x.mq ? { id: 'm-' + x.w, sk: SK.mean, ...x.mq, explain: exp(x) } : null),
      def: (x) => { const o = uniq(others(x, words).map(y => y.w), [x.w]).slice(0, 2).concat(x.base); return o.length === 3 ? { id: 'd-' + x.w, sk: SK.mean, q: `Which word means "${x.def}"?`, ...withAns(x.w, o), explain: exp(x) } : null; },
      sp: (x) => { const o = x.odd ? [] : misspell(x.base, x.w, x.form); return o.length === 3 ? { id: 'p-' + x.w, sk: SK.sp, q: `${eq(x)} = ?`, ...withAns(x.w, o), explain: exp(x) } : null; },
      sent: (x) => (x.sq ? { id: 's-' + x.w, sk: SK.sent, ...x.sq, explain: exp(x) } : null),
    };
    quiz('mc', '加上去變什麼意思', `看${Z}和原本的字，選出新字的意思`, spread(words.filter(x => x.mq), affixes, 8).map(Q.mean));
    const bd = spread(words, affixes, 8);
    if (bd.length >= 3) add('bd', 'type-answer', '拼出新字', `看意思，加上正確的${Z}`, { ...req, variant: 'fill', instruction: 'Add a prefix or suffix to the base word. Write the new word.'.replace('a prefix or suffix', Z === '字首' ? 'a prefix' : Z === '字尾' ? 'a suffix' : 'a prefix or suffix'),
      pairs: bd.map(x => ({ id: 'b' + x.w, prompt: `${x.def}  (${aOf(x).pre ? '___ + ' + x.base : x.base + ' + ___'})`, answer: x.w, accept: [x.w], explain: exp(x) })) });
    quiz('se', '放進句子', '讀句子，選出最適合的單字', spread(words.filter(x => x.sq), affixes, 8).map(Q.sent));
    add('wr', 'writing-practice', '造句', '用學會的單字寫句子，照 AI 的建議改好就過關', { ...req, writingPrompts: spread(words, affixes, 5).map(x => ({ id: 'w' + x.w, word: x.w, zh: x.zh, instruction: 'Use the word in a sentence' })) });
    const two = affixes.flatMap(a => words.filter(x => x.a === a.id).slice(0, 2));
    const pool = affixes.map(Q.af).concat(two.map(Q.has), words.map(Q.def), words.map(Q.sp), words.map(Q.sent)).filter(Boolean);
    quiz('ts', '總測驗', '全部混在一起考，80 分過關', pool, { pick: Math.min(10, pool.length) });
    return out;
  }
  return { SK, TABLE, found, isAffixTopic, prefill, parseAffixes, joins, looks, misspell, makePrompt, parseWords, checkPrompt, parseCheck, applyCheck, without, problems, make, build, eq, setRandom };
});
