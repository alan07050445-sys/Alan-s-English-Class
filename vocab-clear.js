/* vocab-clear.js — v831 單字填空／短文填空：每一格只能有一個合理答案（Alan 2026-12-25：「選項常常可以互換」）
 *
 * 光在提示詞裡要求 AI「不要模稜兩可」不夠（它自己看不出來），所以分三步：
 *   ① note()：出題前就把規則講清楚（前後文要有線索、換別的字就不通）
 *   ② 第二個 AI 不看答案，逐格列出「單字表裡每一個說得通的字」→ 不只一個就重寫那一句，再檢查，最多兩輪
 *   ③ 還是分不開的（意思本來就很像的字）→ 記在 near，程式保證那些字不會出現在這一題的選項／Word Bank
 * 檢查失敗（網路、AI 忙）不會讓出題失敗：照原本的題目交出去，failed=true，畫面會提醒老師自己看一下。
 * 純函式＋ask 由外面傳進來，所以有測試（tests/t-vocab-clear.mjs）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VocabClear = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MODEL = 'claude-sonnet-5', ROUNDS = 2, BATCH = 8;
  const FAST = { thinking: { type: 'disabled' } };
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  /* 單字表常寫成 stray (adj.)：比對時不看詞性標記 */
  const bare = (s) => clean(s).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const json = (t) => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; } };
  const textOf = (d) => (((d && d.content) || []).find(c => c && c.type !== 'thinking' && c.text) || {}).text || '';
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const has = (text, w) => !!w && new RegExp('(^|[^a-z])' + esc(w.toLowerCase()) + '($|[^a-z])', 'i').test(String(text || ''));
  const chunk = (xs, n) => { const o = []; for (let i = 0; i < xs.length; i += n) o.push(xs.slice(i, i + n)); return o; };

  /* 網站會把老師的要求截到 600 字：老師自己寫的放前面，規則放得下才加 */
  const RULE = 'Fill-in-the-blank: the sentences around each blank must give a clear clue to the MEANING of the missing word (what it is, why, or what happens). Only ONE word from the list may make sense in each blank; never write a sentence where another listed word also fits.';
  const note = (t) => { const s = String(t || '').trim(); return !s ? RULE : (s.length + RULE.length + 1 <= 600 ? s + '\n' + RULE : s); };

  /* ── 不看答案，列出每一格說得通的字 ── */
  function fitPrompt(texts, terms) {
    return { system: `You check fill-in-the-blank questions for young English learners. You are given a word list and numbered items with a blank.
For every item, try EVERY word in the list in the blank. List every word that a careful student could defend: it is grammatical (ignore small endings such as -s, -ed, -ing) and it makes sense with the whole text. Do not pick only the best one; if two words both work, list both. Do not list a word that the text makes clearly wrong or strange.
Output ONLY JSON: {"m":[[3],[0,5]]} with one array of word numbers per item, in order.`,
      user: `Words:\n${terms.map((t, i) => `${i}) ${t}`).join('\n')}\n\nItems:\n${texts.map((t, i) => `${i + 1}. ${t}`).join('\n')}` };
  }
  async function fits(ask, texts, terms) {
    const parts = await Promise.all(chunk(texts, BATCH).map(part => {
      const p = fitPrompt(part, terms);
      return ask({ model: MODEL, max_tokens: 10000, system: p.system, messages: [{ role: 'user', content: p.user }] },
        d => { const x = json(textOf(d)); return x && Array.isArray(x.m) && x.m.length === part.length && x.m.every(Array.isArray) ? x.m : null; }, 120000);
    }));
    return [].concat(...parts).map(a => Array.from(new Set(a.map(Number))).filter(n => n >= 0 && n < terms.length));
  }
  /* 除了正解以外還說得通的字；連正解都沒被選中＝線索不夠，也要重寫 */
  const judge = (got, own) => ({ near: got.filter(n => n !== own), miss: got.indexOf(own) < 0 });
  const clear = (j) => !j.miss && !j.near.length;
  const worse = (a, b) => (a.near.length + (a.miss ? 2 : 0)) - (b.near.length + (b.miss ? 2 : 0));

  /* ── 單句填空 ── */
  function rowPrompt(bad, terms, grade) {
    return { system: `You write fill-in-the-blank sentences for ${String(grade || 'g4').toUpperCase()} students in Taiwan learning English.
Each item has a target word and the other words that ALSO fit the old sentence. Write a NEW sentence (or two short ones) where the context proves the target word:
- include a concrete clue to its meaning (a cause, a result, a description, or an opposite);
- every other word in the list must be clearly wrong in the blank, above all the ones named in "also fits";
- easy words, at most 28 words in total, natural English, exactly one blank written ___ ;
- never show the target word or its definition word for word.
"answer" is the exact form that goes in the blank. "explain" is one short sentence in Traditional Chinese (Taiwan) that points at the clue, in the same style as the old one.
Output ONLY JSON: {"r":[{"i":0,"sentence":"","answer":"","explain":""}]}`,
      user: `Word list: ${terms.join(', ')}\n\n${bad.map(b => `i=${b.i} target: ${b.term}${b.zh ? `（${b.zh}）` : ''}\nold sentence: ${b.sentence}\nalso fits: ${b.near.join(', ') || '(the clue was too weak)'}\nold explain: ${clean(b.explain) || '-'}`).join('\n\n')}` };
  }
  function okRow(x, term) {
    const s = clean(x && x.sentence).replace(/_{2,}/g, '___'), a = clean(x && x.answer), t = bare(term);
    if (!s || !a || s.split('___').length !== 2 || s.split(' ').length > 40) return null;
    const stem = t.slice(0, Math.max(3, t.length - 3));
    if (t.indexOf(' ') < 0 && t.length > 3 && a.toLowerCase().indexOf(stem) !== 0) return null;   // 答案要是這個字的變化形
    if (has(s, t) || has(s, a)) return null;                                                       // 句子裡洩漏答案
    return { sentence: s, answer: a, explain: clean(x.explain) };
  }

  async function rows(made, { words, grade, ask, onStage }) {
    const out0 = await made;
    /* AI 有時候把空格和後面的字黏在一起（The ___dog） */
    const gap = (t) => String(t).replace(/([a-z,;])(_{2,})/gi, '$1 $2').replace(/(_{2,})(?!(?:s|es|d|ed|ing|ly)\b)(?=[a-z])/gi, '$1 ');
    const out = (out0 || []).map(r => (r && r.sentence && gap(r.sentence) !== r.sentence ? { ...r, sentence: gap(r.sentence) } : r)), info = { fixed: 0, near: 0, failed: false };
    const terms = (words || []).map(w => w.term), key = terms.map(bare);
    const idx = out.map((r, i) => i).filter(i => /_{2,}/.test(String(out[i] && out[i].sentence || '')) && key.indexOf(bare(out[i].term)) >= 0);
    out._clear = info;
    if (!ask || idx.length < 2) return out;
    if (onStage) onStage();
    const own = (i) => key.indexOf(bare(out[i].term));
    const best = {};
    try {
      (await fits(ask, idx.map(i => out[i].sentence), terms)).forEach((g, k) => { best[idx[k]] = judge(g, own(idx[k])); });
      for (let r = 0; r < ROUNDS; r++) {
        const bad = idx.filter(i => !clear(best[i]));
        if (!bad.length) break;
        const p = rowPrompt(bad.map(i => ({ i, term: out[i].term, zh: out[i].zh, sentence: out[i].sentence, explain: out[i].explain, near: best[i].near.map(n => terms[n]) })), terms, grade);
        const got = await ask({ model: MODEL, max_tokens: 6000, ...FAST, system: p.system, messages: [{ role: 'user', content: p.user }] },
          d => { const x = json(textOf(d)); return x && Array.isArray(x.r) ? x.r : null; }, 90000);
        const cand = bad.map(i => ({ i, row: okRow(got.find(x => x && +x.i === i), out[i].term) })).filter(c => c.row);
        if (!cand.length) continue;
        (await fits(ask, cand.map(c => c.row.sentence), terms)).forEach((g, k) => {
          const { i, row } = cand[k], j = judge(g, own(i));
          if (worse(j, best[i]) < 0) { out[i] = { ...out[i], ...row, explain: row.explain || out[i].explain }; best[i] = j; info.fixed++; }
        });
      }
    } catch (e) { info.failed = true; }
    idx.forEach(i => { if (best[i] && best[i].near.length) { out[i] = { ...out[i], near: best[i].near.map(n => terms[n]) }; info.near++; } });
    return out;
  }

  /* ── 短文填空：passage 裡的 [答案](提示) 就是空格 ── */
  const MARK = /\[([^\]]+)\](\([^)]*\))?/g;
  const marks = (p) => String(p || '').match(MARK) || [];
  const ansOf = (m) => m.replace(/^\[([^\]]+)\].*$/, '$1');
  /* 空格裡是變化形（soaring），單字表是原形（soar） */
  function ownerOf(ans, key) {
    const a = bare(ans);
    let at = key.indexOf(a);
    if (at >= 0) return at;
    let len = 0;
    key.forEach((k, i) => { let n = 0; while (n < k.length && n < a.length && k[n] === a[n]) n++; if (n >= Math.max(3, k.length - 2) && n > len) { len = n; at = i; } });
    return at;
  }
  const blankAt = (p, k) => { let n = -1; return String(p).replace(MARK, (m, a) => { n++; return n === k ? '_____' : a; }); };
  function storyPrompt(passage, bad, terms) {
    return { system: `You edit a short story used as a fill-in-the-blank exercise for young English learners. A blank is written [answer] or [answer](ending).
Some blanks are ambiguous: another word from the list also fits. Edit ONLY the sentences around those blanks (you may add one short clue sentence) so the context proves the answer and the other words are clearly wrong.
Keep every [answer] and (ending) marker exactly as it is, in the same order, the same number of times. Do not write any answer outside its brackets. Keep the story natural, with easy words, and about the same length.
Output ONLY JSON: {"passage":""}`,
      user: `Word list: ${terms.join(', ')}\n\nAmbiguous blanks:\n${bad.map(b => `blank ${b.k + 1} [${b.ans}] also fits: ${b.near.join(', ') || '(the clue was too weak)'}`).join('\n')}\n\nStory:\n${passage}` };
  }
  async function story(st, { words, ask }) {
    if (!st || st.error || !ask) return st;
    const terms = (words || []).map(w => w.term), key = terms.map(bare), ms = marks(st.passage);
    const own = ms.map(m => ownerOf(ansOf(m), key));
    if (!ms.length || terms.length < 2 || own.some(n => n < 0)) return st;
    const look = async (p) => (await fits(ask, ms.map((m, k) => blankAt(p, k)), terms)).map((g, k) => judge(g, own[k]));
    const score = (js) => js.reduce((n, j) => n + j.near.length + (j.miss ? 2 : 0), 0);
    let cur = st, js = null, failed = false;
    try {
      js = await look(st.passage);
      for (let r = 0; r < ROUNDS && score(js); r++) {
        const bad = js.map((j, k) => ({ k, j })).filter(x => !clear(x.j)).map(x => ({ k: x.k, ans: ansOf(ms[x.k]), near: x.j.near.map(n => terms[n]) }));
        const p = storyPrompt(cur.passage, bad, terms);
        const next = await ask({ model: MODEL, max_tokens: 4000, ...FAST, system: p.system, messages: [{ role: 'user', content: p.user }] },
          d => { const x = json(textOf(d)); return x && typeof x.passage === 'string' && x.passage.trim() ? x.passage.trim() : null; }, 90000);
        if (marks(next).join('|') !== ms.join('|')) continue;                       // 動到空格就不收
        const plain = next.replace(MARK, ' ');
        if (ms.some(m => has(plain, ansOf(m)))) continue;                            // 答案寫在文章裡
        const j2 = await look(next);
        if (score(j2) < score(js)) { js = j2; cur = { ...cur, passage: next }; }
      }
    } catch (e) { failed = true; }
    /* 別的空格的答案本來就在 Word Bank，拿不掉；只有「誘答」可以不放 */
    const near = js ? Array.from(new Set([].concat(...js.map(j => j.near)))).filter(n => own.indexOf(n) < 0).map(n => terms[n]) : [];
    const changed = cur.passage !== st.passage;
    return { ...cur, near, unclear: js ? js.map((j, k) => ({ j, k })).filter(x => x.j.near.some(n => own.indexOf(n) >= 0)).map(x => x.k + 1) : [], clearFailed: failed,
      fixes: changed ? (st.fixes || []).concat('有空格可以填兩個字，前後文補了線索') : st.fixes };
  }
  const stories = async (made, o) => Promise.all(((await made) || []).map(st => story(st, o)));

  /* 造句、單字順序打散：不要每次都照單字表。長度 2 以上一定跟原本不同。 */
  function mix(list, rnd) {
    const a = (list || []).slice(), r = rnd || Math.random;
    if (a.length < 2) return a;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.every((x, i) => x === list[i]) ? a.slice(1).concat(a[0]) : a;
  }
  return { RULE, note, fits, rows, story, stories, mix, marks, ownerOf, okRow, blankAt, bare };
});
