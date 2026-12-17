/* reading-path.js — v812 📖 Reading 闖關路線（Alan 2026-12-17）
 *
 * 每一篇都一樣的順序：讀之前先知道 → 分段閱讀 → 閱讀技巧（1～2 種，一種一關）→ 總測驗（80 分）
 * 讀之前、分段題目、原本四種技巧沿用網站已經有的出題；這裡負責
 *   ① 把貼上的文章切成幾段
 *   ② 六種新的技巧（找證據、寫摘要、預測、故事元素、詩的寫法、押韻）——一樣是「卡片放進格子」，播放器共用
 *   ③ 總測驗題庫：新題目、每題標能力 → 沒過只補弱的那一種
 *   ④ 檢查：引用的句子要真的在文章裡（程式查）＋第二個 AI 只看文章重做一次，兩個答案都說得通的丟掉
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ReadingPath = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const PICK = 10, ASK = 20, MIN = 6, MAX_SKILLS = 2, WRITE = 2;
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const norm = (s) => clean(s).toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9']+/g, ' ').trim();
  const words = (s) => (String(s || '').match(/[A-Za-z0-9'’]+/g) || []).length;
  const json = (t) => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; } };
  const textOf = (d) => (((d && d.content) || []).find(c => c && c.type !== 'thinking' && c.text) || {}).text || '';
  const FAST = { thinking: { type: 'disabled' } };
  const inText = (q, passage, min) => { const n = norm(q); return !!n && n.split(' ').length >= (min || 3) && (' ' + norm(passage) + ' ').indexOf(' ' + n + ' ') >= 0; };

  /* 能力（總測驗每題標一個） */
  const SK = { main: '主旨大意', detail: '找細節', infer: '推論', word: '從上下文猜字', why: '原因和順序' };
  /* 十種技巧；isNew＝這個檔案出的 */
  const Z = (id, label, ico) => ({ id, label, ico });
  const SKILLS = {
    'sequence':         { ico: '🔢', en: 'Sequencing', zh: '事件排序' },
    'cause-effect':     { ico: '⚡', en: 'Cause & Effect', zh: '因果關係' },
    'problem-solution': { ico: '🧩', en: 'Problem & Solution', zh: '問題與解決' },
    'compare-contrast': { ico: '⚖️', en: 'Compare & Contrast', zh: '比較對照' },
    'text-evidence': { isNew: true, ico: '🔎', en: 'Text Evidence', zh: '找證據', tip: '每一格是一個說法，把可以證明它的句子放進去', verbatim: true, dyn: [2, 3], min: 5,
      how: 'Write 3 clear statements about the text (conclusions a reader can make, in your own simple words). Cards: 6 sentences copied EXACTLY from the text, 2 for each statement. Each sentence must prove only ONE of the statements. The card text "t" must be word for word from the text (shorten only by choosing shorter sentences).' },
    'summarize': { isNew: true, ico: '📝', en: 'Summarize', zh: '寫摘要', tip: '重點照起因、經過、結果放好，小細節放進「不用寫」', min: 6,
      zones: [Z('begin', 'Beginning 起因', '1️⃣'), Z('middle', 'Middle 經過', '2️⃣'), Z('end', 'End 結果', '3️⃣'), Z('extra', 'Small details 小細節（摘要不用寫）', '✂️')], need: ['begin', 'middle', 'end', 'extra'],
      how: 'Cards: 8 short sentences in simple words. 2 for "begin" (how it starts or why), 2 for "middle" (what happens next), 2 for "end" (the result), 2 for "extra" (true but tiny details a summary leaves out, such as a colour or a number). First find the ONE main chain of events in the text: "begin", "middle" and "end" must all be steps of that chain, in order. Facts that only describe something (looks, size, food, habits) are never "begin"; use them for "extra". An "extra" card must not be a step of the chain.' },
    'predict': { isNew: true, ico: '🔮', en: 'Predict & Confirm', zh: '預測和確認', tip: '這些是讀之前的猜測。回文章找找看，哪些真的發生了？', min: 6,
      zones: [Z('yes', 'Confirmed 猜對了', '✅'), Z('no', 'Not confirmed 沒有發生', '❌')], need: ['yes', 'no'],
      how: 'Cards: 8 predictions a reader could make from the title and the first lines, each starting with "I think". 4 for "yes" (the text later shows it is true) and 4 for "no" (the text later shows something different). For every card "quote" is the sentence that confirms it or shows it is wrong.' },
    'story': { isNew: true, ico: '🎭', en: 'Story Elements', zh: '故事元素', tip: '人物、時間地點、發生的事，各放進自己的格子', min: 6,
      zones: [Z('char', 'Characters 人物', '🧑'), Z('setting', 'Setting 時間和地點', '🏞️'), Z('plot', 'Plot 發生的事', '🎬')], need: ['char', 'setting', 'plot'],
      how: 'Cards: 8 to 9 short cards. "char" = a character with a few describing words; "setting" = only where or when; "plot" = something that happens (a full sentence). A plot card must not be only a description of a person or place.' },
    'poem-language': { isNew: true, ico: '🎨', en: 'Figurative Language', zh: '詩的寫法', tip: '看看這一句用了哪一種寫法', verbatim: true, min: 4, drop: true, poem: true,
      zones: [Z('simile', 'Simile 明喻（像…一樣）', '🪞'), Z('metaphor', 'Metaphor 暗喻（直接說「是」）', '🎭'), Z('person', 'Personification 擬人', '🙂'), Z('sound', 'Onomatopoeia 狀聲詞', '🔊')], need: [],
      how: 'Cards: 4 to 8 lines or phrases copied EXACTLY from the poem, each using one of: "simile" (like / as), "metaphor" (says one thing IS another), "person" (a thing acts like a person), "sound" (a word that sounds like the noise). Use only kinds that are really in the poem. Each card must fit only one kind.' },
    'poem-rhyme': { isNew: true, ico: '🎵', en: 'Rhyme', zh: '押韻', tip: '唸出來聽聽看，把押韻的字放在一起', verbatim: true, one: true, dyn: [2, 4], min: 4, poem: true,
      how: 'Find 2 to 4 rhyme families among the words at the ends of the lines. Each statement label is one end word. Cards: the OTHER end words from the poem that rhyme with it (single words copied from the poem, never the label word itself, at least 1 for each family, at least 4 cards in all).' },
    /* v816 畫出你看到的：不是放卡片。一張卡＝一個畫面 { text 原文, see 要畫到的東西, why 中文說明 }；不打分 */
    'visualize': { isNew: true, draw: true, ico: '🖍️', en: 'Visualize', zh: '畫出你看到的', tip: '讀一小段，把腦中的畫面畫出來，再寫一句', min: 2 },
  };
  const OLD = Object.keys(SKILLS).filter(k => !SKILLS[k].isNew), NEW = Object.keys(SKILLS).filter(k => SKILLS[k].isNew);
  const isNew = (k) => !!(SKILLS[k] && SKILLS[k].isNew);

  /* ① 切段：有空行照空行；影片逐字稿去掉時間碼；太短的合併、太長的照句子切開 */
  function split(text) {
    let t = String(text || '').replace(/\r/g, '').replace(/^\s*\[?\(?\d{1,2}:\d{2}(?::\d{2})?\)?\]?\s*/gm, '').replace(/[ \t]+/g, ' ').trim();
    if (!t) return [];
    const lines = t.split('\n').map(x => x.trim()), full = lines.filter(Boolean), short = full.filter(x => words(x) < 13).length / full.length > 0.7;
    const timed = /\d{1,2}:\d{2}/.test(String(text).slice(0, 400)) && t !== String(text).trim();
    if (short && full.length >= 4 && words(t) <= 260 && !timed) {           // 詩：照分段，換行留著
      const st = t.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean), out = [];
      st.forEach(x => { const l = out[out.length - 1]; if (l && words(l) < 35) out[out.length - 1] = l + '\n\n' + x; else out.push(x); });
      return out;
    }
    const paras = /\n\s*\n/.test(t) ? t.split(/\n\s*\n/).map(clean) : short ? [clean(t)] : lines.map(clean);
    const bits = [];
    paras.filter(Boolean).forEach(p => {
      if (words(p) <= 170) { bits.push(p); return; }
      const ss = p.match(/[^.!?]+(?:[.!?]+["'”’)]*|$)/g) || [p]; const n = Math.max(2, Math.round(words(p) / 110)), each = words(p) / n; let cur = '';
      ss.forEach(s => { cur = clean(cur + ' ' + s); if (words(cur) >= each) { bits.push(cur); cur = ''; } });
      if (cur) { if (words(cur) < 30 && bits.length) bits[bits.length - 1] += ' ' + cur; else bits.push(cur); }
    });
    const out = [];
    bits.forEach(p => { const l = out[out.length - 1]; if (l && (words(l) < 60 || (words(p) < 25 && words(l) < 100)) && words(l) + words(p) <= 190) out[out.length - 1] = l + '\n\n' + p; else out.push(p); });
    return out;
  }

  /* ② 技巧 */
  function pickPrompt(title, passage) {
    return { system: `Choose the reading skills that fit a text best, for Taiwanese elementary students. Answer with ONLY JSON: {"skills":["id1","id2"]} (2 ids, best first).
ids: sequence (clear order of at least 5 events), cause-effect, problem-solution, compare-contrast (really compares two things), text-evidence, summarize (clear beginning, middle, end), predict (a story or surprising facts), story (fiction with characters and a setting), poem-language and poem-rhyme (ONLY for a poem), visualize (several parts describe how a place, person, animal or thing LOOKS, so a child can draw them).
Do not choose a skill when the text does not have enough for it.`, user: `${clean(title)}\n\n${String(passage).slice(0, 6000)}` };
  }
  function parsePick(t) { const o = json(t); return o && Array.isArray(o.skills) ? Array.from(new Set(o.skills.map(String))).filter(k => SKILLS[k]).slice(0, MAX_SKILLS) : []; }
  /* v816 畫面：原文要一字不差、要畫到的東西也要在那一段裡；照文章的順序排 */
  const SCENES = 3;
  function drawPrompt({ title, passage, grade, note }) {
    return { system: `You choose scenes for a "visualize" reading activity for Taiwanese elementary students (Grade ${String(grade || 'g4').replace(/\D/g, '') || 4}, English learners). They read a short piece, then draw what they see in their mind.
Choose the ${SCENES} pieces that are easiest to picture, from different parts of the text (beginning, middle and end when possible).
"text": 1 to 3 sentences in a row (or 2 to 4 poem lines), 8 to 50 words, copied word for word. Change nothing, skip nothing. It must make sense when read alone.
"see": 3 or 4 short phrases (1 to 5 words) copied word for word from that piece: things a child can DRAW (who, what, colour, size, shape, number, place, action). No feelings or ideas that cannot be drawn. All different. Copy the exact words, do not reword: from "Bees put honey in small wax rooms with six sides." write "honey", "small wax rooms", "six sides" (right), not "honey bee" or "six-sided room" (wrong).
"zh": one short Traditional Chinese sentence (Taiwan) telling the child which picture to draw. Do not add anything the piece does not say.
Output ONLY JSON: {"scenes":[{"text":"...","see":["...","...","..."],"zh":"..."}]}`,
      user: `Title: ${clean(title)}\n\nText:\n${String(passage).slice(0, 14000)}` + (clean(note) ? `\n\nTeacher's request: ${clean(note).slice(0, 400)}` : '') };
  }
  /* 照文章原本的樣子拿（詩的換行要在）；對不到就用 AI 給的 */
  function asWritten(tx, passage) {
    const ws = String(tx).match(/[A-Za-z0-9]+/g) || []; if (!ws.length) return tx;
    const m = String(passage).match(new RegExp('\\b' + ws.join('[^A-Za-z0-9]+') + '\\b[.!?,;:"”’\']*', 'i'));
    return m ? m[0].split('\n').map(clean).filter(Boolean).join('\n').replace(/[,;:]$/, '') : tx;
  }
  function parseDraw(t, passage, stamp) {
    const o = json(t), at = (x) => norm(passage).indexOf(norm(x)), out = [];
    ((o && o.scenes) || []).forEach((c, i) => {
      const tx = clean(c && c.text).replace(/^["“]|["”]$/g, ''); if (!tx || words(tx) > 70 || !inText(tx, passage, 6)) return;
      if (out.some(y => norm(y.text).includes(norm(tx)) || norm(tx).includes(norm(y.text)))) return;
      const see = []; (Array.isArray(c.see) ? c.see : []).map(clean).forEach(v => { if (v && words(v) <= 7 && inText(v, tx, 1) && !see.some(y => norm(y) === norm(v))) see.push(v); });
      if (see.length) out.push({ id: 'k' + (stamp || '') + i, text: asWritten(tx, passage), see: see.slice(0, 4), why: clean(c.zh).slice(0, 60) });
    });
    const b = { id: 'rb' + (stamp || '') + 'visualize', kind: 'visualize', zones: [], chips: out.sort((a, b2) => at(a.text) - at(b2.text)).slice(0, 5) };
    return validBlock(b) ? b : null;
  }
  function skillPrompt({ kind, title, passage, grade, note }) {
    const s = SKILLS[kind], zones = s.dyn ? `"zones": ${s.dyn[0]} to ${s.dyn[1]} labels (${s.one ? 'single words' : 'short statements, under 12 words'}); a card's "z" is the index of its label (0, 1, 2...)`
      : `a card's "z" is one of: ${s.zones.map(z => z.id).join(', ')}`;
    return { system: `You make one reading-skill activity for Taiwanese elementary students (Grade ${String(grade || 'g4').replace(/\D/g, '') || 4}, English learners). Skill: ${s.en}. Students put each card into the right box.
${s.how}
Use ONLY what the text says. Easy words, every card under 16 words, all cards different. Each card must belong to exactly one box.
"quote": a short piece (4 to 15 words${s.one ? ', or the word itself' : ''}) copied word for word from the text that proves the card.
"why": one short Traditional Chinese sentence that helps a child who put it in the wrong box, without giving the answer away.
${zones}.
Output ONLY JSON: {"zones":[${s.dyn ? '"..."' : ''}],"cards":[{"t":"...","z":${s.dyn ? '0' : `"${s.zones[0].id}"`},"quote":"...","why":"..."}]}`,
      user: `Title: ${clean(title)}\n\nText:\n${String(passage).slice(0, 14000)}` + (clean(note) ? `\n\nTeacher's request: ${clean(note).slice(0, 400)}` : '') };
  }
  function validBlock(b) {
    const s = b && SKILLS[b.kind]; if (!s || !s.isNew) return false;
    if (s.draw) { const l = b.chips || []; return l.length >= s.min && l.length <= 5 && l.every(c => clean(c.text)) && new Set(l.map(c => norm(c.text))).size === l.length; }
    const zs = (b.zones || []).filter(z => z && z.id), cs = b.chips || [], has = (id) => cs.some(c => c.zone === id);
    return cs.length >= s.min && cs.length <= 10 && cs.every(c => clean(c.text) && zs.some(z => z.id === c.zone)) && new Set(cs.map(c => norm(c.text))).size === cs.length
      && zs.length >= 2 && zs.every(z => clean(z.label) && has(z.id)) && new Set(zs.map(z => norm(z.label))).size === zs.length && (s.need || []).every(has);
  }
  function parseSkill(t, kind, passage, stamp) {
    const s = SKILLS[kind], o = json(t); if (!o || !Array.isArray(o.cards)) return null;
    let zones = s.dyn ? (Array.isArray(o.zones) ? o.zones : []).slice(0, s.dyn[1]).map((l, i) => Z('z' + i, clean(l && l.label ? l.label : l), s.one ? '🎵' : '💬')) : s.zones.slice();
    const seen = new Set(s.one ? zones.map(z => norm(z.label)) : []), chips = [];
    o.cards.forEach((c, i) => {
      if (!c) return; const tx = clean(c.t).replace(/^["“]|["”]$/g, ''), zone = s.dyn ? 'z' + c.z : String(c.z);
      if (!tx || words(tx) > 26 || seen.has(norm(tx)) || !zones.some(z => z.id === zone)) return;
      if (s.verbatim ? !inText(tx, passage, s.one ? 1 : 2) : !inText(c.quote, passage, 3)) return;   // 文章裡找不到＝編的
      seen.add(norm(tx)); chips.push({ id: 'k' + (stamp || '') + i, text: tx, zone, why: clean(c.why) });
    });
    if (s.drop || s.dyn) zones = zones.filter(z => chips.some(c => c.zone === z.id));
    const b = { id: 'rb' + (stamp || '') + kind, kind, zones, chips: chips.slice(0, 10) };
    return validBlock(b) ? b : null;
  }
  /* 重做一次：每張卡可以放哪幾格（都寫出來）→ 只能放一格、而且跟原本一樣的才留 */
  function cardCheckPrompt(b, title, passage) {
    const s = SKILLS[b.kind];
    return { system: `You check a reading activity (${s.en}) for children. For each card list EVERY box it could correctly go in, using only the text. One box number, more than one if a careful teacher could accept it, or [] if it is wrong or not in the text.
Output ONLY JSON: {"c":[[0],[1,2]]} with one entry per card, in order.`,
      user: `Title: ${clean(title)}\n\nText:\n${String(passage).slice(0, 14000)}\n\nBoxes:\n${b.zones.map((z, i) => `${i}) ${z.label}`).join('\n')}\n\nCards:\n${b.chips.map((c, i) => `${i + 1}. ${c.text}`).join('\n')}` };
  }
  const only = (l, i) => Array.isArray(l) && l.length === 1 && Number(l[0]) === i;
  async function makeSkill({ ask, model, title, passage, grade, note }, kind, stamp) {
    if (SKILLS[kind].draw) { const p = drawPrompt({ title, passage, grade, note }); return ask({ model, max_tokens: 2000, ...FAST, system: p.system, messages: [{ role: 'user', content: p.user }] }, d => parseDraw(textOf(d), passage, stamp), 90000); }
    let last = null;
    for (let round = 0; round < 3; round++) {
      try {
        const p = skillPrompt({ kind, title, passage, grade, note });
        const b = await ask({ model, max_tokens: 3000, ...FAST, system: p.system, messages: [{ role: 'user', content: p.user }] }, d => parseSkill(textOf(d), kind, passage, (stamp || '') + (round || '')), 90000);
        const c = cardCheckPrompt(b, title, passage);
        const o = await ask({ model, max_tokens: 10000, system: c.system, messages: [{ role: 'user', content: c.user }] }, d => { const x = json(textOf(d)); return x && Array.isArray(x.c) && x.c.length === b.chips.length ? x : null; }, 120000);
        const chips = b.chips.filter((x, i) => only(o.c[i], b.zones.findIndex(z => z.id === x.zone)));
        const zones = SKILLS[kind].drop || SKILLS[kind].dyn ? b.zones.filter(z => chips.some(x => x.zone === z.id)) : b.zones;
        const good = { ...b, chips, zones };
        if (validBlock(good)) return good;
      } catch (e) { last = e; }
    }
    throw last || new Error('這種技巧跟這篇文章對不上');
  }

  /* ③ 總測驗 */
  function testPrompt({ title, passage, grade, note, used }) {
    return { system: `You write the final reading test for one text, for Taiwanese elementary students (Grade ${String(grade || 'g4').replace(/\D/g, '') || 4}, English learners).
Write ${ASK} multiple-choice questions, about 4 of each kind ("k"):
- main: the main idea of the whole text or of one part, or the best title
- detail: a fact that is written in the text
- infer: something the text shows but does not say directly
- word: the meaning of a word IN THIS TEXT. Write the question as: What does "xxx" mean in this text?
- why: why something happened, or what happened before or after something
Rules: use only the text, never outside knowledge. Exactly 4 different options, exactly one can be defended from the text. Wrong options must be believable and about the text, but clearly wrong. All 4 options about the same length; do not make the right one the longest. No "all of the above" or "none of the above". Never count paragraphs (no "the second paragraph", no "paragraph 3"); say what the part is about instead. Questions under 20 words, options under 14 words, easy words. Put the right answer in a different position each time.
"quote": a short piece (4 to 20 words) copied word for word from the text that proves the answer.
"exp": one short Traditional Chinese sentence that tells the child where to look and why.
Output ONLY JSON: {"qs":[{"k":"detail","q":"...","options":["","","",""],"answer":0,"quote":"...","exp":"..."}]}`,
      user: `Title: ${clean(title)}\n\nText:\n${String(passage).slice(0, 14000)}` + (clean(note) ? `\n\nTeacher's request: ${clean(note).slice(0, 400)}` : '')
        + ((used || []).length ? `\n\nStudents already answered these. Ask about other things:\n${used.slice(0, 50).map(x => '- ' + clean(x).slice(0, 120)).join('\n')}` : '') };
  }
  function parseTest(t, passage, used) {
    const o = json(t); if (!o || !Array.isArray(o.qs)) return [];
    const seen = new Set((used || []).map(norm)), out = [];
    o.qs.forEach(x => {
      if (!x || !SK[x.k]) return;
      const q = clean(x.q), op = (x.options || []).map(clean), a = Number(x.answer);
      if (!q || q.length > 200 || op.length !== 4 || op.some(v => !v || v.length > 130) || new Set(op.map(norm)).size !== 4 || !Number.isInteger(a) || a < 0 || a > 3) return;
      if (/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|last|final|next) (paragraph|stanza)\b|\b(paragraph|stanza) \d/i.test(q)) return;   // 不叫學生數段落
      if (op.some(v => /^(all|none|both) of /i.test(v)) || seen.has(norm(q)) || !inText(x.quote, passage, 3)) return;
      if (x.k === 'word') { const w = (q.match(/["“'‘]([^"”]+?)["”'’]/) || [])[1]; if (!w || !inText(w, passage, 1)) return; }
      seen.add(norm(q)); out.push({ sk: SK[x.k], q, options: op, answer: a, explain: clean(x.exp) });
    });
    return out;
  }
  function solvePrompt(qs, title, passage) {
    return { system: `You are a careful reading teacher. Answer each question using ONLY the text. For every question list EVERY option that a student could defend from the text, e.g. [1] or [0,2]; [] if none.
Output ONLY JSON: {"m":[[1],[0,2]]} with one entry per question, in order.`,
      user: `Title: ${clean(title)}\n\nText:\n${String(passage).slice(0, 14000)}\n\nQuestions:\n${qs.map((x, i) => `${i + 1}. ${x.q}\n` + x.options.map((o, j) => `   ${j}) ${o}`).join('\n')).join('\n')}` };
  }
  const solve = async ({ ask, model, title, passage }, qs) => {
    const p = solvePrompt(qs, title, passage);
    const o = await ask({ model, max_tokens: 16000, system: p.system, messages: [{ role: 'user', content: p.user }] }, d => { const x = json(textOf(d)); return x && Array.isArray(x.m) && x.m.length === qs.length ? x : null; }, 120000);
    return qs.filter((x, i) => only(o.m[i], x.answer));
  };
  async function makeTest(o) {
    let got = [];
    for (let round = 0; round < 2 && got.length < PICK + 4; round++) {
      const used = (o.used || []).concat(got.map(x => x.q)), p = testPrompt({ ...o, used });
      try {
        const qs = await o.ask({ model: o.model, max_tokens: 7000, ...FAST, system: p.system, messages: [{ role: 'user', content: p.user }] }, d => { const r = parseTest(textOf(d), o.passage, used); return r.length >= MIN ? r : null; }, 120000);
        got = got.concat(await solve(o, qs));
      } catch (e) { if (round) break; }
    }
    return got;
  }

  /* 「讀完自己寫」會被原本的檢查刮掉（真的 AI 試過：故事常常只剩 0～1 題）→ 補到 2 題，最多補兩輪 */
  async function fillWriting(guided, o, have) {
    const out = have.slice(0, WRITE), key = (f) => norm(f && (f.question || f.q)), seen = new Set(out.map(key));
    for (let round = 0; round < 2 && out.length < WRITE; round++) {
      const no = out.map(f => f.question || f.q), note = [o.teacherNote, no.length ? 'Do not ask this again: ' + no.join(' / ') : ''].filter(Boolean).join('\n');
      const got = await Promise.all([0, 1].map(() => Promise.resolve().then(() => guided({ ...o, teacherNote: note, perMcq: 0, perSa: 0, finalMcq: 0, finalSa: WRITE, skills: [] })).catch(() => null)));
      got.forEach(r => ((r && r.final) || []).forEach(f => { const k = key(f); if (k && !seen.has(k) && out.length < WRITE) { seen.add(k); out.push(f); } }));
    }
    return out;
  }

  /* 一次做完。guided／background＝網站原本的出題（aiMakeGuidedQuestions／aiMakeReadingBackground）。各自成敗：少一樣不會拖垮其他的 */
  async function make({ ask, model, segs, title, grade, note, skills, guided, background, oldQs, onProgress }) {
    const passage = segs.filter(Boolean).join('\n\n'), errors = [], say = (n, l) => onProgress && onProgress(n, 4, l), stamp = Date.now().toString(36), base = { ask, model, title, passage, grade, note };
    const tryIt = async (name, f, d) => { try { return await f(); } catch (e) { errors.push(name); return d; } };
    say(0, '讀文章中');
    let kinds = (skills || []).filter(k => SKILLS[k]).slice(0, MAX_SKILLS); const auto = !kinds.length;
    if (auto) { const p = pickPrompt(title, passage); kinds = await ask({ model, max_tokens: 200, ...FAST, system: p.system, messages: [{ role: 'user', content: p.user }] }, d => { const k = parsePick(textOf(d)); return k.length ? k : null; }, 40000).catch(() => ['text-evidence']); }
    say(1, `出分段題目和${kinds.map(k => SKILLS[k].zh).join('、')}`);
    const bgP = background ? tryIt('讀之前先知道', () => background({ passage, title, grade, teacherNote: note }), null) : Promise.resolve(null);
    const skP = Promise.all(kinds.filter(isNew).map(k => tryIt(SKILLS[k].zh, () => makeSkill(base, k, stamp), null)));
    const gOpt = { segments: segs.map((text, i) => ({ i, text })), title, grade, qSkills: [], teacherNote: note };
    const g = guided ? await tryIt('分段閱讀的題目', () => guided({ ...gOpt, perMcq: oldQs ? 0 : 2, perSa: 0, finalMcq: 0, finalSa: oldQs ? 0 : WRITE, skills: kinds.filter(k => !isNew(k)) }), {}) : {};
    const bySeg = segs.map((t, i) => ((g.bySeg || {})[i] || [])), first = g.final || [];
    const wrP = guided && !oldQs ? fillWriting(guided, gOpt, first) : Promise.resolve(first);
    const oldB = (g.blocks || []).filter(b => b && OLD.indexOf(b.kind) >= 0);
    kinds.filter(k => !isNew(k) && !oldB.some(b => b.kind === k)).forEach(k => errors.push(SKILLS[k].zh));
    say(2, '出總測驗的新題目，再檢查答案（約 1 分鐘）');
    const test = await makeTest({ ...base, used: (oldQs || []).concat(bySeg.flat().map(x => x.q), first.map(x => x.question || x.q)) });
    if (test.length < MIN) errors.push('總測驗');
    say(3, '快好了');
    const [bg, nb, final] = await Promise.all([bgP, skP, wrP]);
    if (guided && !oldQs && !final.length) errors.push('讀完自己寫的題目');
    const all = oldB.concat(nb.filter(Boolean));
    return { background: bg, segs: segs.slice(), bySeg, final, blocks: kinds.map(k => all.find(b => b.kind === k)).filter(Boolean), kinds, auto, test, errors };
  }

  /* ④ 變成單元。side＝只做附帶的（分段閱讀本身已經在編輯器裡了） */
  function build({ title, background, segs, bySeg, final, blocks, test, lessonId, stamp, side }) {
    const st = 'rp' + (stamp || Date.now()), g = clean(title), out = [], passage = (segs || []).filter(Boolean).join('\n\n');
    const steps = (background && background.steps) || [], id = steps.length ? st + 'bg' : lessonId, req = id ? { requires: id } : {};
    const put = (key, type, name, todo, o) => out.push({ id: st + key, type, group: g, title: `${g} · ${name}`, zh: todo, todo, order: 0, ...o });
    if (steps.length) put('bg', 'lesson', '讀之前先知道', '先認識這篇文章在講什麼', { brief: true, lead: background.lead || '', steps, outro: background.outro || '' });
    if (!side) put('gr', 'guided-reading', '分段閱讀', '一段一段讀，邊讀邊回答', { order: 3, ...req,
      grSegments: segs.map((text, i) => ({ id: 's' + i, text, questions: ((bySeg || [])[i] || []).map((q, k) => ({ id: 'q' + i + '_' + k, ...q })) })).filter(s => clean(s.text)),
      grFinal: (final || []).map((q, k) => ({ id: 'f' + k, ...q })) });
    (blocks || []).forEach((b, i) => { const s = SKILLS[b.kind] || {}; put('s' + i, 'reading-skill', `${s.zh} ${s.en}`, s.isNew ? s.tip : `練習閱讀技巧：${s.zh}`, { order: 4 + i, ...req, rsPassage: passage, rsBlocks: [b] }); });
    const qs = (test || []).filter(x => x && clean(x.q) && (x.options || []).length >= 2 && x.options.every(o => clean(o)) && x.options[x.answer] != null);
    if (qs.length >= 3) put('ts', 'quiz', '總測驗', '讀懂整篇了嗎？80 分過關', { order: 9, ...req, shuffle: true, passage, pick: Math.min(PICK, qs.length),
      questions: qs.map((x, i) => ({ id: 't' + i, sk: x.sk || '', q: x.q, options: x.options, answer: x.answer, explain: x.explain || '' })) });
    return out;
  }
  return { PICK, MIN, MAX_SKILLS, SK, SKILLS, OLD, NEW, isNew, split, inText, pickPrompt, parsePick, skillPrompt, parseSkill, drawPrompt, parseDraw, validBlock, cardCheckPrompt, makeSkill, testPrompt, parseTest, solvePrompt, makeTest, make, build };
});
