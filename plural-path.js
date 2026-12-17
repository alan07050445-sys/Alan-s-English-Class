/* plural-path.js — v814 👥 Word Study 的「單複數」路線（Alan 2026-12-17）
 *
 * 先學一下 → 單數變複數 → 複數變單數 → 放進句子 → 改錯 → 造句 → 總測驗（80 分，沒過只補弱的那一種規則）
 *   ⭐ 複數怎麼寫**完全不問 AI**：規則＋固定字表。表上沒有、又看不出規則的字（-f、-o 結尾）請老師寫「字 = 複數」
 *   AI 只寫句子，第二個 AI 再看一次每一句是不是真的只能放單數／複數
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PluralPath = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const low = (s) => clean(s).toLowerCase();
  const toks = (s) => low(s).split(/[^a-z'-]+/);
  const json = (t) => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; } };
  const textOf = (d) => (((d && d.content) || []).find(c => c && c.type !== 'thinking' && c.text) || {}).text || '';

  /* 規則：順序＝先學一下的順序 */
  const RULES = {
    s: { zh: '大部分的字加 -s', en: 'Most words: add -s', sk: '加 -s' },
    es: { zh: '-s、-x、-z、-ch、-sh 結尾，加 -es', en: '-s, -x, -z, -ch, -sh: add -es', sk: '加 -es' },
    ies: { zh: '子音 + y 結尾，y 變 i 加 -es', en: 'consonant + y: change y to i, add -es', sk: 'y 變 -ies' },
    ys: { zh: '母音 + y 結尾，直接加 -s', en: 'vowel + y: just add -s', sk: '母音 + y' },
    ves: { zh: '有些 -f、-fe 結尾的字，變成 -ves', en: 'some -f, -fe words: change to -ves', sk: 'f 變 -ves' },
    fs: { zh: '有些 -f 結尾的字，直接加 -s', en: 'some -f words: just add -s', sk: '-f 直接加 -s' },
    oes: { zh: '有些 -o 結尾的字，加 -es', en: 'some -o words: add -es', sk: '-o 加 -es' },
    os: { zh: '有些 -o 結尾的字，直接加 -s', en: 'some -o words: just add -s', sk: '-o 直接加 -s' },
    irr: { zh: '不規則：整個字會變，要記起來', en: 'Irregular: the word changes', sk: '不規則變化' },
    same: { zh: '單數和複數長得一樣', en: 'Same: the word does not change', sk: '單複數一樣' },
  };
  const L = (s) => s.split(' ');
  /* 第一個是答案，後面也算對 */
  const IRR = { man: ['men'], woman: ['women'], child: ['children'], person: ['people', 'persons'], foot: ['feet'], tooth: ['teeth'], goose: ['geese'], mouse: ['mice'], louse: ['lice'], ox: ['oxen'], die: ['dice'],
    cactus: ['cacti', 'cactuses'], fungus: ['fungi', 'funguses'], nucleus: ['nuclei'], larva: ['larvae'], crisis: ['crises'], oasis: ['oases'], basis: ['bases'], axis: ['axes'], octopus: ['octopuses', 'octopi'], criterion: ['criteria'], phenomenon: ['phenomena'], medium: ['media'], bacterium: ['bacteria'], hippopotamus: ['hippopotamuses', 'hippopotami'] };
  const SAME = { sheep: ['sheep'], deer: ['deer'], fish: ['fish', 'fishes'], moose: ['moose'], shrimp: ['shrimp', 'shrimps'], salmon: ['salmon'], trout: ['trout'], bison: ['bison'], aircraft: ['aircraft'], series: ['series'], species: ['species'], squid: ['squid', 'squids'], offspring: ['offspring'] };
  const VES = L('leaf wolf knife life wife half shelf calf loaf thief elf scarf hoof self housewife bookshelf midwife jackknife wharf'), FBOTH = { scarf: 'scarfs', hoof: 'hoofs', wharf: 'wharfs' };
  const FS = L('roof chief belief reef chef brief proof safe cafe giraffe cliff sheriff puff cuff gulf grief handkerchief');
  const OES = L('potato tomato hero echo torpedo veto'), OBOTH = L('mango volcano tornado mosquito buffalo zero domino'), OS = L('piano photo radio video zoo kangaroo studio logo taco avocado burrito rhino hippo disco casino kilo solo memo flamingo igloo tattoo bamboo shampoo cello soprano dynamo euro yoyo');
  const NOCOUNT = L('water milk rice bread money homework furniture information advice luggage music weather sugar salt butter sand news equipment traffic');
  function plural(word) {
    const w = low(word); if (!/^[a-z]{2,}$/.test(w)) return null;
    const R = (f, rule) => ({ w, forms: [].concat(f), p: [].concat(f)[0], rule });
    if (NOCOUNT.includes(w)) return { w, bad: '不可數' };
    if (IRR[w]) return R(IRR[w], 'irr'); if (SAME[w]) return R(SAME[w], 'same');
    const tail = /^(human|german|roman|shaman|talisman|ottoman)$/.test(w) ? null : w.match(/^([a-z]{3,})(woman|man|child|tooth|foot|mouse|goose|person)$/) || w.match(/^([a-z]{2,})(woman|child)$/);
    if (tail) return R(IRR[tail[2]].map(x => tail[1] + x), 'irr');
    if (VES.includes(w)) return R([w.replace(/fe?$/, 'ves')].concat(FBOTH[w] || []), 'ves');
    if (FS.includes(w)) return R(w + 's', 'fs'); if (/ff$/.test(w)) return R(w + 's', 'fs');
    if (/fe?$/.test(w)) return { w, bad: '-f 結尾，不確定' };
    if (OES.includes(w)) return R(w + 'es', 'oes'); if (OBOTH.includes(w)) return R([w + 'es', w + 's'], 'oes');
    if (OS.includes(w) || /[aeiou]o$/.test(w)) return R(w + 's', 'os'); if (/o$/.test(w)) return { w, bad: '-o 結尾，不確定' };
    if (/^(stomach|monarch|epoch|eunuch)$/.test(w)) return R(w + 's', 's');
    if (/[^aeiou]y$/.test(w)) return R(w.slice(0, -1) + 'ies', 'ies'); if (/y$/.test(w)) return R(w + 's', 'ys');
    if (/[^suiaf]s$/.test(w) && w !== 'lens') return { w, bad: '看起來已經是複數，請寫單數' };
    if (w === 'quiz') return R('quizzes', 'es'); if (/(s|x|z|ch|sh)$/.test(w)) return R(w + 'es', 'es');
    return R(w + 's', 's');
  }
  /* 老師手寫複數（cactus = cacti）→ 看是哪一種規則 */
  function custom(w, p) {
    const known = plural(w), ok = known && !known.bad && known.forms.includes(p); if (ok) return { ...known, p, forms: [p].concat(known.forms.filter(x => x !== p)) };
    const rule = p === w ? 'same' : /fe?$/.test(w) && /ves$/.test(p) ? 'ves' : /fe?$/.test(w) && p === w + 's' ? 'fs' : /o$/.test(w) && p === w + 'es' ? 'oes' : /o$/.test(w) && p === w + 's' ? 'os'
      : /[^aeiou]y$/.test(w) && p === w.slice(0, -1) + 'ies' ? 'ies' : p === w + 'es' ? 'es' : p === w + 's' ? 's' : 'irr';
    return { w, forms: [p], p, rule, mine: true };
  }

  const SETS = {
    reg: 'cat, book, friend, box, dish, bus, sandwich, baby, city, story, toy, monkey, leaf, knife, wolf, potato, tomato, photo',
    irr: 'man, woman, child, person, foot, tooth, goose, mouse, sheep, deer, fish, ox, leaf, knife, shelf',
  };
  const isPluralTopic = (t) => /\bplurals?\b|單複數|複數/i.test(String(t || '')) && !/possessive|所有格|verb|動詞/i.test(String(t || ''));
  const prefill = (t) => { const s = String(t || ''), irr = /irregular|不規則/i.test(s), reg = /regular|規則/i.test(s.replace(/irregular|不規則/ig, ' '));
    return irr && reg ? 'cat, friend, box, dish, baby, city, toy, leaf, wolf, potato, man, child, foot, tooth, mouse, sheep, fish' : irr ? SETS.irr : SETS.reg; };
  const BACK = {}; Object.keys(IRR).concat(Object.keys(SAME), VES, OES).forEach(w => plural(w).forms.forEach(f => { if (f !== w) BACK[f] = w; }));

  function parseList(text) {
    const out = [], bad = [], seen = new Set();
    String(text || '').split(/[,，、;；\n]+/).map(clean).filter(Boolean).forEach(x => {
      const m = x.match(/^([A-Za-z]+)\s*(?:[=＝:：]|->|→)\s*([A-Za-z]+)$/);
      const one = low(m ? m[1] : x), it = m ? custom(one, low(m[2])) : /^[a-z]+$/.test(one) ? plural(BACK[one] || one) : null;
      if (!it || it.bad) { bad.push(x + (it && it.bad ? `（${it.bad}）` : '')); return; }
      if (!seen.has(it.w)) { seen.add(it.w); out.push(it); }
    });
    return { items: out.slice(0, 24), bad, more: Math.max(0, out.length - 24) };
  }

  /* 小朋友常寫錯的樣子：childs、childrens、leafs、citys、foxs、fox's */
  function wrongs(it, withOne) {
    const { w, p } = it, c = [];
    if (withOne && it.rule !== 'same') c.push(w);
    if (it.rule === 'irr') c.push(w + 's', p + 's'); if (it.rule === 'ves') c.push(w + 's', w.replace(/fe?$/, 'fes'), w.replace(/fe?$/, 'vs'));
    if (it.rule === 'ies') c.push(w + 's', w + 'es', w.slice(0, -1) + 'is'); if (it.rule === 'ys') c.push(w.slice(0, -1) + 'ies', w + 'es');
    if (/^(es|oes)$/.test(it.rule)) c.push(w + 's', w + 'ies'); if (/^(s|os|fs)$/.test(it.rule)) c.push(it.rule === 'fs' ? w.replace(/f*e?$/, 'ves') : w + 'es', w + 'ies');
    if (it.rule === 'same') c.push(w + 's', w + 'es', w + 'ies');
    c.push(w + "'s", w + 'es', w + 'ies', w + 's', w);
    return Array.from(new Set(c)).filter(x => !it.forms.includes(x) && (withOne || x !== w || it.rule === 'same')).slice(0, 3);
  }

  function makePrompt({ items, grade, note }) {
    return { system: `You write sentences for a lesson about singular and plural nouns, for Taiwanese elementary students (Grade ${String(grade || 'g4').replace(/\D/g, '') || 4}, English learners).
For EACH noun write 4 different sentences, each with ___ (three underscores) exactly where the noun goes. Every sentence must contain ___ ; never replace the noun with another word such as "animals":
p1, p2, p3: only the PLURAL can go there. g: only the SINGULAR can go there.
The sentence must show the number clearly with grammar: for plural use words like two, many, these, several, "are"; for singular use this, one, each, "is". Never put "a" or "an" directly before ___. Do not write "more than one".
7 to 13 words, easy words, everyday life or animals. Vary how the sentences start. The noun itself (singular or plural) must not appear in the sentence. It must be true and natural for that noun.
Output ONLY JSON: {"s":[{"w":"fox","p1":"...","p2":"...","p3":"...","g":"..."}]}`,
      user: 'Nouns (singular -> plural):\n' + items.map(x => `- ${x.w} -> ${x.p}`).join('\n') + (clean(note) ? '\n\nTeacher note: ' + clean(note).slice(0, 400) : '') };
  }
  function parseSents(text, items) {
    const o = json(text), out = {};
    ((o && o.s) || []).forEach(x => {
      const it = items.find(i => i.w === low(x && x.w)); if (!it) return;
      const ok = (v) => { const s = clean(v).replace(/_{2,}/g, '___'); return (s.match(/___/g) || []).length === 1 && s.length <= 130 && !/\ban? ___/i.test(s) && !toks(s.replace('___', ' ')).some(t => t === it.w || it.forms.includes(t)) ? s : ''; };
      out[it.w] = { p: Array.from(new Set([x.p1, x.p2, x.p3].map(ok).filter(Boolean))), g: ok(x.g) };
    });
    return out;
  }
  function checkPrompt(items, sents) {
    const qs = []; items.filter(i => i.rule !== 'same').forEach(i => { const s = sents[i.w]; if (!s) return; s.p.forEach((q, k) => qs.push({ w: i.w, k, want: 'p', q, i })); if (s.g) qs.push({ w: i.w, k: 'g', want: 's', q: s.g, i }); });
    return { qs, system: `Check sentences about singular and plural nouns. For each line answer which form can correctly fill ___: "p" if ONLY the plural is correct, "s" if ONLY the singular is correct, "b" if both could be correct, "n" if neither is correct or the sentence is strange.
Use the line numbers as keys. Output ONLY JSON, nothing else: {"1":"p","2":"s"}`,
      user: qs.map((x, n) => `${n + 1}. ${x.q}   (singular: ${x.i.w}, plural: ${x.i.p})`).join('\n') };
  }
  function applyCheck(sents, chk, o) {
    const out = {}; Object.keys(sents).forEach(w => { out[w] = { p: sents[w].p.slice(), g: sents[w].g }; });
    chk.qs.forEach((x, n) => { if (low(o[n + 1]) === x.want) return; if (x.k === 'g') out[x.w].g = ''; else out[x.w].p = out[x.w].p.filter(q => q !== x.q); });
    return out;
  }
  async function make({ ask, model, text, grade, note, onProgress }) {
    const { items, bad, more } = parseList(text);
    if (bad.length) throw new Error('這幾個字要請你看一下：' + bad.join('、') + '。不確定的寫成「字 = 複數」，例如 cactus = cacti；不可數的請拿掉。');
    if (items.length < 6) throw new Error('至少要 6 個單字，用逗號分開，例如：fox, baby, leaf');
    const lots = (n) => { const l = []; for (let i = 0; i < items.length; i += n) l.push(items.slice(i, i + n)); return l; };
    if (onProgress) onProgress(1);
    const raw = Object.assign({}, ...await Promise.all(lots(8).map(l => { const p = makePrompt({ items: l, grade, note });
      return ask({ model, max_tokens: 4000, thinking: { type: 'disabled' }, system: p.system, messages: [{ role: 'user', content: p.user }] }, d => { const s = parseSents(textOf(d), l); return Object.keys(s).filter(w => s[w].p.length >= 2).length >= l.length * 0.75 ? s : null;   /* AI 有時候整批忘了留 ___ → 重寫 */ }, 90000); })));
    if (onProgress) onProgress(2);
    const sents = Object.assign({}, ...await Promise.all(lots(8).map(async l => { const mine = {}; l.forEach(i => { if (raw[i.w]) mine[i.w] = raw[i.w]; });
      const c = checkPrompt(l, mine); if (!c.qs.length) return mine;
      return applyCheck(mine, c, await ask({ model, max_tokens: 8000, system: c.system, messages: [{ role: 'user', content: c.user }] }, d => { const o = json(textOf(d)); return o && c.qs.filter((x, n) => o[n + 1]).length >= c.qs.length * 0.85 ? o : null; }, 90000)); })));
    const words = items.map(i => ({ ...i, sp: (sents[i.w] || {}).p || [], sg: (sents[i.w] || {}).g || '' }));
    if (words.filter(x => x.sp.length).length < 4) throw new Error('這次能用的句子太少，請再按一次。');
    return { plurals: words, more };
  }

  let rng = Math.random;
  const setRandom = (f) => { rng = f || Math.random; };
  const mix = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const withAns = (right, ws) => { const o = mix([right].concat(ws)); return { options: o, answer: o.indexOf(right) }; };
  const exp = (x) => `one ${x.w} → two ${x.p}　${RULES[x.rule].zh}`;
  /* 每種規則輪流拿；from＝從第幾輪開始，讓每一關用到不同的字 */
  function spread(words, n, from) {
    const by = Object.keys(RULES).map(r => words.filter(x => x.rule === r)).filter(b => b.length).map(b => b.slice((from || 0) % b.length).concat(b.slice(0, (from || 0) % b.length))), out = [];
    for (let i = 0; out.length < n && by.some(b => b.length > i); i++) by.forEach(b => { if (b[i] && out.length < n) out.push(b[i]); });
    return out;
  }
  function build({ words, title, stamp }) {
    const st = 'pl' + (stamp || Date.now()), out = [], g = clean(title);
    const used = Object.keys(RULES).filter(r => words.some(x => x.rule === r)), of = (r) => words.filter(x => x.rule === r);
    const base = { group: g, zh: '', duration: '', aiTopic: 'Plural nouns: ' + used.map(r => `${RULES[r].en} (${of(r).slice(0, 4).map(x => x.w + ' -> ' + x.p).join(', ')})`).join('; ') };
    const add = (id, type, name, todo, x) => out.push({ ...base, id: st + id, type, order: out.length, title: `${g} · ${name}`, todo, zh: todo, ...x });
    const req = { requires: st + 'ls' };
    const steps = used.map(r => ({ kind: 'learn', say: `${RULES[r].en}　${RULES[r].zh}`, examples: of(r).slice(0, 3).map(x => ({ en: `one ${x.w} → two ${x.p}`, hl: [x.p], zh: '' })) }));
    const gs = used.map(r => ({ label: RULES[r].sk, items: of(r).slice(0, 3).map(x => x.w) })).filter(x => x.items.length >= 2).slice(0, 3);
    if (gs.length >= 2) steps.push({ kind: 'sort', q: '這些字變複數的時候，要用哪一種規則？', groups: gs, why: '先看最後一兩個字母，再想想是不是要記的字' });
    add('ls', 'lesson', '先學一下', '先認識複數的規則，學會了再練習', { srcTopic: g, srcNotes: base.aiTopic, lead: '一個是單數，兩個以上是複數。看最後幾個字母，就知道要怎麼變。', steps, outro: '' });
    const quiz = (id, name, todo, qs, x) => { const q = qs.filter(Boolean); if (q.length >= 3) add(id, 'quiz', name, todo, { ...req, questions: q, ...x }); };
    add('sp', 'type-answer', '單數變複數', '一個變很多個，把複數寫出來', { ...req, variant: 'fill', instruction: 'Write the plural form.', pairs: spread(words, 10).map(x => ({ id: 's' + x.w, prompt: `one ${x.w} → two ________`, answer: x.p, accept: x.forms, explain: exp(x) })) });
    add('ps', 'type-answer', '複數變單數', '反過來，把單數寫出來', { ...req, variant: 'fill', instruction: 'Write the singular form.', pairs: spread(words, 8, 1).map(x => ({ id: 'o' + x.w, prompt: `many ${x.p} → one ________`, answer: x.w, accept: [x.w], explain: exp(x) })) });
    const Q = {
      many: (x, k) => { const s = x.sp[k || 0], o = wrongs(x, true); return s && o.length === 3 ? { id: 'm' + (k || 0) + '-' + x.w, sk: RULES[x.rule].sk, q: s, ...withAns(x.p, o), explain: exp(x) } : null; },
      one: (x) => { if (!x.sg || x.rule === 'same') return null; const o = [x.p].concat(wrongs(x, false)).slice(0, 3); return { id: 'g-' + x.w, sk: '看清楚是一個還是很多個', q: x.sg, ...withAns(x.w, o), explain: `這裡只有一個，所以用單數 ${x.w}。` }; },
      pl: (x) => { const o = wrongs(x, true); return o.length === 3 ? { id: 'p-' + x.w, sk: RULES[x.rule].sk, q: `What is the plural of "${x.w}"?`, ...withAns(x.p, o), explain: exp(x) } : null; },
    };
    const sq = spread(words.filter(x => x.sp.length), 8); let ones = 0;
    const inSent = sq.map((x, i) => { const g1 = i % 3 === 2 && Q.one(x); if (g1) { ones++; return g1; } return Q.many(x, 0); });
    quiz('se', '放進句子', '看清楚是一個還是很多個，選出正確的字', inSent);
    const fix = spread(words.filter(x => x.sp.length >= 2), 8, 1).map((x, i) => { const bad = wrongs(x, i % 2 === 1).filter(v => !/'/.test(v))[0], s = x.sp[1]; return { id: 'f' + x.w, prompt: s.replace('___', /^___/.test(s) ? bad[0].toUpperCase() + bad.slice(1) : bad), wrongPart: /^___/.test(s) ? bad[0].toUpperCase() + bad.slice(1) : bad, answer: x.p, accept: x.forms, explain: exp(x) }; });
    if (fix.length >= 3) add('fx', 'type-answer', '改錯', '標起來的字寫錯了，把它改對', { ...req, variant: 'word', pairs: fix });
    add('wr', 'writing-practice', '造句', '用複數寫句子，照 AI 的建議改好就過關', { ...req, writingPrompts: spread(words, 5, 2).map(x => ({ id: 'w' + x.w, word: x.p, zh: '', instruction: 'Use the plural word in a sentence' })) });
    const done = new Set(inSent.filter(Boolean).map(q => q.id));
    const pool = words.map(Q.pl).concat(words.map(x => Q.many(x, 2) || Q.many(x, 0)), words.map(Q.one)).filter(q => q && !done.has(q.id));
    quiz('ts', '總測驗', '全部混在一起考，80 分過關', pool, { pick: Math.min(10, pool.length) });
    return out;
  }
  return { RULES, SETS, isPluralTopic, prefill, plural, parseList, wrongs, makePrompt, parseSents, checkPrompt, applyCheck, make, build, setRandom };
});
