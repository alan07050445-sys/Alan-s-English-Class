/* grammar-path.js — v811 ✏️ Grammar 闖關路線（Alan 2026-12-17）
 *
 * 每一課都一樣的順序：先學一下 → 選擇題 → 填空題 → 改錯 → 造句 → 總測驗（80 分）
 * 前五關沿用「出文法」原本的出題與驗證；這裡只負責
 *   ① 總測驗的題庫：全部是沒做過的新題目，每一題標「考哪一個重點」→ 沒過就只補弱的那一個
 *   ② 校對（比較強的 AI）：兩個答案都對、答案錯的丟掉；填空有別的字也通 → 加中文意思
 *   ③ 把單元排成固定的順序
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GrammarPath = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const EACH = 8, COUNTS = { nMcq: 11, nFill: 10, nRw: 10,   /* 多出幾題，校對會刷掉一些，最後各留 8 題 */ nWrite: 5, nTr: 0, nCircle: 0, nSort: 0, nTf: 0, nOrd: 0, nEdit: 0, nDiag: 0 };
  const PICK = 10, ASK = 20, MIN = 6;
  const clean = (s) => String(s == null ? '' : s).replace(/[ \t\r\n]+/g, ' ').trim();
  const norm = (s) => clean(s).toLowerCase().replace(/_+/g, '_').replace(/[^a-z0-9_]+/g, ' ').trim();
  const json = (t) => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; } };
  /* 前面幾關出過的句子——總測驗不能再出現一樣的 */
  function usedOf(pack) {
    const p = pack || {}, out = [];
    (p.mcq || []).forEach(x => { out.push(x.q); (x.options || []).forEach(o => { if (String(o).split(/\s+/).length > 3) out.push(o); }); });
    (p.fill || []).forEach(x => out.push(x.prompt)); (p.rw || []).forEach(x => out.push(x.wrong, x.answer));
    return out.map(clean).filter(x => x.split(' ').length > 3);
  }
  function makePrompt({ topic, notes, grade, used, note, caseMatters, points }) {
    return {
      system: `You write the final test of one grammar lesson for Taiwanese elementary students (Grade ${String(grade || 'g4').replace(/\D/g, '') || 4}, English learners).
First pick 2 to 4 grammar points that the teacher's notes really teach (fewer is fine for a small lesson). For each point give "zh": a short Traditional Chinese label a child understands, under 12 characters.
Then write ${ASK} multiple-choice questions, spread evenly over the points. Only test what the notes teach. Two kinds, about half each:
- "blank": one sentence with ________ where the answer goes. The 4 options are single words or short phrases WITHOUT punctuation. Read the sentence with each option: only one may be possible. (Bad: "________ the sun is bright, we play." Because / When / If all work.)
- "sentence": q is exactly "Which sentence is correct?" and the 4 options are full sentences. The 3 wrong ones must each have a clear grammar mistake about this point, not just odd meaning.
Rules: exactly 4 different options; exactly one correct; the wrong ones are mistakes children really make. Everyday topics, short sentences under 14 words, easy words. Put the correct answer in a different position each time.${caseMatters ? ' This lesson is about capital letters: options may differ only in capital letters.' : ' Never make options that differ only in capital letters. Options may differ only by a comma when the notes teach commas.'}
"why": one short Traditional Chinese sentence that explains the rule.
Output ONLY JSON: {"points":[{"id":"a","zh":"..."}],"qs":[{"p":"a","q":"...","options":["","","",""],"answer":0,"why":"..."}]}`,
      user: `Lesson: ${clean(topic)}\n\nTeacher's notes:\n${String(notes || '').slice(0, 5000)}`
        + (clean(note) ? `\n\nTeacher's request: ${clean(note).slice(0, 400)}` : '')
        + ((points || []).length ? `\n\nUse exactly these points and labels: ${points.join('、')}` : '')
        + ((used || []).length ? `\n\nAlready used in practice, do NOT reuse these sentences:\n${used.slice(0, 40).map(x => '- ' + x.slice(0, 110)).join('\n')}` : ''),
    };
  }
  function parseTest(text, used, caseMatters) {
    const o = json(text); if (!o || !Array.isArray(o.qs)) return [];
    const zh = {}; (o.points || []).forEach(p => { if (p && p.id && clean(p.zh)) zh[String(p.id)] = clean(p.zh).slice(0, 16); });
    const seen = new Set((used || []).map(norm)), out = [], key = (s) => { const k = clean(s).replace(/\s+([,.!?;:])/g, '$1').replace(/[.!?]+$/, ''); return caseMatters ? k : k.toLowerCase(); };
    o.qs.forEach(x => {
      if (!x || !zh[String(x.p)]) return;
      const q = clean(x.q).replace(/_{2,}/g, '________'), opts = (x.options || []).map(clean), a = Number(x.answer);
      const blanks = (q.match(/________/g) || []).length, sent = blanks === 0;
      if (!q || q.length > 160 || blanks > 1 || opts.length !== 4 || opts.some(v => !v || v.length > 120) || !Number.isInteger(a) || a < 0 || a > 3) return;
      if (new Set(opts.map(key)).size !== 4) return;
      if (sent ? !opts.every(v => v.split(' ').length >= 3) || !/which sentence/i.test(q) : opts.some(v => /[,.!?;]/.test(v))) return;
      const id = sent ? norm(opts[a]) : norm(q);
      if (seen.has(id)) return;
      seen.add(id);
      out.push({ sk: zh[String(x.p)], q: sent ? 'Which sentence is correct?' : q, options: opts, answer: a, explain: clean(x.why) });
    });
    return out;
  }
  /* 校對：一次看完選擇題、總測驗、填空、改錯。「所有可以的選項」都要寫出來，不只挑一個——只叫它挑一個會放過兩個都對的題目 */
  function proofPrompt({ mc, fill, rw }) {
    const L = [];
    if (mc.length) L.push('PART M', ...mc.map((x, i) => `${i + 1}. ${x.q}\n` + x.options.map((o, j) => `   ${j}) ${o}`).join('\n')));
    if (fill.length) L.push('PART F', ...fill.map((x, i) => `${i + 1}. ${x.prompt}   [answer: ${x.answer}]`));
    if (rw.length) L.push('PART R', ...rw.map((x, i) => `${i + 1}. wrong: ${x.wrong}\n   fixed: ${x.answer}`));
    return {
      system: `You are a careful English teacher proofreading exercises for Taiwanese children. Be strict about grammar, commas and capital letters.
PART M (multiple choice): list EVERY option index that gives a correct and natural sentence, e.g. [1] or [0,2]. [] if none. Try each option one by one.
PART F (fill in the blank): "ok": true if the answer makes a correct sentence. "same": other single words a child could write with the SAME meaning (often empty). "alt": true if a different word with a DIFFERENT meaning would also be correct there. "zh": natural Traditional Chinese translation of the complete sentence.
PART R (fix the sentence): true only if the "wrong" sentence really has a grammar, comma or capital mistake AND the "fixed" sentence is completely correct with the same meaning.
Output ONLY JSON: {"m":[[1],[0,2]],"f":[{"ok":true,"same":[],"alt":false,"zh":"..."}],"r":[true]} with one entry per item, in order; [] for a part that is not given.`,
      user: L.join('\n'),
    };
  }
  function parseProof(text, { mc, fill, rw }) {
    const o = json(text);
    return o && Array.isArray(o.m) && Array.isArray(o.f) && Array.isArray(o.r) && o.m.length === mc.length && o.f.length === fill.length && o.r.length === rw.length ? o : null;
  }
  const only = (list, x) => Array.isArray(list) && list.length === 1 && Number(list[0]) === x.answer;
  /* 填空：別的字也通（下雨「的時候」「如果」都對）→ 題目後面加中文意思，學生才知道要填哪一個；括號裡直接寫出答案的拿掉 */
  function fixFill(x, f) {
    const ans = clean(x.answer).toLowerCase(), zh = clean(f.zh);
    let p = String(x.prompt || '').replace(/\s*[(（]([^()（）]*)[)）]\s*$/, (m, in1) => (clean(in1).toLowerCase() === ans ? '' : m)), cut = p !== x.prompt;
    if ((f.alt === true || cut) && /[一-鿿]/.test(zh) && !/[一-鿿]/.test(p)) p += `（${zh}）`;
    const same = (Array.isArray(f.same) ? f.same : []).map(clean).filter(w => /^[A-Za-z][A-Za-z' ]{0,20}$/.test(w) && w.toLowerCase() !== ans);
    return { ...x, prompt: p, accept: Array.from(new Set((x.accept || []).concat(same))) };
  }
  /* 新題目不夠：從前面的題目補到能考（選擇題；三個錯句＋一個對句） */
  function topUp(test, pack) {
    const out = (test || []).slice(), p = pack || {}, rw = (p.rw || []).filter(x => x && x.wrong && x.answer && norm(x.wrong) !== norm(x.answer));
    if (rw.length >= 4) rw.forEach((x, i) => { if (out.length >= PICK) return;
      const ws = [1, 2, 3].map(k => rw[(i + k) % rw.length].wrong), o = ws.slice(); o.splice(i % 4, 0, x.answer);
      if (new Set(o.map(norm)).size === 4) out.push({ sk: '看出哪一句對', q: 'Which sentence is correct?', options: o, answer: i % 4, explain: x.explain || '' }); });
    (p.mcq || []).forEach(x => { if (out.length < PICK && x && x.q && (x.options || []).length >= 2) out.push({ sk: '選出正確的答案', q: x.q, options: x.options, answer: x.answer, explain: x.explain || '' }); });
    return out;
  }
  /* ask(body, parse, ms)＝網站的 _aiAsk */
  /* ⚠ Sonnet 會先回一塊 thinking 再回文字 → 不能只看 content[0]（12/17 實測：看錯位置就一直重試到逾時）。
     出題：關掉思考，20 秒、品質就很好。校對：要開著——關掉會放過兩個答案都對的題目，還會亂收意思不同的字。 */
  const textOf = (d) => (((d && d.content) || []).find(c => c && c.type !== 'thinking' && c.text) || {}).text || '';
  const FAST = { thinking: { type: 'disabled' } };
  async function proof({ ask, model }, parts) {
    const p = proofPrompt(parts);
    return ask({ model, max_tokens: 16000, system: p.system, messages: [{ role: 'user', content: p.user }] }, (d) => parseProof(textOf(d), parts), 120000);
  }
  /* 選擇題、填空、改錯：有問題的丟掉，各留 8 題。校對失敗（斷線）就照原本的用，checked＝false 讓老師知道 */
  async function check({ ask, model, pack }) {
    const parts = { mc: pack.mcq || [], fill: pack.fill || [], rw: pack.rw || [] };
    let mcq = parts.mc, fill = parts.fill, rw = parts.rw, checked = false, drop = 0;
    try {
      const o = await proof({ ask, model }, parts);
      mcq = mcq.filter((x, i) => only(o.m[i], x));
      fill = fill.map((x, i) => (o.f[i] && o.f[i].ok === true ? fixFill(x, o.f[i]) : null)).filter(Boolean);
      rw = rw.filter((x, i) => o.r[i] === true);
      checked = true; drop = parts.mc.length + parts.fill.length + parts.rw.length - mcq.length - fill.length - rw.length;
    } catch (e) { /* 照原本的 */ }
    return { ...pack, mcq: mcq.slice(0, EACH), fill: fill.slice(0, EACH), rw: rw.slice(0, EACH), checked, dropped: drop };
  }
  async function makeTest({ ask, model, topic, notes, grade, note, caseMatters, pack }) {
    const used = usedOf(pack), said = (l) => l.map(x => (/^Which sentence/.test(x.q) ? x.options[x.answer] : x.q));
    let got = [];
    for (let round = 0; round < 2 && got.length < PICK + 4; round++) {
      const u = used.concat(said(got)), p = makePrompt({ topic, notes, grade, note, caseMatters, used: u, points: Array.from(new Set(got.map(x => x.sk))) });
      try {
        const qs = await ask({ model, max_tokens: 7000, ...FAST, system: p.system, messages: [{ role: 'user', content: p.user }] },
          (d) => { const r = parseTest(textOf(d), u, caseMatters); return r.length >= MIN ? r : null; }, 120000);
        const o = await proof({ ask, model }, { mc: qs, fill: [], rw: [] });
        got = got.concat(qs.filter((x, i) => only(o.m[i], x)));
      } catch (e) { if (round) break; }
    }
    return { got, test: topUp(got, pack), fresh: got.length };
  }
  /* 校對和出總測驗同時做（各約一分鐘，一個一個做太久） */
  async function finish(o) {
    const [pack, t] = await Promise.all([check(o), makeTest({ ...o, pack: o.pack })]);
    return { ...pack, test: topUp(t.got, pack), testFresh: t.fresh };
  }
  const STEPS = [
    ['lesson', (it) => it.type === 'lesson', '先學一下', '先學會規則，再開始練習'],
    ['mcq', (it) => it.type === 'quiz', '選擇題', '看句子，選出正確的答案'],
    ['fill', (it) => it.type === 'type-answer' && it.variant === 'fill', '填空題', '把空格填上正確的字'],
    ['rw', (it) => it.type === 'type-answer' && it.variant === 'rewrite', '改錯', '句子裡有錯，把它改對'],
    ['write', (it) => it.type === 'writing-practice', '造句', '自己寫句子，照 AI 的建議改好就過關'],
  ];
  /* 把「出文法」組好的單元排成固定路線，最後加上總測驗。少了哪一關就跳過，編號照樣連續 */
  function arrange(items, test, title, stamp) {
    const out = [], ls = items.find(it => it.type === 'lesson');
    STEPS.forEach(([, is, name, todo]) => {
      const list = items.filter(is);
      list.forEach((it, k) => out.push({ ...it, order: out.length, todo, zh: todo, title: `${title} · ${name}${list.length > 1 ? `（${k + 1}/${list.length}）` : ''}` }));
    });
    const st = stamp || Date.now();
    const qs = (test || []).filter(x => x && x.q && (x.options || []).length >= 2 && x.options.every(o => clean(o)) && x.options[x.answer] != null);
    if (qs.length >= 3) out.push({ id: 'gn' + st + 'ts', type: 'quiz', group: title, order: out.length, ...(ls ? { requires: ls.id } : {}), shuffle: true,
      title: `${title} · 總測驗`, zh: '全部混在一起考，80 分過關', todo: '全部混在一起考，80 分過關', pick: Math.min(PICK, qs.length),
      questions: qs.map((x, i) => ({ id: 't' + i, sk: x.sk || '', q: x.q, options: x.options, answer: x.answer, explain: x.explain || '' })) });
    return out;
  }
  return { COUNTS, EACH, PICK, MIN, usedOf, makePrompt, parseTest, proofPrompt, parseProof, fixFill, check, topUp, makeTest, finish, arrange };
});
