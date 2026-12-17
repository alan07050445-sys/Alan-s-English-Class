/* phonics-path.js — v815 🔊 Word Study 的「發音拼字」路線（Alan 2026-12-17）
 *
 * 先學一下 → 聽音分類 → 找字母 → 聽寫 → 選對拼法 → 總測驗（80 分，沒過只補弱的那一種聲音）
 *   ⭐ 哪個字唸什麼音**不問 AI**：內建字表（BANK）＋老師寫的那一行。cow 和 snow 都是 ow，AI 很容易分錯
 *   錯的拼法也是程式做的。AI 只寫中文和句子；老師加的、字表沒有的字，請 AI 看一次聲音，怪的標 ⚠、先不放進題目，老師按「留下」才放
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PhonicsPath = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const low = (s) => clean(s).toLowerCase();
  const toks = (s) => low(s).split(/[^a-z'-]+/);
  const L = (s) => s.split(' ');
  const json = (t) => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; } };
  const textOf = (d) => (((d && d.content) || []).find(c => c && c.type !== 'thinking' && c.text) || {}).text || '';

  /* 同一列＝同一個聲音。k＝代表字；set＝主題怎麼寫會選到它 */
  const BANK = [
    { set: 'team', ls: 'ai ay', k: 'rain', w: 'train paint snail chain play stay tray gray brain display' },
    { set: 'team', ls: 'ee ea', k: 'tree', w: 'green sleep queen sweet teach dream peach clean street beach' },
    { set: 'team', ls: 'oa ow', k: 'boat', w: 'coat toast soap goal snow grow slow float window yellow' },
    { set: 'team', ls: 'igh ie', k: 'night', w: 'light fight bright flight pie tie midnight' },
    { set: 'bread', ls: 'ea', k: 'bread', w: 'head heavy spread health ready feather sweater meadow' },
    { set: 'oo', ls: 'oo', k: 'moon', w: 'food spoon school tooth broom pool balloon' },
    { set: 'oo', ls: 'oo', k: 'book', w: 'cook look foot good hook cookie' },
    { set: 'ew', ls: 'ew ue', k: 'glue', w: 'true clue grew chew screw Tuesday' },
    { set: 'diph', ls: 'oi oy', k: 'boy', w: 'coin point soil noise toy joy join enjoy voice annoy' },
    { set: 'diph', ls: 'ou ow', k: 'cow', w: 'house cloud mouth shout town brown crowd count down loud' },
    { set: 'diph', ls: 'au aw', k: 'saw', w: 'sauce launch haunt pause draw lawn yawn straw crawl August' },
    { set: 'vce', ls: 'a_e', k: 'cake', w: 'snake brave grape shake skate game mistake escape' },
    { set: 'vce', ls: 'i_e', k: 'bike', w: 'smile five drive nine crime invite sunshine polite' },
    { set: 'vce', ls: 'o_e', k: 'rope', w: 'stone smoke joke globe broke phone alone explode' },
    { set: 'vce', ls: 'u_e', k: 'cube', w: 'huge mule cute excuse confuse' },
    { set: 'e_e', ls: 'e_e', k: 'theme', w: 'these complete extreme athlete' },
    { set: 'r', ls: 'ar', k: 'car', w: 'star farm shark garden smart party' },
    { set: 'r', ls: 'or', k: 'corn', w: 'fork storm north sport morning horn' },
    { set: 'r', ls: 'er ir ur', k: 'bird', w: 'girl shirt third nurse hurt turtle person fern verb burn' },
    { set: 'cons', ls: 'sh', k: 'ship', w: 'shell brush shark splash shelf fish' },
    { set: 'cons', ls: 'ch', k: 'chair', w: 'lunch cheese chin branch chicken rich' },
    { set: 'cons', ls: 'th', k: 'thumb', w: 'teeth bath think north thunder thick' },
    { set: 'cons', ls: 'ph', k: 'phone', w: 'graph photo dolphin elephant alphabet' },
    { set: 'cons', ls: 'wh', k: 'wheel', w: 'white whisper whistle wheat whip' },
  ].map(b => ({ ...b, ls: L(b.ls), w: L(b.w) }));
  const vceRe = (l) => new RegExp(l[0] + '([^aeiouwxy])e(?:s|d)?$');
  const SOUND = {};                 // 代表字 → 聲音；「字|字母」→ 聲音
  BANK.forEach(b => { [b.k].concat(b.w).forEach(x => { const w = low(x), m = find(w, b.ls); if (m) SOUND[w + '|' + m.l] = b.k; }); });
  /* 拼法一樣、聲音不同（只有母音會變的）→ 念出來不知道是哪一個 */
  const TWO = L('read lead wind bow row sow live tear wound dove bass minute');
  const HOMO = ['meat meet', 'sea see', 'week weak', 'feet feat', 'steel steal', 'heel heal', 'peel peal', 'creek creak', 'flea flee', 'beet beat', 'bee be', 'tea tee', 'plain plane', 'sail sale', 'tail tale', 'mail male', 'pail pale', 'maid made', 'wait weight', 'waist waste', 'main mane', 'rain reign', 'pain pane', 'day dey', 'gray grey', 'way weigh',
    'road rode', 'loan lone', 'groan grown', 'throne thrown', 'toe tow', 'blew blue', 'flew flu flue', 'new knew', 'dew due', 'threw through', 'flour flower', 'foul fowl', 'right write', 'night knight', 'tie thai', 'stair stare', 'bread bred', 'hall haul', 'paws pause', 'saw sore', 'whale wail', 'which witch', 'whole hole', 'peace piece', 'for four', 'fur fir', 'berth birth', 'wood would', 'root route', 'grate great', 'break brake', 'toad towed', 'bore boar', 'moan mown', 'brows browse', 'clause claws', 'boy buoy', 'phase faze'].map(L);
  const homo = (a, b) => HOMO.some(h => h.includes(a) && h.includes(b));
  const hasHomo = (w) => HOMO.some(h => h.includes(w));
  /* 拿掉字尾 e 剛好是另一個字（hide → hid、slide → slid 放進句子也通）→ 不拿來當錯的拼法 */
  const REAL = new Set(L('mad man hat rat tap cap can plan fat hid bit kit pin slid rid rip strip dim fin win grip spin hop not rob cod rod glob slop cut tub cub hug us plum scrap met fed sped bet red bred led shoot sweat shin form gaol chop shop sip sell save chip ship seep hot cot got rot lot boot loot moth cloth'));

  /* 這個字裡，哪一組字母、在第幾個位置 */
  function find(word, ls) {
    const w = low(word); let best = null;
    ls.forEach(l => {
      if (l.includes('_')) { const m = w.match(vceRe(l)); if (m && !/[aeiou]/.test(w[m.index - 1] || '')) best = best || { l, i: m.index, c: m[1], tail: w.slice(m.index + 3) }; return; }
      const i = w.indexOf(l); if (i >= 0 && (!best || i < best.i || (i === best.i && l.length > best.l.length))) best = { l, i };
    });
    return best;
  }
  const put = (w, m, x) => w.slice(0, m.i) + x + w.slice(m.i + m.l.length);
  const gap = (w, m) => (m.l.includes('_') ? w.slice(0, m.i) + '__' + m.c + '__' + m.tail : put(w, m, '___'));

  const ALT = { ai: 'ay ae ia', ay: 'ai ae ey', ee: 'ea ie ei', ea: 'ee ae ie', oa: 'ow oe ao', ow: 'oa ou oe wo', ou: 'ow oo uo', oi: 'oy io oe', oy: 'oi oe yo', au: 'aw ou ua', aw: 'au ow wa', oo: 'ou ue ew', igh: 'ie ihg ige', ie: 'igh ei ia', ew: 'ue oo we', ue: 'ew oo eu',
    ar: 'er or ra', or: 'ar er ro', er: 'ir ur re', ir: 'er ur ri', ur: 'er ir ru', sh: 'ch hs sch', ch: 'sh tch hc', th: 'ht tt sh', ph: 'f ff hp', wh: 'w hw ph' };
  const TEAM = { a: 'ai', e: 'ee', o: 'oa', u: 'ew' };
  /* 三個拼錯的樣子 */
  function misspell(x) {
    const { w, m } = x; let c;
    if (m.l.includes('_')) { const v = m.l[0], h = w.slice(0, m.i), t = m.tail; c = [h + v + 'e' + m.c + t, v === 'i' ? h + 'y' + m.c + 'e' + t : h + TEAM[v] + m.c + t, h + v + m.c + t, h + v + m.c + m.c + 'e' + t].filter(y => !REAL.has(y)); }
    else c = L(ALT[m.l] || '').concat(x.ls.filter(l => l !== m.l && !l.includes('_')), [m.l.split('').reverse().join(''), m.l[0], m.l + m.l.slice(-1)]).filter(Boolean).map(l => put(w, m, l)).filter(y => !REAL.has(y));
    return Array.from(new Set(c)).filter(y => y !== w && !homo(w, y)).slice(0, 3);
  }

  const bad1 = /suffix|prefix|字首|字尾|root|字根|plural|複數|\bv\/?c?c?c?\/?v\b/i;
  /* 主題裡直接寫了哪些字母（ai, ay, ea）。or／er 平常的字裡也會出現，要有寫 r-controlled 才算 */
  const letters = (t) => { const r = /r[- ]?controlled|bossy/i.test(t), all = Array.from(new Set(BANK.flatMap(b => b.ls))); return toks(String(t || '').replace(/[\/、，,&+\-]/g, ' ').replace(/([aeiou])_e/ig, '$1qe')).map(x => x.replace(/^([aeiou])qe$/, '$1_e')).filter((x, i, a) => all.includes(x) && a.indexOf(x) === i && (r || x !== 'or')); };
  const isPhonicsTopic = (t) => { const s = String(t || ''); return !bad1.test(s) && (/vowel|digraph|diphthong|\bvce\b|silent[- ]e|magic[- ]e|r[- ]?controlled|bossy r|phonics|發音|母音|長音/i.test(s) || letters(s).length >= 2 || (letters(s).length === 1 && /^[a-z_\s]{2,4}$/i.test(clean(s)))); };
  function prefill(topic) {
    const t = String(topic || ''), ls = letters(t);
    let gs;
    if (ls.length) gs = BANK.map(b => ({ ...b, ls: b.ls.filter(l => ls.includes(l)) })).filter(b => b.ls.length).map(b => ({ ...b, w: b.w.filter(w => find(w, b.ls)) })).filter(b => b.w.length >= 2);
    else { const S = /vce|silent|magic/i.test(t) ? 'vce' : /diphthong/i.test(t) ? 'diph' : /controlled|bossy/i.test(t) ? 'r' : /digraph/i.test(t) && !/vowel|母音/i.test(t) ? 'cons' : 'team'; gs = BANK.filter(b => b.set === S); }
    gs = gs.slice(0, 6); const n = Math.max(3, Math.min(6, Math.floor(24 / Math.max(1, gs.length))));
    const kw = (b) => (find(b.k, b.ls) ? b.k : b.w[0]);
    const pick = (b) => { const by = b.ls.map(l => b.w.filter(w => w !== kw(b) && (find(w, b.ls) || {}).l === l)), o = []; for (let i = 0; o.length < n && by.some(x => x.length > i); i++) by.forEach(x => { if (x[i] && o.length < n) o.push(x[i]); }); return o; };
    return gs.map(b => `${b.ls.join(' / ')} = ${kw(b)}: ${pick(b).join(', ')}`).join('\n');
  }

  function parseGroups(text) {
    const groups = [], bad = [], words = [], seen = new Set(); let more = 0;
    String(text || '').split(/\n+/).map(clean).filter(Boolean).forEach(line => {
      const m = line.match(/^([a-z_\s\/,、，-]+?)\s*[=＝]\s*([a-z]+)\s*[:：]\s*(.+)$/i);
      const ls = m ? Array.from(new Set(low(m[1]).split(/[\s\/,、，-]+/).filter(x => /^[a-z]{1,4}$|^[aeiou]_e$/.test(x)))) : [];
      const k = m && low(m[2]);
      if (!m || !ls.length) { bad.push(`「${line.slice(0, 24)}」看不懂，寫成：ow / ou = cow: town, cloud`); return; }
      const km = find(k, ls); if (!km) { bad.push(`${k} 裡面沒有 ${ls.join('、')}`); return; }
      if (groups.some(g => g.k === k)) { bad.push(`${k} 寫了兩行`); return; }
      const snd = SOUND[k + '|' + km.l] || k; groups.push({ k, ls, snd });
      m[3].split(/[,，、;；]+/).map(clean).filter(Boolean).forEach(raw => {
        const w = low(raw); if (!/^[a-z]{2,}$/.test(w)) { bad.push(`${raw}（只能是一個英文單字）`); return; }
        if (w === k || seen.has(w)) return;
        const f = find(w, ls); if (!f) { bad.push(`${w} 裡面沒有 ${ls.join('、')}`); return; }
        if (TWO.includes(w)) { bad.push(`${w} 有兩種唸法，聽不出是哪一個`); return; }
        const known = SOUND[w + '|' + f.l]; if (known && SOUND[k + '|' + km.l] && known !== snd) { bad.push(`${w} 的 ${f.l} 唸起來像 ${known}，不像 ${k}`); return; }
        seen.add(w); if (words.length >= 30) { more++; return; }
        words.push({ w, show: /^August$|day$/i.test(raw) && /^[A-Z]/.test(raw) ? raw : w, k, m: f, ls, known: !!known });
      });
    });
    const out = words.map(x => ({ ...x, multi: groups.some(g => g.k !== x.k && g.ls.some(l => !x.ls.includes(l) && find(x.w, [l]))) }));
    return { groups: groups.filter(g => out.some(x => x.k === g.k)), words: out, bad, more };
  }

  /* 一個音節的字比較聽得清楚：yellow 裡面還有 e 的聲音 */
  const one = (w) => (w.replace(/e$/, '').match(/[aeiouy]+/g) || []).length <= 1;
  function makePrompt({ words, grade, note }) {
    return { system: `You write sentences for a spelling lesson for Taiwanese elementary students (Grade ${String(grade || 'g4').replace(/\D/g, '') || 4}, English learners).
For EACH word give: zh = the most common meaning in Traditional Chinese (Taiwan), 1 to 6 characters, no English; s1 and s2 = two different sentences, each with ___ (three underscores) exactly where the word goes.
The sentence must make it easy to guess the word from its meaning. Use the word exactly as given (do not change its ending). 6 to 12 easy words, everyday life. The word itself must not appear anywhere in the sentence. Every sentence must contain ___ exactly once.
Output ONLY JSON: {"s":[{"w":"coin","zh":"硬幣","s1":"She put a ___ in the piggy bank.","s2":"..."}]}`,
      user: 'Words:\n' + words.map(x => '- ' + x.show).join('\n') + (clean(note) ? '\n\nTeacher note: ' + clean(note).slice(0, 400) : '') };
  }
  function parseSents(text, words) {
    const o = json(text), out = {};
    ((o && o.s) || []).forEach(x => {
      const it = words.find(i => i.w === low(x && x.w)); if (!it) return;
      const ok = (v) => { const s = clean(v).replace(/_{2,}/g, '___'); return (s.match(/___/g) || []).length === 1 && s.length <= 130 && !toks(s.replace('___', ' ')).includes(it.w) ? s : ''; };
      out[it.w] = { zh: clean(x.zh).replace(/[A-Za-z]+/g, '').trim().slice(0, 14), s: Array.from(new Set([x.s1, x.s2].map(ok).filter(Boolean))) };
    });
    return out;
  }
  function checkPrompt(words, sents) {
    const qs = [];
    words.forEach(x => { const s = sents[x.w]; if (s) s.s.forEach(q => { const o = misspell(x), at = qs.length % 4; o.splice(Math.min(at, o.length), 0, x.show); qs.push({ x, q, o, at: o.indexOf(x.show) + 1 }); }); if (!x.known) qs.push({ x, snd: true }); });
    return { qs, system: `You check a spelling lesson. There are two kinds of lines.
FIT lines: a sentence with ___ and numbered choices. Answer with a list of every choice number that is a correctly spelled real English word AND fits the sentence (grammar and meaning). [] if none fits or the sentence is strange.
SOUND lines: answer "y" if the named letters make the same sound in both words (General American), otherwise "n".
Use the line numbers as keys. Output ONLY JSON, nothing else: {"1":[2],"2":"y"}`,
      user: qs.map((y, n) => y.snd ? `${n + 1}. SOUND: the letters "${y.x.m.l}" in "${y.x.w}" and the letters in "${y.x.k}"` : `${n + 1}. FIT: ${y.q}   ${y.o.map((v, i) => `${i + 1}) ${v}`).join('  ')}`).join('\n') };
  }
  function applyCheck(words, sents, chk, o) {
    const out = {}; Object.keys(sents).forEach(w => { out[w] = { ...sents[w], s: [] }; });
    chk.qs.forEach((y, n) => { const a = o[n + 1], e = out[y.x.w] || (out[y.x.w] = { zh: '', s: [] }); if (y.snd) { if (low(a) === 'n') e.warn = true; return; } if (Array.isArray(a) && a.length === 1 && Number(a[0]) === y.at) e.s.push(y.q); });
    return out;
  }
  async function make({ ask, model, text, grade, note, onProgress }) {
    const { groups, words, bad, more } = parseGroups(text);
    if (bad.length) throw new Error('這幾個要請你看一下：' + bad.join('；') + '。');
    if (words.length < 8) throw new Error('單字太少，一共至少要 8 個。');
    const lots = []; for (let i = 0; i < words.length; i += 8) lots.push(words.slice(i, i + 8));
    if (onProgress) onProgress(1);
    const raw = Object.assign({}, ...await Promise.all(lots.map(l => { const p = makePrompt({ words: l, grade, note });
      return ask({ model, max_tokens: 3000, thinking: { type: 'disabled' }, system: p.system, messages: [{ role: 'user', content: p.user }] }, d => { const s = parseSents(textOf(d), l); return Object.keys(s).filter(w => s[w].s.length && s[w].zh).length >= l.length * 0.75 ? s : null; }, 90000); })));
    if (onProgress) onProgress(2);
    const info = Object.assign({}, ...await Promise.all(lots.map(async l => { const mine = {}; l.forEach(x => { if (raw[x.w]) mine[x.w] = raw[x.w]; });
      const c = checkPrompt(l, mine); if (!c.qs.length) return mine;
      return applyCheck(l, mine, c, await ask({ model, max_tokens: 8000, system: c.system, messages: [{ role: 'user', content: c.user }] }, d => { const o = json(textOf(d)); return o && c.qs.filter((y, n) => o[n + 1] != null).length >= c.qs.length * 0.85 ? o : null; }, 90000)); })));
    const out = words.map(x => ({ ...x, zh: (info[x.w] || {}).zh || '', s: (info[x.w] || {}).s || [], warn: !!(info[x.w] || {}).warn }));
    if (out.filter(x => x.s.length).length < 4) throw new Error('這次能用的句子太少，請再按一次。');
    return { phonics: { groups, words: out }, more };
  }

  let rng = Math.random;
  const setRandom = (f) => { rng = f || Math.random; };
  const mix = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const withAns = (right, ws) => { const o = mix([right].concat(ws)); return { options: o, answer: o.indexOf(right) }; };
  const TIP = { 'ai ay': 'ai 常在字的中間，ay 常在字尾。', 'oi oy': 'oi 常在字的中間，oy 常在字尾。', 'au aw': 'au 常在開頭或中間，字尾用 aw。', 'oa ow': 'oa 常在字的中間，ow 常在字尾。', 'ou ow': 'ou 不會在字尾（cow 用 ow）；中間兩種都有，要記。', 'ee ea': '聲音一樣，要把整個字記起來。', 'er ir ur': '三種拼法聲音一樣，要把整個字記起來。', 'ew ue': '聲音一樣，要把整個字記起來。', 'igh ie': 'igh 的 gh 不出聲。' };
  const EMPTY = L('map pig sun hop bed');          // 只有一種聲音時，拿來當「不是這個聲音」
  function spread(words, groups, n, from) {
    const by = groups.map(g => words.filter(x => x.k === g.k)).filter(b => b.length).map(b => { const r = (from || 0) % b.length; return b.slice(r).concat(b.slice(0, r)); }), out = [];
    for (let i = 0; out.length < n && by.some(b => b.length > i); i++) by.forEach(b => { if (b[i] && out.length < n) out.push(b[i]); });
    return out;
  }
  function build({ phonics, title, stamp }) {
    const st = 'ph' + (stamp || Date.now()), out = [], g = clean(title), words = phonics.words.filter(x => !x.warn), groups = phonics.groups.filter(x => words.some(w => w.k === x.k));
    const of = (k) => words.filter(x => x.k === k), name = (x) => x.ls.join(' / '), G = (x) => groups.find(y => y.k === x.k), sk = (x) => `${name(G(x))}（${x.k}）`;
    const base = { group: g, zh: '', duration: '', aiTopic: 'Spelling patterns: ' + groups.map(x => `${name(x)} as in ${x.k} (${of(x.k).slice(0, 5).map(y => y.w).join(', ')})`).join('; ') };
    const add = (id, type, nm, todo, x) => out.push({ ...base, id: st + id, type, order: out.length, title: `${g} · ${nm}`, todo, zh: todo, ...x });
    const req = { requires: st + 'ls' }, zhOf = (x) => (x.zh ? `${x.show}（${x.zh}）` : x.show);
    const exp = (x) => `${zhOf(x)}：${x.m.l} 的聲音像 ${x.k}`;
    const hl = (x) => (x.m.l.includes('_') ? x.w.slice(x.m.i, x.m.i + 3) : x.show.slice(x.m.i, x.m.i + x.m.l.length));
    const steps = groups.map(x => ({ kind: 'learn', say: `${name(x)}　聲音像 ${x.k}。${x.ls[0].includes('_') ? '字尾的 e 不出聲。' : TIP[x.ls.join(' ')] || ''}`,
      examples: spread(of(x.k), x.ls.map(l => ({ k: l })), 0).concat(x.ls.map(l => of(x.k).find(y => y.m.l === l)).filter(Boolean), of(x.k)).filter((y, i, a) => a.indexOf(y) === i).slice(0, 3).map(y => ({ en: y.show, hl: [hl(y)], zh: y.zh || '' })) }));
    const dup = groups.flatMap(x => x.ls).find((l, i, a) => a.indexOf(l) !== i);
    if (dup) { const two = groups.filter(x => x.ls.includes(dup)).map(x => [x, of(x.k).find(y => y.m.l === dup)]).filter(p => p[1]); if (two.length >= 2) steps.push({ kind: 'learn', say: `小心！${dup} 有 ${two.length} 種聲音。`, examples: two.slice(0, 3).map(([x, y]) => ({ en: y.show, hl: [dup], zh: `聲音像 ${x.k}` })) }); }
    /* 一個音節、沒有混到別組字母的優先 */
    const clear = (k) => { const a = of(k).filter(x => !x.multi && !x.warn), b = a.filter(x => one(x.w)); return b.length >= 2 ? b : a; };
    const gs = groups.map(x => ({ label: x.k, items: clear(x.k).slice(0, 3).map(y => y.show) })).filter(x => x.items.length >= 2).slice(0, 3);
    if (gs.length >= 2) steps.push({ kind: 'sort', q: '唸唸看，這些字的聲音像哪一個？', groups: gs, why: '先找出字母，再唸出聲音' });
    add('ls', 'lesson', '先學一下', '先聽聲音、看字母，學會了再練習', { srcTopic: g, srcNotes: base.aiTopic, lead: '按 🔊 聽聽看，標起來的字母一起發一個聲音。', steps, outro: '' });
    /* 聽音分類：一次最多 4 種聲音；只有一種聲音就分「是／不是」 */
    const sg = groups.filter(x => clear(x.k).length >= 2), per = sg.length > 4 ? Math.ceil(sg.length / 2) : 4;
    for (let i = 0, p = 0; i < sg.length; i += per, p++) {
      const part = sg.slice(i, i + per), many = part.length >= 2, n = part.length >= 4 ? 3 : 4;
      const cats = part.map(x => x.k).concat(many ? [] : ['不是這個聲音']);
      const ws = part.flatMap(x => clear(x.k).slice(0, many ? n : 6).map(y => ({ id: 's' + y.w, word: y.show, category: x.k }))).concat(many ? [] : EMPTY.slice(0, 4).map(w => ({ id: 'n' + w, word: w, category: cats[1] })));
      const hints = {}; part.forEach(x => { hints[x.k] = name(x); });
      add('so' + (p || ''), 'word-sort', '聽音分類' + (sg.length > per ? ` ${p + 1}` : ''), '只聽聲音，分到聲音一樣的那一格', { ...req, sortListen: true, sortCategories: cats, sortHints: hints, sortWords: ws });
    }
    const quiz = (id, nm, todo, qs, x) => { const q = qs.filter(Boolean); if (q.length >= 3) add(id, 'quiz', nm, todo, { ...req, questions: q, ...x }); };
    const used = Array.from(new Set(groups.flatMap(x => x.ls)));
    const Q = {
      letters: (x) => {
        const v = x.m.l.includes('_'), pool = v ? used.filter(l => l.includes('_')).concat(L('a_e i_e o_e u_e')) : L(ALT[x.m.l] || '').filter(l => ALT[l]).concat(mix(used), L(ALT[x.m.l] || ''), L('ea oa ou er'));
        const o = Array.from(new Set(pool)).filter(l => l !== x.m.l && l.includes('_') === v && (v || !homo(x.w, put(x.w, x.m, l)))).slice(0, 3);
        return o.length === 3 ? { id: 'l-' + x.w, sk: sk(x), say: x.show, q: gap(x.show, x.m) + (x.zh ? `　${x.zh}` : ''), ...withAns(x.m.l, o), explain: exp(x) } : null;
      },
      spell: (x, i) => { const s = x.s[i || 0], o = misspell(x).map(y => (x.show === x.w ? y : y[0].toUpperCase() + y.slice(1))), up = (w) => (s && /^___/.test(s) ? w[0].toUpperCase() + w.slice(1) : w); return s && o.length === 3 ? { id: 'p' + (i || 0) + '-' + x.w, sk: sk(x), q: s, ...withAns(up(x.show), o.map(up)), explain: exp(x) } : null; },
      same: (x) => {
        if (x.warn || x.multi) return null;
        const ow = mix(groups.filter(y => y.k !== x.k).flatMap(y => clear(y.k)).filter(y => one(y.w))); ow.sort((a, b) => (b.m.l === x.m.l) - (a.m.l === x.m.l));   // 同字母不同聲音的先拿來當陷阱
        const o = ow.map(y => y.show).concat(mix(EMPTY)).slice(0, 3), km = find(x.k, G(x).ls);
        return { id: 'h-' + x.w, sk: sk(x), say: x.k, q: `Which word has the "${km.l}" sound in "${x.k}"?`, ...withAns(x.show, o), explain: exp(x) };
      },
    };
    const first = spread(words, groups, 8), second = spread(words, groups, 10, 1);
    quiz('fl', '找字母', '聽聲音，把少掉的字母選出來', first.map(Q.letters));
    add('sp', 'spelling', '聽寫', '聽發音，把整個字拼出來', { ...req, spellShowZh: true, spellWords: second.filter(x => !hasHomo(x.w) || x.zh).map(x => ({ id: 'd' + x.w, word: x.show, zh: x.zh || '' })) });
    quiz('se', '選對拼法', '看句子，選出拼對的字', spread(words.filter(x => x.s.length), groups, 8, 2).map(x => Q.spell(x, 0)));
    const done = new Set(out.flatMap(x => (x.questions || []).map(q => q.id)));
    const pool = words.map(Q.letters).concat(words.map(x => Q.spell(x, 1)), words.map(x => Q.spell(x, 0)), words.map(Q.same)).filter(q => q && !done.has(q.id));
    quiz('ts', '總測驗', '全部混在一起考，80 分過關', pool, { pick: Math.min(10, pool.length) });
    return out;
  }
  return { BANK, isPhonicsTopic, prefill, parseGroups, find, misspell, makePrompt, parseSents, checkPrompt, applyCheck, make, build, setRandom };
});
