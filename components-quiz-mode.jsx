// components-quiz-mode.jsx — Quiz mode (main UI for students + teacher edit)

const { useState: useQM, useMemo: useQMM, useEffect: useQME, useLayoutEffect: useQML } = React;

/* ══════════════════════════════════════════════════════
   v392：作答節奏統一（所有逐題型 Player 共用）

   為什麼要統一：本來延遲值有 650 / 700 / 900 / 1200 / 2800ms 五種，
   而且同樣是選擇題，type:'quiz' 有解說完全不自動跳、type:'fillblank' 卻 2.8 秒就跳，
   學生無從得知「為什麼有時候會自己跳、有時候要按」。新規則只有四條：
     1. 答對、沒解說 → 1000ms 自動跳。
        （原本 650ms 幾乎看不見：光是 .qm-feedback 的 feedback-rise 進場就 280ms，
          加上下一題 questionSwap 260ms，學生實際只看到約 0.37 秒的綠色回饋。）
     2. 答對、有解說 → 4000ms，且點畫面／按鍵就取消倒數。
        （v375 Alan 指定的 2800ms 由這條取代：實測 138 條 explain 長度中位數 50、
          最長 77 字元且全是整句英文，沒有一條能在 2.8 秒讀完。）
     3. 答對一律「同時」給一顆「下一題 →」按鈕——iPad 沒有鍵盤，
        原本只靠 Enter 快捷等於沒有出口。
     4. 最後一題不自動跳、答錯永遠不自動跳。

   ⚠ v375 踩過的坑：只要「答對也給按鈕」，就一定要在
   「按鈕 onClick」「鍵盤 Enter」「onBack」「unmount」四個入口都清 timer，
   少一個都會連跳兩題（或人已離開畫面，彩帶還在放）。
══════════════════════════════════════════════════════ */
/* v461（Alan：「答對跳下一題再快一點，原本是 10 分的話改成 13 分左右」）：
   ＝ 大約快三成 → 等待時間乘以 10/13。
   有解說的那一種本來就可以「點畫面直接跳過」，所以縮短不會來不及看。
   ⚠ 全站所有題型的自動前進都吃這兩個常數（選擇／填空／中翻英／圈選／分類…），
     改這裡就是全部一起改。 */
/* v549：再快 20%（Alan：「10 分變 12 分」）；v602：再快 30%（「10 分變 13 分」）——倍率在 data.js 的 AUTO_NEXT_SPEED，全站只有一份。 */
const _qmFast = (ms) => (window.autoNextMs ? window.autoNextMs(ms) : ms);
const QM_AUTO_MS_PLAIN   = _qmFast(760);   // 答對、沒有解說（原 760 → 487）
/* v821（Alan：「答對了就加快下一題速度，跟學習模式一樣」）：有解說也跟單字卡學習模式同速（1000 × 倍率），
   想看解說的點一下回饋區就會停下來。 */
const QM_AUTO_MS_EXPLAIN = _qmFast(1000);  // 答對、有解說（原 3050）
// 答錯的題目往後第幾題再考一次（對齊 components-flashcard.jsx 的 RETRY_GAP）
const QM_RETRY_GAP = 4;

/* 自動跳下一題：一定回傳「可取消」的 timer，並在 unmount 自動清掉。
   （沒有這層保護時，學生答對後 650ms 內按返回，timer 仍會跑完 → 人已回到單元列表，
     彩帶和 fanfare 卻在那裡放。） */
function useAutoNext() {
  const ref = React.useRef(null);
  const clearAuto = React.useCallback(() => {
    if (ref.current) { clearTimeout(ref.current); ref.current = null; }
  }, []);
  const scheduleAuto = React.useCallback((fn, ms) => {
    clearAuto();
    if (!ms) return;
    ref.current = setTimeout(() => { ref.current = null; fn(); }, ms);
  }, [clearAuto]);
  useQME(() => () => clearAuto(), []);
  return { scheduleAuto, clearAuto };
}

/* 答對後的提示文字。kind: 'plain'（1 秒後自動跳）／'explain'（4 秒，讀完可自己按）／
   其他（最後一題等不自動跳的情況）＝不顯示。按鈕永遠另外給，不靠這行。 */
function QmAutoHint({ kind }) {
  if (kind === 'plain')   return <div className="qm-auto-next">答對了，自動下一題…</div>;
  if (kind === 'explain') return <div className="qm-auto-next">答對了，自動下一題…（點這裡可以停下來看解說）</div>;
  if (kind === 'last')    return <div className="qm-auto-next">答對了，馬上看成績…</div>;
  return null;
}

/* ── Count-up animation hook ─────────────────────────── */
function useCountUp(target, duration, delay) {
  duration = duration || 900;
  delay    = delay    || 0;
  const [val, setVal] = useQM(0);
  useQME(() => {
    if (!target) { setVal(0); return; }
    let rafId;
    const tid = setTimeout(() => {
      let t0 = null;
      const tick = (now) => {
        if (!t0) t0 = now;
        const pct = Math.min((now - t0) / duration, 1);
        const eased = pct === 1 ? 1 : 1 - Math.pow(2, -10 * pct); // easeOutExpo
        setVal(Math.round(eased * target));
        if (pct < 1) rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }, delay);
    return () => { clearTimeout(tid); cancelAnimationFrame(rafId); };
  }, [target]);
  return val;
}

/* ── Helpers ─────────────────────────────────────────── */
function shuffleArr(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Generate listening (hear word → pick the word) questions from word pairs.
// Capped so long word lists don't bloat the quiz.
function generateListeningQuestions(words, cap = 8) {
  if (!words || words.length < 4 || !window.speechSynthesis) return [];
  return shuffleArr(words).slice(0, cap).map(word => {
    const wrongEn = shuffleArr(words.filter(w => w.en !== word.en).map(w => w.en)).slice(0, 3);
    const opts = shuffleArr([word.en, ...wrongEn]);
    return {
      qtype: 'listening',
      word: word.en,
      q: `🔊 聽音選字：${word.en}`, // stored in wrongQuestions as-is; never displayed during the quiz
      hint: 'Listen and choose · 聽聽看，選出你聽到的字',
      options: opts,
      correct: opts.indexOf(word.en),
    };
  });
}

// Auto-generate MC questions from word pairs (both directions + listening, mixed)
function generateVocabQuestions(words) {
  if (!words || words.length < 2) return [];
  const qs = [];
  words.forEach(word => {
    const wrongZh = shuffleArr(words.filter(w => w.en !== word.en).map(w => w.zh)).slice(0, 3);
    const zhOpts  = shuffleArr([word.zh, ...wrongZh]);
    qs.push({ q: word.en, hint: 'Choose the correct meaning · 選出正確意思', options: zhOpts, correct: zhOpts.indexOf(word.zh) });

    const wrongEn = shuffleArr(words.filter(w => w.en !== word.en).map(w => w.en)).slice(0, 3);
    const enOpts  = shuffleArr([word.en, ...wrongEn]);
    qs.push({ q: word.zh, hint: 'Choose the English word · 選出英文單字', options: enOpts, correct: enOpts.indexOf(word.en) });
  });
  qs.push(...generateListeningQuestions(words));
  return shuffleArr(qs);
}

// Get MC questions for a single item
// For 'quiz' type: correct answer is always stored at index 0 (teacher default),
// so we shuffle options + question order when the quiz starts.
/* v808 總測驗記得「考過哪些、弱的是哪一種」（這台裝置） */
function drawKey() { const u = window._currentUser; return 'alan-draw:' + ((u && u.uid) || 'anon'); }
function drawMem(id) { try { return (JSON.parse(localStorage.getItem(drawKey()) || '{}'))[id] || {}; } catch (e) { return {}; } }
function drawSave(id, mem) { try { const m = JSON.parse(localStorage.getItem(drawKey()) || '{}'); m[id] = mem; localStorage.setItem(drawKey(), JSON.stringify(m)); } catch (e) {} }
function getItemQuestions(item) {
  if (!item) return [];
  if (item.type === 'spelling') return (item.spellWords || []).filter(w => w && w.word); // v254
  if (item.type === 'vocab-quiz' && (item.words || []).length >= 2) {
    return generateVocabQuestions(item.words);
  }
  if (item.type === 'fillblank' && (item.questions || []).length >= 2) {
    const qs = (item.questions || []).filter(q => q.sentence && q.answer);
    if (qs.length < 2) return [];
    const allAnswers = qs.map(q => q.answer);
    const mapped = qs.map(q => {
      // Pick up to 3 wrong answers from sibling items
      /* v831：出題時檢查出來「也說得通」的字，不放進這一題的選項 */
      const rest = allAnswers.filter(a => a !== q.answer), near = (q.near || []).map(x => String(x).toLowerCase());
      const safe = rest.filter(a => near.indexOf(String(a).toLowerCase()) < 0);
      const wrongPool = shuffleArr(safe.length ? safe : rest);
      const wrongAnswers = wrongPool.slice(0, 3);
      if (wrongAnswers.length < 1) return null;
      const options = shuffleArr([q.answer, ...wrongAnswers]);
      const correct = options.indexOf(q.answer);
      // Strip leading number prefix; keep ___ visible as the blank
      const qText = (q.sentence || '').replace(/^[\(（]?\d+[\)）\.\s、：:]+\s*/, '');
      return { q: qText, hint: 'Fill in the blank · 選出正確答案', options, correct, explain: q.explain || '' };
    }).filter(Boolean);
    return shuffleArr(mapped);
  }
  if (item.type === 'quiz' && (item.questions || []).length > 0) {
    const mapped = item.questions
      .filter(q => (q.options || []).length >= 2)
      .map(q => {
        const savedCorrect = q.answer !== undefined ? q.answer : 0;
        const correctText = typeof savedCorrect === 'number'
          ? q.options[savedCorrect]
          : savedCorrect;
        const shuffled = shuffleArr([...q.options]);           // shuffle options
        const newCorrect = shuffled.indexOf(correctText);      // find new index
        // Strip leading question numbers like "1. " / "1) " / "（1）"
        const qText = (q.q || q.text || '').replace(/^[\(（]?\d+[\)）\.\s、：:]+\s*/, '');
        return { q: qText, hint: '', options: shuffled, correct: newCorrect, explain: q.explain || '', ...(q.say ? { say: q.say } : {}), ...(item.pick ? { id: q.id, sk: q.sk } : {}) };
      });
    /* v808 總測驗：題庫抽 pick 題——上次錯的那一種優先、沒考過的優先 */
    if (item.pick && window.WordRoots && mapped.length > item.pick) return window.WordRoots.draw(mapped, item.pick, drawMem(item.id));
    return shuffleArr(mapped); // also shuffle question order
  }
  return [];
}

/* ── v276 分段閱讀 guided-reading：資料 helpers ──
   段落 = { id, text, questions:[{ kind:'mc', q, options[4], answer:idx } | { kind:'short', q, keyPoints }] }
   有效題目定義三處共用（可玩判定/總題數/播放器），避免計數不一致 */
function grValidQs(seg) {
  return (seg && Array.isArray(seg.questions) ? seg.questions : []).filter(q => {
    if (!q || !(q.q || '').trim()) return false;
    if (q.kind === 'short') return true;
    const opts = (q.options || []).map(o => String(o || '').trim());
    return opts.filter(Boolean).length >= 2 && !!opts[q.answer != null ? q.answer : 0];
  });
}
function grSegs(item) {
  return (item && Array.isArray(item.grSegments) ? item.grSegments : [])
    .filter(s => s && ((s.text || '').trim() || (s.img && s.img.url) || grValidQs(s).length > 0));
}
function grFinalQs(item) { // v281: 全部讀完後的整篇綜合題（item.grFinal）
  return grValidQs({ questions: (item && item.grFinal) || [] });
}
function grTotalQ(item) {
  return grSegs(item).reduce((n, s) => n + grValidQs(s).length, 0) + grFinalQs(item).length;
}

// All quiz-able items in a category
function getQuizItems(items) {
  return (items || []).filter(item =>
    (item.type === 'exam'             && (item.sections || []).some(x => (x.parts || []).length)) ||   // v515 📄 模擬考卷
    (item.type === 'lesson') ||   // v383: 教學卡＝讀完＋小試身手，也是一件要完成的事
    (item.type === 'flashcard'        && (item.cards || []).length >= 1) || // v233: 單字卡也是可完成的練習
    (item.type === 'vocab-quiz'       && (item.words || []).length >= 2) ||
    (item.type === 'fillblank'        && (item.questions || []).length >= 2) ||
    (item.type === 'quiz'             && (item.questions || []).length > 0) ||
    (item.type === 'writing-practice' && (item.linkedFlashcardId || (item.writingPrompts || []).some(p => p.word))) ||
    (item.type === 'type-answer'      && (item.pairs || []).length >= 1) ||
    (item.type === 'spelling'         && (item.spellWords || []).length >= 1) || // v254: 聽寫
    (item.type === 'short-answer'     && (item.saQuestions || []).length >= 1) ||
    (item.type === 'syllable-div'     && (item.sdWords || []).length >= 1) ||
    (item.type === 'word-sort'        && (item.sortWords || []).length >= 1 && (item.sortCategories || []).length >= 2) ||
    (item.type === 'sentence-order'   && (item.orderQuestions || []).some(q => (q.words || []).length >= 3)) ||   // v462 ①
    (item.type === 'def-match'        && (item.defPairs || []).filter(p => p && p.word && p.def).length >= 2) ||
    (item.type === 'reading-skill'    && rsChipTotal(item) >= (rsDraw(item) ? 1 : 2)) ||   // v386: 閱讀技巧
    (item.type === 'scale-line'       && slWords(item).length >= 2) ||   // v635: 刻度排序
    (item.type === 'essay'            && !!(item.essayPrompt || '').trim()) ||
    (item.type === 'story-mountain'   && !!(item.smPrompt || item.smPassage || '')) ||
    (item.type === 'cloze'            && (item.passage || '').includes('[')) ||
    (item.type === 'circle-answer'    && (item.circleQuestions || []).some(q => q.sentence && (q.answer || (q.answers || []).length))) ||
    (item.type === 'upload') || // v263: 上傳作業——單元本身就是任務，不需要題目
    /* v387（Alan：「分段閱讀不一定一定要有題目 才能新增」）：
       改成「有段落就能玩」——純閱讀（只有課文/掃描頁、沒有題目）本身就是一件任務，
       跟上面的 upload 同一個道理。有題目的行為完全不變。 */
    (item.type === 'guided-reading' && (grSegs(item).length >= 1 || grTotalQ(item) >= 1))
  );
}

// Generate flashcard data from any quiz-able item
function getFlashcardData(item) {
  if (!item) return [];
  if (item.type === 'vocab-quiz' && item.words) {
    return item.words.map(w => ({ front: w.en, back: w.zh }));
  }
  if (item.type === 'fillblank' && item.questions) {
    return (item.questions || [])
      .filter(q => q.sentence && q.answer)
      .map(q => ({ front: q.sentence, back: q.answer }));
  }
  if (item.type === 'quiz' && item.questions) {
    return (item.questions || [])
      .filter(q => q.q && q.options && q.options.length > 0)
      .map(q => ({ front: q.q, back: q.options[q.answer !== undefined ? q.answer : 0] }));
  }
  return [];
}

// Progress persistence (localStorage)
// v257: key 按帳號隔離——共用電腦上換帳號，不會再看到（或繼承）別人的紀錄。
// 舊的全機共用 key（無後綴）從此不再讀寫；雲端 progress 才是每人的真資料。
const QM_KEY = 'alans-qm-v1';
function qmScope() {
  const u = window._currentUser;
  return u && u.uid ? ':u:' + u.uid : ':anon';
}
function loadQMProg()  { try { return JSON.parse(localStorage.getItem(QM_KEY + qmScope()) || '{}'); } catch(e) { return {}; } }
function saveQMProg(p) { try { localStorage.setItem(QM_KEY + qmScope(), JSON.stringify(p)); } catch(e) {} }
// v298: 側欄收合——學生自己控制、記住選擇（per-uid），不自動收
const QM_SIDEBAR_KEY = 'alans-qm-sidebar-collapsed-v1';
/* v666（iPad 橫式）：左邊單元列表佔掉約三分之一寬度——真的 iPad 橫式「還沒自己選過」時預設收合，
   題目才有地方放大。學生按過展開／收合之後一律以他自己的選擇為準（記在 localStorage）。 */
function loadSidebarCollapsed(){
  try {
    const v = localStorage.getItem(QM_SIDEBAR_KEY + qmScope());
    if (v === '1') return true;
    if (v === '0') return false;
    return !!(window.fcTabletLandscape && window.fcTabletLandscape());
  } catch(e){ return false; }
}
function saveSidebarCollapsed(v){ try { localStorage.setItem(QM_SIDEBAR_KEY + qmScope(), v ? '1' : '0'); } catch(e){} }

/* ── 續做（resume）：測驗做到一半離開，下次從同一題接著做 ── */
const QM_RESUME_KEY = 'alans-qm-resume-v1';
function loadResumeMap() { try { return JSON.parse(localStorage.getItem(QM_RESUME_KEY + qmScope()) || '{}'); } catch(e) { return {}; } }
/* v392: 從「已經讀好的一張表」裡取續做紀錄。
   大廳（TodayTasks）一次要問十幾份作業，本來每一份都各跑一次 getResume
   ＝ 每次重繪都做「作業數 × 一次同步 localStorage 讀取＋JSON.parse」。
   驗證條件與 getResume 完全一致，只是 map 由呼叫端提供。 */
function resumeFromMap(map, progressKey, questionCount) {
  const r = map && map[progressKey];
  if (!r || !r.deck || r.deckPos == null) return null;
  if (r.deckPos < 1 || r.deckPos >= r.deck.length) return null;
  if (questionCount != null && r.uniqueTotal !== questionCount) return null; // 老師改過題目 → 作廢
  if (Date.now() - (r.ts || 0) > 7 * 24 * 60 * 60 * 1000) return null;       // 一週後過期
  return r;
}
function getResume(progressKey, questionCount) {
  return resumeFromMap(loadResumeMap(), progressKey, questionCount);
}
function saveResume(progressKey, data) {
  try { const m = loadResumeMap(); m[progressKey] = { ...data, ts: Date.now() }; localStorage.setItem(QM_RESUME_KEY + qmScope(), JSON.stringify(m)); } catch(e) {}
}
function clearResume(progressKey) {
  try { const m = loadResumeMap(); if (m[progressKey] !== undefined) { delete m[progressKey]; localStorage.setItem(QM_RESUME_KEY + qmScope(), JSON.stringify(m)); } } catch(e) {}
}

// 星級精熟：用最佳分數決定 0~3 星，鼓勵回去重練拿滿星（驅動複習）
function starsFromScore(pct) {
  if (pct == null) return 0;
  if (pct >= 100) return 3;
  if (pct >= 80)  return 2;
  if (pct >= 50)  return 1;
  return 0;
}
function StarMastery({ pct, size = 13 }) {
  const n = starsFromScore(pct);
  return (
    <span className="qm-stars" style={{ fontSize: size }} title={`精熟度 ${n}/3 星`}>
      {[0,1,2].map(i => <span key={i} className={`qm-star${i < n ? ' on' : ''}`}>★</span>)}
    </span>
  );
}

/* v272: 題型中文名＋短名——任務清單、側欄、作答頁三處用同一套稱呼，
   學生點「聽寫」進去，看到的每一層都叫「聽寫」 */
const QM_TYPE_ZH = {
  lesson: '教學', flashcard: '單字卡', spelling: '聽寫', fillblank: '填空', quiz: '測驗',
  'vocab-quiz': '單字測驗', 'type-answer': '打字練習', 'short-answer': '簡答',
  cloze: '克漏字', 'circle-answer': '圈選', 'syllable-div': '音節切分',
  'word-sort': '單字分類', 'sentence-order': '排順序', essay: '寫作', 'story-mountain': '故事山',
  'writing-practice': '造句', upload: '上傳作業', 'guided-reading': '分段閱讀',
  'def-match': '配對連線', 'reading-skill': '閱讀技巧', 'scale-line': '刻度排序', exam: '模擬考卷',
};
const QM_TYPE_ICO = {
  lesson: '📘', flashcard: '🃏', spelling: '🔊', fillblank: '✏️', quiz: '📝', 'vocab-quiz': '📚',
  'type-answer': '⌨', 'short-answer': '📖', cloze: '📝', 'circle-answer': '⭕',
  'syllable-div': '✂️', 'word-sort': '🗂', 'sentence-order': '🧩', essay: '✍', 'story-mountain': '🏔',
  'writing-practice': '✍', upload: '📎', 'guided-reading': '📖',
  'def-match': '🔗', 'reading-skill': '🔍', 'scale-line': '📏', exam: '📄',
};
/* v273: 學習順序——先複習（單字卡）、再認讀（選擇/填空）、最後產出（拼寫/手寫）
   任務清單與學生側欄都按這個順序排；老師編輯模式維持原始順序 */
const QM_TYPE_ORDER = {
  lesson: -1,        // v383: 先教再練——教學卡一定排在最前面
  flashcard: 0,
  'vocab-quiz': 1, quiz: 1,
  'def-match': 1.5,
  fillblank: 2, cloze: 3, 'guided-reading': 3, 'reading-skill': 3.5, 'scale-line': 1.5, 'circle-answer': 4,
  spelling: 5, 'type-answer': 5, 'syllable-div': 5, 'word-sort': 5, 'sentence-order': 5,
  'short-answer': 6, 'writing-practice': 6,
  essay: 7, 'story-mountain': 7,
  upload: 8,
  exam: 9,          // v515：考卷是整合性的，排最後
};
const qmTypeRank = (t) => (QM_TYPE_ORDER[t] !== undefined ? QM_TYPE_ORDER[t] : 9);
/* v383: 單元可以自己指定順序（item.order）——同一組裡「先教 → 單句 → 短文 → 驗收」
   沒辦法只靠題型排（type-answer 的預設順位在 cloze 後面，驗收又跟單句同型別）。
   沒寫 order 的單元一律沿用題型預設，舊資料完全不受影響。 */
const qmItemRank = (it) => (it && typeof it.order === 'number' ? it.order : qmTypeRank(it && it.type));

/* v274: 粗略音節拆解——「子音+母音群」切塊、多子音群首字歸前節
   （adapt→a·dapt、happen→hap·pen、survive→sur·vi·ve）。教學提示用，非嚴格音節。 */
function qmSyllables(word) {
  const w = String(word || '').trim();
  if (w.length <= 3 || /[^A-Za-z]/.test(w)) return [w];
  const chunks = w.match(/[^aeiouyAEIOUY]*[aeiouyAEIOUY]+/g) || [w];
  const used = chunks.join('').length;
  if (used < w.length) chunks[chunks.length - 1] += w.slice(used);
  for (let i = 1; i < chunks.length; i++) {
    if (/^[^aeiouyAEIOUY]{2,}/.test(chunks[i])) {
      chunks[i - 1] += chunks[i][0];
      chunks[i] = chunks[i].slice(1);
    }
  }
  return chunks.filter(Boolean);
}

/* v475：字義選擇的題目＝一段短文 ＋ 一個「這個字在這裡是什麼意思」。
   以前整串塞進 q，用 52px 的題目字級印出來＝一整屏的大字（Alan 截圖）。
   v475 之後的新單元有 q.passage；**v475 以前建好的沒有，就從 q 切出來**
   （最後一個空行之後是問題，前面是標題＋短文）——這樣舊單元不用重出也會變乾淨。 */
function qmSenseParts(q) {
  if (!q) return null;
  if (q.passage) {
    return { title: q.passageTitle || '', passage: q.passage, ask: q.ask || q.q || '', word: q.word || '' };
  }
  const t = String(q.q || '');
  const i = t.lastIndexOf('\n\n');
  if (i < 0) return null;
  const head = t.slice(0, i).trim(), ask = t.slice(i + 2).trim();
  if (!head || !ask) return null;
  // 只有「讀短文選字義」這一種長這樣；別的題型不要被誤判
  if (!/what does\s+(.+?)\s+mean/i.test(ask)) return null;
  const nl = head.indexOf('\n');
  const m = ask.match(/what does\s+(.+?)\s+mean/i);
  return { title: nl > 0 ? head.slice(0, nl).trim() : '',
           passage: nl > 0 ? head.slice(nl + 1).trim() : head,
           ask, word: m ? m[1].trim().replace(/^["'“”]|["'“”]$/g, '') : '' };
}
/* 把短文裡的目標字標起來（Alan：「螢光筆或是粗體之類的都可以」）。
   字會變形（pursue → pursued），所以用字首比對，至少抓得到。 */
function qmMarkWord(text, word) {
  const w = String(word || '').trim();
  if (!w) return text;
  const stem = w.length > 4 ? w.slice(0, w.length - 1) : w;
  const re = new RegExp('(' + stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\w*)', 'gi');
  const out = [];
  let last = 0, m2;
  while ((m2 = re.exec(text)) !== null) {
    if (m2.index > last) out.push(text.slice(last, m2.index));
    out.push(<mark key={m2.index} className="qm-sense-mark">{m2[0]}</mark>);
    last = m2.index + m2[0].length;
    if (re.lastIndex === m2.index) re.lastIndex++;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length ? out : text;
}

/* v479：題幹裡把「要改的那一段」標出來（不是整句都標）。
   找不到就原樣顯示——寧可沒標，也不要把句子弄壞。 */
function taMarkWrong(text, part) {
  const t = String(text || ''), p = String(part || '').trim();
  if (!p) return t;
  /* v814：先找完整的單字（「Many man…」不要標到 Many 裡面的 man），找不到才照原本的找法 */
  const re = new RegExp('(^|[^A-Za-z])(' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![A-Za-z])', 'i'), m = re.exec(t);
  const i = m ? m.index + m[1].length : t.toLowerCase().indexOf(p.toLowerCase());
  if (i < 0) return t;
  return [t.slice(0, i), <mark key="m" className="ta-wrong-mark">{t.slice(i, i + p.length)}</mark>, t.slice(i + p.length)];
}

/* 作業到期還有幾天——小組標頭與單元列用**同一份**（兩邊各算一次會走鐘） */
function qmDueText(dueDate) {
  if (!dueDate) return null;
  const d = new Date(dueDate + 'T00:00:00');
  const diff = Math.ceil((d - new Date()) / 86400000);
  return diff > 0 ? `${diff}天` : diff === 0 ? '今天到期' : diff >= -7 ? '已過期' : '已結束';
}

/* v545：把「測驗（1/4）測驗（2/4）…」收成一小組。
   ⭐ 判斷用的是**畫面上真的顯示的那個標籤**（qmShortLabel），不是 item.title——
     標籤才是學生看到的東西，而且同一個標題在不同組會顯示成不同的標籤。
   ⚠ 只有「同一個題型名稱、而且真的有（n/m）」才收；
     沒有編號的單元一律維持原樣，不要憑空多一層。 */
/* ══ v807 單元獨立區（Alan：「我點進去這次是 Minn part 2 單字，就要跳到那一層；
   還可以點這週其他單字太亂，我想要的是獨立區」「學生看不懂是要測驗什麼、字義選擇什麼」）══ */
/* 合併出題的組名是「A - part 1 + A - part 2」→ 後面重複的課名拿掉：「A - part 1 + part 2」 */
function qmUnitName(name) {
  const ps = String(name || '').split(/\s+\+\s+/).map(x => x.trim()).filter(Boolean);
  if (ps.length < 2) return String(name || '').trim();
  const cut = ps[0].match(/^(.*?\s[-–—:：]\s*)/);
  return ps.map((p, i) => (i && cut && p.toLowerCase().startsWith(cut[1].toLowerCase()) ? p.slice(cut[1].length) : p)).join(' + ');
}
/* 每一種練習「要做什麼」——一句話，小朋友看得懂 */
function qmWhatToDo(item) {
  const it = item || {}, t = it.type, title = String(it.title || '');
  if (it.todo) return it.todo;   // v808：單元自己寫好要做什麼
  if (t === 'quiz' || t === 'vocab-quiz') {
    if (/字義選擇/.test(title)) return '讀一小段短文，選出單字在文章裡的意思';
    const q = (it.questions || [])[0] || {};
    const opts = (q.options || []).map(o => String((o && o.text) || o || ''));
    if (/[一-鿿]/.test(String(q.q || '')) && opts.length && opts.every(o => /^[A-Za-z][A-Za-z' -]*$/.test(o))) return '看中文意思，選出正確的英文單字';
    return '看題目，選出正確的答案';
  }
  if (t === 'type-answer') return { translate: '看中文，寫出英文句子', fill: '把句子的空格填好', rewrite: '照題目的要求改寫句子',
    word: '把單字改成正確的樣子', transform: '換一種句型，再寫一次' }[it.variant] || (/填空|驗收/.test(title) ? '把句子的空格填好' : '看提示，把答案打出來');
  return { flashcard: '先做「學習」，再做「測驗」，兩個都要通過', 'def-match': '把單字和它的意思連在一起', spelling: '聽發音，把單字拼出來',
    fillblank: '看句子，選單字填進空格', cloze: '讀一篇短文，把空格填好', 'writing-practice': '用這些單字造句，照 AI 的建議改好就過關',
    lesson: '先看教學，學會了再練習', 'short-answer': '讀文章，用自己的話回答', 'circle-answer': '讀句子，把答案圈出來',
    'syllable-div': '把單字切成一個一個音節', 'word-sort': '把單字分到對的那一類', 'sentence-order': '把順序排好，變成對的句子',
    essay: '寫一篇文章，AI 會幫你看', 'story-mountain': '照故事山，一步一步寫故事', upload: '拍照上傳你的作業',
    'guided-reading': '一段一段讀文章，邊讀邊回答', 'reading-skill': '讀文章，練習閱讀技巧', 'scale-line': '把單字照程度排在線上',
    exam: '做一份完整的模擬考卷' }[t] || '';
}
/* 單字單元的固定路線（Alan）：單字卡（學習＋測驗）→ 配對 → 填空 → 字義選擇 → 短文填空 → 造句。
   他沒提到的兩種：選擇題排在配對後面（一樣是認字），聽寫排在造句前面（要自己寫出來）。
   老師自己排過順序（item.order）的、不是單字的單元，照原本的順序。 */
function qmPathRank(it, vocab) {
  if (!vocab || typeof it.order === 'number') return qmItemRank(it);
  if (it.type === 'quiz') return /字義選擇/.test(String(it.title || '')) ? 3 : 1.5;
  const r = { flashcard: 0, 'vocab-quiz': 1.5, 'def-match': 1, fillblank: 2, cloze: 4, spelling: 5, 'writing-practice': 6 }[it.type];
  return r === undefined ? qmItemRank(it) : r;
}
/* 一週一類的單元：同一課／同一份單字＝一個單元，裡面的練習照路線排好 */
function qmUnits(items, weekId, qmProg) {
  return qmGroupByArticle(items).map(g => {
    const all = g.items || [g.single], vocab = all.some(it => it.type === 'flashcard');
    const list = all.slice().sort((a, b) => qmPathRank(a, vocab) - qmPathRank(b, vocab));
    const name = g.items ? g.name : (g.single.title || '');
    const words = [];
    list.forEach(it => { if (it.type === 'flashcard') (it.cards || []).forEach(c => { const w = String((c && c.term) || '').trim(); if (w && words.indexOf(w) < 0) words.push(w); }); });
    const isDone = (it) => !!((qmProg || {})[`${weekId}_${it.id}`] || {}).done;
    /* 過了＝完成；做過但沒到 80 分也放行到下一關（不會卡死），只是那一關還沒打勾、要再回來拚 */
    const passed = (it) => { const p = (qmProg || {})[`${weekId}_${it.id}`]; return !!(p && (p.done || (p.score != null && it.type !== 'flashcard'))); };
    const steps = qmSubGroups(list, name).map(x => ({ ...x, done: x.items.every(isDone), passed: x.items.every(passed) }));
    const stop = steps.findIndex(x => !x.passed);
    return { key: g.key || 's:' + g.single.id, rawName: name, name: qmUnitName(name), items: list, words, steps,
      openTo: stop < 0 ? steps.length - 1 : stop,   // 走到第幾關（後面的還鎖著）
      done: steps.filter(x => x.done).length, total: steps.length,
      next: (stop >= 0 ? steps[stop].items.find(it => !passed(it)) : list.find(it => !isDone(it))) || null };
  });
}
/* 單元名稱下面那一行：單字單元列出單字，其他列出有哪些練習 */
function qmUnitHint(u, n) {
  const k = n || 5;
  if (u.words.length) return `${u.words.length} 個單字：${u.words.slice(0, k).join('、')}${u.words.length > k ? '…' : ''}`;
  const kinds = [];
  qmSubGroups(u.items, u.rawName).forEach(s => { const l = s.base || qmShortLabel(s.items[0], u.rawName); const z = l === s.items[0].title ? (QM_TYPE_ZH[s.items[0].type] || l) : l; if (kinds.indexOf(z) < 0) kinds.push(z); });
  return kinds.slice(0, 4).join('・') + (kinds.length > 4 ? '…' : '');
}
/* 一關叫什麼（字義選擇、配對連線…） */
function qmStepLabel(step, rawName) {
  const it = step.items[0], l = step.base || qmShortLabel(it, rawName);
  const z = l === it.title ? (QM_TYPE_ZH[it.type] || l) : l;
  return it.type === 'quiz' && z === '測驗' ? '選擇題' : z;   // 「測驗」看不出在考什麼
}
/* 單元獨立區的首頁：一條固定的路線，照順序一關一關過，全部過了才開放更難的 */
function UnitHub({ guideNext, cat, unit, weekId, grade, qmProg, homework, lessonLocked, isTeacher, res, onRes, onPick }) {
  const CC = window.ChallengeCore;
  const [lv, setLv] = useQM(null);   // 正在做的難度（null＝沒有、0＝跟作業一樣、1 難一點、2 超難）
  const [round, setRound] = useQM(1);
  const isDone = (it) => !!((qmProg || {})[`${weekId}_${it.id}`] || {}).done;
  const steps = unit.steps;
  const curI = unit.next ? steps.findIndex(s => s.items.indexOf(unit.next) >= 0) : -1;
  const scoreOf = (it) => { const p = (qmProg || {})[`${weekId}_${it.id}`]; return it.type !== 'writing-practice' && p && p.total && p.score != null ? Math.round(p.score / p.total * 100) : null; };
  const dues = Array.from(new Set(unit.items.map(it => ((homework || {})[it.id] || {}).dueDate).filter(Boolean)));
  const src = useQMM(() => { if (!CC) return null; const x = CC.subjectSources({ weeks: { u: { items: { [cat.id]: unit.items } } }, weekIds: ['u'], cats: [cat] }); return x[0] ? { ...x[0].src, avoid: qmQuestionTexts(unit.items) } : null; }, [unit.items, cat.id]);
  const u = window._currentUser;
  const used = CC ? chalUsedToday(qmProg, weekId, u && u.uid) : 0;
  const left = !CC ? 0 : isTeacher ? CC.MAX_PER_DAY : Math.max(0, CC.MAX_PER_DAY - used);
  const allDone = !unit.next;
  return (
    <section className="uz" aria-label={unit.name}>
      <div className="uz-head">
        <div className="uz-cat">{cat.titleZh || cat.title}</div>
        <h1 className="uz-title">{unit.name}</h1>
        {unit.words.length > 0 && (
          <div className="uz-words"><b>這次要學會這 {unit.words.length} 個單字</b>
            <ul>{unit.words.map(w => <li key={w}>{w}</li>)}</ul></div>
        )}
        {dues.length === 1 && <div className="uz-due">📌 作業 · {String(qmDueText(dues[0])).replace(/^(\d+)\s*天$/, '還有 $1 天')}</div>}
      </div>
      {res && <button type="button" className="uz-res" onClick={onRes}>{res.yt ? '📺' : '📄'} 先看參考資料 →</button>}
      <div className="uz-sub">{allDone ? `🎉 ${steps.length} 關全部完成！` : `一共 ${steps.length} 關，做完一關會自動接下一關`}</div>
      {allDone && guideNext && (() => { const g = guideNext(unit.items[0].id); return g ? <button type="button" className="gf-go uz-nextup" onClick={g.go}>{g.label}</button> : null; })()}
      <ol className="uz-steps">
        {steps.map((s, i) => {
          const dn = s.items.filter(isDone).length, cur = i === curI, lock = !isTeacher && i > unit.openTo;
          const target = cur ? unit.next : (s.items.find(it => !isDone(it)) || s.items[0]);
          const sc = s.items.length === 1 ? scoreOf(s.items[0]) : null;
          const n = s.items.length;
          return (
            <li key={s.items[0].id} className={'uz-step' + (s.done ? ' done' : '') + (cur ? ' cur' : '') + (lock ? ' lock' : '')}>
              <button type="button" className="uz-hit" disabled={lock} onClick={() => onPick(target)}>
                <span className="uz-n" aria-hidden="true">{s.done ? '✓' : i + 1}</span>
                <span className="uz-t"><b>{QM_TYPE_ICO[s.items[0].type] || ''} {qmStepLabel(s, unit.rawName)}</b>
                  <em>{qmWhatToDo(s.items[0])}{n > 1 ? `（分 ${n} 次做，完成 ${dn} 次）` : ''}</em></span>
                <span className="uz-go">{lock ? '🔒' : cur ? (lessonLocked(target) ? '先學教學 →' : dn ? '繼續 →' : '開始 →') : s.done ? (sc != null ? `${sc} 分` : '完成') : sc != null ? `${sc} 分 · 再拚 80 分` : ''}</span>
              </button>
            </li>
          );
        })}
        {src && window._aiAsk && (
          <li className={'uz-step uz-chal' + (allDone ? ' open' : ' lock')}>
            <div className="uz-hit">
              <span className="uz-n" aria-hidden="true">🚀</span>
              <span className="uz-t"><b>還想多練</b><em>{!allDone ? '前面全部完成就會打開' : left > 0 ? `直接出 10 題沒做過的新題目，不用重做單字卡。今天還可以 ${left} 次` : '今天的新題目做完了，明天再來'}</em></span>
              {!allDone && <span className="uz-go">🔒</span>}
            </div>
            {allDone && left > 0 && (
              <div className="uz-parts">{[{ id: 0, zh: '跟作業一樣' }].concat(CC.LEVELS).map(l => (
                <button key={l.id} type="button" onClick={() => { setRound(used + 1); setLv(l.id); }}>{'🔥'.repeat(l.id) || '✏️'} {l.zh}</button>))}</div>
            )}
          </li>
        )}
      </ol>
      {lv != null && <ChallengePlayer week={null} weekId={weekId} grade={grade} round={round} src={src} level={lv} isTeacher={isTeacher}
        label={`${unit.name}・${CC.levelZh(lv)}`} onClose={() => setLv(null)}/>}
    </section>
  );
}
/* 從「六大分類」點進來、這一類有好幾個單元：先選一個，進去之後就只有那一個 */
function UnitPicker({ cat, units, onPick }) {
  return (
    <section className="uz" aria-label={`${cat.titleZh || cat.title}：選一個單元`}>
      <div className="uz-head"><div className="uz-cat">{cat.titleZh || cat.title}</div><h1 className="uz-title">選一個單元</h1></div>
      <ul className="uz-pick">
        {units.map(u => (
          <li key={u.key}><button type="button" className={'uz-hit' + (u.next ? '' : ' done')} onClick={() => onPick(u)}>
            <span className="uz-t"><b>{u.name}</b><em>{qmUnitHint(u)}</em></span>
            <span className="uz-go">{u.next ? `${u.done} / ${u.total} 關` : '✓ 完成'} →</span>
          </button></li>
        ))}
      </ul>
    </section>
  );
}

function qmSubGroups(list, groupName) {
  const out = [];
  (list || []).forEach(it => {
    const lab = qmShortLabel(it, groupName);
    const m = String(lab).match(/^(.*?)\s*[（(]\s*\d+\s*\/\s*\d+\s*[)）]\s*$/);
    const base = m ? m[1].trim() : '';
    const last = out[out.length - 1];
    if (base && last && last.base === base) { last.items.push(it); return; }
    out.push({ base, items: [it] });
  });
  return out;
}

function qmShortLabel(item, groupName) {
  const title = item.title || '';
  if (groupName && title.toLowerCase().startsWith(String(groupName).toLowerCase())) {
    const rest = title.slice(String(groupName).length).replace(/^[\s\-–—_·．.。,，?？!！:：;；~～]+/, '').trim();
    if (rest) {
      if (!/[A-Za-z一-鿿]/.test(rest)) {
        const tz = QM_TYPE_ZH[item.type];
        return tz ? `${tz} ${rest}` : rest;
      }
      return rest;
    }
    const tz = QM_TYPE_ZH[item.type];
    if (tz) return tz;
  }
  return title;
}

/* v266: 完成頁導航——各題型共用：「下一個任務 →」＋「回今天的任務」（沒有任務脈絡時退回 onBack）
   v338: 同一組（同篇文章）做完 → 顯示「接著做：XXX」並倒數自動進入，小朋友不用自己點。
         倒數期間碰畫面任何地方就取消，想留在成績頁看的孩子不會被拉走。 */
function QmDoneNavBtns({ onBack, onBackToTasks, onNextTask, backLabel, seconds }) {
  const label   = (onNextTask && onNextTask.label) || '下一個任務 →';
  const canAuto = !!(onNextTask && onNextTask.auto);
  /* v651：預設 6 秒；短文填空交卷後要對照整篇紅綠答案，6 秒讀不完，那一頁傳 20 秒（碰畫面仍會立刻取消倒數） */
  const [left, setLeft]       = React.useState(seconds || 6);
  const [stopped, setStopped] = React.useState(!canAuto);

  React.useEffect(() => {
    if (stopped || !canAuto) return;
    // 碰畫面（點、滑、按鍵）就取消自動接續
    const cancel = () => setStopped(true);
    window.addEventListener('pointerdown', cancel, { once: true });
    window.addEventListener('keydown', cancel, { once: true });
    window.addEventListener('wheel', cancel, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('keydown', cancel);
      window.removeEventListener('wheel', cancel);
    };
  }, [stopped, canAuto]);

  React.useEffect(() => {
    if (stopped || !canAuto) return;
    if (left <= 0) { onNextTask && onNextTask(); return; }
    const t = setTimeout(() => setLeft(n => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left, stopped, canAuto]);

  return (
    <>
      {onNextTask ? (
        <button className="qm-btn primary" onClick={onNextTask}>
          {label}{!stopped && canAuto ? `（${left}）` : ''}
        </button>
      ) : null}
      {onBackToTasks ? (
        <button className={'qm-btn ' + (onNextTask ? 'secondary' : 'primary')} onClick={onBackToTasks}>{onBackToTasks.label || '回本週作業'}</button>
      ) : (
        <button className={'qm-btn ' + (onNextTask ? 'secondary' : 'primary')} onClick={onBack}>{backLabel || '← 返回'}</button>
      )}
    </>
  );
}

function getTodayInputValue(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function getQuizItemTotal(item) {
  if (!item) return 0;
  if (item.type === 'lesson')       return Math.max(1, Array.isArray(item.steps) && item.steps.length ? item.steps.filter(x => x && x.kind !== 'learn').length : (item.check || []).length);
  if (item.type === 'flashcard')    return (item.cards || []).length;
  if (item.type === 'type-answer')  return (item.pairs || []).length;
  if (item.type === 'spelling')     return (item.spellWords || []).length; // v254
  if (item.type === 'short-answer') return (item.saQuestions || []).length;
  if (item.type === 'syllable-div') return (item.sdWords || []).length;
  if (item.type === 'word-sort')    return (item.sortWords || []).length;
  if (item.type === 'sentence-order') return (item.orderQuestions || []).length;   // v462 ①
  if (item.type === 'def-match')   return (item.defPairs || []).filter(p => p && p.word && p.def).length;
  if (item.type === 'reading-skill') return rsChipTotal(item);   // v386
  if (item.type === 'scale-line')    return slWords(item).length;   // v635
  if (item.type === 'guided-reading' && grTotalQ(item) === 0) return Math.max(1, grSegs(item).length); // v387: 純閱讀
  /* v515：考卷的「幾題」＝有幾個**自動計分**的大題。
     ⚠ 不要用小題總數——那會讓側欄寫「60 題」，看起來像做不完。 */
  /* v538 ⚠ 不計分的大題（開頭的心情與目標）不算一題。
     側欄的「幾題」與交卷時寫的 doneCount 要用**同一條**判斷，
     一邊算一邊不算就會變成 4/3 這種永遠做不完的進度。 */
  if (item.type === 'exam') return (item.sections || [])
    .reduce((n, sc) => n + (sc.parts || []).filter(p => examCountsAsTask(p)).length, 0);
  if (item.type === 'essay') return 1;
  if (item.type === 'story-mountain') return 1;
  if (item.type === 'cloze') return ((item.passage || '').match(/\[[^\]]+\]/g) || []).length;
  if (item.type === 'circle-answer') return (item.circleQuestions || []).filter(q => q.sentence && (q.answer || (q.answers || []).length)).length;
  if (item.type === 'writing-practice') return 1;
  if (item.type === 'upload') return 1; // v263: 上傳作業＝一件事
  if (item.type === 'guided-reading') return grTotalQ(item); // v276: 分段閱讀＝全部段落的題數
  return getItemQuestions(item).length;
}

function getCategoryCountLabel(cat) {
  const title = `${cat?.title || ''} ${cat?.titleZh || ''}`.toLowerCase();
  return (title.includes('word study') || title.includes('字根') || title.includes('字首'))
    ? 'words'
    : 'questions';
}

/* 考卷裡「算一題」的大題：自動計分的，而且不是不計分的那種（心情與目標）。
   側欄的題數與交卷寫進度都走這一份。 */
function examCountsAsTask(p) {
  const K = (window.EXAM_KINDS || {})[p && p.kind];
  return !!K && !!K.auto && !K.noScore;
}

function saveQuizModeCompletion(progressKey, item, { doneCount = 1, score = null, total = 1, wrongQuestions = [], extra = null, pass = false } = {}) {
  const ts = Date.now();
  const localTotal = total || doneCount || 1;
  const localScore = typeof score === 'number' ? score : null;
  const prev = loadQMProg();
  // v255: 重做取「最好的一次」——考更好會更新，考差不會把好成績蓋掉
  const old = prev[progressKey];
  const newPct = localScore != null ? localScore / localTotal : null;
  const oldPct = (old && old.score != null && old.total) ? old.score / old.total : null;
  const keepOld = !!(old && oldPct != null && newPct != null && oldPct > newPct) && !(pass && !old.done);   // 以前沒過的造句，這次寫完就要算過
  // v311 (#21): 只有 80 分以上才算「完成」（done）。無分數型（單字卡、上傳作業 score=null）照算完成；
  // 未達 80 仍把分數/錯題記下來（best-of、「上次 X 分」、老師端看得到），只是 done 留空、不計入完成度/✓。
  const scorePct = localScore == null ? null : Math.round((localScore / localTotal) * 100);
  const qualifies = pass || scorePct == null || scorePct >= 80;   // pass：v808 造句寫完就過
  /* v551：記住「第一次完成」的時間（節慶星星加倍看它）。重做、補分數都不可以把它往後推——
     不然 11 月重做一個萬聖節完成的練習，那一筆的雙倍就消失、星星變少。 */
  const firstAt = (old && old.first) || (qualifies ? ts : 0);
  prev[progressKey] = keepOld
    ? { ...old, ts, ...(firstAt ? { first: firstAt } : {}) }
    : { done: qualifies ? (doneCount || localTotal) : 0, score: localScore, total: localTotal, ts, ...(firstAt ? { first: firstAt } : {}) };
  saveQMProg(prev);
  if (window._bumpQmProgress) window._bumpQmProgress(); // 大廳（今天的任務）即時刷新——所有題型都會走這裡
  // 每一次交卷都記（考差的也記，下面的 keepOld 只管「最好成績」）
  if (window.recordAttempt) window.recordAttempt(progressKey, item, { score: localScore, total: localTotal, wrongQuestions });

  const u = window._currentUser;
  if (u && !keepOld && window.saveProgressItem) {
    const payload = {
      done: qualifies ? ts : null,
      score: scorePct,
      total: localTotal,
      itemTitle: item?.title || '',
      itemType: item?.type || '',
    };
    if (wrongQuestions.length) {
      payload.wrongQuestions = wrongQuestions;
      payload.wrongCount = wrongQuestions.length;
    }
    if (extra) Object.assign(payload, extra); // v263: 題型自帶欄位（上傳作業的照片清單等）
    window.saveProgressItem(u.uid, u.displayName || '', u.email || '', progressKey, payload);
  }
  return prev;
}


/* v361: 單字卡「學習／填空」模式完成 → 記進度（集點用：兩個都完成才 +10 星） */
function markFlashcardModeLocal(progressKey, mode) {
  if (!progressKey || !mode) return;
  const u = window._currentUser;
  if (window.isAdminUser && window.isAdminUser(u)) return;   // 老師／管理者不計點
  const prev = loadQMProg();
  const cur  = prev[progressKey] || {};
  if (cur.modes && cur.modes[mode]) return;                  // 已經記過就不重複寫
  prev[progressKey] = { ...cur, modes: { ...(cur.modes || {}), [mode]: true } };
  saveQMProg(prev);
  if (window._bumpQmProgress) window._bumpQmProgress();
  if (u && window.markFlashcardMode) {
    window.markFlashcardMode(u.uid, u.displayName || '', u.email || '', progressKey, mode);
  }
}

/* ── Visual config ───────────────────────────────────── */
const CAT_ICONS = { vocab: '📚', grammar: '✏️', word: '🔤', reading: '📖', ltvocab: '📕', mock: '📝' };
const CAT_IMG   = {
  vocab:   'icon-vocab.webp',
  grammar: 'icon-grammar.webp',
  word:    'icon-word.webp',
  reading: 'icon-reading.webp',
  ltvocab: 'icon-ltvocab.webp',   // v567：中師單字
  mock:    'icon-mock.webp',      // v567：綜合考卷
};
const CAT_BG    = {
  vocab:   'linear-gradient(135deg,#667eea,#764ba2)',
  grammar: 'linear-gradient(135deg,#f093fb,#f5576c)',
  word:    'linear-gradient(135deg,#4facfe,#00f2fe)',
  reading: 'linear-gradient(135deg,#43e97b,#38f9d7)',
  ltvocab: 'linear-gradient(135deg,#f6d365,#fda085)',
  mock:    'linear-gradient(135deg,#36d1c4,#5b86e5)',
};
/* 分類圖示：優先使用 AI 插畫圖，找不到時回退 emoji + 漸層 */
function CatIcon({ catId, className }) {
  const img = CAT_IMG[catId];
  if (img) {
    return <div className={className}><img src={img} alt="" className="qm-cat-img"/></div>;
  }
  return <div className={className} style={{ background: CAT_BG[catId] }}>{CAT_ICONS[catId]}</div>;
}

/* ══════════════════════════════════════════════════════
   MAIN SCREEN — 4 blocks
   editMode=true → show edit controls + week metadata editing
══════════════════════════════════════════════════════ */
function QuizModeBlocks({ week, weekId, onEnterCat, editMode, onUpdateWeek, onAddItem, categories, cloudProg, syncing }) {
  const activeCats = categories || window.CATEGORIES;
  // v265: 優先用 app.jsx 傳下來的「本機＋雲端合併」進度——只看本機會漏掉
  // 換裝置（或 v257 本機 key 換新）之前做完、只存在雲端的紀錄
  const qmProg = cloudProg || loadQMProg();
  const ET = window.EditableText;

  /* v505（Alan：「把可以先複習這個功能刪掉，不需要，小朋友要複習自己會回去；
     如果我要他們複習，我會再設置作業」）：v464 的「可以先複習 Week N」整組拿掉。
     空分類就老實寫「這週還沒有安排」，不要自作主張把學生帶回舊的一週。 */

  return (
    <div className="qm-blocks-wrap">
      {editMode && (
        <div className="qm-week-banner">
          <div className="qm-week-eyebrow">
            <span className="dot"/>
            <span>{weekId}{week.dateRange ? ' · ' : ''}</span>
            <ET
              value={week.dateRange || ''}
              placeholder="May 17 – May 23"
              editMode={editMode}
              className="mono"
              onChange={v => onUpdateWeek({ dateRange: v })}
            />
          </div>
          <h1 className="qm-week-title">
            <ET
              value={week.theme || week.label || ''}
              placeholder="Week theme…"
              editMode={editMode}
              onChange={v => onUpdateWeek({ theme: v })}
            />
          </h1>
          {(week.subtitle || editMode) && (
            <p className="qm-week-sub">
              <ET
                value={week.subtitle || ''}
                placeholder="English subtitle…"
                editMode={editMode}
                onChange={v => onUpdateWeek({ subtitle: v })}
              />
            </p>
          )}
        </div>
      )}

      {editMode ? (
        <div className="qm-blocks-head">
          <h2 className="qm-blocks-title">本週練習</h2>
          <span className="qm-blocks-hint">編輯分類內容</span>
        </div>
      ) : (
        <div className="qm-blocks-head qm-blocks-head-view">
          <h2 className="qm-blocks-title">{/^sl-/.test(weekId) ? '我的暑假練習' : '六大分類'}</h2>
        </div>
      )}
      <div className="qm-blocks">
        {activeCats.map(cat => {
          const allCatItems = (week.items || {})[cat.id] || [];
          const quizItems = getQuizItems(allCatItems);
          // For special item types (non-MC), use their own word/question count
          const total  = quizItems.reduce((s, it) => s + getQuizItemTotal(it), 0);
          const done   = quizItems.reduce((s, it) => {
            const p = qmProg[`${weekId}_${it.id}`];
            return s + (p ? Math.min(p.done || 0, getQuizItemTotal(it)) : 0);
          }, 0);
          const pct = total > 0 ? Math.min(100, Math.round(done / total * 100)) : 0;
          const catStars = quizItems.reduce((s, it) => {
            const p = qmProg[`${weekId}_${it.id}`];
            const sp = (p && p.score != null && p.total) ? Math.round(p.score / p.total * 100) : null; // v270
            return s + starsFromScore(sp);
          }, 0);
          const maxStars = quizItems.length * 3;
          const clickable = total > 0 || editMode;
          const countLabel = getCategoryCountLabel(cat);
          const BlockTag = editMode ? 'div' : 'button';
          const blockProps = editMode ? {} : {
            type: 'button',
            disabled: !clickable,
            'aria-label': total > 0
              ? `${cat.titleZh || cat.title} ${cat.title}, ${quizItems.length} units, ${total} ${countLabel}, ${pct}% complete`
              : `${cat.titleZh || cat.title} ${cat.title}, coming soon`,
          };

          return (
            <BlockTag
              key={cat.id}
              data-cat={cat.id}
              className={`qm-block${!clickable ? ' empty' : ''}`}
              onClick={() => { if (clickable) onEnterCat(cat); }}
              {...blockProps}
            >
              <CatIcon catId={cat.id} className="qm-block-icon"/>
              <div className="qm-block-content">
                <div className="qm-block-title">{cat.titleZh || cat.title}</div>
                {cat.titleZh && <div className="qm-block-title-zh">{cat.title}</div>}
                {total > 0 ? (
                  <>
                    {/* v710（Alan：「圖2 裡面文字太多，失去美感」）：「完成 N / M」併進進度條右邊（0/8），不再單獨佔一行 */}
                    <div className="qm-block-progress">
                      <div className="qm-progress-bar">
                        <div className="qm-progress-fill" style={{ width: pct + '%' }}/>
                      </div>
                      <span className="qm-pct">{(() => {
                        // v311 (#21): 達 80 才算完成——看 .done，不看紀錄是否存在
                        const doneUnits = quizItems.filter(it => { const p = qmProg[`${weekId}_${it.id}`]; return p && p.done; }).length;
                        return doneUnits >= quizItems.length ? '✓ 完成' : `${doneUnits}/${quizItems.length}`;
                      })()}</span>
                    </div>
                    {!editMode && (() => {
                      // 接下來要練的單元＋已練平均分（有才顯示）
                      const nextItem = quizItems.find(it => { const p = qmProg[`${weekId}_${it.id}`]; return !(p && p.done); });
                      const scored = quizItems
                        .map(it => qmProg[`${weekId}_${it.id}`])
                        .filter(p => p && p.score != null && p.total > 0); // v270: 無分數不列入
                      const avg = scored.length
                        ? Math.round(scored.reduce((s, p) => s + p.score / p.total * 100, 0) / scored.length)
                        : null;
                      const parts = [];
                      if (avg != null) parts.push(`已練平均 ${avg} 分`);
                      return parts.length ? <div className="qm-block-meta">{parts.join(' · ')}</div> : null;
                    })()}
                  </>
                ) : editMode ? (
                  <div className="qm-block-count">{allCatItems.length} items · no quiz yet</div>
                ) : (
                  <div className="qm-block-empty">{syncing ? '讀取中…' : (/^sl-/.test(weekId) ? '這週沒有安排這類練習' : '目前無練習題目')}</div>
                )}
              </div>
              {editMode ? (
                <button
                  className="qm-edit-add-btn"
                  onClick={(e) => { e.stopPropagation(); onAddItem(cat.id); }}
                  title={`Add item to ${cat.title}`}
                >＋</button>
              ) : total > 0 ? (
                <div className="qm-block-arrow">›</div>
              ) : null}
            </BlockTag>
          );
        })}
      </div>
    </div>
  );
}

/* ── v253: 標題歸戶（與 TodayTasks v235 同法）——側欄「依文章分組」用 ── */
/* 歸戶的作法：把標題裡的「題型字」拿掉，剩下的就是「這是哪一篇文章」。
   ⚠ v403：這份清單原本停在早期的幾種題型，後來新增的（配對連線、克漏字、圈選、
     音節切分、故事山、分段閱讀、閱讀技巧、上傳作業、教學卡…）一個都沒補進來。
     結果就是：同一篇文章的「配對」被算成另一篇，自己落單在群組外面
     （Alan 圖片裡那一列孤零零的 "Living in the desert - we…" 就是它）。
     這裡照 QM_TYPE_ZH 的每一種題型補齊。
   ⚠ 順序很重要：長的要排在短的前面。全域取代是由左往右試，
     「配對」若排在「配對連線」前面，就會先吃掉「配對」、留下沒人認得的「連線」。
   ⚠ 拿掉之後只剩不到 3 個字的標題會被 qmGroupByArticle 判成「單張卡」平鋪，
     所以就算某個標題整個被吃光也不會亂分組。 */
const QM_TYPE_WORDS = /(模擬考卷|考卷|單字聽寫|單字練習|單字測驗|單字分類|字義選擇|短文填空|手寫練習|打字練習|閱讀理解|閱讀技巧|分段閱讀|配對連線|上傳作業|音節切分|音節切割|改寫句子|排順序|句型轉換|造句|互動教學|選擇題|簡答題|短答題|填空題|圈選題|克漏字|故事山|教學卡|單字卡|找出來|分一分|中翻英|聽寫|拼字|配對|連線|圈選|寫作|造句|填空|練習|測驗|教學|上傳|單字|文法|閱讀|quiz|flashcards?|matching|dictation|spelling|short answer|writing|reading|lesson|cloze|essay|test)/gi;
/* v400：週次 id 是「學期代碼-W週數」（2026-W16 → 2026、g4-2026F-W03 → g4-2026F）。
   v464：本來只寫在 TodayTasks 裡面，現在大廳的空分類也要用——同一個判斷只留一份。 */
function qmTermKey(id) {
  const m = String(id || '').match(/^(.*)-W\d{1,3}$/i);
  return m ? m[1] : null;
}

function qmGroupByArticle(items) {
  const keyOf = (t) => String(t || '').toLowerCase().replace(QM_TYPE_WORDS, '').replace(/[\s\-–—_·．.。,，()（）0-9０-９]+/g, '');
  // v254: 老師手動分組（item.group）優先；沒設才用標題自動歸戶
  const kOf = (it) => {
    const manual = String(it.group || '').trim();
    return manual ? 'm:' + manual.toLowerCase() : keyOf(it.title);
  };
  const map = new Map();
  (items || []).forEach(it => {
    const k = kOf(it);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(it);
  });
  const out = [];
  const seen = new Set();
  (items || []).forEach(it => {
    const k = kOf(it);
    if (seen.has(k)) return;
    seen.add(k);
    const arr = map.get(k);
    if (k.indexOf('m:') === 0) { // 手動組：永遠成組（就算只有 1 個），名字照老師打的
      out.push({ key: k, name: String(arr[0].group || '').trim(), items: arr });
      return;
    }
    if (k.length < 3 || arr.length < 2) { arr.forEach(x => out.push({ single: x })); return; }
    let name = arr[0].title || '';
    for (const x of arr) {
      const t = x.title || '';
      let i = 0;
      while (i < name.length && i < t.length && name[i] === t[i]) i++;
      name = name.slice(0, i);
    }
    name = name.replace(QM_TYPE_WORDS, '').replace(/[\s\-–—_·．.。,，()（）]+$/g, '').trim() || (arr[0].title || '').slice(0, 14);
    out.push({ key: k, name, items: arr });
  });
  return out;
}

/* v294 沿用／搬到其他週（v835 抽出來共用）。copyItem：一個單元，或 { __group, name, items }。 */
function CopyWeeksDialog({ copyItem, due0, move0, weekChoices, onCopyToWeeks, onCopyGroupToWeeks, onClose }) {
  const [copyMove, setCopyMove] = useQM(!!move0);
  const [copySel, setCopySel] = useQM([]);
  const [grpDue, setGrpDue] = useQM(due0 || '');
  return ReactDOM.createPortal(
        <div className="qm-copy-overlay" onClick={() => onClose()}>
          <div className="qm-copy-modal" onClick={e => e.stopPropagation()}>
            <div className="qm-copy-head">
              <div className="qm-copy-title">沿用到其他週</div>
              <button className="qm-copy-x" onClick={() => onClose()} aria-label="關閉"><window.Icon name="close" size={16}/></button>
            </div>
            <div className="qm-copy-sub">
              {copyItem.__group
                ? (copyMove
                    ? <>把「{copyItem.name}」這一組的 <b>{copyItem.items.length} 個單元</b><b>搬</b>到你選的那一週——<b>這一週就不留了</b>。學生做過的紀錄會留著。</>
                    : <>把「{copyItem.name}」這一組的 <b>{copyItem.items.length} 個單元</b>整包複製到你勾選的週（這一週照樣留著）。</>)
                : <>把「{copyItem.title}」複製到你勾選的週。</>}
              <b>各週獨立</b>——哪一週想微調就改哪週，成績也分開算。
            </div>
            {/* v454：整組沿用時，可以順便在目標週就設好截止日（Alan：「功課要延續到下週當功課」） */}
            {copyItem.__group && (
              <div className="qm-copy-mode">
                <button type="button" className={'qm-copy-mode-b' + (!copyMove ? ' on' : '')}
                  onClick={() => setCopyMove(false)}>📄 沿用一份過去</button>
                <button type="button" className={'qm-copy-mode-b' + (copyMove ? ' on' : '')}
                  onClick={() => { setCopyMove(true); setCopySel(x => x.slice(-1)); }}>📦 搬過去（出錯週了）</button>
              </div>
            )}
            {copyItem.__group && !copyMove && (
              <label className="qm-copy-due">
                <span>到了那一週也直接設成作業（選填）</span>
                <input type="date" value={grpDue} onChange={(e) => setGrpDue(e.target.value)}/>
              </label>
            )}
            <div className="qm-copy-list">
              {(weekChoices || []).map(wc => {
                const on = copySel.includes(wc.id);
                return (
                  <button key={wc.id} type="button" className={'qm-copy-wk' + (on ? ' on' : '')}
                    onClick={() => setCopySel(s => on ? s.filter(x => x !== wc.id) : (copyMove ? [wc.id] : [...s, wc.id]))}>
                    <span className="qm-copy-wk-check">{on ? '✓' : ''}</span>
                    <span className="qm-copy-wk-info">
                      <span className="qm-copy-wk-label">{wc.label}</span>
                      {wc.sub ? <span className="qm-copy-wk-sub">{wc.sub}</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="qm-copy-actions">
              <button className="qm-copy-cancel" onClick={() => { onClose(); }}>取消</button>
              <button className="qm-copy-go" disabled={!copySel.length}
                onClick={() => {
                  if (copyItem.__group) {
                    if (copyMove && !confirm(`把「${copyItem.name}」整組 ${copyItem.items.length} 個單元搬過去？\n\n這一週就不會再有這一組了。`)) return;
                    onCopyGroupToWeeks(copyItem.items, copySel, copyMove ? '' : (grpDue || ''), copyMove);
                  } else onCopyToWeeks(copyItem, copySel);
                  onClose();
                }}>
                {copyMove ? '搬過去 →' : `沿用到 ${copySel.length || ''} 週`}
              </button>
            </div>
          </div>
        </div>,
        document.body);
}

/* ══════════════════════════════════════════════════════
   CATEGORY VIEW — left sidebar + right quiz
   editMode=true → show all items (not just quiz-able), add/edit buttons
══════════════════════════════════════════════════════ */
function QuizModeCategoryView({ guideNext, backLabel, openUnitOf, cat, items, weekId, onBack, editMode, onAddItem, onEditItem, onDeleteItem, onMoveItem, onReorderItems, openAssignFor, onAssignOpened, weekAllItems, onAutoLinkFlashcards, groupRes, onSaveGroupRes, weekChoices, onCopyToWeeks, onMoveQuestions, onCopyGroupToWeeks, homework, onSetHomework, onSetHomeworkMany, onRegenGroup, onReviewGroup, onDeleteGroup, onRenameGroup, onMoveGroupCat, allCategories, weekQuizItems, initialItemId, cloudProg, getNextTask, onOpenTask, reviewRun }) {
  const [selectedItem, setSelectedItem] = useQM(null);
  const [phase,        setPhase]        = useQM('intro'); // 'intro' | 'flashcards' | 'quiz'
  /* v694：打開一個單元就多一筆歷史；「上一頁」／邊緣滑動返回＝回單元列表（不是離開網站，也不是直接回大廳）。 */
  const inUnit = !!selectedItem;
  useQME(() => {
    if (!inUnit || !window.alanNav) return;
    const e = window.alanNav.push(() => { setSelectedItem(null); });
    return () => window.alanNav.release(e);
  }, [inUnit]);
  const [moveCatFor, setMoveCatFor] = useQM(null);   // v570：正在選「搬到哪一類」的那一組（g.key）
  const [flashItem,    setFlashItem]    = useQM(null);   // flashcard item to review
  const [playerKey,    setPlayerKey]    = useQM(0);
  const [progVersion,  setProgVersion]  = useQM(0);      // bumped after quiz completes → refreshes sidebar scores
  const [copyItem,     setCopyItem]     = useQM(null);   // v294: 「沿用到其他週」的題目
  const [dueEditFor,   setDueEditFor]   = useQM(null);   // v306+: 正在編輯截止日的 item.id（老師端 inline 日期選擇）
  /* v454（Alan：「我只能一個一個去改日期…但我也希望可以一整包一起去改，因為這是一整包一起生成的」）
     整組操作：設／取消截止日、沿用到其他週（可順便在那一週也設成作業）。 */
  const [grpMenu,      setGrpMenu]      = useQM(null);   // 打開選單的那一組（group key）
  const [grpDue,       setGrpDue]       = useQM('');     // 整組截止日輸入框
  const dueInputRef = React.useRef(null);
  const [sidebarHidden, setSidebarHidden] = useQM(() => loadSidebarCollapsed()); // v298: 學生自控側欄收合
  const toggleSidebar = () => setSidebarHidden(v => { const n = !v; saveSidebarCollapsed(n); return n; });
  /* v667（iPad 橫式）：答完題目後出現的回饋卡（對錯＋解說）把「下一題」鈕擠到畫面外（690 高的視窗約在 750px，
     捲動容器只有 636px）——學生每一題都要自己往下捲才找得到下一題。
     → 橫式平板：回饋卡一出現就順順地捲到「下一題」鈕可見（block:'nearest'：本來就看得到就不動）。
     用 MutationObserver 盯著作答區，涵蓋所有題型（回饋卡的 class 都是 .qm-feedback），不用一個個改播放器。 */
  useQME(() => {
    const area = document.querySelector('.qm-quiz-area');
    if (!area || !window.MutationObserver) return;
    const mo = new MutationObserver((muts) => {
      if (!(window.fcTabletLandscape && window.fcTabletLandscape())) return;
      for (const m of muts) {
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          /* v670：閱讀技巧的回饋是 .rs-fb（鈕在旁邊的 .rs-foot），不是 .qm-feedback——答對後「下一個技巧 →」在 666–725px（視窗 690）不會自己捲上來。 */
          /* v695（iPad QA）：有些題型（字義選擇、填空、聽寫…）的 .qm-feedback 外框一開始就在，答完只是「裡面」多出解說與「下一題」鈕——
             新增的節點是它的子孫，不是它本身，也不包含它，以前就這樣被漏掉（下一題／查看成績留在畫面外，也不自己捲上來）。
             → 再往上找：新增的節點如果在 .qm-feedback／.rs-fb 裡面，就用那個外框。 */
          const fb = (n.matches && n.matches('.qm-feedback, .rs-fb')) ? n
            : ((n.querySelector && n.querySelector('.qm-feedback, .rs-fb')) || (n.closest && n.closest('.qm-feedback, .rs-fb')));
          if (!fb) continue;
          setTimeout(() => {
            try {
              const b = fb.querySelector('.qm-btn.primary')
                || (fb.classList.contains('rs-fb') && fb.parentElement && fb.parentElement.querySelector('.rs-foot .qm-btn.primary'));
              (b || fb).scrollIntoView({ block: 'nearest' });   // 不用 smooth：背景分頁/低電量時平滑捲動不會動，實測時有時不捲
            } catch (e) {}
          }, 280);
          return;
        }
      }
    });
    mo.observe(area, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [selectedItem]);

  const quizItems = useQMM(() => getQuizItems(items), [items]);
  /* v807 單元獨立區：學生（和老師沒在編輯時）一次只看得到一個單元。編輯模式、暑假題庫、複習地圖照舊。 */
  const zoneOn = !editMode && !reviewRun && !String(weekId || '').startsWith('sl');
  const [zoneKey, setZoneKey] = useQM(null);
  // Edit mode: show ALL items so teacher can see & edit non-quiz types too
  const sidebarItems = editMode ? (items || []) : quizItems;
  const explicitMainIds = useQMM(() => new Set((sidebarItems || [])
    .filter(it => it?.mission === 'main' || it?.missionType === 'main' || it?.required === true || it?.isMain === true)
    .map(it => it.id)), [sidebarItems]);
  const homeworkMainIds = useQMM(() => new Set(Object.keys(homework || {})), [homework]);
  const fallbackMainId = !editMode && explicitMainIds.size === 0 && homeworkMainIds.size === 0
    ? sidebarItems[0]?.id
    : null;

  const selectItem = (item) => {
    setSelectedItem(item);
    setPhase('intro');
    setFlashItem(null);
    setPlayerKey(k => k + 1);
    /* v397（Alan：「捲下去點比較下面的單元，題目頁應該自動幫我捲上去」）
       側邊欄很長，捲到下面點一個單元時，右邊已經換成新題目了，
       但畫面還停在原本的捲動位置 → 學生要自己捲回去才看得到題目。
       v398（Alan：「還不夠頂端，大概只到 8/10」）：v397 只捲到「題目區的上緣」，
       上面的頁首那一段還留在畫面外。改成真的回到整頁最頂端（scrollY = 0），
       跟 app.jsx 的 scrollPageToTop 同一個標準。
       順便拿掉 requestAnimationFrame——v397 要等下一幀是因為它得先量「上緣在哪」，
       現在目標是絕對的 0，不必量任何東西，而 rAF 在被遮住／背景的分頁根本不會觸發。 */
    (() => {
      try {
        const area = document.querySelector('.qm-quiz-area');
        if (area && area.scrollTop) area.scrollTop = 0;
        if (window.scrollY <= 0) return;
        /* 收尾硬補一次的理由（實測）：
           1) 有些環境 behavior:'smooth' 根本不生效（測試瀏覽器就是，scrollTo 完全不動）；
           2) 新題目畫上去後版面高度會變，smooth 有時會停在半路。
           但使用者若在這半秒內自己動了滾輪／手指／方向鍵，就不要跟他搶。 */
        let userMoved = false;
        const cancel = () => { userMoved = true; };
        const evs = ['wheel', 'touchmove', 'keydown'];
        evs.forEach(ev => window.addEventListener(ev, cancel, { passive: true }));
        window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
        setTimeout(() => {
          try {
            if (!userMoved && window.scrollY > 0) window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
          } catch (e) {}
          evs.forEach(ev => window.removeEventListener(ev, cancel));
        }, 480);
      } catch (e) {}
    })();
  };

  const autoPickRef = React.useRef(false);   // v510：這次的選取是「自動選的」還是人點的
  useQME(() => {
    if (editMode || selectedItem || sidebarItems.length === 0) return;
    // 從「今天的任務」點進來 → 直接打開那一個單元（這算「人點的」，要展開讓他看到自己在哪）
    const wanted = initialItemId && sidebarItems.find(it => it.id === initialItemId);
    if (wanted) { selectItem(wanted); return; }
    // v261: 題庫視角不自動選第一個單元——自動選會連帶展開它的分組，Alan 要「進來時全部收合」
    if (String(weekId || '').startsWith('sl')) return;
    if (zoneOn) return;   // v807：先到單元首頁，自己按開始
    // v306+: 手機直向自由練習——不自動選單元，讓學生落在「單元列表」而不是被鎖在某一個單元
    // v315: 放寬到 900 涵蓋 iPad 直式（一次一畫面流程，先看單元列表）
    if (!initialItemId && window.matchMedia && window.matchMedia('(max-width:900px)').matches) return;
    const firstMain = sidebarItems.find(it =>
      explicitMainIds.has(it.id) ||
      homeworkMainIds.has(it.id) ||
      it.id === fallbackMainId
    );
    /* 🔴 v510（Alan：「側邊欄還是沒改」）：這一行就是原因。
       桌機進分類時會**自動**選第一個單元，而「選中就展開它所在的組」的規則
       緊接著把那一組打開——所以一進來永遠是展開的，跟 v505 改的預設值無關。
       （同一個坑 v261 在題庫視角就踩過，上面那行註解寫得清清楚楚：
         「自動選會連帶展開它的分組，Alan 要『進來時全部收合』」，
         我 v505 只看預設值沒看這裡。）
       做記號：自動選的不要展開分組；學生自己點、或從作業點進來的才展開。 */
    autoPickRef.current = true;
    selectItem(firstMain || sidebarItems[0]);
  }, [cat.id, editMode, sidebarItems.length, fallbackMainId]);

  // Re-read localStorage every time a quiz finishes (progVersion bumps)
  // v265: 優先用 app.jsx 的「本機＋雲端合併」進度——分類頁只看本機的話，
  // 換裝置（或本機 key 更新）前做完、只存在雲端的紀錄會顯示成未完成
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const qmProg = useQMM(() => cloudProg || loadQMProg(), [progVersion, cloudProg]);
  const hasSelection = !!selectedItem;
  // v306+: 手機直向時，選了單元後需要一個「回單元列表」出口
  // v315: 放寬到 900——iPad 直式也走一次一畫面，選了單元收側欄後才有鈕可回列表
  const isMobileView = !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width:900px)').matches);

  // v253: 老師視角（editMode 或 暑假題庫）——側欄依文章分組收合＋題庫學生濾鏡
  const isLibView = String(weekId || '').startsWith('sl');
  /* v403（Alan：「開學課程怎麼沒有 group 的功能？都要跟暑假一樣」）：
     分組本來只在「編輯模式」或「暑假題庫（sl-…）」才打開，學期的週次是攤平的一長串——
     同一篇文章的五個練習標題一模一樣（"Living in the desert - week1…" 被截斷五次），
     學生根本分不出哪個是單字卡、哪個是聽寫。
     打開之後學期週次一次拿到暑假那邊本來就有的三件事：
       ① 側欄依文章收合成一組，組內用短標題（單字卡／配對／練習1／聽寫）
       ② 做完一個自動接同組的下一個（nextInGroup 也是靠 grouped 才算得出來）
       ③ 每一組可以掛「參考資料」（影片／課文檔案／老師的話）——groupRes 本來就一直傳進來了
     ⚠ 分組本身完全不看身分：群組標頭裡的老師專用鈕（📎 參考資料、整組上下移）
       各自有 editMode 的判斷，學生看不到。
     ⚠ 沒有共同前綴、或同組只有 1 個的項目仍然是「單張卡」平鋪（qmGroupByArticle 的規則），
       所以只有一兩個項目的分類看起來跟以前一樣。 */
  const groupsView = true;
  // ⚠ v338 隱私修正：學生的暑假週次 id 也是 'sl-…' 開頭，isLibView 對學生同樣成立，
  //   導致「依學生篩選」的名字標籤（其他同學的名字）漏到學生端。
  //   發派濾鏡＝老師專用，一律另外用身分判斷；分組顯示（groupsView）維持給學生用。
  const isTeacherView = !!(window.isAdminUser && window.isAdminUser(window._currentUser));
  /* v818：老師編輯存檔後，正在開著的單元直接換成新內容，不用跳出去再進來。
     單字卡自己會原地換（進度留著）；其他題型從頭開始這一份。學生端不換——不可以做到一半題目被抽走。 */
  useQME(() => {
    if (!isTeacherView || !selectedItem) return;
    const now = (items || []).find(it => it && it.id === selectedItem.id);
    if (!now || now === selectedItem || JSON.stringify(now) === JSON.stringify(selectedItem)) return;
    setSelectedItem(now);
    if (now.type !== 'flashcard' || selectedItem.type !== 'flashcard') setPlayerKey(k => k + 1);
  }, [items, isTeacherView]);
  const libAdminView = isLibView && isTeacherView;
  const [openGroups, setOpenGroups] = useQM({});
  /* v545（Alan：「如果有題目類型有分 1234 之類的就再分組，不然全部展開也太長」）
     v542 之後一組可能有 4 份測驗、5 份字義選擇、4 篇短文……29 個單元攤開要捲很久。
     → 同一種題型的「（1/4）（2/4）…」收成一個小組，點一下才展開。 */
  const [openSubs, setOpenSubs] = useQM({});
  /* 選了另一個練習（例如從「下一個」跳過去）：之前**明確收合**的記錄清掉，
     讓新選的那份所在的小組自動打開。⚠ 只在「選的練習換了」才清——
     停在同一個練習時，使用者自己按的收合要算數。 */
  const selIdForSubs = selectedItem ? selectedItem.id : null;
  useQME(() => {
    setOpenSubs(x => {
      const keep = {};
      Object.keys(x).forEach(k => { if (x[k] === true) keep[k] = true; });
      return Object.keys(keep).length === Object.keys(x).length ? x : keep;
    });
  }, [selIdForSubs]);
  const [libMeta, setLibMeta] = useQM(null);
  const [stuFilter, setStuFilter] = useQM('all'); // 'all' | 'none' | email
  // v350: 直接在單元列指派學生（不必透過「暑假發派」頁，也不必設成作業）
  const [assignItem, setAssignItem] = useQM(null);   // 正在指派的單元
  const [assignRoster, setAssignRoster] = useQM([]); // 全班名單（老師才訂閱）
  const [assignBusy, setAssignBusy] = useQM(false);
  // v367: 群組參考資料（影片／課文檔案／說明）
  const [resView, setResView] = useQM(null);   // 學生看的
  const [resEdit, setResEdit] = useQM(null);   // 老師編輯的

  // v339: 多位老師共用題庫——側欄可切「我的單元／全部」。
  // 非擁有者的老師預設只看自己的（不會被別人的題庫洗版），需要沿用時再切「全部」。
  const myEmail = String((window._currentUser && window._currentUser.email) || '').toLowerCase();
  const isOwnerTeacher = !!(window.isOwnerUser && window.isOwnerUser(window._currentUser));
  const ownerOf = (it) => String(it.owner || '').toLowerCase();   // 舊資料沒 owner ＝ 擁有者的
  const hasOthersItems = useQMM(
    () => isTeacherView && sidebarItems.some(it => ownerOf(it) !== myEmail),
    [sidebarItems, myEmail, isTeacherView]
  );
  const [ownerFilter, setOwnerFilter] = useQM(isOwnerTeacher ? 'all' : 'mine'); // 'all' | 'mine'
  useQME(() => {
    if (!libAdminView || !window.subscribeSummerMeta) return;   // 學生不訂閱＝不會拿到全班發派名單
    return window.subscribeSummerMeta(setLibMeta, () => {});
  }, [libAdminView]);
  // 指派用的全班名單（同樣只有老師訂閱）
  useQME(() => {
    if (!libAdminView || !window.subscribeRoster) return;
    return window.subscribeRoster(setAssignRoster, () => {});
  }, [libAdminView]);

  // 勾/取消勾一位學生 → 直接改暑假發派清單（單元就會出現在他的篩選底下）
  const toggleAssign = async (item, stu) => {
    if (!libSfx || !item) return;
    const email = String(stu.email || '').toLowerCase();
    setAssignBusy(true);
    try {
      const plan = ((libMeta || {}).students || {})[email] || {};
      const weeks = { ...(plan.weeks || {}) };
      const cur = new Set(weeks[libSfx] || []);
      if (cur.has(item.id)) cur.delete(item.id); else cur.add(item.id);
      weeks[libSfx] = Array.from(cur);
      await window.saveSummerStudent(email, { ...plan, name: plan.name || stu.name || '', weeks });
    } catch (e) { /* 失敗就維持原狀，畫面會跟著 meta 訂閱回復 */ }
    setAssignBusy(false);
  };
  const libSfx = isLibView ? String(weekId).split('-').pop() : null;
  const assignedOf = useQMM(() => {
    // itemId → Set(emails)（只看當前週）
    const m = new Map();
    if (!libAdminView || !libMeta) return m;
    Object.entries(libMeta.students || {}).forEach(([email, plan]) => {
      (((plan || {}).weeks || {})[libSfx] || []).forEach(id => {
        if (!m.has(id)) m.set(id, new Set());
        m.get(id).add(email);
      });
    });
    return m;
  }, [libAdminView, libMeta, libSfx, weekId]);
  const viewItems = useQMM(() => {
    // ① 先套「我的單元／全部」（只在老師端；學生永遠看全部＝老師派給他的）
    let base = sidebarItems;
    if (isTeacherView && ownerFilter === 'mine' && myEmail && !zoneOn) {
      base = base.filter(it => ownerOf(it) === myEmail);
    }
    // ② 再套暑假發派濾鏡
    if (!libAdminView || stuFilter === 'all') return base;
    if (stuFilter === 'none') return base.filter(it => !assignedOf.has(it.id));
    return base.filter(it => assignedOf.has(it.id) && assignedOf.get(it.id).has(stuFilter));
  }, [sidebarItems, libAdminView, stuFilter, assignedOf, isTeacherView, ownerFilter, myEmail, zoneOn]);
  const grouped = useQMM(() => (groupsView ? qmGroupByArticle(viewItems) : null), [groupsView, viewItems]);
  /* v477（Alan：「吉祥物可以再智能化一點，跟你的舉動互動」）：
     「再 1 個就整組完成」這件事只有這裡知道（要同時有這一組的單元與進度）。
     把「最接近完成的那一組還差幾個」寫給吉祥物——牠才講得出
     「只剩 1 個就整組完成了，會多拿星星喔！」這種真的跟你有關的話。
     ⚠ 只算學生端（編輯模式下老師不需要被鼓勵）。 */
  useQME(() => {
    if (editMode) return;
    try {
      let best = 0;
      (grouped || []).forEach(g => {
        const its = (g && g.items) || [];
        if (its.length < 3) return;                       // 跟整組獎金同一條線
        const left = its.filter(it => !(qmProg[`${weekId}_${it.id}`] || {}).done).length;
        if (left > 0 && (best === 0 || left < best)) best = left;
      });
      window.__mxCtx = Object.assign({}, window.__mxCtx, { groupLeft: best });
    } catch (e) {}
    return () => { try { window.__mxCtx = Object.assign({}, window.__mxCtx, { groupLeft: 0 }); } catch (e) {} };
  }, [grouped, qmProg, weekId, editMode]);
  /* v364: 分段閱讀可以綁「單字」分類的單字卡，而且可以設成「必須先練完學習模式」。
     這裡算出「擋住現在這篇文章的那份單字卡」——null＝沒擋（沒綁、沒設必須、或已經練完）。 */
  const fcGate = useQMM(() => {
    const it = selectedItem;
    if (!it || isTeacherView) return null;                       // 老師不擋
    if (it.type !== 'guided-reading' || !it.linkedFcRequired || !it.linkedFlashcardId) return null;
    const pool = (weekAllItems && weekAllItems.length) ? weekAllItems : (items || []);
    const fc = pool.find(x => x.id === it.linkedFlashcardId && x.type === 'flashcard' && (x.cards || []).length > 0);
    if (!fc) return null;                                        // 綁的卡被刪了就不要卡住學生
    const p = qmProg[`${weekId}_${fc.id}`];
    return (p && p.modes && p.modes.learn) ? null : fc;          // 學習模式跑完就放行
  }, [selectedItem && selectedItem.id, qmProg, weekAllItems, items, weekId, isTeacherView]);

  /* v428：✏️ 出文法的練習都帶 requires（互動教學的 id）——學生沒學完就先鎖著。
     null＝沒擋（老師、沒設、教學被刪了、或已經學完）。 */
  const lessonOf = (it) => {
    if (!it || isTeacherView || !it.requires) return null;
    const pool = (weekAllItems && weekAllItems.length) ? weekAllItems : (items || []);
    const ls = pool.find(x => x.id === it.requires && x.type === 'lesson');
    if (!ls) return null;
    const p = qmProg[`${weekId}_${ls.id}`];
    return (p && p.done) ? null : ls;
  };
  const lessonGate = useQMM(() => lessonOf(selectedItem), [selectedItem && selectedItem.id, qmProg, weekAllItems, items, weekId, isTeacherView]);


  /* ── v360: 排序（群組內互換單元／整組上下移）──────────────
     一律以「完整清單的 id 排列」送回去，即使畫面正在依學生篩選，也不會弄丟沒列到的單元。 */
  const fullIds = () => (sidebarItems || []).map(it => it.id);
  const swapItems = (idA, idB) => {
    if (!onReorderItems || !idA || !idB) return;
    const ids = fullIds();
    const i = ids.indexOf(idA), j = ids.indexOf(idB);
    if (i < 0 || j < 0) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    onReorderItems(ids);
  };
  // 把 blockIds 整塊搬到 anchorId 的前面／後面
  const moveBlock = (blockIds, anchorId, placeAfter) => {
    if (!onReorderItems || !blockIds.length || !anchorId) return;
    const block = new Set(blockIds);
    const rest = fullIds().filter(id => !block.has(id));
    let at = rest.indexOf(anchorId);
    if (at < 0) return;
    if (placeAfter) at += 1;
    onReorderItems([...rest.slice(0, at), ...blockIds, ...rest.slice(at)]);
  };
  const entryIds = (g) => (g.items ? g.items.map(x => x.id) : [g.single.id]);
  const moveGroup = (gi, dir) => {
    if (!grouped) return;
    const target = grouped[gi + dir];
    if (!target) return;
    const tIds = entryIds(target);
    moveBlock(entryIds(grouped[gi]), dir < 0 ? tIds[0] : tIds[tIds.length - 1], dir > 0);
  };

  // v360: 新增單元存檔後，自動打開「指派給哪些學生」——一次可以勾多位
  useQME(() => {
    if (!openAssignFor || !libAdminView) return;
    const it = (sidebarItems || []).find(x => x.id === openAssignFor);
    if (!it) return;
    setAssignItem(it);
    if (onAssignOpened) onAssignOpened();
  }, [openAssignFor, sidebarItems.length, libAdminView]);
  /* 🔴 v505（Alan：「每次點開每個 item 都是被點開的狀態，不要這樣，預設縮起來，
       不然如果今天有很多題目那不就太滿了？之前被打開一旦跳出去一樣回到縮回去狀態」）
     本來 openGroups 是**只進不出**的：從作業點進某一課 → 那一組自動展開，
     退回清單時沒有人關掉它；再點下一課 → 又展開一組。
     一個下午做下來整個側欄就全開了，正是他看到的畫面。
     改兩件事：
       ① 手風琴——同一時間只有一組是開的（展開新的就關掉舊的）
       ② 換分類／換週次就全部收回去（＝他說的「跳出去就回到縮回去狀態」）
     ⚠ 自動展開「選中單元所在的組」要留著，否則從作業點進來會看不到自己在哪。 */
  useQME(() => { setOpenGroups({}); }, [cat && cat.id, weekId]);
  useQME(() => {
    if (!grouped || !selectedItem) return;
    // v510：自動選的那一次不展開——不然「預設收起來」永遠看不到效果
    if (autoPickRef.current) { autoPickRef.current = false; return; }
    const g = grouped.find(x => x.items && x.items.some(it => it.id === selectedItem.id));
    if (g && !openGroups[g.key]) setOpenGroups({ [g.key]: true });
  }, [selectedItem && selectedItem.id, grouped]);
  const filterStudents = useQMM(() => {
    if (!libAdminView || !libMeta) return [];
    return Object.entries(libMeta.students || {})
      .filter(([, plan]) => Object.values((plan || {}).weeks || {}).some(a => a && a.length))
      .map(([email, plan]) => {
        const m = String((plan || {}).name || '').match(/[A-Za-z]+/);
        return { email, name: m ? m[0] : email.split('@')[0] };
      });
  }, [libAdminView, libMeta]);
  /* v807：現在在哪一個單元——正在做的那一份所在的單元 ＞ 自己選的 ＞ 從大廳點進來的 ＞ 這一類只有一個 */
  const units = useQMM(() => (zoneOn ? qmUnits(quizItems, weekId, qmProg) : []), [zoneOn, quizItems, weekId, qmProg]);
  const unitWith = (id) => (id && units.find(u => u.items.some(it => it.id === id))) || null;
  const zone = !zoneOn ? null : (unitWith(selectedItem && selectedItem.id) || units.find(u => u.key === zoneKey)
    || (zoneKey === '' ? null : unitWith(openUnitOf)) || (units.length === 1 ? units[0] : null));
  useQME(() => { if (zone && selectedItem && zoneKey !== zone.key) setZoneKey(zone.key); }, [selectedItem && selectedItem.id, zone && zone.key]);
  const fromPicker = zoneOn && !openUnitOf && !initialItemId && units.length > 1;
  const zoneBack = () => {
    if (selectedItem) { setSelectedItem(null); setPhase('intro'); return; }
    if (fromPicker && zone) { setZoneKey(''); return; }
    onBack();
  };
  const quizSwapKey = selectedItem ? `${selectedItem.id}-${phase}-${playerKey}` : 'empty';

  // v265: intro 的續做資訊（各題型用自己的題數驗證），與「重新開始」＝清紀錄直接進場
  const resumeFor = (countFn) => selectedItem
    ? ((getResume(`${weekId}_${selectedItem.id}`, countFn(selectedItem)) || {}).deckPos || null)
    : null;
  const restartFresh = () => {
    if (selectedItem) clearResume(`${weekId}_${selectedItem.id}`);
    setPlayerKey(k => k + 1);
    setPhase('quiz');
  };

  // v338: 同一組（同一篇文章／老師分的組）做完就接著下一個——小朋友不用回列表自己點。
  //       只挑「同組、排在後面、還沒完成」的第一個；整組做完就不再接續。
  const nextInGroup = useQMM(() => {
    if (editMode || !grouped || !selectedItem) return null;
    const g = grouped.find(x => x.items && x.items.some(it => it.id === selectedItem.id));
    if (!g || !g.items) return null;                       // 沒分組的單張卡不接續
    const idx = g.items.findIndex(it => it.id === selectedItem.id);
    if (idx < 0) return null;
    const nx = g.items.slice(idx + 1).find(it => {
      const p = qmProg[`${weekId}_${it.id}`];
      return !(p && p.done);
    });
    return nx ? { item: nx, groupName: g.name || '' } : null;
  }, [grouped, selectedItem && selectedItem.id, qmProg, weekId, editMode]);

  // v266: 完成頁導航——「回今天的任務」（作業項目）＋「下一個任務 →」（還有未完成作業時）
  const nextTaskTarget = (!editMode && getNextTask && selectedItem && homework && homework[selectedItem.id]) ? getNextTask(selectedItem.id) : null;
  // 同組接續優先（同一篇文章的練習一氣呵成），沒有才退回原本的「下一個作業」
  /* v807 獨立區：接「路線上的下一關」；這一關沒到 80 分也可以先往下，但不自動跳；整條走完回單元首頁 */
  const zoneNext = (() => {
    if (!zone || !selectedItem) return null;
    const ok = (it) => !!(qmProg[`${weekId}_${it.id}`] || {}).done;
    const i = zone.items.findIndex(it => it.id === selectedItem.id);
    const nx = zone.items.slice(i + 1).find(it => !ok(it)) || zone.items.slice(0, i).find(it => !ok(it)) || null;
    const passed = ok(selectedItem);
    if (!nx && !passed) return null;
    const go = () => { if (nx) selectItem(nx); else { setSelectedItem(null); setPhase('intro'); try { window.scrollTo(0, 0); } catch (e) {} } };
    const st = nx && zone.steps.find(x => x.items.indexOf(nx) >= 0), same = st && st.items.some(it => it.id === selectedItem.id);
    /* v809：整個單元做完 → 直接接路線上的下一個，不用回大廳自己找 */
    const gn = !nx && guideNext ? guideNext(selectedItem.id) : null;
    if (gn) { gn.go.label = gn.label; return gn.go; }
    go.label = !nx ? '🎉 全部完成！' : `${passed ? '下一關' : '先往下做'}：${qmStepLabel(st, zone.rawName)}${same ? '（下一份）' : ''} →`;
    go.auto = !!nx && passed;
    return go;
  })();
  const onNextTask = zone ? zoneNext : nextInGroup
    ? () => selectItem(nextInGroup.item)
    : ((nextTaskTarget && onOpenTask) ? () => onOpenTask(nextTaskTarget.cat, nextTaskTarget.itemId) : null);
  // 把「按鈕文字」與「要不要自動接續」掛在 function 上——所有題型都已經在傳 onNextTask，
  // 這樣不必再改十幾個呼叫點。只有同組接續才自動（一般的下一個作業維持手動）。
  if (!zone && onNextTask && nextInGroup) {
    onNextTask.label = `接著做：${qmShortLabel(nextInGroup.item, nextInGroup.groupName)} →`;
    onNextTask.auto = true;
  }
  const backToUnit = () => { setSelectedItem(null); setPhase('intro'); };
  backToUnit.label = '回單元';
  const onBackToTasksShared = zone ? (selectedItem ? backToUnit : null)
    : !editMode && homework && selectedItem && homework[selectedItem.id] ? onBack : null;

  /* v760：互動教學沒有「開始畫面」可以退回去（其他題型的 ✕ 是退回開始畫面）——
     本來 ✕ 和學完的「開始練習 →」按了都沒反應。 */
  const leaveLesson = () => { setSelectedItem(null); setPhase('intro'); setSidebarHidden(false); };
  // 學完「開始練習」＝打開被它鎖著的那個練習（優先挑還沒做完的）
  const lessonPractice = (() => {
    if (editMode || !selectedItem || selectedItem.type !== 'lesson') return null;
    const mine = (sidebarItems || []).filter(it => it.requires === selectedItem.id);
    const target = mine.find(it => !(qmProg[`${weekId}_${it.id}`] || {}).done) || mine[0];
    if (!target) return null;
    const go = () => selectItem(target);
    go.label = '開始練習 →';
    return go;
  })();

  // v272: 選中單元後，側欄自動捲到那張卡（從任務點進來時卡可能在列表下方）
  useQME(() => {
    if (!selectedItem) return;
    const el = document.querySelector('.qm-unit-row.active');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }, [selectedItem && selectedItem.id]);

  // v266: 同分類跳下一題——initialItemId 變了就切換單元（跨分類靠 remount 的 mount effect）
  useQME(() => {
    if (!initialItemId) return;
    const wanted = sidebarItems.find(it => it.id === initialItemId);
    if (wanted && (!selectedItem || selectedItem.id !== wanted.id)) selectItem(wanted);
  }, [initialItemId]);

  return (
    /* v765：編輯模式一定要看得到單元列表。iPad 橫式預設收合，而「展開」鈕編輯模式不顯示
       → 老師打開分類只看到「Select a unit to start」，單元改不了也刪不掉。 */
    <div className={`qm-cat-view qm-cat-enter${reviewRun && !editMode ? ' qm-rv-on' : ''}${hasSelection ? ' has-selection' : ''}${sidebarHidden && !editMode && !zoneOn ? ' sidebar-hidden' : ''}${zoneOn ? ' qm-zone' : ''}`}>

      {/* v298: 側欄收合時浮出「展開單元列表」鈕；v301: 改 fixed 跟著捲動、更醒目
          v306+: 手機直向選了單元後也浮出此鈕，點擊回到單元列表（清空 selectedItem） */}
      {!editMode && !zoneOn && (sidebarHidden || (isMobileView && hasSelection)) && (
        <button
          className="qm-sidebar-reopen"
          onClick={() => { if (sidebarHidden) { toggleSidebar(); } else { setSelectedItem(null); } }}
          title="展開單元列表" aria-label="展開單元列表"
        >
          <window.Icon name="list" size={15}/> 單元列表
        </button>
      )}

      {/* v807：獨立區沒有側欄，只有一條「你在哪裡、怎麼回去」 */}
      {zoneOn && (
        <div className="uz-bar">
          <button type="button" className="uz-back" onClick={zoneBack}>← {selectedItem && zone ? '回單元' : (fromPicker && zone ? '選別的單元' : backLabel || '回大廳')}</button>
          {selectedItem && zone && (() => {
            const i = zone.steps.findIndex(x => x.items.some(it => it.id === selectedItem.id)), st = zone.steps[i];
            const k = st ? st.items.findIndex(it => it.id === selectedItem.id) : 0;
            return (<>
              <span className="uz-where"><b>第 {i + 1} 關 · {st ? qmStepLabel(st, zone.rawName) : ''}{st && st.items.length > 1 ? `（第 ${k + 1} 次，共 ${st.items.length} 次）` : ''}</b><em>{zone.name}</em></span>
              <span className="uz-dots" aria-label={`第 ${i + 1} 關，共 ${zone.steps.length} 關`}>{zone.steps.map((x, j) => <i key={j} className={j === i ? 'on' : x.done ? 'ok' : ''}/>)}</span>
            </>);
          })()}
        </div>
      )}
      {/* ── Left sidebar ── */}
      {!zoneOn && <div className="qm-sidebar">
        <div className="qm-sidebar-top">
          <button className="qm-sidebar-back" onClick={reviewRun && !editMode ? reviewRun.onMap : onBack}>
            <window.Icon name="arrow-left" size={14}/> {reviewRun && !editMode ? '回複習地圖' : '返回大廳'}
          </button>
          {!editMode && (
            <button className="qm-sidebar-collapse" onClick={toggleSidebar} title="收合單元列表（專心作答）" aria-label="收合單元列表">
              <window.Icon name="arrow-left" size={14}/><span className="qm-collapse-lab">收合</span>
            </button>
          )}
        </div>

        {reviewRun && !editMode && (
          <div className="qm-rv">
            <div className="qm-rv-tag">🗺️ {reviewRun.title}</div>
            <div className="qm-rv-name"><span>第 {reviewRun.no} 關 / 共 {reviewRun.count} 關</span><b>{reviewRun.name}</b></div>
            <ul className="qm-rv-list">
              {reviewRun.items.map(it => (
                <li key={it.w + it.c + it.i}>
                  <button className={'qm-rv-item' + (it.done ? ' done' : '') + (it.i === reviewRun.currentId ? ' cur' : '')} disabled={!it.exists} onClick={() => reviewRun.onOpen(it)}>
                    <span className="qm-rv-chk" aria-hidden="true">{it.done ? '✓' : ''}</span>
                    <span className="qm-rv-t">{it.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="qm-rv-hint">這一關的練習都做完，就能回地圖前往下一關</div>
          </div>
        )}
        <div className="qm-sidebar-cat">
          <CatIcon catId={cat.id} className="qm-sidebar-cat-icon"/>
          <div>
            <div className="qm-sidebar-cat-name">{cat.titleZh || cat.title}</div>
            {cat.titleZh && <div className="qm-sidebar-cat-zh">{cat.title}</div>}
          </div>
        </div>

        {!editMode && quizItems.length > 0 && (() => {
          const doneN = quizItems.filter(it => { const p = qmProg[`${weekId}_${it.id}`]; return p && p.done; }).length; // v311(#21): 達 80 才算完成
          const pct = Math.round(doneN / quizItems.length * 100);
          return (
            <div className="qm-sidebar-prog" aria-label={`本分類完成 ${doneN} / ${quizItems.length}`}>
              <div className="qm-sidebar-prog-bar"><i style={{ width: pct + '%' }}/></div>
              <span className="qm-sidebar-prog-lbl">{doneN === quizItems.length ? '✓ 全部完成' : `完成 ${doneN} / ${quizItems.length}`}</span>
            </div>
          );
        })()}

        <div className="qm-unit-list">
          {/* v339: 多位老師共用題庫——先選「我的／全部」，列表才不會被別人的單元洗版 */}
          {isTeacherView && hasOthersItems && (
            <div className="qm-ownerfilter" aria-label="依建立者篩選">
              <button className={ownerFilter === 'mine' ? 'on' : ''} onClick={() => setOwnerFilter('mine')}>我的單元</button>
              <button className={ownerFilter === 'all' ? 'on' : ''} onClick={() => setOwnerFilter('all')}>全部（共用題庫）</button>
            </div>
          )}
          {libAdminView && filterStudents.length > 0 && (
            <div className="qm-stufilter" aria-label="依學生篩選">
              <button className={stuFilter === 'all' ? 'on' : ''} onClick={() => setStuFilter('all')}>全部</button>
              <button className={stuFilter === 'none' ? 'on' : ''} onClick={() => setStuFilter('none')}>未發派</button>
              {filterStudents.map(f => (
                <button key={f.email} className={stuFilter === f.email ? 'on' : ''} onClick={() => setStuFilter(stuFilter === f.email ? 'all' : f.email)}>{f.name}</button>
              ))}
            </div>
          )}
          {/* v351: 篩選在某位學生底下時，出的新題目直接指派給他——不必存完再去勾 👤 */}
          {editMode && onAutoLinkFlashcards && (viewItems || []).some(it => it.type === 'guided-reading') && (
            <button className="qm-autolink-btn" onClick={onAutoLinkFlashcards}
              title="依單元名稱（Unit 21、Unit 22…）把文章跟同名的單字卡自動綁在一起">
              ⚡ 自動配對單字卡（依 Unit 名稱）
            </button>
          )}
          {editMode && (() => {
            const forStu = (libAdminView && stuFilter !== 'all' && stuFilter !== 'none')
              ? (filterStudents.find(f => f.email === stuFilter) || { email: stuFilter, name: String(stuFilter).split('@')[0] })
              : null;
            return (
              <button
                className={`qm-unit-add-btn${forStu ? ' for-student' : ''}`}
                onClick={() => onAddItem(cat.id, forStu ? forStu.email : null,
                  Array.from(new Set((viewItems || []).map(it => String(it.group || '').trim()).filter(Boolean))))}
                title={forStu ? `新題目會直接指派給 ${forStu.name}` : '新增一個單元'}
              >
                <window.Icon name="plus" size={14}/> {forStu ? `出新題目給 ${forStu.name}` : '出新題目 · Add item'}
              </button>
            );
          })()}
          {viewItems.length === 0 && (
            <div className="qm-unit-empty">
              {editMode
                ? 'No items yet. Click "+ Add item" above!'
                : 'No quiz items yet.\nAsk your teacher to add some!'}
            </div>
          )}
          {(() => {
            const renderUnitRow = (item, groupName, gctx) => {
            const progKey  = `${weekId}_${item.id}`;
            const prog     = qmProg[progKey];
            const totalQ   = getItemQuestions(item).length;
            const scorePct = (prog && prog.score != null) ? Math.round(prog.score / prog.total * 100) : null; // 單字卡完成無分數 → 不顯示 %
            const isDone   = !!(prog && prog.done); // v311(#21): 達 80 才算完成（未達 80 仍顯示上次分數，但不打勾）
            const isActive = selectedItem?.id === item.id;
            const lockLs   = !editMode ? lessonOf(item) : null;   // v428：教學還沒學完 → 🔒
            const isWriting      = item.type === 'writing-practice';
            const isTypeAnswer   = item.type === 'type-answer';
            const isSpelling     = item.type === 'spelling'; // v254
            const isShortAnswer  = item.type === 'short-answer';
            const isGuided       = item.type === 'guided-reading'; // v276
            const isSyllableDiv  = item.type === 'syllable-div';
            const isWordSort     = item.type === 'word-sort';
            const isSentOrder    = item.type === 'sentence-order';
  const isExam         = item.type === 'exam';          // v515 📄 模擬考卷   // v462 ①
            const isEssay        = item.type === 'essay';
            const isStoryMtn     = item.type === 'story-mountain';
            const isCloze        = item.type === 'cloze';
            const isCircle       = item.type === 'circle-answer';
            const isFlashcard    = item.type === 'flashcard';
            const isUpload       = item.type === 'upload'; // v263
            const isDefMatch     = item.type === 'def-match'; // v366
            const isLesson       = item.type === 'lesson';       // v386: v383 漏掉這一行 → 教學卡顯示 0 題、整列變灰點不進去
            const isReadSkill    = item.type === 'reading-skill'; // v386
            const hasQuiz  = totalQ > 0 || isWriting || isTypeAnswer || isSpelling || isShortAnswer || (isGuided && (grSegs(item).length > 0 || grTotalQ(item) > 0)) || isSyllableDiv || isWordSort || isSentOrder || isExam || isEssay || isStoryMtn || isCloze || isCircle || isUpload || isDefMatch || isLesson || isReadSkill || item.type === 'scale-line' || (isFlashcard && (item.cards || []).length > 0);
            const hw       = (homework || {})[item.id]; // { dueDate }
            const isMainMission = !editMode && (
              explicitMainIds.has(item.id) ||
              homeworkMainIds.has(item.id) ||
              item.id === fallbackMainId
            );
            const dueLabel = hw?.dueDate
              ? (qmDueText(hw.dueDate) === '已結束' ? '已結束' : `📌 ${qmDueText(hw.dueDate)}`)   // v266
              : null;

            // v390: 學生端整列改成 <button>，鍵盤才進得去（老師端維持 div——裡面有巢狀按鈕）
            const RowTag = editMode ? 'div' : 'button';

            return (
              <RowTag
                key={item.id}
                className={`qm-unit-row${isActive ? ' active' : ''}${isDone ? ' done' : ''}${!hasQuiz && !editMode ? ' disabled' : ''}${lockLs ? ' gnl-locked' : ''}`}
                onClick={() => (hasQuiz || editMode) && selectItem(item)}
                {...(editMode ? {} : { type: 'button', disabled: !hasQuiz })}
              >
                <div className="qm-unit-row-info">
                  <div className="qm-unit-row-title">
                    {/* v272: 同組之下用短名（聽寫/填空 2…）——跟任務清單一致，四張同名卡不再分不出誰是誰 */}
                    {!editMode && groupName ? qmShortLabel(item, groupName) : item.title}
                    {lockLs && <span className="gnl-lock-badge">🔒 先學一下</span>}
                    {dueLabel && !editMode && <span className={`qm-hw-badge${isDone ? ' done' : ''}${dueLabel === '已結束' ? ' ended' : ''}`}>{isDone ? '✓ 作業完成' : dueLabel}</span>}
                  </div>
                  <div className="qm-unit-row-meta">
                    {editMode ? (
                      <>
                        <span className="qm-type-badge">{item.type}{(() => { const n = totalQ || getQuizItemTotal(item); return n > 0 ? ` · ${n}q` : ''; })()}</span>
                        {/* v259: 空項目學生頁會被濾掉——老師端要看得到警告，不然像消失了 */}
                        {getQuizItems([item]).length === 0 && (
                          <span className="qm-empty-badge" title="這個單元還沒有題目，學生頁不會顯示。點鉛筆進去新增題目。">⚠ 沒有題目 · 學生看不到</span>
                        )}
                      </>
                    ) : (
                      <>
                        {isFlashcard ? `🃏 ${(item.cards||[]).length} 張單字卡` : isUpload ? '📎 拍照上傳作業' : isGuided ? (grTotalQ(item) ? `📖 ${grSegs(item).length} 段 · ${grTotalQ(item)} 題` : `📖 ${grSegs(item).length} 段 · 純閱讀`) : isStoryMtn ? '🏔 故事山寫作' : isEssay ? '✍ 意見寫作' : isWriting ? `✍ ${getWritingPracticePrompts(item, items || []).length} 個題目` : isTypeAnswer ? (item.variant === 'translate' ? `🔤 ${(item.pairs||[]).length} 題中翻英` : item.variant === 'fill' ? `✏️ ${(item.pairs||[]).length} 題填空` : item.variant === 'rewrite' ? `✍️ ${(item.pairs||[]).length} 題改寫` : item.variant === 'word' ? `🖊 ${(item.pairs||[]).length} 題改成正確的` : item.variant === 'transform' ? `🔄 ${(item.pairs||[]).length} 題句型轉換` : `⌨ ${(item.pairs||[]).length} 個單字`) : isSpelling ? `🔊 ${(item.spellWords||[]).length} 個聽寫` : isShortAnswer ? `📖 ${(item.saQuestions||[]).length} 題` : isSyllableDiv ? `✂️ ${(item.sdWords||[]).length} 個單字` : isWordSort ? `🗂 ${(item.sortWords||[]).length} 個單字` : isExam ? `📄 ${(window.examTotals ? window.examTotals(item).total : 0)} 分 · ${(item.sections||[]).length} 大題` : isSentOrder ? `🧩 ${(item.orderQuestions||[]).length} 句排順序` : isCloze ? `📝 ${((item.passage||'').match(/\[[^\]]+\]/g)||[]).length} 格` : isCircle ? `⭕ ${(item.circleQuestions||[]).length} 題` : isDefMatch ? `🔗 ${getQuizItemTotal(item)} 組配對` : isLesson ? (Array.isArray(item.steps) && item.steps.length ? `📘 互動教學 · ${item.steps.length} 步` : `📘 先教再練 · ${(item.check||[]).length} 題小試身手`) : isReadSkill ? `🔍 ${rsBlocks(item).length} 種技巧 · ${rsChipTotal(item)} 張卡` : item.type === 'scale-line' ? `📏 ${slWords(item).length} 個詞放刻度` : `${totalQ} 題`}
                        {scorePct !== null && !isWriting && <span className="qm-unit-score-badge">{scorePct}%</span>}
                        {scorePct !== null && !isWriting && <StarMastery pct={scorePct}/>}
                      </>
                    )}
                  </div>
                </div>
                <div style={{display:'flex',gap:'4px',alignItems:'center',flexShrink:0,position:'relative'}}>
                  {editMode ? (
                    <>
                      {/* v360: 在群組底下時，▲▼＝跟「同一組的上下那個單元」互換
                          （例：單字卡 ↔ 填空）；沒分組才用原本的整份清單上下移 */}
                      <div className="qm-unit-move-btns">
                        <button
                          className="qm-unit-move-btn"
                          onClick={(e) => { e.stopPropagation();
                            if (gctx) swapItems(item.id, gctx.list[gctx.idx - 1].id);
                            else if (onMoveItem) onMoveItem(item.id, -1); }}
                          title={gctx ? '跟上面那個單元交換' : 'Move up'}
                          disabled={gctx ? gctx.idx === 0 : sidebarItems.indexOf(item) === 0}
                        >▲</button>
                        <button
                          className="qm-unit-move-btn"
                          onClick={(e) => { e.stopPropagation();
                            if (gctx) swapItems(item.id, gctx.list[gctx.idx + 1].id);
                            else if (onMoveItem) onMoveItem(item.id, 1); }}
                          title={gctx ? '跟下面那個單元交換' : 'Move down'}
                          disabled={gctx ? gctx.idx === gctx.list.length - 1 : sidebarItems.indexOf(item) === sidebarItems.length - 1}
                        >▼</button>
                      </div>
                      <button
                        className={`qm-unit-hw-btn${hw ? ' active' : ''}`}
                        onClick={(e) => { e.stopPropagation(); setDueEditFor(dueEditFor === item.id ? null : item.id); }}
                        title={hw ? `作業: ${hw.dueDate}` : '設為作業'}
                      >📌</button>
                      {dueEditFor === item.id && (
                        <div className="qm-due-popover" onClick={(e) => e.stopPropagation()}>
                          <div className="qm-due-popover-label">作業截止日</div>
                          <input
                            type="date"
                            className="qm-due-input"
                            ref={dueInputRef}
                            defaultValue={hw?.dueDate || getTodayInputValue(7)}
                            min={getTodayInputValue(0)}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <div className="qm-due-actions">
                            <button
                              className="qm-due-save"
                              onClick={(e) => {
                                e.stopPropagation();
                                const v = dueInputRef.current ? dueInputRef.current.value : '';
                                if (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v + 'T00:00:00'))) {
                                  onSetHomework(item.id, { dueDate: v });
                                  setDueEditFor(null);
                                }
                              }}
                            >儲存</button>
                            <button className="qm-due-cancel" onClick={(e) => { e.stopPropagation(); setDueEditFor(null); }}>取消</button>
                            {hw && (
                              <button className="qm-due-remove" onClick={(e) => { e.stopPropagation(); onSetHomework(item.id, null); setDueEditFor(null); }}>取消作業</button>
                            )}
                          </div>
                        </div>
                      )}
                      {/* v350: 直接在單元列指派給學生——不必先去「暑假發派」那頁，
                          也不必設成作業，單元就會出現在該學生的篩選底下 */}
                      {libAdminView && (
                        <button
                          className="qm-unit-assign-btn"
                          onClick={(e) => { e.stopPropagation(); setAssignItem(item); }}
                          title="指派給哪些學生"
                        >👤{(assignedOf.get(item.id) || new Set()).size > 0 && (
                          <b>{(assignedOf.get(item.id) || new Set()).size}</b>
                        )}</button>
                      )}
                      {/* v591：把這個單元的幾題搬（或複製）到別的單元——同樣題型才給搬 */}
                      {onMoveQuestions && window.qmoveInfo && window.qmoveInfo(item) && (
                        <button
                          className="qm-unit-copy-btn"
                          onClick={(e) => { e.stopPropagation(); onMoveQuestions(item); }}
                          title="把幾題搬到別的單元"
                        >↔</button>
                      )}
                      {onCopyToWeeks && (weekChoices || []).length > 0 && (
                        <button
                          className="qm-unit-copy-btn"
                          onClick={(e) => { e.stopPropagation(); setCopyItem(item); }}
                          title="沿用到其他週"
                        ><window.Icon name="copy" size={12}/></button>
                      )}
                      {/* v572（Alan：「不是整組而是個別的也要可以換 item」）：單一單元換類別 */}
                      {onMoveGroupCat && (allCategories || []).filter(c => c.id !== cat.id).length > 0 && (
                        <button
                          className="qm-unit-copy-btn"
                          onClick={(e) => { e.stopPropagation(); setMoveCatFor(moveCatFor === 'item:' + item.id ? null : 'item:' + item.id); }}
                          title="把這個單元搬到別的類別"
                        >🔀</button>
                      )}
                      {moveCatFor === 'item:' + item.id && (
                        <div className="qm-due-popover" onClick={(e) => e.stopPropagation()}>
                          <div className="qm-due-popover-label">搬到哪一類？</div>
                          {(allCategories || []).filter(c => c.id !== cat.id).map(c => (
                            <button key={c.id} className="qm-grp-ghost"
                              onClick={() => {
                                if (!confirm(`把「${item.title}」從「${cat.titleZh || cat.title}」搬到「${c.titleZh || c.title}」？\n\n（內容、做過的紀錄、作業日期都不會變）`)) return;
                                setMoveCatFor(null);
                                onMoveGroupCat(cat.id, String(item.group || '').trim(), [item.id], c.id);
                              }}>
                              {c.titleZh || c.title}
                            </button>
                          ))}
                          <button className="qm-due-cancel" onClick={() => setMoveCatFor(null)}>取消</button>
                        </div>
                      )}
                      <button
                        className="qm-unit-edit-btn"
                        onClick={(e) => { e.stopPropagation(); onEditItem(item); }}
                        title="Edit item"
                      ><window.Icon name="edit" size={12}/></button>
                      <button
                        className="qm-unit-del-btn"
                        onClick={(e) => { e.stopPropagation(); if(confirm(`Delete "${item.title}"?`)) onDeleteItem(item.id); }}
                        title="Delete item"
                      ><window.Icon name="trash" size={12}/></button>
                    </>
                  ) : (
                    <span className={`qm-unit-row-status${isDone ? ' done' : ''}`}>
                      {isDone ? '✓' : hasQuiz ? '›' : ''}
                    </span>
                  )}
                </div>
              </RowTag>
            );
          };
            if (!grouped) return viewItems.map(it => renderUnitRow(it));
            return grouped.map((g, gi) => g.items ? (
              <div className={`qm-ugroup${openGroups[g.key] ? ' open' : ''}`} key={g.key || gi}>
                <div className="qm-ugroup-headrow">
                  <button
                    className="qm-ugroup-head"
                    onClick={() => setOpenGroups(o => (o[g.key] ? {} : { [g.key]: true }))}
                    aria-expanded={!!openGroups[g.key]}
                  >
                    <span className="qm-ugroup-chev">{openGroups[g.key] ? '▾' : '▸'}</span>
                    <span className="qm-ugroup-name">{g.name}</span>
                    <span className="qm-ugroup-count">{g.items.length}</span>
                  </button>
                  {/* v367: 這個群組的參考資料（文章影片／課文檔案） */}
                  {editMode && onSaveGroupRes && (
                    <button className="qm-ugroup-res" title="這個群組的參考資料（影片／課文）"
                      onClick={(e) => { e.stopPropagation(); setResEdit(g.name); }}>
                      📎{(groupRes || {})[`${cat.id}::${g.name}`] ? <i/> : null}
                    </button>
                  )}
                  {/* v454：整組一起改（截止日／沿用到其他週／再出一次題目） */}
                  {editMode && (
                    <button className={'qm-ugroup-more' + (grpMenu === g.key ? ' on' : '')}
                      title="整組一起改：截止日、沿用到其他週、這組再出題"
                      onClick={(e) => { e.stopPropagation(); setGrpMenu(k => (k === g.key ? null : g.key)); setGrpDue(''); }}>
                      ⋯ 整組
                    </button>
                  )}
                  {/* v360: 整組上下移（例：Unit 17 移到 Unit 18 上面） */}
                  {editMode && onReorderItems && (
                    <div className="qm-ugroup-move">
                      <button className="qm-unit-move-btn" title="整組往上移"
                        onClick={(e) => { e.stopPropagation(); moveGroup(gi, -1); }}
                        disabled={gi === 0}>▲</button>
                      <button className="qm-unit-move-btn" title="整組往下移"
                        onClick={(e) => { e.stopPropagation(); moveGroup(gi, 1); }}
                        disabled={gi === grouped.length - 1}>▼</button>
                    </div>
                  )}
                </div>
                {editMode && grpMenu === g.key && (
                  <div className="qm-grp-menu" onClick={(e) => e.stopPropagation()}>
                    <div className="qm-grp-menu-row">
                      <span className="qm-grp-menu-lab">📌 這一組 {g.items.length} 個單元的截止日</span>
                      <input type="date" className="qm-grp-date" value={grpDue} onChange={(e) => setGrpDue(e.target.value)}/>
                      <button className="qm-grp-go" disabled={!grpDue}
                        onClick={() => { onSetHomeworkMany(g.items.map(it => it.id), { dueDate: grpDue }); setGrpMenu(null); }}>
                        整組設為作業
                      </button>
                      <button className="qm-grp-ghost"
                        onClick={() => { onSetHomeworkMany(g.items.map(it => it.id), null); setGrpMenu(null); }}>
                        整組取消作業
                      </button>
                    </div>
                    <div className="qm-grp-menu-row">
                      {/* v544（Alan：「群組缺少一個功能 就是改名字」）
                          合併六組之後組名是六個名字串在一起，連標題都是那一長串。
                          ⚠ 排在最前面——這是整組操作裡唯一「改完馬上看得到、而且改錯再改回來就好」的。 */}
                      {onRenameGroup && (
                        <button className="qm-grp-ghost"
                          onClick={() => {
                            const b = prompt(`這一組（${g.items.length} 個單元）要改叫什麼？`, g.name);
                            if (b == null) return;
                            if (!String(b).trim()) { alert('名字不能是空的。'); return; }
                            setGrpMenu(null); onRenameGroup(g.name, String(b).trim());
                          }}
                          title="改這一組的名字——底下每個單元的標題也會跟著改">
                          ✏️ 改名字…
                        </button>
                      )}
                      {/* v570（Alan：「把原本外師的單字轉移到中師的底下」）：整組換一個類別。
                          單元的內容、進度、作業日期都不動，只是從這一類搬到另一類。 */}
                      {onMoveGroupCat && (allCategories || []).filter(c => c.id !== cat.id).length > 0 && (
                        <button className="qm-grp-ghost"
                          onClick={() => setMoveCatFor(moveCatFor === g.key ? null : g.key)}
                          title="把這一組整個搬到別的類別（例如外師單字 → 中師單字）；做過的紀錄、作業日期都會跟著">
                          🔀 移到其他類別…
                        </button>
                      )}
                      {onCopyGroupToWeeks && (weekChoices || []).length > 0 && (
                        <button className="qm-grp-ghost"
                          onClick={() => { setCopyItem({ __group: true, name: g.name, items: g.items }); setGrpMenu(null); }}>
                          📄 整組沿用到其他週…
                        </button>
                      )}
                      {moveCatFor === g.key && (
                        <div className="qm-grp-movecat">
                          <span>搬到哪一類？</span>
                          {(allCategories || []).filter(c => c.id !== cat.id).map(c => (
                            <button key={c.id} className="qm-grp-ghost"
                              onClick={() => {
                                if (!confirm(`把「${g.name}」整組 ${g.items.length} 個單元，從「${cat.titleZh || cat.title}」搬到「${c.titleZh || c.title}」？\n\n（內容、做過的紀錄、作業日期都不會變）`)) return;
                                setMoveCatFor(null); setGrpMenu(null);
                                onMoveGroupCat(cat.id, g.name, g.items.map(it => it.id), c.id);
                              }}>
                              {c.titleZh || c.title}
                            </button>
                          ))}
                        </div>
                      )}
                      {onRegenGroup && (
                        <button className="qm-grp-ghost"
                          onClick={() => { setGrpMenu(null); onRegenGroup(cat.id, g.name, g.items); }}
                          title="用同一份設定再出一份新題目，直接加進這一組（不會變成另一組）">
                          ✨ 這組再出題
                        </button>
                      )}
                      {/* v466（Alan：「單字那一課只會在那一週出現，我想每隔一週就讓他們複習；
                          單字卡不用再換，但 fill in the blank 或故事型的題目就可以換」）：
                          同一批單字、重出一份不一樣的題目，排到之後的某一週。 */}
                      {/* v469：文法也可以排複習（看這一組有沒有互動教學） */}
                      {onReviewGroup && ((window.reviewWordsOf && window.reviewWordsOf(g.items).length >= 2)
                        || (window.reviewGrammarOf && window.reviewGrammarOf(g.items))) && (
                        <button className="qm-grp-ghost"
                          onClick={() => { setGrpMenu(null); onReviewGroup(cat.id, g.name, g.items); }}
                          title="用同一批單字／同一個文法重點重出一份不一樣的題目，排到之後的某一週當複習">
                          🔁 排一份複習到別週…
                        </button>
                      )}
                      {/* v474（Alan：「整組無法直接刪掉」）：整組刪掉。
                          ⚠ 刪掉是收不回來的，所以要問清楚「刪哪一組、幾個單元」，
                            而且刻意排在最後面、用紅色，不會跟上面那些手滑按錯。 */}
                      {onDeleteGroup && (
                        <button className="qm-grp-ghost danger"
                          onClick={() => {
                            if (!confirm(`刪掉「${g.name}」整組 ${g.items.length} 個單元？\n\n學生做過的紀錄會留著，但這些單元會從這一週消失，而且救不回來。`)) return;
                            setGrpMenu(null); onDeleteGroup(g.name, g.items);
                          }}
                          title="把這一組所有單元從這一週刪掉">
                          🗑 整組刪掉
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {openGroups[g.key] && (groupRes || {})[`${cat.id}::${g.name}`] ? (
                  <button className="qm-gres-card" onClick={() => setResView(g.name)}>
                    <span className="qm-gres-ic">{(groupRes[`${cat.id}::${g.name}`].yt) ? '📺' : '📄'}</span>
                    <span className="qm-gres-tx">
                      <b>參考資料</b>
                      <span>{[groupRes[`${cat.id}::${g.name}`].yt ? '影片' : null,
                              groupRes[`${cat.id}::${g.name}`].fileUrl ? '課文檔案' : null,
                              groupRes[`${cat.id}::${g.name}`].note ? '老師的話' : null].filter(Boolean).join(' · ') || '點開來看'}</span>
                    </span>
                    <span className="qm-gres-go">→</span>
                  </button>
                ) : null}
                {openGroups[g.key] ? (() => {
                  const rows = editMode ? g.items : [...g.items].sort((a, b) => qmItemRank(a) - qmItemRank(b));
                  /* ⚠ 編輯模式維持**攤平**：老師要在這裡上下移、刪單一個單元，
                     多一層收合只會擋路（而且他本來就是來處理個別單元的）。 */
                  if (editMode) return rows.map((it, ii, arr) => renderUnitRow(it, g.name, { list: arr, idx: ii }));
                  return qmSubGroups(rows, g.name).map((sub, si) => {
                    if (!sub.base || sub.items.length < 2) return sub.items.map(it => renderUnitRow(it, g.name, null));
                    const sk = `${g.key}::${sub.base}`;
                    /* 正在做的那一份在裡面就自動打開——不要讓他點進去之後找不到自己在哪 */
                    const hasSel = sub.items.some(it => selectedItem && selectedItem.id === it.id);
                    /* 🔴 v546（Alan：「按下其中一個練習就無法收合了」）
                       本來寫 `openSubs[sk] || hasSel`：使用者按收合寫進去的 false，
                       被後面的「正在做的那份在裡面就強制打開」蓋掉——所以一點進練習就再也收不起來。
                       ⭐ 使用者**明確按過**的永遠贏；沒按過（undefined）才看 hasSel。 */
                    const open = openSubs[sk] !== undefined ? openSubs[sk] : hasSel;
                    const done = sub.items.filter(it => (qmProg[`${weekId}_${it.id}`] || {}).done).length;
                    /* 整組同一個截止日才顯示一次；不同就讓每一份自己顯示 */
                    const dues = [...new Set(sub.items.map(it => ((homework || {})[it.id] || {}).dueDate).filter(Boolean))];
                    return (
                      <div className={'qm-sub' + (open ? ' open' : '')} key={'sub' + si}>
                        <button className="qm-sub-head" onClick={() => setOpenSubs(x => ({ ...x, [sk]: !open }))}>
                          <span className="qm-sub-chev">{open ? '▾' : '▸'}</span>
                          <span className="qm-sub-name">{sub.base}</span>
                          <span className="qm-sub-n">{sub.items.length} 份</span>
                          {dues.length === 1 && <span className="qm-sub-due">📌 {qmDueText(dues[0])}</span>}
                          <span className={'qm-sub-done' + (done === sub.items.length ? ' all' : '')}>
                            {done === sub.items.length ? '✓ 做完了' : `${done}/${sub.items.length}`}
                          </span>
                        </button>
                        {open && <div className="qm-sub-rows">
                          {sub.items.map(it => renderUnitRow(it, g.name, null))}
                        </div>}
                      </div>
                    );
                  });
                })() : null}
              </div>
            ) : renderUnitRow(g.single));
          })()}
        </div>
      </div>}

      {/* ── Right: intro / flashcards / quiz / placeholder ── */}
      <div className="qm-quiz-area">
        {/* v389: 專心模式——只有「真的在做某一個練習」時才出現（不是在看清單） */}
        {selectedItem && !editMode && <window.FocusBtn/>}
        {/* v272: 題型章——學生點「聽寫」進來，第一眼就看到「🔊 聽寫」確認沒點錯 */}
        {selectedItem && !editMode && phase === 'intro' && QM_TYPE_ZH[selectedItem.type] && (
          <div className="qm-type-chip">{QM_TYPE_ICO[selectedItem.type] || ''} {QM_TYPE_ZH[selectedItem.type]}</div>
        )}
        <div key={quizSwapKey} className="qm-quiz-swap">
        {(selectedItem && lessonGate) ? (
          <div className="qm-intro gnl-gate">
            <div className="qm-intro-icon">🔒</div>
            <div className="qm-intro-title">{selectedItem.title}</div>
            <div className="gnl-gate-msg">先完成「<b>{lessonGate.title}</b>」，學會了才能開始練習喔！</div>
            <div className="qm-intro-btns">
              <button className="qm-btn primary" onClick={() => selectItem(lessonGate)}>📘 去學一下 →</button>
            </div>
          </div>
        ) : !selectedItem && zone ? (
          <UnitHub guideNext={guideNext} cat={cat} unit={zone} weekId={weekId} grade={String(weekId || '').split('-')[0]} isTeacher={isTeacherView} qmProg={qmProg} homework={homework} lessonLocked={(it) => !!lessonOf(it)}
            res={(groupRes || {})[`${cat.id}::${zone.rawName}`] || null} onRes={() => setResView(zone.rawName)} onPick={(it) => selectItem(it)}/>
        ) : !selectedItem && zoneOn && units.length ? (
          <UnitPicker cat={cat} units={units} onPick={(u) => { setZoneKey(u.key); try { window.scrollTo(0, 0); } catch (e) {} }}/>
        ) : !selectedItem ? (
          <div className="qm-placeholder">
            <div className="qm-placeholder-icon">👈</div>
            <div className="qm-placeholder-msg">Select a unit to start</div>
            <div className="qm-placeholder-sub">選擇一個單元開始練習</div>
          </div>
        ) : selectedItem && editMode && getItemQuestions(selectedItem).length === 0 && !(selectedItem.type === 'flashcard' && (selectedItem.cards || []).length) ? (
          <div className="qm-placeholder">
            <div className="qm-placeholder-icon">📝</div>
            <div className="qm-placeholder-msg">{selectedItem.title}</div>
            <div className="qm-placeholder-sub">Type: {selectedItem.type} · No quiz questions yet</div>
            <button className="qm-btn secondary" style={{marginTop:'16px'}} onClick={() => onEditItem(selectedItem)}>
              ✎ Edit this item
            </button>
          </div>
        ) : selectedItem?.type === 'flashcard' && phase === 'intro' ? (
          <FlashcardStandaloneIntro
            item={selectedItem}
            cat={cat}
            done={(() => { const p = qmProg[`${weekId}_${selectedItem.id}`]; return !!(p && p.done); })()}
            onStart={() => setPhase('quiz')}
          />
        ) : selectedItem?.type === 'flashcard' ? (
          <FlashcardStandalone
            key={quizSwapKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            /* v459（Alan：「有學生反應補交作業不會顯示已完成並且消掉」）：
               單字卡本來只從 localStorage 讀「學習／測驗做過沒」，
               所以換一台裝置（學校 iPad ↔ 家裡）就全部歸零、「完成練習」一直鎖著
               ——學生做完了卻永遠按不下去，看起來就是「作業不會消掉」。
               qmProg 是已經把雲端併進來的那一份，改用它才跨裝置。 */
            cloudModes={((qmProg || {})[`${weekId}_${selectedItem.id}`] || {}).modes || null}
            isHomework={!editMode && !zone && !!((homework || {})[selectedItem.id])}
            onEdit={isTeacherView && onEditItem ? () => onEditItem(selectedItem) : null}
            onDone={(goTasks) => {
              setProgVersion(v => v + 1);
              if (zone) {   // v807：單字卡沒有成績頁 → 直接接下一關
                const i = zone.items.findIndex(it => it.id === selectedItem.id);
                const nx = zone.items.slice(i + 1).find(it => !(qmProg[`${weekId}_${it.id}`] || {}).done);
                if (nx) selectItem(nx); else backToUnit();
                return;
              }
              if (goTasks) onBack(); else setPhase('intro');
            }}
          />
        ) : selectedItem?.type === 'spelling' && phase === 'quiz' ? (
          <SpellingPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'spelling' && phase === 'intro' ? (
          <SpellingIntro
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            onStart={() => setPhase('quiz')}
            /* v442（Alan）：聽寫不給「繼續上一次」——跳出去查答案再回來就沒意義了 */
            resumeAt={null}
            onRestart={null}
          />
        ) : selectedItem?.type === 'upload' ? (
          /* v263: 上傳作業——單一畫面（說明＋拍照上傳＋已交/批改狀態），不分 intro/quiz */
          <UploadHomeworkPlayer
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={onBack}
          />
        ) : selectedItem?.type === 'type-answer' && phase === 'quiz' ? (
          <TypeAnswerPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'type-answer' && phase === 'intro' ? (
          <TypeAnswerIntro
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            onStart={() => setPhase('quiz')}
            resumeAt={resumeFor(it => (it.pairs || []).length)}
            onRestart={restartFresh}
          />
        ) : selectedItem?.type === 'writing-practice' && phase === 'quiz' ? (
          <WritingPracticePlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            item={selectedItem}
            catItems={items || []}
            linkPool={weekAllItems || items || []}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'writing-practice' && phase === 'intro' ? (
          <WritingPracticeIntro
            item={selectedItem}
            catItems={items || []}
            linkPool={weekAllItems || items || []}
            onStart={() => setPhase('quiz')}
          />
        ) : selectedItem?.type === 'short-answer' && phase === 'quiz' ? (
          <ShortAnswerPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'short-answer' && phase === 'intro' ? (
          <ShortAnswerIntro
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            onStart={() => setPhase('quiz')}
          />
        ) : selectedItem?.type === 'syllable-div' && phase === 'quiz' ? (
          <SyllableDivPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'syllable-div' && phase === 'intro' ? (
          <SyllableDivIntro
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            onStart={() => setPhase('quiz')}
            resumeAt={resumeFor(it => (it.sdWords || []).length)}
            onRestart={restartFresh}
          />
        ) : selectedItem?.type === 'lesson' ? (
          /* v383: 教學卡沒有 intro／quiz 兩段——本身就是一步一步走的畫面 */
          <LessonPlayer
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={leaveLesson}
            onBackToTasks={onBackToTasksShared}
            onNextTask={nextInGroup ? onNextTask : (lessonPractice || onNextTask)}
          />
        ) : selectedItem?.type === 'reading-skill' && phase === 'quiz' ? (
          <ReadingSkillPlayer onBackToTasks={onBackToTasksShared} onNextTask={onNextTask} key={playerKey}
            item={selectedItem} progressKey={`${weekId}_${selectedItem.id}`} onBack={() => setPhase('intro')} />
        ) : selectedItem?.type === 'reading-skill' && phase === 'intro' ? (
          <ReadingSkillIntro item={selectedItem} prog={qmProg[`${weekId}_${selectedItem.id}`]} onStart={() => setPhase('quiz')} />
        ) : selectedItem?.type === 'scale-line' && phase === 'quiz' ? (
          <ScaleLinePlayer onBackToTasks={onBackToTasksShared} onNextTask={onNextTask} key={playerKey}
            item={selectedItem} progressKey={`${weekId}_${selectedItem.id}`} onBack={() => setPhase('intro')} />
        ) : selectedItem?.type === 'scale-line' && phase === 'intro' ? (
          <ScaleLineIntro item={selectedItem} prog={qmProg[`${weekId}_${selectedItem.id}`]} onStart={() => setPhase('quiz')} />
        ) : selectedItem?.type === 'def-match' && phase === 'quiz' ? (
          <DefMatchPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'def-match' && phase === 'intro' ? (
          <DefMatchIntro
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            onStart={() => setPhase('quiz')}
          />
        ) : selectedItem?.type === 'exam' ? (
          /* 📄 v515：考卷沒有 intro —— 真的考試不會先給你一頁「準備好了嗎」。
             開場的心情／目標那兩題就長在卷子最上面，跟學校的一模一樣。 */
          <ExamPlayer
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setSelectedItem(null)}
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
          />
        ) : selectedItem?.type === 'sentence-order' && phase === 'quiz' ? (
          <SentenceOrderPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'sentence-order' && phase === 'intro' ? (
          <SentenceOrderIntro
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            onStart={() => setPhase('quiz')}
          />
        ) : selectedItem?.type === 'word-sort' && phase === 'quiz' ? (
          <WordSortPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'word-sort' && phase === 'intro' ? (
          <WordSortIntro
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            onStart={() => setPhase('quiz')}
          />
        ) : selectedItem?.type === 'story-mountain' && phase === 'quiz' ? (
          <StoryMountainPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'story-mountain' && phase === 'intro' ? (
          <StoryMountainIntro
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            onStart={() => setPhase('quiz')}
          />
        ) : selectedItem?.type === 'essay' && phase === 'quiz' ? (
          <EssayPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'cloze' && phase === 'quiz' ? (
          <ClozePlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'cloze' && phase === 'intro' ? (
          <ClozeIntro item={selectedItem} prog={qmProg[`${weekId}_${selectedItem.id}`]} onStart={() => setPhase('quiz')} />
        ) : selectedItem?.type === 'circle-answer' && phase === 'quiz' ? (
          <CircleAnswerPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'circle-answer' && phase === 'intro' ? (
          <CircleAnswerIntro item={selectedItem} prog={qmProg[`${weekId}_${selectedItem.id}`]} onStart={() => setPhase('quiz')} />
        ) : selectedItem?.type === 'guided-reading' && phase === 'quiz' ? (
          <GuidedReadingPlayer
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
            key={playerKey}
            item={selectedItem}
            progressKey={`${weekId}_${selectedItem.id}`}
            onBack={() => setPhase('intro')}
          />
        ) : selectedItem?.type === 'guided-reading' && phase === 'intro' ? (
          <GuidedReadingIntro
            item={selectedItem}
            onStart={() => setPhase('quiz')}
            resumeAt={resumeFor(it => grTotalQ(it))}
            onRestart={restartFresh}
            catItems={items || []}
            linkPool={weekAllItems || items || []}
            blockedBy={fcGate}
            onFlashcards={(fi) => { setFlashItem(fi); setPhase('flashcards'); }}
          />
        ) : selectedItem?.type === 'essay' && phase === 'intro' ? (
          <EssayIntro
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            onStart={() => setPhase('quiz')}
          />
        ) : phase === 'intro' ? (
          <QuizIntroScreen
            item={selectedItem}
            prog={qmProg[`${weekId}_${selectedItem.id}`]}
            cat={cat}
            questions={getItemQuestions(selectedItem)}
            catItems={items || []}
            linkPool={weekAllItems || items || []}
            onFlashcards={(fi) => { setFlashItem(fi); setPhase('flashcards'); }}
            onStartQuiz={() => setPhase('quiz')}
            resumeAt={(getResume(`${weekId}_${selectedItem.id}`, getItemQuestions(selectedItem).length) || {}).deckPos || null}
            onRestart={restartFresh}
          />
        ) : phase === 'flashcards' && flashItem ? (
          <div className="qm-fc-player-wrap">
            <div className="qm-fc-player-bar">
              <span className="qm-fc-player-title">{flashItem.title}</span>
              <button className="qm-fc-start-btn" onClick={() => setPhase('quiz')}
                disabled={!!fcGate && flashItem && fcGate.id === flashItem.id}
                title={fcGate ? '完成「📖 學習」模式後就會解鎖' : undefined}>
                {(!!fcGate && flashItem && fcGate.id === flashItem.id)
                  ? '🔒 完成「學習」模式後解鎖'
                  : (selectedItem?.type === 'guided-reading' ? '開始閱讀 →' : '開始測驗 →')}
              </button>
            </div>
            <window.FlashcardPlayer
              item={flashItem}
              onComplete={() => setPhase('quiz')}
              onModeDone={(m) => markFlashcardModeLocal(`${weekId}_${flashItem.id}`, m)}
            />
          </div>
        ) : (
          <QuizModePlayer
            key={playerKey}
            cat={cat}
            item={selectedItem}
            questions={getItemQuestions(selectedItem)}
            progressKey={`${weekId}_${selectedItem.id}`}
            weekId={weekId}
            allQuizItems={weekQuizItems || quizItems}
            onBack={() => setPhase('intro')}
            onQuizDone={() => setProgVersion(v => v + 1)}
            onBackToTasks={onBackToTasksShared}
            onNextTask={onNextTask}
          />
        )}
        </div>
      </div>

      {/* v350: 指派給哪些學生——直接勾，不必設成作業，單元就會歸到他的篩選底下 */}
      {resView && (groupRes || {})[`${cat.id}::${resView}`] && (
        <GroupResViewer name={resView} res={groupRes[`${cat.id}::${resView}`]} onClose={() => setResView(null)}/>
      )}
      {resEdit && (
        <GroupResEditor
          name={resEdit}
          res={(groupRes || {})[`${cat.id}::${resEdit}`] || {}}
          weekId={weekId}
          onSave={(patch) => onSaveGroupRes && onSaveGroupRes(resEdit, patch)}
          onClose={() => setResEdit(null)}
        />
      )}
      {assignItem && ReactDOM.createPortal(
        <div className="qm-copy-overlay" onClick={() => setAssignItem(null)}>
          <div className="qm-copy-modal" onClick={e => e.stopPropagation()}>
            <div className="qm-copy-head">
              <div className="qm-copy-title">指派給哪些學生</div>
              <button className="qm-copy-x" onClick={() => setAssignItem(null)} aria-label="關閉">
                <window.Icon name="close" size={16}/>
              </button>
            </div>
            <div className="qm-copy-sub">
              勾選後，「{assignItem.title}」就會出現在那位學生的清單與篩選底下。
              <b>不用設成作業也可以</b>——要當作業再另外設截止日。
            </div>
            <div className="qm-copy-list">
              {assignRoster.filter(s => s.active !== false).length === 0 ? (
                <div className="qm-unit-empty">名單是空的——先到後台「學生名單」新增。</div>
              ) : assignRoster.filter(s => s.active !== false).map(s => {
                const email = String(s.email || '').toLowerCase();
                const on = (assignedOf.get(assignItem.id) || new Set()).has(email);
                return (
                  <button key={email} type="button" disabled={assignBusy}
                    className={'qm-copy-wk' + (on ? ' on' : '')}
                    onClick={() => toggleAssign(assignItem, s)}>
                    <span className="qm-copy-wk-check">{on ? '✓' : ''}</span>
                    <span className="qm-copy-wk-info">
                      <span className="qm-copy-wk-label">{s.name || email}</span>
                      {s.grade ? <span className="qm-copy-wk-sub">{String(s.grade).toUpperCase()}</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="qm-copy-actions">
              <button className="qm-copy-go" onClick={() => setAssignItem(null)}>完成</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* v294: 沿用題目到其他週（v835 抽成 CopyWeeksDialog，老師的整週編輯頁也用同一個） */}
      {copyItem && <CopyWeeksDialog copyItem={copyItem} due0={grpDue} weekChoices={weekChoices}
        onCopyToWeeks={onCopyToWeeks} onCopyGroupToWeeks={onCopyGroupToWeeks} onClose={() => { setCopyItem(null); setGrpDue(''); }}/>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   單字卡獨立練習（v233）——flashcard 自己就是一份功課：
   intro → FlashcardPlayer（卡片/配對/拼字自由玩）→「完成練習」寫進度。
   完全不動題庫資料，只寫學生自己的完成紀錄。
══════════════════════════════════════════════════════ */
function FlashcardStandaloneIntro({ item, cat, done, onStart }) {
  const n = (item.cards || []).length;
  return (
    <div className="qm-intro">
      {cat ? <CatIcon catId={cat.id} className="qm-intro-caticon"/> : <div className="qm-intro-icon">🃏</div>}
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{n} 張單字卡</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>🃏</span><span>翻卡片記單字，也可以玩配對、拼字小遊戲</span></div>
        <div className="qm-intro-rule-row"><span>✓</span><span>練熟之後，按上方的「完成練習」就完成了</span></div>
      </div>
      {done && <div className="qm-intro-fcdone">✓ 已經完成過——再練一次，單字更熟！</div>}
      <div className="qm-intro-btns">
        <button className="qm-btn primary qm-intro-start" onClick={onStart}>開始練習 →</button>
      </div>
    </div>
  );
}

function FlashcardStandalone({ item, progressKey, isHomework, onDone, cloudModes, onEdit }) {
  /* v372(#2): 要「學習」和「測驗」兩個模式都跑完，才能按「完成練習」（也才拿得到星星）。
     已經做過的從進度讀回來，換裝置或重新進來不用重做。
     v459：以前只讀 localStorage，所以「換裝置不用重做」其實從來沒有成立過——
     換一台就整個歸零、按鈕鎖死。cloudModes 是合併過雲端的那一份，兩邊聯集才對。 */
  const [modes, setModes] = useQM(() => {
    let local = {};
    try { local = ((loadQMProg()[progressKey] || {}).modes) || {}; } catch (e) {}
    return { ...local, ...(cloudModes || {}) };
  });
  /* v459：雲端那一筆可能比這個畫面晚到（訂閱是非同步的）。晚到也要算數，
     不然學生會看著「還要完成：學習、測驗」但其實昨天在別台已經做過了。
     只加不減——這個畫面裡剛做完的不可以被舊的雲端資料蓋回去。 */
  useQME(() => {
    if (!cloudModes) return;
    setModes(m => {
      const next = { ...m, ...cloudModes };
      return Object.keys(next).length === Object.keys(m).length ? m : next;
    });
  }, [cloudModes]);
  // v373: 測驗＝真正的 test 模式（v372 一度誤指到填空）；舊的 fill 紀錄仍然算數，不讓昨天做過的白做
  const needLearn = !modes.learn, needTest = !(modes.test || modes.fill);
  const ready = !needLearn && !needTest;
  const finish = () => {
    if (!ready) return;
    const n = (item.cards || []).length || 1;
    saveQuizModeCompletion(progressKey, item, { doneCount: n, score: null, total: n });
    fireCelebration(null);   // v375(#7)
    onDone(isHomework);
  };
  return (
    <div className="qm-fc-player-wrap">
      <div className="qm-fc-player-bar">
        <span className="qm-fc-player-title">{item.title}</span>
        {onEdit && <button type="button" className="qm-fc-edit" onClick={onEdit} title="只有老師看得到。存檔後這裡會直接更新">✎ 編輯</button>}
        {!ready && (
          <span className="qm-fc-need">
            還要完成：{[needLearn ? '📖 學習' : null, needTest ? '📝 測驗' : null].filter(Boolean).join('、')}
          </span>
        )}
        <button className="qm-fc-start-btn" onClick={finish} disabled={!ready}
          title={ready ? undefined : '學習和測驗兩個模式都跑完才能完成'}>
          {ready ? `✓ 完成練習${isHomework ? ' · 回本週作業' : ''}` : '🔒 完成練習'}
        </button>
      </div>
      <window.FlashcardPlayer item={item}
        onModeDone={(m) => { markFlashcardModeLocal(progressKey, m); setModes(o => ({ ...o, [m]: true })); }}/>
    </div>
  );
}

/* v306+: 完成過的 intro 顯示「✓ 已完成 · 上次 N 分」；v311(#21/#8): 做過但未達 80 顯示「上次 N 分 · 再拚到 80 分就完成」 */
function QmIntroDoneHint({ prog }) {
  if (!prog) return null;
  const pct = (prog.score != null && prog.total) ? Math.round(prog.score / prog.total * 100) : null;
  if (prog.done) {
    return <div className="qm-intro-done-hint">✓ 已完成{pct != null ? ` · 上次 ${pct} 分` : ''}</div>;
  }
  if (pct != null) {
    return <div className="qm-intro-done-hint tried">上次 {pct} 分 · 再拚到 80 分就完成 ⭐</div>;
  }
  return null;
}

/* ══════════════════════════════════════════════════════
   PRE-QUIZ INTRO SCREEN
══════════════════════════════════════════════════════ */
function QuizIntroScreen({ item, cat, questions, catItems, onFlashcards, onStartQuiz, resumeAt, onRestart, prog }) {
  // If this quiz/fillblank has a linked flashcard, show only that one.
  // Otherwise show all available flashcard items.
  const linkedFcItem = item.linkedFlashcardId
    ? (catItems || []).find(it => it.id === item.linkedFlashcardId && it.type === 'flashcard')
    : null;
  const fcItems = linkedFcItem
    ? [linkedFcItem]
    : (catItems || []).filter(it => it.type === 'flashcard' && (it.cards || []).length > 0);

  return (
    <div className="qm-intro">
      {cat ? (
        <CatIcon catId={cat.id} className="qm-intro-caticon"/>
      ) : (
        <div className="qm-intro-icon">
          {item.type === 'vocab-quiz' ? '📚' : item.type === 'fillblank' ? '✏️' : '📝'}
        </div>
      )}
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{questions.length} 題</div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        {fcItems.length > 0 && (
          <div className="qm-intro-fc-group">
            {/* v274: 小朋友看不到低調的複習入口——改成醒目的金色卡片 */}
            {fcItems.map(fc => (
              <button key={fc.id} className="qm-fcb" onClick={() => onFlashcards(fc)}>
                <span className="qm-fcb-ico" aria-hidden="true">🃏</span>
                <span className="qm-fcb-text">
                  <b>先複習單字卡</b>
                  <span>{fc.title} · {(fc.cards || []).length} 張</span>
                </span>
                <span className="qm-fcb-arrow" aria-hidden="true">→</span>
              </button>
            ))}
          </div>
        )}
        <button className="qm-btn primary qm-intro-start" onClick={onStartQuiz}>
          {resumeAt ? `▶ 繼續上一次 · 從第 ${resumeAt + 1} 題 →` : '開始測驗 →'}
        </button>
        {/* v265: 有續做紀錄時，也可以選擇重新開始 */}
        {resumeAt && onRestart ? (
          <button className="qm-btn secondary qm-intro-restart" onClick={onRestart}>↻ 重新開始</button>
        ) : null}
        {resumeAt ? <div className="qm-intro-resume">上次做到一半，進度已幫你保留 ✓</div> : null}
      </div>
    </div>
  );
}

// Render **bold** markdown inline
function renderMd(text) {
  if (!text || !text.includes('**')) return text;
  return text.split(/(\*\*.*?\*\*)/).map((part, i) =>
    part.startsWith('**') && part.endsWith('**')
      ? <strong key={i}>{part.slice(2, -2)}</strong>
      : part
  );
}

/* ── Shared section-based feedback renderer ────────────── */
function SectionFeedback({ text, config }) {
  // config: array of { key, label, icon, style }
  // style: 'score' | 'green' | 'blue' | 'purple' | 'orange' | 'comment' | 'default'
  const sections = parseEssaySections(text);
  const scoreText = sections['Score'] || sections['Overall Score'] || '';
  const starCount = countStars(scoreText);
  const scoreDesc = scoreText.replace(/[⭐★☆✩\s]+/g, c => /\s/.test(c) ? c : '').trim();

  return (
    <div className="sf-feedback">
      {/* Score card */}
      {scoreText && (
        <div className="sf-score-card">
          <div className="sf-stars">
            {[1,2,3,4,5].map(i => (
              <span key={i} className={`sf-star ${i <= starCount ? 'filled' : 'empty'}`}>
                {i <= starCount ? '⭐' : '☆'}
              </span>
            ))}
          </div>
          {scoreDesc && <div className="sf-score-desc">{scoreDesc}</div>}
        </div>
      )}

      {/* Each configured section */}
      {config.map(({ key, label, icon, style }) => {
        const body = sections[key];
        if (!body) return null;
        return (
          <div key={key} className={`sf-section sf-${style || 'default'}`}>
            <div className="sf-sec-title">{icon} {label}</div>
            <div className="sf-sec-body">{body}</div>
          </div>
        );
      })}
    </div>
  );
}

/* Writing Practice feedback config */
const WF_CONFIG = [
  { key: 'Word Usage',         label: 'Word Usage',         icon: '📝', style: 'default' },
  { key: 'Grammar',            label: 'Grammar',            icon: '✏️', style: 'default' },
  { key: 'Teacher Comment',    label: 'Teacher Comment',    icon: '💬', style: 'comment' },
  { key: 'Corrected Sentence', label: 'Corrected Sentence', icon: '📋', style: 'blue'    },
  { key: 'Better Sentence',    label: 'Better Sentence',    icon: '🌟', style: 'purple'  },
];

/* Short Answer feedback config */
const SA_CONFIG = [
  { key: 'Answer Check',      label: 'Answer Check',      icon: '✅', style: 'default' },
  { key: 'Text Evidence',     label: 'Text Evidence',     icon: '📖', style: 'default' },
  { key: 'Needs Improvement', label: 'Needs Improvement', icon: '🔸', style: 'orange'  },
  { key: 'Teacher Comment',   label: 'Teacher Comment',   icon: '💬', style: 'comment' },
  { key: 'Corrected Answer',  label: 'Corrected Answer',  icon: '📋', style: 'blue'    },
  { key: 'Better Answer',     label: 'Better Answer',     icon: '🌟', style: 'purple'  },
];

/* ── Unified 3-card writing feedback (all writing types) ── */
/* v760：分數說明只拿掉星星和「(3/5)」。本來連數字、括號、換行一起刪掉——
   「只答對 1 個重點」變成「只答對 個重點」，中文和 English 兩行擠成一行。 */
function wfScoreDesc(text) {
  return String(text || '')
    .replace(/[⭐★☆✩]+/g, '')
    .replace(/[（(]\s*\d(?:\.\d)?\s*\/\s*5\s*[)）]/g, '')
    .replace(/^\s*\d(?:\.\d)?\s*\/\s*5/, '')
    .split('\n').map(l => l.trim()).filter(Boolean).join('\n')
    .replace(/^[-—:：]\s*/, '');
}
function WritingFeedback({ text }) {
  if (!text) return null;
  const secs = parseEssaySections(text);
  const scoreText = secs['Score'] || secs['Overall Score'];
  const hasGood    = secs['Good Job'];
  const hasImprove = secs['To Improve'];
  const hasBetter  = secs['Better Version'] || secs['Example Answer'] || secs['Better Answer'];
  const hasSections = scoreText || hasGood || hasImprove || hasBetter;

  if (!hasSections) {
    // Fallback: raw text
    return <div className="wf3-raw">{text}</div>;
  }
  const starCount = scoreText ? countStars(scoreText) : 0;
  const scoreDesc = scoreText ? wfScoreDesc(scoreText) : '';
  return (
    <div className="wf3-feedback">
      {scoreText && (
        <div className="wf3-card wf3-score">
          <div className="wf3-title">⭐ Score</div>
          <div className="wf3-stars" aria-label={`${starCount} out of 5 stars`}>
            {[1,2,3,4,5].map(i => (
              <span key={i} className={i <= starCount ? 'filled' : 'empty'}>
                {i <= starCount ? '⭐' : '☆'}
              </span>
            ))}
          </div>
          {scoreDesc && <div className="wf3-body">{scoreDesc}</div>}
        </div>
      )}
      {hasGood && (
        <div className="wf3-card wf3-green">
          <div className="wf3-title">✅ Good Job!</div>
          <div className="wf3-body">{hasGood}</div>
        </div>
      )}
      {hasImprove && (
        <div className="wf3-card wf3-orange">
          <div className="wf3-title">🔸 To Improve</div>
          <div className="wf3-body">{hasImprove}</div>
        </div>
      )}
      {hasBetter && (
        <div className="wf3-card wf3-blue">
          <div className="wf3-title">📝 Better Version</div>
          <div className="wf3-body">{hasBetter}</div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   TYPE-ANSWER INTRO
══════════════════════════════════════════════════════ */
/* ── v254: Spelling 聽寫——聽發音、打拼字 ── */
function SpellingIntro({ item, onStart, resumeAt, onRestart, prog }) {
  const count = (item.spellWords || []).filter(w => w && w.word).length;
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">🔊</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{count} 個單字</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>🔊</span><span>先聽發音（可以按喇叭重聽，不限次數）</span></div>
        <div className="qm-intro-rule-row"><span>⌨</span><span>把聽到的單字拼出來</span></div>
        <div className="qm-intro-rule-row"><span>✅</span><span>不分大小寫，拼對就算對</span></div>
      </div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>
          {resumeAt ? `▶ 繼續上一次 · 從第 ${resumeAt + 1} 題 →` : '開始聽寫 · Start →'}
        </button>
        {resumeAt && onRestart ? (
          <button className="qm-btn secondary qm-intro-restart" onClick={onRestart}>↻ 重新開始</button>
        ) : null}
        {resumeAt ? <div className="qm-intro-resume">上次做到一半，進度已幫你保留 ✓</div> : null}
      </div>
    </div>
  );
}

function SpellingPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const base = useQMM(() => (item.spellWords || []).filter(w => w && w.word), [item.id]);
  /* v265 的「續做」在 v442 被 Alan 關掉了（聽寫專屬）：
     「不要讓小朋友有機會跳出去去找答案再回來」——聽寫一離開就是從頭開始。
     ⚠ 這裡順手把舊的紀錄清掉，不然升版前存的還會被接回來。 */
  const rz = null;
  React.useEffect(() => { clearResume(progressKey); }, [item.id]);
  const words = useQMM(() => (rz ? rz.deck.map(i => base[i]) : shuffleArr(base.slice())), [item.id]);
  const [idx,    setIdx]    = useQM(rz ? rz.deckPos : 0);
  const [input,  setInput]  = useQM('');
  const [result, setResult] = useQM(null); // null | 'correct' | 'wrong'
  const [score,  setScore]  = useQM(rz ? (rz.score || 0) : 0);
  const [screen, setScreen] = useQM('play');
  const [redo,   setRedo]   = useQM(false); // v274: 答錯 → 看音節照著拼一次才過關
  const [redoTry, setRedoTry] = useQM(0);   // 訂正又拼錯的搖晃動畫 key
  const wrongsRef = React.useRef(rz && Array.isArray(rz.wrongs) ? rz.wrongs.slice() : []);
  const inputRef  = React.useRef(null);
  // v392: 本來是裸 setTimeout，答對後 650ms 內按返回，timer 照樣跑完 → 學生已回到單元列表，
  //       彩帶和 fanfare 卻在那裡放。改成可取消的 timer（unmount 自動清）。
  const { scheduleAuto, clearAuto } = useAutoNext();

  const total   = words.length;
  const current = words[idx];
  const pct     = Math.round(idx / total * 100);
  const showZh  = item.spellShowZh !== false;
  /* v737（iPad 模擬實測）：中文欄裡如果夾著例句（「最近 I have been very busy lately.」），
     提示就把答案寫出來了——顯示前把這個單字遮掉。 */
  const hintZh = (c) => {
    const z = String((c && c.zh) || ''), wd = String((c && c.word) || '').trim();
    return wd ? z.replace(new RegExp(wd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '＿＿＿') : z;
  };
  const isLast  = idx + 1 >= total;

  const speak = () => {
    if (current && window.speakText) (window.speakTTS || window.speakText)(current.word, { lang: 'en-US', rate: 0.82 });
  };
  React.useEffect(() => { speak(); }, [idx]); // 每題自動唸一次
  // v363: 先把整份的發音抓下來放快取——播放時就不必等網路，
  //       iOS 才不會因為「await 之後已離開使用者手勢」而擋掉播放（Elroy 回報聽寫沒聲音）
  React.useEffect(() => {
    if (window.prefetchTts) window.prefetchTts(words.map(w => w && w.word));
  }, [item.id]);
  // v363: 還是聽不到 → 改用裝置內建語音（iPhone/iPad 側邊靜音開關會讓 mp3 沒聲音，內建語音不受影響）
  const [ttsMode, setTtsModeS] = useQM(() => (window.getTtsMode ? window.getTtsMode() : 'auto'));
  const switchVoice = () => {
    const nx = ttsMode === 'browser' ? 'auto' : 'browser';
    if (window.setTtsMode) window.setTtsMode(nx);
    setTtsModeS(nx);
    setTimeout(speak, 60);
  };
  React.useEffect(() => {
    if (result === null && inputRef.current) inputRef.current.focus();
  }, [idx, result]);

  const check = () => {
    if (!input.trim()) return;
    const target = (current.word || '').trim().toLowerCase();
    // v274: 訂正模式——看著音節照拼一次（不影響分數，拼對才前進）
    if (redo) {
      if (input.trim().toLowerCase() === target) {
        if (window.playSound) window.playSound('correct');
        setRedo(false);
        next();
      } else {
        if (window.playSound) window.playSound('wrong');
        setRedoTry(k => k + 1);
        setInput('');
      }
      return;
    }
    const correct = input.trim().toLowerCase() === target;
    setResult(correct ? 'correct' : 'wrong');
    if (correct) {
      const nextScore = score + 1;
      setScore(nextScore);
      if (window.playSound) window.playSound('correct');
      /* v392: 統一節奏——聽寫沒有解說欄位，所以固定 1 秒；
         最後一題一律不自動跳，停在「✓ 答對了！」由學生自己按「查看成績 →」
         （原本 650ms 就閃到結果頁，等於「答對了」沒看到，彩帶還會跟答對音效撞在一起）。 */
      scheduleAuto(() => next(nextScore), QM_AUTO_MS_PLAIN);   // v821：最後一題也自動看成績
    } else {
      wrongsRef.current.push({ q: '🔊 聽寫' + (current.zh ? '：' + hintZh(current) : ''), answer: current.word });
      if (window.playSound) window.playSound('wrong');
      setRedo(true);
      setInput('');
    }
  };

  const next = (scoreOverride = null) => {
    clearAuto(); // v392: 手動前進也要清 timer，否則會連跳兩題
    const finalScoreBase = typeof scoreOverride === 'number' ? scoreOverride : score;
    if (idx + 1 >= total) {
      clearResume(progressKey); // v265: 做完 → 清掉續做紀錄
      saveQuizModeCompletion(progressKey, item, { doneCount: total, score: finalScoreBase, total, wrongQuestions: wrongsRef.current });
      fireCelebration(total ? Math.round(finalScoreBase / total * 100) : null);   // v375(#7)
      setScreen('done');
    } else {
      /* v442（Alan）：聽寫刻意**不存**續做進度——中途離開就是從頭開始，
         不然小朋友可以聽到不會的字就跳出去查，再回來接著拼。 */
      clearResume(progressKey);
      setIdx(i => i + 1);
      setInput('');
      setResult(null);
      setRedo(false); // v274
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter') {
      if (result === null || redo) check();
      else next(); // v392: next() 自己會清 timer（四個入口之一：鍵盤 Enter）
    }
  };

  if (screen === 'done') {
    const finalPct = Math.round(score / total * 100);
    const emoji = finalPct === 100 ? '🏆' : finalPct >= 80 ? '🎉' : finalPct >= 60 ? '👍' : '💪';
    return (
      <div className="qm-result">
        <div className="qm-result-emoji">{emoji}</div>
        <div className="qm-result-cat-title">{item.title}</div>
        <div className="qm-result-score">
          <span className="qm-result-num">{score}</span>
          <span className="qm-result-denom"> / {total}</span>
        </div>
        <div className="qm-result-pct">答對率 {finalPct}%</div>
        <div className="qm-result-btns">
          <button className="qm-btn secondary" onClick={() => { wrongsRef.current = []; setIdx(0); setInput(''); setResult(null); setScore(0); setScreen('play'); }}>再試一次</button>
          <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
        </div>
      </div>
    );
  }

  return (
    <div className="qm-player-shell">
      <div className="qm-player-head">
        {/* v392: 返回是四個「必須清 timer」的入口之一——否則人已回到單元列表，彩帶還在放 */}
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={() => { clearAuto(); onBack(); }}><window.Icon name="close" size={16}/></button>
        <div className="qm-player-bar-wrap">
          <div className="qm-player-bar">
            <div className="qm-player-fill" style={{width: pct + '%'}}/>
          </div>
        </div>
        <span className="qm-player-counter">{idx + 1} / {total}</span>
      </div>

      <div key={idx} className="qm-question-area qm-question-swap">
        <div className="qm-question-hint">SPELLING · 聽發音，拼出單字</div>
        <button type="button" className="sp-speak" onClick={speak} aria-label="再聽一次發音">
          <span className="sp-speak-ic">🔊</span>
          <span className="sp-speak-lbl">再聽一次</span>
        </button>
        {/* v363: 聽不到的出口——多半是 iPhone/iPad 側邊靜音開關，換成內建語音就會有聲音 */}
        <button type="button" className="sp-voice-alt" onClick={switchVoice}>
          {ttsMode === 'browser' ? '目前用裝置內建語音 · 換回原本的聲音' : '還是聽不到？換一種聲音試試'}
        </button>
        {showZh && current?.zh && <div className="sp-zh">{hintZh(current)}</div>}
      </div>

      <div className="ta-input-wrap">
        <span key={redoTry} className={redoTry ? 'sp-shake-wrap' : undefined} style={{ display: 'block' }}>
          <input
            ref={inputRef}
            className={`ta-input${result === 'correct' ? ' correct' : result === 'wrong' && !redo ? ' wrong' : ''}`}
            value={input}
            onChange={e => { if (result === null || redo) setInput(e.target.value); }}
            onKeyDown={handleKey}
            placeholder={redo ? '看著上面的音節，照著拼一次…' : '把聽到的單字拼出來…'}
            disabled={result !== null && !redo}
            autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
          />
        </span>
      </div>

      <div className="qm-feedback" role="status" aria-live="polite" aria-atomic="true" style={{marginTop: result ? 8 : 0}}>
        {result === null ? (
          <button className="qm-btn primary" onClick={check} disabled={!input.trim()}>
            確認 · Check →
          </button>
        ) : result === 'wrong' ? (
          <>
            {/* v274: 音節拆解——一節一節彈出來，看著拼一次才過關 */}
            <div className="sp-redo" key={current.word}>
              <div className="sp-redo-title">✗ 正確拼法是</div>
              <div className="sp-syllables" aria-label={`正確拼法 ${current.word}`}>
                {qmSyllables(current.word).map((syl, si) => (
                  <React.Fragment key={si}>
                    {si > 0 && <span className="sp-syl-dot" style={{ animationDelay: (si * 0.22 - 0.08) + 's' }}>·</span>}
                    <span className="sp-syl" style={{ animationDelay: (si * 0.22) + 's' }}>{syl}</span>
                  </React.Fragment>
                ))}
              </div>
              <div className="sp-redo-hint">跟著唸一唸，照著拼一次就過關！</div>
            </div>
            <button className="qm-result-alt sp-skip" onClick={() => next()}>先跳過這題 →</button>
          </>
        ) : (
          <>
            <div className="qm-feedback-banner correct">✓ Correct! 答對了！</div>
            {/* v392: 答對一律給按鈕——iPad 沒有鍵盤，本來只有 Enter 快捷等於沒有出口。
                按下去先清 timer 再前進，快的學生不必等那 1 秒。 */}
            <QmAutoHint kind={isLast ? 'last' : 'plain'} />
            <button className="qm-btn primary" onClick={() => next()}>
              {isLast ? '查看成績 →' : '下一題 →'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function TypeAnswerIntro({ item, onStart, resumeAt, onRestart, prog }) {
  const count = (item.pairs || []).length;
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">{item.variant === 'translate' ? '🔤' : item.variant === 'fill' ? '✏️' : item.variant === 'rewrite' ? '✍️' : item.variant === 'word' ? '🖊' : item.variant === 'transform' ? '🔄' : '⌨'}</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{item.variant === 'translate' ? `${count} 題中翻英` : item.variant === 'fill' ? `${count} 題填空` : item.variant === 'rewrite' ? `${count} 題改寫` : item.variant === 'word' ? `${count} 題改成正確的` : item.variant === 'transform' ? `${count} 題句型轉換` : `${count} words`}</div>
      <div className="qm-intro-rules">
        {item.instruction && (
          <div className="qm-intro-rule-row"><span>📋</span><span>{item.instruction}</span></div>
        )}
        {item.variant === 'transform' ? <>
          <div className="qm-intro-rule-row"><span>🔄</span><span>上面是原本的句子，下面寫著要改成什麼</span></div>
          <div className="qm-intro-rule-row"><span>⌨</span><span>把改好的整句打出來</span></div>
          <div className="qm-intro-rule-row"><span>✅</span><span>大小寫、句尾標點、isn't／is not 都不影響對錯</span></div>
        </> : item.variant === 'translate' ? <>
          <div className="qm-intro-rule-row"><span>🇹🇼</span><span>看中文，打出英文句子；卡住了可以按「💡 提示」</span></div>
          <div className="qm-intro-rule-row"><span>✅</span><span>大小寫、句尾標點不影響；意思對、文法對的其他說法也算對</span></div>
        </> : item.variant === 'fill' ? <>
          {!item.instruction && <div className="qm-intro-rule-row"><span>✏️</span><span>把 ________ 填上正確的字</span></div>}
          <div className="qm-intro-rule-row"><span>✅</span><span>{item.caseSensitive ? '大寫小寫要寫對喔！' : "不分大小寫；isn't 和 is not 都算對"}</span></div>
        </> : item.variant === 'word' ? <>
          <div className="qm-intro-rule-row"><span>🖊</span><span>句子裡標起來的那一段寫錯了——把它改對</span></div>
          <div className="qm-intro-rule-row"><span>✏️</span><span><b>只要寫那幾個字</b>，不用把整句重打一次</span></div>
          <div className="qm-intro-rule-row"><span>⭐</span><span>大小寫、標點不算錯；答錯會告訴你正確寫法</span></div>
        </> : item.variant === 'rewrite' ? <>
          <div className="qm-intro-rule-row"><span>✍️</span><span>句子已經幫你打好了，把錯的地方改對就好</span></div>
          <div className="qm-intro-rule-row"><span>✅</span><span>{item.caseSensitive ? '大寫小寫要改對才算對！' : '改對就算對'}</span></div>
        </> : <>
          <div className="qm-intro-rule-row"><span>✏️</span><span>看到提示單字，自己打出正確答案</span></div>
          <div className="qm-intro-rule-row"><span>✅</span><span>不分大小寫，拼對就算對</span></div>
        </>}
      </div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>
          {resumeAt ? `▶ 繼續上一次 · 從第 ${resumeAt + 1} 題 →` : '開始練習 · Start →'}
        </button>
        {resumeAt && onRestart ? (
          <button className="qm-btn secondary qm-intro-restart" onClick={onRestart}>↻ 重新開始</button>
        ) : null}
        {resumeAt ? <div className="qm-intro-resume">上次做到一半，進度已幫你保留 ✓</div> : null}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   TYPE-ANSWER PLAYER
══════════════════════════════════════════════════════ */
/* v811 🔴 改錯題只差逗號或大小寫時（If it rains my dog… → If it rains, my dog…），
   平常「不看標點」的批改會讓學生原封不動送出也算對 → 這種題目要看標點和大小寫。句尾的句點不計較。 */
function rwPunctMiss(prompt, answer, input) {
  const c = (x) => String(x || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').replace(/\s+([,.!?;:])/g, '$1').trim();
  const words = (x) => c(x).toLowerCase().replace(/[^a-z0-9']+/g, ' ').trim();
  if (words(prompt) !== words(answer) || c(prompt) === c(answer)) return false;
  const end = (x) => x.replace(/[.!?]+$/, '');
  const f = end(c(prompt)) === end(c(answer)) ? c : (x) => end(c(x));
  return f(input) !== f(answer);
}
function TypeAnswerPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const base = useQMM(() => (item.pairs || []), [item.id]);
  // v265: 續做——順序、進度、得分、錯題
  const rz = useQMM(() => {
    const r = getResume(progressKey, base.length);
    return (r && Array.isArray(r.deck) && r.deck.length === base.length && r.deck.every(i => Number.isInteger(i) && base[i]))
      ? r : null;
  }, [item.id]);
  const pairs = useQMM(() => (rz ? rz.deck.map(i => base[i]) : shuffleArr(base.slice())), [item.id]);
  const [idx,      setIdx]      = useQM(rz ? rz.deckPos : 0);
  const [input,    setInput]    = useQM('');
  const [result,   setResult]   = useQM(null); // null | 'correct' | 'wrong'
  const [score,    setScore]    = useQM(rz ? (rz.score || 0) : 0);
  const [screen,   setScreen]   = useQM('play'); // 'play' | 'done'
  const [judging,  setJudging]  = useQM(false);  // v428：中翻英 AI 判斷中
  const [tip,      setTip]      = useQM('');     // v428：AI 給的一句話回饋
  const [showHint, setShowHint] = useQM(false);
  const isTr = item.variant === 'translate';
  const isRw = item.variant === 'rewrite';                 // v429：把句子改對
  const isTf = item.variant === 'transform';              // v462 ②：把句子換一種說法（題幹是「原句 → 要改成什麼」兩行）
  /* 🔴 v479（Alan：「改成正確的跟改寫句子有什麼差別？怎麼長一樣」）：
     康橋原卷的「整段改錯」第二步只要寫**改好的那幾個字**，不是整句。
     所以題幹裡把錯的地方標出來，輸入框也只放一個詞——跟「整句重寫」一眼就分得出來。 */
  const isWd = item.variant === 'word';
  const cs = { caseSensitive: !!item.caseSensitive };      // v429：大小寫是考點的單元
  const inputRef = React.useRef(null);
  const wrongsRef = React.useRef(rz && Array.isArray(rz.wrongs) ? rz.wrongs.slice() : []); // v258: 錯題記錄（老師端＋錯題本）
  // v392: 同 SpellingPlayer——本來是裸 setTimeout，答對後按返回會在單元列表放彩帶
  const { scheduleAuto, clearAuto } = useAutoNext();

  const total   = pairs.length;
  const current = pairs[idx];
  const pct     = Math.round(idx / total * 100);
  const isLast  = idx + 1 >= total;

  React.useEffect(() => {
    if (result === null && inputRef.current) inputRef.current.focus();
  }, [idx, result]);
  // v429：改寫題——有錯的句子先打在輸入框裡，孩子只要改錯的地方（不用整句重打）
  React.useEffect(() => { if (isRw && current) setInput(current.prompt || ''); }, [idx, item.id]);
  // v479：只寫幾個字的那一種不要預填整句（要寫的本來就只有一小段）
  React.useEffect(() => { if (isWd) setInput(''); }, [idx, item.id]);

  const check = async () => {
    if (!input.trim() || judging) return;
    // v428：大小寫、標點不算錯；isn't＝is not；老師校稿時列的其他正確寫法也算對
    let correct = window.gnAnswerOk ? window.gnAnswerOk(input, current.answer, current.accept, cs)
      : (cs.caseSensitive ? input.trim() === (current.answer || '').trim() : input.trim().toLowerCase() === (current.answer || '').trim().toLowerCase());
    setTip('');
    if (correct && isRw && rwPunctMiss(current.prompt, current.answer, input)) { correct = false; setTip('看看逗號和大小寫，還有地方沒改到'); }
    // 中翻英：程式比不上的，再請 AI 判斷「意思對、文法對」的其他說法（平常答對不花這個時間）
    if (!correct && isTr && window.aiJudgeTranslation) {
      setJudging(true);
      const j = await window.aiJudgeTranslation({ zh: current.prompt, answer: current.answer, user: input, topic: item.topic || item.group || '' });
      setJudging(false);
      if (j) { correct = !!j.ok; setTip(j.tip || ''); }
    }
    setResult(correct ? 'correct' : 'wrong');
    /* v442：一作答就把「下一題」存起來——不然答完離開、回來還是同一題（可以先去查答案） */
    if (!isLast) {
      saveResume(progressKey, {
        deck: pairs.map(p => base.indexOf(p)), deckPos: idx + 1, uniqueTotal: total,
        score: score + (correct ? 1 : 0), wrongs: wrongsRef.current,
      });
    }
    if (correct) {
      const nextScore = score + 1;
      setScore(nextScore);
      if (window.playSound) window.playSound('correct');
      /* v392: 統一節奏——沒解說 1 秒、有解說 4 秒（點回饋區就取消倒數）；
         最後一題一律不自動跳。取代 v306 的「有解說就完全不跳」。 */
      scheduleAuto(() => next(nextScore), current.explain ? QM_AUTO_MS_EXPLAIN : QM_AUTO_MS_PLAIN);   // v821：最後一題也自動
    } else {
      wrongsRef.current.push({ q: current.prompt || '(打字題)', answer: current.answer || '' });
      if (window.playSound) window.playSound('wrong');
    }
  };

  const next = (scoreOverride = null) => {
    clearAuto(); // v392: 手動前進也要清 timer，否則會連跳兩題
    const finalScoreBase = typeof scoreOverride === 'number' ? scoreOverride : score;
    if (idx + 1 >= total) {
      clearResume(progressKey); // v265
      saveQuizModeCompletion(progressKey, item, { doneCount: total, score: finalScoreBase, total, wrongQuestions: wrongsRef.current });
      fireCelebration(total ? Math.round(finalScoreBase / total * 100) : null);   // v375(#7)
      setScreen('done');
    } else {
      // v265: 每前進一題存續做進度
      saveResume(progressKey, {
        deck: pairs.map(p => base.indexOf(p)),
        deckPos: idx + 1,
        uniqueTotal: total,
        score: finalScoreBase,
        wrongs: wrongsRef.current,
      });
      setIdx(i => i + 1);
      setInput('');
      setResult(null);
      setTip(''); setShowHint(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter') {
      if (e.nativeEvent && e.nativeEvent.isComposing) return;   // 注音／拼音選字的 Enter 不算送出
      e.preventDefault();                                       // v761：整句型是 textarea，Enter 是送出不是換行
      if (result === null) check();
      else next(); // v392: next() 自己會清 timer（四個入口之一：鍵盤 Enter）
    }
  };
  /* v761（iPad 實測）：中翻英／改寫／句型轉換要打整句，本來是單行輸入框——句子一長前半段就捲不見了。
     改成會自動換行的框，行數照句子長度給。 */
  const isLong = isTr || isRw || isTf;
  const longRows = Math.min(4, Math.max(2, Math.ceil(Math.max(String((current && current.answer) || '').length, input.length) / 48)));
  const FieldTag = isLong ? 'textarea' : 'input';

  /* ── Done screen ── */
  if (screen === 'done') {
    const finalScore = score;
    const finalPct   = Math.round(finalScore / total * 100);
    const emoji = finalPct === 100 ? '🏆' : finalPct >= 80 ? '🎉' : finalPct >= 60 ? '👍' : '💪';
    return (
      <div className="qm-result">
        <div className="qm-result-emoji">{emoji}</div>
        <div className="qm-result-cat-title">{item.title}</div>
        <div className="qm-result-score">
          <span className="qm-result-num">{finalScore}</span>
          <span className="qm-result-denom"> / {total}</span>
        </div>
        <div className="qm-result-pct">{finalPct}% correct</div>
        <div className="qm-result-btns">
          <button className="qm-btn secondary" onClick={() => { wrongsRef.current = []; setIdx(0); setInput(''); setResult(null); setScore(0); setScreen('play'); }}>再試一次</button>
          <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
        </div>
      </div>
    );
  }

  /* ── Play screen ── */
  return (
    <div className="qm-player-shell">
      <div className="qm-player-head">
        {/* v392: 返回是四個「必須清 timer」的入口之一——否則人已回到單元列表，彩帶還在放 */}
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={() => { clearAuto(); onBack(); }}><window.Icon name="close" size={16}/></button>
        <div className="qm-player-bar-wrap">
          <div className="qm-player-bar">
            <div className="qm-player-fill" style={{width: pct + '%'}}/>
          </div>
        </div>
        <span className="qm-player-counter">{idx + 1} / {total}</span>
      </div>

      <div key={idx} className="qm-question-area qm-question-swap">
        {item.instruction && !isRw && !isTf && <div className="qm-question-hint">{item.instruction}</div>}
        {isTr && <div className="qm-question-hint">翻成英文：</div>}
        {isRw && <div className="qm-question-hint">把句子裡錯的地方改對{item.caseSensitive ? '（大寫小寫要注意！）' : ''}：</div>}
        {isTf && <div className="qm-question-hint">把句子換一種說法：</div>}
        {isWd && <div className="qm-question-hint">標起來的地方該怎麼寫？<b>只要寫那幾個字</b>，不用寫整句</div>}
        {/* v462 ②：轉換題的題幹是「原句 \n → 要改成什麼」兩行，要讓換行看得出來 */}
        <div className={'ta-prompt' + (isTr ? ' tr' : '') + (isTf ? ' tf' : '') + (isWd ? ' wd' : '')}>
          {isWd && current?.wrongPart
            ? taMarkWrong(current.prompt, current.wrongPart)
            : current?.prompt}
        </div>
        {isTr && (current?.hint || current?.answer) && result === null && (
          showHint
            ? <div className="ta-hint">💡 {current.hint || ''}{current.hint ? '　' : ''}（共 {String(current.answer || '').split(/\s+/).length} 個字）</div>
            : <button className="ta-hint-btn" onClick={() => setShowHint(true)}>💡 提示</button>
        )}
      </div>

      <div className="ta-input-wrap">
        <FieldTag
          ref={inputRef}
          rows={isLong ? longRows : undefined}
          className={`ta-input${isTr || isRw || isTf ? ' tr long' : ''}${isWd ? ' wd' : ''}${result === 'correct' ? ' correct' : result === 'wrong' ? ' wrong' : ''}`}
          value={input}
          onChange={e => { if (result === null) setInput(e.target.value); }}
          onKeyDown={handleKey}
          placeholder={isTr ? 'Type the English sentence…' : isRw ? 'Rewrite the sentence…' : isTf ? 'Type the new sentence…' : isWd ? '只寫改好的那幾個字…' : 'Type your answer…'}
          disabled={result !== null || judging}
          autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
        />
        {/* v645：答錯時下面紅色橫幅已經寫了「✗ 正解：…」，這裡不再多放一行綠色的「✓ 正解」重複同一個答案 */}
      </div>

      {/* v392: 讀解說被打斷是最惱人的——碰到回饋區（或在裡面按鍵）就取消倒數，剩下自己按 */}
      <div className="qm-feedback" role="status" aria-live="polite" aria-atomic="true"
           style={{marginTop: result ? 8 : 0}}
           onPointerDown={clearAuto} onKeyDown={clearAuto}>
        {result === null ? (
          <button className="qm-btn primary" onClick={check} disabled={!input.trim() || judging}>
            {judging ? '🤖 老師小幫手檢查中…' : '確認 · Check →'}
          </button>
        ) : (
          <>
            <div className={`qm-feedback-banner ${result}`}>
              {result === 'correct' ? '✓ Correct! 答對了！' : `✗ 正解：${current.answer}`}
            </div>
            {tip && <div className={'ta-ai-tip' + (result === 'correct' ? ' ok' : '')}>🤖 {tip}</div>}
            {current.explain && (
              <div className="ta-explain">
                <span className="ta-explain-icon">💡</span>
                <span>{current.explain}</span>
              </div>
            )}
            {/* v392: 答對也一律給按鈕（本來只有一行「自動下一題…」，iPad 上沒有任何出口）；
                答錯永遠不自動跳，只給按鈕。 */}
            <QmAutoHint kind={result !== 'correct' ? null : isLast ? 'last' : (current.explain ? 'explain' : 'plain')} />
            <button className="qm-btn primary" onClick={() => next()}>
              {isLast ? '查看成績 →' : '下一題 →'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   QUICK FLASHCARD REVIEW
══════════════════════════════════════════════════════ */
function QuickFlashcardReview({ item, onDone }) {
  const cards = useQMM(() => shuffleArr(getFlashcardData(item)), [item]);
  const [idx,     setIdx]     = useQM(0);
  const [flipped, setFlipped] = useQM(false);

  if (cards.length === 0) { onDone(); return null; }

  const card   = cards[idx];
  const isLast = idx === cards.length - 1;
  const pct    = Math.round(idx / cards.length * 100);

  const next = () => {
    if (isLast) { onDone(); }
    else { setIdx(i => i + 1); setFlipped(false); }
  };

  return (
    <div className="qm-fc-wrap">
      {/* Header */}
      <div className="qm-fc-header">
        <div className="qm-player-bar" style={{flex:1,marginRight:16}}>
          <div className="qm-player-fill" style={{width: pct + '%'}}/>
        </div>
        <span className="qm-player-counter">{idx + 1} / {cards.length}</span>
        <button className="qm-btn secondary" style={{marginLeft:16,padding:'6px 14px',fontSize:12}} onClick={onDone}>
          跳過 → 開始測驗
        </button>
      </div>

      {/* Card */}
      <div className={`qm-fc-card${flipped ? ' flipped' : ''}`} onClick={() => setFlipped(f => !f)}>
        <div className="qm-fc-side qm-fc-front">
          <div className="qm-fc-text">{card.front}</div>
          <div className="qm-fc-tap">點擊翻面 · tap to flip</div>
        </div>
        <div className="qm-fc-side qm-fc-back">
          <div className="qm-fc-text">{card.back}</div>
        </div>
      </div>

      {/* Next button — only visible after flip */}
      {flipped && (
        <div style={{textAlign:'center'}}>
          {/* v392: onClick={next} 會把 React 的 SyntheticEvent 當第一個參數傳進 next()。
              這裡的 next 目前不吃參數所以沒事，但同一個坑在音節切割題已經炸過一次，
              全檔統一寫成 () => next()。 */}
          <button className="qm-btn primary" style={{width:'auto',minWidth:160}} onClick={() => next()}>
            {isLast ? '完成！開始測驗 →' : '下一張 →'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   QUIZ PLAYER
══════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════
   QUIZ RESULT SCREEN — animated Duolingo-style
══════════════════════════════════════════════════════ */
/* v375(#7): 練習做完的小慶祝——音效＋彩帶＋星星（吉祥物聽到音效也會自己跳起來）。
   pct 省略＝當成有達標。fireCelebration 給「不是結果頁」的完成點直接呼叫；
   結果頁一律包 <QmCelebrate>，掛載時放一次，不會因為重繪放好幾次。 */
const QM_CHEER_EN = ['Great job!', 'Well done!', 'Awesome work!', 'Fantastic!', 'You did it!', 'Excellent!'];
const QM_TRY_EN   = ['Nice try!', 'Good effort!', 'Keep going!', 'Almost there!'];
function fireCelebration(pct) {
  const great = (pct == null) || pct >= 80;
  if (window.playSound) window.playSound(great ? 'fanfare' : 'complete');
  if (window.spawnConfetti) window.spawnConfetti({ big: great });
  if (great && window.triggerStarBurst) window.triggerStarBurst();
  // v375(#7): 「配音」——做完唸一句英文稱讚（等音效走完再唸，不會疊在一起）
  const line = (great ? QM_CHEER_EN : QM_TRY_EN)[Math.floor(Math.random() * (great ? QM_CHEER_EN : QM_TRY_EN).length)];
  setTimeout(() => { try { (window.speakTTS || window.speakText)(line, { lang: 'en-US' }); } catch (e) {} }, 900);
}
function QmCelebrate({ pct, children }) {
  useQME(() => { fireCelebration(pct); }, []);
  return children;
}

function QuizResultScreen({ weakZh, finalScore, total, finalPct, title, wrongList, onRestart, onBack, onBackToTasks, onNextTask }) {
  const starCount  = starsFromScore(finalPct);
  const reached    = finalPct >= 80;  // v311 (#21): 80 分達成任務
  // v311 (#8): 每個孩子做完都先被肯定「你完成了這一輪」，再誠實顯示達標狀態——低分也不冷。
  const msg        = finalPct === 100 ? '滿分！一題都沒錯 ⭐'
                   : finalPct >= 80   ? '很棒，達標了！'
                   : finalPct >= 60   ? '快到了，再拚一下就達標！'
                   :                    '做完囉！多看幾次會更熟 💪';

  const animScore = useCountUp(finalScore, 900, 400);
  const animPct   = useCountUp(finalPct,   900, 400);

  return (
    <QmCelebrate pct={finalPct}>
    <div className="qm-result">
      {/* Stars — fly in one by one */}
      <div className="qm-result-stars">
        {[0, 1, 2].map(i => (
          <span
            key={i}
            className={`qm-result-star ${i < starCount ? 'earned' : 'empty'}`}
            style={{ animationDelay: `${0.1 + i * 0.25}s` }}
          >
            {i < starCount ? '⭐' : '☆'}
          </span>
        ))}
      </div>

      <div className="qm-result-cat-title">{title}</div>

      {/* Count-up score */}
      <div className="qm-result-score">
        <span className="qm-result-num">{animScore}</span>
        <span className="qm-result-denom"> / {total}</span>
      </div>
      <div className="qm-result-pct">答對率 {animPct}%</div>

      {/* v311 (#8+#21): 達標狀態——80 分達成任務；未達 80 也給暖語＋明確目標，不冷場 */}
      <div className={`qm-result-goal${reached ? ' reached' : ''}`}>
        {reached
          ? '🎉 達成任務！這一項完成了'
          : `再 ${Math.max(1, 80 - finalPct)} 分就達成任務 ⭐`}
      </div>

      {window.XmasGift && window.XmasGift.doubleOn() && <div className="xg-chip" role="note">🎅 聖誕節限定 · 今天的星星 <b>×2</b></div>}
      {window.hwDoubleOn && window.hwDoubleOn() && (
        <div className="hw-x2-chip" role="note">🎃 萬聖節限時 · 這次的星星 <b>×2</b></div>
      )}
      <div className="qm-result-msg">{msg}</div>
      {weakZh && <div className="qm-result-weak">要補的是：<b>{weakZh}</b>。再考一次會多出這種，而且題目是新的。</div>}

      <div className="qm-result-btns">
        <button className={'qm-btn ' + (weakZh ? 'primary' : 'secondary')} onClick={onRestart}>{weakZh ? '補弱的，再考一次 →' : '再試一次'}</button>
        <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask} backLabel="回單元列表 →"/>
      </div>
      {onBackToTasks && !onBackToTasks.label && (
        <button className="qm-result-alt" onClick={onBack}>留在這一類，看單元列表 →</button>
      )}

      {wrongList && wrongList.length > 0 && (
        <div className="qm-wrong-list">
          <div className="qm-wrong-title">需要複習（{wrongList.length}）</div>
          {wrongList.map((wq, i) => (
            <div key={i} className="qm-wrong-item">
              <span className="qm-wrong-q">{wq.q}</span>
              <span className="qm-wrong-a">{wq.options[wq.correct]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
    </QmCelebrate>
  );
}

function QuizModePlayer({ cat, item, questions, progressKey, weekId, allQuizItems, onBack, onQuizDone, onBackToTasks, onNextTask }) {
  // Adaptive deck: wrong questions are reinserted QM_RETRY_GAP (4) positions later
  // （v392: 註解本來寫 3，實際 splice 是 +4——現在統一走同一個常數，不會再對不上）
  const uniqueTotal = questions.length;
  // 有做到一半的紀錄 → 從那一題接著做（deck 含補考題、對錯數都還原）
  const resume = useQMM(() => getResume(progressKey, questions.length), []);
  const [deck,       setDeck]      = useQM(() => resume ? resume.deck : [...questions]);
  const [deckPos,    setDeckPos]   = useQM(() => resume ? resume.deckPos : 0);
  const [selected,   setSelected]  = useQM(null);
  const [firstRight, setFirstRight]= useQM(() => resume ? resume.firstRight : 0);  // correct on FIRST attempt (for score)
  const [screen,     setScreen]    = useQM('quiz');
  const [wrongList,  setWrongList] = useQM(() => resume ? (resume.wrongList || []) : []);
  const [plusOneKey, setPlusOneKey]= useQM(0);
  const [lastRight,  setLastRight] = useQM(null);
  /* v375(#1) → v392: 改用共用的 useAutoNext。
     原本的 autoOnExplain（只有 type:'fillblank' 才自動跳）已刪除——
     同樣是選擇題卻一個會自己跳、一個要按，學生根本猜不到規則。現在兩者一模一樣。 */
  const { scheduleAuto, clearAuto } = useAutoNext();
  /* v807：記每題第一次作答花多久 → 交卷時判斷是亂做還是太難（challenge.js judgeRun） */
  const CC = window.ChallengeCore;
  const isTea = !!(window.isAdminUser && window.isAdminUser(window._currentUser));
  const runsRef = React.useRef([]), shownRef = React.useRef(Date.now());
  const [verdict, setVerdict] = useQM('ok');
  const [redoOn, setRedoOn] = useQM(false);
  const [weakZh, setWeakZh] = useQM('');   // v808 總測驗沒過：要補的是哪一種
  const redoSrc = useQMM(() => { const s = redoSrcOf(item, allQuizItems, cat && cat.id); return s && CC.enough(s) ? s : null; }, [item, allQuizItems]);
  useQME(() => { shownRef.current = Date.now(); }, [deckPos, screen]);

  const q      = deck[deckPos];
  const total  = uniqueTotal;
  const isLast = deckPos >= deck.length - 1;
  // Progress = first-try correct / unique total
  const pct    = Math.round(firstRight / total * 100);

  // Auto-play listening questions when they appear (may silently fail on iOS
  // before the first user gesture — the 🔊 button always works as fallback).
  useQME(() => {
    const cur = deck[deckPos];
    if (cur?.qtype === 'listening' && screen === 'quiz') {
      (window.speakTTS || window.speakText)(cur.word);
    }
    if (cur?.say && screen === 'quiz') (window.speakTTS || window.speakText)(cur.say, { lang: 'en-US', rate: 0.82 });   // v815 發音拼字：題目自己會唸
  }, [deckPos, screen]);
  useQME(() => { const s = Array.from(new Set(deck.map(x => x && x.say).filter(Boolean))); if (s.length && window.prefetchTts) window.prefetchTts(s); }, []);

  // 每前進一題就把進度存起來——中途關掉，下次不用重來
  useQME(() => {
    if (screen !== 'quiz' || deckPos <= 0) return;
    saveResume(progressKey, { deck, deckPos, firstRight, wrongList, uniqueTotal });
  }, [deckPos]);

  // v234: 鍵盤作答——1~4（或 A~D）選答案，Enter 下一題
  useQME(() => {
    const onKey = (e) => {
      if (screen !== 'quiz') return;
      const t = e.target;
      /* v390 修正：本來把「所有按鍵 × 所有按鈕」全擋掉，結果是
         「用滑鼠點了選項之後，1~4 與 Enter 全部失效」——因為瀏覽器會把焦點留在
         那顆 .qm-option 按鈕上。真正要防的只有「Enter/空白鍵落在按鈕上時，
         原生 click 已經觸發過一次」這一種雙重觸發，所以只擋這一種。 */
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      if ((e.key === 'Enter' || e.key === ' ') && t && t.closest && t.closest('button, a[href], [role="button"]')) return;
      const cur = deck[deckPos];
      if (!cur || !cur.options) return;
      const letterMap = { a: 0, b: 1, c: 2, d: 3 };
      const idx = /^[1-9]$/.test(e.key) ? parseInt(e.key, 10) - 1
                : letterMap[e.key.toLowerCase()] !== undefined ? letterMap[e.key.toLowerCase()]
                : -1;
      if (idx >= 0 && idx < cur.options.length && selected === null) { handleSelect(idx); return; }
      if (e.key === 'Enter' && selected !== null) handleNext();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  if (!q) return null;

  const goToNextQuestion = () => {
    clearAuto();
    setDeckPos(i => i + 1);
    setSelected(null);
    setLastRight(null);
  };

  const completeQuiz = (fs = firstRight, finalWrongList = wrongList) => {
    clearAuto();
    clearResume(progressKey); // 做完了 → 清掉中途紀錄
    const wrongQuestions = finalWrongList.map(wq => ({ q: wq.q, answer: wq.options[wq.correct] }));
    if (item && item.pick && window.WordRoots) {   // v808 總測驗：記下弱的那一種，再考時補它（題庫夠，不用叫 AI）
      const asked = deck.filter(x => !x._retry && x.id), wrongIds = finalWrongList.map(x => x.id);
      const mem = window.WordRoots.remember(drawMem(item.id), asked, wrongIds, (item.questions || []).length);
      drawSave(item.id, mem);
      setWeakZh(fs / total < 0.8 ? mem.weak.map(k => window.WordRoots.SK_ZH[k] || k).filter(Boolean).join('、') : '');
    }
    const v = item && item.pick ? (CC && CC.judgeRun(runsRef.current, total) === 'rush' ? 'rush' : 'ok') : CC && redoSrc && window._aiAsk && !String(weekId || '').startsWith('sl') && (isTea || redoLeft() > 0) ? CC.judgeRun(runsRef.current, total) : 'ok';
    setVerdict(v);
    if (v === 'rush') {   // 亂做：不算成績（老師的作答紀錄看得到），換一組新題目再算
      if (window.recordAttempt && !isTea) window.recordAttempt(progressKey, { ...item, title: (item.title || '') + '（做太快）' }, { score: fs, total, wrongQuestions });
      setScreen('result');
      return;
    }
    const prev = saveQuizModeCompletion(progressKey, item, {
      doneCount: total,
      score: fs,
      total,
      wrongQuestions,
    });
    // v375: 音效／彩帶／星星改由結果頁的 <QmCelebrate> 統一放（不然會放兩次）
    if (onQuizDone) onQuizDone();
    const allWeekQuizDone = (allQuizItems || []).every(it => prev[`${weekId}_${it.id}`]);
    if (window._onQuizComplete) {
      window._onQuizComplete(fs, total, finalWrongList, {
        weekId, itemId: progressKey, itemTitle: item?.title || '', allWeekQuizDone,
      });
    }
    setScreen('result');
  };

  /* ⚠ v442（Alan 的學生找到的）：「答錯直接跳出去，再回來按繼續上一題，
     還是剛剛錯的那一題」——續做紀錄本來只在「換到下一題」時才存，
     所以答完就離開＝停在同一題，回來可以先去查答案再作答一次。
     改成**一作答就先把下一題的位置存起來**（最後一題沒有下一題，維持原樣）。 */
  const saveAfterAnswer = (nextDeck, nextFirstRight, nextWrongList) => {
    if (isLast) return;
    saveResume(progressKey, { deck: nextDeck, deckPos: deckPos + 1, firstRight: nextFirstRight, wrongList: nextWrongList, uniqueTotal });
  };
  const handleSelect = (optIdx) => {
    if (selected !== null) return;
    setSelected(optIdx);
    const correct = optIdx === q.correct;
    if (!q._retry) runsRef.current.push({ ms: Date.now() - shownRef.current, ok: correct, text: [q.hint, q.q, ...(q.options || [])].join(' ') });
    if (window.playSound) window.playSound(correct ? 'correct' : 'wrong');
    if (correct) {
      const nextFirstRight = !q._retry ? firstRight + 1 : firstRight;
      setFirstRight(nextFirstRight);
      setPlusOneKey(k => k + 1);
      setLastRight(true);
      saveAfterAnswer(deck, nextFirstRight, wrongList);
      /* v392: 統一節奏——沒解說 1 秒、有解說 4 秒（碰到回饋區就取消倒數）；
         最後一題一律不自動跳，停在「✓ 答對了！」讓學生自己按「查看成績 →」，
         結果頁的彩帶才不會跟答對音效撞在一起。 */
      scheduleAuto(isLast ? () => completeQuiz(nextFirstRight, wrongList) : goToNextQuestion, q.explain ? QM_AUTO_MS_EXPLAIN : QM_AUTO_MS_PLAIN);   // v821：最後一題也自動看成績
      return;
    }

    /* v511：連「他選了哪一個」一起記下來。
       「他把 ate 寫成 eated」比「他答錯了 ate」有用太多——
       針對性出題要診斷的是**錯的方向**，不是錯的次數。 */
    const nextWrongList = !q._retry ? [...wrongList, { ...q, _picked: optIdx }] : wrongList;
    setWrongList(nextWrongList);
    const nextDeck = [...deck];
    nextDeck.splice(Math.min(deckPos + QM_RETRY_GAP, nextDeck.length), 0, { ...q, _retry: true });
    setDeck(nextDeck);
    setLastRight(false);
    saveAfterAnswer(nextDeck, firstRight, nextWrongList);
  };

  const handleNext = () => {
    if (isLast) {
      completeQuiz(firstRight, wrongList);
    } else {
      goToNextQuestion();
    }
  };

  const restart = () => {
    setDeck(item && item.pick ? getItemQuestions(item) : [...questions]); setDeckPos(0); setSelected(null);   // 總測驗每次抽新的
    setFirstRight(0); setScreen('quiz'); setWrongList([]); setLastRight(null); setPlusOneKey(0); runsRef.current = []; setVerdict('ok');
  };

  /* ── Result ── */
  if (screen === 'result') {
    const finalScore = firstRight;
    const finalPct   = Math.round(finalScore / total * 100);
    const say = REDO_SAY[verdict];
    if (redoOn) return (
      <ChallengePlayer week={null} weekId={weekId} grade={String(weekId || '').split('-')[0]} round={1} src={redoSrc} level={CC.nextLevel(verdict, 0)} label=""
        isTeacher={isTea} saveAs={{ key: progressKey, item, onSaved: onQuizDone }} onClose={() => { setRedoOn(false); (onBackToTasks || onBack)(); }}/>
    );
    if (say) return (
      <div className="qm-result qm-redo">
        <div className="qm-redo-big">{say.big}</div>
        <div className="qm-redo-t">{say.t}</div>
        <div className="qm-redo-n">這次答對 {finalScore} / {total}</div>
        <div className="qm-redo-s">{say.s}</div>
        <div className="qm-result-btns">
          <button className="qm-btn primary" onClick={() => { if (item && item.pick) { restart(); return; } if (!isTea) redoUse(); setRedoOn(true); }}>{say.b}</button>
          <button className="qm-btn secondary" onClick={onBackToTasks || onBack}>先休息</button>
        </div>
      </div>
    );
    return (
      <QuizResultScreen
        finalScore={finalScore} total={total} finalPct={finalPct} weakZh={weakZh}
        title={item?.title || cat.title}
        wrongList={wrongList}
        onRestart={restart} onBack={onBack}
        onBackToTasks={onBackToTasks}
        onNextTask={onNextTask}
      />
    );
  }

  /* ── Quiz ── */
  return (
    <div className="qm-player-shell">
      <div className="qm-player-head">
        {/* v392: 返回一定要清 timer，否則人已回到單元列表，自動跳題還在背景跑 */}
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={() => { clearAuto(); onBack(); }} title="Back to units">
          <window.Icon name="close" size={16}/>
        </button>
        <div className="qm-player-bar-wrap">
          <div className="qm-player-bar">
            <div className="qm-player-fill" style={{ width: pct + '%' }}/>
          </div>
        </div>
        <span className="qm-player-counter">還剩 {uniqueTotal - firstRight} 題</span>
        {/* v386: 閱讀理解出的選擇題會帶 passage——沒讀文章根本答不了 */}
        <QmPassageDrawer text={item && item.passage} title={item && item.title} compact/>
        {/* Live score badge with +1 float */}
        <div className="qm-score-wrap">
          <span className={`qm-score-badge${lastRight === false ? ' shake' : ''}`}>
            ⭐ {firstRight}
          </span>
          {lastRight === true && (
            <span key={plusOneKey} className="qm-plus-one">+1</span>
          )}
        </div>
      </div>

      <div key={deckPos} className="qm-question-area qm-question-swap">
        {q.hint && <div className="qm-question-hint">{q.hint}</div>}
        {q.say && (
          <button type="button" className="sp-speak" onClick={() => (window.speakTTS || window.speakText)(q.say, { lang: 'en-US', rate: 0.82 })} aria-label="再聽一次發音">
            <span className="sp-speak-ic">🔊</span>
            <span className="sp-speak-lbl">再聽一次</span>
          </button>
        )}
        {/* v430：✏️ 出文法的選擇題——AI 有時把「指示＋四個句子」全塞進題目（Alan 截圖：一大段疊在上面）。
            只對 gn 單元整理成「Choose the correct answer.」；已經建好的單元也一起變乾淨，不用重出。 */}
        {q.qtype === 'listening' ? (
          <button className="qm-listen-btn" onClick={() => (window.speakTTS || window.speakText)(q.word)} title="再聽一次">
            <span className="qm-listen-icon">🔊</span>
            <span className="qm-listen-label">點擊重聽 · Tap to replay</span>
          </button>
        ) : (
          (() => {
            // v475：字義選擇＝短文排小、目標字標起來、問題才用題目的字級
            const sp = qmSenseParts(q);
            if (sp) return (
              <div className="qm-sense">
                {sp.title && <div className="qm-sense-title">{sp.title}</div>}
                <div className="qm-sense-passage">{qmMarkWord(sp.passage, sp.word)}</div>
                <div className="qm-sense-ask">{sp.ask}</div>
              </div>
            );
            return <div className="qm-question-text">{(item && /^gn/.test(String(item.id || '')) && window.gnCleanStem) ? window.gnCleanStem(q.q, q.options) : q.q}</div>;
          })()
        )}
      </div>

      <div key={`opts-${deckPos}`} className="qm-options qm-options-swap">
        {q.options.map((opt, i) => {
          let cls = 'qm-option';
          if (selected !== null) {
            if (i === q.correct) cls += ' correct';
            else if (i === selected) cls += ' wrong';
            else cls += ' dim';
          }
          return (
            <button key={i} className={cls} onClick={() => handleSelect(i)}>
              <span className="qm-opt-letter">{['A','B','C','D'][i]}</span>
              <span className="qm-opt-text">{opt}</span>
            </button>
          );
        })}
      </div>

      {selected !== null && (
        /* v392: 碰到回饋區（或在裡面按鍵）就取消倒數——解說最長 77 個字元，
           讀到一半被跳走比不自動跳還糟 */
        <div className="qm-feedback" role="status" aria-live="polite" aria-atomic="true"
             onPointerDown={clearAuto} onKeyDown={clearAuto}>
          <div className={`qm-feedback-banner ${selected === q.correct ? 'correct' : 'wrong'}`}>
            {selected === q.correct ? '✓ Correct! 答對了！' : `✗ 正解：${q.options[q.correct]}`}
          </div>
          {q.explain && <div className="qm-explain">{q.explain}</div>}
          {/* v392: 答對也一律給按鈕（本來只有一行「自動下一題…」，iPad 沒鍵盤就只能乾等） */}
          <QmAutoHint kind={selected !== q.correct ? null : isLast ? 'last' : (q.explain ? 'explain' : 'plain')} />
          <button className="qm-btn primary" onClick={handleNext}>
            {isLast ? '查看成績 →' : '下一題 →'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   WRITING PRACTICE INTRO
══════════════════════════════════════════════════════ */
function getWritingPracticePrompts(item, catItems) {
  const allFc = (catItems || []).filter(it => it.type === 'flashcard' && (it.cards || []).length > 0);
  const fc = item.linkedFlashcardId
    ? (allFc.find(it => it.id === item.linkedFlashcardId) || allFc[0])
    : null;
  const fromFlashcard = fc
    ? (fc.cards || []).map(c => ({
        word: c.term || c.front || c.en || '',
        zh: c.zh || c.back || '',
        instruction: 'Use the word in a sentence',
        source: 'flashcard',
      })).filter(c => c.word.trim())
    : [];
  const custom = (item.writingPrompts || []).map(p => ({
    word: p.word || p.prompt || '',
    zh: p.zh || '',
    instruction: p.instruction || '',
    source: 'custom',
  })).filter(p => p.word.trim());
  return [...fromFlashcard, ...custom];
}

function WritingPracticeIntro({ item, catItems, onStart }) {
  const prompts = getWritingPracticePrompts(item, catItems);
  const wordCount = prompts.length;

  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">✍</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{wordCount} prompts · AI 造句批改</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>📝</span><span>每個題目造一個英文句子</span></div>
        <div className="qm-intro-rule-row"><span>📏</span><span>至少 7 個字</span></div>
        <div className="qm-intro-rule-row"><span>✅</span><span>必須符合題目要求或正確表達單字意思</span></div>
        <div className="qm-intro-rule-row"><span>⭐</span><span>AI 評分，最高 5 顆星</span></div>
      </div>
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>
          開始練習 · Start Writing →
        </button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   WRITING PRACTICE PLAYER
══════════════════════════════════════════════════════ */
function WritingPracticePlayer({ item, catItems, progressKey, onBack, onBackToTasks, onNextTask }) {
  /* v831（Alan：「AI 造句要打斷順序，不然都是按照順序」）：每次進來重新打散；寫到一半資料更新不會跳題 */
  const orderRef = React.useRef(null);
  const words = useQMM(() => {
    const list = getWritingPracticePrompts(item, catItems), k = (w) => w.word + '|' + w.instruction;
    if (!orderRef.current || orderRef.current.id !== item.id) orderRef.current = { id: item.id, keys: (window.VocabClear ? window.VocabClear.mix(list) : list).map(k) };
    const at = (w) => { const i = orderRef.current.keys.indexOf(k(w)); return i < 0 ? 1e6 : i; };
    return list.map((w, i) => [at(w), i, w]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  }, [item, catItems]);

  const [idx, setIdx]           = useQM(0);
  const [sentence, setSentence] = useQM('');
  const [feedback, setFeedback] = useQM('');
  const [gradeErr, setGradeErr] = useQM(''); // v306: 批改失敗訊息（不計分、可重送）
  const [checking, setChecking] = useQM(false);
  const [scores, setScores]     = useQM([]); // array of star counts (1-5)
  const [done, setDone]         = useQM(false);
  /* v808（Alan 同意的規則）：造句不看分數——沒到 4 顆星的，照 AI 的建議改一次就過關 */
  const [fix, setFix]           = useQM('');    // 正在改的時候，上一次的建議留在旁邊看
  const [fixed, setFixed]       = useQM(false); // 這一題改過了沒

  const current = words[idx];
  const total   = words.length;

  const extractStars = (text) => {
    const filled = (text.match(/⭐/g) || []).length;
    if (filled > 0) return Math.min(5, filled);
    const m = text.match(/[★☆]{1,5}/);
    if (!m) return 3;
    return (m[0].match(/★/g) || []).length;
  };

  const submit = async () => {
    if (!sentence.trim() || checking || feedback) return;
    if (sentence.trim().split(/\s+/).length < 4) { setGradeErr('句子太短了，多寫幾個字，寫成完整的句子。'); return; }
    if (fix && sentence.trim() === fix.was) { setGradeErr('先照下面的建議改一改，再送出。'); return; }
    setChecking(true);
    setFeedback(''); setGradeErr('');
    const result = await window.checkWriting(current.word, sentence, current.instruction || '', current.zh || '');
    if (!gradeSucceeded(result)) { // v306: AI 連不上→不計分、不存、留著讓學生再送一次
      setGradeErr(result || 'AI 批改暫時連不上，請再送一次。');
      setChecking(false);
      return;
    }
    setFeedback(result);
    const stars = extractStars(result);
    if (fix) { setScores(prev => [...prev.slice(0, -1), Math.max(prev[prev.length - 1] || 0, stars)]); setFix(''); setFixed(true); }
    else setScores(prev => [...prev, stars]);
    setChecking(false);
  };

  const handleSentenceKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !feedback && !checking) {
      e.preventDefault();
      submit();
    }
  };

  const next = () => {
    if (idx + 1 >= total) {
      const avgStars = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
      saveQuizModeCompletion(progressKey, item, { doneCount: 1, score: avgStars, total: 5, pass: true });
      setDone(true);
      return;
    }
    setIdx(idx + 1);
    setSentence('');
    setFeedback(''); setFix(''); setFixed(false);
  };
  const needFix = !!feedback && !fixed && (scores[scores.length - 1] || 0) < 4;

  const avg = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const avgDisplay = scores.length ? avg.toFixed(1) : '—';

  if (!words.length) return (
    <div className="wp-empty">
      <div className="wp-empty-icon">✍</div>
      <div className="wp-empty-msg">找不到造句題</div>
      <div className="wp-empty-sub">請綁定單字卡，或在編輯模式中新增自訂造句題</div>
    </div>
  );

  if (done) return (
    <div className="wp-done">
      <div className="wp-done-icon">✦</div>
      <div className="wp-done-title">Writing Practice Complete</div>
      <div className="wp-done-sub">已完成 {total} 題造句</div>
      <div className="wp-done-score">
        <span className="wp-done-avg">{avgDisplay}</span>
        <span className="wp-done-maxstar"> / 5 ★</span>
      </div>
      <div className="wp-done-breakdown">
        {words.map((w, i) => (
          <div key={i} className="wp-done-row">
            <span className="wp-done-word">{w.word}</span>
            <span className="wp-done-stars">{'★'.repeat(scores[i] || 0)}{'☆'.repeat(5 - (scores[i] || 0))}</span>
          </div>
        ))}
      </div>
      <div className="qm-result-btns" style={{marginTop:20}}><QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask} backLabel="← 返回"/></div>
    </div>
  );

  return (
    <div className="wp-player">
      <div className="wp-progress-bar">
        <div className="wp-progress-fill" style={{width: `${(idx / total) * 100}%`}}/>
      </div>
      <div className="wp-header">
        <button className="wp-back" aria-label="上一步" onClick={onBack}>←</button>
        <span className="wp-counter">{idx + 1} / {total}</span>
        <span className="wp-avg">{scores.length > 0 ? `avg ${avgDisplay}★` : ''}</span>
      </div>
      <div key={idx} className="wp-card qm-question-swap">
        <div className="wp-instruction">{current.instruction || 'Use this prompt in a sentence'}</div>
        <div className="wp-word">{current.word}</div>
        {current.zh && <div className="wp-zh">{current.zh}</div>}
        <div className="wp-rules">
          <span>· Must clearly answer the prompt</span>
          <span>· At least 7 words</span>
        </div>
      </div>
      <textarea
        className="qm-writing-input wp-input"
        value={sentence}
        onChange={e => setSentence(e.target.value)}
        onKeyDown={handleSentenceKeyDown}
        placeholder={`Write a sentence for "${current.word}"…`}
        disabled={!!feedback}
        /* v679：關掉 iPad 自動校正／拼字修正／自動大寫——孩子拼錯的字會被悄悄改對，AI 就批改不到真正的錯誤 */
        autoCorrect="off" autoCapitalize="none" autoComplete="off" spellCheck={false}
      />
      {!feedback ? (
        <>
          {gradeErr && <div className="qm-grade-err">⚠ {gradeErr}</div>}
          {fix && <div className="wp-fix"><b>✏️ 照這個建議改一次，改完就過關</b><WritingFeedback text={fix.text}/></div>}
          <button className="qm-btn primary wp-submit" onClick={submit} disabled={checking || !sentence.trim()}>
            {checking ? '批改中…' : gradeErr ? '再送一次 →' : '送出批改 →'}
          </button>
        </>
      ) : (
        <>
          <WritingFeedback text={feedback} />
          {/* v392: 全檔統一 () => next()——onClick={next} 會把 SyntheticEvent 當參數傳進去，
              這裡的 next 雖然不吃參數，但同一個坑在音節切割題炸過（見檔頭 v392 說明） */}
{needFix ? <button className="qm-btn primary wp-next" onClick={() => { setFix({ text: feedback, was: sentence.trim() }); setFeedback(''); }}>✏️ 照建議改一次 →</button> : (
          <button className="qm-btn primary wp-next" onClick={() => next()}>
            {idx + 1 >= total ? '完成 ✦' : '下一題 →'}
          </button>)}
        </>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   SHORT ANSWER — INTRO
══════════════════════════════════════════════════════ */
function ShortAnswerIntro({ item, onStart, prog }) {
  const qCount   = (item.saQuestions || []).length;
  const ytUrl    = item.saYoutube || '';
  const embedSrc = ytUrl ? window.toYouTubeEmbed(ytUrl) : '';

  return (
    <div className={`qm-intro${embedSrc ? ' sa-intro-wide' : ''}`}>
      {embedSrc ? (
        <>
          <div className="sa-intro-header">
            <div className="qm-intro-icon" style={{fontSize:28}}>📺</div>
            <div>
              <div className="qm-intro-title" style={{marginBottom:4}}>{item.title}</div>
              <div className="qm-intro-meta">{qCount} 題短答 · 先看影片複習再開始</div>
            </div>
          </div>
          <div className="sa-intro-video">
            <iframe
              src={embedSrc}
              frameBorder="0"
              allowFullScreen
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              style={{width:'100%', height:'100%', borderRadius:8}}
            />
          </div>
          <div className="qm-intro-rules" style={{marginTop:16}}>
            <div className="qm-intro-rule-row"><span>📺</span><span>看完影片後再開始作答</span></div>
            <div className="qm-intro-rule-row"><span>✍</span><span>用英文打字回答，盡量完整</span></div>
            <div className="qm-intro-rule-row"><span>⭐</span><span>AI 評分，每題最高 5 顆星</span></div>
          </div>
        </>
      ) : (
        <>
          <div className="qm-intro-icon">📖</div>
          <div className="qm-intro-title">{item.title}</div>
          <div className="qm-intro-meta">{qCount} 題短答 · AI 閱讀理解批改</div>
          <div className="qm-intro-rules">
            <div className="qm-intro-rule-row"><span>✍</span><span>用英文打字回答，盡量完整</span></div>
            <div className="qm-intro-rule-row"><span>⭐</span><span>AI 評分，每題最高 5 顆星</span></div>
          </div>
        </>
      )}
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>
          {embedSrc ? '✅ 看完了，開始作答 →' : '開始作答 · Start →'}
        </button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   SHORT ANSWER — PLAYER
══════════════════════════════════════════════════════ */
function ShortAnswerPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const questions   = item.saQuestions || [];
  const passage     = item.passage || '';

  const [idx, setIdx]         = useQM(0);
  const [answer, setAnswer]   = useQM('');
  const [feedback, setFeedback] = useQM('');
  const [gradeErr, setGradeErr] = useQM(''); // v306: 批改失敗（不計分、可重送）
  const [checking, setChecking] = useQM(false);
  const [scores, setScores]   = useQM([]);
  const [done, setDone]       = useQM(false);
  const wrongsRef = React.useRef([]); // v258: AI 評 2 星以下＝需要加強的題目

  const current = questions[idx];
  const total   = questions.length;

  const extractStars = (text) => {
    // New format: count ⭐ from 【Score】 block (1-5 scale)
    const filled = (text.match(/⭐/g) || []).length;
    if (filled > 0) return Math.min(5, filled);
    // Legacy fallback: ★ stars
    const m = text.match(/[★☆]{1,5}/);
    if (!m) return 3;
    return (m[0].match(/★/g) || []).length;
  };

  const submit = async () => {
    if (!answer.trim() || checking || feedback) return;
    setChecking(true);
    setFeedback(''); setGradeErr('');
    const result = await window.checkShortAnswer(
      current.question, current.keyPoints || '', passage, answer
    );
    if (!gradeSucceeded(result)) { // v306: AI 連不上→不計分、不存、可重送
      setGradeErr(result || 'AI 批改暫時連不上，請再送一次。');
      setChecking(false);
      return;
    }
    setFeedback(result);
    const stars = extractStars(result);
    setScores(prev => [...prev, stars]);
    if (stars <= 2) {
      wrongsRef.current.push({ q: current.question, answer: current.keyPoints || '（參考 AI 回饋）' });
    }
    setChecking(false);
  };

  const handleShortAnswerKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !feedback && !checking) {
      e.preventDefault();
      submit();
    }
  };

  const next = () => {
    if (idx + 1 >= total) {
      const avgStars = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
      saveQuizModeCompletion(progressKey, item, { doneCount: 1, score: avgStars, total: 5, wrongQuestions: wrongsRef.current });
      setDone(true);
      return;
    }
    setIdx(idx + 1);
    setAnswer('');
    setFeedback('');
  };

  const avg = scores.length ? (scores.reduce((a,b)=>a+b,0) / scores.length) : 0;

  if (!questions.length) return (
    <div className="wp-empty">
      <div className="wp-empty-icon">📖</div>
      <div className="wp-empty-msg">尚無問題</div>
      <div className="wp-empty-sub">請在編輯模式中新增問題</div>
    </div>
  );

  if (done) return (
    <div className="wp-done">
      <div className="wp-done-icon">✦</div>
      <div className="wp-done-title">Reading Complete!</div>
      <div className="wp-done-sub">已完成 {total} 題閱讀理解</div>
      <div className="wp-done-score">
        <span className="wp-done-avg">{avg.toFixed(1)}</span>
        <span className="wp-done-maxstar"> / 5 ★</span>
      </div>
      <div className="wp-done-breakdown">
        {questions.map((q, i) => (
          <div key={i} className="wp-done-row">
            <span className="wp-done-word wp-done-q">{q.question}</span>
            <span className="wp-done-stars">{'★'.repeat(scores[i]||0)}{'☆'.repeat(5-(scores[i]||0))}</span>
          </div>
        ))}
      </div>
      <div className="qm-result-btns" style={{marginTop:20}}><QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask} backLabel="← 返回"/></div>
    </div>
  );

  return (
    <div className="wp-player sa-player">
      <div className="wp-progress-bar">
        <div className="wp-progress-fill" style={{width:`${(idx/total)*100}%`}}/>
      </div>
      <div className="wp-header">
        <button className="wp-back" aria-label="上一步" onClick={onBack}>←</button>
        <span className="wp-counter">{idx+1} / {total}</span>
        </div>
      {/* v386: 只有明確勾「學生看得到文章」才顯示——舊單元的 passage 一向只給 AI 批改用 */}
      {item.saShowPassage && <QmPassageDrawer text={item.passage} title={item.title}/>}

      <div key={idx} className="wp-card qm-question-swap">
        <div className="wp-instruction">Question {idx+1}</div>
        <div className="sa-question">{current.question}</div>
      </div>

      <textarea
        className="qm-writing-input wp-input sa-input"
        value={answer}
        onChange={e => setAnswer(e.target.value)}
        onKeyDown={handleShortAnswerKeyDown}
        placeholder="Write your answer here…"
        disabled={!!feedback}
        rows={4}
        /* v680：簡答題也關掉自動校正 */
        autoCorrect="off" autoCapitalize="none" autoComplete="off" spellCheck={false}
      />

      {!feedback ? (
        <>
          {gradeErr && <div className="qm-grade-err">⚠ {gradeErr}</div>}
          <button className="qm-btn primary wp-submit" onClick={submit} disabled={checking || !answer.trim()}>
            {checking ? '🤖 批改中…' : gradeErr ? '再送一次 →' : '送出答案 →'}
          </button>
        </>
      ) : (
        <>
          <WritingFeedback text={feedback}/>
          {/* v392: 全檔統一 () => next()——onClick={next} 會把 SyntheticEvent 當參數傳進去，
              這裡的 next 雖然不吃參數，但同一個坑在音節切割題炸過（見檔頭 v392 說明） */}
          <button className="qm-btn primary wp-next" onClick={() => next()}>
            {idx+1 >= total ? '完成 ✦' : '下一題 →'}
          </button>
        </>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   GUIDED READING 分段閱讀 — INTRO + PLAYER (v276)
   長文切小段：每讀完一小段馬上答題（注意力有錨點）；
   短文＝一段、問題在最後。讀過的段落留在上面可回頭看。
══════════════════════════════════════════════════════ */
function grExtractStars(text) {
  const filled = (String(text || '').match(/⭐/g) || []).length;
  if (filled > 0) return Math.min(5, filled);
  const m = String(text || '').match(/[★☆]{1,5}/);
  if (!m) return 3;
  return (m[0].match(/★/g) || []).length;
}
// 選項照老師順序（不洗牌——閱讀理解常有「以上皆是」型選項）；空白選項剔除後修正正解索引
function grNormalizeQ(q) {
  if (q.kind === 'short') return q;
  const opts = (q.options || []).map(o => String(o || '').trim());
  const ansTxt = opts[q.answer != null ? q.answer : 0];
  const kept = opts.filter(Boolean);
  return { ...q, options: kept, correct: Math.max(0, kept.indexOf(ansTxt)) };
}

/* v277: 段落照片切片——只存裁切範圍 {url, ar, y0, y1}（0~1 高度比例），
   不產生新圖片：CSS 高度=寬×ar×(y1-y0)、img translateY(-y0%) 顯示該帶。 */
/* v410（Alan：「取消放大功能 這很麻煩」）：拿掉整張圖的「點一下放大」。
   點圖放大原本會蓋掉整個畫面，而字本來就點得到（下面的 .grd-word 一個字一個框），
   放大反而多一層要關掉的東西，還會把「想點字卻點到空白」變成開燈箱。 */
function GrImgCrop({ img, className, onWord, onSide, sideBusy, hlRect }) {
  const y0 = img.y0 || 0;
  const y1 = img.y1 == null ? 1 : img.y1;
  const band = Math.max(0.02, y1 - y0);
  const ar = img.ar || 1.3;
  // v282: 載入前 shimmer、載完淡入。⚠ 不能用 loading="lazy"——瀏覽器會刻意延後載入，
  // 就是 Alan 抱怨「圖片要跑一小段時間」的元凶之一
  const [loaded, setLoaded] = useQM(false);
  // v287: 點字查義——OCR 字框疊在照片上（只疊這個裁切帶內的字）
  const [wdata, setWdata] = useQM(null);
  const imgRef = React.useRef(null);
  useQME(() => { if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth) setLoaded(true); }, []);
  const wkey = img.wordsId || img.wordsUrl;
  useQME(() => {
    let dead = false;
    if (wkey && onWord) grFetchWords(wkey).then(d => { if (!dead && d) setWdata(d); });
    return () => { dead = true; };
  }, [wkey, !!onWord]);
  const bandWords = (onWord && wdata && wdata.words ? wdata.words : [])
    .filter(w => { const cy = w.y + (w.h || 0) / 2; return cy >= y0 && cy <= y1; });
  return (
    /* v412: 外面多包一層 .grd-fit 專門負責「最寬可以多寬」。
       ⚠ 不能直接在 .grd-img 上面加 max-width：它的高度是 padding-bottom 百分比撐出來的，
         而百分比是對「外層的寬度」算的，不是對自己——加了 max-width 只會讓它變窄卻一樣高
         （實測 731×553，比例整個跑掉）。包一層之後百分比就是對這一層算，比例才對。
       --gr-ar ＝ 這一張（裁切後）的長寬比，CSS 用它由高度反推最大寬度。 */
    <div className="grd-fit" style={{ '--gr-ar': (ar * band) }}>
    <div className={'grd-img' + (loaded ? ' loaded' : '') + (className ? ' ' + className : '')}
      style={{ paddingBottom: (ar * band * 100) + '%' }}>
      <img ref={imgRef} src={img.url} style={{ transform: `translateY(-${y0 * 100}%)` }}
        alt="文章段落" decoding="async" onLoad={() => setLoaded(true)}/>
      {bandWords.map((w, i) => (
        <button key={i} className="grd-word" aria-label={`查 ${w.t}`}
          style={{ left: (w.x * 100) + '%', top: (((w.y - y0) / band) * 100) + '%', width: (w.w * 100) + '%', height: ((w.h / band) * 100) + '%' }}
          onClick={(e) => { e.stopPropagation(); onWord(w.t, e); }}/>
      ))}
      {/* v301: 逐字朗讀高亮框——照片段落唸到哪個字就框起來 */}
      {hlRect && (
        <div className="grd-hlbox" aria-hidden="true"
          style={{ left: (hlRect.x * 100) + '%', top: (((hlRect.y - y0) / band) * 100) + '%', width: (hlRect.w * 100) + '%', height: ((hlRect.h / band) * 100) + '%' }}/>
      )}
      {/* v290: 附註框的 🔊 ——點了單獨聽這一塊（caption/圖說） */}
      {(onSide ? (img.readRects || []) : [])
        .filter(r => r.kind === 'side')
        .filter(r => { const cy = r.y + r.h / 2; return cy >= y0 && cy <= y1; })
        .map((r, i) => {
          const busy = sideBusy && sideBusy === (r.x.toFixed(4) + ',' + r.y.toFixed(4));
          return (
            <button key={'sd' + i} className={'grd-side-btn' + (busy ? ' busy' : '')} title="聽這一塊" disabled={busy}
              style={{ left: `calc(${Math.min(r.x + r.w, 0.99) * 100}% - 26px)`, top: (((r.y - y0) / band) * 100) + '%' }}
              onClick={(e) => { e.stopPropagation(); onSide(r); }}>{busy ? '⏳' : '🔊'}</button>
          );
        })}
    </div>
    </div>
  );
}

// v282: 把整篇文章的圖片預先抓下來（intro 停留時就開始）——翻頁時圖幾乎都已在快取
function grPreloadImgs(item) {
  const urls = [...new Set(grSegs(item).map(s => s.img && s.img.url).filter(Boolean))];
  urls.forEach(u => { const im = new Image(); im.src = u; });
  // v287: 順便預抓 OCR 單字檔（點字查義＋照片朗讀）
  grSegs(item).forEach(s => { if (s.img && (s.img.wordsId || s.img.wordsUrl)) grFetchWords(s.img.wordsId || s.img.wordsUrl); });
}

// v290: 行是否落在框內（主文/附註框選；舊資料沒 x 就只看 y）
function grLineInRect(l, r) {
  if (l.y < r.y || l.y > r.y + r.h) return false;
  if (l.x == null) return true;
  return (l.x + (l.w || 0)) > r.x && l.x < r.x + r.w;
}

// v287: OCR 單字檔快取（{words:[{t,x,y,w,h}], lines:[{t,y}]}，座標＝整張圖比例）
const grWordsCache = {};
const grSideTtsCache = {}; // v298: 附註文字 → OpenAI mp3 objectURL（真人聲音快取）
function grFetchWords(key) { // v288: grwords_* → Firestore（不經 CORS）；舊 http URL 盡力 fetch
  if (!key) return Promise.resolve(null);
  if (!grWordsCache[key]) {
    grWordsCache[key] = (window.fetchReadingWords ? window.fetchReadingWords(key) : Promise.resolve(null)).catch(() => null);
  }
  return grWordsCache[key];
}

function GuidedReadingIntro({ item, onStart, resumeAt, onRestart, catItems, linkPool, onFlashcards, blockedBy }) {
  const segs = grSegs(item);
  const finalN = grFinalQs(item).length;
  const total = grTotalQ(item);
  const hasShort = segs.some(s => grValidQs(s).some(q => q.kind === 'short')) || grFinalQs(item).some(q => q.kind === 'short');
  useQME(() => { grPreloadImgs(item); }, [item && item.id]); // 停在說明頁時就先抓圖
  // v286: 綁定單字卡——先練文章單字再開始讀（Alan 要的流程）
  const linkedFc = item.linkedFlashcardId
    ? ((linkPool && linkPool.length ? linkPool : (catItems || []))
        .find(it => it.id === item.linkedFlashcardId && it.type === 'flashcard' && (it.cards || []).length > 0))
    : null;
  const must = !!blockedBy;   // v364: 設了「必須」而且還沒把學習模式跑完
  return (
    <div className={'qm-intro' + (item.grCover ? ' has-cover' : '')}>
      {item.grCover
        ? <img className="gr-cover" src={item.grCover} alt="" decoding="async" />   /* v787：有封面就用封面，沒有才用 📖 */
        : <div className="qm-intro-icon">📖</div>}
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{segs.length > 1 ? `${segs.length} 段文章 · ` : ''}{total ? `${total} 題` : '純閱讀 · 沒有題目'}</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>📖</span><span>{!total ? (segs.length > 1 ? '一次讀一段——「下一頁」換下一段，「上一頁」可以回去重看' : '把文章讀完，按「完成閱讀」就結束') : (segs.length > 1 ? '一次讀一段——「下一頁」接著回答這段的問題，「上一頁」可以回去重看' : '讀完文章按「下一頁」，再回答問題')}</span></div>
        {total > 0 && <div className="qm-intro-rule-row"><span>👀</span><span>答題時忘了內容，按「回頭看文章」就能再看一次</span></div>}
        {finalN > 0 && <div className="qm-intro-rule-row"><span>📚</span><span>全部讀完後，還有 {finalN} 題整篇文章的綜合題</span></div>}
        <div className="qm-intro-rule-row"><span>⭐</span><span>{!total ? '這一份沒有題目——讀完就算完成' : hasShort ? '選擇題自動改分；簡答題 AI 批改' : '答對加一分，答錯會告訴你正確答案'}</span></div>
      </div>
      <div className="qm-intro-btns">
        {linkedFc && onFlashcards ? (
          <div className={'qm-intro-fc-group' + (must ? ' must' : '')}>
            {must && <div className="qm-fcb-must">先把單字練熟再讀文章 · 完成「📖 學習」就會解鎖</div>}
            <button className={'qm-fcb' + (must ? ' must' : '')} onClick={() => onFlashcards(linkedFc)}>
              <span className="qm-fcb-ico" aria-hidden="true">🃏</span>
              <span className="qm-fcb-text">
                <b>先練習本文章單字</b>
                <span>{linkedFc.title} · {(linkedFc.cards || []).length} 張</span>
              </span>
              <span className="qm-fcb-arrow" aria-hidden="true">→</span>
            </button>
          </div>
        ) : null}
        <button className="qm-btn primary" onClick={onStart} disabled={must}
          title={must ? '先完成上面的單字卡（學習模式）才能開始讀' : undefined}>
          {must ? '🔒 先練完單字卡才能開始' : (resumeAt ? `▶ 繼續上一次 · 從第 ${resumeAt + 1} 題 →` : '開始閱讀 · Start →')}
        </button>
        {resumeAt && onRestart ? (
          <button className="qm-btn secondary" onClick={onRestart}>↻ 重新開始</button>
        ) : null}
        {resumeAt ? <div className="qm-intro-resume">上次做到一半，進度已幫你保留 ✓</div> : null}
      </div>
    </div>
  );
}

// v301: 逐字朗讀高亮——把一段文字切成 token（word / 非word），每個 word 依長度＋標點停頓
// 給一個「時間權重」。播放時用 目前秒數/總長 的比例，回推現在唸到第幾個 word。
function grBuildWordModel(text) {
  const s = String(text || '');
  const tokens = [];
  const re = /[A-Za-z0-9][A-Za-z0-9'’\-]*/g;
  let last = 0, m;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) tokens.push({ text: s.slice(last, m.index), isWord: false });
    tokens.push({ text: m[0], isWord: true });
    last = m.index + m[0].length;
  }
  if (last < s.length) tokens.push({ text: s.slice(last), isWord: false });
  const weights = [];
  let wi = 0;
  tokens.forEach((t, idx) => {
    if (!t.isWord) return;
    t.wi = wi++;
    let w = t.text.length + 1;
    const nxt = tokens[idx + 1];
    if (nxt && !nxt.isWord) {
      if (/[.!?]/.test(nxt.text)) w += 6;
      else if (/[,;:—–]/.test(nxt.text)) w += 3;
    }
    weights.push(w);
  });
  const cumEnd = []; let acc = 0;
  weights.forEach(w => { acc += w; cumEnd.push(acc); });
  return { tokens, count: weights.length, total: acc || 1, cumEnd };
}
function grWordAtFraction(model, f) {
  if (!model || !model.count) return -1;
  const target = Math.max(0, Math.min(1, f)) * model.total;
  for (let i = 0; i < model.cumEnd.length; i++) { if (target < model.cumEnd[i]) return i; }
  return model.count - 1;
}
// v301: 照片段落的逐字模型——直接吃 grReadWordsFrom 回來的字物件清單（跟 TTS 文字同一套）
function grWeightWords(words) {
  const weights = (words || []).map(w => {
    const t = String(w.r || w.t || '');
    let x = t.replace(/[^A-Za-z0-9]/g, '').length + 1;
    if (/[.!?]["'”’)]?$/.test(t)) x += 6; else if (/[,;:—–]$/.test(t)) x += 3;
    return x;
  });
  const cumEnd = []; let acc = 0; weights.forEach(w => { acc += w; cumEnd.push(acc); });
  return { count: weights.length, total: acc || 1, cumEnd };
}

function GuidedReadingPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const segs     = useQMM(() => grSegs(item), [item]);
  const segQs    = useQMM(() => segs.map(s => grValidQs(s)), [segs]);
  const finalQs  = useQMM(() => grFinalQs(item), [item]);
  const segTotal = useQMM(() => segQs.reduce((n, qs) => n + qs.length, 0), [segQs]);
  const total    = segTotal + finalQs.length;

  /* v283: 翻頁式流程——「文章頁」讀完按「完成閱讀」→「問題頁」
     一題一題答（可展開「回頭看文章」）→ 下一段文章頁 → … → 綜合題過場 → 綜合題 → 完成 */
  const [segIdx, setSegIdx]     = useQM(0);
  const [mode, setMode]         = useQM('read');  // 'read' | 'quiz' | 'final-intro' | 'final'
  const [qIdx, setQIdx]         = useQM(0);
  const [res, setRes]           = useQM({});      // 全域題序 -> { pts }
  const [selected, setSelected] = useQM(null);
  const [answer, setAnswer]     = useQM('');
  const [feedback, setFeedback] = useQM('');
  const [grErr,    setGrErr]    = useQM(''); // v306: 分段閱讀簡答批改失敗（不計分、可重送）
  const [checking, setChecking] = useQM(false);
  const [peek, setPeek]         = useQM(false);   // 答題頁展開「回頭看文章」
  /* v736（Alan：「加放大看按鈕」）：橫式時照片要塞進一個畫面，字太小——放大成卡片寬往下滑著讀。
     記在這台裝置上，翻頁後維持，再按一次縮回整頁。
     v791（Alan：「能不能左右放大，不要這麼小」）：改成預設就是放大，按「縮回整頁」才回到一畫面。 */
  const [readZoom, setReadZoom] = useQM(() => { try { return localStorage.getItem('alan-read-zoom') !== '0'; } catch (e) { return true; } });
  const toggleReadZoom = () => setReadZoom(z => { try { localStorage.setItem('alan-read-zoom', z ? '0' : '1'); } catch (e) {} return !z; });
  const maxSegRef = React.useRef(0);              // v411: 讀到最遠的那一段（往回讀時圓點不倒退）
  const [done, setDone]         = useQM(false);
  const [dict, setDict]         = useQM(null);    // v287: 點字查義 {word, text|null}
  const [speaking, setSpeaking] = useQM(false);   // v287: 朗讀中
  const [ttsText, setTtsText]   = useQM('');      // v287: 這一段可朗讀的文字（文字段落或 OCR）
  const [readRate, setReadRate] = useQM(() => {   // v293: 朗讀速度（放慢＝更自然）——記住學生的選擇
    const v = parseFloat(localStorage.getItem('alan-read-rate') || '');
    return (v >= 0.5 && v <= 1) ? v : 0.8;
  });
  const [activeWord, setActiveWord] = useQM(-1); // v301: 逐字朗讀高亮——目前唸到第幾個字
  const [readWords, setReadWords]   = useQM([]); // v301: 照片段落的 OCR 讀字清單（含座標，給逐字高亮）
  // 文字段落的逐字模型；照片段落改用 readWords 建模。照片/文字擇一有效。
  const wordModel  = useQMM(() => grBuildWordModel((segs[segIdx] && segs[segIdx].text) || ''), [segIdx, segs]);
  const photoModel = useQMM(() => grWeightWords(readWords), [readWords]);
  const activeModel = wordModel.count ? wordModel : photoModel;
  const wrongsRef = React.useRef([]);
  // v392: 自動跳題改用共用的 useAutoNext（原本的 autoRef 由 hook 內部保管，unmount 也會自己清）
  const { scheduleAuto, clearAuto } = useAutoNext();
  const topRef    = React.useRef(null);
  const audioRef  = React.useRef(null);   // v289: 課文音檔——掛在翻頁容器外，換段不重置進度
  const segAudioRef = React.useRef(null); // v293: 每段 AI 音檔——同樣要套用朗讀速度
  const sideAudioRef = React.useRef(null);// v298: 附註 OpenAI 真人聲音播放
  const [sideBusy, setSideBusy] = useQM(null); // v298: 哪個附註框正在載入語音（顯示 ⏳）
  const speakStopRef = React.useRef(null);// v293: 逐句朗讀的中止函式

  // v289: 進答題/綜合題就暫停音檔（讀下一段時從剛才的位置繼續）
  useQME(() => {
    if (mode !== 'read' && audioRef.current && !audioRef.current.paused) audioRef.current.pause();
  }, [mode]);

  // v293: 朗讀速度——套到課文音檔＋每段 AI 音檔（保留原音色，只放慢節奏，唸起來更自然）。
  const applyRate = (el) => {
    if (!el) return;
    try { el.playbackRate = readRate; } catch (e) {}
    try { el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true; } catch (e) {}
  };
  useQME(() => {
    applyRate(audioRef.current);
    applyRate(segAudioRef.current);
    try { localStorage.setItem('alan-read-rate', String(readRate)); } catch (e) {}
  }, [readRate, mode, segIdx, item.grAudioUrl]);

  // v287: 點單字 → 唸給他聽＋AI 查中文意思（localStorage 快取，同字秒回）
  // v289: 小卡貼著被點的單字（上方空間不夠就開在下面），不再固定頁尾
  const openWord = (w, ctx, evt) => {
    const word = String(w || '').replace(/^[^A-Za-z'’-]+|[^A-Za-z'’-]+$/g, '');
    if (!word) return;
    if (window.speakText) (window.speakTTS || window.speakText)(word);
    let pos = null;
    try {
      const el = evt && (evt.currentTarget || evt.target);
      const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (r) {
        const vw = window.innerWidth, vh = window.innerHeight;
        const half = Math.min(170, vw / 2 - 12);
        const above = r.bottom > vh - 250;
        pos = {
          x: Math.min(Math.max(r.left + r.width / 2, half + 12), vw - half - 12),
          y: above ? Math.max(12, r.top - 10) : Math.min(vh - 12, r.bottom + 10),
          above,
        };
      }
    } catch (e) {}
    setDict({ word, text: null, pos });
    if (window.lookupWord) {
      window.lookupWord(word, ctx || '').then(t => {
        setDict(d => (d && d.word === word) ? { ...d, text: t } : d);
      });
    }
  };

  /* ══ v412：小卡畫出來之後「量一次、超出畫面就拉回來」════════════════════
     Alan 第二次回報「字典又跑到最右邊」。v410 修掉了根因（進場動畫把 translateX(-50%)
     蓋掉），但這種「算好座標就放手」的寫法本來就很脆弱——半寬是寫死的 170、
     沒有考慮 iPad 雙指放大之後的可視範圍、往上開的時候也可能整張衝出畫面上緣，
     任何一個估錯就是一張看不完整的卡片。
     改成不再靠預測：畫出來之後量它真正的位置，哪一邊出界就往回推多少。
     ⚠ 用 margin 推，不要動 transform——transform 是置中用的，動了又會變成另一個 bug。
     ⚠ 要量兩次（字查回來之前／之後）：內容變多會把卡片撐高，所以 deps 有 dict.text。 */
  const popRef = React.useRef(null);
  useQML(() => {
    const el = popRef.current;
    if (!el || !dict) return;
    el.style.marginLeft = ''; el.style.marginTop = '';      // 先歸零再量，不然會疊加
    const vv = window.visualViewport;
    const vw = (vv && vv.width) || window.innerWidth;
    const vh = (vv && vv.height) || window.innerHeight;
    const ox = (vv && vv.offsetLeft) || 0, oy = (vv && vv.offsetTop) || 0;
    const M = 8;                                            // 邊緣至少留 8px
    const r = el.getBoundingClientRect();
    let dx = 0, dy = 0;
    if (r.right > ox + vw - M) dx = (ox + vw - M) - r.right;
    if (r.left + dx < ox + M)  dx = (ox + M) - r.left;       // 左邊優先（寧可右邊被切也要看得到開頭）
    if (r.bottom > oy + vh - M) dy = (oy + vh - M) - r.bottom;
    if (r.top + dy < oy + M)   dy = (oy + M) - r.top;
    if (dx) el.style.marginLeft = Math.round(dx) + 'px';
    if (dy) el.style.marginTop  = Math.round(dy) + 'px';
  }, [dict && dict.word, dict && dict.text]);

  // v289: 點小卡以外的地方就關掉（點別的單字＝換字，不算關）
  useQME(() => {
    if (!dict) return;
    const close = (e) => {
      if (e.target && e.target.closest && e.target.closest('.gr-word-pop, .grd-tword, .grd-word')) return;
      setDict(null);
    };
    const t = setTimeout(() => window.addEventListener('click', close), 0);
    return () => { clearTimeout(t); window.removeEventListener('click', close); };
  }, [dict && dict.word]);

  // v287: 朗讀——文字段落直接唸；照片段落唸 OCR 行（只唸這個裁切帶內的）
  const stopSpeak = () => {
    if (speakStopRef.current) { try { speakStopRef.current(); } catch (e) {} speakStopRef.current = null; }
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    setSpeaking(false);
    setActiveWord(-1); // v301: 停止朗讀＝清掉逐字高亮
  };
  useQME(() => {
    if (segIdx > maxSegRef.current) maxSegRef.current = segIdx;   // v411
    let dead = false;
    stopSpeak();
    setTtsText('');
    setReadWords([]);
    setActiveWord(-1); // 換段/換模式＝重置高亮
    if (mode !== 'read' || !segs[segIdx]) return;
    const seg = segs[segIdx];
    if ((seg.text || '').trim()) { setTtsText(seg.text); return; }
    if (seg.img && (seg.img.wordsId || seg.img.wordsUrl)) {
      grFetchWords(seg.img.wordsId || seg.img.wordsUrl).then(d => {
        if (dead || !d) return;
        const zy0 = seg.img.y0 || 0, zy1 = seg.img.y1 == null ? 1 : seg.img.y1;
        const main = (seg.img.readRects || []).find(r => r.kind === 'main'); // v290: 有框主文就只唸主文
        const t = window.grReadTextFrom(d, zy0, zy1, main || null); // v292: 字層級過濾（行會跨欄）
        if (t.trim()) setTtsText(t);
        // v301: 同一套過濾拿「有座標的字」——照片段落逐字高亮
        /* v453：逐字高亮與朗讀文字要來自**同一份**字清單，第 N 個字才會對到第 N 個框。
           以前朗讀文字另外走 grReadTextFrom（沒框選朗讀區域時甚至是整行的資料），
           兩邊字序不同 → 高亮從第一個字就開始偏（Alan：「完全沒有跟著語速」）。 */
        const ws = window.grReadWordsFrom ? window.grReadWordsFrom(d, zy0, zy1, main || null) : [];
        setReadWords(ws);
        if (ws.length && window.grWordsText) { const wt = window.grWordsText(ws); if (wt.trim()) setTtsText(wt); }
      });
    }
    return () => { dead = true; };
  }, [segIdx, mode]);

  /* ══ v410：進到一段就先在背景把「聲音」與「字典」暖好 ══════════════════════
     Alan：「點下去 聲音很慢才出來 以及字典功能也很慢」。
     查下去發現分段閱讀從頭到尾就沒有做過預抓——單字卡、聽寫、配對連線都有
     （都呼叫 window.prefetchTts），只有這裡沒有。所以每點一個字都是一次冷的來回：
       · 語音：跟 Worker 要 MP3，實測 1.3~2.3 秒
       · 字典：問 AI，約 1.8 秒
     進到一段就先把這一段值得暖的字暖起來，真的點下去多半已經是現成的（約 1ms）。
     ⚠ 三個節制：① 慢 600ms 再開始，先把頻寬讓給圖片與 OCR
                 ② 只暖「值得暖的字」（readWorthyWords 濾掉 the/and/was 這種）
                 ③ 換段一定要把還沒跑完的收掉，不然翻頁翻很快會有好幾段一起搶頻寬 */
  useQME(() => {
    if (mode !== 'read' || !segs[segIdx]) return;
    const seg = segs[segIdx];
    let dead = false, cancelDict = null;
    const warm = (raw) => {
      if (dead || !window.readWorthyWords) return;
      const list = window.readWorthyWords(raw, 0);
      if (!list.length) return;
      // 語音一個字就是一個 MP3，抓太多是浪費頻寬 → 只暖前 40 個；字典便宜，放到 60
      if (window.prefetchTts)  { try { window.prefetchTts(list.slice(0, 40)); } catch (e) {} }
      if (window.prefetchDict) { try { cancelDict = window.prefetchDict(list, { limit: 60 }); } catch (e) {} }
    };
    // 一段的字：貼上的文字直接切；照片段落用 OCR 的字（只取這個裁切帶內的）
    const wordsOf = (sg) => {
      const txt = (sg.text || '').trim();
      if (txt) return Promise.resolve(txt.match(/[A-Za-z'\u2019-]{2,}/g) || []);
      const key = sg.img && (sg.img.wordsId || sg.img.wordsUrl);
      if (!key) return Promise.resolve([]);
      return grFetchWords(key).then(d => {
        if (!d || !d.words) return [];
        const y0 = sg.img.y0 || 0, y1 = sg.img.y1 == null ? 1 : sg.img.y1;
        return d.words.filter(w => { const cy = w.y + (w.h || 0) / 2; return cy >= y0 && cy <= y1; }).map(w => w.t);
      }).catch(() => []);
    };
    // v411: 600ms → 250ms。字典改成批次之後請求數少很多，不會再跟圖片搶連線
    const t = setTimeout(() => {
      if (dead) return;
      wordsOf(seg).then(ws => warm(ws));
    }, 250);
    /* v411：順便把「下一段」也暖起來——現在有上一頁／下一頁，翻頁很快，
       等翻過去才開始暖就等於每一段都要再等一次。等這一段暖得差不多了再開始。 */
    const nextSeg = segs[segIdx + 1];
    const t2 = nextSeg ? setTimeout(() => {
      if (dead) return;
      wordsOf(nextSeg).then(ws => {
        if (dead || !window.readWorthyWords) return;
        const list = window.readWorthyWords(ws, 0);
        if (!list.length) return;
        if (window.prefetchTts)  { try { window.prefetchTts(list.slice(0, 40)); } catch (e) {} }
        if (window.prefetchDict) { try { window.prefetchDict(list, { limit: 60 }); } catch (e) {} }
      });
    }, 5000) : null;
    return () => {
      dead = true; clearTimeout(t); if (t2) clearTimeout(t2);
      /* 這一段的預抓：學生已經離開，沒跑完的就別花錢了。
         ⚠ 但「下一段」的那一份刻意不取消——會啟動它就表示學生在這一段待了 5 秒以上，
            接下來多半就是翻過去，取消掉等於白暖一場、翻過去還要再要一次。 */
      if (cancelDict) cancelDict();
    };
  }, [segIdx, mode]);

  // v293: 瀏覽器朗讀的語速——跟著學生選的速度，但夾在語音合成聽起來自然的範圍內
  const speechRate = () => Math.max(0.7, Math.min(0.95, readRate));

  // v290: 附註（side 框）——學生點照片上的 🔊 單獨聽那一塊
  // v298: 附註（side 框）也改用 OpenAI 真人聲音——打 Worker /tts 拿 mp3 播放（快取＋載入中⏳），
  // 失敗才退回瀏覽器語音，所以一定有聲音。
  const speakSideRect = async (img2, rect) => {
    const d = await grFetchWords(img2.wordsId || img2.wordsUrl);
    if (!d) return;
    const t = window.grReadTextFrom(d, 0, 1, rect); // v292: 字層級——附註框也拆得乾淨
    if (!t.trim()) return;
    const key = rect.x.toFixed(4) + ',' + rect.y.toFixed(4);
    if (sideAudioRef.current) { try { sideAudioRef.current.pause(); } catch (e) {} }
    try {
      let url = grSideTtsCache[t];
      if (!url) {
        setSideBusy(key);
        const blob = await window.generateTtsAudio(t); // Worker /tts → mp3 Blob
        url = URL.createObjectURL(blob);
        grSideTtsCache[t] = url;
      }
      const a = sideAudioRef.current || (sideAudioRef.current = new Audio());
      a.src = url; applyRate(a);
      a.onloadedmetadata = () => applyRate(a);
      await a.play();
    } catch (e) {
      if (window.speakSentences) window.speakSentences(t, { rate: speechRate() }); // 退回瀏覽器語音
    } finally { setSideBusy(null); }
  };

  // v293: 逐句朗讀——遇標點停頓、放慢語速，比一口氣唸完自然許多
  const speakSeg = () => {
    if (!window.speechSynthesis || !ttsText) return;
    if (speaking) { stopSpeak(); return; }
    setSpeaking(true);
    speakStopRef.current = window.speakSentences(ttsText, {
      rate: speechRate(),
      // v453：直接用「唸到第幾個字」（speakSentences 由 onboundary 的字元位置換算），
      //       比 v301 的「整段字元比例 → 加權反推」準得多；沒有 onWord 的舊路徑才退回比例。
      onWord: (i2) => setActiveWord(i2),
      onDone: () => { speakStopRef.current = null; setSpeaking(false); setTimeout(() => setActiveWord(-1), 500); },
    });
  };

  // v301: MP3 課文音檔——用 目前秒數/總長 的比例回推唸到第幾個字（closed-loop，比較準）。
  // ⚠ 整篇音檔(item.grAudioUrl)只有「單段文章」時對得上（多段時音檔橫跨全部，不逐字亮）。
  const onSegAudioTime = (el) => {
    if (!el || !activeModel.count || !el.duration || !isFinite(el.duration)) return;
    setActiveWord(grWordAtFraction(activeModel, el.currentTime / el.duration));
  };
  const onWholeAudioTime = (el) => { if (segs.length === 1) onSegAudioTime(el); };
  const onAudioEnd = () => { if (activeModel.count) { setActiveWord(activeModel.count - 1); setTimeout(() => setActiveWord(-1), 600); } };

  // v293: 朗讀速度小控制——放在音檔旁，學生可再調慢／回原速（記住選擇）
  const speedCtl = () => (
    <div className="gr-rate" role="group" aria-label="朗讀速度">
      <span className="gr-rate-cap">速度</span>
      {[['🐢 慢', 0.7], ['適中', 0.8], ['原速', 1]].map(([lab, r]) => (
        <button key={r} type="button"
          className={'gr-rate-btn' + (Math.abs(readRate - r) < 0.02 ? ' on' : '')}
          onClick={() => setReadRate(r)}>{lab}</button>
      ))}
    </div>
  );

  useQME(() => {
    const r = getResume(progressKey, total);
    if (r && r.gr && typeof r.gr.segIdx === 'number') {
      setSegIdx(Math.min(r.gr.segIdx, Math.max(0, segs.length - 1)));
      setMode(r.gr.mode === 'final' && finalQs.length
        ? 'final'
        : (r.gr.mode === 'final-intro' && finalQs.length
          ? 'final-intro'
          : (r.gr.mode === 'quiz' ? 'quiz' : 'read')));
      setQIdx(r.gr.qIdx || 0);
      setRes(r.gr.res || {});
      wrongsRef.current = Array.isArray(r.gr.wrongs) ? r.gr.wrongs : [];
    }
    return () => {
      clearAuto(); // v392
      if (speakStopRef.current) { try { speakStopRef.current(); } catch (e) {} speakStopRef.current = null; }
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    };
  }, []);

  // 每翻一頁（換段落或換模式）捲回頁頂
  useQME(() => {
    if (topRef.current && topRef.current.scrollIntoView) topRef.current.scrollIntoView({ block: 'start' });
  }, [segIdx, mode]);

  // v282: 圖片預載——進播放器就把整篇的圖抓齊，翻頁不再等圖
  useQME(() => { grPreloadImgs(item); }, [item && item.id]);

  const curQs = mode === 'final' ? finalQs : (segQs[segIdx] || []);
  const gIdxOf = (si, qi) => segQs.slice(0, si).reduce((n, qs) => n + qs.length, 0) + qi;
  const curGIdx = mode === 'final' ? segTotal + qIdx : gIdxOf(segIdx, qIdx);
  const answered = Object.keys(res).length;
  const score = Object.values(res).reduce((s, r) => s + (r.pts || 0), 0);
  /* v392: 這一題答完就直接進結果頁嗎？（＝按鈕寫「完成 ✦」的那一題）
     最後一題一律不自動跳，讓學生自己按。 */
  const isLastQ = qIdx + 1 >= curQs.length
    && (mode === 'final' || (segIdx + 1 >= segs.length && !finalQs.length));

  const resetQState = () => { setSelected(null); setAnswer(''); setFeedback(''); setPeek(false); };

  const savePosition = (nres, nSeg, nMode, nQ) => {
    const count = Object.keys(nres).length;
    if (count < 1 || count >= total) return;
    saveResume(progressKey, {
      deck: Array.from({ length: total }, (_, i) => i),
      deckPos: count,
      uniqueTotal: total,
      gr: { segIdx: nSeg, mode: nMode, qIdx: nQ, res: nres, wrongs: wrongsRef.current },
    });
  };

  const persist = (nres) => {
    // 存「下一個未答題」的位置
    let nSeg = segIdx, nMode = mode, nQ = qIdx + 1;
    if (nMode === 'quiz' && nQ >= (segQs[nSeg] || []).length) {
      if (nSeg + 1 < segs.length) { nSeg += 1; nMode = 'read'; nQ = 0; }
      else if (finalQs.length) { nMode = 'final-intro'; nQ = 0; }
    }
    savePosition(nres, nSeg, nMode, nQ);
  };

  const finish = (nres) => {
    const finalScore = Object.values(nres).reduce((s, r) => s + (r.pts || 0), 0);
    // v287: 每段答對統計——老師後台看「哪一段全班最卡」
    const segStats = segQs.map((qs2, si) => ({
      ok: qs2.reduce((n, _, qi) => n + (((nres[gIdxOf(si, qi)] || {}).pts) || 0), 0),
      total: qs2.length,
    }));
    const grStats = { segs: segStats };
    if (finalQs.length) {
      grStats.final = {
        ok: finalQs.reduce((n, _, qi) => n + (((nres[segTotal + qi] || {}).pts) || 0), 0),
        total: finalQs.length,
      };
    }
    /* v387: 沒有題目的純閱讀＝沒有分數可言。
       這裡若照傳 score:0/total:0，saveQuizModeCompletion 會算成 0 分 → 不算完成
       （學生把 12 頁讀完卻記 0%）。無分數型一律傳 score:null，跟單字卡／上傳作業一致。 */
    saveQuizModeCompletion(progressKey, item, total > 0
      ? { doneCount: total, score: finalScore, total, wrongQuestions: wrongsRef.current, extra: { grStats } }
      : { doneCount: 1, score: null, total: 1, extra: { grStats } });
    clearResume(progressKey);
    setDone(true);
  };

  const advance = (nres) => {
    clearAuto(); // v392: 手動前進（按鈕／Enter）也要清 timer，否則會連跳兩題
    resetQState();
    if (qIdx + 1 < curQs.length) { setQIdx(qIdx + 1); return; }
    if (mode === 'final') { finish(nres); return; }
    if (segIdx + 1 < segs.length) { setSegIdx(segIdx + 1); setMode('read'); setQIdx(0); return; }
    if (finalQs.length) { setMode('final-intro'); setQIdx(0); return; }
    finish(nres);
  };

  /* ══ v411：文章頁可以往回讀（Alan：「現在都只能一路往後」）═══════════════
     ⚠ 往回讀之後再往前，不可以叫學生把答過的題目再答一次——
        會讓已經拿到的分數被第二次作答蓋掉。所以「這一段的題目答完了沒」要看 res，
        答完的就直接跳過去下一段。 */
  const segAnswered = (si) => {
    const qs = segQs[si] || [];
    return qs.every((_, k) => res[gIdxOf(si, k)] !== undefined);
  };
  const firstUnansweredQ = (si) => {
    const qs = segQs[si] || [];
    const k = qs.findIndex((_, i) => res[gIdxOf(si, i)] === undefined);
    return k < 0 ? 0 : k;
  };
  /* 讀完這一頁之後還有沒有東西——沒有才叫「完成閱讀」 */
  const moreAfterRead =
    ((segQs[segIdx] || []).length > 0 && !segAnswered(segIdx)) ||
    segIdx + 1 < segs.length ||
    finalQs.length > 0;

  const goPrevPage = () => {
    if (segIdx <= 0) return;
    clearAuto();
    resetQState();
    setSegIdx(segIdx - 1); setMode('read'); setQIdx(0);
  };

  // 「下一頁 →」／最後一頁的「✅ 完成閱讀」
  const goNextPage = () => {
    resetQState();
    if ((segQs[segIdx] || []).length && !segAnswered(segIdx)) {
      setMode('quiz'); setQIdx(firstUnansweredQ(segIdx)); return;
    }
    if (segIdx + 1 < segs.length) { setSegIdx(segIdx + 1); setMode('read'); setQIdx(0); return; }
    if (finalQs.length) { setMode('final-intro'); setQIdx(0); return; }
    finish(res);
  };

  const startFinal = () => {
    resetQState();
    savePosition(res, segIdx, 'final', 0);
    setMode('final');
    setQIdx(0);
  };

  const handlePick = (i) => {
    if (selected !== null) return;
    const q = grNormalizeQ(curQs[qIdx]);
    setSelected(i);
    const ok = i === q.correct;
    if (!ok) wrongsRef.current.push({ q: q.q, answer: q.options[q.correct] });
    const nres = { ...res, [curGIdx]: { pts: ok ? 1 : 0 } };
    setRes(nres);
    persist(nres);
    /* v392: 統一節奏——原本固定 900ms 且不管有沒有解說。
       改成沒解說 1 秒、有解說 4 秒（碰到回饋區就取消）；最後一題不自動跳。 */
    if (ok && !isLastQ) scheduleAuto(() => advance(nres), q.explain ? QM_AUTO_MS_EXPLAIN : QM_AUTO_MS_PLAIN);
  };

  const submitShort = async () => {
    if (!answer.trim() || checking || feedback) return;
    const q = curQs[qIdx];
    // 綜合題給 AI 整篇文字當依據；段落題給該段文字
    const passage = mode === 'final'
      ? segs.map(s => s.text || '').filter(Boolean).join('\n\n')
      : (segs[segIdx].text || '');
    setChecking(true);
    setGrErr('');
    const result = await window.checkShortAnswer(q.q, q.keyPoints || '', passage, answer);
    if (!gradeSucceeded(result)) { // v306: AI 連不上→不計分、不存、可重送
      setGrErr(result || 'AI 批改暫時連不上，請再送一次。');
      setChecking(false);
      return;
    }
    const stars = grExtractStars(result);
    if (stars <= 2) wrongsRef.current.push({ q: q.q, answer: q.keyPoints || '（參考 AI 回饋）' });
    const nres = { ...res, [curGIdx]: { pts: stars >= 3 ? 1 : 0 } };
    setRes(nres);
    persist(nres);
    setFeedback(result);
    setChecking(false);
  };

  // 鍵盤：文章頁 Enter／→＝下一頁、←＝上一頁；答題頁 1–4 選選項、Enter 下一題
  useQME(() => {
    const onKey = (e) => {
      /* v390 修正：同上——本來擋掉「所有按鍵 × 所有按鈕」，
         會讓學生用滑鼠點過選項之後 1~4 全部失效。只擋 Enter/空白鍵的雙重觸發。 */
      const t = e.target;
      if (done) return;
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      if ((e.key === 'Enter' || e.key === ' ') && t && t.closest && t.closest('button, a[href], [role="button"]')) return;
      if (mode === 'read') {
        // v411: 方向鍵翻頁（桌機），Enter 維持「往下一頁」
        if (e.key === 'Enter' || e.key === 'ArrowRight') goNextPage();
        else if (e.key === 'ArrowLeft') goPrevPage();
        return;
      }
      if (mode === 'final-intro') { if (e.key === 'Enter') startFinal(); return; }
      if (qIdx >= curQs.length) return;
      const q = grNormalizeQ(curQs[qIdx]);
      if (q.kind === 'short') return;
      if (selected === null && /^[1-9]$/.test(e.key)) {
        const i = Number(e.key) - 1;
        if (i < q.options.length) handlePick(i);
      } else if (selected !== null && e.key === 'Enter') {
        advance(res);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!segs.length) return (
    <div className="wp-empty">
      <div className="wp-empty-icon">📖</div>
      <div className="wp-empty-msg">尚無內容</div>
      <div className="wp-empty-sub">請在編輯模式中新增段落與問題</div>
    </div>
  );

  if (done) return (
    <div className="wp-done">
      <div className="wp-done-icon">✦</div>
      <div className="wp-done-title">Reading Complete!</div>
      <div className="wp-done-sub">讀完 {segs.length > 1 ? `${segs.length} 段文章` : '文章'}{total ? ` · 回答 ${total} 題${finalQs.length ? '（含綜合題）' : ''}` : ''}</div>
      {total > 0 && (
        <div className="wp-done-score">
          <span className="wp-done-avg">{score}</span>
          <span className="wp-done-maxstar"> / {total}</span>
        </div>
      )}
      {wrongsRef.current.length > 0 && (
        <div className="gr-done-note">答錯的 {wrongsRef.current.length} 題已經記錄下來了</div>
      )}
      <div className="qm-result-btns" style={{marginTop:20}}>
        <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask} backLabel="← 返回"/>
      </div>
    </div>
  );

  // v287: 文字段落每個英文字都可點——點了唸給他聽＋查中文意思
  // v301: 每個字包 span 並帶「word 索引」——朗讀到哪個字就亮起來（gr-hw-*）；其餘變淡。
  //       word 的切法要跟 grBuildWordModel 一致，索引才對得上。
  const renderParas = (text, highlight) => {
    const hl = (typeof highlight === 'number' && highlight >= 0) ? highlight : null;
    let wn = -1; // 跨整段文字的 word 累計索引
    return String(text || '').split(/\n+/).map(t => t.trim()).filter(Boolean)
      .map((para, i) => (
        <p key={i}>
          {para.split(/([A-Za-z0-9][A-Za-z0-9'’\-]*)/g).map((tok, j) => {
            if (tok && /^[A-Za-z0-9]/.test(tok)) {
              wn += 1; const wi = wn;
              const alpha = /[A-Za-z]/.test(tok) && tok.length > 1;
              let cls = alpha ? 'grd-tword' : 'gr-plainword';
              if (hl != null) cls += ' gr-hw ' + (wi === hl ? 'gr-hw-now' : wi < hl ? 'gr-hw-done' : 'gr-hw-ahead');
              return alpha
                ? <span key={j} className={cls} onClick={(e) => openWord(tok, para, e)}>{tok}</span>
                : <span key={j} className={cls}>{tok}</span>;
            }
            return tok;
          })}
        </p>
      ));
  };

  const renderSegContent = (seg, highlight) => {
    const hl = (typeof highlight === 'number' && highlight >= 0) ? highlight : null;
    // 照片段落逐字高亮：只在「當前正在讀的這一段」且有 readWords 時，把當前字的框傳給 GrImgCrop
    const hlRect = (hl != null && seg === segs[segIdx] && readWords[hl]) ? readWords[hl] : null;
    return (
      <>
        {seg.img && seg.img.url ? (
          <GrImgCrop img={seg.img}
            onWord={(w, e) => openWord(w, '', e)} hlRect={hlRect}
            onSide={(r) => speakSideRect(seg.img, r)} sideBusy={sideBusy}/>
        ) : null}
        {(seg.text || '').trim() ? <div className="gr-seg-text">{renderParas(seg.text, highlight)}</div> : null}
      </>
    );
  };

  const renderQuestion = () => {
    const q = grNormalizeQ(curQs[qIdx]);
    return (
      <div className="gr-q" key={`q-${mode}-${segIdx}-${qIdx}`}>
        <div className="gr-q-count">問題 {qIdx + 1} / {curQs.length}</div>
        <div className="gr-q-text qm-question-swap">{q.q}</div>
        {q.kind === 'short' ? (
          <>
            <textarea
              className="qm-writing-input wp-input sa-input"
              value={answer}
              onChange={e => setAnswer(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !feedback && !checking) { e.preventDefault(); submitShort(); } }}
              placeholder="Write your answer here…"
              disabled={!!feedback}
              rows={4}
              /* v680：分段閱讀的簡答題也關掉自動校正 */
              autoCorrect="off" autoCapitalize="none" autoComplete="off" spellCheck={false}
            />
            {!feedback ? (
              <>
                {grErr && <div className="qm-grade-err">⚠ {grErr}</div>}
                <button className="qm-btn primary wp-submit" onClick={submitShort} disabled={checking || !answer.trim()}>
                  {checking ? '🤖 批改中…' : grErr ? '再送一次 →' : '送出答案 →'}
                </button>
              </>
            ) : (
              <>
                <WritingFeedback text={feedback}/>
                <button className="qm-btn primary wp-next" onClick={() => advance(res)}>
                  {qIdx + 1 >= curQs.length && (mode === 'final' || (segIdx + 1 >= segs.length && !finalQs.length)) ? '完成 ✦' : '下一題 →'}
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <div className="qm-options qm-options-swap">
              {q.options.map((opt, i) => {
                let cls = 'qm-option';
                if (selected !== null) {
                  if (i === q.correct) cls += ' correct';
                  else if (i === selected) cls += ' wrong';
                  else cls += ' dim';
                }
                return (
                  <button key={i} className={cls} onClick={() => handlePick(i)}>
                    <span className="qm-opt-letter">{['A','B','C','D'][i]}</span>
                    <span className="qm-opt-text">{opt}</span>
                  </button>
                );
              })}
            </div>
            {selected !== null && (
              /* v392: 碰到回饋區就取消倒數，學生才讀得完解說 */
              <div className="qm-feedback" role="status" aria-live="polite" aria-atomic="true"
                   onPointerDown={clearAuto} onKeyDown={clearAuto}>
                <div className={`qm-feedback-banner ${selected === q.correct ? 'correct' : 'wrong'}`}>
                  {selected === q.correct ? '✓ Correct! 答對了！' : `✗ 正解：${q.options[q.correct]}`}
                </div>
                {/* v392(D): 分段閱讀本來從頭到尾沒 render 過 explain——grNormalizeQ 用 {...q} 展開，
                    解說其實一直都在，只是沒地方顯示。現有題庫沒有解說欄位，這行等於 no-op，
                    但老師之後填的解說就有地方出現了（class 沿用既有的 .qm-explain）。 */}
                {q.explain && <div className="qm-explain">{q.explain}</div>}
                {/* v392: 答對也一律給按鈕，答錯永遠不自動跳 */}
                <QmAutoHint kind={selected !== q.correct || isLastQ ? null : (q.explain ? 'explain' : 'plain')} />
                <button className="qm-btn primary" onClick={() => advance(res)}>
                  {isLastQ ? '完成 ✦' : '下一題 →'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="gr-player" ref={topRef}>
      <div className="wp-progress-bar">
        <div className="wp-progress-fill" style={{width:`${total ? (answered/total)*100 : 0}%`}}/>
      </div>
      <div className="wp-header">
        {/* v392: 返回是四個「必須清 timer」的入口之一——不清的話學生已經離開，
            自動跳題還會在背景跑完（分段閱讀甚至可能直接記成完成） */}
        <button className="wp-back" aria-label="上一步" onClick={() => { clearAuto(); onBack(); }}>←</button>
        <span className="wp-counter">
          {mode === 'final' || mode === 'final-intro' ? '📚 綜合練習 · ' : (segs.length > 1 ? `第 ${segIdx + 1} / ${segs.length} 段 · ` : '')}
          {total ? `${answered} / ${total} 題` : ''}
        </span>
      </div>

      {/* v289: 課文音檔（課本配音）——非閱讀頁隱藏但不卸載，播放位置一路保留 */}
      {item.grAudioUrl ? (
        <div className={'gr-audio' + (mode === 'read' && !(segs[segIdx] && segs[segIdx].audioUrl) ? '' : ' hide')}>
          <span className="gr-audio-label">🎧 課文朗讀</span>
          <audio ref={audioRef} controls preload="metadata" src={item.grAudioUrl}
            onLoadedMetadata={(e) => applyRate(e.target)}
            onTimeUpdate={(e) => onWholeAudioTime(e.target)} onEnded={onAudioEnd}/>
          {speedCtl()}
        </div>
      ) : null}

      {/* v284: 換頁時整頁淡入上滑——key 換了就重播動畫 */}
      <div key={`pg-${mode}-${segIdx}`} className={'gr-page gr-page-' + (mode === 'read' ? 'read' : mode === 'final-intro' ? 'intro' : 'quiz')}>
      {mode === 'read' ? (
        /* ── 文章頁：只有這一段的內容＋「完成閱讀」── */
        <>
          {segs[segIdx].audioUrl ? (
            <div className="gr-audio gr-audio-seg">
              <span className="gr-audio-label">🎧 課文朗讀</span>
              <audio ref={segAudioRef} controls preload="metadata" src={segs[segIdx].audioUrl}
                onLoadedMetadata={(e) => applyRate(e.target)}
                onTimeUpdate={(e) => onSegAudioTime(e.target)} onEnded={onAudioEnd}/>
              {speedCtl()}
            </div>
          ) : null}
          {segs.length > 1 && (
            /* v411: 圓點看「讀到最遠哪一段」，不是「現在在第幾段」——
               不然往回讀的時候後面的點會全部熄掉，看起來像進度倒退了。 */
            <div className="gr-dots" aria-hidden="true">
              {segs.map((_, i) => (
                <span key={i} className={i === segIdx ? 'cur' : (i <= maxSegRef.current ? 'past' : '')}/>
              ))}
            </div>
          )}
          <div className={'gr-seg cur' + (readZoom && segs[segIdx].img ? ' zoom' : '')}>
            <div className="gr-read-head">
              {segs.length > 1 ? <div className="gr-seg-label">第 {segIdx + 1} 段</div> : <span/>}
              <span className="gr-read-tools">
                {segs[segIdx].img ? (
                  <button className={'gr-peek-btn gr-zoom-btn' + (readZoom ? ' on' : '')} onClick={toggleReadZoom} aria-pressed={readZoom}>
                    {readZoom ? '🔍 縮回整頁' : '🔍 放大看'}
                  </button>
                ) : null}
                {ttsText && !item.grAudioUrl && !segs[segIdx].audioUrl ? (
                  <button className={'gr-peek-btn gr-tts-btn' + (speaking ? ' on' : '')} onClick={speakSeg}>
                    {speaking ? '⏹ 停止朗讀' : '🔊 聽這一段'}
                  </button>
                ) : null}
              </span>
            </div>
            {renderSegContent(segs[segIdx], activeWord)}
            {((segs[segIdx].text || '').trim() || (segs[segIdx].img && (segs[segIdx].img.wordsId || segs[segIdx].img.wordsUrl))) ? (
              <div className="gr-tap-hint">💡 不會的單字點一下，聽發音、看意思</div>
            ) : null}
          </div>
          {/* v411（Alan：「我不要完成閱讀 改成上一頁 下一頁 只有文章結束才會完成閱讀」）*/}
          <div className="gr-continue gr-nav">
            <button className="qm-btn ghost gr-prev" onClick={goPrevPage} disabled={segIdx === 0}
              aria-label="上一頁">← 上一頁</button>
            {segs.length > 1 && <span className="gr-nav-pos">{segIdx + 1} / {segs.length}</span>}
            <button className="qm-btn primary gr-readdone" onClick={goNextPage}>
              {moreAfterRead ? '下一頁 →' : '✅ 完成閱讀'}
            </button>
          </div>
        </>
      ) : mode === 'final-intro' ? (
        /* ── 文章與綜合題之間的過場：讓學生明確知道閱讀階段已完成 ── */
        <div className="qm-intro gr-final-intro">
          <div className="qm-intro-icon">✅</div>
          <div className="qm-intro-title">已經讀完文章！</div>
          <div className="qm-intro-meta">接下來開始做綜合練習</div>
          <div className="qm-intro-rules">
            <div className="qm-intro-rule-row"><span>📚</span><span>用剛才讀完的整篇文章，完成最後 {finalQs.length} 題綜合題。</span></div>
            <div className="qm-intro-rule-row"><span>👀</span><span>忘記內容時，可以按「回頭看文章」再次查看。</span></div>
          </div>
          <div className="qm-intro-btns">
            <button className="qm-btn primary" onClick={startFinal}>開始綜合練習 →</button>
          </div>
        </div>
      ) : (
        /* ── 問題頁：一題一題答；可展開「回頭看文章」── */
        <div className="gr-seg cur">
          <div className="gr-quiz-head">
            <div className="gr-seg-label">{mode === 'final' ? '📚 綜合題 · 關於整篇文章' : `第 ${segIdx + 1} 段的問題`}</div>
            <button className="gr-peek-btn" onClick={() => setPeek(p => !p)}>
              {peek ? '收起文章 ▴' : '📖 回頭看文章 ▾'}
            </button>
          </div>
          {peek && (
            <div className="gr-peek-panel">
              {(mode === 'final' ? segs : [segs[segIdx]]).map((seg, i) => (
                <div key={i} className="gr-peek-seg">
                  {mode === 'final' && segs.length > 1 && <div className="gr-seg-label">第 {i + 1} 段</div>}
                  {renderSegContent(seg)}
                </div>
              ))}
            </div>
          )}
          {renderQuestion()}
        </div>
      )}
      </div>{/* end .gr-page */}

      {/* v287: 點字查義小卡（點單字出現；自動唸一次，可再按 🔊） */}
      {/* v787：搬到 body——外層 .qm-quiz-swap 有 transform，fixed 會變成相對它、再被 .qm-quiz-area 的捲動框切掉右半（影片裡的「破圖」） */}
      {dict && ReactDOM.createPortal(
        <div ref={popRef} className={'gr-word-pop' + (dict.pos ? ' anch' : '')} role="dialog" aria-label={`單字 ${dict.word}`}
          style={dict.pos ? { left: dict.pos.x, top: dict.pos.y, bottom: 'auto', transform: dict.pos.above ? 'translate(-50%, -100%)' : 'translateX(-50%)' } : undefined}>
          <div className="gr-word-pop-head">
            <b>{dict.word}</b>
            <button className="gr-word-say" onClick={() => window.speakText && (window.speakTTS || window.speakText)(dict.word)} title="再聽一次">🔊</button>
            <span style={{flex:1}}/>
            <button className="gr-word-x" onClick={() => setDict(null)}>✕</button>
          </div>
          <div className="gr-word-pop-body">
            {dict.text == null
              ? <span className="gr-word-loading">查詢中…</span>
              : dict.text.split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}

/* ══════════════════════════════════════════════════════
   SYLLABLE DIVISION — INTRO
══════════════════════════════════════════════════════ */
function SyllableDivIntro({ item, onStart, resumeAt, onRestart, prog }) {
  const count = (item.sdWords || []).length;
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">✂️</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{count} words · 音節切割練習</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>👀</span><span>看到單字，找出音節切割點</span></div>
        <div className="qm-intro-rule-row"><span>✂️</span><span>點擊字母之間的縫隙來切割</span></div>
        <div className="qm-intro-rule-row"><span>🔄</span><span>再點一次可以取消切割</span></div>
        <div className="qm-intro-rule-row"><span>✅</span><span>切割位置完全正確才算答對</span></div>
      </div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>
          {resumeAt ? `▶ 繼續上一次 · 從第 ${resumeAt + 1} 題 →` : '開始練習 · Start →'}
        </button>
        {resumeAt && onRestart ? (
          <button className="qm-btn secondary qm-intro-restart" onClick={onRestart}>↻ 重新開始</button>
        ) : null}
        {resumeAt ? <div className="qm-intro-resume">上次做到一半，進度已幫你保留 ✓</div> : null}
      </div>
    </div>
  );
}

/* ── Parse answer string into set of correct gap indices ── */
function parseSyllableCuts(answer) {
  // "sur/prise" → cut at gap index 2 (after letter[2], before letter[3])
  // "con/tract" → cut at gap index 2
  // "ath/let/ic" → cuts at gap index 2, 5
  // Spaces are stripped so "dis / trict" works same as "dis/trict"
  const cuts = new Set();
  let pos = 0;
  const normalized = (answer || '').replace(/\s+/g, ''); // remove all spaces
  const parts = normalized.split('/');
  for (let i = 0; i < parts.length - 1; i++) {
    pos += parts[i].length;
    cuts.add(pos - 1); // gap after letter at index (pos-1)
  }
  return cuts;
}

/* ══════════════════════════════════════════════════════
   SYLLABLE DIVISION — PLAYER
══════════════════════════════════════════════════════ */
function SyllableDivPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const words = useQMM(() => item.sdWords || [], [item.id]);
  // v265: 續做——做到第幾個字＋每個字的對錯
  const rz = useQMM(() => {
    const r = getResume(progressKey, (item.sdWords || []).length);
    return (r && Array.isArray(r.scores) && r.scores.length === r.deckPos) ? r : null;
  }, [item.id]);

  const [idx,       setIdx]       = useQM(rz ? rz.deckPos : 0);
  const [cuts,      setCuts]      = useQM(() => new Set());
  const [submitted, setSubmitted] = useQM(false);
  const [scores,    setScores]    = useQM(rz ? rz.scores.slice() : []); // true/false per word
  const [done,      setDone]      = useQM(false);
  // v392: 本來是裸 setTimeout——切對最後一個字後 650ms 內按返回，
  //       timer 仍會跑完 saveQuizModeCompletion，學生人已在單元列表
  const { scheduleAuto, clearAuto } = useAutoNext();

  const total   = words.length;
  const current = words[idx];
  const pct     = Math.round(idx / total * 100);
  const isLast  = idx + 1 >= total;

  if (!total) return (
    <div className="wp-empty">
      <div className="wp-empty-icon">✂️</div>
      <div className="wp-empty-msg">尚無單字</div>
      <div className="wp-empty-sub">請在編輯模式中新增單字與切法</div>
    </div>
  );

  const letters      = current ? current.word.replace(/\s+/g, '').split('') : [];
  const correctCuts  = current ? parseSyllableCuts(current.answer) : new Set();

  // v787: 切音節也能聽發音——按喇叭才唸（答對後不自動重唸）
  const say = () => { try { const f = window.speakTTS || window.speakText; if (f) f(current.word, { lang: 'en-US', rate: 0.82 }); } catch (e) {} };

  const toggleCut = (gapIdx) => {
    if (submitted) return;
    setCuts(prev => {
      const next = new Set(prev);
      if (next.has(gapIdx)) next.delete(gapIdx); else next.add(gapIdx);
      return next;
    });
  };

  const submit = () => {
    const isCorrect = cuts.size === correctCuts.size && [...cuts].every(c => correctCuts.has(c));
    const nextScores = [...scores, isCorrect];
    setScores(nextScores);
    if (window.playSound) window.playSound(isCorrect ? 'correct' : 'wrong');
    setSubmitted(true);
    if (isCorrect && !isLast) {
      // v258: 把最新的 scores 一起帶過去——setTimeout 裡的 next 是舊 render 的閉包，
      // 直接讀 state 會少算剛答對的最後一題（滿分被存成少一題）
      // v392: 改成可取消的 1 秒；最後一個字不自動跳，停在「✓ 切對了！」讓學生自己按
      scheduleAuto(() => next(nextScores), QM_AUTO_MS_PLAIN);
    }
  };

  const next = (scoresOverride = null) => {
    clearAuto(); // v392: 手動前進也要清 timer，否則會連跳兩題
    /* ⚠ scoresOverride 只接受陣列。這裡曾經因為 onClick={next} 把 React 的 SyntheticEvent
       傳進來（event 是 truthy），s 變成 event 物件 → s.filter is not a function 直接 crash，
       非最後一題時則把 event 存進 localStorage、整份續做進度靜默存不了。
       全檔的按鈕都已改成 onClick={() => next()}，這裡再擋一層保險。 */
    const s = Array.isArray(scoresOverride) ? scoresOverride : scores;
    if (idx + 1 >= total) {
      clearResume(progressKey); // v265
      const correct = s.filter(Boolean).length;
      // v258: 錯題記錄——切錯的單字＋正確切法
      const wrongList = words.filter((w, i) => !s[i]).map(w => ({ q: w.word, answer: w.answer || '' }));
      saveQuizModeCompletion(progressKey, item, { doneCount: total, score: correct, total, wrongQuestions: wrongList });
      setDone(true);
      return;
    }
    // v265: 每前進一題存續做進度（音節題不打亂順序，deck＝原始索引）
    saveResume(progressKey, {
      deck: words.map((_, i) => i),
      deckPos: idx + 1,
      uniqueTotal: total,
      scores: s,
    });
    setIdx(i => i + 1);
    setCuts(new Set());
    setSubmitted(false);
  };

  /* ── Done screen ── */
  if (done) {
    const correct  = scores.filter(Boolean).length;
    const finalPct = Math.round(correct / total * 100);
    const emoji    = finalPct === 100 ? '🏆' : finalPct >= 80 ? '🎉' : finalPct >= 60 ? '👍' : '💪';
    const msg      = finalPct === 100 ? 'Perfect! 全對！' : finalPct >= 80 ? 'Excellent! 非常好！' : finalPct >= 60 ? 'Good job! 繼續練習！' : 'Keep going! 多練習！';
    return (
      <div className="qm-result">
        <div className="qm-result-emoji">{emoji}</div>
        <div className="qm-result-cat-title">{item.title}</div>
        <div className="qm-result-score">
          <span className="qm-result-num">{correct}</span>
          <span className="qm-result-denom"> / {total}</span>
        </div>
        <div className="qm-result-pct">{finalPct}% correct</div>
        <div className="qm-result-msg">{msg}</div>
        <div className="sd-done-breakdown">
          {words.map((w, i) => (
            <div key={i} className="sd-done-row">
              <span className={`sd-done-icon ${scores[i] ? 'correct' : 'wrong'}`}>{scores[i] ? '✓' : '✗'}</span>
              <span className="sd-done-word">{w.word}</span>
              <span className="sd-done-answer">{w.answer || '—'}</span>
            </div>
          ))}
        </div>
        <div className="qm-result-btns">
          <button className="qm-btn secondary" onClick={() => { setIdx(0); setCuts(new Set()); setSubmitted(false); setScores([]); setDone(false); }}>
            再試一次
          </button>
          <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
        </div>
      </div>
    );
  }

  const isWordCorrect = submitted && cuts.size === correctCuts.size && [...cuts].every(c => correctCuts.has(c));

  /* ── Play screen ── */
  return (
    <div className="qm-player-shell">
      <div className="qm-player-head">
        {/* v392: 返回是四個「必須清 timer」的入口之一——否則人已回到單元列表，彩帶還在放 */}
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={() => { clearAuto(); onBack(); }}><window.Icon name="close" size={16}/></button>
        <div className="qm-player-bar-wrap">
          <div className="qm-player-bar">
            <div className="qm-player-fill" style={{width: pct + '%'}}/>
          </div>
        </div>
        <span className="qm-player-counter">{idx + 1} / {total}</span>
      </div>

      <div className="qm-question-area" style={{paddingBottom:0}}>
        <div className="qm-question-hint">
          {submitted ? (isWordCorrect ? '✓ 切對了！' : '✗ 看看正確的切割位置') : '點擊字母之間的縫隙來切割音節'}
        </div>
        <button className="qm-listen-btn sd-listen" onClick={say} title="聽這個字" aria-label="播放發音">🔊 聽發音</button>
      </div>

      {/* Interactive word display */}
      <div key={idx} className="sd-word-display qm-question-swap">
        {letters.map((letter, i) => {
          // Determine gap state after each letter (except last)
          let gapClass = '';
          let showSlash = false;
          if (i < letters.length - 1) {
            if (!submitted) {
              showSlash = cuts.has(i);
              gapClass  = cuts.has(i) ? 'cut' : '';
            } else {
              const studentCut = cuts.has(i);
              const shouldCut  = correctCuts.has(i);
              showSlash = studentCut || shouldCut;
              gapClass  = studentCut && shouldCut ? 'correct'
                        : shouldCut && !studentCut ? 'missed'
                        : studentCut && !shouldCut ? 'wrong-cut'
                        : '';
            }
          }
          return (
            <React.Fragment key={i}>
              <span className="sd-letter">{letter}</span>
              {i < letters.length - 1 && (
                <button
                  className={`sd-gap${submitted ? ' done' : ''}${gapClass ? ' ' + gapClass : ''}`}
                  onClick={() => toggleCut(i)}
                  disabled={submitted}
                  aria-label={`cut after ${letter}`}
                >
                  <span className="sd-gap-line"/>
                  {showSlash && <span className="sd-gap-slash">/</span>}
                </button>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Legend after submit */}
      {submitted && !isWordCorrect && (
        <div className="sd-legend">
          {[...correctCuts].some(c => cuts.has(c)) && <span className="sd-leg correct">✓ 切對</span>}
          {[...correctCuts].some(c => !cuts.has(c)) && <span className="sd-leg missed">/ 漏切</span>}
          {[...cuts].some(c => !correctCuts.has(c)) && <span className="sd-leg wrong-cut">/ 切錯</span>}
        </div>
      )}

      <div className="qm-feedback" style={{marginTop:16}}>
        {!submitted ? (
          <button className="qm-btn primary" onClick={submit}>
            確認 · Check →
          </button>
        ) : (
          <>
            {!isWordCorrect && (
              <div className="sd-answer-reveal">
                <span className="sd-answer-label">正確答案</span>
                <span className="sd-answer-val">{current.answer}</span>
              </div>
            )}
            {/* v392: 切對也一律給按鈕（本來只有一行「自動查看成績…」，完全沒有出口）。
                ⚠ onClick 一定要寫 () => next()——直接寫 onClick={next} 會把 SyntheticEvent
                當成 scoresOverride 傳進去，最後一題答錯按「查看成績」就會 TypeError 當掉。 */}
            {isWordCorrect && !isLast && <div className="qm-auto-next">切對了，自動下一個…</div>}
            <button className="qm-btn primary" onClick={() => next()}>
              {isLast ? '查看成績 →' : '下一個 →'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   WORD SORT — INTRO
══════════════════════════════════════════════════════ */
/* Helper: combine stem + suffix category. Strips any trailing _ from stem first. */
function makeSuffixWord(stem, cat) {
  return stem.replace(/_+$/, '') + cat.replace(/^-/, '');
}

function WordSortIntro({ item, onStart, prog }) {
  const cats       = item.sortCategories || [];
  const count      = (item.sortWords || []).length;
  const suffixMode = !!item.sortSuffixMode;
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">🗂</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{count} words · {cats.length} categories</div>
      <div className="qm-intro-rules">
        {suffixMode ? (
          <>
            <div className="qm-intro-rule-row"><span>🔤</span><span>每個單字都有底線（字根），代表字尾還沒填上</span></div>
            <div className="qm-intro-rule-row"><span>👆</span><span>點一個字根，再點你覺得正確的字尾欄位</span></div>
            <div className="qm-intro-rule-row"><span>✨</span><span>放入後字尾會自動接上去，看看對不對！</span></div>
            <div className="qm-intro-rule-row"><span>🔄</span><span>點已放入的單字可以移回重新選</span></div>
          </>
        ) : item.sortListen ? (
          <>
            <div className="qm-intro-rule-row"><span>🔊</span><span>點喇叭聽單字，這一關看不到字；點格子可以聽代表的字</span></div>
            <div className="qm-intro-rule-row"><span>👆</span><span>聲音像哪一個字，就點那一格放進去</span></div>
            <div className="qm-intro-rule-row"><span>🔄</span><span>放錯了，點一下就能拿回來再聽一次</span></div>
          </>
        ) : (
          <>
            <div className="qm-intro-rule-row"><span>👀</span><span>看清楚每個分類的名稱</span></div>
            <div className="qm-intro-rule-row"><span>👆</span><span>點一個單字，再點它所屬的欄位</span></div>
            <div className="qm-intro-rule-row"><span>🔄</span><span>點已放入的單字可以移回重選</span></div>
            <div className="qm-intro-rule-row"><span>✅</span><span>全部放完才能提交</span></div>
          </>
        )}
      </div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>
          開始分類 · Start →
        </button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   WORD SORT — PLAYER
══════════════════════════════════════════════════════ */
function WordSortPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const categories  = item.sortCategories || [];
  /* v485：欄位的小字說明（-ity → quality of…）。名稱塞不下就切掉，所以分開放。 */
  const sortHints   = item.sortHints || {};
  const suffixMode  = !!item.sortSuffixMode;
  const [redoWrongIds, setRedoWrongIds] = useQM(null); // v306+: 非 null＝只重做這些錯的（ephemeral，不覆蓋最佳成績）
  const allWords    = useQMM(() => {
    const base = shuffleArr(item.sortWords || []);
    return redoWrongIds ? base.filter(w => redoWrongIds.includes(w.id)) : base;
  }, [item.id, redoWrongIds]);

  const [placements,  setPlacements]  = useQM({}); // wordId → category
  const [selected,    setSelected]    = useQM(null); // selected wordId (in pool)
  const [submitted,   setSubmitted]   = useQM(false);
  const [done,        setDone]        = useQM(false);
  const [showAnswer,  setShowAnswer]  = useQM(false); // result screen tab

  const total     = allWords.length;
  const poolWords = allWords.filter(w => !placements[w.id]);
  const allPlaced = poolWords.length === 0;

  // Display helpers — strip trailing _ before any manipulation so teacher can type either "final" or "final_"
  const stem        = (w) => w.word.replace(/_+$/, '');
  /* v815 聽音分類：作答時只看得到喇叭和號碼，交卷後才看到字 */
  const listen      = !!item.sortListen;
  const say         = (t) => { try { (window.speakTTS || window.speakText)(t, { lang: 'en-US', rate: 0.82 }); } catch (e) {} };
  const earLabel    = (w) => '🔊 ' + (allWords.indexOf(w) + 1);
  useQME(() => { if (listen && window.prefetchTts) window.prefetchTts((item.sortWords || []).map(w => w.word)); }, [item.id]);
  const poolLabel   = (w) => listen ? earLabel(w) : suffixMode ? stem(w) + '_' : w.word;
  const placedLabel = (w, cat) => listen ? earLabel(w) : suffixMode ? makeSuffixWord(stem(w), cat) : w.word;
  const resultLabel = (w, cat) => suffixMode ? makeSuffixWord(stem(w), cat) : w.word;

  const wordsInCat = (cat) => allWords.filter(w => placements[w.id] === cat);

  const clickPoolWord = (wordId) => {
    if (submitted) return;
    if (listen) { say((allWords.find(w => w.id === wordId) || {}).word); setSelected(wordId); return; }
    setSelected(prev => prev === wordId ? null : wordId);
  };

  const clickPlacedWord = (wordId) => {
    if (submitted) return;
    setPlacements(prev => { const p = {...prev}; delete p[wordId]; return p; });
    if (listen) { say((allWords.find(w => w.id === wordId) || {}).word); setSelected(wordId); return; }
    setSelected(null);
    if (window.playSound) window.playSound('match');
  };

  const clickCategory = (cat) => {
    if (listen && !submitted && !selected && /^[a-z]+$/i.test(cat)) { say(cat); return; }   // 沒選單字時點格子＝聽代表字
    if (submitted || !selected) return;
    setPlacements(prev => ({ ...prev, [selected]: cat }));
    setSelected(null);
    if (window.playSound) window.playSound('match');
  };

  const submit = () => {
    let correct = 0;
    allWords.forEach(w => {
      if (placements[w.id] === w.category) correct++;
    });
    // v258: 錯題記錄——放錯欄位的單字＋正確答案（字尾模式記完整單字，一般模式記正確分類）
    const wrongList = allWords
      .filter(w => placements[w.id] !== w.category)
      .map(w => ({
        q: suffixMode ? stem(w) + '_' : w.word,
        answer: suffixMode ? makeSuffixWord(stem(w), w.category) : w.category,
      }));
    // v306+: 只重做錯的那一輪不寫入完成紀錄（避免用子集題數覆蓋最佳成績）
    if (!redoWrongIds) saveQuizModeCompletion(progressKey, item, { doneCount: total, score: correct, total, wrongQuestions: wrongList });
    if (correct !== total && window.playSound) window.playSound('wrong');   // 全對的慶祝交給結果頁的 QmCelebrate
    setSubmitted(true);
  };

  /* ── After submit: check screen ── */
  if (submitted && !done) {
    const correct  = allWords.filter(w => placements[w.id] === w.category).length;
    const finalPct = Math.round(correct / total * 100);
    const allRight = correct === total;

    const colCount = `repeat(${Math.min(categories.length, 4)}, 1fr)`;

    return (
      <QmCelebrate pct={finalPct}>
      <div className="ws-result">
        {/* Score header */}
        <div className="ws-result-head">
          <span className="ws-result-emoji">{allRight ? '🏆' : finalPct >= 70 ? '🎉' : '💪'}</span>
          <span className="ws-result-score">{correct} / {total}</span>
          <span className="ws-result-pct">{finalPct}%</span>
        </div>

        {/* Tab toggle */}
        <div className="ws-result-tabs">
          <button
            className={`ws-result-tab${!showAnswer ? ' active' : ''}`}
            onClick={() => setShowAnswer(false)}
          >你的答案</button>
          <button
            className={`ws-result-tab${showAnswer ? ' active' : ''}`}
            onClick={() => setShowAnswer(true)}
          >✅ 正確答案</button>
        </div>

        {/* Student's answer view */}
        {!showAnswer && (
          <div className="ws-grid" style={{gridTemplateColumns: colCount}}>
            {categories.map(cat => (
              <div key={cat} className="ws-col">
                <div className="ws-col-head">{cat}{sortHints[cat] ? <span className="ws-col-hint">{sortHints[cat]}</span> : null}</div>
                <div className="ws-col-body">
                  {allWords.filter(w => w.category === cat).map(w => {
                    const placed = placements[w.id] === cat;
                    return (
                      <div key={w.id} className={`ws-word-chip result ${placed ? 'correct' : 'missing'}`}>
                        {placed ? '✓' : '✗'} {resultLabel(w, cat)}
                      </div>
                    );
                  })}
                  {allWords.filter(w => placements[w.id] === cat && w.category !== cat).map(w => (
                    <div key={w.id + '_wrong'} className="ws-word-chip result wrong">
                      ✗ {resultLabel(w, cat)}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Correct answer view */}
        {showAnswer && (
          <div className="ws-grid" style={{gridTemplateColumns: colCount}}>
            {categories.map(cat => (
              <div key={cat} className="ws-col">
                <div className="ws-col-head">{cat}{sortHints[cat] ? <span className="ws-col-hint">{sortHints[cat]}</span> : null}</div>
                <div className="ws-col-body">
                  {allWords.filter(w => w.category === cat).map(w => (
                    <div key={w.id} className="ws-word-chip result correct">
                      ✓ {resultLabel(w, cat)}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Buttons — equal size */}
        <div className="ws-result-btns">
          {!allRight && (
            <button className="qm-btn secondary ws-result-btn"
              onClick={() => {
                const wrongIds = allWords.filter(w => placements[w.id] !== w.category).map(w => w.id);
                setRedoWrongIds(wrongIds);
                setPlacements({}); setSelected(null); setSubmitted(false); setShowAnswer(false); setDone(false);
              }}>
              只重做錯的 {total - correct} 題
            </button>
          )}
          <button className="qm-btn secondary ws-result-btn"
            onClick={() => { setRedoWrongIds(null); setPlacements({}); setSelected(null); setSubmitted(false); setShowAnswer(false); setDone(false); }}>
            再試一次
          </button>
          <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
        </div>
      </div>
      </QmCelebrate>
    );
  }

  /* ── Play screen ── */
  return (
    <div className="ws-player">
      {/* Word Pool */}
      <div className="ws-pool-area">
        <div className="ws-pool-label">
          {allPlaced ? '✓ 全部放完了，可以提交！' : `${poolWords.length} 個單字待分類${listen ? (selected ? ' · 聲音像哪一個？點下面那一格' : ' · 點喇叭聽聽看') : selected ? ' · 點下方欄位放入' : ' · 點單字選取'}`}
        </div>
        <div className="ws-pool">
          {poolWords.map(w => (
            <button
              key={w.id}
              className={`ws-word-chip pool${selected === w.id ? ' selected' : ''}${suffixMode ? ' suffix' : ''}`}
              onClick={() => clickPoolWord(w.id)}
            >
              {poolLabel(w)}
            </button>
          ))}
          {allPlaced && <span className="ws-pool-done">🎉</span>}
        </div>
      </div>

      {/* Category Columns */}
      {/* v636：空格大小跟著字數走——26 個字、2 欄時每欄要放得下 13 個（本來固定 80px，只夠放一個） */}
      <div className="ws-grid" style={{gridTemplateColumns: `repeat(${Math.min(categories.length, 4)}, 1fr)`}}>
        {categories.map(cat => (
          <div
            key={cat}
            className={`ws-col${selected ? ' droppable' : ''}`}
            onClick={() => clickCategory(cat)}
          >
            <div className="ws-col-head">{cat}{sortHints[cat] ? <span className="ws-col-hint">{sortHints[cat]}</span> : null}</div>
            <div className={'ws-col-body' + (suffixMode ? '' : ' wrap')} style={{ minHeight: Math.max(80, Math.ceil(Math.ceil(total / Math.max(1, categories.length)) / (categories.length >= 3 ? 2 : 3)) * 56 + 24) }}>
              {wordsInCat(cat).map(w => (
                <button
                  key={w.id}
                  className="ws-word-chip placed"
                  onClick={(e) => { e.stopPropagation(); clickPlacedWord(w.id); }}
                  title="點擊移回"
                >
                  {placedLabel(w, cat)}
                </button>
              ))}
              {selected && wordsInCat(cat).length === 0 && (
                <div className="ws-drop-hint">點此放入</div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Submit */}
      <div className="ws-submit-area">
        <button
          className="qm-btn primary"
          onClick={submit}
          disabled={!allPlaced}
          style={{opacity: allPlaced ? 1 : 0.45}}
        >
          {allPlaced ? '提交答案 →' : `還有 ${poolWords.length} 個單字未分類`}
        </button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   OPINION ESSAY — INTRO
══════════════════════════════════════════════════════ */
function EssayIntro({ item, onStart, prog }) {
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">✍</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">Opinion Essay · AI 7-criteria grading</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>📋</span><span>閱讀題目，想好你的立場（Claim）</span></div>
        <div className="qm-intro-rule-row"><span>💡</span><span>寫出 2 個 Reasons，每個 Reason 搭配 Example</span></div>
        <div className="qm-intro-rule-row"><span>🔚</span><span>最後寫 Conclusion，總結你的 Opinion</span></div>
        <div className="qm-intro-rule-row"><span>🤖</span><span>AI 批改 7 項：Claim · Reasons · Examples · Explanation · Conclusion · Organization · Grammar</span></div>
      </div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>開始寫作 · Start Writing →</button>
      </div>
    </div>
  );
}

/* ── Parse 【Section】 blocks from AI response ── */
function parseEssaySections(text) {
  const sections = {};
  const regex = /【([^】]+)】([\s\S]*?)(?=【|$)/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    sections[m[1].trim()] = m[2].trim();
  }
  return sections;
}

/* ── Count stars in AI overall score text ── */
function countStars(text) {
  const filled = (text.match(/[⭐★]/g) || []).length;
  return Math.min(5, Math.max(1, filled));
}
// v306: 判斷 AI 批改是不是「真的批改到了」——成功的回饋一定含星等（⭐/★/☆）；
// 連不上時回的是純中文錯誤字串、沒有星。用來擋掉「把錯誤訊息當分數存進成績」。
function gradeSucceeded(text) {
  return typeof text === 'string' && /[⭐★☆]/.test(text);
}
window.gradeSucceeded = gradeSucceeded;

/* ══════════════════════════════════════════════════════
   OPINION ESSAY — PLAYER
══════════════════════════════════════════════════════ */
function EssayPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const [essay,     setEssay]     = useQM('');
  const [feedback,  setFeedback]  = useQM('');
  const [gradeErr,  setGradeErr]  = useQM(''); // v306: 批改失敗（不計分、可重送）
  const [checking,  setChecking]  = useQM(false);
  const [submitted, setSubmitted] = useQM(false);
  const [activeTab, setActiveTab] = useQM('strengths'); // for detailed feedback tabs

  const wordCount = essay.trim() ? essay.trim().split(/\s+/).length : 0;
  const prompt    = item.essayPrompt  || '';
  const scaffold  = item.essayScaffold || '';

  const submit = async () => {
    if (!essay.trim() || checking) return;
    setChecking(true);
    const result = await window.checkEssay(prompt, essay);
    if (!gradeSucceeded(result)) { // v306: AI 連不上→不計分、不存、可重送
      setGradeErr(result || 'AI 批改暫時連不上，請再送一次。');
      setChecking(false);
      return;
    }
    setGradeErr('');
    setFeedback(result);
    setChecking(false);
    setSubmitted(true);
    saveQuizModeCompletion(progressKey, item, { doneCount: 1, score: countStars(result), total: 5 });
  };

  return (
    <div className="essay-player">
      {/* Prompt */}
      <div className="essay-prompt-card">
        <div className="essay-prompt-label">✍ Essay Prompt</div>
        <div className="essay-prompt-text">{prompt}</div>
        {scaffold && (
          <div className="essay-scaffold">
            <div className="essay-scaffold-label">📋 Writing Guide</div>
            <pre className="essay-scaffold-body">{scaffold}</pre>
          </div>
        )}
      </div>

      {/* Writing area (hide after submit) */}
      {!submitted && (
        <>
          <textarea
            className="essay-input"
            value={essay}
            onChange={e => setEssay(e.target.value)}
            placeholder="Start writing your opinion essay here…&#10;&#10;Begin with your Claim (立場), then give Reasons with Examples, and finish with a Conclusion."
            rows={12}
            disabled={checking}
            /* v679：同上——作文也關掉自動校正，AI 才看得到孩子真正的拼字 */
            autoCorrect="off" autoCapitalize="none" autoComplete="off" spellCheck={false}
          />
          <div className="essay-meta-row">
            <span className="essay-word-count">{wordCount} words</span>
            <button
              className="qm-btn primary"
              onClick={submit}
              disabled={wordCount < 10 || checking}
              style={{opacity: wordCount < 10 ? 0.45 : 1}}
            >
              {checking ? '🤖 AI 批改中…' : gradeErr ? '再送一次 →' : '送出批改 →'}
            </button>
          </div>
          {gradeErr && <div className="qm-grade-err">⚠ {gradeErr}</div>}
          {checking && <div className="essay-checking-bar"><div className="essay-checking-fill"/></div>}
        </>
      )}

      {/* Feedback — unified 3-card display */}
      {submitted && feedback && (
        <div className="essay-feedback">
          <WritingFeedback text={feedback}/>
          <div className="essay-result-btns">
            <button className="qm-btn secondary" onClick={() => { setSubmitted(false); setFeedback(''); setGradeErr(''); }}>
              重新寫一次
            </button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   STORY MOUNTAIN — constants
══════════════════════════════════════════════════════ */
const SM_STAGES = [
  { key:'intro',      label:'Introduction',   short:'Intro',   num:'1', cx:70,  cy:215, emoji:'🏠' },
  { key:'rising',     label:'Rising Action',  short:'Rising',  num:'2', cx:175, cy:138, emoji:'📈' },
  { key:'climax',     label:'Climax',         short:'Climax',  num:'3', cx:280, cy:55,  emoji:'⭐' },
  { key:'falling',    label:'Falling Action', short:'Falling', num:'4', cx:385, cy:138, emoji:'📉' },
  { key:'resolution', label:'Resolution',     short:'End',     num:'5', cx:490, cy:215, emoji:'🏁' },
];

/* Bezier segments between consecutive stages */
const SM_SEGMENTS = [
  'M 70,215 C 100,210 145,143 175,138',
  'M 175,138 C 205,133 250,60 280,55',
  'M 280,55 C 310,50 355,133 385,138',
  'M 385,138 C 415,143 460,210 490,215',
];

/* ── SVG Mountain Diagram ── */
function StoryMountainSVG({ activeKey, doneKeys }) {
  const allReached = [...doneKeys, activeKey];
  const fullPath = 'M 70,215 C 100,210 145,143 175,138 C 205,133 250,60 280,55 C 310,50 355,133 385,138 C 415,143 460,210 490,215';
  const fillPath = fullPath + ' L 490,240 L 70,240 Z';

  return (
    <svg viewBox="0 0 560 275" className="sm-svg">
      <defs>
        <linearGradient id="sm-mtn-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8b3120" stopOpacity="0.09"/>
          <stop offset="100%" stopColor="#8b3120" stopOpacity="0.02"/>
        </linearGradient>
        <filter id="sm-glow">
          <feGaussianBlur stdDeviation="3" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      {/* Mountain fill */}
      <path d={fillPath} fill="url(#sm-mtn-grad)"/>

      {/* Base line */}
      <line x1="30" y1="238" x2="530" y2="238" stroke="#e2ddd9" strokeWidth="1.5" strokeDasharray="4 4"/>

      {/* Mountain outline — grey */}
      <path d={fullPath} fill="none" stroke="#ddd8d2" strokeWidth="4" strokeLinecap="round"/>

      {/* Highlighted segments (completed path) */}
      {SM_SEGMENTS.map((d, i) => {
        const from = SM_STAGES[i];
        const to   = SM_STAGES[i+1];
        if (!from || !to) return null;
        const fromOk = allReached.includes(from.key);
        const toOk   = allReached.includes(to.key);
        if (!fromOk || !toOk) return null;
        return <path key={i} d={d} fill="none" stroke="var(--accent,#8b3120)"
          strokeWidth="4" strokeLinecap="round" opacity="0.85"/>;
      })}

      {/* Stage nodes */}
      {SM_STAGES.map(s => {
        const done   = doneKeys.includes(s.key);
        const active = activeKey === s.key;
        const fill   = done ? '#16a34a' : active ? 'var(--accent,#8b3120)' : '#ccc8c2';
        const textFill = done ? '#166534' : active ? 'var(--accent,#8b3120)' : '#999';
        const above  = s.cy < 140; // Climax label goes above
        const labelY = above ? s.cy - 32 : s.cy + 36;

        return (
          <g key={s.key}>
            {/* glow ring on active */}
            {active && <circle cx={s.cx} cy={s.cy} r="30" fill="var(--accent,#8b3120)" opacity="0.15"/>}
            {/* node shadow */}
            <circle cx={s.cx} cy={s.cy+3} r="22" fill="#000" opacity="0.08"/>
            {/* node */}
            <circle cx={s.cx} cy={s.cy} r="22" fill={fill} stroke="#fff" strokeWidth="3"
              filter={active ? 'url(#sm-glow)' : undefined}/>
            {/* number or check */}
            <text x={s.cx} y={s.cy+6} textAnchor="middle" fontSize="15"
              fontWeight="700" fill="#fff" fontFamily="system-ui,sans-serif">
              {done ? '✓' : s.num}
            </text>
            {/* stage label */}
            <text x={s.cx} y={labelY} textAnchor="middle" fontSize="13"
              fontWeight={active ? '700' : '500'} fill={textFill} fontFamily="system-ui,sans-serif">
              {s.label}
            </text>
            {/* short sub-label for bottom nodes */}
            {!above && (
              <text x={s.cx} y={labelY+16} textAnchor="middle" fontSize="11"
                fill="#bbb" fontFamily="system-ui,sans-serif">
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ── Parse ### sections from AI response ── */
function parseHashSections(text) {
  // Robust split: handle ### at start of text or after newline
  const sections = {};
  if (!text) return sections;
  const normalized = /^###/.test(text.trim()) ? '\n' + text.trim() : text;
  const parts = normalized.split(/\n###\s+/);
  parts.forEach((part, i) => {
    if (i === 0) return; // text before first ### heading
    const nl = part.indexOf('\n');
    if (nl === -1) { sections[part.trim()] = ''; return; }
    const key  = part.slice(0, nl).trim();
    const body = part.slice(nl + 1).trim();
    if (key) sections[key] = body;
  });
  return sections;
}

/* ── Parse markdown table → { headers, rows } ── */
function parseMdTable(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.startsWith('|'));
  if (lines.length < 3) return null;
  const headers = lines[0].split('|').slice(1,-1).map(h => h.trim());
  const rows    = lines.slice(2).map(l => l.split('|').slice(1,-1).map(c => c.trim()));
  return { headers, rows };
}

/* ══════════════════════════════════════════════════════
   STORY MOUNTAIN — INTRO
══════════════════════════════════════════════════════ */
function StoryMountainIntro({ item, onStart, prog }) {
  return (
    <div className="qm-intro" style={{maxWidth:560}}>
      <div className="qm-intro-icon">🏔</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">Story Mountain · 5 stages · AI 10-point grading</div>
      <StoryMountainSVG activeKey="intro" doneKeys={[]}/>
      <div className="qm-intro-rules" style={{marginTop:12}}>
        <div className="qm-intro-rule-row"><span>🏠</span><span><strong>Introduction</strong> — characters, setting, situation</span></div>
        <div className="qm-intro-rule-row"><span>📈</span><span><strong>Rising Action</strong> — the problem builds up</span></div>
        <div className="qm-intro-rule-row"><span>⭐</span><span><strong>Climax</strong> — the most exciting moment</span></div>
        <div className="qm-intro-rule-row"><span>📉</span><span><strong>Falling Action</strong> — things start to calm down</span></div>
        <div className="qm-intro-rule-row"><span>🏁</span><span><strong>Resolution</strong> — the story ends clearly</span></div>
      </div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>開始寫作 · Start Writing →</button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   STORY MOUNTAIN — PLAYER
══════════════════════════════════════════════════════ */
function StoryMountainPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const [stageIdx,   setStageIdx]   = useQM(0);
  const [answers,    setAnswers]    = useQM({ intro:'', rising:'', climax:'', falling:'', resolution:'' });
  const [screen,     setScreen]     = useQM('write'); // 'write' | 'review' | 'checking' | 'result'
  const [feedback,   setFeedback]   = useQM('');
  const [gradeErr,   setGradeErr]   = useQM(''); // v306: 批改失敗（不計分、可重送）
  const [activeTab,  setActiveTab]  = useQM('checklist');

  const current  = SM_STAGES[stageIdx];
  const hints    = item.smHints || {};
  const doneKeys = SM_STAGES.slice(0, stageIdx).map(s => s.key);
  const wordCount = (answers[current?.key] || '').trim().split(/\s+/).filter(Boolean).length;

  const goNext = () => {
    if (stageIdx < SM_STAGES.length - 1) setStageIdx(i => i + 1);
    else setScreen('review');
  };
  const goPrev = () => {
    if (stageIdx > 0) setStageIdx(i => i - 1);
  };

  const submit = async () => {
    setScreen('checking');
    const result = await window.checkStoryMountain(item.smPrompt, item.smPassage, answers);
    if (!gradeSucceeded(result)) { // v306: AI 連不上→不計分、不存、回到檢視頁可重送
      setGradeErr(result || 'AI 批改暫時連不上，請再送一次。');
      setScreen('review');
      return;
    }
    setGradeErr('');
    setFeedback(result);
    saveQuizModeCompletion(progressKey, item, { doneCount: 1, score: countStars(result), total: 5 });
    setScreen('result');
  };

  /* ── Checking screen ── */
  if (screen === 'checking') return (
    <div className="sm-checking">
      <div className="sm-checking-icon">🤖</div>
      <div className="sm-checking-msg">AI 正在批改你的 Story Mountain…</div>
      <div className="sm-checking-bar"><div className="sm-checking-fill"/></div>
    </div>
  );

  /* ── Result screen ── */
  if (screen === 'result' && feedback) {
    const retryFn = () => { setScreen('write'); setStageIdx(0); setFeedback(''); };
    return (
      <div className="sm-result">
        <WritingFeedback text={feedback}/>
        <div className="sm-result-btns">
          <button className="qm-btn secondary" onClick={retryFn}>重新寫一次</button>
          <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
        </div>
      </div>
    );
  }

  /* ── Review screen ── */
  if (screen === 'review') return (
    <div className="sm-review">
      <div className="sm-review-title">📋 Review your Story Mountain</div>
      {SM_STAGES.map(s => (
        <div key={s.key} className="sm-review-stage">
          <div className="sm-review-stage-head">{s.emoji} {s.label}</div>
          <div className="sm-review-stage-body">{answers[s.key] || <em style={{color:'var(--ink-muted)'}}>（未填寫）</em>}</div>
        </div>
      ))}
      {gradeErr && <div className="qm-grade-err">⚠ {gradeErr}</div>}
      <div className="sm-review-btns">
        <button className="qm-btn secondary" onClick={() => { setStageIdx(SM_STAGES.length-1); setScreen('write'); }}>
          ← 修改
        </button>
        <button className="qm-btn primary" onClick={submit}>
          {gradeErr ? '🤖 再送一次 →' : '🤖 送出 AI 批改 →'}
        </button>
      </div>
    </div>
  );

  /* ── Write screen ── */
  return (
    <div className="sm-player">
      {/* Mountain diagram */}
      <div key={current.key} className="qm-question-swap">
        <StoryMountainSVG activeKey={current.key} doneKeys={doneKeys}/>
      </div>

      {/* Writing prompt (if any) */}
      {item.smPrompt && (
        <div className="sm-prompt-card">
          <span className="sm-prompt-label">✍ Topic</span>
          <span className="sm-prompt-text">{item.smPrompt}</span>
        </div>
      )}

      {/* Stage card */}
      <div className="sm-stage-card">
        <div className="sm-stage-head">
          <span className="sm-stage-emoji">{current.emoji}</span>
          <div>
            <div className="sm-stage-label">{current.label}</div>
            <div className="sm-stage-step">Step {stageIdx+1} of {SM_STAGES.length}</div>
          </div>
        </div>
        {hints[current.key] && (
          <div className="sm-stage-hint">💡 {hints[current.key]}</div>
        )}
        <textarea
          className="sm-textarea"
          value={answers[current.key]}
          onChange={e => setAnswers(prev => ({...prev, [current.key]: e.target.value}))}
          placeholder={`Write your ${current.label} here…`}
          rows={6}
          /* v680：故事山也關掉自動校正 */
          autoCorrect="off" autoCapitalize="none" autoComplete="off" spellCheck={false}
          autoFocus
          onFocus={e => {
            /* v677（iPad 直式）：山形圖 344px 在輸入框上面，鍵盤一彈出輸入框只剩一小截。
               點進輸入框時，若整張關卡卡片（提示＋輸入框＋字數）會被鍵盤擋住，就把卡片捲到作答區上方；
               看得到就不動（桌機、橫式不受影響）。 */
            const el = e.currentTarget;
            setTimeout(() => {
              try {
                const card = el.closest('.sm-stage-card');
                if (!card) return;
                const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
                if (card.getBoundingClientRect().bottom > vh - 8) card.scrollIntoView({ block: 'start' });
              } catch (_) {}
            }, 350);
          }}
        />
        <div className="sm-word-count">{wordCount} words</div>
      </div>

      {/* Navigation */}
      <div className="sm-nav">
        <button className="qm-btn secondary" onClick={goPrev} disabled={stageIdx === 0}>
          ← Previous
        </button>
        <button className="qm-btn primary" onClick={goNext}>
          {stageIdx < SM_STAGES.length - 1 ? 'Next →' : 'Review & Submit →'}
        </button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   CIRCLE ANSWER
══════════════════════════════════════════════════════ */
function normalizeCircleValue(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc\uff07`]/g, "'")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

function tokenizeCircleSentence(sentence) {
  return String(sentence || '').match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\p{L}\p{N}\s]+|\s+/gu) || [];
}

function CircleAnswerIntro({ item, onStart, prog }) {
  const questions = (item.circleQuestions || []).filter(q => q.sentence && (q.answer || (q.answers || []).length));
  const hasClassification = questions.some(q => q.label);
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">⭕</div>
      <div className="qm-intro-title">{item.title}</div>
      {item.zh && <div className="qm-intro-meta">{item.zh}</div>}
      <div className="qm-intro-meta">{questions.length} questions · 圈出答案</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>⭕</span><span>點選句子中的正確單字，把它圈起來</span></div>
        {hasClassification && <div className="qm-intro-rule-row"><span>✏️</span><span>圈選後，再完成單字分類</span></div>}
        <div className="qm-intro-rule-row"><span>🔍</span><span>交卷前可以隨時更改答案</span></div>
      </div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>開始作答 · Start →</button>
      </div>
    </div>
  );
}

function CircleAnswerPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const [redoKeys, setRedoKeys] = useQM(null); // v306+: 非 null＝只重做這些錯的（ephemeral，不覆蓋最佳成績）
  const questions = useQMM(() => {
    const base = (item.circleQuestions || [])
      .filter(q => q.sentence && (q.answer || (q.answers || []).length))
      .map((q, index) => ({ ...q, _circleKey: q.id || `circle-${index}` }));
    return redoKeys ? base.filter(q => redoKeys.includes(q._circleKey)) : base;
  }, [item.id, redoKeys]);
  const labels = useQMM(() => {
    const configured = (item.circleLabels || []).map(v => String(v).trim()).filter(Boolean);
    const fromQuestions = questions.map(q => String(q.label || '').trim()).filter(Boolean);
    return [...new Set([...configured, ...fromQuestions])];
  }, [item.id, questions]);
  const [selectedWords, setSelectedWords] = useQM({});
  const [selectedLabels, setSelectedLabels] = useQM({});
  const [submitted, setSubmitted] = useQM(false);
  const [score, setScore] = useQM(0);

  /* v444：一句話可以圈「好幾個字」（Alan 的作業就是「Read each sentence. Then underline the nouns.」——
     答案是 Amira, Rhode Island, week 三個）。selectedWords[key] 一律存成陣列；
     只有一個答案的舊題目行為完全一樣（點第二個字會換掉第一個）。 */
  const answersOf = q => ((q.answers || []).length ? q.answers : [q.answer]).filter(Boolean);
  const pickedOf = q => selectedWords[q._circleKey] || [];
  const isQuestionComplete = q => pickedOf(q).length === answersOf(q).length && (!q.label || !!selectedLabels[q._circleKey]);
  const completedCount = questions.filter(isQuestionComplete).length;
  /* 🔴 v486：整篇文章模式的「進度」不能用 x/7——
     那個 x 是「有幾句**剛好圈對個數**」，等於一邊作答一邊告訴學生每句有幾個，
     而且交卷鈕要 7 句全中才解鎖＝沒猜對個數就永遠交不出去（Alan 圖2 的灰色 Submit）。
     整篇找字只要「圈了幾個字」，圈到至少一個就能交卷，對不對交卷才算。 */
  const proseMode  = !!item.circleProse;
  const prosePicks = proseMode ? questions.reduce((n, q) => n + pickedOf(q).length, 0) : 0;
  const canSubmit  = proseMode ? prosePicks > 0 : completedCount >= questions.length;

  const isCircleCorrect = q => {
    const tokens = tokenizeCircleSentence(q.sentence);
    const want = answersOf(q).map(normalizeCircleValue).sort();
    const got = pickedOf(q).map(i => normalizeCircleValue(tokens[i])).sort();
    return want.length > 0 && want.length === got.length && want.every((w, i) => w === got[i]);
  };
  const isLabelCorrect = q => !q.label || normalizeCircleValue(selectedLabels[q._circleKey]) === normalizeCircleValue(q.label);
  const isQuestionCorrect = q => isCircleCorrect(q) && isLabelCorrect(q);

  const handleSubmit = () => {
    const correct = questions.filter(isQuestionCorrect).length;
    const wrongList = questions.reduce((list, q, index) => {
      if (!isQuestionCorrect(q)) {
        list.push({
          q: `Question ${index + 1}: ${q.sentence}`,
          answer: q.label ? `${answersOf(q).join(', ')} · ${q.label}` : answersOf(q).join(', ')
        });
      }
      return list;
    }, []);
    setScore(correct);
    setSubmitted(true);
    // v306+: 只重做錯的那一輪不寫入完成紀錄（避免用子集題數覆蓋最佳成績）
    if (!redoKeys) {
      saveQuizModeCompletion(progressKey, item, {
        doneCount: questions.length,
        score: correct,
        total: questions.length,
        wrongQuestions: wrongList
      });
      if (window._onQuizComplete) window._onQuizComplete(correct, questions.length, wrongList, { itemId: progressKey });
    }
  };

  const reset = () => {
    setRedoKeys(null);
    setSelectedWords({});
    setSelectedLabels({});
    setSubmitted(false);
    setScore(0);
  };

  // v306+: 只重做這一輪答錯的題目（不寫入完成紀錄）
  const redoWrongOnly = () => {
    const wrongKeys = questions.filter(q => !isQuestionCorrect(q)).map(q => q._circleKey);
    setRedoKeys(wrongKeys);
    setSelectedWords({});
    setSelectedLabels({});
    setSubmitted(false);
    setScore(0);
  };

  return (
    <div className="circle-player">
      <div className="circle-topbar">
        <button className="qm-back-btn" onClick={onBack}>← Back</button>
        <span className="circle-instruction">
          {item.circleInstruction || 'Circle the correct answer in each sentence.'}
        </span>
        <span className="circle-progress">{submitted
          ? `${score}/${questions.length}`
          : proseMode ? `已圈 ${prosePicks} 個字` : `${completedCount}/${questions.length}`}</span>
      </div>

      {/* 🔴 v485（Alan：「短文找字是真的一整個文章，不是一句一句…就用正常文章的格式，
          不要很突兀的每個字分那麼開」）：circleProse ＝ 整篇排成一段文章。
          點字的邏輯完全沿用下面那一套，只是不給每一句一個框、也不加編號。 */}
      {item.circleProse ? (
        <div className="circle-prose-wrap">
          {item.storyTitle && <div className="circle-prose-title">{item.storyTitle}</div>}
          <div className="circle-prose">
            {questions.map((q, qIndex) => {
              const tokens = tokenizeCircleSentence(q.sentence);
              return (
                <React.Fragment key={q._circleKey}>
                  {qIndex > 0 && ' '}
                  {tokens.map((token, tokenIndex) => {
                    if (/^\s+$/.test(token)) return <span key={tokenIndex}>{token}</span>;
                    if (!/[\p{L}\p{N}]/u.test(token)) return <span key={tokenIndex}>{token}</span>;
                    const picked = pickedOf(q);
                    const selected = picked.indexOf(tokenIndex) >= 0;
                    const want = answersOf(q).map(normalizeCircleValue);
                    const correctAnswer = submitted && want.indexOf(normalizeCircleValue(token)) >= 0;
                    return (
                      <button key={tokenIndex}
                        className={`circle-word${selected ? ' selected' : ''}${submitted && selected ? (correctAnswer ? ' correct' : ' wrong') : ''}${correctAnswer ? ' answer' : ''}`}
                        /* 🔴 v486（Alan：「只能螢光一個，按第二個前一個會取消，有時候又不會」）：
                           整篇文章模式不能沿用「一句一題」的選法。那一套是
                           `need === 1 ? [tokenIndex] : cur.length >= need ? cur : …`——
                           ① 那一句只有 1 個答案時，按第二個字會**把第一個換掉**（＝只能圈一個）；
                           ② 剛好有 2 個答案的句子就不會 → 同一篇裡時好時壞；
                           ③ 圈滿就按不動，等於偷偷告訴學生這一句有幾個
                              （Alan 一開始就說「不一定會給有幾個」）。
                           整篇找字就是**想圈幾個圈幾個、再按一下取消**，對不對交卷才算。 */
                        onClick={() => !submitted && setSelectedWords(prev => {
                          const cur = prev[q._circleKey] || [];
                          return { ...prev, [q._circleKey]: cur.indexOf(tokenIndex) >= 0
                            ? cur.filter(i => i !== tokenIndex)
                            : cur.concat(tokenIndex) };
                        })}
                        disabled={submitted}>{token}</button>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      ) : (
      <div className="circle-question-list">
        {questions.map((q, qIndex) => {
          const tokens = tokenizeCircleSentence(q.sentence);
          const circleCorrect = submitted && isCircleCorrect(q);
          const labelCorrect = submitted && isLabelCorrect(q);
          const questionCorrect = submitted && circleCorrect && labelCorrect;
          return (
            <div key={q._circleKey} className={`circle-question${submitted ? questionCorrect ? ' correct' : ' wrong' : ''}`}>
              <div className="circle-question-number">{qIndex + 1}</div>
              <div className="circle-question-body">
                <div className="circle-sentence">
                  {tokens.map((token, tokenIndex) => {
                    if (/^\s+$/.test(token)) return <span key={tokenIndex}>{token}</span>;
                    if (!/[\p{L}\p{N}]/u.test(token)) return <span key={tokenIndex}>{token}</span>;
                    const picked = pickedOf(q);
                    const selected = picked.indexOf(tokenIndex) >= 0;
                    const want = answersOf(q).map(normalizeCircleValue);
                    const correctAnswer = submitted && want.indexOf(normalizeCircleValue(token)) >= 0;
                    const need = want.length;
                    return (
                      <button
                        key={tokenIndex}
                        className={`circle-word${selected ? ' selected' : ''}${submitted && selected ? (correctAnswer ? ' correct' : ' wrong') : ''}${correctAnswer ? ' answer' : ''}`}
                        onClick={() => !submitted && setSelectedWords(prev => {
                          const cur = prev[q._circleKey] || [];
                          if (cur.indexOf(tokenIndex) >= 0) return { ...prev, [q._circleKey]: cur.filter(i => i !== tokenIndex) };
                          // 只要一個答案時：點新的就換掉舊的；要好幾個時：點滿了就先取消一個
                          const next = need === 1 ? [tokenIndex] : cur.length >= need ? cur : cur.concat(tokenIndex);
                          return { ...prev, [q._circleKey]: next };
                        })}
                        disabled={submitted}
                      >
                        {token}
                      </button>
                    );
                  })}
                </div>

                {q.label && (
                  <div className="circle-classify">
                    <span className="circle-classify-label">Classify:</span>
                    <div className="circle-label-options">
                      {labels.map(label => {
                        const selected = selectedLabels[q._circleKey] === label;
                        const correctAnswer = submitted && normalizeCircleValue(label) === normalizeCircleValue(q.label);
                        return (
                          <button
                            key={label}
                            className={`circle-label-option${selected ? ' selected' : ''}${submitted && selected ? labelCorrect ? ' correct' : ' wrong' : ''}${correctAnswer ? ' answer' : ''}`}
                            onClick={() => !submitted && setSelectedLabels(prev => ({...prev, [q._circleKey]: label}))}
                            disabled={submitted}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {submitted && !questionCorrect && (
                  <div className="circle-correction">
                    Correct answer: <strong>{answersOf(q).join(', ')}</strong>{q.label ? <> · <strong>{q.label}</strong></> : null}
                    {q.explain && <span className="circle-explain"> · {q.explain}</span>}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      <div className="circle-footer">
        {!submitted ? (
          <button className="qm-btn primary" onClick={handleSubmit} disabled={!canSubmit}>
            Submit · 交卷 ({proseMode ? `已圈 ${prosePicks} 個字` : `${completedCount}/${questions.length}`})
          </button>
        ) : (
          <>
            <div className="circle-result">{score} / {questions.length} correct</div>
            {score < questions.length && (
              <button className="qm-btn secondary" onClick={redoWrongOnly}>只重做錯的 {questions.length - score} 題</button>
            )}
            <button className="qm-btn secondary" onClick={reset}>Try again</button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
          </>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   v462 ①（Alan 挑的第四個）：🧩 排順序（句子重組）
   ──────────────────────────────────────────────────────
   語序類的文法（疑問句、形容詞順序、there is/are、副詞位置）用選擇題練不到——
   要自己把打散的字排成一句，才知道順序對不對。

   ⚠ 這是「新題型」，v414 的教訓是新題型要補的地方一個都不能漏：
     getQuizItems／AUTO_STAR_KIND／QM_TYPE_WORDS／QM_TYPE_ZH／QM_TYPE_ICON／
     qmItemRank／getQuizItemTotal／單元列的徽章／編輯器／LINE Worker 的 playableItem。
     t-v462.mjs 會把這些全部檢查一遍。
   字塊的樣式沿用互動教學的 .gnl-tile／.gnl-line／.gnl-pool，不另外寫一套。
   ══════════════════════════════════════════════════════ */
function soQuestions(item) {
  return (item.orderQuestions || [])
    .map((q, i) => ({ ...q, _k: q.id || ('so' + i), words: (q.words || []).map(w => String(w || '').trim()).filter(Boolean) }))
    .filter(q => q.words.length >= 3);
}
/* 打散，但不可以「剛好排成正確答案」——那樣學生點一下交卷就滿分。
   seed 固定＝同一題每次打開順序一樣，學生重做時不會覺得題目變了。 */
function soShuffle(n, seed) {
  const a = Array.from({ length: n }, (_, i) => i);
  let r = seed * 9301 + 49297;
  for (let i = n - 1; i > 0; i--) { r = (r * 9301 + 49297) % 233280; const j = Math.floor(r / 233280 * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (a.every((v, i) => v === i) && n > 1) { [a[0], a[1]] = [a[1], a[0]]; }
  return a;
}

function SentenceOrderIntro({ item, onStart, prog }) {
  const qs = soQuestions(item);
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">🧩</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{qs.length} sentences · 排順序</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>👆</span><span>點下面的字，一個一個排成一句話</span></div>
        <div className="qm-intro-rule-row"><span>🔄</span><span>點排好的字可以把它拿回來</span></div>
        <div className="qm-intro-rule-row"><span>✅</span><span>每一句都排完才能交卷</span></div>
        <div className="qm-intro-rule-row"><span>⭐</span><span>80 分 +10 顆星、100 分 +15 顆星</span></div>
      </div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>開始排 · Start →</button>
      </div>
    </div>
  );
}

function SentenceOrderPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const all = useQMM(() => soQuestions(item), [item.id]);
  const [redoKeys, setRedoKeys] = useQM(null);
  const questions = useQMM(() => (redoKeys ? all.filter(q => redoKeys.indexOf(q._k) >= 0) : all), [all, redoKeys]);
  const [picked, setPicked] = useQM({});        // _k → [字塊編號…]
  const [submitted, setSubmitted] = useQM(false);
  const [score, setScore] = useQM(0);
  const tilesOf = useQMM(() => {
    const m = {};
    questions.forEach((q, i) => { m[q._k] = soShuffle(q.words.length, (q._k.length + i + 3) * 7); });
    return m;
  }, [questions]);

  const builtOf = (q) => (picked[q._k] || []).map(i => q.words[tilesOf[q._k][i]]);
  const isRight = (q) => {
    const got = builtOf(q).join(' '), want = q.words.join(' ');
    return window.gnNorm ? window.gnNorm(got) === window.gnNorm(want) : got === want;
  };
  const doneCount = questions.filter(q => (picked[q._k] || []).length === q.words.length).length;

  const submit = () => {
    const correct = questions.filter(isRight).length;
    const wrongList = questions.filter(q => !isRight(q)).map(q => ({ q: builtOf(q).join(' ') || '（沒排）', answer: q.words.join(' ') }));
    setScore(correct);
    setSubmitted(true);
    // v306+：只重做錯的那一輪不寫進完成紀錄，免得用子集的題數蓋掉最佳成績
    if (!redoKeys) {
      saveQuizModeCompletion(progressKey, item, { doneCount: questions.length, score: correct, total: questions.length, wrongQuestions: wrongList });
      if (window._onQuizComplete) window._onQuizComplete(correct, questions.length, wrongList, { itemId: progressKey });
    }
    if (correct !== questions.length && window.playSound) window.playSound('wrong');
  };
  const reset = () => { setRedoKeys(null); setPicked({}); setSubmitted(false); setScore(0); };
  const redoWrongOnly = () => { setRedoKeys(questions.filter(q => !isRight(q)).map(q => q._k)); setPicked({}); setSubmitted(false); setScore(0); };

  return (
    <div className="circle-player">
      <div className="circle-topbar">
        <button className="qm-back-btn" onClick={onBack}>← Back</button>
        <span className="circle-instruction">{item.instruction || 'Put the words in the right order.'}</span>
        <span className="circle-progress">{submitted ? `${score}/${questions.length}` : `${doneCount}/${questions.length}`}</span>
      </div>

      <div className="circle-question-list">
        {questions.map((q, qi) => {
          const built = builtOf(q);
          const mine = picked[q._k] || [];
          const right = submitted && isRight(q);
          return (
            <div key={q._k} className={`circle-question so-q${submitted ? (right ? ' correct' : ' wrong') : ''}`}>
              <div className="circle-question-number">{qi + 1}</div>
              <div className="circle-question-body">
                {q.hint && <div className="so-hint">{q.hint}</div>}
                <div className={'gnl-line so-line' + (submitted ? (right ? ' ok' : ' no') : '')}>
                  {built.length ? built.map((w, i) => (
                    <button key={i} className="gnl-tile in" disabled={submitted}
                      onClick={() => setPicked(p => ({ ...p, [q._k]: mine.filter((_, j) => j !== i) }))}>{w}</button>
                  )) : <span className="gnl-line-ph">點下面的字，排成英文句子</span>}
                </div>
                {!submitted && (
                  <div className="gnl-pool">
                    {tilesOf[q._k].map((wi, i) => mine.indexOf(i) >= 0
                      ? <span key={i} className="gnl-tile ghost">{q.words[wi]}</span>
                      : <button key={i} className="gnl-tile" onClick={() => setPicked(p => ({ ...p, [q._k]: (p[q._k] || []).concat(i) }))}>{q.words[wi]}</button>)}
                  </div>
                )}
                {submitted && !right && <div className="so-ans">✅ {q.words.join(' ')}</div>}
                {submitted && q.explain && <div className="so-why">{q.explain}</div>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="circle-footer">
        {!submitted ? (
          <button className="qm-btn primary" onClick={submit} disabled={doneCount < questions.length}>
            Submit · 交卷 ({doneCount}/{questions.length})
          </button>
        ) : (
          <>
            <div className="circle-result">{score} / {questions.length} correct</div>
            {score < questions.length && <button className="qm-btn secondary" onClick={redoWrongOnly}>只重做錯的 {questions.length - score} 題</button>}
            <button className="qm-btn secondary" onClick={reset}>Try again</button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
          </>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   CLOZE TEST
══════════════════════════════════════════════════════ */
function parseClozePassage(passage) {
  const regex = /\[([^\]]+)\](?:\(([^)]*)\))?/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  let blankNum = 0;
  while ((match = regex.exec(passage)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', text: passage.slice(lastIndex, match.index) });
    }
    blankNum++;
    parts.push({ type: 'blank', num: blankNum, answer: match[1].trim(), hint: match[2] ? match[2].trim() : null });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < passage.length) {
    parts.push({ type: 'text', text: passage.slice(lastIndex) });
  }
  return parts;
}

function ClozeIntro({ item, onStart, prog }) {
  const blankCount = ((item.passage || '').match(/\[[^\]]+\]/g) || []).length;
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">📝</div>
      <div className="qm-intro-title">{item.title}</div>
      {item.zh && <div className="qm-intro-meta">{item.zh}</div>}
      <div className="qm-intro-meta">{blankCount} blanks · 段落填空</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>📖</span><span>閱讀整段文章，在空格中填入正確答案</span></div>
        {/* v408: 有 word bank 的話，開始之前就先講——不然學生會以為要自己想 */}
        {(item.wordBank || []).length >= 2 && (
          <div className="qm-intro-rule-row"><span>🔤</span><span>上面有 <b>Word Bank</b>，{(item.wordBank || []).length} 個字可以選，點一下就填進空格</span></div>
        )}
        <div className="qm-intro-rule-row"><span>💡</span><span>括號內是原形提示，填入正確的動詞變化</span></div>
        <div className="qm-intro-rule-row"><span>✅</span><span>不分大小寫，拼對就算對</span></div>
      </div>
      <QmIntroDoneHint prog={prog} />
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>開始填空 · Start →</button>
      </div>
    </div>
  );
}

function normalizeClozeAnswer(answer) {
  return String(answer || '')
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc\uff07`]/g, "'")
    .replace(/\s+/g, ' ');
}

function ClozePlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const parts   = useQMM(() => parseClozePassage(item.passage || ''), [item.id]);
  const blanks  = useQMM(() => parts.filter(p => p.type === 'blank'), [parts]);
  const total   = blanks.length;
  const [inputs,    setInputs]    = useQM({});
  const [submitted, setSubmitted] = useQM(false);
  const [score,     setScore]     = useQM(0);
  const inputRefs = React.useRef({});

  const handleInput = (num, val) => setInputs(prev => ({...prev, [num]: val}));

  /* ══ v408：Word Bank（Alan：「頭上要給 word bank，這樣小朋友才知道有什麼單字可以填入」）══
     ⚠ 只有 item.wordBank 真的有東西才出現。文法時態的克漏字沒有這個欄位——
     那種題目把答案列出來就等於送分，所以絕對不能「沒有就自動從答案生一份」。
     順序每次進來都重洗：word bank 的位置本身不可以變成第幾格的提示。 */
  const bank = useQMM(() => {
    const list = (item.wordBank || []).map(w => String(w || '').trim()).filter(Boolean);
    if (list.length < 2) return [];
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }, [item.id]);

  /* 這一格填的是不是這個字（含變化形）。變化形的判斷直接用 data.js 那份白名單，
     跟出題時挖空格用的是同一套規則，兩邊才不會各自走鐘。 */
  const bankNorm = (x) => String(x || '').toLowerCase().replace(/[^a-z]/g, '');
  const bankSame = (base, typed) => {
    const a = bankNorm(base), b = bankNorm(typed);
    if (!a || !b) return false;
    if (a === b) return true;
    return !!(window.storyHint && window.storyHint(base, typed));
  };
  /* 點一下就填進空格——iPad 上這比叫二年級生自己打字實際得多。
     目標格的規則（兩種用法都要成立）：
       · 正在打的那一格是空的（或根本沒在打任何一格）→ 填第一個空的
       · 正在打的那一格已經有字 → 換成新的（小朋友自己點進去要改）
     ⚠ 填完一定要把游標移到「下一個空格」。小朋友是一個字一個字連著點的，
        如果游標留在剛填好的那一格，第二個字就會把第一個字蓋掉（實測過）。 */
  const putBankWord = (w) => {
    if (submitted) return;
    /* 🔴 v476（Alan：「我選了 skeleton，它被劃掉了，但還是可以繼續選」）：
       本來「已經用過」只是把按鈕畫上刪除線，按鈕照樣按得下去
       → 連點五下，五個空格全變成同一個字（Alan 截圖）。
       改成：這個字已經填在某一格了 → 再點一下是**拿回來**，不是再填一次。
       （比直接鎖住好：小朋友填錯想換位置，一下就拿得回來。） */
    const usedAt = blanks.find(b => bankSame(w, inputs[b.num]));
    if (usedAt) {
      handleInput(usedAt.num, '');
      const el0 = inputRefs.current[usedAt.num];
      if (el0) el0.focus();
      if (window.playSound) window.playSound('tap');
      return;
    }
    const active = blanks.find(b => inputRefs.current[b.num] === document.activeElement);
    const target = (active && (inputs[active.num] || '').trim())
      ? active
      : (blanks.find(b => !(inputs[b.num] || '').trim()) || active || blanks[0]);
    if (!target) return;
    handleInput(target.num, w);
    const next = blanks.find(b => b.num !== target.num && !(inputs[b.num] || '').trim());
    const el = inputRefs.current[(next || target).num];
    if (el) { el.focus(); try { const n = el.value.length; el.setSelectionRange(n, n); } catch (e) {} }
    if (window.playSound) window.playSound('tap');
  };

  const handleKeyDown = (e, num) => {
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const nextRef = inputRefs.current[num + 1];
      if (nextRef) nextRef.focus();
    }
  };

  const handleSubmit = () => {
    // v306: 還有空格沒填就提醒（沒填的會算錯）——避免小朋友手滑交卷吃全錯
    const unfilled = total - answeredCount;
    if (unfilled > 0 && !window.confirm(`還有 ${unfilled} 格沒填（沒填的會算錯），確定交卷嗎？`)) return;
    let correct = 0;
    const wrongList = [];
    blanks.forEach(b => {
      const userVal = normalizeClozeAnswer(inputs[b.num]);
      if (userVal === normalizeClozeAnswer(b.answer)) {
        correct++;
      } else {
        wrongList.push({ q: `Blank ${b.num}${b.hint ? ` (${b.hint})` : ''}`, answer: b.answer });
      }
    });
    setScore(correct);
    setSubmitted(true);
    saveQuizModeCompletion(progressKey, item, { doneCount: total, score: correct, total, wrongQuestions: wrongList });
    if (window._onQuizComplete) window._onQuizComplete(correct, total, wrongList, { itemId: progressKey });
  };

  // v306+: 完整重做——全部清空重來
  const restart = () => { setInputs({}); setSubmitted(false); setScore(0); };
  // v306+: 只重做錯的——把答錯的空格清空、答對的保留，重新作答（整段一起再交，總題數不變＝best-score 不受影響）
  const redoWrongOnly = () => {
    setInputs(prev => {
      const next = { ...prev };
      blanks.forEach(b => {
        if (normalizeClozeAnswer(prev[b.num]) !== normalizeClozeAnswer(b.answer)) next[b.num] = '';
      });
      return next;
    });
    setSubmitted(false);
    setScore(0);
  };

  const answeredCount = blanks.filter(b => (inputs[b.num] || '').trim()).length;
  const pct = total > 0 ? Math.round(score / total * 100) : 0;
  const wrongCount = total - score;

  const renderPassage = () => parts.map((part, i) => {
    if (part.type === 'text') {
      return part.text.split('\n').reduce((acc, line, j, arr) => {
        if (j > 0) acc.push(<br key={`br-${i}-${j}`}/>);
        if (line) acc.push(<span key={`t-${i}-${j}`}>{line}</span>);
        return acc;
      }, []);
    }
    const b = part;
    const userVal   = inputs[b.num] || '';
    const isCorrect = submitted && normalizeClozeAnswer(userVal) === normalizeClozeAnswer(b.answer);
    const isWrong   = submitted && !isCorrect;
    return (
      <span key={`b-${i}`} className="cloze-blank-wrap">
        <span className="cloze-blank-num">{b.num}</span>
        {submitted ? (
          <span className={`cloze-blank-result ${isCorrect ? 'correct' : 'wrong'}`}>
            {isCorrect
              ? <>{userVal} <span className="cloze-check">✓</span></>
              : <>{userVal && <span className="cloze-wrong-ans">{userVal || '—'}</span>}<span className="cloze-right-ans">{b.answer}</span></>
            }
          </span>
        ) : (
          <input
            ref={el => { inputRefs.current[b.num] = el; }}
            className="cloze-input"
            value={userVal}
            onChange={e => handleInput(b.num, e.target.value)}
            onKeyDown={e => handleKeyDown(e, b.num)}
            placeholder="___"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
        )}
        {b.hint && <span className="cloze-hint">({b.hint})</span>}
      </span>
    );
  });

  return (
    <div className="cloze-player">
      <div className="cloze-topbar">
        <button className="qm-back-btn" onClick={onBack}>← Back</button>
        {submitted
          ? <span className={`cloze-score-badge ${pct >= 80 ? 'great' : pct >= 60 ? 'ok' : 'low'}`}>
              {score}/{total} · {pct}%
            </span>
          : <span className="mono" style={{fontSize:12,color:'var(--ink-muted)'}}>
              {answeredCount} / {total} filled
            </span>
        }
      </div>

      {bank.length > 0 && (
        <div className="cloze-bank">
          <div className="cloze-bank-head">
            <span className="cloze-bank-lab">🔤 Word Bank</span>
            {!submitted && <span className="cloze-bank-hint">點一下就填進空格，再點一下可以拿回來 · 空格後面的 (ing)、(s) 要自己改成正確的形式</span>}
          </div>
          <div className="cloze-bank-words">
            {bank.map((w, i) => {
              const used = blanks.some(b => bankSame(w, inputs[b.num]));
              return (
                <button key={w + i} type="button"
                  className={'cloze-bank-w' + (used ? ' used' : '')}
                  /* ⚠ 一定要擋掉 mousedown 的預設行為：不然點按鈕會先把輸入框的
                     焦點搶走，document.activeElement 變成按鈕本身，
                     「填進正在打的那一格」就永遠找不到目標。 */
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => putBankWord(w)}
                  disabled={submitted}
                  aria-label={(used ? '拿回來：' : '填入：') + w}
                  title={submitted ? '' : (used ? '已經填進去了——點一下拿回來' : '點一下填進空格')}>
                  {w}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="cloze-passage">
        {renderPassage()}
      </div>

      <div className="cloze-footer">
        {!submitted ? (
          <button className="qm-btn primary" onClick={handleSubmit} disabled={answeredCount === 0}>
            Submit · 交卷 ({answeredCount}/{total})
          </button>
        ) : (
          <div className="cloze-result-row">
            <span className="cloze-result-emoji">{pct >= 80 ? '🎉' : pct >= 60 ? '👍' : '💪'}</span>
            <span className="cloze-result-text">{score} / {total} correct · {pct}%</span>
            {wrongCount > 0 && (
              <button className="qm-btn secondary" onClick={redoWrongOnly}>只重做錯的 {wrongCount} 題</button>
            )}
            <button className="qm-btn secondary" onClick={restart}>再試一次</button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask} seconds={20}/>
          </div>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   WEEKLY CONTACT BOOK — 本週聯絡簿（家長看的指定作業清單）
   來源：老師用 📌 標成作業的項目（week.homework）＋ 老師留言（week.parentNote）
   狀態：從 qmProg 抓孩子的完成/分數。可收合。
══════════════════════════════════════════════════════ */
/* ── 本週總覽 hero：週次/主題/日期 + 完成度圓環 + 繼續練習 ── */
/* v803：有「今天要練習」那張卡的時候，本週總覽縮成一行（第幾週、日期、手機的換週按鈕），不搶最上面的位置 */
function WeekLine({ week, weekIdx, weekOrder, onPrevWeek, onNextWeek }) {
  const n = ((week.label || '').match(/(\d+)\s*$/) || [])[1] || (weekIdx + 1);
  return (
    <div className="wline">
      <b>Week {n}</b>{week.dateRange && week.dateRange !== '—' && <span>{week.dateRange}</span>}{week.themeZh && <span>{week.themeZh}</span>}
      <span className="wh-weeknav">
        <button onClick={onPrevWeek} disabled={weekIdx <= 0} aria-label="上一週">‹</button>
        <button onClick={onNextWeek} disabled={weekIdx >= (weekOrder ? weekOrder.length : 1) - 1} aria-label="下一週">›</button>
      </span>
    </div>
  );
}
function WeekHero({ week, weekIdx, weekOrder, done, total, who, onPrevWeek, onNextWeek, weekAvg, onOpenGrowth, syncing }) {
  const pct = total > 0 ? Math.min(100, Math.round(done / total * 100)) : 0;
  const weekNum = ((week.label || '').match(/(\d+)\s*$/) || [])[1] || (weekIdx + 1);
  const title = week.themeZh || week.theme || (who ? `${who} 的第 ${weekNum} 週任務` : `第 ${weekNum} 週的練習`);
  let enTheme = week.themeZh ? week.theme : '';
  // v296: 濾掉跟上方 kicker 重複的英文主題（Alan 資料常填「W16 - 本週進度」之類）
  if (enTheme && /^\s*W?\d+\s*[-–—]?\s*本週進度\s*$/i.test(enTheme)) enTheme = '';
  const R = 48, CIRC = 2 * Math.PI * R;   // v296: 進度環放大，更像主角
  const allDone = total > 0 && done >= total;

  // v296: 圓環進度動畫＋數字 count-up（回到大廳時重播；reduced-motion 直接定住）
  const ringRef = React.useRef(null);
  const pctRef  = React.useRef(null);
  const doneRef = React.useRef(null);
  useQME(() => {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = ringRef.current;
    if (el) {
      if (reduce) { el.style.strokeDashoffset = CIRC * (1 - pct / 100); }
      else {
        el.style.transition = 'none';
        el.style.strokeDashoffset = CIRC;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          el.style.transition = 'stroke-dashoffset 1s cubic-bezier(.3,.7,.2,1) .2s';
          el.style.strokeDashoffset = CIRC * (1 - pct / 100);
        }));
      }
    }
    const countUp = (node, target, suffix) => {
      if (!node) return;
      if (reduce || !target) { node.textContent = target + (suffix || ''); return; }
      const dur = 950; let t0 = null;
      const step = (ts) => {
        if (!t0) t0 = ts;
        const p = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        node.textContent = Math.round(target * e) + (suffix || '');
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    countUp(pctRef.current, pct, '%');
    countUp(doneRef.current, done, '');
  }, []);

  return (
    <section className="wh" aria-label="本週總覽">
      <div className="wh-info">
        <div className="wh-kicker">
          <span className="wh-pill">Week {weekNum}</span>
          <span className="wh-kick-txt">{who ? `${who} 的暑假` : '本週進度'}</span>
          {/* v257: 手機版 header 不再放週切換——改到這裡（桌機以 CSS 隱藏） */}
          {onPrevWeek && onNextWeek && (
            <span className="wh-weeknav">
              <button onClick={onPrevWeek} disabled={weekIdx <= 0} aria-label="上一週">‹</button>
              <button onClick={onNextWeek} disabled={weekIdx >= (weekOrder ? weekOrder.length : 1) - 1} aria-label="下一週">›</button>
            </span>
          )}
        </div>
        <h1 className="wh-title">{title}</h1>
        {(enTheme || (week.dateRange && week.dateRange !== '—')) && (
          <div className="wh-meta">
            {enTheme && <span className="wh-theme-en">{enTheme}</span>}
            {week.dateRange && week.dateRange !== '—' && <span className="wh-date">{week.dateRange}</span>}
          </div>
        )}
      </div>
      <div className="wh-side">
        {total > 0 ? (
          <>
            <div className="wh-ring-wrap" role="img" aria-label={`本週完成度 ${pct}%`}>
              <svg className="wh-ring" viewBox="0 0 110 110">
                <circle className="wh-ring-bg" cx="55" cy="55" r={R}/>
                <circle ref={ringRef} className="wh-ring-fill" cx="55" cy="55" r={R}
                  strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - pct / 100)}/>
              </svg>
              <span className="wh-ring-num"><b ref={pctRef}>{pct}%</b><i>完成度</i></span>
            </div>
            {/* v302: Hero 改成「進度環＋兩個數字磚」——Alan 喜歡這個乾淨的樣子（不用太複雜） */}
            <div className="wh-side-info">
              <div className="wh-stats">
                <div className="wh-stat"><b ref={doneRef}>{done}</b><i>已完成</i></div>
                <div className="wh-stat"><b>{total}</b><i>本週練習</i></div>
              </div>
              {allDone && <span className="wh-done-msg">🎉 本週全部完成！</span>}
            </div>
          </>
        ) : (
          <span className="wh-empty">{syncing ? '正在讀取最新內容…' : '老師正在準備本週內容，可以先回顧前幾週'}</span>
        )}
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════
   v792 ▶ 今天做這個（Alan 2026-12-12：「我希望學生一上線就知道今天要幹嘛」）
   版面不動，只在大廳最上面加一條：今天的份量、一顆開始按鈕、本週進度、Formative 倒數、
   今天做完之後的錯題複習、考前一週的考前複習、最近要加強的觀念。
   計算都在 today-plan.js（有測試）；這裡只負責排順序與畫面。
   ⚠ 只在「這一週＝今天所在的那一週」才出現——學生翻到別週看，份量算出來沒有意義。
══════════════════════════════════════════════════════ */
const TP_CAT_ORDER = ['vocab', 'ltvocab', 'word', 'grammar', 'reading', 'mock'];   // 單字 → 字詞 → 文法 → 閱讀 → 考卷
function tpOrderTasks(items, categories) {
  const rank = (it) => { const i = TP_CAT_ORDER.indexOf(it._cat); return i < 0 ? 50 + (categories || []).findIndex(c => c.id === it._cat) : i; };
  const art = {}; qmGroupByArticle(items).forEach((g, gi) => (g.single ? [g.single] : g.items).forEach(it => { art[it.id] = gi; }));
  return items.slice().sort((a, b) => rank(a) - rank(b) || (art[a.id] || 0) - (art[b.id] || 0) || qmItemRank(a) - qmItemRank(b));
}
/* 上下兩張卡（今天做這個／本週作業）共用同一份順序與「今天那幾個」——v793 Alan：「本週作業要非常明確排列」 */
function tpComputePlan({ week, weekId, allItems, categories, qmProg, range, now }) {
  const TP = window.TodayPlanCore; if (!TP) return null;
  const hw = (week && week.homework) || {};
  const playable = (allItems || []).filter(it => getQuizItems([it]).length > 0);
  const assigned = playable.filter(it => hw[it.id]);
  const list = tpOrderTasks(assigned.length ? assigned : playable, categories);   // 老師沒指定作業：整週的單元
  const tasks = list.map(it => { const p = (qmProg || {})[`${weekId}_${it.id}`]; return { id: it.id, it, done: !!(p && p.done), doneAt: p && p.done ? (p.ts || 0) : 0 }; });
  const r = TP.planToday({ tasks, now, range });
  const todayKey = TP.dayKey(now);
  const doneTodayList = tasks.filter(t => t.done && t.doneAt && TP.dayKey(t.doneAt) === todayKey);
  const todo = tasks.filter(t => !t.done).slice(0, Math.max(0, r.quota - r.doneToday));
  const today = doneTodayList.concat(todo);
  return { ...r, tasks, today, todayIds: new Set(today.map(t => t.id)), order: new Map(tasks.map((t, i) => [t.id, i])),
    next: tasks.find(t => !t.done) || null, assignedMode: assigned.length > 0 };
}
function useMyAttempts(user, isTeacher) {
  const [list, setList] = useQM([]);
  useQME(() => {
    setList([]);
    if (!user || isTeacher || !window.firebase) return;
    let dead = false;
    window.firebase.firestore().collection('progress').doc(user.uid).collection('attempts')
      .where('at', '>=', Date.now() - 60 * 86400000).orderBy('at', 'desc').limit(300).get()
      .then(s => { if (!dead) setList(s.docs.map(d => d.data())); })
      .catch(e => console.warn('attempts', e && e.code));
    return () => { dead = true; };
  }, [user && user.uid, isTeacher]);
  return list;
}
/* ══ v793 🚀 挑戰更難的 ═════════════════════════════════════════════════════
   本週作業全部做完才出現。AI 用這週的字與文法出 10 題、難一級的選擇題，
   程式檢查＋AI 不看答案自己解一次，對不上的題目丟掉（見 challenge.js）。
   一題一題作答、馬上看對錯（跟錯題複習同一種作答方式）；可以按「這題怪怪的」回報給老師。
   ⚠ 老師預覽不存任何東西、不算次數上限。 */
/* v807：最近 AI 出過的題目（這台裝置最多記 80 題），下次出題避開 */
function askedKey() { const u = window._currentUser; return 'alan-asked:' + ((u && u.uid) || 'anon'); }
function askedList() { try { return JSON.parse(localStorage.getItem(askedKey()) || '[]'); } catch (e) { return []; } }
function askedAdd(qs) { try { localStorage.setItem(askedKey(), JSON.stringify(askedList().concat(qs.map(x => x.q)).slice(-80))); } catch (e) {} }
/* 一批單元裡已經有的題目文字（老師出的選擇題、填空） */
function qmQuestionTexts(items) {
  const out = [];
  (items || []).forEach(it => (it.questions || []).forEach(q => { const s = String((q && (q.sentence || q.q)) || '').replace(/\s+/g, ' ').trim(); if (/[A-Za-z].*\s.*[A-Za-z]/.test(s)) out.push(s); }));
  return out.slice(0, 24);
}
async function chalGenerate({ grade, src, level }) {
  const CC = window.ChallengeCore;
  const model = (typeof GN_MODEL !== 'undefined' && GN_MODEL) || 'claude-haiku-4-5';
  const avoid = CC.avoidFor(src, askedList());
  const p = CC.makePrompt({ grade, src, level, avoid });
  const qs = await window._aiAsk({ model, max_tokens: 3500, system: p.system, messages: [{ role: 'user', content: p.user }] },
    (d) => { const r = CC.dropSeen(CC.keepForSource(CC.parse(d && d.content && d.content[0] && d.content[0].text), src), avoid); return r.length ? r : null; }, 60000);
  const sp = CC.solvePrompt(qs);
  const ans = await window._aiAsk({ model, max_tokens: 400, system: sp.system, messages: [{ role: 'user', content: sp.user }] },
    (d) => CC.parseSolved(d && d.content && d.content[0] && d.content[0].text, qs.length), 40000).catch(() => null);
  const out = CC.keepSolved(qs, ans).slice(0, CC.WANT);
  askedAdd(out);
  return out;
}
function chalStartedKey(uid, ts) { return 'alan-chal-started:' + (uid || 'anon') + ':' + window.ChallengeCore.dayStamp(ts); }
/* 今天用掉幾輪：存檔的輪數與「開始過」的次數取大的——中途離開再重開也算一次，不然可以一直叫 AI 出題 */
function chalUsedToday(qmProg, weekId, uid, tag) {
  const CC = window.ChallengeCore, now = Date.now();
  return Math.max(CC.roundsToday(qmProg, weekId, now, tag), (() => { try { return +localStorage.getItem(chalStartedKey(uid, now) + (tag ? ':' + tag : '')) || 0; } catch (e) { return 0; } })());
}
/* v807 今天還可以重出幾組（亂做／太難時換新題目；跟挑戰的輪數分開算） */
function redoKey() { const u = window._currentUser; return 'alan-redo:' + ((u && u.uid) || 'anon') + ':' + window.ChallengeCore.dayStamp(Date.now()); }
function redoLeft() { try { return Math.max(0, window.ChallengeCore.REDO_MAX - (+localStorage.getItem(redoKey()) || 0)); } catch (e) { return 0; } }
function redoUse() { try { localStorage.setItem(redoKey(), String((+localStorage.getItem(redoKey()) || 0) + 1)); } catch (e) {} }
/* 一般測驗要重出時，AI 可以用的範圍：這份題目考的那幾個單字（單字卡裡出現在題目或選項的） */
function redoSrcOf(item, allItems, catId) {
  const CC = window.ChallengeCore; if (!CC || !item) return null;
  const fc = (allItems || []).find(x => x && x.type === 'flashcard' && x.id === item.linkedFlashcardId);
  if (fc) {
    const text = ' ' + JSON.stringify(item.questions || []).toLowerCase() + ' ';
    const cards = (fc.cards || []).filter(c => c && c.term && text.includes(String(c.term).toLowerCase()));
    return { ...CC.sourceOf({ items: { vocab: [{ ...fc, cards: cards.length >= 4 ? cards : fc.cards }] } }), avoid: qmQuestionTexts([item]) };
  }
  return catId === 'grammar' || catId === 'word' ? { ...CC.sourceOf({ items: { [catId]: [item] } }), avoid: qmQuestionTexts([item]) } : null;
}
const REDO_SAY = {
  rush: { big: '🐢', t: '這次做太快了，慢慢看！', s: '有好幾題還沒讀完就按了。換一組新的題目，這次每一題先看完再選。', b: '換一組新題目 →' },
  hard: { big: '🌱', t: '這一組有點難，沒關係！', s: '我們換一組簡單一點的，一步一步來。', b: '換一組簡單一點的 →' },
};
function ChallengePlayer({ week, weekId, grade, round, isTeacher, onClose, src, level: level0, label: label0, saveAs, tag, onFinish }) {   // tag='b'＝複習前幾週（輪數分開算）   // v803：src／level／label＝學生選的科目與難度
  const CC = window.ChallengeCore;
  const [st, setSt] = useQM({ phase: 'loading', qs: [], err: '' });
  const [idx, setIdx] = useQM(0);
  const [picked, setPicked] = useQM(null);
  const [right, setRight] = useQM(0);
  const [wrong, setWrong] = useQM([]);
  const [flagged, setFlagged] = useQM({});
  const [tick, setTick] = useQM(0);
  /* v807：亂做 → 同難度換一組；太難 → 降一級。saveAs＝從一般測驗換過來的，成績記回那一份作業 */
  const [level, setLevel] = useQM(level0);
  const [redo, setRedo] = useQM(0);
  const [verdict, setVerdict] = useQM('ok');
  const runs = React.useRef([]), shownAt = React.useRef(0);
  const label = level === level0 ? label0 : String(label0 || '').replace(/[^・]*$/, CC.levelZh(level));
  const keyRef = React.useRef(saveAs ? saveAs.key : CC.keyOf(weekId, Date.now(), (tag || '') + round));
  useQME(() => {
    let dead = false;
    setSt({ phase: 'loading', qs: [], err: '' }); setIdx(0); setPicked(null); setRight(0); setWrong([]);
    const u = window._currentUser;
    runs.current = []; setVerdict('ok');
    if (!isTeacher && !saveAs && !redo) { try { const k = chalStartedKey(u && u.uid, Date.now()) + (tag ? ':' + tag : ''); localStorage.setItem(k, String((+localStorage.getItem(k) || 0) + 1)); } catch (e) {} }
    chalGenerate({ grade, src: src || CC.sourceOf(week), level })
      .then(qs => { if (dead) return; if (qs.length < CC.MIN_OK) setSt({ phase: 'error', qs: [], err: '這次 AI 出的題目檢查沒過關，為了不給你錯的題目，先不出。等一下再試一次。' });
        else setSt({ phase: 'quiz', qs: qs.map(q => CC.shuffle(q, keyRef.current + redo)), err: '' }); })
      .catch(e => { if (!dead) setSt({ phase: 'error', qs: [], err: 'AI 現在沒有回應（' + ((e && e.message) || '連線問題').slice(0, 60) + '），等一下再試。' }); });
    return () => { dead = true; };
  }, [tick]);
  const q = st.qs[idx];
  useQME(() => { if (st.phase === 'quiz') shownAt.current = Date.now(); }, [idx, st.phase, tick]);
  const choose = (i) => {
    if (picked != null || !q) return;
    runs.current.push({ ms: Date.now() - shownAt.current, ok: i === q.answer, text: q.q + ' ' + q.options.join(' ') });
    setPicked(i);
    if (i === q.answer) setRight(r => r + 1);
    // v798：多存學生選了什麼＋四個選項——老師才看得出是學生錯、還是 AI 題目有兩個都對
    else setWrong(w => w.concat([{ q: q.q, answer: q.options[q.answer], picked: q.options[i], choices: q.options.join(' / ') }]));
  };
  const flag = () => {
    if (!q || flagged[idx]) return;
    setFlagged(f => ({ ...f, [idx]: true }));
    if (!isTeacher && window.recordAttempt) window.recordAttempt(keyRef.current + '-flag', { title: q.q, type: 'challenge-flag' },
      { wrongQuestions: [{ q: q.q, options: q.options.join(' / '), answer: q.options[q.answer], picked: picked != null ? q.options[picked] : '' }] });
  };
  const next = () => {
    if (idx + 1 < st.qs.length) { setIdx(idx + 1); setPicked(null); return; }
    const total = st.qs.length;
    if (onFinish) onFinish();
    const v = CC.judgeRun(runs.current, total), again = v !== 'ok' && (isTeacher || redoLeft() > 0);
    setVerdict(again ? v : 'ok');
    if (saveAs) {
      // 亂做的不算成績（只留作答紀錄給老師看），換一組新的再算
      if (!isTeacher) { if (v === 'rush' && again) { if (window.recordAttempt) window.recordAttempt(saveAs.key, { ...saveAs.item, title: saveAs.item.title + '（做太快）' }, { score: right, total, wrongQuestions: wrong }); }
        else { saveQuizModeCompletion(saveAs.key, saveAs.item, { score: right, total, wrongQuestions: wrong }); if (saveAs.onSaved) saveAs.onSaved(); } }
    } else if (!isTeacher) saveQuizModeCompletion(keyRef.current, { id: keyRef.current, title: (tag === 'b' ? '🔁 複習單字' : level >= 1 ? '🚀 挑戰題' : '✏️ 再練一組') + (label ? '・' + label : '') + (v === 'rush' ? '（做太快）' : ''), type: 'challenge' }, { score: right, total, wrongQuestions: wrong });
    setSt(s => ({ ...s, phase: 'done' }));
  };
  const again = () => {
    if (!isTeacher) redoUse();
    setLevel(l => CC.nextLevel(verdict, l));
    if (!saveAs) keyRef.current = CC.keyOf(weekId, Date.now(), (tag || '') + round) + '-r' + (redo + 1);
    setRedo(r => r + 1); setTick(t => t + 1);
  };
  const homeZh = saveAs ? '回單元' : '完成，回去';
  const body = (() => {
    if (st.phase === 'loading' && (saveAs || redo || level < 1)) return (<div className="dl-done"><div className="dl-big">✏️</div><h2>正在出新題目…</h2><div className="dl-reward dl-note">難度：{CC.levelZh(level)}，大約 20 秒。</div></div>);
    if (st.phase === 'loading') return (<div className="dl-done"><div className="dl-big">🚀</div><h2>正在出挑戰題…</h2><div className="dl-reward dl-note">用教過的單字和文法出 10 題比較難的{label ? `（${label}）` : ''}，大約 20 秒。</div></div>);
    if (st.phase === 'error') return (<div className="dl-done"><div className="dl-big">🙈</div><h2>這次沒出成功</h2><div className="dl-reward dl-note">{st.err}</div>
      <div className="dl-acts"><button className="dl-btn" onClick={onClose}>回大廳</button></div></div>);
    if (st.phase === 'done') {
      const total = st.qs.length, pct = Math.round(right / total * 100), say = REDO_SAY[verdict];
      if (say) return (<div className="dl-done"><div className="dl-big">{say.big}</div><h2>{say.t}</h2>
        <div className="dl-score"><b>{right}</b> / {total} 題答對</div><div className="dl-reward dl-note">{say.s}</div>
        <div className="dl-acts"><button className="dl-btn primary" onClick={again}>{say.b}</button><button className="dl-btn" onClick={() => onClose(pct >= 80)}>先休息</button></div></div>);
      if (saveAs) return (<div className="dl-done"><div className="dl-big">{pct >= 80 ? '🎉' : '💪'}</div><h2>{pct >= 80 ? '這一關過了！' : '做完了，再拚一下！'}</h2>
        <div className="dl-score"><b>{right}</b> / {total} 題答對</div>
        <div className="dl-acts"><button className="dl-btn primary" onClick={() => onClose(pct >= 80)}>{homeZh}</button></div></div>);
      return (<div className="dl-done"><div className="dl-big">{pct >= 80 ? '🏆' : '💪'}</div><h2>{level >= 1 ? '挑戰完成！' : '做完了！'}</h2>
        <div className="dl-score"><b>{right}</b> / {total} 題答對</div>
        <div className="dl-reward">{isTeacher ? '（老師預覽：不存紀錄、不給星星）' : pct >= 80 ? '⭐ 80 分以上，+3 顆星！' : '再挑戰一次，80 分以上就有 3 顆星。'}</div>
        <div className="dl-acts"><button className="dl-btn primary" onClick={onClose}>{homeZh}</button></div></div>);
    }
    return (<>
      <div className="dl-top"><span>{tag === 'b' ? '🔁 複習' : saveAs || level < 1 ? '✏️ 新題目' : '🚀 挑戰題'}・第 <b>{idx + 1}</b> / {st.qs.length} 題</span><span className="dl-tag">{label || '比作業難一點'}</span>
        <button className="dl-x" onClick={onClose}>離開（這一輪不算）</button></div>
      <div className="dl-bar"><i style={{ width: Math.round(idx / st.qs.length * 100) + '%' }}/></div>
      <div className="dl-q">
        <div className="dl-qtext">{q.q}</div>
        <div className="dl-opts">
          {q.options.map((o, i) => {
            const state = picked == null ? '' : (i === q.answer ? ' good' : (picked === i ? ' bad' : ''));
            return <button key={i} className={'dl-opt' + state} disabled={picked != null} onClick={() => choose(i)}><span className="dl-no">{i + 1}</span>{o}</button>;
          })}
        </div>
        {picked != null && (
          <div className={'dl-fb ' + (picked === q.answer ? 'good' : 'bad')}>
            {picked === q.answer ? '✅ 答對了！' : <>❌ 正確答案：<b>{q.options[q.answer]}</b></>}
            {q.explain && <div className="dl-exp">{q.explain}</div>}
          </div>
        )}
        <div className="dl-foot">
          <button className="dl-btn ghost" disabled={!!flagged[idx]} onClick={flag}>{flagged[idx] ? '已經告訴老師了' : '🤔 這題怪怪的'}</button>
          <span className="dl-sp"/>
          {picked != null && <button className="dl-btn primary" autoFocus onClick={next}>{idx + 1 >= st.qs.length ? '完成 ✓' : '下一題 →'}</button>}
        </div>
      </div>
    </>);
  })();
  return ReactDOM.createPortal(<div className="dl-ov"><div className="dl-panel">{body}</div></div>, document.body);
}

/* ══ v840/v841 🎯 期末單字總複習：全部單字卡背過 → 隨機考 20 題 → 80 分過關 → 錯的練到對 → 中師 ══
   題目與規則在 exam-sprint.js。老師打開是預覽：不存紀錄、不給星星。 */
const esMemKey = (g, side) => { const u = window._currentUser; return 'alan-es:' + ((u && u.uid) || 'anon') + ':' + g + side; };
const esMem = (g, side) => { try { return JSON.parse(localStorage.getItem(esMemKey(g, side)) || '{}') || {}; } catch (e) { return {}; } };
const esSay = (w) => { try { (window.speakTTS || window.speakText)(w, { lang: 'en-US', rate: 0.82 }); } catch (e) {} };
function esParts(s) {   // 「[線索] ___」→ 一段一段
  return s.split(/(\[[^\]]*\])/).filter(Boolean).map(p => (p[0] === '[' ? { clue: true, t: p.slice(1, -1) } : { t: p }));
}
function ExamSprintPlayer({ grade, qmProg, isTeacher, onClose, onGrammar, first, weeks }) {
  const ES = window.ExamSprint;
  const [side, setSide] = useQM(first || 'it');
  const [mine, setMine] = useQM({});   // 這次剛過的（雲端還沒回來也要打勾）
  const isDone = (s) => !!mine[s] || (!isTeacher && ES.passed(qmProg, grade, s));
  const [phase, setPhase] = useQM('start');   // start → cards → quiz → result → end
  const [qs, setQs] = useQM(() => ES.pick(grade, side, esMem(grade, side)));
  const [cards, setCards] = useQM([]);   // 這一輪的單字卡
  const [fix, setFix] = useQM(false);    // 正在把錯的練到對（不算分數）
  const [at, setAt] = useQM(0);
  const [picked, setPicked] = useQM(null);
  const [right, setRight] = useQM(0);
  const [wrong, setWrong] = useQM([]);
  const [combo, setCombo] = useQM(0);
  /* v847 文章填空：cz＝這次的兩篇、ca＝第幾篇、fill＝每格填的字、on＝正在填哪一格、chk＝對過答案了 */
  const [cz, setCz] = useQM([]), [ca, setCa] = useQM(0), [fill, setFill] = useQM([]), [on, setOn] = useQM(0), [chk, setChk] = useQM(false);
  const total = qs.length + cz.reduce((n, c) => n + c.ans.length, 0);
  const [round, setRound] = useQM(1);
  const lock = React.useRef(false), timer = React.useRef(0);
  const zh = ES.SIDES.find(s => s.id === side).zh;
  useQME(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; clearTimeout(timer.current); }; }, []);
  const sfx = (n) => { if (window.playSound) window.playSound(n); };
  /* 考到一半關掉／重新整理 → 記在這台裝置，回來從同一題接著考（也免得考不好就重開一份） */
  const runKey = esMemKey(grade, side) + ':run';
  const loadRun = () => { try { const x = JSON.parse(localStorage.getItem(runKey) || 'null'); const bk = new Map(ES.bank(grade, side).map(b => [b.id, b.s + b.bad]));   // 題庫改過 → 舊的那份不接著考（v845）
    const cs = new Map(ES.clozes(grade, side).map(c => [c.id, c.s]));
    return x && Array.isArray(x.qs) && x.qs.length && Array.isArray(x.cz) && x.cz.every(c => cs.get(c.id) === c.s) && (x.at < x.qs.length || x.ca < x.cz.length) && x.qs.every(b => bk.get(b.id) === b.s + b.bad) ? x : null; } catch (e) { return null; } };
  const saveRun = (x) => { if (isTeacher) return; try { if (x) localStorage.setItem(runKey, JSON.stringify(x)); else localStorage.removeItem(runKey); } catch (e) {} };
  const paused = phase === 'start' && !isTeacher ? loadRun() : null;
  const resume = () => { setQs(paused.qs); setAt(paused.at); setRight(paused.right); setWrong(paused.wrong || []); setCombo(0); setPicked(null); setFix(false); lock.current = false; setCz(paused.cz); if (paused.at < paused.qs.length) setPhase('quiz'); else openCz(paused.ca || 0); };
  const openCz = (i) => { setCa(i); setFill([]); setOn(0); setChk(false); setPhase('cloze'); };
  const all = useQMM(() => ES.words(grade, side, qs.map(q => q.id)), [grade, side, qs]);
  const knowKey = esMemKey(grade, side) + ':know';
  /* v849（Alan：「還不熟／會了」改成上一個／下一個，比較直覺）：照順序翻，翻完最後一個就問要不要考。翻到第幾個記在這台裝置 */
  const [ci, setCi] = useQM(0);
  const goCards = (first) => {   // first＝剛剛錯的字，排最前面；[]＝從頭；沒給＝接著上次翻到的地方
    let n = 0; if (!first) { try { const v = JSON.parse(localStorage.getItem(knowKey) || '0'); n = Array.isArray(v) ? v.length : +v || 0; } catch (e) {} }
    if (n >= all.length) { setPhase('ready'); return; }   // 上次已經全部翻完 → 直接問要不要考
    const fs = new Set((first || []).map(x => x.w));
    setCards(all.slice().sort((a, b) => (fs.has(b.w) ? 1 : 0) - (fs.has(a.w) ? 1 : 0))); setCi(Math.max(0, n - 1)); setLast(false); setPhase('cards');
  };
  /* v851（Alan：「原本的單字卡還是要存在，單純讓學生複習，學生比較熟悉」）：背單字直接用平常那一套單字卡。
     課程裡有同一個字（意思也對得上）→ 用平常的圖片、中文、例句；沒有 → 用總複習自己的，不放圖 */
  const deck = useQMM(() => {
    const WI = window.wordImages, by = new Map();
    Object.values(weeks || {}).forEach(w => Object.values((w && w.items) || {}).forEach(l => (Array.isArray(l) ? l : []).forEach(it => (it && Array.isArray(it.cards) ? it.cards : []).forEach(c => {
      if (!c || !c.term || !WI) return; const k = WI.key(c.term); if (!by.has(k)) by.set(k, []); by.get(k).push(c); }))));
    return { id: 'exam-' + grade + '-' + side, title: `期末${zh}單字`, startAt: ci, paged: true, cards: cards.map(x => {
      const same = (WI && by.get(WI.key(x.w)) || []).filter(c => c.zh && WI.sameMeaning({ term: x.w, zh: x.zh }, c));
      const pic = same.find(c => c.imageUrl && !WI.expires(c.imageUrl)), c = pic || same[0];
      return { id: 'es-' + x.w, term: x.w, zh: c ? c.zh : x.zh, example: (c && c.example) || x.ex, imageUrl: pic ? pic.imageUrl : '' }; }) };
  }, [cards, weeks]);
  const [last, setLast] = useQM(false);   // 看到最後一張了 → 「開始考」亮起來
  const seeCard = (c, mode) => {
    if (mode !== 'card') return; const n = cards.findIndex(x => 'es-' + x.w === c.id) + 1; if (!n) return;
    try { localStorage.setItem(knowKey, JSON.stringify(n)); } catch (e) {} if (n >= cards.length) setLast(true);
  };
  /* v846（Alan：「點進去就複習單字卡，複習完直接做練習，不要跳來跳去」）：沒有考到一半的 → 不再多一頁開場，直接背 */
  React.useLayoutEffect(() => { if (phase === 'start' && !paused) goCards(); }, [phase, side]);
  const goQuiz = () => { setCz(ES.pickCloze(grade, side, esMem(grade, side))); setCa(0); setAt(0); setPicked(null); setRight(0); setWrong([]); setCombo(0); setFix(false); lock.current = false; setPhase('quiz'); };
  const begin = (s) => {   // 換一邊：重新選題，回到開場（上面的外師／中師隨時可以點；學生考試中不能換）
    clearTimeout(timer.current); lock.current = false; setPicked(null); setSide(s); setQs(ES.pick(grade, s, esMem(grade, s))); setRound(1); setFix(false); setPhase('start');
  };
  const q = qs[at];
  const finish = (r, w) => {
    if (!fix) saveRun(null);
    if (fix) { if (w.length) startFix(w); else { sfx('complete'); setWrong([]); setFix(false); setRound(n => n + 1); setPhase('fixed'); } return; }
    try { localStorage.setItem(esMemKey(grade, side), JSON.stringify(ES.remember(esMem(grade, side), qs, w.map(x => x.id), cz, w.filter(x => x.cz).map(x => x.w)))); } catch (e) {}
    const pct = Math.round(r / total * 100);
    if (!isTeacher) {
      const key = ES.keyOf(grade, side);
      saveQuizModeCompletion(key, { id: key, title: `🎯 期末${zh}單字總複習`, type: 'challenge' }, { score: r, total,
        wrongQuestions: w.map(x => ({ q: x.s.replace(/[\[\]]/g, ''), answer: x.ans, picked: x.picked, choices: x.opts.join(' / ') })) });
    }
    if (pct >= ES.PASS) setMine(m => ({ ...m, [side]: 1 }));
    sfx(pct >= ES.PASS ? 'complete' : 'wrong');
    setPhase('result');
  };
  const startFix = (w) => { setQs(ES.redo(grade, side, w)); setAt(0); setPicked(null); setRight(0); setWrong([]); setCombo(0); setFix(true); lock.current = false; setRound(n => n + 1); setPhase('quiz'); };
  const next = (r, w) => { lock.current = false; if (at + 1 < qs.length) { setAt(at + 1); setPicked(null); } else if (!fix && cz.length) openCz(0); else finish(r, w); };
  const choose = (o) => {
    if (lock.current || picked != null) return;
    lock.current = true; setPicked(o);
    if (!fix) { const good = o === q.ans; saveRun({ qs, cz, ca: 0, at: at + 1, right: right + (good ? 1 : 0), wrong: good ? wrong : wrong.concat([{ ...q, picked: o }]) }); }
    if (o === q.ans) { const r = right + 1; setRight(r); setCombo(c => c + 1); sfx('correct'); timer.current = setTimeout(() => next(r, wrong), 1100); }
    else { setWrong(wrong.concat([{ ...q, picked: o }])); setCombo(0); sfx('wrong'); }
  };
  /* 文章填空：點字→填進亮著的那一格，再跳到下一個空格；點格子可以換字。六格都填了才對答案 */
  const c0 = cz[ca], czFull = !!c0 && c0.ans.every((_, i) => fill[i]);
  const put = (w) => { if (chk) return; sfx('tap'); const f = c0.ans.map((_, i) => (fill[i] === w ? '' : fill[i] || '')); if (fill[on] !== w) f[on] = w; setFill(f);
    const k = c0.ans.map((_, i) => (on + 1 + i) % c0.ans.length).find(i => !f[i]); if (f[on] && k !== undefined) setOn(k); };
  const checkCz = () => {
    const zhOf = new Map(all.map(x => [x.w, x.zh])), bad = [];
    const sents = c0.s.replace(/[\[\]]/g, '').match(/[^.!?]+[.!?]+"?/g) || [];
    c0.ans.forEach((a, i) => { if (fill[i] !== a) bad.push({ cz: 1, id: c0.id + i, w: a, zh: zhOf.get(a) || '', ans: a, picked: fill[i], opts: c0.bank, s: (sents.find(t => t.includes('{' + a + '}')) || '').trim().replace('{' + a + '}', '___').replace(/\{([^}]+)\}/g, '$1') }); });
    const r = right + c0.ans.length - bad.length, w = wrong.concat(bad); setRight(r); setWrong(w); setChk(true); sfx(bad.length ? 'wrong' : 'correct');
    if (ca + 1 < cz.length) saveRun({ qs, cz, ca: ca + 1, at: qs.length, right: r, wrong: w }); else saveRun({ qs, cz, ca, at: qs.length, right, wrong });
  };
  const nextCz = () => (ca + 1 < cz.length ? openCz(ca + 1) : finish(right, wrong));
  useQME(() => { const b = document.querySelector('.es-ov'); if (b) b.scrollTop = 0; }, [phase, ca]);
  const again = (withCards) => {   // 換 20 題：剛剛錯的先，再來是沒出過的
    setQs(ES.pick(grade, side, esMem(grade, side))); setRound(n => n + 1);
    if (withCards) goCards(wrong); else goQuiz();
  };
  const other = ES.SIDES.find(s => s.id !== side), more = !isDone(other.id);   // 另一邊還沒過 → 可以接著做
  const goNext = () => (more ? begin(other.id) : setPhase('end'));
  const nextZh = more ? `繼續${other.zh}單字 →` : '完成 →';
  const pct = Math.round(right / total * 100), ok = pct >= ES.PASS, busy = (phase === 'quiz' || phase === 'cloze') && !isTeacher;
  const steps = (
    <ol className="es-steps eg-steps" aria-label="外師、中師">
      {ES.SIDES.map(s => <li key={s.id} className={s.id === side ? 'now' : isDone(s.id) ? 'done' : ''}><button type="button" onClick={() => begin(s.id)} disabled={busy} aria-current={s.id === side ? 'step' : undefined}><span>{isDone(s.id) ? '✓' : s.id === 'it' ? '1' : '2'}</span>{s.zh}單字</button></li>)}
    </ol>);
  let body;
  if (phase === 'start') body = !paused ? null : (
    <div className="es-mid es-boom" key={'start' + side}>
      <div className="es-ring" aria-hidden="true"><i/><i/><b>{side === 'it' ? '1' : '2'}</b></div>
      <p className="es-kick">期末單字總複習</p>
      <h2>{zh}單字</h2>
      <p className="es-lead">上次考到{paused.at < paused.qs.length ? `第 ${paused.at + 1} 題` : `文章填空第 ${paused.ca + 1} 篇`}，答對 {paused.right} 題。</p>
      <><button type="button" className="es-go" autoFocus onClick={resume}>接著考</button>
        <button type="button" className="es-link" onClick={() => goCards([])}>先回去背單字</button></>
    </div>);
  else if (phase === 'cards') body = !cards.length ? null : (
    <div className="es-deck" key={'deck' + side + round}>
      <window.FlashcardPlayer item={deck} onCardView={seeCard}/>
      <button type="button" className={'es-btn es-deckgo' + (last ? ' main' : '')} onClick={goQuiz}>{last ? '都看完了，開始考 →' : '背好了，直接考 →'}</button>
    </div>);
  else if (phase === 'ready') body = (
    <div className="es-mid es-boom" key={'ready' + side}>
      <div className="es-cup" aria-hidden="true">💪</div>
      <h2>{all.length} 個單字都背過了！</h2>
      <p className="es-lead">準備好了嗎？先考 {ES.N} 題，再做 2 篇文章填空，{ES.PASS} 分以上過關。</p>
      <button type="button" className="es-go" autoFocus onClick={goQuiz}>準備好了，開始考</button>
      <button type="button" className="es-link" onClick={() => goCards([])}>再背一遍</button>
    </div>);
  else if (phase === 'fixed') body = (
    <div className="es-mid es-boom" key={'fixed' + side}>
      <div className="es-cup" aria-hidden="true">🎉</div>
      <h2>錯的也練會了！</h2>
      <p className="es-lead">{zh}單字完成。</p>
      <button type="button" className="es-go" autoFocus onClick={goNext}>{nextZh}</button>
      {more && <button type="button" className="es-link" onClick={onClose}>先回教室</button>}
    </div>);
  else if (phase === 'quiz') { const good = picked === q.ans; body = (
    <div className="es-play">
      <div className="es-meta"><span>{fix ? '錯題再練' : zh + '填空'} {at + 1} / {qs.length}</span>{combo >= 3 && <span className="es-combo" key={combo}>🔥 連對 {combo} 題</span>}{isTeacher && !fix && cz.length > 0 && <button type="button" className="es-link" onClick={() => { clearTimeout(timer.current); openCz(0); }}>老師：直接看文章填空</button>}<span>答對 {right}</span></div>
      <div className="es-bar"><i style={{ width: (at + (picked != null ? 1 : 0)) / qs.length * 100 + '%' }}/></div>
      <p className="es-q" key={q.id}>
        {esParts(q.s).map((p, i) => { const inner = p.t.split('___'); const t = inner.length > 1 ? <>{inner[0]}<span className={'es-blank' + (picked == null ? '' : ' full')}>{picked == null ? '\u00a0' : q.ans}</span>{inner[1]}</> : p.t;
          return p.clue && picked != null ? <mark key={i}>{t}</mark> : <React.Fragment key={i}>{t}</React.Fragment>; })}
      </p>
      <div className="es-opts">
        {q.opts.map(o => <button type="button" key={o} disabled={picked != null} className={picked == null ? '' : o === q.ans ? 'good' : o === picked ? 'bad' : 'off'} onClick={() => choose(o)}>{o}</button>)}
      </div>
      <div className="es-fb" aria-live="polite">
        {picked != null && <><p><b>{good ? '答對了！' : '答案是 ' + q.ans}</b>　{q.zh}{!good && <small>線索在畫黃線的地方，再讀一次。</small>}</p>
          {!good && <button type="button" className="es-btn main" autoFocus onClick={() => next(right, wrong)}>{at + 1 < qs.length ? '下一題 →' : fix ? '繼續 →' : '做文章填空 →'}</button>}</>}
      </div>
    </div>); }
  else if (phase === 'cloze') { let n = 0, clue = false; const good = c0.ans.filter((a, i) => fill[i] === a).length; body = (
    <div className="es-play es-cz" key={c0.id}>
      <div className="es-meta"><span>文章填空 {ca + 1} / {cz.length}</span><span>{chk ? `答對 ${good} / ${c0.ans.length}` : '有 4 個字用不到'}</span></div>
      <div className="es-wb" role="group" aria-label="word bank">{c0.bank.map(w => <button type="button" key={w} disabled={chk} className={fill.includes(w) ? 'used' : ''} aria-pressed={fill.includes(w)} onClick={() => put(w)}>{w}</button>)}</div>
      <h2>{c0.t}</h2>
      <p className="es-tx">{c0.s.split(/(\{[^}]+\}|\[|\])/).filter(Boolean).map((p, i) => {
        if (p === '[' || p === ']') { clue = p === '['; return null; }
        if (p[0] === '{') { const k = n++, a = c0.ans[k], v = fill[k];
          return chk ? <span key={i} className={'gap ' + (v === a ? 'good' : 'bad')}>{v !== a && <s>{v}</s>}<b>{a}</b></span>
            : <button type="button" key={i} className={'gap' + (k === on ? ' on' : '') + (v ? ' full' : '')} aria-label={`第 ${k + 1} 格${v ? '：' + v : ''}`} onClick={() => setOn(k)}>{v || k + 1}</button>; }
        return clue && chk ? <mark key={i}>{p}</mark> : <React.Fragment key={i}>{p}</React.Fragment>; })}</p>
      {chk && good < c0.ans.length && <p className="es-lead">線索在畫黃線的地方，錯的那幾格再讀一次。</p>}
      <div className="es-row">{chk ? <button type="button" className="es-go" autoFocus onClick={nextCz}>{ca + 1 < cz.length ? '下一篇 →' : '看成績 →'}</button> : <button type="button" className="es-go" disabled={!czFull} onClick={checkCz}>{czFull ? '填好了，對答案' : `還有 ${c0.ans.filter((_, i) => !fill[i]).length} 格`}</button>}</div>
    </div>); }
  else if (phase === 'result') { const miss = Array.from(new Map(wrong.map(x => [x.w, x])).values()); body = (
    <div className="es-mid es-boom" key={'r' + round + side}>
      <div className={'es-score' + (ok ? ' ok' : '')}><b>{pct}</b><span>分</span></div>
      <h2>{ok ? `${zh}單字過關！` : '差一點，再練一次！'}</h2>
      <p className="es-lead">{total} 題答對 {right} 題{ok ? (isTeacher ? '（老師預覽，不存紀錄）' : '　⭐ +3 顆星') : `，${ES.PASS} 分以上就過關。`}</p>
      {miss.length > 0 && <ul className="es-miss">{miss.map(x => <li key={x.w}><b>{x.w}</b>{x.zh}</li>)}</ul>}
      {ok && miss.length > 0 && <p className="es-lead">這 {miss.length} 個字現在再練一次，練到對為止。</p>}
      {ok ? (miss.length ? <button type="button" className="es-go" autoFocus onClick={() => startFix(wrong)}>練錯的 {miss.length} 個字 →</button> : <button type="button" className="es-go" autoFocus onClick={goNext}>{nextZh}</button>)
        : <div className="es-row"><button type="button" className="es-btn" onClick={() => again(true)}>先回去背單字</button><button type="button" className="es-btn main" onClick={() => again(false)}>再考 {ES.N} 題 →</button></div>}
    </div>); }
  else body = (
    <div className="es-mid es-boom" key="end">
      <div className="es-cup" aria-hidden="true">🏆</div>
      <h2>總複習完成！</h2>
      <p className="es-lead">外師和中師都過關了。<br/>考試前想再練隨時可以進來，題目會不一樣。</p>
      {onGrammar ? <><button type="button" className="es-go" autoFocus onClick={onGrammar}>接著做文法總複習 →</button><button type="button" className="es-link" onClick={onClose}>回教室</button></> : <button type="button" className="es-go" autoFocus onClick={onClose}>回教室</button>}
    </div>);
  return ReactDOM.createPortal(
    <div className={'es-ov' + (phase === 'cards' ? ' deck' : '')} role="dialog" aria-modal="true" aria-label="期末單字總複習">
      <div className="es-top">{steps}{phase !== 'end' && <button type="button" className="es-x" onClick={onClose}>回教室</button>}</div>
      <div className="es-body">{body}</div>
    </div>, document.body);
}
window.ExamSprintPlayer = ExamSprintPlayer;

/* ══ v842 ✏️ G4 期末文法總複習（題目與規則在 exam-grammar.js）══
   三關：先看重點 → 考 20 題 → 80 分過關 → 錯的練到對。全部用點的或打字。考到一半離開可以接著考。 */
const egStore = (k, v) => { const u = window._currentUser, key = 'alan-eg:' + ((u && u.uid) || 'anon') + ':' + k;
  try { if (v === undefined) return JSON.parse(localStorage.getItem(key) || 'null'); if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} return null; };
const egMark = (s) => s.split(/(\*[^*]+\*)/).filter(Boolean).map((p, i) => (p[0] === '*' ? <u key={i} className="eg-u">{p.slice(1, -1)}</u> : <React.Fragment key={i}>{p}</React.Fragment>));
/* 重點裡會動的例句：螢光筆先畫過去 → 箭頭再指過去。滑到才播，按一下重播。
   字用一般網頁排版（會自動換行），箭頭的位置量出來再畫，所以手機、iPad、電腦都對得準。 */
function EgShow({ head, zh, ask, w, arrows, say }) {
  const box = React.useRef(null), els = React.useRef([]);
  const [run, setRun] = useQM(0);   // 0＝還沒滑到；1 以上＝播第幾次
  const [geo, setGeo] = useQM([]);
  React.useLayoutEffect(() => {
    const measure = () => { const b = box.current; if (!b) return;
      const next = (arrows || []).map(([f, t]) => { const A = els.current[f], B = els.current[t]; if (!A || !B) return null;
        const mid = (e) => e.offsetLeft + e.offsetWidth / 2, x1 = mid(A), x2 = mid(B), dy = B.offsetTop - A.offsetTop;
        const head = (x, y, s) => `M${x - 8} ${y - 2 * s} h16 l-8 ${13 * s} z`;
        if (Math.abs(dy) > 10) {   // 手機上換行了 → 走兩行中間的空白，不要壓到字
          const s = dy > 0 ? 1 : -1, y1 = s > 0 ? A.offsetTop + A.offsetHeight + 1 : A.offsetTop - 3, y2 = s > 0 ? B.offsetTop - 13 : B.offsetTop + B.offsetHeight + 13;
          return { h: head(x2, y2, s), d: `M${x1} ${y1} C${x1} ${y1 + 12 * s} ${x2} ${y2 - 14 * s} ${x2} ${y2}` };
        }
        const y1 = A.offsetTop - 4, y2 = B.offsetTop - 14, up = y2 - 16;
        return { h: head(x2, y2, 1), d: `M${x1} ${y1} C${x1} ${up} ${x2} ${up} ${x2} ${y2}` }; }).filter(Boolean);
      setGeo(g => (JSON.stringify(g) === JSON.stringify(next) ? g : next)); };
    measure();
    let ro = null; if (window.ResizeObserver) { ro = new ResizeObserver(measure); ro.observe(box.current); els.current.forEach(e => e && ro.observe(e)); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    return () => ro && ro.disconnect();
  }, []);
  useQME(() => {
    if (!window.IntersectionObserver) { setRun(1); return; }
    const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) { setRun(r => r || 1); io.disconnect(); } }, { threshold: 0.6 });
    io.observe(box.current); return () => io.disconnect();
  }, []);
  let n = 0; const marks = w.filter(x => x[2]).length;
  return (<div className={'eg-show' + (run ? ' play' : '') + (arrows ? '' : ' flat')}>
    {(head || ask) && <p className="hd">{ask || <><b>{head}</b>{zh}</>}</p>}
    <div className="ln" ref={box} role="button" tabIndex={0} title="再看一次" aria-label={w.map(x => x[0]).join(' ') + '，按一下重播動畫'} onClick={() => setRun(r => r + 1)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setRun(r => r + 1); } }}>
      {w.map((x, i) => { const k = x[2] ? n++ : 0; return (
        <span key={i} className={'w' + (x[2] ? ' ' + x[2] : '')} ref={e => { els.current[i] = e; }}><i key={run} style={{ animationDelay: k * 0.45 + 's' }}/><b>{x[0]}</b>{x[1] && <small>{x[1]}</small>}</span>); })}
      <svg key={'a' + run} aria-hidden="true">{geo.map((g, i) => { const at = marks * 0.45 + 0.15 + i * 0.6; return <g key={i}><path className="p" pathLength="1" d={g.d} style={{ animationDelay: at + 's' }}/><path className="h" d={g.h} style={{ animationDelay: at + 0.4 + 's' }}/></g>; })}</svg>
    </div>
    {say && <p>{say}</p>}</div>);
}
const egHl = (s) => String(s).split(/(\*[^*]+\*)/).filter(Boolean).map((p, i) => (p[0] === '*' ? <mark key={i}>{p.slice(1, -1)}</mark> : <React.Fragment key={i}>{p}</React.Fragment>));
function ExamGrammarPlayer({ grade, qmProg, isTeacher, onClose }) {
  const EG = window.ExamGrammar.forGrade(grade || 'g4'), last = EG.STAGES.length - 1, sk = EG.grade === 'g4' ? '' : EG.grade;   // sk：記在這台裝置的名字，G4 沿用舊的
  const [st, setSt] = useQM(() => EG.nextStage(isTeacher ? {} : qmProg) || 0);
  const [phase, setPhase] = useQM('start');   // start → notes → quiz → result →（fix）→ fixed
  const [qs, setQs] = useQM([]);
  const [at, setAt] = useQM(0);
  const [picked, setPicked] = useQM(null);
  const [typed, setTyped] = useQM('');
  const [right, setRight] = useQM(0);
  const [wrong, setWrong] = useQM([]);
  const [fix, setFix] = useQM(false);
  const [mine, setMine] = useQM({});   // 這次剛過的關（雲端還沒回來也要打勾）
  const lock = React.useRef(false), timer = React.useRef(0);
  const S = EG.STAGES[st], q = qs[at];
  const isDone = (n) => !!mine[n] || (!isTeacher && EG.passed(qmProg, n));
  const sfx = (n) => { if (window.playSound) window.playSound(n); };
  useQME(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; clearTimeout(timer.current); }; }, []);
  useQME(() => { const b = document.querySelector('.es-ov.eg'); if (b) b.scrollTop = 0; }, [phase, at, st]);
  const run = isTeacher ? null : egStore(sk + 'run' + st);
  const paused = run && run.qs && run.at < run.qs.length ? run : null;
  const start = (list, isFix) => { clearTimeout(timer.current); setQs(list); setFix(!!isFix); setAt(0); setPicked(null); setTyped(''); setRight(0); setWrong([]); lock.current = false; setPhase('quiz'); };
  const exam = () => start(EG.pick(st, egStore(sk + 'mem' + st)));
  const resume = () => { setQs(paused.qs); setFix(false); setAt(paused.at); setRight(paused.right); setWrong(paused.wrong); setPicked(null); setTyped(''); lock.current = false; setPhase('quiz'); };
  /* v843：老師試做，考到一半也能直接點別關；學生考試中不能換關 */
  const go = (n) => { clearTimeout(timer.current); setSt(n); setPhase('start'); };
  /* v846：沒有考到一半的 → 不多一頁開場，直接看重點 */
  React.useLayoutEffect(() => { if (phase === 'start' && !paused) setPhase('notes'); }, [phase, st]);
  const finish = (r, w) => {
    if (fix) { if (w.length) { setWrong(w); start(EG.redo(st, w), true); } else { sfx('complete'); setPhase('fixed'); } return; }
    const ok = Math.round(r / qs.length * 100) >= EG.PASS;
    if (!isTeacher) {
      egStore(sk + 'run' + st, null); egStore(sk + 'mem' + st, EG.remember(egStore(sk + 'mem' + st), qs, w.map(x => x.id)));
      const key = EG.keyOf(st);
      saveQuizModeCompletion(key, { id: key, title: `✏️ 期末 ${EG.label}：${S.zh}`, type: 'challenge' }, { score: r, total: qs.length,
        wrongQuestions: w.map(x => ({ q: x.kind === 'comma' ? '逗號要放哪裡？ ' + x.s : x.kind === 'mc' && x.g !== 'cj' ? `${x.ask} ${EG.strip(x.s)}${x.s.includes('*') ? `（${x.s.match(/\*(.+)\*/)[1]}）` : ''}` : x.kind === 'tap' ? `${x.ask}：${EG.strip(x.s)}` : x.s, answer: x.ans, picked: x.picked, choices: EG.choicesOf(x).join(' / ') })) });
    }
    if (ok) setMine(m => ({ ...m, [st]: 1 }));
    sfx(ok ? 'complete' : 'wrong'); setPhase('result');
  };
  const next = (r, w) => { lock.current = false; if (at + 1 < qs.length) { setAt(at + 1); setPicked(null); setTyped(''); } else finish(r, w); };
  const answer = (a) => {
    if (lock.current || picked != null || !String(a).trim()) return;
    lock.current = true; setPicked(a);
    const good = EG.right(q, a), r = right + (good ? 1 : 0), w = good ? wrong : wrong.concat([{ ...q, picked: a }]);
    setRight(r); setWrong(w); sfx(good ? 'correct' : 'wrong');
    if (!fix && !isTeacher) egStore(sk + 'run' + st, { qs, at: at + 1, right: r, wrong: w });   // 考到一半關掉，回來接著考
    if (good) timer.current = setTimeout(() => next(r, w), 1300);
  };
  const steps = (<ol className="es-steps eg-steps" aria-label="關卡">{EG.STAGES.map((s, i) => (<React.Fragment key={s.id}>
    {s.grp && (!i || EG.STAGES[i - 1].grp !== s.grp) && <li className="eg-grp">{s.grp}</li>}
    <li className={i === st ? 'now' : isDone(i) ? 'done' : ''}><button type="button" onClick={() => go(i)} disabled={phase === 'quiz' && !isTeacher} aria-current={i === st ? 'step' : undefined}><span>{isDone(i) ? '✓' : i + 1}</span>{s.tab || s.zh}</button></li></React.Fragment>))}</ol>);
  let body;
  if (phase === 'start') body = !paused ? null : (
    <div className="es-mid es-boom" key={'s' + st}>
      <p className="es-kick">第 {st + 1} 關</p>
      <h2>{S.name}</h2>
      <p className="es-lead">上次考到第 {paused.at + 1} 題，答對 {paused.right} 題。</p>
      <button type="button" className="es-go" onClick={resume}>接著考（第 {paused.at + 1} 題）</button>
      <button type="button" className="es-link" onClick={() => setPhase('notes')}>先回去看重點</button>
    </div>);
  else if (phase === 'notes') body = (
    <div className="es-play eg-notes">
      <div className="eg-nh"><h2>{S.name}</h2>{!paused && <button type="button" className="es-link" onClick={exam}>我都會了，直接考</button>}</div>
      {EG.NOTES[st].map(n => <section key={n.t} className={n.star ? 'star' : ''}><h3>{n.t}</h3>{n.show && <div className={'eg-shows' + (n.grid ? ' grid' : '')}>{n.show.map((x, i) => <EgShow key={st + '-' + i} {...x}/>)}</div>}{n.rows && <table><tbody>{n.rows.map((r, i) => <tr key={i}><th scope="row">{r[0]}</th><td>{egHl(r[1])}</td>{r[2] && <td className="ex">{egHl(r[2])}</td>}</tr>)}</tbody></table>}</section>)}
      <div className="es-row"><button type="button" className="es-go" onClick={paused ? resume : exam}>{paused ? `接著考（第 ${paused.at + 1} 題）` : `準備好了，考 ${EG.N} 題`}</button></div>
    </div>);
  else if (phase === 'quiz') { const shown = picked != null, good = shown && EG.right(q, picked), cut = q.s.split('___'), tip = shown && !good ? EG.hint(q, picked) : '';
    const cls = (o) => (!shown ? '' : o === q.ans ? 'good' : o === picked ? 'bad' : 'off');
    const ws = q.s.split(' '), put = (i) => ws.map((x, j) => (j === i ? x + ',' : x)).join(' ');
    body = (
    <div className={'es-play eg-play eg-' + q.kind} key={q.id + at}>
      <div className="es-meta"><span>{fix ? '錯題再練' : S.zh} {at + 1} / {qs.length}</span><span>答對 {right}</span></div>
      <div className="es-bar"><i style={{ width: (at + (shown ? 1 : 0)) / qs.length * 100 + '%' }}/></div>
      <p className="eg-ask">{q.ask}</p>
      {q.kind === 'tap' ? <p className="es-q eg-words">{q.s.split(' ').map((t, i, all) => { const w = EG.words(EG.strip(t))[0] || '', mark = t.includes('*') || all.slice(0, i).join(' ').split('*').length % 2 === 0,   /* 畫線的可以是好幾個字（phrase） */ tail = EG.strip(t).slice(w.length);
          return <span key={i}><button type="button" disabled={shown || mark} className={(mark ? 'eg-u ' : '') + (mark ? '' : cls(w) === 'off' ? '' : cls(w))} onClick={() => answer(w)}>{w}</button>{tail}</span>; })}</p>
        : q.kind === 'comma' ? <><p className="es-q eg-words">{ws.map((t, i) => { const last = i === ws.length - 1, me = put(i);
          return <span key={i}><button type="button" disabled={shown || last} className={shown ? (i === q.at ? 'good' : me === picked ? 'bad' : '') : ''} onClick={() => answer(me)}>{t}{shown && (i === q.at || me === picked) ? <b className="eg-cm">,</b> : null}</button></span>; })}</p>
          <div className="es-opts one"><button type="button" disabled={shown} className={q.at < 0 ? cls(q.s) : shown && picked === q.s ? 'bad' : shown ? 'off' : ''} onClick={() => answer(q.s)}>不用加逗號</button></div></>
        : <p className="es-q">{cut.length > 1 ? <>{cut[0]}<span className={'es-blank' + (shown ? ' full' : '')}>{shown ? q.ans : '\u00a0'}</span>{cut[1]}</> : egMark(q.s)}</p>}
      {q.kind === 'mc' && <div className={'es-opts' + (q.long ? ' one' : q.opts.length === 3 ? ' three' : '')}>{q.opts.map(o => <button type="button" key={o} disabled={shown} className={cls(o)} onClick={() => answer(o)}>{o}</button>)}</div>}
      {q.kind === 'type' && <form className="eg-form" onSubmit={e => { e.preventDefault(); answer(typed); }}>
        <input type="text" value={typed} readOnly={shown} className={shown ? (good ? 'good' : 'bad') : ''} onChange={e => setTyped(e.target.value)} placeholder="在這裡打字" aria-label="答案" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="done" autoFocus/>
        {!shown && <button type="submit" className="es-btn main" disabled={!typed.trim()}>送出</button>}</form>}
      {shown && q.hear && window.speakText && <p className="eg-hear">{Array.from(new Set([q.hear, q.ans, picked])).map(w => <button type="button" key={w} onClick={() => { clearTimeout(timer.current); if (good) timer.current = setTimeout(() => next(right, wrong), 2200); (window.speakTTS || window.speakText)(w, { lang: 'en-US', rate: 0.82 }); }} aria-label={`聽 ${w}`}>🔊 {w}</button>)}</p>}
      <div className="es-fb" aria-live="polite">{shown && <><p><b>{good ? '答對了！' : tip || (q.kind === 'comma' ? '再看一次：' : '答案是 ' + q.ans)}</b>{tip ? '　答案是 ' + q.ans : ''}<small>{q.why}</small></p>
        {!good && <button type="button" className="es-btn main" onClick={() => next(right, wrong)}>{at + 1 < qs.length ? '下一題 →' : fix ? '繼續 →' : '看成績 →'}</button>}</>}</div>
    </div>); }
  else if (phase === 'result') { const pct = Math.round(right / qs.length * 100), ok = pct >= EG.PASS; body = (
    <div className="es-mid es-boom" key="r">
      <div className={'es-score' + (ok ? ' ok' : '')}><b>{pct}</b><span>分</span></div>
      <h2>{ok ? `${S.zh} 過關！` : '差一點，再練一次！'}</h2>
      <p className="es-lead">{qs.length} 題答對 {right} 題{ok ? (isTeacher ? '（老師預覽，不存紀錄）' : '　⭐ +3 顆星') : `，${EG.PASS} 分以上就過關。`}</p>
      {wrong.length > 0 ? <><button type="button" className="es-go" onClick={() => start(EG.redo(st, wrong), true)}>把錯的 {wrong.length} 題練到會</button>
          <button type="button" className="es-link" onClick={() => (ok ? (st < last ? go(st + 1) : onClose()) : setPhase('notes'))}>{ok ? (st < last ? '先去下一關' : '回教室') : '先回去看重點'}</button></>
        : <button type="button" className="es-go" onClick={() => (st < last ? go(st + 1) : onClose())}>{st < last ? '下一關 →' : '完成 →'}</button>}
    </div>); }
  else { const done = isDone(st); body = (
    <div className="es-mid es-boom" key="f"><div className="es-cup" aria-hidden="true">💪</div><h2>錯的都練會了！</h2>
      <p className="es-lead">{done ? (st < last ? '可以去下一關了。' : '每一關都練過了，考試加油！') : `再考一次 ${EG.N} 題，${EG.PASS} 分以上就過關。`}</p>
      <button type="button" className="es-go" onClick={() => (!done ? exam() : st < last ? go(st + 1) : onClose())}>{!done ? '再考一次 →' : st < last ? '下一關 →' : '完成 →'}</button></div>); }
  return ReactDOM.createPortal(<div className="es-ov eg" role="dialog" aria-modal="true" aria-label={`期末 ${EG.label} 總複習`}>
    <div className="es-top">{steps}<button type="button" className="es-x" onClick={onClose}>回教室</button></div><div className="es-body">{body}</div></div>, document.body);
}
window.ExamGrammarPlayer = ExamGrammarPlayer;

/* ══ v800 🏫 這週學校在上什麼（Alan：「學生一點進來，可以先看進度表？本週進度、要練習什麼，要非常好上手跟好用」）══
   大廳最上面一張卡：照匯入的學校進度表，把這週外師／中師在上的每一科列出來，
   每一科直接連到網站上對應的練習（Reading→單字、Word Study→字彙學習、Grammar→文法），
   右邊是「做完幾個／去練習」。老師還沒出那一科的練習 → 寫「老師準備中」，不放按鈕。
   ⚠ 進度表沒匯入的年級（pace 是 null）整張不出現，不要留一條空的。 */
// 整段被括號包住的（G6「(Figurative Language - p194)」）拿掉外層括號；只有尾巴的「(pp. 137-147)」不動，交給 _swkPages
const _swkStrip = (s) => { const t = String(s || '').trim(); const m = t.match(/^\(\s*([^()]*)\s*\)$/); return (m ? m[1] : t).trim(); };
// 「Horses as Healers (pp. 137-147)」→ 主題「Horses as Healers」＋頁數「pp. 137-147」
const _swkPages = (s) => { const m = String(s || '').match(/^(.*?)\s*\(\s*(pp?\.\s*[^)]*)\)\s*$/i); return m ? [m[1].trim(), m[2].trim()] : [String(s || '').trim(), '']; };
const _swkNorm = (s) => String(s || '').toLowerCase().replace(/^\s*(the|a|an|from)\s+/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/* 單元標題跟學校進度上的主題對不對得上：主題用 & , + 拆開，任一段（夠長）跟標題互相包含就算 */
function swkTitleMatch(title, topic) {
  const t = _swkNorm(title); if (!t) return false;
  return String(topic || '').split(/&|,|\+|\band\b/i).map(_swkNorm).filter(x => x.length >= 5)
    .some(x => t.includes(x) || (t.length >= 5 && x.includes(t)));
}
function swkRows({ pace, week, weekId, categories, qmProg, weeks, weekOrder }) {
  if (!pace) return null;
  const clean = (s) => _swkStrip(window.pacingClean ? window.pacingClean(s) : s);
  const cat = (id) => (categories || []).find(c => c.id === id) || null;
  const isDone = (wid, it) => { const p = (qmProg || {})[`${wid}_${it.id}`]; return !!(p && p.done); };
  /* 這一週這一類沒有單元時往回找（中師一篇課文教 8 週，練習常常出在前一週）：
     同一學期、最多回頭 8 週，標題對得上學校主題的單元才算 */
  const lookBack = (catId, topic) => {
    if (!topic || !weeks || !weekOrder) return null;
    const i0 = weekOrder.indexOf(weekId); if (i0 <= 0) return null;
    const term = qmTermKey(weekId);
    for (let i = i0 - 1; i >= Math.max(0, i0 - 8); i--) {
      const wid = weekOrder[i], w = weeks[wid];
      if (!w || w.archived || (term && qmTermKey(wid) && qmTermKey(wid) !== term)) continue;
      const list = getQuizItems(((w.items || {})[catId]) || []).filter(it => swkTitleMatch(it.title, topic));
      if (list.length) return { wid, list };
    }
    return null;
  };
  const names = (list) => Array.from(new Set(list.map(it => String(it.title || '').replace(/\s*[（(].*$/, '').replace(/\s*·.*$/, '').trim()).filter(Boolean)));
  const row = (key, subj, topic, sub, catId, opt) => {
    const c = cat(catId); if (!c) return null;
    let wid = weekId, list = getQuizItems(((week && week.items) || {})[catId] || []);
    if (!list.length) { const lb = lookBack(catId, (opt && opt.match) || topic); if (lb) { wid = lb.wid; list = lb.list; } }
    const next = list.find(it => !isDone(wid, it)) || null;
    let sub2 = sub;
    if (opt && opt.showNames && list.length) { const n = names(list); sub2 = n.slice(0, 3).join('・') + (n.length > 3 ? '…' : ''); }
    return { key, subj, topic, sub: sub2, list, cat: c, wid, past: wid !== weekId, total: list.length,
      done: list.filter(it => isDone(wid, it)).length, next };
  };
  const it = pace.it || {}, lt = pace.lt || {};
  const IT = [], LT = [];
  const [itR, itP] = _swkPages(clean(it.reading)), [ltR, ltP] = _swkPages(clean(lt.reading));
  if (it.reading) IT.push(row('it-r', 'Reading', itR, [itP, clean(it.skill)].filter(Boolean).join(' · '), 'vocab'));
  if (it.wordStudy) IT.push(row('it-ws', 'Word Study', clean(it.wordStudy), '', 'word', { showNames: true }));
  if (lt.reading || lt.vocab) LT.push(row('lt-r', 'Reading', ltR || '單字',
    [ltP, lt.vocab ? '單字 ' + clean(lt.vocab) : '', clean(lt.skill)].filter(Boolean).join(' · '), 'ltvocab'));
  const gr = clean(lt.grammarHw || lt.grammar);
  if (gr) LT.push(row('lt-g', 'Grammar', gr, '', 'grammar'));
  // 學校進度表上沒有、但這週老師有出的：閱讀寫作／綜合考卷（有東西才列，不往回找）
  /* v809：大廳只剩這一張卡了 → **每一類**都要檢查（進度表那週沒排文法、但老師有出文法，以前在六大分類看得到，現在也不能漏） */
  const covered = new Set([...IT, ...LT].filter(Boolean).map(r => r.cat.id));
  const MORE = (categories || []).filter(c => !covered.has(c.id)).map(c => {
    const id = c.id;
    const list = getQuizItems(((week && week.items) || {})[id] || []); if (!list.length) return null;
    return { key: 'x-' + id, subj: c.titleZh || c.title, list, cat: c, wid: weekId, past: false, total: list.length,
      done: list.filter(x => isDone(weekId, x)).length, next: list.find(x => !isDone(weekId, x)) || null };
  }).filter(Boolean);
  return { IT: IT.filter(Boolean), LT: LT.filter(Boolean), MORE };
}
/* v807（Alan：「先把這週進度放在最上面，寫清楚一點；不需要今天要練這個」）：
   大廳第一張。每一科：學校在上什麼 → 網站上要練的單元（有哪些單字、做到第幾個）→ 一點就進那個單元的獨立區。
   沒有匯入進度表的年級：照分類列出這週的單元。 */
/* v809：「📌 作業」還剩幾天——本週作業清單拿掉之後，期限寫在單元上 */
function swkDue(d, now) {
  if (!d) return '';
  const a = new Date(now || Date.now()); a.setHours(0, 0, 0, 0);
  const n = Math.round((new Date(d + 'T00:00:00') - a) / 86400000);
  return n > 1 ? `${n} 天後到期` : n === 1 ? '明天到期' : n === 0 ? '今天到期' : '已過期';
}
/* 這個單元是不是作業、期限哪一天、作業的部分做完了沒。hw＝那一週的 homework（{ 單元id: { dueDate } }） */
function swkHw(u, hw, wid, qmProg) {
  const list = u.items.filter(it => (hw || {})[it.id]);
  if (!list.length) return null;
  const left = list.filter(it => !((qmProg || {})[`${wid}_${it.id}`] || {}).done);
  const due = left.map(it => hw[it.id].dueDate).filter(Boolean).sort()[0] || '';
  return { done: !left.length, due };
}
function SchoolWeekCard({ pace, nextF, week, weekId, categories, qmProg, weeks, weekOrder, isCurrent, onOpen }) {
  const rows = useQMM(() => {
    const r = swkRows({ pace, week, weekId, categories, qmProg, weeks, weekOrder });
    if (r && (r.IT.length || r.LT.length)) return r;
    const all = (categories || []).map(c => ({ key: 'c-' + c.id, subj: c.titleZh || c.title, topic: '', sub: '', cat: c, wid: weekId, past: false,
      list: getQuizItems(((week && week.items) || {})[c.id] || []) })).filter(x => x.list.length).map(x => ({ ...x, total: x.list.length }));
    return all.length ? { IT: [], LT: [], MORE: [], ALL: all } : null;
  }, [pace, week, weekId, categories, qmProg, weeks, weekOrder]);
  const [more, setMore] = useQM({});
  if (!rows) return null;
  const nf = nextF || {};
  const examNow = ['it', 'lt'].map(s => nf[s] && nf[s].in === 0 ? { s, name: nf[s].name } : null).filter(Boolean);
  const examSoon = ['it', 'lt'].map(s => nf[s] && nf[s].in === 1 ? { s, name: nf[s].name } : null).filter(Boolean);
  const side = (s) => (s === 'it' ? '外師' : '中師');
  const examShort = (n) => String(n || '').replace(/\s*\(.*\)\s*$/, '');
  const row = (r) => {
    const units = r.total ? qmUnits(r.list, r.wid, qmProg) : [];
    const shown = more[r.key] ? units : units.slice(0, 4);
    const pastNo = r.past ? (String(r.wid).match(/W(\d+)/) || [])[1] : '';
    return (
      <li key={r.key} className={'swk-row' + (units.length ? '' : ' wait')}>
        <div className="swk-top">
          <span className="swk-subj">{r.subj}</span>
          {r.topic ? <span className="swk-txt"><b>{r.topic}</b>{r.sub && !/ws$/.test(r.key) ? <em>{r.sub}</em> : null}</span> : null}
          {!units.length && <span className="swk-wait">老師準備中</span>}
        </div>
        {units.length > 0 && (
          <ul className="swk-units">
            {shown.map(u => (
              <li key={u.key}>
                <button type="button" className={'swk-unit' + (u.next ? '' : ' done')} onClick={() => onOpen && onOpen(r.wid, r.cat, u.items[0].id)}
                  aria-label={`${u.name}，完成 ${u.done} / ${u.total}`}>
                  <span className="swk-ut"><b>{u.name}</b><em>{qmUnitHint(u, 4)}</em>
                    <span className="swk-bar"><i style={{ width: Math.round(u.done / u.total * 100) + '%' }}/></span></span>
                  <span className="swk-go"><span className="swk-n">{u.next ? `${u.done} / ${u.total} 關` : '✓ 完成'}</span>
                    <span className="swk-btn">{!u.next ? '再練' : u.done ? '繼續' : '開始'} →</span></span>
                </button>
              </li>
            ))}
            {units.length > shown.length && <li><button type="button" className="swk-more-btn" onClick={() => setMore(m => ({ ...m, [r.key]: true }))}>還有 {units.length - shown.length} 個單元</button></li>}
          </ul>
        )}
        {pastNo ? <div className="swk-past">這一課的練習在 Week {pastNo}</div> : null}
      </li>
    );
  };
  const n = (pace && pace.n) || (String(weekId).match(/W(\d+)/) || [])[1];
  const cols = [['外師 IT', rows.IT], ['中師 LT', rows.LT], ['這週的練習', rows.ALL || []], ['這週還有', rows.MORE]].filter(c => c[1].length);
  return (
    <section className="swk" aria-label="這週進度">
      <div className="swk-head">
        <div>
          <div className="swk-kick">WEEK {n}{week && week.dateRange ? <em>{week.dateRange}</em> : null}</div>
          <h2 className="swk-title">🏫 {isCurrent ? '這週進度' : `第 ${n} 週進度`}</h2>
        </div>
        <div className="swk-exams">
          {examNow.map(x => <span key={x.s} className="swk-exam now">📝 這週考 {side(x.s)} {examShort(x.name)}</span>)}
          {examSoon.map(x => <span key={x.s} className="swk-exam soon">下週考 {side(x.s)} {examShort(x.name)}</span>)}
        </div>
      </div>
      <div className="swk-cols">
        {cols.map(c => <div key={c[0]} className="swk-col"><div className="swk-who">{c[0]}</div><ul>{c[1].map(row)}</ul></div>)}
      </div>
    </section>
  );
}

/* ══ v809 這週的路線（Alan：「這週進度還是太複雜，應該直接有我的口語說：這週外師要準備…、中師要準備…，
   然後就先從單字開始，再到下一個」「改成英文：Minn 的 Vocabulary、Word Study 的什麼、中師要準備 Grammar 的…」）══
   一次只給一件事：① 老師用講的 ② 一個大按鈕 ③ 後面的步驟排成一列。純函式，測試直接跑。 */
const WG_SUBJ = { vocab: 'Vocabulary', ltvocab: 'Vocabulary', word: 'Word Study', grammar: 'Grammar', reading: 'Reading', mock: 'Practice Exam' };
const WG_RANK = ['Vocabulary', 'Word Study', 'Grammar', 'Reading', 'Practice Exam'];
const wgSubj = (c) => (/單字$/.test(c.titleZh || '') ? 'Vocabulary' : WG_SUBJ[c.id] || c.title || c.titleZh || '');
/* 外師／中師：分類名稱有寫就照寫；學校課表上 Word Study 是外師、Grammar 是中師（沒有課表的年級不猜） */
const wgSide = (c, pace) => ((String(c.titleZh || '').match(/^(外師|中師)/) || [])[1] || (pace ? { word: '外師', grammar: '中師' }[c.id] : '') || '');
const wgName = (s) => String(s || '').replace(/^from\s+/i, '').replace(/\s*相關的字$/, '').trim();
const wgUniq = (a) => Array.from(new Set(a.filter(Boolean)));
const wgList = (a, n) => (a.length > n ? a.slice(0, n).join('、') + ` 等 ${a.length} 組` : a.join('、'));
const wgLabel = (s) => (s.side ? s.side + ' ' : '') + s.subj;
function wgPlan(props) {
  const { pace, week, weekId, categories, qmProg } = props;
  let r = swkRows(props);
  if (!r || !(r.IT.length || r.LT.length)) r = { IT: [], LT: [], MORE: (categories || []).map(c => ({ key: 'c-' + c.id, cat: c, wid: weekId, past: false,
    list: getQuizItems(((week && week.items) || {})[c.id] || []) })).filter(x => x.list.length) };
  const hw = (week && week.homework) || {};
  const steps = [], others = [], wait = [];
  [...r.IT, ...r.LT, ...r.MORE].forEach(row => {
    const side = wgSide(row.cat, pace), subj = wgSubj(row.cat), base = { side, subj, cat: row.cat, wid: row.wid };
    if (!row.list.length) { wait.push(base); return; }
    const all = qmUnits(row.list, row.wid, qmProg).map(u => ({ ...u, hw: row.past ? null : swkHw(u, hw, row.wid, qmProg) }));
    const other = (u) => others.push({ ...base, unit: u, pastNo: row.past ? (String(row.wid).match(/W(\d+)/) || [])[1] : '' });
    if (row.past) { all.forEach(other); return; }              // 前幾週的：不排進這週的路線
    const hasHw = all.some(u => u.hw);
    const pick = all.filter(u => !hasHw || u.hw);              // 這一科有指定作業 → 只排作業；沒有指定 → 全部都排
    if (hasHw) all.filter(u => !u.hw).forEach(other);
    const done = (u) => (u.hw ? u.hw.done : !u.next);
    const make = (us) => {
      const left = us.filter(u => !done(u)), one = us.length === 1 ? us[0] : null;
      return { ...base, key: row.cat.id + ':' + us[0].key, units: us, isHw: hasHw, names: wgUniq(us.map(u => wgName(u.name))), words: one ? one.words.length : 0,
        total: one ? one.total : us.length, did: one ? (left.length ? one.done : one.total) : us.length - left.length, unitWord: one ? '關' : '組',
        done: !left.length, next: left[0] || us[0], due: left.map(u => u.hw && u.hw.due).filter(Boolean).sort()[0] || '',
        dueAt: hasHw ? us.flatMap(u => u.items.map(it => (hw[it.id] || {}).dueDate)).filter(Boolean).sort()[0] || '' : '' };
    };
    /* 只有一關的小單元（Bio、Phon、Scope…）合成一個步驟，不要六列長得一樣 */
    const small = pick.filter(u => u.total === 1), big = pick.filter(u => u.total !== 1);
    big.slice().sort((a, b) => (/ \+ /.test(a.name) ? 1 : 0) - (/ \+ /.test(b.name) ? 1 : 0)).forEach(u => steps.push(make([u])));
    if (small.length) steps.push(make(small));
  });
  const SD = ['外師', '中師', ''], rank = (s) => SD.indexOf(s.side) * 100 + (WG_RANK.indexOf(s.subj) + 1 || 50);
  /* v833：作業先 → 期限近的先 → 同一天到期才照 外師→中師、單字→Word Study→Grammar→Reading（以前沒看期限，明天要交的會排在後面）。
     dueAt 用「這一組全部作業」的期限，做完不會跳位。 */
  const dk = (s) => (s.isHw ? '0' : '1') + (s.dueAt || '9999');
  steps.sort((a, b) => dk(a).localeCompare(dk(b)) || rank(a) - rank(b));
  return { steps, others, wait, cur: steps.findIndex(s => !s.done) };
}
function wgExam(nextF, side, wk) {
  const f = side && nextF && nextF[side === '外師' ? 'it' : 'lt'], fn = f ? String(f.name || '').replace(/\s*\(.*\)\s*$/, '') : '';
  return !fn ? '' : f.in === 0 ? `${wk}要考 ${fn}` : f.in === 1 ? `下週要考 ${fn}` : '';
}
/* v833 選練習那頁最上面固定一行：學校在上什麼、什麼時候考（那封信一天只出現一次，之後就看不到進度了） */
function wgTop({ steps }, { pace, nextF, when } = {}) {
  const clean = (t) => wgName(_swkPages(_swkStrip(window.pacingClean ? window.pacingClean(t) : t))[0]).replace(/\s*[-–—]\s*part\b.*$/i, '');
  return ['外師', '中師'].map(side => {
    const p = (pace && pace[side === '外師' ? 'it' : 'lt']) || {};
    const own = steps.filter(s => s.side === side && s.subj === 'Vocabulary').flatMap(s => s.names)[0];
    const topic = p.reading ? clean(p.reading) : own ? String(own).replace(/\s*[-–—]\s*part\b.*$/i, '') : '';
    return { side, topic, exam: wgExam(nextF, side, when || '這週') };
  }).filter(x => x.topic || x.exam);
}
/* v833 做完之後：整條路線上的下一個（已經照期限排好），不只看同一科 */
function wgUp({ steps }, itemId) {
  for (const s of steps) {
    if (s.done) continue;
    const u = s.units.find(x => !(x.hw ? x.hw.done : !x.next) && !x.items.some(it => it.id === itemId));
    if (u) return { u, cat: s.cat, wid: s.wid, side: s.side, subj: s.subj, due: (u.hw && u.hw.due) || '' };
  }
  return null;
}
/* v833 可不可以休息：照期限講，不用學生自己猜。urgent＝今天／明天到期或已經過期的還沒做完 */
function wgRest({ steps }, itemId, now) {
  const left = steps.filter(s => !s.done).flatMap(s => s.units).filter(u => !(u.hw ? u.hw.done : !u.next) && !u.items.some(it => it.id === itemId));
  if (!left.length) return { left: 0, urgent: false, say: '這週要準備的都做完了，可以休息了！' };
  const tag = (u) => swkDue(u.hw && u.hw.due, now);
  for (const [k, zh] of [['已過期', '已經過期限了'], ['今天到期', '今天到期'], ['明天到期', '明天到期']]) {
    const n = left.filter(u => tag(u) === k).length;
    if (n) return { left: left.length, urgent: true, n, zh, say: `還有 ${n} 份${zh}，先做完再休息比較好。` };
  }
  return { left: left.length, urgent: false, say: '不急著交的可以明天再做，想休息也可以。' };
}
/* v833 今天做了什麼：一課一行（收尾頁用） */
function wgToday({ weeks, qmProg, categories, now }) {
  const day = new Date(now || Date.now()).toDateString(), hit = {}, out = [];
  Object.keys(qmProg || {}).forEach(k => { const p = qmProg[k]; if (p && p.done && p.ts && new Date(p.ts).toDateString() === day) hit[k] = 1; });
  if (!Object.keys(hit).length) return out;
  Object.keys(weeks || {}).forEach(wid => { const w = weeks[wid]; if (!w || !w.items) return;
    (categories || []).forEach(c => {
      const mine = (w.items[c.id] || []).filter(it => hit[`${wid}_${it.id}`]); if (!mine.length) return;
      qmUnits(getQuizItems(w.items[c.id]), wid, qmProg).forEach(u => { const n = u.items.filter(it => hit[`${wid}_${it.id}`]).length;
        if (n) out.push({ key: wid + c.id + u.key, name: wgName(u.name), subj: wgSubj(c), n }); });
    }); });
  return out;
}
/* 老師講的話：照課表和作業組出來，不用每週打字 */
function wgSay({ steps }, { nextF, when } = {}) {
  /* v827（Alan：「會不會太亂？小朋友有點眼花撩亂」）：信只講「要準備什麼、要考什麼」。
     「老師還在準備」「用 Week 15 的練習」小朋友看了也不能做什麼，下一頁本來就看得到 → 不寫。整週都沒東西時由 wgNow 講一句。 */
  const lines = [], wk = when || '這週';
  ['外師', '中師', ''].forEach(side => {
    const mine = steps.filter(s => s.side === side), bySubj = {};
    mine.forEach(s => { (bySubj[s.subj] = bySubj[s.subj] || []).push(...s.names); });
    const parts = Object.keys(bySubj).map(k => {
      const ns = wgUniq(bySubj[k].map(n => (k === 'Vocabulary' ? n.replace(/\s*[-–—]\s*part\b.*$/i, '') : n)));
      return k === 'Vocabulary' ? `${wgList(ns, 2)} 的 Vocabulary` : `${k} 的 ${wgList(ns, 3)}`;
    });
    const exam = wgExam(nextF, side, wk);
    const soon = exam.startsWith('下週');                       // 「這週外師下週要考…」不通順 → 「外師下週要考…，這週要準備…」
    const name = side ? (lines.length || soon ? side : wk + side) : (lines.length ? '另外' : wk);
    const examTxt = exam ? (name.startsWith(wk) ? exam.replace(wk, '') : exam) + '，' : '';
    if (parts.length) lines.push(`${name}${examTxt}${soon && !lines.length ? wk : ''}要準備 ${parts.join('，還有 ')}。`);
    else if (exam) lines.push(`${name}${examTxt.slice(0, -1)}。`);
  });
  return lines;
}
function wgNow({ steps, cur, others }, when) {
  const lab = (x) => (x.side ? x.side + '的 ' : ' ') + x.subj;
  if (!steps.length) {                                         // v828：這週沒有練習 → 有前幾週的就先練那個（不再接「練習還沒放上來」，兩句會打架）
    const p = (others || []).find(o => o.pastNo && o.unit.next);
    return p ? `${when || '這週'}先練 Week ${p.pastNo} 的 ${p.subj}。` : '';
  }
  if (cur < 0) return '太棒了！這週要準備的都完成了。';
  const s = steps[cur], did = steps.filter(x => x.done);
  if (did.length) {
    /* v832：同一科分成好幾組時，不能說「Vocabulary 完成了，接下來練 Vocabulary」→ 講做完幾組、下一組叫什麼 */
    const same = did.filter(x => lab(x) === lab(s)), nm = wgList(s.names || [], 2);
    if (same.length) return `${lab(s).trim()} 做完 ${same.length} 組了，做得很好！接下來練${nm && !same.some(x => wgList(x.names || [], 2) === nm) ? ' ' + nm : '下一組'}。`;
    const full = wgUniq(did.map(lab)).filter(l => !steps.some(x => !x.done && lab(x) === l)).map(l => l.trim());   // 整科都做完的才說「完成了」
    return `${full.length ? full.join('、') + ' 完成了，' : ''}做得很好！接下來練${lab(s)}。`;
  }
  return s.did ? `上次做到一半，我們繼續練${lab(s)}。` : `我們先從${lab(s)} 開始！`;
}
/* 選練習那一頁的卡片：同一位老師的同一科＝一張。units＝這週要準備的、extra＝沒指定的或前幾週的（想多練才做） */
function wgCards(plan) {
  const out = [], of = (x) => {
    const key = x.side + '|' + x.subj;
    let c = out.find(y => y.key === key);
    if (!c) { c = { key, side: x.side, subj: x.subj, cat: x.cat, units: [], extra: [], cur: false }; out.push(c); }
    return c;
  };
  const ok = (u) => (u.hw ? u.hw.done : !u.next);
  plan.steps.forEach((s, i) => { const c = of(s); if (i === plan.cur) c.cur = true; s.units.forEach(u => c.units.push({ u, cat: s.cat, wid: s.wid, done: ok(u) })); });
  plan.others.forEach(o => of(o).extra.push({ u: o.unit, cat: o.cat, wid: o.wid, pastNo: o.pastNo, done: ok(o.unit) }));
  return out.map(c => {
    const main = c.units.length ? c.units : c.extra;
    return { ...c, total: main.length, did: main.filter(x => x.done).length, done: main.every(x => x.done),
      names: wgUniq(main.map(x => wgName(x.u.name))), due: c.units.filter(x => !x.done && x.u.hw && x.u.hw.due).map(x => x.u.hw.due).sort()[0] || '' };
  });
}
/* 做完一個單元：同一科還有沒有下一個？整週都好了沒？（剛做完的那一個一律當作完成，進度可能還沒更新到） */
function wgFin(plan, itemId) {
  const has = (x) => x.u.items.some(it => it.id === itemId), cards = wgCards(plan);
  const card = cards.find(c => c.units.some(has) || c.extra.some(has));
  if (!card) return null;
  const left = (c) => c.units.filter(x => !x.done && !has(x));
  return { card, name: wgName([...card.units, ...card.extra].find(has).u.name), next: left(card)[0] || null, up: wgUp(plan, itemId), all: cards.every(c => !left(c).length) };
}
/* ══ v809 學生的四頁（Alan：「變成遊戲那一種下一頁下一頁的感覺…但還是要有質感」）══
   老師說 → 選科目 → 選單元（只有一個就跳過）→ 練習 → 完成。不做成卡通：沿用登入頁的書桌照片、襯線字、米色紙。
   page 存在 app（練習時這個元件會被卸載），{ p, wk, k, id }；wk 不是現在這一週就不算數。 */
const GF_IMG = { vocab: 'vocab', ltvocab: 'ltvocab', word: 'word', grammar: 'grammar', reading: 'reading', mock: 'reading' };
const gfImg = (c) => `cards/${(c && GF_IMG[c.id]) || 'vocab'}.jpg`;
function GuideFlow({ page, setPage, nextF, isCurrent, onOpen, onExit, syncing, past, plan: planEl, review, me, grade, isTeacher, ...props }) {
  const { week, weekId, pace, categories, qmProg, weeks, weekOrder } = props;
  const plan = useQMM(() => wgPlan({ week, weekId, pace, categories, qmProg, weeks, weekOrder }), [week, weekId, pace, categories, qmProg, weeks, weekOrder]);
  const cards = useQMM(() => wgCards(plan), [plan]);
  /* v846 期末考前（W18、W19）：外師／中師的單字卡換成「期末單字總複習」「期末文法總複習」兩張，點進去就是整套（背→考）；
     老師原本放的練習收成下面一行，還是點得到。 */
  const ES = window.ExamSprint, EG = window.ExamGrammar && window.ExamGrammar.forGrade(grade), [exam, setExam] = useQM('');
  const exLines = (ES && (isTeacher || ES.OPEN) && ES.letter(weekId)) || null, exW = !!exLines && ES.isOn(grade), exG = !!exLines && !!EG && EG.isOn(grade),
    WS = window.ExamGrammar && window.ExamGrammar.forGrade(grade + 'ws'), exS = !!exLines && !!WS && (isTeacher || WS.OPEN) && WS.isOn(grade + 'ws');   // v857 第 3 張：Word Study（目前只有 G4）
  const exCards = !exLines ? [] : [
    exW && { id: 'w', name: '期末單字總複習', cat: { id: 'vocab' }, em: ES.SIDES.map(s => `${s.zh} ${ES.words(grade, s.id).length} 個字`).join('、'), total: 2, did: isTeacher ? 0 : ES.SIDES.filter(s => ES.passed(qmProg, grade, s.id)).length },
    exG && { id: 'g', name: '期末文法總複習', cat: { id: 'grammar' }, em: EG.STAGES[0].grp ? 'Phrase 和 Clause' : EG.STAGES.map(s => s.zh).join('、'), total: EG.STAGES.length, did: isTeacher ? 0 : EG.STAGES.filter((_, i) => EG.passed(qmProg, i)).length },
    exS && { id: 's', name: 'Word Study 總複習', cat: { id: 'word' }, em: 'oi/ow、Plurals、Roots', total: WS.STAGES.length, did: isTeacher ? 0 : WS.STAGES.filter((_, i) => WS.passed(qmProg, i)).length }].filter(Boolean);
  const exNext = exCards.find(c => c.did < c.total);
  const small = exCards.length ? cards.filter(c => c.subj !== 'Grammar' || exG) : [], big = cards.filter(c => !small.includes(c));
  const no = (pace && pace.n) || (String(weekId).match(/W(\d+)/) || [])[1];
  /* 老師說的那一頁：每天第一次進來才出現；看別週直接到選科目 */
  const sayKey = 'alan-say:' + ((window._currentUser && window._currentUser.uid) || 'anon'), today = new Date().toDateString() + '|' + weekId + (exLines ? '|exam' : '');
  const first = useQMM(() => { let v = ''; try { v = localStorage.getItem(sayKey) || ''; } catch (e) {} return isCurrent && v !== today ? 'say' : 'map'; }, [weekId, isCurrent]);
  const pg = page && page.wk === weekId ? page : { p: first };
  const go = (p, x) => { if (pg.p === 'say') { try { localStorage.setItem(sayKey, today); } catch (e) {} } setPage({ p, wk: weekId, ...x }); };
  const open = (x) => { setPage({ p: pg.p === 'sub' ? 'sub' : 'map', wk: weekId, k: pg.k }); onOpen(x.wid, x.cat, x.u.items[0].id, x.u.total === 1); };
  const pick = (c) => { const all = [...c.units, ...c.extra]; if (all.length === 1) open(all[0]); else go('sub', { k: c.key }); };
  const dueEl = (d) => (d ? <span className={'gf-due' + (/今天|已過期/.test(swkDue(d)) ? ' late' : '')}>作業 {swkDue(d)}</span> : null);
  const card = pg.p === 'sub' ? cards.find(c => c.key === pg.k) : null;
  const fin = pg.p === 'fin' ? wgFin(plan, pg.id) : null;
  const p = (pg.p === 'sub' && !card) || (pg.p === 'fin' && !fin) ? 'map' : pg.p;
  const back = p === 'say' ? onExit : p === 'map' ? () => go('say') : () => go('map');
  /* v832 外師／中師要一眼分得出來：單字兩張照片不同（cards/ltvocab.jpg），左上角都有大牌子 */
  const sideZh = (s) => (s ? <span className="gf-side">{s}</span> : null);

  const say = () => {
    const own = String((week && week.guideSay) || '').trim(), note = String((week && week.parentNote) || '').trim(), wk0 = isCurrent ? '這週' : `第 ${no} 週`, now = wgNow(plan, wk0);
    const lines = own ? own.split(/\n+/) : exLines || wgSay(plan, { nextF, when: wk0 });
    const lead = exCards.length ? (exNext ? `我們先從${exNext.name}開始！` : '總複習都過關了，考試加油！') : now;
    return (
      <div className="gf-spread">
        <figure className="gf-photo"><img src={gfImg(plan.steps[Math.max(0, plan.cur)] && plan.steps[Math.max(0, plan.cur)].cat)} alt=""/></figure>
        <div className="gf-text">
          <h1 className="gf-wk">Week {no}</h1>
          {week && week.dateRange && <div className="gf-date">{week.dateRange}</div>}
          <div className="gf-say">
            {lines.map((l, i) => <p key={i}>{l}</p>)}
            {note && <p>{note}</p>}
            <p className="gf-lead">{lead || (syncing ? '正在讀取這週的內容…' : '練習還沒放上來，放好就會出現在這裡。')}</p>
          </div>
          <div className="gf-sign">Alan</div>
          <button type="button" className="gf-go" onClick={() => go('map')}>{!exCards.length && plan.cur < 0 && cards.length ? '看這週的練習' : '開始準備'}</button>
        </div>
      </div>
    );
  };
  const top = exLines ? [] : wgTop(plan, { pace, nextF, when: isCurrent ? '這週' : `第 ${no} 週` });   // v847（Alan）：期末複習那兩週不寫學校進度和 Formative
  const allDone = plan.steps.length > 0 && plan.cur < 0;
  const map = () => (<>
    {top.length > 0 && <ul className="gf-top" aria-label="學校進度">
      {top.map(x => <li key={x.side}><b>{x.side}</b>{x.topic && <span>{x.topic}</span>}{x.exam && <em>{x.exam}</em>}</li>)}
    </ul>}
    <header className="gf-head">
      <div className="gf-date">Week {no}{week && week.dateRange ? ` · ${week.dateRange}` : ''}</div>
      <h1>{exCards.length ? '期末總複習' : !cards.length ? (syncing ? '正在讀取這週的內容…' : '老師還沒放這週的練習') : plan.steps.length && plan.cur < 0 ? '這週要準備的都完成了' : isCurrent ? '今天想練什麼？' : '想練哪一種？'}</h1>
      {!exCards.length && allDone && isCurrent && <p className="gf-rest">可以休息了。還想多練，再從下面選。</p>}
    </header>
    <div className={exCards.length && !big.length ? 'gf-cards gf-ex' + (exCards.length === 1 ? ' one' : exCards.length === 3 ? ' tri' : '') : exCards.length + big.length > 3 ? 'gf-cards gf-four' : exCards.length + big.length === 3 ? 'gf-cards gf-three' : 'gf-cards'}>
      {exCards.map(c => (
        <button type="button" key={c.id} className={'gf-card gf-exam' + (c === exNext ? ' cur' : '') + (c.did >= c.total ? ' done' : '')} onClick={() => setExam(c.id)}>
          <img src={gfImg(c.cat)} alt=""/>
          <span className="gf-c">
            <span className="gf-tag">{c.did >= c.total ? '過關了，可以再練' : c === exNext ? '從這裡開始' : ''}</span>
            <b>{c.name}</b>
            <em>{c.em}</em>
            <span className="gf-foot"><span className="gf-bar"><i style={{ width: Math.round(c.did / c.total * 100) + '%' }}/></span><span>{c.did} / {c.total}</span></span>
          </span>
        </button>
      ))}
      {big.map(c => (
        <button type="button" key={c.key} className={'gf-card' + (c.side ? ' gf-sided' : '') + (c.cur ? ' cur' : '') + (c.done ? ' done' : '')} onClick={() => pick(c)}>
          <img src={gfImg(c.cat)} alt=""/>
          {sideZh(c.side)}
          <span className="gf-c">
            <span className="gf-tag">{c.cur ? '從這裡開始' : c.done ? '完成' : ''}</span>
            <b>{c.subj}</b>
            <em>{wgList(c.names, 2).replace(' 組', ' 個')}</em>
            <span className="gf-foot"><span className="gf-bar"><i style={{ width: Math.round(c.did / c.total * 100) + '%' }}/></span><span>{c.did} / {c.total}</span></span>
            {!c.done && dueEl(c.due)}
          </span>
        </button>
      ))}
    </div>
    {small.length > 0 && <p className="gf-also"><span>這週的其他練習</span>{small.map(c => <button type="button" key={c.key} onClick={() => pick(c)}>{c.side} {c.subj}{c.done ? ' ✓' : ''}</button>)}</p>}
    {/* v850（Alan）：期末複習那兩週只留卡片，「期末考總複習未公開」和「接下來想做什麼」不放 */}
    <div className="gf-more">{past}{!exLines && review}{!exLines && planEl}</div>
  </>);
  const line = (x, i, cur) => (
    <li key={x.wid + x.u.key}>
      <button type="button" className={'gf-row' + (cur ? ' cur' : '') + (x.done ? ' done' : '')} onClick={() => open(x)}>
        <span className="gf-no">{x.done ? <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="完成"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg> : i}</span>
        <span className="gf-n"><b>{wgName(x.u.name)}</b><em>{x.u.words.length ? `${x.u.words.length} 個單字 · ` : ''}{x.u.done ? `完成 ${x.u.done} / ${x.u.total} 關` : `${x.u.total} 關`}{x.pastNo ? ` · Week ${x.pastNo}` : ''}</em></span>
        {!x.done && x.u.hw && dueEl(x.u.hw.due)}
        <span className="gf-act">{x.done ? '再練一次' : x.u.done ? '繼續' : '開始'}</span>
      </button>
    </li>
  );
  const sub = () => {
    const ni = card.units.findIndex(x => !x.done);
    return (
      <div className="gf-spread">
        <figure className="gf-photo"><img src={gfImg(card.cat)} alt=""/></figure>
        <div className="gf-text">
          {sideZh(card.side)}
          <h1 className="gf-wk">{card.subj}</h1>
          {card.units.length > 0 && <ol className="gf-toc">{card.units.map((x, i) => line(x, i + 1, i === ni))}</ol>}
          {card.extra.length > 0 && (<>
            {card.units.length > 0 && <h2 className="gf-h2">想多練</h2>}
            <ol className="gf-toc">{card.extra.map((x, i) => line(x, card.units.length + i + 1, false))}</ol></>)}
        </div>
      </div>
    );
  };
  /* 同一科 → 講下一組的名字；換科 → 講哪一位老師的哪一科 */
  const upName = (x, c) => (c && x.side === c.side && x.subj === c.subj ? wgName(x.u.name) : `${x.side ? x.side + ' ' : ''}${x.subj}`);
  const rest = pg.p === 'fin' || pg.p === 'bye' ? wgRest(plan, pg.id) : null;
  /* v833 收尾頁：今天做了什麼、下次從哪裡開始 */
  const bye = () => {
    const did = wgToday({ weeks: { ...(weeks || {}), [weekId]: week }, qmProg, categories }), up = wgUp(plan, pg.id);
    return (
      <div className="gf-bye">
        <h1 className="gf-wk">今天辛苦了！</h1>
        {did.length > 0 && <><div className="gf-date">今天做完的</div>
          <ul className="gf-did">{did.slice(0, 6).map(x => <li key={x.key}><b>{x.name}</b><span>{x.subj} · {x.n} 個練習</span></li>)}
            {did.length > 6 && <li><span>還有 {did.length - 6} 組</span></li>}</ul></>}
        <p className="gf-lead">{up ? `下次從${up.side ? up.side + '的' : ''} ${up.subj} 開始：${wgName(up.u.name)}` : '這週要準備的都做完了，好好休息！'}</p>
        {rest.urgent && <p className="gf-rest">記得還有 {rest.n} 份{rest.zh}。</p>}
        <button type="button" className="gf-go" onClick={() => { setPage({ p: 'map', wk: weekId }); onExit(); }}>結束今天的練習</button>
        <button type="button" className="gf-link" onClick={() => go('map')}>我還想再練一下</button>
      </div>
    );
  };
  const finish = () => (
    <div className="gf-spread">
      <figure className="gf-photo"><img src={gfImg(fin.card.cat)} alt=""/></figure>
      <div className="gf-text gf-fin">
        {sideZh(fin.card.side)}
        <div className="gf-date">{fin.card.subj}</div>
        <h1 className="gf-wk">{fin.name}</h1>
        <p className="gf-lead">{fin.up ? (fin.next ? '完成了，做得很好。' : `完成了！${fin.card.side ? fin.card.side + '的 ' : ''}${fin.card.subj} 都做完了。`) : '完成了，做得很好！'}</p>
        <p className="gf-rest">{rest.say}</p>
        {fin.up && <button type="button" className="gf-go" onClick={() => open(fin.up)}>繼續：{upName(fin.up, fin.card)}</button>}
        <button type="button" className={fin.up ? 'gf-stop' : 'gf-go'} onClick={() => go('bye', { id: pg.id })}>今天先到這裡</button>
        <button type="button" className="gf-link" onClick={() => go('map')}>{fin.up ? '回去選別的練習' : '還想多練一點'}</button>
      </div>
    </div>
  );
  return (
    <section className="gf" aria-label="這週要準備的">
      <nav className="gf-nav">
        <button type="button" className="gf-back" onClick={back}><span aria-hidden="true">←</span> 上一頁</button>
        {p !== 'me' && me && <button type="button" className="gf-back gf-me" onClick={() => go('me')}>我的成績</button>}
      </nav>
      <div key={p + (pg.k || '') + (pg.id || '')} className={'gf-page gf-p-' + p}>
        {p === 'say' ? say() : p === 'sub' ? sub() : p === 'fin' ? finish() : p === 'bye' ? bye() : p === 'me' ? <><header className="gf-head"><h1>我的成績</h1></header>{me}</> : map()}
      </div>
      {exam === 'w' && <ExamSprintPlayer weeks={weeks} grade={grade} qmProg={qmProg} isTeacher={isTeacher} first={isTeacher || !ES.passed(qmProg, grade, 'it') || ES.passed(qmProg, grade, 'lt') ? 'it' : 'lt'} onClose={() => setExam('')} onGrammar={exG ? () => setExam('g') : null}/>}
      {exam === 's' && <ExamGrammarPlayer key="ws" grade={grade + 'ws'} qmProg={qmProg} isTeacher={isTeacher} onClose={() => setExam('')}/>}
      {exam === 'g' && <ExamGrammarPlayer grade={grade} qmProg={qmProg} isTeacher={isTeacher} onClose={() => setExam('')}/>}
    </section>
  );
}

function TodayPlan({ week, weekId, allItems, categories, qmProg, weeks, weekOrder, range, pacing, grade, user, isTeacher, progressItems, cloudDaily, onOpenTask, onOpenPastTask }) {
  const TP = window.TodayPlanCore;
  const [sheet, setSheet] = useQM('');        // v803：'review'｜'preview'｜'challenge'（點了才打開的小視窗）
  const attempts = useMyAttempts(user, isTeacher);
  const [misOpen, setMisOpen] = useQM(false);
  const [misLoading, setMisLoading] = useQM(false);
  const [chal, setChal] = useQM(null);        // { round, src, level, label }
  const [rvw, setRvw] = useQM(0);             // v807 複習前幾週的單字（第幾輪；0＝沒開）
  const now = Date.now();
  const catOf = (id) => (categories || []).find(c => c.id === id);
  const plan = useQMM(() => tpComputePlan({ week, weekId, allItems, categories, qmProg, range, now }),
    [week, weekId, allItems, categories, qmProg, range && +range.start]);
  const exams = useQMM(() => (TP && pacing ? TP.nextExams(pacing, weekId) : []), [pacing, weekId]);
  const weak = useQMM(() => (TP ? TP.weakSkills(attempts) : []), [attempts]);
  /* 這學期所有能練的單元（考前複習、複習以前的共用） */
  const units = useQMM(() => {
    const term = qmTermKey(weekId), out = [];
    (weekOrder || []).forEach(wid => {
      const w = weeks && weeks[wid]; if (!w || !w.items || w.archived) return;
      if (term && qmTermKey(wid) && qmTermKey(wid) !== term) return;
      Object.keys(w.items).forEach(cid => (w.items[cid] || []).forEach(it => out.push({
        wid, id: it.id, it, catId: cid, cat: catOf(cid), skill: it.skill || '', homework: !!(w.homework || {})[it.id], playable: !!catOf(cid) && getQuizItems([it]).length > 0 })));
    });
    return out;
  }, [weeks, weekOrder, weekId, categories]);
  const review = useQMM(() => {
    if (!TP || !exams.length || exams[0].in > 1) return [];
    const range2 = exams.reduce((a, x) => ({ from: Math.min(a.from, x.from), to: Math.max(a.to, x.to) }), { from: 99, to: 0 });
    return TP.examReview({ units, range: range2, qmProg, weak, limit: 3 });
  }, [exams, units, qmProg, weak]);
  const rvwOk = useQMM(() => !!(TP && window.ChallengeCore && window._aiAsk) && new Set(reviewCards(units, weekId).map(c => String(c.term).toLowerCase())).size >= 6, [units, weekId]);
  const hasMistakes = useQMM(() => Object.values(progressItems || {}).some(p => p && Array.isArray(p.wrongQuestions) && p.wrongQuestions.length), [progressItems]);
  if (!plan || !plan.total) return null;
  /* 🚀 挑戰：本週作業全部做完才有；每天最多 2 輪（存檔的輪數與「開始過」的次數取大的——中途離開再重開也算一次，不然可以一直叫 AI 出題） */
  const CC = window.ChallengeCore;
  const chalUsed = CC ? chalUsedToday(qmProg, weekId, user && user.uid) : 0;
  const chalLeft = isTeacher ? CC && CC.MAX_PER_DAY : Math.max(0, ((CC && CC.MAX_PER_DAY) || 0) - chalUsed);

  const open = (t) => { const c = t.cat || catOf(t.it._cat); if (c) onOpenTask(c, t.id); };
  const openMistakes = () => {
    if (misLoading) return;
    if (window.DailyMistakeReview) { setMisOpen(true); return; }
    if (!window.loadDailyBundle) return;
    setMisLoading(true);
    window.loadDailyBundle().then(() => setMisOpen(true)).catch(e => console.warn('daily bundle', e)).finally(() => setMisLoading(false));
  };
  /* 同一課有好幾個單元，標題幾乎一樣——主字放題型（配對連線、拼字…），小字放課名（去掉「 · 字義選擇」這種尾巴） */
  const typeZh = (it) => QM_TYPE_ZH[it.type] || '';
  const lessonRaw = (it) => String(it.title || '').replace(/\s*[·・|｜]\s*[^·・|｜]*$/, '').trim();
  /* v793：主字跟下面「本週作業」同一個稱呼（qmShortLabel：字義選擇、配對連線…），不是籠統的題型名 */
  const label = (it) => { const l = lessonRaw(it); const s = l && l !== it.title ? qmShortLabel(it, l) : ''; return (s && s !== it.title ? s : '') || typeZh(it) || it.title || ''; };
  const lesson = (it) => typeZh(it) ? lessonRaw(it) : '';
  const exam = exams[0];
  const examText = exams.length ? exams.map(x => (x.side === 'it' ? '外師 ' : '中師 ') + x.name).join('、') + ' ' + TP.examWhen(exam.in) : '';
  const examNear = exams.filter(x => x.in <= 1);
  const weakText = weak.slice(0, 2).map(w => (window.skillName && window.skillName(w.skill)) || w.skill).filter(Boolean).join('、');
  const term = qmTermKey(weekId), wi = (weekOrder || []).indexOf(weekId);
  const sameTerm = (wid) => !!(weeks && weeks[wid]) && !weeks[wid].archived && !(term && qmTermKey(wid) && qmTermKey(wid) !== term);
  const nextNo = (((TP.weekNo(weekId) || 0) + 1));
  const nextWid = (weekOrder || []).find((wid, i) => i > wi && sameTerm(wid) && TP.weekNo(wid) === nextNo) || null;
  const nextPace = pacing && window.pacingForWeek ? window.pacingForWeek(pacing, `${term || 'x'}-W${String(nextNo).padStart(2, '0')}`) : null;
  const canPreview = !!(nextPace || nextWid);
  const chalWeeks = (weekOrder || []).slice(Math.max(0, wi - 8), wi + 1).filter(sameTerm).reverse();
  const chalSubs = plan.allDone && CC && window._aiAsk
    ? CC.subjectSources({ weeks, weekIds: chalWeeks, cats: ['vocab', 'ltvocab', 'word', 'grammar'].map(catOf).filter(Boolean) }) : [];
  const hasPast = hasMistakes || units.some(u => u.playable && TP.weekNo(u.wid) < TP.weekNo(weekId));

  const Tile = ({ ico, t, s: sub, on, dis }) => (
    <button type="button" className="tp-tile" onClick={on} disabled={!!dis}>
      <span className="tp-tile-i" aria-hidden="true">{ico}</span><span className="tp-tile-t"><b>{t}</b><em>{sub}</em></span><span className="tp-tile-go" aria-hidden="true">→</span>
    </button>);
  const rvwUsed = rvwOk ? chalUsedToday(qmProg, weekId, user && user.uid, 'b') : 0;
  const rvwLeft = isTeacher ? 1 : Math.max(0, ((CC && CC.REVIEW_MAX) || 0) - rvwUsed);
  const rvwTile = rvwOk && <Tile ico="🔁" t="複習前幾週的單字" s={rvwLeft > 0 ? '幫你挑 8 個以前的字，先看一遍再做新題目' : '今天複習完了，明天再來'} dis={rvwLeft <= 0} on={() => setRvw(rvwUsed + 1)}/>;
  const reviewTile = hasPast && <Tile ico="📕" t="其他複習" s="錯題、分數低的、文法和閱讀" on={() => setSheet('review')}/>;

  return (
    <section className={'tp' + (plan.allDone ? ' done' : ' slim')} aria-label="本週作業進度">
      {plan.allDone && <div className="tp-head"><div className="tp-title">🎉 這週的{plan.assignedMode ? '作業' : '練習'}都完成了！</div></div>}
      {plan.allDone && (<>
        <div className="tp-ask">接下來想做什麼？</div>
        <div className="tp-tiles">
          {chalSubs.length > 0 && <Tile ico="🚀" t="挑戰更難的" s={chalLeft > 0 ? `AI 出題，今天還可以 ${chalLeft} 輪` : '今天的挑戰做完了，明天再來'} on={() => setSheet('challenge')} dis={chalLeft <= 0}/>}
          {rvwTile}
          {reviewTile}
          {canPreview && <Tile ico="👀" t="預習下週" s="先看看下週要學什麼" on={() => setSheet('preview')}/>}
        </div>
      </>)}
      {!plan.allDone && rvwTile && <div className="tp-tiles tp-one">{rvwTile}</div>}
      <div className="tp-foot">
        {isTeacher && <em>老師預覽：學生看到的是自己的進度</em>}
        {!plan.allDone && hasPast && <button type="button" className="tp-link" onClick={() => setSheet('review')}>其他複習</button>}
      </div>
      {sheet === 'review' && <TpReviewSheet units={units} weekId={weekId} qmProg={qmProg} categories={categories} exam={review} weakText={weakText}
        label={label} lesson={lesson} hasMistakes={hasMistakes} misLoading={misLoading} onMistakes={openMistakes}
        onPick={(u) => onOpenPastTask && onOpenPastTask(u.wid, u.cat, u.id)} onClose={() => setSheet('')}/>}
      {sheet === 'preview' && <TpPreviewSheet no={nextNo} pace={nextPace} wid={nextWid} units={units} categories={categories} label={label} lesson={lesson}
        onPick={(u) => onOpenPastTask && onOpenPastTask(u.wid, u.cat, u.id)} onClose={() => setSheet('')}/>}
      {sheet === 'challenge' && <TpChallengeSheet subs={chalSubs} weekId={weekId} left={chalLeft} onClose={() => setSheet('')}
        onStart={(c) => { setSheet(''); setChal({ ...c, round: chalUsed + 1 }); }}/>}
      {chal && <ChallengePlayer week={week} weekId={weekId} grade={grade} round={chal.round} src={chal.src} level={chal.level} label={chal.label} isTeacher={isTeacher} onClose={() => setChal(null)}/>}
      {rvw > 0 && <ReviewWords units={units} weekId={weekId} grade={grade} progressItems={progressItems} isTeacher={isTeacher} round={rvw} onClose={() => setRvw(0)}/>}
      {misOpen && window.DailyMistakeReview && (
        <window.DailyMistakeReview user={user} isTeacher={isTeacher} weeks={weeks} weekOrder={weekOrder} weekId={weekId}
          progressItems={progressItems} cloudDaily={cloudDaily} onClose={() => setMisOpen(false)}/>
      )}
    </section>
  );
}

/* ══ v807 複習前幾週的單字（Alan：「學生忘記前幾週的單字但又想複習，總不能讓他自己跑到前面幾個 week」）══
   留在這一週就能做：系統挑 8 個以前的字 → 先一個一個點開看意思（忘記了沒關係）→ AI 出 10 題沒做過的。 */
function reviewSeenKey() { const u = window._currentUser; return 'alan-rvw:' + ((u && u.uid) || 'anon'); }
function reviewSeen() { try { return JSON.parse(localStorage.getItem(reviewSeenKey()) || '{}'); } catch (e) { return {}; } }
function reviewWrong(progressItems) {
  const m = {}, add = (w) => { const k = String(w || '').trim().toLowerCase(); if (k && k.length < 40) m[k] = (m[k] || 0) + 1; };
  Object.values(progressItems || {}).forEach(p => (p && Array.isArray(p.wrongQuestions) ? p.wrongQuestions : []).forEach(q => add(q && q.answer)));
  return m;
}
function ReviewWords({ units, weekId, grade, progressItems, isTeacher, round, onClose }) {
  const CC = window.ChallengeCore;
  const [open, setOpen] = useQM({});
  const [go, setGo] = useQM(false);
  const words = useQMM(() => CC.pickReview({ cards: reviewCards(units, weekId), wrong: reviewWrong(progressItems), seen: reviewSeen(), now: Date.now(), n: 8 }), []);
  const left = words.filter(w => !open[w.term]).length;
  const mark = () => { if (isTeacher) return; try { const s = reviewSeen(); words.forEach(w => { s[String(w.term).trim().toLowerCase()] = Date.now(); }); localStorage.setItem(reviewSeenKey(), JSON.stringify(s)); } catch (e) {} };
  const src = useQMM(() => ({ ...CC.sourceOf({ items: { vocab: [{ type: 'flashcard', cards: words }] } }),
    avoid: qmQuestionTexts((units || []).filter(u => words.some(w => w.unitId === (u.it.linkedFlashcardId || ''))).map(u => u.it)) }), [words]);
  if (go) return <ChallengePlayer week={null} weekId={weekId} grade={grade} round={round} src={src} level={0} tag="b" label="前幾週的單字・跟作業一樣" isTeacher={isTeacher} onFinish={mark} onClose={onClose}/>;
  return (
    <TpSheet title="🔁 複習前幾週的單字" onClose={onClose}>
      <div className="rw-say"><b>① 還記得這些字嗎？</b>每一個都點開看看意思，忘記了沒關係。</div>
      <div className="rw-grid">{words.map(w => (
        <button key={w.term} type="button" className={'rw-card' + (open[w.term] ? ' on' : '')} onClick={() => { setOpen(o => ({ ...o, [w.term]: true })); (window.speakTTS || window.speakText || (() => {}))(w.term); }}>
          <b>{w.term}</b>{open[w.term] ? <><span>{w.zh || w.def}</span>{w.zh && w.def ? <i>{w.def}</i> : null}</> : <em>點開看意思</em>}
          <small>{tpWk(w.wid)}</small>
        </button>))}</div>
      <button type="button" className="tp-go" disabled={left > 0} onClick={() => setGo(true)}>{left > 0 ? `還有 ${left} 個沒點開` : '② 開始練習 10 題 →'}</button>
    </TpSheet>
  );
}
function reviewCards(units, weekId) {
  const TP = window.TodayPlanCore, now = TP.weekNo(weekId) || 0, out = [];
  (units || []).forEach(u => {
    const n = TP.weekNo(u.wid);
    if (u.it.type !== 'flashcard' || !(n < now) || n < now - 8) return;
    (u.it.cards || []).forEach(c => { if (c && c.term) out.push({ term: c.term, zh: c.zh || '', def: c.def || '', example: c.example || '', unit: u.wid + u.id, unitId: u.id, wid: u.wid, ago: now - n }); });
  });
  return out;
}

/* ══ v803 做完之後的三條路：複習以前的／預習下週／挑戰更難的 ══ */
function TpSheet({ title, onClose, children }) {
  return ReactDOM.createPortal(
    <div className="dl-ov"><div className="dl-panel tp-sheet" role="dialog" aria-label={title}>
      <div className="dl-top"><span className="tp-sheet-h">{title}</span><button type="button" className="dl-x" onClick={onClose}>✕ 關閉</button></div>
      {children}
    </div></div>, document.body);
}
const tpWk = (wid) => 'Week ' + ((String(wid).match(/W0*(\d+)$/i) || [])[1] || '');
function TpUnitList({ list, label, lesson, onPick, noWeek }) {
  return (<div className="tp-ulist">{list.map(u => (
    <button key={u.wid + u.id} type="button" className="tp-item" onClick={() => onPick(u)}>
      <span className="tp-item-t"><b>{label(u.it)}</b><em>{[lesson(u.it), noWeek ? '' : tpWk(u.wid)].filter(Boolean).join(' · ')}</em></span>
      {!noWeek && <span className="tp-item-s">{u.pct != null ? `上次 ${u.pct} 分` : '還沒做'}</span>}
      <span className="tp-tile-go" aria-hidden="true">→</span>
    </button>))}</div>);
}
function TpReviewSheet({ units, weekId, qmProg, categories, exam, weakText, label, lesson, hasMistakes, misLoading, onMistakes, onPick, onClose }) {
  const TP = window.TodayPlanCore;
  const [cat, setCat] = useQM('');
  const cats = (categories || []).filter(c => TP.pastReview({ units, weekId, qmProg, cat: c.id, limit: 1 }).length);
  // 「最需要加強」不要把上面「考前先練」那幾個再列一次
  const inExam = new Set(exam.map(u => u.wid + u.id));
  const list = TP.pastReview({ units: cat ? units : units.filter(u => !inExam.has(u.wid + u.id)), weekId, qmProg, cat: cat || null, limit: 6 });
  return (
    <TpSheet title="📕 其他複習" onClose={onClose}>
      {hasMistakes && <button type="button" className="tp-tile" onClick={onMistakes} disabled={misLoading}>
        <span className="tp-tile-i" aria-hidden="true">📕</span><span className="tp-tile-t"><b>{misLoading ? '準備題目中…' : '做錯的題目'}</b><em>把以前答錯的再練一次</em></span><span className="tp-tile-go" aria-hidden="true">→</span></button>}
      {exam.length > 0 && <><div className="tp-sh">📝 考前先練這幾個</div><TpUnitList list={exam} label={label} lesson={lesson} onPick={onPick}/></>}
      <div className="tp-sh">選一個科目</div>
      <div className="tp-picks">
        <button type="button" className={'tp-pick' + (!cat ? ' on' : '')} aria-pressed={!cat} onClick={() => setCat('')}>最需要加強</button>
        {cats.map(c => <button key={c.id} type="button" className={'tp-pick' + (cat === c.id ? ' on' : '')} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.titleZh || c.title}</button>)}
      </div>
      {!cat && weakText && <div className="tp-note">最近要加強：<b>{weakText}</b></div>}
      {list.length ? <TpUnitList list={list} label={label} lesson={lesson} onPick={onPick}/> : <div className="tp-note">目前沒有可以複習的</div>}
    </TpSheet>
  );
}
function TpPreviewSheet({ no, pace, wid, units, categories, label, lesson, onPick, onClose }) {
  const rows = pace ? swkRows({ pace, week: { items: {} }, weekId: wid || 'x', categories, qmProg: {}, weeks: null, weekOrder: null }) : null;
  const all = wid ? units.filter(u => u.wid === wid && u.playable) : [];
  const cards = all.filter(u => u.it.type === 'flashcard');
  const list = (cards.length ? cards : tpOrderTasks(all.map(u => ({ ...u.it, _cat: u.catId })), categories).map(it => all.find(u => u.id === it.id))).slice(0, 4);
  const topics = rows ? rows.IT.map(r => ['外師', r]).concat(rows.LT.map(r => ['中師', r])) : [];
  return (
    <TpSheet title={`👀 預習下週（Week ${no}）`} onClose={onClose}>
      {topics.length > 0 && <><div className="tp-sh">下週學校要上</div>
        <ul className="tp-topics">{topics.map(([who, r]) => <li key={r.key}><span className="swk-subj">{who} {r.subj}</span><b>{r.topic}</b></li>)}</ul></>}
      {list.length > 0 ? <><div className="tp-sh">{cards.length ? '先看下週的單字卡' : '先練下週的'}</div><TpUnitList list={list} label={label} lesson={lesson} onPick={onPick} noWeek/></>
        : <div className="tp-note">下週的練習老師還在準備，可以先翻課本看看這幾課。</div>}
    </TpSheet>
  );
}
function TpChallengeSheet({ subs, weekId, left, onStart, onClose }) {
  const CC = window.ChallengeCore;
  const [sid, setSid] = useQM(subs[0] && subs[0].id);
  const [lv, setLv] = useQM(1);
  const sub = subs.find(x => x.id === sid) || subs[0];
  const lvZh = (CC.LEVELS.find(l => l.id === lv) || CC.LEVELS[0]).zh;
  return (
    <TpSheet title="🚀 挑戰更難的" onClose={onClose}>
      <div className="tp-sh">① 選科目</div>
      <div className="tp-picks">{subs.map(x => (
        <button key={x.id} type="button" className={'tp-pick' + (sub.id === x.id ? ' on' : '')} aria-pressed={sub.id === x.id} onClick={() => setSid(x.id)}>{x.title}{x.wid !== weekId && <em>{tpWk(x.wid)}</em>}</button>))}</div>
      <div className="tp-sh">② 選難度</div>
      <div className="tp-picks">{CC.LEVELS.map(l => (
        <button key={l.id} type="button" className={'tp-pick' + (lv === l.id ? ' on' : '')} aria-pressed={lv === l.id} onClick={() => setLv(l.id)}>{'🔥'.repeat(l.id)} {l.zh}</button>))}</div>
      <button type="button" className="tp-go" onClick={() => onStart({ src: sub.src, level: lv, label: `${sub.title}・${lvZh}` })}>🚀 開始挑戰</button>
      <div className="tp-note">AI 會出 10 題，80 分以上有 3 顆星。今天還可以 {left} 輪。</div>
    </TpSheet>
  );
}

/* ══════════════════════════════════════════════════════
   今天的任務（v229）——學習頁主角：老師指定作業攤平成待辦清單，
   點一條直達該單元；做到一半顯示「繼續」；完成打勾。
   （老師編輯模式仍用下面的 WeeklyContactBook 來釘作業/寫給家長的話）
══════════════════════════════════════════════════════ */
/* v833 今天要補的 3 項：記過就用記下來的（扣掉做完的），沒記過就拿最前面 3 項 */
function muPick(flat, saved) {
  return saved ? saved.map(k => flat.find(t => t.key === k)).filter(Boolean) : flat.slice(0, 3);
}
function TodayTasks({ week, allItems, qmProg, weekId, categories, onOpenTask, weeks, weekOrder, onOpenPastTask, syncing, planRange, slim }) {
  /* 🔴 v509（Alan：「一樣預設都是合起來的，不然太長了，小朋友自己點開即可；
       以及如果跳出頁面再回來，一樣要合起來」）
     ⚠ v505 我修錯地方了：Alan 給的圖是**側欄**，我就只改了側欄的 qm-ugroup，
       但他真正每天看到的是這張「今天的任務」清單，用的是另一套 tt-group，
       預設值寫 `!gAll`＝只要還沒全做完就展開——也就是**永遠展開**。
     現在一律預設收起來，標題列照樣寫著 0/7，點一下才打開。 */
  const [ttOpen, setTtOpen] = useQM({});
  useQME(() => { setTtOpen({}); }, [weekId]);   // 換週次就全部收回去
  /* 🔴 v463（a）（實測 G3：一個還沒開始做的學生會看到 42 項、預設展開）：
     量過了——逾期區在桌機 1180×820 佔 2.7 個畫面、iPad 直式佔 2.1 個，
     「今天的任務」被推到第 2.6～3.2 個畫面，整頁 4.1 個畫面。收起來之後整頁剩 2.1 個。
     v341 當初預設展開是為了「不要讓小朋友以為作業不見了」——
     標題列那一行永遠在（會寫「之前還有 N 項」），所以收起來並不會讓它消失，
     只是不再把今天該做的事擠到三個畫面以下。 */
  const [pastOpen, setPastOpen] = useQM(false);
  /* v463（b）：展開之後再照週次收合——每一列現在多了一行（題型＋分類），
     42 列全攤開會變成 3.2 個畫面，比改之前還長。
     預設只開「最近的那一週」（最該補的），其他週收成一行，點了才展開。 */
  const [pastWk, setPastWk] = useQM({});
  /* v702（Alan：「這個太多了」「直接開第一個沒做的單元」）：補做清單裡「一課有好幾個單元」的，預設收成一行——
     一課 5～7 行 × 好幾課＝一整屏都是列，小朋友看不出該先做什麼。
     收起來之後那一行有「補做 →」，直接開這一課第一個沒做的單元；做完用現有的「下一個任務」接著做。 */
  const [pastGrp, setPastGrp] = useQM({});

  // v340: 之前週次還沒完成的作業——週次一往前推，舊作業就從畫面消失，
  // 小朋友會說「作業不見了」。這裡一律列出來，可以直接點回去補做。
  /* v400（Alan 開學第一天回報）：新學期第 1 週，卻還在催「上學期 Week 16 的 2 項作業」。
     原本只要是排在前面的週次就一律往回撈，於是跨過了學期的界線。兩道防線：
     ① 封存過的週次不撈——v398 的「📦 封存」本來就是「這個學期已經退場」的意思。
        （老師端特別明顯：老師的 viewOrder 是完整清單、看得到封存的週次，
          所以圖 1 那個畫面只有老師會遇到；學生的 viewOrder 已經濾掉封存的了。）
     ② 不跨學期：週次 id 是「學期代碼-W週數」（2026-W16 → 2026、2026F-W01 → 2026F、
        g4-2026F-W03 → g4-2026F）。學期代碼不同就是上一個學期，不催。
        ⚠ 兩邊 id 只要有一個解析不出學期代碼就不套用這條——寧可多提醒，
          也不要把「這學期真的還沒做完的作業」默默藏起來（那才是 v340 當初要修的 bug）。 */
  const termKeyOf = qmTermKey;   // v464：提到模組層，大廳的空分類也要用同一份
  const pastDue = useQMM(() => {
    const out = [];
    if (!weeks || !weekOrder || !weekOrder.length) return out;
    const curIdx = weekOrder.indexOf(weekId);
    if (curIdx <= 0) return out;                       // 已經是第一週就沒有「之前」
    const curTerm = termKeyOf(weekId);
    /* v463（c）：新的排前面。本來是 Week 1 在最上面（最舊的先看到）——
       但最該補的是「最接近現在教的那一週」，而且一打開就看到最早的失敗最打擊人。 */
    for (let i = curIdx - 1; i >= 0; i--) {
      const wid = weekOrder[i];
      const w = weeks[wid];
      if (!w) continue;
      if (w.archived) continue;                        // v400 ①：封存＝已退場的學期
      const wTerm = termKeyOf(wid);                    // v400 ②：不跨學期
      if (curTerm && wTerm && wTerm !== curTerm) continue;
      /* v633（Alan：期中考結束，Week 10 之前的逾期作業都刪掉）：這學期（到 2027-02-01 前）
         第 1~10 週不再列入「之前還有 N 項」。學期一換（日期過了）就自動失效。 */
      if (Date.now() < 1801900800000 && curTerm && wTerm === curTerm) {
        const wn = String(wid).match(/-W(\d{1,3})$/i);
        if (wn && +wn[1] <= 10) continue;
      }
      const whw = w.homework || {};
      if (!Object.keys(whw).length) continue;
      const byId = {};
      (categories || []).forEach(c => ((w.items || {})[c.id] || []).forEach(it => { byId[it.id] = { it, catId: c.id }; }));
      Object.keys(whw).forEach(id => {
        const hit = byId[id];
        if (!hit) return;
        if (getQuizItems([hit.it]).length === 0) return;      // 空單元不算
        const p = (qmProg || {})[`${wid}_${id}`];
        if (p && p.done) return;                              // 已完成就不提醒
        /* v459（Alan：「有學生反應補交作業不會顯示已完成並且消掉」）：
           其中一種不是 bug——是「做了但沒到 80 分，所以不算完成」。
           以前這一列只寫「補做 →」，學生做完回來看到它還在，就以為壞掉了。
           把上次幾分帶出來，原因就寫在臉上。 */
        const lastPct = (p && p.total && p.score != null) ? Math.round(p.score / p.total * 100) : null;
        out.push({
          key: wid + '_' + id, wid, id, it: hit.it, lastPct,
          weekLabel: w.label || wid,
          cat: (categories || []).find(c => c.id === hit.catId),
        });
      });
    }
    return out;
  }, [weeks, weekOrder, weekId, qmProg, categories]);

  /* 🔴 v463（b）：逾期清單改用「今天的任務」那一套版型。
     實測問題：42 列裡「How Raven Brought Light To The World - Week1」原封不動重複 5 次，
     而且一個字都沒寫是哪一種題型——學生做完一個回來，五列長得一模一樣，
     根本不知道剛剛做的是哪個、還剩哪幾個。
     解法：先照週次分段，每一段再用 qmGroupByArticle（跟今天的任務、側欄同一套）
     歸成「一課一組」，列上顯示題型（qmShortLabel）。
     實測 42 列 → 5 個週次段、18 組。 */
  const pastByWeek = useQMM(() => {
    const byWeek = [];
    const seen = {};
    pastDue.forEach(t => {
      if (!seen[t.wid]) { seen[t.wid] = { wid: t.wid, label: t.weekLabel, rows: [] }; byWeek.push(seen[t.wid]); }
      seen[t.wid].rows.push(t);
    });
    return byWeek.map(wk => {
      const byKey = {};
      wk.rows.forEach(t => { byKey[t.id] = t; });
      const groups = qmGroupByArticle(wk.rows.map(t => t.it)).map(g => (
        g.single
          ? { name: null, rows: [byKey[g.single.id]].filter(Boolean) }
          /* v703：同一課裡照「學習順序」排（單字卡→選擇題→填空→短文→聽寫…），跟側欄／今天的任務同一套 qmItemRank。
             以前照資料裡的順序（字義選擇排在單字卡前面），「補做 →」直接開第一個＝會跳過單字卡。 */
          : { name: g.name, rows: g.items.map(it => byKey[it.id]).filter(Boolean).sort((a, b) => qmItemRank(a.it) - qmItemRank(b.it)) }
      )).filter(g => g.rows.length);
      return { ...wk, n: wk.rows.length, groups };
    });
  }, [pastDue]);
  const note = week.parentNote || '';
  const hw = week.homework || {};
  /* v392: 大廳的重繪成本——本來 itemById、tasks.map、分組、排序全部裸寫在 render body，
     而且每一張作業卡都各呼叫一次 getResume（＝一次同步 localStorage 讀取＋JSON.parse），
     一次重繪就是「作業數 × 一次同步讀取」。app.jsx 的 qmProgressVersion／星星訂閱／
     簽到訂閱任何一個推播都會重繪大廳，十幾份作業就會明顯卡頓。
     這裡改成：續做表一次讀好，tasks→分組→排序整段包進 useMemo（結果與改前完全一致）。
     （getResume 內含「一週後過期」的時間判斷，改成 memo 後會凍結在 memo 建立那一刻——
       實務上沒差，沒有人會停在大廳一整週。） */
  const resumeMap = useQMM(() => loadResumeMap(), [qmProg, weekId]);
  /* v793（Alan：「本週作業就是要非常明確排列出來」）：跟上面「今天做這個」同一份順序——
     每一列有編號 1、2、3…；今天那幾個標「今天」；下一個要做的那列加框。
     ⚠ 只有「這一週」（planRange 有值）才標今天；看舊週次只有編號。 */
  const tp = useQMM(() => {
    const hwItems = (allItems || []).filter(it => hw[it.id] && getQuizItems([it]).length > 0);
    const order = new Map(tpOrderTasks(hwItems, categories).map((it, i) => [it.id, i]));
    const plan = planRange ? tpComputePlan({ week, weekId, allItems, categories, qmProg, range: planRange, now: new Date() }) : null;
    const usable = !!(plan && plan.assignedMode);
    return { order, today: usable ? plan.todayIds : new Set(), next: usable && plan.next ? plan.next.id : null };
  }, [hw, allItems, categories, week, weekId, qmProg, planRange && +planRange.start]);
  const { tasks, flat } = useQMM(() => {
    const itemById = {};
    (allItems || []).forEach(it => { itemById[it.id] = it; });
    const tasks = Object.keys(hw).map(id => {
      const it = itemById[id];
      if (!it) return null;
      if (getQuizItems([it]).length === 0) return null; // v261: 空單元（0 題）不進任務清單——點進去也沒東西可做
      const prog = (qmProg || {})[`${weekId}_${id}`];
      const done = !!(prog && prog.done);
      // v311 (#21/#8): 未達 80 不算完成，但把「上次分數」留著，任務列顯示「再拚到 80」提示
      const lastPct = (prog && prog.total && prog.score != null) ? Math.round(prog.score / prog.total * 100) : null;
      const pct  = done ? lastPct : null;
      const resume = !done ? resumeFromMap(resumeMap, `${weekId}_${id}`, null) : null;
      const cat = (categories || []).find(c => c.id === it._cat);
      return { id, it, cat, dueDate: hw[id] && hw[id].dueDate, done, pct, lastPct, resumeAt: resume ? resume.deckPos : null };
    }).filter(Boolean);

    // ── v235: 依「文章／主題」分組——同一篇文章的題目收在同一個標題下 ──
    // 沒有資料欄位可用，所以用標題歸戶：去掉題型字眼與編號後相同 → 同一篇
    /* v403：這裡本來自己抄了一份題型字清單，跟上面 qmGroupByArticle 用的
       QM_TYPE_WORDS 是同一件事——兩份就會走鐘，實際上也真的走鐘了
       （兩份都漏掉「配對」等新題型，側欄與任務清單各自把配對踢出群組）。
       改成共用同一份，以後補題型只要改一個地方。
       ⚠ 這是 /g 的正則，但只拿來 .replace（replace 會自己重設 lastIndex），
         不會有跨次呼叫的狀態問題；千萬不要改用 .test()。 */
    const TYPE_WORDS = QM_TYPE_WORDS;
    const SEP_TRIM = /[\s\-–—_·．.。,，()（）0-9０-９]+$/;
    const keyOf = (t) => String(t || '').toLowerCase().replace(TYPE_WORDS, '').replace(/[\s\-–—_·．.。,，()（）0-9０-９]+/g, '');
    const lcpOf = (arr) => {
      let pfx = arr[0] || '';
      for (const str of arr.slice(1)) {
        let i = 0;
        while (i < pfx.length && i < str.length && pfx[i] === str[i]) i++;
        pfx = pfx.slice(0, i);
      }
      return pfx;
    };
    const byKey = {};
    tasks.forEach(t => {
      const manual = String(t.it.group || '').trim(); // v254: 老師手動分組優先
      const k = manual ? `m:${manual.toLowerCase()}` : (keyOf(t.it.title) || `_${t.id}`);
      (byKey[k] = byKey[k] || []).push(t);
    });
    // v371: 組內順序＝「先分類、再題型」。
    //   原本只看題型，於是閱讀理解的『測驗』(quiz rank 1) 會插到單字的配對連線(1.5)、填空(2) 前面
    //   ——Alan 要的是「單字全部做完才進閱讀理解」。分類順序就用 CATEGORIES 的順序
    //   （單字 → 文法 → 字根 → 閱讀理解）。
    //   另外拿掉「做完的排後面」：這是一條學習路徑，做完就跳位會讓順序一直變；
    //   完成的那列本來就有綠勾＋淺綠底，不必再靠位置區分。
    const catRank = (t) => {
      const i = (categories || []).findIndex(c => c.id === (t.cat && t.cat.id));
      return i < 0 ? 99 : i;
    };
    const ordOf = (t) => { const v = tp.order.get(t.id); return v == null ? 9999 : v; };
    const sortRows = (a, b) =>
      (ordOf(a) - ordOf(b)) ||   // v793：跟「今天做這個」同一個順序
      (catRank(a) - catRank(b)) ||
      (qmItemRank(a.it) - qmItemRank(b.it)) ||
      String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'));
    const entries = Object.values(byKey).map(group => {
      group.sort(sortRows);
      const manualName = String(group[0].it.group || '').trim(); // v254
      if (manualName) return { group: true, name: manualName, tasks: group };
      if (group.length < 2) return { group: false, tasks: group };
      let name = lcpOf(group.map(t => t.it.title)).replace(TYPE_WORDS, '').replace(SEP_TRIM, '').trim();
      if (name.length < 2) name = '';
      return name ? { group: true, name, tasks: group } : { group: false, tasks: group };
    });
    // 攤平非分組的（各自一列）；排序：未完成的組在前、依最早到期
    const flat = [];
    entries.forEach(e => {
      if (e.group) flat.push(e);
      else e.tasks.forEach(t => flat.push({ group: false, name: null, tasks: [t] }));
    });
    /* v793：照編號排（做完的留在原位、打勾）——以前「做完的整組沉到最下面」，編號就會跳來跳去 */
    const minOrd = (e) => Math.min.apply(null, e.tasks.map(ordOf));
    flat.sort((a, b) => {
      if (minOrd(a) !== minOrd(b)) return minOrd(a) - minOrd(b);
      const adu = String((a.tasks.find(t => !t.done) || a.tasks[0]).dueDate || '9999');
      const bdu = String((b.tasks.find(t => !t.done) || b.tasks[0]).dueDate || '9999');
      return adu.localeCompare(bdu);
    });
    return { tasks, flat };
  }, [hw, allItems, qmProg, weekId, categories, resumeMap, tp]);
  const dueText = (d) => {
    if (!d) return null;
    const diff = Math.ceil((new Date(d + 'T00:00:00') - new Date()) / 86400000);
    return diff > 1 ? `${diff} 天後到期` : diff === 1 ? '明天到期' : diff === 0 ? '今天到期' : diff >= -7 ? '已過期' : '已結束'; // v266: 過期 7 天以上＝已結束（灰色）
  };
  const doneN = tasks.filter(t => t.done).length;
  const allDone = tasks.length > 0 && doneN === tasks.length;

  // v268: 完成慶祝——這週任務第一次全部完成時，回到大廳給一個收尾儀式
  // （每週（含任務數）只慶祝一次；flag 按帳號隔離存本機）
  const [cele, setCele] = useQM(false);
  useQME(() => {
    if (!allDone) return;
    const store = 'alan-tt-cele' + ((window._currentUser && window._currentUser.uid) ? ':u:' + window._currentUser.uid : ':anon');
    const key = `${weekId}:${tasks.length}`;
    let seen = {};
    try { seen = JSON.parse(localStorage.getItem(store) || '{}'); } catch (e) {}
    if (seen[key]) return;
    seen[key] = 1;
    try { localStorage.setItem(store, JSON.stringify(seen)); } catch (e) {}
    setCele(true);
    fireCelebration(null);   // v375(#7): 音效＋彩帶＋星星
  }, [allDone, tasks.length, weekId]);
  const celeScores = tasks.filter(t => t.pct != null).map(t => t.pct);
  const celeAvg = celeScores.length ? Math.round(celeScores.reduce((a, b) => a + b, 0) / celeScores.length) : null;


  // v272: 改用共用的 qmShortLabel——任務清單與側欄稱呼一致
  const rowLabel = (t, groupName) => groupName ? qmShortLabel(t.it, groupName) : t.it.title;

  const renderRow = (t, groupName) => {
    const due = dueText(t.dueDate);
    return (
      // v302: 任務列改成「完成打勾＋百分比徽章＋再練一次」的樣式（Alan 喜歡的圖4）
      <button key={t.id} className={`tt-row${t.done ? ' tt-done' : ''}${groupName ? ' in-group' : ''}${tp.next === t.id ? ' tt-next' : ''}`} onClick={() => t.cat && onOpenTask(t.cat, t.id)}>
        <span className={`tt-check${t.done ? ' on' : ''}`} aria-hidden="true">{t.done ? '✓' : (tp.order.has(t.id) ? tp.order.get(t.id) + 1 : '')}</span>
        {t.it.type === 'upload'
          ? <span className="tt-ic tt-ic-upload" aria-hidden="true">📎</span>
          : <CatIcon catId={t.cat ? t.cat.id : 'vocab'} className="tt-ic"/>}
        <span className="tt-body">
          <b className="tt-name">
            {rowLabel(t, groupName)}
            {t.done && t.pct != null && <span className="tt-pct">{t.pct}%</span>}
            {!t.done && tp.today.has(t.id) && <span className="tt-today">{tp.next === t.id ? '今天・下一個' : '今天'}</span>}
          </b>
          <span className="tt-meta">
            {t.it.type === 'upload' ? '上傳作業 · 拍照繳交' : t.cat ? (t.cat.titleZh || t.cat.title) : ''}
            {t.done
              ? <span> · 已完成</span>
              : (!t.resumeAt && t.lastPct != null)
                ? <span className="tt-tried"> · 上次 {t.lastPct} 分，再拚到 80</span>
                : (due ? <span className={due === '已過期' ? ' tt-late' : ''}> · {due}</span> : null)}
          </span>
        </span>
        <span className="tt-state">
          {t.done
            ? <span className="tt-s-again">再練一次 →</span>
            : t.resumeAt
              ? <span className="tt-s-resume">▶ 繼續 · 第 {t.resumeAt + 1} 題</span>
              : t.lastPct != null
                ? <span className="tt-s-todo">再拚 80 分 →</span>
                : <span className="tt-s-todo">開始 →</span>}
        </span>
      </button>
    );
  };

  /* v833 學生大廳：不顯示總數（「還有 74 項」只會讓人放棄），一次只給 3 項。
     點了其中一項才把這 3 項記下來（今天有效）→ 做完一項少一項，三項都做完就收工，想再補才按「再補 3 項」。 */
  const muKey = 'alan-makeup:' + ((window._currentUser && window._currentUser.uid) || 'anon') + ':' + (qmTermKey(weekId) || weekId);
  const [muN, setMuN] = useQM(0);
  const [muAll, setMuAll] = useQM(false);
  const muFlat = slim ? pastByWeek.flatMap(wk => wk.groups.flatMap(g => g.rows.map(t => ({ ...t, gname: g.name })))) : [];
  const muSaved = useQMM(() => { try { const x = JSON.parse(localStorage.getItem(muKey) || 'null'); return x && x.day === new Date().toDateString() && Array.isArray(x.keys) ? x.keys : null; } catch (e) { return null; } }, [muKey, muN, pastDue]);
  const muList = muPick(muFlat, muSaved);
  const muGo = (t) => {
    if (!muSaved) { try { localStorage.setItem(muKey, JSON.stringify({ day: new Date().toDateString(), keys: muList.map(x => x.key) })); } catch (e) {} }
    onOpenPastTask && onOpenPastTask(t.wid, t.cat, t.id);
  };
  const muMore = () => { try { localStorage.removeItem(muKey); } catch (e) {} setMuN(n => n + 1); setPastOpen(true); };
  const slimPastEl = slim && muFlat.length > 0 && (
    <div className={'tt-past tt-mu' + (pastOpen ? '' : ' closed')}>
      {muList.length ? (
        <button className="tt-past-head" onClick={() => setPastOpen(o => !o)} aria-expanded={pastOpen}>
          <span className="tt-past-chev" aria-hidden="true">{pastOpen ? '▾' : '▸'}</span>
          <span className="tt-past-headtext"><b>{muSaved && muList.length < muSaved.length ? `很好！今天再補 ${muList.length} 項就夠了` : `以前沒做完的，先補這 ${muList.length} 項`}</b>
            <span>{pastOpen ? '一項一項來就好' : '點一下看是哪幾項'}</span></span>
        </button>
      ) : (
        <div className="tt-mu-done"><b>今天的補做完成了，很棒！</b><button type="button" onClick={muMore}>還想再補 {Math.min(3, muFlat.length)} 項</button></div>
      )}
      {pastOpen && muList.length > 0 && <div className="tt-past-list">
        {muList.map(t => (
          <button key={t.key} className="tt-past-row" onClick={() => muGo(t)}>
            {t.it.type === 'upload' ? <span className="tt-ic tt-ic-upload" aria-hidden="true">📎</span> : <CatIcon catId={t.cat ? t.cat.id : 'vocab'} className="tt-ic"/>}
            <span className="tt-past-name"><b>{t.gname || t.it.title || t.id}</b>
              <span className="tt-past-meta">{[t.gname ? qmShortLabel(t.it, t.gname) : '', t.cat ? (t.cat.titleZh || t.cat.title) : '', t.weekLabel].filter(Boolean).join(' · ')}
                {t.lastPct != null && <em className="tt-past-tried"> · 上次 {t.lastPct} 分，要 80 分才算完成</em>}</span></span>
            <span className="tt-past-go">補做 →</span>
          </button>))}
        {muFlat.length > muList.length && <button type="button" className="tt-mu-all" onClick={() => setMuAll(a => !a)} aria-expanded={muAll}>{muAll ? '收起來' : '看全部沒做完的'}</button>}
      </div>}
    </div>
  );
  const pastEl = pastDue.length > 0 && (
        <div className={'tt-past' + (pastOpen ? '' : ' closed')}>
          {/* v341: 點標題就完全收合／展開（收起來時整張清單都不見，只留一行提醒） */}
          <button
            className="tt-past-head"
            onClick={() => setPastOpen(o => !o)}
            aria-expanded={pastOpen}
          >
            <span className="tt-past-chev" aria-hidden="true">{pastOpen ? '▾' : '▸'}</span>
            <span className="tt-past-headtext">
              <b>{slim ? '全部沒做完的' : '⚠️ 之前有作業還沒完成'}</b>
              <span>{pastOpen ? '補做完才算完成喔！' : '點一下看是哪幾項'}</span>
            </span>
          </button>
          {/* v463（b）：照「週次 → 一課一組」排，列上寫清楚是哪一種題型。
              以前是 42 列平鋪、同一個課名重複 5 次又沒有題型，學生分不出誰是誰。 */}
          {pastOpen && (
            <div className="tt-past-list">
              {pastByWeek.map((wk, wi) => {
                const open = pastWk[wk.wid] !== undefined ? pastWk[wk.wid] : wi === 0;   // 預設只開最近的那一週
                return (
                <div className="tt-past-wkblock" key={wk.wid}>
                  <button className="tt-past-wkhead" onClick={() => setPastWk(m => ({ ...m, [wk.wid]: !open }))} aria-expanded={open}>
                    <span className="tt-past-chev" aria-hidden="true">{open ? '▾' : '▸'}</span>
                    <b>{wk.label}</b>
                    <span>還有 {wk.n} 項{(() => {
                      /* v702：這一週還欠哪幾類——「單字 12・文法 3」，一眼知道 */
                      const c = {}; wk.rows.forEach(t => { const n = t.cat ? (t.cat.titleZh || t.cat.title) : ''; if (n) c[n] = (c[n] || 0) + 1; });
                      const parts = Object.keys(c).map(k => `${k} ${c[k]}`);
                      return parts.length ? ' · ' + parts.join('・') : '';
                    })()}</span>
                  </button>
                  {open && wk.groups.map((g, gi) => {
                    const gk = wk.wid + '|' + (g.name || gi);
                    const fold = !!g.name && g.rows.length > 1;        // 一課有好幾個單元才收合
                    const gOpen = !fold || !!pastGrp[gk];
                    const first = g.rows[0];
                    const cats = [...new Set(g.rows.map(t => t.cat ? (t.cat.titleZh || t.cat.title) : '').filter(Boolean))].join('・');
                    return (
                    <div className={'tt-past-grp' + (g.name ? '' : ' solo') + (fold ? ' fold' : '')} key={g.name || gi}>
                      {g.name && (
                        <div className="tt-past-grpname">
                          {fold && (
                            <button className="tt-past-grpchev" aria-expanded={gOpen} aria-label={gOpen ? '收起這一課' : '展開這一課'}
                              onClick={() => setPastGrp(m => ({ ...m, [gk]: !gOpen }))}>{gOpen ? '▾' : '▸'}</button>
                          )}
                          <span className="tt-past-grpdoc" aria-hidden="true">📄</span>
                          <span className="tt-past-grptxt" onClick={fold ? () => setPastGrp(m => ({ ...m, [gk]: !gOpen })) : undefined}>{g.name}</span>
                          <em>{g.rows.length} 項{cats ? ' · ' + cats : ''}</em>
                          {fold && (
                            <button className="tt-past-grpgo" onClick={() => onOpenPastTask && onOpenPastTask(first.wid, first.cat, first.id)}>補做 →</button>
                          )}
                        </div>
                      )}
                      {gOpen && g.rows.map(t => (
                        <button
                          key={t.key}
                          className={'tt-past-row' + (g.name ? ' in-group' : '')}
                          onClick={() => onOpenPastTask && onOpenPastTask(t.wid, t.cat, t.id)}
                        >
                          {t.it.type === 'upload'
                            ? <span className="tt-ic tt-ic-upload" aria-hidden="true">📎</span>
                            : <CatIcon catId={t.cat ? t.cat.id : 'vocab'} className="tt-ic"/>}
                          <span className="tt-past-name">
                            {/* 跟「今天的任務」與側欄用同一個稱呼 */}
                            <b>{g.name ? qmShortLabel(t.it, g.name) : (t.it.title || t.id)}</b>
                            <span className="tt-past-meta">
                              {t.cat ? (t.cat.titleZh || t.cat.title) : ''}
                              {t.lastPct != null && <em className="tt-past-tried"> · 上次 {t.lastPct} 分，要 80 分才算完成</em>}
                            </span>
                          </span>
                          <span className="tt-past-go">補做 →</span>
                        </button>
                      ))}
                    </div>
                    );
                  })}
                </div>
                );
              })}
            </div>
          )}
        </div>
      );
  /* v268: 一天的收尾儀式 */
  const celeEl = cele && ReactDOM.createPortal(   /* v786：放到 body——任務卡本身會讓 fixed 變成相對於卡片，按鈕跑出畫面外 */
        <div className="tt-cele-overlay" onClick={() => setCele(false)}>
          <div className="tt-cele" onClick={e => e.stopPropagation()}>
            <div className="tt-cele-emoji" aria-hidden="true">🎉</div>
            <div className="tt-cele-title">本週作業全部完成！</div>
            <div className="tt-cele-sub">
              完成 {tasks.length} 項{celeAvg != null ? ` · 平均 ${celeAvg} 分` : ''}，明天見！
            </div>
            <button className="qm-btn primary" onClick={() => setCele(false)}>太棒了 ✓</button>
          </div>
        </div>,
        document.body);
  /* v809（Alan：圖1 那兩塊學生不需要了）：一般年級的作業標在「這週進度」的單元上，
     這裡只留「之前沒做完的」那一行和全部做完的慶祝畫面；暑假／文法專區還是整張清單。 */
  if (slim) return <>{slimPastEl || null}{muAll && pastOpen ? pastEl : null}{celeEl || null}</>;

  return (
    <section className="tt" aria-label="本週作業">
      <div className="tt-head">
        <span className="tt-title">📌 本週作業</span>   {/* v793（Alan）：上面已經有「今天做這個」，這張改名，免得以為是兩份功課 */}
        {tasks.length > 0 && !allDone && <span className="tt-count">完成 {doneN} / {tasks.length}</span>}
      </div>
      {note && <div className="tt-note">💬 老師的話：{note}</div>}

      {/* v340: 之前沒完成的作業——週次往前推也不會「作業不見了」，點一下就回去補做 */}
      {pastEl}

      {tasks.length === 0 ? (
        <div className="tt-empty">{syncing ? '正在讀取最新的作業…' : '這週老師沒有指定作業——從下面的六大分類挑一個練習吧！'}</div>
      ) : (
        <div className="tt-list">
          {flat.map((e, i) => {
            if (!e.group) return renderRow(e.tasks[0], null);
            // v509：一律預設收起來（本來是「沒全做完就展開」＝幾乎永遠展開）
            const gDone = e.tasks.filter(t => t.done).length;
            const gAll  = gDone === e.tasks.length && e.tasks.length > 0;
            const gKey  = 'g:' + (e.name || i);
            const open  = !!ttOpen[gKey];
            return (
              <div className={`tt-group${open ? ' open' : ''}${e.tasks.some(t => tp.next === t.id) ? ' tt-next' : ''}`} key={`g${i}`}>
                <button
                  className="tt-group-name"
                  onClick={() => setTtOpen(o => ({ ...o, [gKey]: !open }))}
                  aria-expanded={open}
                >
                  <span className={`tt-group-chev${open ? ' open' : ''}`} aria-hidden="true">▸</span>
                  <span className="tt-group-ico" aria-hidden="true">📄</span>
                  <span className="tt-group-title">{(() => {
                    /* v793：收起來也看得出這組是第幾個到第幾個、裡面有沒有今天要做的 */
                    const ns = e.tasks.map(t => tp.order.get(t.id)).filter(v => v != null);
                    return ns.length ? <span className="tt-group-no">{Math.min(...ns) + 1}{ns.length > 1 ? '–' + (Math.max(...ns) + 1) : ''}</span> : null;
                  })()}{e.name}</span>
                  {e.tasks.some(t => !t.done && tp.today.has(t.id)) && <span className="tt-today">今天</span>}
                  {gAll
                    ? <span className="tt-group-count all-done">✓ 全部完成</span>
                    : <span className="tt-group-count">{gDone} / {e.tasks.length}</span>}
                </button>
                {/* v264: 子項目包一層——縮排＋左側直線，階層一眼看懂 */}
                {open && (
                  <div className="tt-group-rows">
                    {e.tasks.map(t => renderRow(t, e.name))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {allDone && <div className="tt-alldone">🎉 本週作業都完成了，太棒了！</div>}
      {/* v268: 一天的收尾儀式 */}
      {celeEl}
    </section>
  );
}

function WeeklyContactBook({ week, allItems, qmProg, weekId, categories, onEnterCat, editMode, onUpdateWeek }) {
  const CB_KEY = 'alan-cb-collapsed';
  const [collapsed, setCollapsed] = useQM(() => {
    try { return localStorage.getItem(CB_KEY) !== '0'; } catch(e) { return true; }
  });
  const toggle = () => setCollapsed(c => {
    const n = !c;
    try { localStorage.setItem(CB_KEY, n ? '1' : '0'); } catch(e) {}
    return n;
  });

  const ET = window.EditableText;
  const note = week.parentNote || '';
  const hw = week.homework || {};
  const hwIds = Object.keys(hw);

  const itemById = {};
  (allItems || []).forEach(it => { itemById[it.id] = it; });

  /* 🔴 v486（Alan：「如圖1 這是什麼？太醜了吧」）：
     整排 qs1791348746400sp 這種亂碼＝幽靈作業（單元刪了、homework 裡的 id 還在）。
     任務清單與逾期清單早就 `if (!it) return null` 略過了，只有這裡還拿 id 當標題頂上去。
     ⭐ 原則跟別的清單一致：**找不到單元就不是一件作業**，直接不算。
     老師看得到有幾筆（學生／家長看不到），按一下就清掉。 */
  const ghostIds = hwIds.filter(id => !itemById[id]);
  const assignments = hwIds.filter(id => itemById[id]).map(id => {
    const it   = itemById[id];
    const prog = (qmProg || {})[`${weekId}_${id}`];
    const done = !!(prog && prog.done);
    const pct  = (prog && prog.score != null && prog.total) ? Math.round(prog.score / prog.total * 100) : null; // v270
    const cat  = (categories || []).find(c => c.id === (it && it._cat));
    return { id, title: it.title, catTitle: cat ? cat.title : '', cat, dueDate: hw[id] && hw[id].dueDate, done, pct };
  });
  const total     = assignments.length;
  const doneCount = assignments.filter(a => a.done).length;
  const allDone   = total > 0 && doneCount === total;

  // 沒作業也保留收合條——家長才知道有這個功能（v203）

  const dueText = (d) => {
    if (!d) return '待完成';
    const diff = Math.ceil((new Date(d + 'T00:00:00') - new Date()) / 86400000);
    return diff > 0 ? `${diff} 天後到期` : diff === 0 ? '今天到期' : diff >= -7 ? '已過期' : '已結束'; // v266
  };

  return (
    <div className={`cb${collapsed ? '' : ' open'}`}>
      <button className="cb-bar" onClick={toggle} aria-expanded={!collapsed}>
        <span className="cb-bar-title"><span className="cb-ico">📓</span> 本週聯絡簿</span>
        {collapsed && total > 0 && !allDone && (() => {
          // 收合時直接預覽下一項作業（依到期日先後）
          const next = assignments
            .filter(a => !a.done)
            .sort((a, b) => String(a.dueDate || '9999') < String(b.dueDate || '9999') ? -1 : 1)[0];
          return next ? (
            <span className="cb-next">
              下一項：{next.title}{next.dueDate ? ` · ${dueText(next.dueDate)}` : ''}
            </span>
          ) : null;
        })()}
        <span className="cb-bar-right">
          {allDone
            ? <span className="cb-status done">✓ 本週作業都完成了！</span>
            : total > 0
              ? <span className="cb-status">{doneCount} / {total} 完成</span>
              : <span className="cb-status muted">尚未指定作業</span>}
          <span className={`cb-chev${collapsed ? '' : ' open'}`}>⌄</span>
        </span>
      </button>
      {!collapsed && (
        <div className="cb-body">
          {editMode && (
            <div className="cb-note">
              <span className="cb-note-ico">🗣</span>
              <ET value={week.guideSay || ''} editMode multiline placeholder="大廳開場白：想自己講就寫在這裡；留空會照課表和作業自動寫好" onChange={v => onUpdateWeek({ guideSay: v })} className="cb-note-input"/>
            </div>
          )}
          {(note || editMode) && (
            <div className="cb-note">
              <span className="cb-note-ico">💬</span>
              {editMode
                ? <ET value={note} editMode multiline placeholder="給家長的話…（例：星期五前完成造句，下週小考會考）" onChange={v => onUpdateWeek({ parentNote: v })} className="cb-note-input"/>
                : <span className="cb-note-text">{note}</span>}
            </div>
          )}
          {editMode && ghostIds.length > 0 && (
            <div className="cb-ghost">
              <span>⚠️ 有 <b>{ghostIds.length}</b> 筆作業指向已經刪掉的單元（學生看不到，但 LINE 還是會催）</span>
              <button className="cb-ghost-btn" onClick={() => onUpdateWeek({ homework: Object.fromEntries(
                Object.entries(hw).filter(([k]) => !ghostIds.includes(k))) })}>清掉</button>
            </div>
          )}
          {total === 0 ? (
            <div className="cb-empty">{editMode ? '在各分類用 📌 把練習指定為作業，就會出現在這裡' : '本週尚未指定作業'}</div>
          ) : (
            <div className="cb-list">
              {assignments.map(a => (
                <button key={a.id} className={`cb-row${a.done ? ' done' : ''}`} onClick={() => a.cat && onEnterCat(a.cat)}>
                  <span className={`cb-check${a.done ? ' done' : ''}`}>{a.done ? '✓' : ''}</span>
                  <span className="cb-row-info">
                    <span className="cb-row-title">{a.title}</span>
                    <span className="cb-row-cat">{a.catTitle}</span>
                  </span>
                  {a.done
                    ? <span className="cb-row-status done">{a.pct != null ? `完成 · ${a.pct}分` : '完成'}</span>
                    : <span className="cb-row-due">{dueText(a.dueDate)}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ══ 📒 v499 老師的上課紀錄（學生／家長看的）═══════════════════════════
   Alan：「然後家長也可以同步看到」。
   家長在家用的就是孩子的帳號，所以直接長在學生的首頁上。
   ⚠ 讀的是 **lessonsPublic**，那一份在**存檔時**就已經把老師的私人備註拿掉了
     ——Firestore 的規則沒辦法只擋某幾個欄位，所以不能直接開 lessons。 */
function TeacherLog({ email }) {
  const [doc, setDoc] = React.useState(null);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (!email || !window.subscribeLessonsPublic) return;
    return window.subscribeLessonsPublic(email, setDoc);
  }, [email]);
  const rows = window.lessonRows ? window.lessonRows(doc) : [];
  if (!rows.length) return null;          // 老師還沒記就不要佔版面
  /* v712（Alan：「超過兩週沒有更新就不要再出現在學生上面，過太久也不用追蹤了」）：
     最新一筆上課紀錄的日期距今超過 14 天 → 整張卡不顯示（資料還在，老師再記一筆就會回來）。 */
  { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(rows[0].date || ''));
    if (m && (Date.now() - new Date(+m[1], +m[2] - 1, +m[3]).getTime()) / 86400000 > 14) return null; }
  const show = open ? rows : rows.slice(0, 2);
  const avg = window.lessonAvgPct ? window.lessonAvgPct(doc, 5) : null;
  const kindOf = (k) => (window.LESSON_KINDS || []).find(x => x.id === k) || null;
  const revOf = (r) => (window.REVIEW_STATES || []).find(x => x.id === r) || null;
  const pctCls = (p) => p >= 85 ? 'hi' : p >= 60 ? 'mid' : 'lo';

  const dparts = window.lessonDateParts || ((x) => ({ md: String(x || ''), wd: '', y: '' }));

  return (
    <div className="tlog">
      <div className="tlog-h">
        <div className="tlog-ttl">
          <span className="tlog-kicker">Lesson Record</span>
          <b>老師的上課紀錄</b>
        </div>
        {avg != null && (
          <div className={'tlog-avg ' + pctCls(avg)}>
            <span>近 5 堂熟悉度</span>
            <b>{avg}<i>%</i></b>
            <div className="tlog-bar"><div style={{ width: Math.max(0, Math.min(100, avg)) + '%' }}/></div>
          </div>
        )}
      </div>

      <div className="tlog-list">
        {show.map((r, i) => {
          const k = kindOf(r.kind), rv = revOf(r.review), d = dparts(r.date);
          // v504：欄位先收成一份清單，版面才排得成兩欄（不然只能一行一行往下長）
          const fields = [
            r.did  && { id: 'did',  ico: '📘', zh: '上課內容', v: r.did },
            r.prev && { id: 'prev', ico: '🔭', zh: '先預習了', v: r.prev },
            r.hw   && { id: 'hw',   ico: '📕', zh: '回家功課', v: r.hw },
            r.next && { id: 'next', ico: '➡️', zh: '下次進度', v: r.next },
          ].filter(Boolean);
          return (
            <div key={r.date} className={'tlog-row' + (r.kind === 'off' ? ' off' : '') + (i === 0 ? ' now' : '')}>
              <div className="tlog-top">
                <div className="tlog-date">
                  <b>{d.md}</b>
                  <span>{[d.wd, d.y].filter(Boolean).join(' · ')}</span>
                </div>
                <div className="tlog-tags">
                  {k && k.id !== 'normal' && <span className="tlog-k">{k.ico} {k.zh}</span>}
                  {typeof r.pct === 'number' && <span className={'tlog-p ' + pctCls(r.pct)}>熟悉度 {r.pct}%</span>}
                  {rv && <span className={'tlog-rv ' + r.review}>{rv.ico} 上次複習{rv.zh}</span>}
                </div>
              </div>
              {fields.length > 0 && (
                <div className="tlog-fs">
                  {fields.map(f => (
                    <div key={f.id} className={'tlog-f ' + f.id}>
                      <em><i>{f.ico}</i>{f.zh}</em>
                      <p>{f.v}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {rows.length > 2 && (
        <button className="tlog-more" onClick={() => setOpen(v => !v)}>
          {open ? '收起' : `看全部 ${rows.length} 堂`}<i>{open ? '⌃' : '⌄'}</i>
        </button>
      )}
    </div>
  );
}


/* ══ 📄 v515 模擬考卷 ════════════════════════════════════════════════════
   Alan 給了兩張真的 G4 Formative，要做成互動版。
   跟站上其他題型最大的不同：**這是一份卷子，不是一個練習**
     · 整份在同一頁往下捲（像紙本），不是一題一畫面
     · 中途不給任何對錯回饋 —— 交卷才結算
     · 一個 100 分，分區加權；自動計分與老師手改分開寫清楚
   ⚠ 所以沒有沿用現成的播放器：它們都是「一題一畫面＋立刻回饋」，
     硬塞進考卷只會兩邊都彆扭。這裡自己畫，但計分全部交給 data.js 的 examScore。 */
/* v538 😊 心情與目標。
   開場區（item.examMood，v515 就有）與 checkin 這一大題用的是**同一塊**，
   題目與預設目標在 data.js 的 EXAM_CHECKIN 只寫一份。 */
function ExamCheckin({ goals, value, onChange, disabled }) {
  const C = window.EXAM_CHECKIN || { faces: ['😟', '😐', '🙂'], goals: [] };
  const list = (goals && goals.length ? goals : C.goals) || [];
  const val = value && typeof value === 'object' ? value : {};
  const picked = val.goals || {};
  return (
    <div className="ex-mood">
      <div className="ex-mood-q">
        <span>1. {C.moodQ}</span>
        <span className="ex-faces">
          {C.faces.map((f, i) => (
            <button key={i} className={'ex-face' + (val.mood === i ? ' on' : '')} disabled={disabled}
              onClick={() => onChange({ ...val, mood: val.mood === i ? null : i })}>{f}</button>
          ))}
        </span>
      </div>
      <div className="ex-mood-q col">
        <span>2. {C.goalQ}</span>
        {list.map((g, i) => (
          <button key={i} className={'ex-goal' + (picked[i] ? ' on' : '')} disabled={disabled}
            onClick={() => onChange({ ...val, goals: { ...picked, [i]: !picked[i] } })}>
            <i>{picked[i] ? '☑' : '☐'}</i>{g}
          </button>
        ))}
      </div>
    </div>
  );
}


/* ══ v571 ✏️ 畫板（康橋 G3 "Draw the final scene"）══════════════════════
   學生用手指／觸控筆／滑鼠畫，交卷時存成圖，老師在批改畫面看。
   ⚠ 用 pointer events＋touch-action:none，不然在 iPad 上畫圖會變成捲動頁面。
   ⚠ 畫完（每一筆放開）才把圖存進 onChange，不要邊畫邊存——每一筆都轉一次 dataURL 會卡。
   ⚠ 導出時鋪白底（畫板本身是透明的，存成 JPEG 會變黑）。 */
function ExamDrawPad({ value, onChange, disabled }) {
  const cvRef = React.useRef(null);
  const drawing = React.useRef(false);
  const last = React.useRef(null);
  const undo = React.useRef([]);
  const [color, setColor] = useQM('#2b2b2b');
  const [size, setSize]   = useQM(5);
  const [erase, setErase] = useQM(false);
  const COLORS = ['#2b2b2b', '#d32f2f', '#f57c00', '#fbc02d', '#388e3c', '#1976d2', '#7b1fa2', '#6d4c41'];

  const fillWhite = () => {
    const cv = cvRef.current; if (!cv) return;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, cv.width, cv.height);
  };
  useQME(() => {
    const cv = cvRef.current; if (!cv) return;
    fillWhite();
    if (value) {                       // 重新畫面（例如切換頁面回來）時把原本的圖放回去
      const im = new Image();
      im.onload = () => { try { cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); } catch (e) {} };
      im.src = value;
    }
  }, []);
  const pos = (e) => {
    const cv = cvRef.current, r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height };
  };
  const down = (e) => {
    if (disabled) return;
    e.preventDefault();
    try { cvRef.current.setPointerCapture(e.pointerId); } catch (er) {}
    const cv = cvRef.current;
    undo.current.push(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height));
    if (undo.current.length > 12) undo.current.shift();
    drawing.current = true; last.current = pos(e);
    stroke(last.current, last.current);          // 點一下也要有一個點
  };
  const stroke = (a, b) => {
    const cx = cvRef.current.getContext('2d');
    cx.lineCap = 'round'; cx.lineJoin = 'round';
    cx.strokeStyle = erase ? '#ffffff' : color;
    cx.lineWidth = erase ? size * 3 : size;
    cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x + 0.01, b.y + 0.01); cx.stroke();
  };
  const move = (e) => {
    if (!drawing.current || disabled) return;
    e.preventDefault();
    const p = pos(e); stroke(last.current, p); last.current = p;
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false; last.current = null;
    try { onChange(cvRef.current.toDataURL('image/jpeg', 0.85)); } catch (e) {}
  };
  const doUndo = () => {
    const cv = cvRef.current, prev = undo.current.pop();
    if (!prev) return;
    cv.getContext('2d').putImageData(prev, 0, 0);
    // 退回白紙＝沒有畫（v816）
    const px = prev.data; let blank = true;
    for (let k = 0; k < px.length; k += 4) if (px[k] < 250 || px[k + 1] < 250 || px[k + 2] < 250) { blank = false; break; }
    onChange(blank ? '' : cv.toDataURL('image/jpeg', 0.85));
  };
  const clearAll = () => {
    if (!confirm('把整張畫擦掉重畫？')) return;
    const cv = cvRef.current;
    undo.current.push(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height));
    fillWhite(); onChange('');
  };
  return (
    <div className="ex-draw">
      {!disabled && (
        <div className="ex-draw-tools">
          {COLORS.map(c => (
            <button key={c} className={'ex-draw-c' + (!erase && color === c ? ' on' : '')} style={{ background: c }}
              aria-label={'顏色 ' + c} onClick={() => { setColor(c); setErase(false); }}/>
          ))}
          <span className="ex-draw-sep"/>
          {[3, 6, 11].map(z => (
            <button key={z} className={'ex-draw-z' + (size === z ? ' on' : '')} onClick={() => setSize(z)} aria-label={'筆畫粗細 ' + z}>
              <i style={{ width: z + 4, height: z + 4 }}/>
            </button>
          ))}
          <span className="ex-draw-sep"/>
          <button className={'ex-draw-b' + (erase ? ' on' : '')} onClick={() => setErase(e => !e)}>🧽 橡皮擦</button>
          <button className="ex-draw-b" onClick={doUndo}>↩ 上一步</button>
          <button className="ex-draw-b" onClick={clearAll}>🗑 全部重畫</button>
        </div>
      )}
      <canvas ref={cvRef} className="ex-draw-cv" width={960} height={540}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}/>
      {!disabled && !value && <div className="ex-draw-hint">用手指或滑鼠直接畫在這裡</div>}
    </div>
  );
}

/* v763 題目裡的 **字** ＝考卷上印粗體的那個字（Write Adj or Adv for each bold word） */
/* v769：也認 <u>字</u>＝考卷上的底線（單字題「What does <u>rare</u> mean?」）。
   只處理這兩種記號；沒有記號就原樣回傳字串。 */
function examKeyText(text) {
  const s = String(text == null ? '' : text);
  if (s.indexOf('**') < 0 && s.indexOf('<u>') < 0) return text;
  return s.split(/(\*\*[^*]+\*\*|<u>[^<]+<\/u>)/).map((x, i) => {
    if (/^\*\*[^*]+\*\*$/.test(x)) return <mark className="ex-key" key={i}>{x.slice(2, -2)}</mark>;
    if (/^<u>[^<]+<\/u>$/.test(x)) return <u className="ex-ul" key={i}>{x.slice(3, -4)}</u>;
    return x;
  });
}

function ExamPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  /* v564：這份考卷有造字／圈字首字尾的題目 → 先把字表載好（打字時的「✓ 用了 em-」提示也要靠它） */
  const [, setDictOn] = useQM(!!window.EN_DICT);
  useQME(() => {
    if (window.examNeedsDict && window.examNeedsDict(item) && window.examLoadDict) {
      window.examLoadDict().then(() => setDictOn(true));
    }
  }, [item]);
  /* v607 作答自動保存：切到別的 App／重新整理回來，寫到一半的答案還在（存這台裝置，交卷後清掉） */
  const draft0 = React.useRef(undefined);
  if (draft0.current === undefined) draft0.current = (window.examDraftLoad && window.examDraftLoad(progressKey, item)) || null;
  const [resumed, setResumed] = useQM(!!draft0.current);
  const [ans, setAns]       = useQM(() => (draft0.current && draft0.current.ans) || {});
  /* v530 📋 老師改好的申論分數（practice/{email}，老師寫、學生只讀自己的）。
     ⚠ 老師沒改之前這裡是 null，畫面上就維持「老師還沒改」——
       不可以拿 AI 的建議先頂著，那還沒有人看過。 */
  const [teacherMark, setTeacherMark] = useQM(null);
  useQME(() => {
    const em = String((window._currentUser || {}).email || '').toLowerCase();
    if (!em || !window.subscribePractice) return;
    return window.subscribePractice(em, (doc) => {
      setTeacherMark(window.examMarkOf ? window.examMarkOf(doc, progressKey) : null);
    });
  }, [progressKey]);
  const [mood, setMood]     = useQM(() => (draft0.current && draft0.current.mood) || null);   // 開場區的心情與目標（{ mood, goals }）
  const [focus, setFocus]   = useQM(null);   // cloze：現在在填哪一格（點詞庫要知道填去哪）
  const focusRef = React.useRef(null);       // 同上，但「永遠是最新的」——見下面 put 的說明
  const [sent, setSent]     = useQM(false);
  const [aiMarks, setAiMarks] = useQM({});     // v575：交卷時 AI 先改好的手寫題（partKey → 每題的分數）
  const [aiBusy, setAiBusy] = useQM(false);
  const [drawErr, setDrawErr] = useQM('');     // v571：畫的圖沒傳成功時的說明
  const [res, setRes]       = useQM(null);
  /* v610 🔁 只重做答錯的選擇題：不重新交卷、不動成績，選了就立刻看對錯與解析 */
  const [redo, setRedo]     = useQM(false);
  const [redoAns, setRedoAns] = useQM({});
  const [pg, setPg]         = useQM(0);      // v767：現在翻到第幾頁（一頁一個 Section）
  const topRef = React.useRef(null);
  /* v769：頁碼列黏在答題區上緣——答題區上面留了一段空白（給「單元列表」鈕），sticky 會停在空白下面、
     字從那條縫露出來。把空白的高度量出來，讓頁碼列黏在真正的最上面。 */
  useQME(() => {
    const set = () => {
      const el = topRef.current, a = el && el.closest('.qm-quiz-area');
      if (el && a) el.style.setProperty('--qa-pt', getComputedStyle(a).paddingTop);
    };
    set(); window.addEventListener('resize', set);
    return () => window.removeEventListener('resize', set);
  }, []);

  /* 存草稿：停手 0.8 秒存一次；離開頁面（切 App／關分頁）當下立刻補存。交卷後不再存。 */
  const draftLive = React.useRef({ ans, mood, sent });
  draftLive.current = { ans, mood, sent };
  useQME(() => {
    if (sent || !window.examDraftSave) return;
    const t = setTimeout(() => window.examDraftSave(progressKey, item, { ans, mood }), 800);
    return () => clearTimeout(t);
  }, [ans, mood, sent]);
  useQME(() => {
    const flush = () => { const d = draftLive.current; if (!d.sent && window.examDraftSave) window.examDraftSave(progressKey, item, d); };
    const vis = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', vis); window.addEventListener('pagehide', flush);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', flush); };
  }, [progressKey]);
  const restartFresh = () => { if (window.examDraftClear) window.examDraftClear(progressKey); setAns({}); setMood(null); setResumed(false); };

  const secs = item.sections || [];
  const T = window.examTotals ? window.examTotals(item) : { auto: 0, manual: 0, total: 0 };
  /* 🔴 作答一律用「函式版」更新，不可以用這一輪 render 拿到的值去算下一個值。
     實測：連點五個字只留下最後一個、填空填到別格去、選擇題只記得最後一題——
     因為五次點擊發生在同一個 render 週期裡，每一次都拿到**同一份舊的** ans，
     後面的蓋掉前面的。小朋友手快一點就會遇到，而且畫面上看起來像「點了沒反應」。 */
  const put = (key, fn) => setAns(a => ({ ...a, [key]: typeof fn === 'function' ? fn(a[key]) : fn }));
  const setFocusBoth = (i) => { focusRef.current = i; setFocus(i); };

  /* 作答了幾大題——交卷前提醒用（不強制，紙本也可以空著交） */
  /* v767：表格／改錯的作答是「陣列裡的陣列」，只填了空字串不算作答（以前 ['',''] 也算） */
  const filled = (x) => Array.isArray(x) ? x.some(filled) : (x !== undefined && x !== null && String(x).trim() !== '');
  const answered = window.examScore
    ? window.examScore(item, ans).parts.filter(p => filled(ans[p.key])).length
    : 0;
  /* v767 翻頁：一頁一個 Section（空的 Section 不算）。交卷後整份攤開，成績頁一次看完。 */
  const visIdx = secs.map((s, i) => ((s.parts || []).length ? i : -1)).filter(i => i >= 0);
  const paged = !sent && visIdx.length > 1;
  const curPg = Math.min(pg, Math.max(0, visIdx.length - 1));
  const goPg = (n) => {
    setPg(Math.max(0, Math.min(visIdx.length - 1, n)));
    setTimeout(() => { try { topRef.current && topRef.current.scrollIntoView({ block: 'start' }); } catch (e) {} }, 30);
  };
  const secUnfilled = (si) => ((secs[si] || {}).parts || []).filter((_, pi) => !filled(ans[si + '_' + pi])).length;

  const submit = async () => {
    /* v564：造字／圈字首字尾要靠字表判「剩下的是不是真的字」——交卷前確定字表載好了，
       不然會用舊規則（開頭一樣就算）給出不同的分數。最多等 8 秒，載不到就用舊規則。 */
    if (window.examNeedsDict && window.examNeedsDict(item) && window.examLoadDict && !window.EN_DICT) {
      await Promise.race([window.examLoadDict(), new Promise(r => setTimeout(r, 8000))]);
    }
    const r = window.examScore(item, ans);
    setRes(r); setSent(true);
    try { if (topRef.current) topRef.current.scrollIntoView({ block: 'start' }); } catch (e) {}
    /* v571 ✏️ 畫圖：先把每一張畫傳到學生自己的資料夾（submissions/{uid}/…），老師才看得到。
       ⚠ 傳不上去不能讓交卷整個失敗——其他分數照樣存，並且明講「這張圖老師看不到」。 */
    const drawUrls = {};
    const failedDraw = [];
    const u0 = window._currentUser;
    for (const pp of r.parts) {
      if (pp.part.kind !== 'draw' || !ans[pp.key]) continue;
      try {
        if (!u0 || !window.uploadSubmissionPhoto) throw new Error('not-signed-in');
        const blob = await (await fetch(ans[pp.key])).blob();
        drawUrls[pp.key] = await window.uploadSubmissionPhoto(u0.uid, progressKey, blob, 'draw_' + pp.key);
      } catch (e) { failedDraw.push(pp.part.title || '畫圖'); }
    }
    if (failedDraw.length) setDrawErr(`「${failedDraw.join('、')}」畫的圖沒有傳成功（要登入、而且網路要通），老師現在看不到這張圖。請跟老師說一聲，或重新交卷。`);
    /* 寫進度：⚠ 用「自動計分的部分」當分數。把老師還沒改的 20 分算成 0
       會讓每個孩子的成績看起來都很慘，而且星星也會算錯。 */
    const wrongList = [];
    r.parts.forEach(pp => {
      if (!pp.auto) return;
      pp.detail.forEach(d => { if (d.ok === false) wrongList.push({ q: pp.part.title || '', answer: d.text || '' }); });
    });
    /* v530 📋 申論題：把孩子寫的字一起存起來，老師才改得到。
       ⚠ 存在 progress 底下（學生寫自己的、老師讀得到）——這條路規則早就開好了，
         開新的 collection 就要 Alan 再去 Firebase 貼一次 rules。
       ⚠ 只存「老師要改的那幾大題」，自動計分的不用留（它們已經有分數了）。 */
    const written = {};
    /* v565：批改要知道「孩子讀的是哪一篇」才判得出他有沒有寫到起因／經過／結果。
       文章常掛在同一個 Section 前面的選擇題上，所以整個 Section 裡找得到的第一篇都帶上。 */
    const passageOf = (pp) => {
      const own = pp.part.readText || pp.part.passage;
      if (own) return (String(own) + (pp.part.reveal ? '\n\nWhat really happens: ' + pp.part.reveal : '')).slice(0, 4000);
      const sec = (item.sections || [])[pp.si] || {};
      const hit = (sec.parts || []).find(x => x.readText || x.passage);
      return hit ? String(hit.readText || hit.passage).slice(0, 4000) : '';
    };
    r.parts.forEach(pp => {
      if (pp.auto) return;
      const v = ans[pp.key];
      /* v538 ✍️ 長文寫作也是老師改的，但它的作答是**一段字串**不是陣列——
         ⚠ 少了這一段，孩子寫滿五段交出去，老師端的批改清單裡什麼都沒有
           （畫面上完全看不出來少了，因為那一大題本來就寫「老師會親自改」）。 */
      /* v571 表格填寫：每一列變成一小題（左欄＋右欄串成一行給老師／AI 看） */
      if (pp.part.kind === 'table') {
        const rows = Array.isArray(v) ? v : [];
        const H = pp.part.headers || [];
        if (rows.some(r => [].concat(r || []).some(c => String(c || '').trim()))) {
          written[pp.key] = {
            passage: passageOf(pp),
            title: pp.part.title || '',
            pts: +pp.part.pts || 0,
            rubricMax: +pp.part.rubricMax || (window.EXAM_RUBRIC_MAX || 4),
          aiRule: String(pp.part.aiRule || '').slice(0, 600),
            rubricSet: 'table',
            qs: Array.from({ length: window.examPartN(pp.part) }, (_, i) => ({
              q: `${H.join(' ／ ')}（第 ${i + 1} 列）`, keyPoints: pp.part.instruction || '',
              a: [].concat(rows[i] || []).map(c => String(c || '').trim()).filter(Boolean).join('  ➜  '),
            })),
          };
        }
        return;
      }
      /* v571 畫圖：圖已經在交卷前上傳好（drawUrls），這裡只放網址，老師看得到圖 */
      if (pp.part.kind === 'draw') {
        const url = (drawUrls || {})[pp.key];
        if (url) written[pp.key] = {
          passage: '', title: pp.part.title || '', pts: +pp.part.pts || 0,
          rubricMax: +pp.part.rubricMax || (window.EXAM_RUBRIC_MAX || 4),
          aiRule: String(pp.part.aiRule || '').slice(0, 600), rubricSet: 'draw',
          qs: [{ q: pp.part.prompt || '', keyPoints: '', a: '（學生畫的圖，見下）', img: url }],
        };
        return;
      }
      /* v583 自己出問題：每一題一個等第，AI 先改（根據文章合理就給分） */
      if (pp.part.kind === 'genq') {
        const rows = Array.isArray(v) ? v : [];
        const nq = window.examPartN(pp.part);
        if (rows.some(x => String(x || '').trim())) {
          written[pp.key] = {
            passage: String(pp.part.passage || '').slice(0, 4000),
            title: pp.part.title || '', pts: +pp.part.pts || 0,
            rubricMax: 7, rubricSet: 'genq',
            aiRule: String(pp.part.aiRule || '').slice(0, 600),
            qs: Array.from({ length: nq }, (_, i) => ({
              q: 'Using the story, the student had to write a question (not already on the page). This is the student\'s question #' + (i + 1) + '.',
              keyPoints: '', a: String(rows[i] || '').trim(),
            })),
          };
        }
        return;
      }
      if (pp.part.kind === 'essay') {
        const t = String(v || '').trim();
        if (t) written[pp.key] = {
          passage: passageOf(pp),
          title: pp.part.title || '',
          pts: +pp.part.pts || 0,
          rubricMax: +pp.part.rubricMax || (window.EXAM_RUBRIC_MAX || 4),
          aiRule: String(pp.part.aiRule || '').slice(0, 600),
          rubricSet: pp.part.rubricSet || 'basic',
          qs: [{ q: pp.part.prompt || '', keyPoints: pp.part.rubric || '', a: t }],
        };
        return;
      }
      if (Array.isArray(v) && v.some(x => String(x || '').trim())) {
        written[pp.key] = {
          passage: passageOf(pp),
          title: pp.part.title || '',
          pts: +pp.part.pts || 0,
          rubricMax: +pp.part.rubricMax || (window.EXAM_RUBRIC_MAX || 4),
          aiRule: String(pp.part.aiRule || '').slice(0, 600),
          /* v536：用哪一套 rubric 也要帶過去，不然老師端只看得到三項 */
          rubricSet: pp.part.rubricSet || 'basic',
          qs: (pp.part.questions || []).map((q, i) => ({
            q: q.q || '', keyPoints: q.keyPoints || q.rubric || '',
            a: String(v[i] || '').trim(),
          })),
        };
      }
    });
    /* v575 🤖 手寫題交卷時就由 AI 先改（Alan：「記住要 AI 改」）。
       ⚠ 規則在 data.js：EXAM_RUBRIC_SETS 各題型的 aiHint＋AI_RUBRIC_SYS（偏寬鬆、小錯 3 個扣 1 分）。
       ⚠ 最多等 45 秒——AI 叫不動就照舊交卷，那幾題等老師改；畫圖不改。
       ⚠ AI 的分數存在孩子自己的作答裡（aiMarks），老師端會帶進批改畫面、確認後才算數；
         老師存過的分數永遠優先。 */
    const wk = Object.keys(written).filter(k => written[k].rubricSet !== 'draw' && window.examAiMarkPart);
    if (wk.length) {
      setAiBusy(true);
      try {
        const got = await Promise.race([
          Promise.all(wk.map(k => window.examAiMarkPart(written[k]).catch(() => null))),
          new Promise(res => setTimeout(() => res(null), 45000)),
        ]);
        if (got) {
          const mine = {};
          wk.forEach((k, i) => { if (got[i]) { written[k].aiMarks = got[i]; mine[k] = got[i]; } });
          setAiMarks(mine);
        }
      } catch (e) {}
      setAiBusy(false);
    }
    saveQuizModeCompletion(progressKey, item, {
      doneCount: r.parts.filter(p => examCountsAsTask(p.part)).length,
      score: r.auto, total: r.autoMax, wrongQuestions: wrongList,
      extra: Object.keys(written).length ? { examWritten: written, examTitle: item.title || '' } : null,
    });
    if (window.examDraftClear) window.examDraftClear(progressKey);   // v607：交卷完成才清草稿
    if (window._onQuizComplete) window._onQuizComplete(r.auto, r.autoMax, wrongList, { itemId: progressKey });
  };

  /* ── 老師改好的分數與評語（申論與長文寫作共用）──
     v530 做給申論、v538 長文寫作也要同一塊。
     ⚠ 抽出來的原因不只是少打字：兩邊各寫一份，改了 rubric 的顯示方式
       只有一邊會動（v526 的倒數時鐘就吃過這個虧）。 */
  const examMarkBlock = (pt, key, qs) => {
    const byTeacher = (teacherMark && teacherMark.byPart && teacherMark.byPart[key]) || null;
    const by = byTeacher || aiMarks[key] || null;       // v575：老師沒改之前，先顯示 AI 改的
    const isAi = !byTeacher && !!by;
    /* v536：準則與滿分照那一大題自己的設定（寫作卷是七項） */
    const RS = window.examRubricOf ? window.examRubricOf(pt) : { criteria: window.EXAM_RUBRIC || [], max: 4 };
    const R = RS.criteria;
    const max = RS.max;
    const marked = by && by.some(m => m && R.some(c => m[c.id] != null));
    if (!marked) {
      /* v581：依狀態講清楚——還沒交卷（交了 AI 會先改）／AI 改的當下／AI 沒改成才等老師 */
      if (pt.kind === 'draw') return <div className="ex-manual">✍️ 畫圖題由老師看圖給分。</div>;
      if (!sent) return <div className="ex-manual">🤖 交卷後 AI 會先幫你改這一題（老師還會再看過）。</div>;
      if (aiBusy) return <div className="ex-manual">🤖 AI 正在改這一題…（約十幾秒）</div>;
      return <div className="ex-manual">✍️ 這一題 AI 這次沒改成，等老師改。</div>;
    }
    const rp = window.examRubricPart({ pts: pt.pts, questions: qs, rubricMax: max, rubricSet: pt.rubricSet }, by);
    return (
      <div className="ex-marked">
        <div className="ex-marked-h">{isAi ? '🤖 AI 先幫你改了（老師還會再看過）' : '老師改好了'} <b>{rp.got} / {pt.pts}</b></div>
        {qs.map((q, i) => {
          const m = by[i];
          if (!m) return null;
          return (
            <div className="ex-marked-q" key={i}>
              <span className="ex-marked-n">{i + 1}</span>
              <span className="ex-marked-cr">
                {R.map(c => (
                  <em key={c.id}>{c.zh} <b>{m[c.id] == null ? '—' : m[c.id]}</b>/{c.max || max}</em>
                ))}
              </span>
              {(+m._errN || 0) >= 3 && window.examErrDeduct && window.examErrDeduct(m._errN, pt.rubricSet) > 0 && (
                <span className="ex-marked-note">拼字／文法有 {m._errN} 個小錯，扣 {window.examErrDeduct(m._errN, pt.rubricSet)} 分</span>
              )}
              {m.note && <span className="ex-marked-note">{m.note}</span>}
            </div>
          );
        })}
      </div>
    );
  };

  /* ── 一大題 ── */
  /* 🔴 v606：同一篇文章在這份卷子裡只完整顯示一次。
     Alan 的 Unseen Reading 卷：選擇題、問答題、證據題**都要讀同一篇**，每一大題都貼一次整篇 → 學生要捲過三、四遍一樣的文章。
     第一次出現照常顯示；之後遇到「同一篇」改成收起來的「📖 再看一次文章」。
     ⚠ 這個 Set 每次 render 重建、而且是照出現順序判斷——只動畫面，資料（每一題各自帶的文章，AI 批改要用）完全不動。 */
  const seenReads = new Set();
  /* v773 照片排在文章旁邊：pics＝[{img,cap,para,side}]。para＝第幾段（0＝整篇）、side＝圖在文字的右／左。
     文章的每一行（編號 "2." 開頭的那一段）各自一列；有圖的那一段變成「文字＋圖」兩欄，圖就在它講的那段旁邊。 */
  const picFig = (pc, i) => (
    <figure className="ex-pfig" key={i}><img src={pc.img} alt={pc.cap || ''} loading="lazy"/>{pc.cap && <figcaption>{pc.cap}</figcaption>}</figure>
  );
  const picsBody = (t, pics) => {
    const lines = t.split('\n').filter(l => l.trim());
    const numOf = (l) => { const m = /^\s*(\d{1,2})[.)]\s/.exec(l); return m ? +m[1] : 0; };
    const nums = new Set(lines.map(numOf).filter(Boolean));
    const beside = pics.filter(pc => pc.para && nums.has(+pc.para));
    const whole = pics.filter(pc => !(pc.para && nums.has(+pc.para)));
    const rows = lines.map((l, i) => {
      const mine = beside.filter(pc => +pc.para === numOf(l));
      if (!mine.length) return <div className="ex-para" key={i}>{examKeyText(l)}</div>;
      const left = mine[0].side === 'left';
      return (
        <div className={'ex-para has-pic' + (left ? ' left' : '')} key={i}>
          <div className="ex-para-t">{examKeyText(l)}</div>
          <div className="ex-para-p">{mine.map(picFig)}</div>
        </div>
      );
    });
    if (!whole.length) return rows;
    const left = whole[0].side === 'left';
    return (
      <div className={'ex-whole' + (left ? ' left' : '')}>
        <div className="ex-whole-t">{rows}</div>
        <div className="ex-whole-p">{whole.map(picFig)}</div>
      </div>
    );
  };
  const readBlock = (text, cls, pics) => {
    const t = String(text || '').trim();
    if (!t) return null;
    const k = t.length + ':' + t.slice(0, 120);
    if (seenReads.has(k)) {
      return (
        <details className="ex-read-dup">
          <summary>📖 這一題要讀的文章（上面已經有了，點開再看一次）</summary>
          <div className={cls || 'ex-read'}>{examKeyText(t)}</div>
        </details>
      );
    }
    seenReads.add(k);
    return (pics && pics.length)
      ? <div className={(cls || 'ex-read') + ' ex-read-pics'}>{picsBody(t, pics)}</div>
      : <div className={cls || 'ex-read'}>{examKeyText(text)}</div>;
  };
  const renderPart = (pt, key, pr) => {
    const n = window.examPartN ? window.examPartN(pt) : 0;
    const v = ans[key];
    return (
      <div className={'ex-part' + (sent ? ' done' : '')} key={key}>
        <div className="ex-part-h">
          <b>{pt.title || (window.EXAM_KINDS[pt.kind] || {}).zh}</b>
          {/* v538 ⚠ 不計分的大題（心情與目標）不要寫「0 分」——
              孩子會以為自己這一題被扣光了。配分用 examPtsOf，跟合計同一份。 */}
          {(() => {
            const pts = window.examPtsOf ? window.examPtsOf(pt) : (+pt.pts || 0);
            /* ⚠ 只有「本來就不計分」的題型才寫不計分。
               老師忘記填配分的那種要維持「0 分」——
               寫成不計分就看不出來是漏填的了（出卷頁的警告也在講這件事）。 */
            if ((window.EXAM_KINDS[pt.kind] || {}).noScore) return <span className="ex-pts soft">不計分</span>;
            return (
              <span className="ex-pts">
                {sent && pr ? (pr.auto ? `${pr.got} / ${pts}` : (() => {
                  const by = (teacherMark && teacherMark.byPart && teacherMark.byPart[key]) || aiMarks[key];
                  const nq = pt.kind === 'essay' || pt.kind === 'draw' ? 1 : (pt.kind === 'table' || pt.kind === 'genq' ? n : (pt.questions || []).length);
                  const rp = by && nq && window.examRubricPart ? window.examRubricPart({ pts: pt.pts, questions: Array.from({ length: nq }, () => ({})), rubricMax: pt.kind === 'genq' ? 7 : pt.rubricMax, rubricSet: pt.kind === 'genq' ? 'genq' : pt.rubricSet }, by) : null;
                  return rp && rp.done ? `${rp.got} / ${pts}` : `__ / ${pts}`;
                })()) : `${pts} 分`}
                {!sent && n > 1 ? `（${Math.round(pts / n * 10) / 10} 分一題）` : ''}
              </span>
            );
          })()}
        </div>
        {pt.instruction && <p className="ex-inst">{pt.instruction}</p>}
        {/* v557：這一大題的共用圖片與文章（選擇題、排順序、摘要都會用到，圈選等本來就有自己的 passage） */}
        {pt.img && <figure className="ex-fig"><img src={pt.img} alt="" loading="lazy"/>{pt.imgCap && <figcaption>{pt.imgCap}</figcaption>}</figure>}
        {readBlock(pt.readText, 'ex-read', pt.pics)}

        {/* ── v557 🔢 事件排順序：在每個句子前面填 1~N ── */}
        {pt.kind === 'order' && (() => {
          const evs = pt.events || [];
          const nums = Array.isArray(v) ? v : [];
          const shown = window.examOrderShuffle ? window.examOrderShuffle(evs) : evs.map((_, i) => i);
          return (
            <>
              {!sent && <p className="ex-hint">依照<b>事情發生的順序</b>，在句子前面寫 1～{evs.length}（最早的寫 <b>1</b>）。</p>}
              <ul className="ex-order">
                {shown.map((oi) => {
                  const d = sent ? ((pr && pr.detail[oi]) || {}) : null;
                  return (
                    <li key={oi} className={'ex-ord' + (sent ? (d.ok ? ' ok' : ' bad') : '')}>
                      <input className="ex-ord-n" inputMode="numeric" maxLength={2} disabled={sent}
                        value={nums[oi] == null ? '' : nums[oi]} placeholder="__"
                        onChange={e => { const t = e.target.value.replace(/[^0-9]/g, '');
                          put(key, prev => { const g = Array.isArray(prev) ? prev.slice() : []; g[oi] = t; return g; }); }}/>
                      <span className="ex-ord-t">{evs[oi]}</span>
                      {sent && !d.ok && <u>{(d.why || [])[0]}</u>}
                    </li>
                  );
                })}
              </ul>
            </>
          );
        })()}

        {/* ── 圈出符合的字 ── */}
        {/* ── v763 指定答案的圈選（考卷：Circle ALL the adverbs）──
            答案寫在短文裡（*quickly*），同一個字出現兩次分得開；不告訴學生有幾個。 */}
        {pt.kind === 'circle' && pt.check === 'marked' && (() => {
          const picked = Array.isArray(v) ? v : [];
          const toks = window.examMarkedTokens ? window.examMarkedTokens(pt.passage) : [];
          const hits = toks.filter(t => t.hit).length;
          const found = picked.filter(i => toks.some(t => t.i === i && t.hit)).length;
          return (
            <>
              <div className="ex-need">{sent
                ? <>找到 <b>{found}</b> / {hits} 個{hits > found ? <i>虛線框＝漏掉的</i> : null}</>
                : <>點一下要圈的字，再點一次取消　<i>已圈 {picked.length}</i></>}</div>
              <p className="ex-passage ex-marked-pass">
                {toks.map((tk, i) => {
                  if (!tk.w) return <span key={i}>{tk.t}</span>;
                  const on = picked.indexOf(tk.i) >= 0;
                  const mark = !sent ? '' : on ? (tk.hit ? ' ok' : tk.opt ? ' opt' : ' bad') : (tk.hit ? ' miss' : '');
                  return (
                    <button key={i} type="button" className={'ex-w' + (on ? ' on' : '') + mark} disabled={sent} aria-pressed={on}
                      onClick={() => put(key, prev => {
                        const p = Array.isArray(prev) ? prev : [];
                        return p.indexOf(tk.i) >= 0 ? p.filter(x => x !== tk.i) : p.concat([tk.i]);
                      })}>
                      {tk.t}
                    </button>
                  );
                })}
              </p>
            </>
          );
        })()}

        {pt.kind === 'circle' && pt.check !== 'marked' && (() => {
          const picked = Array.isArray(v) ? v : [];
          const toks = window.examTokens ? window.examTokens(pt.passage) : [];
          return (
            <>
              <div className="ex-need">圈出 <b>{pt.need || n}</b> 個　<i>已圈 {picked.length}</i></div>
              <p className={'ex-passage' + (pt.cols ? ' ex-gridp' : '')} style={pt.cols ? { gridTemplateColumns: 'repeat(' + pt.cols + ', 1fr)' } : undefined}>
                {toks.filter(tk => !pt.cols || tk.w).map((tk, i) => {
                  if (!tk.w) return <span key={i}>{tk.t}</span>;
                  const on = picked.indexOf(tk.t) >= 0;
                  const mark = sent && on ? ((pr.detail.find(d => d.text === tk.t) || {}).ok ? ' ok' : ' bad') : '';
                  return (
                    <button key={i} className={'ex-w' + (on ? ' on' : '') + mark} disabled={sent}
                      onClick={() => put(key, prev => {
                        const p = Array.isArray(prev) ? prev : [];
                        return p.indexOf(tk.t) >= 0 ? p.filter(x => x !== tk.t) : p.concat([tk.t]);
                      })}>
                      {tk.t}
                    </button>
                  );
                })}
              </p>
            </>
          );
        })()}

        {/* ── v619 ⌨️ 拼字填寫：沒有詞庫，自己打字（加字尾／還原／填正確形式）── */}
        {pt.kind === 'spell' && (() => {
          const got = Array.isArray(v) ? v : [];
          /* v763：答案是一整句（改寫、副詞放哪裡）→ 一題一行、會換行的大框 */
          const isLong = (q) => String(q.answer || '').trim().split(/\s+/).length >= 4;
          return (
            <ol className={'ex-spell' + ((pt.items || []).some(isLong) ? ' long' : '')}>
              {(pt.items || []).map((q, i) => {
                const d = sent ? (pr.detail[i] || {}) : null;
                const segs = String(q.text || '').split(/_{2,}/);
                const typed = (e) => { const t = e.target.value.replace(/\n/g, ' '); put(key, prev => { const g = Array.isArray(prev) ? prev.slice() : []; g[i] = t; return g; }); };
                const common = { disabled: sent, value: got[i] || '', 'aria-label': '第 ' + (i + 1) + ' 題答案',
                  autoCapitalize: 'none', autoCorrect: 'off', autoComplete: 'off', spellCheck: false, onChange: typed };
                const field = isLong(q)
                  ? <textarea className="ex-spin ex-splong" rows={2} {...common}
                      onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}/>
                  : <input className="ex-spin" {...common}/>;
                return (
                  <li key={i} className={sent ? (d.ok ? 'ok' : 'bad') : ''}>
                    {segs.length > 1 ? <>{examKeyText(segs[0])}{field}{examKeyText(segs.slice(1).join(''))}</> : <><span className="ex-sptxt">{examKeyText(q.text)}</span>{field}</>}
                    {sent && !d.ok && <u className="ex-spfix">正確：{q.answer}</u>}
                  </li>
                );
              })}
            </ol>
          );
        })()}

        {/* ── Word Bank 填空 ── */}
        {pt.kind === 'cloze' && (() => {
          const got = Array.isArray(v) ? v : [];
          const used = new Set(got.filter(Boolean).map(x => String(x).toLowerCase()));
          return (
            <>
              <div className="ex-bank">
                {(pt.bank || []).map((w, i) => (
                  <button key={i} className={'ex-bw' + (used.has(String(w).toLowerCase()) ? ' used' : '')}
                    disabled={sent}
                    onClick={() => {
                      const at = focusRef.current;
                      if (at == null) return;
                      put(key, prev => { const g = Array.isArray(prev) ? prev.slice() : []; g[at] = w; return g; });
                      setFocusBoth(null);
                    }}>
                    {w}
                  </button>
                ))}
              </div>
              <ol className="ex-cl">
                {(pt.items || []).map((q, i) => {
                  const d = sent ? (pr.detail[i] || {}) : null;
                  const parts2 = String(q.text || '').split('___');
                  return (
                    <li key={i} className={sent ? (d.ok ? 'ok' : 'bad') : ''}>
                      {examKeyText(parts2[0])}
                      <button className={'ex-blank' + (focus === i && !sent ? ' focus' : '') + (got[i] ? ' filled' : '')}
                        disabled={sent}
                        onClick={() => {
                          put(key, prev => { const g = Array.isArray(prev) ? prev.slice() : []; if (g[i]) g[i] = ''; return g; });
                          setFocusBoth(i);
                        }}>
                        {got[i] || '＿＿＿＿'}
                      </button>
                      {examKeyText(parts2.slice(1).join('___'))}
                      {sent && !d.ok && <em className="ex-fix">正解：{d.text}</em>}
                    </li>
                  );
                })}
              </ol>
              {!sent && <p className="ex-hint">點一下空格，再點上面的字就填進去；再點空格一下可以拿回來。</p>}
            </>
          );
        })()}

        {/* ── 選擇題 ── */}
        {pt.kind === 'quiz' && (
          <ol className="ex-q">
            {(pt.questions || []).map((q, i) => {
              const d = sent ? (pr.detail[i] || {}) : null;
              if (redo && sent && d.ok) return null;   // v610：重做時只留答錯的
              const rk = key + '_' + i, rPick = redo && sent ? redoAns[rk] : undefined;
              if (redo && sent) return (
                <li key={i} value={i + 1} className={rPick == null ? '' : (rPick === q.answer ? 'ok' : 'bad')}>
                  <p className="ex-qt">{examKeyText(q.q)}</p>
                  {(q.options || []).map((o, oi) => (
                    <button key={oi} className={'ex-opt' + (rPick === oi ? ' on' : '') + (rPick != null && oi === q.answer ? ' ans' : '')}
                      disabled={rPick != null && rPick === q.answer}
                      onClick={() => setRedoAns(a => ({ ...a, [rk]: oi }))}>
                      <i>{rPick === oi ? '●' : '○'}</i>{o}
                    </button>
                  ))}
                  {rPick != null && (
                    <div className={'ex-why' + (rPick === q.answer ? ' ok' : '')}>
                      <p className="ex-why-a">{rPick === q.answer ? '✅ 答對了！' : '再想想看，換一個選項試試'}</p>
                      {rPick === q.answer && q.explain && <p className="ex-why-t">💡 {q.explain}</p>}
                      {rPick === q.answer && q.explain && q.quote && <p className="ex-why-q">📖 文章裡：“{q.quote}”</p>}
                    </div>
                  )}
                </li>
              );
              return (
                <li key={i} className={sent ? (d.ok ? 'ok' : 'bad') : ''}>
                  <p className="ex-qt">{examKeyText(q.q)}</p>
                  {(q.options || []).map((o, oi) => {
                    const on = (Array.isArray(v) ? v[i] : undefined) === oi;
                    const isAns = sent && oi === q.answer;
                    return (
                      <button key={oi} className={'ex-opt' + (on ? ' on' : '') + (isAns ? ' ans' : '')}
                        disabled={sent}
                        onClick={() => put(key, prev => {
                          const g = Array.isArray(prev) ? prev.slice() : []; g[i] = oi; return g;
                        })}>
                        <i>{on ? '●' : '○'}</i>{o}
                      </button>
                    );
                  })}
                  {sent && (
                    <div className={'ex-why' + (d.ok ? ' ok' : '')}>
                      {!d.ok && q.options && q.answer != null && <p className="ex-why-a">正確答案：<b>{'ABCDEF'.charAt(q.answer)}. {q.options[q.answer]}</b></p>}
                      {q.explain && <p className="ex-why-t">💡 {q.explain}</p>}
                      {q.explain && q.quote && <p className="ex-why-q">📖 文章裡：“{q.quote}”</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}

        {/* ── ✏️ v522 造字＋造句（康橋 Part 1）── */}
        {pt.kind === 'affix' && (() => {
          const slots = Array.isArray(v) ? v : [];
          const setSlot = (i, patch) => put(key, prev => {
            const g = Array.isArray(prev) ? prev.map(x => ({ ...x })) : [];
            g[i] = { ...(g[i] || {}), ...patch };
            return g;
          });
          return (
            <>
              <div className="ex-affixbox">
                {(pt.affixes || []).map((a, i) => <span key={i}>{a}</span>)}
              </div>
              {Array.from({ length: n }, (_, i) => {
                const sl = slots[i] || {};
                const d = sent ? (pr.detail[i] || {}) : null;
                /* v563：用了哪個字首／字尾由「字本身」認出來，按鈕只是輔助——自動亮起來給他看 */
                const det = window.examAffixDetect ? window.examAffixDetect(sl.word, pt.affixes) : '';
                return (
                  <div className={'ex-af' + (sent ? (d.ok ? ' ok' : ' bad') : '')} key={i}>
                    <div className="ex-af-row">
                      <label>Word:</label>
                      <span className="ex-af-picks">
                        {(pt.affixes || []).map((a, k) => (
                          <button key={k} className={'ex-af-p' + ((det ? det === a : sl.affix === a) ? ' on' : '')} disabled={sent}
                            onClick={() => setSlot(i, { affix: sl.affix === a ? '' : a })}>{a}</button>
                        ))}
                      </span>
                      <input className="ex-af-w" disabled={sent} value={sl.word || ''} placeholder="你造的字（不用先點按鈕）"
                        onChange={e => setSlot(i, { word: e.target.value })}/>
                      {!sent && det && <em className="ex-af-det">✓ 用了 {det}</em>}
                      {!sent && !det && String(sl.word || '').trim().length >= 4 && window.EN_DICT && (
                        <em className="ex-af-det warn">還沒用到 {(pt.affixes || []).join('、')}（拿掉之後要剩下一個真的字）</em>
                      )}
                    </div>
                    <div className="ex-af-row">
                      <label>Sentence:</label>
                      <input className="ex-af-s" disabled={sent} value={sl.sentence || ''}
                        placeholder={`用這個字造一個句子（${pt.minWords || 5} 個字以上）`}
                        onChange={e => setSlot(i, { sentence: e.target.value })}/>
                      {!sent && (
                        <em className="ex-af-n">
                          {String(sl.sentence || '').split(/\s+/).filter(Boolean).length} 字
                        </em>
                      )}
                    </div>
                    {sent && (d.why || []).length > 0 && (
                      <ul className="ex-why">{d.why.map((w, k) => <li key={k}>{w}</li>)}</ul>
                    )}
                  </div>
                );
              })}
              {sent && pr && pr.note && <div className="ex-partnote">⚠ {pr.note}</div>}
            </>
          );
        })()}

        {/* ── ❓ v522 自己出問題（康橋 Generate Questions）── */}
        {pt.kind === 'genq' && (() => {
          const got = Array.isArray(v) ? v : [];
          return (
            <>
              {readBlock(pt.passage, 'ex-read')}
              <ol className="ex-genq">
                {Array.from({ length: n }, (_, i) => {
                  return (
                    <li key={i}>
                      <input disabled={sent} value={got[i] || ''}
                        placeholder="寫一個文章上沒有的問題…"
                        onChange={e => { const t = e.target.value;
                          put(key, prev => { const g = Array.isArray(prev) ? prev.slice() : []; g[i] = t; return g; }); }}/>
                    </li>
                  );
                })}
              </ol>
              {/* v583：自己出問題改由 AI 先改（寬鬆：合理、根據文章就給分），老師再看過 */}
              {sent && examMarkBlock({ ...pt, rubricSet: 'genq', rubricMax: 7 }, key, Array.from({ length: n }, (_, i) => ({ q: `第 ${i + 1} 題` })))}
              {!sent && <p className="ex-hint">問題要跟這個故事有關，而且<b>答案不能直接寫在文章上</b>。</p>}
            </>
          );
        })()}

        {/* ── v536 📊 故事結構圖（開頭／中間／結尾）── */}
        {pt.kind === 'storymap' && (() => {
          const secs = pt.sections || window.EXAM_STORY_SECTIONS || [];
          const per = +pt.need || 2;
          const got = (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
          let di = 0;                       // detail 是攤平的，要照同樣順序對回去
          return (
            <>
              {readBlock(pt.passage, 'ex-read')}
              <div className="ex-story">
                {secs.map((sec) => (
                  <div className="ex-story-box" key={sec.id}>
                    <div className="ex-story-h"><b>{sec.zh}</b><span>{sec.q}</span></div>
                    {Array.from({ length: per }, (_, i) => {
                      const d = sent ? (pr.detail[di] || {}) : null; di++;
                      return (
                        <div className={'ex-story-row' + (sent ? (d.ok ? ' ok' : ' bad') : '')} key={i}>
                          <textarea rows={2} disabled={sent}
                            value={(got[sec.id] || [])[i] || ''}
                            placeholder={sent ? '' : '寫一句…'}
                            onChange={e => { const t = e.target.value;
                              put(key, prev => {
                                const o = (prev && typeof prev === 'object' && !Array.isArray(prev)) ? { ...prev } : {};
                                const arr = (o[sec.id] || []).slice(); arr[i] = t; o[sec.id] = arr; return o;
                              }); }}/>
                          {sent && (d.why || []).length > 0 && (
                            <ul className="ex-why">{d.why.map((x, k) => <li key={k}>{x}</li>)}</ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
              {!sent && <p className="ex-hint">每一格寫 <b>一句</b>，至少 {pt.minWords || 4} 個字，要是<b>這篇文章裡的事</b>。</p>}
            </>
          );
        })()}

        {/* ── v536 ✍️ 用詞庫的字造句 ── */}
        {pt.kind === 'usewords' && (() => {
          /* ⚠ 樣式照 affix 那一段原本的結構：.ex-affixbox 是詞庫整排、
             .ex-af 是「一題」、.ex-af-picks 是選字那一排、.ex-af-p 是單一顆。
             第一版我把 .ex-bw（單一個字塊）當成容器用，整排字就黏在一起了。 */
          const bank = pt.bank || [];
          const slots = Array.isArray(v) ? v : [];
          const setSlot = (i, patch) => put(key, prev => {
            const g = Array.isArray(prev) ? prev.map(x => ({ ...x })) : [];
            g[i] = { ...(g[i] || {}), ...patch };
            return g;
          });
          return (
            <>
              <div className="ex-affixbox">
                {bank.map((bw, i) => <span key={i}>{bw}</span>)}
              </div>
              {Array.from({ length: n }, (_, i) => {
                const sl = slots[i] || {};
                const d = sent ? (pr.detail[i] || {}) : null;
                const words = String(sl.sentence || '').split(/\s+/).filter(Boolean).length;
                return (
                  <div className={'ex-af' + (sent ? (d.ok ? ' ok' : ' bad') : '')} key={i}>
                    <div className="ex-af-row">
                      <label>挑一個字：</label>
                      <span className="ex-af-picks">
                        {bank.map((bw, k) => (
                          <button key={k} className={'ex-af-p' + (sl.word === bw ? ' on' : '')} disabled={sent}
                            onClick={() => setSlot(i, { word: sl.word === bw ? '' : bw })}>{bw}</button>
                        ))}
                      </span>
                    </div>
                    <div className="ex-af-row">
                      <label>Sentence:</label>
                      <input className="ex-af-s" disabled={sent} value={sl.sentence || ''}
                        placeholder={`用這個字造一句（至少 ${pt.minWords || 6} 個字）`}
                        onChange={e => setSlot(i, { sentence: e.target.value })}/>
                      {!sent && <i className="ex-af-n">{words} 個字</i>}
                    </div>
                    {sent && (d.why || []).length > 0 && (
                      <ul className="ex-why">{d.why.map((x, k) => <li key={k}>{x}</li>)}</ul>
                    )}
                  </div>
                );
              })}
              {!sent && <p className="ex-hint">每個字只能用<b>一次</b>；可以加 when / because / and / but / so 讓句子長一點。</p>}
            </>
          );
        })()}

        {/* ── v620 ✍️ VCe：每個長母音自己選兩個字，寫字＋造句 ── */}
        {pt.kind === 'vcewrite' && (() => {
          const slots = Array.isArray(v) ? v : [];
          const per = +pt.per || 2;
          const setSlot = (i, patch) => put(key, prev => {
            const g = Array.isArray(prev) ? prev.map(x => ({ ...x })) : [];
            g[i] = { ...(g[i] || {}), ...patch };
            return g;
          });
          return (
            <>
              {(pt.groups || []).map((vow, gi) => (
                <div className="ex-vw" key={gi}>
                  <h4>Long {vow}</h4>
                  {Array.from({ length: per }, (_, j) => {
                    const i = gi * per + j, sl = slots[i] || {};
                    const d = sent ? (pr.detail[i] || {}) : null;
                    return (
                      <div className={'ex-af' + (sent ? (d.ok ? ' ok' : ' bad') : '')} key={j}>
                        <div className="ex-af-row">
                          <label>Word {j + 1}:</label>
                          <input className="ex-af-w" disabled={sent} value={sl.word || ''} placeholder={'長 ' + vow + ' 的 VCe 字'}
                            autoCapitalize="none" autoCorrect="off" spellCheck={false}
                            onChange={e => setSlot(i, { word: e.target.value })}/>
                        </div>
                        <div className="ex-af-row">
                          <label>Sentence:</label>
                          <input className="ex-af-s" disabled={sent} value={sl.sentence || ''}
                            placeholder={'用這個字造一個完整的句子（' + (pt.minWords || 3) + ' 個字以上）'}
                            onChange={e => setSlot(i, { sentence: e.target.value })}/>
                        </div>
                        {sent && (d.why || []).length > 0 && <ul className="ex-why">{d.why.map((w, k) => <li key={k}>{w}</li>)}</ul>}
                      </div>
                    );
                  })}
                </div>
              ))}
              {!sent && <p className="ex-hint">字要<b>自己想</b>，不可以用 Part A 的字；兩個字不能一樣。</p>}
            </>
          );
        })()}

        {/* ── v538 📦 找出錯的字，填進格子 ── */}
        {/* ── v763 📋 表格填寫（自動批改）：一句一張卡，下面幾格照欄名填 ── */}
        {pt.kind === 'grid' && (() => {
          const rowsV = Array.isArray(v) ? v : [];
          const H = pt.headers || [];
          const setCell = (i, c, t) => put(key, prev => {
            const g = Array.isArray(prev) ? prev.map(r => [].concat(r || [])) : [];
            while (g.length <= i) g.push([]);
            g[i][c] = t; return g;
          });
          return (
            <ol className="ex-grid">
              {(pt.items || []).map((q, i) => {
                const d = sent ? ((pr && pr.detail[i]) || {}) : null;
                return (
                  <li key={i} className={sent ? (d.ok ? 'ok' : 'bad') : ''}>
                    <p className="ex-qt"><i>{i + 1}.</i> {examKeyText(q.text)}</p>
                    <div className="ex-grid-cells" style={{ '--cols': H.length }}>
                      {H.map((h, c) => (
                        <label key={c} className={sent ? ((d.cols || [])[c] ? 'ok' : 'bad') : ''}>
                          <span>{h}</span>
                          <input disabled={sent} value={(rowsV[i] && rowsV[i][c]) || ''}
                            autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
                            onChange={e => setCell(i, c, e.target.value)}/>
                        </label>
                      ))}
                    </div>
                    {sent && !d.ok && <u className="ex-grid-key">正確：{H.map((h, c) => <b key={c}>{(q.cells || [])[c]}</b>)}</u>}
                  </li>
                );
              })}
            </ol>
          );
        })()}

        {/* ── v763 📦 改錯「錯字 → 改好的字」兩格 ── */}
        {pt.kind === 'fixbox' && window.examFixPairs && window.examFixPairs(pt) && (() => {
          const boxes = Array.isArray(v) ? v : [];
          const setCell = (i, c, t) => put(key, prev => {
            const g = Array.isArray(prev) ? prev.map(r => [].concat(r || [])) : [];
            while (g.length <= i) g.push([]);
            g[i][c] = t; return g;
          });
          return (
            <>
              {readBlock(pt.passage, 'ex-read ex-read-fix')}
              {!sent && <p className="ex-hint">左邊寫文章裡<b>錯的字</b>，右邊寫<b>改好的字</b>（順序沒關係，找到就寫）。</p>}
              <ol className="ex-pairs">
                {Array.from({ length: n }, (_, i) => {
                  const d = sent ? ((pr && pr.detail[i]) || {}) : null;
                  return (
                    <li key={i} className={sent ? (d.ok ? 'ok' : 'bad') : ''}>
                      <i className="ex-fixn">{i + 1}</i>
                      {[0, 1].map(c => (
                        <React.Fragment key={c}>
                          {c === 1 && <em aria-hidden="true">→</em>}
                          <input disabled={sent} value={(boxes[i] && boxes[i][c]) || ''}
                            placeholder={sent ? '' : c ? '改好的字' : '錯的字'} aria-label={`第 ${i + 1} 組${c ? '改好的字' : '錯的字'}`}
                            autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
                            onChange={e => setCell(i, c, e.target.value)}/>
                        </React.Fragment>
                      ))}
                      {sent && (d.why || []).length > 0 && <u>{d.why[0]}</u>}
                    </li>
                  );
                })}
              </ol>
              {sent && <p className="ex-hint">正確答案：<b>{(pt.answers || []).join('　')}</b></p>}
            </>
          );
        })()}

        {pt.kind === 'fixbox' && !(window.examFixPairs && window.examFixPairs(pt)) && (() => {
          const boxes = Array.isArray(v) ? v : [];
          return (
            <>
              {readBlock(pt.passage, 'ex-read ex-read-fix')}
              <div className="ex-fixgrid">
                {Array.from({ length: n }, (_, i) => {
                  const d = sent ? ((pr && pr.detail[i]) || {}) : null;
                  return (
                    <div className={'ex-fixbox' + (sent ? (d.ok ? ' ok' : ' bad') : '')} key={i}>
                      <i className="ex-fixn">{i + 1}</i>
                      <input disabled={sent} value={boxes[i] || ''} placeholder="…"
                        onChange={e => { const t = e.target.value;
                          put(key, prev => { const g = Array.isArray(prev) ? prev.slice() : []; g[i] = t; return g; }); }}/>
                      {sent && (d.why || []).length > 0 && <u>{d.why[0]}</u>}
                    </div>
                  );
                })}
              </div>
              {!sent && <p className="ex-hint">把<b>改好的字</b>寫進格子裡（順序沒關係，找到就寫）。大小寫要寫對。</p>}
              {sent && pt.answers && (
                <p className="ex-hint">正確答案：<b>{(pt.answers || []).join('　')}</b></p>
              )}
            </>
          );
        })()}

        {/* ── v538 🔍 用文章裡的 N 個細節回答 ── */}
        {pt.kind === 'evidence' && (() => {
          const rows = Array.isArray(v) ? v : [];
          return (
            <>
              {readBlock(pt.passage, 'ex-read')}
              {pt.question && <p className="ex-qt">{examKeyText(pt.question)}</p>}
              {Array.from({ length: n }, (_, i) => {
                const d = sent ? ((pr && pr.detail[i]) || {}) : null;
                const words = String(rows[i] || '').split(/\s+/).filter(Boolean).length;
                return (
                  <div className={'ex-ev' + (sent ? (d.ok ? ' ok' : ' bad') : '')} key={i}>
                    <label>Detail {i + 1}</label>
                    <textarea rows={2} disabled={sent} value={rows[i] || ''}
                      placeholder={sent ? '' : `用文章裡的話寫完整的句子（至少 ${pt.minWords || 5} 個字）`}
                      onChange={e => { const t = e.target.value;
                        put(key, prev => { const g = Array.isArray(prev) ? prev.slice() : []; g[i] = t; return g; }); }}/>
                    {!sent && <i className="ex-af-n">{words} 個字</i>}
                    {/* ⭐ 對的時候也要講「你引用到哪一段」——孩子才知道這一題在練什麼 */}
                    {sent && d.quote && <u className="ex-ev-q">引用到：…{d.quote}…</u>}
                    {sent && (d.why || []).length > 0 && (
                      <ul className="ex-why">{d.why.map((x, k) => <li key={k}>{x}</li>)}</ul>
                    )}
                  </div>
                );
              })}
              {!sent && <p className="ex-hint">
                每一格要<b>從文章裡找一句話當證據</b>，而且每一格要用<b>文章裡不同的句子</b>——
                同一句話的前半和後半算同一個細節。
              </p>}
            </>
          );
        })()}

        {/* ── v538 ✍️ 長文寫作（老師改，程式只幫忙數段落與句數）── */}
        {pt.kind === 'essay' && (() => {
          const text = typeof v === 'string' ? v : '';
          const st = window.examEssayStats ? window.examEssayStats(text, pt) : null;
          return (
            <>
              {pt.prompt && <p className="ex-qt ex-essay-q">{pt.prompt}</p>}
              {(pt.vocab || []).length > 0 && (
                <div className="ex-affixbox">
                  {(pt.vocab || []).map((w, i) => (
                    <span key={i} className={st && st.used.indexOf(w) >= 0 ? 'used' : ''}>{w}</span>
                  ))}
                </div>
              )}
              <textarea className="ex-essay" rows={14} disabled={sent} value={text}
                placeholder={sent ? '' : `寫 ${pt.paras || 5} 段，每段至少 ${pt.sentsPerPara || 4} 句。段落之間空一行。`}
                onChange={e => put(key, e.target.value)}/>
              {st && (
                /* ⭐ 這幾項就是 rubric 裡「數得出來」的那幾項，交卷前先讓他自己看到。
                   ⚠ 這不是分數——寫得好不好是老師看的，所以不給對錯顏色。 */
                <div className="ex-essay-stat">
                  <span className={st.paras >= st.needParas ? 'hit' : ''}>{st.paras} / {st.needParas} 段</span>
                  <span className={st.shortParas === 0 && st.paras > 0 ? 'hit' : ''}>
                    每段句數 {st.sents.join('·') || '—'}（要 {st.needSents} 句）
                  </span>
                  <span>{st.words} 個字</span>
                  {(pt.vocab || []).length > 0 && (
                    <span className={st.used.length >= (pt.vocab || []).length ? 'hit' : ''}>
                      用到 {st.used.length} / {(pt.vocab || []).length} 個單字
                    </span>
                  )}
                </div>
              )}
              {examMarkBlock(pt, key, [{ q: pt.prompt || '', rubric: pt.rubric || '' }])}
            </>
          );
        })()}

        {/* ── v538 😊 開場的心情與目標（不計分）── */}
        {pt.kind === 'checkin' && (
          <ExamCheckin goals={pt.goals} value={v} disabled={sent}
            onChange={x => put(key, x)}/>
        )}

        {/* ── 申論（老師親自改）── */}
        {/* ── v571 📋 表格填寫：每一列兩格（欄名照考卷），老師改 ── */}
        {pt.kind === 'table' && (() => {
          const H = pt.headers || [];
          const rowsV = Array.isArray(v) ? v : [];
          const setCell = (i, c, t) => put(key, prev => {
            const g = Array.isArray(prev) ? prev.map(r => [].concat(r || [])) : [];
            while (g.length <= i) g.push([]);
            g[i][c] = t; return g;
          });
          return (
            <>
              <div className="ex-tbl-wrap">
                <table className="ex-tbl">
                  <thead><tr><th className="ex-tbl-n"></th>{H.map((h, c) => <th key={c}>{h}</th>)}</tr></thead>
                  <tbody>
                    {Array.from({ length: n }, (_, i) => (
                      <tr key={i}>
                        <td className="ex-tbl-n">{i + 1}.</td>
                        {H.map((h, c) => (
                          <td key={c}>
                            <textarea rows={c === 0 ? 2 : 3} disabled={sent}
                              value={(rowsV[i] && rowsV[i][c]) || ''}
                              placeholder={sent ? '' : '寫在這裡…'}
                              onChange={e => setCell(i, c, e.target.value)}/>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {examMarkBlock(pt, key, Array.from({ length: n }, (_, i) => ({ q: `第 ${i + 1} 列` })))}
            </>
          );
        })()}

        {/* ── v571 ✏️ 畫圖 ── */}
        {pt.kind === 'draw' && (
          <>
            {pt.prompt && <p className="ex-qt">{pt.prompt}</p>}
            <ExamDrawPad value={typeof v === 'string' ? v : ''} disabled={sent}
              onChange={(dataUrl) => put(key, () => dataUrl)}/>
            {sent && drawErr && <div className="ex-draw-err">⚠ {drawErr}</div>}
            {examMarkBlock(pt, key, [{ q: pt.prompt || '' }])}
          </>
        )}

        {pt.kind === 'short' && (() => {
          /* v772「先預測、再揭曉」：reveal＝揭曉的文字（What Really Happens），revealAfter＝前幾題寫完才看得到。
             揭曉之後前面的預測就鎖住——不然看完答案再回頭改預測，這題就沒有意義了。 */
          const qs = pt.questions || [];
          const hasRv = !!String(pt.reveal || '').trim();
          const after = Math.max(1, Math.min(qs.length, +pt.revealAfter || 1));
          const rvKey = key + '_rv';
          const opened = sent || !!ans[rvKey];
          const ready = qs.slice(0, after).every((_, i) => String((Array.isArray(v) ? v[i] : '') || '').trim());
          const lock = (i) => sent || (hasRv && !!ans[rvKey] && i < after);
          const box = (q, i) => (
            <div className="ex-sa" key={i}>
              <p className="ex-qt">{examKeyText(q.q)}{q.pts ? <span className="ex-sapts">（{q.pts} 分）</span> : null}</p>
              <textarea rows={q.rows || 4} disabled={lock(i)}
                value={(Array.isArray(v) ? v[i] : '') || ''}
                placeholder={sent ? '' : '寫在這裡…'}
                onChange={e => { const t = e.target.value;
                  put(key, prev => { const g = Array.isArray(prev) ? prev.slice() : []; g[i] = t; return g; }); }}/>
              {q.rubric && <div className="ex-rub">評分重點：{q.rubric}</div>}
              {sent && (q.keyPoints || q.sample) && (
                <div className="ex-sample">
                  {q.keyPoints && <p><b>參考答案重點：</b>{q.keyPoints}</p>}
                  {q.sample && <p><b>範例：</b>{q.sample}</p>}
                </div>
              )}
            </div>
          );
          return (
            <>
              {String(pt.passage || '').trim() !== String(pt.readText || '').trim() && readBlock(pt.passage, 'ex-read')}
              {qs.map((q, i) => (hasRv && i >= after && !opened) ? null : (
                <React.Fragment key={i}>
                  {hasRv && i === after && (
                    <div className="ex-reveal"><b>What Really Happens</b><p>{examKeyText(String(pt.reveal).replace(/^\s*what really happens\s*:?\s*/i, ''))}</p></div>
                  )}
                  {box(q, i)}
                </React.Fragment>
              ))}
              {hasRv && !opened && (
                <div className="ex-reveal-ask">
                  <button type="button" className="ex-pgbtn" disabled={!ready}
                    onClick={() => put(rvKey, () => true)}>看實際發生了什麼 →</button>
                  <span>{ready ? '揭曉之後，上面的預測就不能再改了。' : '先把上面的預測和解釋寫完，才能看實際發生了什麼。'}</span>
                </div>
              )}
            {examMarkBlock(pt, key, pt.questions || [])}
          </>
          );
        })()}
      </div>
    );
  };

  return (
    <div className="ex-paper" ref={topRef}>
      <div className="ex-head">
        <div>
          <span className="ex-kicker">{item.examKicker || '康橋國際學校'}</span>
          <h2>{item.title}</h2>
        </div>
        <div className="ex-score">
          {sent && res
            ? <><b className={res.pct >= 80 ? 'hi' : res.pct >= 60 ? 'mid' : 'lo'}>{res.auto}</b><span>/ {res.autoMax}</span></>
            : <><b>{T.total}</b><span>分</span></>}
        </div>
      </div>

      {/* 交卷後的成績單 */}
      {sent && res && (
        <div className="ex-result">
          <div className="ex-res-rows">
            {res.bySection.map((sc, i) => (
              <div className="ex-res-row" key={i}>
                <b>{sc.name}</b>
                <span>{sc.max ? `${sc.got} / ${sc.max}` : '—'}</span>
                {sc.manual > 0 && <i>＋{sc.manual} 分老師改</i>}
              </div>
            ))}
          </div>
          {(() => {
            const nWrong = res.parts.reduce((a, p) => a + (p.part.kind === 'quiz' ? (p.detail || []).filter(d => d && !d.ok).length : 0), 0);
            if (!nWrong) return null;
            return (
              <div className="ex-redo">
                <button type="button" onClick={() => { setRedo(r => !r); setRedoAns({}); }}>
                  {redo ? '↩ 回到完整的答案' : `🔁 只重做答錯的 ${nWrong} 題（不影響成績）`}
                </button>
              </div>
            );
          })()}
          {res.manualMax > 0 && (
            <p className="ex-res-note">
              這份卷子有 <b>{res.manualMax} 分</b>是問答題，老師會照 rubric 親自改——
              上面的 {res.auto}/{res.autoMax} 只是自動計分的部分。
            </p>
          )}
        </div>
      )}

      {resumed && !sent && (
        <div className="ex-resume">
          <span>📝 接著上次寫到的地方繼續（答案已經幫你存好了）</span>
          <button type="button" onClick={restartFresh}>從頭開始</button>
        </div>
      )}

      {/* v767 頁碼列：翻頁時點頁碼跳頁（✓＝這一頁都寫了）；交卷後整份攤開，頁碼改成跳到那一區 */}
      {visIdx.length > 1 && (
        <nav className={'ex-pagebar' + (paged ? ' paging' : '')} aria-label="頁碼">
          {visIdx.map((si, k) => {
            const done = !sent && secUnfilled(si) === 0;
            const sc = sent && res ? res.bySection[si] : null;
            const miss = !!(sc && sc.max && sc.got < sc.max);     // 交卷後：這一區有失分的頁碼標紅
            return (
              <button key={si} type="button" aria-label={`第 ${k + 1} 頁`} aria-current={paged && k === curPg ? 'page' : undefined}
                className={'ex-pg' + (paged && k === curPg ? ' on' : '') + (done ? ' done' : '') + (miss ? ' miss' : '')}
                onClick={() => {
                  if (paged) goPg(k);
                  else { const e = document.getElementById('ex-sec-' + si); if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
                }}>{k + 1}</button>
            );
          })}
          {paged && <span className="ex-pg-n">第 {curPg + 1} / {visIdx.length} 頁</span>}
        </nav>
      )}

      {/* 開場：心情與目標（學校卷子上就有這兩題）；翻頁時放在第一頁 */}
      {item.examMood && !sent && (!paged || curPg === 0) && <ExamCheckin value={mood} onChange={setMood}/>}

      {secs.map((sec, si) => (!(sec.parts || []).length || (paged && si !== visIdx[curPg]) ? null : (   /* v583：沒有任何大題的 Section 不畫標題（以前讀進來的卷子可能留著空殼） */
        <section className="ex-sec" key={si} id={'ex-sec-' + si}>
          <div className="ex-sec-h">
            {/* 名字裡已經寫了 (32%) 就不要再顯示一次 */}
            <b>{(sec.name || `Section ${si + 1}`).replace(sec.pct ? /\s*\(\s*\d+\s*%\s*\)\s*$/ : /$^/, '')}</b>
            {sec.pct ? <span>({sec.pct}%)</span> : null}
          </div>
          {(sec.parts || []).map((pt, pi) => {
            const key = si + '_' + pi;
            const pr = sent && res ? res.parts.find(x => x.key === key) : null;
            return renderPart(pt, key, pr);
          })}
        </section>
      )))}

      <div className="ex-foot">
        {!sent ? (
          <>
            {paged && (
              <button type="button" className="ex-pgbtn" disabled={curPg === 0} onClick={() => goPg(curPg - 1)}>← 上一頁</button>
            )}
            {paged && curPg < visIdx.length - 1 && (
              <button type="button" className="ex-submit" onClick={() => goPg(curPg + 1)}>下一頁 →</button>
            )}
            {(!paged || curPg === visIdx.length - 1) && (
              <button className="ex-submit" onClick={() => {
                const tot = res ? res.parts.length : (window.examScore ? window.examScore(item, ans).parts.length : 0);
                if (answered < tot) {
                  const pgs = visIdx.map((si, k) => [k + 1, secUnfilled(si)]).filter(x => x[1] > 0).map(x => `第 ${x[0]} 頁 ${x[1]} 大題`).join('、');
                  if (!confirm(`還有 ${tot - answered} 大題沒作答${paged && pgs ? '（' + pgs + '）' : ''}，確定要交卷嗎？`)) return;
                }
                submit();
              }}>交卷</button>
            )}
            <span className="ex-foot-n">交卷之後才會知道分數，中途不會告訴你對不對——跟真的考試一樣。{paged && '上面的頁碼可以隨時跳頁，答案都會留著。'}</span>
          </>
        ) : (
          <>
            {onNextTask && <button className="ex-submit" onClick={onNextTask}>下一個練習 →</button>}
            <button className="qm-btn" onClick={onBackToTasks || onBack}>回清單</button>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Growth data (shared by the full report + the inline learning-page card) ── */
function computeGrowthData(weeks, weekOrder, qmProg, categories) {
  const perWeek = [];
  let totalDone = 0, gSum = 0, gN = 0;
  (weekOrder || []).forEach(wid => {
    const w = weeks[wid];
    if (!w) return;
    let total = 0, done = 0, sSum = 0, sN = 0;
    (categories || []).forEach(c => {
      ((w.items && w.items[c.id]) || []).forEach(it => {
        total++;
        const p = (qmProg || {})[`${wid}_${it.id}`];
        if (p && p.done) {
          done++; totalDone++;
          // v270: 沒有分數的完成（單字卡、待批改的上傳作業）不列入平均——否則被當 0 分拉低
          if (p.score != null && p.total) {
            const pct = Math.min(100, Math.round(p.score / p.total * 100));
            sSum += pct; sN++; gSum += pct; gN++;
          }
        }
      });
    });
    if (total === 0) return;
    perWeek.push({
      wid, label: w.label || wid, dateRange: w.dateRange || '',
      theme: w.themeZh || w.theme || '',
      total, done, pct: Math.round(done / total * 100), avg: sN ? Math.round(sSum / sN) : null,
    });
  });
  // v271: 最後一週還沒全做完＝進行中（曲線與列表都特別標示，不讓它看起來像退步）
  perWeek.forEach((p, i) => { p.inProgress = (i === perWeek.length - 1 && p.done < p.total); });
  const scoredWeeks = perWeek.filter(p => p.avg != null);
  const lastScored = scoredWeeks[scoredWeeks.length - 1] || null;
  const prevScored = scoredWeeks[scoredWeeks.length - 2] || null;
  return {
    perWeek, totalDone, scoredWeeks,
    thisWeekAvg: lastScored ? lastScored.avg : null,
    delta: (lastScored && prevScored) ? lastScored.avg - prevScored.avg : null,
    avgScore: gN ? Math.round(gSum / gN) : null,
  };
}

/* ── Growth Report (parent-facing, cross-week progress) ──── */
function GrowthReport({ weeks, weekOrder, qmProg, categories, studentName, onClose }) {
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const data = React.useMemo(() => computeGrowthData(weeks, weekOrder, qmProg, categories), [weeks, weekOrder, qmProg, categories]);

  const pw = data.perWeek;
  const hasData = data.totalDone > 0;
  // v298: 數字 count-up（跟 WeekHero 一致的質感）
  const cuWeek = useCountUp(data.thisWeekAvg || 0, 900, 400);
  const cuAvg  = useCountUp(data.avgScore   || 0, 900, 520);
  const cuDone = useCountUp(data.totalDone  || 0, 900, 640);

  // ── SVG line chart geometry ──
  // v271: 主軸改「每週平均分數」（家長最在意的成果）；只畫有分數的週
  const cw = data.scoredWeeks;
  const W = 640, H = 200, padL = 14, padR = 14, padT = 26, padB = 30;
  const innerW = W - padL - padR, innerH = H - padT - padB, baseline = padT + innerH;
  const n = cw.length;
  const xAt = (i) => n > 1 ? padL + i * innerW / (n - 1) : padL + innerW / 2;
  const yAt = (v) => padT + (1 - v / 100) * innerH;
  // 進行中的那一點用虛線接入：實線只畫到倒數第二點
  const lastInProg = n > 1 && cw[n - 1].inProgress;
  const solidPts = (lastInProg ? cw.slice(0, n - 1) : cw).map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.avg).toFixed(1)}`).join(' ');
  const labelStep = n <= 7 ? 1 : Math.ceil(n / 6);
  const shortLabel = (l) => (l || '').replace(/Week\s*/i, 'W');

  return (
    <div className="growth-overlay" onClick={onClose}>
      <div className="growth-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="學習成長">
        <header className="growth-head">
          <div>
            <div className="growth-kicker">📈 學習成長</div>
            <h2 className="growth-title">{studentName ? `${studentName} 的進步軌跡` : '這學期的進步軌跡'}</h2>
          </div>
          <button className="growth-x" onClick={onClose} aria-label="關閉">×</button>
        </header>

        <div className="growth-body">
          {!hasData ? (
            <div className="growth-empty">
              <div className="growth-empty-ico">🌱</div>
              <p className="growth-empty-title">還沒有學習紀錄</p>
              <p className="growth-empty-sub">完成練習後，這裡會畫出每週的成長軌跡，看得到一整學期的進步。</p>
            </div>
          ) : (
            <>
              <div className="growth-stats growth-stats-3">
                <div className="growth-stat">
                  <div className="growth-stat-num">{data.thisWeekAvg != null ? cuWeek : '—'}<em>分</em></div>
                  <div className="growth-stat-label">本週平均</div>
                  {data.delta != null && data.delta !== 0 && (
                    <div className={`growth-stat-delta${data.delta > 0 ? ' up' : ' down'}`}>
                      {data.delta > 0 ? '▲' : '▼'} 較上週 {data.delta > 0 ? '+' : ''}{data.delta} 分
                    </div>
                  )}
                  {data.delta === 0 && <div className="growth-stat-delta">與上週持平</div>}
                </div>
                <div className="growth-stat">
                  <div className="growth-stat-num">{data.avgScore != null ? cuAvg : '—'}<em>分</em></div>
                  <div className="growth-stat-label">整體平均</div>
                </div>
                <div className="growth-stat">
                  <div className="growth-stat-num">{cuDone}<em>項</em></div>
                  <div className="growth-stat-label">完成練習</div>
                </div>
              </div>

              {n > 0 && (
                <div className="growth-chart-wrap">
                  <div className="growth-chart-title">每週平均分數</div>
                  <svg className="growth-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="每週平均分數折線圖">
                    {[0, 25, 50, 75, 100].map(g => (
                      <g key={g}>
                        <line x1={padL} y1={yAt(g)} x2={W - padR} y2={yAt(g)} className="growth-grid"/>
                        <text x={padL - 2} y={yAt(g) - 2} className="growth-axis-y">{g}</text>
                      </g>
                    ))}
                    {n > 1 && <polyline points={solidPts} className="growth-line"/>}
                    {lastInProg && (
                      <line
                        x1={xAt(n - 2)} y1={yAt(cw[n - 2].avg)}
                        x2={xAt(n - 1)} y2={yAt(cw[n - 1].avg)}
                        className="growth-line growth-line-dash"
                      />
                    )}
                    {cw.map((p, i) => (
                      <g key={p.wid}>
                        <circle cx={xAt(i)} cy={yAt(p.avg)} r="4.5" className={`growth-dot${p.inProgress ? ' live' : ''}`}/>
                        {/* 邊緣的分數標籤往內靠，避免壓到座標軸／被裁掉 */}
                        <text
                          x={xAt(i) + (i === 0 ? 14 : i === n - 1 ? -14 : 0)}
                          y={yAt(p.avg) - 9}
                          className="growth-dot-num"
                        >{p.avg}</text>
                        {(i % labelStep === 0 || i === n - 1) && (
                          <text
                            x={xAt(i)}
                            y={H - 10}
                            className="growth-axis-x"
                            style={i === n - 1 ? { textAnchor: 'end' } : i === 0 ? { textAnchor: 'start' } : undefined}
                          >{shortLabel(p.label)}{p.inProgress ? '·進行中' : ''}</text>
                        )}
                      </g>
                    ))}
                  </svg>
                </div>
              )}

              <div className="growth-weeks">
                {pw.slice().reverse().map(p => (
                  <div className={`growth-wrow${p.inProgress ? ' inprog' : ''}`} key={p.wid}>
                    <div className="growth-wrow-head">
                      <span className="growth-wrow-label">{p.label}</span>
                      {p.dateRange && <span className="growth-wrow-date">{p.dateRange}</span>}
                      {p.inProgress && <span className="growth-wrow-live">進行中</span>}
                      <span className="growth-wrow-score">
                        {p.avg != null ? <>平均 <b>{p.avg}</b> 分</> : '尚無分數'}
                      </span>
                    </div>
                    <div className="growth-wrow-bar">
                      <div className="growth-wrow-fill" style={{ width: p.pct + '%' }}/>
                    </div>
                    <div className="growth-wrow-meta">
                      <span className="growth-wrow-pct">完成 {p.done}/{p.total}（{p.pct}%）{p.inProgress ? ' · 這週還在進行' : ''}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <footer className="growth-foot">
          <span className="growth-foot-hint">家長可截圖保存 · 紀錄存在這台裝置與帳號</span>
          <button className="growth-done" onClick={onClose}>關閉</button>
        </footer>
      </div>
    </div>
  );
}

/* v301: 學習頁「學習成長」改成內嵌卡片（像 Alan 貼的圖4）——直接看到每週平均折線，
   點卡片才展開完整報告；不再是一顆大 button。 */
function GrowthInlineCard({ weeks, weekOrder, qmProg, categories, isSummer, onOpen }) {
  const data = React.useMemo(() => computeGrowthData(weeks, weekOrder, qmProg, categories), [weeks, weekOrder, qmProg, categories]);
  const cw = data.scoredWeeks;
  const n = cw.length;
  const cuWeek = useCountUp(data.thisWeekAvg || 0, 900, 250);

  // ⚠ v349 修白畫面：舊版用 totalDone > 0 就往下畫圖，但折線畫的是「有分數的週」(scoredWeeks)。
  //   單字卡與拍照上傳作業「沒有分數」（見 computeGrowthData 的 v270 註解），
  //   所以只做過這兩種的學生 → totalDone > 0 但 scoredWeeks 是空的 → cw[n-1] 是 undefined
  //   → 讀 .avg 直接 crash，整個課程頁變白畫面（Alan 回報 Eric、Tayler 打不開）。
  //   改成以「有沒有分數」決定要不要畫圖。
  if (n === 0) {
    return (
      <button className="growth-inline growth-inline-empty" onClick={onOpen}>
        <span className="gi-empty-ico">🌱</span>
        <span className="gi-empty-text">
          <b>學習成長</b>
          <span>{data.totalDone > 0
            ? '做完有計分的練習（測驗、填空、閱讀…），這裡就會畫出進步軌跡'
            : (isSummer ? '完成練習後，這裡會畫出這個暑假的成長軌跡' : '完成練習後，這裡會畫出每週的進步軌跡')}</span>
        </span>
        <span className="gi-chev">›</span>
      </button>
    );
  }

  const W = 520, H = 150, padL = 8, padR = 8, padT = 16, padB = 14;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const vals = cw.map(p => p.avg);
  const minV = Math.max(0, Math.min.apply(null, vals) - 8);
  const maxV = Math.min(100, Math.max.apply(null, vals) + 6);
  const span = Math.max(1, maxV - minV);
  const xAt = (i) => n > 1 ? padL + i * innerW / (n - 1) : padL + innerW / 2;
  const yAt = (v) => padT + (1 - (v - minV) / span) * innerH;
  const linePts = cw.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.avg).toFixed(1)}`).join(' ');
  const areaPts = `${padL},${(padT + innerH).toFixed(1)} ${linePts} ${xAt(n - 1).toFixed(1)},${(padT + innerH).toFixed(1)}`;
  const lastX = xAt(n - 1), lastY = yAt(cw[n - 1].avg);

  return (
    <button className="growth-inline" onClick={onOpen}>
      <div className="gi-head">
        <span className="gi-kicker">學習成長 · 每週平均</span>
        <span className="gi-more">看完整報告 →</span>
      </div>
      <div className="gi-chart-wrap">
        {n > 1 ? (
          <svg className="gi-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="giFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(122,168,126,.36)"/>
                <stop offset="100%" stopColor="rgba(122,168,126,0)"/>
              </linearGradient>
            </defs>
            <line x1={padL} y1={lastY.toFixed(1)} x2={W - padR} y2={lastY.toFixed(1)} className="gi-baseline"/>
            <polygon points={areaPts} fill="url(#giFill)"/>
            <polyline points={linePts} className="gi-line"/>
            <circle cx={lastX.toFixed(1)} cy={lastY.toFixed(1)} r="5.5" className="gi-dot"/>
          </svg>
        ) : (
          <div className="gi-single">已經開始累積紀錄——再多做幾週，這裡就會畫出成長曲線 🌱</div>
        )}
      </div>
      <div className="gi-foot">
        <div className="gi-big">{data.thisWeekAvg != null ? cuWeek : '—'}<em> 分</em></div>
        <div className="gi-foot-r">
          {data.delta != null && data.delta !== 0 ? (
            <span className={'gi-delta' + (data.delta > 0 ? ' up' : ' down')}>
              {data.delta > 0 ? '▲' : '▼'} 較上週 {data.delta > 0 ? '+' : ''}{data.delta}
            </span>
          ) : data.delta === 0 ? (
            <span className="gi-delta flat">與上週持平</span>
          ) : (
            <span className="gi-delta muted">本週平均</span>
          )}
        </div>
      </div>
    </button>
  );
}

/* v302: 本週摘要——四個數字磚（完成率／本週平均／連續練習／待完成），像 Alan 貼的圖1。
   放在成長曲線右邊（左曲線右摘要）。 */
function WeekSummaryTiles({ done, total, avg, streak }) {
  const pct = total > 0 ? Math.min(100, Math.round(done / total * 100)) : 0;
  const pending = Math.max(0, (total || 0) - (done || 0));
  const cuPct     = useCountUp(pct, 900, 200);
  const cuAvg     = useCountUp(avg || 0, 900, 320);
  const cuStreak  = useCountUp(streak || 0, 900, 440);
  const cuPending = useCountUp(pending, 900, 560);
  return (
    <div className="wk-summary">
      <div className="wk-sum-title">本週摘要</div>
      <div className="wk-sum-grid">
        <div className="wk-tile"><b className="accent">{cuPct}<em>%</em></b><i>完成率</i></div>
        <div className="wk-tile"><b>{avg != null ? cuAvg : '—'}{avg != null ? <em> 分</em> : null}</b><i>本週平均</i></div>
        <div className="wk-tile"><b>{cuStreak}<em> 天</em></b><i>連續練習</i></div>
        <div className="wk-tile"><b>{cuPending}<em> 份</em></b><i>待完成</i></div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   UPLOAD HOMEWORK — v263「上傳作業」題型
   紙本作業拍照上傳：學生拍照/選圖 → 縮圖預覽 → 送出（自動縮小後傳
   Firebase Storage）→ 老師在後台學生詳情看照片、打分數。
══════════════════════════════════════════════════════ */
// v340: 依 Alan 決定拿掉自動掃描（OpenCV 邊界偵測、手動框四角）——手機上又慢又常出問題。
// 改成單純拍照/選圖上傳：縮圖後直接送出，穩定就好。
function UploadHomeworkPlayer({ item, progressKey, onBack }) {
  const [pending,   setPending]   = useQM([]);   // [{ uid, file, url, outBlob }] 待送出
  const [busy,      setBusy]      = useQM(false);
  const [upMsg,     setUpMsg]     = useQM('');   // v266: 上傳進度「2/3」
  const [prep,      setPrep]      = useQM(0);    // v739: 還在縮圖的張數（iPad 大照片要好幾秒，畫面不能沒反應）
  const [err,       setErr]       = useQM('');
  const [cloudProg, setCloudProg] = useQM(null); // 雲端這一筆（已交照片/分數）
  const u = window._currentUser;
  const seqRef = React.useRef(0);

  // 已交過的照片與批改結果：聽自己的雲端 progress（老師打完分數會即時看到）
  useQME(() => {
    if (!u || !window.subscribeMyProgress) return;
    return window.subscribeMyProgress(u.uid, items => setCloudProg(items[progressKey] || null));
  }, []);

  const submitted = (cloudProg && cloudProg.files) || [];
  const score     = cloudProg && cloudProg.score != null ? cloudProg.score : null;

  // 照片縮小到最長邊 1600px 的 JPEG——平板原圖動輒 5-10MB，上傳太慢
  const shrink = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const MAX = 1600;
      const k = Math.min(1, MAX / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.width * k));
      cv.height = Math.max(1, Math.round(img.height * k));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      cv.toBlob(b => b ? resolve(b) : reject(new Error('無法處理這張圖片')), 'image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); reject(new Error('圖片讀取失敗')); };
    img.src = URL.createObjectURL(file);
  });

  // v340: 單純上傳——選好圖就縮圖收下，沒有掃描、不會卡（Alan 決定拿掉掃描功能）
  const pickFiles = async (e) => {
    const all = Array.from(e.target.files || []);
    const files = all.filter(f => /^image\//.test(f.type));
    e.target.value = ''; // 同一張可以再選
    // v739: 選到 PDF 之類的檔案以前是「按了沒反應」，現在講清楚
    setErr(all.length > files.length ? '只能交照片喔！PDF 或其他檔案請改用「拍照」。' : '');
    if (!files.length) return;
    setPrep(n => n + files.length);
    for (const f of files) {
      let b; try { b = await shrink(f); } catch (_) { b = f; }
      const one = { uid: ++seqRef.current, file: f, outBlob: b, url: URL.createObjectURL(b) };
      setPending(prev => [...prev, one]);   // 一張好了就先出現一張
      setPrep(n => n - 1);
    }
  };
  const removePending = (i) => setPending(prev => { try { URL.revokeObjectURL(prev[i].url); } catch (e) {} return prev.filter((_, j) => j !== i); });

  const submit = async () => {
    if (!u) { setErr('要先登入才能交作業喔！'); return; }
    if (!pending.length || busy || prep > 0) return;
    setBusy(true); setErr('');
    try {
      const urls = [];
      for (let i = 0; i < pending.length; i++) {
        setUpMsg(`${i + 1}/${pending.length}`); // v266: 讓學生知道傳到第幾張
        const blob = pending[i].outBlob || await shrink(pending[i].file);
        urls.push(await window.uploadSubmissionPhoto(u.uid, progressKey, blob, i));
      }
      const all = [...submitted, ...urls];
      saveQuizModeCompletion(progressKey, item, {
        doneCount: 1, score: null, total: 1,
        extra: { files: all, graded: false, submittedAt: Date.now() },
      });
      pending.forEach(p => { try { URL.revokeObjectURL(p.url); } catch (e) {} });
      setPending([]);
      if (window.playSound) window.playSound('complete');
    } catch (e) {
      const denied = e && (e.code === 'storage/unauthorized' || /permission|unauthorized/i.test(String(e && e.message)));
      setErr(denied
        ? '上傳被擋下來了——請告訴老師「上傳權限還沒開」。'
        : '上傳失敗，請檢查網路再試一次。' + (e && e.message ? `（${e.message}）` : ''));
    }
    setBusy(false);
    setUpMsg('');
  };

  // v266: 未批改前可以刪掉自己傳錯的照片；全部刪光＝視同還沒繳交
  const removeSubmitted = (url) => {
    if (!u || busy || score != null) return;
    if (!window.confirm('刪掉這張照片？（刪掉後老師就看不到它了）')) return;
    const rest = submitted.filter(x => x !== url);
    if (rest.length) {
      saveQuizModeCompletion(progressKey, item, {
        doneCount: 1, score: null, total: 1,
        extra: { files: rest, graded: false, submittedAt: (cloudProg && cloudProg.submittedAt) || Date.now() },
      });
    } else {
      window.saveProgressItem(u.uid, u.displayName || '', u.email || '', progressKey, null);
      try {
        const m = loadQMProg();
        if (m[progressKey] !== undefined) { delete m[progressKey]; saveQMProg(m); }
        if (window._bumpQmProgress) window._bumpQmProgress();
      } catch (e) {}
    }
  };

  const canSubmit = !busy && prep === 0 && pending.length > 0;

  return (
    <div className="qm-intro uh">
      <div className="qm-intro-icon">📎</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">拍照上傳作業</div>
      {item.instruction && (
        <div className="uh-instruction">📋 {item.instruction}</div>
      )}

      {submitted.length > 0 && (
        <div className="uh-block">
          <div className="uh-block-title">
            {score != null
              ? <span className="uh-graded">✓ 老師改好了：{score} 分</span>
              : <span className="uh-waiting">已交 {submitted.length} 張 · 等老師批改 ⏳</span>}
          </div>
          {/* v266: 老師評語 */}
          {score != null && cloudProg && cloudProg.comment ? (
            <div className="uh-comment">💬 老師說：{cloudProg.comment}</div>
          ) : null}
          <div className="uh-grid">
            {submitted.map((url, i) => (
              <span key={i} className="uh-thumb">
                <a href={url} target="_blank" rel="noreferrer" title="點開看大圖">
                  <img src={url} alt={`已交作業 ${i + 1}`}/>
                </a>
                {/* v266: 未批改前可刪掉傳錯的照片 */}
                {score == null && (
                  <button className="uh-thumb-del" onClick={() => removeSubmitted(url)} aria-label="刪掉這張">✕</button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {pending.length > 0 && (
        <div className="uh-block">
          <div className="uh-block-title">準備送出（{pending.length} 張）</div>
          <div className="uh-grid">
            {pending.map((p, i) => (
              <span key={p.uid != null ? p.uid : i} className="uh-thumb uh-thumb-pending">
                <img src={p.url} alt={`預覽 ${i + 1}`}/>
                <button className="uh-thumb-del" onClick={() => removePending(i)} disabled={busy} aria-label="移除這張">✕</button>
              </span>
            ))}
          </div>
        </div>
      )}

      {prep > 0 && <div className="uh-status" role="status">⏳ 照片處理中，還有 {prep} 張…</div>}
      {busy && <div className="uh-status" role="status">⬆️ 上傳中，先不要離開這一頁</div>}
      {err && <div className="uh-err">⚠ {err}</div>}

      <div className="uh-btns">
        <label className={`qm-btn secondary uh-pick${busy ? ' disabled' : ''}`}>
          📷 拍照或選照片
          <input type="file" accept="image/*" multiple onChange={pickFiles} disabled={busy} style={{ display: 'none' }}/>
        </label>
        <button className="qm-btn primary" onClick={submit} disabled={!canSubmit}>
          {busy ? `上傳中 ${upMsg}…` : submitted.length > 0 ? '補交這幾張 →' : '送出作業 →'}
        </button>
      </div>
      <div className="uh-hint">📷 可以一次選多張。拍的時候把紙放平、四個角都入鏡、光線足夠，老師才看得清楚。</div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   v365: 配對連線（Definition Match）／v375 改成「交卷才對答案」
   左邊單字、右邊解釋（打亂），小朋友點一邊再點另一邊就會連起來。
   · 點左再點右、點右再點左都可以（小朋友不用記順序）
   · 連線只是「我的答案」，不判對錯——再點一次任一端就拆掉重連
   · 全部連完才能按「交卷」，這時才一次公布：對的綠色、錯的紅色
   · 分數＝交卷時連對的題數（一次定生死，不能一個一個試出來）
   線是 SVG 疊在上面畫的，位置用 getBoundingClientRect 量，
   換方向／捲動／視窗變大都會重算。
   ══════════════════════════════════════════════════════════════ */
/* v375: 交卷前的線只是「我的答案」，顏色不能有暗示——所以拿掉綠色與紅色，
   改成藍／紫／靛的中性色盤（綠＝對、紅＝錯留給交卷後用）。 */
const DM_HUES = ['#2E4F7E', '#7A4FA8', '#1F7A8C', '#4C5BA8', '#5E6B7A', '#8A4F7A'];

/* ══════════════════════════════════════════════════════════════
   v383：教學卡（lesson）——每個單元開頭的「先教，再練」
   Alan：「每一個文法前面都要有完成教學以及指引，可以先用文字，再用簡單題目當作範例」。
   刻意做成通用型別（不只文法），任何單元都能掛一張。

   一張教學卡分四步，學生一步一步走完才算讀完：
     ① 這是什麼／什麼時候用   ② 長什麼樣子（形式表＋提示詞）
     ③ 看老師示範（有答案、有解說的範例題）  ④ 小試身手（即時回饋，答完才算完成）
   ══════════════════════════════════════════════════════════════ */
/* v428：教學卡有 steps（✏️ 出文法做的）→ 一步一步的互動教學；沒有 → 原本的教學卡（五大時態） */
/* v787: 教學換到下一步時回到開頭。只捲 window 沒有用——寬螢幕上真正在捲的是 .qm-quiz-area，
   上一步捲到底按「下一步」，新的一頁會直接停在下面（看不到第一題） */
function lessonToTop() {
  try {
    document.querySelectorAll('.qm-quiz-area').forEach(a => { a.scrollTop = 0; });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) {}
}

function LessonPlayer(props) {
  const it = props.item;
  if (!(it && Array.isArray(it.steps) && it.steps.length)) return <LessonPlayerClassic {...props}/>;
  // v440：閱讀的背景知識用「簡報式」（brief），✏️ 出文法維持一頁一個重點
  return it.brief ? <BriefLesson {...props}/> : <StepLesson {...props}/>;
}

/* ══════════════════════════════════════════════════════
   v428：互動教學（Alan：「越簡單越好…一定要是互動式的學習」）
   一次只講一件事（learn），緊接著馬上動手：👆 選一選／🧩 排句子／🔍 找錯字。
   答錯可以再試、會告訴他為什麼；每一步都答對才能往下。學完才解鎖後面的練習。
══════════════════════════════════════════════════════ */
function gnlShuffle(n, seed) {
  const idx = Array.from({ length: n }, (_, i) => i);
  let x = seed * 9301 + 49297;
  for (let i = n - 1; i > 0; i--) { x = (x * 9301 + 49297) % 233280; const j = Math.floor(x / 233280 * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  if (n > 2 && idx.every((v, i) => v === i)) idx.push(idx.shift());   // 不要剛好就是正確順序
  return idx;
}
function GnlMark({ text, hl }) {
  // 把要強調的字（There is / are…）標出來
  const words = (hl || []).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!words.length) return <>{text}</>;
  const re = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  return <>{String(text).split(re).map((part, i) => (i % 2 ? <mark key={i} className="gnl-hl">{part}</mark> : <React.Fragment key={i}>{part}</React.Fragment>))}</>;
}
/* ══════════════════════════════════════════════════════
   v440：簡報式（Alan：「分段閱讀的互動式不需要像 grammar 一樣一頁一個重點…
   像是簡報一樣的直接呈現 summary 重點出來 當然要包含圖片」）
   ──────────────────────────────────────────────────────
   資料結構跟互動教學一模一樣（steps: learn／pick），只是**畫法**不同：
   重點一次全部攤在同一頁（圖＋一句話＋例句），最後附一小段「快速確認」，
   就在同一頁作答、不用翻頁。閱讀的背景知識用這個；✏️ 出文法維持一頁一個重點。
══════════════════════════════════════════════════════ */
function BriefLesson({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const steps = useQMM(() => (item.steps || []).map(st => (window.gnValidStep ? window.gnValidStep(st) : st)).filter(Boolean), [item.id]);
  const learns = useQMM(() => steps.filter(s => s.kind === 'learn'), [steps]);
  const picks  = useQMM(() => steps.filter(s => s.kind === 'pick'), [steps]);
  const [ans, setAns] = useQM({});        // 第 i 題 → { ok, wrong: [] }
  const [done, setDone] = useQM(false);
  const nOk = picks.filter((_, i) => ans[i] && ans[i].ok).length;
  const allOk = nOk >= picks.length;
  const say = (t) => { try { (window.speakTTS || window.speakText)(t, { lang: 'en-US', rate: 0.85 }); } catch (e) {} };
  const sound = (ok) => { if (window.playSound) window.playSound(ok ? 'correct' : 'wrong'); };

  useQME(() => {
    if (!done) return;
    // 看完就算完成（跟互動教學一樣不看分數——不然答錯的孩子會被鎖在外面）
    saveQuizModeCompletion(progressKey, item, { doneCount: Math.max(1, picks.length), score: null, total: Math.max(1, picks.length) });
    fireCelebration(null);
  }, [done]);

  if (done) {
    return (
      <div className="ls-wrap">
        <div className="ls-card ls-enter ls-done">
          <div className="ls-done-ico">🎉</div>
          <h2 className="ls-title">準備好了！</h2>
          {picks.length > 0 && <div className="ls-done-score">小問題答對 {nOk} / {picks.length}</div>}
          <p className="ls-lead">{item.outro || '接下來開始讀這篇文章吧！'}</p>
          <div className="gnl-unlocked">🔓 後面的練習已經解鎖了</div>
          <div className="qm-result-btns">
            <button className="qm-btn secondary" onClick={() => { setAns({}); setDone(false); }}>再看一次</button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask} backLabel="開始讀 →"/>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ls-wrap">
      <div className="ls-head">
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={onBack}><window.Icon name="close" size={16}/></button>
        <span className="ls-step-n">讀之前先知道</span>
      </div>

      <div className="ls-card ls-enter gnb-card">
        {item.lead && <div className="gnb-lead">{item.lead}</div>}

        <div className="gnb-points">
          {learns.map((st, i) => (
            <div className="gnb-point" key={i}>
              {st.img && <img className="gnb-img" src={st.img} alt="" loading="lazy" decoding="async"/>}
              <div className="gnb-body">
                <div className="gnb-say"><span className="gnb-n">{i + 1}</span>{st.say}</div>
                {(st.examples || []).map((e, k) => (
                  <button key={k} type="button" className="gnb-ex" onClick={() => say(e.en)} title="點一下聽發音">
                    <span className="gnb-ex-en"><GnlMark text={e.en} hl={e.hl}/></span>
                    {e.zh && <span className="gnb-ex-zh">{e.zh}</span>}
                    <span className="gnb-ex-say">🔊</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {picks.length > 0 && (
          <div className="gnb-check">
            <div className="gnb-check-head">✅ 快速確認 <em>{nOk} / {picks.length}</em></div>
            {picks.map((p, i) => {
              const a = ans[i] || {};
              return (
                <div key={i} className={'gnb-q' + (a.ok ? ' ok' : '')}>
                  <div className="gnb-q-t">{p.q}</div>
                  <div className="gnb-opts">
                    {p.options.map((o, k) => {
                      const wrong = (a.wrong || []).indexOf(k) >= 0;
                      const cls = 'gnb-opt' + (a.ok && k === p.answer ? ' ok' : '') + (wrong ? ' no' : '');
                      return (
                        <button key={k} type="button" className={cls} disabled={a.ok || wrong}
                          onClick={() => {
                            const ok = k === p.answer;
                            sound(ok);
                            setAns(s0 => ({ ...s0, [i]: ok ? { ...(s0[i] || {}), ok: true } : { ...(s0[i] || {}), wrong: ((s0[i] || {}).wrong || []).concat(k) } }));
                          }}>{o}</button>
                      );
                    })}
                  </div>
                  {a.ok && p.why && <div className="gnb-why">{p.why}</div>}
                </div>
              );
            })}
          </div>
        )}

        <button className="gnb-go" disabled={!allOk} onClick={() => setDone(true)}>
          {allOk ? '我看完了，開始讀 →' : `還有 ${picks.length - nOk} 個小問題`}
        </button>
      </div>
    </div>
  );
}

function StepLesson({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const steps = useQMM(() => (item.steps || []).map(st => (window.gnValidStep ? window.gnValidStep(st) : st)).filter(Boolean), [item.id]);
  // v471：講解型步驟（learn／時間軸／三種句型／比較級）不算「動手做的題數」
  const isTeach = (st) => (window.gnIsTeachStep ? window.gnIsTeachStep(st) : (st && st.kind === 'learn'));
  const acts = steps.filter(st => !isTeach(st)).length;
  const [si, setSi] = useQM(0);
  const [st, setSt] = useQM({});             // 這一步的作答狀態
  const [firstOk, setFirstOk] = useQM({});   // 第幾步第一次就答對
  const done = si >= steps.length;
  const cur = steps[Math.min(si, steps.length - 1)];
  const sound = (ok) => { if (window.playSound) window.playSound(ok ? 'correct' : 'wrong'); };
  const say = (t) => { try { (window.speakTTS || window.speakText)(t, { lang: 'en-US', rate: 0.85 }); } catch (e) {} };
  const markFirst = (ok) => setFirstOk(f => (si in f ? f : { ...f, [si]: ok }));
  const next = () => { setSi(i => i + 1); setSt({}); lessonToTop(); };
  const solved = !cur || isTeach(cur) || !!st.ok;

  useQME(() => {
    if (!done) return;
    // 學完就算完成（不看分數）——不然答錯幾題的孩子會被鎖在練習外面
    saveQuizModeCompletion(progressKey, item, { doneCount: Math.max(1, acts), score: null, total: Math.max(1, acts) });
    fireCelebration(null);
  }, [done]);

  const tiles = useQMM(() => (cur && cur.kind === 'order' ? gnlShuffle(cur.words.length, si + 7) : []), [si, item.id]);

  if (done) {
    const n1 = Object.values(firstOk).filter(Boolean).length;
    return (
      <div className="ls-wrap">
        <div className="ls-card ls-enter ls-done">
          <div className="ls-done-ico">🎉</div>
          <h2 className="ls-title">學會了！</h2>
          {acts > 0 && <div className="ls-done-score">一次就答對 {n1} / {acts} 題</div>}
          <p className="ls-lead">{item.outro || '接下來開始練習，把它練熟！'}</p>
          <div className="gnl-unlocked">🔓 後面的練習已經解鎖了</div>
          <div className="qm-result-btns">
            <button className="qm-btn secondary" onClick={() => { setSi(0); setSt({}); setFirstOk({}); }}>再學一次</button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask} backLabel="回單元列表"/>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ls-wrap">
      <div className="ls-head">
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={onBack}><window.Icon name="close" size={16}/></button>
        <div className="ls-steps">
          {steps.map((_, i) => <span key={i} className={'ls-dot' + (i === si ? ' on' : '') + (i < si ? ' done' : '')}/>)}
        </div>
        <span className="ls-step-n">{si + 1} / {steps.length}</span>
      </div>

      <div key={si} className="ls-card ls-enter gnl-card">
        {si === 0 && item.lead && <div className="gnl-lead">{item.lead}</div>}

        {cur.kind === 'learn' && (
          <>
            <div className="ls-kicker">📖 學一個重點</div>
            <div className="gnl-say">{cur.say}</div>
            {/* v436：閱讀的「先備知識」很吃圖（講南極就該看到南極）——老師在校稿頁放的圖片 */}
            {cur.img && <img className="gnl-img" src={cur.img} alt="" loading="lazy"/>}
            <div className="gnl-exs">
              {cur.examples.map((e, i) => (
                <button key={i} type="button" className="gnl-ex" onClick={() => say(e.en)} title="點一下聽發音">
                  <span className="gnl-ex-en"><GnlMark text={e.en} hl={e.hl}/></span>
                  {e.zh && <span className="gnl-ex-zh">{e.zh}</span>}
                  <span className="gnl-ex-say">🔊</span>
                </button>
              ))}
            </div>
          </>
        )}

        {cur.kind === 'pick' && (
          <>
            <div className="ls-kicker">👆 選一選</div>
            <div className="gnl-q">
              {cur.q.split('________').map((part, i, arr) => (
                <React.Fragment key={i}>{part}{i < arr.length - 1 && (
                  <span className={'gnl-blank' + (st.ok ? ' ok' : '')}>{st.ok ? cur.options[cur.answer] : '？'}</span>
                )}</React.Fragment>
              ))}
            </div>
            <div className="gnl-opts">
              {cur.options.map((o, k) => {
                const wrong = (st.wrong || []).indexOf(k) >= 0;
                const cls = 'gnl-opt' + (st.ok && k === cur.answer ? ' ok' : '') + (wrong ? ' no' : '');
                return (
                  <button key={k} className={cls} disabled={st.ok || wrong} onClick={() => {
                    const ok = k === cur.answer;
                    sound(ok); markFirst(ok);
                    setSt(s0 => ok ? { ...s0, ok: true } : { ...s0, wrong: (s0.wrong || []).concat(k) });
                  }}>{o}</button>
                );
              })}
            </div>
            {(st.ok || (st.wrong || []).length > 0) && cur.why && (
              <div className={'gnl-why' + (st.ok ? ' ok' : '')}>{st.ok ? '✓ ' : '再想想看：'}{cur.why}</div>
            )}
          </>
        )}

        {cur.kind === 'order' && (() => {
          const picked = st.picked || [];
          const built = picked.map(i => cur.words[tiles[i]]);
          const full = picked.length === cur.words.length;
          const check = () => {
            const ok = (window.gnNorm ? window.gnNorm(built.join(' ')) === window.gnNorm(cur.words.join(' ')) : built.join(' ') === cur.words.join(' '));
            sound(ok); markFirst(ok);
            setSt(s0 => ok ? { ...s0, ok: true } : { ...s0, bad: true, tries: (s0.tries || 0) + 1 });
          };
          return (
            <>
              <div className="ls-kicker">🧩 排句子</div>
              <div className="gnl-zh">{cur.zh}</div>
              <div className={'gnl-line' + (st.ok ? ' ok' : st.bad ? ' no' : '')}>
                {built.length ? built.map((w, i) => (
                  /* v470：key 用固定的池子編號，不是陣列位置。
                     用位置的話，拿掉中間一個字會讓後面的字全部重新掛載＝
                     「積木落位」那段動畫整排莫名其妙重播一次。 */
                  <button key={picked[i]} className="gnl-tile in" disabled={st.ok}
                    onClick={() => setSt(s0 => ({ ...s0, bad: false, picked: picked.filter((_, j) => j !== i) }))}>{w}</button>
                )) : <span className="gnl-line-ph">點下面的字，排成英文句子</span>}
              </div>
              {!st.ok && (
                <div className="gnl-pool">
                  {tiles.map((wi, i) => picked.indexOf(i) >= 0 ? <span key={i} className="gnl-tile ghost">{cur.words[wi]}</span> : (
                    <button key={i} className="gnl-tile" onClick={() => setSt(s0 => ({ ...s0, bad: false, picked: (s0.picked || []).concat(i) }))}>{cur.words[wi]}</button>
                  ))}
                </div>
              )}
              {!st.ok && full && !st.bad && <button className="qm-btn primary gnl-check" onClick={check}>確認 →</button>}
              {st.bad && (
                <div className="gnl-why">
                  順序不太對，再試一次！
                  {(st.tries || 0) >= 2 && <div className="gnl-ans">正確是：<b>{cur.words.join(' ')}</b></div>}
                  <button className="qm-btn secondary gnl-retry" onClick={() => setSt(s0 => ({ ...s0, bad: false, picked: [] }))}>↺ 重新排</button>
                </div>
              )}
              {st.ok && <div className="gnl-why ok">✓ 排對了！<button className="gnl-say-btn" onClick={() => say(cur.words.join(' '))}>🔊</button></div>}
            </>
          );
        })()}

        {/* v443：點出句子裡的目標字（Alan：「noun 主要是讓小朋友判斷什麼是 noun、從句子中找到」） */}
        {cur.kind === 'tap' && (() => {
          const toks = cur.sentence.split(/\s+/);
          const bare = (t) => t.replace(/^["'“”‘’(\[]+|["'“”‘’)\].,!?;:]+$/g, '');
          const isAns = (t) => cur.answers.some(a => a.toLowerCase() === bare(t).toLowerCase());
          const got = st.got || [];
          const left = cur.answers.length - got.length;
          return (
            <>
              <div className="ls-kicker">👉 找出來</div>
              <div className="gnl-sub">{cur.q}{cur.answers.length > 1 && <b>（{cur.answers.length} 個）</b>}</div>
              <div className="gnl-fix gnl-tap">
                {toks.map((t, i) => {
                  const hit = got.indexOf(i) >= 0, missed = (st.miss || []).indexOf(i) >= 0;
                  return (
                    <button key={i} className={'gnl-word' + (hit ? ' got' : '') + (missed ? ' no' : '')}
                      disabled={st.ok || hit || missed} onClick={() => {
                        const ok = isAns(t);
                        sound(ok);
                        if (!ok) { markFirst(false); setSt(s0 => ({ ...s0, bad: true, miss: (s0.miss || []).concat(i) })); return; }
                        setSt(s0 => {
                          const g = (s0.got || []).concat(i);
                          const done2 = g.length >= cur.answers.length;
                          if (done2) markFirst(!(s0.miss || []).length);
                          return { ...s0, bad: false, got: g, ok: done2 };
                        });
                      }}>{t}</button>
                  );
                })}
              </div>
              {st.ok
                ? <div className="gnl-why ok">✓ 全部找到了！{cur.why || ''}<button className="gnl-say-btn" onClick={() => say(cur.sentence)}>🔊</button></div>
                : <div className="gnl-why">{st.bad ? '這個不是喔，再看看～' : `還要找 ${left} 個`}</div>}
            </>
          );
        })()}

        {/* v443：分類（人／地方／東西、普通名詞／專有名詞…） */}
        {cur.kind === 'sort' && (() => {
          const items = cur.groups.reduce((a, g, gi) => a.concat(g.items.map(x => ({ x, gi }))), []);
          const order = gnlShuffle(items.length, si + 11);
          const done2 = st.n || 0;
          const box = st.box || {};                                // item index → 放進哪一籃
          const curItem = done2 < items.length ? items[order[done2]] : null;
          return (
            <>
              <div className="ls-kicker">🗂 分一分</div>
              <div className="gnl-sub">{cur.q}</div>
              {curItem
                /* v470：key 帶上「第幾個」，下一個字才會重新掛載＝滑進來的動畫才會播。
                   同一個 <div> 只換文字的話，CSS 動畫不會重新觸發。 */
                ? <div key={done2} className={'gnl-chip-now' + (st.bad ? ' no' : '')}>{curItem.x}</div>
                : <div className="gnl-chip-now ok">全部分完了！</div>}
              <div className="gnl-bins">
                {cur.groups.map((g, gi) => (
                  <button key={gi} className="gnl-bin" disabled={!curItem} onClick={() => {
                    if (!curItem) return;
                    const ok = gi === curItem.gi;
                    sound(ok);
                    if (!ok) { markFirst(false); setSt(s0 => ({ ...s0, bad: true, everBad: true })); return; }
                    setSt(s0 => {
                      const n2 = (s0.n || 0) + 1;
                      if (n2 >= items.length) markFirst(!s0.everBad);
                      return { ...s0, bad: false, n: n2, box: { ...(s0.box || {}), [order[s0.n || 0]]: gi }, ok: n2 >= items.length };
                    });
                  }}>
                    <span className="gnl-bin-lab">{g.label}</span>
                    <span className="gnl-bin-items">
                      {items.map((it, ii) => (box[ii] === gi ? <em key={ii}>{it.x}</em> : null))}
                    </span>
                  </button>
                ))}
              </div>
              {st.ok
                ? <div className="gnl-why ok">✓ 分對了！{cur.why || ''}</div>
                : <div className="gnl-why">{st.bad ? '這一個不是放這裡喔，再想想～' : `還有 ${items.length - done2} 個`}</div>}
            </>
          );
        })()}

        {/* ══ v471：三種「會動的講解」（Alan 給的動畫互動教學規格）
            它們沒有對錯——小朋友點哪個都不會錯，重點是**看見變化發生**。
            所以 solved 一開始就是 true，按鈕寫「我懂了 →」，跟 learn 一樣。 ══ */}

        {/* ⏳ 時態時間軸：同一件事在過去／現在／未來怎麼說 */}
        {cur.kind === 'timeline' && (() => {
          const WHEN = { past: { zh: '過去', ico: '⏪' }, now: { zh: '現在', ico: '▶️' }, future: { zh: '未來', ico: '⏩' } };
          const at = st.at == null ? 0 : st.at;
          const p = cur.points[at];
          const seenAll = (st.seen || [0]).length >= cur.points.length;
          return (
            <>
              <div className="ls-kicker">⏳ 看時間怎麼改變句子</div>
              <div className="gnl-sub">{cur.q}</div>
              <div className="gnl-tl">
                <div className="gnl-tl-rail"/>
                {cur.points.map((pt, i) => (
                  <button key={i} className={'gnl-tl-dot' + (i === at ? ' on' : '') + ((st.seen || [0]).indexOf(i) >= 0 ? ' seen' : '')}
                    onClick={() => setSt(s0 => ({ ...s0, at: i, seen: (s0.seen || [0]).concat(i) }))}>
                    <span className="gnl-tl-ico">{WHEN[pt.when].ico}</span>
                    <span className="gnl-tl-lab">{WHEN[pt.when].zh}</span>
                  </button>
                ))}
              </div>
              {/* key 換了才會重新掛載＝句子變形的動畫才會播（v470 學到的） */}
              <div key={at} className="gnl-tl-say">
                <button type="button" className="gnl-tl-en" onClick={() => say(p.en)} title="點一下聽發音">
                  <GnlMark text={p.en} hl={p.hl}/><span className="gnl-ex-say">🔊</span>
                </button>
                {p.zh && <div className="gnl-ex-zh">{p.zh}</div>}
              </div>
              <div className={'gnl-why' + (seenAll ? ' ok' : '')}>
                {seenAll ? (cur.why ? '✓ ' + cur.why : '✓ 看完了！') : '👆 點上面的時間，看看句子怎麼變'}
              </div>
            </>
          );
        })()}

        {/* 🔀 同一句話的三種長相：肯定／否定／疑問 */}
        {cur.kind === 'forms' && (() => {
          const TY = { affirmative: '肯定', negative: '否定', question: '疑問' };
          const at = st.at == null ? 0 : st.at;
          const f = cur.forms[at];
          const seenAll = (st.seen || [0]).length >= cur.forms.length;
          return (
            <>
              <div className="ls-kicker">🔀 同一句話，三種長相</div>
              <div className="gnl-sub">{cur.q}</div>
              <div className="gnl-ftabs">
                {cur.forms.map((x, i) => (
                  <button key={i} className={'gnl-ftab' + (i === at ? ' on' : '')}
                    onClick={() => setSt(s0 => ({ ...s0, at: i, seen: (s0.seen || [0]).concat(i) }))}>
                    {TY[x.type]}
                  </button>
                ))}
              </div>
              <div key={at} className="gnl-tl-say">
                <button type="button" className="gnl-tl-en" onClick={() => say(f.en)} title="點一下聽發音">
                  <GnlMark text={f.en} hl={f.hl}/><span className="gnl-ex-say">🔊</span>
                </button>
                {f.zh && <div className="gnl-ex-zh">{f.zh}</div>}
              </div>
              <div className={'gnl-why' + (seenAll ? ' ok' : '')}>
                {seenAll ? (cur.why ? '✓ ' + cur.why : '✓ 三種都看過了！') : '👆 點上面三種，看看句子哪裡不一樣'}
              </div>
            </>
          );
        })()}

        {/* 📊 比較級：原級 → 比較級 → 最高級，長條跟著長高 */}
        {cur.kind === 'degree' && (() => {
          const at = st.at == null ? 0 : st.at;
          const lv = cur.levels[at];
          const seenAll = (st.seen || [0]).length >= cur.levels.length;
          const H = [46, 72, 100];                       // 三根長條的高度（%），讓「更…」一眼看得出來
          return (
            <>
              <div className="ls-kicker">📊 一個比一個更…</div>
              <div className="gnl-sub">{cur.q}</div>
              <div className="gnl-bars">
                {cur.levels.map((x, i) => (
                  <button key={i} className={'gnl-bar-col' + (i === at ? ' on' : '')}
                    onClick={() => setSt(s0 => ({ ...s0, at: i, seen: (s0.seen || [0]).concat(i) }))}>
                    {/* ⚠ 長條要包一層「格子」：直接對 .gnl-bar-col 算 height:100%，
                        會跟底下的字搶空間，最高那一根反而被壓扁。 */}
                    <span className="gnl-bar-slot">
                      <span className="gnl-bar" style={{ height: H[i] + '%', animationDelay: (i * 0.09) + 's' }}/>
                    </span>
                    <span className="gnl-bar-lab">{x.form}</span>
                    {x.zh && <span className="gnl-bar-zh">{x.zh}</span>}
                  </button>
                ))}
              </div>
              <div key={at} className="gnl-tl-say">
                <button type="button" className="gnl-tl-en" onClick={() => say(lv.en)} title="點一下聽發音">
                  <GnlMark text={lv.en} hl={[lv.form]}/><span className="gnl-ex-say">🔊</span>
                </button>
                {lv.zh && <div className="gnl-ex-zh">{lv.zh}</div>}
              </div>
              <div className={'gnl-why' + (seenAll ? ' ok' : '')}>
                {seenAll ? (cur.why ? '✓ ' + cur.why : '✓ 三種都看過了！') : '👆 點長條，看看句子怎麼說'}
              </div>
            </>
          );
        })()}

        {cur.kind === 'fix' && (() => {
          const toks = cur.sentence.split(/\s+/);
          const bare = (t) => t.replace(/[.,!?;:]+$/, '');
          // v429：先找「大小寫完全一樣」的那個字（大寫單元：taipei → Taipei，句子裡可能還有別的 Taipei）
          const exact = toks.some(t => bare(t) === cur.wrong);
          const isWrongTok = (t) => (exact ? bare(t) === cur.wrong : bare(t).toLowerCase() === cur.wrong.toLowerCase());
          return (
            <>
              <div className="ls-kicker">🔍 找錯字</div>
              <div className="gnl-sub">這句話有一個字錯了，點它！</div>
              <div className="gnl-fix">
                {toks.map((t, i) => {
                  const isWrong = isWrongTok(t);
                  const missed = (st.miss || []).indexOf(i) >= 0;
                  if (st.ok && isWrong) {
                    return <span key={i} className="gnl-word fixed"><s>{bare(t)}</s> <b>{cur.right}</b>{t.slice(bare(t).length)}</span>;
                  }
                  return (
                    <button key={i} className={'gnl-word' + (missed ? ' no' : '')} disabled={st.ok || missed} onClick={() => {
                      sound(isWrong); markFirst(isWrong);
                      setSt(s0 => isWrong ? { ...s0, ok: true } : { ...s0, miss: (s0.miss || []).concat(i) });
                    }}>{t}</button>
                  );
                })}
              </div>
              {(st.ok || (st.miss || []).length > 0) && (
                <div className={'gnl-why' + (st.ok ? ' ok' : '')}>{st.ok ? `✓ 找到了！${cur.why || ''}` : '這個字沒有錯，再找找看～'}</div>
              )}
            </>
          );
        })()}
      </div>

      <div className="ls-foot">
        <button className="qm-btn secondary" disabled={si === 0} onClick={() => { setSi(i => Math.max(0, i - 1)); setSt({}); }}>← 上一步</button>
        <button className="qm-btn primary" disabled={!solved} onClick={next}>
          {isTeach(cur) ? '我懂了 →' : (solved ? (si + 1 >= steps.length ? '完成 🎉' : '下一步 →') : '先答對才能往下')}
        </button>
      </div>
    </div>
  );
}

function LessonPlayerClassic({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const uses     = (item.uses || []).filter(u => u && (u.zh || u.en));
  const forms    = (item.forms || []).filter(f => f && f.subj);
  const clues    = (item.clues || []).filter(Boolean);
  const mistakes = (item.mistakes || []).filter(m => m && m.good);
  const examples = (item.examples || []).filter(e => e && e.q);
  const checks   = (item.check || []).filter(c => c && c.q && (c.options || []).length >= 2);

  const steps = ['intro', 'form', examples.length ? 'demo' : null, checks.length ? 'check' : null, 'done'].filter(Boolean);
  const [si, setSi] = useQM(0);
  const step = steps[Math.min(si, steps.length - 1)];

  const [shown, setShown] = useQM({});     // 範例題：按了才顯示答案
  const [picked, setPicked] = useQM({});   // 小試身手：選了哪個
  const answered = checks.filter((_, i) => picked[i] !== undefined).length;
  const rightN   = checks.filter((c, i) => picked[i] === c.answer).length;

  const go = (d) => { setSi(i => Math.max(0, Math.min(steps.length - 1, i + d))); scrollToTopSoon(); };
  const scrollToTopSoon = () => lessonToTop();

  const finish = () => {
    const n = Math.max(1, checks.length);
    saveQuizModeCompletion(progressKey, item, { doneCount: n, score: checks.length ? rightN : null, total: n });
    fireCelebration(checks.length ? Math.round(rightN / checks.length * 100) : null);
  };
  useQME(() => { if (step === 'done') finish(); }, [step]);

  return (
    <div className="ls-wrap">
      <div className="ls-head">
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={onBack}><window.Icon name="close" size={16}/></button>
        <div className="ls-steps">
          {steps.map((s, i) => (
            <span key={s} className={'ls-dot' + (i === si ? ' on' : '') + (i < si ? ' done' : '')}/>
          ))}
        </div>
        <span className="ls-step-n">{si + 1} / {steps.length}</span>
      </div>

      {step === 'intro' && (
        <div className="ls-card ls-enter">
          <div className="ls-kicker">先搞懂這是什麼</div>
          <h2 className="ls-title">{item.title}</h2>
          {item.lead && <p className="ls-lead">{item.lead}</p>}
          {uses.length > 0 && (
            <>
              <div className="ls-sub">什麼時候用？</div>
              <div className="ls-uses">
                {uses.map((u, i) => (
                  <div key={i} className="ls-use">
                    <span className="ls-use-n">{i + 1}</span>
                    <div>
                      <b>{u.zh}</b>
                      {u.en && <div className="ls-use-eg">{u.en}{u.enZh ? <em> — {u.enZh}</em> : null}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {step === 'form' && (
        <div className="ls-card ls-enter">
          <div className="ls-kicker">長什麼樣子</div>
          {forms.length > 0 && (
            <div className="ls-forms">
              {forms.map((f, i) => (
                <div key={i} className="ls-form">
                  <div className="ls-form-subj">{f.subj}</div>
                  <div className="ls-form-arrow">→</div>
                  <div className="ls-form-body">
                    <b>{f.form}</b>
                    {f.eg && <div className="ls-form-eg">{f.eg}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
          {clues.length > 0 && (
            <>
              <div className="ls-sub">看到這些字，就知道是它</div>
              <div className="ls-clues">{clues.map((c, i) => <span key={i}>{c}</span>)}</div>
            </>
          )}
          {mistakes.length > 0 && (
            <>
              <div className="ls-sub">最容易錯的地方</div>
              {mistakes.map((m, i) => (
                <div key={i} className="ls-mis">
                  {m.bad && <div className="ls-mis-bad">✗ {m.bad}</div>}
                  <div className="ls-mis-good">✓ {m.good}</div>
                  {m.why && <div className="ls-mis-why">{m.why}</div>}
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {step === 'demo' && (
        <div className="ls-card ls-enter">
          <div className="ls-kicker">看老師示範</div>
          <div className="ls-sub" style={{ marginTop: 0 }}>先自己想想看，再點開答案</div>
          {examples.map((e, i) => (
            <div key={i} className="ls-demo">
              <div className="ls-demo-q">{e.q}</div>
              {shown[i] ? (
                <div className="ls-demo-a">
                  <b>{e.a}</b>
                  {e.why && <span>{e.why}</span>}
                </div>
              ) : (
                <button className="ls-reveal" onClick={() => setShown(o => ({ ...o, [i]: true }))}>看答案</button>
              )}
            </div>
          ))}
        </div>
      )}

      {step === 'check' && (
        <div className="ls-card ls-enter">
          <div className="ls-kicker">小試身手</div>
          <div className="ls-sub" style={{ marginTop: 0 }}>{answered} / {checks.length} 題 · 答錯沒關係，會告訴你為什麼</div>
          {checks.map((c, i) => (
            <div key={i} className="ls-check">
              <div className="ls-check-q">{c.q}</div>
              <div className="ls-check-opts">
                {c.options.map((o, oi) => {
                  let cls = 'ls-opt';
                  if (picked[i] !== undefined) {
                    if (oi === c.answer) cls += ' ok';
                    else if (oi === picked[i]) cls += ' no';
                    else cls += ' dim';
                  }
                  return (
                    <button key={oi} className={cls} disabled={picked[i] !== undefined}
                      onClick={() => {
                        setPicked(p => ({ ...p, [i]: oi }));
                        if (window.playSound) window.playSound(oi === c.answer ? 'correct' : 'wrong');
                      }}>{o}</button>
                  );
                })}
              </div>
              {picked[i] !== undefined && c.why && (
                <div className={'ls-check-why' + (picked[i] === c.answer ? ' ok' : '')}>{c.why}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {step === 'done' && (
        <div className="ls-card ls-enter ls-done">
          <div className="ls-done-ico">{checks.length && rightN === checks.length ? '🎉' : '✅'}</div>
          <h2 className="ls-title">讀完了！</h2>
          {checks.length > 0 && <div className="ls-done-score">小試身手 {rightN} / {checks.length}</div>}
          <p className="ls-lead">{item.outro || '接下來就用練習把它練熟——先從單句填空開始。'}</p>
          <div className="qm-result-btns">
            <button className="qm-btn secondary" onClick={() => { setSi(0); setShown({}); setPicked({}); }}>再看一次</button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask} backLabel="回單元列表"/>
          </div>
        </div>
      )}

      {step !== 'done' && (
        <div className="ls-foot">
          <button className="qm-btn secondary" disabled={si === 0} onClick={() => go(-1)}>← 上一步</button>
          <button className="qm-btn primary"
            disabled={step === 'check' && answered < checks.length}
            onClick={() => go(1)}>
            {step === 'check'
              ? (answered < checks.length ? `還有 ${checks.length - answered} 題沒作答` : '完成 →')
              : '下一步 →'}
          </button>
        </div>
      )}
    </div>
  );
}

function DefMatchIntro({ item, prog, onStart }) {
  const pairs = (item.defPairs || []).filter(p => p && p.word && p.def);
  const done = prog && prog.done;
  const pct = (prog && prog.score != null && prog.total) ? Math.round(prog.score / prog.total * 100) : null;
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">🔗</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">
        {pairs.length} 組配對{pairs.length > 10 ? ` · 分 ${Math.ceil(pairs.length / 10)} 回合，一次連 ${Math.ceil(pairs.length / Math.ceil(pairs.length / 10))} 組` : ''}
      </div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>👆</span><span>點左邊的單字，再點右邊它的意思——連起來的同時會唸給你聽</span></div>
        <div className="qm-intro-rule-row"><span>↩️</span><span>想改？再點一次那條線的任一端就拆掉，重新連</span></div>
        <div className="qm-intro-rule-row"><span>📄</span><span>全部連完按「交卷」，才會公布分數和連錯的地方</span></div>
      </div>
      {done && pct != null && <div className="qm-intro-done">✓ 上次 {pct} 分</div>}
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>開始配對 · Start →</button>
      </div>
    </div>
  );
}

/* v375（Alan #2/#3）：改成「交卷才對答案」。
   舊版連一條線就馬上判對錯 → 小朋友把每個選項都試一遍就能過關，等於沒在練。
   現在：連線只是「我的答案」（可以拆掉重連），全部連完按交卷才一次公布，
   錯的地方在板子上標紅、成績頁再放大列出來。連線時順便唸出那個英文字。 */
function DefMatchPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const allPairs = useQMM(
    () => (item.defPairs || []).filter(p => p && p.word && p.def)
      .map((p, i) => ({ ...p, id: p.id || ('dm' + i) })),
    [item.id]
  );
  /* v372(#4): 一次連 20 組太難也太長——超過 10 組就自動平均切成幾輪
     （20 → 2 輪各 10；13 → 2 輪 7/6；25 → 3 輪 9/8/8）。分數累計、一輪一輪過。 */
  const rounds = useQMM(() => {
    const n = allPairs.length;
    if (n <= 10) return [allPairs];
    const k = Math.ceil(n / 10);                 // 輪數
    const size = Math.ceil(n / k);               // 每輪最多幾組
    const shuffled = shuffleArr(allPairs.slice());
    const out = [];
    for (let i = 0; i < n; i += size) out.push(shuffled.slice(i, i + size));
    return out;
  }, [item.id, allPairs]);
  const [roundIdx, setRoundIdx] = useQM(0);
  const [bank, setBank] = useQM({ correct: 0, wrong: [] });   // 已完成回合的累計
  const pairs = rounds[Math.min(roundIdx, rounds.length - 1)] || [];
  const rights = useQMM(() => shuffleArr(pairs.slice()), [item.id, roundIdx]);

  const [sel, setSel]     = useQM(null);   // { side:'L'|'R', id }
  const [conn, setConn]   = useQM({});     // 左邊 pairId → 右邊 pairId（學生的答案，不判對錯）
  const [order, setOrder] = useQM([]);     // 連線先後（配色用）
  const [graded, setGraded] = useQM(null); // 交卷後：{ correct, wrongList }
  const [done, setDone]   = useQM(false);
  const wrapRef = React.useRef(null);
  const [lines, setLines] = useQM([]);     // 畫線用的座標
  const [tick, setTick]   = useQM(0);      // 觸發重算

  const total    = pairs.length;
  const linkedN  = Object.keys(conn).length;
  const allLinked = total > 0 && linkedN >= total;

  /* 連線時要唸出英文——先把這一輪的音檔抓好，點下去才不會等網路（iOS 也才播得出來） */
  useQME(() => {
    if (!window.prefetchTts) return;
    try { window.prefetchTts(pairs.map(p => p.word)); } catch (e) {}
  }, [item.id, roundIdx]);
  const say = (w) => {
    const f = window.speakTTS || window.speakText;
    if (f) { try { f(w, { lang: 'en-US' }); } catch (e) {} }
  };

  // 量位置畫線
  const measure = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const base = wrap.getBoundingClientRect();
    const out = [];
    Object.keys(conn).forEach(lid => {
      const rid = conn[lid];
      const l = wrap.querySelector(`[data-dm-l="${lid}"]`);
      const r = wrap.querySelector(`[data-dm-r="${rid}"]`);
      if (!l || !r) return;
      const a = l.getBoundingClientRect(), b = r.getBoundingClientRect();
      const ok = lid === rid;
      out.push({
        lid,
        x1: a.right - base.left, y1: a.top - base.top + a.height / 2,
        x2: b.left - base.left,  y2: b.top - base.top + b.height / 2,
        color: graded ? (ok ? '#2E7D5B' : '#D6533C')
                      : DM_HUES[Math.max(0, order.indexOf(lid)) % DM_HUES.length],
        bad: !!(graded && !ok),
      });
    });
    setLines(out);
  };
  useQME(() => { measure(); }, [conn, order, graded, tick]);
  /* v697（iPad QA）：交卷後解釋會從「截斷成一行」變成完整換行，列變高、整張超過一屏——連錯的紅色那幾列常常在畫面下面，
     學生按「查看成績」之前根本沒看到自己錯在哪。→ 交卷後把第一個連錯的列捲到畫面中間（全對就不動）。 */
  useQME(() => {
    if (!graded || !(graded.wrongList && graded.wrongList.length)) return;   // 全對就不動
    const t = setTimeout(() => {
      try {
        const bad = document.querySelector('.dm-wrap.graded .dm-chip.bad');
        if (bad) bad.scrollIntoView({ block: 'center' });
      } catch (e) {}
    }, 380);
    return () => clearTimeout(t);
  }, [graded]);
  useQME(() => {
    const on = () => setTick(t => t + 1);
    window.addEventListener('resize', on);
    const ro = (typeof ResizeObserver !== 'undefined') ? new ResizeObserver(on) : null;
    if (ro && wrapRef.current) ro.observe(wrapRef.current);
    return () => { window.removeEventListener('resize', on); if (ro) ro.disconnect(); };
  }, []);

  const connect = (lid, rid) => {
    setConn(prev => {
      const next = {};
      // 一個字只能連一條線、一個解釋也只能被連一次 → 舊的自動讓位
      Object.keys(prev).forEach(k => { if (k !== lid && prev[k] !== rid) next[k] = prev[k]; });
      next[lid] = rid;
      return next;
    });
    setOrder(prev => (prev.indexOf(lid) >= 0 ? prev : prev.concat(lid)));
    setSel(null);
    if (window.playSound) window.playSound('match');
    const p = pairs.find(x => x.id === lid);
    if (p) say(p.word);          // v375(#3): 連線也要有配音
  };

  const unlink = (lid) => {
    setConn(prev => { const n = { ...prev }; delete n[lid]; return n; });
    setOrder(prev => prev.filter(x => x !== lid));
    setSel(null);
  };

  const pick = (side, id) => {
    if (done || graded) return;
    // 已經連好的再點一次＝拆掉重連（交卷前都可以改）
    const linkedLeft = side === 'L'
      ? (conn[id] ? id : null)
      : Object.keys(conn).filter(k => conn[k] === id)[0];
    if (linkedLeft) { unlink(linkedLeft); return; }
    if (side === 'L') { const p = pairs.find(x => x.id === id); if (p) say(p.word); }
    if (!sel) { setSel({ side, id }); return; }
    if (sel.side === side) { setSel({ side, id }); return; }   // 同一邊＝改選
    if (side === 'R') connect(sel.id, id);
    else              connect(id, sel.id);
  };

  const submit = () => {
    if (!allLinked || graded) return;
    const wrongList = pairs.filter(p => conn[p.id] !== p.id).map(p => ({ q: p.word, answer: p.def }));
    const correct = total - wrongList.length;
    setGraded({ correct, wrongList });
    setSel(null);
    if (window.playSound) window.playSound(correct === total ? 'complete' : 'wrong');
  };

  const afterGrade = () => {
    if (!graded) return;
    const accC = bank.correct + graded.correct;
    const accW = bank.wrong.concat(graded.wrongList);
    if (roundIdx < rounds.length - 1) {          // 還有下一輪
      setBank({ correct: accC, wrong: accW });
      setConn({}); setOrder([]); setSel(null); setGraded(null);
      setRoundIdx(roundIdx + 1);
      return;
    }
    const grand = allPairs.length;
    saveQuizModeCompletion(progressKey, item, { doneCount: grand, score: accC, total: grand, wrongQuestions: accW });
    setBank({ correct: accC, wrong: accW });
    setDone(true);
  };

  const restart = () => {
    setConn({}); setOrder([]); setSel(null); setGraded(null); setDone(false);
    setRoundIdx(0); setBank({ correct: 0, wrong: [] }); setTick(t => t + 1);
  };

  if (done) {
    const correct = bank.correct;
    const grand = allPairs.length;
    const pct = Math.round(correct / grand * 100);
    return (
      <QmCelebrate pct={pct}>
        <div className="qm-result">
          <div className="qm-result-emoji">{pct === 100 ? '🏆' : pct >= 80 ? '🎉' : pct >= 60 ? '👍' : '💪'}</div>
          <div className="qm-result-cat-title">{item.title}</div>
          <div className="qm-result-score">
            <span className="qm-result-num">{correct}</span>
            <span className="qm-result-denom"> / {grand}</span>
          </div>
          <div className="qm-result-pct">配對正確 {pct}%</div>
          {bank.wrong.length > 0 && (
            <div className="dm-review">
              <div className="dm-review-head">✗ 這 {bank.wrong.length} 組連錯了——正確答案是：</div>
              {bank.wrong.map((m, i) => (
                <div key={i} className="dm-review-row">
                  <b>{m.q}</b>
                  <span className="dm-review-eq">＝</span>
                  <span>{m.answer}</span>
                </div>
              ))}
            </div>
          )}
          <div className="qm-result-btns">
            <button className="qm-btn secondary" onClick={restart}>再試一次</button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
          </div>
        </div>
      </QmCelebrate>
    );
  }

  const rightOwner = (rid) => Object.keys(conn).filter(k => conn[k] === rid)[0];

  return (
    <div className="qm-player-shell dm-shell">
      <div className="qm-player-head">
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={onBack}><window.Icon name="close" size={16}/></button>
        <div className="qm-player-bar-wrap">
          <div className="qm-player-bar">
            <div className="qm-player-fill" style={{ width: ((bank.correct + linkedN) / Math.max(1, allPairs.length) * 100) + '%' }}/>
          </div>
        </div>
        <span className="qm-player-counter">
          {rounds.length > 1 ? `第 ${roundIdx + 1}/${rounds.length} 組 · ` : ''}{linkedN} / {total}
        </span>
      </div>

      <div className="dm-hint">
        {graded
          ? '綠色＝連對了，紅色＝連錯了。看完按下面的按鈕。'
          : '把左邊的單字，連到右邊正確的意思——連錯不會馬上告訴你，再點一次可以拆掉重連'}
      </div>

      <div className={'dm-wrap' + (graded ? ' graded' : '')} ref={wrapRef}>
        <svg className="dm-svg" aria-hidden="true">
          {lines.map(ln => (
            <path key={ln.lid}
              d={`M ${ln.x1} ${ln.y1} C ${ln.x1 + Math.max(28, (ln.x2 - ln.x1) * 0.42)} ${ln.y1}, ${ln.x2 - Math.max(28, (ln.x2 - ln.x1) * 0.42)} ${ln.y2}, ${ln.x2} ${ln.y2}`}
              className={'dm-line' + (ln.bad ? ' bad' : '')} style={{ stroke: ln.color }}/>
          ))}
        </svg>

        {/* v368: 左右各自放進同一個 grid 的同一列 → 兩邊的格子高度一致、行對行對齊，
            連線才會是漂亮的水平曲線。點一律朝向中間：左欄在右緣、右欄在左緣。 */}
        {pairs.map((p, i) => {
          const isLinked = !!conn[p.id];
          const ok = graded && conn[p.id] === p.id;
          return (
            <button key={'L' + p.id} data-dm-l={p.id} type="button"
              style={{ gridColumn: 1, gridRow: i + 1,
                ...(isLinked && !graded ? { '--dm-c': DM_HUES[Math.max(0, order.indexOf(p.id)) % DM_HUES.length] } : null) }}
              className={'dm-chip dm-word'
                + (isLinked ? ' linked' : '')
                + (sel && sel.side === 'L' && sel.id === p.id ? ' sel' : '')
                + (graded ? (ok ? ' ok' : ' bad') : '')}
              onClick={() => pick('L', p.id)}>
              {graded && <span className={'dm-mark ' + (ok ? 'ok' : 'bad')}>{ok ? '✓' : '✗'}</span>}
              <span className="dm-txt">{p.word}</span>
              <span className="dm-dot"/>
            </button>
          );
        })}
        {rights.map((p, i) => {
          const owner = rightOwner(p.id);
          const isLinked = !!owner;
          const ok = graded && owner === p.id;
          return (
            <button key={'R' + p.id} data-dm-r={p.id} type="button"
              style={{ gridColumn: 2, gridRow: i + 1,
                ...(isLinked && !graded ? { '--dm-c': DM_HUES[Math.max(0, order.indexOf(owner)) % DM_HUES.length] } : null) }}
              className={'dm-chip dm-def'
                + (isLinked ? ' linked' : '')
                + (sel && sel.side === 'R' && sel.id === p.id ? ' sel' : '')
                + (graded ? (ok ? ' ok' : ' bad') : '')}
              onClick={() => pick('R', p.id)}>
              <span className="dm-dot"/>
              <span className="dm-txt">{p.def}</span>
              {graded && <span className={'dm-mark ' + (ok ? 'ok' : 'bad')}>{ok ? '✓' : '✗'}</span>}
            </button>
          );
        })}
      </div>

      <div className="dm-foot">
        {graded ? (
          <>
            <div className={'dm-foot-score' + (graded.correct === total ? ' perfect' : '')}>
              {graded.correct === total
                ? '🎉 這一回合全對！'
                : `這一回合對 ${graded.correct} / ${total} · 紅色的是連錯的`}
            </div>
            <button className="qm-btn primary dm-submit" onClick={afterGrade}>
              {roundIdx < rounds.length - 1 ? '下一回合 →' : '查看成績 →'}
            </button>
          </>
        ) : (
          <button className="qm-btn primary dm-submit" onClick={submit} disabled={!allLinked}>
            {allLinked ? `交卷 · 對答案（${total} 組）` : `還有 ${total - linkedN} 組沒連`}
          </button>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   v367: 群組參考資料（文章影片／檔案／說明）
   一個群組（例：Grandma and the great gourd）底下可能有選擇題、手寫題、
   reading skill 分析……讓老師在群組最上面掛一次文章來源，全部共用。
   ══════════════════════════════════════════════════════════════ */
function GroupResViewer({ name, res, onClose }) {
  const embed = res.yt && window.toYouTubeEmbed ? window.toYouTubeEmbed(res.yt) : '';
  return ReactDOM.createPortal(
    <div className="gres-overlay" onClick={onClose}>
      <div className="gres-modal" onClick={e => e.stopPropagation()}>
        <div className="gres-head">
          <div>
            <span className="gres-kicker">參考資料</span>
            <b>{name}</b>
          </div>
          <button className="gres-x" onClick={onClose} aria-label="關閉">
            <window.Icon name="close" size={16}/>
          </button>
        </div>
        <div className="gres-body">
          {embed ? (
            <div className="gres-video">
              <iframe src={embed} frameBorder="0" allowFullScreen
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"/>
            </div>
          ) : null}
          {res.note ? <div className="gres-note">{res.note}</div> : null}
          {res.fileUrl ? (
            <a className="gres-file" href={res.fileUrl} target="_blank" rel="noopener noreferrer">
              <span>📄</span><span>{res.fileName || '開啟課文檔案'}</span><span className="gres-file-go">↗</span>
            </a>
          ) : null}
          {!embed && !res.note && !res.fileUrl && <div className="qm-unit-empty">老師還沒放參考資料。</div>}
        </div>
      </div>
    </div>,
    document.body
  );
}

function GroupResEditor({ name, res, weekId, onSave, onClose }) {
  const [yt, setYt]     = useQM(res.yt || '');
  const [note, setNote] = useQM(res.note || '');
  const [fileUrl, setFileUrl]   = useQM(res.fileUrl || '');
  const [fileName, setFileName] = useQM(res.fileName || '');
  const [busy, setBusy] = useQM(false);
  const [err, setErr]   = useQM('');
  const fileRef = React.useRef(null);

  const pick = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true); setErr('');
    try {
      const key = 'group_' + String(name).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40) + '_' + Date.now();
      const url = await window.uploadPdfToStorage(weekId, key, f);
      setFileUrl(url); setFileName(f.name);
    } catch (ex) { setErr('上傳失敗：' + ((ex && ex.message) || '')); }
    setBusy(false);
  };

  const save = () => {
    const v = String(yt).trim();
    if (v && window.toYouTubeEmbed && !window.toYouTubeEmbed(v)) {
      setErr('這個 YouTube 連結看不懂——貼影片網址（youtube.com/watch?v=… 或 youtu.be/…）');
      return;
    }
    onSave({ yt: v, note: String(note).trim(), fileUrl, fileName });
    onClose();
  };

  return ReactDOM.createPortal(
    <div className="gres-overlay" onClick={onClose}>
      <div className="gres-modal" onClick={e => e.stopPropagation()}>
        <div className="gres-head">
          <div>
            <span className="gres-kicker">這個群組的參考資料</span>
            <b>{name}</b>
          </div>
          <button className="gres-x" onClick={onClose} aria-label="關閉">
            <window.Icon name="close" size={16}/>
          </button>
        </div>
        <div className="gres-body gres-edit">
          <label className="gres-lab">📺 YouTube 影片連結</label>
          <input className="gres-in" value={yt} onChange={e => { setYt(e.target.value); setErr(''); }}
            placeholder="https://www.youtube.com/watch?v=…（留空＝沒有影片）"/>

          <label className="gres-lab">📄 課文檔案（PDF／圖片）</label>
          {fileUrl ? (
            <div className="gres-filerow">
              <a href={fileUrl} target="_blank" rel="noopener noreferrer">{fileName || '已上傳的檔案'}</a>
              <button className="gres-btn ghost" onClick={() => { setFileUrl(''); setFileName(''); }}>移除</button>
            </div>
          ) : (
            <button className="gres-btn" disabled={busy} onClick={() => fileRef.current && fileRef.current.click()}>
              {busy ? '上傳中…' : '⬆ 選擇檔案上傳'}
            </button>
          )}
          <input ref={fileRef} type="file" accept=".pdf,image/*" style={{ display: 'none' }} onChange={pick}/>

          <label className="gres-lab">📝 給學生的說明（選填）</label>
          <textarea className="gres-in gres-ta" rows={3} value={note} onChange={e => setNote(e.target.value)}
            placeholder="例：先看影片，再回答下面的題目。不懂的單字可以先做上面的單字卡。"/>

          {err && <div className="notify-msg err">⚠️ {err}</div>}
          <div className="gres-actions">
            <button className="gres-btn primary" onClick={save} disabled={busy}>儲存</button>
            <button className="gres-btn ghost" onClick={onClose}>取消</button>
          </div>
          <div className="gres-help">存好之後，這個群組最上面會出現一張「參考資料」卡，學生點開就能看影片或課文。</div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   v386: 閱讀技巧 reading-skill
   ──────────────────────────────────────────────────────────────────────────
   學校的閱讀理解除了選擇題與 short answer，還會考 reading skill：
   Problem & Solution／Cause & Effect／Sequencing／Compare & Contrast。
   Alan 的紙本講義是四個大題（含一張 Venn 圖），這裡做成「一個單元、四個步驟」。

   🔑 設計上最重要的一件事：四種技巧在畫面上長得完全不一樣，
      但底下都是同一件事——「把卡片放到正確的格子裡」。
      所以資料統一成 { kind, zones:[{id,label,ico}], chips:[{id,text,zone,why}] }，
      播放器只寫一套、四種都能用（bug 面積只有四分之一）。
        · 問題與解決 → 兩個框（Problem／Solution）
        · 因果關係   → 每個 cause 一格，把 effect 放進去（一格一張）
        · 事件排序   → 格子就是 1,2,3…（一格一張）
        · 比較對照   → Venn 圖的三塊（只有左／兩邊都有／只有右）

   ⚠ 一律「點一下選、再點一下放」，不用 HTML5 drag & drop：
      學生大多在 iPad 上，原生拖曳在觸控上又難按又常失效（v385 吉祥物也踩過拖曳的坑）。
   ══════════════════════════════════════════════════════════════════════════ */

const RS_KIND_META = {
  'problem-solution': { ico: '🧩', en: 'Problem & Solution', zh: '問題與解決',
    tip: '把每一張句子卡放到「問題」或「解決方法」' },
  'cause-effect':     { ico: '⚡', en: 'Cause & Effect', zh: '因果關係',
    tip: '左邊是原因，把它造成的結果放到右邊' },
  'sequence':         { ico: '🔢', en: 'Sequencing', zh: '事件排序',
    tip: '照故事發生的先後，把事件放進 1、2、3…' },
  'compare-contrast': { ico: '⚖️', en: 'Compare & Contrast', zh: '比較對照',
    tip: '只有左邊有的放左圈、只有右邊有的放右圈、兩邊都有的放中間' },
};
/* v812：閱讀路線新增的六種（找證據、寫摘要、預測、故事元素、詩的寫法、押韻）——資料在 reading-path.js，一樣是卡片放進格子 */
if (window.ReadingPath) window.ReadingPath.NEW.forEach(k => { RS_KIND_META[k] = window.ReadingPath.SKILLS[k]; });
const RS_TONES = ['rs-tone-a', 'rs-tone-b', 'rs-tone-c', 'rs-tone-d'];

function rsChips(b) {
  return ((b && b.chips) || []).filter(c => c && String(c.text || '').trim());
}
/* v816 🖍️ 畫出你看到的：整個單元都是畫面 → 走 VisualizePlayer */
function rsDraw(item) {
  const l = ((item && item.rsBlocks) || []).filter(Boolean);
  return l.length > 0 && l.every(b => b.kind === 'visualize');
}
function rsBlocks(item) {
  /* 只算「有字」的卡片：老師編到一半存檔會留下空白卡，
     算進去的話學生會看到一張放不進任何格子的空卡（永遠過不了關）。 */
  return ((item && item.rsBlocks) || [])
    .map(b => (b && rsChips(b).length !== ((b.chips || []).length) ? { ...b, chips: rsChips(b) } : b))
    .filter(b => {
      if (b && b.kind === 'visualize') return rsDraw(item) && (b.chips || []).length >= 1;   // 跟卡片題混在一起就不出（編輯器也不給混）
      if (!b || !RS_KIND_META[b.kind] || (b.chips || []).length < 2) return false;
      const zs = (b.zones || []).filter(z => z && z.id);
      if (zs.length < 2) return false;
      // 因果／排序是「一格一張」——格子比卡片少的話，學生永遠放不完＝卡死沒有出口
      if (b.kind === 'cause-effect' || b.kind === 'sequence') return zs.length >= b.chips.length;
      return b.chips.every(c => zs.some(z => z.id === c.zone));
    });
}
function rsChipTotal(item) {
  return rsBlocks(item).reduce((n, b) => n + b.chips.length, 0);
}

/* v386: 「再看一次文章」抽屜——閱讀技巧、選擇題、閱讀簡答共用。
   compact=true 只給一顆小 📖（放在標題列），否則是置中的一條按鈕。 */
function QmPassageDrawer({ text, title, compact }) {
  const [open, setOpen] = useQM(false);
  const body = String(text || '').trim();
  if (!body) return null;
  return (
    <>
      {compact
        ? <button className="rs-mini" onClick={() => setOpen(true)} title="再看一次文章">📖</button>
        : <div className="qm-read-row"><button className="qm-read-btn" onClick={() => setOpen(true)}>📖 看文章 Read the passage</button></div>}
      {open && (
        <div className="rs-pass-back" onClick={() => setOpen(false)}>
          <div className="rs-pass" onClick={e => e.stopPropagation()}>
            <div className="rs-pass-head">
              <span>📖 {title || 'Passage'}</span>
              <button className="rs-pass-x" onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="rs-pass-body">{body}</div>
          </div>
        </div>
      )}
    </>
  );
}

function ReadingSkillIntro({ item, prog, onStart }) {
  const blocks = rsBlocks(item);
  const done = prog && prog.done;
  const pct = (prog && prog.score != null && prog.total) ? Math.round(prog.score / prog.total * 100) : null;
  if (rsDraw(item)) return (
    <div className="qm-intro">
      <div className="qm-intro-icon">🖍️</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{rsChipTotal(item)} 張圖 · 不打分數</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>📖</span><span>先讀一小段，閉上眼睛想一想畫面</span></div>
        <div className="qm-intro-rule-row"><span>🖍️</span><span>把看到的畫出來——<b>畫得漂不漂亮沒關係</b>，有畫到文章說的就好</span></div>
        <div className="qm-intro-rule-row"><span>✏️</span><span>最後用英文寫一句：你畫了什麼？</span></div>
      </div>
      {done && <div className="qm-intro-done">✓ 已經交給老師了</div>}
      <div className="qm-intro-btns"><button className="qm-btn primary" onClick={onStart}>{done ? '再畫一次 →' : '開始畫 · Start →'}</button></div>
    </div>
  );
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">🔍</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{blocks.length} 種閱讀技巧 · 共 {rsChipTotal(item)} 張卡片</div>
      <div className="rs-intro-list">
        {blocks.map((b, i) => {
          const m = RS_KIND_META[b.kind];
          return (
            <div key={b.id || i} className="rs-intro-row">
              <span className="rs-intro-n">{i + 1}</span>
              <span className="rs-intro-ico">{m.ico}</span>
              <span className="rs-intro-txt"><b>{m.en}</b><em>{m.zh}</em></span>
              <span className="rs-intro-cnt">{b.chips.length} 張</span>
            </div>
          );
        })}
      </div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>👆</span><span>點一張卡片，再點你要放的格子——放錯了再點卡片就拿回來</span></div>
        <div className="qm-intro-rule-row"><span>✅</span><span>全部放完按「檢查答案」，放對的會鎖起來、放錯的退回來重想</span></div>
        <div className="qm-intro-rule-row"><span>💯</span><span>分數只算<b>第一次檢查</b>放對幾張，慢慢想再按比較划算</span></div>
      </div>
      {done && pct != null && <div className="qm-intro-done">✓ 上次 {pct} 分</div>}
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>開始練習 · Start →</button>
      </div>
    </div>
  );
}

/* Venn 圖：用 preserveAspectRatio="none" 讓兩個橢圓跟著容器拉伸，
   不管卡片多高，圈圈永遠包得住裡面的內容（不用算高度）。
   手機版（CSS）會把 svg 收起來、三塊改成上下堆疊的彩色卡。 */
function RsVennArt() {
  return (
    <svg className="rs-venn-art" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <ellipse cx="32" cy="50" rx="34" ry="48" className="rs-venn-l"/>
      <ellipse cx="68" cy="50" rx="34" ry="48" className="rs-venn-r"/>
    </svg>
  );
}

/* ══ v816 🖍️ 畫出你看到的（Visualize）══
   一個畫面一頁：讀原文 → 畫（沿用考卷的畫板）→ 對照文章打勾 → 寫一句英文。不打分，老師在後台看畫。
   ⚠ 畫到一半離開不能不見：每一筆都存草稿（這台裝置），交出去才清掉。
   ⚠ 圖傳到學生自己的資料夾（跟上傳作業同一條路）；存在 progress 的 draws，不用 files——files 會讓老師一直看到「待批改」。 */
const VZ_WORDS = 5;
const vzCount = (s) => (String(s || '').match(/[A-Za-z][A-Za-z'’-]*/g) || []).length;
function VisualizePlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const scenes = useQMM(() => rsBlocks(item).flatMap(b => b.chips), [item]);
  const u = window._currentUser, key = 'alan-viz:' + ((u && u.uid) || 'anon') + ':' + progressKey;
  const teacher = !!(window.isAdminUser && window.isAdminUser(u));
  const [work, setWork] = useQM(() => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { return {}; } });   // { 畫面 id: { img, line, see } }
  const [i, setI]       = useQM(0);
  const [step, setStep] = useQM('draw');     // draw → show（看全部）→ done
  const [busy, setBusy] = useQM('');
  const [err, setErr]   = useQM('');
  useQME(() => { try { localStorage.setItem(key, JSON.stringify(work)); } catch (e) { /* 空間不夠：這次照樣能交，只是離開會不見 */ } }, [work]);
  const c = scenes[Math.min(i, scenes.length - 1)], w = (c && work[c.id]) || {};
  const put = (x) => setWork(o => ({ ...o, [c.id]: { ...(o[c.id] || {}), ...x } }));
  const ok = (x) => !!(x && x.img) && vzCount(x.line) >= VZ_WORDS;
  const say = (t) => { try { (window.speakTTS || window.speakText)(t, { lang: 'en-US', rate: 0.85 }); } catch (e) {} };
  const goTo = (n) => { setI(n); setStep('draw'); try { window.scrollTo(0, 0); } catch (e) {} };

  const submit = async () => {
    if (busy) return;
    setErr(''); const draws = [];
    try {
      for (let k = 0; k < scenes.length; k++) {
        const x = work[scenes[k].id] || {}; let url = '';
        if (!teacher) {
          if (!u || !window.uploadSubmissionPhoto) throw new Error('要先登入才能交給老師');
          setBusy(`傳送中 ${k + 1} / ${scenes.length}`);
          const blob = await (await fetch(x.img)).blob();
          url = await window.uploadSubmissionPhoto(u.uid, progressKey, blob, 'viz_' + k);
        }
        draws.push({ u: url, t: String(x.line || '').trim().slice(0, 300), q: scenes[k].text.slice(0, 200) });
      }
    } catch (e) { setBusy(''); setErr('沒有傳成功，你的畫還在。請檢查網路，再按一次。' + (/登入/.test(String(e && e.message)) ? '（要先登入）' : '')); return; }
    saveQuizModeCompletion(progressKey, item, { doneCount: scenes.length, score: null, total: scenes.length, extra: teacher ? null : { draws, submittedAt: Date.now() } });
    try { localStorage.removeItem(key); } catch (e) {}
    setBusy(''); setStep('done'); if (window.playSound) window.playSound('complete');
  };

  if (!c) return <div className="qm-player-shell rs-shell"><div className="rs-empty">這個單元還沒有內容，請老師補上。</div></div>;
  const wall = (
    <div className="viz-wall">{scenes.map((s, k) => { const x = work[s.id] || {}; return (
      <figure key={s.id} className="viz-pic">
        {x.img ? <img src={x.img} alt={'第 ' + (k + 1) + ' 張畫'}/> : null}
        <figcaption>{x.line}</figcaption>
        {step === 'show' && <button type="button" className="viz-edit" onClick={() => goTo(k)}>改這一張</button>}
      </figure>); })}</div>
  );
  if (step === 'done') return (
    <QmCelebrate pct={100}>
      <div className="qm-result">
        <div className="qm-result-emoji">🖍️</div>
        <div className="qm-result-cat-title">{item.title}</div>
        <div className="qm-result-pct">{teacher ? '老師預覽：學生按下去就會交給你' : '交給老師了！'}</div>
        {wall}
        <div className="qm-result-btns"><QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/></div>
      </div>
    </QmCelebrate>
  );
  const last = i + 1 >= scenes.length, miss = !w.img ? '先畫圖' : vzCount(w.line) < VZ_WORDS ? `再寫一句（至少 ${VZ_WORDS} 個字）` : '';
  return (
    <div className="qm-player-shell rs-shell">
      <div className="qm-player-head">
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={onBack}><window.Icon name="close" size={16}/></button>
        <div className="qm-player-bar-wrap"><div className="qm-player-bar"><div className="qm-player-fill" style={{ width: (step === 'show' ? 100 : i / scenes.length * 100) + '%' }}/></div></div>
        <span className="qm-player-counter">{step === 'show' ? '看一次' : `第 ${i + 1} / ${scenes.length} 張`}</span>
        <QmPassageDrawer text={item.rsPassage} title={item.title} compact/>
      </div>
      {step === 'show' ? (
        <>
          <div className="viz-h">這是你的畫，看一次再交給老師</div>
          {wall}
          {err && <div className="rs-fb bad">{err}</div>}
          <div className="rs-foot"><button className="qm-btn primary" disabled={!!busy || !scenes.every(s => ok(work[s.id]))} onClick={submit}>{busy || '交給老師 →'}</button></div>
        </>
      ) : (
        <>
          <div className="viz-read">
            <div className="viz-read-top"><span>📖 讀這一段，想一想畫面</span><button type="button" className="viz-say" onClick={() => say(c.text)} aria-label="唸給我聽">🔊</button></div>
            <p>{c.text}</p>
            {c.why && <div className="viz-ask">{c.why}</div>}
          </div>
          <div className="viz-work">
          <ExamDrawPad key={c.id} value={w.img || ''} onChange={v => put({ img: v })}/>
          <div className="viz-tell">
          {(c.see || []).length > 0 && (
            <div className="viz-see">
              <span>文章有說到這些，畫到的打勾：</span>
              {c.see.map(s => { const on = (w.see || []).includes(s); return (
                <button key={s} type="button" aria-pressed={on} className={'viz-tick' + (on ? ' on' : '')} onClick={() => put({ see: on ? w.see.filter(y => y !== s) : (w.see || []).concat(s) })}>{on ? '✓ ' : ''}{s}</button>); })}
            </div>
          )}
          <label className="viz-line">用英文寫一句：你畫了什麼？
            <textarea rows={2} value={w.line || ''} onChange={e => put({ line: e.target.value })} placeholder="I drew … because the text says …" autoCapitalize="sentences"/>
          </label>
          <div className="rs-foot">
            {i > 0 && <button className="qm-btn secondary" onClick={() => goTo(i - 1)}>← 上一張</button>}
            <button className="qm-btn primary" disabled={!!miss} onClick={() => { if (!last) goTo(i + 1); else { setStep('show'); try { window.scrollTo(0, 0); } catch (e) {} } }}>{miss || (last ? '看我的畫 →' : '下一張 →')}</button>
          </div>
          </div>
          </div>
        </>
      )}
    </div>
  );
}

function ReadingSkillPlayer(props) { return rsDraw(props.item) ? <VisualizePlayer {...props}/> : <ReadingCardPlayer {...props}/>; }
function ReadingCardPlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const blocks = useQMM(() => rsBlocks(item), [item]);
  const totalChips = useQMM(() => blocks.reduce((n, b) => n + b.chips.length, 0), [blocks]);

  const [bi, setBi]       = useQM(0);
  const [place, setPlace] = useQM({});     // chipId -> zoneId（'' 或沒有這個 key ＝ 還在下面的置物區）
  const [lock, setLock]   = useQM({});     // chipId -> true（已經判定正確，鎖住不能動）
  const [sel, setSel]     = useQM(null);   // 目前選起來的卡片 id
  const [checks, setChecks] = useQM(0);    // 這一塊按了幾次「檢查答案」
  const [bad, setBad]     = useQM([]);     // 上一次檢查放錯的卡片（下面會列出提示）
  const [revealed, setRevealed] = useQM(false);
  const [say, setSay]     = useQM(false);  // 🔊 選卡片時唸出來
  const [done, setDone]   = useQM(false);
  const [shake, setShake] = useQM(0);

  /* 成績用 ref 累計：最後一塊做完要「馬上」拿到總分存檔，
     用 state 的話這一輪還讀不到剛剛 setBank 的值。 */
  const bankRef = React.useRef({ correct: 0, wrong: [] });
  const bankedRef = React.useRef(false);   // 這一塊的分數記過了沒（比 checks 可靠：state 是非同步的）
  useQME(() => { bankRef.current = { correct: 0, wrong: [] }; bankedRef.current = false; }, [item && item.id]);

  const biC   = Math.min(bi, Math.max(0, blocks.length - 1));   // 夾住：blocks 若中途變少，別讓進度條爆表
  const block = blocks[biC];
  const kind  = block ? block.kind : '';
  const meta  = RS_KIND_META[kind] || RS_KIND_META['problem-solution'];
  const single = kind === 'cause-effect' || kind === 'sequence';   // 一格只能放一張

  // 每一塊進場打亂一次；同一塊重繪不會再亂（不然放到一半卡片會跳位）
  const chipKey = ((block && block.chips) || []).map(c => c && c.id).join('|');
  const order = useQMM(
    () => shuffleArr(((block && block.chips) || []).map(c => c.id)),
    [chipKey]
  );
  const chipOf = useQMM(() => {
    const m = {};
    ((block && block.chips) || []).forEach(c => { m[c.id] = c; });
    return m;
  }, [chipKey]);
  const zoneLabel = (zid) => {
    const z = ((block && block.zones) || []).find(x => x.id === zid);
    return z ? z.label : '';
  };

  const tray   = order.filter(id => !place[id]);
  const placedN = order.length - tray.length;
  const lockedN = order.filter(id => lock[id]).length;
  const beforeN = blocks.slice(0, biC).reduce((n, b) => n + b.chips.length, 0);
  const allRight = order.length > 0 && order.every(id => lock[id]);

  const pickChip = (id) => {
    if (lock[id]) return;
    if (place[id]) {                       // 已經放進格子 → 拿回置物區，並順手選起來（一下就能改放別格）
      setPlace(p => { const n = { ...p }; delete n[id]; return n; });
      setSel(id);
    } else {
      setSel(s => (s === id ? null : id));
    }
    setBad(b => b.filter(x => x !== id));
    if (say && !lock[id] && chipOf[id]) {
      try { (window.speakTTS || window.speakText)(chipOf[id].text, { lang: 'en-US', rate: 0.85 }); } catch (e) {}
    }
  };

  // 一格一張的題型：這一格已經放著「鎖住的正確答案」就不讓動（不然會一格疊兩張）
  const zoneLocked = (zid) => single && order.some(id => lock[id] && place[id] === zid);

  const tapZone = (zid) => {
    if (!sel || zoneLocked(zid)) return;
    setPlace(p => {
      const n = { ...p, [sel]: zid };
      if (single) {                        // 這一格本來有人 → 把他請回置物區（等於交換）
        order.forEach(id => { if (id !== sel && n[id] === zid) delete n[id]; });
      }
      return n;
    });
    setSel(null);
  };

  const check = () => {
    const right = order.filter(id => chipOf[id] && chipOf[id].zone === place[id]);
    const wrong = order.filter(id => right.indexOf(id) < 0);
    if (!bankedRef.current) {              // ⭐ 分數只認第一次，之後怎麼改都不加分
      bankedRef.current = true;
      bankRef.current = {
        correct: bankRef.current.correct + right.length,
        wrong: bankRef.current.wrong.concat(wrong.map(id => {
          const lab = zoneLabel((chipOf[id] || {}).zone) || '';
          return {
            q: (chipOf[id] || {}).text || '',
            // 排序題的格子叫「3」，單獨列在錯題本看不懂 → 補成完整的一句
            answer: kind === 'sequence' ? `${meta.zh}：第 ${lab} 個` : `${meta.zh}：${lab}`,
          };
        })),
      };
    }
    setChecks(c => c + 1);
    setLock(l => { const n = { ...l }; right.forEach(id => { n[id] = true; }); return n; });
    setBad(wrong);
    setPlace(p => { const n = { ...p }; wrong.forEach(id => { delete n[id]; }); return n; });
    setSel(null);
    if (wrong.length) { setShake(s => s + 1); if (window.playSound) window.playSound('wrong'); }
    else if (window.playSound) window.playSound('correct');
  };

  const reveal = () => {
    const n = {}; const l = {};
    order.forEach(id => { n[id] = (chipOf[id] || {}).zone; l[id] = true; });
    setPlace(n); setLock(l); setBad([]); setSel(null); setRevealed(true);
  };

  const nextBlock = () => {
    if (bi + 1 >= blocks.length) {
      const b = bankRef.current;
      saveQuizModeCompletion(progressKey, item, {
        doneCount: totalChips, score: b.correct, total: totalChips || 1, wrongQuestions: b.wrong,
      });
      setDone(true);
      return;
    }
    setBi(i => i + 1);
    bankedRef.current = false;
    setPlace({}); setLock({}); setSel(null); setChecks(0); setBad([]); setRevealed(false); setShake(0);
  };

  const restart = () => {
    bankRef.current = { correct: 0, wrong: [] }; bankedRef.current = false;
    setBi(0); setPlace({}); setLock({}); setSel(null); setChecks(0); setBad([]);
    setRevealed(false); setDone(false); setShake(0);
  };

  if (!blocks.length) {
    return (
      <div className="qm-player-shell rs-shell">
        <div className="qm-player-head">
          <button className="qm-back-btn" aria-label="返回單元列表" onClick={onBack}><window.Icon name="close" size={16}/></button>
        </div>
        <div className="rs-empty">這個單元還沒有題目，請老師補上。</div>
      </div>
    );
  }

  if (done) {
    const b = bankRef.current;
    const pct = Math.round(b.correct / Math.max(1, totalChips) * 100);
    return (
      <QmCelebrate pct={pct}>
        <div className="qm-result">
          <div className="qm-result-emoji">{pct === 100 ? '🏆' : pct >= 80 ? '🎉' : pct >= 60 ? '👍' : '💪'}</div>
          <div className="qm-result-cat-title">{item.title}</div>
          <div className="qm-result-score">
            <span className="qm-result-num">{b.correct}</span>
            <span className="qm-result-denom"> / {totalChips}</span>
          </div>
          <div className="qm-result-pct">第一次就放對 {pct}%</div>
          {b.wrong.length > 0 && (
            <div className="rs-review">
              <div className="rs-review-head">✗ 這 {b.wrong.length} 張第一次放錯了——正確位置是：</div>
              {b.wrong.map((m, i) => (
                <div key={i} className="rs-review-row">
                  <b>{m.q}</b>
                  <span className="rs-review-eq">→</span>
                  <span>{m.answer}</span>
                </div>
              ))}
            </div>
          )}
          <div className="qm-result-btns">
            <button className="qm-btn secondary" onClick={restart}>再試一次</button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
          </div>
        </div>
      </QmCelebrate>
    );
  }

  const chipEl = (id, extraCls) => {
    const c = chipOf[id]; if (!c) return null;
    const cls = 'rs-chip'
      + (sel === id ? ' sel' : '')
      + (lock[id] ? ' locked' : '')
      + (bad.indexOf(id) >= 0 ? ' bad' : '')
      + (extraCls ? ' ' + extraCls : '');
    return (
      <button key={id} className={cls} onClick={() => pickChip(id)} disabled={!!lock[id]}>
        {lock[id] && <span className="rs-chip-tick">✓</span>}
        <span className="rs-chip-tx">{c.text}</span>
      </button>
    );
  };

  const zoneBox = (z, cls) => {
    const inside = order.filter(id => place[id] === z.id);
    return (
      <div
        key={z.id}
        className={'rs-zone' + (cls ? ' ' + cls : '') + (sel && !zoneLocked(z.id) ? ' drop' : '') + (inside.length ? ' has' : '')}
        onClick={() => tapZone(z.id)}
      >
        <div className="rs-zone-head">{z.ico ? <span className="rs-zone-ico">{z.ico}</span> : null}<span>{z.label}</span></div>
        <div className="rs-zone-body">
          {inside.map(id => chipEl(id))}
          {!inside.length && <span className="rs-zone-ph">{sel ? '點這裡放進來' : '點一張卡片再點這裡'}</span>}
        </div>
      </div>
    );
  };

  const board = () => {
    const zones = (block.zones || []);
    if (kind === 'cause-effect') {
      return (
        <div className="rs-ce">
          {zones.map((z, i) => {
            const inside = order.filter(id => place[id] === z.id);
            return (
              <div key={z.id} className="rs-ce-row">
                <div className="rs-ce-cause"><span className="rs-ce-tag">Cause {i + 1}</span>{z.label}</div>
                <div className="rs-ce-arrow">→</div>
                <div className={'rs-ce-slot' + (sel && !zoneLocked(z.id) ? ' drop' : '') + (inside.length ? ' has' : '')}
                  onClick={() => tapZone(z.id)}>
                  {inside.length ? inside.map(id => chipEl(id)) : <span className="rs-zone-ph">Effect：{sel ? '點這裡放' : '放結果'}</span>}
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    if (kind === 'sequence') {
      return (
        <div className="rs-seq">
          {zones.map((z) => {
            const inside = order.filter(id => place[id] === z.id);
            return (
              <div key={z.id} className="rs-seq-row">
                <span className="rs-seq-n">{z.label}</span>
                <div className={'rs-seq-slot' + (sel && !zoneLocked(z.id) ? ' drop' : '') + (inside.length ? ' has' : '')}
                  onClick={() => tapZone(z.id)}>
                  {inside.length ? inside.map(id => chipEl(id)) : <span className="rs-zone-ph">{sel ? '點這裡放' : '第 ' + z.label + ' 件事'}</span>}
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    if (kind === 'compare-contrast') {
      const zl = zones.find(z => z.id === 'left')  || zones[0];
      const zb = zones.find(z => z.id === 'both')  || zones[1];
      const zr = zones.find(z => z.id === 'right') || zones[2];
      return (
        <div className="rs-venn">
          <RsVennArt/>
          <div className="rs-venn-grid">
            {zl && zoneBox(zl, 'rs-v-l')}
            {zb && zoneBox(zb, 'rs-v-b')}
            {zr && zoneBox(zr, 'rs-v-r')}
          </div>
        </div>
      );
    }
    if (kind !== 'problem-solution') return <div className={'rs-zones rs-two' + (zones.length === 3 ? ' rs-three' : zones.length === 4 ? ' rs-four' : '')}>{zones.map((z, i) => zoneBox(z, RS_TONES[i % 4]))}</div>;
    return <div className="rs-zones rs-two">{zones.map(z => zoneBox(z, 'rs-ps-' + z.id))}</div>;
  };

  const hints = bad.map(id => chipOf[id]).filter(c => c && c.why);

  return (
    <div className="qm-player-shell rs-shell">
      <div className="qm-player-head">
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={onBack}><window.Icon name="close" size={16}/></button>
        <div className="qm-player-bar-wrap">
          <div className="qm-player-bar">
            <div className="qm-player-fill" style={{ width: ((beforeN + lockedN) / Math.max(1, totalChips) * 100) + '%' }}/>
          </div>
        </div>
        <span className="qm-player-counter">技巧 {biC + 1} / {blocks.length}</span>
      </div>

      <div className="rs-steps">
        {blocks.map((b, i) => (
          <span key={(b.id || '') + i} className={'rs-step' + (i === biC ? ' on' : '') + (i < biC ? ' past' : '')}>
            {RS_KIND_META[b.kind].ico}
          </span>
        ))}
      </div>

      <div className="rs-head">
        <div className="rs-head-main">
          <div className="rs-head-en">{meta.ico} {meta.en}</div>
          <div className="rs-head-zh">{meta.zh} · {meta.tip}</div>
        </div>
        <div className="rs-head-btns">
          <button className={'rs-mini' + (say ? ' on' : '')} onClick={() => setSay(v => !v)} title="選卡片時唸出來">🔊</button>
          <QmPassageDrawer text={item.rsPassage} title={item.title} compact/>
        </div>
      </div>

      <div className={'rs-board' + (shake ? ' k' + (shake % 2) : '')}>{board()}</div>

      {/* v760：卡片、回饋、檢查鈕包在一起——iPad 橫放的排序放在右欄；其他版面 display:contents 等於沒包 */}
      <div className="rs-side">
      <div className="rs-tray-wrap">
        <div className="rs-tray-lab">
          {tray.length ? `還有 ${tray.length} 張要放` : (allRight ? '全部放對了！' : '都放完了，按下面檢查答案')}
        </div>
        <div className="rs-tray">
          {tray.map(id => chipEl(id))}
          {!tray.length && <span className="rs-tray-empty">✓ 卡片都放完了</span>}
        </div>
      </div>

      {checks > 0 && !allRight && (
        <div className="rs-fb bad">
          <b>{lockedN} 張放對了</b>，還有 {order.length - lockedN} 張退回來了——再想想看。
          {hints.length > 0 && (
            <ul className="rs-fb-hints">
              {hints.map((c, i) => <li key={i}><b>{c.text}</b> — {c.why}</li>)}
            </ul>
          )}
        </div>
      )}
      {allRight && (
        <div className="rs-fb good">
          {revealed ? '答案在上面了，讀一次再繼續。' : (checks === 1 ? '🎉 一次就全對！' : '✓ 全部放對了！')}
        </div>
      )}

      <div className="rs-foot">
        {!allRight && (
          <button className="qm-btn primary" disabled={tray.length > 0} onClick={check}>
            {tray.length > 0 ? `還有 ${tray.length} 張沒放` : '檢查答案'}
          </button>
        )}
        {!allRight && checks >= 2 && (
          <button className="qm-btn secondary" onClick={reveal}>看答案</button>
        )}
        {allRight && (
          <button className="qm-btn primary" onClick={nextBlock}>
            {bi + 1 >= blocks.length ? '完成 · 看成績 →' : '下一個技巧 →'}
          </button>
        )}
      </div>
      </div>

    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   v635：刻度排序 scale-line
   ──────────────────────────────────────────────────────────────────────────
   頻率副詞（Always 100%／Often 60–80%／Never 0%）這種「放在 0%～100% 的哪裡」的題目。
   item.scaleWords = [{ id, word, zh, lo, hi }]（lo~hi＝正確範圍，單一數字就 lo=hi）。
   ⚠ 判分放寬 SL_TOL：手指在 iPad 上點不到那麼準，而且 Often／Frequently 本來就重疊。
   ⚠ 一律「點卡片、再點橫條」，不用拖曳（理由同閱讀技巧）。
   ══════════════════════════════════════════════════════════════════════════ */
const SL_TOL = 10;
function slWords(item) {
  const clamp = (n) => Math.max(0, Math.min(100, n));
  return ((item && item.scaleWords) || [])
    .map((w, i) => {
      if (!w) return null;
      let lo = Number(w.lo), hi = (w.hi === '' || w.hi == null) ? lo : Number(w.hi);
      if (!isFinite(lo) || !isFinite(hi)) return null;
      lo = clamp(lo); hi = clamp(hi);
      if (lo > hi) { const t = lo; lo = hi; hi = t; }
      const word = String(w.word || '').trim();
      return word ? { id: w.id || ('sl' + i), word, zh: String(w.zh || '').trim(), lo, hi } : null;
    })
    .filter(Boolean);
}
const slRange = (w) => (w.lo === w.hi ? `${w.lo}%` : `${w.lo}–${w.hi}%`);
const slOk = (w, pct) => pct >= w.lo - SL_TOL && pct <= w.hi + SL_TOL;

function ScaleLineIntro({ item, prog, onStart }) {
  const ws = slWords(item);
  const done = prog && prog.done;
  const pct = (prog && prog.score != null && prog.total) ? Math.round(prog.score / prog.total * 100) : null;
  return (
    <div className="qm-intro">
      <div className="qm-intro-icon">📏</div>
      <div className="qm-intro-title">{item.title}</div>
      <div className="qm-intro-meta">{ws.length} 個詞 · 放到 0%～100% 的刻度上</div>
      <div className="qm-intro-rules">
        <div className="qm-intro-rule-row"><span>👆</span><span>點一張單字卡，再點上面那條線——放在你覺得「大概幾 %」的地方</span></div>
        <div className="qm-intro-rule-row"><span>🎯</span><span>不用放得很準，<b>大概對就算對</b>；放錯的會退回來重想</span></div>
        <div className="qm-intro-rule-row"><span>💯</span><span>分數只算<b>第一次檢查</b>放對幾張</span></div>
      </div>
      {done && pct != null && <div className="qm-intro-done">✓ 上次 {pct} 分</div>}
      <div className="qm-intro-btns">
        <button className="qm-btn primary" onClick={onStart}>開始練習 · Start →</button>
      </div>
    </div>
  );
}

function ScaleLinePlayer({ item, progressKey, onBack, onBackToTasks, onNextTask }) {
  const words = useQMM(() => slWords(item), [item]);
  const total = words.length;
  const [place, setPlace] = useQM({});     // id -> 0~100
  const [lock, setLock]   = useQM({});
  const [sel, setSel]     = useQM(null);
  const [checks, setChecks] = useQM(0);
  const [bad, setBad]     = useQM([]);
  const [revealed, setRevealed] = useQM(false);
  const [say, setSay]     = useQM(false);
  const [done, setDone]   = useQM(false);
  const [shake, setShake] = useQM(0);
  const bankRef = React.useRef({ correct: 0, wrong: [] });
  const bankedRef = React.useRef(false);
  const barRef = React.useRef(null);
  useQME(() => { bankRef.current = { correct: 0, wrong: [] }; bankedRef.current = false; }, [item && item.id]);

  const key = words.map(w => w.id).join('|');
  const order = useQMM(() => shuffleArr(words.map(w => w.id)), [key]);
  const wOf = useQMM(() => { const m = {}; words.forEach(w => { m[w.id] = w; }); return m; }, [key, words]);

  const tray = order.filter(id => place[id] == null);
  const lockedN = order.filter(id => lock[id]).length;
  const allRight = order.length > 0 && order.every(id => lock[id]);

  const pickChip = (id) => {
    if (lock[id]) return;
    if (place[id] != null) {
      setPlace(p => { const n = { ...p }; delete n[id]; return n; });
      setSel(id);
    } else setSel(s => (s === id ? null : id));
    setBad(b => b.filter(x => x !== id));
    if (say && wOf[id]) { try { (window.speakTTS || window.speakText)(wOf[id].word, { lang: 'en-US', rate: 0.85 }); } catch (e) {} }
  };

  const tapBar = (e) => {
    if (!sel || !barRef.current) return;
    const r = barRef.current.getBoundingClientRect();
    if (!r.width) return;
    const pct = Math.max(0, Math.min(100, Math.round((e.clientX - r.left) / r.width * 100)));
    setPlace(p => ({ ...p, [sel]: pct }));
    setSel(null);
  };

  const check = () => {
    const right = order.filter(id => place[id] != null && slOk(wOf[id], place[id]));
    const wrong = order.filter(id => right.indexOf(id) < 0);
    if (!bankedRef.current) {
      bankedRef.current = true;
      bankRef.current = {
        correct: bankRef.current.correct + right.length,
        wrong: bankRef.current.wrong.concat(wrong.map(id => ({ q: wOf[id].word, answer: `約 ${slRange(wOf[id])}` }))),
      };
    }
    setChecks(c => c + 1);
    setLock(l => { const n = { ...l }; right.forEach(id => { n[id] = true; }); return n; });
    setBad(wrong);
    setPlace(p => { const n = { ...p }; wrong.forEach(id => { delete n[id]; }); return n; });
    setSel(null);
    if (wrong.length) { setShake(s => s + 1); if (window.playSound) window.playSound('wrong'); }
    else if (window.playSound) window.playSound('correct');
  };

  const reveal = () => {
    const n = {}; const l = {};
    order.forEach(id => { n[id] = Math.round((wOf[id].lo + wOf[id].hi) / 2); l[id] = true; });
    setPlace(n); setLock(l); setBad([]); setSel(null); setRevealed(true);
  };

  const finish = () => {
    const b = bankRef.current;
    saveQuizModeCompletion(progressKey, item, { doneCount: total, score: b.correct, total: total || 1, wrongQuestions: b.wrong });
    setDone(true);
  };
  const restart = () => {
    bankRef.current = { correct: 0, wrong: [] }; bankedRef.current = false;
    setPlace({}); setLock({}); setSel(null); setChecks(0); setBad([]); setRevealed(false); setDone(false); setShake(0);
  };

  if (!total) {
    return (
      <div className="qm-player-shell rs-shell">
        <div className="qm-player-head">
          <button className="qm-back-btn" aria-label="返回單元列表" onClick={onBack}><window.Icon name="close" size={16}/></button>
        </div>
        <div className="rs-empty">這個單元還沒有題目，請老師補上。</div>
      </div>
    );
  }

  if (done) {
    const b = bankRef.current;
    const pct = Math.round(b.correct / Math.max(1, total) * 100);
    return (
      <QmCelebrate pct={pct}>
        <div className="qm-result">
          <div className="qm-result-emoji">{pct === 100 ? '🏆' : pct >= 80 ? '🎉' : pct >= 60 ? '👍' : '💪'}</div>
          <div className="qm-result-cat-title">{item.title}</div>
          <div className="qm-result-score">
            <span className="qm-result-num">{b.correct}</span>
            <span className="qm-result-denom"> / {total}</span>
          </div>
          <div className="qm-result-pct">第一次就放對 {pct}%</div>
          {b.wrong.length > 0 && (
            <div className="rs-review">
              <div className="rs-review-head">✗ 這 {b.wrong.length} 個第一次放錯了——正確位置是：</div>
              {b.wrong.map((m, i) => (
                <div key={i} className="rs-review-row"><b>{m.q}</b><span className="rs-review-eq">→</span><span>{m.answer}</span></div>
              ))}
            </div>
          )}
          <div className="qm-result-btns">
            <button className="qm-btn secondary" onClick={restart}>再試一次</button>
            <QmDoneNavBtns onBack={onBack} onBackToTasks={onBackToTasks} onNextTask={onNextTask}/>
          </div>
        </div>
      </QmCelebrate>
    );
  }

  /* 已放的卡片：照位置排序，擠在一起的錯開到不同層（避免字疊字） */
  const placed = order.filter(id => place[id] != null).sort((a, b) => place[a] - place[b]);
  const laneLast = [];
  const laneOf = {};
  placed.forEach(id => {
    let l = 0;
    while (laneLast[l] != null && place[id] - laneLast[l] < 17) l++;
    laneLast[l] = place[id]; laneOf[id] = l;
  });
  const lanes = Math.max(1, laneLast.length);
  const ticks = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  const chipBtn = (id) => (
    <button key={id} className={'rs-chip' + (sel === id ? ' sel' : '')} onClick={() => pickChip(id)}>
      <span className="rs-chip-tx">{wOf[id].word}</span>
    </button>
  );

  return (
    <div className="qm-player-shell rs-shell">
      <div className="qm-player-head">
        <button className="qm-back-btn" aria-label="返回單元列表" onClick={onBack}><window.Icon name="close" size={16}/></button>
        <div className="qm-player-bar-wrap">
          <div className="qm-player-bar"><div className="qm-player-fill" style={{ width: (lockedN / Math.max(1, total) * 100) + '%' }}/></div>
        </div>
        <span className="qm-player-counter">{lockedN} / {total}</span>
      </div>

      <div className="rs-head">
        <div className="rs-head-main">
          <div className="rs-head-en">📏 {item.title}</div>
          <div className="rs-head-zh">點一張卡片，再點線上的位置：左邊 0%（完全沒有）→ 右邊 100%（每一次）</div>
        </div>
        <div className="rs-head-btns">
          <button className={'rs-mini' + (say ? ' on' : '')} onClick={() => setSay(v => !v)} title="選卡片時唸出來">🔊</button>
        </div>
      </div>

      <div className={'rs-board sl-board' + (shake ? ' k' + (shake % 2) : '')}>
        <div className="sl-wrap" style={{ '--sl-lanes': lanes }}>
          <div className="sl-pins" style={{ height: lanes * 40 + 6 }}>
            {placed.map(id => {
              const w = wOf[id];
              return (
                <button key={id}
                  className={'sl-pin' + (lock[id] ? ' locked' : '') + (sel === id ? ' sel' : '')}
                  style={{ left: place[id] + '%', bottom: laneOf[id] * 40 }}
                  disabled={!!lock[id]} onClick={() => pickChip(id)}>
                  <span className="sl-pin-w">{lock[id] ? '✓ ' : ''}{w.word}</span>
                  {lock[id] && <span className="sl-pin-r">{slRange(w)}</span>}
                  <i className="sl-pin-stem"/>
                </button>
              );
            })}
          </div>
          <div ref={barRef} className={'sl-bar' + (sel ? ' drop' : '')} onClick={tapBar}>
            {ticks.map(t => <i key={t} className={'sl-tick' + (t % 50 === 0 ? ' big' : '')} style={{ left: t + '%' }}/>)}
            {!placed.length && <span className="sl-ph">{sel ? '點這條線放進來' : '先點下面一張卡片'}</span>}
          </div>
          <div className="sl-labels">
            {[0, 25, 50, 75, 100].map(t => <span key={t} style={{ left: t + '%' }}>{t}%</span>)}
          </div>
        </div>
      </div>

      <div className="rs-tray-wrap">
        <div className="rs-tray-lab">
          {tray.length ? `還有 ${tray.length} 張要放` : (allRight ? '全部放對了！' : '都放完了，按下面檢查答案')}
        </div>
        <div className="rs-tray">
          {tray.map(id => chipBtn(id))}
          {!tray.length && <span className="rs-tray-empty">✓ 卡片都放完了</span>}
        </div>
      </div>

      {checks > 0 && !allRight && (
        <div className="rs-fb bad">
          <b>{lockedN} 張放對了</b>，還有 {order.length - lockedN} 張退回來了——再想想看。
          {bad.length > 0 && (
            <ul className="rs-fb-hints">
              {bad.map(id => <li key={id}><b>{wOf[id].word}</b>{wOf[id].zh ? ` — ${wOf[id].zh}` : ''}</li>)}
            </ul>
          )}
        </div>
      )}
      {allRight && (
        <div className="rs-fb good">
          {revealed ? '答案在線上了，看一次再繼續。' : (checks === 1 ? '🎉 一次就全對！' : '✓ 全部放對了！')}
        </div>
      )}

      <div className="rs-foot">
        {!allRight && (
          <button className="qm-btn primary" disabled={tray.length > 0} onClick={check}>
            {tray.length > 0 ? `還有 ${tray.length} 張沒放` : '檢查答案'}
          </button>
        )}
        {!allRight && checks >= 2 && <button className="qm-btn secondary" onClick={reveal}>看答案</button>}
        {allRight && <button className="qm-btn primary" onClick={finish}>完成 · 看成績 →</button>}
      </div>
    </div>
  );
}

Object.assign(window, { ExamPlayer, TeacherLog, ReadingSkillPlayer, ScaleLinePlayer, ScaleLineIntro, slWords, ReadingSkillIntro, rsBlocks, rsChipTotal, QmPassageDrawer, LessonPlayer, GroupResViewer, GroupResEditor, DefMatchPlayer, DefMatchIntro, SpellingPlayer, SpellingIntro, QuizModeBlocks, QuizModeCategoryView, QuizModePlayer, getItemQuestions, getQuizItems, generateListeningQuestions, loadQMProg, getQuizItemTotal, CAT_ICONS, WritingPracticePlayer, TypeAnswerPlayer, ShortAnswerPlayer, SyllableDivPlayer, WordSortPlayer, EssayPlayer, StoryMountainPlayer, CircleAnswerPlayer, CircleAnswerIntro, ClozePlayer, ClozeIntro, UploadHomeworkPlayer, GuidedReadingPlayer, GuidedReadingIntro, WeeklyContactBook, TodayTasks, TodayPlan, WeekLine, SchoolWeekCard, GuideFlow, wgPlan, wgFin, swkRows, GrowthReport, GrowthInlineCard, WeekSummaryTiles, WeekHero, qmTypeRank, qmItemRank, QM_TYPE_ORDER, qmGroupByArticle, qmShortLabel, CopyWeeksDialog, qmTypeZh: (t) => QM_TYPE_ZH[t] || '' });
