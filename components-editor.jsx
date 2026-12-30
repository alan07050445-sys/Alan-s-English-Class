// components-editor.jsx — Editor modal for adding/editing items

const { useState: useS, useEffect: useE } = React;

/* 🔴 v461（Alan：「所有的一鍵生成，我滑鼠點到視窗外面就直接跳出來，我剛剛打的都消失了」）
   這些是長表單（貼單字、寫特別要求、校稿逐題改），點一下背景就把人家打的東西整批丟掉，
   代價完全不對等。改成：**背景點下去不關閉**，只讓視窗輕輕晃一下，告訴你「要關請按 ✕」。
   ⚠ 一定要同時保留 ✕ 與「取消」兩個明確的出口，不然會變成關不掉。 */
function useModalNudge() {
  const [on, setOn] = useS(false);
  const t = React.useRef(null);
  React.useEffect(() => () => clearTimeout(t.current), []);
  const nudge = () => { setOn(true); clearTimeout(t.current); t.current = setTimeout(() => setOn(false), 420); };
  return [on ? ' modal-nudge' : '', nudge];
}

/* ══ v751（Alan：「G6 昨天建立的 The Horse Healer 怎麼不見了」）══════════════
   出好的題目在按「建立」之前只活在記憶體裡：按 ✕、取消、重新整理、分頁被收掉就整批沒了。
   → 一出好就留底在這台裝置；關閉前先問；離開網頁前瀏覽器先問；下次打開同一個視窗可以接回來。
   按下建立（交給存檔那條路，那邊另外有留底）才丟掉。 */
const GEN_KEEP_KEY = 'alan.genKeep.v1';
const GEN_KEEP_MS = 14 * 24 * 3600 * 1000;
function gkLoad() {
  try { const a = JSON.parse(localStorage.getItem(GEN_KEEP_KEY) || '[]');
        return Array.isArray(a) ? a.filter(e => e && e.id && e.data && Date.now() - (e.t || 0) < GEN_KEEP_MS) : []; }
  catch (e) { return []; }
}
function gkStore(list) {
  try { if (list.length) localStorage.setItem(GEN_KEEP_KEY, JSON.stringify(list)); else localStorage.removeItem(GEN_KEEP_KEY); return true; }
  catch (e) { return false; }
}
function gkPut(entry) {
  const list = gkLoad().filter(e => e.id !== entry.id).concat([entry]).slice(-12);
  /* 空間不夠就從最舊的丟起，最新這一份優先 */
  while (list.length) { if (gkStore(list)) return true; if (list.length === 1) return false; list.shift(); }
  return false;
}
function gkDrop(id) { gkStore(gkLoad().filter(e => e.id !== id)); }
window.__genOpen = window.__genOpen || {};
window.genUnsaved = () => Object.keys(window.__genOpen).some(k => window.__genOpen[k]);

function useGenKeep(kind, { open, has, busy, title, data, apply }) {
  const slot = kind + ':' + (window.__siteGrade || '');
  const idRef = React.useRef('');
  /* armed：這一次打開之後看過「還沒有結果」才開始寫——重新打開的第一個畫面還是上一次的舊內容 */
  const armed = React.useRef(false);
  const last = React.useRef('');
  const [saved, setSaved] = useS([]);
  const [stored, setStored] = useS(true);
  useE(() => {
    if (!open) return;
    idRef.current = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    armed.current = false; last.current = '';
    setSaved(gkLoad().filter(e => e.slot === slot).reverse());
  }, [open]);
  useE(() => {
    if (!open) return;
    if (!has) { armed.current = true; return; }
    if (!armed.current) return;
    const body = JSON.stringify(data);
    if (body === last.current) return;
    last.current = body;
    setStored(gkPut({ id: idRef.current, slot, t: Date.now(), title: title || '', data: JSON.parse(body) }));
  });
  useE(() => {
    window.__genOpen[kind] = !!(open && (has || busy));
    return () => { window.__genOpen[kind] = false; };
  }, [open, has, busy]);
  return {
    saved: (has || busy) ? [] : saved,
    close(onClose) {
      if (has) {
        if (!window.confirm(stored
          ? '出好的內容還沒建立。\n關掉的話會先留底，下次打開這個視窗可以接回來。\n\n確定要關掉嗎？'
          : '出好的內容還沒建立，而且這台瀏覽器空間不夠、沒辦法留底。\n關掉就沒了，確定嗎？')) return;
      } else if (busy) {
        if (!window.confirm('AI 還在出題，現在關掉的話這一次的內容就沒了。\n\n確定要關掉嗎？')) return;
      }
      window.__genOpen[kind] = false;
      onClose();
    },
    done() { armed.current = false; gkDrop(idRef.current); window.__genOpen[kind] = false; },
    restore(entry) {
      idRef.current = entry.id; armed.current = true; last.current = '';
      setSaved(x => x.filter(e => e.id !== entry.id));
      apply(entry.data);
    },
    discard(entry) {
      if (!window.confirm(`確定不要「${entry.title || '沒取名'}」這一份嗎？刪掉就找不回來了。`)) return;
      gkDrop(entry.id); setSaved(x => x.filter(e => e.id !== entry.id));
    },
  };
}
/* v752：接回舊的內容時，截止日已經過了就不要照抄（學生一拿到就逾期）——保留視窗剛算好的那一天 */
function gkDue(due, set) {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  if (!due || due >= `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`) set(due || '');
}
function GenKeepBar({ keep }) {
  if (!keep.saved.length) return null;
  const when = (t) => { const d = new Date(t); const p = (n) => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  return (
    <div className="gk-bar">
      <b>上次出好、還沒建立的內容</b>
      {keep.saved.slice(0, 3).map(e => (
        <div className="gk-row" key={e.id}>
          <span>{e.title || '（沒取名）'}<em>{when(e.t)}</em></span>
          <button type="button" className="btn primary" onClick={() => keep.restore(e)}>接回來</button>
          <button type="button" className="btn ghost" onClick={() => keep.discard(e)}>不要了</button>
        </div>
      ))}
    </div>
  );
}

/* v377（Alan：「太多 item、太多沒什麼用的功能、也很亂」）
   拉了線上真實資料來看：248 個單元裡，單字卡 72／填空 53／選擇題 28／聽寫 23
   ＝ 這 4 種就佔 71%；其餘 12 種加起來只有 14 次，「圈出答案」一次都沒用過。
   → 一個都不刪（之後想用還在），但把常用的 4 種放最上面，其餘收進「更多題型」。
   zh = 中文名（原本清單一半英文一半中文，掃過去認不出來）。 */
const TYPE_COMMON = ['flashcard', 'fillblank', 'quiz', 'spelling'];
const TYPE_ZH = {
  flashcard: '單字卡', fillblank: '填空', quiz: '選擇題', spelling: '聽寫',
  'writing-practice': 'AI 造句批改', 'type-answer': '打答案', 'guided-reading': '分段閱讀',
  upload: '上傳作業', 'short-answer': '閱讀簡答', cloze: '段落填空', 'def-match': '配對連線', lesson: '教學卡',
  'reading-skill': '閱讀技巧', 'scale-line': '刻度排序',
  essay: '意見文寫作', 'syllable-div': '切音節', 'word-sort': '分類排序',
  'story-mountain': '故事山脈', 'circle-answer': '圈出答案', 'sentence-order': '排順序',   // v462 ①
  exam: '模擬考卷',   // v515 📄
};
const TYPE_OPTIONS = [
  { id: "quiz",      label: "Quiz",       hint: "Build a multiple-choice quiz with explanations" },
  { id: "flashcard", label: "Flashcard",  hint: "自製單字卡組 — 支援圖片搜尋、匯入、三種練習模式" },
  { id: "fillblank",        label: "Fill Blank",       hint: "填空題 — 自訂句子填空，支援主題換色" },
  { id: "writing-practice", label: "Writing Practice", hint: "✍ AI 造句批改 — 學生逐題造句，AI 給星評分" },
  { id: "type-answer",      label: "Type Answer",      hint: "⌨ 看提示打答案 — 例：base form → past tense，老師自訂題目與答案" },
  { id: "spelling",         label: "Spelling 聽寫",     hint: "🔊 聽單字拼出來 — 匯入單字清單，學生聽發音自己拼字，自動批改" },
  { id: "short-answer",     label: "Short Answer",     hint: "📖 閱讀理解短答題 — 貼文章，學生逐題打字回答，AI 批改 0–3 星" },
  { id: "guided-reading",   label: "分段閱讀 📖",       hint: "📖 分段閱讀 — 匯入掃描 PDF（每頁一段）／上傳照片／貼文字，✂ 可自動裁切分段；長文切小段、每讀完一小段馬上答題（選擇＋簡答），小朋友不放空；短文一段搞定。" },
  { id: "syllable-div",     label: "Syllable Cut",     hint: "✂️ 切音節練習 — 輸入單字與切法，學生點擊字母縫隙自己切，系統自動批改" },
  { id: "word-sort",        label: "Word Sort",        hint: "🗂 分類排序 — 設定分類欄位，學生把單字拖進正確欄位，系統自動批改" },
  { id: "essay",            label: "Opinion Essay",    hint: "✍ 意見文寫作 — 學生寫 opinion essay，AI 依照 7 項標準批改（Claim / Reasons / Examples / Explanation / Conclusion / Organization / Grammar）" },
  { id: "story-mountain",   label: "Story Mountain",   hint: "🏔 故事山脈 — 逐步填寫 Introduction → Rising Action → Climax → Falling Action → Resolution，AI 批改結構與文法（10 分制）" },
  { id: "cloze",            label: "Cloze Test",       hint: "📝 段落填空 — 貼入完整文章，用 [答案] 或 [答案](提示) 標記空格，學生一次看整段填空並打字作答" },
  { id: "circle-answer",    label: "Circle Answer",    hint: "⭕ 圈出答案 — 學生點選句子中的正確單字，可選擇再回答分類題" },
  { id: "sentence-order",   label: "Sentence Order",   hint: "🧩 排順序 — 一句話打散成字塊，學生點成正確順序；語序類文法（疑問句、形容詞順序）用這個練最直接" },
  { id: "exam",             label: "Exam Paper",      hint: "📄 模擬考卷 — 把圈選／Word Bank 填空／選擇題／問答串成一份有配分的卷子；交卷才給分，格式照康橋 Formative" },
  { id: "def-match",        label: "配對連線 🔗",       hint: "🔗 配對連線 — 左邊單字、右邊解釋（自動打亂），學生點一點連起來，系統自動批改" },
  { id: "lesson",           label: "教學卡 📘",        hint: "📘 教學卡 — 單元開頭的「先教再練」：這是什麼／什麼時候用／形式表／常見錯誤／老師示範／小試身手" },
  { id: "reading-skill",    label: "閱讀技巧 🔍",       hint: "🔍 閱讀技巧 — 學校會考的 Cause & Effect／Problem & Solution／Sequencing／Compare & Contrast（Venn 圖）。點一下卡片、再點格子放進去，自動批改。" },
  { id: "scale-line",       label: "刻度排序 📏",       hint: "📏 刻度排序 — 把頻率副詞（Always 100%／Often 60–80%／Never 0%）這類詞，放到 0%～100% 的線上。點卡片再點線，放得大概對就算對（前後 10%）。" },
  { id: "upload",           label: "上傳作業 📎",       hint: "📎 紙本作業拍照上傳 — 學生拍照繳交（可多張），老師在後台看照片打分數" },
];

/* ══ v447（Alan：「living in deserts 的分段不見了」）═══════════════════════════
   查線上資料的結果：那一份從來沒有寫進雲端（G3 的 class/data 自 9/11 起就沒被寫過），
   但 Storage 裡留著三組沒人認領的課文照片（9/14 兩組各 11 張、9/15 一組 9 張）——
   也就是「照片都上傳好了、單元卻還沒存」就不見了（重新整理、當掉、或不小心關掉）。
   ⚠ 照片是一上傳就進 Storage，編輯中的段落／題目卻只活在記憶體裡。
   這裡補上「邊改邊留底」：每次改動都寫進 localStorage，下次打開同一週的編輯器時問他要不要接回來。 */
const ED_DRAFT_PREFIX = 'alan-edraft:';
const ED_DRAFT_KEEP_MS = 14 * 24 * 3600 * 1000;
const edDraftKey = (weekId, id) => ED_DRAFT_PREFIX + (weekId || '?') + ':' + (id || 'new');
/* 有沒有東西值得留（空白的新單元不要留底，不然下次會被問「上次有一份沒存到」但裡面什麼都沒有） */
function edDraftHasContent(form) {
  if (!form) return false;
  if (String(form.title || '').trim()) return true;
  return ['grSegments', 'grFinal', 'cards', 'questions', 'pairs', 'saQuestions', 'spellWords', 'defPairs',
          'circleQuestions', 'sortWords', 'sdWords', 'scaleWords', 'steps', 'writingPrompts', 'orderQuestions',
          'sections', 'examMood', 'examKicker']   // v515 📄 模擬考卷
    .some(k => Array.isArray(form[k]) && form[k].length > 0) ||
    !!String(form.passage || form.essayPrompt || form.smPrompt || '').trim();
}
function edDraftSave(weekId, form) {
  try {
    if (!form || !form.id) return;
    if (!edDraftHasContent(form)) { localStorage.removeItem(edDraftKey(weekId, form.id)); return; }
    const body = JSON.stringify({ t: Date.now(), weekId, form });
    if (body.length > 2000000) return;            // 太大就不留（localStorage 會直接爆掉）
    localStorage.setItem(edDraftKey(weekId, form.id), body);
  } catch (e) { /* 無痕模式／容量滿了：留不了底就算了，不能影響編輯 */ }
}
function edDraftClear(weekId, id) {
  try { localStorage.removeItem(edDraftKey(weekId, id)); } catch (e) {}
}
/* 找「這一週還沒存成功」的草稿：id 已經在這一週的單元裡＝存過了，不要再問。 */
/* v637：全部草稿（不分週次、題型）——開機時用來提醒「有一份編輯到一半沒存到」。 */
function edDraftAll() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || k.indexOf(ED_DRAFT_PREFIX) !== 0) continue;
      let d = null;
      try { d = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
      if (!d || !d.form || !d.form.id || !d.weekId) continue;
      if (Date.now() - (d.t || 0) > ED_DRAFT_KEEP_MS) continue;
      out.push(d);
    }
  } catch (e) {}
  return out.sort((a, b) => (b.t || 0) - (a.t || 0));
}
function edDraftFind(weekId, existingIds, type) {
  const out = [];
  try {
    const have = new Set(existingIds || []);
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || k.indexOf(ED_DRAFT_PREFIX) !== 0) continue;
      let d = null;
      try { d = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
      if (!d || !d.form || !d.form.id) continue;
      if (Date.now() - (d.t || 0) > ED_DRAFT_KEEP_MS) { localStorage.removeItem(k); i--; continue; }
      if (d.weekId !== weekId) continue;
      if (have.has(d.form.id)) { localStorage.removeItem(k); i--; continue; }   // 已經存進去了
      if (type && d.form.type !== type) continue;
      out.push(d);
    }
  } catch (e) {}
  return out.sort((a, b) => (b.t || 0) - (a.t || 0));
}
/* 草稿裡有多少東西——講給老師聽的那一句（「11 段課文・8 題」） */
function edDraftSummary(form) {
  const bits = [];
  const n = (a) => (Array.isArray(a) ? a.length : 0);
  if (n(form.grSegments)) bits.push(`${n(form.grSegments)} 段課文`);
  if (n(form.cards)) bits.push(`${n(form.cards)} 張單字卡`);
  if (n(form.questions)) bits.push(`${n(form.questions)} 題`);
  if (n(form.pairs)) bits.push(`${n(form.pairs)} 題`);
  if (n(form.saQuestions)) bits.push(`${n(form.saQuestions)} 題簡答`);
  if (n(form.spellWords)) bits.push(`${n(form.spellWords)} 個聽寫`);
  if (n(form.defPairs)) bits.push(`${n(form.defPairs)} 組配對`);
  if (n(form.grFinal)) bits.push(`${n(form.grFinal)} 題總結`);
  if (n(form.circleQuestions)) bits.push(`${n(form.circleQuestions)} 題找出來`);
  if (n(form.sortWords)) bits.push(`${n(form.sortWords)} 個分類`);
  if (n(form.scaleWords)) bits.push(`${n(form.scaleWords)} 個刻度詞`);
  return bits.join('・') || '還沒有題目';
}

function EditorModal({ open, draft, weekId, cat, catItems,weekItems, groupOptions, onClose, onSave, onDelete }) {
  const [form, setForm] = useS(draft);
  const [moreTypes, setMoreTypes] = useS(false);
  const [setOpen, setSetOpen] = useS(false);   // v836：「其他設定」預設收起來
  useE(() => { setSetOpen(false); }, [open, draft && draft.id]);
  /* v540 📋 貼上整份考卷：null＝沒打開，否則 { text, res } */
  const [pastePaper, setPastePaper] = useS(null);
  /* v607 📚 AI 補上解析：null＝沒在跑，否則 { msg } */
  const [explainBusy, setExplainBusy] = useS(null);
  /* v447：沒存到的編輯，下次打開時接回來 */
  const [recover, setRecover] = useS(null);
  useE(() => {
    if (!open || !draft) { setRecover(null); return; }
    const ids = (weekItems || []).map(x => x && x.id);
    const found = edDraftFind(weekId, ids, draft.type).filter(d => d.form.id !== draft.id);
    setRecover(found[0] || null);
  }, [open, draft && draft.id]);
  useE(() => {
    if (!open || !form) return;
    const t = setTimeout(() => edDraftSave(weekId, form), 700);   // 邊改邊留底（慢一點寫，不要每個鍵盤事件都寫）
    return () => clearTimeout(t);
  }, [form, open]);

  useE(() => { setForm(draft); }, [draft]);
  // 編輯既有單元、而且它不是那 4 種常用題型 → 直接把「更多題型」展開，不然會找不到自己
  useE(() => {
    if (draft && draft.type && TYPE_COMMON.indexOf(draft.type) < 0) setMoreTypes(true);
  }, [draft && draft.type]);

  if (!open || !form) return null;

  const isNew = !!form._isNew;
  const meta = TYPE_OPTIONS.find(t => t.id === form.type) || TYPE_OPTIONS[0];

  const update = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  const extractSrc = (raw) => {
    if (!raw) return raw;
    const m = raw.match(/src\s*=\s*["']([^"']+)["']/i);
    return m ? m[1] : raw;
  };
  const updateEmbed = (v) => update("embed", extractSrc(v.trim()));

  const handleSave = () => {
    if (!form.title?.trim()) { if (!form._isNew) setSetOpen(true); alert('還沒有標題，先幫這份練習取個名字。'); return; }
    // v260: 空單元防呆——存檔時 0 題（學生頁不會顯示），先問一聲；upload 例外（本身就是任務）
    if (form.type !== 'upload' && window.getQuizItems && window.getQuizItems([form]).length === 0) {
      if (!window.confirm('⚠ 這個單元目前是 0 題，儲存後學生頁「不會顯示」它。\n\n（題目清單會標「⚠ 沒有題目」提醒你補題）\n\n仍要儲存嗎？')) return;
    }
    /* v637：草稿不在這裡清了——等雲端真的寫成功才清（app.jsx handleSaveItem 的 onOk）。
       以前這裡一按存檔就清，雲端寫失敗的話內容就兩邊都沒有了。 */
    onSave(form);
  };

  /* ══ v836（Alan：「好，開始改編輯畫面」）：一打開就是題目 ══
     以前要先滑過題型、標題、中文說明、觀念標籤、分組、時長才看得到題目。
     現在：改舊的 → 那些全部收進「其他設定」；新增 → 只先問題型、標題、分組。
     ⚠ 每一欄都還在，只是換位置；存檔的內容完全不變。 */
  const fType = (
          <div className="field">
            <label className="field-label">題型</label>
            <div className="type-picker">
              {TYPE_OPTIONS.filter(o => TYPE_COMMON.indexOf(o.id) >= 0)
                .sort((a, b) => TYPE_COMMON.indexOf(a.id) - TYPE_COMMON.indexOf(b.id))
                .map(opt => (
                  <button key={opt.id}
                    className={'tp-big' + (form.type === opt.id ? " active" : "")}
                    onClick={() => update("type", opt.id)}>
                    {TYPE_ZH[opt.id] || opt.label}
                  </button>
                ))}
            </div>
            <button type="button" className="tp-more-toggle" onClick={() => setMoreTypes(v => !v)}>
              {moreTypes ? '▾ 收起其他題型' : '▸ 更多題型（12 種）'}
            </button>
            {moreTypes && (
              <div className="type-picker tp-more">
                {TYPE_OPTIONS.filter(o => TYPE_COMMON.indexOf(o.id) < 0).map(opt => (
                  <button key={opt.id}
                    className={form.type === opt.id ? "active" : ""}
                    onClick={() => update("type", opt.id)}>
                    {TYPE_ZH[opt.id] || opt.label}
                  </button>
                ))}
              </div>
            )}
            <div className="field-help">{meta.hint}</div>
          </div>
  );
  const fTitle = (
          <div className="field">
            <label className="field-label">標題</label>
            <input
              value={form.title || ""}
              onChange={e => update("title", e.target.value)}
              placeholder="e.g. Animals & Habitats — Set A"
            />
          </div>
  );
  const fZh = (
          <div className="field">
            <label className="field-label">中文說明（選填）</label>
            <input
              value={form.zh || ""}
              onChange={e => update("zh", e.target.value)}
              placeholder="例：20 個本週核心單字"
            />
          </div>
  );
  const fSkill = window.skillsFor && (
            <div className="field">
              <label className="field-label">觀念標籤（選填）</label>
              {(() => {
                /* v792：沒選的時候顯示系統猜的那一個（交卷記紀錄時會自動用它）；
                   已經標了、但不在這一類清單裡的（例：字詞分類裡的單字卡標「字義」）也要列出來，不然看起來像沒標 */
                const auto = window.suggestSkill ? window.suggestSkill(cat, { ...form, skill: '' }) : '';
                const list = window.skillsFor(cat);
                const extra = form.skill && !list.some(([id]) => id === form.skill) ? [[form.skill, (window.skillName && window.skillName(form.skill)) || form.skill]] : [];
                return (
                  <select value={form.skill || ""} onChange={e => update("skill", e.target.value)}>
                    <option value="">{auto ? `— 自動：${(window.skillName && window.skillName(auto)) || auto} —` : '— 不標 —'}</option>
                    {extra.concat(list).map(([id, zh]) => <option key={id} value={id}>{zh}</option>)}
                  </select>
                );
              })()}
              <div className="field-help">之後用來看學生哪個觀念比較弱。不選就用「自動」那一個。</div>
            </div>
          );
  const fGroup = (
          <div className="field">
            <label className="field-label">分組 · Group（文章名，選填）</label>
            <input
              value={form.group || ""}
              onChange={e => update("group", e.target.value)}
              placeholder="例：Emotional Blackmail — 同組單元會收在一起"
              list="qm-group-datalist"
            />
            <datalist id="qm-group-datalist">
              {/* v374(#5): 在某位學生的篩選底下出題時，只列他有的那幾組（groupOptions）；
                  沒有傳進來才退回「整個分類的所有分組」 */}
              {(groupOptions && groupOptions.length
                ? groupOptions
                : Array.from(new Set((catItems || []).map(it => String(it.group || '').trim()).filter(Boolean)))
              ).map(g => <option key={g} value={g}/>)}
            </datalist>
            <div className="field-help">
              學生任務清單與題庫側欄會依這個名字分組；留空＝依標題自動歸戶。
              {groupOptions && groupOptions.length ? `（目前只列出這位學生的 ${groupOptions.length} 組）` : ''}
            </div>
          </div>
  );
  const fDur = (
          <div className="field">
            <label className="field-label">大概要多久（選填）</label>
            <input
              value={form.duration || ""}
              onChange={e => update("duration", e.target.value)}
              placeholder="e.g. 15 min"
            />
          </div>
  );
  const canLink = form.type === 'quiz' || form.type === 'fillblank';
  const fLink = canLink && ((catItems || []).filter(it => it.type === 'flashcard' && (it.cards || []).length > 0)).length > 0 && (
                <div className="field">
                  <label className="field-label">綁定單字卡</label>
                  <select
                    value={form.linkedFlashcardId || ""}
                    onChange={e => update("linkedFlashcardId", e.target.value || undefined)}
                    style={{width:"100%",padding:"9px 12px",border:"1px solid var(--border)",background:"var(--bg)",color:"var(--ink)",borderRadius:2,fontSize:14}}
                  >
                    <option value="">— 不綁定 —</option>
                    {(catItems || []).filter(it => it.type === 'flashcard' && (it.cards || []).length > 0).map(fc => (
                      <option key={fc.id} value={fc.id}>{fc.title} ({(fc.cards||[]).length} 張)</option>
                    ))}
                  </select>
                  <div className="field-help">學生進入測驗前會直接看到這組單字卡，不用自己選。</div>
                </div>
              );
  const fShuffle = form.type === 'quiz' && (
              <div className="field">
                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={form.shuffle !== false}
                    onChange={e => update("shuffle", e.target.checked)}
                  />
                  <span>
                    <b>每次作答都打散選項</b>
                    <span style={{display: "block", color: "var(--ink-muted)", fontSize: 12, marginTop: 2}}>
                      學生沒辦法背「A 是答案」。關掉就照原本的順序。
                    </span>
                  </span>
                </label>
              </div>
  );
  const fSpellZh = form.type === 'spelling' && (
              <div className="field">
                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={form.spellShowZh !== false}
                    onChange={e => update("spellShowZh", e.target.checked)}
                  />
                  <span>
                    <b>顯示中文提示 · 聽寫時同時顯示中文意思</b>
                    <span style={{display: "block", color: "var(--ink-muted)", fontSize: 12, marginTop: 2}}>
                      關閉＝純聽力拼寫，難度更高。
                    </span>
                  </span>
                </label>
              </div>
  );
  const typeZh = TYPE_ZH[form.type] || '練習';   // pdf／youtube 等舊類型沒有中文名
  const sum = edDraftSummary(form);

  return (
    // v261: 點到編輯器外面「不再」直接關閉——出到一半的題目會全部不見（Alan 踩過）。
    // 要離開請按右上 ✕ 或 Cancel。
    <div className="modal-backdrop">
      <div className={"modal " + ((form.type === "quiz" || form.type === "flashcard" || form.type === "fillblank" || form.type === "type-answer" || form.type === "spelling" || form.type === "cloze" || form.type === "circle-answer" || form.type === "guided-reading" || form.type === "def-match" || form.type === "reading-skill" || form.type === "scale-line" || form.type === "exam") ? "wide" : "")} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <div className="edx-h">
            <h3>{isNew ? '新增練習' : `編輯${/^[A-Z]/.test(typeZh) ? ' ' : ''}${typeZh}`}</h3>
            {!isNew && <div className="edx-sub">{form.title || '（沒有標題）'}{sum !== '還沒有題目' ? ` · ${sum}` : ''}</div>}
          </div>
          <button className="modal-close" aria-label="關閉" onClick={onClose}><Icon name="close" size={14}/></button>
        </div>

        <div className="modal-body">
          {/* v447：上次沒存到的編輯（照片都上傳好了卻沒存成功） */}
          {recover && (
            <div className="ed-recover">
              <div className="ed-recover-tx">
                <b>⚠ 上次有一份「{TYPE_ZH[recover.form.type] || recover.form.type}」沒有存到</b>
                <span>{recover.form.title || '（沒有標題）'} · {edDraftSummary(recover.form)} · {new Date(recover.t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <button type="button" className="btn primary" onClick={() => { setForm({ ...recover.form, _isNew: true }); setRecover(null); }}>接回來繼續改</button>
              <button type="button" className="btn ghost" onClick={() => { edDraftClear(recover.weekId, recover.form.id); setRecover(null); }}>不要了</button>
            </div>
          )}
          {isNew && fType}
          {isNew && fTitle}
          {isNew && fGroup}

          <div className={'edx-set' + (setOpen ? ' open' : '')}>
            <button type="button" className="edx-set-h" aria-expanded={setOpen} onClick={() => setSetOpen(v => !v)}>
              <b>其他設定</b>
              <span>{isNew ? '中文說明、觀念標籤、時間' : '標題、分組、題型'}</span>
              <i aria-hidden="true">{setOpen ? '▾' : '▸'}</i>
            </button>
            {setOpen && (
              <div className="edx-set-b">
                {!isNew && fTitle}
                {!isNew && fGroup}
                {fLink}
                {fShuffle}
                {fSpellZh}
                {fZh}
                {fSkill}
                {fDur}
                {!isNew && fType}
                {!isNew && <div className="field-help">⚠ 換了題型，原本的題目不會跟著轉過去。</div>}
              </div>
            )}
          </div>

          {form.type === "flashcard" ? (
            <window.FlashcardEditor
              cards={form.cards || []}
              onChange={cards => update("cards", cards)}
            />
          ) : form.type === "fillblank" ? (
            <>
              <window.FillBlankEditor
                questions={form.questions || []}
                onChange={questions => update("questions", questions)}
              />
            </>
          ) : form.type === "writing-practice" ? (
            <WritingPracticeEditor
              catItems={catItems || []}
              linkedFlashcardId={form.linkedFlashcardId || ''}
              prompts={form.writingPrompts || []}
              onChangeLinkedFlashcardId={v => update("linkedFlashcardId", v || undefined)}
              onChangePrompts={prompts => update("writingPrompts", prompts)}
            />
          ) : form.type === "spelling" ? (
            <>
              <div className="field">
                <label className="field-label">聽寫單字</label>
                <SpellingEditor
                  words={form.spellWords || []}
                  onChange={ws => update("spellWords", ws)}
                />
              </div>
            </>
          ) : form.type === "type-answer" ? (
            <TypeAnswerEditor
              pairs={form.pairs || []}
              instruction={form.instruction || ''}
              onChangePairs={pairs => update("pairs", pairs)}
              onChangeInstruction={v => update("instruction", v)}
            />
          ) : form.type === "upload" ? (
            /* v263: 上傳作業——只需要一段給學生看的說明 */
            <div className="field">
              <label className="field-label">作業說明 · Instruction</label>
              <textarea
                value={form.instruction || ""}
                onChange={e => update("instruction", e.target.value)}
                rows={4}
                placeholder={"例：完成講義 p.12–13，寫完整頁拍照上傳（字要拍清楚喔！）"}
                style={{width:'100%',padding:'10px 12px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:4,fontSize:14,fontFamily:'inherit',resize:'vertical',boxSizing:'border-box',lineHeight:1.6}}
              />
              <div className="field-help">
                學生會在上傳頁看到這段說明，拍照（可多張）送出後你就能在後台「學生詳情」看照片、打分數。
                截止日一樣用題目清單上的 📌 設定。
              </div>
            </div>
          ) : form.type === "guided-reading" ? (
            <GuidedReadingEditor
              itemId={form.id}
              itemTitle={form.title || ''}
              itemGroup={form.group || ''} onChangeGroup={v => update("group", v)}
              /* v407：AI 出題若順便做了「閱讀技巧」，它是另一個型別的單元、
                 塞不進分段閱讀的資料結構 → 掛在 __side，存檔時由 app.jsx 一起建立。 */
              onSideItems={items => update("__side", items)}
              sideItems={form.__side || []}
              /* v437：分段閱讀也可以先教背景知識——鎖用的是 requires（跟單字卡的鎖是兩回事，可以並存） */
              requiresId={form.requires || ''}
              onChangeRequires={v => update("requires", v || undefined)}
              catItems={catItems || []}
              weekItems={weekItems || []}
              linkedFlashcardId={form.linkedFlashcardId || ''}
              onChangeLinked={v => update("linkedFlashcardId", v || undefined)}
              linkedFcRequired={!!form.linkedFcRequired}
              onChangeRequired={v => update("linkedFcRequired", v || undefined)}
              audioUrl={form.grAudioUrl || ''}
              cover={form.grCover || ''}
              onChangeCover={v => update("grCover", v || undefined)}
              onChangeAudio={v => update("grAudioUrl", v || undefined)}
              segments={form.grSegments || []}
              onChange={segs => update("grSegments", segs)}
              finalQs={form.grFinal || []}
              onChangeFinal={qs => update("grFinal", qs)}
            />
          ) : form.type === "short-answer" ? (
            <ShortAnswerEditor
              passage={form.passage || ''}
              questions={form.saQuestions || []}
              saYoutube={form.saYoutube || ''}
              onChangePassage={v => update("passage", v)}
              onChangeQuestions={qs => update("saQuestions", qs)}
              onChangeSaYoutube={v => update("saYoutube", v)}
            />
          ) : form.type === "syllable-div" ? (
            <SyllableDivEditor
              words={form.sdWords || []}
              onChangeWords={ws => update("sdWords", ws)}
            />
          ) : form.type === "scale-line" ? (
            <ScaleLineEditor
              words={form.scaleWords || []}
              onChange={ws => update("scaleWords", ws)}
            />
          ) : form.type === "def-match" ? (
            <DefMatchEditor
              pairs={form.defPairs || []}
              onChangePairs={ps => update("defPairs", ps)}
            />
          ) : form.type === "word-sort" ? (
            <WordSortEditor
              categories={form.sortCategories || []}
              words={form.sortWords || []}
              suffixMode={!!form.sortSuffixMode}
              onChangeCategories={cats => update("sortCategories", cats)}
              onChangeWords={ws => update("sortWords", ws)}
              onChangeSuffixMode={v => update("sortSuffixMode", v)}
            />
          ) : form.type === "essay" ? (
            <EssayEditor
              prompt={form.essayPrompt || ''}
              scaffold={form.essayScaffold || ''}
              onChangePrompt={v => update("essayPrompt", v)}
              onChangeScaffold={v => update("essayScaffold", v)}
            />
          ) : form.type === "cloze" ? (
            <ClozeEditor
              passage={form.passage || ''}
              onChangePassage={v => update("passage", v)}
              wordBank={form.wordBank || []}
              onChangeWordBank={v => update("wordBank", (v && v.length) ? v : undefined)}
            />
          ) : form.type === "exam" ? (
            /* ══ 📄 v515 模擬考卷 ══════════════════════════════════════════
               沿用站上其他編輯器的習慣：一行一筆的純文字，老師可以直接貼、直接改，
               不用面對一堆巢狀表單。格式說明寫在每個框底下。
               ⚠ 真正好用的出卷方式是「📸 拍照變考卷」（下一版），這裡是手改與校稿。 */
            (() => {
              const secs = form.sections || [];
              const setSecs = (next) => update('sections', next);
              const patchPart = (si, pi, patch) => setSecs(secs.map((sc, i) => i !== si ? sc : {
                ...sc, parts: (sc.parts || []).map((pt, k) => k !== pi ? pt : { ...pt, ...patch }),
              }));
              const T = window.examTotals ? window.examTotals(form) : { total: 0, auto: 0, manual: 0 };
              const warns = window.examWarnings ? window.examWarnings(form) : [];
              const HINT = {
                circle: '第一行＝要圈什麼（vce／team／digraph／diphthong／suffix:-ing），第二行以後＝短文。'
                      + '要自己指定答案（例如圈出所有副詞）：第一行寫 marked，短文裡把要圈的字寫成 *quickly*（圈不圈都可以的寫 ~back~）。',
                grid: '第一行＝欄名（2~3 欄，用 | 分開）；之後每行＝ 句子 | 第一欄答案 | 第二欄答案 | 第三欄答案。'
                    + '一格有兩個答案用逗號分開（very, softly），欄跟欄照順序配對。這一種自動批改。',
                cloze: '第一行＝詞庫（逗號分隔）；之後每行＝ 句子（用 ___ 當空格） | 答案',
                quiz: '每行＝ 題目 | 選項1 | 選項2 | 選項3 | 正解編號（從 1 算）。⚠ 不用自己加題號，畫面會自己編。',
                short: '每行＝ 題目 | 配分 | 評分重點（可省略）。這一種不自動給分——'
                     + '勾「三項評分」就照 Explanation／Relevant／Effort 在後台改，AI 會先給建議。',
                affix: '一行就是字尾表，空白分開：-ing -ed -s -est（字首寫成 un- 這種）。上面的「個」＝要造幾個字。',
                genq: '貼文章。學生要自己出「文章上沒有」的問題。上面的「個」＝要出幾個問題。',
                storymap: '貼文章。學生要填開頭／中間／結尾三格。上面的「個」＝每一格寫幾句。',
                usewords: '一行就是詞庫，空白或逗號分開：extreme protect shelter。上面的「個」＝要造幾個句子。',
                table: '第一行＝欄名，用 | 分開（例：Descriptive Word or Phrase | What It Helps Me Imagine）；第二行＝要幾列（上面的「個」也是）。學生填表、老師改，每列的分數＝總分 ÷ 列數。',
                draw: '寫「要畫什麼」就好（例：Draw the final scene. Include details from the sentences.）。學生用畫板畫，交卷後老師在批改畫面看圖給分。',
                order: '一行一個事件，**照正確的順序**寫（最早發生的在最上面）。學生看到的是打亂的，要自己標 1、2、3…。每個事件算一格。',
                /* ══ v538 ══ */
                fixbox: '第一行＝改好的那幾個字（逗號分開）：Taipei, I, Monday, English, May。'
                      + '空一行，再貼那一段文章。格子數＝答案的個數，大小寫要寫對才算對。'
                      + '要學生「錯字、改好的字」兩個都寫：答案寫成 warm→warmly（也可以打 ->），這樣大小寫不比。',
                evidence: '第一行＝要問的問題（Why can penguins live in the cold?）。'
                        + '空一行，再貼那篇文章。上面的「個」＝要寫幾個細節，每一個都要引用文章裡的話。',
                essay: '第一行（到空行為止）＝寫作題目。空一行，下一行＝這一課的單字（逗號分開，要他用進去）。'
                     + '上面的「段／句」＝要幾段、每段幾句。這一種老師改，勾 Rubric 選「康橋寫作七項」。',
                checkin: '一行一個目標，學生自己勾。留空就用預設的三個。這一種不計分，配分填 0。',
              };
              return (
                <div className="field">
                  <div className="exed-top">
                    <label className="exed-chk">
                      <input type="checkbox" checked={!!form.examMood}
                        onChange={e => update('examMood', e.target.checked)}/>
                      開頭放「今天心情／這次的目標」（學校卷子上就有）
                    </label>
                    <span className="exed-sp"/>
                    <button className="exed-paste-btn" onClick={() => setPastePaper(p => p ? null : { text: '', res: null })}>
                      📋 貼上整份考卷
                    </button>
                    <button className="exed-paste-btn" disabled={!!explainBusy} title="幫有文章的選擇題寫「為什麼是這個答案」，學生交卷後看得到"
                      onClick={async () => {
                        setExplainBusy({ msg: '寫解析中…' });
                        try {
                          const r = await window.aiExplainExam({ sections: secs }, { onProgress: (d, n) => setExplainBusy({ msg: `寫解析中… ${d}/${n}` }) });
                          if (r.added) setSecs(r.sections);
                          const warn = r.disputed.map(d => `第 ${d.i + 1} 題：AI 覺得答案是 ${d.think}，不是 ${d.key}`).join('\n');
                          alert(r.parts ? `補上 ${r.added} 題解析。${warn ? '\n\n⚠ 請你看一下：\n' + warn : ''}` : '沒有需要補的題目（要有文章的選擇題才寫得了解析）。');
                        } catch (e) { alert('寫解析失敗：' + (e.message || e)); }
                        setExplainBusy(null);
                      }}>
                      {explainBusy ? explainBusy.msg : '📚 AI 補上解析'}
                    </button>
                    <span className={'exed-total' + (T.total === 100 ? ' ok' : '')}>
                      合計 {T.total} 分（自動 {T.auto}／老師改 {T.manual}）
                    </span>
                  </div>

                  {/* ── v540 📋 一次貼完整份卷子 ──
                      六大題一題一題設「題型／標題／配分」太久了。
                      ⚠ 解析走的是**跟拍照讀考卷同一條**清洗路線（examPaperFromText → _examCleanPart），
                        沒收進來的要一條一條講出來，不可以安靜地少一大題。 */}
                  {pastePaper && (
                    <div className="exed-paste">
                      <textarea rows={6} value={pastePaper.text}
                        placeholder="把整份考卷的資料貼進來（前後黏著說明文字或 ``` 圍欄都沒關係）"
                        onChange={e => {
                          const text = e.target.value;
                          const res = text.trim() && window.examPaperFromText
                            ? window.examPaperFromText(text) : null;
                          setPastePaper({ text, res });
                        }}/>
                      {pastePaper.res && pastePaper.res.error && (
                        <div className="exed-paste-bad">✗ {pastePaper.res.error}</div>
                      )}
                      {pastePaper.res && !pastePaper.res.error && (() => {
                        const r = pastePaper.res;
                        const tot = window.examTotals ? window.examTotals(r.item) : { total: 0 };
                        return (
                          <div className="exed-paste-ok">
                            <b>讀到 {r.sections.length} 個 Section、{r.n} 大題，合計 {tot.total} 分</b>
                            <ul>
                              {r.sections.map((sc, i) => (
                                <li key={i}>{sc.name}（{sc.pct}%）：{sc.parts.map(pt =>
                                  (window.EXAM_KINDS[pt.kind] || {}).zh).join('、')}</li>
                              ))}
                            </ul>
                            {r.skipped.length > 0 && (
                              <div className="exed-paste-skip">
                                ⚠ 這幾題沒收進來：{r.skipped.map((x, i) => <span key={i}>{x}</span>)}
                              </div>
                            )}
                            {r.warnings.length > 0 && (
                              <div className="exed-paste-skip">
                                ⚠ {r.warnings.join('　')}
                              </div>
                            )}
                            <div className="exed-paste-go">
                              {/* ⚠ 蓋掉是會丟東西的事——卷子上已經有大題時才問，空白的就直接填 */}
                              <button onClick={() => {
                                if (secs.length && !confirm(
                                  `現在這份卷子已經有 ${secs.length} 個 Section，要全部換成貼上的嗎？`)) return;
                                setSecs(r.sections);
                                if (r.title && !String(form.title || '').trim()) update('title', r.title);
                                if (r.examKicker) update('examKicker', r.examKicker);
                                setPastePaper(null);
                              }}>{secs.length ? '換成這一份' : '就用這一份'}</button>
                              {secs.length > 0 && (
                                <button className="ghost" onClick={() => {
                                  setSecs(secs.concat(r.sections));
                                  setPastePaper(null);
                                }}>接在後面</button>
                              )}
                              <button className="ghost" onClick={() => setPastePaper(null)}>取消</button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {warns.length > 0 && (
                    <div className="exed-warn">
                      {warns.map((w, i) => <div key={i}>⚠ {w}</div>)}
                    </div>
                  )}

                  {secs.map((sc, si) => (
                    <div className="exed-sec" key={si}>
                      <div className="exed-sec-h">
                        <input value={sc.name || ''} placeholder="Section 1: Word Study"
                          onChange={e => setSecs(secs.map((x, i) => i === si ? { ...x, name: e.target.value } : x))}/>
                        <input className="exed-pct" type="number" value={sc.pct || ''} placeholder="30"
                          onChange={e => setSecs(secs.map((x, i) => i === si ? { ...x, pct: +e.target.value || 0 } : x))}/>
                        <span>%</span>
                        <button className="exed-x" title="刪掉這一區"
                          onClick={() => { if (confirm('刪掉這一區？')) setSecs(secs.filter((_, i) => i !== si)); }}>✕</button>
                      </div>

                      {(sc.parts || []).map((pt, pi) => (
                        <div className="exed-part" key={pi}>
                          <div className="exed-part-h">
                            <select value={pt.kind} onChange={e => patchPart(si, pi, { kind: e.target.value })}>
                              {Object.keys(window.EXAM_KINDS || {}).map(k => (
                                <option key={k} value={k}>{window.EXAM_KINDS[k].zh}</option>
                              ))}
                            </select>
                            <input value={pt.title || ''} placeholder="Part 2: Read and Circle 10 -VCe words"
                              onChange={e => patchPart(si, pi, { title: e.target.value })}/>
                            <input className="exed-pts" type="number" value={pt.pts || ''} placeholder="20"
                              onChange={e => patchPart(si, pi, { pts: +e.target.value || 0 })}/>
                            <span>分</span>
                            {/* v530 📋 申論題的 rubric：每一項滿分幾分 */}
                            {/* v538：長文寫作也是老師改的，Rubric 要開給它
                                （康橋寫作卷就是那七項，三項那一套不夠用） */}
                            {(pt.kind === 'short' || pt.kind === 'essay') && (
                              <label className="exed-chk exed-rub">
                                <input type="checkbox" checked={!!pt.rubricMax}
                                  onChange={e => patchPart(si, pi, {
                                    rubricMax: e.target.checked ? (window.EXAM_RUBRIC_MAX || 4) : 0,
                                    rubricSet: e.target.checked ? (pt.rubricSet || 'basic') : '' })}/>
                                <span>Rubric</span>
                                {!!pt.rubricMax && (
                                  <>
                                    {/* v536：康橋的寫作卷是七項四等第，三項那一套不夠用 */}
                                    <select value={pt.rubricSet || 'basic'}
                                      onChange={e => {
                                        const k = e.target.value;
                                        const set = (window.EXAM_RUBRIC_SETS || {})[k] || {};
                                        patchPart(si, pi, { rubricSet: k, rubricMax: set.max || 4 });
                                      }}>
                                      {Object.keys(window.EXAM_RUBRIC_SETS || {}).map(k => (
                                        <option key={k} value={k}>{window.EXAM_RUBRIC_SETS[k].zh}</option>
                                      ))}
                                    </select>
                                    <input className="exed-pts" type="number" min="1" max="10"
                                      value={pt.rubricMax}
                                      onChange={e => patchPart(si, pi, { rubricMax: Math.max(1, +e.target.value || 1) })}/>
                                    <span>分滿</span>
                                  </>
                                )}
                              </label>
                            )}
                            {/* v536：這兩種也要能設「每句至少幾個字」 */}
                            {(pt.kind === 'affix' || pt.kind === 'usewords' || pt.kind === 'storymap'
                              || pt.kind === 'evidence') && (
                              <label className="exed-chk exed-rub">
                                <input className="exed-pts" type="number" min="1" max="30"
                                  value={pt.minWords || ''}
                                  placeholder={pt.kind === 'usewords' ? '6' : pt.kind === 'evidence' ? '5' : '4'}
                                  onChange={e => patchPart(si, pi, { minWords: +e.target.value || 0 })}/>
                                <span>字以上</span>
                              </label>
                            )}
                            {/* v538 ✍️ 長文：要幾段、每段幾句（rubric 的 Length 就是數這兩個） */}
                            {pt.kind === 'essay' && (
                              <label className="exed-chk exed-rub">
                                <input className="exed-pts" type="number" min="1" max="12"
                                  value={pt.paras || ''} placeholder="5"
                                  onChange={e => patchPart(si, pi, { paras: +e.target.value || 0 })}/>
                                <span>段 ×</span>
                                <input className="exed-pts" type="number" min="1" max="12"
                                  value={pt.sentsPerPara || ''} placeholder="4"
                                  onChange={e => patchPart(si, pi, { sentsPerPara: +e.target.value || 0 })}/>
                                <span>句</span>
                              </label>
                            )}
                            {(pt.kind === 'circle' || pt.kind === 'affix' || pt.kind === 'genq'
                              || pt.kind === 'usewords' || pt.kind === 'storymap' || pt.kind === 'evidence' || pt.kind === 'table') && (
                              <>
                                <input className="exed-pts" type="number" value={pt.need || ''} placeholder="10"
                                  onChange={e => patchPart(si, pi, { need: +e.target.value || 0 })}/>
                                <span>個</span>
                              </>
                            )}
                            <button className="exed-x" title="刪掉這一大題"
                              onClick={() => { if (confirm(`刪掉「${pt.title || (window.EXAM_KINDS[pt.kind] || {}).zh}」這一大題？`)) setSecs(secs.map((x, i) => i !== si ? x : { ...x, parts: x.parts.filter((_, k) => k !== pi) })); }}>✕</button>
                          </div>
                          {/* v557：共用文章與圖片——選擇題／排順序／摘要都要「先讀一篇」，考卷第三區那張照片也放這裡 */}
                          {(pt.kind === 'quiz' || pt.kind === 'order' || pt.kind === 'short' || pt.kind === 'essay' || pt.kind === 'table' || pt.kind === 'draw') && (
                            <div className="exed-share">
                              <textarea rows={3} value={pt.readText || ''}
                                placeholder="（選填）這一大題要先讀的文章——貼在這裡，學生在題目上方就看得到"
                                onChange={e => patchPart(si, pi, { readText: e.target.value })}/>
                              <div className="exed-img">
                                {pt.img && <img src={pt.img} alt=""/>}
                                <label className="btn ghost">
                                  {pt.img ? '換圖片' : '＋ 加圖片'}
                                  <input type="file" accept="image/*" style={{ display: 'none' }}
                                    onChange={async e => {
                                      const f = e.target.files && e.target.files[0];
                                      e.target.value = '';
                                      if (!f || !window.uploadFlashcardImage) return;
                                      try { patchPart(si, pi, { img: await window.uploadFlashcardImage(f) }); }
                                      catch (err) { alert('圖片上傳失敗，再試一次'); }
                                    }}/>
                                </label>
                                {pt.img && <input className="exed-cap" value={pt.imgCap || ''} placeholder="圖片說明（選填）"
                                  onChange={e => patchPart(si, pi, { imgCap: e.target.value })}/>}
                                {pt.img && <button className="exed-x" title="拿掉圖片" onClick={() => patchPart(si, pi, { img: '', imgCap: '' })}>✕</button>}
                              </div>
                              {/* v773 照片排在文章旁邊：每張記「在第幾段旁邊」（0＝整篇旁邊）與在文字的哪一邊 */}
                              <div className="exed-pics">
                                {(pt.pics || []).map((pc, k) => {
                                  const setPic = (patch) => patchPart(si, pi, { pics: (pt.pics || []).map((x, j) => j === k ? { ...x, ...patch } : x) });
                                  return (
                                    <div className="exed-pic" key={k}>
                                      <img src={pc.img} alt=""/>
                                      <input className="exed-cap" value={pc.cap || ''} placeholder="照片說明（例如 Orchid Mantis）" onChange={e => setPic({ cap: e.target.value })}/>
                                      <label className="exed-chk exed-rub"><span>第</span>
                                        <input className="exed-pts" type="number" min="0" max="99" value={pc.para || 0} onChange={e => setPic({ para: Math.max(0, +e.target.value || 0) })}/>
                                        <span>段旁邊（0＝整篇）</span></label>
                                      <select value={pc.side || 'right'} onChange={e => setPic({ side: e.target.value })}>
                                        <option value="right">圖在文字右邊</option><option value="left">圖在文字左邊</option>
                                      </select>
                                      <button className="exed-x" title="拿掉這張照片" onClick={() => patchPart(si, pi, { pics: (pt.pics || []).filter((_, j) => j !== k) })}>✕</button>
                                    </div>
                                  );
                                })}
                                <label className="btn ghost">＋ 加照片（排在文章旁邊）
                                  <input type="file" accept="image/*" multiple style={{ display: 'none' }}
                                    onChange={async e => {
                                      const fs = [...(e.target.files || [])]; e.target.value = '';
                                      if (!fs.length || !window.uploadFlashcardImage) return;
                                      try {
                                        const added = [];
                                        for (const f of fs) added.push({ img: await window.uploadFlashcardImage(f), cap: '', para: 0, side: 'right' });
                                        patchPart(si, pi, { pics: (pt.pics || []).concat(added) });
                                      } catch (err) { alert('圖片上傳失敗，再試一次'); }
                                    }}/>
                                </label>
                              </div>
                            </div>
                          )}
                          {/* v581（Alan：「幫我確認如何制定批改規則」）：這一大題自己的批改規則，直接寫給 AI 看。
                              AI 已經有一套預設（寬鬆、小錯 3 個扣 1 分）；這裡寫的是「這一題」的額外規則，會加在預設後面。 */}
                          {(pt.kind === 'short' || pt.kind === 'essay' || pt.kind === 'table' || pt.kind === 'genq') && (
                            <input className="exed-airule" value={pt.aiRule || ''}
                              placeholder="🤖 給 AI 的批改規則（選填）：例如「只要提到 hot 或 bright 就給滿分」「不用寫完整句子」"
                              onChange={e => patchPart(si, pi, { aiRule: e.target.value })}/>
                          )}
                          {/* v772 先預測、再揭曉：問答題可以放一段「要答完前幾題才看得到」的文字 */}
                          {pt.kind === 'short' && (
                            <div className="exed-share">
                              <textarea rows={2} value={pt.reveal || ''}
                                placeholder="（選填）揭曉的文字，例如 What Really Happens: …（學生寫完前面幾題、按「看實際發生了什麼」才看得到）"
                                onChange={e => patchPart(si, pi, { reveal: e.target.value, revealAfter: pt.revealAfter || 2 })}/>
                              {!!pt.reveal && (
                                <label className="exed-chk exed-rub">
                                  <span>前</span>
                                  <input className="exed-pts" type="number" min="1" max="10" value={pt.revealAfter || 2}
                                    onChange={e => patchPart(si, pi, { revealAfter: Math.max(1, +e.target.value || 1) })}/>
                                  <span>題寫完才揭曉</span>
                                </label>
                              )}
                            </div>
                          )}
                          <ExamPartBox pt={pt} rows={pt.kind === 'circle' ? 5 : 6}
                            onPatch={patch => patchPart(si, pi, patch)}
                            placeholder={HINT[pt.kind]}/>
                          <div className="field-help">{HINT[pt.kind]}</div>
                        </div>
                      ))}

                      <button className="exed-add" onClick={() => setSecs(secs.map((x, i) => i !== si ? x : {
                        ...x, parts: (x.parts || []).concat([{ kind: 'quiz', title: '', pts: 0, questions: [] }]),
                      }))}>＋ 加一大題</button>
                    </div>
                  ))}

                  <button className="exed-add sec" onClick={() => setSecs(secs.concat([{ name: '', pct: 0, parts: [] }]))}>
                    ＋ 加一個 Section
                  </button>
                  <div className="field-help">
                    ⚠ 配分照學校的寫法（Part 2 是 20 分、2 分一題），不要自己換算成百分比——
                    老師要能把網站的分數跟紙本對起來。
                  </div>
                </div>
              );
            })()
          ) : form.type === "sentence-order" ? (
            /* v462 ①：一行一句，每一句用空白分開每一塊。
               ⚠ 不要做成「輸入整句再自動切」——標點要跟著前面那個字（basketball.），
                 自動切會把句點切成獨立一塊，學生就多一塊不知道放哪的點。 */
            <div className="field">
              <label className="field-label">句子（一行一句，用空白分開每一塊；標點跟著前面那個字）</label>
              <SyncedField multiline rows={8}
                canon={(form.orderQuestions || []).map(q => (q.words || []).join(' ')).join('\n')}
                toCanon={t => t.split('\n').map(l => _scWords(l).join(' ')).filter(Boolean).join('\n')}
                onText={t => update('orderQuestions', t.split('\n').map(l => l.trim()).filter(Boolean)
                  .map((l, i) => {
                    const old = (form.orderQuestions || [])[i] || {};
                    return { id: old.id || ('o' + Date.now() + i), words: l.split(/\s+/).filter(Boolean),
                             hint: old.hint || '', explain: old.explain || '' };
                  }))}
                placeholder={'Do you like ice cream?\nShe walks to school every day.'}/>
              <div className="field-help">
                學生看到的是打散的字塊。<b>每一句都要只有一種正確排法</b>——
                像「I often play basketball.」有兩種排法都對，那種不要用。
                目前 {(form.orderQuestions || []).filter(q => window.gnValidOrder && window.gnValidOrder(q)).length} / {(form.orderQuestions || []).length} 句是學生端會收的。
              </div>
            </div>
          ) : form.type === "circle-answer" ? (
            <CircleAnswerEditor
              questions={form.circleQuestions || []}
              instruction={form.circleInstruction || ''}
              labels={form.circleLabels || []}
              onChangeQuestions={questions => update("circleQuestions", questions)}
              onChangeInstruction={v => update("circleInstruction", v)}
              onChangeLabels={labels => update("circleLabels", labels)}
            />
          ) : form.type === "story-mountain" ? (
            <StoryMountainEditor
              prompt={form.smPrompt || ''}
              passage={form.smPassage || ''}
              hints={form.smHints || {}}
              onChangePrompt={v => update("smPrompt", v)}
              onChangePassage={v => update("smPassage", v)}
              onChangeHints={h => update("smHints", h)}
            />
          ) : form.type === "reading-skill" ? (
        /* v386: 閱讀技巧。跟 ReadingGenModal 的校稿頁用同一組 RsBlockEditor，兩邊一定一致。 */
        <ReadingSkillEditor
          passage={form.rsPassage || ''}
          blocks={form.rsBlocks || []}
          onChangePassage={v => update('rsPassage', v)}
          onChangeBlocks={b => update('rsBlocks', b)}
        />
      ) : form.type === "lesson" ? (
            /* v383: 教學卡。前兩欄常改，其餘用 JSON 一次editing（老師很少動，動了也看得懂）。 */
            <>
              <div className="field">
                <label className="field-label">一句話說明（學生第一眼看到的）</label>
                <input value={form.lead || ''} onChange={e => update('lead', e.target.value)}
                  placeholder="例：學現在簡單式，說出每天做的事和事實。"/>
              </div>
              <div className="field">
                <label className="field-label">最後鼓勵的話</label>
                <input value={form.outro || ''} onChange={e => update('outro', e.target.value)}
                  placeholder="例：太好了！接下來用練習把它練熟。"/>
              </div>
              <div className="field">
                <label className="field-label">內容（什麼時候用／形式表／提示詞／常見錯誤／示範題／小試身手）</label>
                {(() => {
                  const ks = ['uses', 'forms', 'clues', 'mistakes', 'examples', 'check'];
                  const show = (src) => JSON.stringify(Object.fromEntries(ks.map(k => [k, src[k] || []])), null, 2);
                  const canon = show(form);
                  return (
                    <SyncedField multiline rows={16} style={{ fontFamily: 'var(--mono, monospace)', fontSize: 13, lineHeight: 1.8 }}
                      canon={canon}
                      toCanon={t => { try { return show({ ...form, ...JSON.parse(t) }); } catch (err) { return canon; } }}
                      onText={t => {
                        try {
                          const o = JSON.parse(t);
                          setForm(prev => ({ ...prev, ...o }));
                        } catch (err) { /* 打到一半還不是合法 JSON——先不動，不會存壞（框裡的字照樣留著） */ }
                      }}/>
                  );
                })()}
                <div className="field-help">
                  格式不對時不會存進去（畫面上的字照樣可以繼續打）。<br/>
                  <code>uses</code> 什麼時候用 · <code>forms</code> 形式表 · <code>clues</code> 提示詞 ·
                  <code>mistakes</code> 常見錯誤 · <code>examples</code> 老師示範 · <code>check</code> 小試身手（answer 是選項的序號，0 開始）
                </div>
              </div>
            </>
          ) : form.type === "note" ? (
            <div className="field">
              <label className="field-label">Notes Body · 筆記內容</label>
              <textarea
                value={form.body || ""}
                onChange={e => update("body", e.target.value)}
                placeholder="Write your notes here..."
                rows={6}
              />
            </div>
          ) : form.type === "quiz" ? (
            <>
              <div className="field">
                <window.QuizEditor
                  questions={form.questions || []}
                  onChange={(qs) => update("questions", qs)}
                />
              </div>
            </>
          ) : form.type === "pdf" ? (
            <PdfUpload
              file={form.fileData ? { name: form.fileName, dataUrl: form.fileData, size: form.fileSize } : null}
              url={form.url || ""}
              weekId={weekId}
              itemId={form.id}
              onUrl={(v) => update("url", v)}
              onFile={(f) => setForm(prev => ({
                ...prev,
                fileName: f?.name || "",
                fileSize: f?.size || 0,
                fileData: f?.dataUrl || "",
                url: f ? "" : prev.url,
              }))}
            />
          ) : (
            <>
              <div className="field">
                <label className="field-label">Link · 連結網址</label>
                <input
                  value={form.url || ""}
                  onChange={e => update("url", e.target.value)}
                  placeholder={
                    form.type === "youtube" ? "https://www.youtube.com/watch?v=..." :
                    "Public URL to the resource"
                  }
                />
              </div>

              <div className="field">
                <label className="field-label">Embed URL · 嵌入連結 (optional)</label>
                <input
                  value={form.embed || ""}
                  onChange={e => updateEmbed(e.target.value)}
                  placeholder={
                    form.type === "quizlet" ? "https://quizlet.com/XXX/match/embed" :
                    form.type === "wordwall" ? "https://wordwall.net/embed/XXX" :
                    form.type === "form" ? "https://docs.google.com/forms/.../viewform?embedded=true" :
                    "Leave blank for YouTube — auto-detected"
                  }
                />
                <div className="field-help">
                  {form.type === "youtube" ? "Auto-generated from YouTube URL — leave blank." :
                   "Paste the full <iframe…> embed code OR just the src URL — we'll auto-extract it."}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="modal-foot">
          {!isNew ? (
            <button className="btn danger" onClick={() => onDelete(form.id)}>
              刪除這份練習
            </button>
          ) : <span/>}
          <div style={{display: "flex", gap: 10}}>
            <button className="btn ghost" onClick={onClose}>取消</button>
            <button className="btn primary" onClick={handleSave}>
              {isNew ? '新增' : '儲存'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───── PDF upload — uploads to Firebase Storage ───── */
function PdfUpload({ file, url, weekId, itemId, onUrl, onFile }) {
  const [drag, setDrag] = useS(false);
  const [uploading, setUploading] = useS(false);
  const [err, setErr] = useS("");
  const inputRef = React.useRef(null);

  const MAX_BYTES = 10 * 1024 * 1024; // 10 MB (Firebase Storage, no localStorage limit)

  const handleFile = async (f) => {
    setErr("");
    if (!f) return;
    if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) {
      setErr("請上傳 PDF 檔 · Please upload a PDF file.");
      return;
    }
    if (f.size > MAX_BYTES) {
      setErr(`檔案太大 (${formatBytes(f.size)}) · 上限 ${formatBytes(MAX_BYTES)}。請壓縮 PDF。`);
      return;
    }
    setUploading(true);
    try {
      const downloadUrl = await window.uploadPdfToStorage(weekId, itemId, f);
      onFile({ name: f.name, size: f.size, dataUrl: downloadUrl });
    } catch (e) {
      setErr("上傳失敗 · Upload failed. 請再試一次。");
    } finally {
      setUploading(false);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDrag(false);
    if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
  };

  return (
    <div className="field">
      <label className="field-label">PDF File · 練習卷</label>

      {file?.dataUrl ? (
        <div className="pdf-uploaded">
          <div className="pdf-uploaded-icon">PDF</div>
          <div className="pdf-uploaded-info">
            <div className="pdf-uploaded-name">{file.name || "document.pdf"}</div>
            <div className="pdf-uploaded-meta mono">{formatBytes(file.size)} · stored in cloud ☁</div>
          </div>
          <div className="pdf-uploaded-tools">
            <a className="item-action ghost" href={file.dataUrl} target="_blank" rel="noopener">Preview</a>
            <button className="item-action ghost" onClick={() => onFile(null)}>Remove</button>
          </div>
        </div>
      ) : (
        <div
          className={"pdf-drop " + (drag ? "drag" : "") + (uploading ? " reading" : "")}
          onDragOver={e => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          onClick={() => !uploading && inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            style={{display: "none"}}
            onChange={e => handleFile(e.target.files?.[0])}
          />
          {uploading ? (
            <div className="pdf-drop-status">Uploading to cloud… ☁</div>
          ) : (
            <>
              <div className="pdf-drop-icon">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>
                </svg>
              </div>
              <div className="pdf-drop-title serif">
                {drag ? "Drop your PDF here" : "Drag a PDF here, or click to choose"}
              </div>
              <div className="pdf-drop-sub mono">
                拖曳檔案到這裡，或點選檔 · PDF · max 10 MB
              </div>
            </>
          )}
        </div>
      )}

      {err && <div className="pdf-err mono">⚠ {err}</div>}

      <div className="pdf-or">
        <span/><span className="mono">OR · 或</span><span/>
      </div>
      <label className="field-label">Link to PDF · 貼上外部連結 (optional)</label>
      <input
        value={url}
        onChange={e => onUrl(e.target.value)}
        placeholder="https://drive.google.com/… or any public PDF URL"
      />
      <div className="field-help">If you have a Google Drive / Dropbox link, paste it here — no upload needed.</div>
    </div>
  );
}

function formatBytes(b) {
  if (!b) return "0 B";
  if (b < 1024) return b + " B";
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + " KB";
  return (b / 1024 / 1024).toFixed(2) + " MB";
}

/* ───── Week Modal ───── */
/* ══════════════════════════════════════════════════════════════
   v377 ③：貼一次單字 → 一次做出整套練習
   為什麼要有這個：線上資料顯示 72 份單字卡、881 張卡，而且有 76 個單元是
   「綁在單字卡上的」——Alan 實際的做法就是「一份單字，再配上填空／聽寫／測驗」，
   但現在得一個一個手動建。這裡把它變成一次完成。
   同時也讓別的老師不用搞懂 16 種題型，只要會貼單字就能開一個班。
   ══════════════════════════════════════════════════════════════ */
const QS_KINDS = [
  { id: 'flashcard', zh: '單字卡',   note: '翻卡片記單字（含學習與測驗模式）', always: true },
  { id: 'def-match', zh: '配對連線', note: '左邊英文、右邊解釋，連連看' },
  { id: 'spelling',  zh: '聽寫',     note: '聽發音把單字拼出來' },
  { id: 'quiz',      zh: '選擇題',   note: '看中文選英文' },
  { id: 'fillblank', zh: '填空',     note: '情境句子挖空＋中文解說' },
  /* v406（Alan：學校作業右半邊的 Part B 就長這樣）：一篇小故事，
     把這一課的每個單字各挖一格，學生讀上下文填回去。只有開 AI 才生得出來。 */
  /* v542：單字多的時候會自動拆成好幾篇（Alan 合併 24 個字那次） */
  { id: 'story',     zh: '短文填空', note: '小故事挖空填回去（像作業紙的 Part B）；單字多就自動拆成好幾篇', ai: true },
  /* v468（Alan 2026-10-06 給的康橋考卷，Section I 的 A 一定是這一種）：
     短文裡一個目標字 →「在這篇文章裡這個字是什麼意思？」四個選項**全是定義**，
     干擾項是**同一個字的其他語意**。⚠ 跟「配對連線」不是同一件事。 */
  { id: 'sense',     zh: '字義選擇', note: '短文＋「這個字在這裡是什麼意思」，像康橋考卷第一大題；一份最多 8 題', ai: true },
  /* v745（Alan：「一鍵建立單字幫我加入 AI造句批改 這個item」）：題目就是單字本身，
     不用先生成——批改才用 AI（學生送出時），所以沒勾「AI 出題」也能建。 */
  { id: 'writing',   zh: 'AI 造句批改', note: '每個單字造一個英文句子，AI 批改給星星；一份最多 5 題' },
];
/* 🔴 v487：預設勾哪些，本來是手寫的一份清單，新增題型時沒人記得補
   → 「字義選擇」從 v468 做好到現在一次都沒有被預設勾起來。
   改成**從 QS_KINDS 自己長出來**，以後加新題型不會再漏。 */
const QS_DEFAULT_KINDS = QS_KINDS.map(k => k.id);

/* 一行一個字：英文 [Tab | ｜ | 逗號 | " - "] 中文 [同樣分隔] 例句 */
/* ══ v445（Alan：「一鍵生成都可以在自己跟 AI 協調和溝通，這次我可能要客製化某一些地方」）══
   三個一鍵生成視窗共用的「特別要求」欄。寫什麼就原封不動送給 AI（只限內容，不能改格式）。
   預設收起來——不寫的老師完全不受影響。 */
function AiNoteBox({ value, onChange, examples }) {
  const [open, setOpen] = useS(!!String(value || '').trim());
  return (
    <div className="ai-note">
      {!open ? (
        <button type="button" className="ai-note-open" onClick={() => setOpen(true)}>
          💬 這次有特別要求嗎？（可留空）
        </button>
      ) : (
        <>
          <label className="field-label">💬 這次的特別要求（直接跟 AI 說，用中文就可以）</label>
          <textarea className="ai-note-in" rows={3} value={value} onChange={e => onChange(e.target.value.slice(0, 600))}
            placeholder={examples || '例：只講重點就好，不要講太多頁'}/>
          <div className="ai-note-tip">
            例：{(examples || '').split('｜').map((x, i) => <b key={i}>{x}</b>)}
            <span>　（{String(value || '').length}/600）</span>
          </div>
        </>
      )}
    </div>
  );
}

function qsParseWords(text) {
  return String(text || '').split('\n').map(l => l.trim()).filter(Boolean).map((line, i) => {
    const cols = (line.includes('\t') ? line.split('\t')
      : line.includes('|') ? line.split('|')
      : /\s+-\s+/.test(line) ? line.split(/\s+-\s+/)
      : line.includes(',') ? line.split(',')
      : [line]).map(c => c.trim().replace(/^["']|["']$/g, ''));
    // v445（Alan：「老師已經有自己會考的 definition，就可以直接複製上去」）：第四欄＝英文定義
    return { term: cols[0] || '', zh: cols[1] || '', example: cols[2] || '', def: cols[3] || '', _i: i };
  }).filter(w => w.term);
}

/* 把例句裡的那個單字挖成空格（認得 -s/-ed/-ing 等字尾變化） */
function qsBlank(example, term) {
  const t = String(term || '').trim();
  if (!t || !example) return '';
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('\\b' + esc + '(s|es|ed|ing|d)?\\b', 'i');
  return re.test(example) ? example.replace(re, '_____') : '';
}

/* ══════════════════════════════════════════════════════════════
   v382：五大時態核心題庫的出題工具
   一次出一個時態：Type A 幾組×10 題 + Type B 幾篇短文 → 校稿 → 建立成多個單元。
   Type A → type-answer（打字作答）；Type B → cloze（[答案](原形)）。
   ══════════════════════════════════════════════════════════════ */
function GrammarGenModal({ open, defaultTense, onClose, onCreate }) {
  const [nudgeCls, nudge] = useModalNudge();   // v461：點背景不關閉，只晃一下
  const T = window.GR_TENSES || {};
  const [tense, setTense]   = useS(defaultTense || 't1');
  const [aG, setAG]         = useS(3);
  const [bC, setBC]         = useS(5);
  const [wantLesson, setWantLesson] = useS(true);   // v383: 單元開頭的教學卡
  const [wantCheck, setWantCheck]   = useS(true);   // v383: 單元最後的驗收
  const [busy, setBusy]     = useS(null);    // { done, total, label }
  const [err, setErr]       = useS('');
  const [res, setRes]       = useS(null);    // { A:[[…]], B:[…] }
  const [tab, setTab]       = useS(0);       // 校稿頁：看第幾個單元

  useE(() => { if (open) { setTense(defaultTense || 't1'); setAG(3); setBC(5); setBusy(null); setErr(''); setRes(null); setTab(0);
    setWantLesson(true); setWantCheck(true); } }, [open]);
  const keep = useGenKeep('grgen', { open, has: !!res, busy: !!busy,
    title: ((T[tense] || {}).zh || '時態') + ' 時態題',
    data: { tense, aG, bC, wantLesson, wantCheck, res },
    apply: (d) => { setTense(d.tense); setAG(d.aG); setBC(d.bC); setWantLesson(d.wantLesson); setWantCheck(d.wantCheck); setRes(d.res); setTab(0); setErr(''); } });
  if (!open) return null;

  const meta = T[tense] || {};
  const totalUnits = (wantLesson ? 1 : 0) + (+aG) + (+bC) + (wantCheck ? 1 : 0);
  const run = async () => {
    setErr('');
    let done = 0;
    const tick = (label) => { done++; setBusy({ done, total: totalUnits, label }); };
    setBusy({ done: 0, total: totalUnits, label: '準備中' });
    try {
      let lesson = null;
      if (wantLesson) { lesson = await window.aiMakeLesson({ tense }); tick('教學卡'); }
      const r = await window.aiMakeGrammarSet({          // 驗收＝多出一組，最後改名
        tense, aGroups: (+aG) + (wantCheck ? 1 : 0), bCount: +bC,
        onProgress: (_d, _t, label) => tick(label),
      });
      const check = wantCheck ? r.A.pop() : null;
      setRes({ lesson, A: r.A, B: r.B, check }); setTab(0);
    } catch (e) { setErr((e && e.message) || 'AI 出題失敗，請再試一次。'); }
    setBusy(null);
  };

  const updA = (g, i, k, v) => setRes(r => ({ ...r, A: r.A.map((grp, gi) => gi !== g ? grp : grp.map((x, xi) => xi !== i ? x : { ...x, [k]: v })) }));
  const updC = (i, k, v) => setRes(r => ({ ...r, check: r.check.map((x, xi) => xi !== i ? x : { ...x, [k]: v }) }));
  const updAny = (cur, i, k, v) => (cur.kind === 'C' ? updC(i, k, v) : updA(cur.i, i, k, v));
  const updB = (i, k, v) => setRes(r => ({ ...r, B: r.B.map((x, xi) => xi !== i ? x : { ...x, [k]: v }) }));

  /* ── 第 1 步：設定 ── */
  if (!res) {
    return (
      <div className="modal-backdrop" onClick={nudge}>
        <div className={"modal" + nudgeCls} onClick={e => e.stopPropagation()}>
          <div className="modal-head">
            <h3>出<em>時態題目</em></h3>
            <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}><Icon name="close" size={14}/></button>
          </div>
          <div className="modal-body">
            <GenKeepBar keep={keep}/>
            <div className="field">
              <label className="field-label">哪一個時態</label>
              <div className="gr-tense-pick">
                {Object.keys(T).map(k => (
                  <button key={k} className={tense === k ? 'active' : ''} onClick={() => setTense(k)}>{T[k].zh}</button>
                ))}
              </div>
              <div className="field-help">{meta.en}</div>
            </div>
            <div className="gr-num-row">
              <div className="field">
                <label className="field-label">單句填空</label>
                <select value={aG} onChange={e => setAG(+e.target.value)}>
                  {[1,2,3,4,5].map(n => <option key={n} value={n}>{n} 組 · 共 {n*10} 題</option>)}
                </select>
                <div className="field-help">一組 10 題＝一個單元</div>
              </div>
              <div className="field">
                <label className="field-label">短文填空</label>
                <select value={bC} onChange={e => setBC(+e.target.value)}>
                  {[1,2,3,4,5,6].map(n => <option key={n} value={n}>{n} 篇</option>)}
                </select>
                <div className="field-help">一篇 5–8 個空＝一個單元</div>
              </div>
            </div>
            <div className="gr-extra">
              <label className={wantLesson ? 'on' : ''}>
                <input type="checkbox" checked={wantLesson} onChange={e => setWantLesson(e.target.checked)}/>
                <span><b>📘 教學卡（放最前面）</b>這是什麼／什麼時候用／形式表／常見錯誤／老師示範／小試身手</span>
              </label>
              <label className={wantCheck ? 'on' : ''}>
                <input type="checkbox" checked={wantCheck} onChange={e => setWantCheck(e.target.checked)}/>
                <span><b>🏁 驗收（放最後面）</b>再 10 題混合練習，80 分才算過關</span>
              </label>
            </div>
            <div className="field-help" style={{ marginTop: 10 }}>
              會建立 <b>{totalUnits}</b> 個單元，順序是「先教 → 再練 → 最後驗收」。出完先讓你逐題校稿，確認了才寫進題庫。
              AI 出的題目一定要看過——語意、介系詞、時間提示都可能有小問題。
            </div>
            {err && <div className="notify-msg err" style={{ marginTop: 10 }}>⚠️ {err}</div>}
            {busy && (
              <div className="gr-busy">
                <div className="gr-busy-bar"><i style={{ width: (busy.done / busy.total * 100) + '%' }}/></div>
                <span>出題中… {busy.done}/{busy.total} · {busy.label}</span>
              </div>
            )}
          </div>
          <div className="modal-foot">
            <button className="btn ghost" onClick={() => keep.close(onClose)}>取消</button>
            <button className="btn primary" disabled={!!busy} onClick={run}>
              {busy ? '出題中…' : `✨ 開始出題（${totalUnits} 個單元）→`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ── 第 2 步：校稿 ── */
  const units = (res.lesson ? [{ kind: 'L', i: 0, n: (res.lesson.check || []).length, name: '📘 教學卡' }] : [])
    .concat(res.A.map((g, i) => ({ kind: 'A', i, n: g.length, name: `單句填空 ${i + 1}` })))
    .concat(res.B.map((b, i) => ({ kind: 'B', i, n: window.grCountBlanks(b.passage), name: `短文 ${i + 1}` })))
    .concat(res.check ? [{ kind: 'C', i: 0, n: res.check.length, name: '🏁 驗收' }] : []);
  const cur = units[Math.min(tab, units.length - 1)];

  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>校稿 · <em>{meta.zh}</em></h3>
          <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}><Icon name="close" size={14}/></button>
        </div>
        <div className="modal-body">
          <div className="gr-tabs">
            {units.map((u, i) => (
              <button key={i} className={i === tab ? 'active' : ''} onClick={() => setTab(i)}>
                {u.name}<em>{u.n}</em>
              </button>
            ))}
          </div>

          {cur.kind === 'L' ? (
            <div className="gr-proof">
              <div className="field-help" style={{ marginBottom: 10 }}>
                這是學生按進單元第一眼看到的教學頁。文字都可以直接改；空白的區塊不會顯示。
              </div>
              <div className="field">
                <label className="field-label">一句話說明</label>
                <input value={res.lesson.lead || ''} onChange={e => setRes(r => ({ ...r, lesson: { ...r.lesson, lead: e.target.value } }))}/>
              </div>
              <div className="field">
                <label className="field-label">最後鼓勵的話</label>
                <input value={res.lesson.outro || ''} onChange={e => setRes(r => ({ ...r, lesson: { ...r.lesson, outro: e.target.value } }))}/>
              </div>
              <div className="field">
                <label className="field-label">其餘內容（什麼時候用／形式表／提示詞／常見錯誤／示範題／小試身手）</label>
                <textarea className="gr-passage" rows={14}
                  value={JSON.stringify({ uses: res.lesson.uses, forms: res.lesson.forms, clues: res.lesson.clues,
                    mistakes: res.lesson.mistakes, examples: res.lesson.examples, check: res.lesson.check }, null, 2)}
                  onChange={e => {
                    try { const o = JSON.parse(e.target.value); setRes(r => ({ ...r, lesson: { ...r.lesson, ...o } })); }
                    catch (err) { /* 打到一半還不是合法 JSON——先不動 */ }
                  }}/>
                <div className="field-help">改壞了也不要緊：格式不對就不會存進去，回上一步重出一次即可。</div>
              </div>
            </div>
          ) : (cur.kind === 'A' || cur.kind === 'C') ? (
            <div className="gr-proof">
              {(cur.kind === 'C' ? res.check : res.A[cur.i]).map((x, i) => {
                const ok = window.grValidA(x);
                return (
                  <div key={i} className={'gq-row' + (ok ? '' : ' bad')}>
                    <span className="gq-row-n">{i + 1}</span>
                    <div className="gq-row-f">
                      <textarea rows={2} value={x.prompt} onChange={e => updAny(cur, i, 'prompt', e.target.value)}/>
                      <div className="gq-row-2">
                        <div><label>答案</label><input value={x.answer} onChange={e => updAny(cur, i, 'answer', e.target.value)}/></div>
                        <div><label>中文解說</label><input value={x.explain} onChange={e => updAny(cur, i, 'explain', e.target.value)}/></div>
                      </div>
                      {!ok && <div className="gr-warn">⚠ 這題不符合規則：一句只能一個 ________、句尾要有 (原形動詞)、答案不能含 already/never/not 這類詞</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="gr-proof">
              <div className="field">
                <label className="field-label">標題</label>
                <input value={res.B[cur.i].title} onChange={e => updB(cur.i, 'title', e.target.value)}/>
              </div>
              <div className="field">
                <label className="field-label">
                  短文（空格寫成 <code>[答案](原形動詞)</code>，括號會顯示在空格旁邊當提示）
                </label>
                <textarea className="gr-passage" rows={11} value={res.B[cur.i].passage}
                  onChange={e => updB(cur.i, 'passage', e.target.value)}/>
                <div className="field-help">
                  目前 <b>{window.grCountBlanks(res.B[cur.i].passage)}</b> 個空格
                  {window.grValidB(res.B[cur.i]) ? ' ✓' : ' ⚠ 建議 5–8 個，且 [ ] 裡不要包含 already／never 這類副詞'}
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn ghost" onClick={() => setRes(null)}>← 重新設定</button>
          <button className="btn primary" onClick={() => { if (onCreate({ tense, zh: meta.zh, lesson: res.lesson, A: res.A, B: res.B, check: res.check }) !== false) keep.done(); }}>
            建立 {units.length} 個單元 →
          </button>
        </div>
      </div>
    </div>
  );
}

/* 把校稿完的結果變成真正的單元（Type A → type-answer；Type B → cloze） */
function grBuildItems({ tense, zh, lesson, A, B, check }) {
  const stamp = Date.now();
  const rnd = () => Math.random().toString(36).slice(2, 5);
  const out = [];
  if (lesson) {
    out.push({ id: 'gr' + stamp + 'ls' + rnd(), type: 'lesson', group: zh,
      title: `${zh} · 先看這裡`, zh: '這是什麼、怎麼用、常見錯誤、小試身手',
      order: 0,
      lead: lesson.lead || '', uses: lesson.uses || [], forms: lesson.forms || [],
      clues: lesson.clues || [], mistakes: lesson.mistakes || [],
      examples: lesson.examples || [], check: lesson.check || [], outro: lesson.outro || '' });
  }
  (A || []).forEach((grp, g) => {
    const items = (grp || []).filter(x => x.prompt && x.answer);
    if (!items.length) return;
    out.push({
      id: 'gr' + stamp + 'a' + g + rnd(), type: 'type-answer', group: zh, order: 1 + g / 100,
      title: `${zh} · 單句填空 ${g + 1}`, zh: `${items.length} 題 · 看句子打出正確的動詞形式`,
      pairs: items.map((x, i) => ({ id: 'p' + stamp + g + i + rnd(), prompt: x.prompt, answer: x.answer, explain: x.explain || '' })),
    });
  });
  if (check && check.length) {
    out.push({ id: 'gr' + stamp + 'ck' + rnd(), type: 'type-answer', group: zh, order: 9,
      title: `${zh} · 🏁 驗收`, zh: `${check.length} 題混合 · 80 分過關`,
      pairs: check.filter(x => x.prompt && x.answer).map((x, i) => ({
        id: 'p' + stamp + 'c' + i + rnd(), prompt: x.prompt, answer: x.answer, explain: x.explain || '' })) });
  }
  (B || []).forEach((p, i) => {
    if (!p || !p.passage) return;
    out.push({
      id: 'gr' + stamp + 'b' + i + rnd(), type: 'cloze', group: zh, order: 2 + i / 100,
      title: `${zh} · 短文填空 ${i + 1}${p.title ? `（${p.title}）` : ''}`,
      zh: `${window.grCountBlanks(p.passage)} 個空格 · 讀短文填動詞`,
      passage: p.passage,
    });
  });
  return out;
}

/* v834 文法／Word Study／閱讀的出題視窗共用「放在哪一週」（Alan：這三種也要能選週次）。
   每次打開都回到現在這一週；換週次時截止日跟著換成那一週的最後一天。
   ⚠ box() 是回傳 JSX 的普通函式，不要改成 <Box/>（v380 踩過：每次重繪會整段重掛）。 */
function useDestWeek({ open, weekId, weekChoices, groupNamesOf, setDue }) {
  const [wid, setWid] = useS('');
  useE(() => { if (open) setWid(''); }, [open, weekId]);
  const list = weekChoices || [], other = list.find(x => x.id === wid && x.id !== weekId) || null;
  const target = other ? other.id : weekId;
  const pick = (id) => {
    const to = list.find(x => x.id === id);
    setWid(id === weekId ? '' : id);
    setDue(id !== weekId && to && to.end && to.end >= qsNextSunday(0) ? to.end : qsNextSunday());
  };
  return {
    target, saved: other ? other.id : '',
    restore: (id) => setWid(list.some(x => x.id === id) ? id : ''),
    tag: other ? ` · 放到 ${other.label}` : '',
    box(cat, name) {
      if (list.length < 2) return null;
      const nm = String(name || '').trim().toLowerCase();
      const same = !!nm && ((groupNamesOf && groupNamesOf(target, cat)) || []).some(n => n.trim().toLowerCase() === nm);
      return (
        <div className="field qs-dest qs-destwk">
          <label className="field-label">放在哪一週</label>
          <select className="qs-sel" aria-label="放在哪一週" value={target} onChange={e => pick(e.target.value)}>
            {list.map(x => <option key={x.id} value={x.id}>{x.label}{x.id === weekId ? '（現在這一週）' : ''}{x.sub ? ` · ${x.sub}` : ''}</option>)}
          </select>
          {same && <div className="field-help qs-dest-warn">那一週已經有同名的一組，會加進去。想另開一組，把名字改掉就好。</div>}
        </div>
      );
    },
  };
}
/* v833 出題視窗「要放在哪裡」用的小工具（純函式，測試直接跑） */
function qsNextSunday(min) {   // 沒給 min＝至少明天之後的那個週日（跟以前一樣）；給 0＝今天
  const d = new Date(); if (min !== 0) d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function qsNextWeek(list, weekId) {   // 預設選「下一週」；已經是最後一週就選前一週
  const a = list || [], i = a.findIndex(x => x.id === weekId);
  return ((a[i + 1] || a[i - 1] || a[0]) || {}).id || '';
}
function qsFreeName(name, taken) {    // Animal Mimics → Animal Mimics (2)；已經有 (2) 就 (3)
  const has = new Set((taken || []).map(x => String(x).trim().toLowerCase())), base = String(name || '').trim().replace(/\s*\(\d+\)$/, '');
  let n = 2; while (has.has(`${base} (${n})`.toLowerCase())) n++;
  return `${base} (${n})`;
}
function QuickSetModal({ open, categories, defaultCat, existingGroups, roster, perStudent, defaultGrade, defaultTitle, defaultText, defaultImages, alreadyHave, weekId, weekChoices, groupNamesOf, onClose, onCreate }) {
  const [nudgeCls, nudge] = useModalNudge();   // v461：點背景不關閉，只晃一下
  const [text, setText]   = useS('');
  const [title, setTitle] = useS('');
  const [cat, setCat]     = useS(defaultCat || 'vocab');
  /* v833（Alan：「再出一份新的題目，應該可以選擇這一組裡面新增，還是直接新增到其他週」）：
     same＝加進這一組、new＝這一週另開一組、week＝放到別週 */
  const fromGroup = !!(alreadyHave && alreadyHave.length);
  const [dest, setDest]     = useS('same');
  const [toWeek, setToWeek] = useS('');
  const [picked, setPicked] = useS({ flashcard: true, 'def-match': true, spelling: true, quiz: true, fillblank: true, story: true });
  /* v379：AI 出題。Alan 的配對連線是「英文單字 → 英文定義」、填空是「情境例句＋中文解說」，
     不是單字表就能生出來的東西——他本來都貼給 ChatGPT 再匯入。
     出完先進「校稿」畫面，每一格都可以改，確認了才寫進週次。 */
  const [useAI, setUseAI]   = useS(true);
  /* v442（Alan：「我也有 G1 G2 的學生，生成出來的題目要簡單一點…分級 G1G2／G3G4／G5G6，
     但一定都要給 context clue」）：句子的難度跟著年級走，線索一律都要有。 */
  const [grade, setGrade]   = useS(defaultGrade || 'g4');
  const [busy, setBusy]     = useS(0);       // 0=沒在跑，否則是已完成的字數
  // v476：單字題目做完之後，短文填空／字義選擇還在跑——畫面要講出來，不要停在 8/8
  const [slow, setSlow]     = useS([]);
  const [aiErr, setAiErr]   = useS('');
  const [aiNote, setAiNote] = useS('');            // v445：這次的特別要求（直接寫給 AI）
  const [rows, setRows]     = useS(null);    // AI 回來的結果（校稿中）
  /* v542：短文填空從「一篇」變成「一疊」——合併 24 個單字時要出好幾篇。
     ⚠ 舊的 story 欄位還留在 qsBuildItems 收得到的範圍內（別條路還在用）。 */
  const [stories, setStories] = useS([]);   // v406: AI 出的短文填空（校稿中一起改）
  /* v542（Alan：「盡量每一次練習都是在 10 題內」）：一個練習最多幾題，程式照這個切 */
  const [maxQ, setMaxQ] = useS(window.QS_MAX_Q || 10);
  const [reStoryAt, setReStoryAt] = useS(-1);   // 正在重生第幾篇
  const [sense, setSense]   = useS([]);      // v468: 字義選擇題（康橋考卷第一大題）
  /* v380（Alan：「不用一整包要一份一份指定」）：建立的同時就指派出去。
     學期＝整組設為本週作業（含截止日）；暑假題庫＝勾選要給哪些學生。 */
  const [assign, setAssign] = useS(true);
  const [due, setDue]       = useS('');
  const [who, setWho]       = useS([]);       // 只有 perStudent 模式用得到
  const [keptImgs, setKeptImgs] = useS(null);   // v751：接回來的那一份原本帶的單字圖片
  const imgMap = keptImgs || defaultImages;
  /* v756: 以前做過的字自動帶圖。imgPick[字]＝false 這張不要／網址＝老師點了要用 */
  const wiState = window.useWordImages(open);
  const [imgPick, setImgPick] = useS({});
  const keep = useGenKeep('quickset', { open, has: !!rows, busy: !!busy, title: title.trim(),
    data: { text, title, cat, picked, grade, aiNote, rows, stories, sense, maxQ, useAI, assign, due, who, images: imgMap || null, imgPick, dest, toWeek },
    apply: (d) => { setText(d.text); setTitle(d.title); setCat(d.cat); setPicked(d.picked); setGrade(d.grade); setAiNote(d.aiNote || '');
      setMaxQ(d.maxQ); setUseAI(d.useAI); setAssign(d.assign); gkDue(d.due, setDue); setWho(d.who || []); setKeptImgs(d.images || null); setImgPick(d.imgPick || {}); const okWk = !!d.toWeek && (weekChoices || []).some(x => x.id === d.toWeek && x.id !== weekId);
      setDest(d.dest === 'week' && !okWk ? 'new' : (d.dest || (fromGroup ? 'same' : 'new'))); setToWeek(okWk ? d.toWeek : '');
      setStories(d.stories || []); setSense(d.sense || []); setRows(d.rows); setAiErr(''); } });
  useE(() => {
    if (open) { setText(defaultText || '');   /* v474：連現成的單字也先填好，不用再貼一次 */ setTitle(defaultTitle || '');   /* v454：在同一組再出一份＝名字先填好 */
      /* 🔴 v475（Alan：「我只是這一組忘記生成哪一個，不應該全部重刪掉再生成一次」）：
         這一組已經有的題型先取消勾選 → 按下去就只補漏掉的那幾個。
         老師還是可以自己勾回去（他可能就是想重出一份不一樣的）。 */
      /* 🔴 v487：這個 setPicked 本來在同一個 effect 的**最後面又寫了一次**
         （`setPicked({flashcard:true, …})`），把上面這段無條件蓋掉 →
         v475 的「只補漏掉的那一個題型」從上線起就沒生效過，
         而且那份預設清單裡沒有 sense，所以「字義選擇」永遠是沒勾的。
         ⚠ 同一個狀態在同一個 effect 裡設兩次，後面那次一定贏；
           jsxcheck 抓不到這種（兩行都是合法的）。 */
      if (alreadyHave && alreadyHave.length) {
        setPicked(QS_KINDS.reduce((a3, k) => { a3[k.id] = alreadyHave.indexOf(k.id) < 0; return a3; }, {}));
      } else {
        setPicked(QS_DEFAULT_KINDS.reduce((a3, k) => { a3[k] = true; return a3; }, {}));
      } setCat(defaultCat || 'vocab'); setRows(null); setStories([]); setSense([]); setReStoryAt(-1); setAiErr(''); setBusy(0); setUseAI(true); setKeptImgs(null); setImgPick({});
      setAssign(true); setWho([]); setDest(fromGroup ? 'same' : 'new'); setToWeek('');
      // 預設截止日＝這個週日（大部分作業都是一週）
      setDue(qsNextSunday()); }
  }, [open]);
  if (!open) return null;

  /* v833 換放的地方：題型預設（加進這一組＝只補還沒有的；另開／別週＝整套）、名字、截止日一起跟著換 */
  const wkList = (weekChoices || []).filter(x => x.id !== weekId);
  const pickDest = (d, wid) => {
    const tw = d === 'week' ? (wid || toWeek || qsNextWeek(weekChoices, weekId)) : '';
    if (d !== dest && fromGroup) setPicked(QS_KINDS.reduce((a, k) => { a[k.id] = d === 'same' ? alreadyHave.indexOf(k.id) < 0 : (alreadyHave.indexOf(k.id) >= 0 || QS_DEFAULT_KINDS.indexOf(k.id) >= 0); return a; }, {}));
    if (d !== dest && fromGroup && defaultTitle) {
      const auto = qsFreeName(defaultTitle, groupNamesOf ? groupNamesOf(weekId, cat) : []);
      if (d === 'new' && title.trim() === defaultTitle.trim()) setTitle(auto);
      if (d !== 'new' && (title === auto || d === 'same')) setTitle(defaultTitle);   // 加進這一組＝名字一定要一樣
    }
    const end = tw && ((weekChoices || []).find(x => x.id === tw) || {}).end;
    setDue(end && end >= qsNextSunday(0) ? end : qsNextSunday());
    setDest(d); setToWeek(tw);
  };
  const target = dest === 'week' && toWeek ? toWeek : weekId;
  const targetName = ((weekChoices || []).find(x => x.id === target) || {}).label || '';
  /* 名字一樣就會併成同一組 → 另開一組時不准同名；別週已經有同名的先講清楚 */
  const sameName = dest !== 'same' && !!title.trim() && ((groupNamesOf && groupNamesOf(target, cat)) || []).some(n => n.trim().toLowerCase() === title.trim().toLowerCase());
  const words = qsParseWords(text);
  const withZh = words.filter(w => w.zh);
  const withEx = words.filter(w => qsBlank(w.example, w.term));
  const withDef = words.filter(w => w.def);        // v445：老師自己寫的英文定義
  /* ⚠ 開了 AI 就不需要自己先寫中文／例句——句子和定義都是 AI 出的。
     沒開 AI 才需要：配對要有中文、填空要有例句。 */
  const canDo = {
    flashcard: words.length >= 1,
    'def-match': (useAI ? words.length : withZh.length) >= 2,
    spelling: words.length >= 1,
    quiz: (useAI ? words.length : withZh.length) >= 2,
    fillblank: (useAI ? words.length : withEx.length) >= 2,
    // v406: 短文填空一定要 AI（要寫一整篇故事），而且太少字寫不成故事
    story: useAI && words.length >= 3,
    /* 🔴 v473：v468 做了「字義選擇」卻漏了這一行 → canDo.sense 是 undefined
       → 選項永遠是灰的、寫著「資料不夠」，做出來到現在一次都按不下去。
       它要 AI（干擾項是同一個字的其他語意，程式生不出來），
       而且 qsBuildItems 至少要 2 題才會建單元。 */
    sense: useAI && words.length >= 2,
    writing: words.length >= 1,
  };
  const chosen = QS_KINDS.filter(k => picked[k.id] && canDo[k.id]);
  const ready = title.trim() && words.length >= 1 && chosen.length >= 1 && !(dest === 'new' && fromGroup && sameName);
  const wantAI = useAI && (picked['def-match'] || picked.fillblank || picked.story || picked.sense);

  const runAI = async () => {
    setAiErr(''); setBusy(0.0001);
    try {
      /* v406：單字題目與短文同時送出去（兩個獨立請求）。
         AI 的延遲幾乎全是「吐字時間」，並行送出總時間就是比較慢的那一個，
         不是兩個相加。短文失敗不影響單字題目——它只是少一個練習。
         v407：短文的第三層保底要用到「填空題」的例句，所以把同一個 promise
         當 rescue 傳進去——它只在真的漏字時才會 await，並行完全沒被打斷。 */
      const drop = (n2) => setSlow(xs => xs.filter(x => x !== n2));
      /* v831：每一格只能有一個合理答案——出完再叫另一個 AI 逐格檢查，不清楚的重寫（vocab-clear.js） */
      const VC = window.VocabClear, vcNote = VC.note(aiNote);
      const exP = VC.rows(window.aiMakeVocabExercises(words, { hint: title.trim(), grade, teacherNote: vcNote, onProgress: (done) => setBusy(done) }),
        { words, grade, ask: picked.fillblank && window._aiAsk, onStage: () => setSlow(xs => xs.concat('填空的選項檢查')) });
      const seP = (picked.sense && canDo.sense && window.aiMakeVocabSense)
        ? window.aiMakeVocabSense(words, { hint: title.trim(), grade, teacherNote: aiNote })
            .catch(e => e).then(x => { drop('字義選擇'); return x; })
        : Promise.resolve(null);
      /* v542：一次出好幾篇（幾篇由程式照單字數算，不是叫 AI 自己拆——
         Alan 試過在「特別要求」裡叫 AI 拆三篇，做不到）。 */
      const stP = (picked.story && canDo.story && window.aiMakeVocabStories)
        ? VC.stories(window.aiMakeVocabStories(words, { hint: title.trim(), grade, teacherNote: vcNote,
            per: Math.min(maxQ, (window.QS_SPLIT && window.QS_SPLIT.story.per) || 6),
            rescue: () => exP }), { words, ask: window._aiAsk })
            .catch(e => e).then(x => { drop('短文填空'); return x; })
        : Promise.resolve(null);
      exP.then(() => setSlow([
        (picked.story && canDo.story) && '短文填空',
        (picked.sense && canDo.sense) && '字義選擇'].filter(Boolean)));
      const [r, st0, se0] = await Promise.all([exP, stP, seP]);
      setSlow([]);
      /* 🔴 v473：本來是 .catch(() => null)——短文或字義選擇失敗時**悄悄少一個單元**，
         老師只看得到「短文填空不見了」，完全不知道發生什麼事（Alan 就是這樣回報的）。
         它們失敗不該拖垮其他已經出好的練習，但一定要講出來。 */
      const soft = [];
      const st = (st0 instanceof Error) ? (soft.push('短文填空'), []) : (st0 || []);
      const se = (se0 instanceof Error) ? (soft.push('字義選擇'), null) : se0;
      /* ⚠ 一篇失敗不可以拖垮其他篇，但失敗的那幾篇要講出來（v473 的教訓） */
      const bad = st.filter(x => x && x.error).length;
      if (bad) soft.push(`短文填空有 ${bad} 篇`);
      const unsure = (r._clear && r._clear.failed) || st.some(x => x && x.clearFailed);
      setRows(r);
      setStories(st.filter(x => x && !x.error));
      setSense(se || []);
      if (soft.length) setAiErr(`其他都出好了，只有${soft.join('、')}這次沒出來（AI 回得不乾淨）。想要的話再按一次。`);
      else if (unsure) setAiErr('題目都出好了，但「選項會不會有兩個都對」這次沒檢查完（AI 忙線）。建立前請自己看一下填空題。');
    } catch (e) { setAiErr((e && e.message) || 'AI 出題失敗，請再試一次。'); }
    setSlow([]); setBusy(0);   // v476：失敗也要歸零，不然按鈕永遠卡在「還在出…」
  };
  const updRow = (i, k, v) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: v } : r));
  /* v475：單字表是純文字帶不了圖片，所以用「單字→圖片」對照表解析完再貼回去。
     不然「再出一份」補出來的單字卡又是白的。 */
  const ownImg = (w) => {
    const u = w.imageUrl || (imgMap && imgMap[String(w.term || '').toLowerCase()]) || '';
    return window.wordImages && window.wordImages.expires(u) ? '' : u;   // v757: 失效的舊圖不要照抄
  };
  /* 中文沒貼的用 AI 出的那個比（老師沒貼中文時，出完題才比得出「意思一不一樣」） */
  const reuse = !window.wordImages ? [] : words.map(w => {
    if (ownImg(w)) return null;
    const zh = w.zh || ((rows || []).find(r => r.term === w.term) || {}).zh || '';
    const list = window.wordImages.find(w.term, zh);
    if (!list.length) return null;
    const key = window.wordImages.key(w.term);
    const best = list.find(x => x.url === imgPick[key]) || list[0];
    const url = imgPick[key] === false ? '' : (imgPick[key] === best.url || best.same) ? best.url : '';
    return { key, term: w.term, best, url };
  }).filter((x, i, all) => x && all.findIndex(y => y && y.key === x.key) === i);
  const withImgs = words.map(w => {
    const own = ownImg(w);
    if (own) return { ...w, imageUrl: own };
    const r = window.wordImages && reuse.find(x => x.key === window.wordImages.key(w.term));
    if (!r) return w;
    return r.url ? { ...w, imageUrl: r.url } : { ...w, noImage: true };
  });
  const imagePanel = () => {
    if (!words.length || !picked.flashcard) return null;
    const n = reuse.filter(x => x.url).length;
    if (!reuse.length) {
      return wiState === 'loading' ? <div className="wi-panel wi-wait">🖼️ 正在找以前用過的圖片…</div>
        : wiState === 'failed' ? <div className="wi-panel wi-wait">⚠️ 這次沒讀到以前的圖片（網路不穩？關掉視窗再開一次）</div>
        : <div className="wi-panel wi-wait">🖼️ 這批單字以前沒有配過圖，建立後再到單字卡裡找。</div>;
    }
    return (
      <div className="wi-panel">
        <div className="wi-head"><b>🖼️ 以前做過的圖片</b><span>{n} 個字直接帶上，不用再找</span></div>
        <div className="wi-grid">
          {reuse.map(x => (
            <button key={x.key} type="button" className={'wi-item' + (x.url ? ' on' : '')} aria-pressed={!!x.url}
              onClick={() => setImgPick(m => ({ ...m, [x.key]: x.url ? false : x.best.url }))}>
              <img src={x.best.url} alt="" loading="lazy"/>
              <b>{x.term}</b>
              <small>{x.best.from}{x.best.zh ? ' · ' + x.best.zh : ''}</small>
              <em>{x.url ? '✓ 會帶上' : x.best.same ? '不帶' : '意思可能不同，點一下才用'}</em>
            </button>
          ))}
        </div>
        <div className="field-help">點一下圖片可以取消或選回來；建立之後在單字卡裡一樣可以換。</div>
      </div>
    );
  };
  const payload = (extra) => ({ words: withImgs, title: title.trim(), cat, kinds: chosen.map(k => k.id),
    stories, sense, maxQ, toWeek: target,
    assign: assign ? (perStudent ? { students: who } : { dueDate: due }) : null, ...extra });

  /* ⚠ 不要寫成 `const AssignBox = () => …` 再用 <AssignBox/> 那種寫法：
     那樣每次重繪都是一個新的元件型別，React 會把整段拆掉重掛，
     勾第二個學生時第一個已經被換成新的 DOM 節點＝點不到（實測踩過）。
     這裡是「回傳 JSX 的普通函式」，等同直接內嵌。 */
  const assignBox = () => (
    <div className={'qs-assign' + (assign ? ' on' : '')}>
      <label className="qs-assign-head">
        <input type="checkbox" checked={assign} onChange={e => setAssign(e.target.checked)}/>
        <span>建立後<b>整組直接指派</b>（{chosen.length} 個練習一次派出去，不用一份一份設）</span>
      </label>
      {assign && (perStudent ? (
        <div className="qs-who">
          <div className="qs-who-bar">
            <span>指派給（{who.length}/{(roster || []).length}）</span>
            <button type="button" onClick={() => setWho((roster || []).map(r => r.email))}>全選</button>
            <button type="button" onClick={() => setWho([])}>全不選</button>
          </div>
          <div className="qs-who-list">
            {(roster || []).map(r => (
              <label key={r.email} className={'qs-who-item' + (who.indexOf(r.email) >= 0 ? ' on' : '')}>
                <input type="checkbox" checked={who.indexOf(r.email) >= 0}
                  onChange={e => setWho(w => e.target.checked ? w.concat(r.email) : w.filter(x => x !== r.email))}/>
                {r.name || r.email}
              </label>
            ))}
            {!(roster || []).length && <span className="qs-who-empty">名單還沒載入</span>}
          </div>
        </div>
      ) : (
        <div className="qs-due">
          <label>截止日</label>
          <input type="date" value={due} onChange={e => setDue(e.target.value)}/>
          <span className="qs-due-n">整組會出現在學生的「今天的任務」</span>
        </div>
      ))}
    </div>
  );

  /* ── 第 2 步：AI 出完了，逐題校稿 ── */
  if (rows) {
    return (
      <div className="modal-backdrop" onClick={nudge}>
        <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
          <div className="modal-head">
            <h3>校稿 · <em>{title}</em></h3>
            <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}><Icon name="close" size={14}/></button>
          </div>
          <div className="modal-body">
            <div className="field-help" style={{ marginBottom: 10 }}>
              AI 出好了 <b>{rows.length}</b> 個字。<b>每一格都可以直接改</b>，確認沒問題再建立。
              空白的欄位會自動跳過那一題。
              {dest === 'week' && <b className="qs-dest-warn"> 會放到「{targetName}」。</b>}
            </div>
            {assignBox()}
            {imagePanel()}
            {/* v406：短文填空的校稿。AI 生出來的東西一律用程式驗一次再讓老師看
                （這個專案吃過「AI 說有就當作有」的虧）——漏字／挖錯字／答案寫在
                括號外面都直接標出來，老師改完就能用。 */}
            {picked.story && canDo.story && (() => {
              /* v542：短文填空變成**一疊**（合併 24 個字要出好幾篇）。
                 每一篇各自校稿、各自「換一篇」——換掉一篇不要動到其他篇。 */
              const nWant = window.qsChunkEven
                ? window.qsChunkEven(words, Math.max(3, Math.min(maxQ,
                    (window.QS_SPLIT && window.QS_SPLIT.story.per) || 6))).length
                : 1;
              const upd = (si, patch) => setStories(xs => xs.map((x, j) => j === si ? { ...x, ...patch } : x));
              return (
                <div className="qs-story">
                  <div className="qs-story-head">
                    <b>📖 短文填空</b>
                    <span className={'qs-story-n' + (stories.length ? '' : ' warn')}>
                      {stories.length ? `${stories.length} 篇` : '這次沒生出來'}
                      {stories.length && stories.length < nWant ? `（少了 ${nWant - stories.length} 篇）` : ''}
                    </span>
                  </div>
                  {!stories.length && (
                    <div className="qs-story-warn">
                      ⚠ 這次沒生出來（其他 {Math.max(0, chosen.length - 1)} 個練習不受影響）——
                      再按一次「AI 出題」，或直接建立、之後再補。
                    </div>
                  )}
                  {stories.map((story, si) => {
                    const mine = (story.words || []).length ? story.words : words;
                    const nb = ((story.passage || '').match(/\[[^\]]+\]/g) || []).length;
                    const c = story.check || {};
                    const bad = [];
                    if ((c.missing || []).length) bad.push(`短文裡沒有出現：${c.missing.join('、')}`);
                    if ((c.extra || []).length)   bad.push(`挖到不是這一課的字：${c.extra.join('、')}`);
                    if ((c.leaked || []).length)  bad.push(`答案出現在括號外面：${c.leaked.join('、')}`);
                    if ((c.dupes || []).length)   bad.push(`同一個字用了兩次以上（一個字只能用一次）：${c.dupes.join('、')}`);   // v603
                    if ((story.unclear || []).length) bad.push(`第 ${story.unclear.join('、')} 格可能有兩個字都說得通，請看一下`);   // v831
                    if (c.short)                  bad.push(`文章偏短（${c.wordCount} 字，建議 150 字以上，結構才完整）`);   // v604
                    return (
                      <div className="qs-story-one" key={si}>
                        <div className="qs-story-head">
                          <span className="qs-story-i">{stories.length > 1 ? `第 ${si + 1} 篇` : '短文'}</span>
                          <span className="qs-story-n">{nb} 個空格</span>
                          <span style={{flex:1}}/>
                          {/* v407：程式修 → 重生 3 輪 → 填空題例句保底之後，最後的人工開關。
                              v542 ⚠ 只換這一篇，而且只用**這一篇自己的那幾個字**。 */}
                          <button type="button" className="qs-story-re" disabled={reStoryAt >= 0}
                            onClick={async () => {
                              setReStoryAt(si);
                              try {
                                const st2 = await window.VocabClear.story(await window.aiMakeVocabStory(mine, {
                                  hint: title.trim(), grade, teacherNote: window.VocabClear.note(aiNote),
                                  blanks: Math.min(maxQ, (window.QS_SPLIT && window.QS_SPLIT.story.per) || 6),
                                  avoid: stories.filter((_, j) => j !== si).map(x => String(x.full || x.passage || '')),
                                  rescue: () => rows }), { words, ask: window._aiAsk });
                                if (st2) upd(si, { ...st2, words: mine });
                              } catch (e) { /* 失敗就維持原本那一篇，不要把老師手上的東西弄不見 */ }
                              setReStoryAt(-1);
                            }}>{reStoryAt === si ? '生成中…' : '🔁 換一篇'}</button>
                        </div>
                        <label className="qs-story-lab">標題</label>
                        <input value={story.title || ''} onChange={e => upd(si, { title: e.target.value })}/>
                        <label className="qs-story-lab">
                          短文（<code>[答案]</code> 是空格，後面可以加 <code>(提示)</code>，
                          例：<code>[soaring](ing)</code>）
                          <span className="qs-story-sub">
                            · 挖 {nb} 格，Word Bank 給 {Math.min(
                              (window.QS_SPLIT && window.QS_SPLIT.story.bank) || 10, words.length)} 個字
                            （其他當誘答）——想多挖就自己加 <code>[ ]</code>
                          </span>
                        </label>
                        <textarea rows={7} value={story.passage || ''}
                          onChange={e => upd(si, { passage: e.target.value,
                            check: window.storyCheck ? window.storyCheck(e.target.value, mine, { partial: true }) : c })}/>
                        {bad.length
                          ? <div className="qs-story-warn">⚠ {bad.join('；')}</div>
                          : <div className="qs-story-ok">✓ 這一篇的單字都在、挖了 {nb} 格，沒有洩漏答案</div>}
                        {(story.fixes || []).length > 0 && (
                          <div className="qs-story-fix">🔧 已自動修好：{story.fixes.join('；')}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
            {/* v468：字義選擇題的校稿（康橋考卷第一大題）。
                出題時已經讓第二個 AI 自己讀短文作答、對不上就重出一次——
                實測第一輪大約一半會被擋掉（都是真的把答案標錯），所以這一關不能省。 */}
            {(sense || []).length > 0 && (
              <div className="qs-story" style={{ marginBottom: 12 }}>
                <div className="qs-story-head">
                  <b>🔍 字義選擇</b>
                  <span className="qs-story-n">{sense.length} 題</span>
                  {sense.length < words.length && (
                    <span className="qs-story-n warn">{words.length - sense.length} 個字沒出成功（答案對不上就不給學生）</span>
                  )}
                </div>
                {sense.map((x, i) => (
                  <div key={i} className="qs-sense-q">
                    <div className="qs-sense-head">
                      <b>{x.word}</b>{x.title && <em>{x.title}</em>}
                    </div>
                    <textarea rows={2} value={x.passage}
                      onChange={e => setSense(ss => ss.map((y, j) => j === i ? { ...y, passage: e.target.value } : y))}/>
                    {x.options.map((o, oi) => (
                      <label key={oi} className={'qs-sense-opt' + (oi === x.answer ? ' on' : '')}>
                        <input type="radio" checked={oi === x.answer}
                          onChange={() => setSense(ss => ss.map((y, j) => j === i ? { ...y, answer: oi } : y))}/>
                        <input value={o}
                          onChange={e => setSense(ss => ss.map((y, j) => j === i
                            ? { ...y, options: y.options.map((z, k) => k === oi ? e.target.value : z) } : y))}/>
                      </label>
                    ))}
                    <div className="field-help">{x.explain}</div>
                  </div>
                ))}
                <div className="field-help">
                  ⚠ 四個選項要<b>全部都是定義</b>，而且錯的三個要是<b>這個字的其他意思</b>
                  （像考卷上的 shade：涼爽處／偏暗的顏色／燈罩／把東西藏起來）。
                  換成別的單字的定義就變回配對題了。
                </div>
              </div>
            )}
            <div className="qs-proof" style={{ marginTop: 12 }}>
              {rows.map((r, i) => (
                <div key={i} className="qs-proof-row">
                  <div className="qs-proof-w">
                    <input value={r.word} onChange={e => updRow(i, 'word', e.target.value)}/>
                    <input className="qs-proof-zhin" value={r.zh} placeholder="中文意思"
                      onChange={e => updRow(i, 'zh', e.target.value)}/>
                  </div>
                  <div className="qs-proof-f">
                    <label>英文定義（配對連線用）</label>
                    <textarea rows={2} value={r.def} onChange={e => updRow(i, 'def', e.target.value)}/>
                    <label>情境例句（填空用，空格請留 <code>___</code>）</label>
                    <textarea rows={2} value={r.sentence} onChange={e => updRow(i, 'sentence', e.target.value)}/>
                    <div className="qs-proof-2">
                      <div><label>答案</label><input value={r.answer} onChange={e => updRow(i, 'answer', e.target.value)}/></div>
                      <div><label>中文解說</label><textarea rows={2} value={r.explain} onChange={e => updRow(i, 'explain', e.target.value)}/></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="modal-foot">
            <button className="btn ghost" onClick={() => setRows(null)}>← 回上一步</button>
            <button className="btn ghost" onClick={runAI} disabled={!!busy}>{busy ? '重新出題中…' : '↻ 重新出一次'}</button>
            <button className="btn primary" onClick={() => { if (onCreate(payload({ ai: rows })) !== false) keep.done(); }}>
              建立 {chosen.length} 個練習{assign ? '並指派' : ''} →
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>貼一次單字，<em>一次建立整套練習</em></h3>
          <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}><Icon name="close" size={14}/></button>
        </div>

        <div className="modal-body">
          <GenKeepBar keep={keep}/>
          <div className="qs-grid">
            <div>
              <div className="field">
                <label className="field-label">單字清單</label>
                <textarea className="qs-ta" rows={11} value={text} onChange={e => setText(e.target.value)}
                  placeholder={"一行一個字：英文 - 中文 - 例句 - 英文定義（中文之後都可以省略）\n也可以直接從 Excel／Google 試算表整段貼過來\n\npharaoh - 法老 - The pharaoh ruled ancient Egypt. - a king in ancient Egypt\npyramid - 金字塔 - They built a huge pyramid.\ntomb - 墳墓"}/>
                <div className="field-help">
                  分隔符號 Tab／<code>|</code>／逗號／<code> - </code> 都吃。
                  目前 <b>{words.length}</b> 個字（有中文 {withZh.length}、有例句 {withEx.length}、有定義 {withDef.length}）。
                  {withDef.length > 0 && <>　你寫的 {withDef.length} 個定義會<b>原封不動</b>使用（配對、選擇題、解說都用同一句），AI 不會另外改寫；沒寫定義的那幾個才由 AI 補。</>}
                </div>
              </div>
            </div>

            <div>
              {wkList.length > 0 && (
                <div className="field qs-dest">
                  <label className="field-label">要放在哪裡</label>
                  <div className="qs-dest-btns" role="radiogroup" aria-label="要放在哪裡">
                    {(fromGroup ? [['same', '加進這一組'], ['new', '這一週另開一組'], ['week', '放到其他週']] : [['new', '這一週'], ['week', '放到其他週']]).map(([id, zh]) => (
                      <button key={id} type="button" role="radio" aria-checked={dest === id} className={dest === id ? 'on' : ''} onClick={() => pickDest(id)}>{zh}</button>))}
                  </div>
                  {dest === 'week' && (
                    <select className="qs-sel" aria-label="選哪一週" value={toWeek} onChange={e => pickDest('week', e.target.value)}>
                      {wkList.map(x => <option key={x.id} value={x.id}>{x.label}{x.sub ? ` · ${x.sub}` : ''}</option>)}
                    </select>)}
                </div>
              )}
              <div className="field">
                <label className="field-label">這一組叫什麼</label>
                <input value={title} onChange={e => setTitle(e.target.value)}
                  placeholder="例：Unit 5 · Ancient Egypt" disabled={fromGroup && dest === 'same'}/>
                <div className="field-help">{fromGroup && dest === 'same' ? '會加進這一組，所以名字不能改。' : '所有練習都會用這個名字，並自動歸成同一組。'}</div>
                {sameName && fromGroup && dest === 'new' && <div className="field-help qs-dest-warn">這個名字已經有了，會併在一起。要另開一組請換個名字。</div>}
                {sameName && dest === 'week' && <div className="field-help qs-dest-warn">「{targetName}」已經有同名的一組，會加進那一組，不會另開。</div>}
              </div>
              <div className="field">
                <label className="field-label">放在哪一類</label>
                <select className="qs-sel" value={cat} onChange={e => setCat(e.target.value)}>
                  {(categories || []).map(c => <option key={c.id} value={c.id}>{c.zh || c.titleZh || c.title || c.id}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="field-label">要建立哪些練習</label>
                {/* v475：從「在這一組再出一份」進來時，已經有的題型先取消勾選，
                    老師只要按下去就補漏掉的那幾個，不用整組刪掉重生成。 */}
                {fromGroup && dest === 'same' && (
                  <div className="field-help qs-have">
                    這一組已經有：<b>{QS_KINDS.filter(k => alreadyHave.indexOf(k.id) >= 0).map(k => k.zh).join('、')}</b>。
                    下面只先勾<b>還沒有的</b>——按下去就只補那幾個，原本的一題都不會動。
                    想重出一份不一樣的，自己勾回去就好。
                  </div>
                )}
                <div className="qs-kinds">
                  {QS_KINDS.map(k => {
                    const ok = canDo[k.id];
                    const has = dest === 'same' && !!(alreadyHave && alreadyHave.indexOf(k.id) >= 0);
                    return (
                      <label key={k.id} className={'qs-kind' + (picked[k.id] && ok ? ' on' : '') + (ok ? '' : ' off')}>
                        <input type="checkbox" disabled={!ok} checked={!!picked[k.id] && ok}
                          onChange={e => setPicked(p => ({ ...p, [k.id]: e.target.checked }))}/>
                        <span className="qs-kind-zh">{k.zh}{has && <em className="qs-kind-has">已經有了</em>}</span>
                        <span className="qs-kind-note">{ok ? k.note : '資料不夠：' + k.note}</span>
                      </label>
                    );
                  })}
                </div>
                {/* ══ v542（Alan 合併 24 個單字之後）══
                    「字義選擇不可能一次的練習就 24 題，這樣也太久，小孩會沒耐心」
                    ⭐ 切幾份是**程式**算的（平均分，24 → 8/8/8 不是 10/10/4）。 */}
                <div className="qs-split">
                  <label className="qs-split-l">一個練習最多</label>
                  <input className="qs-split-n" type="number" min="2" max="40" value={maxQ}
                    onChange={e => setMaxQ(Math.max(2, Math.min(40, +e.target.value || 10)))}/>
                  <span className="qs-split-l">題</span>
                  <span className="qs-split-n2">{(() => {
                    const n = words.length;
                    if (!n) return '貼上單字之後會算給你看';
                    const g = window.qsChunkEven ? window.qsChunkEven(words, maxQ) : [words];
                    const sePer = Math.min(maxQ, (window.QS_SPLIT && window.QS_SPLIT.sense.per) || 8);
                    const sg = window.qsChunkEven ? window.qsChunkEven(words, sePer) : [words];
                    const stPer = Math.max(3, Math.min(maxQ, (window.QS_SPLIT && window.QS_SPLIT.story.per) || 6));
                    const st = window.qsChunkEven ? window.qsChunkEven(words, stPer) : [words];
                    const bits = [`${n} 個字 → 測驗／填空／聽寫各 ${g.length} 份（${g.map(x => x.length).join('+')} 題）`];
                    if (picked.sense && canDo.sense) bits.push(`字義選擇 ${sg.length} 份`);
                    if (picked.story && canDo.story) bits.push(`短文 ${st.length} 篇（每篇挖 ${Math.min(stPer, st[0].length)} 格）`);
                    if (picked.writing) {
                      const wrPer = (window.QS_SPLIT && window.QS_SPLIT.writing && window.QS_SPLIT.writing.per) || 5;
                      const wg = window.qsChunkEven ? window.qsChunkEven(words, wrPer) : [words];
                      bits.push(`造句 ${wg.length} 份（${wg.map(x => x.length).join('+')} 題）`);
                    }
                    bits.push('單字卡不切');
                    return bits.join('　·　');
                  })()}</span>
                </div>
              </div>
            </div>
          </div>

          {imagePanel()}

          <label className={'qs-ai' + (useAI ? ' on' : '')}>
            <input type="checkbox" checked={useAI} onChange={e => setUseAI(e.target.checked)}/>
            <span className="qs-ai-t">✨ 用 AI 出題（配對連線的<b>英文定義</b>、填空的<b>情境例句＋中文解說</b>）</span>
            <span className="qs-ai-n">
              出完會先讓你逐題校稿再建立。不勾的話：配對＝單字對中文、填空＝把你貼的例句挖空。
            </span>
          </label>
          {useAI && (
            <div className="qs-band">
              <span className="qs-band-l">難度</span>
              {[['g1', 'G1–G2', '句子最短最簡單'], ['g3', 'G3–G4', '一般'], ['g5', 'G5–G6', '句子長一點、用字多一點']].map(([g, t, n]) => (
                <button key={g} type="button"
                  className={'qs-band-b' + ((window.vocabBandOf ? window.vocabBandOf(grade) === window.vocabBandOf(g) : grade === g) ? ' on' : '')}
                  onClick={() => setGrade(g)}>
                  <b>{t}</b><em>{n}</em>
                </button>
              ))}
              <span className="qs-band-note">不管哪一級，例句一定會留線索讓孩子猜得出答案。</span>
            </div>
          )}
          {wantAI && <AiNoteBox value={aiNote} onChange={setAiNote}
            examples="短文用萬聖節當背景｜例句都用學校生活｜定義寫簡單一點，三年級看得懂｜短文只挖 3 格"/>}
          {aiErr && <div className="notify-msg err" style={{ marginTop: 8 }}>⚠️ {aiErr}</div>}
          {!wantAI && assignBox()}
        </div>

        <div className="modal-foot">
          <button className="btn ghost" onClick={() => keep.close(onClose)}>取消</button>
          {wantAI ? (
            <button className="btn primary" disabled={!ready || !!busy} onClick={runAI}>
              {busy ? (slow.length ? `${slow.join('、')}還在出…（要多檢查一輪）` : `AI 出題中… ${Math.floor(busy)}/${words.length}`)
                    : ready ? `✨ AI 出題（${words.length} 個字）→` : '先貼單字並取個名字'}
            </button>
          ) : (
            <button className="btn primary" disabled={!ready} onClick={() => { if (onCreate(payload()) !== false) keep.done(); }}>
              {ready ? `建立 ${chosen.length} 個練習${assign ? '並指派' : ''} →` : '先貼單字並取個名字'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   v466：🔁 排一份複習到別週
   ──────────────────────────────────────────────────────────────────────────
   Alan：「單字那一課只會在那一週出現，我想每隔一週就讓他們複習。
          單字卡當然不用再換，但 fill in the blank 或故事型的題目就可以換。」
   做法：單字從這一組的單字卡拿（term/zh/example 都在），
        把「上次出過的所有句子」餵進 prompt 說不可以再用，重出一份新題目放到目標週。
   ⚠ 單字卡本身照抄一份過去（同一批字，學生複習前可以先看一遍）——Alan 明講不用換。
   ══════════════════════════════════════════════════════════════════════════ */
function ReviewGroupModal({ open, groupName, catId, items, weekChoices, curWeekId, grade, onClose, onCreate }) {
  const [nudgeCls, nudge] = useModalNudge();
  const w = window.reviewWordsOf ? window.reviewWordsOf(items) : [];
  const seen = window.reviewSeenSentences ? window.reviewSeenSentences(items) : [];
  /* v469：這一組是單字還是文法？單字看有沒有單字卡，文法看有沒有互動教學。 */
  const gram = (w.length >= 2) ? null : (window.reviewGrammarOf ? window.reviewGrammarOf(items) : null);
  const isGram = !!gram;
  /* 預設排到「兩週後」——Alan 要的是「每隔一週複習一次」。
     找不到就退回清單裡第一個比現在晚的週次。 */
  const later = (weekChoices || []).filter(c => c.id !== curWeekId);
  const curIx = (weekChoices || []).findIndex(c => c.id === curWeekId);
  const defWeek = (weekChoices || [])[curIx + 2] || (weekChoices || [])[curIx + 1] || later[0] || null;
  const [week, setWeek]   = useS(defWeek ? defWeek.id : '');
  const [kinds, setKinds] = useS(['quiz', 'fillblank', 'story', 'sense', 'def-match', 'spelling', 'writing']);
  // v469：文法複習要出幾題（跟一鍵出文法同一組題型，只是不重出互動教學）
  const [gN, setGN] = useS({ nMcq: 6, nFill: 6, nRw: 4, nTr: 3, nEdit: 5, nDiag: 0, nOrd: 0, nTf: 4, nWrite: 0, nCircle: 0, nSort: 0 });
  const [asHw, setAsHw]   = useS(true);
  const [due, setDue]     = useS('');
  const [busy, setBusy]   = useS(0);
  /* 🔴 v476（Alan：「重出題目中卡在 8/8 也太久」）：busy 只數「單字題目」做到第幾個字，
     8/8 之後還在等短文填空與字義選擇——那兩個都要「出題 → 另一個 AI 交叉檢查 →
     沒過的再出一次」，本來就比較久，但畫面什麼都不說，看起來就像當掉。
     改成明講還在等誰，等完一個就從清單裡拿掉。 */
  const [slow, setSlow]   = useS([]);
  const [err, setErr]     = useS('');
  const [note, setNote]   = useS('');

  /* 🔴 v473（Alan 回報三件事）：
     ① 單字卡本來是「打勾且不能取消」，但 kinds 的預設值裡根本沒有 flashcard
        → 畫面說「會照抄一份過去」，實際上**從來沒有抄**。說一套做一套。
        Alan：「不需要出額外單字卡，但如果學生忘記，至少要給『是否複習單字卡』這個選項。」
        → 改成真的選項，預設不勾；勾了才複製一份過去。
     ② 短文填空出不來——見下面 run() 裡的說明（生出來又被丟掉）。
     ③ 字義選擇（v468 的康橋第一大題）本來就沒有出現在這個清單裡。 */
  const KINDS = [
    ['quiz',       '📝 測驗（新題目）', false],
    ['fillblank',  '✏️ 填空（新句子）', false],
    ['story',      '📖 短文填空（新短文）', false],
    ['sense',      '🔎 字義選擇（康橋第一大題）', false],
    ['def-match',  '🔗 配對連線', false],
    ['spelling',   '🔊 聽寫', false],
    ['writing',    '✍️ AI 造句批改（一份最多 5 題）', false],   // v747
    ['flashcard',  '🃏 也放一份單字卡（怕學生忘記）', false],
  ];
  const toggle = (k) => setKinds(ks => ks.indexOf(k) >= 0 ? ks.filter(x => x !== k) : ks.concat(k));

  const run = async () => {
    if (!week) { setErr('請先選要排到哪一週'); return; }
    setErr(''); setBusy(0.0001);
    try {
      if (isGram) {
        /* v469 文法複習：用同一個教學重點重出一份題目，
           並把上次出過的句子當 avoid 送進去（跟單字那邊同一套）。
           ⚠ 互動教學不重出——那一課教的東西沒變，重出只會讓學生再看一次一樣的講解。 */
        const pack = await window.aiMakeGrammarPack({
          topic: gram.topic, notes: gram.notes, grade, teacherNote: note, avoid: seen,
          ...gN,
          onProgress: (d, t) => setBusy(Math.max(0.0001, d)),
        });
        onCreate({ targetWeekId: week, catId, groupName, grammar: pack, topic: gram.topic,
                   dueDate: asHw ? (due || null) : null });
        setBusy(0);
        return;
      }
      const wantStory = kinds.indexOf('story') >= 0;
      const wantSense = kinds.indexOf('sense') >= 0;
      const VC = window.VocabClear, vcNote = VC.note(note);   // v831
      const exP = VC.rows(window.aiMakeVocabExercises(w, { hint: groupName, grade, teacherNote: vcNote, avoid: seen,
                                                   onProgress: (d) => setBusy(d) }),
        { words: w, grade, ask: kinds.indexOf('fillblank') >= 0 && window._aiAsk, onStage: () => setSlow(xs => xs.concat('填空的選項檢查')) });
      const drop = (n2) => setSlow(xs => xs.filter(x => x !== n2));
      /* v542：複習一整組（可能是合併來的好幾十個字）也要拆成好幾篇 */
      const stP = wantStory && window.aiMakeVocabStories
        ? VC.stories(window.aiMakeVocabStories(w, { hint: groupName, grade, teacherNote: vcNote, avoid: seen, rescue: () => exP }), { words: w, ask: window._aiAsk })
            .catch(e => e).then(r => { drop('短文填空'); return r; })
        : Promise.resolve(null);
      // v473：字義選擇也要能複習（avoid 一樣送進去，短文不會跟上次一樣）
      const seP = wantSense && window.aiMakeVocabSense
        ? window.aiMakeVocabSense(w, { hint: groupName, grade, teacherNote: note, avoid: seen })
            .catch(e => e).then(r => { drop('字義選擇'); return r; })
        : Promise.resolve(null);
      // 單字題目一做完，就換成「還在等這幾種」——不要讓畫面停在 8/8 不動
      exP.then(() => setSlow([wantStory && '短文填空', wantSense && '字義選擇'].filter(Boolean)));
      const [ai, story0, sense0] = await Promise.all([exP, stP, seP]);
      setSlow([]);
      /* ⚠ 這兩種失敗了不該整份停掉（其他練習都好了），但也**不可以默默消失**——
         本來是 .catch(() => null)，老師只會看到「短文填空不見了」卻不知道為什麼。 */
      const soft = [];
      const st = (story0 instanceof Error) ? (soft.push('短文填空'), []) : (story0 || []);
      const stories = st.filter(x => x && !x.error);
      if (st.length - stories.length) soft.push(`短文填空有 ${st.length - stories.length} 篇`);
      const sense = (sense0 instanceof Error) ? (soft.push('字義選擇'), null) : sense0;
      onCreate({
        targetWeekId: week, catId, groupName, words: w, ai, stories, sense,
        /* 🔴 v473：本來寫 kinds.filter(k => k !== 'story')，把 story 濾掉了——
           但 qsBuildItems 要靠 kinds 裡有 'story' 才會建那個單元。
           結果是：短文真的生出來了（花了一次 AI 請求），然後被丟掉。 */
        kinds,
        dueDate: asHw ? (due || null) : null,
      });
      if (soft.length) setErr(`其他都出好了，只有${soft.join('、')}這次沒出來（AI 回得不乾淨）。想要的話再按一次。`);
    } catch (e) { setErr((e && e.message) || '重出題目失敗，請再試一次。'); }
    setSlow([]); setBusy(0);   // v476：失敗也要歸零
  };

  const keep = useGenKeep('review', { open, has: false, busy: !!busy, title: groupName, data: null, apply: () => {} });
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>🔁 排一份複習 <em>{groupName}</em></h3>
          <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}>✕</button>
        </div>
        <div className="modal-body">
          {isGram ? (
            <div className="field-help" style={{ marginBottom: 12 }}>
              用<b>同一個文法重點</b>（{gram.topic}）重出一份<b>不一樣</b>的題目，排到之後的某一週。
              上次出過的 {seen.length} 個句子會送進去告訴 AI「不可以再用」。
              <br/><b>互動教學不會重出</b>——那一課教的東西沒變，再看一次一樣的講解沒意義。
              {!gram.fromNotes && <><br/><b>⚠ 這一組是 v466 之前出的，沒有留下你原本的教學重點</b>，
                我是從互動教學的內容反推的，出來的題目可能偏掉。不滿意就用「💬 這次的特別要求」補一句。</>}
            </div>
          ) : (
            <div className="field-help" style={{ marginBottom: 12 }}>
              用<b>同一批 {w.length} 個單字</b>重出一份<b>不一樣</b>的題目，排到之後的某一週。
              上次出過的 {seen.length} 個句子會送進去告訴 AI「不可以再用」，所以小朋友沒辦法背答案。
              <br/>預設<b>不</b>放單字卡（同一批字不用看兩次）。怕學生忘記的話，下面可以勾「也放一份單字卡」。
            </div>
          )}
          {!isGram && w.length < 2 && <div className="gr-warn">這一組找不到單字卡，也找不到互動教學，沒辦法排複習。</div>}

          <div className="field">
            <label className="field-label">排到哪一週</label>
            <select value={week} onChange={e => setWeek(e.target.value)}>
              <option value="">（選一週）</option>
              {later.map(c => <option key={c.id} value={c.id}>{c.label}{c.id === (defWeek && defWeek.id) ? '（建議・隔一週）' : ''}</option>)}
            </select>
          </div>

          <div className="field">
            <label className="field-label">要出哪些</label>
            {isGram ? (
              <div className="gn-count-grid">
                {[['📝 選擇題', 'nMcq', 15], ['✏️ 填空題', 'nFill', 15], ['✍️ 改寫句子', 'nRw', 10],
                  ['🔤 中翻英', 'nTr', 10], ['📝 整段改錯', 'nEdit', 8], ['🔎 錯在哪裡', 'nDiag', 8],
                  ['🔄 句型轉換', 'nTf', 10], ['🧩 排順序', 'nOrd', 10]].map(([lb, key, max]) => (
                  <div className="field" key={key}>
                    <label className="field-label">{lb}</label>
                    <select value={gN[key]} onChange={e => setGN(g => ({ ...g, [key]: +e.target.value }))}>
                      {Array.from({ length: max + 1 }, (_, n) => <option key={n} value={n}>{n ? n + ' 題' : '不要'}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            ) : (
            <div className="gn-count-grid">
              {KINDS.map(([k, label, fixed]) => (
                <label key={k} className="rv-kind">
                  <input type="checkbox" checked={fixed || kinds.indexOf(k) >= 0} disabled={fixed}
                    onChange={() => toggle(k)}/>
                  <span>{label}</span>
                </label>
              ))}
            </div>
            )}
          </div>

          <window.AiNoteBox value={note} onChange={setNote}
            examples="這次的句子換成校園生活｜不要再用動物當主角｜句子長一點"/>

          <label className="rv-hw">
            <input type="checkbox" checked={asHw} onChange={e => setAsHw(e.target.checked)}/>
            <span>順便設成那一週的作業</span>
            {asHw && <input type="date" value={due} onChange={e => setDue(e.target.value)} onClick={e => e.stopPropagation()}/>}
          </label>
          {err && <div className="gr-warn">{err}</div>}
        </div>
        <div className="modal-foot">
          <button className="btn ghost" onClick={() => keep.close(onClose)}>取消</button>
          <button className="btn primary" disabled={!week || (!isGram && w.length < 2) || !!busy} onClick={run}>
            {busy
              ? (isGram ? '重出題目中…'
                : slow.length ? `${slow.join('、')}還在出…（要多檢查一輪）`
                : `重出題目中… ${Math.floor(busy)}/${w.length}`)
              : `✨ 重出一份並排進去 →`}
          </button>
        </div>
      </div>
    </div>
  );
}

/* 真正產生各個單元的資料。抽出來是為了好測。 */
/* ══ v482 📘 一鍵出 Word Study ════════════════════════════════════════════
   Alan：「老師都會出給一個 story 要學生圈出這次的 word study 的單字，
   但不一定會給有幾個——主要就是要知道這次的 word study 是什麼並且找出來。」
   老師只要打「這次教什麼」（＋選填課本的 spelling list），剩下全自動。 */
const WS_KINDS = [
  { id: 'lesson',  zh: '📘 先學一下', note: '用一句話講清楚這次的規則，學完才解鎖練習' },
  { id: 'circle',  zh: '⭕ 圈出來',   note: '一列字裡，把符合規則的點出來（課本的第一題）' },
  { id: 'sort',    zh: '🗂 分一分',   note: '照子類分籃：long a／long i…、-ty／-ity／-ic／-ment…' },
  { id: 'mcq',     zh: '📝 選擇題',   note: '四選一「哪一個符合規則」（康橋測驗頁就是這種）' },
  { id: 'build',   zh: '✏️ 加字尾',   note: '看意思寫出加了字尾的字（只有字首字尾類才有）' },
  { id: 'story',   zh: '📖 短文找字', note: '讀一篇短文，把這次的 word study 單字找出來' },
];

/* v493：defaultTopic ＝ 學校進度表幫忙填好的主題（例 W7 的 Prefixes mis-, en-, & em-）。
   老師還是可以改——它只是免得每次手打、打錯週次。 */
/* ══ 🏫 v493 學校進度表匯入 ══════════════════════════════════════════════
   Alan 每學期會收到學校發的 Excel（SY26-27 Grade 4 Term 1-2.xlsx）。
   ⚠ 刻意做成「從 Excel 複製整張表貼過來」而不是上傳 .xlsx：
     解析 xlsx 要多載一個 400KB 的函式庫，但這件事**一學期只做一次**。
     Excel 複製出來的 TSV 會保留空格子，正好是「沿用」規則需要的資訊。
   ⚠ 解析完先**把 20 週全部列給老師看**，他確認了才存——
     學校哪天改版面，才不會靜靜地讀錯一整個學期。 */
function PacingImportModal({ open, gradeKey, gradeName, existing, onClose, onSave }) {
  const [tsv, setTsv] = useS('');
  const [pace, setPace] = useS(null);
  const [err, setErr] = useS('');
  const [busy, setBusy] = useS(false);
  const [paste, setPaste] = useS(false);   // 讀檔失敗時的後備
  const fileRef = React.useRef(null);
  useE(() => { if (open) { setTsv(''); setPace(null); setErr(''); setBusy(false); setPaste(false); } }, [open]);
  if (!open) return null;

  /* 🔴 v494：**讀檔才拿得到粗體**。
     Alan：「G6 的 Grammar 那邊顯示很多頁數，但老師實際上只會教粗體的頁數」——
     粗體是「一格裡面部分文字」才粗，從 Excel 複製出來的 TSV 一定丟掉。 */
  const readFile = async (f) => {
    if (!f) return;
    setErr(''); setBusy(true);
    try {
      const rows = await window.pacingReadXlsx(await f.arrayBuffer());
      const got = window.pacingFromRows(rows);
      if (!got) throw new Error('讀不到進度表——這份 Excel 裡找不到「WK / Unit / Reading」那一列標題。');
      setPace(got);
    } catch (e) { setErr((e && e.message) || '讀檔失敗'); }
    setBusy(false);
  };
  const readPaste = () => {
    setErr('');
    const got = window.pacingParse(tsv);
    if (!got) { setErr('讀不出來——請確認是「整張表一起複製」（含 WK / Unit / Reading 那一列標題）。'); return; }
    setPace(got);
  };
  const cell = (v) => (v && v !== '-') ? v : '—';
  const anyBold = pace && pace.some(w => w.lt.grammarBold);

  /* 🔴 v502（Alan：「匯入進去直接跑出這個 bug」）：
     `.modal-backdrop` 是 z-index:100，但老師後台 `.dash-overlay.tdash` 是 z-index:900
     → 從後台開這個視窗，它會開在後台**底下**，等於看不見。
     ⚠ 光調 z-index 不夠：後台是 position:fixed 的全螢幕容器，
       祖先只要有 transform 就會綁架子層的 fixed（v461 踩過）。
     → 跟 v433 的裝扮室一樣，**一律 createPortal 到 body**。 */
  return ReactDOM.createPortal((
    <div className="modal-backdrop pace-top" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal pace-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>🏫 學校進度表 · {gradeName}</h3>
          <button className="modal-x" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {!pace ? (
            <>
              <div className="pace-drop">
                <div className="pace-drop-ico">📄</div>
                <div className="pace-drop-txt">
                  <b>把學校發的 Excel 選進來就好</b>
                  <em>直接讀檔案——這樣才讀得到<b>粗體</b>（G6 的「只教粗體頁數」靠它）</em>
                </div>
                <button className="btn primary" disabled={busy} onClick={() => fileRef.current && fileRef.current.click()}>
                  {busy ? '讀取中…' : '選擇 .xlsx 檔'}
                </button>
                <input ref={fileRef} type="file" accept=".xlsx" style={{ display: 'none' }}
                  onChange={e => { readFile(e.target.files && e.target.files[0]); e.target.value = ''; }}/>
              </div>
              <div className="pace-alt">
                <button className="link-btn" onClick={() => setPaste(v => !v)}>
                  {paste ? '收起' : '讀不進去？改用複製貼上'}
                </button>
              </div>
              {paste && (
                <>
                  <div className="pace-warn">
                    ⚠️ 貼上的內容<b>沒有粗體</b>——G6「只教粗體頁數」這件事會拿不到，其他都一樣。
                  </div>
                  <textarea className="field-input pace-in" value={tsv} onChange={e => setTsv(e.target.value)}
                    placeholder="在 Excel 全選（⌘/Ctrl + A）→ 複製 → 貼在這裡"/>
                  <button className="btn" disabled={!tsv.trim()} onClick={readPaste}>讀讀看 →</button>
                </>
              )}
              {existing && <div className="pace-warn">這個年級已經有一份進度表（{existing.length} 週）——存檔會整份蓋掉。</div>}
              {err && <div className="notify-msg err" style={{ marginTop: 8 }}>⚠️ {err}</div>}
            </>
          ) : (
            <>
              <div className="pace-ok">✅ 讀到 <b>{pace.length}</b> 週。<b>請先確認下面這張表跟學校發的一樣</b>，再按儲存。</div>
              <div className="pace-tbl-wrap">
                <table className="pace-tbl">
                  <thead><tr>
                    <th>週</th><th>外師 · 課文</th><th>Part</th><th>外師 · Word Study</th><th>作業</th>
                    <th>中師 · 課堂</th><th>中師 · 文法作業</th><th>作業</th><th>Formative</th>
                  </tr></thead>
                  <tbody>
                    {pace.map(w => {
                      const f = [w.it.assess && '外師 ' + w.it.assess, w.lt.assess && '中師 ' + w.lt.assess].filter(Boolean).join(' · ');
                      return (
                        <tr key={w.n} className={f ? 'has-f' : ''}>
                          <td className="pw">W{w.n}</td>
                          <td className={w.it._own_reading ? '' : 'carry'}>{cell(w.it.reading)}</td>
                          <td>{cell(w.it.vocab)}</td>
                          <td>{cell(w.it.wordStudy)}</td>
                          <td className="pp">{[w.it.law, w.it.wsWb].filter(x => x && x !== '-').join(' · ') || '—'}</td>
                          <td>{cell(w.lt.grammar)}</td>
                          <td className={w.lt._carry ? 'carry' : ''}>
                            {cell(w.lt.grammarHw)}{w.lt._carry ? ' ↩' : ''}
                            {w.lt.grammarBold && <b className="pb">只教 pp. {w.lt.grammarBold.join(', ')}</b>}
                          </td>
                          <td className="pp">{[w.lt.law, w.lt.gramWb].filter(x => x && x !== '-').join(' · ') || '—'}</td>
                          <td className="pf">{f || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="field-help" style={{ marginTop: 8 }}>
                灰字＝表上那一格是空的、我照規則沿用前一週；<b>↩</b>＝那週課堂在上 Writing Activity，作業沿用上一個文法主題。
                {anyBold && <> <b className="pb">只教 pp.</b> ＝那一格裡<b>加粗</b>的頁數；
                  <b>整格都沒有加粗的那幾週＝列出來的全部都要教</b>（Alan 2026-10-12 確認）。</>}
                {' '}考試只列 Formative（Summative 依你的指示忽略）。
              </div>
            </>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn ghost" onClick={onClose}>取消</button>
          {pace && <>
            <button className="btn" onClick={() => setPace(null)}>← 換一份</button>
            <button className="btn primary" disabled={busy} onClick={async () => {
              setBusy(true);
              try { await onSave(gradeKey, pace); onClose(); }
              catch (e) { setErr((e && e.message) || '存檔失敗'); setBusy(false); }
            }}>{busy ? '存檔中…' : `沒問題，存起來（${pace.length} 週）`}</button>
          </>}
        </div>
      </div>
    </div>
  ), document.body);
}

/* v808 🌱 字根：AI 想例字＋句子 → 程式檢查 → AI 不看答案再驗一次（word-roots.js） */
async function aiMakeRoots({ text, grade, note, onProgress }) {
  const WR = window.WordRoots, { roots, bad } = WR.parseRoots(text);
  if (roots.length < 2) throw new Error('至少要 2 個字根，一行一個，例如：terr = land');
  if (bad.length) throw new Error('這一行看不懂：「' + bad[0] + '」。請寫成：字根 = 意思');
  const model = (typeof GN_MODEL !== 'undefined' && GN_MODEL) || 'claude-haiku-4-5';
  const textOf = (d) => d && d.content && d.content[0] && d.content[0].text;
  onProgress(1);
  const p = WR.makePrompt({ roots, grade, note });
  const words = await window._aiAsk({ model, max_tokens: 6000, system: p.system, messages: [{ role: 'user', content: p.user }] },
    (d) => { const w = WR.parseWords(textOf(d), roots); return w.length >= roots.length * 2 ? w : null; }, 90000);
  onProgress(2);
  const c = WR.checkPrompt(words, roots);
  const res = await window._aiAsk({ model, max_tokens: 1500, system: c.system, messages: [{ role: 'user', content: c.user }] },
    (d) => WR.parseCheck(textOf(d), c, words), 60000);
  const kept = WR.applyCheck(words, roots, c, res);
  const pb = WR.problems(roots, kept);
  if (pb.length) throw new Error('檢查後不夠用：' + pb.join('、') + '。再按一次，或在那一行後面自己加幾個字。');
  return { roots, words: kept, dropped: words.filter(x => !kept.some(y => y.w === x.w)).map(x => x.w) };
}
function WordStudyModal({ open, categories, defaultCat, defaultGrade, perStudent, roster, defaultTitle, defaultTopic, weekId, weekChoices, groupNamesOf, onClose, onCreate }) {
  const [nudgeCls, nudge] = useModalNudge();
  const [topic, setTopic] = useS('');
  const [words, setWords] = useS('');
  const [rootText, setRootText] = useS('');
  const [affText, setAffText] = useS('');     // v813 字首字尾：一行一個「mis- = wrong」
  const affAuto = React.useRef('');           // 上次自動填的；老師改過就不再蓋掉
  const [wsPath, setWsPath] = useS(true);     // v813 闖關路線／自己挑題型
  const [plText, setPlText] = useS('');       // v814 單複數：這次的單字
  const plAuto = React.useRef('');
  const [phText, setPhText] = useS('');       // v815 發音拼字：一行一個聲音
  const phAuto = React.useRef('');
  const [title, setTitle] = useS('');
  const [cat, setCat]     = useS(defaultCat || 'word');
  const [grade, setGrade] = useS(defaultGrade || 'g4');
  const [note, setNote]   = useS('');
  const [picked, setPicked] = useS(WS_KINDS.reduce((a, k) => (a[k.id] = true, a), {}));
  const [busy, setBusy]   = useS(0);
  const [err, setErr]     = useS('');
  const [res, setRes]     = useS(null);
  const [assign, setAssign] = useS(true);
  const [due, setDue]     = useS('');
  const [who, setWho]     = useS([]);

  useE(() => {
    if (!open) return;
    setTopic(defaultTopic || ''); setWords(''); setRootText(''); setAffText(''); affAuto.current = ''; setPlText(''); plAuto.current = ''; setPhText(''); phAuto.current = ''; setWsPath(true); setTitle(defaultTitle || ''); setCat(defaultCat || 'word');
    setGrade(defaultGrade || 'g4'); setNote(''); setBusy(0); setErr(''); setRes(null);
    setPicked(WS_KINDS.reduce((a, k) => (a[k.id] = true, a), {}));
    setAssign(true); setWho([]);
    const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
    setDue(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }, [open]);
  const dest = useDestWeek({ open, weekId, weekChoices, groupNamesOf, setDue });   // v834
  const keep = useGenKeep('wordstudy', { open, has: !!res, busy: !!busy, title: title.trim() || topic.trim(),
    data: { topic, words, rootText, affText, plText, phText, wsPath, title, cat, grade, note, picked, res, assign, due, who, toWeek: dest.saved },
    apply: (d) => { setTopic(d.topic); setWords(d.words); setRootText(d.rootText || ''); affAuto.current = null; setAffText(d.affText || ''); plAuto.current = null; setPlText(d.plText || ''); phAuto.current = null; setPhText(d.phText || ''); setWsPath(d.wsPath !== false); setTitle(d.title); setCat(d.cat); setGrade(d.grade); setNote(d.note || '');
      setPicked(d.picked); setAssign(d.assign); gkDue(d.due, setDue); setWho(d.who || []); dest.restore(d.toWeek); setRes(d.res); setErr(''); } });
  /* 主題裡有寫是哪幾個字首字尾 → 先把內建的意思填好；老師動過就不蓋 */
  useE(() => { if (!open || !window.AffixPath || !window.AffixPath.isAffixTopic(topic)) return;
    const t = window.AffixPath.prefill(topic);
    if (t && affAuto.current !== null && (!affText.trim() || affText === affAuto.current)) { affAuto.current = t; setAffText(t); } }, [open, topic]);
  useE(() => { if (!open || !window.PluralPath || !window.PluralPath.isPluralTopic(topic)) return;
    const t = window.PluralPath.prefill(topic);
    if (plAuto.current !== null && (!plText.trim() || plText === plAuto.current)) { plAuto.current = t; setPlText(t); } }, [open, topic]);
  useE(() => { if (!open || !window.PhonicsPath || !window.PhonicsPath.isPhonicsTopic(topic)) return;
    const t = window.PhonicsPath.prefill(topic);
    if (phAuto.current !== null && (!phText.trim() || phText === phAuto.current)) { phAuto.current = t; setPhText(t); } }, [open, topic]);
  if (!open) return null;

  const isRoots = !!(window.WordRoots && window.WordRoots.isRootTopic(topic));
  const affTopic = !isRoots && !!(window.AffixPath && window.AffixPath.isAffixTopic(topic)), isAffix = affTopic && wsPath;
  const plTopic = !isRoots && !affTopic && !!(window.PluralPath && window.PluralPath.isPluralTopic(topic)), isPlural = plTopic && wsPath;
  const plRead = isPlural ? window.PluralPath.parseList(plText) : null;
  const phTopic = !isRoots && !affTopic && !plTopic && !!(window.PhonicsPath && window.PhonicsPath.isPhonicsTopic(topic)), isPhon = phTopic && wsPath;
  const phRead = isPhon ? window.PhonicsPath.parseGroups(phText) : null;
  const run = async () => {
    if (!topic.trim()) { setErr('先打「這次教什麼」，例如 Syllable Pattern VCe'); return; }
    setErr(''); setBusy(0.0001);
    try {
      if (isRoots) { const r = await aiMakeRoots({ text: rootText, grade, note, onProgress: (d) => setBusy(d) }); setRes(r); if (!title.trim()) setTitle(topic.trim()); setBusy(0); return; }
      if (isPhon) {
        const r = await window.PhonicsPath.make({ ask: window._aiAsk, model: 'claude-sonnet-5', text: phText, grade, note, onProgress: (d) => setBusy(d) });
        setRes(r); if (!title.trim()) setTitle(topic.trim()); setBusy(0); return;
      }
      if (isPlural) {
        const r = await window.PluralPath.make({ ask: window._aiAsk, model: 'claude-sonnet-5', text: plText, grade, note, onProgress: (d) => setBusy(d) });
        setRes(r); if (!title.trim()) setTitle(topic.trim()); setBusy(0); return;
      }
      if (isAffix) {
        const r = await window.AffixPath.make({ ask: window._aiAsk, model: 'claude-sonnet-5', text: affText, grade, note, onProgress: (d) => setBusy(d) });
        setRes(r); if (!title.trim()) setTitle(topic.trim()); setBusy(0); return;
      }
      const pack = await window.aiMakeWordStudy({ topic: topic.trim(), words, grade, teacherNote: note,
        onProgress: (d) => setBusy(d) });
      setRes(pack);
      if (!title.trim()) setTitle(pack.topic || topic.trim());
    } catch (e) { setErr((e && e.message) || 'Word Study 題目產生失敗，請再試一次。'); }
    setBusy(0);
  };

  const kinds = WS_KINDS.filter(k => picked[k.id]).map(k => k.id);
  const built = res && res.phonics ? window.PhonicsPath.build({ phonics: res.phonics, title: title.trim() || topic.trim() }) : res && res.plurals ? window.PluralPath.build({ words: res.plurals, title: title.trim() || topic.trim() }) : res && res.affixes ? window.AffixPath.build({ affixes: res.affixes, words: res.words, title: title.trim() || topic.trim() }) : res && res.roots ? window.WordRoots.build({ roots: res.roots, words: res.words, title: title.trim() || topic.trim() }) : res ? window.wsBuildItems({ pack: res, title: (title.trim() || res.topic || topic.trim()), kinds }) : [];

  /* ⚠ 不要寫成 `const AssignBox = () => …` 再用 <AssignBox/>（v380 踩過）：
     每次重繪都是新的元件型別，React 會整段拆掉重掛，勾第二個學生時第一個就點不到。 */
  const assignBox = () => (<>
    {dest.box(cat, title.trim() || topic.trim())}
    <div className={'qs-assign' + (assign ? ' on' : '')}>
      <label className="qs-assign-head">
        <input type="checkbox" checked={assign} onChange={e => setAssign(e.target.checked)}/>
        <span>建立後<b>整組直接指派</b></span>
      </label>
      {assign && (perStudent ? (
        <div className="qs-who">
          <div className="qs-who-bar">
            <span>指派給（{who.length}/{(roster || []).length}）</span>
            <button type="button" onClick={() => setWho((roster || []).map(r => r.email))}>全選</button>
            <button type="button" onClick={() => setWho([])}>全不選</button>
          </div>
          <div className="qs-who-list">
            {(roster || []).map(r => (
              <label key={r.email} className={'qs-who-item' + (who.indexOf(r.email) >= 0 ? ' on' : '')}>
                <input type="checkbox" checked={who.indexOf(r.email) >= 0}
                  onChange={e => setWho(w => e.target.checked ? w.concat(r.email) : w.filter(x => x !== r.email))}/>
                {r.name || r.email}
              </label>
            ))}
            {!(roster || []).length && <span className="qs-who-empty">名單還沒載入</span>}
          </div>
        </div>
      ) : (
        <div className="qs-due">
          <label>截止日</label>
          <input type="date" value={due} onChange={e => setDue(e.target.value)}/>
          <span className="qs-due-n">整組會出現在學生的「今天的任務」</span>
        </div>
      ))}
    </div>
  </>);

  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={'modal wide' + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>📘 一鍵出 Word Study</h3>
          <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}>✕</button>
        </div>
        <div className="modal-body">
          <GenKeepBar keep={keep}/>
          {!res ? (
            <>
              <div className="field-help" style={{ marginBottom: 12 }}>
                打上<b>這次教什麼</b>就好——VCe 音節、後綴 -ty/-ity/-ic/-ment、母音組合 ai/ay/ea…都可以。
                <br/>課本的 spelling list 貼上來的話，出來的題目會直接用那些字。
                <br/><b>答案全部由程式檢查</b>（是不是 VCe、有沒有那個字尾、含不含那個母音組合），不是靠 AI 說了算。
              </div>
              <div className="field">
                <label className="field-label">這次教什麼</label>
                <input value={topic} onChange={e => setTopic(e.target.value)}
                  placeholder="例：Syllable Pattern VCe／Suffixes -ty, -ity, -ic, -ment／Vowel Teams ai, ay, ea, ee"/>
              </div>
              {(affTopic || plTopic || phTopic) && (
              <div className="gn-mode" role="radiogroup" aria-label="出題方式">
                {[[true, '闖關路線（建議）', phTopic ? '先學一下 → 聽音分類 → 找字母 → 聽寫 → 選對拼法 → 總測驗' : plTopic ? '先學一下 → 單數變複數 → 複數變單數 → 放進句子 → 改錯 → 造句 → 總測驗' : '先學一下 → 配意思 → 加上去變什麼意思 → 拼出新字 → 放進句子 → 造句 → 總測驗'], [false, '自己挑題型', '圈出來、分一分、選擇題、加字尾、短文找字']].map(([v, n, d]) => (
                  <button type="button" key={n} role="radio" aria-checked={wsPath === v} className={wsPath === v ? 'on' : ''} onClick={() => setWsPath(v)}><b>{n}</b><span>{d}</span></button>
                ))}
              </div>)}
              {isPhon ? (
              <div className="field">
                <label className="field-label">這次的聲音和單字（一行一個聲音）</label>
                <textarea rows={6} value={phText} onChange={e => { phAuto.current = null; setPhText(e.target.value); }}
                  placeholder={'ou / ow = cow: house, town, cloud\noi / oy = boy: coin, toy, point'}/>
                <div className="field-help">寫法：<b>字母 = 代表的字: 單字</b>。聲音一樣的放同一行，聲音不一樣的分開寫（cow 和 snow 都是 ow，要分兩行）。先幫你填了常用的字，<b>換成課本的字更好</b>。
                  {phRead && <><br/>讀到 <b>{phRead.groups.length}</b> 種聲音、<b>{phRead.words.length}</b> 個字{phRead.more > 0 ? `（一次最多 30 個，後面 ${phRead.more} 個沒有收）` : ''}</>}</div>
                {phRead && phRead.bad.length > 0 && <div className="gr-warn">這幾個請看一下：{phRead.bad.join('；')}</div>}
              </div>) : isPlural ? (
              <div className="field">
                <label className="field-label">這次的單字（寫單數，用逗號分開）</label>
                <textarea rows={4} value={plText} onChange={e => { plAuto.current = null; setPlText(e.target.value); }}
                  placeholder="fox, baby, leaf, child, cactus = cacti"/>
                <div className="field-help">先幫你填了常用的字，<b>換成課本的字更好</b>。複數由程式照規則寫，不靠 AI；課本寫法不一樣的，寫成 <b>cactus = cacti</b>。
                  {plRead && <><br/>讀到 <b>{plRead.items.length}</b> 個字{plRead.more > 0 ? `（一次最多 24 個，後面 ${plRead.more} 個沒有收）` : ''}：{plRead.items.map(x => x.p).join('、')}</>}</div>
                {plRead && plRead.bad.length > 0 && <div className="gr-warn">這幾個請看一下：{plRead.bad.join('、')}。不確定複數的寫成「字 = 複數」，不可數的請拿掉。</div>}
              </div>) : isAffix ? (
              <div className="field">
                <label className="field-label">字首字尾和意思（一行一個）</label>
                <textarea rows={6} value={affText} onChange={e => { affAuto.current = null; setAffText(e.target.value); }}
                  placeholder={'mis- = wrong, badly\nen- = to make: enlarge, enrich\n-ful = full of\n-ment = the act or result of'}/>
                <div className="field-help">意思先用內建的幫你填，<b>請對一下課本</b>，不一樣就改掉，AI 會照你寫的出。想指定課本的字，就在後面加冒號，例如 <b>mis- = wrong: misspell, mislead</b>。</div>
              </div>) : isRoots ? (
              <div className="field">
                <label className="field-label">學校給的字根和意思（一行一個）</label>
                <textarea rows={6} value={rootText} onChange={e => setRootText(e.target.value)}
                  placeholder={'terr = land\ntract = pull\ndict = words\naqua = water: aquatic, aquarium\nrupt = break'}/>
                <div className="field-help">意思<b>照你打的</b>，AI 不會改。想指定課本的字，就在後面加冒號，例如 <b>aqua = water: aquatic, aquarium</b>。</div>
              </div>) : (
              <div className="field">
                <label className="field-label">課本的 spelling list（選填）</label>
                <textarea rows={4} value={words} onChange={e => setWords(e.target.value)}
                  placeholder="一行一個或用逗號分開：cooperate, acquire, envelope, participate…"/>
                <div className="field-help">不填也可以，AI 會自己挑這個年級讀得懂的字。</div>
              </div>)}
              <div className="gn-row3">
                <div className="field">
                  <label className="field-label">年級</label>
                  <select value={grade} onChange={e => setGrade(e.target.value)}>
                    {['g1','g2','g3','g4','g5','g6'].map(x => <option key={x} value={x}>{x.toUpperCase()}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">放在哪一類</label>
                  <select value={cat} onChange={e => setCat(e.target.value)}>
                    {(categories || []).map(c => <option key={c.id} value={c.id}>{c.zh || c.titleZh || c.title || c.id}</option>)}
                  </select>
                </div>
              </div>
              <window.AiNoteBox value={note} onChange={setNote}
                placeholder="例：只用課本那 20 個字／短文請寫學校生活"/>
            </>
          ) : res.phonics ? (
            <>
              <div className="field-help" style={{ marginBottom: 10 }}>請看一下中文和句子。不要的字按 ✕。{res.phonics.words.some(x => x.warn) && <><br/>⚠ 有 <b>{res.phonics.words.filter(x => x.warn).length}</b> 個字的聲音好像跟那一行不一樣，<b>先沒有放進題目</b>。唸唸看，沒問題就按「留下」。</>}</div>
              <div className="field">
                <label className="field-label">這一組叫什麼</label>
                <input value={title} onChange={e => setTitle(e.target.value)}/>
              </div>
              <div className="wr-prev">{res.phonics.groups.filter(g => res.phonics.words.some(x => x.k === g.k)).map(g => (
                <div key={g.k} className="wr-root"><div className="wr-root-h">{g.ls.join(' / ')}　像 {g.k}</div>
                  {res.phonics.words.filter(x => x.k === g.k).map(x => (
                    <div key={x.w} className="wr-word">{x.warn ? '⚠ ' : ''}<b>{x.show}</b>　{x.zh}{x.warn && <button type="button" className="btn small" style={{ position: 'static', width: 'auto', marginLeft: 8, padding: '0 12px', border: '1px solid #c9a15a', borderRadius: 8, color: '#7a5a1c', fontWeight: 700 }} onClick={() => setRes(o => ({ ...o, phonics: { ...o.phonics, words: o.phonics.words.map(y => y.w === x.w ? { ...y, warn: false } : y) } }))}>留下</button>}{x.s.map(s => <span key={s} className="wr-s">✎ {s}</span>)}
                      <button type="button" aria-label={'拿掉 ' + x.w} disabled={res.phonics.words.length <= 8}
                        onClick={() => setRes(o => ({ ...o, phonics: { ...o.phonics, words: o.phonics.words.filter(y => y.w !== x.w) } }))}>✕</button></div>))}
                </div>))}</div>
              <div className="field-help">會建立 <b>{built.length}</b> 關：{built.map(b => b.title.replace(/^.*· /, '')).join(' → ')}</div>
              {assignBox()}
            </>
          ) : res.plurals ? (
            <>
              <div className="field-help" style={{ marginBottom: 10 }}>請看一下複數對不對、句子順不順。不要的字按 ✕，題目會跟著變。</div>
              <div className="field">
                <label className="field-label">這一組叫什麼</label>
                <input value={title} onChange={e => setTitle(e.target.value)}/>
              </div>
              <div className="wr-prev">{Object.keys(window.PluralPath.RULES).filter(r => res.plurals.some(x => x.rule === r)).map(r => (
                <div key={r} className="wr-root"><div className="wr-root-h">{window.PluralPath.RULES[r].zh}</div>
                  {res.plurals.filter(x => x.rule === r).map(x => (
                    <div key={x.w} className="wr-word"><b>{x.w}</b>→ <b>{x.p}</b>{x.sp.concat(x.sg || []).map(s => <span key={s} className="wr-s">✎ {s}</span>)}
                      <button type="button" aria-label={'拿掉 ' + x.w} disabled={res.plurals.length <= 6}
                        onClick={() => setRes(o => ({ ...o, plurals: o.plurals.filter(y => y.w !== x.w) }))}>✕</button></div>))}
                </div>))}</div>
              <div className="field-help">會建立 <b>{built.length}</b> 關：{built.map(b => b.title.replace(/^.*· /, '')).join(' → ')}</div>
              {assignBox()}
            </>
          ) : res.affixes ? (
            <>
              <div className="field-help" style={{ marginBottom: 10 }}>請看一下字和意思對不對。不要的字按 ✕，題目會跟著變。
                {(res.dropped || []).length > 0 && <><br/>檢查時自動拿掉的：{res.dropped.join('、')}（不是這個字首字尾來的，或意思對不上）</>}
                {(res.miss || []).length > 0 && <><br/>⚠️ 你指定的字這次沒有收進去：{res.miss.join('、')}。可以按「重出一次」。</>}</div>
              <div className="field">
                <label className="field-label">這一組叫什麼</label>
                <input value={title} onChange={e => setTitle(e.target.value)}/>
              </div>
              <div className="wr-prev">{res.affixes.map(a => (
                <div key={a.id} className="wr-root"><div className="wr-root-h">{a.label} = {a.meaning}</div>
                  {res.words.filter(x => x.a === a.id).map(x => (
                    <div key={x.w} className="wr-word"><b>{x.w}</b><i>{window.AffixPath.eq(x)}{x.rule ? '（' + x.rule + '）' : ''}</i><span>{x.def}　{x.zh}</span>{x.sq ? <span className="wr-s">✎ {x.s}</span> : null}
                      <button type="button" aria-label={'拿掉 ' + x.w} disabled={res.words.filter(y => y.a === a.id).length <= 2}
                        onClick={() => setRes(o => ({ ...o, words: window.AffixPath.without(o.words, x.w) }))}>✕</button></div>))}
                </div>))}</div>
              <div className="field-help">會建立 <b>{built.length}</b> 關：{built.map(b => b.title.replace(/^.*· /, '')).join(' → ')}</div>
              {assignBox()}
            </>
          ) : res.roots ? (
            <>
              <div className="field-help" style={{ marginBottom: 10 }}>請看一下字和意思對不對。不要的字按 ✕，題目會跟著變。
                {(res.dropped || []).length > 0 && <><br/>檢查時自動拿掉的：{res.dropped.join('、')}（不是從這個字根來的，或不夠好）</>}</div>
              <div className="field">
                <label className="field-label">這一組叫什麼</label>
                <input value={title} onChange={e => setTitle(e.target.value)}/>
              </div>
              <div className="wr-prev">{res.roots.map(r => (
                <div key={r.root} className="wr-root"><div className="wr-root-h">{r.root} = {r.meaning}</div>
                  {res.words.filter(x => x.root === r.root).map(x => (
                    <div key={x.w} className="wr-word"><b>{x.w}</b>{x.isNew && <i>猜新單字用</i>}<span>{x.def}　{x.zh}</span>{x.sq ? <span className="wr-s">✎ {x.s}</span> : null}
                      <button type="button" aria-label={'拿掉 ' + x.w} disabled={res.words.filter(y => y.root === r.root).length <= 2}
                        onClick={() => setRes(o => ({ ...o, words: o.words.filter(y => y.w !== x.w).map(y => (y.sq && y.sq.options.indexOf(x.w) >= 0 ? { ...y, sq: null } : y)) }))}>✕</button></div>))}
                </div>))}</div>
              <div className="field-help">會建立 <b>{built.length}</b> 關：{built.map(b => b.title.replace(/^.*· /, '')).join(' → ')}</div>
              {assignBox()}
            </>
          ) : (
            <>
              <div className="field-help" style={{ marginBottom: 12 }}>
                <b>{res.rule}</b><br/>{res.ruleZh}
                <br/>程式怎麼判：<code>{res.check.kind}{res.check.arg ? `(${res.check.arg})` : ''}</code>
                　符合的 {res.yes.length} 個、不符合的 {res.no.length} 個
                {res.story && <>　短文裡要找 <b>{res.story.answers.length}</b> 個字</>}
              </div>
              <div className="field">
                <label className="field-label">這一組叫什麼</label>
                <input value={title} onChange={e => setTitle(e.target.value)}/>
              </div>
              <div className="field">
                <label className="field-label">要出哪些</label>
                <div className="qs-kinds">
                  {WS_KINDS.map(k => {
                    const can = k.id === 'build' ? (res.build || []).length >= 2
                      : k.id === 'sort' ? (res.groups || []).length >= 2
                      : k.id === 'story' ? !!res.story
                      : k.id === 'mcq' ? (res.mcq || []).length >= 2
                      : k.id === 'circle' ? (res.yes.length >= 4 && res.no.length >= 4) : true;
                    return (
                      <label key={k.id} className={'qs-kind' + (picked[k.id] && can ? ' on' : '') + (can ? '' : ' off')}>
                        <input type="checkbox" disabled={!can} checked={!!picked[k.id] && can}
                          onChange={e => setPicked(x => ({ ...x, [k.id]: e.target.checked }))}/>
                        <span className="qs-kind-zh">{k.zh}</span>
                        <span className="qs-kind-note">{can ? k.note : '這一次出不了：' + k.note}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="field-help">會建立 <b>{built.length}</b> 個單元：{built.map(b => b.title.replace(/^.*· /, '')).join('、') || '（還沒勾）'}</div>
              {assignBox()}
            </>
          )}
          {err && <div className="gr-warn">{err}</div>}
        </div>
        <div className="modal-foot">
          <button className="btn ghost" onClick={() => keep.close(onClose)}>取消</button>
          {!res
            ? <button className="btn primary" disabled={!topic.trim() || !!busy || (isRoots && !rootText.trim()) || (isAffix && !affText.trim()) || (isPhon && (phRead.words.length < 8 || phRead.bad.length > 0)) || (isPlural && (plRead.items.length < 6 || plRead.bad.length > 0))} onClick={run}>
                {busy ? `出題中…（${Math.min(3, Math.ceil(busy))}/${isRoots || isAffix || isPlural || isPhon ? 2 : 3}）` : '✨ 出題 →'}
              </button>
            : <>
                <button className="btn ghost" onClick={() => { setRes(null); setErr(''); }}>↻ 重出一次</button>
                <button className="btn primary" disabled={!built.length}
                  onClick={() => { if (onCreate({ items: built, cat,
                    toWeek: dest.target, assign: assign ? (perStudent ? { students: who } : { dueDate: due }) : null }) !== false) { keep.done(); onClose(); } }}>
                  建立 {built.length} 個單元{dest.tag} →
                </button>
              </>}
        </div>
      </div>
    </div>
  );
}

/* ══ v482 📘 Word Study：把驗過的產出組成單元 ══════════════════════════════
   全部沿用既有題型（圈選／分一分／選擇題／打字／教學卡），
   不新增題型——v414 的教訓：新題型要補 AUTO_STAR_KIND、QM_TYPE_WORDS…漏一個就沒星星。
   ⭐ 這裡的互動教學是**程式直接拼的**，不是 AI 生的：規則與字都已經被程式驗過，
     所以不會有「教錯」的風險（跟一鍵出文法最大的差別）。 */
function wsBuildItems({ pack, title, kinds }) {
  const stamp = Date.now();
  const rnd = () => Math.random().toString(36).slice(2, 6);
  const g = title;
  const base = { group: g, zh: '', duration: '' };
  const out = [];
  const on = (k) => (kinds || []).indexOf(k) >= 0;
  const p = pack || {};

  /* 📘 先學一下
     🔴 v485（Alan：「根本沒有全部解釋完，還有 ic、ment 以及很多的 examples 呢？
       都要講解出來啊，這樣小朋友才能跟著念跟學」）：
       v482 只有**一步**，而且只給兩個例子 → 四種字尾只講到前面那一種。
       改成**一組一步**：-ty 一步、-ity 一步、-ic 一步、-ment 一步，
       每一步都用那一組自己的字當例子，最後才是分一分與小試身手。 */
  if (on('lesson') && p.rule) {
    const steps = [];
    const gs = (p.groups || []).filter(x => x && x.words && x.words.length);
    /* v486（Alan：「講解定義的時候除了中文你一定要放英文，因為老師就是考英文，
       老師不會考試的時候還給你中文解釋；而且這種類型一定要都給 base word，
       這樣小朋友才知道原來是從這個字變過來的」）：
       ① 標題中英一起給（英文在前，中文只是幫他讀懂）
       ② 例字底下寫「safe + -ty」——base word 是 wsValidPack 驗過的才會有，
          驗不過的字就只顯示那個字，不要編一個假的拆解。 */
    const bases = (p.bases || {});
    const exOf = (w, affix) => {
      const b = bases[w] || bases[String(w).toLowerCase()];
      const a = String(affix || '').trim();
      return { en: w, hl: [w], zh: (b && a) ? `${b} + ${a}` : (b ? b : '') };
    };
    const headOf = (label, means, zh) => {
      const en = means ? `${label} = ${means}` : String(label || '');
      return (zh ? `${en}　${zh}` : en).slice(0, 80);
    };
    if (gs.length >= 2) {
      gs.slice(0, 5).forEach(x => {
        steps.push({ kind: 'learn', say: headOf(x.label, x.means, x.zh),
          examples: x.words.slice(0, 3).map(w => exOf(w, x.arg || x.label)) });
      });
    } else {
      const one = gs[0];
      steps.push({ kind: 'learn',
        say: one ? headOf(one.label, one.means, one.zh) : `${p.rule}　${p.ruleZh || ''}`.trim().slice(0, 80),
        examples: ((one && one.words) || p.yes || []).slice(0, 3)
          .map(w => exOf(w, one ? (one.arg || one.label) : '')) });
    }
    // 講完每一種之後，才動手分分看
    if (gs.length >= 2) {
      steps.push({ kind: 'sort', q: '把這些字分到正確的地方',
        groups: gs.slice(0, 3).map(x => ({ label: x.label, items: x.words.slice(0, 3) })), why: p.ruleZh || '' });
    }
    // 最後一題小試身手：挑出符合規則的那一個
    if ((p.yes || []).length && (p.no || []).length >= 2) {
      steps.push({ kind: 'pick', q: 'Which word follows the pattern?',
        options: [p.yes[0], p.no[0], p.no[1]].filter((v, i, a2) => v && a2.indexOf(v) === i),
        answer: 0, why: p.ruleZh || '' });
    }
    if (steps.length >= 2) {
      out.push({ ...base, id: 'ws' + stamp + 'ls' + rnd(), type: 'lesson', order: 0,
        title: `${g} · 先學一下`, zh: `互動教學 · ${steps.length} 步 · 學完才能開始練習`,
        srcTopic: p.topic || g, srcNotes: p.rule || '',
        lead: p.ruleZh || '', steps, outro: '' });
    }
  }
  const lsId = (out[0] && out[0].type === 'lesson') ? out[0].id : null;
  const req = lsId ? { requires: lsId } : {};

  // ⭕ 圈出來：一列五個字，把符合規則的點出來（課本 p5 那張表）
  if (on('circle') && (p.yes || []).length >= 4 && (p.no || []).length >= 4) {
    const rows = [];
    const ys = p.yes.slice(0, 10), ns = p.no.slice(0, 10);
    for (let i = 0; i < Math.min(5, Math.ceil((ys.length + ns.length) / 5)); i++) {
      const pickY = ys.slice(i * 2, i * 2 + 2), pickN = ns.slice(i * 3, i * 3 + 3);
      const row = [...pickY, ...pickN];
      if (pickY.length < 1 || row.length < 4) break;
      // 洗一下，不然答案永遠在前面兩格
      for (let j = row.length - 1; j > 0; j--) { const k = Math.floor(Math.random() * (j + 1)); [row[j], row[k]] = [row[k], row[j]]; }
      rows.push({ id: 'c' + stamp + i + rnd(), sentence: row.join(' '), answers: pickY, answer: pickY[0], explain: p.rule });
    }
    if (rows.length >= 2) out.push({ ...base, id: 'ws' + stamp + 'ci' + rnd(), type: 'circle-answer', order: 1, ...req,
      title: `${g} · 圈出來`, zh: `${rows.length} 題 · ${p.rule}`,
      circleInstruction: `Tap every word that follows the pattern. ${p.rule}`,
      circleQuestions: rows });
  }

  // 🗂 分一分（課本 p8／p12 的分類）
  if (on('sort') && (p.groups || []).length >= 2) {
    const ws = [];
    p.groups.forEach(x => x.words.forEach(w => ws.push({ id: 'w' + stamp + ws.length + rnd(), word: w, category: x.label })));
    if (ws.length >= 4) out.push({ ...base, id: 'ws' + stamp + 'so' + rnd(), type: 'word-sort', order: 2, ...req,
      title: `${g} · 分一分`, zh: `${ws.length} 個字 · Sort the words`,
      sortCategories: p.groups.map(x => x.label), sortWords: ws,
      /* v485：欄位名稱只放詞綴（-ity），意思（quality of…）另外放小字。
         以前整句塞在名稱裡，窄欄位切成「-ity (qu」——Alan 截到了。 */
      sortHints: p.groups.reduce((a, x) => {
        const h = (x.means || x.zh || '').trim();
        if (h) a[x.label] = h.slice(0, 40);
        return a;
      }, {}) });
  }

  // 📝 選擇題（課本 p7／p13）
  if (on('mcq') && (p.mcq || []).length >= 2) {
    out.push({ ...base, id: 'ws' + stamp + 'mc' + rnd(), type: 'quiz', order: 3, ...req,
      title: `${g} · 選擇題`, zh: `${p.mcq.length} 題 · 哪一個符合規則？`,
      questions: p.mcq.map((q, i) => ({ id: 'q' + stamp + i + rnd(), q: q.q, options: q.options, answer: q.answer, explain: p.rule })) });
  }

  // ✏️ 加詞綴：看定義寫出那個字（課本 p8 下半）
  if (on('build') && (p.build || []).length >= 2) {
    out.push({ ...base, id: 'ws' + stamp + 'bd' + rnd(), type: 'type-answer', variant: 'fill', order: 4, ...req,
      title: `${g} · 加字尾`, zh: `${p.build.length} 題 · 看意思寫出正確的字`,
      instruction: 'Write the word that matches the meaning.',
      pairs: p.build.map((b, i) => ({ id: 'p' + stamp + i + rnd(),
        prompt: `${b.clue}  (${b.base} + ?)`, answer: b.answer, accept: [b.answer], explain: p.rule })) });
  }

  // 📖 短文找字（Alan 自己出的那一張：給一篇文章，把這次的 word study 單字找出來）
  if (on('story') && p.story && (p.story.answers || []).length >= 4) {
    const st = p.story;
    const sents = String(st.text).split(/(?<=[.!?])\s+/).filter(Boolean);
    const rows = sents.map((sen, i) => {
      const ans = st.answers.filter(a => (' ' + sen.toLowerCase() + ' ').indexOf(a.toLowerCase()) >= 0);
      return ans.length ? { id: 'p' + stamp + i + rnd(), sentence: sen, answers: ans, answer: ans[0], explain: p.rule } : null;
    }).filter(Boolean);
    /* 🔴 v485（Alan：「短文找字是真的一整個文章，不是一句一句，就用正常文章的格式，
       不要很突兀的每個字分那麼開」）：circleProse ＝ 學生端把整篇排成一段文章，
       不要一句一個框、也不要把每個字撐開。 */
    if (rows.length >= 2) out.push({ ...base, id: 'ws' + stamp + 'st' + rnd(), type: 'circle-answer', order: 5, ...req,
      title: `${g} · 短文找字`, zh: `${st.answers.length} 個字 · ${st.title || 'Find the words'}`,
      circleInstruction: `Read the passage and tap every word that follows the pattern.`,
      circleProse: true, storyTitle: st.title || '',
      passage: st.text, circleQuestions: rows });
  }
  return out;
}

function qsBuildItems({ words, title, kinds, ai, story, stories, sense, maxQ }) {
  const aiOf = (term) => (ai || []).find(r => r.term === term) || null;
  const rnd = () => Math.random().toString(36).slice(2, 6);
  const stamp = Date.now();
  const out = [];
  const fcId = 'qs' + stamp + 'fc';
  const base = { group: title, zh: '', duration: '' };
  /* ══ v542 一次練習最多幾題 ════════════════════════════════════════
     Alan 合併 24 個單字之後：「字義選擇不可能一次的練習就 24 題，小孩會沒耐心」。
     ⭐ 切幾份是**程式**算的（qsChunkEven 會平均分，24 → 8/8/8 不是 10/10/4）。
     ⚠ 只有一份時完全不加字尾，原本就好好的流程一行都不要動。
     ⚠ 單字卡**不切**：它是這一組的底本（所有練習都 linkedFlashcardId 指著它），
       切開會讓複習／再出一份那幾條路找不到完整的單字表。 */
  const cap = Math.max(1, +maxQ || window.QS_MAX_Q || 10);
  const chunk = (list, per) => (window.qsChunkEven ? window.qsChunkEven(list, per || cap) : (list.length ? [list] : []));
  const partTitle = (t, i, n) => (window.qsPartTitle ? window.qsPartTitle(t, i, n) : t);

  if (kinds.indexOf('flashcard') >= 0) {
    out.push({ ...base, id: fcId, type: 'flashcard', title,
      cards: words.map((w, i) => {
        const a = aiOf(w.term);
        const zh = w.zh || (a && a.zh) || '';
        /* v756: 沒帶圖的字 → 找以前用過的（老師在視窗裡點掉的不找）
           v757: 失效的舊網址當成沒帶圖 */
        const kept = window.wordImages && window.wordImages.expires(w.imageUrl) ? '' : w.imageUrl;
        const past = !kept && !w.noImage && window.wordImages && window.wordImages.pick(w.term, zh);
        return { id: 'c' + stamp + i + rnd(), term: w.term, zh,
                 example: w.example || ((a && a.sentence) ? a.sentence.replace('___', w.term) : ''),
                 // v475：圖片照抄（複習／再出一份時不用重挑一次圖）
                 imageUrl: kept || (past && past.url) || '' };
      }) });
  }
  if (kinds.indexOf('def-match') >= 0) {
    // 有 AI 出的英文定義就用它（Alan 的風格），沒有才退回「單字 → 中文」
    const pairs = words.map((w, i) => {
      const a = aiOf(w.term);
      // v445：老師自己貼的定義最優先（他有自己要考的講法），沒貼才用 AI 的、再沒有才用中文
      // v461：老師貼的定義永遠最優先——prompt 已經要 AI 原樣抄，這裡再保一次，
      //        就算 AI 自作主張改寫了也蓋不掉老師的原文。
      const def = w.def || (a && a.def) || w.zh;
      return def ? { id: 'p' + stamp + i + rnd(), word: (a && a.word) || w.term, def } : null;
    }).filter(Boolean);
    /* 🔴 v476（Alan：「為什麼我的配對連線有一個是中文？」）：
       上面的退路是「沒有英文定義就用中文」。大部分都是英文時，夾一個中文
       看起來就是壞掉的（而且那一題變成送分——它一眼就跟其他的不一樣）。
       → 整組要嘛全英文、要嘛全中文；少數派直接拿掉，寧可少一組配對。
       ⚠ 真正的修在 data.js：漏掉 def 的字會再問 AI 一次。這裡是最後一道。 */
    const cjk = (t) => /[\u4e00-\u9fff]/.test(String(t || ''));
    const nZh = pairs.filter(p => cjk(p.def)).length;
    if (nZh > 0 && nZh < pairs.length) {
      const dropZh = nZh <= pairs.length / 2;      // 少數派是哪一邊，就拿掉哪一邊
      for (let k = pairs.length - 1; k >= 0; k--) {
        if (cjk(pairs[k].def) === dropZh) pairs.splice(k, 1);
      }
    }
    const dmParts = chunk(pairs.length >= 2 ? pairs : []);
    dmParts.forEach((ps, k) => { if (ps.length >= 2) out.push({ ...base,
      id: 'qs' + stamp + 'dm' + k, type: 'def-match', title: partTitle(title, k, dmParts.length),
      linkedFlashcardId: fcId, defPairs: ps }); });
  }
  if (kinds.indexOf('fillblank') >= 0) {
    const qs = words.map((w, i) => {
      const a = aiOf(w.term);
      // AI 的情境例句優先；沒有才把老師貼的例句挖空
      const sentence = (a && a.sentence && a.sentence.indexOf('___') >= 0) ? a.sentence : qsBlank(w.example, w.term);
      if (!sentence) return null;
      const answer  = (a && a.answer) || w.term;
      const explain = (a && a.explain) || (w.zh ? `${w.term} = ${w.zh}` : '');
      /* v831：檢查後還是分不開的字（意思本來就很像）→ 這一題的選項不要放它 */
      const near = ((a && a.sentence === sentence && a.near) || []).reduce((o, t) => o.concat(t, (aiOf(t) || {}).answer || []), []);
      return { id: 'q' + stamp + i + rnd(), sentence, answer, explain, ...(near.length ? { near } : {}) };
    }).filter(Boolean);
    const fbParts = chunk(qs.length >= 2 ? qs : []);
    fbParts.forEach((g, k) => { if (g.length >= 2) out.push({ ...base,
      id: 'qs' + stamp + 'fb' + k, type: 'fillblank', title: partTitle(title, k, fbParts.length),
      linkedFlashcardId: fcId, questions: g }); });
  }
  /* v468 康橋考卷第一大題：字義選擇。
     沿用 quiz（不新增題型——v414 的教訓）。短文放在題幹裡，學生先讀再選。
     ⚠ 不能 shuffle 選項：正解位置已經由程式攤平過（_qsSpreadAnswers），
       再洗一次會把那份安排打亂。 */
  if (kinds.indexOf('quiz') >= 0) {
    const pool = words.map(w => ({ ...w, zh: w.zh || ((aiOf(w.term) || {}).zh || '') })).filter(w => w.zh);
    const qs = pool.map((w, i) => {
      const others = pool.filter(x => x.term !== w.term).map(x => x.term);
      // 洗牌後取 3 個當誘答
      for (let j = others.length - 1; j > 0; j--) { const k = Math.floor(Math.random() * (j + 1)); const t = others[j]; others[j] = others[k]; others[k] = t; }
      const opts = [w.term].concat(others.slice(0, 3));
      if (opts.length < 2) return null;
      return { id: 'q' + stamp + i + rnd(), q: `「${w.zh}」的英文是哪一個？`, options: opts, answer: 0, explain: w.example || '' };
    }).filter(Boolean);
    const qzParts = chunk(qs.length >= 2 ? qs : []);
    qzParts.forEach((g, k) => { if (g.length >= 2) out.push({ ...base,
      id: 'qs' + stamp + 'qz' + k, type: 'quiz', title: partTitle(title, k, qzParts.length),
      linkedFlashcardId: fcId, questions: g }); });
  }
  /* v406: 短文填空 → cloze 題型。passage 裡的 [答案](提示) 就是空格，
     格式跟 components-quiz-mode.jsx 的 parseClozePassage 完全一致。 */
  /* v477（Alan：「字義選擇和測驗順序幫我顛倒，我想要先測驗再字義選擇」）：
     側欄的順序就是這裡 push 的順序。字義選擇要讀一段短文、比較難，
     排在一般測驗後面比較合理。 */
  if (kinds.indexOf('sense') >= 0 && (sense || []).length >= 2) {
    /* v542（Alan：「字義選擇也是幫我出三大題，不要一大題就 24 題」）
       ⚠ 它要讀一段短文才能選，比一般測驗累——所以上限比別的更小（8）。 */
    const sePer = Math.min(cap, (window.QS_SPLIT && window.QS_SPLIT.sense.per) || 8);
    const seParts = chunk(sense, sePer);
    /* 🔴 v473：本來標題跟「測驗」那個單元一模一樣（兩個都是 type:'quiz'），
       側欄會並排兩個「測驗」，老師與學生都分不出哪個是哪個。
       ⚠ 加了字尾就要同時補 QM_TYPE_WORDS，否則側欄歸戶會把它當成另一組。 */
    seParts.forEach((grp, k) => out.push({ ...base, id: 'qs' + stamp + 'se' + k, type: 'quiz',
      title: partTitle(`${title} · 字義選擇`, k, seParts.length), linkedFlashcardId: fcId,
      zh: `${grp.length} 題 · 讀短文，選出這個字在這裡的意思`,
      instruction: 'Read each passage, then choose what the word means there.',
      /* 🔴 v475（Alan：「字體小一點、排版好一點，該單字要特別標起來」）：
         本來把「標題＋整段短文＋問題」塞成一整串 q，而題目的字級是 52px
         ——一整屏的大字。改成分開存，播放器才能把短文排小、把目標字標出來。
         ⚠ q 還是留著完整內容：舊版播放器（和複習／沿用時的其他路徑）看得懂。 */
      questions: grp.map((x, i) => ({ id: 'q' + stamp + 's' + k + '_' + i + rnd(),
        q: `${x.title ? x.title + '\n' : ''}${x.passage}\n\n${x.q}`,
        passage: x.passage, passageTitle: x.title || '', word: x.word || '', ask: x.q,
        options: x.options, answer: x.answer, explain: x.explain || '' })) }));
  }

  /* v542（Alan：「我這次有 24 個單字，短文填空肯定要多幾篇啊」）
     ⚠ 舊的呼叫端只給一篇（story），新的給一疊（stories）——兩種都要收，
       不然複習／再出一份那幾條路會安靜地少一個單元。 */
  const storyList = (stories && stories.length ? stories : (story ? [story] : []))
    .filter(st => st && !st.error && String(st.passage || '').indexOf('[') >= 0);
  if (kinds.indexOf('story') >= 0) storyList.forEach((story, k) => {
    const nBlank = ((story.passage || '').match(/\[[^\]]+\]/g) || []).length;
    /* v408（Alan：「頭上要給 word bank，這樣小朋友才知道有什麼單字可以填入」）
       ⚠ 存的是老師輸入的「原形」，不是文章裡的變化形——作業紙上的 word bank 就是原形，
       空格後面的 (ing)/(s) 才是叫學生自己變出正確形式的地方。
       只有這裡（一鍵出單字的短文填空）會寫 wordBank；文法時態的克漏字沒有這個欄位，
       所以它們不會突然冒出一排答案把時態送分掉。 */
    /* v542 Word Bank：答案全放，再從整池抽誘答補到 10 個，然後洗牌。
       ⚠ 本來是「這一組**全部**的字」——合併 24 個字的時候，
         一篇挖 6 格卻給 24 個選項，小朋友根本挑不動。 */
    const ansWords = ((story.passage || '').match(/\[([^\]]+)\]/g) || [])
      .map(x => x.slice(1, -1));
    const allTerms = words.map(w => String(w.term || '').trim()).filter(t => t && (story.near || []).indexOf(t) < 0);   // v831：會搞混的字不當誘答
    out.push({ ...base, id: 'qs' + stamp + 'st' + k, type: 'cloze',
      title: partTitle(`${title} · 短文填空`, k, storyList.length),
      zh: `${nBlank} 個空格 · 讀短文把單字填回去`,
      linkedFlashcardId: fcId, passage: story.passage,
      wordBank: window.qsStoryBank
        ? window.qsStoryBank((story.words || []).map(w => w.term).filter(Boolean).length
            ? (story.words || []).map(w => w.term) : ansWords,
            allTerms, (window.QS_SPLIT && window.QS_SPLIT.story.bank) || 10)
        : allTerms });
  });
  if (kinds.indexOf('spelling') >= 0) {
    const sw = words.map((w, i) => ({ id: 'sp' + stamp + i + rnd(), word: w.term,
      zh: w.zh || ((aiOf(w.term) || {}).zh || '') }));
    const spParts = chunk(sw);
    spParts.forEach((g, k) => out.push({ ...base, id: 'qs' + stamp + 'sp' + k, type: 'spelling',
      title: partTitle(title, k, spParts.length), linkedFlashcardId: fcId, spellWords: g }));
  }
  /* v745 AI 造句批改：沿用 writing-practice（批改、五星、星星規則都現成）。
     ⚠ 題目寫進 writingPrompts，**不要**設 linkedFlashcardId——播放器會把整份單字卡
       再接在自訂題前面，每個字就變成造兩次，而且切份（一份最多幾題）也失效。 */
  if (kinds.indexOf('writing') >= 0) {
    /* v831（Alan：「AI 造句要打斷順序」）：先打散再切份 */
    const wp = (window.VocabClear ? window.VocabClear.mix(words) : words).map((w, i) => ({ id: 'wp' + stamp + i + rnd(), word: w.term,
      zh: w.zh || ((aiOf(w.term) || {}).zh || ''), instruction: 'Use the word in a sentence' }));
    /* v746（Alan：「造句固定一份 5 題」）：不受 maxQ 影響；一樣用平均分（12 個字 → 4/4/4）。 */
    const wrParts = chunk(wp, (window.QS_SPLIT && window.QS_SPLIT.writing && window.QS_SPLIT.writing.per) || 5);
    wrParts.forEach((g, k) => out.push({ ...base, id: 'qs' + stamp + 'wr' + k, type: 'writing-practice',
      title: partTitle(title, k, wrParts.length), zh: `${g.length} 題 · 自己寫一句，AI 批改`,
      writingPrompts: g }));
  }
  return out;
}

/* ══════════════════════════════════════════════════════════════
   v377：一鍵建立一整個學期的週次（Alan：8/31 開學、連續 20 週到寒假）
   一週一週手動開太慢，而且 dateRange 要打成 bestWeekIdx 讀得懂的格式
   （"Aug 31 – Sep 6"）才會自動跳到「這一週」。這裡統一產生。
   ⚠ 只會「補上不存在的」週次，已經有的一律不動（不覆蓋任何內容）。
   ══════════════════════════════════════════════════════════════ */
const TERM_MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/* 依「開學日 + 第幾週」算出這一週的 id／名稱／日期範圍 */
function termWeekPlan(startISO, count, prefix, tag) {
  const out = [];
  const [y, m, d] = String(startISO || '').split('-').map(Number);
  if (!y || !m || !d) return out;
  const base = new Date(y, m - 1, d);
  for (let i = 0; i < count; i++) {
    const s = new Date(base.getTime()); s.setDate(base.getDate() + i * 7);
    const e = new Date(s.getTime());    e.setDate(s.getDate() + 6);
    const nn = String(i + 1).padStart(2, '0');
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push({
      id: `${prefix}${y}${tag}-W${nn}`,
      label: `Week ${i + 1}`,
      dateRange: `${TERM_MON[s.getMonth()]} ${s.getDate()} – ${TERM_MON[e.getMonth()]} ${e.getDate()}`,
      zhRange: `${s.getMonth() + 1}/${s.getDate()}–${e.getMonth() + 1}/${e.getDate()}`,
      /* ⚠ 一定要存真正的日期：週次 id 只有「學期開始的年份」（2026F），
         但第 19、20 週其實是 2027 年 1 月——只靠 id 推年份會把它算成 2026/1，
         變成「已經過去的一週」，一進來就跳到第 20 週。 */
      startISO: iso(s), endISO: iso(e),
      n: i + 1,
    });
  }
  return out;
}

function TermSetupModal({ open, existingIds, gradeLabel, prefix, categories, onClose, onCreate }) {
  const [nudgeCls, nudge] = useModalNudge();   // v461：點背景不關閉，只晃一下
  const [start, setStart] = useS('2026-08-31');
  const [count, setCount] = useS(20);
  const [tag, setTag]     = useS('F');     // F = 上學期(Fall)，S = 下學期(Spring)
  useE(() => { if (open) { setStart('2026-08-31'); setCount(20); setTag('F'); } }, [open]);
  if (!open) return null;

  const plan = termWeekPlan(start, Math.max(1, Math.min(40, +count || 0)), prefix || '', tag);
  const have = new Set(existingIds || []);
  const fresh = plan.filter(p => !have.has(p.id));
  const dup   = plan.length - fresh.length;

  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>建立<em>一整個學期</em>的週次 · {gradeLabel}</h3>
          <button className="modal-close" aria-label="關閉" onClick={onClose}><Icon name="close" size={14}/></button>
        </div>

        <div className="modal-body">
          <div className="term-row">
            <div className="field">
              <label className="field-label">開學日（第 1 週的星期一）</label>
              <input type="date" value={start} onChange={e => setStart(e.target.value)}/>
            </div>
            <div className="field">
              <label className="field-label">總共幾週</label>
              <input type="number" min="1" max="40" value={count} onChange={e => setCount(e.target.value)}/>
            </div>
            <div className="field">
              <label className="field-label">學期</label>
              <select value={tag} onChange={e => setTag(e.target.value)}>
                <option value="F">上學期（秋）</option>
                <option value="S">下學期（春）</option>
              </select>
            </div>
          </div>

          <div className="field-help" style={{ marginBottom: 10 }}>
            會建立 <b>{plan.length}</b> 週
            {dup > 0 && <> · 其中 <b>{dup}</b> 週已經存在（<b>不會動到</b>，只補上缺的 {fresh.length} 週）</>}
            {plan.length > 0 && <> · {plan[0].zhRange} 到 {plan[plan.length - 1].zhRange}</>}
          </div>

          <div className="term-preview">
            {plan.map(p => (
              <div key={p.id} className={'term-chip' + (have.has(p.id) ? ' dup' : '')}>
                <b>第 {p.n} 週</b>
                <span>{p.zhRange}</span>
                {have.has(p.id) && <em>已存在</em>}
              </div>
            ))}
          </div>

          <div className="field-help" style={{ marginTop: 12 }}>
            💡 週次先開好、內容慢慢補就好——<b>還沒放東西的週次，學生端不會看到</b>，
            所以不會出現一整排空白。（老師模式看得到全部。）
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn ghost" onClick={onClose}>取消</button>
          <button className="btn primary" disabled={fresh.length === 0}
            onClick={() => onCreate(fresh, categories)}>
            {fresh.length === 0 ? '沒有需要新增的週次' : `建立 ${fresh.length} 週 →`}
          </button>
        </div>
      </div>
    </div>
  );
}

function WeekModal({ open, existingIds, onClose, onSave, editWeek }) {
  const [nudgeCls, nudge] = useModalNudge();   // v461：點背景不關閉，只晃一下
  // editWeek = { id, label, dateRange, theme, themeZh } for editing existing week
  const isEdit = !!editWeek;
  const [form, setForm] = useS(null);

  useE(() => {
    if (open) {
      setForm(isEdit ? { ...editWeek } : {
        id: window.suggestNextWeekId(existingIds || []),
        label: "",
        dateRange: "",
        theme: "",
        themeZh: "",
      });
    }
  }, [open]);

  if (!open || !form) return null;

  const update = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  const autoLabel = () => {
    const m = form.id.match(/W(\d{1,2})/i);
    return m ? `Week ${parseInt(m[1], 10)}` : form.id;
  };

  const handleSave = () => {
    const payload = { ...form, label: form.label?.trim() || autoLabel() };
    onSave(payload, isEdit ? editWeek.id : null); // pass oldId when renaming
  };

  const conflict = !isEdit && existingIds?.includes(form.id);
  const idChanged = isEdit && form.id !== editWeek.id;
  // Exclude the week's own current ID so renaming to a truly new ID never false-fires
  const otherIds = (existingIds || []).filter(id => id !== (editWeek?.id || ''));
  const idConflict = idChanged && otherIds.includes(form.id);

  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{isEdit ? 'Edit' : 'Add'} <em>{isEdit ? 'week' : 'new week'}</em></h3>
          <button className="modal-close" aria-label="關閉" onClick={onClose}><Icon name="close" size={14}/></button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label className="field-label">Week ID · 週次代碼</label>
            <input
              value={form.id}
              onChange={e => update("id", e.target.value.trim())}
              placeholder="e.g. 2025-W16"
              style={{fontFamily: "var(--font-mono, monospace)"}}
            />
            <div className="field-help">
              格式：<code>YYYY-WNN</code>（例 <code>2026-W16</code>）。用來排序與識別。
              {(conflict || idConflict) && <span style={{color: "#c0392b", display: "block", marginTop: 4}}>⚠ 這個 ID 已經存在</span>}
              {idChanged && !idConflict && <span style={{color: "#b45309", display: "block", marginTop: 4}}>⚠ 將會把所有資料搬到新 ID「{form.id}」並刪除舊的</span>}
            </div>
          </div>

          <div className="field">
            <label className="field-label">Label · 顯示名稱</label>
            <input
              value={form.label}
              onChange={e => update("label", e.target.value)}
              placeholder={autoLabel()}
            />
            <div className="field-help">留空會自動用「{autoLabel()}」</div>
          </div>

          <div className="field">
            <label className="field-label">Date Range · 日期區間</label>
            <input
              value={form.dateRange}
              onChange={e => update("dateRange", e.target.value)}
              placeholder="e.g. Apr 14 – Apr 20"
            />
          </div>

          <div className="field">
            <label className="field-label">Theme · 本週主題 (English)</label>
            <input
              value={form.theme}
              onChange={e => update("theme", e.target.value)}
              placeholder="e.g. Food & Cooking"
            />
          </div>

          <div className="field">
            <label className="field-label">中文主題</label>
            <input
              value={form.themeZh}
              onChange={e => update("themeZh", e.target.value)}
              placeholder="例：食物與料理"
            />
          </div>
        </div>

        <div className="modal-foot">
          <span/>
          <div style={{display: "flex", gap: 10}}>
            <button className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary" onClick={handleSave} disabled={conflict || idConflict || !form.id}>
              {isEdit ? 'Save Changes' : 'Add Week'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───── Export Modal ───── */
function ExportModal({ open, weeks, weekOrder, onClose, showToast }) {
  const [nudgeCls, nudge] = useModalNudge();   // v461：點背景不關閉，只晃一下
  /* v398：預設改成 Raw JSON。這顆的用途是「期末備份」，而 data.js (legacy) 那個
     格式裡的 CATEGORIES／helper 是寫死的舊版樣板，拿去覆蓋現在的 data.js 會壞。
     備份要的是純資料，所以一打開就停在 JSON。 */
  const [mode, setMode] = useS("json");
  const [copied, setCopied] = useS(false);

  useE(() => { if (open) { setMode("json"); setCopied(false); } }, [open]);

  if (!open) return null;

  const jsonPayload = { weekOrder, weeks };
  const jsonStr = JSON.stringify(jsonPayload, null, 2);

  const seedJs = JSON.stringify(weeks, null, 2);
  const orderJs = JSON.stringify(weekOrder);

  const dataJsSnippet =
`// data.js — Seed content + storage helpers
// Generated by Teacher Export on ${new Date().toISOString().slice(0, 19).replace("T", " ")}
// Drop in to replace the entire file.

const CATEGORIES = [
  {
    id: "vocab",
    num: "01",
    title: "FET Vocabulary",
    titleZh: "外師單字",
    desc: "Build vocabulary through Quizlet flashcards and Wordwall games — words from this week's FET lesson.",
    descZh: "本週外師課堂單字練習，透過 Quizlet 與 Wordwall 反覆練習，建立紮實的字彙基礎。",
  },
  {
    id: "grammar",
    num: "02",
    title: "Grammar",
    titleZh: "文法",
    desc: "Sentence patterns and grammar drills. Watch the explanation, then practice.",
    descZh: "本週文法重點：例句說明、影片解析、線上練習與評量。",
  },
  {
    id: "word",
    num: "03",
    title: "Word Study",
    titleZh: "字根字首",
    desc: "Roots, prefixes, suffixes — learn how words are built so you can decode unfamiliar ones.",
    descZh: "從字根字首認識單字結構，學會自己拆解陌生單字。",
  },
  {
    id: "reading",
    num: "04",
    title: "Reading Comprehension",
    titleZh: "閱讀理解",
    desc: "Short passages with comprehension questions. Read first, then answer.",
    descZh: "短文閱讀加上閱讀測驗題目，培養閱讀理解的速度與準確度。",
  },
];

// ───── Weeks (exported from teacher edits) ─────
const SEED_WEEKS = ${seedJs};

const DEFAULT_WEEK_ORDER = ${orderJs};

const WEEK_ORDER_KEY = "alans-english-week-order-v1";

function loadWeekOrder() {
  try {
    const raw = localStorage.getItem(WEEK_ORDER_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length > 0) return arr;
    }
  } catch (e) {}
  return DEFAULT_WEEK_ORDER.slice();
}
function saveWeekOrder(order) {
  try { localStorage.setItem(WEEK_ORDER_KEY, JSON.stringify(order)); } catch (e) {}
}

function suggestNextWeekId(existingIds) {
  const parsed = existingIds
    .map(id => {
      const m = String(id).match(/^(\\d{4})-W(\\d{1,2})$/i);
      return m ? { year: +m[1], week: +m[2], id } : null;
    })
    .filter(Boolean);
  if (parsed.length === 0) {
    const d = new Date();
    return \`\${d.getFullYear()}-W01\`;
  }
  parsed.sort((a, b) => a.year - b.year || a.week - b.week);
  const last = parsed[parsed.length - 1];
  let nextYear = last.year, nextWeek = last.week + 1;
  if (nextWeek > 53) { nextYear += 1; nextWeek = 1; }
  return \`\${nextYear}-W\${String(nextWeek).padStart(2, "0")}\`;
}

const TYPE_META = {
  quizlet:  { label: "Quizlet",  zh: "字卡",   embed: true,  cta: "Close ×" },
  wordwall: { label: "Wordwall", zh: "遊戲",   embed: true,  cta: "Play →" },
  youtube:  { label: "Video",    zh: "影片",   embed: true,  cta: "Watch →" },
  form:     { label: "Quiz",     zh: "小考",   embed: true,  cta: "Take →" },
  pdf:      { label: "PDF",      zh: "練習卷", embed: false, cta: "Download ↓" },
  note:     { label: "Notes",    zh: "筆記",   embed: false, cta: "Read →" },
  image:    { label: "Image",    zh: "圖片",   embed: false, cta: "View →" },
  quiz:     { label: "Quiz",     zh: "測驗",   embed: false, cta: "Start →" },
  "circle-answer": { label: "Circle Answer", zh: "圈選題", embed: false, cta: "Start →" },
};

const STORAGE_KEY = "alans-english-data-v3";
const PROGRESS_KEY = "alans-english-progress-v1";

function dedupeDoubled(s) {
  if (typeof s !== "string" || s.length < 4) return s;
  const half = s.length / 2;
  if (Number.isInteger(half) && s.slice(0, half) === s.slice(half)) return s.slice(0, half);
  return s;
}
function cleanWeeks(weeks) {
  try {
    const out = JSON.parse(JSON.stringify(weeks));
    Object.values(out).forEach(w => {
      ;["theme", "themeZh", "subtitle", "subtitleZh", "label", "dateRange"].forEach(k => {
        if (w && typeof w[k] === "string") w[k] = dedupeDoubled(w[k]);
      });
    });
    return out;
  } catch (e) { return weeks; }
}

function loadWeeks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return cleanWeeks(JSON.parse(raw));
  } catch (e) {}
  return SEED_WEEKS;
}
function saveWeeks(weeks) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(weeks)); } catch (e) {}
}
function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return {};
}
function saveProgress(prog) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(prog)); } catch (e) {}
}

function toYouTubeEmbed(url) {
  if (!url) return "";
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return "https://www.youtube.com/embed" + u.pathname;
    const v = u.searchParams.get("v");
    if (v) return "https://www.youtube.com/embed/" + v;
  } catch (e) {}
  return url;
}

Object.assign(window, {
  CATEGORIES, SEED_WEEKS, DEFAULT_WEEK_ORDER, TYPE_META,
  loadWeeks, saveWeeks, loadProgress, saveProgress, toYouTubeEmbed,
  loadWeekOrder, saveWeekOrder, suggestNextWeekId,
});
`;

  const content = mode === "dataJs" ? dataJsSnippet : jsonStr;
  const filename = mode === "dataJs" ? "data.js" : "weeks.json";

  const handleDownload = () => {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast && showToast("Downloaded " + filename);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = content;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); setCopied(true); setTimeout(() => setCopied(false), 1500); }
      catch (e2) { showToast && showToast("Copy failed"); }
      document.body.removeChild(ta);
    }
  };

  const weekCount = weekOrder.length;
  let itemCount = 0;
  Object.values(weeks).forEach(w => {
    if (!w?.items) return;
    Object.values(w.items).forEach(arr => { itemCount += arr?.length || 0; });
  });

  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Export <em>data</em></h3>
          <button className="modal-close" aria-label="關閉" onClick={onClose}><Icon name="close" size={14}/></button>
        </div>

        <div className="modal-body">
          <div style={{
            padding: "12px 14px", background: "var(--bg-cream, #f7f3eb)",
            border: "1px solid var(--rule, #e6e0d2)", borderRadius: 3,
            fontSize: 13, lineHeight: 1.55, marginBottom: 18
          }}>
            <strong>{weekCount} weeks</strong> · <strong>{itemCount} items</strong> 目前儲存在雲端。<br/>
            <span style={{color: "var(--ink-muted)"}}>
              這份 JSON 備份可用來還原資料，或在新的 Firebase 專案重新匯入。
            </span>
          </div>

          <div className="field">
            <label className="field-label">Format · 格式</label>
            <div className="type-picker">
              <button className={mode === "dataJs" ? "active" : ""} onClick={() => setMode("dataJs")}>
                data.js (legacy)
              </button>
              <button className={mode === "json" ? "active" : ""} onClick={() => setMode("json")}>
                Raw JSON
              </button>
            </div>
            <div className="field-help">
              {mode === "dataJs"
                ? "舊版靜態 data.js 格式（不含 Firebase sync）— 純備份用。"
                : "純資料 JSON — 備份或之後匯入用。"}
            </div>
          </div>

          <div className="field">
            <label className="field-label">Preview · 預覽</label>
            <textarea
              readOnly
              value={content}
              rows={12}
              style={{
                fontFamily: "var(--font-mono, ui-monospace, monospace)",
                fontSize: 11.5, lineHeight: 1.5,
                background: "#1a1a1a", color: "#e8e4d8",
                border: "1px solid #2a2a2a", borderRadius: 3,
                padding: 12, whiteSpace: "pre", width: "100%",
                resize: "vertical",
              }}
              onClick={e => e.target.select()}
            />
          </div>
        </div>

        <div className="modal-foot">
          <span style={{fontSize: 11, color: "var(--ink-muted)", fontFamily: "var(--mono, monospace)"}}>
            {filename}
          </span>
          <div style={{display: "flex", gap: 10}}>
            <button className="btn ghost" onClick={handleCopy}>
              {copied ? "✓ Copied" : "Copy"}
            </button>
            <button className="btn primary" onClick={handleDownload}>
              Download
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── WritingPracticeEditor ── */
function WritingPracticeEditor({ catItems, linkedFlashcardId, prompts, onChangeLinkedFlashcardId, onChangePrompts }) {
  const [importing, setImporting] = useS(false);
  const [importText, setImportText] = useS('');
  const [importErr, setImportErr] = useS('');
  const flashcards = (catItems || []).filter(it => it.type === 'flashcard' && (it.cards || []).length > 0);

  const addPrompt = () => onChangePrompts([
    ...prompts,
    { id: 'wp' + Date.now() + Math.random().toString(36).slice(2, 5), word: '', zh: '', instruction: '' }
  ]);
  const updatePrompt = (id, field, value) => onChangePrompts(
    prompts.map(p => p.id === id ? { ...p, [field]: value } : p)
  );
  const deletePrompt = (id) => onChangePrompts(prompts.filter(p => p.id !== id));

  const doImport = () => {
    const parsed = [];
    importText.split('\n').map(line => line.trim()).filter(Boolean).forEach((line, index) => {
      // v251: 統一分隔符——Tab／|／「 - 」都吃
      const cols = (line.includes('\t') ? line.split('\t')
        : line.includes('|') ? line.split('|')
        : /\s+-\s+/.test(line) ? line.split(/\s+-\s+/)
        : [line]).map(c => c.trim().replace(/^"|"$/g, ''));
      const word = cols[0] || '';
      if (!word) return;
      parsed.push({
        id: 'wp' + Date.now() + index + Math.random().toString(36).slice(2, 4),
        word,
        zh: cols[1] || '',
        instruction: cols[2] || ''
      });
    });
    if (!parsed.length) {
      setImportErr('沒有可匯入的題目。格式：造句要求 [Tab] 中文提示（選填） [Tab] 補充規則（選填）');
      return;
    }
    onChangePrompts([...prompts, ...parsed]);
    setImportText('');
    setImportErr('');
    setImporting(false);
  };

  return (
    <div>
      <div className="field">
        <label className="field-label">Mode · 出題方式</label>
        <div className="field-help" style={{marginBottom:8}}>
          可以綁定單字卡，也可以在下方直接新增造句題；兩種可以同時存在。
        </div>
        <select
          value={linkedFlashcardId || ''}
          onChange={e => onChangeLinkedFlashcardId(e.target.value)}
          style={{width:"100%",padding:"9px 12px",border:"1px solid var(--border)",background:"var(--bg)",color:"var(--ink)",borderRadius:2,fontSize:14}}
        >
          <option value="">— 不綁定單字卡，使用自訂題目 —</option>
          {flashcards.map(fc => (
            <option key={fc.id} value={fc.id}>{fc.title} ({(fc.cards||[]).length} 張)</option>
          ))}
        </select>
        <div className="field-help">若有綁定單字卡，學生會先做單字卡造句；下方自訂題會接在後面。</div>
      </div>

      <div className="field">
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
          <label className="field-label" style={{margin:0}}>Custom writing prompts · 自訂造句題 ({prompts.length})</label>
          <div style={{display:'flex',gap:6}}>
            <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}}
              onClick={() => { setImporting(v => !v); setImportErr(''); }}>
              {importing ? '✕ 取消' : '⬇ Import'}
            </button>
            <button className="btn primary" style={{fontSize:11,padding:'5px 12px'}} onClick={addPrompt}>+ Add</button>
          </div>
        </div>

        {importing && (
          <div style={{marginBottom:12,padding:'12px 14px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg-paper)'}}>
            <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)',marginBottom:8,lineHeight:1.7}}>
              每行一題。可從試算表貼上：造句要求 / 中文提示 / 補充規則。
            </div>
            <textarea
              value={importText}
              onChange={e => { setImportText(e.target.value); setImportErr(''); }}
              placeholder={'because\t因為\tWrite a sentence using because.\nmy favorite animal\t我最喜歡的動物\tWrite at least 8 words.'}
              rows={7}
              style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:13,fontFamily:'var(--mono)',resize:'vertical',boxSizing:'border-box'}}
            />
            {importErr && <div style={{color:'#dc2626',fontSize:12,marginTop:5}}>{importErr}</div>}
            <div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:8}}>
              <button className="btn primary" style={{fontSize:12,padding:'6px 16px'}} onClick={doImport} disabled={!importText.trim()}>
                Import prompts
              </button>
            </div>
          </div>
        )}

        <div style={{display:'grid',gridTemplateColumns:'0.8fr 0.8fr 1.2fr auto',gap:'6px 8px',alignItems:'center'}}>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)'}}>Prompt / Word</div>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)'}}>中文提示</div>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)'}}>Instruction（選填）</div>
          <div/>
          {prompts.map(p => (
            <React.Fragment key={p.id}>
              <input value={p.word || ''} onChange={e => updatePrompt(p.id, 'word', e.target.value)}
                placeholder="because / my favorite animal" style={{fontSize:13}} />
              <input value={p.zh || ''} onChange={e => updatePrompt(p.id, 'zh', e.target.value)}
                placeholder="因為 / 我最喜歡的動物" style={{fontSize:13}} />
              <input value={p.instruction || ''} onChange={e => updatePrompt(p.id, 'instruction', e.target.value)}
                placeholder="Write at least 8 words." style={{fontSize:13}} />
              <button onClick={() => deletePrompt(p.id)}
                style={{padding:'7px 10px',border:'1px solid var(--border)',borderRadius:2,background:'none',cursor:'pointer',color:'var(--ink-3)',fontSize:13}}
                title="Delete">✕</button>
            </React.Fragment>
          ))}
        </div>
        {prompts.length === 0 && (
          <div style={{padding:16,textAlign:'center',color:'var(--ink-faint)',fontSize:13}}>
            尚未新增自訂題。若不綁單字卡，請至少新增一題。
          </div>
        )}
      </div>
    </div>
  );
}

/* ── v254: SpellingEditor —— 聽寫單字清單（匯入 Tab/|/「 - 」＋逐列編輯＋試聽）── */
function SpellingEditor({ words, onChange }) {
  const [importing, setImporting] = useS(false);
  const [importText, setImportText] = useS('');

  const upd = (id, field, val) => onChange(words.map(w => w.id === id ? { ...w, [field]: val } : w));
  const del = (id) => onChange(words.filter(w => w.id !== id));
  const add = () => onChange([...words, { id: 'sp' + Date.now() + Math.random().toString(36).slice(2, 4), word: '', zh: '' }]);
  const doImport = () => {
    const parsed = importText.split('\n').map(l => l.trim()).filter(Boolean).map((line, i) => {
      const cols = (line.includes('\t') ? line.split('\t')
        : line.includes('|') ? line.split('|')
        : /\s+-\s+/.test(line) ? line.split(/\s+-\s+/)
        : [line]).map(c => c.trim().replace(/^"|"$/g, ''));
      return { id: 'sp' + Date.now() + i + Math.random().toString(36).slice(2, 4), word: cols[0] || '', zh: cols[1] || '' };
    }).filter(w => w.word);
    if (!parsed.length) return;
    onChange([...words, ...parsed]);
    setImportText(''); setImporting(false);
  };
  const hear = (w) => { if (window.speakText && w.word) window.speakText(w.word, { lang: 'en-US', rate: 0.82 }); };

  return (
    <div className="spe">
      <div className="spe-bar">
        <span className="mono" style={{fontSize:10, color:"var(--ink-muted)"}}>{words.length} 個單字</span>
        <div style={{display:"flex", gap:8}}>
          <button type="button" className={"btn ghost"+(importing?" active":"")} style={{padding:"6px 12px",fontSize:11}} onClick={() => setImporting(v=>!v)}>⬇ Import</button>
          <button type="button" className="btn primary" style={{padding:"6px 12px",fontSize:11}} onClick={add}>+ 加一個</button>
        </div>
      </div>
      {importing && (
        <div className="fc-import-box">
          <div className="mono" style={{fontSize:10,color:"var(--ink-muted)",marginBottom:8}}>
            每行一個單字，欄位用 Tab（試算表直貼）、| 或「 - 」分隔：英文／中文提示（中文可省略）
          </div>
          <textarea className="fc-import-ta" rows={7} value={importText} onChange={e=>setImportText(e.target.value)}
            placeholder={"apple - 蘋果\nqueen - 女王\nbeautiful"}/>
          <div style={{display:"flex",gap:8,marginTop:8,justifyContent:"flex-end"}}>
            <button type="button" className="btn ghost" onClick={()=>{setImporting(false);setImportText('');}}>Cancel</button>
            <button type="button" className="btn primary" onClick={doImport} disabled={!importText.trim()}>Import</button>
          </div>
        </div>
      )}
      {words.length === 0 && !importing && (
        <div className="fc-card-empty mono">還沒有單字 — 點「+ 加一個」或 Import 匯入</div>
      )}
      {words.map((w, i) => (
        <div className="spe-row" key={w.id}>
          <span className="spe-num mono">{i + 1}</span>
          <input className="spe-word" value={w.word} placeholder="英文單字" onChange={e => upd(w.id, 'word', e.target.value)}/>
          <input className="spe-zh" value={w.zh || ''} placeholder="中文提示（選填）" onChange={e => upd(w.id, 'zh', e.target.value)}/>
          <button type="button" className="btn ghost spe-hear" title="試聽發音" onClick={() => hear(w)}>🔊</button>
          <button type="button" className="btn ghost spe-del" title="刪除" onClick={() => del(w.id)}>✕</button>
        </div>
      ))}
    </div>
  );
}

/* ── TypeAnswerEditor ── */
function TypeAnswerEditor({ pairs, instruction, onChangePairs, onChangeInstruction }) {
  const [importing, setImporting] = useS(false);
  const [importText, setImportText] = useS('');
  const [importErr,  setImportErr]  = useS('');

  const addPair  = () => onChangePairs([...pairs, { id: Date.now().toString(), prompt: '', answer: '', explain: '' }]);
  const delPair  = (id) => onChangePairs(pairs.filter(p => p.id !== id));
  const updPair  = (id, field, val) => onChangePairs(pairs.map(p => p.id === id ? {...p, [field]: val} : p));

  const doImport = () => {
    const lines = importText.split('\n').map(l => l.trim()).filter(Boolean);
    const parsed = [];
    const bad = [];
    lines.forEach((line, i) => {
      // v251: 統一分隔符——Tab／|／「 - 」，最後才試逗號（舊格式相容）
      const cols = (line.includes('\t') ? line.split('\t')
        : line.includes('|') ? line.split('|')
        : /\s+-\s+/.test(line) ? line.split(/\s+-\s+/)
        : line.split(',')).map(c => c.trim().replace(/^"|"$/g, ''));
      if (cols.length < 2 || !cols[0] || !cols[1]) { bad.push(i + 1); return; }
      parsed.push({ id: Date.now().toString() + i, prompt: cols[0], answer: cols[1], explain: cols[2] || '' });
    });
    if (parsed.length === 0) { setImportErr('沒有可匯入的資料，請確認格式（每行：題目 TAB 答案）'); return; }
    onChangePairs([...pairs, ...parsed]);
    setImportText('');
    setImporting(false);
    setImportErr('');
  };

  return (
    <div>
      <div className="field">
        <label className="field-label">Instruction · 指示（選填）</label>
        <input
          value={instruction}
          onChange={e => onChangeInstruction(e.target.value)}
          placeholder="e.g. Type the irregular past tense"
          style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:14}}
        />
        <div className="field-help">學生作答時會看到這行說明（不填則只顯示題目）。</div>
      </div>

      <div className="field">
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
          <label className="field-label" style={{margin:0}}>題目 · Pairs ({pairs.length})</label>
          <button
            className="btn ghost"
            style={{fontSize:11,padding:'4px 10px'}}
            onClick={() => { setImporting(i => !i); setImportErr(''); }}
          >
            {importing ? '✕ 取消' : '📋 貼上匯入'}
          </button>
        </div>

        {importing && (
          <div style={{marginBottom:12,padding:'12px 14px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg-cream,#f7f3eb)'}}>
            <div style={{fontSize:12,fontFamily:'var(--mono)',color:'var(--ink-3)',marginBottom:8}}>
              從 Excel / Google Sheets 複製，貼上後按「匯入」。<br/>
              格式：<strong>第一欄 = Prompt</strong>，<strong>第二欄 = Answer</strong>，<strong>第三欄 = Explain（選填）</strong>，Tab 分隔。
            </div>
            <textarea
              value={importText}
              onChange={e => { setImportText(e.target.value); setImportErr(''); }}
              placeholder={'go\twent\nThe dog ____ fast. (run)\truns\t"The dog" is singular → runs'}
              rows={6}
              style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:13,fontFamily:'var(--mono)',resize:'vertical',boxSizing:'border-box'}}
            />
            {importErr && <div style={{color:'#dc2626',fontSize:12,marginTop:4}}>{importErr}</div>}
            <div style={{display:'flex',gap:8,marginTop:8}}>
              <button className="btn primary" style={{fontSize:12,padding:'6px 16px'}} onClick={doImport} disabled={!importText.trim()}>
                匯入 {importText.trim() ? `(${importText.split('\n').filter(l=>l.trim()).length} 行)` : ''}
              </button>
              <button className="btn ghost" style={{fontSize:12,padding:'6px 14px'}} onClick={() => { setImporting(false); setImportErr(''); }}>
                取消
              </button>
            </div>
          </div>
        )}

        <div style={{display:'grid',gridTemplateColumns:'1fr 0.7fr 1.2fr auto',gap:'6px 8px',alignItems:'center',marginBottom:8}}>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)',paddingLeft:2}}>Prompt（題目）</div>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)',paddingLeft:2}}>Answer（答案）</div>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)',paddingLeft:2}}>Explain（詳解，選填）</div>
          <div/>
          {pairs.map(p => (
            <React.Fragment key={p.id}>
              <input
                value={p.prompt}
                onChange={e => updPair(p.id, 'prompt', e.target.value)}
                placeholder="The dog ____ fast. (run)"
                style={{padding:'7px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:13}}
              />
              <input
                value={p.answer}
                onChange={e => updPair(p.id, 'answer', e.target.value)}
                placeholder="runs"
                style={{padding:'7px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:13}}
              />
              <input
                value={p.explain || ''}
                onChange={e => updPair(p.id, 'explain', e.target.value)}
                placeholder="e.g. singular subject → verb+s"
                style={{padding:'7px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink-soft)',borderRadius:2,fontSize:12,fontStyle:'italic'}}
              />
              <button
                onClick={() => delPair(p.id)}
                style={{padding:'7px 10px',border:'1px solid var(--border)',borderRadius:2,background:'none',cursor:'pointer',color:'var(--ink-3)',fontSize:13}}
                title="Delete"
              >✕</button>
            </React.Fragment>
          ))}
        </div>
        <button className="btn ghost" style={{fontSize:12,padding:'6px 14px'}} onClick={addPair}>
          ＋ Add pair
        </button>
        <div className="field-help">Explain 欄（選填）：答題後顯示給學生，說明語法規則或答題邏輯。</div>
      </div>
    </div>
  );
}

/* ── ShortAnswerEditor ── */
function ShortAnswerEditor({ passage, questions, saYoutube, onChangePassage, onChangeQuestions, onChangeSaYoutube }) {
  const [importing, setImporting] = useS(false);
  const [importText, setImportText] = useS('');
  const [importErr, setImportErr] = useS('');

  const addQ = () => {
    const id = 'sa' + Date.now() + Math.random().toString(36).slice(2,5);
    onChangeQuestions([...questions, { id, question: '', keyPoints: '' }]);
  };
  const updateQ = (id, patch) => onChangeQuestions(questions.map(q => q.id === id ? {...q,...patch} : q));
  const deleteQ = (id) => onChangeQuestions(questions.filter(q => q.id !== id));

  const doImport = () => {
    const lines = importText.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) { setImportErr('沒有內容可匯入'); return; }
    const parsed = lines.map((line, i) => {
      const parts = line.split('\t');
      const question  = parts[0]?.trim() || '';
      const keyPoints = parts[1]?.trim() || '';
      if (!question) return null;
      return { id: 'sa' + Date.now() + i + Math.random().toString(36).slice(2,4), question, keyPoints };
    }).filter(Boolean);
    if (!parsed.length) { setImportErr('請確認格式：每行至少一欄（問題）'); return; }
    onChangeQuestions([...questions, ...parsed]);
    setImportText(''); setImporting(false); setImportErr('');
  };

  return (
    <div>
      {/* YouTube URL for intro review */}
      <div className="field">
        <label className="field-label">▶ 複習影片 YouTube URL（選填）</label>
        <input
          value={saYoutube || ''}
          onChange={e => onChangeSaYoutube(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
          style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',
            background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:14,boxSizing:'border-box'}}
        />
        <div className="field-help">
          填入後，學生在開始測驗前的「準備」畫面可以先看這支影片複習。進入作答後影片不會再顯示。
        </div>
      </div>

      <div className="field">
        <label className="field-label">📄 AI 參考文章 Passage（學生不可見）</label>
        <textarea
          value={passage}
          onChange={e => onChangePassage(e.target.value)}
          placeholder="貼上文章文字，AI 批改時會參考這段內容判斷答案是否正確…"
          rows={8}
          style={{width:'100%',fontFamily:'var(--sans)',fontSize:14,padding:'10px 12px',
            border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',
            borderRadius:2,resize:'vertical',lineHeight:1.7,boxSizing:'border-box'}}
        />
        <div className="field-help">⚠ 這段文字只供 AI 批改用，學生作答時不會看到。</div>
      </div>

      <div className="field">
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
          <label className="field-label" style={{margin:0}}>問題 Questions ({questions.length})</label>
          <div style={{display:'flex',gap:6}}>
            <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}}
              onClick={() => { setImporting(v=>!v); setImportErr(''); }}>
              {importing ? '✕ 取消' : '⬇ Import'}
            </button>
            <button className="btn primary" style={{fontSize:11,padding:'5px 12px'}} onClick={addQ}>+ Add</button>
          </div>
        </div>

        {importing && (
          <div style={{marginBottom:12,padding:'12px 14px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg-paper)'}}>
            <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)',marginBottom:8}}>
              從 Excel / Google Sheets 複製貼上：
              <code style={{background:'var(--border-soft)',padding:'1px 4px',borderRadius:2,marginLeft:4}}>
                問題 [Tab] 答案要點（選填）
              </code>
              <span style={{display:'block',marginTop:4,color:'var(--ink-faint)'}}>
                · 每行一題，答案要點那欄可以留空
              </span>
            </div>
            <textarea
              value={importText}
              onChange={e => { setImportText(e.target.value); setImportErr(''); }}
              placeholder={"What did the boy do when he saw the fire?\tHe called 119 / He ran for help\nWhere did the family go after the flood?\tThey went to a shelter\nWhy was the dog barking?"}
              rows={6}
              style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',
                background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:12,
                fontFamily:'var(--mono)',resize:'vertical',boxSizing:'border-box',lineHeight:1.6}}
            />
            {importErr && <div style={{color:'#dc2626',fontSize:12,marginTop:4}}>{importErr}</div>}
            <div style={{display:'flex',gap:8,marginTop:8,justifyContent:'flex-end'}}>
              <button className="btn ghost" style={{fontSize:12,padding:'6px 14px'}}
                onClick={() => { setImporting(false); setImportText(''); setImportErr(''); }}>
                取消
              </button>
              <button className="btn primary" style={{fontSize:12,padding:'6px 16px'}}
                onClick={doImport} disabled={!importText.trim()}>
                匯入 {importText.trim() ? `(${importText.split('\n').filter(l=>l.trim()).length} 題)` : ''}
              </button>
            </div>
          </div>
        )}

        <div className="fc-card-list">
          {questions.length === 0 && (
            <div className="fc-card-empty mono">尚未新增問題 — 點選右上方 Add</div>
          )}
          {questions.map((q, i) => (
            <div key={q.id} className="fc-card-row open">
              <div className="fc-card-row-head" style={{cursor:'default'}}>
                <span className="mono" style={{color:'var(--ink-faint)',fontSize:10,minWidth:18,flexShrink:0}}>{i+1}</span>
                <span className="fc-row-term" style={{fontSize:13}}>
                  {q.question || <em style={{color:'var(--ink-faint)'}}>未填寫</em>}
                </span>
                <button
                  onClick={() => { if(confirm('Delete?')) deleteQ(q.id); }}
                  style={{color:'var(--accent)',background:'none',border:'none',cursor:'pointer',fontSize:13,flexShrink:0}}
                >✕</button>
              </div>
              <div className="fc-card-row-body" style={{gridTemplateColumns:'1fr'}}>
                <div className="fc-card-fields">
                  <div className="field">
                    <label className="field-label">問題 Question</label>
                    <input
                      value={q.question}
                      onChange={e => updateQ(q.id, {question: e.target.value})}
                      placeholder="What did the boy do when he saw the fire?"
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">
                      答案要點 Key Points
                      <span style={{fontWeight:400,textTransform:'none',color:'var(--ink-muted)',marginLeft:6}}>(AI 評分依據，選填)</span>
                    </label>
                    <input
                      value={q.keyPoints || ''}
                      onChange={e => updateQ(q.id, {keyPoints: e.target.value})}
                      placeholder="He called 119 / He ran to get help / He stayed calm"
                    />
                    <div className="field-help">用 / 分隔多個要點。AI 會參考這些要點決定給幾顆星。</div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── 分段閱讀共用 helpers（v281 抽出：段落題與綜合題共用同一套題目編輯/匯入）── */
const grMkId = (p) => p + Date.now() + Math.random().toString(36).slice(2, 5);

/* v290: OCR 的「行」是否落在框內——y 中心在框的縱向範圍且 x 有重疊（舊資料沒 x 就只看 y） */
function grLineInRect(l, r) {
  if (l.y < r.y || l.y > r.y + r.h) return false;
  if (l.x == null) return true;
  return (l.x + (l.w || 0)) > r.x && l.x < r.x + r.w;
}

/* v287: OCR——照片/PDF 的「點字查義＋朗讀」資料來源。Tesseract.js 用到才從 CDN 載。 */
const loadTesseract = () => new Promise((resolve, reject) => {
  if (window.Tesseract) return resolve(window.Tesseract);
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/4.1.1/tesseract.min.js';
  s.onload = () => resolve(window.Tesseract);
  s.onerror = () => reject(new Error('OCR 元件載入失敗，請確認網路'));
  document.head.appendChild(s);
});
async function grOcrWorker() {
  const T = await loadTesseract();
  const worker = await T.createWorker();
  await worker.loadLanguage('eng');
  await worker.initialize('eng');
  return worker;
}
// 座標一律存成整張圖的比例（0~1）——裁切段落顯示時換算成該帶內位置
async function grOcrCanvas(worker, cv) {
  const { data } = await worker.recognize(cv);
  const W = cv.width, H = cv.height;
  const r4 = (n) => Math.round(n * 10000) / 10000;
  const words = (data.words || [])
    .filter(w => w.confidence > 50 && w.bbox && /[A-Za-z]/.test(w.text))
    .map(w => ({
      t: String(w.text).replace(/^[^A-Za-z'’-]+|[^A-Za-z'’-]+$/g, ''),
      r: String(w.text).trim().replace(/[|_~•·¤©®°§\\<>{}*#@^=+]+/g, ''), // v292: 含標點原文（朗讀用）
      x: r4(w.bbox.x0 / W), y: r4(w.bbox.y0 / H),
      w: r4((w.bbox.x1 - w.bbox.x0) / W), h: r4((w.bbox.y1 - w.bbox.y0) / H),
    }))
    .filter(w => w.t.length > 1);
  const lines = (data.lines || [])
    .filter(l => l.bbox && String(l.text || '').trim())
    .map(l => ({
      t: String(l.text).trim(),
      y: r4(((l.bbox.y0 + l.bbox.y1) / 2) / H),
      x: r4(l.bbox.x0 / W), w: r4((l.bbox.x1 - l.bbox.x0) / W), // v290: 朗讀區域框選需要水平位置
    }));
  return { words, lines };
}

// v299: OCR 移到背景跑——共用一個「暖」worker（15MB 模型只載一次，不再每次匯入重載）；
// OCR 前把 canvas 縮到 1200px（座標存 0~1 比例，縮圖不影響定位）＝辨識更快。
let _grWarmWorkerP = null;
function grWarmWorker() {
  if (!_grWarmWorkerP) _grWarmWorkerP = grOcrWorker().catch(e => { _grWarmWorkerP = null; throw e; });
  return _grWarmWorkerP;
}
function grOcrScaled(cv) {
  const MAX = 1200, k = Math.min(1, MAX / Math.max(cv.width, cv.height));
  if (k >= 1) return cv;
  const c2 = document.createElement('canvas');
  c2.width = Math.round(cv.width * k); c2.height = Math.round(cv.height * k);
  c2.getContext('2d').drawImage(cv, 0, 0, c2.width, c2.height);
  return c2;
}

/* v387（Alan：「分段閱讀上傳 PDF 太久了」）——記憶體那一半的修法。
   原本 srcCache 存的是「整張已解碼的畫布」：1600×2264 × 4 bytes ＝ 一頁 14.5MB，
   20 頁就 290MB，40 頁 580MB。iPad 上會 GC 抖動、畫布被系統回收、甚至整頁掛掉，
   而且越後面的頁越慢——這正是「太久」的體感來源之一。
   改成存壓好的 JPEG blob（一頁約 0.5MB，少 24 倍），
   背景 OCR 要用的時候再解碼，而且直接解到 1200px（OCR 本來就只吃這個大小）。 */
async function grDecodeScaled(blob, MAX) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('圖片解碼失敗'));
      i.src = url;
    });
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const k = Math.min(1, (MAX || 1200) / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

// 匯入解析——沿用測驗題慣例「第一個選項＝正解」；0–1 個選項欄＝簡答題；
// 分段閱讀作答時不洗牌，所以匯入當下就把選項打散。
function grParseImport(text) {
  const lines = String(text || '').split('\n').map(l => l.replace(/\r/g, '')).filter(l => l.trim());
  const errs = [], adds = [];
  lines.forEach((line, li) => {
    const cols = line.split('\t').map(c => c.trim());
    const q = cols[0] || '';
    if (!q) { errs.push(`第 ${li + 1} 行：沒有題目文字`); return; }
    const rest = cols.slice(1).filter(Boolean);
    if (rest.length >= 2) {
      const options = rest.slice(0, 4);
      const correctText = options[0];
      for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
      const answer = options.indexOf(correctText);
      while (options.length < 4) options.push('');
      adds.push({ id: grMkId('gq'), kind: 'mc', q, options, answer });
    } else {
      adds.push({ id: grMkId('gq'), kind: 'short', q, keyPoints: rest[0] || '' });
    }
  });
  return { errs, adds };
}

/* 題目清單編輯器——段落題與綜合題共用：題目卡＋新增＋⬇ 匯入面板 */
function GrQuestionsEditor({ qs, onChange, impOpen, onToggleImp, impText, onImpText, previewLabel, inputStyle, aiHint }) {
  const addQ = (kind) => onChange([...qs, kind === 'short'
    ? { id: grMkId('gq'), kind: 'short', q: '', keyPoints: '' }
    : { id: grMkId('gq'), kind: 'mc', q: '', options: ['', '', '', ''], answer: 0 }]);
  const updQ = (qi, patch) => onChange(qs.map((q, i) => i === qi ? { ...q, ...patch } : q));
  const delQ = (qi) => onChange(qs.filter((_, i) => i !== qi));
  const { errs, adds } = impOpen ? grParseImport(impText) : { errs: [], adds: [] };
  const mcN = adds.filter(a => a.kind === 'mc').length;
  const doImp = () => {
    if (errs.length || !adds.length) return;
    onChange([...qs, ...adds]);
    onImpText(''); onToggleImp();
  };

  return (
    <>
      {qs.map((q, qi) => (
        <div key={q.id || qi} style={{border:'1px dashed var(--border)',borderRadius:6,padding:'10px 12px',marginTop:8,background:'var(--bg)'}}>
          <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:6}}>
            <span style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)'}}>{q.kind === 'short' ? '✍ 簡答' : '🅰 選擇'} Q{qi + 1}</span>
            <span style={{flex:1}}/>
            <button onClick={() => { if (confirm('刪除這一題？')) delQ(qi); }}
              style={{color:'var(--accent)',background:'none',border:'none',cursor:'pointer',fontSize:13}}>✕</button>
          </div>
          <input value={q.q || ''} onChange={e => updQ(qi, { q: e.target.value })}
            placeholder={q.kind === 'short' ? 'Why did the fox let the balloon go?' : 'What did the fox find in the forest?'}
            style={inputStyle}/>
          {q.kind === 'short' ? (
            <>
              <input value={q.keyPoints || ''} onChange={e => updQ(qi, { keyPoints: e.target.value })}
                placeholder="答案要點（AI 評分依據，用 / 分隔，選填）"
                style={{...inputStyle,marginTop:6}}/>
              <div className="field-help" style={{marginTop:4}}>{aiHint || 'AI 會拿「這一段的文字＋答案要點」批改，給 1–5 星。'}</div>
            </>
          ) : (
            <div style={{marginTop:6,display:'grid',gap:6}}>
              {(q.options || ['', '', '', '']).map((opt, oi) => (
                <label key={oi} style={{display:'flex',alignItems:'center',gap:8}}>
                  <input type="radio" checked={(q.answer || 0) === oi} onChange={() => updQ(qi, { answer: oi })} title="正確答案"/>
                  <input value={opt}
                    onChange={e => { const os = [...(q.options || ['', '', '', ''])]; os[oi] = e.target.value; updQ(qi, { options: os }); }}
                    placeholder={`選項 ${['A', 'B', 'C', 'D'][oi]}${oi >= 2 ? '（選填）' : ''}`}
                    style={inputStyle}/>
                </label>
              ))}
              <div className="field-help" style={{margin:0}}>點左邊圓圈＝正確答案。至少填 A、B 兩個選項；選項照你排的順序顯示（不洗牌）。</div>
            </div>
          )}
        </div>
      ))}

      <div style={{display:'flex',gap:6,marginTop:8}}>
        <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}} onClick={() => addQ('mc')}>＋ 選擇題</button>
        <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}} onClick={() => addQ('short')}>＋ 簡答題</button>
        <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}} onClick={() => { onImpText(''); onToggleImp(); }}>
          {impOpen ? '✕ 取消' : '⬇ 匯入'}
        </button>
      </div>

      {impOpen && (
        <div style={{marginTop:8,padding:'10px 12px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg)'}}>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)',marginBottom:6,lineHeight:1.8}}>
            從 Excel / Google Sheets 複製貼上，每行一題：<br/>
            選擇題：<code style={{background:'var(--border-soft)',padding:'1px 4px',borderRadius:2}}>題目 [Tab] 正解 [Tab] 其他選項…</code>（跟測驗題一樣<b>第一個＝正解</b>，最多 4 個，匯入時自動打散順序）<br/>
            簡答題：<code style={{background:'var(--border-soft)',padding:'1px 4px',borderRadius:2}}>題目 [Tab] 答案要點（選填，用 / 分隔）</code>——選項欄只有 0–1 個就算簡答
          </div>
          <textarea
            value={impText}
            onChange={e => onImpText(e.target.value)}
            rows={5}
            placeholder={"What did the fox find?\tA red balloon\tA kite\tA hat\nWhy was the fox happy?\tHe found a balloon / He liked red"}
            style={{width:'100%',padding:'8px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:12,fontFamily:'var(--mono)',resize:'vertical',boxSizing:'border-box',lineHeight:1.6}}
          />
          {errs.length > 0 && (
            <div style={{color:'#dc2626',fontSize:12,marginTop:4,whiteSpace:'pre-line'}}>{errs.slice(0, 5).join('\n')}</div>
          )}
          <div style={{display:'flex',gap:8,marginTop:6,alignItems:'center'}}>
            <span style={{fontSize:12,color:'var(--ink-muted)'}}>
              {adds.length ? `${previewLabel}：${mcN} 題選擇＋${adds.length - mcN} 題簡答` : ''}
            </span>
            <span style={{flex:1}}/>
            <button className="btn ghost" style={{fontSize:12,padding:'5px 12px'}}
              onClick={() => { onImpText(''); onToggleImp(); }}>取消</button>
            <button className="btn primary" style={{fontSize:12,padding:'5px 14px'}}
              onClick={doImp} disabled={!adds.length || errs.length > 0}>
              匯入{adds.length ? `（${adds.length} 題）` : ''}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/* ── GuidedReadingEditor 分段閱讀（v276；v277 照片＋裁切；v278 PDF；v281 綜合題）──
   段落 = { id, text, img?:{url, ar, y0, y1}, questions:[{kind:'mc',q,options[4],answer} | {kind:'short',q,keyPoints}] }
   grFinal = 全部讀完後的整篇綜合題（同題目格式）；img 只存裁切範圍，不產生新圖檔 */
function GuidedReadingEditor({ itemId, itemTitle, itemGroup, onChangeGroup, onSideItems, sideItems, requiresId, onChangeRequires, catItems, weekItems, linkedFlashcardId, onChangeLinked, linkedFcRequired, onChangeRequired, audioUrl, onChangeAudio, cover, onChangeCover, segments, onChange, finalQs, onChangeFinal }) {
  // v364: 單字卡多半在「單字」分類，只找同分類會找不到 → 改看整週所有分類
  const fcOptions = (((weekItems && weekItems.length) ? weekItems : (catItems || []))
    .filter(it => it.type === 'flashcard' && (it.cards || []).length > 0));
  const [pasting, setPasting] = useS(false);
  const [pasteText, setPasteText] = useS('');
  const [uploading, setUploading] = useS('');
  const [upErr, setUpErr] = useS('');
  const [cropSeg, setCropSeg] = useS(null); // 開啟裁切視窗的段落
  /* v407（Alan：「能夠根據每一段自動生成題目」）——AI 自動出題的設定 */
  const [aiOpen,  setAiOpen]  = useS(false);
  const [aiGrade, setAiGrade] = useS('g4');
  const [aiPerM,  setAiPerM]  = useS(2);   // 每段幾題選擇
  const [aiPerS,  setAiPerS]  = useS(1);   // 每段幾題簡答
  const [aiFinM,  setAiFinM]  = useS(3);   // 整篇綜合幾題選擇
  const [aiFinS,  setAiFinS]  = useS(1);   // 整篇綜合幾題簡答
  const [aiSkills, setAiSkills] = useS([]);
  const [aiQSkills, setAiQSkills] = useS([]);   // v415: 題目要偏哪些閱讀技巧（空＝一般閱讀理解）
  const [aiReplace, setAiReplace] = useS(false);
  const [aiNote, setAiNote] = useS('');       // v445：這次的特別要求（直接寫給 AI）
  const [aiRun,   setAiRun]   = useS('');  // 進度文字（空字串＝沒在跑）
  const [aiErr,   setAiErr]   = useS('');
  const [aiInfo,  setAiInfo]  = useS('');  // 跑完的回報（出了幾題、跳過哪幾段、擋掉幾題）
  /* v437（Alan：「分段閱讀也一起加上去」）：讀之前先教背景知識。
     做法跟 📖 出閱讀理解一樣——產生一個 lesson 單元掛在 __side，
     分段閱讀本身帶 requires 指向它（跟「必須先練完單字卡」那個鎖可以並存）。 */
  /* ⚠ 這個檔案裡已經有一個 bgBusy 了（背景 OCR 的 ref，:2563）——名字撞到會直接壞掉，
     所以背景知識這一組一律用 bkn（background knowledge）開頭。 */
  const [bknBusy, setBknBusy] = useS(false);
  const [bknErr,  setBknErr]  = useS('');
  const side = Array.isArray(sideItems) ? sideItems : [];
  const bgItem = side.find(x => x && x.type === 'lesson') || null;
  /* 這一份存過之後，背景知識已經是同一週的一個單元了（__side 會被清掉）——
     這時只要認得出「已經有了」就好，不要讓老師又生一份重複的。 */
  const bgSaved = (!bgItem && requiresId)
    ? ((weekItems || []).find(x => x && x.id === requiresId && x.type === 'lesson') || null) : null;
  /* ⚠ v437b（Alan：「我已經上傳完 11 張課文圖片了 為什麼還不能產生背景知識？」）：
     照片段落的文字**不在 seg.text**，而是在 OCR 的結果裡（img.wordsId → fetchReadingWords，
     還要照「朗讀區域」只取主文）。AI 出題那條路本來就是用 grSegMainText 拿的，
     這裡一開始只讀 seg.text ＝ 照片段落一律當成空的 → 永遠說「文字不夠」。 */
  const bgPassage = async () => {
    const list = segRef.current || segments || [];
    const out = [];
    for (const sg of list) {
      let t = '';
      try { t = await grSegMainText(sg); } catch (e) { t = ''; }
      if (t && t.trim()) out.push(t.trim());
    }
    return out.join('\n\n');
  };
  const setSide = (next) => { if (onSideItems) onSideItems(next); };
  const putBg = (lesson) => {
    if (!lesson || !(lesson.steps || []).length) return;
    const id = (bgItem && bgItem.id) || ('gr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) + 'bg');
    const item = { id, type: 'lesson', group: itemGroup || undefined, brief: true,   // v440：簡報式
      title: (itemTitle || '分段閱讀') + ' · 讀之前先知道',
      zh: `背景知識 · ${lesson.steps.length} 個重點 · 看完才開始讀`,
      lead: lesson.lead || '', steps: lesson.steps, outro: lesson.outro || '' };
    setSide(side.filter(x => x && x.type !== 'lesson').concat([item]));
    if (onChangeRequires) onChangeRequires(id);
  };
  const removeBg = () => {
    setSide(side.filter(x => x && x.type !== 'lesson'));
    if (onChangeRequires && bgItem && requiresId === bgItem.id) onChangeRequires('');
  };
  /* v812：已經有段落（照片課本也可以）→ 一次補齊其他關：讀之前、每段題目（沒有才出）、技巧、總測驗 */
  const [rpSk, setRpSk] = useS([]), [rpRun, setRpRun] = useS(''), [rpMsg, setRpMsg] = useS('');
  const runPath = async () => {
    setRpMsg(''); setRpRun('讀取每一段的文字…');
    try {
      const list = segRef.current || [], texts = [];
      for (const sg of list) { let t = ''; try { t = await grSegMainText(sg); } catch (e) {} texts.push((t || '').trim()); }
      if (texts.join(' ').split(/\s+/).filter(Boolean).length < 40) throw new Error('讀不到足夠的文字（至少 40 個英文字）。照片段落要先按「🔍 辨識單字」。');
      if (!String(itemTitle || '').trim()) throw new Error('請先填上面的單元名稱。');
      const gName = String(itemGroup || '').trim() || itemTitle.trim();
      if ((weekItems || []).some(x => x && /^rp/.test(String(x.id)) && x.type === 'quiz' && String(x.group || '').trim() === gName)) throw new Error('這一篇已經有總測驗了。要重做的話，先把舊的「閱讀技巧」和「總測驗」刪掉再按。');
      const old = list.reduce((a, s) => a.concat((s.questions || []).map(q => q.q)), (finalQs || []).map(q => q.q)).filter(Boolean);
      const r = await window.ReadingPath.make({ ask: window._aiAsk, model: (typeof GN_READ_MODEL !== 'undefined' && GN_READ_MODEL) || 'claude-sonnet-5', segs: texts, title: itemTitle, grade: aiGrade, note: aiNote, skills: rpSk,
        guided: window.aiMakeGuidedQuestions, background: bgItem || bgSaved ? null : window.aiMakeReadingBackground, oldQs: old.length ? old : null, onProgress: (d, t, l) => setRpRun(l + '…') });
      if (!old.length) { onChange((segRef.current || []).map((sg, i) => ((r.bySeg[i] || []).length && !(sg.questions || []).length ? { ...sg, questions: r.bySeg[i] } : sg))); if (r.final.length) onChangeFinal(r.final); }
      const g = String(itemGroup || '').trim() || itemTitle.trim(), lid = (bgItem && bgItem.id) || (bgSaved && bgSaved.id) || '';
      const made = window.ReadingPath.build({ title: g, background: r.background, segs: texts, blocks: r.blocks, test: r.test, lessonId: lid, side: true });
      setSide((bgItem ? [{ ...bgItem, group: g }] : []).concat(made));
      const ls = made.find(x => x.type === 'lesson'); if (ls && onChangeRequires) onChangeRequires(ls.id);
      if (onChangeGroup && !String(itemGroup || '').trim()) onChangeGroup(g);
      setRpMsg(`✓ 做好了：${made.map(x => x.title.split(' · ').pop()).join('、')}。存檔時會一起建立，學生從「讀之前先知道」開始照順序闖關。存檔後點進每一關都可以改。${r.errors.length ? `（${r.errors.join('、')}這次沒有成功，可以再按一次）` : ''}`);
    } catch (e) { setRpMsg('⚠ ' + String((e && e.message) || e)); }
    setRpRun('');
  };
  const runBg = async () => {
    setBknErr('');
    setBknBusy(true);
    try {
      const text = await bgPassage();     // 照片段落要等 OCR 的文字抓回來
      if (text.split(/\s+/).filter(Boolean).length < 40) {
        setBknErr('讀不到足夠的文字（至少 40 個英文字）——照片段落要先按「🔍 辨識單字」（辨識好會顯示「點字查義 ✓」），或把文字貼進段落的「補充文字」裡。');
        setBknBusy(false);
        return;
      }
      const l = await window.aiMakeReadingBackground({ passage: text, title: itemTitle || '', grade: aiGrade });
      putBg(l);
    } catch (e) { setBknErr(String((e && e.message) || e)); }
    setBknBusy(false);
  };

  const [bulkOpen, setBulkOpen] = useS(false);   // v387: 一次匯入所有段落的題目
  const [bulkText, setBulkText] = useS('');
  const [bulkReplace, setBulkReplace] = useS(false);
  const [impSeg, setImpSeg] = useS(null);   // 哪個匯入面板打開（段索引 | 'final'）
  const [impText, setImpText] = useS('');
  const [reOcrSeg, setReOcrSeg] = useS(null); // v288: 等老師重選原始檔辨識的段落
  const [regSeg, setRegSeg] = useS(null);     // v290: 開啟「朗讀區域」框選的段落
  const fileRef = React.useRef(null);
  const pdfRef = React.useRef(null);
  const reOcrRef = React.useRef(null);
  const audioRef = React.useRef(null);
  // v299: OCR 不再卡住匯入——背景跑。canvasCache 留著剛匯入的畫布（避開 Storage CORS）；
  // segRef 永遠指向最新 segments，背景回填才不會蓋掉老師同時在改的內容。
  const canvasCache = React.useRef(new Map()); // v387: img.url -> 壓好的 JPEG blob（本來存整張畫布，太吃記憶體）
  /* ⚠ v417（Alan：「每次上傳完之後 AI 辨識單字沒辦法直接辨識，我還要再重新上傳一次」）
     本來背景辨識完會無條件 `canvasCache.delete(url)`（註解寫「避免卡死迴圈」）——
     於是剛上傳的照片只要背景那一輪沒成功（或老師手快、在背景輪到它之前就按了 🔍），
     手上就已經沒有照片了，只剩「去雲端抓」這條路，而 Storage 沒有 CORS 標頭 → 讀不到像素
     → 跳出「請重選原始照片」。老師的體感就是「要再上傳一次」。
     改成「試過的記在 triedOcr，但照片本身留著」：迴圈照樣不會卡住，
     而 🔍 永遠有本機的照片可以用，不必碰網路。 */
  const triedOcr = React.useRef(new Set());
  const segRef = React.useRef(segments); segRef.current = segments;
  const bgBusy = React.useRef(false);
  const [ocrStatus, setOcrStatus] = useS(''); // 非阻塞的小提示（不 disable 匯入鈕）
  const queueBgOcr = async () => {
    if (bgBusy.current) return; // 已有一個背景任務在跑；它會邊跑邊撿新加進來的
    bgBusy.current = true;
    let worker = null;
    try {
      while (true) {
        const todo = (s2) => s2.img && s2.img.url && !s2.img.wordsId
          && canvasCache.current.has(s2.img.url) && !triedOcr.current.has(s2.img.url);
        const cur = (segRef.current || []).find(todo);
        if (!cur) break;
        const left = (segRef.current || []).filter(todo).length;
        setOcrStatus(`背景辨識單字中…還有 ${left} 張（可繼續編輯）`);
        if (!worker) { try { worker = await grWarmWorker(); } catch (e) { break; } } // 載不動就跳過，閱讀本身不受影響
        const src = canvasCache.current.get(cur.img.url);
        let wordsId;
        try {
          // v387: 快取存的是 blob → 現解碼成 OCR 要的大小（1200px）；舊路徑若還是畫布也照吃
          const cv = (src && src.getContext) ? grOcrScaled(src) : await grDecodeScaled(src, 1200);
          wordsId = await ocrAndSave(worker, cv);
        } catch (e) {}
        triedOcr.current.add(cur.img.url);          // 這一張背景試過了（不論成敗），迴圈不會卡住
        if (wordsId) {
          canvasCache.current.delete(cur.img.url);  // 成功了才真的把照片放掉
          onChange((segRef.current || []).map(s => (s.img && s.img.url === cur.img.url) ? { ...s, img: { ...s.img, wordsId } } : s));
        }
      }
    } finally {
      bgBusy.current = false;
      /* v417：背景那一輪如果有沒辨識成功的，講出來——本來是靜靜跳過，
         老師只會看到「有些照片可以點字、有些不行」卻不知道為什麼。
         照片還留在本機（見上面 triedOcr），所以按 🔍 就能重試，不用重新上傳。 */
      const left = (segRef.current || []).filter(s2 => s2.img && s2.img.url && !s2.img.wordsId
        && canvasCache.current.has(s2.img.url)).length;
      setOcrStatus(left ? `有 ${left} 張還沒辨識出來——按那張照片下面的「🔍 辨識單字」再試一次就好（照片還在，不用重傳）` : '');
    }
  };

  /* ⚠⚠ v417（Alan：「每次上傳完之後 AI 辨識單字沒辦法直接辨識」）——真正的根因就在這裡。
     本來是 `onChange([...新的段落]); queueBgOcr();` 寫在同一行。
     但 segRef.current 是在「重繪時」才被指到新的 segments，而 onChange 只是排一次更新，
     同一個 tick 裡 segRef.current 還是**上傳前的舊陣列** →
     queueBgOcr 的 find 找不到剛加進去的段落 → while 迴圈第一圈就 break → **背景辨識從來沒跑過**。
     老師於是每次都只能按 🔍，而 🔍 以前只會去雲端抓圖（Storage 沒有 CORS）→ 讀不到 →
     叫他重選原始照片，體感就是「要重新上傳一次」。
     改成用 effect：等 React 把 segments 更新完、segRef 也指到新的之後才跑。
     ⚠ 不要改回「onChange 後面直接呼叫」。 */
  useE(() => { queueBgOcr(); }, [segments]);

  /* v387（Alan：「12 頁我就要上傳 12 次題目，想用匯入的方式一次搞定」）
   ── 一次匯入所有段落的題目 ──
   行格式在原本的基礎上，最前面多一欄「段號」：
       段號 [Tab] 題目 [Tab] 正解 [Tab] 其他選項…
   段號寫 0 / final / 綜合 ＝ 放到「整篇綜合題」。
   選擇題／簡答的判斷、第一個選項＝正解、匯入時打散、補滿 4 格——
   全部沿用 grParseImport 的規則（同一套，不另立門戶）。 */
function grParseBulk(text, segCount) {
  const lines = String(text || '').split('\n').map(l => l.replace(/\r/g, '')).filter(l => l.trim());
  const errs = [], bySeg = {}, finalAdds = [];
  let total = 0;
  lines.forEach((line, li) => {
    const cols = line.split('\t').map(c => c.trim());
    const tag = (cols[0] || '').trim();
    const q = cols[1] || '';
    if (!tag) { errs.push(`第 ${li + 1} 行：最前面要先寫段號`); return; }
    if (!q) { errs.push(`第 ${li + 1} 行：沒有題目文字`); return; }
    const isFinal = /^(0|final|綜合|整篇)$/i.test(tag);
    let idx = -1;
    if (!isFinal) {
      const m = tag.match(/\d+/);                       // 「第3段」「P3」「3.」都吃
      if (!m) { errs.push(`第 ${li + 1} 行：看不懂段號「${tag}」`); return; }
      idx = parseInt(m[0], 10) - 1;
      if (idx < 0 || idx >= segCount) { errs.push(`第 ${li + 1} 行：沒有第 ${m[0]} 段（目前只有 ${segCount} 段）`); return; }
    }
    const rest = cols.slice(2).filter(Boolean);
    let item;
    if (rest.length >= 2) {
      const options = rest.slice(0, 4);
      const correctText = options[0];
      for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
      const answer = options.indexOf(correctText);
      while (options.length < 4) options.push('');
      item = { id: grMkId('gq'), kind: 'mc', q, options, answer };
    } else {
      item = { id: grMkId('gq'), kind: 'short', q, keyPoints: rest[0] || '' };
    }
    total++;
    if (isFinal) finalAdds.push(item);
    else (bySeg[idx] = bySeg[idx] || []).push(item);
  });
  return { errs, bySeg, finalAdds, total };
}

// v290: 取一段的「主文」文字——有框選就只拿主文框內的行；沒框就整個裁切帶
  const grSegMainText = async (s) => {
    if ((s.text || '').trim()) return s.text.trim();
    if (!s.img || !s.img.wordsId) return '';
    const d = await window.fetchReadingWords(s.img.wordsId);
    if (!d) return '';
    const zy0 = s.img.y0 || 0, zy1 = s.img.y1 == null ? 1 : s.img.y1;
    const main = (s.img.readRects || []).find(r => r.kind === 'main');
    // v292: 字層級過濾——OCR 的行會跨欄黏到圖說，行過濾擋不乾淨
    return window.grReadTextFrom(d, zy0, zy1, main || null);
  };

  // v290: AI 產生自然朗讀——每段產生一個 MP3（seg.audioUrl），只餵主文
  const genAiAudio = async () => {
    setUpErr('');
    const targets = segments.map((s, i) => ({ s, i })).filter(({ s }) => (s.text || '').trim() || (s.img && s.img.wordsId));
    if (!targets.length) { setUpErr('沒有可朗讀的內容——請先加文字，或幫照片「🔍 辨識單字」。'); return; }
    try {
      const out = [...segments];
      for (let k = 0; k < targets.length; k++) {
        const { s, i } = targets[k];
        setUploading(`AI 產生朗讀 ${k + 1}/${targets.length}…`);
        const text = await grSegMainText(s);
        if (!text.trim()) continue;
        const blob = await window.generateTtsAudio(text);
        const url = await window.uploadReadingAudio(itemId || 'gr', new File([blob], `seg${i + 1}.mp3`, { type: 'audio/mpeg' }));
        out[i] = { ...out[i], audioUrl: url };
      }
      onChange(out);
    } catch (err) {
      const msg = String((err && err.message) || err);
      setUpErr(msg === 'tts-missing'
        ? '🗣 AI 語音還沒開通——需要在你的 Cloudflare Worker 貼一小段程式（步驟我已經給你，照著做一次就永久有效）。'
        : 'AI 朗讀產生失敗：' + msg);
    }
    setUploading('');
  };


  /* ══ v407：AI 依「每一段」自動出題 ═══════════════════════════════════════
     Alan：「分段閱讀我希望我匯入圖片或是文字或是檔案，能夠根據每一段自動生成題目。
             先從 reading comprehension 出題就好。最後統整…配合 reading skill 也很好，
             但不能亂出，要真的符合文章」

     文字從哪裡來：直接用 grSegMainText——貼的文字就用文字，照片就用 OCR 的結果
     （跟「AI 產生朗讀」同一條路，所以照片段落只要背景辨識跑完就有文字，
       不用再多做一次 OCR）。還沒有文字的段落會被跳過，而且會明確報段號。

     「不能亂出」是 data.js 那邊用程式擋的（rcGroundedMcq / rcGroundedSa /
     rcGroundedBlock：AI 引用的線索句必須真的在文章裡）——這裡只負責把
     「擋掉了幾題」誠實回報，不要讓老師以為每次都剛好出滿。 */
  const AI_SKILL_LIST = Object.keys(window.RC_SKILLS || {});
  const aiSegN = (n) => segments.length * (+n || 0);
  /* v453（Alan：「我如果重新標註框，又要重新再跑一次，太麻煩」）：
     onlySeg ＝ 只重出這一段的題目（改了裁切／朗讀區域之後就只補那一段），
     其他段落與整篇綜合題原封不動。 */
  const runAiQuestions = async (onlySeg) => {
    const one = (typeof onlySeg === 'number');
    setAiErr(''); setAiInfo(''); setAiRun(one ? `讀取第 ${onlySeg + 1} 段…` : '讀取每一段的文字…');
    try {
      const list = segRef.current || [];
      const texts = [];
      for (let i = 0; i < list.length; i++) {
        if (one && i !== onlySeg) continue;
        let t = '';
        try { t = await grSegMainText(list[i]); } catch (e) { t = ''; }
        texts.push({ i, text: t });
      }
      const r = await window.aiMakeGuidedQuestions({
        segments: texts, title: itemTitle || '', grade: aiGrade,
        perMcq: aiPerM, perSa: aiPerS,
        finalMcq: one ? 0 : aiFinM, finalSa: one ? 0 : aiFinS,      // v453：只重出一段時不動整篇綜合題
        skills: one ? [] : aiSkills, qSkills: aiQSkills, teacherNote: aiNote,
        onProgress: (d, tot, label) => setAiRun(`出題中 ${d}/${tot}${label ? ' · ' + label : ''}`),
      });

      // 寫回段落（segRef 永遠是最新的——老師在等待時可能又改了東西）
      onChange((segRef.current || []).map((sg, i) => {
        if (one && i !== onlySeg) return sg;                         // v453：只動這一段
        const adds = r.bySeg[i];
        const replace = one ? true : aiReplace;                      // 只重出一段＝就是要換掉那一段的舊題目
        if (!adds) return replace ? { ...sg, questions: [] } : sg;
        return { ...sg, questions: (replace ? [] : (sg.questions || [])).concat(adds) };
      }));
      if (!one && (r.final.length || aiReplace)) onChangeFinal((aiReplace ? [] : (finalQs || [])).concat(r.final));

      /* 閱讀技巧是另一個型別的單元，塞不進分段閱讀 → 交給 EditorModal 掛在 __side，
         存檔時跟這一份分段閱讀一起建立（同一週、同一個分組）。 */
      if (!one && r.blocks.length && onSideItems) {
        const nChips = r.blocks.reduce((n, b) => n + (b.chips || []).length, 0);
        // v437：保留已經做好的背景知識（以前是整個蓋掉，兩個功能會互相洗掉）
        onSideItems((sideItems || []).filter(x => x && x.type === 'lesson').concat([{
          id: 'gr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) + 'rs',
          type: 'reading-skill', group: itemGroup || undefined,
          title: (itemTitle || '分段閱讀') + ' · 閱讀技巧',
          zh: `${r.blocks.length} 種技巧 · ${nChips} 張卡片`,
          rsPassage: r.passage || '', rsBlocks: r.blocks,
        }]));
      }

      const bits = [`出了 ${r.made} 題`];
      if (r.blocks.length) bits.push(`另外做了一份「閱讀技巧」單元（${r.blocks.length} 種，存檔時一起建立）`);
      if (aiSkills.length && !r.blocks.length) bits.push('閱讀技巧這次對不上文章，沒有硬做（寧可不出）');
      if (r.skipped.length) bits.push(`第 ${r.skipped.map(i => i + 1).join('、')} 段字太少或還沒辨識出文字，已跳過`);
      if (r.dropped) bits.push(`另有 ${r.dropped} 題因為「文章裡找不到根據」被程式擋掉`);
      setAiInfo(bits.join('；') + '。題目都在下面，可以直接改。');
      setAiOpen(false);
    } catch (e) {
      setAiErr(String((e && e.message) || e));
    }
    setAiRun('');
  };

  const mkId = grMkId;

  // 照片縮到最長邊 2200px JPEG（v791：放大看要清楚）（同上傳作業的做法），順便量長寬比
  const shrinkPhoto = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const MAX = 2200;
      const k = Math.min(1, MAX / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.width * k));
      cv.height = Math.max(1, Math.round(img.height * k));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      cv.toBlob(b => b ? resolve({ blob: b, ar: cv.height / cv.width, cv }) : reject(new Error('無法處理這張圖片')), 'image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); reject(new Error('圖片讀取失敗')); };
    img.src = URL.createObjectURL(file);
  });

  // v287: 上傳後順手 OCR（點字查義＋朗讀用）——失敗不擋上傳，之後可按「🔍 辨識單字」補
  // v288: 改存 Firestore（Storage 下載沒有 CORS 標頭，學生端 fetch 會被瀏覽器擋）
  const ocrAndSave = async (worker, cv) => {
    try {
      const wl = await grOcrCanvas(worker, cv);
      if (!wl.words.length) return undefined;
      return await window.saveReadingWords(wl);
    } catch (e) { return undefined; }
  };

  const coverRef = React.useRef(null);
  const pickCover = async (e) => {
    const f = Array.from(e.target.files || []).find(x => /^image\//.test(x.type));
    e.target.value = '';
    if (!f) return;
    setUpErr(''); setUploading('上傳封面中…');
    try {
      const { blob } = await shrinkPhoto(f);
      onChangeCover(await window.uploadReadingPhoto(itemId || 'gr', blob));
    } catch (err) { setUpErr('封面上傳失敗：' + ((err && err.message) || err)); }
    setUploading('');
  };

  const pickPhotos = async (e) => {
    const files = Array.from(e.target.files || []).filter(f => /^image\//.test(f.type));
    e.target.value = '';
    if (!files.length) return;
    setUpErr('');
    const added = [];
    try {
      for (let i = 0; i < files.length; i++) {
        setUploading(`上傳中 ${i + 1}/${files.length}…`);
        const { blob, ar } = await shrinkPhoto(files[i]);
        const url = await window.uploadReadingPhoto(itemId || 'gr', blob);
        canvasCache.current.set(url, blob); // v299/v387: 留著給背景 OCR（避開下載 CORS）；存 blob 不存畫布
        added.push({ id: mkId('gs'), text: '', img: { url, ar, y0: 0, y1: 1 }, questions: [] });
      }
    } catch (err) {
      setUpErr('上傳失敗：' + ((err && err.message) || err) + '——請確認你是用老師帳號登入。');
    }
    if (added.length) onChange([...segRef.current, ...added]); // 段落立刻出現；OCR 由下面那個 effect 接手
    setUploading('');
  };

  // v278: 匯入掃描 PDF——pdf.js（用到才從 CDN 載）把每頁畫成 1600px JPEG，
  // 之後跟照片完全同一條路：一頁＝一段，太長再 ✂ 裁切
  const loadPdfJs = () => new Promise((resolve, reject) => {
    if (window.pdfjsLib) return resolve(window.pdfjsLib);
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = () => {
      try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; } catch (e) {}
      resolve(window.pdfjsLib);
    };
    s.onerror = () => reject(new Error('PDF 元件載入失敗，請確認網路'));
    document.head.appendChild(s);
  });

  const pickPdf = async (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file) return;
    setUpErr('');
    const added = [];
    const pageErrs = [];
    try {
      setUploading('讀取 PDF…');
      const pdfjs = await loadPdfJs();
      const buf = await file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buf }).promise;
      const N = pdf.numPages;
      /* v387（Alan：「上傳 PDF 太久了」）——原本是「算圖→上傳→算圖→上傳」整條都是序列的，
         而上傳（含 getDownloadURL 那一趟）才是最花時間的一段，網路等待期間 CPU 完全閒著。
         改成「一次算 3 頁 → 這 3 頁同時上傳 → 再算下 3 頁」。
         為什麼是分批而不是全開：全部一起丟會同時佔住記憶體與頻寬，
         而且錯誤處理很難寫對；分批的順序天然是對的（組內再依頁碼排一次）。
         單一頁失敗不再讓整份匯入前功盡棄——記下來，其他頁照樣建立。 */
      const LIMIT = 3;
      for (let start = 1; start <= N; start += LIMIT) {
        const group = [];
        for (let p = start; p < start + LIMIT && p <= N; p++) {
          setUploading(`轉換第 ${p}/${N} 頁…`);
          const page = await pdf.getPage(p);
          const vp1 = page.getViewport({ scale: 1 });
          // v387: 1600 → 1400。OCR 本來就只吃 1200px，1600 純粹是多算多傳；
          //       1400 仍比 OCR 需要的大，學生放大看也還夠清楚。
          const vp = page.getViewport({ scale: Math.min(3, 1800 / vp1.width) });
          const cv = document.createElement('canvas');
          cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
          await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
          const blob = await new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('頁面轉檔失敗')), 'image/jpeg', 0.85));
          const ar = cv.height / cv.width;
          cv.width = cv.height = 0;                 // 立刻把這張畫布的記憶體還回去
          try { page.cleanup(); } catch (e2) {}     // pdf.js 也會留著解碼後的影像
          group.push({ p, blob, ar });
        }
        const last = Math.min(start + LIMIT - 1, N);
        setUploading(`上傳第 ${start}${last > start ? '–' + last : ''}/${N} 頁…`);
        const done = await Promise.all(group.map(async (g) => {
          try {
            const url = await window.uploadReadingPhoto(itemId || 'gr', g.blob);
            canvasCache.current.set(url, g.blob);   // v387: 存 blob 給背景 OCR
            return { p: g.p, seg: { id: mkId('gs'), text: '', img: { url, ar: g.ar, y0: 0, y1: 1 }, questions: [] } };
          } catch (err) { pageErrs.push(g.p); return null; }
        }));
        done.filter(Boolean).sort((a, b) => a.p - b.p).forEach(r => added.push(r.seg));
      }
      try { pdf.destroy(); } catch (e2) {}
    } catch (err) {
      setUpErr('PDF 匯入失敗：' + ((err && err.message) || err));
    }
    if (pageErrs.length) setUpErr(`第 ${pageErrs.join('、')} 頁上傳失敗（其餘 ${added.length} 頁已建立），可以再匯入一次補這幾頁。`);
    if (added.length) onChange([...segRef.current, ...added]); // 頁面立刻出現；OCR 由下面那個 effect 接手
    setUploading('');
  };

  // v287: 舊照片（還沒有單字資料的）補辨識——同一張照片的所有段落共用同一份
  // v288: Storage 檔案下載沒有 CORS 標頭→雲端照片讀不到像素。先試一次（帶 cache-buster），
  //       失敗就請老師重選「原始照片檔」在本機辨識（只辨識、不重新上傳照片）。
  const finishOcr = async (seg, cv) => {
    let worker = null;
    try {
      worker = await grOcrWorker();
      const wl = await grOcrCanvas(worker, cv);
      if (!wl.words.length) throw new Error('辨識不到英文字（照片太模糊或沒有英文）');
      const wordsId = await window.saveReadingWords(wl);
      onChange(segments.map(s => (s.img && s.img.url === seg.img.url) ? { ...s, img: { ...s.img, wordsId } } : s));
      setReOcrSeg(null);
    } finally {
      if (worker) { try { await worker.terminate(); } catch (e2) {} }
    }
  };

  const ocrExisting = async (seg) => {
    setUpErr('');
    /* v417：先用「上傳當下留在本機的那張照片」。這是最常見的情況
       （剛上傳完就按 🔍），完全不用碰網路，也就沒有 CORS 的問題。 */
    const cached = canvasCache.current.get(seg.img && seg.img.url);
    if (cached) {
      try {
        setUploading('辨識單字中…（第一次會多等幾秒）');
        const cv = (cached && cached.getContext) ? cached : await grDecodeScaled(cached, 1200);
        await finishOcr(seg, cv);
        canvasCache.current.delete(seg.img.url);
        setUploading('');
        return;
      } catch (err) {
        setUpErr('辨識失敗：' + ((err && err.message) || err));
        setUploading('');
        return;
      }
    }
    try {
      setUploading('辨識單字中…（第一次會多等幾秒）');
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('cors')); img.src = seg.img.url + '&r=' + Date.now(); });
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      cv.getContext('2d').drawImage(img, 0, 0);
      await finishOcr(seg, cv);
    } catch (err) {
      if (String(err && err.message) === 'cors') {
        setReOcrSeg(seg);
        setUpErr('瀏覽器擋住了雲端照片的讀取——請按照片下方新出現的「📁 選原始照片來辨識」，選你當初的同一張照片（只用來辨識，不會重新上傳）。');
      } else {
        setUpErr('辨識失敗：' + ((err && err.message) || err));
      }
    }
    setUploading('');
  };

  // v289: 課文音檔——課本配音/老師自錄；學生閱讀頁優先播這個（取代機器人 TTS）
  const pickAudio = async (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { setUpErr('音檔太大（上限 20MB）——請先壓成 MP3'); return; }
    setUpErr('');
    try {
      setUploading('上傳音檔中…');
      const url = await window.uploadReadingAudio(itemId || 'gr', file);
      onChangeAudio(url);
    } catch (err) {
      setUpErr('音檔上傳失敗：' + ((err && err.message) || err));
    }
    setUploading('');
  };

  const pickReOcr = async (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file || !reOcrSeg) return;
    setUpErr('');
    try {
      setUploading('辨識單字中…');
      const { cv } = await shrinkPhoto(file);
      await finishOcr(reOcrSeg, cv);
    } catch (err) {
      setUpErr('辨識失敗：' + ((err && err.message) || err));
    }
    setUploading('');
  };

  // 裁切確認：同一張照片的所有段落照新裁切線重建；原本各段的題目/文字按順序保留
  const applyCrop = (bands) => {
    const url = cropSeg.img.url;
    const isSame = (s) => s.img && s.img.url === url;
    const groupSegs = segments.filter(isSame).sort((a, b) => (a.img.y0 || 0) - (b.img.y0 || 0));
    const gi = segments.findIndex(isSame);
    const rest = segments.filter(s => !isSame(s));
    const insertAt = segments.slice(0, gi).filter(s => !isSame(s)).length;
    const rebuilt = bands.map((b, i) => {
      const prev = groupSegs[i];
      // v306: 裁切重建段落時，保留同一張照片的 OCR 辨識(wordsId/Url)、朗讀區域(readRects)、
      // 以及已產生的每段 AI 音檔(audioUrl)——座標都是整圖比例，重切後仍然有效，不該整批丟掉。
      const img = { url, ar: cropSeg.img.ar, y0: b[0], y1: b[1] };
      if (cropSeg.img.wordsId)  img.wordsId  = cropSeg.img.wordsId;
      if (cropSeg.img.wordsUrl) img.wordsUrl = cropSeg.img.wordsUrl;
      const rects = (prev && prev.img && prev.img.readRects) || cropSeg.img.readRects;
      if (rects) img.readRects = rects;
      const seg = {
        id: (prev && prev.id) || mkId('gs'),
        text: (prev && prev.text) || '',
        img,
        questions: (prev && prev.questions) || [],
      };
      if (prev && prev.audioUrl) seg.audioUrl = prev.audioUrl;
      return seg;
    });
    onChange([...rest.slice(0, insertAt), ...rebuilt, ...rest.slice(insertAt)]);
    setCropSeg(null);
  };
  const upd = (i, patch) => onChange(segments.map((s, si) => si === i ? { ...s, ...patch } : s));
  const delSeg = (i) => onChange(segments.filter((_, si) => si !== i));
  const moveSeg = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= segments.length) return;
    const a = [...segments]; [a[i], a[j]] = [a[j], a[i]];
    onChange(a);
  };
  const addSeg = () => onChange([...segments, { id: mkId('gs'), text: '', questions: [] }]);

  // v387: 一次匯入所有段落的題目
  const bulk = bulkOpen ? grParseBulk(bulkText, segments.length) : { errs: [], bySeg: {}, finalAdds: [], total: 0 };
  const doBulk = () => {
    if (bulk.errs.length || !bulk.total) return;
    onChange(segments.map((s, i) => {
      const adds = bulk.bySeg[i];
      if (!adds) return bulkReplace ? { ...s, questions: [] } : s;
      return { ...s, questions: (bulkReplace ? [] : (s.questions || [])).concat(adds) };
    }));
    if (bulk.finalAdds.length || bulkReplace) {
      onChangeFinal((bulkReplace ? [] : (finalQs || [])).concat(bulk.finalAdds));
    }
    setBulkText(''); setBulkOpen(false); setBulkReplace(false);
  };

  const pasteChunks = pasteText.split(/\n\s*\n+/).map(t => t.trim()).filter(Boolean);
  const doPaste = () => {
    if (!pasteChunks.length) return;
    onChange([...segments, ...pasteChunks.map(t => ({ id: mkId('gs'), text: t, questions: [] }))]);
    setPasteText(''); setPasting(false);
  };

  const inputStyle = {width:'100%',padding:'8px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:3,fontSize:13,boxSizing:'border-box'};

  return (
    <div className="field">
      {/* v286: 綁定單字卡——學生在「開始閱讀」前先練文章單字（Alan 要的流程） */}
      {fcOptions.length > 0 && (
        <div className="field" style={{marginBottom:14}}>
          <label className="field-label">🃏 綁定單字卡 · 讀文章前先練（選填）</label>
          <select
            value={linkedFlashcardId || ''}
            onChange={e => onChangeLinked(e.target.value)}
            style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:3,fontSize:14}}
          >
            <option value="">— 不綁定 (None) —</option>
            {fcOptions.map(fc => (
              <option key={fc.id} value={fc.id}>{fc.title}（{(fc.cards || []).length} 張）</option>
            ))}
          </select>
          <div className="field-help">綁定後，學生的開始頁會多一張金色「先練習本文章單字」卡。</div>
          {/* v364: 必修／選修 */}
          {linkedFlashcardId && (
            <label className="gr-fc-must">
              <input type="checkbox" checked={!!linkedFcRequired}
                onChange={e => onChangeRequired(e.target.checked)}/>
              <span><b>必須先練完才能開始讀</b>——沒把單字卡的「📖 學習」模式跑完，「開始閱讀」會鎖住。不勾＝可以直接跳過去讀。</span>
            </label>
          )}
        </div>
      )}
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8,gap:6,flexWrap:'wrap'}}>
        <label className="field-label" style={{margin:0}}>段落 Segments ({segments.length})</label>
        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
          <button className="btn primary" style={{fontSize:11,padding:'5px 12px'}}
            onClick={() => pdfRef.current && pdfRef.current.click()} disabled={!!uploading}>
            {uploading || '📄 匯入 PDF'}
          </button>
          <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}}
            onClick={() => fileRef.current && fileRef.current.click()} disabled={!!uploading}>
            📷 照片
          </button>
          <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}} onClick={() => setPasting(v => !v)}>
            {pasting ? '✕ 取消' : '⬇ 貼文字'}
          </button>
          {/* v407：AI 依每一段自動出題（Alan 要的「匯入完就自動生題目」） */}
          <button className="btn ghost gr-ai-btn" style={{fontSize:11,padding:'5px 10px'}}
            disabled={!segments.length || !!aiRun}
            onClick={() => { setAiErr(''); setAiOpen(v => !v); }}
            title="每一段各出幾題閱讀理解，最後再出一組整篇綜合題">
            {aiRun || (aiOpen ? '✕ 取消' : '🤖 AI 自動出題')}
          </button>
          <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}} disabled={!segments.length}
            onClick={() => setBulkOpen(v => !v)}
            title="12 頁不用開 12 次——一次把每一頁的題目都貼進來">
            {bulkOpen ? '✕ 取消' : '📋 一次匯入所有題目'}
          </button>
        </div>
      </div>

      {/* v407：AI 自動出題的設定面板 ────────────────────────────────────
          刻意跟「📋 一次匯入所有題目」長得一樣（同一種紙感卡片、同一個位置），
          因為它們做的是同一件事，只是一個用貼的、一個用生的。 */}
      {/* v437（Alan：「分段閱讀也一起加上去」）：讀之前先教背景知識 */}
      {window.ReadingPath && segments.length > 0 && (
        <div className="gr-bk">
          <div className="gr-bk-head">
            <b>🗺 做成闖關路線</b>
            <span className="gr-bk-sub">讀之前先知道 → 分段閱讀 → 閱讀技巧 → 總測驗，一次補齊</span>
            <span style={{ flex: 1 }}/>
            <button type="button" className="btn primary" style={{ fontSize: 11, padding: '5px 12px' }} disabled={!!rpRun || !!aiRun || bknBusy} onClick={runPath}>{rpRun ? '出題中…' : '✨ 一次做好'}</button>
          </div>
          <div className="gr-bk-note">這次練哪種閱讀技巧（最多 2 種；不選＝AI 依文章挑）。你已經出好的題目會留著，不會重出。</div>
          <RpSkillPick value={rpSk} onChange={setRpSk}/>
          {(rpRun || rpMsg) && <div className="gr-bk-note" role="status">{rpRun || rpMsg}</div>}
        </div>
      )}
      <div className="gr-bk">
        <div className="gr-bk-head">
          <b>🧠 讀之前先知道</b>
          <span className="gr-bk-sub">互動式背景知識：先認識人、地、關鍵字，學完才解鎖這篇文章</span>
          <span style={{ flex: 1 }}/>
          {(bgItem || bgSaved) && (
            <button type="button" className="btn ghost" style={{ fontSize: 11, padding: '5px 10px' }}
              onClick={removeBg}>{bgSaved ? '不要鎖了' : '移除'}</button>
          )}
          <button type="button" className="btn primary" style={{ fontSize: 11, padding: '5px 12px' }}
            disabled={bknBusy} onClick={runBg}>
            {bknBusy ? '產生中…' : (bgItem || bgSaved ? '🔄 重新產生' : '✨ 產生背景知識')}
          </button>
        </div>
        {bknErr && <div className="gr-ai-err">{bknErr}</div>}
        {bgSaved && (
          <div className="gr-bk-note">
            已經有一份：<b>{bgSaved.title}</b>（在同一週的單元列表裡，點進去就能改）。
            這篇文章會鎖到學生學完為止；按「🔄 重新產生」會做一份新的來取代。
          </div>
        )}
        {bgItem && (
          <>
            <div className="gr-bk-note">存檔時會一起建立成「{bgItem.title}」；學生學完才會解鎖這篇分段閱讀。</div>
            <BgStepsEditor bg={bgItem} onErr={setBknErr}
              onChange={next => ((next.steps || []).length ? putBg(next) : removeBg())}/>
          </>
        )}
      </div>

      {aiOpen && (
        <div className="gr-ai-panel">
          <div className="gr-ai-note">
            每一段各出幾題<b>閱讀理解</b>，最後再出一組<b>整篇綜合題</b>。
            題目只會問「那一段裡寫的事」——學生還沒讀到後面，問後面就是壞題。<br/>
            AI 出完會由<b>程式再驗一次</b>：它引用的線索句必須真的在文章裡，
            對不上的整題丟掉重出（<b>不會硬湊題數</b>，最後會告訴你擋掉幾題）。
          </div>
          <div className="gr-ai-grid">
            <label>學生程度
              <select value={aiGrade} onChange={e => setAiGrade(e.target.value)}>
                {['g1','g2','g3','g4','g5','g6'].map(g => <option key={g} value={g}>{g.toUpperCase()}</option>)}
              </select>
            </label>
            <label>每段 · 選擇題
              {/* v415（Alan 本來就是人工判斷「視每段的長度以及有沒有重點」出 2~5 題）：
                  「自動」＝照這一段有多少字給題數，短段 1 題、長段最多 4 題。 */}
              <select value={aiPerM} onChange={e => setAiPerM(e.target.value === 'auto' ? 'auto' : +e.target.value)}>
                <option value="auto">自動（依長度 1~4 題）</option>
                {[0,1,2,3].map(n => <option key={n} value={n}>{n} 題</option>)}
              </select>
            </label>
            <label>每段 · 簡答題
              <select value={aiPerS} onChange={e => setAiPerS(+e.target.value)}>
                {[0,1,2].map(n => <option key={n} value={n}>{n} 題</option>)}
              </select>
            </label>
            <label>整篇綜合 · 選擇題
              <select value={aiFinM} onChange={e => setAiFinM(+e.target.value)}>
                {[0,2,3,5].map(n => <option key={n} value={n}>{n} 題</option>)}
              </select>
            </label>
            <label>整篇綜合 · 簡答題
              <select value={aiFinS} onChange={e => setAiFinS(+e.target.value)}>
                {[0,1,2].map(n => <option key={n} value={n}>{n} 題</option>)}
              </select>
            </label>
          </div>
          {/* ══ v415（Alan：「我可以自己勾選我這次要什麼 reading skill 的題目」）══
              ⚠ 跟下面那一區不是同一件事，兩個都要留著：
                這一區＝每段的「題目」要問哪個角度（還是選擇題／簡答題）
                下面那一區＝額外做一個「拖卡片」的閱讀技巧單元
              不勾＝一般閱讀理解（v407 的行為，完全沒變）。 */}
          <div className="gr-ai-skills">
            <div className="gr-ai-skills-head">
              🎯 每一段的題目要考哪些閱讀技巧（不勾＝一般閱讀理解）
            </div>
            <div className="gr-ai-chips">
              {Object.keys(window.RC_QSKILLS || {}).map(k => {
                const sk = (window.RC_QSKILLS || {})[k] || {};
                const on = aiQSkills.indexOf(k) >= 0;
                return (
                  <button key={k} type="button" className={'gr-ai-chip' + (on ? ' on' : '')}
                    onClick={() => setAiQSkills(v => on ? v.filter(x => x !== k) : v.concat(k))}
                    title={sk.en}>
                    {sk.ico} {sk.zh}
                  </button>
                );
              })}
            </div>
            <div className="gr-ai-hint">
              勾了幾種就<b>輪流出</b>（第 1 題因果、第 2 題推論…），題目本身還是選擇題／簡答題。
              「找出文本證據」與「上下文猜字」這兩種程式會<b>再多驗一關</b>
              （正解必須真的是文章裡的句子／問的那個字必須真的出現在文章裡）。
            </div>
          </div>
          {/* 「最後統整…配合 reading skill 也很好，但不能亂出」——所以預設不勾，
              而且對不上文章的那一種會整個不做，不會硬生一份出來。 */}
          <div className="gr-ai-skills">
            <div className="gr-ai-skills-head">
              🔍 讀完整篇之後，順便做一份「拖卡片」的閱讀技巧單元（選填）
            </div>
            <div className="gr-ai-chips">
              {AI_SKILL_LIST.map(k => {
                const sk = (window.RC_SKILLS || {})[k] || {};
                const on = aiSkills.indexOf(k) >= 0;
                return (
                  <button key={k} type="button" className={'gr-ai-chip' + (on ? ' on' : '')}
                    onClick={() => setAiSkills(v => on ? v.filter(x => x !== k) : v.concat(k))}>
                    {sk.ico} {sk.zh}
                  </button>
                );
              })}
            </div>
            <div className="gr-ai-hint">
              勾起來的會合成<b>一個</b>「閱讀技巧」單元，跟這份分段閱讀一起建立（同一週、同一組）。
              卡片一張一張比對過文章，找不到出處的整張丟掉；某一種三輪都對不上就<b>不做那一種</b>。
            </div>
          </div>
          <label className="gr-ai-rep">
            <input type="checkbox" checked={aiReplace} onChange={e => setAiReplace(e.target.checked)}/>
            <span>蓋掉原本的題目（不勾＝加在原本的後面）</span>
          </label>
          <AiNoteBox value={aiNote} onChange={setAiNote}
            examples="多問人物的心情｜每段都要有一題問細節｜不要考年份數字｜簡答題要引用文章的句子"/>
          {aiErr && <div className="gr-ai-err">{aiErr}</div>}
          <div className="gr-ai-foot">
            <span className="gr-ai-sum">
              {segments.length} 段 · 預計 {aiPerM === 'auto'
                ? `${segments.length * 1 + aiSegN(aiPerS) + aiFinM + aiFinS}~${segments.length * 4 + aiSegN(aiPerS) + aiFinM + aiFinS}`
                : segments.length * (aiPerM + aiPerS) + aiFinM + aiFinS} 題
              {aiQSkills.length ? ` · ${aiQSkills.length} 種技巧輪流` : ''}
              {aiSkills.length ? ` ＋ ${aiSkills.length} 種拖卡片技巧` : ''}
            </span>
            <span style={{flex:1}}/>
            <button className="btn ghost" style={{fontSize:12,padding:'5px 12px'}}
              onClick={() => setAiOpen(false)} disabled={!!aiRun}>取消</button>
            <button className="btn primary" style={{fontSize:12,padding:'5px 14px'}}
              onClick={runAiQuestions}
              disabled={!!aiRun || (aiPerM !== 'auto' && !aiPerM && !aiPerS && !aiFinM && !aiFinS && !aiSkills.length)}>
              {aiRun || '🤖 開始出題'}
            </button>
          </div>
        </div>
      )}
      {aiInfo && !aiOpen && (
        <div className="gr-ai-done">
          ✓ {aiInfo}
          <button type="button" onClick={() => setAiInfo('')} aria-label="關閉">✕</button>
        </div>
      )}
      {aiErr && !aiOpen && <div className="gr-ai-err">{aiErr}</div>}
      {/* v387: 一次把 12 頁的題目全部貼進來，不用一段一段開 */}
      {bulkOpen && (
        <div style={{border:'1px solid var(--border)',borderRadius:10,padding:'10px 12px',margin:'0 0 10px',background:'var(--bg-paper,#FBF8F1)'}}>
          <div style={{fontSize:11.5,lineHeight:1.75,color:'var(--ink-2,#5c554a)',marginBottom:7}}>
            一行一題，最前面多寫一個<b>段號</b>（就是下面每段標題的「第 N 段」）：<br/>
            <code>段號 [Tab] 題目 [Tab] 正解 [Tab] 其他選項…</code>（選擇題，第一個＝正解，最多 4 個，匯入時自動打散）<br/>
            <code>段號 [Tab] 題目 [Tab] 答案要點</code>（簡答題——選項欄只有 0–1 個就算簡答）<br/>
            段號寫 <code>0</code> 或 <code>綜合</code> ＝ 放到最後的整篇綜合題。可以直接從 Excel／Google 試算表整段複製貼上。
          </div>
          <textarea rows={7} value={bulkText} onChange={e => setBulkText(e.target.value)}
            placeholder={'1\tWhere did the wolves live?\tOn an island\tIn a city\tIn a cave\n1\tWhy did the pups get on the raft?\tThey were curious / it looked strange\n2\tWhat happened to the deer?\tThere were too many\tThey all died\tThey left\n0\tWhat is the main idea of the whole story?\tnature needs balance / wolves keep the deer in check'}
            style={{width:'100%',fontFamily:'var(--mono,monospace)',fontSize:12,lineHeight:1.6,padding:'8px 10px',
              border:'1px solid var(--border)',background:'#fff',color:'var(--ink)',borderRadius:8,resize:'vertical',boxSizing:'border-box'}}/>
          {bulk.errs.length > 0 && (
            <div style={{fontSize:11.5,color:'#dc2626',whiteSpace:'pre-wrap',marginTop:6}}>
              {bulk.errs.slice(0, 6).join('\n')}{bulk.errs.length > 6 ? `\n…還有 ${bulk.errs.length - 6} 個問題` : ''}
            </div>
          )}
          <div style={{display:'flex',alignItems:'center',gap:10,marginTop:8,flexWrap:'wrap'}}>
            <span style={{fontSize:11.5,color:'var(--ink-3,#6b6455)'}}>
              {bulk.total
                ? Object.keys(bulk.bySeg).sort((a,b)=>a-b).map(i => `第${+i+1}段 ${bulk.bySeg[i].length}題`)
                    .concat(bulk.finalAdds.length ? [`綜合 ${bulk.finalAdds.length}題`] : []).join(' · ')
                : '貼上之後這裡會顯示每一段會拿到幾題'}
            </span>
            <label style={{fontSize:11.5,display:'flex',alignItems:'center',gap:5,cursor:'pointer'}}>
              <input type="checkbox" checked={bulkReplace} onChange={e => setBulkReplace(e.target.checked)}/>
              覆蓋原本的題目（不勾＝加在後面）
            </label>
            <span style={{flex:1}}/>
            <button className="btn ghost" style={{fontSize:12,padding:'5px 12px'}}
              onClick={() => { setBulkText(''); setBulkOpen(false); }}>取消</button>
            <button className="btn primary" style={{fontSize:12,padding:'5px 14px'}}
              onClick={doBulk} disabled={!bulk.total || bulk.errs.length > 0}>
              匯入{bulk.total ? `（共 ${bulk.total} 題）` : ''}
            </button>
          </div>
        </div>
      )}
      {ocrStatus && (
        <div style={{fontSize:11.5,color:'#8a6d1c',background:'#fbf3de',border:'1px solid #ead9ae',borderRadius:8,padding:'5px 11px',margin:'6px 0 0',display:'inline-block'}}>⏳ {ocrStatus}</div>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple style={{display:'none'}} onChange={pickPhotos}/>
      <input ref={pdfRef} type="file" accept="application/pdf,.pdf" style={{display:'none'}} onChange={pickPdf}/>
      <input ref={reOcrRef} type="file" accept="image/*" style={{display:'none'}} onChange={pickReOcr}/>
      <input ref={audioRef} type="file" accept="audio/*,.mp3,.m4a" style={{display:'none'}} onChange={pickAudio}/>
      <input ref={coverRef} type="file" accept="image/*" style={{display:'none'}} onChange={pickCover}/>

      {/* v787: 開始閱讀頁的封面（課本／文章封面照）——學生進來先看到封面，比一排說明字好看 */}
      <div style={{display:'flex',alignItems:'center',gap:8,margin:'0 0 10px',flexWrap:'wrap'}}>
        {cover ? (
          <>
            <img src={cover} alt="封面" style={{height:46,borderRadius:6,border:'1px solid var(--border)'}}/>
            <span style={{fontSize:12,color:'#2e7d32',fontWeight:700}}>🖼 封面 ✓</span>
            <button className="btn ghost" style={{fontSize:11,padding:'3px 8px'}} disabled={!!uploading} onClick={() => coverRef.current && coverRef.current.click()}>換一張</button>
            <button className="btn ghost" style={{fontSize:11,padding:'3px 8px',color:'var(--accent)'}} onClick={() => onChangeCover('')}>✕ 移除</button>
          </>
        ) : (
          <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}} disabled={!!uploading} onClick={() => coverRef.current && coverRef.current.click()}
            title="學生按進分段閱讀時，開始頁會顯示這張封面">🖼 上傳封面照（選填）</button>
        )}
      </div>

      {/* v289: 課文音檔——有音檔時學生閱讀頁播它（課本配音的抑揚頓挫），沒有才用機器語音 */}
      <div style={{display:'flex',alignItems:'center',gap:8,margin:'0 0 10px',flexWrap:'wrap'}}>
        {audioUrl ? (
          <>
            <span style={{fontSize:12,color:'#2e7d32',fontWeight:700}}>🎧 課文音檔 ✓</span>
            <audio controls preload="none" src={audioUrl} style={{height:30,maxWidth:280}}/>
            <button className="btn ghost" style={{fontSize:11,padding:'3px 8px',color:'var(--accent)'}}
              onClick={() => { if (confirm('移除音檔？（學生會改聽機器語音）')) onChangeAudio(''); }}>✕ 移除</button>
          </>
        ) : (
          <>
            <button className="btn primary" style={{fontSize:11,padding:'5px 12px'}} disabled={!!uploading}
              onClick={genAiAudio} title="用 AI 神經語音把每段主文唸成 MP3——產生一次，學生播放不用錢">
              🗣 AI 產生朗讀（自然人聲）
            </button>
            <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}} disabled={!!uploading}
              onClick={() => audioRef.current && audioRef.current.click()}>
              🎧 或上傳音檔
            </button>
            <span style={{fontSize:11,color:'var(--ink-muted)'}}>照片先「🔍 辨識單字」＋框好「🗣 朗讀區域」，AI 就只唸主文、不唸旁邊小字</span>
          </>
        )}
      </div>
      <div className="field-help" style={{marginBottom:10}}>
        掃描 PDF：每一頁自動變一段；照片：一張＝一段。太長的頁面點「✂ 裁切」再切細，每段配 1–2 題，小朋友讀一小段就答題、不放空。
      </div>
      {upErr && <div style={{fontSize:12,color:'#dc2626',marginBottom:8}}>{upErr}</div>}

      {pasting && (
        <div style={{marginBottom:12,padding:'12px 14px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg-paper)'}}>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)',marginBottom:8}}>
            貼上整篇文章——<b>空一行</b>的地方會自動切成新的段落，切好後再幫每段加題目。
          </div>
          <textarea
            value={pasteText}
            onChange={e => setPasteText(e.target.value)}
            rows={8}
            placeholder={"One day, a little fox found a red balloon in the forest…\n\nThe fox carried the balloon to the river. There, he met an old turtle…\n\nSuddenly, the wind blew very hard…"}
            style={{...inputStyle,fontSize:12,fontFamily:'var(--mono)',resize:'vertical',lineHeight:1.6}}
          />
          <div style={{display:'flex',gap:8,marginTop:8,justifyContent:'flex-end'}}>
            <button className="btn ghost" style={{fontSize:12,padding:'6px 14px'}} onClick={() => { setPasting(false); setPasteText(''); }}>取消</button>
            <button className="btn primary" style={{fontSize:12,padding:'6px 16px'}} onClick={doPaste} disabled={!pasteChunks.length}>
              分段匯入{pasteChunks.length ? `（${pasteChunks.length} 段）` : ''}
            </button>
          </div>
        </div>
      )}

      {segments.length === 0 && (
        <div className="fc-card-empty mono" style={{marginBottom:10}}>尚未新增段落 — 點「＋ 新增段落」或「⬇ 貼整篇文章自動分段」</div>
      )}

      {segments.map((seg, si) => (
        <div key={seg.id || si} style={{border:'1px solid var(--border)',borderRadius:8,padding:'12px 14px',marginBottom:14,background:'var(--bg-paper)'}}>
          <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:8}}>
            <b style={{fontSize:13}}>第 {si + 1} 段</b>
            <span style={{fontSize:11,color:'var(--ink-muted)'}}>{(seg.questions || []).length} 題</span>
            <span style={{flex:1}}/>
            {/* v453：改完裁切／朗讀區域，只要重出這一段就好，不用整份重跑 */}
            <button className="btn ghost" style={{fontSize:11,padding:'3px 8px'}} disabled={!!aiRun}
              onClick={() => runAiQuestions(si)} title="只用這一段的文字重新出題（其他段落與綜合題不動）">
              {aiRun ? '…' : '🤖 重出這段'}
            </button>
            <button className="btn ghost" style={{fontSize:11,padding:'3px 8px'}} onClick={() => moveSeg(si, -1)} disabled={si === 0}>▲</button>
            <button className="btn ghost" style={{fontSize:11,padding:'3px 8px'}} onClick={() => moveSeg(si, 1)} disabled={si === segments.length - 1}>▼</button>
            <button className="btn ghost" style={{fontSize:11,padding:'3px 8px',color:'var(--accent)'}}
              onClick={() => { if (confirm('刪除這一段（含底下的題目）？')) delSeg(si); }}>✕</button>
          </div>
          {seg.img && seg.img.url ? (
            <div style={{marginBottom:8}}>
              <GrEdCropThumb img={seg.img}/>
              <div style={{display:'flex',gap:6,marginTop:6,alignItems:'center',flexWrap:'wrap'}}>
                <button className="btn ghost" style={{fontSize:11,padding:'4px 10px'}} onClick={() => setCropSeg(seg)}>
                  ✂ 裁切這張照片
                </button>
                {seg.img.wordsId ? (
                  <>
                    <span style={{fontSize:11,color:'#2e7d32'}}>🔍 點字查義 ✓</span>
                    <button className="btn ghost" style={{fontSize:11,padding:'4px 10px'}} disabled={!!uploading}
                      onClick={() => setRegSeg(seg)}
                      title="框出主文與旁邊小字——AI 朗讀只唸主文；小字變成學生可點的 🔊">
                      🗣 朗讀區域{(seg.img.readRects || []).length ? ` ✓（${(seg.img.readRects || []).length} 框）` : ''}
                    </button>
                  </>
                ) : (
                  <button className="btn ghost" style={{fontSize:11,padding:'4px 10px'}} disabled={!!uploading}
                    onClick={() => ocrExisting(seg)} title="辨識照片裡的英文字，學生就能點單字查意思、聽朗讀">
                    🔍 辨識單字（點字查義）
                  </button>
                )}
                {reOcrSeg && reOcrSeg.img && seg.img.url === reOcrSeg.img.url && !seg.img.wordsId ? (
                  <button className="btn primary" style={{fontSize:11,padding:'4px 10px'}} disabled={!!uploading}
                    onClick={() => reOcrRef.current && reOcrRef.current.click()}>
                    📁 選原始照片來辨識
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
          {seg.audioUrl ? (
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}>
              <span style={{fontSize:11,color:'#2e7d32',fontWeight:700}}>🎧 這段的朗讀 ✓</span>
              <audio controls preload="none" src={seg.audioUrl} style={{height:28,maxWidth:240}}/>
              <button className="btn ghost" style={{fontSize:11,padding:'3px 8px',color:'var(--accent)'}}
                onClick={() => {
                  if (!confirm('移除這段的朗讀音檔？')) return;
                  // v292: 用段落 id 比對＋顯式 delete——舊寫法不生效（Alan 回報「移除不了」）
                  onChange(segments.map(s2 => {
                    if ((s2.id || s2) !== (seg.id || seg)) return s2;
                    const n = { ...s2 };
                    delete n.audioUrl;
                    return n;
                  }));
                }}>✕</button>
            </div>
          ) : null}
          <textarea
            value={seg.text || ''}
            onChange={e => upd(si, { text: e.target.value })}
            rows={seg.img && seg.img.url ? 2 : 5}
            placeholder={seg.img && seg.img.url ? '補充文字（選填，顯示在照片下方）' : '這一段的文章內容…（學生會看到；空行＝換段落顯示）'}
            style={{...inputStyle,fontSize:14,lineHeight:1.7,resize:'vertical',fontFamily:'inherit'}}
          />

          <GrQuestionsEditor
            qs={seg.questions || []}
            onChange={qs2 => upd(si, { questions: qs2 })}
            impOpen={impSeg === si}
            onToggleImp={() => setImpSeg(impSeg === si ? null : si)}
            impText={impText}
            onImpText={setImpText}
            previewLabel={`將加進第 ${si + 1} 段`}
            inputStyle={inputStyle}
          />
        </div>
      ))}

      <button className="btn primary" style={{fontSize:12,padding:'7px 16px'}} onClick={addSeg}>＋ 新增段落</button>

      {/* v281: 全部讀完後的整篇綜合題（Alan 要求） */}
      <div style={{marginTop:18,padding:'12px 14px',border:'1.5px solid var(--border)',borderRadius:8,background:'var(--bg-paper)'}}>
        <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:4}}>
          <b style={{fontSize:13}}>📚 綜合題（全部讀完後）</b>
          <span style={{fontSize:11,color:'var(--ink-muted)'}}>{(finalQs || []).length} 題</span>
        </div>
        <div className="field-help" style={{marginBottom:4}}>
          學生把每一段都讀完、答完後，最後出現的整篇文章綜合題（選填）。答題時可展開整篇文章回頭看。
        </div>
        <GrQuestionsEditor
          qs={finalQs || []}
          onChange={onChangeFinal}
          impOpen={impSeg === 'final'}
          onToggleImp={() => setImpSeg(impSeg === 'final' ? null : 'final')}
          impText={impText}
          onImpText={setImpText}
          previewLabel="將加進綜合題"
          inputStyle={inputStyle}
          aiHint="綜合題的簡答：AI 會拿「整篇文章的文字＋答案要點」批改，給 1–5 星。"
        />
      </div>

      {cropSeg && (
        <GrCropModal
          url={cropSeg.img.url}
          group={segments.filter(s => s.img && s.img.url === cropSeg.img.url)}
          onCancel={() => setCropSeg(null)}
          onConfirm={applyCrop}
        />
      )}

      {regSeg && (
        <GrRegionModal
          seg={regSeg}
          onCancel={() => setRegSeg(null)}
          onConfirm={(rects) => {
            onChange(segments.map(s => s.id === regSeg.id ? { ...s, img: { ...s.img, readRects: rects } } : s));
            setRegSeg(null);
          }}
        />
      )}
    </div>
  );
}

/* ── 朗讀區域框選（v290）——在這段的裁切畫面上拖出方框：
   第一框＝主文（金色，AI/機器朗讀只唸這裡）；其餘＝附註（藍色，學生端變 🔊 可點）。
   座標存整張圖比例（同 words），顯示時換算到裁切帶內。 */
function GrRegionModal({ seg, onCancel, onConfirm }) {
  const img = seg.img;
  const zy0 = img.y0 || 0;
  const zy1 = img.y1 == null ? 1 : img.y1;
  const band = Math.max(0.02, zy1 - zy0);
  const [rects, setRects] = useS(() => (img.readRects || []).map(r => ({ ...r })));
  const [draft, setDraft] = useS(null); // band 內比例 {x0,y0,x1,y1}
  const wrapRef = React.useRef(null);
  const startRef = React.useRef(null);

  const toFrac = (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    const cy = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: Math.min(1, Math.max(0, (cx - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (cy - r.top) / r.height)),
    };
  };
  const down = (e) => {
    if (e.target.closest && e.target.closest('.gr-reg-x')) return;
    e.preventDefault();
    const p = toFrac(e);
    startRef.current = p;
    setDraft({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  };
  useE(() => {
    if (!startRef.current) return;
    const move = (e) => {
      if (!startRef.current) return;
      if (e.touches) e.preventDefault();
      const p = toFrac(e);
      setDraft({ x0: startRef.current.x, y0: startRef.current.y, x1: p.x, y1: p.y });
    };
    const up = () => {
      const s0 = startRef.current;
      startRef.current = null;
      setDraft(d => {
        if (d && s0) {
          const w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
          if (w > 0.04 && h > 0.02) {
            // band 比例 → 整張圖比例
            setRects(rs => [...rs, {
              x: Math.min(d.x0, d.x1), w,
              y: zy0 + Math.min(d.y0, d.y1) * band, h: h * band,
            }]);
          }
        }
        return null;
      });
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', up);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up);
    };
  }, [draft != null]);

  // 存檔時第一框標 main、其餘 side
  const finalize = () => onConfirm(rects.map((r, i) => ({ ...r, kind: i === 0 ? 'main' : 'side' })));

  const bandTop = (y) => ((y - zy0) / band) * 100;

  return ReactDOM.createPortal(
    <div style={{position:'fixed',inset:0,zIndex:300,background:'rgba(24,18,10,.55)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}} onClick={onCancel}>
      <div style={{background:'var(--bg,#fff)',borderRadius:10,maxWidth:620,width:'100%',maxHeight:'92vh',display:'flex',flexDirection:'column',padding:'14px 16px',boxSizing:'border-box'}} onClick={e => e.stopPropagation()}>
        <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:6,flexWrap:'wrap'}}>
          <b style={{fontSize:14}}>🗣 朗讀區域</b>
          <span style={{flex:1}}/>
          <button className="btn ghost" style={{fontSize:11,padding:'4px 10px'}} onClick={() => setRects([])} disabled={!rects.length}>清除全部</button>
        </div>
        <div style={{fontSize:11.5,color:'var(--ink-muted)',marginBottom:6,lineHeight:1.7}}>
          在照片上<b>拖出方框</b>：第一個框＝<b style={{color:'#a07d1c'}}>主文</b>（朗讀只唸這裡）；
          再框的＝<b style={{color:'#3b6ea5'}}>附註</b>（學生點 🔊 可單獨聽）。框錯點 ✕ 重拉。
        </div>
        <div style={{overflow:'auto',flex:1,minHeight:0,border:'1px solid var(--border)',borderRadius:6}}>
          <div ref={wrapRef}
            style={{position:'relative',cursor:'crosshair',touchAction:'none',height:0,overflow:'hidden',paddingBottom:((img.ar || 1.3) * band * 100) + '%'}}
            onMouseDown={down} onTouchStart={down}>
            <img src={img.url} alt="" draggable={false}
              style={{position:'absolute',top:0,left:0,width:'100%',display:'block',userSelect:'none',pointerEvents:'none',transform:`translateY(-${zy0 * 100}%)`}}/>
            {rects.map((r, i) => (
              <div key={i} style={{
                position:'absolute',
                left: (r.x * 100) + '%', top: bandTop(r.y) + '%',
                width: (r.w * 100) + '%', height: ((r.h / band) * 100) + '%',
                border: `2.5px solid ${i === 0 ? '#c9a84c' : '#3b6ea5'}`,
                background: i === 0 ? 'rgba(201,168,76,.12)' : 'rgba(59,110,165,.10)',
                borderRadius: 6, boxSizing: 'border-box',
              }}>
                <span style={{position:'absolute',left:4,top:2,fontSize:10,fontWeight:800,color:i===0?'#a07d1c':'#3b6ea5',background:'rgba(255,255,255,.85)',borderRadius:3,padding:'0 4px',pointerEvents:'none'}}>
                  {i === 0 ? '主文' : `附註 ${i}`}
                </span>
                <button className="gr-reg-x"
                  onClick={(e) => { e.stopPropagation(); setRects(rs => rs.filter((_, j) => j !== i)); }}
                  onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}
                  style={{position:'absolute',right:-10,top:-10,width:22,height:22,borderRadius:'50%',border:'none',background:i===0?'#c9a84c':'#3b6ea5',color:'#fff',fontSize:11,cursor:'pointer',lineHeight:'22px',padding:0}}>✕</button>
              </div>
            ))}
            {draft && (
              <div style={{
                position:'absolute',
                left: (Math.min(draft.x0, draft.x1) * 100) + '%', top: (Math.min(draft.y0, draft.y1) * 100) + '%',
                width: (Math.abs(draft.x1 - draft.x0) * 100) + '%', height: (Math.abs(draft.y1 - draft.y0) * 100) + '%',
                border: '2px dashed #B85A45', borderRadius: 6, boxSizing: 'border-box', pointerEvents: 'none',
              }}/>
            )}
          </div>
        </div>
        <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:10}}>
          <button className="btn ghost" onClick={onCancel}>取消</button>
          <button className="btn primary" onClick={finalize}>✅ 完成（{rects.length} 框）</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ── 編輯器：段落照片縮圖（固定寬，px 計算高度）── */
function GrEdCropThumb({ img }) {
  const y0 = img.y0 || 0;
  const y1 = img.y1 == null ? 1 : img.y1;
  const W = 300;
  const h = Math.max(8, W * (img.ar || 1.3) * Math.max(0.02, y1 - y0));
  return (
    <div style={{width:W,maxWidth:'100%',height:h,position:'relative',overflow:'hidden',borderRadius:6,border:'1px solid var(--border)',background:'#f5f1e8'}}>
      <img src={img.url} alt="" style={{position:'absolute',top:0,left:0,width:'100%',transform:`translateY(-${y0 * 100}%)`,display:'block'}}/>
    </div>
  );
}

/* ── 照片裁切視窗（v277）──
   點照片＝加線、拖線＝微調、✕＝刪線；🪄 自動偵測＝掃描橫列亮度，
   段落間的空白（比行距明顯大的白帶）自動畫線。只存比例，不產生新圖。 */
function GrCropModal({ url, group, onCancel, onConfirm }) {
  const sorted = [...group].sort((a, b) => (a.img.y0 || 0) - (b.img.y0 || 0));
  const init = sorted.slice(0, -1).map(s => (s.img.y1 == null ? 1 : s.img.y1)).filter(y => y > 0 && y < 1);
  const [lines, setLines] = useS(init);
  const [busy, setBusy] = useS(false);
  const [err, setErr] = useS('');
  const wrapRef = React.useRef(null);
  const dragRef = React.useRef(null);

  const yFromClient = (clientY) => {
    const r = wrapRef.current.getBoundingClientRect();
    return Math.min(0.98, Math.max(0.02, (clientY - r.top) / r.height));
  };
  const addLineAt = (e) => setLines(ls => [...ls, yFromClient(e.clientY)].sort((a, b) => a - b));
  const startDrag = (i) => (e) => { e.preventDefault(); e.stopPropagation(); dragRef.current = i; };

  useE(() => {
    const move = (e) => {
      if (dragRef.current == null || !wrapRef.current) return;
      if (e.touches) e.preventDefault();
      const cy = e.touches ? e.touches[0].clientY : e.clientY;
      const i = dragRef.current;
      const y = yFromClient(cy);
      setLines(ls => ls.map((v, j) => j === i ? y : v));
    };
    const up = () => { if (dragRef.current != null) { dragRef.current = null; setLines(ls => [...ls].sort((a, b) => a - b)); } };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', up);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up);
    };
  }, []);

  const autoDetect = () => {
    setBusy(true); setErr('');
    const img = new Image();
    img.crossOrigin = 'anonymous'; // Firebase Storage 下載 URL 有 CORS *，canvas 讀得到
    img.onload = () => {
      try {
        const W = 400;
        const H = Math.max(1, Math.round(W * (img.naturalHeight / img.naturalWidth)));
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const cx = cv.getContext('2d');
        cx.drawImage(img, 0, 0, W, H);
        const d = cx.getImageData(0, 0, W, H).data;
        const isText = new Array(H);
        for (let y = 0; y < H; y++) {
          let c = 0;
          for (let x = 0; x < W; x += 2) {
            const i = (y * W + x) * 4;
            if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] < 140) c++;
          }
          isText[y] = (c / (W / 2)) > 0.02;
        }
        // 連續「非文字列」＝空白帶；行距的白帶小、段落間的白帶大 → 取明顯大於中位數的
        const gaps = [];
        let s = null;
        for (let y = 0; y <= H; y++) {
          const t = y < H ? isText[y] : true;
          if (!t && s == null) s = y;
          if (t && s != null) { gaps.push({ start: s, len: y - s }); s = null; }
        }
        const interior = gaps.filter(g => g.start > 0 && g.start + g.len < H);
        if (!interior.length) { setErr('偵測不到段落空隙——請直接點照片手動加線。'); setBusy(false); return; }
        const lens = interior.map(g => g.len).sort((a, b) => a - b);
        const med = lens[Math.floor(lens.length / 2)];
        let cuts = interior
          .filter(g => g.len >= Math.max(med * 1.7, H * 0.012))
          .map(g => (g.start + g.len / 2) / H)
          .filter(y => y > 0.03 && y < 0.97);
        cuts = cuts.filter((c, i) => i === 0 || c - cuts[i - 1] > 0.04).slice(0, 12);
        if (!cuts.length) { setErr('空隙都差不多大，自動分不出段落——請直接點照片手動加線。'); setBusy(false); return; }
        setLines(cuts);
      } catch (e2) {
        setErr('這張照片無法自動偵測——請直接點照片手動加線。');
      }
      setBusy(false);
    };
    img.onerror = () => { setErr('照片載入失敗——請直接點照片手動加線。'); setBusy(false); };
    img.src = url;
  };

  const bands = (() => {
    const ys = [0, ...lines, 1];
    const out = [];
    for (let i = 0; i + 1 < ys.length; i++) if (ys[i + 1] - ys[i] > 0.02) out.push([ys[i], ys[i + 1]]);
    return out;
  })();

  // v290: portal 到 body——.modal 的 transform 會把 fixed 困在彈窗裡（containing block）
  return ReactDOM.createPortal(
    <div style={{position:'fixed',inset:0,zIndex:300,background:'rgba(24,18,10,.55)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}} onClick={onCancel}>
      <div style={{background:'var(--bg,#fff)',borderRadius:10,maxWidth:560,width:'100%',maxHeight:'92vh',display:'flex',flexDirection:'column',padding:'14px 16px',boxSizing:'border-box'}} onClick={e => e.stopPropagation()}>
        <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:6,flexWrap:'wrap'}}>
          <b style={{fontSize:14}}>✂ 裁切照片</b>
          <span style={{flex:1}}/>
          <button className="btn ghost" style={{fontSize:11,padding:'4px 10px'}} onClick={autoDetect} disabled={busy}>
            {busy ? '偵測中…' : '🪄 自動偵測段落'}
          </button>
          <button className="btn ghost" style={{fontSize:11,padding:'4px 10px'}} onClick={() => setLines([])} disabled={!lines.length}>清除線</button>
        </div>
        <div style={{fontSize:11.5,color:'var(--ink-muted)',marginBottom:6}}>
          點照片＝加一條裁切線；拖線＝微調；點線上的 ✕＝刪除。兩條線之間＝一段。
        </div>
        {err && <div style={{fontSize:12,color:'#dc2626',marginBottom:6}}>{err}</div>}
        <div style={{overflow:'auto',flex:1,minHeight:0,border:'1px solid var(--border)',borderRadius:6}}>
          <div ref={wrapRef} style={{position:'relative',cursor:'crosshair',touchAction:'pan-y'}} onClick={addLineAt}>
            <img src={url} alt="" style={{width:'100%',display:'block',userSelect:'none',pointerEvents:'none'}}/>
            {lines.map((y, i) => (
              <div key={i}
                style={{position:'absolute',left:0,right:0,top:`${y * 100}%`,borderTop:'2px dashed #B85A45',cursor:'ns-resize',touchAction:'none',height:14,marginTop:-7,paddingTop:7,boxSizing:'border-box'}}
                onMouseDown={startDrag(i)} onTouchStart={startDrag(i)} onClick={e => e.stopPropagation()}>
                <span style={{position:'absolute',left:6,top:-9,background:'#B85A45',color:'#fff',fontSize:10,borderRadius:3,padding:'0 5px',pointerEvents:'none'}}>✂ {i + 1}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); setLines(ls => ls.filter((_, j) => j !== i)); }}
                  onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}
                  style={{position:'absolute',right:6,top:-11,background:'#B85A45',color:'#fff',border:'none',borderRadius:'50%',width:22,height:22,fontSize:11,cursor:'pointer',lineHeight:'22px',padding:0}}>✕</button>
              </div>
            ))}
          </div>
        </div>
        <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:10}}>
          <button className="btn ghost" onClick={onCancel}>取消</button>
          <button className="btn primary" onClick={() => onConfirm(bands)}>✅ 完成裁切（{bands.length} 段）</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ── SyllableDivEditor ── */
/* v365: 配對連線編輯器——一行一組「單字 [Tab] 解釋」，跟聽寫一樣可以從 Excel 直接貼 */
/* v635：刻度排序的編輯器——一列一個詞，可以直接貼整張表（Tab 或空白隔開都行）：
     Always	總是	100%
     Often 經常 60–80%
   最後面的「數字%」或「數字–數字%」會被當成正確範圍。 */
function slParseLine(line, i) {
  const m = line.match(/(\d+(?:\.\d+)?)\s*(?:[-–—~～到至]\s*(\d+(?:\.\d+)?))?\s*%?\s*$/);
  if (!m) return null;
  const lo = Math.min(100, +m[1]);
  const hi = m[2] != null ? Math.min(100, +m[2]) : lo;
  const rem = line.slice(0, m.index).trim();
  const w = rem.match(/^([\x20-\x7E]+?)\s*([^\x00-\x7E][\s\S]*)?$/);
  const word = ((w && w[1]) || rem).trim();
  if (!word) return null;
  return { id: 'sl' + Date.now() + i, word, zh: ((w && w[2]) || '').trim(), lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
}
function ScaleLineEditor({ words, onChange }) {
  const [importing, setImporting] = useS(false);
  const [text, setText] = useS('');
  const [err, setErr] = useS('');
  const add = () => onChange([...words, { id: 'sl' + Date.now(), word: '', zh: '', lo: 0, hi: 0 }]);
  const del = (id) => onChange(words.filter(w => w.id !== id));
  const upd = (id, f, v) => onChange(words.map(w => w.id === id ? { ...w, [f]: v } : w));
  const doImport = () => {
    const parsed = text.split('\n').map(l => l.trim()).filter(Boolean).map(slParseLine).filter(Boolean);
    if (!parsed.length) { setErr('沒有解析到資料——一行一個詞，最後要有百分比（例：Often 經常 60–80%）'); return; }
    onChange([...words, ...parsed]);
    setText(''); setImporting(false); setErr('');
  };
  return (
    <div className="field">
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
        <label className="field-label" style={{margin:0}}>要放在刻度上的詞（{words.length}）</label>
        <div style={{display:'flex',gap:6}}>
          <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}} onClick={() => { setImporting(v => !v); setErr(''); }}>
            {importing ? '✕ 取消' : '⬇ 貼上整張表'}
          </button>
          <button className="btn primary" style={{fontSize:11,padding:'5px 12px'}} onClick={add}>+ Add</button>
        </div>
      </div>
      {importing && (
        <div style={{marginBottom:12,padding:'12px 14px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg-paper,#f9f7f2)'}}>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)',marginBottom:8}}>
            一行一個詞：<code>英文 [Tab或空白] 中文 [Tab或空白] 百分比</code>，百分比可以是 <code>100%</code> 或範圍 <code>60–80%</code>
          </div>
          <textarea value={text} onChange={e => { setText(e.target.value); setErr(''); }} rows={9}
            placeholder={'Always\t總是\t100%\nUsually\t通常\t80–90%\nOften\t經常\t60–80%\nNever\t從不\t0%'}
            style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:12,fontFamily:'var(--mono)',resize:'vertical',boxSizing:'border-box',lineHeight:1.6}}/>
          {err && <div style={{color:'#dc2626',fontSize:12,marginTop:4}}>{err}</div>}
          <button className="btn primary" style={{marginTop:8,fontSize:12}} onClick={doImport}>加入清單</button>
        </div>
      )}
      {words.length === 0 ? (
        <div className="field-help">還沒有詞——按「⬇ 貼上整張表」把頻率副詞整張貼進來，或「+ Add」一個一個打。至少要 2 個。</div>
      ) : (
        <div className="dme-list">
          {words.map((w, i) => (
            <div key={w.id} className="dme-row">
              <span className="dme-n">{i + 1}</span>
              <input className="dme-in dme-word" value={w.word} placeholder="英文 word" onChange={e => upd(w.id, 'word', e.target.value)}/>
              <input className="dme-in" style={{maxWidth:90}} value={w.zh || ''} placeholder="中文" onChange={e => upd(w.id, 'zh', e.target.value)}/>
              <input className="dme-in" style={{maxWidth:56}} type="number" min="0" max="100" value={w.lo} onChange={e => upd(w.id, 'lo', e.target.value === '' ? '' : +e.target.value)}/>
              <span className="dme-link">~</span>
              <input className="dme-in" style={{maxWidth:56}} type="number" min="0" max="100" value={w.hi} onChange={e => upd(w.id, 'hi', e.target.value === '' ? '' : +e.target.value)}/>
              <span className="dme-link">%</span>
              <div className="dme-tools"><button className="dme-del" onClick={() => del(w.id)} title="刪除">✕</button></div>
            </div>
          ))}
        </div>
      )}
      <div className="field-help">範圍填「最低 ~ 最高」，單一數字兩格填一樣的（例：Always 100 ~ 100）。學生放在範圍前後 10% 以內都算對；卡片順序會自動打亂。</div>
    </div>
  );
}

function DefMatchEditor({ pairs, onChangePairs }) {
  const [importing, setImporting] = useS(false);
  const [importText, setImportText] = useS('');
  const [importErr, setImportErr] = useS('');

  const add = () => onChangePairs([...pairs, { id: 'dm' + Date.now(), word: '', def: '' }]);
  const del = (id) => onChangePairs(pairs.filter(p => p.id !== id));
  const upd = (id, field, val) => onChangePairs(pairs.map(p => p.id === id ? { ...p, [field]: val } : p));
  const move = (id, dir) => {
    const i = pairs.findIndex(p => p.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= pairs.length) return;
    const arr = pairs.slice(); [arr[i], arr[j]] = [arr[j], arr[i]];
    onChangePairs(arr);
  };

  const doImport = () => {
    const parsed = [];
    importText.split('\n').map(l => l.trim()).filter(Boolean).forEach((line, i) => {
      // 支援 Tab、逗號、破折號、冒號分隔（Excel 貼上多半是 Tab）
      const m = line.split('\t');
      let word = '', def = '';
      if (m.length >= 2) { word = m[0].trim(); def = m.slice(1).join(' ').trim(); }
      else {
        const m2 = line.match(/^(.+?)\s*[:：\-–—]\s*(.+)$/);
        if (m2) { word = m2[1].trim(); def = m2[2].trim(); }
      }
      if (word && def) parsed.push({ id: 'dm' + Date.now() + i, word, def });
    });
    if (!parsed.length) { setImportErr('沒有解析到資料——一行一組，中間用 Tab（或冒號、破折號）隔開'); return; }
    onChangePairs([...pairs, ...parsed]);
    setImportText(''); setImporting(false); setImportErr('');
  };

  const bad = pairs.filter(p => !p.word || !p.def).length;

  return (
    <div className="field">
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
        <label className="field-label" style={{margin:0}}>配對組數（{pairs.length}）</label>
        <div style={{display:'flex',gap:6}}>
          <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}}
            onClick={() => { setImporting(v => !v); setImportErr(''); }}>
            {importing ? '✕ 取消' : '⬇ 貼上匯入'}
          </button>
          <button className="btn primary" style={{fontSize:11,padding:'5px 12px'}} onClick={add}>+ Add</button>
        </div>
      </div>

      {importing && (
        <div style={{marginBottom:12,padding:'12px 14px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg-paper,#f9f7f2)'}}>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)',marginBottom:8}}>
            從 Excel / Google Sheets 複製貼上：<br/>
            <code style={{background:'rgba(0,0,0,0.06)',padding:'1px 5px',borderRadius:2}}>單字 [Tab] 解釋</code>
            <span style={{display:'block',marginTop:4,color:'var(--ink-faint)'}}>
              也可以打 <code>producer: an organism that makes its own food</code>（冒號或破折號隔開）
            </span>
          </div>
          <textarea
            value={importText}
            onChange={e => { setImportText(e.target.value); setImportErr(''); }}
            rows={6}
            placeholder={'producer\tan organism that makes its own food\nconsumer\tan animal that eats other living things\npredator\tan animal that hunts other animals\nprey\tan animal that is hunted for food'}
            style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',background:'var(--bg)',
              color:'var(--ink)',borderRadius:2,fontSize:12,fontFamily:'var(--mono)',resize:'vertical',
              boxSizing:'border-box',lineHeight:1.6}}
          />
          {importErr && <div style={{color:'#dc2626',fontSize:12,marginTop:4}}>{importErr}</div>}
          <button className="btn primary" style={{marginTop:8,fontSize:12}} onClick={doImport}>加入清單</button>
        </div>
      )}

      {pairs.length === 0 ? (
        <div className="field-help">還沒有配對——按「+ Add」一組一組打，或用「⬇ 貼上匯入」整批貼進來。至少要 2 組。</div>
      ) : (
        <div className="dme-list">
          {pairs.map((p, i) => (
            <div key={p.id} className="dme-row">
              <span className="dme-n">{i + 1}</span>
              <input className="dme-in dme-word" value={p.word} placeholder="單字 word"
                onChange={e => upd(p.id, 'word', e.target.value)}/>
              <span className="dme-link">🔗</span>
              <input className="dme-in dme-def" value={p.def} placeholder="解釋 definition"
                onChange={e => upd(p.id, 'def', e.target.value)}/>
              <div className="dme-tools">
                <button onClick={() => move(p.id, -1)} disabled={i === 0} title="上移">▲</button>
                <button onClick={() => move(p.id, 1)} disabled={i === pairs.length - 1} title="下移">▼</button>
                <button className="dme-del" onClick={() => del(p.id)} title="刪除">✕</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {bad > 0 && <div className="field-help" style={{color:'#b23c27'}}>⚠️ 有 {bad} 組還沒填完，沒填完的不會出現在題目裡。</div>}
      <div className="field-help">學生看到的右邊解釋會自動打亂順序，不用自己排。</div>
    </div>
  );
}

function SyllableDivEditor({ words, onChangeWords }) {
  const [importing, setImporting] = useS(false);
  const [importText, setImportText] = useS('');
  const [importErr, setImportErr] = useS('');

  const addWord  = () => onChangeWords([...words, { id: Date.now().toString(), word: '', answer: '' }]);
  const delWord  = (id) => onChangeWords(words.filter(w => w.id !== id));
  const updWord  = (id, field, val) => onChangeWords(words.map(w => w.id === id ? {...w, [field]: val} : w));

  const doImport = () => {
    const lines = importText.split('\n').map(l => l.trim()).filter(Boolean);
    const parsed = [];
    lines.forEach((line, i) => {
      const parts = line.split('\t');
      const word   = parts[0]?.trim() || '';
      const answer = parts[1]?.trim() || '';
      if (!word) return;
      parsed.push({ id: Date.now().toString() + i, word, answer });
    });
    if (!parsed.length) { setImportErr('沒有可匯入的資料，請確認格式'); return; }
    onChangeWords([...words, ...parsed]);
    setImportText(''); setImporting(false); setImportErr('');
  };

  return (
    <div>
      <div className="field">
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
          <label className="field-label" style={{margin:0}}>單字 Words ({words.length})</label>
          <div style={{display:'flex',gap:6}}>
            <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}}
              onClick={() => { setImporting(v=>!v); setImportErr(''); }}>
              {importing ? '✕ 取消' : '⬇ Import'}
            </button>
            <button className="btn primary" style={{fontSize:11,padding:'5px 12px'}} onClick={addWord}>+ Add</button>
          </div>
        </div>

        {importing && (
          <div style={{marginBottom:12,padding:'12px 14px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg-paper,#f9f7f2)'}}>
            <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)',marginBottom:8}}>
              從 Excel / Google Sheets 複製貼上：<br/>
              <code style={{background:'rgba(0,0,0,0.06)',padding:'1px 5px',borderRadius:2}}>
                單字 [Tab] 切法（例 sur/prise）
              </code>
              <span style={{display:'block',marginTop:4,color:'var(--ink-faint)'}}>
                · 切法欄可以先留空，之後在表格裡補上<br/>
                · 用 / 標示切割點：con/tract、mon/ster
              </span>
            </div>
            <textarea
              value={importText}
              onChange={e => { setImportText(e.target.value); setImportErr(''); }}
              placeholder={'surprise\tsur/prise\nmonster\tmon/ster\nhundred\thun/dred\ncontract\tcon/tract'}
              rows={6}
              style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',
                background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:12,
                fontFamily:'var(--mono)',resize:'vertical',boxSizing:'border-box',lineHeight:1.6}}
            />
            {importErr && <div style={{color:'#dc2626',fontSize:12,marginTop:4}}>{importErr}</div>}
            <div style={{display:'flex',gap:8,marginTop:8,justifyContent:'flex-end'}}>
              <button className="btn ghost" style={{fontSize:12,padding:'6px 14px'}}
                onClick={() => { setImporting(false); setImportText(''); setImportErr(''); }}>取消</button>
              <button className="btn primary" style={{fontSize:12,padding:'6px 16px'}}
                onClick={doImport} disabled={!importText.trim()}>
                匯入 {importText.trim() ? `(${importText.split('\n').filter(l=>l.trim()).length} 個)` : ''}
              </button>
            </div>
          </div>
        )}

        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr auto',gap:'6px 8px',alignItems:'center',marginBottom:8}}>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)',paddingLeft:2}}>Word（單字）</div>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)',paddingLeft:2}}>Answer（切法 · 用 / 分隔）</div>
          <div/>
          {words.map(w => (
            <React.Fragment key={w.id}>
              <input
                value={w.word}
                onChange={e => updWord(w.id, 'word', e.target.value)}
                placeholder="surprise"
                style={{padding:'7px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:14}}
              />
              <input
                value={w.answer}
                onChange={e => updWord(w.id, 'answer', e.target.value)}
                placeholder="sur/prise"
                style={{padding:'7px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:14,fontFamily:'var(--mono)'}}
              />
              <button
                onClick={() => delWord(w.id)}
                style={{padding:'7px 10px',border:'1px solid var(--border)',borderRadius:2,background:'none',cursor:'pointer',color:'var(--ink-3)',fontSize:13}}
              >✕</button>
            </React.Fragment>
          ))}
        </div>
        {words.length === 0 && (
          <div style={{padding:'12px',textAlign:'center',color:'var(--ink-faint)',fontStyle:'italic',fontSize:13}}>
            尚未新增單字 — 點選右上方 Add 或 Import
          </div>
        )}
        <div className="field-help">
          Answer 欄位用 / 標示切割點，例如：<code>sur/prise</code>、<code>mon/ster</code>、<code>hun/dred</code>。可有多個切割點：<code>ath/let/ic</code>。
        </div>
      </div>
    </div>
  );
}

/* ── WordSortEditor ── */
function WordSortEditor({ categories, words, suffixMode, onChangeCategories, onChangeWords, onChangeSuffixMode }) {
  const [catInput, setCatInput] = useS(categories.join(', '));
  const [importing, setImporting] = useS(false);
  const [importText, setImportText] = useS('');
  const [importErr, setImportErr]   = useS('');

  // Sync catInput → categories on blur
  const commitCats = () => {
    const cats = catInput.split(/[,\n]+/).map(c => c.trim()).filter(Boolean);
    onChangeCategories(cats);
  };

  const addWord  = () => onChangeWords([...words, { id: Date.now().toString(), word: '', category: categories[0] || '' }]);
  const delWord  = (id) => onChangeWords(words.filter(w => w.id !== id));
  const updWord  = (id, field, val) => onChangeWords(words.map(w => w.id === id ? {...w, [field]: val} : w));

  const doImport = () => {
    const lines = importText.split('\n').map(l => l.trim()).filter(Boolean);
    const parsed = [];
    lines.forEach((line, i) => {
      const parts = line.split('\t');
      const word     = parts[0]?.trim() || '';
      const category = parts[1]?.trim() || '';
      if (!word) return;
      parsed.push({ id: Date.now().toString() + i, word, category });
    });
    if (!parsed.length) { setImportErr('請確認格式'); return; }
    onChangeWords([...words, ...parsed]);
    setImportText(''); setImporting(false); setImportErr('');
  };

  return (
    <div>
      {/* Categories */}
      <div className="field">
        <label className="field-label">分類欄位 Categories</label>
        <input
          value={catInput}
          onChange={e => setCatInput(e.target.value)}
          onBlur={commitCats}
          placeholder="-le, -ture, -ive, -ize"
          style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:14}}
        />
        <div className="field-help">
          用逗號分隔每個分類名稱，例如：<code>-le, -ture, -ive, -ize</code> 或 <code>VV, VCV, VCCV</code>
        </div>
      </div>

      {/* Suffix Mode Toggle */}
      <div className="field">
        <label style={{display:'flex',alignItems:'center',gap:10,cursor:'pointer',userSelect:'none'}}>
          <input
            type="checkbox"
            checked={suffixMode}
            onChange={e => onChangeSuffixMode(e.target.checked)}
            style={{width:16,height:16,accentColor:'var(--accent)',cursor:'pointer'}}
          />
          <span style={{fontSize:14,fontWeight:600}}>字尾組合模式 Suffix Mode</span>
        </label>
        {suffixMode ? (
          <div className="field-help" style={{marginTop:6}}>
            ✅ 已開啟：單字填入<strong>字根</strong>（不含底線），例如 <code>final</code>、<code>cap</code>。<br/>
            分類名稱設定字尾，例如 <code>-le, -ture</code>。<br/>
            學生看到 <code>final_</code>，放進 <code>-le</code> 欄後自動顯示 <code>finale</code>。
          </div>
        ) : (
          <div className="field-help" style={{marginTop:6}}>
            關閉：單字原樣顯示（一般分類模式）。開啟後可做字尾拼接練習。
          </div>
        )}
      </div>

      {/* Words */}
      <div className="field">
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
          <label className="field-label" style={{margin:0}}>單字 Words ({words.length})</label>
          <div style={{display:'flex',gap:6}}>
            <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}}
              onClick={() => { setImporting(v=>!v); setImportErr(''); }}>
              {importing ? '✕ 取消' : '⬇ Import'}
            </button>
            <button className="btn primary" style={{fontSize:11,padding:'5px 12px'}} onClick={addWord}>+ Add</button>
          </div>
        </div>

        {importing && (
          <div style={{marginBottom:12,padding:'12px 14px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg-paper,#f9f7f2)'}}>
            <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)',marginBottom:8}}>
              從 Excel / Google Sheets 複製貼上：<br/>
              <code style={{background:'rgba(0,0,0,0.06)',padding:'1px 5px',borderRadius:2}}>
                {suffixMode ? '字根 [Tab] 分類名稱' : '單字 [Tab] 分類名稱'}
              </code>
              <span style={{display:'block',marginTop:4,color:'var(--ink-faint)'}}>
                分類名稱要和上方的欄位名稱完全一致，例如：<code>{suffixMode ? 'final [Tab] -le' : 'candle [Tab] -le'}</code>
              </span>
            </div>
            <textarea
              value={importText}
              onChange={e => { setImportText(e.target.value); setImportErr(''); }}
              placeholder={suffixMode ? 'final\t-le\ncap\t-ture\nposit\t-ive\nvisual\t-ize' : 'candle\t-le\ncreature\t-ture\nactive\t-ive\nfinalize\t-ize'}
              rows={6}
              style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',
                background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:12,
                fontFamily:'var(--mono)',resize:'vertical',boxSizing:'border-box',lineHeight:1.6}}
            />
            {importErr && <div style={{color:'#dc2626',fontSize:12,marginTop:4}}>{importErr}</div>}
            <div style={{display:'flex',gap:8,marginTop:8,justifyContent:'flex-end'}}>
              <button className="btn ghost" style={{fontSize:12,padding:'6px 14px'}}
                onClick={() => { setImporting(false); setImportText(''); setImportErr(''); }}>取消</button>
              <button className="btn primary" style={{fontSize:12,padding:'6px 16px'}}
                onClick={doImport} disabled={!importText.trim()}>
                匯入 {importText.trim() ? `(${importText.split('\n').filter(l=>l.trim()).length} 個)` : ''}
              </button>
            </div>
          </div>
        )}

        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr auto',gap:'6px 8px',alignItems:'center',marginBottom:8}}>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)',paddingLeft:2}}>{suffixMode ? '字根 Stem（不含底線）' : 'Word（單字）'}</div>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)',paddingLeft:2}}>Category（分類）</div>
          <div/>
          {words.map(w => (
            <React.Fragment key={w.id}>
              <input
                value={w.word}
                onChange={e => updWord(w.id, 'word', e.target.value)}
                placeholder={suffixMode ? "final（字根，不含底線）" : "candle"}
                style={{padding:'7px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:14}}
              />
              {categories.length > 0 ? (
                <select
                  value={w.category}
                  onChange={e => updWord(w.id, 'category', e.target.value)}
                  style={{padding:'7px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:14}}
                >
                  <option value="">— 選分類 —</option>
                  {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              ) : (
                <input
                  value={w.category}
                  onChange={e => updWord(w.id, 'category', e.target.value)}
                  placeholder="先輸入上方分類欄位"
                  style={{padding:'7px 10px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:14}}
                />
              )}
              <button
                onClick={() => delWord(w.id)}
                style={{padding:'7px 10px',border:'1px solid var(--border)',borderRadius:2,background:'none',cursor:'pointer',color:'var(--ink-3)',fontSize:13}}
              >✕</button>
            </React.Fragment>
          ))}
        </div>
        {words.length === 0 && (
          <div style={{padding:'12px',textAlign:'center',color:'var(--ink-faint)',fontStyle:'italic',fontSize:13}}>
            尚未新增單字 — 點選右上方 Add 或 Import
          </div>
        )}
        <div className="field-help">
          預覽：學生將看到所有單字打亂後，逐一點選分到正確欄位。
        </div>
      </div>
    </div>
  );
}

/* ── EssayEditor ── */
function EssayEditor({ prompt, scaffold, onChangePrompt, onChangeScaffold }) {
  return (
    <div>
      {/* Essay prompt */}
      <div className="field">
        <label className="field-label">✍ 作文題目 Essay Prompt</label>
        <textarea
          value={prompt}
          onChange={e => onChangePrompt(e.target.value)}
          placeholder="例：Do you think students should have less homework? Give your opinion with reasons and examples."
          rows={4}
          style={{width:'100%',fontFamily:'var(--sans)',fontSize:14,padding:'10px 12px',
            border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',
            borderRadius:2,resize:'vertical',lineHeight:1.7,boxSizing:'border-box'}}
        />
        <div className="field-help">學生作答時會看到這個題目。請用完整英文句子描述題目。</div>
      </div>

      {/* Scaffold / hint */}
      <div className="field">
        <label className="field-label">📋 寫作架構提示 Scaffold（選填）</label>
        <textarea
          value={scaffold}
          onChange={e => onChangeScaffold(e.target.value)}
          placeholder={`例：\nClaim → Reason 1 → Example 1 → Reason 2 → Example 2 → Conclusion\n\nUseful words: First, Also, For example, That is why, In conclusion`}
          rows={5}
          style={{width:'100%',fontFamily:'var(--mono)',fontSize:13,padding:'10px 12px',
            border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',
            borderRadius:2,resize:'vertical',lineHeight:1.7,boxSizing:'border-box'}}
        />
        <div className="field-help">
          選填。學生作答頁面會顯示這段架構提示，幫助他們組織文章。
          可以列出結構、有用的連接詞或評分標準。
        </div>
      </div>

      <div style={{padding:'12px 16px',background:'#f0fdf4',border:'1px solid #bbf7d0',borderRadius:6,fontSize:13,color:'#166534',lineHeight:1.7}}>
        <strong>AI 批改標準（自動套用）：</strong><br/>
        Claim · Reasons · Examples · Explanation · Conclusion · Organization · Grammar<br/>
        AI 會給出 Score ⭐⭐⭐⭐⭐、Good Job（客觀優點）、To Improve（客觀改進點）、Better Version。
      </div>
    </div>
  );
}

/* ── StoryMountainEditor ── */
const SM_STAGE_KEYS = ['intro','rising','climax','falling','resolution'];
const SM_STAGE_LABELS = { intro:'Introduction', rising:'Rising Action', climax:'Climax', falling:'Falling Action', resolution:'Resolution' };
const SM_STAGE_EMOJIS = { intro:'🏠', rising:'📈', climax:'⭐', falling:'📉', resolution:'🏁' };

function StoryMountainEditor({ prompt, passage, hints, onChangePrompt, onChangePassage, onChangeHints }) {
  const updateHint = (key, val) => onChangeHints({ ...hints, [key]: val });
  return (
    <div>
      {/* Writing topic */}
      <div className="field">
        <label className="field-label">🏔 寫作題目 Writing Topic</label>
        <textarea
          value={prompt}
          onChange={e => onChangePrompt(e.target.value)}
          placeholder="例：Write a story about a brave student who faced a big challenge at school."
          rows={3}
          style={{width:'100%',fontFamily:'var(--sans)',fontSize:14,padding:'10px 12px',
            border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',
            borderRadius:2,resize:'vertical',lineHeight:1.7,boxSizing:'border-box'}}
        />
        <div className="field-help">學生作答時看到的題目。如果是閱讀分析（學生根據文章填寫），可以不填。</div>
      </div>

      {/* Reference story/passage */}
      <div className="field">
        <label className="field-label">📄 參考文章文字稿（選填）</label>
        <textarea
          value={passage}
          onChange={e => onChangePassage(e.target.value)}
          placeholder="貼上課堂故事或閱讀文章。AI 批改時會用這篇文章判斷學生的 Story Mountain 是否正確..."
          rows={6}
          style={{width:'100%',fontFamily:'var(--sans)',fontSize:13,padding:'10px 12px',
            border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',
            borderRadius:2,resize:'vertical',lineHeight:1.7,boxSizing:'border-box'}}
        />
        <div className="field-help">
          ✅ <strong>閱讀分析</strong>：貼上文章，AI 比對學生的 Story Mountain 是否符合原文<br/>
          ✅ <strong>創意寫作</strong>：不填，AI 直接根據故事本身判斷邏輯
        </div>
      </div>

      {/* Per-stage hints */}
      <div className="field">
        <label className="field-label">💡 各階段提示（選填）</label>
        <div className="field-help" style={{marginBottom:10}}>每個階段可設定提示語，引導學生知道要寫什麼。</div>
        {SM_STAGE_KEYS.map(key => (
          <div key={key} style={{display:'flex',alignItems:'flex-start',gap:8,marginBottom:8}}>
            <span style={{fontSize:13,fontWeight:700,width:130,flexShrink:0,paddingTop:9,color:'var(--ink)'}}>
              {SM_STAGE_EMOJIS[key]} {SM_STAGE_LABELS[key]}
            </span>
            <input
              value={hints[key] || ''}
              onChange={e => updateHint(key, e.target.value)}
              placeholder={
                key==='intro' ? 'Who are the main characters? Where does the story happen?' :
                key==='rising' ? 'What problem or challenge starts to appear?' :
                key==='climax' ? 'What is the most exciting or most difficult moment?' :
                key==='falling' ? 'How does the character start to deal with the problem?' :
                'How does the story end? What did the character learn?'
              }
              style={{flex:1,padding:'7px 10px',border:'1px solid var(--border)',
                background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:13}}
            />
          </div>
        ))}
      </div>

      <div style={{padding:'12px 16px',background:'#f0fdf4',border:'1px solid #bbf7d0',borderRadius:6,fontSize:13,color:'#166534',lineHeight:1.7}}>
        <strong>AI 批改標準（自動套用）：</strong><br/>
        Score ⭐⭐⭐⭐⭐ · Good Job（客觀優點）· To Improve（客觀改進點）· Better Version
      </div>
    </div>
  );
}

/* ── CircleAnswerEditor ── */
function CircleAnswerEditor({ questions, instruction, labels, onChangeQuestions, onChangeInstruction, onChangeLabels }) {
  const [labelText, setLabelText] = useS((labels || []).join(', '));
  const [importing, setImporting] = useS(false);
  const [importText, setImportText] = useS('');
  const [importErr, setImportErr] = useS('');

  useE(() => { setLabelText((labels || []).join(', ')); }, [JSON.stringify(labels || [])]);

  const commitLabels = (raw = labelText) => {
    const next = raw.split(/[,\n]+/).map(v => v.trim()).filter(Boolean);
    onChangeLabels([...new Set(next)]);
  };
  const addQuestion = () => onChangeQuestions([
    ...questions,
    { id: 'circle' + Date.now() + Math.random().toString(36).slice(2, 5), sentence: '', answer: '', label: '' }
  ]);
  const updateQuestion = (id, field, value) => onChangeQuestions(
    questions.map(q => q.id === id ? { ...q, [field]: value } : q)
  );
  const deleteQuestion = (id) => onChangeQuestions(questions.filter(q => q.id !== id));

  const doImport = () => {
    const parsed = [];
    const foundLabels = [];
    importText.split('\n').map(line => line.trim()).filter(Boolean).forEach((line, index) => {
      const separator = line.includes('\t') ? '\t' : line.includes('|') ? '|' : null;
      if (!separator) return;
      const cols = line.split(separator).map(v => v.trim().replace(/^"|"$/g, ''));
      if (!cols[0] || !cols[1]) return;
      parsed.push({
        id: 'circle' + Date.now() + index + Math.random().toString(36).slice(2, 4),
        sentence: cols[0],
        answer: cols[1],
        label: cols[2] || ''
      });
      if (cols[2]) foundLabels.push(cols[2]);
    });
    if (!parsed.length) {
      setImportErr('沒有可匯入的題目。請使用：句子 [Tab] 要圈的答案 [Tab] 分類答案（選填）');
      return;
    }
    onChangeQuestions([...questions, ...parsed]);
    if (foundLabels.length) {
      const nextLabels = [...new Set([...(labels || []), ...foundLabels])];
      onChangeLabels(nextLabels);
      setLabelText(nextLabels.join(', '));
    }
    setImportText('');
    setImportErr('');
    setImporting(false);
  };

  return (
    <div>
      <div className="field">
        <label className="field-label">Instruction · 作答指示</label>
        <input
          value={instruction}
          onChange={e => onChangeInstruction(e.target.value)}
          placeholder="Circle the adjective or adverb in the sentence."
        />
      </div>

      <div className="field">
        <label className="field-label">Optional classification choices · 第二步分類選項（選填）</label>
        <input
          value={labelText}
          onChange={e => setLabelText(e.target.value)}
          onBlur={() => commitLabels()}
          placeholder="adjective, adverb"
        />
        <div className="field-help">
          留空時學生只要圈答案；填入選項後，學生還需要完成第二步分類。
        </div>
      </div>

      <div className="field">
        <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:8}}>
          <label className="field-label" style={{margin:0}}>Questions · 題目 ({questions.length})</label>
          <div style={{display:'flex', gap:6}}>
            <button className="btn ghost" style={{fontSize:11,padding:'5px 10px'}}
              onClick={() => { setImporting(v => !v); setImportErr(''); }}>
              {importing ? '✕ 取消' : '⬇ Import'}
            </button>
            <button className="btn primary" style={{fontSize:11,padding:'5px 12px'}} onClick={addQuestion}>+ Add</button>
          </div>
        </div>

        {importing && (
          <div style={{marginBottom:12,padding:'12px 14px',border:'1px solid var(--border)',borderRadius:6,background:'var(--bg-paper)'}}>
            <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-muted)',marginBottom:8,lineHeight:1.7}}>
              從 Excel / Google Sheets 貼上三欄：句子、要圈的答案、分類答案（選填）。
            </div>
            <textarea
              value={importText}
              onChange={e => { setImportText(e.target.value); setImportErr(''); }}
              placeholder={'The tiny bird sat on the tree.\ttiny\tadjective\nWe will clean the room soon.\tsoon\tadverb'}
              rows={7}
              style={{width:'100%',padding:'9px 12px',border:'1px solid var(--border)',background:'var(--bg)',color:'var(--ink)',borderRadius:2,fontSize:13,fontFamily:'var(--mono)',resize:'vertical',boxSizing:'border-box'}}
            />
            {importErr && <div style={{color:'#dc2626',fontSize:12,marginTop:5}}>{importErr}</div>}
            <div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:8}}>
              <button className="btn primary" style={{fontSize:12,padding:'6px 16px'}} onClick={doImport} disabled={!importText.trim()}>
                Import questions
              </button>
            </div>
          </div>
        )}

        <div style={{display:'grid',gridTemplateColumns:'1.8fr .55fr .65fr auto',gap:'6px 8px',alignItems:'center'}}>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)'}}>Sentence · 句子</div>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)'}}>Circle · 圈出</div>
          <div style={{fontSize:11,fontFamily:'var(--mono)',color:'var(--ink-3)'}}>Classify · 分類</div>
          <div/>
          {questions.map(q => (
            <React.Fragment key={q.id}>
              <input value={q.sentence || ''} onChange={e => updateQuestion(q.id, 'sentence', e.target.value)}
                placeholder="The tiny bird sat on the tree." style={{fontSize:13}} />
              <input value={q.answer || ''} onChange={e => updateQuestion(q.id, 'answer', e.target.value)}
                placeholder="tiny" style={{fontSize:13}} />
              <input value={q.label || ''} onChange={e => updateQuestion(q.id, 'label', e.target.value)}
                placeholder="optional" list="circle-label-options" style={{fontSize:13}} />
              <button onClick={() => deleteQuestion(q.id)}
                style={{padding:'7px 10px',border:'1px solid var(--border)',borderRadius:2,background:'none',cursor:'pointer',color:'var(--ink-3)',fontSize:13}}
                title="Delete">✕</button>
            </React.Fragment>
          ))}
        </div>
        <datalist id="circle-label-options">
          {(labels || []).map(label => <option key={label} value={label}/>)}
        </datalist>
        {questions.length === 0 && (
          <div style={{padding:16,textAlign:'center',color:'var(--ink-faint)',fontSize:13}}>
            尚未新增題目 — 使用 Add 或 Import
          </div>
        )}
      </div>
    </div>
  );
}

/* ── ClozeEditor ── */
function ClozeEditor({ passage, onChangePassage, wordBank, onChangeWordBank }) {
  const [importing,    setImporting]    = useS(false);
  const [importPassage, setImportPassage] = useS('');
  const [importAnswers, setImportAnswers] = useS('');
  const [importErr,    setImportErr]    = useS('');

  const blankCount = (passage.match(/\[[^\]]+\]/g) || []).length;

  const doImport = () => {
    setImportErr('');
    const passageText = importPassage.trim();
    if (!passageText) { setImportErr('請貼上文章內容'); return; }

    // Find all ___ (with optional hint like (have))
    const blankRegex = /___(?:\s*\(([^)]*)\))?/g;
    const blanksFound = [...passageText.matchAll(blankRegex)];
    if (blanksFound.length === 0) { setImportErr('在文章中找不到 ___ 空格，請確認格式'); return; }

    // Parse answers (one per line, ignore empty lines)
    const answers = importAnswers.split('\n').map(l => l.trim()).filter(Boolean);
    if (answers.length === 0) { setImportErr('請在右欄填入答案（每行一個）'); return; }
    if (answers.length !== blanksFound.length) {
      setImportErr(`空格數 (${blanksFound.length}) 與答案數 (${answers.length}) 不符，請確認`);
      return;
    }

    // Replace each ___ with [answer](hint) or [answer]
    let idx = 0;
    const result = passageText.replace(/___(?:\s*\(([^)]*)\))?/g, (match, hint) => {
      const ans = answers[idx++] || '';
      return hint ? `[${ans}](${hint})` : `[${ans}]`;
    });

    onChangePassage(result);
    setImporting(false);
    setImportPassage('');
    setImportAnswers('');
  };

  return (
    <div>
      {/* Import panel */}
      <div className="field">
        <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:8}}>
          <label className="field-label" style={{margin:0}}>文章內容 Passage</label>
          <button
            className={"btn ghost" + (importing ? " active" : "")}
            style={{fontSize:11, padding:'4px 12px'}}
            onClick={() => { setImporting(v => !v); setImportErr(''); }}
          >
            {importing ? '✕ 取消' : '⬇ Import'}
          </button>
        </div>

        {importing && (
          <div style={{marginBottom:14, padding:'14px 16px', border:'1px solid var(--border)', borderRadius:6, background:'var(--bg-paper)'}}>
            <div style={{fontSize:12, fontFamily:'var(--mono)', color:'var(--ink-muted)', marginBottom:12, lineHeight:1.7}}>
              左欄貼入原始文章（用 <code style={{background:'rgba(0,0,0,0.06)',padding:'1px 4px',borderRadius:2}}>___</code> 當空格，括號提示保留）；
              右欄每行貼一個答案，順序需與空格一致。
            </div>
            <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:12}}>
              <div>
                <div style={{fontSize:11, fontFamily:'var(--mono)', color:'var(--ink-muted)', marginBottom:4}}>
                  文章（___ 當空格）
                </div>
                <textarea
                  value={importPassage}
                  onChange={e => { setImportPassage(e.target.value); setImportErr(''); }}
                  rows={10}
                  placeholder={"Two summers ago we ___ (have) a holiday in Scotland. We ___ (drive) there from London, but our car ___ (break) down on the motorway and we ___ (spend) the first night in Birmingham."}
                  style={{width:'100%', fontFamily:'var(--sans)', fontSize:13, padding:'9px 10px',
                    border:'1px solid var(--border)', background:'var(--bg)', color:'var(--ink)',
                    borderRadius:2, resize:'vertical', lineHeight:1.8, boxSizing:'border-box'}}
                />
              </div>
              <div>
                <div style={{fontSize:11, fontFamily:'var(--mono)', color:'var(--ink-muted)', marginBottom:4}}>
                  答案（每行一個，照順序）
                </div>
                <textarea
                  value={importAnswers}
                  onChange={e => { setImportAnswers(e.target.value); setImportErr(''); }}
                  rows={10}
                  placeholder={"had\ndrove\nbroke\nspent"}
                  style={{width:'100%', fontFamily:'var(--mono)', fontSize:14, padding:'9px 10px',
                    border:'1px solid var(--border)', background:'var(--bg)', color:'var(--ink)',
                    borderRadius:2, resize:'vertical', lineHeight:1.9, boxSizing:'border-box'}}
                />
              </div>
            </div>
            {importErr && (
              <div style={{color:'var(--accent)', fontSize:12, marginTop:8, fontFamily:'var(--mono)'}}>⚠ {importErr}</div>
            )}
            {importPassage && importAnswers && (() => {
              const blanks = [...importPassage.matchAll(/___(?:\s*\([^)]*\))?/g)].length;
              const ans    = importAnswers.split('\n').filter(l => l.trim()).length;
              return blanks > 0 && (
                <div style={{fontSize:12, color: blanks === ans ? 'var(--moss)' : 'var(--accent)', marginTop:6, fontFamily:'var(--mono)'}}>
                  {blanks === ans ? `✅ ${blanks} 個空格 · ${ans} 個答案 — 可以匯入` : `⚠ ${blanks} 個空格 vs ${ans} 個答案 — 數量不符`}
                </div>
              );
            })()}
            <div style={{display:'flex', gap:8, marginTop:10, justifyContent:'flex-end'}}>
              <button className="btn ghost" style={{fontSize:12, padding:'6px 14px'}}
                onClick={() => { setImporting(false); setImportPassage(''); setImportAnswers(''); setImportErr(''); }}>
                取消
              </button>
              <button className="btn primary" style={{fontSize:12, padding:'6px 16px'}}
                onClick={doImport} disabled={!importPassage.trim() || !importAnswers.trim()}>
                匯入 →
              </button>
            </div>
          </div>
        )}

        {/* Main passage editor */}
        <textarea
          value={passage}
          onChange={e => onChangePassage(e.target.value)}
          rows={10}
          placeholder={"Two summers ago we [had](have) a holiday in Scotland. We [drove](drive) there from London...\n\n（也可以用上方 Import 按鈕，分別貼入文章和答案，自動合成格式）"}
          style={{width:'100%', fontFamily:'var(--sans)', fontSize:14, padding:'10px 12px',
            border:'1px solid var(--border)', background:'var(--bg)', color:'var(--ink)',
            borderRadius:2, resize:'vertical', lineHeight:1.9, boxSizing:'border-box'}}
        />
        {blankCount > 0 ? (
          <div className="field-help" style={{marginTop:6, color:'var(--moss)'}}>
            ✅ 已偵測到 <strong>{blankCount}</strong> 個空格
          </div>
        ) : passage.trim() ? (
          <div className="field-help" style={{marginTop:6, color:'var(--accent)'}}>
            ⚠ 尚未偵測到空格，請用 [答案] 標記，或使用上方 Import
          </div>
        ) : null}
      </div>

      {/* v408（Alan：「頭上要給 word bank，這樣小朋友才知道有什麼單字可以填入」）
          一鍵出單字的短文填空會自動帶進來；這個欄位是給「舊的單元」與「自己出的克漏字」補用的。
          ⚠ 留白＝完全不顯示 word bank——文法時態的克漏字如果列出答案就等於送分，
          所以一定要是「老師主動填才有」，不是預設打開。 */}
      <div className="field">
        <label className="field-label">🔤 Word Bank（選填）</label>
        <SyncedField
          canon={(wordBank || []).join(', ')}
          toCanon={t => _scBank(t).join(', ')}
          onText={t => onChangeWordBank(_scBank(t))}
          placeholder="soar, prey, shade, feather, attract, distract, brittle, trap"
          style={{width:'100%', fontFamily:'var(--sans)', fontSize:14, padding:'9px 11px',
            border:'1px solid var(--border)', background:'var(--bg)', color:'var(--ink)',
            borderRadius:2, boxSizing:'border-box'}}
        />
        <div className="field-help" style={{marginTop:6}}>
          填了之後，學生的作答畫面最上面會出現一排單字（<b>點一下就填進空格</b>，順序每次都會打散）。
          <b>寫原形就好</b>——像作業紙一樣，空格後面的 <code>(ing)</code>、<code>(s)</code> 才是要學生自己變化的地方。
          {(wordBank || []).length > 0 && blankCount > 0 && (wordBank || []).length !== blankCount && (
            <><br/><span style={{color:'var(--accent)'}}>
              ⚠ Word Bank 有 {(wordBank || []).length} 個字、文章有 {blankCount} 個空格——
              數量不同不會壞掉（有些字可能挖了兩格），只是確認一下是不是你要的。
            </span></>
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   v386: 閱讀技巧的編輯器（reading-skill）
   ──────────────────────────────────────────────────────────────────────────
   ⚠ 這一組 RsBlockEditor 同時被兩個地方用：
     ① EditorModal 的 reading-skill 分支（老師事後想改）
     ② ReadingGenModal 的校稿頁（AI 出完先看過再建立）
   只寫一份，兩邊行為一定一致（v382 的教訓：校稿頁跟編輯器長不一樣＝老師會困惑）。
   ══════════════════════════════════════════════════════════════════════════ */

const RS_ZH = {
  'problem-solution': '🧩 問題與解決 Problem & Solution',
  'cause-effect':     '⚡ 因果關係 Cause & Effect',
  'sequence':         '🔢 事件排序 Sequencing',
  'compare-contrast': '⚖️ 比較對照 Compare & Contrast',
};
/* v812：六種新技巧（reading-path.js）。這一塊能不能用、刪一張卡，新舊兩種走不同的檢查 */
if (window.ReadingPath) window.ReadingPath.NEW.forEach(k => { const x = window.ReadingPath.SKILLS[k]; RS_ZH[k] = `${x.ico} ${x.zh} ${x.en}`; });
const rsNew = (b) => !!(b && window.ReadingPath && window.ReadingPath.isNew(b.kind));
const rsOk = (b) => (rsNew(b) ? window.ReadingPath.validBlock(b) : window.rcValidBlock(b));
const rsFilter = (b, f) => (rsNew(b) ? { ...b, chips: (b.chips || []).filter(f) } : window.rcFilterChips(b, f));

function rsBlankBlock(kind) {
  const mk = () => (window.rcNewChip ? window.rcNewChip() : { id: 'rc' + Math.random().toString(36).slice(2, 8), text: '', zone: '', why: '' });
  const id = window.rcNewBlockId ? window.rcNewBlockId() : 'rb' + Math.random().toString(36).slice(2, 8);
  if (kind === 'problem-solution') {
    return { id, kind, zones: [{ id: 'problem', label: 'Problem 問題', ico: '⚠️' }, { id: 'solution', label: 'Solution 解決方法', ico: '💡' }],
      chips: [{ ...mk(), zone: 'problem' }, { ...mk(), zone: 'problem' }, { ...mk(), zone: 'solution' }, { ...mk(), zone: 'solution' }] };
  }
  if (kind === 'cause-effect') {
    return window.rcRepairBlock({ id, kind, zones: [{ id: 'c0', label: '', ico: '⚡' }, { id: 'c1', label: '', ico: '⚡' }, { id: 'c2', label: '', ico: '⚡' }],
      chips: [mk(), mk(), mk()] });
  }
  if (kind === 'sequence') {
    return window.rcResequence({ id, kind, zones: [], chips: [mk(), mk(), mk(), mk(), mk()] });
  }
  if (kind === 'visualize') return { id, kind, zones: [], chips: [0, 1, 2].map(() => ({ ...mk(), see: [] })) };
  if (rsNew({ kind })) {
    const x = window.ReadingPath.SKILLS[kind], zones = x.zones ? x.zones.map(z => ({ ...z })) : [0, 1].map(i => ({ id: 'z' + i, label: '', ico: '💬' }));
    return { id, kind, zones, chips: Array.from({ length: Math.max(x.min, zones.length * 2) }, (_, i) => ({ ...mk(), zone: zones[i % zones.length].id })) };
  }
  // ⚠ 至少 6 張，不然老師把空白格全部填完，這一塊還是紅的（rcValidBlock 要求 6–9）
  return { id, kind, leftLabel: '', rightLabel: '',
    zones: [{ id: 'left', label: '', ico: '🔵' }, { id: 'both', label: '兩邊都有 Both', ico: '🟣' }, { id: 'right', label: '', ico: '🟠' }],
    chips: [{ ...mk(), zone: 'left' }, { ...mk(), zone: 'left' }, { ...mk(), zone: 'both' },
            { ...mk(), zone: 'both' }, { ...mk(), zone: 'right' }, { ...mk(), zone: 'right' }] };
}

function RsBlockEditor({ block, onChange, onDelete }) {
  if (!block) return null;
  const kind = block.kind;
  const chips = block.chips || [];
  const zones = block.zones || [];
  const bad = !rsOk(block), fresh = rsNew(block);

  const setChip = (i, k, v) => onChange({ ...block, chips: chips.map((c, j) => j === i ? { ...c, [k]: v } : c) });
  const setZone = (i, v) => onChange({ ...block, zones: zones.map((z, j) => j === i ? { ...z, label: v } : z) });
  const addChip = () => {
    const nc = window.rcNewChip();
    const next = { ...block, chips: chips.concat([{ ...nc, zone: fresh ? (zones[0] || {}).id : kind === 'problem-solution' ? 'problem' : kind === 'compare-contrast' ? 'left' : '' }]) };
    if (fresh) { onChange(next); return; }
    if (kind === 'cause-effect') next.zones = zones.concat([{ id: 'c' + zones.length, label: '', ico: '⚡' }]);
    onChange(window.rcRepairBlock(next));
  };
  const delChip = (i) => onChange(rsFilter(block, (_c, j) => j !== i));
  const move = (i, d) => {
    const j = i + d; if (j < 0 || j >= chips.length) return;
    const arr = chips.slice(); const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    const next = { ...block, chips: arr };
    if (kind === 'cause-effect') {
      const zs = zones.slice(); const tz = zs[i]; zs[i] = zs[j]; zs[j] = tz; next.zones = zs;
    }
    onChange(window.rcRepairBlock(next));
  };
  const setSide = (side, v) => {
    const zid = side === 'left' ? 'left' : 'right';
    onChange({
      ...block, [side + 'Label']: v,
      zones: zones.map(z => z.id === zid ? { ...z, label: v } : z),
    });
  };

  if (kind === 'visualize') return (
    <div className={'rc-block' + (bad ? ' bad' : '')}>
      <div className="rc-block-head"><b>{RS_ZH[kind]}</b><span className="rc-block-n">{chips.length} 張圖</span>
        {onDelete && <button type="button" className="rc-x" aria-label="刪除這個技巧" onClick={onDelete} title="刪掉這個技巧">✕</button>}</div>
      {bad && <div className="rc-warn">⚠ 需要 2–5 段文字，每一段都不能空白或重複。</div>}
      {chips.map((c, i) => (
        <div key={c.id} className="rc-row">
          <span className="rc-n">{i + 1}</span>
          <div className="rc-row-f">
            <textarea className="rc-in" rows={2} value={c.text} onChange={e => setChip(i, 'text', e.target.value)} placeholder="學生要讀的那一小段（英文原文）"/>
            <input className="rc-in" defaultValue={(c.see || []).join(' / ')} onBlur={e => setChip(i, 'see', Array.from(new Set(e.target.value.split('/').map(x => x.trim()).filter(Boolean))).slice(0, 6))} placeholder="要畫到的東西，用 / 分開：a red kite / a tall tree"/>
            <input className="rc-in rc-why" value={c.why || ''} onChange={e => setChip(i, 'why', e.target.value)} placeholder="中文說明（選填）：畫出風箏卡在樹上的樣子"/>
          </div>
          <div className="rc-ud"><button type="button" className="rc-x" aria-label="刪除這一張" onClick={() => onChange({ ...block, chips: chips.filter((_, j) => j !== i) })}>✕</button></div>
        </div>
      ))}
      {chips.length < 5 && <button type="button" className="rc-add" onClick={() => onChange({ ...block, chips: chips.concat([{ ...window.rcNewChip(), see: [] }]) })}>＋ 新增一張</button>}
      <div className="rc-note">不打分數。學生畫完會寫一句英文，你在學生的成績頁按「🖍️ 看畫」就看得到。</div>
    </div>
  );

  const zoneSel = (i, c) => (
    <select className="rc-z" value={c.zone || ''} onChange={e => setChip(i, 'zone', e.target.value)}>
      {fresh ? zones.map((z, k) => <option key={z.id} value={z.id}>{z.ico} {z.label || `第 ${k + 1} 格`}</option>)
        : kind === 'problem-solution' ? (
        <><option value="problem">⚠️ Problem</option><option value="solution">💡 Solution</option></>
      ) : (
        <>
          <option value="left">🔵 只有 {block.leftLabel || '左邊'}</option>
          <option value="both">🟣 兩邊都有</option>
          <option value="right">🟠 只有 {block.rightLabel || '右邊'}</option>
        </>
      )}
    </select>
  );

  return (
    <div className={'rc-block' + (bad ? ' bad' : '')}>
      <div className="rc-block-head">
        <b>{RS_ZH[kind] || kind}</b>
        <span className="rc-block-n">{chips.length} 張卡</span>
        {onDelete && <button type="button" className="rc-x" aria-label="刪除這個技巧" onClick={onDelete} title="刪掉這個技巧">✕</button>}
      </div>

      {bad && (
        <div className="rc-warn">
          ⚠ 這一塊還不能用：
          {fresh && `需要 ${window.ReadingPath.SKILLS[kind].min}–10 張卡，每一格至少 1 張，格子的名稱和卡片都不能空白或重複。`}
          {kind === 'problem-solution' && '需要 4–8 張卡，Problem 與 Solution 各至少 2 張，文字不可重複或空白。'}
          {kind === 'cause-effect' && '需要 3–5 組，每組的 Cause 與 Effect 都要填、而且不可重複。'}
          {kind === 'sequence' && '需要 5–8 個事件，文字不可重複或空白。'}
          {kind === 'compare-contrast' && '需要 6–9 張卡（左≥2、右≥2、兩邊都有≥1），兩邊的標題都要填。'}
        </div>
      )}

      {fresh && window.ReadingPath.SKILLS[kind].dyn && zones.map((z, i) => (
        <label key={z.id} className="rc-lab">{z.ico} 第 {i + 1} 格的名稱<input value={z.label || ''} onChange={e => setZone(i, e.target.value)}/></label>
      ))}
      {kind === 'compare-contrast' && (
        <div className="rc-two">
          <label className="rc-lab">🔵 左邊是什麼
            <input value={block.leftLabel || ''} onChange={e => setSide('left', e.target.value)} placeholder="After the wolves left"/>
          </label>
          <label className="rc-lab">🟠 右邊是什麼
            <input value={block.rightLabel || ''} onChange={e => setSide('right', e.target.value)} placeholder="After the wolves returned"/>
          </label>
        </div>
      )}

      {kind === 'cause-effect' ? (
        chips.map((c, i) => (
          <div key={c.id} className="rc-row rc-row-ce">
            <span className="rc-n">{i + 1}</span>
            <div className="rc-row-f">
              <input className="rc-in" value={(zones[i] && zones[i].label) || ''} onChange={e => setZone(i, e.target.value)} placeholder="Cause（原因）例：The wolves left the island."/>
              <input className="rc-in" value={c.text} onChange={e => setChip(i, 'text', e.target.value)} placeholder="Effect（結果）例：There were too many deer."/>
              <input className="rc-in rc-why" value={c.why || ''} onChange={e => setChip(i, 'why', e.target.value)} placeholder="中文提示（選填）——放錯時給學生看"/>
            </div>
            <div className="rc-ud">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0}>▲</button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === chips.length - 1}>▼</button>
              <button type="button" className="rc-x" onClick={() => delChip(i)}>✕</button>
            </div>
          </div>
        ))
      ) : kind === 'sequence' ? (
        chips.map((c, i) => (
          <div key={c.id} className="rc-row">
            <span className="rc-n">{i + 1}</span>
            <div className="rc-row-f">
              <input className="rc-in" value={c.text} onChange={e => setChip(i, 'text', e.target.value)} placeholder={`第 ${i + 1} 件發生的事`}/>
            </div>
            <div className="rc-ud">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0}>▲</button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === chips.length - 1}>▼</button>
              <button type="button" className="rc-x" onClick={() => delChip(i)}>✕</button>
            </div>
          </div>
        ))
      ) : (
        chips.map((c, i) => (
          <div key={c.id} className="rc-row">
            <span className="rc-n">{i + 1}</span>
            <div className="rc-row-f">
              <input className="rc-in" value={c.text} onChange={e => setChip(i, 'text', e.target.value)} placeholder="一句話的卡片內容（英文）"/>
              <div className="rc-row-2">
                {zoneSel(i, c)}
                <input className="rc-in rc-why" value={c.why || ''} onChange={e => setChip(i, 'why', e.target.value)} placeholder="中文提示（選填）"/>
              </div>
            </div>
            <div className="rc-ud">
              <button type="button" className="rc-x" onClick={() => delChip(i)}>✕</button>
            </div>
          </div>
        ))
      )}

      <button type="button" className="rc-add" onClick={addChip}>＋ 新增一{kind === 'cause-effect' ? '組' : '張'}</button>
      {kind === 'sequence' && <div className="rc-note">上面的順序＝正確答案。學生看到的是打亂的。</div>}
    </div>
  );
}

/* EditorModal 用的整段：文章 + 幾個技巧 */
function ReadingSkillEditor({ passage, blocks, onChangePassage, onChangeBlocks }) {
  const list = blocks || [];
  const [addKind, setAddKind] = useS('problem-solution');
  return (
    <>
      <div className="field">
        <label className="field-label">📖 文章／文字稿（選填）</label>
        <textarea rows={5} value={passage || ''} onChange={e => onChangePassage(e.target.value)}
          placeholder="貼上文章，學生在練習時可以按 📖 再看一次。不貼也可以。"/>
        <div className="field-help">學生點右上角的 📖 就能叫出來對照，不用退出去重讀。</div>
      </div>
      {list.map((b, i) => (
        <RsBlockEditor key={b.id || i} block={b}
          onChange={nb => onChangeBlocks(list.map((x, j) => j === i ? nb : x))}
          onDelete={() => onChangeBlocks(list.filter((_, j) => j !== i))}/>
      ))}
      <div className="rc-addblock">
        <select value={addKind} onChange={e => setAddKind(e.target.value)}>
          {Object.keys(RS_ZH).filter(k => !list.length || k !== 'visualize').map(k => <option key={k} value={k}>{RS_ZH[k]}</option>)}
        </select>
        {/* v816：畫圖自己一個單元，不跟卡片題混在一起 */}
        <button type="button" className="btn ghost" disabled={list.some(b => b.kind === 'visualize')} onClick={() => onChangeBlocks(list.concat([rsBlankBlock(list.length && addKind === 'visualize' ? 'problem-solution' : addKind)]))}>＋ 加一種技巧</button>
      </div>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   v386: 📖 出閱讀理解 —— 貼文字稿，一次生「選擇題＋閱讀簡答＋閱讀技巧」
   流程沿用 v382 出時態題目那一套：設定 → 出題（進度條）→ 分頁校稿 → 建立。
   ══════════════════════════════════════════════════════════════════════════ */
/* 校稿頁的紅框、擋按鈕、以及 rcBuildItems 的過濾，全部用這一個判斷——
   三個地方各寫一套的話，一定會出現「畫面說可以、建立時被丟掉」。 */
function rcMcqOk(q) {
  if (!q || !String(q.q || '').trim()) return false;
  const o = (q.options || []).map(x => String(x || '').trim());
  if (o.length !== 4 || o.some(x => !x)) return false;
  if (new Set(o.map(x => x.toLowerCase())).size !== 4) return false;   // 選項重複 → 播放時 indexOf 會判錯
  return q.answer >= 0 && q.answer < 4;
}

/* ═════════════════════════════════════════════════════════════════════════
   v428: ✏️ 出文法 —— 上傳老師的作業照片（或貼文字）→ 簡單互動教學 → 選擇＋填空＋中翻英
   ─────────────────────────────────────────────────────────────────────────
   Alan：「我會上傳老師的作業圖片檔 或是文字…希望一開始有簡單教學 越簡單越好不要複雜
          一定要是互動式的學習…學習完成才開始正式練習題目測驗，可以包含選擇題，填空題，以及中翻英」
   建出來的單元：📘 互動教學（lesson＋steps）→ 📝 選擇題（quiz）→ ✏️ 填空（type-answer/fill）
   → 🔤 中翻英（type-answer/translate）。後三個都帶 requires＝教學的 id：沒學完鎖著。
   ═════════════════════════════════════════════════════════════════════════ */
const GN_KIND_ZH = { learn: '📖 學', pick: '👆 選一選', tap: '👉 找出來', sort: '🗂 分一分', order: '🧩 排句子', fix: '🔍 找錯字',
  /* v471：三種會動的講解（跟 learn 一樣沒有對錯，看完就能往下） */
  timeline: '⏳ 時態時間軸', forms: '🔀 三種句型', degree: '📊 比較級' };
async function gnFileToImage(file) {
  const cv = await grDecodeScaled(file, 1600);            // 1600px：字看得清楚、上傳也不會太大
  const url = cv.toDataURL('image/jpeg', 0.82);
  return { media_type: 'image/jpeg', data: url.split(',')[1], preview: url };
}

/* ══ v562 📄 PDF 也能當考卷／講義來源（Alan：「有些檔案不是圖片檔，而是 PDF」）══════
   做法：pdf.js（用到才從 CDN 載，跟分段閱讀匯入 PDF 同一個版本）把每一頁畫成 1600px 的 JPEG，
   之後**跟照片完全同一條路**——不另外寫一套「讀 PDF」的辨識。
   ⚠ 一次最多讀 room 頁（拍考卷是 15 張）；超過的不是默默丟掉，而是回報「只讀了前 N 頁」。
   ⚠ 有密碼的、壞掉的 PDF 會丟錯，呼叫端要接得住並說人話。 */
function gnIsPdf(f) { return !!f && (/pdf$/i.test(f.type || '') || /\.pdf$/i.test(f.name || '')); }
function _gnLoadPdfJs() {
  return new Promise((resolve, reject) => {
    if (window.pdfjsLib) return resolve(window.pdfjsLib);
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = () => {
      try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; } catch (e) {}
      resolve(window.pdfjsLib);
    };
    s.onerror = () => reject(new Error('PDF 元件載入失敗，請確認網路'));
    document.head.appendChild(s);
  });
}
async function gnPdfToImages(file, maxPages) {
  const pdfjs = await _gnLoadPdfJs();
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const N = pdf.numPages, take = Math.min(N, Math.max(0, maxPages));
  const out = [];
  try {
    for (let p = 1; p <= take; p++) {
      const page = await pdf.getPage(p);
      const vp1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(3, 1600 / vp1.width) });
      const cv = document.createElement('canvas');
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);   // 透明底的 PDF 轉 JPEG 會變黑
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const url = cv.toDataURL('image/jpeg', 0.82);
      cv.width = cv.height = 0;
      try { page.cleanup(); } catch (e) {}
      out.push({ media_type: 'image/jpeg', data: url.split(',')[1], preview: url, name: `${file.name} 第 ${p} 頁` });
    }
  } finally { try { pdf.destroy(); } catch (e) {} }
  return { images: out, pages: N };
}
/* 照片與 PDF 一起收：回傳 { made:[…], note:'' }。room＝還能再放幾張。 */
async function gnFilesToImages(files, room) {
  const made = []; let note = '';
  for (const f of [...(files || [])]) {
    const left = room - made.length;
    if (left <= 0) { note = note || `最多 ${room} 張，多的沒有放進來。`; break; }
    if (gnIsPdf(f)) {
      const r = await gnPdfToImages(f, left);
      made.push(...r.images);
      if (r.pages > r.images.length) note = `「${f.name}」共 ${r.pages} 頁，這次只讀了前 ${r.images.length} 頁（一次最多 ${room} 張）；其餘的可以分次再傳。`;
    } else if (/^image\//.test(f.type || '')) {
      made.push(Object.assign(await gnFileToImage(f), { name: f.name }));
    } else {
      note = note || `「${f.name}」不是照片或 PDF，已略過。`;
    }
  }
  return { made, note };
}


/* ══ 📸 v516 拍考卷照片 → 變成互動版 ═══════════════════════════════════════
   Alan 手上有一疊考過的 Formative。v515 做好了「考卷」這個容器，這裡把紙變成資料。
   讀照片的機制沿用 v428~v430（一張一個請求、同時送、壞一頁只少一頁）。
   ⭐ 讀完的校稿檢查直接用 examWarnings()——跟老師手打考卷吃同一組檢查，不另外寫一份。
   🔴 這些照片上滿滿都是學生的手寫答案與老師的紅筆，而且有名字跟分數。
     提示詞已經寫明「只讀印刷的、不要抓姓名與分數」，但校稿頁還是把讀到的東西
     整個攤開讓 Alan 看過再存。 */

/* ══ 💬 v517 用講的就好 ════════════════════════════════════════════════════
   Alan：「我用對話的他就可以幫我生成 單字 文法 word study reading comprehension…
          我都有所有模板了對吧？應該很容易做到」

   ⭐ 他說得對，所以這裡**一行出題邏輯都沒有**。它只做兩件事：
     ① 聽懂要做哪一件事、把參數抓出來（data.js 的 aiRouteCommand，程式再驗一次）
     ② 打開**現成的那個視窗**並且填好
   出題、校稿、存檔走的全是舊路。
   🔴 它不會自己存——中間一定有一張確認卡（週次是整個年級共用一份文件）。 */

/* v518：出完的題目攤出來給 Alan 看——他說「檢查沒問題」才存。
   ⚠ 不是完整校稿頁（那在各自的視窗裡），是「夠他判斷方向對不對」的份量：
     每個單元幾題、前兩題長什麼樣。方向錯的話重出一份比校稿快。 */
function AskPreview({ items }) {
  const [open, setOpen] = useS({});
  const peek = (it) => {
    const q = it.questions || it.saQuestions || [];
    if (q.length) return q.slice(0, 2).map(x => x.q || x.question).filter(Boolean);
    if ((it.cards || []).length) return it.cards.slice(0, 4).map(c => `${c.term}${c.zh ? ' — ' + c.zh : ''}`);
    if ((it.pairs || []).length) return it.pairs.slice(0, 2).map(p => `${p.q || p.word} → ${p.a || p.answer || ''}`);
    if ((it.defPairs || []).length) return it.defPairs.slice(0, 2).map(p => `${p.word} — ${p.def}`);
    if ((it.spellWords || []).length) return [it.spellWords.slice(0, 6).map(w => w.term || w).join('、')];
    if ((it.sections || []).length) return it.sections.flatMap(sc =>
      (sc.parts || []).map(pt => `${sc.name || ''}｜${pt.title || ''}（${pt.pts} 分）`)).slice(0, 6);
    if (it.passage) return [String(it.passage).slice(0, 120) + '…'];
    if ((it.steps || []).length) return it.steps.slice(0, 3).map(x => x.title || x.text || x.kind).filter(Boolean);
    if ((it.circleQuestions || []).length) return it.circleQuestions.slice(0, 2).map(q => q.sentence).filter(Boolean);
    if ((it.sortWords || []).length) return [it.sortWords.slice(0, 8).map(w => w.word || w.term || w).join('、')];
    return [];
  };
  /* 考卷有自己的校稿檢查（配分對不對、圈幾個、答案在不在詞庫裡）——
     那些比「前兩題長什麼樣」重要得多，要擺在最前面。 */
  const warn = [].concat(...items.map(it => it._warn || []));
  return (
    <div className="ask-prev">
      <div className="ask-prev-h">出好了：<b>{items.length}</b> 個單元</div>
      {warn.length > 0 && (
        <div className="ask-prev-warn">{warn.map((w, i) => <div key={i}>⚠ {w}</div>)}
          <em>存起來之後在「編輯單元」裡可以直接改。</em></div>
      )}
      {items.map((it, i) => {
        const n = window.getQuizItemTotal ? window.getQuizItemTotal(it) : 0;
        const lines = peek(it);
        return (
          <div className="ask-prev-it" key={i}>
            <button className="ask-prev-t" onClick={() => setOpen(o => ({ ...o, [i]: !o[i] }))}>
              <i>{(window.QM_TYPE_ICO || {})[it.type] || '•'}</i>
              <b>{it.title}</b>
              <span>{n} 題</span>
              <em>{open[i] ? '⌃' : '⌄'}</em>
            </button>
            {open[i] && lines.length > 0 && (
              <ul className="ask-prev-q">{lines.map((l, k) => <li key={k}>{l}</li>)}</ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* v518（Alan：「他要先回答我檢查沒問題，確定這些題目沒問題，我就會說幫我直接出出來」）：
   確認卡按下去之後**直接在這裡出題**，把題目攤出來給他看，他說「存」才存。
   ⚠ 兩段確認是故意的：第一段確認「要做什麼」，第二段確認「題目對不對」。
     中間真的會花錢跑 AI，但不會動到他的課程——存是最後一步。 */
function AskPanel({ open, categories, roster, catalog, grade, redeemReqs, briefing, briefBusy, onRefreshBriefing, briefMuted, onToggleBriefMute, onBriefGo, onOpenRedeems, onClose, onRun, onGenerate, onSave }) {
  const [msgs, setMsgs] = useS([]);          // { me, text, plan?, images? }
  const [text, setText] = useS('');
  const [imgs, setImgs] = useS([]);
  const [busy, setBusy] = useS(false);
  /* v611 等超過 12 秒就說明原因（代理被導到連不出去的機房時會重試好幾十秒，以前只看到「在想…」一直轉） */
  const [slow, setSlow] = useS(false);
  useE(() => { if (!busy) { setSlow(false); return; } const t = setTimeout(() => setSlow(true), 12000); return () => clearTimeout(t); }, [busy]);
  const [gen, setGen] = useS({});        // i → { busy, label, items, err }
  const fileRef = React.useRef(null);
  const endRef = React.useRef(null);
  useE(() => { if (endRef.current) try { endRef.current.scrollIntoView({ block: 'end' }); } catch (e) {} }, [msgs, busy]);
  /* v683：打開面板時，還沒有簡報（例如靜音沒自動講）就現在算一份——他自己打開就是想看，不算打擾。 */
  useE(() => { if (open && !briefing && !briefBusy && onRefreshBriefing) onRefreshBriefing(); }, [open]);
  /* v751：「出題給我看」出好、還沒按「存進本週」的也留底（照片不存，太大） */
  const unsaved = Object.keys(gen).filter(i => gen[i] && gen[i].items && !(msgs[i] || {}).saved);
  const keep = useGenKeep('ask', { open: true, has: unsaved.length > 0,
    busy: Object.keys(gen).some(i => gen[i] && gen[i].busy),
    title: unsaved.length ? (((msgs[unsaved[0]] || {}).plan || {}).title || (gen[unsaved[0]].items[0] || {}).title || '小助手出的題目') : '',
    data: { msgs: msgs.map(m => ({ ...m, images: undefined, plan: m.plan ? { ...m.plan, images: [] } : undefined })),
            gen: unsaved.reduce((a, i) => (a[i] = gen[i], a), {}) },
    apply: (d) => {
      const at = msgs.length;
      setMsgs(m => m.concat(d.msgs || []));
      setGen(x => Object.keys(d.gen || {}).reduce((a, i) => (a[at + (+i)] = d.gen[i], a), { ...x }));
    } });
  if (!open) return null;

  const addFiles = async (files) => {
    const room = 4 - imgs.length;
    if (room <= 0 || !(files || []).length) return;
    try {
      const { made, note } = await gnFilesToImages(files, room);      // v562：照片與 PDF 都收
      setImgs(v => v.concat(made).slice(0, 4));
      /* 超過的頁數不要默默丟掉——用一則系統訊息告訴他 */
      if (note) setMsgs(m => m.concat([{ me: false, text: '⚠ ' + note }]));
    } catch (e) {
      setMsgs(m => m.concat([{ me: false, text: '⚠ 這個檔案讀不進來——PDF 請確認沒有密碼、不是壞檔，或改傳照片。' }]));
    }
  };

  const send = async () => {
    const t = text.trim();
    if ((!t && !imgs.length) || busy) return;
    const shots = imgs.slice();
    setMsgs(m => m.concat([{ me: true, text: t || '（圖片）', images: shots }]));
    setText(''); setImgs([]); setBusy(true);
    const plan = await window.aiRouteCommand({
      text: t, images: shots.map(i => ({ media_type: i.media_type, data: i.data })),
      categories, roster, catalog: catalog ? catalog() : '',
      history: msgs.slice(-4).map(m => ({ me: m.me, text: m.text })),
    });
    setBusy(false);
    await respond(plan, t, shots);
  };

  /* v592：路由器回來之後怎麼回應——抽出來，因為「你是說…？」點選後要走同一條路。 */
  const respond = async (plan, t, shots) => {
    /* ⚠ 照片要留給產生器用——文法與考卷是直接拿原圖再讀一次，
       不是靠路由器轉述（轉述會掉細節，而且題目要照原文）。 */
    plan.images = shots;
    plan.userText = t;   // 點選「你是說…」之後要用原本那句話（查詢那邊會看有沒有提到「提醒」）
    /* v547 🔎 查詢是「直接回答」，不是開畫面，也不用確認卡（它什麼都不會動）。
       ⚠ 數字全由程式算（askQueryAnswer 用的是後台總覽同一支 buildWeeklyReport），
         AI 只選 qtype。讀資料要一點時間，先放一則「查詢中」讓他知道有在動。 */
    if (plan.intent === 'query' && window.askQueryAnswer) {
      setMsgs(m => m.concat([{ me: false, text: '好，我查一下…', pending: true }]));
      let ans;
      try {
        const data = await window.askLoadQueryData();
        ans = window.askQueryAnswer(plan, { roster, students: data.students, gradeData: data.gradeData,
                                            stars: data.stars, redeems: data.redeems,
                                            currentWeekId: window.dashCurrentWeekId });
      } catch (e) { ans = { head: '查詢失敗，等一下再問一次。', rows: [], foot: '' }; }
      /* ⚠ 他一句話裡常常「查＋做」一起講（「誰沒做完，順便提醒他們」）。
         查的這一半我做得到，做的那一半（提醒）聊天室還不會——
         如果什麼都不說，他會以為已經提醒了（安靜地少做一半是最難發現的）。 */
      if (/提醒|催|通知|傳給|發給/.test(t)) {
        ans.foot = (ans.foot ? ans.foot + '\n' : '') + '你也提到要提醒——再跟我說一句「提醒這週沒做完的人」，我幫你把人選好（送出由你按）。';
      }
      setMsgs(m => m.filter(x => !x.pending).concat([{ me: false, text: ans.head, answer: ans }]));
      return;
    }
    setMsgs(m => m.concat([{ me: false, text: plan.intent === 'unknown' ? (plan.ask || '我不太確定你要做哪一件事。') : (plan.say || ''), plan }]));
  };

  const JOBS = window.ASK_JOBS || {};
  return ReactDOM.createPortal(
    <div className="ask-wrap">
      <div className="ask-head">
        <b>💬 跟我說一句話</b>
        <span className="ask-head-r">
          {onToggleBriefMute && (
            <button className={'ask-head-mute' + (briefMuted ? ' muted' : '')} onClick={onToggleBriefMute}
              title={briefMuted ? '靜音中：不會自己講話。點一下恢復開機簡報' : '會在開機時簡報。點一下靜音（在外面不想被打擾）'}>
              {briefMuted ? '🔕 靜音中' : '🔔 會主動講'}
            </button>
          )}
          <button className="modal-close" onClick={onClose}><Icon name="close" size={14}/></button>
        </span>
      </div>

      <div className="ask-body">
        {/* v681（Alan：「我覺得可以提醒到我的小助手」）：學生按「兌換」→ 小助手第一句就先跟你講。
            不算聊天紀錄（msgs），所以不會被「清掉對話」帶走，處理完自己就消失。 */}
        {/* v683（Alan：「像 Jarvis 一樣」）：今日簡報——每一行點開看是誰、多少。只讀資料，不會動任何東西。 */}
        {(briefing || briefBusy) && (
          <div className="ask-row">
            <div className="ask-bub ask-brief">
              <div className="ask-brief-top">
                <b>📋 今日簡報</b>
                <button className="ask-brief-refresh" disabled={briefBusy} onClick={() => onRefreshBriefing && onRefreshBriefing()}>{briefBusy ? '讀取中…' : '↻ 重讀'}</button>
              </div>
              {briefBusy && !briefing && <div className="ask-brief-empty">我看一下全班的資料…</div>}
              {briefing && briefing.todo === 0 && !(redeemReqs || []).length && (
                <div className="ask-brief-empty">今天沒有要你處理的事 🎉</div>
              )}
              {briefing && briefing.lines.filter(l => l.key !== 'redeems').map(l => (
                <details key={l.key} className="ask-brief-line">
                  <summary>{l.ico} {l.text}</summary>
                  <ul>
                    {l.rows.slice(0, 8).map((r, i) => <li key={i} className={r.tone || ''}><b>{r.name}</b>　{r.text}</li>)}
                    {l.rows.length > 8 && <li>…還有 {l.rows.length - 8} 筆</li>}
                  </ul>
                  {l.go && onBriefGo && <button className="ask-redeem-go" onClick={() => onBriefGo(l.go)}>{l.key === 'yesterday' ? '看總覽 →' : '去處理 →'}</button>}
                </details>
              ))}
            </div>
          </div>
        )}
        {(redeemReqs || []).length > 0 && (
          <div className="ask-row">
            <div className="ask-bub ask-redeem">
              <b>📬 有 {redeemReqs.length} 位同學在等你兌換：</b>
              <ul>
                {redeemReqs.slice(0, 5).map(r => (
                  <li key={r.id}>{r.name || r.email} → {r.emoji ? r.emoji + ' ' : ''}{r.itemName}（{Number(r.cost).toLocaleString()}🌟）</li>
                ))}
                {redeemReqs.length > 5 && <li>…還有 {redeemReqs.length - 5} 筆</li>}
              </ul>
              <button className="ask-redeem-go" onClick={onOpenRedeems}>去處理 →</button>
            </div>
          </div>
        )}
        <GenKeepBar keep={keep}/>
        {!msgs.length && (
          <div className="ask-hello">
            <p>直接說你想做什麼，或把單字表／文章／作業照片丟進來。</p>
            {/* v549（Alan：「小助手打開來不要再呈現這些建議，我自己會打，太亂了」）
                範例句整塊拿掉——現在會做的事收在下面那個「我現在會做這 N 件事」裡（預設收起來）。 */}
            {/* v531：把「現在我做得到哪些事」直接列出來。
                ⚠ 這是從 ASK_JOBS 撈的，不是另外手寫一份——手寫的那份一定會跟實際的走鐘。 */}
            <details className="ask-can">
              <summary>我現在會做這 {Object.keys(JOBS).length} 件事</summary>
              <ul>{Object.keys(JOBS).map(k => (
                <li key={k}>{JOBS[k].ico} {JOBS[k].zh}</li>
              ))}</ul>
            </details>
          </div>
        )}

        {msgs.map((m, i) => (
          <div className={'ask-row' + (m.me ? ' me' : '')} key={i}>
            <div className="ask-bub">
              {m.images && m.images.length > 0 && (
                <div className="ask-thumbs">{m.images.map((im, k) => <img key={k} src={im.preview} alt=""/>)}</div>
              )}
              <span>{m.text}</span>
              {/* v592 打錯字：列出長得像的名字，點一下就用那個重新跑一次（不替他選） */}
              {m.plan && m.plan.dym && !m.dymDone && (
                <div className="ask-dym">
                  {m.plan.dym.options.map(o => (
                    <button key={o} type="button" className="btn" onClick={async () => {
                      setMsgs(x => x.map((y, k) => k === i ? { ...y, dymDone: true } : y)
                        .concat([{ me: true, text: o }]));
                      const raw = { ...m.plan.dym.raw, [m.plan.dym.field]: o };
                      const p2 = window.askVerify(raw, { categories, roster, nImages: (m.plan.images || []).length });
                      await respond(p2, m.plan.userText || '', m.plan.images || []);
                    }}>{o}</button>
                  ))}
                </div>
              )}
              {/* v547 🔎 答案：一列一個人／一項，顏色只表示狀態（紅＝完全沒做、橘＝做一半、綠＝OK） */}
              {m.answer && (m.answer.rows || []).length > 0 && (
                <ul className="ask-ans">
                  {m.answer.rows.map((r, k) => (
                    <li key={k} className={r.tone ? 'tone-' + r.tone : ''}>
                      <b>{r.name}</b><span>{r.text}</span>
                    </li>
                  ))}
                </ul>
              )}
              {m.answer && m.answer.foot && <div className="ask-ans-foot">{m.answer.foot}</div>}
              {/* 確認卡：它要做什麼，一清二楚，按了才會動 */}
              {m.plan && m.plan.intent !== 'unknown' && m.plan.intent !== 'query' && (() => {
                const J = JOBS[m.plan.intent] || {};
                return (
                  <div className="ask-plan">
                    <div className="ask-plan-h"><i>{J.ico}</i><b>{J.zh}</b></div>
                    <ul>
                      {m.plan.title && <li>標題：<b>{m.plan.title}</b></li>}
                      {m.plan.topic && <li>主題：<b>{m.plan.topic}</b></li>}
                      {m.plan.student && <li>學生：<b>{m.plan.student}</b></li>}
                      {m.plan.intent === 'redeem' && (
                        <li>處理：<b>{m.plan.all ? '全部待兌換' : [m.plan.student, m.plan.item].filter(Boolean).join(' 的 ') || '等你確認的那一筆'}</b></li>
                      )}
                      {m.plan.words.length > 0 && (
                        <li>單字 <b>{m.plan.words.length}</b> 個：{m.plan.words.slice(0, 10).map(w => w.term).join('、')}
                          {m.plan.words.length > 10 ? '…' : ''}</li>
                      )}
                      {/* v543：上課紀錄要讓他**看到會填進去的內容**，
                          不要只寫「文字 87 字」——他要確認的就是這一段。 */}
                      {m.plan.text && (m.plan.intent === 'lesson'
                        ? <li>這次上了什麼：<b className="ask-plan-did">{m.plan.text}</b></li>
                        : <li>文字 <b>{m.plan.text.length}</b> 字</li>)}
                    </ul>
                    {(() => {
                      const g = gen[i] || {};
                      /* v519：五種都能在這裡做完了（剩下兩種住在後台，照樣是開後台指路）。 */
                      const canHere = !!onGenerate
                        && ['vocab', 'reading', 'wordstudy', 'grammar', 'exam'].indexOf(m.plan.intent) >= 0;
                      if (m.saved) return <div className="ask-done">✅ 已經存進本週了{m.hw ? `，而且設成作業（${m.hw} 到期）` : ''}</div>;
                      if (m.done) return <div className="ask-done">{m.plan.intent === 'lesson'
                        ? '✅ 已經開好那一堂，內容也填進去了——功課與下次進度按 🪄 擬草稿'
                        : '✅ 開好了，接下來照原本的流程走'}</div>;
                      if (g.items) {
                        /* 📌 v521：出完順手指派。預設開著（他每次都要設），日期可以直接改。
                           ⚠ 他如果說「先不要指派」，路由器會給 due: 'none'，這裡就預設關掉。 */
                        const noAssign = m.plan.due === 'none';
                        const hw = g.hw !== undefined ? g.hw
                          : (noAssign ? '' : (window.askDueDate(m.plan.due) || window.askDueDefault()));
                        return (
                        <>
                          <AskPreview items={g.items}/>
                          <div className="ask-hw">
                            <label>
                              <input type="checkbox" checked={!!hw}
                                onChange={e => setGen(x => ({ ...x, [i]: { ...g,
                                  hw: e.target.checked ? (window.askDueDate(m.plan.due) || window.askDueDefault()) : '' } }))}/>
                              設成這週作業
                            </label>
                            {hw && (
                              <input type="date" value={hw}
                                onChange={e => setGen(x => ({ ...x, [i]: { ...g, hw: e.target.value } }))}/>
                            )}
                            {hw ? <em>{hw} 到期</em> : <em>只建立，不設作業</em>}
                          </div>
                          <div className="ask-plan-btn">
                            <button className="btn primary" onClick={() => {
                              if (onSave(g.items, m.plan, hw) === false) return;
                              if (unsaved.length <= 1) keep.done();
                              setMsgs(x => x.map((y, k) => k === i ? { ...y, saved: true, hw } : y));
                            }}>就這些，存進本週</button>
                            <button className="btn ghost" onClick={() => {
                              setGen(x => ({ ...x, [i]: {} }));
                            }}>↻ 重出一份</button>
                          </div>
                        </>
                        );
                      }
                      if (g.busy) return <div className="ask-gen">⏳ {g.label || '出題中…'}</div>;
                      return (
                        <div className="ask-plan-btn">
                          {canHere && (
                            <button className="btn primary" onClick={async () => {
                              setGen(x => ({ ...x, [i]: { busy: true, label: '出題中…' } }));
                              try {
                                const items = await onGenerate(m.plan, (label) =>
                                  setGen(x => ({ ...x, [i]: { busy: true, label } })));
                                if (!items || !items.length) throw new Error('這次沒有出出任何題目。');
                                setGen(x => ({ ...x, [i]: { items } }));
                              } catch (e) {
                                setGen(x => ({ ...x, [i]: {} }));
                                setMsgs(y => y.concat([{ me: false, text: '出題失敗：' + (e.message || '再試一次') }]));
                              }
                            }}>出題給我看</button>
                          )}
                          <button className={'btn ' + (canHere ? 'ghost' : 'primary')} onClick={() => {
                            setMsgs(x => x.map((y, k) => k === i ? { ...y, done: true } : y));
                            onRun(m.plan);
                          }}>{canHere ? '我自己開視窗調' : '就這樣做'}</button>
                          <span>{canHere ? '出完給你看過，你說存才存'
                            : m.plan.intent === 'redeem' ? '按下去只會先列出要做的事（誰、什麼、扣多少），你再按「確定」才會扣點'
                            : '它不會自己存，打開之後你還能改'}</span>
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}
            </div>
          </div>
        ))}
        {busy && <div className="ask-row"><div className="ask-bub"><span className="ask-dots">{slow ? '連線被擋了，還在重試…（AI 代理偶爾會被導到連不出去的機房，不是你的指令有問題；等一下或再送一次）' : '在想…'}</span></div></div>}
        <div ref={endRef}/>
      </div>

      <div className="ask-foot">
        {imgs.length > 0 && (
          <div className="ask-thumbs pend">
            {imgs.map((im, i) => (
              <span key={i}><img src={im.preview} alt=""/>
                <button onClick={() => setImgs(v => v.filter((_, k) => k !== i))}>✕</button></span>
            ))}
          </div>
        )}
        <div className="ask-input">
          <button className="ask-clip" title="加照片或 PDF" disabled={imgs.length >= 4}
            onClick={() => fileRef.current && fileRef.current.click()}>📎</button>
          <input ref={fileRef} type="file" accept="image/*,application/pdf,.pdf" multiple style={{ display: 'none' }}
            onChange={e => { addFiles(e.target.files); e.target.value = ''; }}/>
          <textarea rows={2} value={text} placeholder="例如：這課單字幫我出一份，然後把單字表貼在下面"
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}/>
          <button className="btn primary ask-send" disabled={busy || (!text.trim() && !imgs.length)} onClick={send}>送出</button>
        </div>
      </div>
    </div>, document.body);
}

/* v765 🔴 考卷大題的內容框：打字時框裡要留著「正在打的原文」。
   以前每按一個鍵就「解析成資料 → 再組回文字」塞回框裡：行尾的空白被修掉、新的一行是空的被丟掉、
   游標跳到最後面 → 等於不能用打字改考卷。
   只有內容從別的地方換掉（換題型、整份貼上、刪掉前面的大題）才改用資料組出來的文字。 */
function ExamPartBox({ pt, onPatch, ...rest }) {
  const canon = (p) => p.kind + '\n' + (window.examPartText ? window.examPartText(p) : '');
  const now = canon(pt);
  const [raw, setRaw] = useS(() => now.slice(now.indexOf('\n') + 1));
  const mine = React.useRef(now);
  const same = now === mine.current;
  return (
    <textarea {...rest} value={same ? raw : now.slice(now.indexOf('\n') + 1)}
      onChange={e => {
        const t = e.target.value, patch = window.examParsePart(pt.kind, t);
        mine.current = canon({ ...pt, ...patch });
        setRaw(t); onPatch(patch);
      }}/>
  );
}

/* v766 🔴 「打字 → 解析成資料 → 再組回文字塞回框裡」的輸入框共用這一個。
   以前：句子框每按一個鍵就 split/filter 再 join——空白、逗號、新的一行在還沒接上下一個字之前就被吃掉，
   游標跳到最後（排順序、字塊句子、Word Bank、規則筆記的 JSON 都是）。
   做法：框裡留「正在打的原文」；canon＝現在資料組出來的文字，toCanon(t)＝打了 t 之後資料會組出來的文字。
   兩者一樣＝資料是我們自己改的，框照原文；不一樣（換單元、重新產生、別處改了）才改顯示資料。 */
function SyncedField({ canon, toCanon, onText, multiline, ...rest }) {
  const [raw, setRaw] = useS(canon);
  const last = React.useRef(canon);
  const Tag = multiline ? 'textarea' : 'input';
  return (
    <Tag {...rest} value={canon === last.current ? raw : canon}
      onChange={e => { const t = e.target.value; last.current = toCanon(t); setRaw(t); onText(t); }}/>
  );
}
const _scWords = (t) => String(t).split(/\s+/).filter(Boolean);
const _scBank = (t) => String(t).split(/[,、\n\t]+/).map(x => x.trim()).filter(Boolean);

const EXS_MAX = 15;   // v764 拍考卷一次最多幾頁（Alan：8 頁不夠）。⚠ aiReadExamSheet 裡的上限要一起改

function ExamScanModal({ open, categories, defaultCat, defaultGrade, onClose, onCreate }) {
  const [nudgeCls, nudge] = useModalNudge();
  const [imgs, setImgs]   = useS([]);
  const [busy, setBusy]   = useS(false);
  const [prog, setProg]   = useS([0, 0]);
  const [err, setErr]     = useS('');
  const [got, setGot]     = useS(null);     // { item, skipped, missed, warnings }
  const [cat, setCat]     = useS(defaultCat || 'reading');
  const fileRef = React.useRef(null);

  useE(() => { if (open) { setImgs([]); setGot(null); setErr(''); setBusy(false); setCat(defaultCat || 'reading'); } }, [open]);
  const keep = useGenKeep('examscan', { open, has: !!got, busy: busy === true,
    title: (got && got.item && got.item.title) || '拍考卷', data: { got, cat },
    apply: (d) => { setCat(d.cat); setGot(d.got); setErr(''); } });
  if (!open) return null;

  const addFiles = async (files) => {
    const room = EXS_MAX - imgs.length;
    if (!(files || []).length) return;
    if (room <= 0) { setErr(`最多 ${EXS_MAX} 張，先刪掉幾張再加。`); return; }
    setErr(''); setBusy('pdf');
    try {
      const { made, note } = await gnFilesToImages(files, room);   // v562：照片與 PDF（每頁一張）都收
      setImgs(v => v.concat(made));
      if (note) setErr(note);
      else if (!made.length) setErr('沒有讀到可用的頁面，換一個檔案試試。');
    } catch (e) {
      const m = String((e && (e.name + ' ' + e.message)) || '');
      setErr(/password/i.test(m) ? '這個 PDF 有密碼保護，讀不了——請先拿掉密碼，或改傳照片。'
        : /元件載入失敗/.test(m) ? e.message
        : '這個檔案讀不進來——PDF 可能是壞檔或不是真的 PDF，換一個試試，或改傳照片。');
    }
    setBusy(false);
  };

  const read = async () => {
    if (!imgs.length) return;
    setBusy(true); setErr(''); setGot(null);
    try {
      const r = await window.aiReadExamSheet({
        images: imgs.map(i => ({ media_type: i.media_type, data: i.data })),
        onProgress: (a, b) => setProg([a, b]),
      });
      setGot(r);
    } catch (e) { setErr(e.message || '讀不懂這幾張照片。'); }
    setBusy(false);
  };

  const save = () => {
    if (!got) return;
    const T = window.examTotals(got.item);
    if (!T.parts) { setErr('沒有讀到任何大題。'); return; }
    if (onCreate({ ...got.item, id: 'ex' + Date.now().toString(36), _cat: cat }) !== false) keep.done();
  };

  const T = got ? window.examTotals(got.item) : null;

  return ReactDOM.createPortal(
    <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) nudge(); }}>
      <div className={'modal wide ' + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>📸 拍考卷 <em>→ 互動版</em></h3>
          <button className="modal-close" onClick={() => keep.close(onClose)}><Icon name="close" size={14}/></button>
        </div>
        <div className="modal-body">
          <GenKeepBar keep={keep}/>

          {/* ① 選照片。v765：讀完就收起來——不然校稿要先捲過一整面縮圖（按「重讀」會回來） */}
          {!got && <div className="field">
            <label className="field-label">考卷照片或 PDF（一頁一張，最多 {EXS_MAX} 頁）</label>
            <div className="exs-shots">
              {imgs.map((im, i) => (
                <div className="exs-shot" key={i}>
                  <img src={im.preview} alt={`第 ${i + 1} 張`}/>
                  <i className="exs-no">{i + 1}</i>
                  <button type="button" aria-label={`刪掉第 ${i + 1} 張`} disabled={!!busy}
                    onClick={() => setImgs(v => v.filter((_, k) => k !== i))}>✕</button>
                </div>
              ))}
              {imgs.length < EXS_MAX && (
                <button className="exs-add" disabled={!!busy} onClick={() => fileRef.current && fileRef.current.click()}>
                  ＋<span>{busy === 'pdf' ? '轉換中…' : '加照片／PDF'}</span>
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*,application/pdf,.pdf" multiple style={{ display: 'none' }}
              onChange={e => { addFiles(e.target.files); e.target.value = ''; }}/>
            <div className="field-help">
              <b>也可以直接選 PDF</b>（每一頁會變成一張）。照片要整頁入鏡、拍正一點。<b>學生寫的答案與老師的紅筆不會被讀進去</b>——
              它讀的是印刷的題目，姓名與分數也不會存。
            </div>
          </div>}

          {err && <div className="exs-err">⚠ {err}</div>}

          {!got && (
            <button className="btn primary exs-go" disabled={!imgs.length || busy} onClick={read}>
              {busy === 'pdf' ? '檔案轉換中…' : busy ? `讀取中… ${prog[0]}/${prog[1]} 張` : imgs.length ? `讀這 ${imgs.length} 張` : '先加幾張照片'}
            </button>
          )}
          {!got && busy === true && (
            <p className="exs-wait">字多的頁面一張要半分鐘左右，{imgs.length} 張大約 {Math.max(1, Math.ceil(imgs.length / 4 * 0.5))}～{Math.max(2, Math.ceil(imgs.length / 4))} 分鐘。讀的時候讓這個網頁開著，不要讓 iPad 鎖屏。</p>
          )}

          {/* ② 校稿 */}
          {got && (
            <>
              <div className="exs-sum">
                <b>{got.item.title}</b>
                <span className={T.total === 100 ? 'ok' : ''}>
                  {T.sections} 區 · {T.parts} 大題 · 合計 {T.total} 分（自動 {T.auto}／老師改 {T.manual}）
                </span>
              </div>

              {got.missed.length > 0 && (
                <div className="exs-warn">📄 這幾張沒讀出東西：{got.missed.join('、')}——可以單獨再拍一次補上。</div>
              )}
              {got.skipped.length > 0 && (
                <div className="exs-warn skip">
                  ⏭ 這幾大題網站還做不出來，先跳過了：
                  <ul>{got.skipped.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              )}
              {got.warnings.length > 0 && (
                <div className="exs-warn bad">
                  {got.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
                  <em>存起來之後在「編輯單元」裡可以直接改。</em>
                </div>
              )}

              {/* 讀到什麼就攤開什麼——Alan 要看過才存 */}
              {(got.item.sections || []).map((sc, si) => (
                <div className="exs-sec" key={si}>
                  <div className="exs-sec-h"><b>{sc.name || `Section ${si + 1}`}</b>{sc.pct ? <span>({sc.pct}%)</span> : null}</div>
                  {(sc.parts || []).map((pt, pi) => (
                    <div className="exs-part" key={pi}>
                      <div className="exs-part-h">
                        <i>{(window.EXAM_KINDS[pt.kind] || {}).zh}</i>
                        <b>{pt.title || '（沒讀到標題）'}</b>
                        <span>{pt.pts} 分 · {window.examPartN(pt)} 題</span>
                      </div>
                      <pre className="exs-pre">{window.examPartText(pt)}</pre>
                    </div>
                  ))}
                </div>
              ))}

              {/* v765：存檔列固定在視窗下緣——17 大題的卷子，按鈕原本在八個畫面以下 */}
              <div className="exs-foot exs-bar">
                <label className="exs-cat">放到哪一類
                  <select value={cat} onChange={e => setCat(e.target.value)}>
                    {(categories || []).map(c => <option key={c.id} value={c.id}>{c.titleZh || c.title}</option>)}
                  </select>
                </label>
                <button className="btn ghost" onClick={() => { setGot(null); setErr(''); }}>↩ 重讀</button>
                <button className="btn primary" onClick={save}>存成一份考卷</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>, document.body);
}


/* ══════════════════════════════════════════════════════════════════════════
   v561 🗣 跟 AI 一來一往出大考考卷
   左：對話（他說考什麼、題目該怎麼出，AI 擬草稿、照意見改）
   右：目前的草稿——每一大題都看得到「這輪有沒有被動到」「哪裡一定要改／要你看」，
       也可以直接點 ✏️ 自己改（跟編輯單元同一個格式），不一定要靠講的。
   ⚠ 不會自己存。按「存成考卷」才進週次。 */
function ExamDraftModal({ open, categories, defaultCat, defaultGrade, brief, onClose, onCreate }) {
  const [nudgeCls, nudge] = useModalNudge();
  const [msgs, setMsgs]   = useS([]);
  const [draft, setDraft] = useS(null);
  const [notes, setNotes] = useS([]);
  const [words, setWords] = useS([]);
  const [changed, setChanged] = useS({});        // 'si_pi' → 'new' | 'edit'（這一輪被動到的）
  const [input, setInput] = useS('');
  const [busy, setBusy]   = useS(false);
  const [err, setErr]     = useS('');
  const [openKey, setOpenKey] = useS('');        // 展開的那一大題
  const [editKey, setEditKey] = useS('');        // 正在自己改的那一大題
  const [cat, setCat]     = useS(defaultCat || 'reading');
  const logRef = React.useRef(null);
  const runRef = React.useRef(0);

  const checks = React.useMemo(
    () => (draft && window.examDraftChecks) ? window.examDraftChecks(draft, words, notes) : [],
    [draft, words, notes]);

  const send = async (text) => {
    const msg = String(text == null ? input : text).trim();
    if (!msg || busy) return;
    setErr(''); setBusy(true); setInput('');
    const hist = msgs.concat([{ role: 'user', text: msg }]);
    setMsgs(hist);
    const my = ++runRef.current;
    try {
      const r = await window.aiDraftExam({ message: msg, history: msgs, draft, mustWords: words, grade: defaultGrade });
      if (my !== runRef.current) return;
      const ch = {};
      if (!r.same && r.item) {
        const oldS = (draft && draft.sections) || [];
        (r.item.sections || []).forEach((sc, si) => (sc.parts || []).forEach((pt, pi) => {
          const before = oldS[si] && oldS[si].parts && oldS[si].parts[pi];
          if (!before) ch[si + '_' + pi] = 'new';
          else if (JSON.stringify(before) !== JSON.stringify(pt)) ch[si + '_' + pi] = 'edit';
        }));
      }
      setMsgs(h => h.concat([{ role: 'ai', text: [r.reply, r.ask && ('❓ ' + r.ask)].filter(Boolean).join('\n') || '（好了）' }]));
      if (!r.same) { setDraft(r.item); setNotes(r.notes || []); setChanged(ch); }
      setWords(r.words || []);
      if ((r.dropped || []).length) setErr('這幾大題 AI 給的內容不完整，沒收進草稿：' + r.dropped.join('、') + '。可以請它再出一次。');
    } catch (e) {
      if (my !== runRef.current) return;
      setErr(e.message || 'AI 暫時連不上，再送一次試試。');
      setMsgs(h => h.slice(0, -1)); setInput(msg);
    }
    setBusy(false);
  };

  useE(() => {
    if (!open) return;
    runRef.current++;
    setMsgs([]); setDraft(null); setNotes([]); setWords([]); setChanged({}); setInput('');
    setBusy(false); setErr(''); setOpenKey(''); setEditKey(''); setCat(defaultCat || 'reading');
    if (brief && String(brief).trim()) setTimeout(() => send(String(brief).trim()), 0);
  }, [open]);
  useE(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [msgs, busy]);
  const keep = useGenKeep('examdraft', { open, has: !!draft, busy, title: (draft && draft.title) || '大考考卷',
    data: { msgs, draft, notes, words, cat },
    apply: (d) => { runRef.current++; setMsgs(d.msgs || []); setNotes(d.notes || []); setWords(d.words || []); setCat(d.cat);
      setChanged({}); setBusy(false); setErr(''); setDraft(d.draft); } });
  if (!open) return null;

  const T = draft && window.examTotals ? window.examTotals(draft) : null;
  const bad = checks.filter(c => c.level === 'bad');
  const chk = checks.filter(c => c.level === 'check');
  const forPart = (si, pi, level) => checks.filter(c => c.si === si && c.pi === pi && c.level === level);

  const patchPart = (si, pi, patch) => setDraft(d => ({
    ...d, sections: d.sections.map((sc, i) => i !== si ? sc : { ...sc, parts: sc.parts.map((p, k) => k !== pi ? p : { ...p, ...patch }) }),
  }));

  const save = () => {
    if (!draft || !T || !T.parts) return;
    if (bad.length && !window.confirm(`還有 ${bad.length} 個「一定要改」的地方沒處理，確定先存起來嗎？\n（存起來之後可以在編輯單元裡繼續改）`)) return;
    if (onCreate({ ...draft, id: 'ex' + Date.now().toString(36), _cat: cat }) !== false) keep.done();
  };

  const starters = [
    '幫我出一份大考考卷：這次考的單字是 ',
    '出一份完整的大考考卷（字詞 30%、詞彙 32%、閱讀 38%），我再告訴你內容',
  ];

  return ReactDOM.createPortal(
    <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) nudge(); }}>
      <div className={'modal edr-modal ' + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>🗣 跟 AI 出大考考卷 <em>→ 有配分的考卷</em></h3>
          <button className="modal-close" onClick={() => keep.close(onClose)}><Icon name="close" size={14}/></button>
        </div>
        <GenKeepBar keep={keep}/>
        <div className="edr-body">

          {/* ── 左：對話 ── */}
          <div className="edr-chat">
            <div className="edr-log" ref={logRef}>
              {!msgs.length && (
                <div className="edr-hint">
                  <b>直接跟它說這次要考什麼</b>，例如：
                  <ul>
                    <li>這次考 frail, managed, descent, barracks… 這 8 個字，文法考過去式</li>
                    <li>閱讀用下面這篇（貼文章）。選擇題 6 題、排事件順序 5 題</li>
                    <li>題目難一點／句子短一點／選項不要太像</li>
                  </ul>
                  它會擬一份草稿，<b>你再說哪裡要改</b>（「第二大題改成 6 題」「把 managed 換成 coached」），
                  也可以直接點右邊的 ✏️ 自己改。
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={'edr-msg ' + m.role}>{m.text}</div>
              ))}
              {busy && <div className="edr-msg ai edr-typing">擬稿中…（約 20～60 秒）</div>}
            </div>
            {err && <div className="exs-err">⚠ {err}</div>}
            {!msgs.length && (
              <div className="edr-starters">
                {starters.map((t, i) => <button key={i} className="btn ghost" onClick={() => setInput(t)}>{t.slice(0, 22)}…</button>)}
              </div>
            )}
            <div className="edr-input">
              <textarea rows={3} value={input} disabled={busy}
                placeholder={draft ? '哪裡要改？例如：第 2 大題只要 6 題／選擇題難一點／摘要題改成 15 分' : '這次考什麼？單字、文法、文章都可以直接貼'}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }}/>
              <button className="btn primary" disabled={busy || !input.trim()} onClick={() => send()}>
                {busy ? '…' : draft ? '改' : '出草稿'}
              </button>
            </div>
          </div>

          {/* ── 右：草稿 ── */}
          <div className="edr-draft">
            {!draft ? (
              <div className="edr-empty">草稿會出現在這裡。<br/>每一大題都會標出<b>哪裡一定要改</b>、<b>哪裡要你看過</b>。</div>
            ) : (
              <>
                <div className="exs-sum">
                  <b>{draft.title}</b>
                  <span className={T.total === 100 ? 'ok' : 'bad'}>
                    {T.sections} 區 · {T.parts} 大題 · 合計 {T.total} 分（自動 {T.auto}／老師改 {T.manual}）
                  </span>
                </div>

                {/* 🔴🟡 需要你看的地方——一眼看完 */}
                <div className={'edr-todo' + (bad.length ? ' has-bad' : '')}>
                  <div className="edr-todo-h">
                    {bad.length ? <span className="b">🔴 一定要改 {bad.length}</span> : <span className="g">✅ 程式沒查到一定要改的錯</span>}
                    <span className="y">🟡 請你看過 {chk.length}</span>
                  </div>
                  {bad.map((c, i) => <div key={'b' + i} className="edr-todo-i bad"><i>{c.at}</i>{c.why}</div>)}
                  {chk.length > 0 && (
                    <details className="edr-chk">
                      <summary>🟡 哪些地方要你確認（{chk.length}）</summary>
                      {chk.map((c, i) => <div key={'c' + i} className="edr-todo-i"><i>{c.at}</i>{c.why}</div>)}
                    </details>
                  )}
                </div>

                {(draft.sections || []).map((sc, si) => (
                  <div className="exs-sec" key={si}>
                    <div className="exs-sec-h"><b>{sc.name || `Section ${si + 1}`}</b>{sc.pct ? <span>({sc.pct}%)</span> : null}</div>
                    {(sc.parts || []).map((pt, pi) => {
                      const key = si + '_' + pi;
                      const b = forPart(si, pi, 'bad'), y = forPart(si, pi, 'check');
                      const isOpen = openKey === key;
                      return (
                        <div className={'exs-part edr-part' + (b.length ? ' has-bad' : '')} key={key}>
                          <div className="exs-part-h">
                            <i>{(window.EXAM_KINDS[pt.kind] || {}).zh}</i>
                            <b>{pt.title || '（沒有標題）'}</b>
                            <span>{pt.pts} 分 · {window.examPartN(pt)} 題</span>
                            {changed[key] && <em className={'edr-tag ' + changed[key]}>{changed[key] === 'new' ? '新' : '這輪改過'}</em>}
                            {b.length > 0 && <em className="edr-tag bad">🔴 {b.length}</em>}
                            {y.length > 0 && <em className="edr-tag chk">🟡 {y.length}</em>}
                          </div>
                          <div className="edr-part-btns">
                            <button onClick={() => setOpenKey(isOpen ? '' : key)}>{isOpen ? '收起' : '看題目'}</button>
                            <button onClick={() => { setOpenKey(key); setEditKey(editKey === key ? '' : key); }}>✏️ 自己改</button>
                            <button onClick={() => setInput(`第 ${si + 1} 區的「${(pt.title || '').slice(0, 30)}」：`)}>💬 請 AI 改這題</button>
                          </div>
                          {isOpen && (editKey === key ? (
                            <textarea className="edr-edit" rows={10}
                              defaultValue={window.examPartText(pt)}
                              onBlur={e => patchPart(si, pi, window.examParsePart(pt.kind, e.target.value))}/>
                          ) : (
                            <>
                              {pt.readText && <pre className="exs-pre edr-read">{pt.readText}</pre>}
                              <pre className="exs-pre">{window.examPartText(pt)}</pre>
                            </>
                          ))}
                          {isOpen && (b.length > 0 || y.length > 0) && (
                            <div className="edr-part-why">
                              {b.map((c, i) => <div key={'b' + i} className="bad">🔴 {c.why}</div>)}
                              {y.map((c, i) => <div key={'y' + i}>🟡 {c.why}</div>)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}

                <div className="edr-foot">
                  <label>放到哪一類
                    <select value={cat} onChange={e => setCat(e.target.value)}>
                      {(categories || []).map(c => <option key={c.id} value={c.id}>{c.titleZh || c.title}</option>)}
                    </select>
                  </label>
                  <button className="btn primary" onClick={save}>存成考卷</button>
                </div>
                <div className="field-help">存起來之後在「編輯單元」還能繼續改；文章配圖也在那裡加。</div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>, document.body);
}

function GrammarNotesModal({ open, categories, defaultCat, defaultGrade, perStudent, roster, defaultTitle, defaultText, weekId, weekChoices, groupNamesOf, onClose, onCreate }) {
  const [nudgeCls, nudge] = useModalNudge();   // v461：點背景不關閉，只晃一下
  const [title, setTitle]   = useS('');
  const [text, setText]     = useS('');
  const [imgs, setImgs]     = useS([]);          // [{ media_type, data, preview, name }]
  const [cat, setCat]       = useS(defaultCat || 'grammar');
  const [grade, setGrade]   = useS(defaultGrade || 'g4');
  const [path, setPath]     = useS(true);      // v811：闖關路線（每一課一樣的順序）／自己挑題型
  const [tsBusy, setTsBusy] = useS(false);
  const [nMcq, setNMcq]     = useS(8);
  const [nFill, setNFill]   = useS(8);
  /* v542：一個練習最多幾題（跟一鍵出單字同一個預設值、同一條切法） */
  const [gnMaxQ, setGnMaxQ] = useS(window.QS_MAX_Q || 10);
  const [nTr, setNTr]       = useS(5);
  const [nRw, setNRw]       = useS(5);          // v429：改寫句子（例：把大小寫改對）
  const [nCircle, setNCircle] = useS(6);       // v444：找出來（在句子裡圈出名詞／動詞）
  const [nSort, setNSort]   = useS(8);         // v444：分一分（把字分到 2-4 個籃子）
  // v461（Alan：「有時候我想出兩組三組」）：找出來／分一分各自可以出 1~3 組，每組一個單元
  const [cSets, setCSets] = useS(1);
  const [sSets, setSSets] = useS(1);
  // v462：Alan 挑的四個新題型
  const [nWrite, setNWrite] = useS(0);   // ③ 造句（AI 批改）
  const [nTf, setNTf]       = useS(0);   // ② 句型轉換
  const [nOrd, setNOrd]     = useS(0);   // ① 排順序
  // v467 康橋的兩種招牌題型（2026-10-06 Alan 給了 G3/G4 真實考卷）
  const [nEdit, setNEdit] = useS(0);     // 整段改錯：段落裡種幾個錯
  const [nDiag, setNDiag] = useS(0);     // 先判斷錯誤類型再改正：幾題
  const [plan, setPlan]     = useS(null);  // ⑦ AI 判斷出來的「這是哪一類文法」
  const [planBusy, setPlanBusy] = useS(false);
  const [aiNote, setAiNote] = useS('');        // v445：這次的特別要求（直接寫給 AI）
  const [lsBusy, setLsBusy] = useS(false);      // v429：校稿頁單獨重出互動教學
  /* v442：互動教學的「AI 自動配圖」——只補還沒有圖的 learn 步驟 */
  const [lsImg, setLsImg] = useS(false);
  const autoLessonImages = async () => {
    if (!window.autoFindImage || !res || !res.lesson) return;
    setLsImg(true);
    const arr = (res.lesson.steps || []).slice();
    let got = 0;
    for (let i = 0; i < arr.length; i++) {
      const st = arr[i];
      if (!st || st.kind !== 'learn' || st.img) continue;
      try {
        const url = await window.autoFindImage(st.imgHint || (st.examples && st.examples[0] && st.examples[0].en) || '');
        if (url) { arr[i] = { ...st, img: url }; got++; }
      } catch (e) { /* 這一步找不到就跳過 */ }
    }
    setRes(r => ({ ...r, lesson: { ...r.lesson, steps: arr } }));
    setLsImg(false);
    if (!got) setErr('圖庫這次沒找到合適的圖——可以改一下「建議的情境圖」關鍵字，或自己上傳。');
  };
  const runRef = React.useRef(0);               // v429：失敗之後，還在跑的請求不准再把「處理中…」叫回來
  const [busy, setBusy]     = useS(null);        // { done, total, label }
  const [err, setErr]       = useS('');
  const [res, setRes]       = useS(null);        // { sheet, lesson, mcq, fill, tr }
  const [tab, setTab]       = useS('lesson');
  const [assign, setAssign] = useS(true);
  const [due, setDue]       = useS('');
  const [who, setWho]       = useS([]);
  const fileRef = React.useRef(null);

  useE(() => {
    if (!open) return;
    setPath(!!window.GrammarPath); setTsBusy(false);
    setTitle(defaultTitle || ''); setText(defaultText || '');   /* v474：原本的教學重點先填好 */ setImgs([]); setCat(defaultCat || 'grammar'); setGrade(defaultGrade || 'g4');   // v454
    setNMcq(8); setNFill(8); setNTr(5); setNRw(5); setBusy(null); setErr(''); setRes(null); setTab('lesson'); setLsBusy(false);
    runRef.current++;
    setAssign(true); setWho([]);
    const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
    setDue(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }, [open]);
  /* 🔴 v751：這兩個本來寫在 `if (!res) return …` 後面——題目一出好（res 有值）就多跑兩個 hook，
     React 直接整頁白掉（Minified error #310），出好的內容全沒。hook 一定要在任何 return 之前。 */
  const [ciIx, setCiIx] = useS(0);
  const [soIx, setSoIx] = useS(0);
  const dest = useDestWeek({ open, weekId, weekChoices, groupNamesOf, setDue });   // v834
  const keep = useGenKeep('grnotes', { open, has: !!res, busy: !!busy,
    title: title.trim() || (res && res.sheet && res.sheet.topic) || '文法',
    data: { path, title, text, cat, grade, aiNote, res, assign, due, who, toWeek: dest.saved, gnMaxQ },
    apply: (d) => { runRef.current++; setPath(!!d.path); setTitle(d.title); setText(d.text); setCat(d.cat); setGrade(d.grade); setAiNote(d.aiNote || '');
      setAssign(d.assign); gkDue(d.due, setDue); setWho(d.who || []); dest.restore(d.toWeek); setGnMaxQ(d.gnMaxQ); setBusy(null); setErr(''); setTab('lesson'); setCiIx(0); setSoIx(0); setRes(d.res); } });
  if (!open) return null;

  const addFiles = async (files) => {
    setErr('');
    const room = 6 - imgs.length;
    if (!(files || []).length) return;
    if (room <= 0) { setErr('最多 6 張，先刪掉幾張再加。'); return; }
    try {
      const { made, note } = await gnFilesToImages(files, room);   // v562：PDF 也收（每頁一張）
      setImgs(v => v.concat(made).slice(0, 6));
      if (note) setErr(note);
      else if (!made.length) setErr('只收照片（JPG／PNG）或 PDF。');
    } catch (e) { setErr('有檔案讀不出來，請換一個試試。'); }
  };
  const ready = (imgs.length > 0 || text.trim().length >= 20) && (path || (nMcq + nFill + nTr + nRw + nCircle + nSort) > 0);

  const gpAi = { ask: window._aiAsk, model: (typeof GN_READ_MODEL !== 'undefined' && GN_READ_MODEL) || 'claude-sonnet-5' };   // 校對和總測驗用比較強的
  const gpArgs = (sheet, pack) => ({ ...gpAi, topic: sheet.topic || title, notes: sheet.notes || text, grade, note: aiNote, caseMatters: !!(pack.caseMatters || sheet.caseMatters), pack });
  const redoTest = async () => {
    setTsBusy(true); setErr('');
    try { const t = await window.GrammarPath.makeTest(gpArgs(res.sheet, res)); setRes(r => ({ ...r, test: t.test, testFresh: t.fresh })); }
    catch (e) { setErr('總測驗這次沒有產生成功，請再按一次。'); }
    setTsBusy(false);
  };
  const run = async () => {
    const id = ++runRef.current;
    const live = () => runRef.current === id;
    setErr('');
    setBusy({ done: 0, total: 6, label: imgs.length ? '讀作業照片中（約 10 秒）' : '讀文字中' });
    try {
      // v430：照片／長文字拆成好幾段同時讀——進度條顯示讀到第幾段
      const sheet = await window.aiReadGrammarSheet({ images: imgs.map(i => ({ media_type: i.media_type, data: i.data })), text,
        onProgress: (d, t) => { if (live() && t > 1) setBusy({ done: d / t, total: 6, label: `讀作業中（${d}/${t} 段，約 10 秒）` }); } });
      if (!live()) return;
      if (!sheet.notes && !sheet.questions.length) throw new Error('照片裡讀不到教學重點或題目，請換清楚一點的照片，或直接貼文字。');
      setBusy({ done: 1, total: 6, label: `讀到了：${sheet.topic || '文法'}${(sheet.sections || []).length > 1 ? `（${sheet.sections.length} 段、${sheet.questions.length} 題）` : ''}，開始出題` });
      const pack = await window.aiMakeGrammarPack({
        topic: sheet.topic || title, topicZh: sheet.topicZh, notes: sheet.notes || text, teacherQs: sheet.questions,
        grade, nMcq, nFill, nTr, nRw, nCircle, nSort, nCircleSets: cSets, nSortSets: sSets,
        nWrite, nTf, nOrd,                                    // v462
        nEdit, nDiag,                                         // v467 康橋
        ...(path ? window.GrammarPath.COUNTS : {}),           // v811 闖關路線：題數固定
        caseMatters: !!sheet.caseMatters, teacherNote: aiNote,
        onProgress: (d, t, label) => { if (live()) setBusy({ done: 1 + d, total: 1 + t, label }); },
      });
      if (!live()) return;
      if (path) {
        setBusy({ done: 4, total: 6, label: '題目好了。正在校對答案，同時出總測驗的新題目（約 1 分鐘）' });
        Object.assign(pack, await window.GrammarPath.finish(gpArgs(sheet, pack)));
        if (!live()) return;
      }
      if (!title.trim()) setTitle(sheet.topicZh ? `${sheet.topic}（${sheet.topicZh}）` : (sheet.topic || '文法練習'));
      // 一律先開「互動教學」分頁——沒產生成功時，老師第一眼就看到提示和「🔄 重新產生」按鈕
      setRes({ sheet, ...pack }); setTab('lesson');
      // 有一部分沒出成功：其他的照樣可以用，那一部分在校稿頁可以單獨重出
      const warn = [];
      if (sheet.missed && sheet.missed.length) warn.push(`${sheet.missed.join('、')}沒有讀到（其他都讀好了），要的話可以換一張清楚的照片再出一次。`);
      if (pack.errors && pack.errors.length) warn.push(`「${pack.errors.join('、')}」這次沒有產生成功——其他的都好了，可以在校稿頁按「🔄 重新產生」。`);
      if (path && !pack.checked) warn.push('這次答案沒有校對到，請自己看一下選擇題和填空題。');
      if (warn.length) setErr(warn.join(' '));
    } catch (e) { if (live()) setErr((e && e.message) || 'AI 出題失敗，請再試一次。'); }
    if (live()) setBusy(null);
  };
  const redoLesson = async () => {
    setLsBusy(true); setErr('');
    try {
      const lesson = await window.aiMakeGrammarLesson({ topic: res.sheet.topic || title, topicZh: res.sheet.topicZh,
        notes: res.sheet.notes || text, grade, caseMatters: !!res.caseMatters, teacherNote: aiNote });
      setRes(r => ({ ...r, lesson, errors: (r.errors || []).filter(x => x !== '互動教學') }));
    } catch (e) { setErr('互動教學還是沒有產生成功，請再按一次；或先建立練習（練習就不會上鎖）。'); }
    setLsBusy(false);
  };

  // ── 校稿用的更新函式 ──
  const updStep = (i, patch) => setRes(r => ({ ...r, lesson: { ...r.lesson, steps: r.lesson.steps.map((s, j) => j === i ? { ...s, ...patch } : s) } }));
  const delStep = (i) => setRes(r => ({ ...r, lesson: { ...r.lesson, steps: r.lesson.steps.filter((_, j) => j !== i) } }));
  const upd = (key, i, patch) => setRes(r => ({ ...r, [key]: r[key].map((x, j) => j === i ? { ...x, ...patch } : x) }));
  const del = (key, i) => setRes(r => ({ ...r, [key]: r[key].filter((_, j) => j !== i) }));
  const csv = (a) => (a || []).join(' / ');
  const uncsv = (t) => String(t || '').split('/').map(x => x.trim()).filter(Boolean);

  const assignBox = () => (<>
    {dest.box(cat, (title || (res && res.sheet && res.sheet.topic) || '').trim())}
    <div className={'qs-assign' + (assign ? ' on' : '')}>
      <label className="qs-assign-head">
        <input type="checkbox" checked={assign} onChange={e => setAssign(e.target.checked)}/>
        <span>建立後<b>整組直接指派</b>（教學和全部練習一次派出去）</span>
      </label>
      {assign && (perStudent ? (
        <div className="qs-who">
          <div className="qs-who-bar">
            <span>指派給（{who.length}/{(roster || []).length}）</span>
            <button type="button" onClick={() => setWho((roster || []).map(r => r.email))}>全選</button>
            <button type="button" onClick={() => setWho([])}>全不選</button>
          </div>
          <div className="qs-who-list">
            {(roster || []).map(r => (
              <label key={r.email} className={'qs-who-item' + (who.indexOf(r.email) >= 0 ? ' on' : '')}>
                <input type="checkbox" checked={who.indexOf(r.email) >= 0}
                  onChange={e => setWho(w => e.target.checked ? w.concat(r.email) : w.filter(x => x !== r.email))}/>
                {r.name || r.email}
              </label>
            ))}
          </div>
        </div>
      ) : (
        <div className="qs-due">
          <label>截止日</label>
          <input type="date" value={due} onChange={e => setDue(e.target.value)}/>
          <span className="qs-due-n">整組會出現在學生的「今天的任務」</span>
        </div>
      ))}
    </div>
  </>);

  // ───────────────────────── 設定畫面 ─────────────────────────
  if (!res) {
    return (
      <div className="modal-backdrop" onClick={nudge}>
        <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
          <div className="modal-head">
            <h3>✏️ 出文法 <em>上傳老師的作業，一次做好教學和練習</em></h3>
            <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}><Icon name="close" size={14}/></button>
          </div>
          <div className="modal-body">
            <GenKeepBar keep={keep}/>
            <div className="field">
              <label className="field-label">老師的作業（教學 notes＋題目）</label>
              <div className={'gn-drop' + (imgs.length ? ' has' : '')}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
                onClick={() => fileRef.current && fileRef.current.click()}>
                <input ref={fileRef} type="file" accept="image/*,application/pdf,.pdf" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = ''; }}/>
                {imgs.length === 0 ? (
                  <div className="gn-drop-empty"><b>📷 點這裡選照片</b>，或把照片拖進來（最多 6 張）</div>
                ) : (
                  <div className="gn-thumbs" onClick={e => e.stopPropagation()}>
                    {imgs.map((im, i) => (
                      <div key={i} className="gn-thumb">
                        <img src={im.preview} alt={im.name || ''}/>
                        <button type="button" aria-label="移除" onClick={() => setImgs(v => v.filter((_, j) => j !== i))}>×</button>
                      </div>
                    ))}
                    {imgs.length < 6 && <button type="button" className="gn-thumb-add" onClick={() => fileRef.current && fileRef.current.click()}>＋</button>}
                  </div>
                )}
              </div>
              <textarea className="gr-passage" rows={4} placeholder="也可以直接貼文字（教學重點、題目都可以；跟照片一起用也行）"
                value={text} onChange={e => setText(e.target.value)} style={{ marginTop: 8 }}/>
            </div>
            <div className="gr-num-row">
              <div className="field">
                <label className="field-label">單元名稱（留空＝用 AI 讀到的文法名稱）</label>
                <input value={title} onChange={e => setTitle(e.target.value)} placeholder="例：There is / There are"/>
              </div>
              <div className="field">
                <label className="field-label">年級</label>
                <select value={grade} onChange={e => setGrade(e.target.value)}>
                  {['g1','g2','g3','g4','g5','g6'].map(g => <option key={g} value={g}>{g.toUpperCase()}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="field-label">放在哪個分類</label>
                <select value={cat} onChange={e => setCat(e.target.value)}>
                  {(categories || []).map(c => <option key={c.id} value={c.id}>{c.titleZh || c.title || c.id}</option>)}
                </select>
              </div>
            </div>
            <div className="gn-mode" role="radiogroup" aria-label="出題方式">
              {[[true, '闖關路線（建議）', '每一課都一樣：先學一下 → 選擇題 → 填空題 → 改錯 → 造句 → 總測驗'], [false, '自己挑題型', '找出來、分一分、中翻英、整段改錯…自己決定題數']].map(([v, n, d]) => (
                <button type="button" key={n} role="radio" aria-checked={path === v} className={path === v ? 'on' : ''} onClick={() => setPath(v)}><b>{n}</b><span>{d}</span></button>
              ))}
            </div>
            {path ? (
              <div className="field-help">
                選擇題、填空題、改錯各 8 題，造句 5 題。<b>總測驗</b>每次考 10 題，全部是沒做過的新題目；沒到 80 分，下一次會多考弱的那一種。
                老師作業上原本的題目會優先收進去。出完先校稿，確認了才寫進題庫。
              </div>
            ) : (<>
            {/* v462 ⑦（Alan 挑的第三個）：依文法主題自動挑題型。
                八種題型對不同文法點的用處差很多——教名詞分類出「句型轉換」沒意義，
                教時態出「分一分」也沒東西可分。讓 AI 先判斷這是哪一類，再套一組建議值。
                ⚠ 只讓 AI 做「判斷類型」這件它擅長的事；題數由程式的對照表給，
                  不讓模型自己編數字。老師看完還是可以自己改。 */}
            <div className="gn-plan">
              {/* 🔴 v472：這裡本來寫 sheet.topic／sheet.notes，但 sheet 只存在於「讀作業」那個
                  async 函式裡面，畫面上根本沒有這個東西 → 一打開就 ReferenceError，整個視窗是白的。
                  而且邏輯上也不對：這顆按鈕是在**還沒生成之前**按的，那時候 AI 還沒讀過作業，
                  本來就沒有 sheet。能用的只有老師自己打的主題與筆記。 */}
              <button type="button" className="btn ghost gn-plan-btn"
                disabled={planBusy || !(title.trim() || text.trim())}
                onClick={async () => {
                  setPlanBusy(true);
                  try {
                    const pl = await window.aiPlanGrammarKinds({ topic: title.trim(), topicZh: '', notes: text.trim(), grade });
                    setPlan(pl);
                    setNMcq(pl.nMcq); setNFill(pl.nFill); setNTr(pl.nTr); setNRw(pl.nRw);
                    setNCircle(pl.nCircle); setNSort(pl.nSort); setCSets(pl.nCircleSets); setSSets(pl.nSortSets);
                    setNWrite(pl.nWrite); setNTf(pl.nTf); setNOrd(pl.nOrd);
                  } catch (e) { setPlan({ why: '判斷失敗，題數維持原來的。', zh: '', guessed: true }); }
                  setPlanBusy(false);
                }}>
                {planBusy ? '判斷中…' : '🤖 這一課該出哪些題型？幫我決定'}
              </button>
              {!(title.trim() || text.trim()) && !plan && (
                <div className="gn-plan-say guessed">先打上面的「單元名稱」或貼上教學重點，我才知道這一課在教什麼。</div>
              )}
              {plan && (
                <div className={'gn-plan-say' + (plan.guessed ? ' guessed' : '')}>
                  {plan.zh && <b>{plan.zh}</b>} {plan.why}
                  {plan.findWhat && <>　<span>找出來會找：<b>{plan.findWhat}</b></span></>}
                  {plan.sortBy && <>　<span>分一分的籃子：<b>{plan.sortBy}</b></span></>}
                  <span className="gn-plan-note">下面的題數已經幫你填好了，不滿意直接改。</span>
                </div>
              )}
            </div>
            <div className="gr-num-row">
              {[['👉 找出來', nCircle, setNCircle, 12], ['🗂 分一分', nSort, setNSort, 12], ['📝 選擇題', nMcq, setNMcq, 15], ['✏️ 填空題', nFill, setNFill, 15], ['✍️ 改寫句子', nRw, setNRw, 10], ['🔤 中翻英', nTr, setNTr, 10],
                ['🧩 排順序', nOrd, setNOrd, 10], ['🔄 句型轉換', nTf, setNTf, 10], ['✍ 造句', nWrite, setNWrite, 8],
                ['📝 整段改錯', nEdit, setNEdit, 8], ['🔎 錯在哪裡', nDiag, setNDiag, 8]].map(([lb, v, set, max]) => (
                <div className="field" key={lb}>
                  <label className="field-label">{lb}</label>
                  <select value={v} onChange={e => set(+e.target.value)}>
                    {Array.from({ length: max + 1 }, (_, n) => <option key={n} value={n}>{n ? n + ' 題' : '不要'}</option>)}
                  </select>
                </div>
              ))}
            </div>
            {/* v461：找出來／分一分各自可以出好幾組——一組一個單元，題目彼此不重複 */}
            {(nCircle > 0 || nSort > 0) && (
              <div className="gn-count-grid">
                {nCircle > 0 && (
                  <div className="field">
                    <label className="field-label">👉 找出來 · 出幾組</label>
                    <select value={cSets} onChange={e => setCSets(+e.target.value)}>
                      {[1, 2, 3].map(n => <option key={n} value={n}>{n} 組{n > 1 ? `（共 ${n * nCircle} 題）` : ''}</option>)}
                    </select>
                  </div>
                )}
                {nSort > 0 && (
                  <div className="field">
                    <label className="field-label">🗂 分一分 · 出幾組</label>
                    <select value={sSets} onChange={e => setSSets(+e.target.value)}>
                      {[1, 2, 3].map(n => <option key={n} value={n}>{n} 組{n > 1 ? `（共 ${n * nSort} 個字）` : ''}</option>)}
                    </select>
                  </div>
                )}
              </div>
            )}
            <div className="field-help">
              會建立：<b>📘 互動教學</b>（一步一個小重點，每步都要學生動手：選一選、找出來、分一分、找錯字）→ 學完才解鎖
              <b> 👉 找出來 → 🗂 分一分 → 📝 選擇 → ✏️ 填空 → ✍️ 改寫句子 → 🔤 中翻英</b>（不要的選「不要」）。
              <b>找出來</b>＝在句子裡圈出名詞／動詞（會再用另一個 AI 檢查「只有一個答案」）；<b>分一分</b>＝把字分到 2–4 個籃子。
              老師作業上原本的題目會優先收進去，不夠的 AI 再依教學重點補。出完先校稿，確認了才寫進題庫。
            </div>
            </>)}
            <AiNoteBox value={aiNote} onChange={setAiNote}
              examples="這一課只要先講解，再出分類和從句子找出來的練習｜講解只要 2 頁，其他直接練習｜題目都用班上同學的名字｜不要考不可數名詞"/>
            {assignBox()}
            {err && <div className="notify-msg err" style={{ marginTop: 10 }}>⚠️ {err}</div>}
            {busy && (
              <div className="gr-busy">
                <div className="gr-busy-bar"><i style={{ width: (busy.done / busy.total * 100) + '%' }}/></div>
                <span>{busy.label}… {Math.floor(busy.done)}/{busy.total}</span>
              </div>
            )}
          </div>
          <div className="modal-foot">
            <button className="btn ghost" onClick={() => keep.close(onClose)}>取消</button>
            <button className="btn primary" disabled={!ready || !!busy} onClick={run}>
              {busy ? '處理中…' : '✨ 讀作業並出題 →'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────── 校稿畫面 ─────────────────────────
  const steps = (res.lesson && res.lesson.steps) || [];
  /* v461：找出來／分一分可能有 2~3 組。校稿畫面在同一個分頁裡加「第幾組」的切換，
     編輯的永遠是「現在選到的那一組」。第 0 組同時要寫回 res.circle／res.sort，
     舊的呼叫端（gnValidCircle 的提示、unitsN 計數）才不會失準。 */
  const ciSets = (res.circleSets && res.circleSets.length) ? res.circleSets : ((res.circle || []).length ? [res.circle] : []);
  const soSets = (res.sortSets   && res.sortSets.length)   ? res.sortSets   : (res.sort ? [res.sort] : []);
  const ciCur = ciSets[Math.min(ciIx, Math.max(0, ciSets.length - 1))] || [];
  const soCur = soSets[Math.min(soIx, Math.max(0, soSets.length - 1))] || null;
  // 改「第 k 組」：同步更新 circleSets[k]，k===0 時連 res.circle 一起更新
  const putCircleSet = (k, arr) => setRes(r => {
    const sets = ((r.circleSets && r.circleSets.length) ? r.circleSets.slice() : [r.circle || []]);
    sets[k] = arr;
    return { ...r, circleSets: sets, circle: k === 0 ? arr : (r.circle || []) };
  });
  const putSortSet = (k, obj) => setRes(r => {
    const sets = ((r.sortSets && r.sortSets.length) ? r.sortSets.slice() : (r.sort ? [r.sort] : []));
    sets[k] = obj;
    return { ...r, sortSets: sets, sort: k === 0 ? obj : r.sort };
  });
  const SetTabs = ({ n, ix, set, zh }) => n <= 1 ? null : (
    <div className="gn-setpick">
      <span>{zh}共 {n} 組：</span>
      {Array.from({ length: n }, (_, k) => (
        <button type="button" key={k} className={'gn-setpick-b' + (k === ix ? ' on' : '')} onClick={() => set(k)}>第 {k + 1} 組</button>
      ))}
    </div>
  );
  const sortSet = soCur && (soCur.words || []).length >= 4 ? soCur : null;
  const TABS = [['lesson', `📘 互動教學`, steps.length], ['circle', '👉 找出來', ciSets.reduce((a, x) => a + (x || []).length, 0)],
    ['sort', '🗂 分一分', soSets.reduce((a, x) => a + ((x && x.words) || []).length, 0)], ['mcq', '📝 選擇題', res.mcq.length], ['fill', '✏️ 填空題', res.fill.length],
    ['rw', path ? '✍️ 改錯' : '✍️ 改寫句子', (res.rw || []).length], ['tr', '🔤 中翻英', res.tr.length],
    ['ord', '🧩 排順序', (res.ord || []).length], ['tf', '🔄 句型轉換', (res.tf || []).length],
    ['write', '✍ 造句', (res.write || []).length], ['test', '🏁 總測驗', (res.test || []).length],
    ['edit', '📝 整段改錯', res.edit ? (res.edit.errors || []).length : 0],
    ['diag', '🔎 錯在哪裡', (res.diag || []).length]].filter(t => t[0] === 'lesson' || t[2] > 0);
  // v461：每一組找出來／分一分各自是一個單元
  const unitsN = (steps.length ? 1 : 0)
    + soSets.filter(x => x && (x.words || []).length >= 4).length
    + ciSets.filter(x => (x || []).length).length
    + ['mcq', 'fill', 'rw', 'tr', 'ord', 'tf', 'write'].filter(k => (res[k] || []).length).length
    + (res.edit && (res.edit.errors || []).length >= 2 ? 2 : 0)      // v467：找出錯誤＋改成正確的
    + ((res.diag || []).length ? 2 : 0)
    + (path && (res.test || []).length >= 3 ? 1 : 0);                             //      錯在哪裡＋改成正確的句子
  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>校稿 · <em>{title || res.sheet.topic}</em></h3>
          <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}><Icon name="close" size={14}/></button>
        </div>
        <div className="modal-body">
          <div className="gr-tabs">
            {TABS.map(([k, name, n]) => (
              <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{name}<em>{n}</em></button>
            ))}
          </div>

          {err && <div className="notify-msg err" style={{ marginBottom: 10 }}>⚠️ {err}</div>}
          {tab === 'lesson' && !steps.length && (
            <div className="gr-proof">
              <div className="gn-ls-miss">
                <b>⚠️ 互動教學這次沒有產生成功</b>
                <span>題目都已經出好了。按下面重新產生一次（通常第二次就會成功）；沒有互動教學的話，練習就不會上鎖。</span>
                <button className="btn primary" disabled={lsBusy} onClick={redoLesson}>{lsBusy ? '產生中…' : '🔄 重新產生互動教學'}</button>
              </div>
            </div>
          )}
          {tab === 'lesson' && steps.length > 0 && (
            <div className="gr-proof">
              <div style={{ textAlign: 'right', marginBottom: 6, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                {/* v442（Alan 選了「圖片情境選擇」）：每個重點配一張情境圖，AI 自己去免費圖庫找 */}
                <button type="button" className="btn ghost" disabled={lsImg} onClick={autoLessonImages}>
                  {lsImg ? '找圖中…' : '🖼️ AI 自動配圖'}
                </button>
                <button type="button" className="btn ghost" disabled={lsBusy} onClick={redoLesson}>{lsBusy ? '產生中…' : '🔄 整份重新產生'}</button>
              </div>
              <div className="field">
                <label className="field-label">開頭一句話</label>
                <input value={res.lesson.lead} onChange={e => setRes(r => ({ ...r, lesson: { ...r.lesson, lead: e.target.value } }))}/>
              </div>
              {steps.map((st, i) => (
                <div key={i} className={'gn-step k-' + st.kind}>
                  <div className="gn-step-head"><b>{i + 1}. {GN_KIND_ZH[st.kind]}</b><button type="button" onClick={() => delStep(i)}>刪除</button></div>
                  {st.kind === 'learn' && <>
                    <input value={st.say} onChange={e => updStep(i, { say: e.target.value })} placeholder="這一步要教的一件事（繁中）"/>
                    <div className="rc-bg-img">
                      {st.img
                        ? <img src={st.img} alt="" className="rc-bg-thumb"/>
                        : <span className="rc-bg-hint">建議的情境圖：<b>{st.imgHint || '（沒有建議）'}</b></span>}
                      <input className="rc-in" value={st.img || ''} onChange={e => updStep(i, { img: e.target.value })} placeholder="圖片網址（可留白）"/>
                      <label className="rc-bg-up">📷 上傳
                        <input type="file" accept="image/*" hidden onChange={async e => {
                          const f = e.target.files && e.target.files[0]; e.target.value = '';
                          if (!f || !window.uploadFlashcardImage) return;
                          try { updStep(i, { img: await window.uploadFlashcardImage(f) }); } catch (err) { setErr('圖片上傳失敗'); }
                        }}/>
                      </label>
                      {st.img && <button type="button" className="rc-x" onClick={() => updStep(i, { img: '' })}>移除圖</button>}
                    </div>
                    {st.examples.map((ex, k) => (
                      <div key={k} className="gn-row3">
                        <input value={ex.en} onChange={e => updStep(i, { examples: st.examples.map((x, j) => j === k ? { ...x, en: e.target.value } : x) })} placeholder="English example"/>
                        <input value={csv(ex.hl)} onChange={e => updStep(i, { examples: st.examples.map((x, j) => j === k ? { ...x, hl: uncsv(e.target.value) } : x) })} placeholder="要標重點的字（用 / 分開）"/>
                        <input value={ex.zh} onChange={e => updStep(i, { examples: st.examples.map((x, j) => j === k ? { ...x, zh: e.target.value } : x) })} placeholder="中文意思"/>
                      </div>
                    ))}
                  </>}
                  {st.kind === 'pick' && <>
                    <input value={st.q} onChange={e => updStep(i, { q: e.target.value })}/>
                    <div className="gn-row3">
                      <input value={csv(st.options)} onChange={e => updStep(i, { options: uncsv(e.target.value) })} placeholder="選項（用 / 分開）"/>
                      <select value={st.answer} onChange={e => updStep(i, { answer: +e.target.value })}>
                        {st.options.map((o, k) => <option key={k} value={k}>正解：{o}</option>)}
                      </select>
                      <input value={st.why} onChange={e => updStep(i, { why: e.target.value })} placeholder="為什麼（繁中）"/>
                    </div>
                  </>}
                  {/* v443：在句子裡點出目標字 */}
                  {st.kind === 'tap' && <>
                    <input value={st.q} onChange={e => updStep(i, { q: e.target.value })} placeholder="要小朋友做什麼（繁中，例：點出句子裡的名詞）"/>
                    <input value={st.sentence} onChange={e => updStep(i, { sentence: e.target.value })} placeholder="English sentence"/>
                    <div className="gn-row3">
                      <input value={csv(st.answers || [])} onChange={e => updStep(i, { answers: uncsv(e.target.value) })} placeholder="答案的字（用 / 分開，要跟句子裡一模一樣）"/>
                      <input value={st.why} onChange={e => updStep(i, { why: e.target.value })} placeholder="為什麼（繁中）"/>
                    </div>
                  </>}
                  {/* v443：分類 */}
                  {st.kind === 'sort' && <>
                    <input value={st.q} onChange={e => updStep(i, { q: e.target.value })} placeholder="要小朋友做什麼（繁中，例：這些字是人、地方還是東西？）"/>
                    {(st.groups || []).map((g, k) => (
                      <div key={k} className="gn-row3">
                        <input value={g.label} onChange={e => updStep(i, { groups: (st.groups || []).map((x, j) => j === k ? { ...x, label: e.target.value } : x) })} placeholder="籃子名稱（繁中）"/>
                        <input value={csv(g.items)} onChange={e => updStep(i, { groups: (st.groups || []).map((x, j) => j === k ? { ...x, items: uncsv(e.target.value) } : x) })} placeholder="這一籃的字（用 / 分開）"/>
                        <button type="button" className="btn ghost" onClick={() => updStep(i, { groups: (st.groups || []).filter((_, j) => j !== k) })}>刪掉這一籃</button>
                      </div>
                    ))}
                    <div className="gn-row3">
                      <input value={st.why} onChange={e => updStep(i, { why: e.target.value })} placeholder="為什麼（繁中）"/>
                      <button type="button" className="btn ghost" disabled={(st.groups || []).length >= 3}
                        onClick={() => updStep(i, { groups: (st.groups || []).concat([{ label: '', items: [] }]) })}>＋ 加一籃</button>
                    </div>
                  </>}
                  {st.kind === 'order' && <>
                    <input value={st.zh} onChange={e => updStep(i, { zh: e.target.value })} placeholder="中文句子"/>
                    <SyncedField canon={st.words.join(' ')} toCanon={t => _scWords(t).join(' ')} onText={t => updStep(i, { words: _scWords(t) })} placeholder="正確的英文句子（空格分開，學生看到會打散）"/>
                  </>}
                  {/* ══ v471：三種會動的講解，老師一樣要看得到也改得動 ══ */}
                  {st.kind === 'timeline' && <>
                    <input value={st.q} onChange={e => updStep(i, { q: e.target.value })} placeholder="這一步在講什麼（繁中，例：同一件事什麼時候怎麼說）"/>
                    {(st.points || []).map((pt, k) => (
                      <div key={k} className="gn-row3">
                        <select value={pt.when} onChange={e => updStep(i, { points: st.points.map((x, j) => j === k ? { ...x, when: e.target.value } : x) })}>
                          <option value="past">過去</option><option value="now">現在</option><option value="future">未來</option>
                        </select>
                        <input value={pt.en} onChange={e => updStep(i, { points: st.points.map((x, j) => j === k ? { ...x, en: e.target.value } : x) })} placeholder="English sentence"/>
                        <input value={pt.zh} onChange={e => updStep(i, { points: st.points.map((x, j) => j === k ? { ...x, zh: e.target.value } : x) })} placeholder="中文意思"/>
                      </div>
                    ))}
                    <input value={st.why} onChange={e => updStep(i, { why: e.target.value })} placeholder="看完要記得什麼（繁中）"/>
                  </>}
                  {st.kind === 'forms' && <>
                    <input value={st.q} onChange={e => updStep(i, { q: e.target.value })} placeholder="這一步在講什麼（繁中，例：同一句話的三種長相）"/>
                    {(st.forms || []).map((f, k) => (
                      <div key={k} className="gn-row3">
                        <select value={f.type} onChange={e => updStep(i, { forms: st.forms.map((x, j) => j === k ? { ...x, type: e.target.value } : x) })}>
                          <option value="affirmative">肯定</option><option value="negative">否定</option><option value="question">疑問</option>
                        </select>
                        <input value={f.en} onChange={e => updStep(i, { forms: st.forms.map((x, j) => j === k ? { ...x, en: e.target.value } : x) })} placeholder="English sentence（疑問句要有 ?）"/>
                        <input value={f.zh} onChange={e => updStep(i, { forms: st.forms.map((x, j) => j === k ? { ...x, zh: e.target.value } : x) })} placeholder="中文意思"/>
                      </div>
                    ))}
                    <input value={st.why} onChange={e => updStep(i, { why: e.target.value })} placeholder="看完要記得什麼（繁中）"/>
                  </>}
                  {st.kind === 'degree' && <>
                    <input value={st.q} onChange={e => updStep(i, { q: e.target.value })} placeholder="這一步在講什麼（繁中，例：一個比一個更…）"/>
                    {(st.levels || []).map((x0, k) => (
                      <div key={k} className="gn-row3">
                        <input value={x0.form} onChange={e => updStep(i, { levels: st.levels.map((x, j) => j === k ? { ...x, form: e.target.value } : x) })}
                          placeholder={['原級（tall）', '比較級（taller）', '最高級（tallest）'][k] || '這一級的字'}/>
                        <input value={x0.en} onChange={e => updStep(i, { levels: st.levels.map((x, j) => j === k ? { ...x, en: e.target.value } : x) })} placeholder="例句（一定要有上面那個字）"/>
                        <input value={x0.zh} onChange={e => updStep(i, { levels: st.levels.map((x, j) => j === k ? { ...x, zh: e.target.value } : x) })} placeholder="中文"/>
                      </div>
                    ))}
                    <input value={st.why} onChange={e => updStep(i, { why: e.target.value })} placeholder="看完要記得什麼（繁中）"/>
                  </>}
                  {st.kind === 'fix' && <>
                    <input value={st.sentence} onChange={e => updStep(i, { sentence: e.target.value })} placeholder="有一個錯字的句子"/>
                    <div className="gn-row3">
                      <input value={st.wrong} onChange={e => updStep(i, { wrong: e.target.value })} placeholder="錯的字"/>
                      <input value={st.right} onChange={e => updStep(i, { right: e.target.value })} placeholder="改成"/>
                      <input value={st.why} onChange={e => updStep(i, { why: e.target.value })} placeholder="為什麼（繁中）"/>
                    </div>
                  </>}
                  {!window.gnValidStep(st) && <div className="gr-warn">⚠ 這一步格式不對，學生端會自動略過（選項 2–4 個／排句子 3–9 塊／錯字要剛好出現一次，而且要是文法錯不是換個字／找出來的答案要是句子裡只出現一次的字／分一分要 2–3 籃、每個字只能屬於一籃）</div>}
                </div>
              ))}
              <div className="field">
                <label className="field-label">最後一句話</label>
                <input value={res.lesson.outro} onChange={e => setRes(r => ({ ...r, lesson: { ...r.lesson, outro: e.target.value } }))}/>
              </div>
              <details className="gn-notes">
                <summary>📄 AI 從作業讀到的教學重點（出題的依據）</summary>
                <pre>{res.sheet.notes || '（沒有讀到教學重點，題目是依貼上的文字出的）'}</pre>
              </details>
            </div>
          )}

          {/* v444 找出來：一句話圈一個字（校稿時最重要的是「答案真的只有一個」） */}
          {tab === 'circle' && (
            <div className="gr-proof">
              <SetTabs n={ciSets.length} ix={ciIx} set={setCiIx} zh="找出來"/>
              <div className="field-help" style={{ marginBottom: 8 }}>
                學生看到的指示語：<b>Tap every {(ciCur[0] || {}).findZh || (ciCur[0] || {}).find || 'word'} in each sentence.</b>
                （一組只有一句指示語，所以同一組的每一題都要問同一種字；不同組可以問不同種）
              </div>
              {ciCur.map((x, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <input value={x.sentence} onChange={e => putCircleSet(ciIx, ciCur.map((y, j) => j === i ? { ...y, sentence: e.target.value } : y))}/>
                    <div className="gq-row-2">
                      <div><label>要圈的字（/ 分開）</label><input value={csv(x.answers || [x.answer])} onChange={e => putCircleSet(ciIx, ciCur.map((y, j) => j === i ? { ...y, answers: uncsv(e.target.value) } : y))}/></div>
                      <div><label>找什麼（英文）</label><input value={x.findZh} onChange={e => putCircleSet(ciIx, ciCur.map((y, j) => j === i ? { ...y, findZh: e.target.value } : y))}/></div>
                      <div><label>解說</label><input value={x.explain} onChange={e => putCircleSet(ciIx, ciCur.map((y, j) => j === i ? { ...y, explain: e.target.value } : y))}/></div>
                    </div>
                    {!window.gnValidCircle(x) && <div className="gr-warn">⚠ 這一題學生端會略過：要圈的字必須是句子裡「只出現一次」的完整單字，而且句子裡符合的字要全部列出來</div>}
                  </div>
                  <button type="button" className="gn-del" onClick={() => putCircleSet(ciIx, ciCur.filter((_, j) => j !== i))}>刪</button>
                </div>
              ))}
            </div>
          )}

          {/* v444 分一分：2-4 個籃子＋每個字屬於哪一籃 */}
          {tab === 'sort' && sortSet && (
            <div className="gr-proof">
              <SetTabs n={soSets.length} ix={soIx} set={setSoIx} zh="分一分"/>
              <div className="field">
                <label className="field-label">要小朋友做什麼</label>
                <input value={sortSet.instruction} onChange={e => putSortSet(soIx, { ...sortSet, instruction: e.target.value })}/>
              </div>
              <div className="field">
                <label className="field-label">籃子（用 / 分開，2–4 個）</label>
                <input value={csv(sortSet.categories)} onChange={e => putSortSet(soIx, { ...sortSet, categories: uncsv(e.target.value) })}/>
              </div>
              {sortSet.words.map((w, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <div className="gq-row-2">
                      <div><label>單字</label>
                        <input value={w.word} onChange={e => putSortSet(soIx, { ...sortSet, words: sortSet.words.map((x, j) => j === i ? { ...x, word: e.target.value } : x) })}/></div>
                      <div><label>放哪一籃</label>
                        <select value={w.category} onChange={e => putSortSet(soIx, { ...sortSet, words: sortSet.words.map((x, j) => j === i ? { ...x, category: e.target.value } : x) })}>
                          {sortSet.categories.map(c => <option key={c} value={c}>{c}</option>)}
                          {sortSet.categories.indexOf(w.category) < 0 && <option value={w.category}>{w.category}（不在籃子裡）</option>}
                        </select></div>
                    </div>
                  </div>
                  <button type="button" className="gn-del"
                    onClick={() => putSortSet(soIx, { ...sortSet, words: sortSet.words.filter((_, j) => j !== i) })}>刪</button>
                </div>
              ))}
              {!window.gnValidSortSet(sortSet, sortSet.words.length) &&
                <div className="gr-warn">⚠ 這樣學生端不會建立：要 2–4 個籃子、每籃至少 2 個字、同一個字不能出現兩次</div>}
            </div>
          )}

          {(tab === 'mcq' || tab === 'test') && (
            <div className="gr-proof">
              {tab === 'test' && (
                <div className="gn-ts-bar"><span>題庫 {(res.test || []).length} 題，學生每次考 {Math.min(10, (res.test || []).length)} 題。{res.testFresh < 10 ? `新題目只有 ${res.testFresh || 0} 題通過檢查，其他的先用前面的題目補。` : ''}</span>
                  <button type="button" className="btn ghost" disabled={tsBusy} onClick={redoTest}>{tsBusy ? '出題中…' : '🔄 重新出總測驗'}</button></div>
              )}
              {(res[tab] || []).map((x, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    {x.sk && <div className="gn-ts-sk">考：{x.sk}</div>}
                    <input value={x.q} onChange={e => upd(tab, i, { q: e.target.value })}/>
                    <div className="gq-row-2">
                      {tab === 'test'
                        ? <div className="gn-ts-opts"><label>選項（一行一個）</label><textarea rows={x.options.length} value={x.options.join('\n')} onChange={e => upd(tab, i, { options: e.target.value.split('\n') })}/></div>
                        : <div><label>選項（/ 分開）</label><input value={csv(x.options)} onChange={e => upd(tab, i, { options: uncsv(e.target.value) })}/></div>}
                      <div><label>正解</label>
                        <select value={x.answer} onChange={e => upd(tab, i, { answer: +e.target.value })}>
                          {x.options.map((o, k) => <option key={k} value={k}>{o}</option>)}
                        </select></div>
                      <div><label>解說</label><input value={x.explain} onChange={e => upd(tab, i, { explain: e.target.value })}/></div>
                    </div>
                  </div>
                  <button type="button" className="gn-del" onClick={() => del(tab, i)}>刪</button>
                </div>
              ))}
            </div>
          )}

          {tab === 'fill' && (
            <div className="gr-proof">
              {res.fill.map((x, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <input value={x.prompt} onChange={e => upd('fill', i, { prompt: e.target.value })}/>
                    <div className="gq-row-2">
                      <div><label>答案</label><input value={x.answer} onChange={e => upd('fill', i, { answer: e.target.value })}/></div>
                      <div><label>也算對（/ 分開）</label><input value={csv(x.accept)} onChange={e => upd('fill', i, { accept: uncsv(e.target.value) })}/></div>
                      <div><label>解說</label><input value={x.explain} onChange={e => upd('fill', i, { explain: e.target.value })}/></div>
                    </div>
                  </div>
                  <button type="button" className="gn-del" onClick={() => del('fill', i)}>刪</button>
                </div>
              ))}
            </div>
          )}

          {tab === 'rw' && (
            <div className="gr-proof">
              <div className="field-help" style={{ marginBottom: 8 }}>
                學生看到的是「有錯的句子」，已經幫他打在輸入框裡，他只要改錯的地方。{res.caseMatters ? <b> 這個單元大小寫會算分（taipei ≠ Taipei）。</b> : null}
              </div>
              {(res.rw || []).map((x, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <div className="gq-row-2">
                      <div><label>有錯的句子</label><input value={x.wrong} onChange={e => upd('rw', i, { wrong: e.target.value })}/></div>
                      <div><label>改對的句子</label><input value={x.answer} onChange={e => upd('rw', i, { answer: e.target.value })}/></div>
                      <div><label>解說</label><input value={x.explain} onChange={e => upd('rw', i, { explain: e.target.value })}/></div>
                    </div>
                  </div>
                  <button type="button" className="gn-del" onClick={() => del('rw', i)}>刪</button>
                </div>
              ))}
            </div>
          )}

          {/* v462 ① 排順序：最怕「兩種排法都對」，所以把正確順序整句顯示出來讓老師唸一遍 */}
          {tab === 'ord' && (
            <div className="gr-proof">
              <div className="field-help" style={{ marginBottom: 8 }}>
                學生看到的是打散的字塊，要排回正確順序。<b>請唸一遍確認「只有這一種排法」</b>——
                英文常常兩種都對（I often play basketball／Often I play basketball），那種就刪掉。
              </div>
              {(res.ord || []).map((x, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <div><label>正確順序（用空白分開每一塊）</label>
                      <SyncedField canon={(x.words || []).join(' ')} toCanon={t => _scWords(t).join(' ')} onText={t => upd('ord', i, { words: _scWords(t) })}/></div>
                    <div className="gq-row-2">
                      <div><label>提示（可空白）</label><input value={x.hint || ''} onChange={e => upd('ord', i, { hint: e.target.value })}/></div>
                      <div><label>解說</label><input value={x.explain || ''} onChange={e => upd('ord', i, { explain: e.target.value })}/></div>
                    </div>
                    {!window.gnValidOrder(x) && <div className="gr-warn">⚠ 這一題學生端會略過：要 4–10 塊、不能有中文、一塊只能一個字，而且不能有重複的字塊（重複＝答案不只一種）</div>}
                  </div>
                  <button type="button" className="gn-del" onClick={() => del('ord', i)}>刪</button>
                </div>
              ))}
            </div>
          )}

          {/* v467 ① 整段改錯：最怕「段落裡還有沒列進答案的錯」，所以已經用第二個 AI 交叉檢查過；
              這裡再讓老師把整段唸一遍確認 */}
          {tab === 'edit' && res.edit && (
            <div className="gr-proof">
              <div className="field-help" style={{ marginBottom: 8 }}>
                學生會看到整段文章，<b>先把錯的地方圈出來</b>，再<b>寫出正確的</b>（跟康橋考卷一樣兩步）。
                出題時已經讓第二個 AI 重讀一次段落、自己把錯找出來比對過；
                <b>還是請你唸一遍，確認段落裡沒有「沒列進答案的錯」</b>——那會讓學生找到卻被判錯。
              </div>
              <div className="field">
                <label className="field-label">標題</label>
                <input value={res.edit.title || ''} onChange={e => setRes(r => ({ ...r, edit: { ...r.edit, title: e.target.value } }))}/>
              </div>
              <div className="field">
                <label className="field-label">段落（共 {(res.edit.errors || []).length} 個錯）</label>
                <textarea rows={5} value={res.edit.paragraph || ''}
                  onChange={e => setRes(r => ({ ...r, edit: { ...r.edit, paragraph: e.target.value } }))}/>
              </div>
              {(res.edit.errors || []).map((e, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <div className="gq-row-2">
                      <div><label>錯的地方</label><input value={e.wrong}
                        onChange={ev => setRes(r => ({ ...r, edit: { ...r.edit, errors: r.edit.errors.map((x, j) => j === i ? { ...x, wrong: ev.target.value } : x) } }))}/></div>
                      <div><label>改成</label><input value={e.right}
                        onChange={ev => setRes(r => ({ ...r, edit: { ...r.edit, errors: r.edit.errors.map((x, j) => j === i ? { ...x, right: ev.target.value } : x) } }))}/></div>
                      <div><label>為什麼</label><input value={e.why || ''}
                        onChange={ev => setRes(r => ({ ...r, edit: { ...r.edit, errors: r.edit.errors.map((x, j) => j === i ? { ...x, why: ev.target.value } : x) } }))}/></div>
                    </div>
                    {e.sentence && <div className="field-help" style={{ marginTop: 4 }}>在這一句：{e.sentence}</div>}
                  </div>
                  <button type="button" className="gn-del"
                    onClick={() => setRes(r => ({ ...r, edit: { ...r.edit, errors: r.edit.errors.filter((_, j) => j !== i) } }))}>刪</button>
                </div>
              ))}
            </div>
          )}

          {/* v467 ② 先判斷錯誤類型，再改正 */}
          {tab === 'diag' && (
            <div className="gr-proof">
              <div className="field-help" style={{ marginBottom: 8 }}>
                兩步：先選「這是哪一種錯」，選對了才解鎖「把句子改對」（跟康橋 G3 那一題一樣）。
                <b>每一題的選項都要是這一課真的會出現的錯誤類型</b>，不要有明顯亂湊的。
              </div>
              {(res.diag || []).map((x, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <input value={x.broken} onChange={e => upd('diag', i, { broken: e.target.value })}/>
                    <div className="gq-row-2">
                      <div><label>錯誤類型（/ 分開，正解打 ✔ 的那一個放第 {x.answer + 1} 個）</label>
                        <input value={csv(x.kinds)} onChange={e => upd('diag', i, { kinds: uncsv(e.target.value) })}/></div>
                      <div><label>正解是第幾個</label>
                        <select value={x.answer} onChange={e => upd('diag', i, { answer: +e.target.value })}>
                          {x.kinds.map((k, j) => <option key={j} value={j}>{j + 1}. {k}</option>)}
                        </select></div>
                    </div>
                    <div className="gq-row-2">
                      <div><label>改對的句子</label><input value={x.fixed} onChange={e => upd('diag', i, { fixed: e.target.value })}/></div>
                      <div><label>為什麼</label><input value={x.why || ''} onChange={e => upd('diag', i, { why: e.target.value })}/></div>
                    </div>
                    {!window.gnValidDiagnose(x) && <div className="gr-warn">⚠ 這一題學生端會略過：原句與改對的句子要不一樣、2–3 個不重複的選項、都不能有中文</div>}
                  </div>
                  <button type="button" className="gn-del" onClick={() => del('diag', i)}>刪</button>
                </div>
              ))}
            </div>
          )}

          {/* v462 ② 句型轉換 */}
          {tab === 'tf' && (
            <div className="gr-proof">
              <div className="field-help" style={{ marginBottom: 8 }}>
                學生看到「原句 → 要改成什麼」，自己打出轉換後的句子。
                比對跟中翻英一樣寬鬆（大小寫、句尾標點、isn't／is not 都不影響），比不上的再由 AI 判斷。
              </div>
              {(res.tf || []).map((x, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <div className="gq-row-2">
                      <div><label>原句（本來就是對的）</label><input value={x.prompt} onChange={e => upd('tf', i, { prompt: e.target.value })}/></div>
                      <div><label>要改成什麼</label><input value={x.task} onChange={e => upd('tf', i, { task: e.target.value })}/></div>
                    </div>
                    <div className="gq-row-2">
                      <div><label>答案</label><input value={x.answer} onChange={e => upd('tf', i, { answer: e.target.value })}/></div>
                      <div><label>解說</label><input value={x.explain || ''} onChange={e => upd('tf', i, { explain: e.target.value })}/></div>
                    </div>
                    {!window.gnValidTransform(x) && <div className="gr-warn">⚠ 這一題學生端會略過：原句與答案要不一樣、都不能有中文、長度不能差太多</div>}
                  </div>
                  <button type="button" className="gn-del" onClick={() => del('tf', i)}>刪</button>
                </div>
              ))}
            </div>
          )}

          {/* v462 ③ 造句：沒有標準答案，由 AI 批改五顆星 */}
          {tab === 'write' && (
            <div className="gr-proof">
              <div className="field-help" style={{ marginBottom: 8 }}>
                學生自己寫一句話，由 AI 批改（最高 5 顆星）。
                「一定要用到」那一欄就是 AI 的批改依據——寫得愈具體，批改愈準。
              </div>
              {(res.write || []).map((x, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <div><label>題目（給學生的情境）</label><input value={x.prompt} onChange={e => upd('write', i, { prompt: e.target.value })}/></div>
                    <div className="gq-row-2">
                      <div><label>一定要用到</label><input value={x.must} onChange={e => upd('write', i, { must: e.target.value })}/></div>
                      <div><label>提示（可空白）</label><input value={x.hint || ''} onChange={e => upd('write', i, { hint: e.target.value })}/></div>
                    </div>
                    {!window.gnValidWrite(x) && <div className="gr-warn">⚠ 這一題學生端會略過：題目要 4–22 個英文字、而且「一定要用到」不能空白</div>}
                  </div>
                  <button type="button" className="gn-del" onClick={() => del('write', i)}>刪</button>
                </div>
              ))}
            </div>
          )}

          {tab === 'tr' && (
            <div className="gr-proof">
              <div className="field-help" style={{ marginBottom: 8 }}>
                學生的答案會先由程式比對（大小寫、句尾標點、isn't／is not 都不影響）；比不上的，再由 AI 判斷「意思對、文法對」的其他說法——所以不用把每一種說法都列出來。
              </div>
              {res.tr.map((x, i) => (
                <div key={i} className="gq-row">
                  <span className="gq-row-n">{i + 1}</span>
                  <div className="gq-row-f">
                    <input value={x.zh} onChange={e => upd('tr', i, { zh: e.target.value })}/>
                    <div className="gq-row-2">
                      <div><label>標準答案</label><input value={x.answer} onChange={e => upd('tr', i, { answer: e.target.value })}/></div>
                      <div><label>其他正確說法（/ 分開）</label><input value={csv(x.accept)} onChange={e => upd('tr', i, { accept: uncsv(e.target.value) })}/></div>
                      <div><label>提示</label><input value={x.hint} onChange={e => upd('tr', i, { hint: e.target.value })}/></div>
                    </div>
                  </div>
                  <button type="button" className="gn-del" onClick={() => del('tr', i)}>刪</button>
                </div>
              ))}
            </div>
          )}
        </div>
        {/* v542（Alan：「不然之後合併單字 或是文法 都全部出在一個練習 也太累」）
            跟一鍵出單字用同一條切法、同一個預設值。 */}
        {!path && <div className="qs-split" style={{ margin: '0 18px' }}>
          <label className="qs-split-l">一個練習最多</label>
          <input className="qs-split-n" type="number" min="2" max="40" value={gnMaxQ}
            onChange={e => setGnMaxQ(Math.max(2, Math.min(40, +e.target.value || 10)))}/>
          <span className="qs-split-l">題</span>
          <span className="qs-split-n2">{(() => {
            const n4 = (list, zh) => {
              const L = (list || []).length;
              if (!L) return null;
              const g = window.qsChunkEven ? window.qsChunkEven(list, gnMaxQ) : [list];
              return g.length > 1 ? `${zh} ${g.length} 份（${g.map(x => x.length).join('+')} 題）` : null;
            };
            const bits = [n4(res.mcq, '選擇題'), n4(res.fill, '填空題'),
                          n4(res.rw, '改寫句子'), n4(res.tf, '句型轉換'),
                          n4(res.write, '造句')].filter(Boolean);
            return bits.length ? '會拆開：' + bits.join('　·　') : '這一份每種題型都在上限內，不會被拆開';
          })()}</span>
        </div>}
        <div className="modal-foot">
          <button className="btn ghost" onClick={() => setRes(null)}>← 重新設定</button>
          <button className="btn primary" disabled={lsBusy || tsBusy || !unitsN} onClick={() => {
            if (!steps.length && !confirm('這一份沒有互動教學，練習就不會上鎖（學生可以直接做題）。\n確定要先建立嗎？')) return;
            if (onCreate({
              path, test: res.test || [],                                    // v811 闖關路線
              maxQ: path ? 10 : gnMaxQ,
              title: (title || res.sheet.topic || '文法練習').trim(), cat, grade, topic: res.sheet.topic,
              lesson: res.lesson, mcq: res.mcq, fill: res.fill, tr: res.tr, rw: res.rw || [],
              srcNotes: res.sheet ? res.sheet.notes : '',                     // v466：留著給「排複習」重出題目用
              write: res.write || [], tf: res.tf || [], ord: res.ord || [],   // v462 ③②①
              edit: res.edit || null, diag: res.diag || [],                   // v467 康橋
              circle: res.circle || [], sort: soSets[0] || null,
              circleSets: ciSets, sortSets: soSets,          // v461：每一組各建一個單元
              caseMatters: !!res.caseMatters,
              toWeek: dest.target, assign: assign ? (perStudent ? { students: who } : { dueDate: due }) : null,
            }) !== false) keep.done();
          }}>建立 {unitsN} 個單元{dest.tag} →</button>
        </div>
      </div>
    </div>
  );
}

/* 校稿完 → 真正的單元。練習三份都帶 requires（教學 id）：沒學完的學生會看到鎖 */
function gnBuildItems({ title, topic, srcNotes, lesson, mcq, fill, tr, rw, write, tf, ord, edit, diag, circle, sort, circleSets, sortSets, caseMatters, maxQ, path, test }) {
  const stamp = Date.now();
  const rnd = () => Math.random().toString(36).slice(2, 5);
  const g = title;
  const out = [];
  /* ══ v542（Alan：「不然之後合併單字 或是文法 都全部出在一個練習 也太累」）══
     跟單字那邊用**同一個** qsChunkEven／qsPartTitle，不要各寫一份。
     ⚠ 只有一份時完全不加字尾——文法平常一種就 8 題，本來就不會被切到。 */
  const cap = Math.max(1, +maxQ || window.QS_MAX_Q || 10);
  const chunk = (list) => (window.qsChunkEven ? window.qsChunkEven(list, cap) : (list.length ? [list] : []));
  const partTitle = (t, i, n) => (window.qsPartTitle ? window.qsPartTitle(t, i, n) : t);
  /* 一種題型切成好幾份：order 用小數排在一起，側欄順序不會亂掉 */
  const pushSplit = (list, order, make) => {
    const parts = chunk(list);
    parts.forEach((grp, k) => out.push({ ...make(grp, k, parts.length),
      order: order + k * 0.001 }));
  };
  const steps = ((lesson && lesson.steps) || []).map(window.gnValidStep).filter(Boolean);
  const lessonId = steps.length ? 'gn' + stamp + 'ls' + rnd() : null;
  if (lessonId) {
    /* v466：把「這一課在教什麼」存進教學單元。
       ⚠ 以前生成完就丟掉了——所以兩週後想重出一份不一樣的文法題，
         手上只剩互動教學的內容，沒有老師原本的教學重點。
       存了之後，複習就能用同一份教學重點重出題目（跟單字那邊一樣）。
       只存前 4000 字，照片讀出來的長作業不會把整份課程撐爆。 */
    out.push({ id: lessonId, type: 'lesson', group: g, order: 0,
      title: `${g} · 先學一下`, zh: `互動教學 · ${steps.length} 步 · 學完才能開始練習`,
      srcTopic: topic || g, srcNotes: String(srcNotes || '').slice(0, 4000),
      lead: lesson.lead || '', steps, outro: lesson.outro || '' });
  }
  const req = lessonId ? { requires: lessonId } : {};
  const cs = caseMatters ? { caseSensitive: true } : {};   // v429：大小寫是考點的單元，打字題要分大小寫
  /* v444 找出來＝現成的「圈選題」；分一分＝現成的「單字分類」。
     沿用既有題型＝計分、星星（AUTO_STAR_KIND 的 pct）、只重做錯的、側欄歸戶全部自動有。 */
  /* v461（Alan：「只能出一組找出來、分一分，但有時候我想出兩組三組」）：
     circleSets／sortSets 是「每一組一個單元」；沒有就退回舊的單一 circle／sort，
     所以舊的呼叫端（校稿畫面、測試）完全不用改。
     ⚠ 每一組都要有自己的 id 與標題（找出來 1／找出來 2），不然側欄分不出誰是誰。 */
  const circleList = (Array.isArray(circleSets) && circleSets.length) ? circleSets : (circle ? [circle] : []);
  circleList.forEach((set, k) => {
    const good = (set || []).filter(x => x && x.sentence && ((x.answers || []).length || x.answer));
    if (!good.length) return;
    const nth = circleList.length > 1 ? ` ${k + 1}` : '';
    const what = good[0].findZh || good[0].find || 'words';
    out.push({ id: 'gn' + stamp + 'ci' + k + rnd(), type: 'circle-answer', group: g, order: 1 + k * 0.01, ...req,
      title: `${g} · 找出來${nth}`, zh: `${good.length} 題 · Find the ${what}`,
      circleInstruction: `Tap every ${what} in each sentence (there may be more than one).`,
      circleQuestions: good.map((x, i) => ({ id: 'c' + stamp + k + i + rnd(), sentence: x.sentence,
        answers: (x.answers && x.answers.length ? x.answers : [x.answer]).filter(Boolean),
        answer: (x.answers && x.answers[0]) || x.answer, explain: x.explain || '' })) });
  });
  const sortList = (Array.isArray(sortSets) && sortSets.length) ? sortSets : (sort ? [sort] : []);
  sortList.forEach((set, k) => {
    const good = (set && (set.words || []).length >= 4 && (set.categories || []).length >= 2) ? set : null;
    if (!good) return;
    const nth = sortList.length > 1 ? ` ${k + 1}` : '';
    out.push({ id: 'gn' + stamp + 'ws' + k + rnd(), type: 'word-sort', group: g, order: 2 + k * 0.01, ...req,
      title: `${g} · 分一分${nth}`, zh: `${good.words.length} 個字 · ${good.instruction}`,
      sortCategories: good.categories,
      sortWords: good.words.map((w, i) => ({ id: 'w' + stamp + k + i + rnd(), word: w.word, category: w.category })) });
  });
  const goodMcq = (mcq || []).filter(x => x && x.q && (x.options || []).length >= 2);
  if (goodMcq.length) pushSplit(goodMcq, 3, (grp, k, n) => ({
    id: 'gn' + stamp + 'qz' + k + rnd(), type: 'quiz', group: g, ...req,
    title: partTitle(`${g} · 選擇題`, k, n), zh: `${grp.length} 題 · 選出正確的答案`, shuffle: true,
    questions: grp.map((x, i) => ({ id: 'q' + stamp + k + '_' + i + rnd(), q: x.q, options: x.options, answer: x.answer, explain: x.explain || '' })) }));
  const goodFill = (fill || []).filter(x => x && x.prompt && x.answer);
  if (goodFill.length) pushSplit(goodFill, 4, (grp, k, n) => ({
    id: 'gn' + stamp + 'fb' + k + rnd(), type: 'type-answer', variant: 'fill', group: g, ...req, ...cs,
    title: partTitle(`${g} · 填空題`, k, n), zh: `${grp.length} 題 · 把空格填上正確的字`, instruction: '把 ________ 填上正確的字',
    pairs: grp.map((x, i) => ({ id: 'p' + stamp + 'f' + k + '_' + i + rnd(), prompt: x.prompt, answer: x.answer, accept: x.accept || [], explain: x.explain || '' })) }));
  const goodRw = (rw || []).filter(x => x && x.wrong && x.answer && x.wrong !== x.answer);
  if (goodRw.length) pushSplit(goodRw, 5, (grp, k, n) => ({
    id: 'gn' + stamp + 'rw' + k + rnd(), type: 'type-answer', variant: 'rewrite', group: g, ...req, ...cs,
    title: partTitle(`${g} · 改寫句子`, k, n), zh: `${grp.length} 題 · 把整句重寫一次`, instruction: '把句子裡錯的地方改對，整句重寫一次',
    pairs: grp.map((x, i) => ({ id: 'p' + stamp + 'r' + k + '_' + i + rnd(), prompt: x.wrong, answer: x.answer, accept: [], explain: x.explain || '' })) }));
  /* ══ v467：康橋的兩種招牌題型 ══
     ① 整段改錯 → 拆成兩個單元，跟康橋考卷一模一樣的兩步：
        （a）circle-answer：讀整段、把錯的字圈出來（v444 的圈選題本來就支援複選）
        （b）type-answer：把正確的字寫出來
        ⚠ 不新增題型——v414 的教訓：新題型要註冊 20 個地方，漏一個就沒星星。
     ② 先判斷再改正 → quiz（選錯誤類型）＋ type-answer（改寫），用 requires 串成兩步。 */
  if (edit && (edit.errors || []).length >= 2) {
    const n = edit.errors.length;
    const head = edit.title ? `${edit.title} — ` : '';
    // （a）圈出錯的地方：一句一題，答案＝那一句裡錯的那幾個字
    const rows = edit.errors.filter(e => e.sentence);
    if (rows.length) {
      out.push({ id: 'gn' + stamp + 'ed' + rnd(), type: 'circle-answer', group: g, order: 10, ...req,
        title: `${g} · 找出錯誤`, zh: `${n} 個錯 · ${head}把寫錯的地方圈出來`,
        circleInstruction: `There are ${n} mistakes in this paragraph. Tap the words that are wrong.`,
        passage: edit.paragraph,
        /* 🔴 v479：只圈「真的改到的那幾個字」（e.mark）。
           本來是把整個詞組拆開全部當答案 → 「more crunchier」連沒錯的 crunchier
           也要圈、「good than」連 than 也要圈（Alan 回報）。 */
        circleQuestions: rows.map((e, i) => {
          const mk = (e.mark && e.mark.length ? e.mark : e.wrong.split(/\s+/)).filter(Boolean);
          return { id: 'e' + stamp + i + rnd(), sentence: e.sentence,
                   answers: mk, answer: mk[0], explain: e.why || '' };
        }) });
    }
    /* （b）寫出正確的字（康橋原卷：Write the corrected words in the boxes）
       🔴 v479（Alan：「改成正確的跟改寫句子有什麼差別？怎麼長一樣」「怎麼有三個一樣」）：
         本來要學生打**整句**，所以跟「改寫句子」「改成正確的句子」三個長得一模一樣，
         而且一個小框要塞一整句（Alan：「這麼小誰看得到」）。
         康橋原卷本來就只要寫**改好的那幾個字**——改回去，三種題型就真的不一樣了：
           · 改成正確的　　（這個）＝只寫改好的那幾個字
           · 改寫句子　　　　　　　＝照指示把整句重寫
           · 改成正確的句子（診斷）＝先看出錯在哪，再把整句寫對 */
    out.push({ id: 'gn' + stamp + 'ec' + rnd(), type: 'type-answer', variant: 'word', group: g, order: 11, ...req, ...cs,
      title: `${g} · 改成正確的`, zh: `${n} 題 · 只要寫改對的那幾個字`,
      instruction: '把圈出來的地方改對——只要寫那幾個字，不用寫整句',
      pairs: edit.errors.map((e, i) => ({ id: 'p' + stamp + 'e' + i + rnd(),
        prompt: e.sentence || edit.paragraph, wrongPart: e.wrong,
        answer: e.right, accept: [e.right], explain: e.why || '' })) });
  }

  /* ② 先判斷錯誤類型，再改正（康橋 G3 的 Subjects and Predicates） */
  const goodDiag = (diag || []).filter(x => x && x.broken && x.fixed && (x.kinds || []).length >= 2);
  if (goodDiag.length) {
    const dxId = 'gn' + stamp + 'dx' + rnd();
    out.push({ id: dxId, type: 'quiz', group: g, order: 12, ...req,
      title: `${g} · 錯在哪裡`, zh: `${goodDiag.length} 題 · 先看出是哪一種錯`, shuffle: true,
      questions: goodDiag.map((x, i) => ({ id: 'q' + stamp + 'd' + i + rnd(),
        q: `What is wrong with this sentence?\n"${x.broken}"`,
        options: x.kinds, answer: x.answer, explain: x.why || '' })) });
    // 看出錯在哪，才解鎖「改正」——跟康橋的兩段式一樣
    /* 🔴 v480：改寫那一步只收「從句子本身就改得回來」的題目。
       「ran across the line.」→「My dad ran across the line.」那種（Missing Subject）
       主詞要學生自己想，用標準答案比對一定誤判——判斷題照出，但不要叫他重寫。 */
    const rwDiag = goodDiag.filter(x => x.canRewrite !== false);
    if (rwDiag.length) out.push({ id: 'gn' + stamp + 'df' + rnd(), type: 'type-answer', variant: 'rewrite', group: g, order: 13,
      requires: dxId, ...cs,
      title: `${g} · 改成正確的句子`, zh: `${rwDiag.length} 題 · 你剛剛看出錯在哪了——把整句寫對`,
      instruction: '把整句重寫一次（剛剛那一題已經告訴你錯在哪一類）',
      pairs: rwDiag.map((x, i) => ({ id: 'p' + stamp + 'x' + i + rnd(),
        prompt: x.broken, answer: x.fixed, accept: [], explain: x.why || '' })) });
  }

  /* v462 ③ 造句 → 沿用 writing-practice（AI 批改、五星、星星規則都現成）。
     writingPrompts 的 word 欄位就是「要檢查什麼」，checkWriting 會拿它當批改依據，
     所以放「一定要用到的文法特徵」而不是單字。 */
  const goodWrite = (write || []).filter(x => x && x.prompt && x.must);
  if (goodWrite.length) pushSplit(goodWrite, 7, (grp, k, n) => ({
    id: 'gn' + stamp + 'wr' + k + rnd(), type: 'writing-practice', group: g, ...req,
    title: partTitle(`${g} · 造句`, k, n), zh: `${grp.length} 題 · 自己寫一句，AI 批改`,
    instruction: '每一題寫一個英文句子，一定要用到這一課的文法。',
    writingPrompts: grp.map((x, i) => ({ id: 'w' + stamp + k + '_' + i + rnd(),
      word: x.must, zh: '', instruction: x.prompt + (x.hint ? `  (${x.hint})` : '') })) }));

  /* v462 ② 句型轉換 → type-answer 的新 variant 'transform'。
     題幹寫成「原句 → 要改成什麼」，學生打出轉換後的句子。 */
  const goodTf = (tf || []).filter(x => x && x.prompt && x.answer && x.task);
  if (goodTf.length) pushSplit(goodTf, 8, (grp, k, n) => ({
    id: 'gn' + stamp + 'tf' + k + rnd(), type: 'type-answer', variant: 'transform', group: g, ...req, ...cs,
    title: partTitle(`${g} · 句型轉換`, k, n), zh: `${grp.length} 題 · 把句子換一種說法`, instruction: 'Change each sentence as the task says.',
    pairs: grp.map((x, i) => ({ id: 'p' + stamp + 'x' + k + '_' + i + rnd(),
      prompt: `${x.prompt}\n→ ${x.task}`, answer: x.answer, accept: x.accept || [], explain: x.explain || '' })) }));

  /* v462 ① 排順序 → 新題型 sentence-order（字塊排句子）。 */
  const goodOrd = (ord || []).filter(x => x && (x.words || []).length >= 4);
  if (goodOrd.length) out.push({ id: 'gn' + stamp + 'so' + rnd(), type: 'sentence-order', group: g, order: 9, ...req,
    title: `${g} · 排順序`, zh: `${goodOrd.length} 句 · 把字排成正確的句子`, instruction: 'Put the words in the right order.',
    orderQuestions: goodOrd.map((x, i) => ({ id: 'o' + stamp + i + rnd(), words: x.words, hint: x.hint || '', explain: x.explain || '' })) });

  const goodTr = (tr || []).filter(x => x && x.zh && x.answer);
  if (goodTr.length) out.push({ id: 'gn' + stamp + 'tr' + rnd(), type: 'type-answer', variant: 'translate', group: g, order: 6, ...req, ...cs,
    topic: topic || g, title: `${g} · 中翻英`, zh: `${goodTr.length} 題 · 看中文，打出英文句子`,
    pairs: goodTr.map((x, i) => ({ id: 'p' + stamp + 't' + i + rnd(), prompt: x.zh, answer: x.answer, accept: x.accept || [], hint: x.hint || '', explain: x.explain || '' })) });
  if (path && window.GrammarPath) return window.GrammarPath.arrange(out, test, g, stamp);   // v811：固定路線＋總測驗
  return out;
}

/* ── v437：「讀之前先知道」的步驟編輯器（📖 出閱讀理解 與 分段閱讀 共用）──────────
   v436 這段 JSX 本來寫死在 ReadingGenModal 裡；分段閱讀也要用，所以抽出來。
   兩邊的行為完全一樣（改字、換圖、上傳、刪一步、整份重出）。 */
function BgStepsEditor({ bg, onChange, onRedo, busy, onErr }) {
  const steps = (bg && bg.steps) || [];
  /* v442（Alan：「可以讓 AI 自己找給我？」）：用 AI 給的關鍵字去免費圖庫抓圖，
     只補「還沒有圖」的那幾步，老師自己放的不會被蓋掉。 */
  const [autoImg, setAutoImg] = useS(false);
  const autoFillImages = async () => {
    if (!window.autoFindImage) return;
    setAutoImg(true);
    const next = { ...bg, steps: steps.slice() };
    let got = 0;
    for (let i = 0; i < next.steps.length; i++) {
      const st = next.steps[i];
      if (st.kind !== 'learn' || st.img) continue;
      try {
        const url = await window.autoFindImage(st.imgHint || st.say);
        if (url) { next.steps[i] = { ...st, img: url }; got++; }
      } catch (e) { /* 找不到就跳過這一步 */ }
    }
    onChange(next);
    setAutoImg(false);
    if (!got && onErr) onErr('圖庫這次沒找到合適的圖——可以改一下「建議放的圖」的關鍵字，或自己上傳。');
  };
  const setStep = (i, k, v) => onChange({ ...bg, steps: steps.map((x, j) => j === i ? { ...x, [k]: v } : x) });
  const setEx   = (i, k, v) => onChange({ ...bg, steps: steps.map((x, j) => j === i ? { ...x, examples: x.examples.map((e, m) => m === k ? { ...e, en: v } : e) } : x) });
  const setOpt  = (i, k, v) => onChange({ ...bg, steps: steps.map((x, j) => j === i ? { ...x, options: x.options.map((o, m) => m === k ? v : o) } : x) });
  const delStep = (i) => onChange({ ...bg, steps: steps.filter((_, j) => j !== i) });
  const upload = async (i, file) => {
    if (!file || !window.uploadFlashcardImage) return;
    try { setStep(i, 'img', await window.uploadFlashcardImage(file)); }
    catch (e) { if (onErr) onErr('圖片上傳失敗：' + ((e && e.message) || '請換一張')); }
  };
  return (
    <div className="rc-bg">
      <div className="rc-bg-top">
        <input className="rc-in" value={(bg && bg.lead) || ''} placeholder="開場白（一句中文，例如：這篇在講南極的企鵝）"
          onChange={e => onChange({ ...bg, lead: e.target.value })}/>
        <button type="button" className="rc-bg-redo" disabled={autoImg} onClick={autoFillImages}>
          {autoImg ? '找圖中…' : '🖼️ AI 自動配圖'}
        </button>
        {onRedo && (
          <button type="button" className="rc-bg-redo" disabled={busy} onClick={onRedo}>
            {busy ? '重新產生中…' : '🔄 重新產生'}
          </button>
        )}
      </div>
      {steps.map((st, i) => (
        <div key={i} className="rc-q">
          <div className="rc-q-head">
            <span className="rc-n">{i + 1}</span>
            <span className="rc-skilltag">{st.kind === 'learn' ? '📖 學一個重點' : '👆 選一選'}</span>
            <button type="button" className="rc-x" onClick={() => delStep(i)}>✕</button>
          </div>
          {st.kind === 'learn' ? (
            <>
              <input className="rc-in" value={st.say} onChange={e => setStep(i, 'say', e.target.value)} placeholder="一句中文重點（越簡單越好）"/>
              {(st.examples || []).map((ex, k) => (
                <input key={k} className="rc-in" value={ex.en} onChange={e => setEx(i, k, e.target.value)} placeholder="英文例句"/>
              ))}
              <div className="rc-bg-img">
                {st.img
                  ? <img src={st.img} alt="" className="rc-bg-thumb"/>
                  : <span className="rc-bg-hint">建議放的圖：<b>{st.imgHint || '（你自己決定）'}</b></span>}
                <input className="rc-in" value={st.img || ''} onChange={e => setStep(i, 'img', e.target.value)} placeholder="圖片網址（可留白）"/>
                <label className="rc-bg-up">📷 上傳
                  <input type="file" accept="image/*" hidden onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; upload(i, f); }}/>
                </label>
                {st.img && <button type="button" className="rc-x" onClick={() => setStep(i, 'img', '')}>移除圖</button>}
              </div>
            </>
          ) : (
            <>
              <input className="rc-in" value={st.q} onChange={e => setStep(i, 'q', e.target.value)} placeholder="問題"/>
              {(st.options || []).map((o, k) => (
                <label key={k} className={'rc-opt' + (st.answer === k ? ' on' : '')}>
                  <input type="radio" checked={st.answer === k} onChange={() => setStep(i, 'answer', k)}/>
                  <span className="rc-opt-l">{'ABCD'[k]}</span>
                  <input className="rc-in" value={o} onChange={e => setOpt(i, k, e.target.value)}/>
                </label>
              ))}
              <input className="rc-in rc-why" value={st.why || ''} onChange={e => setStep(i, 'why', e.target.value)} placeholder="中文解說（答對後給學生看）"/>
            </>
          )}
        </div>
      ))}
      <div className="rc-note">學生要把這幾步做完，才會解鎖後面的題目（跟 ✏️ 出文法一樣）。</div>
    </div>
  );
}

function RpSkillPick({ value, onChange }) {
  const S = window.ReadingPath.SKILLS, max = window.ReadingPath.MAX_SKILLS;
  return <div className="gr-ai-chips">{Object.keys(S).map(k => { const on = value.indexOf(k) >= 0; return (
    <button key={k} type="button" aria-pressed={on} title={S[k].en} className={'gr-ai-chip' + (on ? ' on' : '')} disabled={!on && value.length >= max}
      onClick={() => onChange(on ? value.filter(x => x !== k) : value.concat(k))}>{S[k].ico} {S[k].zh}</button>); })}</div>;
}
function ReadingGenModal({ open, categories, defaultCat, perStudent, roster, defaultTitle, defaultText, weekId, weekChoices, groupNamesOf, onClose, onCreate }) {
  const [nudgeCls, nudge] = useModalNudge();   // v461：點背景不關閉，只晃一下
  const SK = window.RC_SKILLS || {};
  const [title, setTitle]   = useS('');
  const [text, setText]     = useS('');
  const [cat, setCat]       = useS(defaultCat || 'reading');
  const [grade, setGrade]   = useS('g4');
  const [nMcq, setNMcq]     = useS(10);
  const [nSa, setNSa]       = useS(5);
  const [skills, setSkills] = useS({ 'problem-solution': true, 'cause-effect': true, 'sequence': true, 'compare-contrast': true });
  /* v415（Alan：「這個也幫我多加額外的 reading skill 題目」）：
     跟上面那組不一樣——上面是「拖卡片的活動」，這裡是「選擇題，只是問的角度指定技巧」。 */
  const [qSkills, setQSkills] = useS({});
  const [qsN, setQsN]         = useS(2);
  const [path, setPath]       = useS(!!window.ReadingPath);   // v812：闖關路線／自己挑題型
  const [pSkills, setPSkills] = useS([]);                     // 空的＝AI 依文章挑
  const [tsBusy, setTsBusy]   = useS(false);
  const [keepPassage, setKeepPassage] = useS(true);
  const [aiNote, setAiNote] = useS('');        // v445：這次的特別要求（直接寫給 AI）
  /* v436（Alan：「還缺少了一開始的 background 給學生的背景知識…希望跟 grammar 一樣有互動式學習」） */
  const [bg, setBg]         = useS(true);      // 要不要先教背景知識
  const [bgBusy, setBgBusy] = useS(false);     // 校稿頁按「重新產生」時
  const [busy, setBusy]     = useS(null);     // { done, total, label }
  const [err, setErr]       = useS('');
  const [res, setRes]       = useS(null);     // { mcq, sa, blocks }
  const [tab, setTab]       = useS(0);
  const [assign, setAssign] = useS(true);
  const [due, setDue]       = useS('');
  const [who, setWho]       = useS([]);

  useE(() => {
    if (!open) return;
    setTitle(defaultTitle || ''); setText(defaultText || '');   /* v517：💬 直接貼一篇文章進來就能出 */ setCat(defaultCat || 'reading'); setGrade('g4');   // v454
    setNMcq(10); setNSa(5); setKeepPassage(true); setBg(true); setBgBusy(false);
    setSkills({ 'problem-solution': true, 'cause-effect': true, 'sequence': true, 'compare-contrast': true });
    setQSkills({}); setQsN(2); setPath(!!window.ReadingPath); setPSkills([]); setTsBusy(false);
    setBusy(null); setErr(''); setRes(null); setTab(0); setAssign(true); setWho([]);
    const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
    setDue(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }, [open]);
  const dest = useDestWeek({ open, weekId, weekChoices, groupNamesOf, setDue });   // v834
  const keep = useGenKeep('reading', { open, has: !!res, busy: !!busy, title: title.trim(),
    data: { path, title, text, cat, grade, aiNote, res, bg, keepPassage, assign, due, who, toWeek: dest.saved },
    apply: (d) => { setPath(!!d.path); setTitle(d.title); setText(d.text); setCat(d.cat); setGrade(d.grade); setAiNote(d.aiNote || ''); setBg(d.bg);
      setKeepPassage(d.keepPassage); setAssign(d.assign); gkDue(d.due, setDue); setWho(d.who || []); dest.restore(d.toWeek); setBusy(null); setErr(''); setTab(0); setRes(d.res); } });
  if (!open) return null;

  const kinds = Object.keys(SK).filter(k => skills[k]);
  const QSK = window.RC_QSKILLS || {};
  const qKinds = Object.keys(QSK).filter(k => qSkills[k]);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const ready = title.trim() && words >= 40 && (path || nMcq > 0 || nSa > 0 || kinds.length > 0 || (qKinds.length > 0 && qsN > 0));

  const rpAi = { ask: window._aiAsk, model: (typeof GN_READ_MODEL !== 'undefined' && GN_READ_MODEL) || 'claude-sonnet-5' };
  const runPath = async () => {
    setErr(''); setBusy({ done: 0, total: 4, label: '讀文章中' });
    try {
      const r = await window.ReadingPath.make({ ...rpAi, segs: window.ReadingPath.split(text), title: title.trim(), grade, note: aiNote, skills: pSkills,
        guided: window.aiMakeGuidedQuestions, background: window.aiMakeReadingBackground, onProgress: (done, total, label) => setBusy({ done, total, label }) });
      const segQs = []; r.bySeg.forEach((l, i) => l.forEach(q => segQs.push({ ...q, seg: i })));
      setRes({ path: true, mcq: segQs, sa: r.final.map(q => ({ id: q.id, question: q.q || '', keyPoints: q.keyPoints || '' })), blocks: r.blocks, skillQs: [], test: r.test, segs: r.segs, background: r.background }); setTab(0);
      if (r.errors.length) setErr(`${r.errors.join('、')}這次沒有產生成功，其他的都好了。可以先建立，或按「← 重新設定」再出一次。`);
    } catch (e) { setErr((e && e.message) || 'AI 出題失敗，請再試一次。'); }
    setBusy(null);
  };
  const redoTest = async () => {
    setTsBusy(true); setErr('');
    const got = await window.ReadingPath.makeTest({ ...rpAi, title: title.trim(), passage: res.segs.join('\n\n'), grade, note: aiNote, used: res.mcq.map(x => x.q).concat(res.sa.map(x => x.question), (res.test || []).map(x => x.q)) }).catch(() => []);
    if (got.length >= window.ReadingPath.MIN) setRes(r => ({ ...r, test: got })); else setErr('總測驗這次沒有產生成功，請再按一次。');
    setTsBusy(false);
  };
  const run = async () => {
    if (path) return runPath();
    setErr('');
    setBusy({ done: 0, total: Math.ceil(nMcq / 5) + (nSa ? 1 : 0) + kinds.length + (qsN ? qKinds.length : 0), label: '讀文章中' });
    try {
      /* v436：背景知識跟題目同時產生，而且各自成敗——背景失敗不能把整批題目拖下水
         （v429 出文法踩過同一個坑：Promise.all 一個失敗全部丟掉）。 */
      const [r, bgR] = await Promise.all([
        window.aiMakeReadingSet({
          passage: text, title: title.trim(), grade, mcq: nMcq, sa: nSa, skills: kinds,
          qSkills: qKinds, qSkillN: qsN, teacherNote: aiNote,
          onProgress: (done, total, label) => setBusy({ done, total, label }),
        }),
        (bg && window.aiMakeReadingBackground)
          ? window.aiMakeReadingBackground({ passage: text, title: title.trim(), grade, teacherNote: aiNote }).then(v => ({ v }), e => ({ e }))
          : Promise.resolve(null),
      ]);
      setRes({ ...r, background: (bgR && bgR.v) || null }); setTab(0);
      if (bg && bgR && bgR.e) setErr('背景知識這次沒有產生成功——題目都好了，可以在校稿頁按「🔄 重新產生」，或直接建立（不會上鎖）。');
    } catch (e) { setErr((e && e.message) || 'AI 出題失敗，請再試一次。'); }
    setBusy(null);
  };

  /* v415：選擇題有兩份（一般的 mcq、閱讀技巧題 skillQs），編輯 UI 完全一樣 →
     處理函式改成吃「哪一份」，不要把整段 JSX 複製第二遍。 */
  const updMcqIn = (key, i, k, v) => setRes(r => ({ ...r, [key]: r[key].map((x, j) => j === i ? { ...x, [k]: v } : x) }));
  const updOptIn = (key, i, oi, v) => setRes(r => ({ ...r, [key]: r[key].map((x, j) => j === i ? { ...x, options: x.options.map((o, k) => k === oi ? v : o) } : x) }));
  const delMcqIn = (key, i) => setRes(r => { const n = r[key].filter((_, j) => j !== i); if (!n.length) setTab(0); return { ...r, [key]: n }; });
  const updSa  = (i, k, v) => setRes(r => ({ ...r, sa: r.sa.map((x, j) => j === i ? { ...x, [k]: v } : x) }));
  const delSa  = (i) => setRes(r => { const n = r.sa.filter((_, j) => j !== i); if (!n.length) setTab(0); return { ...r, sa: n }; });
  const updBlk = (i, nb) => setRes(r => ({ ...r, blocks: r.blocks.map((x, j) => j === i ? nb : x) }));
  /* v436 背景知識：步驟的編輯交給共用的 BgStepsEditor（分段閱讀也用同一個），這裡只管「重新產生」 */
  const redoBg = async () => {
    setBgBusy(true); setErr('');
    try {
      const l = await window.aiMakeReadingBackground({ passage: text, title: title.trim(), grade, teacherNote: aiNote });
      setRes(r => ({ ...r, background: l }));
    } catch (e) { setErr('背景知識還是沒有產生成功，請再按一次；或直接建立（練習就不會上鎖）。'); }
    setBgBusy(false);
  };
  const delBlk = (i) => setRes(r => ({ ...r, blocks: r.blocks.filter((_, j) => j !== i) }));

  /* ⚠ 不要寫成 const AssignBox = () => … 再 <AssignBox/>（v380 踩過）：
     每次重繪都是新的元件型別，React 會整段拆掉重掛，勾第二個學生時第一個就點不到。 */
  const assignBox = () => (<>
    {dest.box(cat, title.trim())}
    <div className={'qs-assign' + (assign ? ' on' : '')}>
      <label className="qs-assign-head">
        <input type="checkbox" checked={assign} onChange={e => setAssign(e.target.checked)}/>
        <span>建立後<b>整組直接指派</b>（這篇文章的練習一次派出去）</span>
      </label>
      {assign && (perStudent ? (
        <div className="qs-who">
          <div className="qs-who-bar">
            <span>指派給（{who.length}/{(roster || []).length}）</span>
            <button type="button" onClick={() => setWho((roster || []).map(r => r.email))}>全選</button>
            <button type="button" onClick={() => setWho([])}>全不選</button>
          </div>
          <div className="qs-who-list">
            {(roster || []).map(r => (
              <label key={r.email} className={'qs-who-item' + (who.indexOf(r.email) >= 0 ? ' on' : '')}>
                <input type="checkbox" checked={who.indexOf(r.email) >= 0}
                  onChange={e => setWho(w => e.target.checked ? w.concat(r.email) : w.filter(x => x !== r.email))}/>
                {r.name || r.email}
              </label>
            ))}
            {!(roster || []).length && <span className="qs-who-empty">名單還沒載入</span>}
          </div>
        </div>
      ) : (
        <div className="qs-due">
          <label>截止日</label>
          <input type="date" value={due} onChange={e => setDue(e.target.value)}/>
          <span className="qs-due-n">整組會出現在學生的「今天的任務」</span>
        </div>
      ))}
    </div>
  </>);

  const payload = () => ({
    title: title.trim(), cat, passage: keepPassage ? text.trim() : '',
    mcq: res.mcq, sa: res.sa, blocks: res.blocks, skillQs: res.skillQs || [],
    background: (res.background && (res.background.steps || []).length) ? res.background : null,
    toWeek: dest.target, assign: assign ? (perStudent ? { students: who } : { dueDate: due }) : null,
    ...(res.path ? { prebuilt: window.ReadingPath.build({ title, background: res.background, segs: res.segs, blocks: res.blocks, test: res.test,
      bySeg: res.segs.map((_, i) => res.mcq.filter(q => q.seg === i).map(({ seg, ...q }) => q)), final: res.sa.map(q => ({ id: q.id, kind: 'short', q: q.question.trim(), keyPoints: q.keyPoints.trim() })) }) } : {}),
  });

  // ───────────────────────── 設定畫面 ─────────────────────────
  if (!res) {
    return (
      /* v261 的教訓：出到一半點到背景會全部不見。出題中／校稿中一律不讓背景關閉。 */
      <div className="modal-backdrop" onClick={nudge}>
        <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
          <div className="modal-head">
            <h3>📖 出閱讀理解 <em>貼文字稿，一次做好整套練習</em></h3>
            <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}>✕</button>
          </div>
          <div className="modal-body">
            <GenKeepBar keep={keep}/>
            <div className="rc-two">
              <label className="rc-lab">文章標題（會變成這一組的名字）
                <input value={title} onChange={e => setTitle(e.target.value)} placeholder="例：Wolf Island"/>
              </label>
              <label className="rc-lab">放到哪個分類
                <select value={cat} onChange={e => setCat(e.target.value)}>
                  {(categories || []).map(c => <option key={c.id} value={c.id}>{c.label || c.name || c.id}</option>)}
                </select>
              </label>
            </div>

            <div className="field">
              <label className="field-label">📄 文章／影片文字稿</label>
              <textarea className="rc-ta" rows={9} value={text} onChange={e => setText(e.target.value)}
                placeholder={'把整篇文章或 YouTube 逐字稿貼進來（英文）。\n有時間碼（0:04 之類）也沒關係，AI 會自己忽略。'}/>
              <div className="field-help">
                目前 <b>{words}</b> 個字{words > 0 && words < 40 ? '（太短了，至少要 40 字）' : ''}。
                AI 只會考文章裡有的東西，不會自己加料。
              </div>
            </div>

            <div className="rc-two">
              <label className="rc-lab">學生年級（決定用字難度）
                <select value={grade} onChange={e => setGrade(e.target.value)}>
                  <option value="g1">G1 一年級</option><option value="g2">G2 二年級</option>
                  <option value="g3">G3 三年級</option>
                  <option value="g4">G4 四年級</option><option value="g5">G5 五年級</option>
                  <option value="g6">G6 六年級</option>
                </select>
              </label>
              {!path && (<><label className="rc-lab">📝 選擇題
                <select value={nMcq} onChange={e => setNMcq(+e.target.value)}>
                  <option value={0}>不要</option><option value={5}>5 題</option>
                  <option value={10}>10 題</option><option value={15}>15 題</option><option value={20}>20 題</option>
                </select>
              </label>
              <label className="rc-lab">📖 閱讀簡答（AI 批改）
                <select value={nSa} onChange={e => setNSa(+e.target.value)}>
                  <option value={0}>不要</option><option value={3}>3 題</option>
                  <option value={5}>5 題</option><option value={8}>8 題</option><option value={10}>10 題</option>
                </select>
              </label></>)}
            </div>

            {window.ReadingPath && <div className="gn-mode" role="radiogroup" aria-label="出題方式">
              {[[true, '闖關路線（建議）', '每一篇都一樣：讀之前先知道 → 分段閱讀 → 閱讀技巧 → 總測驗'], [false, '自己挑題型', '選擇題、簡答、技巧題、拖卡片…自己決定題數']].map(([v, n, d]) => (
                <button type="button" key={n} role="radio" aria-checked={path === v} className={path === v ? 'on' : ''} onClick={() => setPath(v)}><b>{n}</b><span>{d}</span></button>
              ))}
            </div>}
            {path ? (<div className="field">
              <label className="field-label">🔍 這次練哪種閱讀技巧（最多 2 種；不選＝AI 依文章挑）</label>
              <RpSkillPick value={pSkills} onChange={setPSkills}/>
              <div className="field-help">文章會自動切成幾段，每段 2 題，最後有 2 題自己寫。<b>總測驗</b>每次考 10 題沒做過的新題目，80 分過關；沒過，下一次會多考弱的那一種。出完先校稿，確認了才寫進題庫。</div>
            </div>) : (<>
            {/* v436：讀之前先教背景知識（互動式，跟 ✏️ 出文法同一套播放器） */}
            <label className={'rc-bgbox' + (bg ? ' on' : '')}>
              <input type="checkbox" checked={bg} onChange={e => setBg(e.target.checked)}/>
              <span>
                <b>🧠 先教背景知識</b>（互動式：讀之前先認識人、地、關鍵字，學完才解鎖題目）
                <em>AI 會依文章挑 3~4 個重點＋小測驗；每一步都可以放你自己找的圖片。</em>
              </span>
            </label>

            {/* v415：閱讀技巧「題目」——選擇題形式，一種技巧各出幾題。
                跟下面那一區（拖卡片的活動）是兩回事，所以標題刻意寫清楚。 */}
            <div className="field">
              <div className="rc-qs-head">
                <label className="field-label" style={{margin:0}}>🎯 閱讀技巧題（選擇題形式，每種各出幾題）</label>
                <select value={qsN} onChange={e => setQsN(+e.target.value)} className="rc-qs-n">
                  {[1,2,3,4,5].map(n => <option key={n} value={n}>每種 {n} 題</option>)}
                </select>
              </div>
              <div className="rc-skills">
                {Object.keys(QSK).map(k => (
                  <label key={k} className={'rc-skill rc-skill-q' + (qSkills[k] ? ' on' : '')}>
                    <input type="checkbox" checked={!!qSkills[k]} onChange={e => setQSkills(s2 => ({ ...s2, [k]: e.target.checked }))}/>
                    <span className="rc-skill-ico">{QSK[k].ico}</span>
                    <span className="rc-skill-tx"><b>{QSK[k].en}</b><em>{QSK[k].zh}</em></span>
                  </label>
                ))}
              </div>
              <div className="field-help">
                勾起來的會合成<b>一個</b>「閱讀技巧題」單元（{qKinds.length ? `${qKinds.length} 種 × ${qsN} 題 = ${qKinds.length * qsN} 題` : '還沒勾'}）。
                這是<b>選擇題</b>，跟下面那一區「拖卡片」的活動不一樣，兩個可以同時出。
              </div>
            </div>

            <div className="field">
              <label className="field-label">🔍 閱讀技巧活動 Reading Skills（拖卡片，學校會考的那幾種）</label>
              <div className="rc-skills">
                {Object.keys(SK).map(k => (
                  <label key={k} className={'rc-skill' + (skills[k] ? ' on' : '')}>
                    <input type="checkbox" checked={!!skills[k]} onChange={e => setSkills(s => ({ ...s, [k]: e.target.checked }))}/>
                    <span className="rc-skill-ico">{SK[k].ico}</span>
                    <span className="rc-skill-tx"><b>{SK[k].en}</b><em>{SK[k].zh}</em></span>
                  </label>
                ))}
              </div>
              <div className="field-help">勾起來的會合成<b>一個</b>「閱讀技巧」單元，學生把卡片一張一張放進正確的格子。</div>
            </div>

            <label className="rc-check">
              <input type="checkbox" checked={keepPassage} onChange={e => setKeepPassage(e.target.checked)}/>
              <span>把文章一起存進去（學生練習時可以按 📖 再看一次）</span>
            </label>
            </>)}

            <AiNoteBox value={aiNote} onChange={setAiNote}
              examples="多問人物的心情｜背景知識只要講作者是誰｜簡答題要學生引用文章的句子｜不要考年份數字"/>

            {assignBox()}

            {err && <div className="notify-msg err" style={{ marginTop: 10 }}>⚠️ {err}</div>}
            {busy && (
              <div className="gr-busy">
                <div className="gr-busy-bar"><i style={{ width: (busy.done / Math.max(1, busy.total) * 100) + '%' }}/></div>
                <span>出題中… {busy.done}/{busy.total} · {busy.label}</span>
              </div>
            )}
          </div>
          <div className="modal-foot">
            <button className="btn ghost" onClick={() => keep.close(onClose)} disabled={!!busy}>取消</button>
            <button className="btn primary" onClick={run} disabled={!ready || !!busy}>
              {/* v415: 閱讀技巧題自成一個單元，數量要算進去 */}
              {busy ? '出題中…' : path ? '✨ 開始出題' : `✨ 開始出題（${(nMcq ? 1 : 0) + (nSa ? 1 : 0) + (kinds.length ? 1 : 0) + ((qKinds.length && qsN) ? 1 : 0)} 個單元）`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ───────────────────────── 校稿畫面 ─────────────────────────
  const bgSteps = (res.background && res.background.steps) || [];
  const tabs = []
    .concat(bgSteps.length ? [{ k: 'bg', name: res.path ? '🧠 讀之前' : '🧠 背景知識', n: bgSteps.length }] : [])
    .concat(res.path ? [{ k: 'segs', name: '📄 段落', n: res.segs.length }] : [])
    .concat(res.mcq.length ? [{ k: 'mcq', name: res.path ? '📖 每段的題目' : '📝 選擇題', n: res.mcq.length }] : [])
    .concat((res.skillQs || []).length ? [{ k: 'qs', name: '🎯 閱讀技巧題', n: res.skillQs.length }] : [])
    .concat(res.sa.length ? [{ k: 'sa', name: res.path ? '✍ 讀完自己寫' : '📖 閱讀簡答', n: res.sa.length }] : [])
    .concat(res.blocks.map((b, i) => { const m = (window.ReadingPath && window.ReadingPath.SKILLS[b.kind]) || (window.RC_SKILLS || {})[b.kind] || {}; return { k: 'b', i, name: m.ico + ' ' + m.zh, n: (b.chips || []).length }; }))
    .concat((res.test || []).length ? [{ k: 'test', name: '🏁 總測驗', n: res.test.length }] : []);
  const cur = tabs[Math.min(tab, Math.max(0, tabs.length - 1))];
  const nUnits = res.path ? (bgSteps.length ? 1 : 0) + 1 + res.blocks.length + ((res.test || []).length >= 3 ? 1 : 0) : (bgSteps.length ? 1 : 0) + (res.mcq.length ? 1 : 0) + ((res.skillQs || []).length ? 1 : 0) + (res.sa.length ? 1 : 0) + (res.blocks.length ? 1 : 0);
  /* ⚠ 以前紅色的題目會被 rcBuildItems 靜靜濾掉——老師按了「建立 3 個單元」，
     結果少了 4 題也不會知道。改成擋住按鈕、直接說是哪一頁有問題。 */
  const badTabs = tabs.filter(t => t.k === 'mcq' ? res.mcq.some(q => !rcMcqOk(q))
    : t.k === 'test' ? res.test.some(q => !rcMcqOk(q)) : t.k === 'bg' ? false : t.k === 'segs' ? res.segs.every(x => !x.trim())
    : t.k === 'qs' ? (res.skillQs || []).some(q => !rcMcqOk(q))
    : t.k === 'sa' ? res.sa.some(q => !String(q.question || '').trim() || !String(q.keyPoints || '').trim())
    : !rsOk(res.blocks[t.i]));

  return (
    <div className="modal-backdrop">
      <div className="modal wide" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>📖 校稿 · {title} <em>改完再建立——這是題庫，學生每次看到的都是這一份</em></h3>
          <button className="modal-close" aria-label="關閉" onClick={() => keep.close(onClose)}>✕</button>
        </div>
        <div className="modal-body">
          <div className="gr-tabs">
            {tabs.map((t, i) => (
              <button key={i} className={i === tab ? 'active' : ''} onClick={() => setTab(i)}>{t.name}<em>{t.n}</em></button>
            ))}
          </div>

          <div className="gr-proof">
            {!cur ? <div className="rc-note">這次什麼都沒生出來，回上一步再試一次。</div>
              : cur.k === 'bg' ? (
                <BgStepsEditor bg={res.background} busy={bgBusy} onRedo={redoBg} onErr={setErr}
                  onChange={next => setRes(r => ({ ...r, background: next }))}/>
              )
              : cur.k === 'segs' ? res.segs.map((t, i) => (
                <label key={i} className="rc-lab rp-seg">第 {i + 1} 段<textarea className="rc-in" rows={Math.min(9, Math.max(3, Math.ceil(t.length / 95)))} value={t}
                  onChange={e => { const v = e.target.value; setRes(r => ({ ...r, segs: r.segs.map((x, j) => (j === i ? v : x)) })); }}/></label>))
              : (cur.k === 'mcq' || cur.k === 'qs' || cur.k === 'test') ? (() => {
                const key = cur.k === 'qs' ? 'skillQs' : cur.k;
                const QS = window.RC_QSKILLS || {};
                return [key === 'test' && (
                  <div key="bar" className="gn-ts-bar"><span>題庫 {res.test.length} 題，學生每次考 {Math.min(10, res.test.length)} 題。</span>
                    <button type="button" className="btn ghost" disabled={tsBusy} onClick={redoTest}>{tsBusy ? '出題中…' : '🔄 重新出總測驗'}</button></div>
                )].concat((res[key] || []).map((q, i) => {
                  const opts = (q.options || []).map(o => String(o || '').trim());
                  const bad = !rcMcqOk(q);
                  const sk = QS[q.skill];
                  return (
                    <div key={q.id || i} className={'rc-q' + (bad ? ' bad' : '')}>
                      <div className="rc-q-head">
                        <span className="rc-n">{i + 1}</span>
                        <span className="rc-skilltag">{res.path ? (key === 'test' ? `考：${q.sk}` : `第 ${q.seg + 1} 段`) : sk ? `${sk.ico} ${sk.zh}` : (q.skill || 'detail')}</span>
                        <button type="button" className="rc-x" onClick={() => delMcqIn(key, i)}>✕</button>
                      </div>
                      <textarea className="rc-in" rows={2} value={q.q} onChange={e => updMcqIn(key, i, 'q', e.target.value)} placeholder="題目（英文）"/>
                      {opts.map((o, oi) => (
                        <label key={oi} className={'rc-opt' + (q.answer === oi ? ' on' : '')}>
                          <input type="radio" checked={q.answer === oi} onChange={() => updMcqIn(key, i, 'answer', oi)}/>
                          <span className="rc-opt-l">{'ABCD'[oi]}</span>
                          <input className="rc-in" value={q.options[oi]} onChange={e => updOptIn(key, i, oi, e.target.value)}/>
                        </label>
                      ))}
                      <input className="rc-in rc-why" value={q.explain || ''} onChange={e => updMcqIn(key, i, 'explain', e.target.value)} placeholder="中文解說（答完會給學生看）"/>
                      {bad && <div className="rc-warn">⚠ 題目、四個選項都要填，選項不可重複，而且要選一個正確答案。</div>}
                    </div>
                  );
                }));
              })()
              : cur.k === 'sa' ? res.sa.map((q, i) => (
                <div key={q.id || i} className={'rc-q' + (!q.question.trim() || !q.keyPoints.trim() ? ' bad' : '')}>
                  <div className="rc-q-head">
                    <span className="rc-n">{i + 1}</span>
                    <button type="button" className="rc-x" onClick={() => delSa(i)}>✕</button>
                  </div>
                  <textarea className="rc-in" rows={2} value={q.question} onChange={e => updSa(i, 'question', e.target.value)} placeholder="問題（英文）"/>
                  <input className="rc-in" value={q.keyPoints} onChange={e => updSa(i, 'keyPoints', e.target.value)} placeholder="答案要點，用 / 分隔——AI 依這個決定給幾顆星"/>
                </div>
              ))
              : <RsBlockEditor block={res.blocks[cur.i]} onChange={nb => updBlk(cur.i, nb)} onDelete={() => { delBlk(cur.i); setTab(0); }}/>}
          </div>

          {badTabs.length > 0 && (
            <div className="rc-warn" style={{ marginTop: 12 }}>
              ⚠ 這幾頁還有紅色的題目要改完才能建立：{badTabs.map(t => t.name).join('、')}
              （不想改就按該題的 ✕ 刪掉）
            </div>
          )}
          {assignBox()}
        </div>
        <div className="modal-foot">
          <button className="btn ghost" onClick={() => setRes(null)}>← 重新設定</button>
          <button className="btn primary" onClick={() => { if (onCreate(payload()) !== false) keep.done(); }} disabled={!nUnits || tsBusy || badTabs.length > 0}>
            建立 {nUnits} 個單元{assign ? '並指派' : ''}{dest.tag} →
          </button>
        </div>
      </div>
    </div>
  );
}

/* 把校稿完的東西變成週次裡的單元。
   order 不特別指定，讓 QM_TYPE_ORDER 的預設順序生效：
   選擇題(1) → 閱讀技巧(3.5) → 閱讀簡答(6)，剛好就是「先讀懂 → 練技巧 → 自己寫」。 */
function rcBuildItems({ title, passage, mcq, sa, blocks, skillQs, background }) {
  const stamp = Date.now();
  const rnd = () => Math.random().toString(36).slice(2, 5);
  const out = [];
  const g = title;
  /* v436：讀之前先教「背景知識」——跟 ✏️ 出文法同一套 lesson.steps，
     學完才解鎖後面的題目（requires），學生端播放器完全不用改。 */
  const bgSteps = ((background && background.steps) || []).map(window.gnValidStep).filter(Boolean);
  const bgId = bgSteps.length ? 'rc' + stamp + 'bg' + rnd() : null;
  if (bgId) {
    out.push({ id: bgId, type: 'lesson', group: g, order: 0, brief: true,   // v440：簡報式（重點一次看完）
      title: `${g} · 讀之前先知道`, zh: `背景知識 · ${bgSteps.length} 個重點 · 看完才開始讀`,
      lead: (background && background.lead) || '', steps: bgSteps, outro: (background && background.outro) || '' });
  }
  const req = bgId ? { requires: bgId } : {};
  const good = (mcq || []).filter(rcMcqOk);
  if (good.length) {
    out.push({
      id: 'rc' + stamp + 'qz' + rnd(), type: 'quiz', group: g, ...req,
      title: `${g} · 選擇題`, zh: `${good.length} 題 · 讀完文章選出正確答案`,
      shuffle: true,
      passage: passage || '',          // v386: 學生在選擇題畫面按 📖 就能看文章
      questions: good.map((q, i) => ({
        id: 'q' + stamp + i + rnd(),
        q: String(q.q).trim(),
        options: q.options.map(o => String(o).trim()),
        answer: q.answer,
        explain: String(q.explain || '').trim(),
      })),
    });
  }
  /* v415：閱讀技巧題自成一個單元——跟一般選擇題分開，老師才點得出來
     「這一份是專門練技巧的」，學生做完也知道自己在練什麼。 */
  const goodQS = (skillQs || []).filter(rcMcqOk);
  if (goodQS.length) {
    const QS = window.RC_QSKILLS || {};
    const kindsUsed = Array.from(new Set(goodQS.map(q => q.skill).filter(k => QS[k])));
    out.push({
      id: 'rc' + stamp + 'qs' + rnd(), type: 'quiz', group: g, ...req,
      title: `${g} · 閱讀技巧題`,
      zh: `${goodQS.length} 題 · ${kindsUsed.map(k => QS[k].zh).join('、') || '閱讀技巧'}`,
      shuffle: true,
      passage: passage || '',
      questions: goodQS.map((q, i) => ({
        id: 'qs' + stamp + i + rnd(),
        q: String(q.q).trim(),
        options: q.options.map(o => String(o).trim()),
        answer: q.answer,
        explain: String(q.explain || '').trim(),
        skill: q.skill || '',
      })),
    });
  }
  const useBlocks = (blocks || []).filter(b => b && (b.chips || []).filter(c => c && String(c.text || '').trim()).length >= 2);
  if (useBlocks.length) {
    // ⚠ 一定要走 rcFilterChips：因果題的 zones 要跟著卡片一起丟，不然答案會錯位
    const clean = useBlocks.map(b => rsFilter(
      { ...b, chips: (b.chips || []).map(c => ({ ...c, text: String((c && c.text) || '').trim() })) },
      c => !!c.text));
    const nChips = clean.reduce((n, b) => n + b.chips.length, 0);
    out.push({
      id: 'rc' + stamp + 'rs' + rnd(), type: 'reading-skill', group: g, ...req,
      title: `${g} · 閱讀技巧`, zh: `${clean.length} 種技巧 · ${nChips} 張卡片`,
      rsPassage: passage || '', rsBlocks: clean,
    });
  }
  const goodSa = (sa || []).filter(q => q && String(q.question || '').trim());
  if (goodSa.length) {
    out.push({
      id: 'rc' + stamp + 'sa' + rnd(), type: 'short-answer', group: g, ...req,
      title: `${g} · 閱讀簡答`, zh: `${goodSa.length} 題 · 自己寫出答案，AI 批改`,
      passage: passage || '',
      saShowPassage: !!passage,        // v386: 有貼文章就讓學生看得到（舊單元的 passage 一向只給 AI）
      saQuestions: goodSa.map((q, i) => ({
        id: 'sa' + stamp + i + rnd(),
        question: String(q.question).trim(),
        keyPoints: String(q.keyPoints || '').trim(),
      })),
    });
  }
  return out;
}


/* ══ 📝 v513：考前複習包 ═══════════════════════════════════════════════════
   Alan：外師每 3 週、中師每 4 週一次 formative。pacingNextFormative 早就知道
   下一次在第幾週——缺的只是「那次考試涵蓋哪幾週、那幾週教過哪些字」。

   ⭐ 這裡刻意**不新寫一套出題 AI**：撈完字之後直接交給 QuickSetModal
     （一鍵出單字 7 種題型，而且 v466 的 avoid 會讓題目跟原本那幾週不一樣）。
     AI 做不好、程式做得準的那一段（算範圍、把字撈齊）才是這個元件在做的事。 */
function ExamPrepModal({ open, side, pace, weeks, weekOrder, weekId, categories, onClose, onGenerate }) {
  const [drop, setDrop] = useS({});     // 取消勾選的字（有些字他不想再考）
  useE(() => { if (open) setDrop({}); }, [open, side]);
  if (!open) return null;

  const range = window.examRange ? window.examRange(pace, weekId, side) : null;
  const src = (range && window.examSource) ? window.examSource(weeks, weekOrder, range, categories)
                                           : { words: [], topics: [], weeks: [], dup: 0 };
  const sideZh = side === 'it' ? '外師' : '中師';
  const keep = src.words.filter(w => !drop[w.term.toLowerCase()]);

  return ReactDOM.createPortal(
    <div className="modal-backdrop ep-top" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ep-panel" onClick={e => e.stopPropagation()}>
        <div className="ep-head">
          <div>
            <span className="ep-kicker">Exam Prep</span>
            <h3>📝 {sideZh}{range ? ` ${range.name}` : ''} 考前複習</h3>
          </div>
          <button className="modal-close" onClick={onClose}><window.Icon name="close" size={16}/></button>
        </div>

        {!range ? (
          <div className="ep-none">這個年級的進度表上，{sideZh}後面沒有排 formative 了。</div>
        ) : (
          <>
            <div className="ep-range">
              <b>第 {range.from}–{range.to} 週</b>
              <span>{range.in === 0 ? '就是這週考' : `還有 ${range.in} 週`}</span>
            </div>

            {src.weeks.length === 0 ? (
              <div className="ep-none">這個範圍裡還沒有建任何單元——先把那幾週的課建起來，這裡才撈得到字。</div>
            ) : (
              <>
                <div className="ep-weeks">
                  {src.weeks.map(w => (
                    <span key={w.wid} className={'ep-wk' + (w.n_words ? '' : ' empty')}>
                      {w.label}<i>{w.n_words ? `${w.n_words} 字` : '沒有單字'}</i>
                    </span>
                  ))}
                </div>
                {src.topics.length > 0 && (
                  <div className="ep-topics">
                    <em>涵蓋的課</em>
                    {src.topics.slice(0, 10).map((t, i) => <span key={i}>{t}</span>)}
                  </div>
                )}

                <div className="ep-words">
                  <div className="ep-words-h">
                    <b>{keep.length} 個字</b>
                    {src.dup > 0 && <span>（跨週重複的 {src.dup} 個已經合併）</span>}
                    <button className="ep-all" onClick={() => setDrop({})}>全選</button>
                  </div>
                  <div className="ep-chips">
                    {src.words.map(w => {
                      const k = w.term.toLowerCase();
                      return (
                        <button key={k} className={'ep-chip' + (drop[k] ? ' off' : '')}
                          onClick={() => setDrop(d => ({ ...d, [k]: !d[k] }))}
                          title={w.zh || ''}>{w.term}</button>
                      );
                    })}
                  </div>
                </div>

                <button className="ep-go" disabled={keep.length < 2}
                  onClick={() => onGenerate({
                    words: keep,
                    title: `考前複習 · ${sideZh} ${range.name}`,
                  })}>
                  {keep.length < 2 ? '至少要 2 個字' : `🪄 用這 ${keep.length} 個字出一份複習題`}
                </button>
                <p className="ep-note">
                  題目交給「一鍵出單字」生成——它會避開那幾週原本出過的句子，所以是**新題目**不是重播。
                </p>
              </>
            )}
          </>
        )}
      </div>
    </div>, document.body);
}


/* ══════════════════════════════════════════════════════════════
   v591（Alan：「2 跨週挑單元組成複習／模擬考」「6 單題搬到別的單元」）
   純資料都在 data.js（qmoveApply／composeApply，有 t-v591 測試）；這裡只有畫面。
   ⚠ 兩個視窗都不自己存檔——onApply 回傳結果，由 app.jsx 一次存完。 */
function QuestionMoveModal({ item, weekId, weeks, weekOrder, catTitles, onClose, onApply, initial }) {
  const [nudgeCls, nudge] = useModalNudge();
  const info = window.qmoveInfo(item) || { list: [], min: 1 };
  const ini = initial || {};
  const [sel, setSel]     = useS(ini.sel || []);               // v592：聊天室可以先選好
  const [dw, setDw]       = useS(ini.dw || weekId);
  const [dstId, setDstId] = useS(ini.dstId || '');
  const [copy, setCopy]   = useS(!!ini.copy);
  const [err, setErr]     = useS('');
  const wk = weeks[dw] || { items: {} };
  const cands = [];
  Object.keys(wk.items || {}).forEach(cid => (wk.items[cid] || []).forEach(x => {
    if (x && window.qmoveCompatible(item, x) && !(dw === weekId && x.id === item.id)) cands.push({ cid, it: x });
  }));
  const toggle = (i) => setSel(s => s.indexOf(i) >= 0 ? s.filter(x => x !== i) : s.concat(i));
  const go = () => {
    setErr('');
    const args = { src: { weekId, itemId: item.id }, dst: { weekId: dw, itemId: dstId }, idx: sel, copy };
    let res = onApply(args);
    if (res && res.error === 'unplayable') {
      if (!confirm(`這樣「${item.title}」只會剩 ${res.left} 題，學生會玩不了（至少要 ${res.need} 題）。\n\n還是要搬嗎？`)) return;
      res = onApply({ ...args, force: true });
    }
    if (!res || !res.ok) {
      setErr({ type: '兩個單元的題型不一樣，搬不過去。', same: '不能搬給自己。', empty: '先勾要搬的題目。',
               notfound: '找不到那個單元，請重新整理再試。' }[res && res.error] || '搬不過去，請再試一次。');
    }
  };
  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>↔ 搬題目 <em>{item.title}</em></h3>
          <button className="modal-close" aria-label="關閉" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="field-help" style={{ marginBottom: 12 }}>
            勾要搬的題目，再選搬去<b>哪一個單元</b>。只能搬到<b>同樣題型</b>的單元（測驗搬測驗、填空搬填空）；
            可以搬去別週。選「複製」的話這裡的題目會留著。
          </div>
          <div className="field">
            <label className="field-label">這個單元的題目（已勾 {sel.length} / {info.list.length}）</label>
            <div className="qmv-list">
              {info.list.map((q, i) => (
                <label key={i} className={'qmv-row' + (sel.indexOf(i) >= 0 ? ' on' : '')}>
                  <input type="checkbox" checked={sel.indexOf(i) >= 0} onChange={() => toggle(i)}/>
                  <span className="qmv-n">{i + 1}</span>
                  <span className="qmv-t">{window.qmoveLabel(q)}</span>
                </label>
              ))}
            </div>
            <div className="qmv-quick">
              <button type="button" className="btn" onClick={() => setSel(info.list.map((_, i) => i))}>全選</button>
              <button type="button" className="btn" onClick={() => setSel([])}>清除</button>
            </div>
          </div>
          <div className="field">
            <label className="field-label">搬去哪一週</label>
            <select value={dw} onChange={e => { setDw(e.target.value); setDstId(''); }}>
              {weekOrder.map(id => <option key={id} value={id}>{(weeks[id] && (weeks[id].label || id)) || id}{id === weekId ? '（這一週）' : ''}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field-label">搬進哪一個單元</label>
            {cands.length === 0 ? (
              <div className="gr-warn">那一週沒有「同樣題型」的單元可以搬進去。換一週，或先到那一週新增一個同樣題型的單元。</div>
            ) : (
              <div className="qmv-list">
                {cands.map(({ cid, it }) => (
                  <label key={it.id} className={'qmv-row' + (dstId === it.id ? ' on' : '')}>
                    <input type="radio" name="qmv-dst" checked={dstId === it.id} onChange={() => setDstId(it.id)}/>
                    <span className="qmv-t">{it.title}{it.group ? <em> · {it.group}</em> : null}</span>
                    <span className="qmv-n">{(catTitles && catTitles[cid]) || cid} · {(window.qmoveInfo(it) || { list: [] }).list.length} 題</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="field">
            <label className="field-label">方式</label>
            <div className="qmv-mode">
              <button type="button" className={'btn' + (!copy ? ' primary' : '')} onClick={() => setCopy(false)}>搬過去（這裡不留）</button>
              <button type="button" className={'btn' + (copy ? ' primary' : '')} onClick={() => setCopy(true)}>複製一份過去</button>
            </div>
          </div>
          {err && <div className="gr-warn">{err}</div>}
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>取消</button>
          <button className="btn primary" disabled={!sel.length || !dstId} onClick={go}>
            {copy ? '複製' : '搬'} {sel.length || ''} 題 →
          </button>
        </div>
      </div>
    </div>
  );
}

function ComposeModal({ weeks, weekOrder, curWeekId, catTitles, onClose, onApply, initial }) {
  const [nudgeCls, nudge] = useModalNudge();
  const ini = initial || {};   // v592：聊天室可以把週次、單元、名字先勾好填好
  const [target, setTarget] = useS(ini.target || '__new__');
  const [newLabel, setNewLabel] = useS(ini.newLabel || '');
  const [group, setGroup] = useS(ini.group || '');
  const [due, setDue]     = useS(ini.due || '');
  const [q, setQ]         = useS('');
  const [open, setOpen]   = useS(() => { const o = {}; (ini.picks || []).forEach(p => { o[p.weekId] = true; }); return o; });
  const [sel, setSel]     = useS(() => { const o = {}; (ini.picks || []).forEach(p => { o[p.weekId + '\u0001' + p.itemId] = true; }); return o; });     // 'weekId\u0001itemId' → true
  const [err, setErr]     = useS('');
  const K = (w, id) => w + '\u0001' + id;
  const needle = q.trim().toLowerCase();
  /* 一週裡的單元，照「分類 → 組」排好。搜尋只看標題／組名 */
  const unitsOf = (wid) => {
    const wk = weeks[wid] || { items: {} };
    const out = [];
    Object.keys(wk.items || {}).forEach(cid => (wk.items[cid] || []).forEach(it => {
      if (!it || !it.id) return;
      const hay = ((it.title || '') + ' ' + (it.group || '')).toLowerCase();
      if (needle && hay.indexOf(needle) < 0) return;
      out.push({ cid, it });
    }));
    return out;
  };
  const picks = Object.keys(sel).filter(k => sel[k]).map(k => { const [w, id] = k.split('\u0001'); return { weekId: w, itemId: id }; })
    .filter(p => p.weekId !== target);   // 放進哪一週，那一週自己的單元就不是來源
  const closure = window.composeClosure(weeks, picks);
  const extra = closure.length - picks.length;
  const toggleMany = (keys, on) => setSel(s => { const n = { ...s }; keys.forEach(k => { if (on) n[k] = true; else delete n[k]; }); return n; });
  const go = () => {
    setErr('');
    if (!picks.length) { setErr('先勾要帶過去的單元。'); return; }
    if (target === '__new__' && !newLabel.trim()) { setErr('新的一週要取個名字（例：期中複習）。'); return; }
    const res = onApply({ picks, target, newLabel: newLabel.trim(), group: group.trim(), dueDate: due });
    if (!res || !res.ok) setErr('帶不過去，請再試一次。');
  };
  const srcWeeks = weekOrder.filter(id => id !== target);
  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>📚 組合複習／模擬考</h3>
          <button className="modal-close" aria-label="關閉" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="field-help" style={{ marginBottom: 12 }}>
            從<b>不同週</b>挑單元，一次複製到同一週（可以直接開新的一週）。
            來源的單元<b>完全不動</b>，複製過去是獨立的一份，成績分開算。
          </div>
          <div className="field">
            <label className="field-label">放到哪一週</label>
            <select value={target} onChange={e => setTarget(e.target.value)}>
              <option value="__new__">＋ 新增一週</option>
              {weekOrder.map(id => <option key={id} value={id}>{(weeks[id] && (weeks[id].label || id)) || id}{id === curWeekId ? '（這一週）' : ''}</option>)}
            </select>
            {target === '__new__' && (
              <input className="cmp-in" value={newLabel} onChange={e => setNewLabel(e.target.value)} placeholder="新一週的名字，例：期中複習"/>
            )}
          </div>
          <div className="cmp-two">
            <div className="field">
              <label className="field-label">放進哪一組（選填）</label>
              <input className="cmp-in" value={group} onChange={e => setGroup(e.target.value)} placeholder="例：期中複習（不填就保留原本的組）"/>
            </div>
            <div className="field">
              <label className="field-label">同時設成作業（選填）</label>
              <input className="cmp-in" type="date" value={due} onChange={e => setDue(e.target.value)}/>
            </div>
          </div>
          <div className="field">
            <label className="field-label">挑單元（已勾 {picks.length} 個{extra > 0 ? `，另外自動帶 ${extra} 個相關的單字卡／教學卡` : ''}）</label>
            <input className="cmp-in" value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋單元名稱或組名"/>
            <div className="cmp-weeks">
              {srcWeeks.map(wid => {
                const us = unitsOf(wid);
                if (!us.length) return null;
                const keys = us.map(({ it }) => K(wid, it.id));
                const n = keys.filter(k => sel[k]).length;
                const isOpen = !!open[wid] || !!needle;
                const byGroup = {};
                us.forEach(({ cid, it }) => { const g = (catTitles && catTitles[cid] || cid) + ' · ' + (it.group || '（未分組）'); (byGroup[g] = byGroup[g] || []).push(it); });
                return (
                  <div key={wid} className="cmp-wk">
                    <div className="cmp-wk-head">
                      <input type="checkbox" checked={n === keys.length} ref={el => { if (el) el.indeterminate = n > 0 && n < keys.length; }}
                        onChange={e => toggleMany(keys, e.target.checked)} aria-label="整週全選"/>
                      <button type="button" className="cmp-wk-t" onClick={() => setOpen(o => ({ ...o, [wid]: !o[wid] }))}>
                        {isOpen ? '▾' : '▸'} {(weeks[wid] && (weeks[wid].label || wid)) || wid}
                        <em>{n ? `已勾 ${n} / ` : ''}{keys.length} 個單元</em>
                      </button>
                    </div>
                    {isOpen && Object.keys(byGroup).map(g => {
                      const gk = byGroup[g].map(it => K(wid, it.id));
                      const gn = gk.filter(k => sel[k]).length;
                      return (
                        <div key={g} className="cmp-grp">
                          <label className="cmp-grp-h">
                            <input type="checkbox" checked={gn === gk.length} ref={el => { if (el) el.indeterminate = gn > 0 && gn < gk.length; }}
                              onChange={e => toggleMany(gk, e.target.checked)}/>
                            <b>{g}</b>
                          </label>
                          {byGroup[g].map(it => (
                            <label key={it.id} className={'cmp-unit' + (sel[K(wid, it.id)] ? ' on' : '')}>
                              <input type="checkbox" checked={!!sel[K(wid, it.id)]} onChange={e => toggleMany([K(wid, it.id)], e.target.checked)}/>
                              <span>{it.title}</span>
                            </label>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
          {err && <div className="gr-warn">{err}</div>}
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>取消</button>
          <button className="btn primary" disabled={!picks.length} onClick={go}>帶過去 {closure.length || ''} 個單元 →</button>
        </div>
      </div>
    </div>
  );
}

/* v593 🗑 垃圾桶：刪掉的單元／整週保留 30 天，點一下救回來（資料與規則見 data.js trash*） */
function TrashModal({ entries, onRestore, onClear, onClose }) {
  const [nudgeCls, nudge] = useModalNudge();
  const ago = (t) => {
    const m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (m < 1) return '剛剛';
    if (m < 60) return `${m} 分鐘前`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} 小時前`;
    return `${Math.round(h / 24)} 天前`;
  };
  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>🗑 垃圾桶</h3>
          <button className="modal-close" aria-label="關閉" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="field-help" style={{ marginBottom: 12 }}>
            刪掉的單元、整組、整週會在這裡放 <b>30 天</b>。救回來會放回<b>原本那一週</b>，
            而且學生做過的成績會跟著回來。
          </div>
          {entries === null && <div className="field-help">讀取中…</div>}
          {entries && !entries.length && <div className="field-help">垃圾桶是空的。</div>}
          <div className="trash-list">
            {(entries || []).map(e => (
              <div key={e.id} className="trash-row">
                <span className="trash-ico">{e.kind === 'week' ? '🗓' : '📄'}</span>
                <span className="trash-main">
                  <b>{e.label}</b>
                  <em>{e.kind === 'week' ? `整週（${e.n} 個單元）` : `${e.weekLabel} · ${e.n} 個單元`} · {ago(e.at)}刪的</em>
                </span>
                <button className="btn primary" onClick={() => onRestore(e)}>救回來</button>
              </div>
            ))}
          </div>
        </div>
        <div className="modal-foot">
          {entries && entries.length > 0 && <button className="btn" onClick={onClear}>清空</button>}
          <button className="btn primary" onClick={onClose}>關閉</button>
        </div>
      </div>
    </div>
  );
}

/* ───────── v618 🗺️ 期中考總複習地圖（老師編輯）─────────
   每一關只存「指到既有題目」的指標（週次／分類／題目 id），不複製題目。
   學生端畫面在 components-shell.jsx 的 ReviewPathMap；進度邏輯在 data.js 的 reviewProgress。 */
/* v837（Alan：「闖關中師的單字很常抓不到，但中師的單字確實有在那一週」）：
   中師一篇教好幾週，練習只存在其中一週，其他週的大廳是「往回找」顯示的（swkRows）。
   以前這裡只列那一週存的東西 → 大廳看得到、這裡卻沒有。現在用同一套規則把它一起列出來（far＝真正存放的那一週）。
   ⚠ 加進關卡時 w 一定要用真正存放的那一週，不然進度對不到、學生點了打不開。 */
function rpUnitsOf({ weeks, wid, categories, weekOrder, pace }) {
  const out = [], cats = categories || [];
  const push = (w, c, list, far) => (window.qmGroupByArticle(list) || []).forEach(g => {
    const items = (g.items || [g.single]).filter(it => it && it.id);
    if (items.length) out.push({ w, c: c.id, cz: c.titleZh || c.title, name: g.items ? g.name : String(items[0].title || items[0].zh || items[0].id), items, far });
  });
  const week = (weeks || {})[wid];
  if (!week) return out;
  const r = pace && window.swkRows ? window.swkRows({ pace, week, weekId: wid, categories: cats, qmProg: {}, weeks, weekOrder }) : null;
  const past = r ? [...r.IT, ...r.LT].filter(x => x.past) : [];
  cats.forEach(c => {
    push(wid, c, (week.items || {})[c.id] || [], false);
    past.filter(x => x.cat.id === c.id).forEach(x => push(x.wid, c, x.list, true));
  });
  return out;
}
/* 搜尋：組名、題目名稱、類別（中師單字）、題型（單字卡）都找得到；空格分開＝都要符合 */
function rpUnitHit(u, q) {
  const ws = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const hay = [u.name, u.cz].concat(u.items.map(it => `${it.title || ''} ${(window.qmTypeZh && window.qmTypeZh(it.type)) || ''}`)).join(' ').toLowerCase();
  return ws.every(w => hay.includes(w));
}

function ReviewPathEditor({ gradeKey, path, weeks, weekOrder, categories, pacing, weekId, onClose }) {
  const [nudgeCls, nudge] = useModalNudge();
  const [d, setD] = useS(() => JSON.parse(JSON.stringify(path || window.reviewTemplate())));
  const [pick, setPick] = useS(null);          // { k: 哪一關, w: 週次, sel: { key: 要加進關卡的那一筆 }, q: 搜尋, open: {單元} }
  const [busy, setBusy] = useS(false);
  const [err, setErr] = useS('');
  const setStep = (k, patch) => setD(x => Object.assign({}, x, { steps: x.steps.map((s, i) => i === k ? Object.assign({}, s, patch) : s) }));
  const setInfo = (patch) => setD(x => Object.assign({}, x, { info: Object.assign({}, x.info, patch) }));
  const move = (k, dir) => setD(x => { const a = x.steps.slice(); const j = k + dir; if (j < 0 || j >= a.length) return x; [a[k], a[j]] = [a[j], a[k]]; return Object.assign({}, x, { steps: a }); });
  const wLabel = (wid) => { const w = weeks && weeks[wid]; return w ? [w.label, w.theme].filter(Boolean).join(' · ') : wid; };
  const paceOf = (wid) => (pacing && window.pacingForWeek ? window.pacingForWeek(pacing, wid) : null);
  const catZh = (id) => { const c = (categories || []).find(x => x.id === id); return c ? (c.titleZh || c.title) : ''; };
  const countOf = (wid) => (categories || []).reduce((n, c) => n + ((((weeks || {})[wid] || {}).items || {})[c.id] || []).length, 0);
  const wOpt = (wid) => { const w = (weeks || {})[wid] || {}, n = countOf(wid); return [w.label || wid, w.dateRange].filter(Boolean).join(' · ') + (n ? `（${n} 個練習）` : ''); };
  const pickUnits = React.useMemo(() => {
    if (!pick) return [];
    if (!pick.q.trim()) return rpUnitsOf({ weeks, wid: pick.w, categories, weekOrder, pace: paceOf(pick.w) });
    /* 有打字＝找整個年級的每一週，不用先猜在哪一週；新的週在前面 */
    return (weekOrder || []).slice().reverse().reduce((a, w) => a.concat(rpUnitsOf({ weeks, wid: w, categories, weekOrder }).filter(u => rpUnitHit(u, pick.q))), []);
  }, [pick && pick.w, pick && pick.q, weeks, weekOrder, categories, pacing]);
  const keyOf = (u, it) => u.w + '|' + u.c + '|' + it.id;
  const togglePick = (u, its, on) => setPick(p => {
    const sel = Object.assign({}, p.sel);
    its.forEach(it => { const k = keyOf(u, it); if (on) sel[k] = { w: u.w, c: u.c, i: it.id, t: String(it.title || it.zh || it.id) }; else delete sel[k]; });
    return Object.assign({}, p, { sel });
  });
  const addPicked = () => {
    const list = Object.values(pick.sel);
    setD(x => Object.assign({}, x, { steps: x.steps.map((s, i) => {
      if (i !== pick.k) return s;
      const have = new Set(s.items.map(t => t.w + '|' + t.c + '|' + t.i));
      return Object.assign({}, s, { items: s.items.concat(list.filter(t => !have.has(t.w + '|' + t.c + '|' + t.i))) });
    }) }));
    setPick(null);
  };
  const save = async () => {
    if (!d.steps.length) { setErr('至少要有一關。'); return; }
    setBusy(true); setErr('');
    try { await window.saveReviewPath(gradeKey, d); onClose(); }
    catch (e) { setErr('存檔失敗，等一下再試一次。'); setBusy(false); }
  };
  const input = { width: '100%', padding: '8px 10px', border: '1.5px solid var(--border)', borderRadius: 8, background: 'var(--bg-paper, #fff)', font: 'inherit' };
  return (
    <div className="modal-backdrop" onClick={nudge}>
      <div className={"modal wide" + nudgeCls} onClick={e => e.stopPropagation()}>
        <div className="modal-head"><h3>🗺️ 期中考總複習地圖</h3><button className="modal-close" onClick={onClose} aria-label="關閉">✕</button></div>
        <div className="modal-body">
          <label className="field-help">地圖名稱
            <input style={input} value={d.title} onChange={e => setD(x => Object.assign({}, x, { title: e.target.value }))} placeholder="例：G4 期中考總複習"/></label>
          <label className="field-help" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '10px 0' }}>
            <input type="checkbox" checked={!!d.published} onChange={e => setD(x => Object.assign({}, x, { published: e.target.checked }))}/>
            <span><b>公開給學生看</b>（沒勾＝只有老師看得到，可以先排好再公開）</span></label>
          <div className="field-help" style={{ margin: '0 0 10px' }}>
            🔄 進度從 <b>{new Date(d.since || window.REVIEW_DEFAULT_SINCE).toLocaleDateString('zh-TW')}</b> 起算（之前做過的不算，要重新做一次）。
            <button type="button" className="btn-ghost" style={{ marginLeft: 8 }} onClick={() => { if (confirm('所有學生的闖關進度都會歸零、重新開始，確定嗎？')) setD(x => Object.assign({}, x, { since: Date.now() })); }}>讓大家從頭開始</button>
          </div>

          <h4 style={{ margin: '14px 0 6px' }}>📋 考試資訊卡（學生地圖最上面那張）</h4>
          <label className="field-help">考試日期<input type="date" style={input} value={d.info.date} onChange={e => setInfo({ date: e.target.value })}/></label>
          {[['scope', '考試範圍', '例：Unit 1–3、Word Study 1–5、Reading 第 4、5 篇'], ['format', '題型與配分', '例：Word Study 30%、Vocabulary 30%、Reading 40%'],
            ['flow', '考試當天會發生的事', '例：第一節 Listening、第二節筆試；考完下課'], ['tips', '小提醒', '例：記得帶鉛筆盒、前一晚早點睡']].map(([k, h, ph]) => (
            <label className="field-help" key={k} style={{ display: 'block', marginTop: 8 }}>{h}
              <textarea style={Object.assign({ minHeight: 60 }, input)} value={d.info[k]} placeholder={ph} onChange={e => setInfo({ [k]: e.target.value })}/></label>
          ))}

          <h4 style={{ margin: '18px 0 6px' }}>🧭 關卡（由上到下就是學生要走的順序）</h4>
          {d.steps.map((s, k) => (
            <div key={s.id} style={{ border: '1.5px solid var(--border)', borderRadius: 12, padding: 12, margin: '0 0 10px', background: 'var(--bg-card, #fff)' }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <b style={{ minWidth: 24 }}>{k + 1}.</b>
                <input style={input} value={s.name} onChange={e => setStep(k, { name: e.target.value, kind: window.reviewKindOf(e.target.value) })} placeholder="關卡名稱，例：Word Study 1"/>
                <button className="btn" onClick={() => move(k, -1)} disabled={k === 0} aria-label="上移">↑</button>
                <button className="btn" onClick={() => move(k, 1)} disabled={k === d.steps.length - 1} aria-label="下移">↓</button>
                <button className="btn" onClick={() => { if (!s.items.length || window.confirm('刪掉「' + s.name + '」這一關？')) setD(x => Object.assign({}, x, { steps: x.steps.filter((_, i) => i !== k) })); }} aria-label="刪除這一關">🗑</button>
              </div>
              <input style={Object.assign({ marginTop: 8 }, input)} value={s.focus} onChange={e => setStep(k, { focus: e.target.value })} placeholder="這一關考什麼（一句話，例：-tion、-sion 結尾的字）"/>
              <div style={{ marginTop: 8 }}>
                {s.items.length === 0 && <div className="field-help">還沒選題目</div>}
                {s.items.map((it, j) => {
                  const live = ((((weeks || {})[it.w] || {}).items || {})[it.c] || []).find(x => x && x.id === it.i), there = !!live;
                  return (
                    <div key={it.w + it.c + it.i} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0', borderTop: j ? '1px dashed var(--border)' : 0 }}>
                      <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{it.t || it.i} <em style={{ color: 'var(--ink-3)', fontSize: 12 }}>{[catZh(it.c), live && window.qmTypeZh && window.qmTypeZh(live.type), wLabel(it.w)].filter(Boolean).join(' · ')}{there ? '' : '（找不到這題了）'}</em></span>
                      <button className="btn" onClick={() => setStep(k, { items: s.items.filter((_, i) => i !== j) })} aria-label="移除">✕</button>
                    </div>
                  );
                })}
                <button className="btn" style={{ marginTop: 6 }} onClick={() => setPick({ k, w: (weekId && (weekOrder || []).includes(weekId) ? weekId : (weekOrder || []).slice(-1)[0]) || '', sel: {}, q: '', open: {} })}>＋ 加入題目</button>
              </div>
            </div>
          ))}
          <button className="btn" onClick={() => setD(x => Object.assign({}, x, { steps: x.steps.concat([{ id: 's' + Math.random().toString(36).slice(2, 8), name: '', kind: 'other', focus: '', items: [] }]) }))}>＋ 新增一關</button>
          {err && <div className="field-help" style={{ color: 'var(--accent)', marginTop: 8 }}>{err}</div>}
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>取消</button>
          <button className="btn primary" onClick={save} disabled={busy}>{busy ? '存檔中…' : '存檔'}</button>
        </div>
      </div>
      {pick && (
        <div className="modal-backdrop" style={{ zIndex: 3100 }} onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) setPick(null); }}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head"><h3>選題目 → {d.steps[pick.k] && d.steps[pick.k].name}</h3><button className="modal-close" onClick={() => setPick(null)} aria-label="關閉">✕</button></div>
            <div className="modal-body">
              <input style={input} value={pick.q} placeholder="找每一週的練習，例：中師、Wolves、單字卡" aria-label="找練習" onChange={e => setPick(p => Object.assign({}, p, { q: e.target.value }))}/>
              {!pick.q.trim() && <select style={Object.assign({ marginTop: 8 }, input)} value={pick.w} aria-label="哪一週" onChange={e => setPick(p => Object.assign({}, p, { w: e.target.value }))}>
                {(weekOrder || []).map(w => <option key={w} value={w}>{wOpt(w)}</option>)}
              </select>}
              <div className="rpk">
                {!pickUnits.length && <p className="rpk-none">{pick.q.trim() ? '每一週都找過了，沒有符合的練習。' : '這一週還沒有練習，換一週看看，或直接打字找。'}</p>}
                {pickUnits.map((u, ui) => {
                  const uk = u.w + '|' + u.c + '|' + u.items[0].id;
                  const have = new Set(((d.steps[pick.k] || {}).items || []).map(t => t.w + '|' + t.c + '|' + t.i));
                  const free = u.items.filter(it => !have.has(keyOf(u, it))), n = free.filter(it => pick.sel[keyOf(u, it)]).length;
                  const on = !!pick.open[uk], prev = pickUnits[ui - 1];
                  return (
                    <React.Fragment key={uk}>
                      {(!prev || prev.c !== u.c || (pick.q.trim() && prev.w !== u.w)) && <h5 className="rpk-cat">{u.cz}{pick.q.trim() ? <em>{((weeks || {})[u.w] || {}).label || u.w}</em> : null}</h5>}
                      <div className="rpk-unit">
                        <label>
                          <input type="checkbox" disabled={!free.length} checked={!!free.length && n === free.length} ref={el => { if (el) el.indeterminate = n > 0 && n < free.length; }} onChange={e => togglePick(u, free, e.target.checked)}/>
                          <span><b>{u.name}</b><em>{[u.items.length === 1 ? ((window.qmTypeZh && window.qmTypeZh(u.items[0].type)) || '1 個練習') : `${u.items.length} 個練習`,
                            !free.length && '已經在這一關', u.far && `放在 ${((weeks || {})[u.w] || {}).label || u.w}，這週大廳也會出現`].filter(Boolean).join(' · ')}</em></span>
                        </label>
                        {u.items.length > 1 && <button type="button" className="ew-btn" aria-expanded={on} onClick={() => setPick(p => Object.assign({}, p, { open: Object.assign({}, p.open, { [uk]: !on }) }))}>{on ? '收起來' : '只選幾個'}</button>}
                      </div>
                      {on && u.items.map(it => { const h = have.has(keyOf(u, it)), z = (window.qmTypeZh && window.qmTypeZh(it.type)) || '', l = window.qmShortLabel ? window.qmShortLabel(it, u.name) : it.title; return (
                        <label className="rpk-one" key={it.id}>
                          <input type="checkbox" disabled={h} checked={h || !!pick.sel[keyOf(u, it)]} onChange={e => togglePick(u, [it], e.target.checked)}/>
                          <span>{l}{z && String(l).indexOf(z) < 0 ? <em>{z}</em> : null}</span>
                        </label>); })}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => setPick(null)}>取消</button>
              <button className="btn primary" onClick={addPicked} disabled={!Object.keys(pick.sel).length}>{Object.keys(pick.sel).length ? `加入這 ${Object.keys(pick.sel).length} 個` : '加入'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══ v835 老師編輯：整週一頁 ═════════════════════════════════════════
   Alan：「整體老師使用上編輯教材很難用以及排版也是…有沒有更直覺的」。
   以前要一類一類點進左邊 272px 的窄欄，名字被切掉、每個練習擠七顆小圖示。
   現在：整週的練習都在同一頁，每一組看得到截止日；每一列只有「編輯」和「⋯」，其他動作用文字寫在選單裡。
   ⚠ 這裡只管畫面，真的改資料都走 app.jsx 原本那些 handler（垃圾桶、作業、id 對應都在那邊）。 */
function ewDue(items, homework) {
  const ds = (items || []).map(it => ((homework || {})[it.id] || {}).dueDate || '');
  const has = ds.filter(Boolean), kinds = Array.from(new Set(has)).sort();
  if (!has.length) return { kind: 'none', n: 0, date: '' };
  return { kind: has.length === ds.length && kinds.length === 1 ? 'all' : 'mix', n: has.length, date: kinds[0] };
}
function ewDueText(d, total, today) {
  const f = (x) => { const m = String(x).split('-'); return `${+m[1]}/${+m[2]}`; };
  if (d.kind === 'none') return '設截止日';
  if (d.kind === 'mix') return `${d.n}/${total} 個有截止日`;
  return `${f(d.date)} ${d.date < today ? '已截止' : '到期'}`;
}
/* 排序一律送回「完整的 id 排列」——handleReorderItems 只收完整排列 */
function ewSwap(ids, a, b) {
  const out = (ids || []).slice(), i = out.indexOf(a), j = out.indexOf(b);
  if (i < 0 || j < 0) return null;
  out[i] = b; out[j] = a; return out;
}
function ewMoveBlock(ids, block, other, dir) {
  const set = new Set(block), rest = (ids || []).filter(id => !set.has(id));
  const at = rest.indexOf(dir < 0 ? other[0] : other[other.length - 1]);
  if (at < 0) return null;
  const k = dir < 0 ? at : at + 1;
  return rest.slice(0, k).concat(block, rest.slice(k));
}
/* v837（Alan：「一組打開太長，照題型分小段」）：同一種練習收成一段；單獨一個的直接列出來，不多一層。
   名字用畫面上看到的短名（字義選擇、短文填空…），短名看不出題型（標題＝組名）就用題型。
   7 個以下不分段——本來就一眼看完。 */
function ewKinds(items, gname) {
  const list = items || [];
  const kind = (it) => {
    const z = window.qmTypeZh(it.type) || it.type, l = String(window.qmShortLabel(it, gname) || '').replace(/\s*[（(]\s*\d+\s*\/\s*\d+\s*[)）]\s*$/, '').replace(/\s*\d+$/, '').trim();
    return !l || l === String(it.title || '').trim() || l.length > 12 ? z : l;
  };
  const m = new Map();
  list.forEach(it => { const k = kind(it); if (!m.has(k)) m.set(k, []); m.get(k).push(it); });
  const out = Array.from(m, ([label, its]) => ({ label, items: its }));
  return list.length > 7 && out.some(x => x.items.length > 1) ? out : null;
}
function ewToday() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

function EwMenu({ label, items }) {
  const [open, setOpen] = useS(false);
  const ref = React.useRef(null);
  useE(() => {
    if (!open) return;
    const out = (e) => { if (!ref.current || !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  /* 靠近畫面下緣就往上開，不然最後幾列的選單會被切掉 */
  const [up, setUp] = useS(false);
  const list = items.filter(Boolean);
  return (
    <div className="ew-menu" ref={ref}>
      <button type="button" className={'ew-btn ew-dots' + (open ? ' on' : '')} aria-label={label} title={label} aria-expanded={open}
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setUp(r.bottom + list.length * 42 + 90 > window.innerHeight && r.top > list.length * 42 + 120); setOpen(v => !v); }}>⋯</button>
      {open && (
        <div className={'ew-pop' + (up ? ' up' : '')}>
          {list.map((x, i) => (
            <button key={i} type="button" className={x.danger ? 'danger' : ''} disabled={!!x.off} onClick={() => { setOpen(false); x.on(); }}>{x.t}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function EwDueBox({ n, date, onSet, onClear, onClose }) {
  const [v, setV] = useS(date || qsNextSunday());
  return (
    <div className="ew-duebox">
      <span>{n > 1 ? `這 ${n} 個練習都在這一天到期` : '這個練習的截止日'}</span>
      <input type="date" value={v} aria-label="截止日" onChange={e => setV(e.target.value)}/>
      <button type="button" className="ew-btn main" onClick={() => { if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { onSet(v); onClose(); } }}>設成作業</button>
      {date && <button type="button" className="ew-btn" onClick={() => { onClear(); onClose(); }}>不當作業</button>}
      <button type="button" className="ew-btn ghost" onClick={onClose}>取消</button>
    </div>
  );
}

function EditWeekPage({ week, weekId, categories, focus, groupRes, homework, weekChoices, onMake, onAddItem, onEditItem, onDeleteItem, onDeleteGroup,
  onReorderItems, onSetHomeworkMany, onSetHomework, onRenameGroup, onMoveGroupCat, onCopyToWeeks, onCopyGroupToWeeks, onRegenGroup, onReviewGroup,
  onMoveQuestions, onSaveGroupRes, onAutoLinkFlashcards, onTry, onUpdateWeek, weeks, weekOrder, pace, onGoWeek }) {
  const [openG, setOpenG] = useS({});
  const [dueFor, setDueFor] = useS('');        // 'g:<cat>:<key>' 或 'i:<id>'
  const [copy, setCopy] = useS(null);          // { cat, item, move }
  const [moveTo, setMoveTo] = useS(null);      // { cat, name, ids, label }
  const [resFor, setResFor] = useS(null);      // { cat, name }
  const today = ewToday();
  const ET = window.EditableText;

  /* v339 多位老師共用題庫：不是擁有者的老師預設只看自己的 */
  const me = String((window._currentUser && window._currentUser.email) || '').toLowerCase();
  const isOwner = !!(window.isOwnerUser && window.isOwnerUser(window._currentUser));
  const all = Object.keys(week.items || {}).reduce((a, c) => a.concat(week.items[c] || []), []);
  const hasOthers = !!me && all.some(it => String(it.owner || '').toLowerCase() !== me);
  const [mine, setMine] = useS(!isOwner);
  const seen = (list) => (mine && hasOthers ? list.filter(it => String(it.owner || '').toLowerCase() === me) : list);

  /* 從「找單元」、聯絡簿、學生畫面過來 → 捲到那一類、打開那一組 */
  useE(() => {
    if (!focus || !focus.cat) return;
    const list = (week.items || {})[focus.cat] || [];
    const g = (window.qmGroupByArticle(list) || []).find(x => x.items && ((focus.itemId && x.items.some(it => it.id === focus.itemId)) || (focus.name && x.name === focus.name)));
    if (g) {
      const k = focus.cat + ':' + g.key, sec = focus.itemId && (ewKinds(g.items, g.name) || []).find(x => x.items.some(it => it.id === focus.itemId));
      setOpenG(o => ({ ...o, [k]: true, ...(sec ? { [k + '|' + sec.label]: true } : {}) }));
    }
    const t = setTimeout(() => {
      const el = document.getElementById(g ? `ew-g-${g.items[0].id}` : `ew-cat-${focus.cat}`);
      if (el) el.scrollIntoView({ block: 'center' });
    }, 60);
    return () => clearTimeout(t);
  }, [focus && focus.n, weekId]);

  /* v839（Alan：「在外師的地方編輯，只能看到外師的單字卡；要看中師的要到中師那邊再來編輯」）：
     中師一篇教好幾週，練習存在別週、這週大廳只是往回找出來顯示 → 編輯頁也要看得到、當場能改。 */
  const farOf = React.useMemo(() => rpUnitsOf({ weeks, wid: weekId, categories, weekOrder, pace }).filter(u => u.far), [weeks, weekId, categories, weekOrder, pace]);
  const wkLabel = (wid) => ((weeks || {})[wid] || {}).label || wid;
  /* 類別按鈕黏在工具列下面：工具列高度會變（手機會折行、「出題」會展開），所以用量的 */
  const [barTop, setBarTop] = useS(0);
  useE(() => {
    const h = document.querySelector('.header'); if (!h) return;
    const m = () => setBarTop(/sticky|fixed/.test(getComputedStyle(h).position) ? h.offsetHeight : 0);
    m(); if (!window.ResizeObserver) return;
    const ro = new ResizeObserver(m); ro.observe(h); return () => ro.disconnect();
  }, []);
  const jump = (cid) => {
    const el = document.getElementById(`ew-cat-${cid}`), bar = document.querySelector('.ew-tabs');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - barTop - (bar ? bar.offsetHeight : 0) - 10 });
  };

  const catZh = (c) => c.titleZh || c.title;
  const others = (c) => (categories || []).filter(x => x.id !== c.id);
  const ids = (c) => ((week.items || {})[c.id] || []).map(it => it.id);
  const put = (c, next) => { if (next) onReorderItems(c.id, next); };
  const nOf = (it) => (window.getItemQuestions(it) || []).length || window.getQuizItemTotal(it) || 0;

  const itemRow = (c, it, gname, arr, i, showDue, mv) => {
    const type = window.qmTypeZh(it.type) || it.type;
    const name = (gname ? window.qmShortLabel(it, gname) : it.title) || type;
    const n = nOf(it), hw = (homework || {})[it.id], key = 'i:' + it.id;
    const empty = window.getQuizItems([it]).length === 0;
    return (
      <div className="ew-item" key={it.id} id={gname ? undefined : `ew-g-${it.id}`}>
        <div className="ew-item-line">
          <div className="ew-item-tx">
            <b>{name}</b>
            <span>{[name.indexOf(type) < 0 ? type : '', n > 0 ? `${n} 題` : ''].filter(Boolean).join(' · ')}</span>
            {empty && <em className="ew-warn">還沒有題目，學生看不到</em>}
          </div>
          {showDue && <button type="button" className={'ew-due' + (hw ? ' on' : '')} onClick={() => setDueFor(dueFor === key ? '' : key)}>{ewDueText(ewDue([it], homework), 1, today)}</button>}
          <button type="button" className="ew-btn" onClick={() => onEditItem(it)}>編輯</button>
          <EwMenu label={`${name} 的其他動作`} items={[
            !empty && { t: '試做看看', on: () => onTry(c, it) },
            { t: hw ? '改截止日' : '單獨設截止日', on: () => setDueFor(key) },
            ...(mv || [
              i > 0 && { t: '往上移', on: () => put(c, ewSwap(ids(c), it.id, arr[i - 1].id)) },
              i < arr.length - 1 && { t: '往下移', on: () => put(c, ewSwap(ids(c), it.id, arr[i + 1].id)) },
            ]),
            onMoveQuestions && window.qmoveInfo && window.qmoveInfo(it) && { t: '把幾題搬到別的練習…', on: () => onMoveQuestions(it) },
            (weekChoices || []).length > 0 && { t: '複製到其他週…', on: () => setCopy({ cat: c.id, item: it }) },
            others(c).length > 0 && { t: '搬到其他類別…', on: () => setMoveTo({ cat: c, name: String(it.group || '').trim(), ids: [it.id], label: it.title }) },
            { t: '刪除', danger: true, on: () => { if (confirm(`刪除「${it.title}」？\n\n刪掉後可以從「更多 → 垃圾桶」救回來。`)) onDeleteItem(it.id); } },
          ]}/>
        </div>
        {dueFor === key && <EwDueBox n={1} date={hw && hw.dueDate} onSet={(d) => onSetHomework(it.id, { dueDate: d })} onClear={() => onSetHomework(it.id, null)} onClose={() => setDueFor('')}/>}
      </div>
    );
  };

  /* 照題型分好的一段一段；搬上搬下是「整段」跟隔壁那一段換 */
  const kindRows = (c, g, secs, k, mix) => secs.map((x, i) => {
    const sids = x.items.map(it => it.id), to = (j, dir) => put(c, ewMoveBlock(ids(c), sids, secs[j].items.map(it => it.id), dir));
    const mv = [i > 0 && { t: '往上移', on: () => to(i - 1, -1) }, i < secs.length - 1 && { t: '往下移', on: () => to(i + 1, 1) }];
    if (x.items.length === 1) return itemRow(c, x.items[0], g.name, x.items, 0, mix, mv);
    const sk = k + '|' + x.label, on = !!openG[sk], dkey = 's:' + sk, d = ewDue(x.items, homework), n = x.items.reduce((a, it) => a + nOf(it), 0);
    const bad = x.items.filter(it => window.getQuizItems([it]).length === 0).length;
    return (
      <div className="ew-item ew-kind" key={'k:' + x.label}>
        <div className="ew-item-line">
          <button type="button" className="ew-kind-name" aria-expanded={on} onClick={() => setOpenG(o => ({ ...o, [sk]: !on }))}>
            <i aria-hidden="true">{on ? '▾' : '▸'}</i><b>{x.label}</b><span>{x.items.length} 份{n > 0 ? ` · 共 ${n} 題` : ''}</span>
            {bad > 0 && <em className="ew-warn">{bad} 份還沒有題目</em>}
          </button>
          {mix && <button type="button" className={'ew-due' + (d.kind !== 'none' ? ' on' : '')} onClick={() => setDueFor(dueFor === dkey ? '' : dkey)}>{ewDueText(d, x.items.length, today)}</button>}
          <EwMenu label={`${x.label} 整段的其他動作`} items={[{ t: '整段設截止日', on: () => setDueFor(dkey) }, ...mv.map(m => m && { ...m, t: '整段' + m.t })]}/>
        </div>
        {dueFor === dkey && <EwDueBox n={x.items.length} date={d.date} onSet={(v) => onSetHomeworkMany(sids, { dueDate: v })} onClear={() => onSetHomeworkMany(sids, null)} onClose={() => setDueFor('')}/>}
        {on && <div className="ew-kind-in">{x.items.map((it, j) => itemRow(c, it, g.name, x.items, j, mix))}</div>}
      </div>
    );
  });

  const groupCard = (c, g, gi, gs) => {
    const k = c.id + ':' + g.key, on = !!openG[k], dkey = 'g:' + k, d = ewDue(g.items, homework), gids = g.items.map(it => it.id);
    const entry = (x) => (x.items ? x.items.map(it => it.id) : [x.single.id]);
    const canReview = (window.reviewWordsOf && window.reviewWordsOf(g.items).length >= 2) || (window.reviewGrammarOf && window.reviewGrammarOf(g.items));
    return (
      <div className={'ew-card' + (on ? ' open' : '')} key={g.key} id={`ew-g-${g.items[0].id}`}>
        <div className="ew-head">
          <button type="button" className="ew-name" aria-expanded={on} onClick={() => setOpenG(o => ({ ...o, [k]: !on }))}>
            <i aria-hidden="true">{on ? '▾' : '▸'}</i>
            <span><b>{g.name}</b><em>{g.items.length} 個練習{(groupRes || {})[`${c.id}::${g.name}`] ? ' · 有參考資料' : ''}</em></span>
          </button>
          <button type="button" className={'ew-due' + (d.kind !== 'none' ? ' on' : '')} onClick={() => setDueFor(dueFor === dkey ? '' : dkey)}>{ewDueText(d, g.items.length, today)}</button>
          <button type="button" className="ew-btn" onClick={() => onRegenGroup(c.id, g.name, g.items)}>這組再出題</button>
          <EwMenu label={`${g.name} 的其他動作`} items={[
            { t: '改名字…', on: () => { const b = prompt(`這一組（${g.items.length} 個練習）要改叫什麼？`, g.name); if (b == null) return; if (!b.trim()) { alert('名字不能是空的。'); return; } onRenameGroup(c.id, g.name, b.trim()); } },
            gi > 0 && { t: '整組往上移', on: () => put(c, ewMoveBlock(ids(c), gids, entry(gs[gi - 1]), -1)) },
            gi < gs.length - 1 && { t: '整組往下移', on: () => put(c, ewMoveBlock(ids(c), gids, entry(gs[gi + 1]), 1)) },
            (weekChoices || []).length > 0 && { t: '複製到其他週…', on: () => setCopy({ cat: c.id, item: { __group: true, name: g.name, items: g.items } }) },
            (weekChoices || []).length > 0 && { t: '搬到其他週…', on: () => setCopy({ cat: c.id, move: true, item: { __group: true, name: g.name, items: g.items } }) },
            canReview && { t: '排一份複習到別週…', on: () => onReviewGroup(c.id, g.name, g.items) },
            others(c).length > 0 && { t: '搬到其他類別…', on: () => setMoveTo({ cat: c, name: g.name, ids: gids, label: g.name }) },
            { t: '參考資料（影片／課文）…', on: () => setResFor({ cat: c.id, name: g.name }) },
            { t: '整組刪掉', danger: true, on: () => { if (confirm(`刪掉「${g.name}」整組 ${g.items.length} 個練習？\n\n學生做過的紀錄會留著。刪掉後可以從「更多 → 垃圾桶」救回來。`)) onDeleteGroup(g.items); } },
          ]}/>
        </div>
        {dueFor === dkey && <EwDueBox n={g.items.length} date={d.date} onSet={(x) => onSetHomeworkMany(gids, { dueDate: x })} onClear={() => onSetHomeworkMany(gids, null)} onClose={() => setDueFor('')}/>}
        {on && <div className="ew-items">{(() => { const secs = ewKinds(g.items, g.name); return secs ? kindRows(c, g, secs, k, d.kind === 'mix') : g.items.map((it, i) => itemRow(c, it, g.name, g.items, i, d.kind === 'mix')); })()}</div>}
      </div>
    );
  };

  const farCard = (c, u) => {
    const k = 'far:' + u.w + ':' + u.c + ':' + u.items[0].id, on = !!openG[k];
    return (
      <div className={'ew-card ew-far' + (on ? ' open' : '')} key={k}>
        <div className="ew-head">
          <button type="button" className="ew-name" aria-expanded={on} onClick={() => setOpenG(o => ({ ...o, [k]: !on }))}>
            <i aria-hidden="true">{on ? '▾' : '▸'}</i>
            <span><b>{u.name}</b><em>{u.items.length} 個練習 · 放在 {wkLabel(u.w)}，這週大廳也會出現</em></span>
          </button>
          <button type="button" className="ew-btn" onClick={() => onGoWeek(u.w, u.c, u.items[0].id)}>到 {wkLabel(u.w)}</button>
        </div>
        {on && <div className="ew-items">{u.items.map(it => {
          const type = window.qmTypeZh(it.type) || it.type, name = window.qmShortLabel(it, u.name) || type, n = nOf(it);
          return (
            <div className="ew-item" key={it.id}><div className="ew-item-line">
              <div className="ew-item-tx"><b>{name}</b><span>{[name.indexOf(type) < 0 ? type : '', n > 0 ? `${n} 題` : ''].filter(Boolean).join(' · ')}</span></div>
              <button type="button" className="ew-btn" onClick={() => onEditItem(it, u.w)}>編輯</button>
            </div></div>
          );
        })}</div>}
      </div>
    );
  };

  return (
    <div className="ew">
      <div className="ew-title">
        <h1>{week.label || weekId}</h1>
        <span>{week.dateRange || ''}</span>
        {hasOthers && (
          <div className="ew-who">
            <button type="button" className={mine ? 'on' : ''} aria-pressed={mine} onClick={() => setMine(true)}>我出的</button>
            <button type="button" className={!mine ? 'on' : ''} aria-pressed={!mine} onClick={() => setMine(false)}>全部老師</button>
          </div>
        )}
      </div>
      <nav className="ew-tabs" style={{ top: barTop }} aria-label="跳到哪一類">
        {(categories || []).map(c => {
          const n = seen((week.items || {})[c.id] || []).length + farOf.filter(u => u.c === c.id).reduce((a, u) => a + seen(u.items).length, 0);
          return <button key={c.id} type="button" className={n ? '' : 'none'} onClick={() => jump(c.id)}>{catZh(c)}{n ? <em>{n}</em> : null}</button>;
        })}
      </nav>
      {(categories || []).map(c => {
        const list = seen((week.items || {})[c.id] || []), gs = window.qmGroupByArticle(list) || [];
        const far = farOf.filter(u => u.c === c.id).map(u => ({ ...u, items: seen(u.items) })).filter(u => u.items.length);
        return (
          <section className={'ew-cat' + (gs.length || far.length ? '' : ' none')} key={c.id} id={`ew-cat-${c.id}`}>
            <div className="ew-cat-head">
              <h2>{catZh(c)}</h2>
              {!gs.length && !far.length && <span className="ew-none">這週還沒有練習</span>}
              <button type="button" className="ew-btn" onClick={() => onMake(c.id)}>＋ 出題</button>
              <EwMenu label={`${catZh(c)} 的其他動作`} items={[
                { t: '自己手動新增一個練習', on: () => onAddItem(c.id, null, Array.from(new Set(list.map(it => String(it.group || '').trim()).filter(Boolean)))) },
                list.some(it => it.type === 'guided-reading') && { t: '自動配對文章和單字卡', on: () => onAutoLinkFlashcards(c.id) },
              ]}/>
            </div>
            {gs.map((g, gi) => g.items ? groupCard(c, g, gi, gs)
              : <div className="ew-card solo" key={g.single.id}>{itemRow(c, g.single, '', gs.filter(x => x.single).map(x => x.single), gs.filter(x => x.single).indexOf(g), true)}</div>)}
            {far.map(u => farCard(c, u))}
          </section>
        );
      })}

      <details className="ew-week">
        <summary>這一週的主題和日期</summary>
        <div className="ew-week-in">
          <label>主題<ET value={week.theme || ''} placeholder="這一週的主題" editMode={true} onChange={v => onUpdateWeek({ theme: v })}/></label>
          <label>英文說明<ET value={week.subtitle || ''} placeholder="English subtitle" editMode={true} onChange={v => onUpdateWeek({ subtitle: v })}/></label>
          <label>日期<ET value={week.dateRange || ''} placeholder="May 17 – May 23" editMode={true} onChange={v => onUpdateWeek({ dateRange: v })}/></label>
        </div>
      </details>

      {copy && <window.CopyWeeksDialog copyItem={copy.item} move0={!!copy.move} weekChoices={weekChoices} onClose={() => setCopy(null)}
        onCopyToWeeks={(it, t) => onCopyToWeeks(copy.cat, it, t)} onCopyGroupToWeeks={(its, t, due, mv) => onCopyGroupToWeeks(copy.cat, its, t, due, mv)}/>}
      {resFor && <window.GroupResEditor name={resFor.name} res={(groupRes || {})[`${resFor.cat}::${resFor.name}`] || {}} weekId={weekId}
        onSave={(patch) => onSaveGroupRes(resFor.cat, resFor.name, patch)} onClose={() => setResFor(null)}/>}
      {moveTo && ReactDOM.createPortal(
        <div className="modal-backdrop" onClick={() => setMoveTo(null)}>
          <div className="modal ew-moveto" onClick={e => e.stopPropagation()}>
            <div className="modal-head"><h3>搬到哪一類？</h3><button className="modal-close" aria-label="關閉" onClick={() => setMoveTo(null)}>✕</button></div>
            <div className="modal-body">
              <p>「{moveTo.label}」現在在{catZh(moveTo.cat)}。內容、學生的紀錄和截止日都會跟著過去。</p>
              {others(moveTo.cat).map(x => <button key={x.id} type="button" className="ew-btn" onClick={() => { const m = moveTo; setMoveTo(null); onMoveGroupCat(m.cat.id, m.name, m.ids, x.id); }}>{catZh(x)}</button>)}
            </div>
          </div>
        </div>, document.body)}
    </div>
  );
}
Object.assign(window, { EditWeekPage, ewKinds, rpUnitsOf, rpUnitHit, ewDue, ewDueText, ewSwap, ewMoveBlock });

Object.assign(window, { ReviewPathEditor, edDraftClear, edDraftAll });   // v618／v637
Object.assign(window, { TrashModal, QuestionMoveModal, ComposeModal, AskPanel, ExamPrepModal, ExamScanModal, ExamDraftModal, PacingImportModal, GrammarNotesModal, gnBuildItems, ReadingGenModal, rcBuildItems, RsBlockEditor, ReadingSkillEditor, rsBlankBlock, EditorModal, WeekModal, ExportModal, TermSetupModal, termWeekPlan, QuickSetModal, qsBuildItems, qsParseWords, qsBlank, GrammarGenModal, grBuildItems, ReviewGroupModal,
  WordStudyModal, wsBuildItems, WS_KINDS });   // v482：📘 一鍵出 Word Study
