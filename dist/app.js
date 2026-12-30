function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
// app.jsx — Top-level state + composition

var {
  useState: useAppState,
  useEffect: useAppEffect,
  useMemo: useAppMemo,
  useRef: useAppRef
} = React;

/* ⚡ v594：老師專用的視窗（出題／編輯／後台）在另一包，**只有老師才載**（見 index.html 的 loadTeacherBundle）。
   學生與訪客那一包沒載進來時 window.EditorModal 是 undefined——直接寫 window.EditorModal 當元件會
   整個畫面白掉（Element type is invalid）。所以一律經過這個：元件還沒到就什麼都不畫。 */
function Lazy({
  n,
  ...p
}) {
  var C = window[n];
  return C ? React.createElement(C, p) : null;
}

/* ══ v751（Alan：「G6 昨天建立的 The Horse Healer 怎麼不見了」）══════════════════
   「畫面上看得到」不等於「存進雲端」。模擬重現了兩個洞：
     ① 斷網時照樣顯示建好了，重新整理後單元消失、沒有任何備份；
     ② 存檔失敗的備份只有一格，下一次成功的存檔（哪個年級都算）就把它刪掉。
   做法：每個「新出現的單元」存檔前先記一筆在這台裝置（一個單元一筆），
   **雲端回覆那次存檔成功**才劃掉；沒回覆、被拒絕、中途關掉，下次打開都補得回來。 */
var OUTBOX_KEY = 'alan-outbox.v1';
function obxLoad() {
  try {
    var a = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]');
    return Array.isArray(a) ? a.filter(e => e && e.grade && e.item && e.item.id) : [];
  } catch (e) {
    return [];
  }
}
function obxStore(list) {
  try {
    if (list.length) localStorage.setItem(OUTBOX_KEY, JSON.stringify(list.slice(-300)));else localStorage.removeItem(OUTBOX_KEY);
    return true;
  } catch (e) {
    return false;
  } // 無痕模式／空間滿了：畫面上要講「沒辦法留底」
}
/* 整份週次 → id 對照（在哪一週、哪一類、有沒有作業期限） */
function obxUnits(weeks) {
  var m = new Map();
  Object.keys(weeks || {}).forEach(weekId => {
    var wk = weeks[weekId] || {};
    var {
      items,
      homework,
      ...week
    } = wk; // v752：週次本身的資料也留著——那一週沒存進雲端時才補得回來
    Object.keys(items || {}).forEach(cat => (items[cat] || []).forEach(item => {
      if (item && item.id) m.set(item.id, {
        weekId,
        cat,
        item,
        hw: (homework || {})[item.id] || null,
        week
      });
    }));
  });
  return m;
}
/* 存之前記帳：新出現的記下來；老師自己拿掉的（原本有、這次沒有）就劃掉。
   回傳的 ids ＝ 這次存檔如果成功，會一起確認掉的那幾筆。 */
function obxTrack(list, grade, prev, next, now) {
  var a = obxUnits(prev),
    b = obxUnits(next);
  var out = list.filter(e => !(e.grade === grade && a.has(e.item.id) && !b.has(e.item.id)));
  b.forEach((u, id) => {
    var i = out.findIndex(e => e.grade === grade && e.item.id === id);
    if (i >= 0) out[i] = {
      grade,
      t: out[i].t,
      ...u
    };else if (!a.has(id)) out.push({
      grade,
      t: now,
      ...u
    });
  });
  return {
    list: out,
    ids: out.filter(e => e.grade === grade && b.has(e.item.id)).map(e => e.item.id)
  };
}
function obxConfirm(list, grade, sent) {
  var b = obxUnits(sent);
  return list.filter(e => !(e.grade === grade && b.has(e.item.id)));
}
/* ══ v805（Alan：「這 18 個雲端已經有了還一直叫，這是 bug——不然我怎麼知道是真的沒存到？」）══
   以前只看「編號」在不在雲端。存檔失敗後重做一次，新單元編號不同 → 舊的那批永遠被當成遺失。
   現在看內容，分三種：
     same   同一週同一類裡有內容一模一樣的（編號不算）→ 沒有遺失，直接劃掉；
     remade 之後在同一週同一類又用「一模一樣的單字」做了一組（單字卡改過名字也算；同組的題目還要同題型同標題）→ 說明就好，不是警告；
     lost   其他全部 → 紅色警告。
   ⚠ 寧可多警告也不能漏：只有標題一樣不算（「造句練習」到處都是）；看不出建立時間、比較早就有的、換了週次或分類的，一律算 lost。 */
function obxSig(v) {
  var strip = x => {
    if (Array.isArray(x)) return x.map(y => y === undefined ? null : strip(y));
    if (x && typeof x === 'object') {
      var o = {};
      Object.keys(x).sort().forEach(k => {
        if (k !== 'id' && k !== 'linkedFlashcardId' && x[k] !== undefined) o[k] = strip(x[k]);
      });
      return o;
    }
    return x;
  };
  return JSON.stringify(strip(v));
}
/* 單元編號裡的建立時間（qs1797131265409fc → 1797131265409）；看不出來＝0 */
function obxBorn(id) {
  var m = /(?:^|\D)(1\d{12})(?=\D|$)/.exec(String(id || ''));
  return m ? Number(m[1]) : 0;
}
function obxWords(item) {
  var w = (item.cards || []).map(c => String(c && c.term || '').trim().toLowerCase()).filter(Boolean);
  return w.length ? Array.from(new Set(w)).sort().join('|') : '';
}
function obxClassify(entries, weeks) {
  var out = {
    same: [],
    remade: [],
    lost: []
  };
  var cardsOf = new Map(); // 單字卡編號 → 單字
  obxUnits(weeks).forEach((u, id) => {
    if (u.item.type === 'flashcard') cardsOf.set(id, obxWords(u.item));
  });
  entries.forEach(e => {
    if (e.item.type === 'flashcard') cardsOf.set(e.item.id, obxWords(e.item));
  });
  var wordsOf = item => item.type === 'flashcard' ? obxWords(item) : cardsOf.get(item.linkedFlashcardId) || '';
  entries.forEach(e => {
    var list = (((weeks || {})[e.weekId] || {}).items || {})[e.cat] || [];
    var peers = list.filter(x => x && x.type === e.item.type);
    var sig = obxSig(e.item),
      born = obxBorn(e.item.id),
      words = wordsOf(e.item);
    var name = x => String(x.title || '').trim();
    if (peers.some(x => obxSig(x) === sig)) {
      out.same.push(e);
      return;
    }
    var again = born && words && peers.some(x => obxBorn(x.id) > born && wordsOf(x) === words && (e.item.type === 'flashcard' || name(x) === name(e.item)));
    (again ? out.remade : out.lost).push(e);
  });
  return out;
}
/* 某一次存檔成功之後，失敗提示要怎麼辦：別的年級的成功不算數；
   失敗的單元全都跟著這次進雲端了才收掉，不然就一直掛著（stale＝不能再整份重送，會蓋掉後來的改動）。 */
/* ══ v806（Alan：「修改舊單元存檔失敗也要能補回」）══════════════════════════════
   每一筆「改過的舊單元」存之前也記一筆，雲端確認有這個版本才劃掉。和新單元不同的地方：
     · 以「週次＋分類＋編號」認單元——同一個單元會同時放在兩週；
     · 題目內容和作業期限分開看，只補有改的那一半；
     · 記住改之前的樣子（指紋）：雲端還是那個樣子＝真的沒存到（lost）；
       雲端已經是這一版＝存好了（done）；兩個都不是＝後來又改過（clash），不可以直接蓋掉，要問老師。 */
var OUTEDIT_KEY = 'alan-outedit.v1';
function oeLoad() {
  try {
    var a = JSON.parse(localStorage.getItem(OUTEDIT_KEY) || '[]');
    return Array.isArray(a) ? a.filter(e => e && e.edit && e.grade && e.item && e.item.id && Array.isArray(e.bI) && Array.isArray(e.bH)) : [];
  } catch (e) {
    return [];
  }
}
function oeStore(list) {
  try {
    if (list.length) localStorage.setItem(OUTEDIT_KEY, JSON.stringify(list.slice(-300)));else localStorage.removeItem(OUTEDIT_KEY);
    return true;
  } catch (e) {
    return false;
  }
}
/* 內容指紋：欄位順序、undefined 不算差別（雲端來回一趟順序會變） */
function oeHash(v) {
  var norm = x => {
    if (Array.isArray(x)) return x.map(y => y === undefined ? null : norm(y));
    if (x && typeof x === 'object') {
      var o = {};
      Object.keys(x).sort().forEach(k => {
        if (x[k] !== undefined) o[k] = norm(x[k]);
      });
      return o;
    }
    return x;
  };
  var str = JSON.stringify(norm(v === undefined ? null : v));
  var a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (var i = 0; i < str.length; i++) {
    var c = str.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return str.length + '.' + (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
function oeKey(e) {
  return e.weekId + '|' + e.cat + '|' + e.item.id;
}
function oeId(e) {
  return e.grade + '|' + oeKey(e) + '|' + oeHash(e.item) + '|' + oeHash(e.hw || null);
}
function oeUnits(weeks) {
  var m = new Map();
  Object.keys(weeks || {}).forEach(weekId => {
    var wk = weeks[weekId] || {};
    Object.keys(wk.items || {}).forEach(cat => (wk.items[cat] || []).forEach(item => {
      if (item && item.id) {
        var u = {
          weekId,
          cat,
          item,
          hw: (wk.homework || {})[item.id] || null
        };
        m.set(oeKey(u), u);
      }
    }));
  });
  return m;
}
/* skip＝還沒進雲端的新單元（那一本帳已經記著最新版本） */
function oeTrack(list, grade, prev, next, now, skip) {
  var a = oeUnits(prev),
    b = oeUnits(next);
  var out = list.filter(e => !(e.grade === grade && a.has(oeKey(e)) && !b.has(oeKey(e)))); // 老師自己刪掉的
  b.forEach((u, key) => {
    var old = a.get(key);
    if (!old || skip && skip.has(u.item.id)) return;
    if (JSON.stringify([old.item, old.hw]) === JSON.stringify([u.item, u.hw])) return;
    var oI = oeHash(old.item),
      oH = oeHash(old.hw),
      nI = oeHash(u.item),
      nH = oeHash(u.hw);
    if (oI === nI && oH === nH) return;
    var mine = out.filter(e => e.grade === grade && oeKey(e) === key);
    if (mine.some(e => oeHash(e.item) === nI && oeHash(e.hw || null) === nH)) return; // 同樣的修改再做一次
    var go = mine.find(e => oeHash(e.item) === oI && oeHash(e.hw || null) === oH);
    if (go) {
      // 上一次修改還沒確認，接著又改 → 同一筆更新，中間的版本也記著
      var add = (l, h) => l.indexOf(h) >= 0 ? l : l.concat([h]);
      out = out.map(e => e === go ? {
        ...e,
        ...u,
        t: now,
        bI: add(e.bI, oI),
        bH: add(e.bH, oH)
      } : e);
    } else out.push({
      edit: true,
      grade,
      t: now,
      ...u,
      bI: [oI],
      bH: [oH]
    });
  });
  return out;
}
/* 一筆修改和雲端比：每一半（內容 I／期限 H）各自是 done／lost／clash */
function oeState(e, cloudUnit) {
  if (!cloudUnit) return {
    kind: 'clash',
    I: 'clash',
    H: 'clash'
  };
  var part = (v, bases, cv) => {
    var h = oeHash(v === undefined ? null : v),
      c = oeHash(cv === undefined ? null : cv);
    if (c === h || bases.length === 1 && bases[0] === h) return 'done'; // 已經是這一版，或這一半根本沒改
    return bases.indexOf(c) >= 0 ? 'lost' : 'clash';
  };
  var I = part(e.item, e.bI, cloudUnit.item),
    H = part(e.hw || null, e.bH, cloudUnit.hw || null);
  return {
    I,
    H,
    kind: I === 'clash' || H === 'clash' ? 'clash' : I === 'lost' || H === 'lost' ? 'lost' : 'done'
  };
}
function oeClassify(entries, weeks) {
  var m = oeUnits(weeks),
    out = {
      done: [],
      lost: [],
      clash: []
    };
  entries.forEach(e => out[oeState(e, m.get(oeKey(e))).kind].push(e));
  return out;
}
/* 把修改放回 w（直接改 w）。只動有改的那一半；單元已經不在就放回那一週。回傳有沒有放進去 */
function oeApply(w, e) {
  var wk = w[e.weekId];
  if (!wk) return false;
  wk.items = wk.items || {};
  var cur = oeUnits(w).get(oeKey(e)),
    st = oeState(e, cur);
  if (!cur) wk.items[e.cat] = (wk.items[e.cat] || []).concat([e.item]);else if (st.I !== 'done') wk.items[e.cat] = wk.items[e.cat].map(x => x && x.id === e.item.id ? e.item : x);
  if (st.H !== 'done') {
    wk.homework = {
      ...(wk.homework || {})
    };
    if (e.hw) wk.homework[e.item.id] = e.hw;else delete wk.homework[e.item.id];
  }
  return true;
}
function saveFailAfterOk(f, grade, sent, settled, editsLeft) {
  // settled＝內容已經在這次存檔裡的舊編號（v805）；editsLeft＝還沒存到的修改（v806）
  if (!f || f.grade !== grade) return f;
  if (f.weeks === sent) return null;
  var b = obxUnits(sent);
  var left = f.ids.filter(id => !b.has(id) && !(settled && settled.has(id)));
  var eds = (f.edits || []).filter(id => !editsLeft || editsLeft.has(id));
  if ((f.ids.length || (f.edits || []).length) && !left.length && !eds.length) return null;
  return {
    ...f,
    ids: left,
    edits: eds,
    stale: true
  };
}
/* v752：又失敗一次。前一次失敗之後才送出的這一份，裡面沒有前一次的改動（雲端拒絕後畫面已經退回）——
   整份重送只救得回後面這次，提示卻會收掉。所以這種情況不給「再存一次」，改用「補回」。 */
function saveFailAfterBad(f, grade, sent, msg, ids, at, edits) {
  var old = f && f.grade === grade ? f : null;
  var all = Array.from(new Set((old ? old.ids : []).concat(ids || [])));
  var b = obxUnits(sent);
  var eds = Array.from(new Set((old && old.edits || []).concat(edits || [])));
  var has = eds.length ? new Set(Array.from(oeUnits(sent).values()).map(u => oeId({
    ...u,
    grade
  }))) : null;
  return {
    grade,
    msg,
    at,
    weeks: sent,
    ids: all,
    edits: eds,
    stale: !!(old && old.stale) || all.some(id => !b.has(id)) || eds.some(id => !has.has(id))
  };
}
/* 視窗裡出好、還沒按建立的題目（components-editor.jsx 的 useGenKeep 寫的） */
var GEN_KIND_ZH = {
  quickset: '一鍵出單字',
  grgen: '出時態題目',
  wordstudy: '一鍵出 Word Study',
  grnotes: '一鍵出文法',
  reading: '一鍵出閱讀理解',
  examscan: '拍考卷',
  examdraft: '跟 AI 出大考考卷',
  ask: '小助手'
};
/* 找回提示還有沒有東西要講 */
function recoverLeft(x) {
  return x && ['missing', 'remade', 'edits', 'clash', 'drafts', 'gen'].some(k => x[k].length) ? x : null;
}
/* 提示條上的名字：同一組常常好幾個單元同名，只列一次 */
function obxNames(entries) {
  var a = Array.from(new Set(entries.map(e => e.item.title || e.item.id)));
  return a.slice(0, 3).join('、') + (a.length > 3 ? '…' : '');
}
function genKeptFor(grade) {
  try {
    var a = JSON.parse(localStorage.getItem('alan.genKeep.v1') || '[]');
    return (Array.isArray(a) ? a : []).filter(e => e && String(e.slot || '').split(':')[1] === grade && Date.now() - (e.t || 0) < 14 * 86400000).sort((x, y) => (y.t || 0) - (x.t || 0)).map(e => ({
      ...e,
      kind: String(e.slot).split(':')[0]
    }));
  } catch (e) {
    return [];
  }
}

// ── Capture G3 originals at module load (before any grade-switch overrides) ──
var _CATS_G3 = window.CATEGORIES;
var _saveWeeksG3 = window.saveWeeks;
var _saveWeekOrderG3 = window.saveWeekOrder;
var _subscribeG3 = window.subscribeToClassData;

// ── Grade helper: resolve grade-specific functions ─────────────────────────
// 暑假班表（s1–s6）也走這裡：map.summer 可以是值，或 (trackId) => 值 的函式
/* ⚠⚠ 約定：summer / grammar 這兩格如果放的是「函式」，會被當成**工廠**，
   在這裡直接以 `fn(g)` 呼叫、拿回傳值當結果（暑假那條就是靠這個依 track 取 API）。
   所以要傳「API 函式本身」時，一定要包成 `() => 那個函式`。
   v383 的災情就是這樣來的：`grammar: window.saveWeekOrderGR` 在接線當下就被呼叫，
   把 weekOrder 寫成字串 'gr'，訂閱也沒接上 → 老師建立的內容從來沒進雲端。 */
function _gradeOf(g, {
  g1,
  g2,
  g4,
  g5,
  g6,
  g3,
  summer,
  grammar
}) {
  // v381: 五大時態核心題庫是獨立的一條 track（跟暑假一樣），不屬於任何年級
  if (grammar !== undefined && window.isGrammarTrack && window.isGrammarTrack(g)) {
    return typeof grammar === 'function' ? grammar(g) : grammar;
  }
  if (summer !== undefined && window.isSummerTrack && window.isSummerTrack(g)) {
    return typeof summer === 'function' ? summer(g) : summer;
  }
  if (g === 'g1' && g1 !== undefined) return g1; // v399: 新增一年級
  if (g === 'g2') return g2;
  if (g === 'g4' && g4 !== undefined) return g4;
  if (g === 'g5') return g5;
  if (g === 'g6' && g6 !== undefined) return g6;
  return g3;
}

// Parse "May 17 – May 23" → { start: Date, end: Date } using the given year.
function parseDateRange(str, year) {
  var MONTHS = {
    Jan: 0,
    Feb: 1,
    Mar: 2,
    Apr: 3,
    May: 4,
    Jun: 5,
    Jul: 6,
    Aug: 7,
    Sep: 8,
    Oct: 9,
    Nov: 10,
    Dec: 11
  };
  if (!str) return null;
  var parts = str.split(/\s*[–—-]\s*/);
  if (parts.length < 2) return null;
  function parse(s, fallbackMonth) {
    var m = s.trim().match(/([A-Za-z]+)\s+(\d+)/);
    if (m && MONTHS[m[1]] !== undefined) return new Date(year, MONTHS[m[1]], +m[2]);
    var n = s.trim().match(/(\d+)/);
    if (n && fallbackMonth !== undefined) return new Date(year, fallbackMonth, +n[1]);
    return null;
  }
  var start = parse(parts[0]);
  if (!start) return null;
  var end = parse(parts[1], start.getMonth());
  if (!end) return null;
  // v377: 跨年的一週（例 "Dec 28 – Jan 3"）結束日要算成隔年，否則 end < start 永遠對不上
  if (end < start) end.setFullYear(end.getFullYear() + 1);
  return {
    start,
    end
  };
}

// Find the best weekIdx: today within dateRange → latest past week → last week.
/* v377: 週次上有真正的日期（startISO/endISO）就用它——最準。
   舊的週次沒有這兩個欄位，才退回去解析 dateRange 文字。 */
function weekRangeOf(w, id, today) {
  if (w && w.startISO && w.endISO) {
    var a = new Date(w.startISO + 'T00:00:00'),
      b = new Date(w.endISO + 'T23:59:59');
    if (!isNaN(a) && !isNaN(b)) return {
      start: a,
      end: b
    };
  }
  if (!w || !w.dateRange) return null;
  var m = String(id).match(/(\d{4})/);
  return parseDateRange(w.dateRange, (m ? +m[1] : 0) || today.getFullYear());
}

/* 學生端「看得到的週次」＝有內容 且 沒被封存。
   v377（Alan：#1 清掉空的）：還沒放內容的週次學生端不顯示——這樣才能
   「先把一整個學期 20 週開好、內容慢慢補」而不會讓學生看到一排空白。
   v398：再加上「已封存」。
   這個判斷原本抄在三個地方（雲端第一次載入、切年級、viewOrder），
   加了封存旗標之後三處只要有一處沒跟上，weekIdx 就會指到別週
   （weekIdx 是 viewOrder 的索引，不是 weekOrder 的）——所以集中成一個函式。
   老師（含編輯模式）一律拿到完整清單，行為完全沒變。 */
/* v550：各年級課程資料在 localStorage 的快取 key（訂閱 effect 與載入畫面共用，不要各寫一份）。 */
var _CLOUD_CACHE_KEYS = {
  g1: 'alans-english-g1-data-v1',
  g2: 'alans-english-g2-data-v1',
  g3: 'alans-english-data-v3',
  g4: 'alans-english-g4-data-v1',
  g5: 'alans-english-g5-data-v1',
  g6: 'alans-english-g6-data-v1'
};
var _CLOUD_ORDER_KEYS = {
  g1: 'alans-english-g1-order-v1',
  g2: 'alans-english-g2-order-v1',
  g3: 'alans-english-week-order-v1',
  g4: 'alans-english-g4-order-v1',
  g5: 'alans-english-g5-order-v1',
  g6: 'alans-english-g6-order-v1'
};

/* ══ 🔴 v754（Alan：「G4 week14 又變成沒有任何題目，重新整理又出現了」）═══════════════
   開網站時先畫的是上次存在這台裝置的副本。以前每個年級存**兩份**（一份顯示用、一份 :bak 沒有任何程式在讀），
   G4 一份就 86 萬字，幾個年級就把瀏覽器的 localStorage 塞滿；塞滿之後 setItem 丟錯、被 catch 吞掉，
   舊副本就永遠停在塞滿那一天——之後每次開網站都先看到好幾天前的內容。
   規則：① 救援備份改放 IndexedDB（容量大）② 放不下就清掉別的年級的副本再存
         ③ 還是放不下就把這一份舊的也拿掉——寧可等雲端，也不要拿舊的當新的 ④ 每份副本記存檔時間。 */
var CLOUD_CACHE_FRESH = 60 * 60 * 1000; // 超過一小時的副本：載入畫面等雲端（最多 5 秒）再揭曉
var CLOUD_RESYNC_AFTER = 10 * 60 * 1000; // 離開／睡眠超過 10 分鐘：回來時重新連線、重讀一次

function cloudCacheDrop(key, orderKey) {
  [key, orderKey, key + ':at'].forEach(k => {
    try {
      localStorage.removeItem(k);
    } catch (e) {}
  });
}
function cloudCacheMakeRoom(keep) {
  Object.keys(_CLOUD_CACHE_KEYS).forEach(g => {
    var k = _CLOUD_CACHE_KEYS[g];
    if (k !== keep) cloudCacheDrop(k, _CLOUD_ORDER_KEYS[g]);
    try {
      localStorage.removeItem(k + ':bak');
    } catch (e) {}
  });
}
function cloudCacheStore(key, orderKey, weeks, order) {
  var data = JSON.stringify(weeks),
    ord = JSON.stringify(order);
  var put = () => {
    localStorage.setItem(key, data);
    localStorage.setItem(orderKey, ord);
    localStorage.setItem(key + ':at', String(Date.now()));
  };
  try {
    put();
    return true;
  } catch (e) {}
  cloudCacheMakeRoom(key);
  try {
    put();
    return true;
  } catch (e) {}
  cloudCacheDrop(key, orderKey);
  return false;
}
function cloudCacheOld(key) {
  var at = +localStorage.getItem(key + ':at') || 0;
  return Date.now() - at > CLOUD_CACHE_FRESH;
}
/* 「有題目」的救援備份（v359：雲端萬一被寫空還救得回來）。放 IndexedDB 'alans-english-backup' → weeks。 */
function cloudBackup(key, text, done) {
  try {
    var req = indexedDB.open('alans-english-backup', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('weeks');
    req.onsuccess = () => {
      var db = req.result;
      try {
        var tx = db.transaction('weeks', 'readwrite');
        tx.objectStore('weeks').put(text, key);
        tx.oncomplete = () => {
          db.close();
          if (done) done();
        };
        tx.onabort = () => db.close();
      } catch (e) {
        db.close();
      }
    };
  } catch (e) {}
}
/* 開機整理（要在讀副本之前）：舊的 :bak 搬走騰出空間（搬成功才刪）；沒有存檔時間的副本不知道多舊 → 丟掉重抓。 */
(function tidyCloudCache() {
  try {
    Object.keys(_CLOUD_CACHE_KEYS).forEach(g => {
      var k = _CLOUD_CACHE_KEYS[g];
      var bak = localStorage.getItem(k + ':bak');
      if (bak) cloudBackup(k, bak, () => {
        try {
          localStorage.removeItem(k + ':bak');
        } catch (e) {}
      });
      if (localStorage.getItem(k) != null && !localStorage.getItem(k + ':at')) cloudCacheDrop(k, _CLOUD_ORDER_KEYS[g]);
    });
  } catch (e) {}
})();

/* 🔴 v669：清掉「被種子污染」的本機快取——整份都是空白的 g?-2026-Wxx 種子週（沒有任何單元）。
   v668 以前的版本會把種子寫進快取（見訂閱 callback 的 isSeed）；已經中招的 iPad 要在這裡一次清掉，
   清掉後 cloudNeeded 會是 true＝載入畫面等雲端資料回來，而不是先露出 8 個空白週。 */
(function purgeSeedCache() {
  try {
    Object.keys(_CLOUD_CACHE_KEYS).forEach(g => {
      var k = _CLOUD_CACHE_KEYS[g];
      var raw = localStorage.getItem(k);
      if (!raw) return;
      var w = JSON.parse(raw);
      var ids = Object.keys(w || {});
      if (!ids.length) return;
      var allSeedIds = ids.every(id => /^g\d-2026-W\d\d$/.test(id));
      var hasItems = ids.some(id => Object.values(w[id] && w[id].items || {}).some(a => a && a.length));
      if (allSeedIds && !hasItems) {
        localStorage.removeItem(k);
        localStorage.removeItem(k.replace('-data-', '-order-'));
      }
    });
  } catch (e) {}
})();

/* ══ v694（iPad QA）：瀏覽器「上一頁」／邊緣滑動返回 ═══════════════════════════════
   以前整個 App 沒有任何 history 紀錄——大廳→類別→單元之間換頁都不會多一筆，
   所以學生在單元裡用邊緣滑動返回，會**直接離開網站**（實測跳到上一個網站）。
   做法：每進一層（類別、單元）就 pushState 一筆；上一頁 → 只關掉最上面那一層。
   ⚠ 用 UI 自己的返回鈕關掉那一層時，要把多出來的那筆歷史也退掉（navRelease），不然「上一頁」會停在同一個畫面。
   ⚠ 同一個瞬間關好幾層（返回大廳＝單元＋類別一起收）只退一次 history.go(-n)，不然會多退。 */
var alanNav = (() => {
  var stack = [];
  var ignore = 0,
    pending = 0,
    scheduled = false;
  var flush = () => {
    scheduled = false;
    var n = pending;
    pending = 0;
    if (n > 0) {
      ignore++;
      try {
        history.go(-n);
      } catch (e) {
        ignore--;
      }
    }
  };
  return {
    push(onPop) {
      var e = {
        onPop
      };
      try {
        history.pushState({
          alanNav: stack.length + 1
        }, '');
      } catch (err) {
        return e;
      }
      stack.push(e);
      return e;
    },
    release(e) {
      var i = stack.indexOf(e);
      if (i < 0) return; // 已經被「上一頁」彈掉了
      pending += stack.length - i;
      stack.splice(i);
      if (!scheduled) {
        scheduled = true;
        Promise.resolve().then(flush);
      }
    },
    onPopState() {
      if (ignore > 0) {
        ignore--;
        return;
      } // 我們自己退的，不要再當成使用者按上一頁
      var e = stack.pop();
      if (e) {
        try {
          e.onPop();
        } catch (err) {}
      }
    },
    depth: () => stack.length
  };
})();
try {
  window.addEventListener('popstate', () => alanNav.onPopState());
  window.alanNav = alanNav;
} catch (e) {}
function visibleWeekOrder(isTeacher, order, weeks) {
  if (isTeacher) return order || [];
  return (order || []).filter(id => {
    var w = weeks && weeks[id];
    if (!w || w.archived) return false;
    return !!w.items && Object.keys(w.items).some(k => Array.isArray(w.items[k]) && w.items[k].length > 0);
  });
}
function bestWeekIdx(order, weeks) {
  if (!order || order.length === 0) return 0;
  var today = new Date();
  today.setHours(12, 0, 0, 0);
  for (var i = 0; i < order.length; i++) {
    var w = weeks[order[i]];
    if (!w || !w.dateRange) continue;
    var range = weekRangeOf(w, order[i], today);
    if (!range) continue;
    range.end.setHours(23, 59, 59, 999);
    if (today >= range.start && today <= range.end) return i;
  }

  // No exact match — latest week whose start is on or before today
  var best = -1,
    anyRange = false;
  for (var _i = 0; _i < order.length; _i++) {
    var _w = weeks[order[_i]];
    if (!_w || !_w.dateRange) continue;
    var _range = weekRangeOf(_w, order[_i], today);
    if (!_range) continue;
    anyRange = true;
    if (_range.start <= today) best = _i;
  }
  if (best >= 0) return best;
  // v377: 整個學期都還沒開始（例：8/23 看 8/31 開學的課表）→ 停在第 1 週，
  //       不要跳到第 20 週。沒有任何日期資訊時才維持舊行為（停最後一週）。
  return anyRange ? 0 : Math.max(0, order.length - 1);
}

/* ☀️ 暑假限定模式：有暑假任務的學生，門口頁只顯示暑假入口（怕誤點學期教室）。
   v377: 本來是寫死 true、要記得手動改成 false——8/31 開學那天忘了改，
   暑假的學生就進不去新學期的教室。改成「開學日一到自動失效」。
   要提前或延後，改下面這個日期就好（月份是 0 起算：7 = 8 月）。
   ⚠ v392: 這個日期每學期都要「手動」改一次。理想做法是搬到 Firestore 的設定值
   （老師端 forTeacher 後台就能改，不用等我改程式再 deploy）——先記在這裡。 */
var TERM_START = new Date(2026, 7, 31); // 2026-08-31 開學
/* v392: 本來這裡是 `const SUMMER_ONLY_DOOR = new Date() < TERM_START;`——模組頂層常數，
   只在 JS 首次執行時算一次。但 manifest 是 standalone，學生把 app 加到主畫面後
   多半只是「切出去再切回來」（背景喚醒），不會重新執行模組：8/30 晚上開著、
   8/31 早上切回來的人，門口頁仍停在暑假限定，進不去新學期教室。
   → 改成在 render 時才算（見 App 裡的 summerOnlyDoor / nowTick）。 */

function App() {
  // ── Auth state ──────────────────────────────────────────
  var [user, setUser] = useAppState(null);
  var [adminVer, setAdminVer] = useAppState(0); // v337: 管理者狀態解析後觸發重繪
  var [starBalance, setStarBalance] = useAppState(0); // v342: 集點——老師手動給/扣的那些
  var [starsOpen, setStarsOpen] = useAppState(false); // v342: 星星／商店面板
  var [authReady, setAuthReady] = useAppState(false); // show loading until Firebase resolves
  // v322: 暑假派發清單是否已載入。登入的學生要等它回來才揭曉門口頁，否則載入畫面會在
  // 暑假資料回來前就淡出→先閃過 G1~G6 選年級畫面(~0.5s)再跳回暑假入口（Alan 回報的 bug）。
  var [summerMetaReady, setSummerMetaReady] = useAppState(false);
  var [skippedLogin, setSkippedLogin] = useAppState(() => {
    try {
      return !!sessionStorage.getItem('alan-guest');
    } catch (e) {
      return false;
    }
  });
  var [dashOpen, setDashOpen] = useAppState(false);

  // ── Grade state ─────────────────────────────────────────
  var [grade, setGrade] = useAppState(() => {
    try {
      return localStorage.getItem('alan-grade') || null;
    } catch (e) {
      return null;
    }
  });
  // 門口頁：每次開啟 app（新 session）都先讓學生選「進入教室」或「暑假專區」
  var [entered, setEntered] = useAppState(() => {
    try {
      return sessionStorage.getItem('alan-entered') === '1';
    } catch (e) {
      return false;
    }
  });

  /* v392: 「現在幾點」的心跳。app 加到主畫面後常常是背景喚醒（不重新執行 JS），
     所以每次畫面重新可見就 +1，逼所有「跟今天日期有關」的判斷重算一次。 */
  var [nowTick, setNowTick] = useAppState(0);
  useAppEffect(() => {
    var on = () => {
      if (!document.hidden) setNowTick(t => t + 1);
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  /* 開學日一到，門口頁就要自動從「暑假限定」變回「看得到年級教室」——
     不能靠使用者自己重新整理（v377 那次災情就是這樣發生的）。 */
  var summerOnlyDoor = useAppMemo(() => new Date() < TERM_START, [nowTick]);

  // ── Content state ───────────────────────────────────────
  // Seed from localStorage cache; Firestore subscription overwrites shortly after mount.
  var [weeks, setWeeks] = useAppState(() => {
    var g = (() => {
      try {
        return localStorage.getItem('alan-grade');
      } catch (e) {
        return null;
      }
    })();
    return _gradeOf(g, {
      g1: window.loadWeeksG1(),
      g2: window.loadWeeksG2(),
      g4: window.loadWeeksG4(),
      g5: window.loadWeeksG5(),
      g6: window.loadWeeksG6(),
      g3: window.loadWeeks(),
      summer: t => window.summerApi(t).loadWeeks(),
      grammar: window.loadWeeksGR()
    });
  });
  var [weekOrder, setWeekOrder] = useAppState(() => {
    var g = (() => {
      try {
        return localStorage.getItem('alan-grade');
      } catch (e) {
        return null;
      }
    })();
    return _gradeOf(g, {
      g1: window.loadWeekOrderG1(),
      g2: window.loadWeekOrderG2(),
      g4: window.loadWeekOrderG4(),
      g5: window.loadWeekOrderG5(),
      g6: window.loadWeekOrderG6(),
      g3: window.loadWeekOrder(),
      summer: t => window.summerApi(t).loadWeekOrder(),
      grammar: window.loadWeekOrderGR()
    });
  });
  var [progress, setProgress] = useAppState(() => window.loadProgress());
  var [qmProgressVersion, setQmProgressVersion] = useAppState(0);
  var [weekIdx, setWeekIdx] = useAppState(() => {
    var g = (() => {
      try {
        return localStorage.getItem('alan-grade');
      } catch (e) {
        return null;
      }
    })();
    var ord = _gradeOf(g, {
      g1: window.loadWeekOrderG1(),
      g2: window.loadWeekOrderG2(),
      g4: window.loadWeekOrderG4(),
      g5: window.loadWeekOrderG5(),
      g6: window.loadWeekOrderG6(),
      g3: window.loadWeekOrder(),
      summer: t => window.summerApi(t).loadWeekOrder(),
      grammar: window.loadWeekOrderGR()
    });
    var wks = _gradeOf(g, {
      g1: window.loadWeeksG1(),
      g2: window.loadWeeksG2(),
      g4: window.loadWeeksG4(),
      g5: window.loadWeeksG5(),
      g6: window.loadWeeksG6(),
      g3: window.loadWeeks(),
      summer: t => window.summerApi(t).loadWeeks()
    });
    /* v629：viewOrder（畫面上真正用的順序）在還不確定是老師時是「只看有內容的週」，
       所以這裡也要用同一份順序算位置——不然拿完整順序算出來的 idx 會指到別週（空的那一週）。 */
    return bestWeekIdx(visibleWeekOrder(false, ord, wks), wks);
  });
  var [openCat, setOpenCat] = useAppState("vocab");
  var [editMode, setEditMode] = useAppState(false);
  var [ewFocus, setEwFocus] = useAppState(null); // v835 整週編輯頁：要捲到哪一類／打開哪一組
  var [ewTrying, setEwTrying] = useAppState(false); // v835 從編輯頁按「試做看看」出去的 → 給一顆「回到編輯」
  var [editorOpen, setEditorOpen] = useAppState(false);
  var [editorDraft, setEditorDraft] = useAppState(null);
  var [editorCat, setEditorCat] = useAppState(null);
  /* v839：正在編輯的練習存在哪一週（null＝畫面上這一週）。中師練習常存在別週，編輯頁可以直接改。關掉視窗就歸零。 */
  var [editorWk, setEditorWk] = useAppState(null);
  useAppEffect(() => {
    if (!editorOpen) setEditorWk(null);
  }, [editorOpen]);
  // v351: 在「某位學生」的篩選底下按「出新題目」→ 存檔後自動指派給他（不必再去勾一次）
  var [editorAssign, setEditorAssign] = useAppState(null); // 學生 email 或 null
  // v360: 新增單元存檔後，自動打開「指派給哪些學生」讓老師一次勾多人
  var [assignAfterSave, setAssignAfterSave] = useAppState(null);
  var [editorGroups, setEditorGroups] = useAppState(null); // v374(#5): 新增時要提供哪些分組選項
  var [weekModalOpen, setWeekModalOpen] = useAppState(false);
  var [qMoveFor, setQMoveFor] = useAppState(null); // v591 搬單題：要搬的單元
  var [composeOpen, setComposeOpen] = useAppState(false); // v591 跨週挑單元（也可能是物件＝聊天室帶著預選開的）
  var [trashOpen, setTrashOpen] = useAppState(false); // v593 🗑 垃圾桶
  var [dailyPreviewOpen, setDailyPreviewOpen] = useAppState(false); // v775 📅 今日練習預覽（老師專用）
  var [trashList, setTrashList] = useAppState(null); // null＝還沒讀；[]＝空的
  var [qMoveInit, setQMoveInit] = useAppState(null); // v592 聊天室預選的題目／目的地
  var [askPick, setAskPick] = useAppState(null); // v592「你是說…？」{ title, options:[], onPick }
  var [termOpen, setTermOpen] = useAppState(false); // v377: 一鍵建立一整個學期
  /* v398：匯出備份。ExportModal 早就寫好了（components-editor.jsx），
     但從 UI 沒有任何入口進得去＝等於不存在。期末整理的第一步就是「先備份」，
     所以把它接回編輯列。 */
  var [exportOpen, setExportOpen] = useAppState(false);
  var [quickSetOpen, setQuickSetOpen] = useAppState(false); // v377: 貼單字→一次建立整套
  var [qsRoster, setQsRoster] = useAppState([]); // v380: 指派用的學生名單
  var [grGenOpen, setGrGenOpen] = useAppState(false); // v382: 五大時態出題
  var [rcGenOpen, setRcGenOpen] = useAppState(false); // v386: 貼文字稿→出閱讀理解
  var [gnGenOpen, setGnGenOpen] = useAppState(false); // v428: 上傳老師作業→互動教學＋選擇／填空／中翻英
  /* v454（Alan：「如果我發現有些題目出的不太好，也可以在那個 group 底下再生成一次新的題目，
     不然又要重新生成並且又是不同 group」）：記住「要加進哪一組」，一鍵生成的標題就先填好，
     建出來的單元 group 一樣＝直接落在同一組底下。 */
  var [regenFor, setRegenFor] = useAppState(null); // { catId, name }
  var [wsGenOpen, setWsGenOpen] = useAppState(false); // v482：📘 一鍵出 Word Study
  var [reviewFor, setReviewFor] = useAppState(null); // v466：{ catId, name, items } 排複習
  var [weekEditOpen, setWeekEditOpen] = useAppState(false);
  var [toast, setToast] = useAppState(null);
  var getGridCols = () => parseInt(getComputedStyle(document.documentElement).getPropertyValue('--grid-cols').trim()) || 2;
  var [gridCols, setGridCols] = useAppState(getGridCols);

  // ── Streak state (badges / XP / coins removed in v307 — no longer shown anywhere) ──
  var [userProfile, setUserProfile] = useAppState({
    streak: {
      count: 0
    },
    badges: {},
    xp: 0
  });
  var [starBurst, setStarBurst] = useAppState(false);
  var [streakToast, setStreakToast] = useAppState(null); // { count } — shown briefly

  // ── Mistakes state ──────────────────────────────────
  var [mistakesOpen, setMistakesOpen] = useAppState(false);
  var [growthOpen, setGrowthOpen] = useAppState(false);
  var [reviewOpen, setReviewOpen] = useAppState(false); // v313 (#3): 複習標星單字視窗
  var [welcomeOpen, setWelcomeOpen] = useAppState(false); // 文字版（門口頁連結／導覽 fallback）
  var [tourOpen, setTourOpen] = useAppState(false); // 實境導覽（大廳聚光燈）
  // v325: Alan 要「每次重新載入都回封面頁」（比較直覺）——viewLanding 一律以 true 起始，
  //       不再從 sessionStorage 還原上次停在哪頁（推翻 v301 的「停在原本那頁」）。
  var [viewLanding, setViewLanding] = useAppState(true);
  var [santaCue, setSantaCue] = useAppState(false); // v823：封面按「進入課程」→ 聖誕老人先送禮盒
  var sprintAutoRef = useAppRef(false); // 自己跳出來的（不是從大廳按的）
  var [sprint, setSprint] = useAppState(''); // v840 🎯 期末單字總複習：開著的時候＝年級
  var [farewell, setFarewell] = useAppState(false); // v301: 登出「期待下次見面」過場（別太突兀）
  var [myProgressItems, setMyProgressItems] = useAppState({}); // raw Firestore items (incl. wrongQuestions)
  // v362: 每日簽到
  var [myCheckin, setMyCheckin] = useAppState(null);
  var [myFixed, setMyFixed] = useAppState(null); // v465：訂正錯題的紀錄（星星要用）
  var [myDaily, setMyDaily] = useAppState(undefined); // v776：每日練習（undefined＝雲端還沒回來，這時候不組今天的練習）
  var [myTreat, setMyTreat] = useAppState(undefined); // v612：Trick or Treat 領取紀錄（undefined＝雲端還沒回來，先不要跳南瓜）
  var [checkinOpen, setCheckinOpen] = useAppState(false);

  // ── Access lock (firestore.rules 部署後，未在名單內 → 鎖定頁) ──
  var [accessLocked, setAccessLocked] = useAppState(false);

  // ── Grade-intro / tutorial state ──
  var [intro, setIntro] = useAppState(false); // 選年級後開場動畫
  var [tutorialSeen, setTutorialSeen] = useAppState(() => {
    try {
      return localStorage.getItem('alan-tutorial-done') === '1';
    } catch (e) {
      return false;
    }
  });

  // ── Local streak helpers (works without Firebase login) ─
  var getLocalStreak = () => {
    try {
      var today = new Date().toISOString().slice(0, 10);
      var yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      var d = JSON.parse(localStorage.getItem('alan-local-streak') || '{"count":0,"lastDate":null}');
      return d.lastDate === today || d.lastDate === yest ? {
        count: d.count
      } : {
        count: 0
      };
    } catch {
      return {
        count: 0
      };
    }
  };
  var updateLocalStreak = () => {
    try {
      var today = new Date().toISOString().slice(0, 10);
      var yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      var d = JSON.parse(localStorage.getItem('alan-local-streak') || '{"count":0,"lastDate":null}');
      if (d.lastDate === today) return {
        count: d.count,
        isNew: false
      };
      var count = d.lastDate === yest ? d.count + 1 : 1;
      localStorage.setItem('alan-local-streak', JSON.stringify({
        count,
        lastDate: today
      }));
      return {
        count,
        isNew: true
      };
    } catch {
      return {
        count: 1,
        isNew: true
      };
    }
  };
  var [localStreak, setLocalStreak] = useAppState(() => getLocalStreak());
  window.triggerStarBurst = () => setStarBurst(true);

  /* v375(#8): 吉祥物只在「已登入的學習畫面」出現——登入頁是家長第一眼看到的地方，
     維持乾淨。components-fx.jsx 每秒讀一次這個旗標。 */
  /* v392: 老師端預設不要吉祥物——編輯器與後台儀表板都是「在工作」的畫面（而且一定是大螢幕），
     有隻東西走來走去只會擋住表格與按鈕。
     ⚠ deps 一定要帶 adminVer：「擁有者以外的老師」是非同步從 admins 名單解析出來的，
       不帶就會停在「還不知道我是老師」的舊值，吉祥物照樣冒出來。
     逃生門：Alan 自己想看的時候 localStorage.setItem('alan-mx-teacher','1') 再重整。 */
  /* v399（Alan：「我的吉祥物消失了」）：v392 是「老師端一律不出現」，
     但 Alan 用同一個帳號也會用學生的畫面看內容——對他來說就是整隻不見了。
     真正該讓開的只有「在工作的畫面」：編輯模式與老師後台（表格、按鈕密集）。
     一般的學習畫面（大廳／練習）跟學生看到的一樣，牠就該在。
     逃生門保留：localStorage.setItem('alan-mx-teacher','1') ＝ 連工作畫面也要牠。 */
  /* v784 上課模式（Alan：「上課時小朋友會一直亂按」）：老師端一鍵收起吉祥物、小助手、鈴鐺。記在這台裝置。 */
  var [classMode, setClassMode] = useAppState(() => {
    try {
      return localStorage.getItem('alan-class-mode') === '1';
    } catch (e) {
      return false;
    }
  });
  var toggleClassMode = () => setClassMode(v => {
    try {
      if (v) localStorage.removeItem('alan-class-mode');else localStorage.setItem('alan-class-mode', '1');
    } catch (e) {}
    return !v;
  });
  useAppEffect(() => {
    var escape = false;
    try {
      escape = localStorage.getItem('alan-mx-teacher') === '1';
    } catch (e) {}
    var teacherWorking = window.isAdminUser(user) && (editMode || dashOpen) && !escape;
    window.__mxAllow = !!user && !teacherWorking && !(classMode && window.isAdminUser(user));
  }, [user, adminVer, editMode, dashOpen, classMode]);

  // ── Loading screen state ────────────────────────────
  // showLoader stays true until auth resolves + 480ms (fade-out animation time)
  var [showLoader, setShowLoader] = useAppState(true);
  var [loaderFading, setLoaderFading] = useAppState(false);
  // pageKey — incremented each time we navigate INTO the main page, forcing
  // the .page div to remount and replay its fade-in animation
  var [pageKey, setPageKey] = useAppState(0);
  var loaderStartRef = useAppRef(Date.now());
  // v322: 揭曉條件＝Firebase 解析完 ＋（老師／或暑假清單已載入）。學生要等暑假清單才不會閃過選年級畫面；
  // 老師端門口頁本來就是完整版（含年級）＝不用等。summerMetaReady 有 3 秒防呆（見下方）＝永不卡死。
  /* 🔴 v550：載入畫面本來只等「登入」，**不等課程資料**。
     雲端資料晚到（或在 iPad Safari 上卡住），畫面就先露出本機快取；沒有快取時露出**種子資料**
     （G4 的種子是 Week 1~8，全是空的「老師正在準備」）——看起來像是舊的週次又跳回來了。
     ⭐ 沒有快取（沒東西可以先顯示）時，載入畫面要等到雲端資料回來，最多等 5 秒。
     有快取就照舊立刻顯示（那份快取就是上次看到的雲端資料，通常是對的）。 */
  /* v755：記「哪一個年級」回來過，不是只記有沒有——切年級的那一刻不能沿用上一班的「已經是最新」。 */
  var [cloudSeenFor, setCloudSeenFor] = useAppState('');
  var cloudSeen = !!grade && cloudSeenFor === grade; // 這個年級的雲端資料回來過了
  var setCloudSeen = yes => setCloudSeenFor(yes ? grade : '');
  /* v755：這次開網站從雲端拿到的最新課程（每個年級一份，放在記憶體）。切年級時用這份，不要回頭拿裝置裡的副本。 */
  var cloudMemRef = useAppRef({});
  var cloudMemKey = g => g + '|' + (user && user.uid || '');
  var [cloudWaitedOut, setCloudWaitedOut] = useAppState(false); // 等了 5 秒還沒回來——不再擋載入畫面
  var [cloudSlow, setCloudSlow] = useAppState(false); // 等了 4 秒——畫面上要講
  var [cloudRetry, setCloudRetry] = useAppState(0); // 重連次數
  /* 沒有快取＝沒東西可以先顯示＝一定要等雲端。
     ⚠ 在 render 時**直接算**，不放進 effect 裡 setState：effect 比 render 晚一步，
       中間那一拍載入畫面可能已經開始淡出了。只管六個一般年級（暑假／文法有自己的載入流程）。 */
  /* v754：副本太舊（超過一小時）跟沒有一樣要等——幾天前的課表看起來完全像真的。
     ⚠ 載入畫面收掉之後一律 false：不然背景重讀時揭曉條件會翻兩次，整頁重掛、做到一半的題目不見。 */
  var cloudNeeded = useAppMemo(() => {
    var k = _CLOUD_CACHE_KEYS[grade];
    if (!k) return false;
    if (!showLoader) return false;
    try {
      return localStorage.getItem(k) == null || cloudCacheOld(k);
    } catch (e) {
      return false;
    }
  }, [grade, cloudSeen, cloudRetry, showLoader]);
  var revealReady = authReady && (window.isAdminUser(user) || summerMetaReady) && (!cloudNeeded || cloudSeen || cloudWaitedOut);
  useAppEffect(() => {
    if (revealReady) {
      var elapsed = Date.now() - loaderStartRef.current;
      /* v392: 本來是 1400ms（＋680ms 淡出）＝就算 Firebase 100ms 就回來，
         也一定要在載入畫面前坐滿 2,080ms；加上 Babel 轉譯，最順的情況也要
         2.8 秒才看得到內容。等資料是有意義的等待，湊時間不是。
         先試 500ms，但實際把 .ls-screen 定格看過（styles-auth.css:431~477）：
         校名 .ls-name 是 0.45s 延遲 + 0.9s 動畫，500ms 時字距還開著、透明度才一半，
         這時候開始淡出＝明顯被砍斷。800ms 時校名已經完全收攏、實心，
         淡出看起來是「收掉」而不是「被切掉」→ 取 800。
         代價：底線 .ls-underline（0.9s 起跑、1.8s 才畫完）改成在淡出期間畫，
         幾乎看不到——它是裝飾，換 900ms 的等待值得。 */
      /* v402（Alan：登入再快一點）：800 → 460。
         單純砍 minShow 會把品牌動畫切斷，所以是「連 .ls-* 的進場動畫一起壓縮」：
         logo .7s→.45s、est .7s/.15s→.45s/.1s、校名 .9s/.45s→.6s/.22s（820ms 收完）。
         460ms 時校名走完的比例（用同一條 cubic-bezier 前傾曲線）跟舊版 800ms 時
         幾乎一樣，所以看起來還是「收掉」不是「被切掉」。
         淡出也從 680 → 400（CSS 的 ls-out 一起改成 .38s）。
         合計每次進站少等約 620ms。 */
      var minShow = 460;
      var waitMs = Math.max(0, minShow - elapsed);
      // 開始淡出的同時 bump pageKey → 讓門口頁／首頁在載入畫面底下先掛載的
      // 進場動畫重新播放（否則動畫早在 loader 蓋住時就跑完了，使用者看不到）
      /* v827（Alan：「iPad 封面重新整理都會抖一下」）：字型和封面照片到了才收掉載入畫面，
         不然會先看到替代字、再換字。最多多等 0.9 秒，網路慢也不會卡住。 */
      var off = false,
        t1 = 0,
        t2 = 0;
      var settle = () => Promise.race([Promise.all([document.fonts && document.fonts.ready].concat([...document.querySelectorAll('.lc-card img')].map(im => im.decode ? im.decode().catch(() => {}) : null))), new Promise(r => setTimeout(r, 900))]).catch(() => {});
      t1 = setTimeout(() => settle().then(() => {
        if (off) return;
        setLoaderFading(true);
        setPageKey(k => k + 1); // fade-out
        t2 = setTimeout(() => setShowLoader(false), 400); // unmount
      }), waitMs);
      return () => {
        off = true;
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [revealReady]);
  var isTeacher = window.isAdminUser(user);
  /* v776 每日練習。v790（Alan：「先隱藏，我們還用不到」）：老師也不自動顯示；
     要看的時候在網址加 ?daily=1（會記住），?daily=0 關掉。
     沒開的人完全不會下載每日練習的檔案。 */
  var dailyOn = (() => {
    try {
      var m = /[?&]daily=([01])/.exec(location.search);
      if (m) {
        if (m[1] === '1') localStorage.setItem('alans-daily-on', '1');else localStorage.removeItem('alans-daily-on');
      }
      var t = /[?&]dailytest=([01])/.exec(location.search); // 測試用：?dailytest=1 會多出「重置今天的練習」按鈕
      if (t) {
        if (t[1] === '1') localStorage.setItem('alans-daily-test', '1');else localStorage.removeItem('alans-daily-test');
      }
      return !!user && localStorage.getItem('alans-daily-on') === '1';
    } catch (e) {
      return false;
    }
  })();
  var [dailyReady, setDailyReady] = useAppState(!!window.DailyLobby);
  useAppEffect(() => {
    if (!dailyOn || dailyReady || !window.loadDailyBundle) return;
    var dead = false;
    window.loadDailyBundle().then(() => {
      if (!dead) setDailyReady(true);
    }).catch(e => console.warn('daily bundle', e));
    return () => {
      dead = true;
    };
  }, [dailyOn, dailyReady]);
  /* v777 簽到切換：改版日（含）之後，「按一下就簽到」改成「完成今天的練習才點亮」。
     ⚠ 只有「開了每日練習、而且大廳真的有今天的練習可做」才會鎖——沒有練習可做的學生不能被鎖在簽到外面。
     改版日：程式裡的 window.DAILY_CUTOVER（正式開放時才設）；測試用 localStorage 'alans-daily-cutover'。沒設＝完全不鎖。 */
  var [dailyAvail, setDailyAvail] = useAppState(false);
  useAppEffect(() => {
    var h = e => setDailyAvail(!!(e && e.detail));
    window.addEventListener('alans-daily-avail', h);
    return () => window.removeEventListener('alans-daily-avail', h);
  }, []);
  var dailyCutover = (() => {
    try {
      return localStorage.getItem('alans-daily-cutover') || window.DAILY_CUTOVER || null;
    } catch (e) {
      return window.DAILY_CUTOVER || null;
    }
  })();
  var dailyLock = !!(dailyOn && dailyReady && dailyAvail && dailyCutover && window.DailyCore && !window.DailyCore.isManualCheckinAllowed(window.DailyCore.dayKey(Date.now()), dailyCutover));
  /* ⚡ v594：確定是老師才去載老師那一包（editor＋後台）。載好之後 setTbReady 讓畫面重畫，
     出題按鈕與視窗才會出現。失敗最多重試 3 次（網路不穩時不要讓老師永遠沒有按鈕）。 */
  var [tbReady, setTbReady] = useAppState(() => !!window.EditorModal);
  useAppEffect(() => {
    setReviewPath(null);
    if (!grade || !/^g\d$/.test(grade) || !window.subscribeReviewPath) return;
    return window.subscribeReviewPath(grade, setReviewPath);
  }, [grade]);
  useAppEffect(() => {
    if (!isTeacher || tbReady || !window.loadTeacherBundle) return;
    var dead = false;
    var go = n => window.loadTeacherBundle().then(() => {
      if (!dead) setTbReady(true);
    }, () => {
      if (!dead && n < 3) setTimeout(() => go(n + 1), 1500 * (n + 1));
    });
    go(0);
    return () => {
      dead = true;
    };
  }, [isTeacher, tbReady]);

  /* ── v399（開學）：學生的年級改成「由學號綁定」，不能自己選 ──────────────
     康橋學號信箱 leNN…→ gradeFromEmail 直接算出年級（le15→G1 … le10→G6）。
     · 老師不綁：要能巡所有年級（門口頁的年級選單、右上角年級章都照舊）。
     · 非學校帳號（自己的 Gmail 等）算不出年級 → 維持「自己選一次」，
       不然沒有學校信箱的人會被鎖在門外。
     ⚠ 這個值一旦有，就是唯一真相——去年自己選過、存在 localStorage 的舊年級不能贏
       （le13 去年是 G2、今年就是 G3，開學當天要自己跳過去）。 */
  var boundGrade = !isTeacher && user ? window.gradeFromEmail(user.email) : null;

  // v380: 指派名單只有老師需要，學生不要多打一次 Firestore
  useAppEffect(() => {
    if (!isTeacher || !window.subscribeRoster) return;
    return window.subscribeRoster(list => setQsRoster((list || []).filter(r => r && r.email && r.active !== false).map(r => ({
      email: String(r.email).toLowerCase(),
      name: r.name || r.email
    }))));
  }, [isTeacher]);
  var isTeacherRef = useAppRef(isTeacher);
  useAppEffect(() => {
    isTeacherRef.current = isTeacher;
  }, [isTeacher]);
  /* v398：封存（＝學期結束後把舊內容藏起來，但一個字都不刪）。
     開學整理的第三步「最後才隱藏」就是靠這個旗標——weeks[id].archived = true。
     資料照樣留在 Firestore（隨時可以按「取消封存」放回來），只是學生端看不到。
     ⚠ 刻意不用「刪除這一週」來達成：刪除是把 weeks[id] 整包移除，救不回來。 */
  var weekArchived = w => !!(w && w.archived);
  var viewOrder = useAppMemo(() => {
    var v = visibleWeekOrder(isTeacher, weekOrder, weeks);
    /* v692（Alan：「iPad 上面還是有種子」）：雲端還沒回來、本機也沒有快取時，畫面上頂著用的是「空白種子週」（G4 的 Week 1~8）。
       學生那邊本來就會把空的週濾掉；老師看得到所有週，所以會看到 8 個空白週、像是真的資料。
       → 雲端還沒確認之前，全部都是空白種子週就當作「還沒有週」（上面的「還沒連上雲端」警告會講原因）。
       ⚠ 雲端確認過（cloudSeen）就不管——真的是新年級時老師要看得到種子週開始用。 */
    if (isTeacher && !cloudSeen && v.length && v.every(id => /^g\d-2026-W\d\d$/.test(id) && !Object.values(weeks[id] && weeks[id].items || {}).some(a => a && a.length))) return [];
    return v;
  }, [weekOrder, weeks, isTeacher, cloudSeen]);

  // ── Category view state (quiz mode navigation) ──────
  var [catView, setCatView] = useAppState(null); // null = main blocks, { cat } = inside a category
  /* v694：進到類別就多一筆歷史；「上一頁」＝回大廳（不是離開網站）。換類別不重推（只看有沒有在類別裡）。 */
  var inCat = !!catView;
  useAppEffect(() => {
    if (!inCat) return;
    var e = alanNav.push(() => setCatView(null));
    return () => alanNav.release(e);
  }, [inCat]);
  /* v618 🗺️ 期中考總複習地圖：每個年級一份（class/reviewpath_{年級}），公開可讀、老師才能寫 */
  var [reviewPath, setReviewPath] = useAppState(null);
  var [rpOpen, setRpOpen] = useAppState(false);
  var [rpRun, setRpRun] = useAppState(null); // v624：從地圖點進去的那一關 { stepId }
  var [rpJust, setRpJust] = useAppState(null); // 剛做完的那一題（地圖打開時播完成動畫）
  var [rpNote, setRpNote] = useAppState(null); // 做完一題後的「回地圖」提示 { key, title, stepName, stepDone, secs }
  var rpPrevDone = useAppRef({});
  var [rpEdit, setRpEdit] = useAppState(false);
  useAppEffect(() => {
    var handler = () => setGridCols(getGridCols());
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  // ── Firebase Auth subscription ──────────────────────────
  useAppEffect(() => {
    var unsub = window.subscribeAuth(u => {
      setUser(u);
      setAuthReady(true);
      window._currentUser = u; // global access for quiz/fillblank score saving
      if (!u) setEditMode(false); // clear edit mode on sign-out
    });
    return unsub;
  }, []);

  // ── v337: 訂閱「我是不是管理者」（擁有者以外的老師存在資料庫 admins 名單）──
  // 解析完要重新 render，後台入口才會出現；學生讀不到就當一般使用者。
  useAppEffect(() => {
    var unsub = window.subscribeAdminStatus(user, () => setAdminVer(v => v + 1));
    return unsub;
  }, [user?.email]);

  // ── v342: 訂閱自己的星星（老師在後台給/扣，這裡即時更新 header 上的數字）──
  useAppEffect(() => {
    if (!user || !user.email || !window.subscribeMyStars) {
      setStarBalance(0);
      window.__mxHats = [];
      return;
    }
    return window.subscribeMyStars(user.email, d => {
      setStarBalance(d.balance || 0);
      /* v385: 吉祥物的帽子＝虛擬商品。老師扣點的那一筆就是憑證——
         從紀錄裡找「扣點 + 註記提到帽子名稱」的項目，算出擁有哪幾頂。 */
      var owned = [];
      (d.entries || []).forEach(en => {
        if (!en || (en.amount || 0) >= 0) return;
        var note = String(en.note || '');
        if (/派對帽|hat_party/i.test(note) && owned.indexOf('party') < 0) owned.push('party');
        if (/皇冠|hat_crown/i.test(note) && owned.indexOf('crown') < 0) owned.push('crown');
      });
      window.__mxHats = owned;
    }, () => {
      setStarBalance(0);
      window.__mxHats = [];
    });
  }, [user?.email]);

  // ── Subscribe to streak (for the streak count shown to logged-in students) ──
  useAppEffect(() => {
    if (!user) {
      setUserProfile({
        streak: {
          count: 0
        },
        badges: {}
      });
      return;
    }
    var unsub = window.subscribeUserProfile(user.uid, setUserProfile);
    return unsub;
  }, [user?.uid]);
  useAppEffect(() => {
    if (!user) return;
    window.updateStreak(user.uid);
  }, [user?.uid]);

  // v257: 舊的「backfill」已移除——它會把這台電腦全機共用的舊紀錄，
  // 整包上傳到「任何一個登入的帳號」的雲端成績（共用電腦上 A 的成績變成 B 的）。
  // 現在完成當下就會同步雲端（saveQuizModeCompletion），不需要回填。

  // ── Sync Firestore progress when user is logged in ──────
  // IMPORTANT: clear progress FIRST on any user change to prevent
  // cross-account data leakage when switching accounts on same device.
  useAppEffect(() => {
    setProgress({});
    setMyProgressItems({});
    setMyCheckin(null);
    setMyTreat(undefined);
    setMyDaily(undefined);
    if (!user) return;
    var unsub = window.subscribeMyProgress(user.uid, (firestoreItems, checkin, fixed, treat, daily) => {
      setMyFixed(fixed); // v465
      setMyTreat(treat || null); // v612
      setMyDaily(daily || null); // v776
      setMyCheckin(checkin || null); // v362
      // Convert Firestore format { itemId: {done, score?, time?} } → app format { itemId: timestamp }
      var appProgress = {};
      Object.entries(firestoreItems).forEach(([id, val]) => {
        if (val?.done) appProgress[id] = val.done;
      });
      setProgress(appProgress);
      setMyProgressItems(firestoreItems); // keep raw items for wrong-question count + mistakes panel
    });
    return unsub;
  }, [user?.uid]);

  // Always-fresh ref to weeks — prevents stale-closure bugs in CRUD handlers.
  var weeksRef = useAppRef(weeks);
  useAppEffect(() => {
    weeksRef.current = weeks;
  }, [weeks]);
  window.__siteGrade = grade || ''; // v751：出題視窗的留底按年級分開
  // v340: 週次「只在第一次載入時自動跳到本週」，之後保留使用者選的那一週（提前備課不會被彈回）
  var weekPickedRef = useAppRef(false);
  var wantWeekRef = useAppRef(null); // v839：換年級之後要停在第幾週（不含年級的週次代碼）
  // v355: 雲端課程資料回來過了沒。沒回來之前 weeks 是「本機快取或空白預設值」，
  //       這時候存檔會把雲端整份蓋掉（2026-08-13 暑假題庫 87 個單元就是這樣沒的）。
  var cloudReadyRef = useAppRef(false);
  var [cloudFor, setCloudFor] = useAppState('');
  var weekOrderRef = useAppRef(viewOrder);
  useAppEffect(() => {
    weekOrderRef.current = viewOrder;
  }, [viewOrder]);
  // v341: 去補做「之前沒完成的作業」時，記住原本在哪一週——補完返回就回到原來那一週，
  // 不會被丟在舊的週次（Alan：人在 week7 補 week5 的作業，不該被留在 week5）
  var returnWeekRef = useAppRef(null);

  // ── Firestore real-time subscription (grade-aware) ────
  // Switches between G2 and G3 Firestore collections based on active grade.
  // Also points window.saveWeeks / saveWeekOrder at the right collection.
  /* v754：分頁放著很久（切走、電腦睡眠、iPad 背景）再回來——連線可能已經悄悄斷掉，畫面停在舊資料。
     → 重新連線、重讀一次；讀到之前不讓存檔（cloudReadyRef），免得拿舊畫面蓋掉新內容。 */
  var [wakeSeq, setWakeSeq] = useAppState(0);
  var wakeDoneRef = useAppRef(0);
  var pickSigRef = useAppRef('');
  useAppEffect(() => {
    var hiddenAt = 0,
      beat = Date.now();
    var resync = () => {
      hiddenAt = 0;
      beat = Date.now();
      setWakeSeq(n => n + 1);
      setCloudRetry(0);
    };
    var vis = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt && Date.now() - hiddenAt >= CLOUD_RESYNC_AFTER) resync();
    };
    var tick = () => {
      // 電腦睡眠不一定有 visibilitychange：看心跳斷了多久
      var gap = Date.now() - beat;
      beat = Date.now();
      if (!document.hidden && gap >= CLOUD_RESYNC_AFTER) resync();
    };
    var back = e => {
      if (e.persisted) resync();
    };
    var iv = setInterval(tick, 20000);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pageshow', back);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('pageshow', back);
    };
  }, []);
  useAppEffect(() => {
    if (!grade) return; // wait until grade is chosen
    var woke = wakeDoneRef.current !== wakeSeq;
    wakeDoneRef.current = wakeSeq;
    var sig = grade + '|' + (user && user.uid || '');
    if (pickSigRef.current !== sig) {
      // 背景重讀不算：老師正在看哪一週就留在哪一週
      pickSigRef.current = sig;
      weekPickedRef.current = false; // v340: 換年級/換教室 → 重新自動跳到本週
    }
    window.saveWeeks = _gradeOf(grade, {
      g1: window.saveWeeksG1,
      g2: window.saveWeeksG2,
      g4: window.saveWeeksG4,
      g5: window.saveWeeksG5,
      g6: window.saveWeeksG6,
      g3: _saveWeeksG3,
      summer: t => window.summerApi(t).saveWeeks,
      grammar: () => window.saveWeeksGR
    });
    window.saveWeekOrder = _gradeOf(grade, {
      g1: window.saveWeekOrderG1,
      g2: window.saveWeekOrderG2,
      g4: window.saveWeekOrderG4,
      g5: window.saveWeekOrderG5,
      g6: window.saveWeekOrderG6,
      g3: _saveWeekOrderG3,
      summer: t => window.summerApi(t).saveWeekOrder,
      grammar: () => window.saveWeekOrderGR
    });
    var subscribeFn = _gradeOf(grade, {
      g1: window.subscribeToClassDataG1,
      g2: window.subscribeToClassDataG2,
      g4: window.subscribeToClassDataG4,
      g5: window.subscribeToClassDataG5,
      g6: window.subscribeToClassDataG6,
      g3: _subscribeG3,
      summer: t => window.summerApi(t).subscribe,
      grammar: () => window.subscribeToClassDataGR
    });
    var storageKey = _gradeOf(grade, {
      ..._CLOUD_CACHE_KEYS,
      summer: t => window.summerApi(t).storageKey,
      grammar: window.GR_STORAGE_KEY
    });
    var orderKey = _gradeOf(grade, {
      ..._CLOUD_ORDER_KEYS,
      summer: t => window.summerApi(t).orderKey,
      grammar: window.GR_ORDER_KEY
    });
    cloudReadyRef.current = false; // v355: 換年級／換教室 → 重新等雲端
    /* v751：換過年級之後，之前失敗的那一份不能整份重送（這段時間雲端可能改過）——改成只補單元 */
    setSaveFail(f => f && f.grade !== grade && !f.stale ? {
      ...f,
      stale: true
    } : f);
    /* v550：換年級／重新訂閱時把等待狀態歸零（有沒有快取見 cloudNeeded）。
       ⚠ 重連（cloudRetry > 0）時不要把狀態重設回去，不然會一直重新開始計時。 */
    if (cloudRetry === 0) {
      setCloudSeen(false);
      setCloudSlow(false);
      setCloudWaitedOut(false);
    }
    /* 4 秒沒回來：畫面上講出來並重連一次（最多兩次）；5 秒：不再擋載入畫面（永不卡死）。
       ⚠ 重連＝取消舊的訂閱、重新訂一次——Safari 上卡住的那條連線不會自己活過來。 */
    var slowT = setTimeout(() => {
      if (!cloudReadyRef.current) {
        setCloudSlow(true);
        if (cloudRetry < 2) setCloudRetry(n => n + 1);
      }
    }, 4000 * (cloudRetry + 1));
    var waitT = setTimeout(() => setCloudWaitedOut(true), 5000);
    var unsub = null,
      dead = false;
    var start = () => {
      if (dead) return;
      unsub = subscribeFn((newWeeks, newOrder, isSeed) => {
        setAccessLocked(false);
        cloudReadyRef.current = true;
        setCloudSeen(true);
        setCloudSlow(false);
        setCloudFor(grade); // v751：weeks 是哪一個年級的（找回沒存到的單元要對得上）
        if (!isSeed) cloudMemRef.current[cloudMemKey(grade)] = {
          weeks: newWeeks,
          order: newOrder
        }; // v755
        /* v754：內容一樣就沿用原本那一份——背景重讀不會讓做到一半的題目重來 */
        var keepSame = next => cur => JSON.stringify(cur) === JSON.stringify(next) ? cur : next;
        setWeeks(keepSame(newWeeks));
        setWeekOrder(keepSame(newOrder));
        // v340: 只在「這個年級第一次載入」時自動跳到本週。
        // 舊版每次資料更新（連自己存檔都算）都重設 → 提前備課 week7 一存檔就被彈回 week6（Alan 回報）。
        // 之後的更新一律保留使用者當下看的那一週；只在該週消失時才退回最後一週。
        if (!weekPickedRef.current) {
          weekPickedRef.current = true;
          var seen0 = visibleWeekOrder(isTeacherRef.current, newOrder, newWeeks);
          var same = wantWeekRef.current ? seen0.findIndex(id => String(id).replace(/^g\d-/, '') === wantWeekRef.current) : -1; // v839：老師換年級留在同一週
          wantWeekRef.current = null;
          setWeekIdx(same >= 0 ? same : bestWeekIdx(seen0, newWeeks));
        } else {
          /* v754：weekIdx 是「畫面上那份順序」（學生看不到空的／封存的週）的位置，要拿同一種順序找 */
          var seen = visibleWeekOrder(isTeacherRef.current, newOrder, newWeeks);
          setWeekIdx(i => {
            var curId = weekOrderRef.current[i];
            var keep = curId ? seen.indexOf(curId) : -1; // 用「週次 id」定位，順序變動也不會亂跳
            return keep >= 0 ? keep : Math.min(i, Math.max(0, seen.length - 1));
          });
        }
        /* 🔴 v669：種子（G4 Week 1~8 空白週）只是「雲端沒東西時畫面上先頂著用」的，不是雲端資料。
           iPad 在離線／連線卡住時 Firestore 會回「文件不存在（從快取）」→ 走到種子 → 這裡把它寫進本機快取
           → 之後每次開網站都先看到 8 個空白種子週，直到雲端回來（回不來就一直在）。種子不寫快取。 */
        if (!isSeed) try {
          cloudCacheStore(storageKey, orderKey, newWeeks, newOrder); // v754：存不下絕不留舊的
          // v359: 每個年級也留一份「有題目」的備份。萬一雲端again被寫空，
          //       這份不會被空資料覆蓋，還救得回來（暑假題庫就是靠這招救回 51 個單元）。
          var n = window.countWeekItems ? window.countWeekItems(newWeeks) : 0;
          if (n > 0) cloudBackup(storageKey, JSON.stringify({
            at: Date.now(),
            n,
            weeks: newWeeks
          }));
        } catch (e) {}
      }, err => {
        // permission-denied → 名單外或未登入（rules 部署後才會發生）
        if (err?.code === 'permission-denied' && !window.isAdminUser(window._currentUser)) {
          setAccessLocked(true);
        }
      });
    };
    if (woke && window.cloudReconnect) window.cloudReconnect().then(start, start);else start();
    return () => {
      clearTimeout(slowT);
      clearTimeout(waitT);
      try {
        unsub && unsub();
      } catch (e) {}
      dead = true;
    };
  }, [grade, user?.uid, cloudRetry, wakeSeq]);

  // ── 暑假 meta（每人一份派發清單；v209 題庫＋個人清單制）────
  var [summerMeta, setSummerMeta] = useAppState({
    students: {}
  });
  var summerMetaRef = useAppRef(summerMeta);
  useAppEffect(() => {
    summerMetaRef.current = summerMeta;
  }, [summerMeta]);
  var summerNeeded = !!user && (window.isAdminUser(user) || summerOnlyDoor); // v598：誰需要暑假清單（見下方 effect）
  useAppEffect(() => {
    /* v399：沒登入就不要去讀 class/summer_meta。
       這份文件（暑假派發清單）含 11 位學生的真名與學校信箱，安全規則發布後
       已經改成「要登入才能讀」——未登入還去訂閱只會固定拿到 permission-denied，
       白打一次 Firestore、還在每個訪客的 console 留一行紅字。
       ⚠ 一定要順手 setSummerMetaReady(true)：載入畫面的揭曉條件等的就是它，
         不設的話訪客要等 3 秒的防呆逾時才看得到首頁。 */
    if (!user || !window.subscribeSummerMeta) {
      setSummerMetaReady(true);
      return;
    }
    /* ⚡ v598：**學期中的學生用不到暑假清單，就不要等它、也不要讀它。**
       以前每個登入的學生，載入畫面都要等這份 62KB 的文件回來才放行
       （有本機快取的學生，這是唯一還在等的雲端資料——也就是每天開網站都要多等的那一段）。
       但暑假清單只在兩種情況有用：① 老師（要發派／看暑假題庫）② 開學前的暑假門口頁（summerOnlyDoor）。
       開學日（TERM_START）之後，學生的暑假入口本來就收起來了（見下面 summer=null），
       還停在暑假 track 的人也會被 boundGrade 那個 effect 拉回自己的年級。
       ⚠ 日期一到自動生效：summerOnlyDoor 是 render 時算的（nowTick），明年暑假把 TERM_START 改了，
         這裡會跟著恢復讀取——不用另外記得改。 */
    if (!summerNeeded) {
      setSummerMetaReady(true);
      return;
    }
    // v322: 資料回來（或出錯）都標記 ready，載入畫面才知道可以揭曉了
    return window.subscribeSummerMeta(m => {
      setSummerMeta(m);
      setSummerMetaReady(true);
    }, () => setSummerMetaReady(true));
  }, [user?.uid, summerNeeded]); // user 從 null→有值時會重跑，登入後才真的去訂閱
  // v322: 防呆——暑假清單 3 秒內沒回來也先揭曉（退回一般門口頁），永不卡在載入畫面
  useAppEffect(() => {
    if (summerMetaReady) return;
    var t = setTimeout(() => setSummerMetaReady(true), 3000);
    return () => clearTimeout(t);
  }, [summerMetaReady]);
  var isSummer = !!(window.isSummerTrack && window.isSummerTrack(grade));
  /* v756: 老師這次看到的週次交給「以前用過的圖片」（剛加的圖馬上找得到） */
  useAppEffect(() => {
    if (isTeacher && cloudSeen && window.wordImages) window.wordImages.note(grade, weeks);
  }, [isTeacher, cloudSeen, grade, weeks]);
  var isSummerLib = grade === (window.SUMMER_LIB || 'sl');

  // v362: 每天第一次進到課程頁 → 自動打開簽到（領完或關掉，當天就不再跳）
  useAppEffect(() => {
    if (!user || viewLanding || !entered) return;
    if (window.isAdminUser && window.isAdminUser(user)) return; // 老師不用簽到
    if (!window.computeCheckin) return;
    if (dailyLock) return; // v777：鎖住時不跳簽到，大廳有「開始今天的練習」
    var info = window.computeCheckin(myCheckin);
    if (info.signedToday) return;
    var key = 'alan-checkin-popped:' + user.uid;
    var today = window.checkinToday();
    try {
      if (localStorage.getItem(key) === today) return;
    } catch (e) {}
    // 真的跳出來的當下才記「今天跳過了」——中途離開頁面的話下次進來還會跳
    var t = setTimeout(() => {
      try {
        localStorage.setItem(key, today);
      } catch (e) {}
      setCheckinOpen(true);
    }, 900); // 讓頁面先畫出來再跳
    return () => clearTimeout(t);
  }, [user?.uid, viewLanding, entered, myCheckin, dailyLock]);

  // v355: 所有課程內容的存檔都走這裡——雲端還沒回來就不准寫，寫失敗要讓老師看得到。
  //       （以前是直接呼叫 window.saveWeeks，失敗只會靜靜地變成 unhandled rejection。）
  /* v447（Alan：「分段不見了」）：存檔失敗以前只跳一次 alert，畫面上的東西還在
     ——他以為存好了，重新整理才發現沒有。現在改成「失敗就一直掛在畫面上，可以再試一次」。
     v751：失敗的單元一筆一筆留在 outbox，提示不會被別的成功存檔收掉。 */
  var [saveFail, setSaveFail] = useAppState(null); // { grade, msg, at, weeks, ids, stale }
  var markSaveFail = (g, w, e, ids, edits) => {
    var msg = e && e.message || String(e || '存檔失敗');
    setSaveFail(f => saveFailAfterBad(f, g, w, msg, ids, Date.now(), edits));
  };
  /* 🔴 v486（Alan 截到聯絡簿整排都是 qs1791348746400sp 這種亂碼）：
     那些是「幽靈作業」——單元早就刪了，week.homework 裡那一筆 id 還留著。
     2026-10-08 查線上資料：六個年級共 73 筆，G4 Week 6 的 41 筆裡有 35 筆是。
      v460 已經在「刪單元」那條路清過一次，v474／v477 新增的批次刪除也都有清，
     但昨天（10/07）還是又長出 7 整批——代表**還有一條我找不到的路**會把單元弄不見。
     與其一條一條去堵，不如把判斷收到唯一的出口：
     **「作業指向一個不存在的單元」本身就永遠是錯的**，所以每次存檔前掃一次。
     這樣不管是誰弄掉的，下一次存檔就自己好了。
      ⚠ 只掃「還有單元的週次」。週次整個是空的有兩種可能——真的清空了，
       或是資料還沒載完；後者把作業清掉就回不來了，寧可不動。 */
  var pruneGhostHomework = w => {
    var n = 0;
    Object.values(w || {}).forEach(wk => {
      var hw = wk && wk.homework;
      if (!hw || !Object.keys(hw).length) return;
      var ids = new Set();
      Object.values(wk && wk.items || {}).forEach(arr => {
        (arr || []).forEach(it => {
          if (it && it.id) ids.add(it.id);
        });
      });
      if (!ids.size) return; // 空週次不動（可能只是還沒載完）
      Object.keys(hw).forEach(id => {
        if (!ids.has(id)) {
          delete hw[id];
          n++;
        }
      });
    });
    return n;
  };

  /* ══ 🏫 v493 學校進度表 ══════════════════════════════════════════════
     每個年級一份（class/pacing_g4）。訂閱而不是讀一次——Alan 可能在別台電腦重匯入。
     ⚠ 沒匯入的年級 pacing 就是 null，畫面上完全不顯示（不要留一條空的）。 */
  var [pacing, setPacing] = useAppState(null);
  var [examSide, setExamSide] = useAppState(null); // v513：考前複習包（'it' / 'lt'）
  var [examScanOpen, setExamScanOpen] = useAppState(false); // v516：拍考卷
  var [examDraft, setExamDraft] = useAppState(null); // v561：跟 AI 出大考考卷（{ brief } 或 null）
  var [askOpen, setAskOpen] = useAppState(false); // v517：💬 用講的就好
  /* v683（Alan：「我要把小助手變成像 Jarvis 一樣」）：今日簡報——開機講一次今天有哪些事。
     briefMuted＝靜音（在外面不想被它講話）：只存在這一台裝置上；靜音時不會自己彈出、也不會自己去讀全班資料，
     只有紅點（兌換申請）還在，因為那是安靜的。 */
  var [briefing, setBriefing] = useAppState(null); // { lines, total, at } | null
  var [briefBusy, setBriefBusy] = useAppState(false);
  var [briefBubble, setBriefBubble] = useAppState(false);
  var [briefMuted, setBriefMuted] = useAppState(() => {
    try {
      return localStorage.getItem('alan-ask-mute') === '1';
    } catch (e) {
      return false;
    }
  });
  var [redeemReqs, setRedeemReqs] = useAppState([]); // v681：學生按「兌換」送來、還沒處理的申請（只有老師會訂閱）
  var [askRoster, setAskRoster] = useAppState([]); // 認名字用（「幫 Eric 寫紀錄」）
  var [askTopic, setAskTopic] = useAppState(''); // 💬 帶進 Word Study 的主題
  var [askText, setAskText] = useAppState(null); // 💬 帶進文法／閱讀的文字
  var [paceOpen, setPaceOpen] = useAppState(false);
  useAppEffect(() => {
    setPacing(null);
    if (!window.subscribePacing || !grade) return;
    return window.subscribePacing(grade, setPacing);
  }, [grade]);

  /* 🔴 v637（Alan：「animal mimic 的分段閱讀怎麼不見了」——8 張照片上傳了、單元卻沒進雲端）：
     全面檢查存檔路徑，補了四個洞：
     ① saveWeeksSafe 說「還沒連上雲端」時，呼叫端一律當成存好了（編輯器關掉、跳「已存檔」）→ 現在回傳 false，呼叫端要停下來。
     ② 草稿在「按存檔」那一刻就清掉，不等雲端回應 → 現在等雲端真的寫成功（onOk）才清。
     ③ 'alan-unsaved-weeks' 寫了從來沒人讀 → 下面那個 effect 開機時比對，把沒存到的單元補回來（只加不刪）。
     ④ 存檔還在送、或編輯器開著時關分頁／重新整理，沒有任何提醒 → beforeunload 攔一下。 */
  var savePendingRef = useAppRef(0);
  var savingIdsRef = useAppRef(new Set()); // v751：每一筆「送出了、雲端還沒回」的單元 id 清單
  var [pendingN, setPendingN] = useAppState(0); // v751：畫面上要講「存進雲端中／還沒回應」
  var [syncSlow, setSyncSlow] = useAppState(false);
  var [savedAt, setSavedAt] = useAppState(0);
  var [keepFailed, setKeepFailed] = useAppState(false);
  var saveWeeksSafe = (w, onOk) => {
    var g = grade,
      prev = weeksRef.current;
    if (!cloudReadyRef.current) {
      alert('資料還在從雲端載入中，先等兩秒再存一次。\n（這是為了避免把雲端已經有的內容蓋掉）' + (onOk ? '' : '\n剛剛的內容已先備份在這台裝置，重新整理後可以「補回」。'));
      /* v638：沒有 onOk 的呼叫端（AI 一鍵生成、匯入、批次整理…）不會處理 false，
         內容已經先顯示在畫面上卻沒進雲端 → 先把新單元留底在這台裝置，重新整理後會跳「補回」黃條（只加不刪）。 */
      if (!onOk) {
        var kept = obxTrack(obxLoad(), g, prev, w, Date.now());
        var a = obxStore(kept.list),
          b = oeStore(oeTrack(oeLoad(), g, prev, w, Date.now(), new Set(kept.ids)));
        setKeepFailed(!a || !b);
      }
      return false;
    }
    pruneGhostHomework(w); // v486：存進去的永遠不帶幽靈作業
    var tracked = obxTrack(obxLoad(), g, prev, w, Date.now());
    /* v806：改過的舊單元也記；這次送出去的就是這些版本 */
    var oeList = oeTrack(oeLoad(), g, prev, w, Date.now(), new Set(tracked.ids));
    var kept1 = obxStore(tracked.list),
      kept2 = oeStore(oeList);
    setKeepFailed(!kept1 || !kept2);
    var sentUnits = oeUnits(w);
    var editIds = oeList.filter(e => e.grade === g && sentUnits.has(oeKey(e)) && oeState(e, sentUnits.get(oeKey(e))).kind === 'done').map(oeId);
    /* 失敗提示還掛著時又做了別的事 → 那一份舊的不能再整份重送 */
    setSaveFail(f => f && f.grade === g && f.weeks !== w ? {
      ...f,
      stale: true
    } : f);
    var job = {
      grade: g,
      ids: tracked.ids,
      edits: editIds
    };
    savingIdsRef.current.add(job);
    savePendingRef.current++;
    setPendingN(savePendingRef.current);
    var settle = () => {
      savingIdsRef.current.delete(job);
      savePendingRef.current = Math.max(0, savePendingRef.current - 1);
      setPendingN(savePendingRef.current);
    };
    var ok = () => {
      settle();
      /* 只劃掉「這次真的寫進雲端」的那幾筆；v805：之前失敗、這次重做進去的也算數（內容一樣的劃掉，重做的先留著、下次打開說明一次） */
      var rest = obxConfirm(obxLoad(), g, w);
      var k = obxClassify(rest.filter(e => e.grade === g), w);
      var same = new Set(k.same.map(e => e.item.id));
      obxStore(rest.filter(e => !(e.grade === g && same.has(e.item.id))));
      var settled = new Set(k.same.concat(k.remade).map(e => e.item.id));
      /* v806：雲端已經是這一版的修改劃掉；「後來又改過」的留著，下次打開問一次 */
      var ek = oeClassify(oeLoad().filter(e => e.grade === g), w);
      var eDone = new Set(ek.done.map(oeId));
      if (eDone.size) oeStore(oeLoad().filter(e => !eDone.has(oeId(e))));
      var editsLeft = new Set(ek.lost.map(oeId));
      setSaveFail(f => saveFailAfterOk(f, g, w, settled, editsLeft));
      /* 「上次有內容沒存進雲端」還開著時把它重做好了 → 當場更新，不用等重新整理 */
      setRecoverInfo(x => {
        if (!x || x.grade !== g) return x;
        var inCloud = obxUnits(w);
        var c = obxClassify(x.missing.filter(e => !inCloud.has(e.item.id)), w);
        var ec = oeClassify(x.edits.concat(x.clash), w);
        if (c.lost.length === x.missing.length && ec.lost.length === x.edits.length && ec.clash.length === x.clash.length) return x;
        return recoverLeft({
          ...x,
          missing: c.lost,
          remade: x.remade.concat(c.remade),
          edits: ec.lost,
          clash: ec.clash
        });
      });
      setSavedAt(Date.now());
      if (onOk) {
        try {
          onOk();
        } catch (x) {}
      }
    };
    var bad = e => {
      settle();
      markSaveFail(g, w, e, tracked.ids, editIds);
    };
    try {
      var p = window.saveWeeks(w);
      if (p && p.then) p.then(ok, bad);else ok();
    } catch (e) {
      bad(e);
    }
    return true;
  };

  /* v751：雲端 6 秒沒回應（或根本沒網路）→ 畫面上掛著，直到回來為止。 */
  var saving = pendingN > 0;
  useAppEffect(() => {
    if (!saving) {
      setSyncSlow(false);
      return;
    }
    var off = () => setSyncSlow(true);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) off();
    var t = setTimeout(off, 6000);
    window.addEventListener('offline', off);
    return () => {
      clearTimeout(t);
      window.removeEventListener('offline', off);
    };
  }, [saving]);
  useAppEffect(() => {
    if (!savedAt) return;
    var t = setTimeout(() => setSavedAt(0), 3500);
    return () => clearTimeout(t);
  }, [savedAt]);

  /* v751：把留底的單元補回目前的內容（只加不刪）。回傳 { added, gone, made } 或 null（雲端還沒好）。
     v752：連那一週都沒存進雲端時，用留底的週次資料把那一週一起補回來。 */
  var restoreUnits = entries => {
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var have = obxUnits(w);
    var made = [];
    var added = 0,
      gone = 0,
      fixed = 0;
    entries.forEach(entry => {
      var {
        weekId: wid,
        cat,
        item,
        hw,
        week
      } = entry;
      if (entry.edit) {
        if (oeApply(w, entry)) fixed++;else gone++;
        return;
      } // v806：舊單元的修改
      if (have.has(item.id)) return;
      if (!w[wid]) {
        if (!week) {
          gone++;
          return;
        }
        w[wid] = {
          ...week,
          id: wid,
          items: {},
          homework: {}
        };
        made.push(wid);
      }
      w[wid].items = w[wid].items || {};
      w[wid].items[cat] = (w[wid].items[cat] || []).concat([item]);
      if (hw) {
        w[wid].homework = w[wid].homework || {};
        w[wid].homework[item.id] = hw;
      }
      added++;
    });
    if (added || fixed) {
      if (!saveWeeksSafe(w)) return null;
      setWeeks(w);
      if (made.length) {
        var order = weekOrder.slice(); // 插回照編號的位置，原本的順序不動
        made.sort().forEach(id => {
          if (order.indexOf(id) >= 0) return;
          var at = order.findIndex(x => x > id);
          order.splice(at < 0 ? order.length : at, 0, id);
        });
        setWeekOrder(order);
        window.saveWeekOrder(order);
      }
    }
    return {
      added,
      fixed,
      gone,
      made: made.length
    };
  };

  /* v637 ④：存檔還在送、存檔失敗還沒處理、編輯器開著、或出題視窗裡有還沒建立的內容——
     這時候關分頁／重新整理，瀏覽器先問一聲。 */
  var editorOpenRef = useAppRef(false);
  useAppEffect(() => {
    editorOpenRef.current = editorOpen;
  }, [editorOpen]);
  var saveFailRef = useAppRef(null);
  useAppEffect(() => {
    saveFailRef.current = saveFail;
  }, [saveFail]);
  useAppEffect(() => {
    var h = e => {
      if (!isTeacherRef.current) return;
      if (savePendingRef.current > 0 || saveFailRef.current || editorOpenRef.current || window.genUnsaved && window.genUnsaved()) {
        e.preventDefault();
        e.returnValue = '還有內容沒存進雲端，確定要離開嗎？';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, []);

  /* v637 ③：開機時（雲端資料回來後）找「上次沒存進雲端的東西」：
       a. outbox 裡雲端現在沒有的單元（v751：一個單元一筆，雲端確認有了才劃掉）；
       b. 編輯器草稿裡，雲端現在沒有的單元；
       c. 出題視窗裡出好、還沒按建立的內容。
     只列出來、讓老師按了才補——補的時候「只加不刪」，不會蓋掉雲端現在的內容。
     ⚠ v751：一定要等「這個年級」的雲端資料（cloudFor）——換年級的那一瞬間 weeks 還是上一個年級的。 */
  var [recoverInfo, setRecoverInfo] = useAppState(null); // { grade, missing:[outbox 筆], remade:[outbox 筆], edits:[修改沒存到], clash:[修改沒存到、雲端後來又改過], drafts:[{weekId,form,t}], gen:[] }
  var recoverCheckedRef = useAppRef('');
  useAppEffect(() => {
    if (!cloudSeen || !grade || !isTeacher || cloudFor !== grade) return;
    if (recoverCheckedRef.current === grade) return;
    recoverCheckedRef.current = grade;
    var cloud = obxUnits(weeks);
    var list = obxLoad();
    /* v750 以前的整份備份 → 拆成一個單元一筆搬過來 */
    try {
      var raw = JSON.parse(localStorage.getItem('alan-unsaved-weeks') || 'null');
      if (raw && raw.grade === grade) {
        if (raw.weeks && Date.now() - (raw.t || 0) < 14 * 86400000) {
          obxUnits(raw.weeks).forEach((u, id) => {
            if (!cloud.has(id) && !list.some(e => e.grade === grade && e.item.id === id)) list.push({
              grade,
              t: raw.t,
              ...u
            });
          });
        }
        if (obxStore(list)) localStorage.removeItem('alan-unsaved-weeks');
      }
    } catch (e) {}
    var busy = new Set();
    savingIdsRef.current.forEach(j => {
      if (j.grade === grade) j.ids.forEach(id => busy.add(id));
    });
    list = list.filter(e => !(e.grade === grade && cloud.has(e.item.id) && !busy.has(e.item.id)));
    /* v805：看內容，不是只看編號——見 obxClassify */
    var kinds = obxClassify(list.filter(e => e.grade === grade && !cloud.has(e.item.id) && !busy.has(e.item.id)), weeks);
    var sameIds = new Set(kinds.same.map(e => e.item.id));
    list = list.filter(e => !(e.grade === grade && sameIds.has(e.item.id)));
    obxStore(list);
    var missing = kinds.lost,
      remade = kinds.remade;
    /* v806：舊單元的修改 */
    var sending = new Set();
    savingIdsRef.current.forEach(j => {
      if (j.grade === grade) (j.edits || []).forEach(id => sending.add(id));
    });
    var ek = oeClassify(oeLoad().filter(e => e.grade === grade && !sending.has(oeId(e))), weeks);
    if (ek.done.length) {
      var d = new Set(ek.done.map(oeId));
      oeStore(oeLoad().filter(e => !d.has(oeId(e))));
    }
    var drafts = (window.edDraftAll ? window.edDraftAll() : []).filter(d => weeks[d.weekId] && !cloud.has(d.form.id)).filter(d => !missing.some(m => m.item.id === d.form.id));
    var gen = genKeptFor(grade);
    setRecoverInfo(recoverLeft({
      grade,
      missing,
      remade,
      edits: ek.lost,
      clash: ek.clash,
      drafts,
      gen
    }));
  }, [cloudSeen, cloudFor, grade, isTeacher]);
  var restoreMissing = () => {
    var all = recoverInfo ? recoverInfo.missing.concat(recoverInfo.edits) : [];
    if (!all.length) return;
    var r = restoreUnits(all);
    if (!r) return;
    setRecoverInfo(x => recoverLeft(x && {
      ...x,
      missing: [],
      edits: []
    }));
    showToast(`補回${r.added ? ` ${r.added} 個沒存到的單元` : ''}${r.added && r.fixed ? '、' : ''}${r.fixed ? ` ${r.fixed} 個單元的修改` : ''}${r.made ? `（連同 ${r.made} 個週次）` : ''}${r.gone ? `；另外 ${r.gone} 個原本那一週已經不在了，沒有補` : ''}`);
  };
  /* v806：沒存到的修改 vs 雲端後來又改過的版本——老師決定用哪一個 */
  var dropEdits = list => {
    var ids = new Set(list.map(oeId));
    oeStore(oeLoad().filter(e => !ids.has(oeId(e))));
  };
  var clashKeep = () => {
    dropEdits(recoverInfo.clash);
    setRecoverInfo(x => recoverLeft(x && {
      ...x,
      clash: []
    }));
  };
  var clashUse = () => {
    var list = recoverInfo.clash;
    if (!window.confirm(`確定要把這 ${list.length} 個單元換成「沒存到的那一版」嗎？\n雲端現在的內容會被蓋掉。`)) return;
    var r = restoreUnits(list);
    if (!r) return;
    setRecoverInfo(x => recoverLeft(x && {
      ...x,
      clash: []
    }));
    showToast(`換回 ${r.fixed} 個單元的修改${r.gone ? `；另外 ${r.gone} 個原本那一週已經不在了` : ''}`);
  };
  /* v805：「後來重做過」的那幾個——知道了就劃掉，不再出現 */
  var dropRemade = () => {
    var ids = new Set((recoverInfo && recoverInfo.remade || []).map(m => m.item.id));
    obxStore(obxLoad().filter(e => !(e.grade === recoverInfo.grade && ids.has(e.item.id))));
    setRecoverInfo(x => recoverLeft(x && {
      ...x,
      remade: []
    }));
  };
  var dropMissing = () => {
    var n = recoverInfo ? recoverInfo.missing.length + recoverInfo.edits.length : 0;
    if (!n) return;
    if (!window.confirm(`確定不要這 ${n} 個留底的單元嗎？刪掉就找不回來了。`)) return;
    var ids = new Set(recoverInfo.missing.map(m => m.item.id));
    obxStore(obxLoad().filter(e => !(e.grade === recoverInfo.grade && ids.has(e.item.id))));
    dropEdits(recoverInfo.edits);
    setRecoverInfo(x => recoverLeft(x && {
      ...x,
      missing: [],
      edits: []
    }));
  };
  var mySummerPlan = user && user.email && (summerMeta.students || {})[user.email.toLowerCase()] || null;
  var hasSummerPlan = !!(mySummerPlan && Object.values(mySummerPlan.weeks || {}).some(a => a && a.length));
  // 名單姓名格式是「王騰樂Tayler Wang」→ 抽英文名（Tayler）進標題
  var _englishName = n => {
    var m = String(n || '').match(/[A-Za-z][A-Za-z .'-]*/);
    return m ? m[0].trim().split(/\s+/)[0] : String(n || '');
  };
  var summerWho = _englishName(mySummerPlan && mySummerPlan.name) || (user && user.displayName ? user.displayName.split(' ')[0] : '') || '我';

  // v257: 門口頁進度環——本週（或整個暑假）派給我的任務完成了幾項
  var doorSummerProg = useAppMemo(() => {
    if (!mySummerPlan) return null;
    var local = {};
    try {
      local = window.loadQMProg ? window.loadQMProg() : {};
    } catch (e) {}
    var sfxNow = window.summerCurrentSuffix ? window.summerCurrentSuffix() : null;
    var wkDone = 0,
      wkTotal = 0,
      allDone = 0,
      allTotal = 0;
    Object.entries(mySummerPlan.weeks || {}).forEach(([sfx, ids]) => {
      (ids || []).forEach(id => {
        var wid = window.summerLibWeekId ? window.summerLibWeekId(sfx) : `sl-2026-${sfx}`;
        var key = `${wid}_${id}`;
        var d = !!(myProgressItems[key] && myProgressItems[key].done || local[key] && local[key].done);
        allTotal++;
        if (d) allDone++;
        if (sfx === sfxNow) {
          wkTotal++;
          if (d) wkDone++;
        }
      });
    });
    return {
      wkDone,
      wkTotal,
      allDone,
      allTotal
    };
  }, [mySummerPlan, myProgressItems, qmProgressVersion, user?.uid]);

  // Progress — keep in localStorage as offline cache.
  // When logged in, Firestore is the source of truth (see subscribeMyProgress above).
  useAppEffect(() => {
    window.saveProgress(progress);
  }, [progress]);

  // Clamp weekIdx if the order shrinks (also handles empty weekOrder gracefully)
  useAppEffect(() => {
    if (viewOrder.length === 0 || weekIdx >= viewOrder.length) {
      setWeekIdx(Math.max(0, viewOrder.length - 1));
    }
  }, [viewOrder, weekIdx]);
  var weekId = viewOrder[weekIdx] || viewOrder[0] || "";
  /* 這一週的進度 ＋ 下一次 Formative（Alan：Summative 不用看）。
     ⚠ v801：一定要放在 weekId 宣告之後——以前放在前面，編譯成 var 後 weekId 是 undefined，paceWeek 永遠是 null（頂列進度、卡片都不出現）。 */
  var paceWeek = useAppMemo(() => window.pacingForWeek ? window.pacingForWeek(pacing, weekId) : null, [pacing, weekId]);
  var paceNextF = useAppMemo(() => pacing && window.pacingNextFormative ? window.pacingNextFormative(pacing, weekId) : null, [pacing, weekId]);
  /* v377: 可見週次清單變動時（例：老師身分確認後從「只看有內容的」變成「全部」、
     或某一週剛被放進內容），用「週次 id」把位置定回去，不要莫名跳到別週。 */
  /* v629（Alan：「iPad 每次登入都跑到 G4 week8，要重刷新才回到這學期的週」）：
     登入時老師身分是後來才確認的——viewOrder 從「只有內容的週」變成「全部週」，weekIdx 不變就指到別週。
     舊寫法在同一輪 effect 裡先把 lastWeekIdRef 更新成「已經指錯的那一週」，再用它去校正＝校正不到。
     → 改成記住「上一份順序＋上一個位置」，順序變了而位置沒動，就用**舊順序裡的那一週**定位。 */
  var prevOrderRef = useAppRef(viewOrder);
  var prevIdxRef = useAppRef(weekIdx);
  useAppEffect(() => {
    var prevOrder = prevOrderRef.current,
      prevIdx = prevIdxRef.current;
    prevOrderRef.current = viewOrder;
    prevIdxRef.current = weekIdx;
    if (prevOrder === viewOrder || viewOrder.length === 0 || prevIdx !== weekIdx) return;
    var id = prevOrder[prevIdx];
    if (!id) return;
    var i = viewOrder.indexOf(id);
    if (i >= 0 && i !== weekIdx) setWeekIdx(i);
  }, [viewOrder, weekIdx]);
  var week = weeks[weekId] || {
    id: weekId,
    label: weekId || "—",
    dateRange: "—",
    theme: "—",
    themeZh: "",
    items: {
      vocab: [],
      grammar: [],
      word: [],
      reading: []
    }
  };

  // Active categories — switches between grade definitions on grade change
  var activeCategories = _gradeOf(grade, {
    g1: window.CATEGORIES_G1 || _CATS_G3,
    g2: window.CATEGORIES_G2 || _CATS_G3,
    g4: window.CATEGORIES_G4 || _CATS_G3,
    g5: window.CATEGORIES_G5 || _CATS_G3,
    g6: window.CATEGORIES_G6 || _CATS_G3,
    g3: _CATS_G3,
    summer: window.SUMMER_CATEGORIES || _CATS_G3,
    grammar: window.CATEGORIES_GR || _CATS_G3
  });
  var allItems = useAppMemo(() => {
    var cats = activeCategories;
    return cats.flatMap(c => (week.items[c.id] || []).map(it => ({
      ...it,
      _cat: c.id
    })));
  }, [week, grade]);
  var weekQuizItems = useAppMemo(() => {
    if (!window.getQuizItems) return [];
    var cats = activeCategories;
    return cats.flatMap(c => window.getQuizItems((week.items || {})[c.id] || []));
  }, [week, grade]);

  // v364: 整週「所有分類」的單元——閱讀理解要綁「單字」分類的單字卡，
  //        原本只看同一個分類，所以綁定選單在閱讀理解裡根本不會出現。
  var weekAllItems = useAppMemo(() => Object.values(week && week.items || {}).flat(), [week]);
  var qmProgress = useAppMemo(() => {
    // v257: 改讀「這個帳號自己的」本機紀錄（loadQMProg 內建帳號隔離）
    var local = {};
    try {
      local = window.loadQMProg ? window.loadQMProg() : {};
    } catch (e) {}
    // v255: 併入雲端成績（跨裝置一致），同一單元取「較好的一次」
    var pctOf = p => p && p.score != null && p.total ? p.score / p.total : p && p.done ? -1 : -2;
    Object.entries(myProgressItems || {}).forEach(([key, fp]) => {
      if (!fp) return;
      // v361: 沒達 80 分（done 是空的）但有分數的也要併進來——短答 3 顆星就是這種，集點要用；
      //       單字卡的 modes（學習/填空跑完沒）也要跟著過來，換裝置才不會漏算。
      if (!fp.done && fp.score == null && !fp.modes) return;
      var remote = {
        done: fp.done ? 1 : 0,
        score: fp.score != null ? fp.score : null,
        total: fp.score != null ? 100 : fp.total || 1,
        ts: fp.done || 0,
        first: fp.first || 0
      };
      var cur = local[key];
      var modes = {
        ...(cur && cur.modes || {}),
        ...(fp.modes || {})
      };
      var base = !cur || pctOf(remote) > pctOf(cur) ? remote : cur;
      /* v459（Alan：「有學生反應補交作業不會顯示已完成並且消掉」）：
         上面那一行是「同一單元取分數比較好的一次」——但它把 done 也一起換掉了。
         done（有沒有做完）跟分數高低是兩件事，不該互相覆蓋。
         實際會爆的情形：單字卡與上傳作業完成時 score 是 null（pctOf 只給 -1），
         所以本機任何一筆「考過但沒到 80 分」的舊紀錄都會贏過雲端那筆「已完成」
         → 換一台裝置打開，明明做完了卻沒有打勾、也不會從「還沒完成」清單消失。
         做完就是做完：兩邊只要有一邊完成，合併後就是完成。 */
      var doneVal = base.done || cur && cur.done || remote.done || 0;
      /* v409：型別與標題一定要帶過來。它們是「這一筆是什麼」的描述，跟挑哪一邊的分數無關，
         而本機那份（loadQMProg）從來只存 done/score/total/ts，根本沒有這兩個欄位。
         沒有 itemType，computeAutoStars 就認不出「以前教室賺的」那些紀錄
         ——暑假的星星就是這樣不見的。 */
      var meta = {};
      if (fp.itemType) meta.itemType = fp.itemType;
      if (fp.itemTitle) meta.itemTitle = fp.itemTitle;
      /* v551：第一次完成的時間——三方（挑中的、本機的、雲端的）取**最早**的那個有值的，
         合併絕不可以把它換成比較晚的（節慶星星加倍看它）。 */
      var firstAts = [base.first, cur && cur.first, remote.first, fp.done].map(Number).filter(t => t > 1e11);
      if (firstAts.length) meta.first = Math.min(...firstAts);
      local[key] = {
        ...base,
        done: doneVal,
        ...(Object.keys(modes).length ? {
          modes
        } : {}),
        ...meta
      };
    });
    return local;
  }, [qmProgressVersion, weekId, grade, myProgressItems, user?.uid]);

  /* v409：右上角那顆 ⭐ 本來只顯示 stars/{email}.balance ＝「老師手動給的」，
     完全沒有把 v361 的自動集點與 v362 的每日簽到算進去——所以 header 的數字一直
     比面板裡的小一大截（點開才會變多）。兩邊改用同一組函式算，不可能再對不起來。 */
  var autoStarTotal = useAppMemo(() => {
    if (!user) return 0;
    var a = window.computeAutoStars ? window.computeAutoStars(weeks, viewOrder, qmProgress) : {
      total: 0
    };
    var c = window.computeCheckin ? window.computeCheckin(myCheckin) : {
      total: 0
    };
    var f = window.computeFixedStars ? window.computeFixedStars(myFixed) : {
      total: 0
    }; // v465：訂正錯題
    var tr = window.computeTreatStars ? window.computeTreatStars(myTreat, user.uid) : {
      total: 0
    }; // v612：Trick or Treat
    return (a.total || 0) + (c.total || 0) + (f.total || 0) + (tr.total || 0);
  }, [user, weeks, viewOrder, qmProgress, myCheckin, myFixed, myTreat]);

  /* v431 ④：買裝扮花掉的星星要扣掉——由「買到哪幾件」反算，不是存一個數字（見 data.js mxSpent）。
     header、集點面板、裝扮室三個地方都用這一個數，不可能對不起來。 */
  var mxSpentStars = useAppMemo(() => window.mxSpent ? window.mxSpent(userProfile.mx) : 0, [userProfile.mx]);
  var starsTotal = Math.max(0, starBalance + autoStarTotal - mxSpentStars);

  /* 吉祥物（components-fx.jsx）是獨立的一層，拿不到 React 的狀態——
     用 window 當橋：牠只讀這三個，買／穿都回到這裡來寫 Firestore。 */
  useAppEffect(() => {
    window.__mxStars = starsTotal;
    window.__mxData = userProfile.mx || {};
    /* v477：吉祥物要講「跟現在的你有關」的話，就得知道現在的你是什麼狀況。
       ⚠ 只放「網站這一層才算得出來」的東西——連對幾題是吉祥物自己數的，不要重複。
       「剩幾個整組完成」在單元列表那一層才知道，由它自己寫進這同一包。 */
    try {
      var ci = window.computeCheckin ? window.computeCheckin(myCheckin) : null;
      var fx = myFixed && myFixed.days || {};
      var today = window.checkinToday ? window.checkinToday() : '';
      var dates = Object.keys(myCheckin && myCheckin.dates || {}).filter(k => k).sort();
      var last = dates.filter(d => d !== today).pop() || '';
      var dayNum = d => Math.floor(new Date(d + 'T00:00:00').getTime() / 86400000);
      window.__mxCtx = Object.assign({}, window.__mxCtx, {
        checkinDays: ci && ci.streak || 0,
        fixedToday: Number(fx[today] || 0),
        firstToday: !!(ci && !ci.signedToday),
        // 今天還沒簽到＝今天第一次見面
        daysAway: last && today ? Math.max(0, dayNum(today) - dayNum(last)) : 0
      });
    } catch (e) {}
    window.__mxPreviewLimited = !!isTeacher; // v615：老師帳號可以試穿限定造型
    window.__mxBuy = id => user && window.mxBuy ? window.mxBuy(user.uid, id, starsTotal, userProfile.mx) : Promise.resolve({
      ok: false,
      reason: 'no-user'
    });
    window.__mxWear = (kind, id) => user && window.mxSetWear ? window.mxSetWear(user.uid, kind, id, userProfile.mx) : Promise.resolve({
      ok: false,
      reason: 'no-user'
    });
    // v442：取名字／改名字（第一次免費，之後 50 顆星）
    window.__mxRename = name => user && window.mxRename ? window.mxRename(user.uid, name, starsTotal, userProfile.mx) : Promise.resolve({
      ok: false,
      reason: 'no-user'
    });
  }, [user, starsTotal, userProfile.mx, myCheckin, myFixed]); // v477：簽到／訂正變了，吉祥物要知道

  // v311 (#21): 只計「真的完成」——qmProgress 記錄存在不代表完成（未達 80 分 done 會是 0）；一律看 .done
  var qmIsDone = id => {
    var p = qmProgress[`${weekId}_${id}`];
    return !!(p && p.done);
  };
  var totalItems = weekQuizItems.length || allItems.length;
  var totalDone = weekQuizItems.length ? weekQuizItems.filter(it => progress[it.id] || qmIsDone(it.id)).length : allItems.filter(it => progress[it.id]).length;
  var getCategoryProgress = cat => {
    var quizItems = window.getQuizItems ? window.getQuizItems((week.items || {})[cat.id] || []) : [];
    if (!quizItems.length) return {
      total: 0,
      done: 0
    };
    var done = quizItems.reduce((sum, it) => sum + (progress[it.id] || qmIsDone(it.id) ? 1 : 0), 0);
    return {
      total: quizItems.length,
      done
    };
  };

  // v618：期中考總複習地圖的進度（做過＝qmProgress 的 .done，或這一週舊版 progress 有記錄）
  var rpProg = useAppMemo(() => reviewPath && window.reviewProgress ? window.reviewProgress(reviewPath, weeks, (w, i, since) => {
    var p = qmProgress[`${w}_${i}`];
    if (p && p.done && Number(p.ts) >= since) return true;
    var lp = w === weekId ? progress[i] : null;
    return typeof lp === 'number' && lp >= since;
  }) : null, [reviewPath, weeks, qmProgress, progress, weekId]);
  var openReviewItem = (it, st) => {
    setRpRun(st ? {
      stepId: st.id
    } : null);
    setRpNote(null);
    rpPrevDone.current = {};
    var idx = viewOrder.indexOf(it.w);
    var cat = activeCategories.find(c => c.id === it.c);
    if (idx < 0 || !cat) {
      showToast('這一題老師還沒開放喔');
      return;
    }
    setRpOpen(false);
    if (idx !== weekIdx) {
      returnWeekRef.current = weekIdx;
      setWeekIdx(idx);
    }
    setCatView({
      ...cat,
      itemId: it.i
    });
    scrollPageToTop();
  };

  // v624：從地圖進來做題——做完一題就提示、倒數後自動回地圖
  var rpStep = rpRun && rpProg ? rpProg.steps.find(x => x.id === rpRun.stepId) : null;
  useAppEffect(() => {
    if (!rpStep || !catView) {
      rpPrevDone.current = {};
      return;
    }
    var prev = rpPrevDone.current,
      fresh = !Object.keys(prev).length;
    var hit = null;
    rpStep.items.forEach(it => {
      var k = it.w + '|' + it.c + '|' + it.i;
      if (!fresh && it.done && prev[k] === false) hit = it;
      prev[k] = !!it.done;
    });
    if (hit) setRpNote({
      key: hit.w + '|' + hit.c + '|' + hit.i,
      title: hit.title,
      stepName: rpStep.name,
      stepDone: rpStep.complete,
      allDone: rpProg.complete,
      secs: 6
    });
  }, [rpProg, rpStep && rpStep.id, !!catView]);
  useAppEffect(() => {
    if (!catView) {
      setRpRun(null);
      setRpNote(null);
    }
  }, [!!catView]);
  var backToReviewMap = key => {
    if (returnWeekRef.current != null) {
      setWeekIdx(returnWeekRef.current);
      returnWeekRef.current = null;
    }
    setRpNote(null);
    setRpRun(null);
    setCatView(null);
    setRpJust(key || null);
    setRpOpen(true);
    setMainKey(k => k + 1);
    scrollPageToTop();
  };
  useAppEffect(() => {
    if (!rpNote) return;
    if (rpNote.secs <= 0) {
      backToReviewMap(rpNote.key);
      return;
    }
    var t = setTimeout(() => setRpNote(n => n && Object.assign({}, n, {
      secs: n.secs - 1
    })), 1000);
    return () => clearTimeout(t);
  }, [rpNote]);

  // v313 (#3): 跨週收集學生標星的單字——大廳「複習」卡（catView 變動時重算，離開單元後回大廳就更新）
  var reviewWords = useAppMemo(() => window.collectStarredWords ? window.collectStarredWords(weeks) : [], [weeks, catView, qmProgressVersion, user?.uid]);

  // v268: 本週平均分——WeekHero 給家長掃一眼用
  var weekAvgScore = useAppMemo(() => {
    var sum = 0,
      n = 0;
    weekQuizItems.forEach(it => {
      var p = qmProgress[`${weekId}_${it.id}`];
      if (p && p.done && p.score != null && p.total) {
        sum += Math.min(100, Math.round(p.score / p.total * 100));
        n++;
      }
    });
    return n ? Math.round(sum / n) : null;
  }, [weekQuizItems, qmProgress, weekId]);

  // v266: 完成一題後的「下一個任務」——本週作業裡還沒完成的下一項（依到期日排）
  var getNextTask = excludeId => {
    var hw = week.homework || {};
    var byId = {};
    allItems.forEach(it => {
      byId[it.id] = it;
    });
    var candidates = Object.keys(hw).filter(id => id !== excludeId).map(id => ({
      id,
      it: byId[id],
      due: String(hw[id] && hw[id].dueDate || '9999')
    })).filter(c => c.it && !(progress[c.id] || qmIsDone(c.id)) && window.getQuizItems && window.getQuizItems([c.it]).length > 0).sort((a, b) => a.due.localeCompare(b.due) || (window.qmTypeRank ? window.qmTypeRank(a.it.type) : 9) - (window.qmTypeRank ? window.qmTypeRank(b.it.type) : 9));
    if (!candidates.length) return null;
    var cat = activeCategories.find(c => c.id === candidates[0].it._cat);
    return cat ? {
      cat,
      itemId: candidates[0].id
    } : null;
  };
  var getNextStudyCategory = () => {
    var withProgress = activeCategories.map(cat => ({
      cat,
      ...getCategoryProgress(cat)
    }));
    var next = withProgress.find(c => c.total > 0 && c.done < c.total);
    if (next) return next.cat;
    return withProgress.find(c => c.total > 0)?.cat || null;
  };
  var showToast = msg => {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  };
  /* v593：刪東西之後的「復原」提示——掛 10 秒（一般提示只有 1.8 秒，來不及按）。
     ⚠ 用 ref 記計時器：不然前一個提示的 1.8 秒計時器會把這個提早收掉。 */
  var undoTimerRef = useAppRef(0);
  var showUndoToast = (msg, onUndo) => {
    clearTimeout(undoTimerRef.current);
    setToast({
      msg,
      undo: onUndo
    });
    undoTimerRef.current = setTimeout(() => setToast(null), 10000);
  };
  var finishTutorial = () => {
    try {
      localStorage.setItem('alan-tutorial-done', '1');
    } catch (e) {}
    setTutorialSeen(true);
  };

  // First-time onboarding — 每個帳號各看一次（共用電腦的手足互不影響）；
  // 老師不自動跳（可從門口頁／footer 手動打開）。等真正進到教室再出現，
  // 並稍等大廳進場動畫落定，才不會兩個動畫打架。
  // 自動跳的是「實境導覽」（聚光燈圈真的元素，小朋友不用讀字）；
  // 文字版 WelcomeGuide 留給門口頁連結與導覽的 fallback。
  var welcomeKey = () => user && user.uid ? 'alan-welcome-v2:' + user.uid : 'alan-welcome-v2';
  useAppEffect(() => {
    if (!authReady || !grade || !entered || isTeacher) return;
    var seen = false;
    try {
      seen = localStorage.getItem(welcomeKey()) === '1';
    } catch (e) {}
    if (seen) return;
    var t = setTimeout(() => setTourOpen(true), 700);
    return () => clearTimeout(t);
  }, [authReady, grade, entered, isTeacher, user?.uid]);
  var dismissWelcome = () => {
    try {
      localStorage.setItem(welcomeKey(), '1');
    } catch (e) {}
    setWelcomeOpen(false);
  };
  var dismissTour = () => {
    try {
      localStorage.setItem(welcomeKey(), '1');
    } catch (e) {}
    setTourOpen(false);
  };

  // v249: 從行銷頁按「開始學習」登入 → 留在首頁（CTA 變「進入課程」）。
  // v325: 不再把 viewLanding 同步進 sessionStorage——每次重新載入一律回封面頁（viewLanding 起始 true）。
  var loginFromLandingRef = useAppRef(false);
  var firstAuthResolveRef = useAppRef(true);
  useAppEffect(() => {
    if (!user) return;
    var firstResolve = firstAuthResolveRef.current;
    firstAuthResolveRef.current = false;
    if (loginFromLandingRef.current) {
      loginFromLandingRef.current = false;
      setViewLanding(true); // 留在首頁，敘述換成「進入課程」
    } else if (viewLanding && !firstResolve) {
      // 非首頁發起的「新」登入完成時，把殘留的行銷頁關掉；
      // 但「重新整理自動還原登入」(firstResolve) 不算——那要停在原本那頁。
      setViewLanding(false);
    }
  }, [user]);

  // v252: 泡泡轉場改純 DOM（spawnPageWave）——點擊下一幀就出現，不等 App re-render（後台很重時會頓）
  var wavingRef = useAppRef(false);
  var runWave = cb => {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || wavingRef.current || !window.spawnPageWave) {
      cb();
      return;
    }
    wavingRef.current = true;
    window.spawnPageWave(1900);
    setTimeout(cb, 560); // 泡泡最密、紗幕全遮的瞬間切頁
    setTimeout(() => {
      wavingRef.current = false;
    }, 1850);
  };

  /* v301: 登出時先淡出一個「期待下次見面」的過場，才真的登出——
     比「按下去畫面瞬間跳掉」有質感許多。所有登出入口都走這裡。
     v402（Alan：登入登出想再快一點）：1050+620 → 700+360，整段從約 1.67 秒收到
     約 1.06 秒。過場本身（.app-farewell 0.7s 淡入、夥伴 1.4s 揮手）在 700ms 時
     已經完全顯形、手也揮到一半，看得出來是「在跟你道別」而不是被切掉。 */
  var farewellRef = useAppRef(false);
  var signOutWithFarewell = cleanup => {
    if (farewellRef.current) return;
    farewellRef.current = true;
    setFarewell(true);
    setTimeout(() => {
      try {
        window.signOutUser();
      } catch (e) {}
      try {
        sessionStorage.removeItem('alan-guest');
      } catch (e) {}
      try {
        sessionStorage.removeItem('alan-entered');
      } catch (e) {}
      setSkippedLogin(false);
      if (cleanup) {
        try {
          cleanup();
        } catch (e) {}
      }
      // 稍留一下讓封面在紗幕底下先掛載，再淡開過場
      setTimeout(() => {
        setFarewell(false);
        farewellRef.current = false;
      }, 360);
    }, 700);
  };
  var scrollPageToTop = () => {
    var jump = () => {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: 'auto'
      });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    try {
      if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }
      jump();
      requestAnimationFrame(() => {
        jump();
        requestAnimationFrame(jump);
      });
      setTimeout(jump, 80);
      setTimeout(jump, 180);
    } catch (e) {
      try {
        window.scrollTo(0, 0);
      } catch (_) {}
    }
  };
  var [slideDir, setSlideDir] = useAppState(null); // 'left' | 'right'
  var [flowPage, setFlowPage] = useAppState(null); // v809 學生四頁：現在在哪一頁（練習時大廳會卸載，所以放這裡）
  var [mainKey, setMainKey] = useAppState(0); // increments on back-to-main

  useAppEffect(() => {
    scrollPageToTop();
  }, [grade, weekIdx, catView?.id || '', mainKey, pageKey]);

  // v341: 手動切週 → 清掉「補完要回去的那一週」，免得之後返回時被莫名帶走
  // v360: 在練習頁換週次 → 留在同一個分類，只換成那一週的單元（原本會被踢回大廳）。
  //       itemId 清掉＝不要去開上一週的那個單元。
  var keepCatOnWeekChange = () => setCatView(c => c ? {
    ...c,
    itemId: null
  } : null);
  var goPrevWeek = () => {
    returnWeekRef.current = null;
    setSlideDir('right');
    setWeekIdx(i => Math.max(0, i - 1));
    setOpenCat(null);
    keepCatOnWeekChange();
    scrollPageToTop();
  };
  var goNextWeek = () => {
    returnWeekRef.current = null;
    setSlideDir('left');
    setWeekIdx(i => Math.min(viewOrder.length - 1, i + 1));
    setOpenCat(null);
    keepCatOnWeekChange();
    scrollPageToTop();
  };
  /* v446（Alan：「我原本做的 desert 一鍵生成不見了」）：直接跳到某一週（順便開那一類）。
     東西其實一直在第 1 週——網站開起來停在「今天這一週」，那一週是空的，看起來就像不見了。 */
  var goWeekId = (id, cat) => {
    var j = viewOrder.indexOf(id);
    if (j < 0) return;
    returnWeekRef.current = null;
    setSlideDir(j > weekIdx ? 'left' : 'right');
    setWeekIdx(j);
    setCatView(null);
    setOpenCat(cat || null);
    scrollPageToTop();
  };

  // ── Week CRUD ──────────────────────────────────────────

  var handleAddWeek = form => {
    var id = (form.id || "").trim();
    if (!id) {
      showToast("Week ID is required");
      return;
    }
    if (weekOrder.includes(id)) {
      showToast("Week ID already exists");
      return;
    }
    var newWeek = {
      id,
      label: form.label?.trim() || id,
      dateRange: form.dateRange?.trim() || "—",
      theme: form.theme?.trim() || "—",
      themeZh: form.themeZh?.trim() || "",
      subtitle: "",
      subtitleZh: "",
      items: {
        vocab: [],
        grammar: [],
        word: [],
        reading: []
      }
    };
    var nextOrder = [...weekOrder, id].sort();
    var nextWeeks = {
      ...weeksRef.current,
      [id]: newWeek
    };
    setWeeks(nextWeeks);
    setWeekOrder(nextOrder);
    saveWeeksSafe(nextWeeks);
    window.saveWeekOrder(nextOrder);
    setWeekIdx(nextOrder.indexOf(id));
    setOpenCat(null);
    setWeekModalOpen(false);
    showToast("Week added");
  };

  /* v377: 一鍵建立一整個學期的週次。
     ⚠ 只補上「還不存在」的 id，已經有的完全不碰（不會覆蓋任何現有內容）。 */
  var handleCreateTerm = (list, cats) => {
    if (!list || !list.length) {
      setTermOpen(false);
      return;
    }
    var emptyItems = () => {
      var o = {};
      (cats || []).forEach(c => {
        o[c.id] = [];
      });
      if (!Object.keys(o).length) {
        o.vocab = [];
        o.grammar = [];
        o.word = [];
        o.reading = [];
      }
      return o;
    };
    var nextWeeks = {
      ...weeksRef.current
    };
    var added = [];
    list.forEach(p => {
      if (nextWeeks[p.id]) return; // 已存在＝跳過
      nextWeeks[p.id] = {
        id: p.id,
        label: p.label,
        dateRange: p.dateRange,
        startISO: p.startISO,
        endISO: p.endISO,
        // 真實日期＝「這一週」判斷才會準
        theme: '',
        themeZh: '',
        subtitle: '',
        subtitleZh: '',
        items: emptyItems()
      };
      added.push(p.id);
    });
    if (!added.length) {
      setTermOpen(false);
      return;
    }
    var nextOrder = [...weekOrder, ...added].sort();
    setWeeks(nextWeeks);
    setWeekOrder(nextOrder);
    saveWeeksSafe(nextWeeks);
    window.saveWeekOrder(nextOrder);
    setTermOpen(false);
    showToast(`建立了 ${added.length} 週 · 內容還沒放的週次學生看不到`);
  };

  // Edit existing week (label, dateRange, theme) — or rename its ID
  var handleEditWeekSave = (form, oldId) => {
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var newId = form.id.trim();
    if (!newId) return;
    if (oldId && oldId !== newId) {
      // Rename: copy data to new ID, delete old
      // Use weekOrder (not data keys) as truth; exclude the old ID itself
      var takenIds = weekOrder.filter(id => id !== oldId);
      if (takenIds.includes(newId)) {
        showToast("ID 已存在");
        return;
      }
      w[newId] = {
        ...w[oldId],
        id: newId,
        label: form.label || form.id,
        dateRange: form.dateRange || '',
        theme: form.theme || '',
        themeZh: form.themeZh || ''
      };
      delete w[oldId];
      var nextOrder = weekOrder.map(id => id === oldId ? newId : id);
      setWeeks(w);
      setWeekOrder(nextOrder);
      saveWeeksSafe(w);
      window.saveWeekOrder(nextOrder);
      setWeekIdx(nextOrder.indexOf(newId));
    } else {
      // Update in-place (no ID change)
      w[newId] = {
        ...w[newId],
        label: form.label || form.id,
        dateRange: form.dateRange || '',
        theme: form.theme || '',
        themeZh: form.themeZh || ''
      };
      setWeeks(w);
      saveWeeksSafe(w);
    }
    setWeekEditOpen(false);
    showToast("改好了");
  };

  /* v398：封存／取消封存這一週。跟 Delete 的差別是「只加一個旗標」——
     items、成績、作業全部原封不動留著，按第二次就整週回到學生端。 */
  var handleArchiveWeek = () => {
    var w = {
      ...weeksRef.current
    };
    var cur = w[weekId];
    if (!cur) return;
    var next = !cur.archived;
    if (next && !confirm(`要把「${cur.label || weekId}」封存嗎？\n\n學生端會看不到這一週（內容不會被刪除，隨時可以取消封存）。`)) return;
    w[weekId] = {
      ...cur,
      archived: next
    };
    if (!next) delete w[weekId].archived; // 取消封存就把旗標清乾淨，不留 false
    setWeeks(w);
    if (!saveWeeksSafe(w)) return;
    showToast(next ? '已封存 · 學生看不到這一週 📦' : '已取消封存 · 學生看得到了 ✓');
  };
  var handleDeleteWeek = () => {
    if (weekOrder.length <= 1) {
      showToast("Can't delete the last week");
      return;
    }
    var snap = window.trashSnapshotWeek(weeksRef.current, weekOrder, weekId); // v593
    var nextWeeks = {
      ...weeksRef.current
    };
    delete nextWeeks[weekId];
    var nextOrder = weekOrder.filter(id => id !== weekId);
    setWeeks(nextWeeks);
    setWeekOrder(nextOrder);
    saveWeeksSafe(nextWeeks);
    window.saveWeekOrder(nextOrder);
    setWeekIdx(i => Math.max(0, i - 1));
    setOpenCat(null);
    keepInTrash(snap, '整週刪掉了');
  };
  var toggleCheck = itemId => {
    setProgress(prev => {
      var next = {
        ...prev
      };
      var wasChecked = !!next[itemId];
      if (wasChecked) {
        delete next[itemId];
        // Remove from Firestore if logged in
        if (user) window.saveProgressItem(user.uid, user.displayName || '', user.email || '', itemId, null);
      } else {
        next[itemId] = Date.now();
        // Save to Firestore if logged in
        if (user) window.saveProgressItem(user.uid, user.displayName || '', user.email || '', itemId, {
          done: next[itemId]
        });
        if (user) window.updateStreak(user.uid);
      }
      return next;
    });
  };

  // ── Item CRUD ──────────────────────────────────────────

  /* v835：原本寫在 QuizModeCategoryView 的 props 裡，整週編輯頁也要用 → 抽出來 */
  var otherWeeks = () => weekOrder.filter(id => id !== weekId).map(id => ({
    id,
    label: weeks[id] && (weeks[id].label || weeks[id].id) || id,
    sub: weeks[id] ? [weeks[id].dateRange, weeks[id].theme].filter(Boolean).join(' · ') : ''
  }));
  var regenGroup = (catId, name, gItems) => {
    var ws = window.reviewWordsOf && window.reviewWordsOf(gItems) || [];
    if (ws.length >= 2) {
      // 單字組：單字表照 QuickSetModal 吃的格式組回去（英文 - 中文 - 例句 - 英文定義）
      var text = ws.map(x => [x.term, x.zh, x.example, x.def].filter(Boolean).join(' - ')).join('\n');
      /* v475（Alan：「我只是這一組忘記生成哪一個，不應該全部重刪掉再生成一次」）：
         已經有的題型先取消勾選，預設只補還沒有的。
         ⚠ 圖片沒辦法用文字帶（單字表是純文字），所以另外給一張「單字→圖片」對照表，
           解析完再貼回去——不然補出來的單字卡又是白的。 */
      var imgs = {};
      ws.forEach(x => {
        if (x.imageUrl) imgs[String(x.term).toLowerCase()] = x.imageUrl;
      });
      setRegenFor({
        catId,
        name,
        pick: false,
        text,
        images: imgs,
        have: window.qsKindsInGroup && window.qsKindsInGroup(gItems) || []
      });
      setQuickSetOpen(true);
      return;
    }
    var gm = window.reviewGrammarOf && window.reviewGrammarOf(gItems) || null;
    if (gm) {
      setRegenFor({
        catId,
        name,
        pick: false,
        text: gm.notes || ''
      });
      setGnGenOpen(true);
      return;
    }
    setRegenFor({
      catId,
      name,
      pick: true
    });
  };
  /* v835 學期年級的編輯模式＝整週一頁；暑假題庫與時態教室照舊走分類側欄 */
  var ewOn = editMode && /^g[1-6]$/.test(String(grade)) && !!window.EditWeekPage;
  /* 每一類的「出題」直接開對的視窗，分類先選好 */
  var makeFor = cid => {
    setRegenFor(null);
    setAskText(null);
    setOpenCat(cid);
    if (cid === 'grammar') setGnGenOpen(true);else if (cid === 'word') setWsGenOpen(true);else if (cid === 'reading') setRcGenOpen(true);else if (cid === 'mock' && window.ExamDraftModal) setExamDraft({
      brief: ''
    });else setQuickSetOpen(true);
  };

  /* v834 四個出題視窗共用：可以放到哪幾週、那一週已經有哪些組 */
  var genDest = () => ({
    weekId,
    weekChoices: viewOrder.filter(id => weeks[id] && !weeks[id].archived).map(id => {
      var r = weekRangeOf(weeks[id], id, new Date()),
        e = r && r.end;
      return {
        id,
        label: weeks[id].label || id,
        sub: weeks[id].dateRange || '',
        end: e ? `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}` : ''
      };
    }),
    groupNamesOf: (wid, cid) => Array.from(new Set((((weeks[wid] || {}).items || {})[cid] || []).map(it => String(it.group || '').trim()).filter(Boolean)))
  });

  /* v377③: 貼一次單字 → 一次建立整套練習（單字卡／配對連線／聽寫／選擇題／填空）
     全部掛同一個 group，並綁到那份單字卡上，學生端會自動排成一組。 */
  /* v482 📘 一鍵出 Word Study：視窗已經把單元組好、也驗過了，這裡只負責放進週次。
     ⚠ 刻意跟 handleQuickSet 走同一套「寫進去＋指派」的流程（學期＝設作業、暑假＝派給學生），
       不要另寫一份——那兩段邏輯一分家就會有一邊忘了更新。 */
  var handleWordStudy = ({
    items,
    cat,
    assign,
    toWeek
  }) => {
    var wid = toWeek || weekId; // v834
    if (!items || !items.length) {
      showToast('沒有產生任何單元');
      return false;
    }
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    if (!w[wid]) {
      showToast('找不到要放的那一週，請重新選一次');
      return false;
    }
    if (!w[wid].items) w[wid].items = {};
    if (!Array.isArray(w[wid].items[cat])) w[wid].items[cat] = [];
    w[wid].items[cat] = w[wid].items[cat].concat(items);
    var note = '';
    if (assign && assign.dueDate) {
      if (!w[wid].homework) w[wid].homework = {};
      items.forEach(it => {
        w[wid].homework[it.id] = {
          dueDate: assign.dueDate
        };
      });
      note = ` · 已設為作業（${assign.dueDate} 到期）`;
    }
    setWeeks(w);
    saveWeeksSafe(w);
    if (assign && assign.students && assign.students.length && window.saveSummerStudent) {
      var suffix = String(wid).split('-').pop();
      var metaNow = summerMetaRef.current && summerMetaRef.current.students || {};
      Promise.all(assign.students.map(email => {
        var key = String(email).toLowerCase();
        var prev = metaNow[key] || {
          name: '',
          weeks: {}
        };
        var weeksMap = {
          ...(prev.weeks || {})
        };
        var have = Array.isArray(weeksMap[suffix]) ? weeksMap[suffix] : [];
        weeksMap[suffix] = have.concat(items.map(it => it.id).filter(id => have.indexOf(id) < 0));
        return window.saveSummerStudent(key, {
          ...prev,
          weeks: weeksMap
        });
      })).then(() => showToast(`已指派給 ${assign.students.length} 位學生`)).catch(() => showToast('指派失敗，請到後台再指派一次'));
      note = ' · 指派中…';
    }
    setWsGenOpen(false);
    showToast(`📘 Word Study：建立了 ${items.length} 個單元${wid === weekId ? '' : ` · 放到「${w[wid].label || wid}」`}${note}`);
  };

  /* 🔴 v487（Alan：「我新增字義選擇，結果按完確認沒有顯示」）：
     視窗把 sense 算好交出來了，但這裡**沒有解構出來**，傳下去就是 undefined
     → qsBuildItems 的 `(sense||[]).length >= 2` 永遠不成立 → 單元靜靜地不見。
     ⚠ 複習那條路（handleCreateReview）v473 就補過了，主路一直漏著，
       所以「字義選擇」從 v468 做好到現在，只有排複習生得出來。
     通用原則：資料從視窗交到 handler 要「一路點名」，中間少一個欄位沒有人會報錯。 */
  var handleQuickSet = ({
    words,
    title,
    cat,
    kinds,
    ai,
    story,
    stories,
    sense,
    maxQ,
    assign,
    toWeek
  }) => {
    var wid = toWeek || weekId; // v833：可以直接放到別週
    // 校稿時改過的中文要回填（老師沒貼中文、AI 補的那種）
    var merged = (words || []).map(w => {
      var a = (ai || []).find(r => r.term === w.term);
      return !w.zh && a && a.zh ? {
        ...w,
        zh: a.zh
      } : w;
    });
    /* v406: story＝短文填空／v487: sense＝字義選擇
       v542: stories＝好幾篇短文、maxQ＝一個練習最多幾題（程式照這個切）
       ⚠ 這幾個欄位要「一路點名」——中間漏一個不會報錯，單元會安靜地不見（v487 的教訓）。 */
    var items = window.qsBuildItems({
      words: merged,
      title,
      kinds,
      ai,
      story,
      stories,
      sense,
      maxQ
    });
    /* 🔴 v487：本來一聲不吭就關掉——老師看到的就是「按了確認，什麼都沒發生」。
       跟 v473 同一個教訓：生不出來不可以安靜地少一個單元，一定要講出來。 */
    if (!items.length) {
      setQuickSetOpen(false);
      setRegenFor(null);
      showToast('這次沒有生出任何單元——勾的題型都還沒有題目，請先按「AI 出題」再建立');
      return false;
    }
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    if (!w[wid]) {
      showToast('找不到要放的那一週，請重新選一次');
      return false;
    }
    if (!w[wid].items) w[wid].items = {};
    if (!Array.isArray(w[wid].items[cat])) w[wid].items[cat] = [];
    w[wid].items[cat] = w[wid].items[cat].concat(items);

    /* v380: 整組一次指派——不用建好之後再一份一份設。
       學期＝整組設成本週作業（同一個截止日）；暑假題庫＝寫進每位學生的派發清單。 */
    var assignedNote = '';
    if (assign && assign.dueDate) {
      if (!w[wid].homework) w[wid].homework = {};
      items.forEach(it => {
        w[wid].homework[it.id] = {
          dueDate: assign.dueDate
        };
      });
      assignedNote = ` · 已設為作業（${assign.dueDate} 到期）`;
    }
    setWeeks(w);
    saveWeeksSafe(w);
    if (assign && assign.students && assign.students.length && window.saveSummerStudent) {
      var suffix = String(wid).split('-').pop(); // 例 sl-2026-SW08 → SW08
      var metaNow = summerMetaRef.current && summerMetaRef.current.students || {};
      Promise.all(assign.students.map(email => {
        var key = String(email).toLowerCase();
        var prev = metaNow[key] || {
          name: '',
          weeks: {}
        };
        var weeksMap = {
          ...(prev.weeks || {})
        };
        var have = Array.isArray(weeksMap[suffix]) ? weeksMap[suffix] : [];
        weeksMap[suffix] = have.concat(items.map(it => it.id).filter(id => have.indexOf(id) < 0));
        return window.saveSummerStudent(key, {
          ...prev,
          weeks: weeksMap
        });
      })).then(() => showToast(`已指派給 ${assign.students.length} 位學生`)).catch(() => showToast('指派失敗，請到後台再指派一次'));
      assignedNote = ` · 指派中…`;
    }
    setQuickSetOpen(false);
    if (wid === weekId) setOpenCat(cat);
    showToast(`建立了 ${items.length} 個練習 · ${merged.length} 個單字${wid === weekId ? '' : ` · 放到「${w[wid].label || wid}」`}${assignedNote}`);
  };

  /* 📸 v516：已經做好的單元直接寫進這一週（拍考卷用）。
     ⚠ 刻意不借 handleQuickSet——那支是「單字表 → 生出一堆單元」，
       借過來要塞一堆空參數，下一個看到的人會以為考卷也是從單字生出來的。 */
  useAppEffect(() => {
    if (!askOpen || !window.subscribeRoster) return;
    return window.subscribeRoster(setAskRoster, () => {});
  }, [askOpen]);

  /* v681（Alan：「我覺得可以提醒到我的小助手」）：學生在商店按「兌換」→ 右下角的 💬 小助手掛紅點，
     打開第一句就告訴你是誰、想換什麼。只有老師才訂閱（學生沒有權限讀別人的申請）。 */
  useAppEffect(() => {
    if (!isTeacher || !window.subscribeAllRedeems) return;
    return window.subscribeAllRedeems(rows => setRedeemReqs(rows.filter(r => r.status === 'pending')), () => {});
  }, [isTeacher]);

  /* 讀一次名單（小助手面板沒打開時 askRoster 是空的）→ 算今日簡報。
     ⚠ 只讀、不改任何東西。數字由程式算（window.askBriefing，跟聊天室查詢同一套）。 */
  var runAskBriefing = async () => {
    if (!window.askBriefing || !window.subscribeRoster || !window.dashCurrentWeekId) return 'wait'; // 老師那包程式還沒載好
    if (briefBusy) return null;
    setBriefBusy(true);
    try {
      var roster = await new Promise(res => {
        var un = null,
          done = false;
        var fin = v => {
          if (done) return;
          done = true;
          try {
            un && un();
          } catch (e) {}
          res(v || []);
        };
        try {
          un = window.subscribeRoster(rows => fin(rows), () => fin([]));
          if (done) {
            try {
              un && un();
            } catch (e) {}
          }
        } catch (e) {
          fin([]);
        }
        setTimeout(() => fin([]), 8000);
      });
      var b = await window.askBriefing(roster, window.dashCurrentWeekId);
      setBriefing(b);
      return b;
    } catch (e) {
      return null;
    } finally {
      setBriefBusy(false);
    }
  };
  var toggleBriefMute = () => {
    var next = !briefMuted;
    setBriefMuted(next);
    try {
      localStorage.setItem('alan-ask-mute', next ? '1' : '0');
    } catch (e) {}
    if (next) setBriefBubble(false);
  };
  /* 開機講一次：老師登入後等老師那包程式載好（最多 30 秒），每個瀏覽分頁只講一次。靜音就完全不做。 */
  useAppEffect(() => {
    if (!isTeacher || briefMuted) return;
    var alive = true,
      tries = 0,
      t = null;
    var go = async () => {
      if (!alive) return;
      try {
        if (sessionStorage.getItem('alan-brief-done') === '1') return;
      } catch (e) {}
      try {
        sessionStorage.setItem('alan-brief-done', '1');
      } catch (e) {}
      var b = await runAskBriefing();
      if (b === 'wait') {
        // 還沒載好——放掉「已講過」的記號，2 秒後再試（最多 30 秒）
        try {
          sessionStorage.removeItem('alan-brief-done');
        } catch (e) {}
        if (++tries < 15) t = setTimeout(go, 2000);
        return;
      }
      if (alive && b && b.total > 0) {
        setBriefBubble(true);
        setTimeout(() => {
          if (alive) setBriefBubble(false);
        }, 15000);
      }
    };
    t = setTimeout(go, 3500);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [isTeacher, briefMuted]);

  /* 💬 v518（Alan：「他要先回答我檢查沒問題，確定這些題目沒問題，我就會說幫我直接出出來」）
     在聊天室裡直接出題。⭐ 一樣**不新寫出題邏輯**——呼叫的是視窗裡本來就在用的那幾支，
     組單元用的也是同一支 qsBuildItems／rcBuildItems。
     ⚠ 出完只是放在畫面上，他按「存進本週」才真的寫。 */
  var askGenerate = async (plan, say) => {
    var g = /^g[1-6]$/.test(String(grade)) ? grade : 'g4';
    var note = plan.note || '';
    if (plan.intent === 'vocab') {
      var words = plan.words.map(w => ({
        term: w.term,
        zh: w.zh || ''
      }));
      var title = plan.title || words[0].term;
      var kinds = plan.kinds.length ? plan.kinds : ['flashcard', 'quiz', 'def-match', 'fillblank', 'spelling'];
      say('出題中…（單字練習）');
      var pastImgs = window.wordImages ? window.wordImages.load() : null; // v756: 同時去找以前的圖
      var VC = window.VocabClear,
        vcNote = VC.note(note); // v831：每一格只能有一個合理答案
      var ai = await VC.rows(window.aiMakeVocabExercises(words, {
        hint: title,
        grade: g,
        teacherNote: vcNote
      }), {
        words,
        grade: g,
        ask: kinds.indexOf('fillblank') >= 0 && window._aiAsk,
        onStage: () => say('出題中…（檢查填空的選項）')
      });
      /* 短文填空與字義選擇比較慢，而且**失敗不可以拖垮其他已經出好的**（v473 的教訓）。 */
      var story = null,
        sense = null;
      /* v542：合併很多字的時候短文要出好幾篇（幾篇由程式算） */
      var stories = [];
      if (kinds.indexOf('story') >= 0 && window.aiMakeVocabStories) {
        say('出題中…（短文填空）');
        stories = await VC.stories(window.aiMakeVocabStories(words, {
          hint: title,
          grade: g,
          teacherNote: vcNote
        }), {
          words,
          ask: window._aiAsk
        }).catch(() => []);
        stories = (stories || []).filter(x => x && !x.error);
      }
      if (kinds.indexOf('sense') >= 0 && window.aiMakeVocabSense) {
        say('出題中…（字義選擇）');
        sense = await window.aiMakeVocabSense(words, {
          hint: title,
          grade: g,
          teacherNote: note
        }).catch(() => null);
      }
      await pastImgs;
      return window.qsBuildItems({
        words,
        title,
        kinds,
        ai,
        story,
        stories,
        sense
      });
    }
    if (plan.intent === 'reading') {
      var _title = plan.title || '閱讀理解';
      var RP = window.ReadingPath;
      if (RP && !plan.nMcq && !plan.nSa) {
        // v812：沒有指定題數＝照闖關路線做
        var segs = RP.split(plan.text);
        var _r = await RP.make({
          ask: window._aiAsk,
          model: 'claude-sonnet-5',
          segs,
          title: _title,
          grade: g,
          note,
          guided: window.aiMakeGuidedQuestions,
          background: window.aiMakeReadingBackground,
          onProgress: (a, b, l) => say(`出題中…（${l}）`)
        });
        return RP.build({
          title: _title,
          ..._r
        });
      }
      say('出題中…（讀文章、出題目）');
      /* 🔴 v520：第一版這裡 background 寫死 null ——
         ReadingGenModal 的「讀之前先知道」預設是**開著的**，所以用聊天室出的閱讀理解
         會比按按鈕出的**少一個單元**，而且畫面上完全看不出來。
         （v473 同一個教訓：安靜地少一個單元最難發現。）
         ⚠ 背景知識失敗不可以拖垮題目——沒有就沒有，題目照常建立。 */
      var [r, bg] = await Promise.all([window.aiMakeReadingSet({
        passage: plan.text,
        title: _title,
        grade: g,
        mcq: plan.nMcq || 8,
        sa: plan.nSa || 3,
        teacherNote: note
      }), window.aiMakeReadingBackground ? window.aiMakeReadingBackground({
        passage: plan.text,
        title: _title,
        grade: g,
        teacherNote: note
      }).catch(() => null) : Promise.resolve(null)]);
      return window.rcBuildItems({
        title: _title,
        passage: plan.text,
        mcq: r.mcq,
        sa: r.sa,
        blocks: r.blocks,
        skillQs: r.skillQs,
        background: bg
      });
    }
    if (plan.intent === 'wordstudy') {
      say('出題中…（Word Study）');
      var PP = window.PluralPath;
      if (PP && PP.isPluralTopic(plan.topic)) {
        // v814 單複數：用內建的常用字走闖關路線
        var _r2 = await PP.make({
          ask: window._aiAsk,
          model: 'claude-sonnet-5',
          text: PP.prefill(plan.topic),
          grade: g,
          note,
          onProgress: d => say(d < 2 ? '出題中…（寫句子）' : '出題中…（檢查答案）')
        });
        return PP.build({
          words: _r2.plurals,
          title: plan.title || plan.topic
        });
      }
      var PH = window.PhonicsPath;
      if (PH && PH.isPhonicsTopic(plan.topic) && !(window.AffixPath && window.AffixPath.isAffixTopic(plan.topic))) {
        // v815 發音拼字
        var _r3 = await PH.make({
          ask: window._aiAsk,
          model: 'claude-sonnet-5',
          text: PH.prefill(plan.topic),
          grade: g,
          note,
          onProgress: d => say(d < 2 ? '出題中…（寫句子）' : '出題中…（檢查答案）')
        });
        return PH.build({
          phonics: _r3.phonics,
          title: plan.title || plan.topic
        });
      }
      var AP = window.AffixPath,
        at = AP && AP.isAffixTopic(plan.topic) ? AP.prefill(plan.topic) : '';
      if (at && AP.parseAffixes(at).affixes.length >= 2 && !AP.parseAffixes(at).bad.length) {
        // v813 字首字尾：跟「一鍵出 Word Study」一樣走闖關路線
        var _r4 = await AP.make({
          ask: window._aiAsk,
          model: 'claude-sonnet-5',
          text: at,
          grade: g,
          note,
          onProgress: d => say(d < 2 ? '出題中…（想單字）' : '出題中…（檢查答案）')
        });
        return AP.build({
          affixes: _r4.affixes,
          words: _r4.words,
          title: plan.title || plan.topic
        });
      }
      var pack = await window.aiMakeWordStudy({
        topic: plan.topic,
        grade: g,
        teacherNote: note
      });
      var _title2 = plan.title || plan.topic;
      return window.wsBuildItems({
        pack,
        title: _title2,
        kinds: ['lesson', 'circle', 'sort', 'mcq', 'build', 'story']
      });
    }
    if (plan.intent === 'grammar') {
      /* 文法是兩段：先把作業（文字或照片）讀成「教學重點＋老師原本的題目」，再出題。
         ⚠ 照片走的是 v428~v430 那支 aiReadGrammarSheet，所以拍照也能直接在這裡做完。 */
      say('讀作業中…');
      var sheet = await window.aiReadGrammarSheet({
        images: (plan.images || []).map(i => ({
          media_type: i.media_type,
          data: i.data
        })),
        text: plan.text || ''
      });
      if (!sheet.notes && !sheet.questions.length) throw new Error('讀不到教學重點或題目，換一張清楚的照片或直接貼文字。');
      say(`讀到了：${sheet.topic || '文法'}，開始出題`);
      var _pack = await window.aiMakeGrammarPack({
        topic: sheet.topic || plan.title,
        topicZh: sheet.topicZh,
        notes: sheet.notes || plan.text,
        teacherQs: sheet.questions,
        grade: g,
        caseMatters: !!sheet.caseMatters,
        teacherNote: note,
        ...(window.GrammarPath ? window.GrammarPath.COUNTS : {})
      });
      if (window.GrammarPath) {
        // v812：跟「出文法」一樣走闖關路線
        say('正在校對答案，同時出總測驗的新題目（約 1 分鐘）');
        Object.assign(_pack, await window.GrammarPath.finish({
          ask: window._aiAsk,
          model: 'claude-sonnet-5',
          topic: sheet.topic || plan.title,
          notes: sheet.notes || plan.text,
          grade: g,
          note,
          caseMatters: !!(_pack.caseMatters || sheet.caseMatters),
          pack: _pack
        }));
      }
      var _title3 = plan.title || (sheet.topicZh ? `${sheet.topic}（${sheet.topicZh}）` : sheet.topic || '文法練習');
      return window.gnBuildItems({
        title: _title3,
        topic: sheet.topic,
        srcNotes: sheet.notes,
        ..._pack,
        ...(window.GrammarPath ? {
          path: true,
          maxQ: 10
        } : {}),
        caseMatters: !!sheet.caseMatters
      });
    }
    if (plan.intent === 'exam') {
      /* 📸 考卷：aiReadExamSheet 本來就直接吐一份完整的 exam 單元，不用再出題。 */
      say('讀考卷中…');
      var _r5 = await window.aiReadExamSheet({
        images: (plan.images || []).map(i => ({
          media_type: i.media_type,
          data: i.data
        })),
        onProgress: (a, b) => say(`讀考卷中… ${a}/${b} 張`)
      });
      var warn = (_r5.warnings || []).concat((_r5.skipped || []).map(x => '跳過：' + x));
      return [{
        ..._r5.item,
        id: 'ex' + Date.now().toString(36),
        _warn: warn
      }];
    }
    return [];
  };

  /* 💬 v517：聽懂之後**只做一件事**——打開現成的那個視窗並填好。
     這裡刻意不碰任何出題邏輯，也不直接寫進週次。 */
  /* v531：聊天室要找「那一組」——分組就是同一個 group 欄位（或同一個單元名）。
     ⚠ 比對要寬鬆（忽略大小寫、全半形破折號、前後空白），Alan 不會一個字不差地打出來。 */
  var askNorm = t => String(t || '').toLowerCase().replace(/[—–-]/g, '-').replace(/\s+/g, ' ').trim();
  var askGroupNames = () => {
    var w = weeksRef.current[weekId] || {};
    var out = [];
    Object.keys(w.items || {}).forEach(cid => (w.items[cid] || []).forEach(it => {
      var g = (it.group || '').trim();
      if (g && out.indexOf(g) < 0) out.push(g);
    }));
    return out;
  };
  /* weekId → 第幾週（label 裡的數字）。 */
  var askWeekNo = id => {
    var w = weeksRef.current[id] || {};
    var m = /(\d+)/.exec(String(w.label || w.id || id));
    return m ? +m[1] : 0;
  };
  /* 「第 9 週」→ 真正的 weekId。⚠ 只在目前這個年級的週次裡找，不跨學期。 */
  var askFindWeek = (n, allowCurrent) => {
    if (!n) return '';
    var hit = (weekOrder || []).find(id => askWeekNo(id) === +n);
    /* ⚠ 搬家的目標不可以是「現在這一週」（搬了等於沒搬）；
       但複製的**來源**可以是現在這一週，所以多一個開關。 */
    return hit && (allowCurrent || hit !== weekId) ? hit : '';
  };
  /* v570：改用打分數的 askBestGroup（完全一樣 ＞ 開頭 ＞ 包含），不再「第一個符合就用」 */
  var askFindGroup = name => window.askBestGroup ? window.askBestGroup((weeksRef.current[weekId] || {}).items, name, askNorm) : null;
  /* v626：只有「合併」才跨週找（讀字／讀筆記而已）；改名、搬家、刪除這類會動資料的仍只限目前這一週 */
  var askFindGroupAny = name => window.askBestGroupAnyWeek ? window.askBestGroupAnyWeek(weeksRef.current, weekOrder, weekId, name, askNorm) : askFindGroup(name);
  var askCatalogText = () => window.askCatalog ? window.askCatalog(weeksRef.current, weekOrder, weekId) : '';

  /* v592（Alan：「打錯一個字 AI 助手就沒辦法了…至少問是不是哪一個」）
     找不到名字時不要只丟一句「找不到」：列出長得像的，點一下就用那個重跑。
     ⚠ 還是不替他選——Elroy/Elory 只差兩個字母對調，自動選最像的會記到別的孩子身上。 */
  var askChoose = (title, options, onPick) => setAskPick({
    title,
    options: (options || []).slice(0, 6),
    onPick
  });
  var askUnitTitles = () => {
    var w = weeksRef.current[weekId] || {};
    var out = [];
    Object.keys(w.items || {}).forEach(cid => (w.items[cid] || []).forEach(it => {
      if (it && it.title) out.push(it.title);
    }));
    return out;
  };
  /* 學生：回 'chooser'＝跳出選項了（呼叫端別再往下做）；'toast'＝只講了一句 */
  var askStudentMiss = (f, plan) => {
    if (f && f.many) {
      showToast(`名單裡有兩個「${plan.student}」，說全名我才知道是誰。`);
      return 'toast';
    }
    var opts = window.askSuggest ? window.askSuggest(plan.student, (askRoster || []).map(r => r && r.name)) : [];
    if (!opts.length) {
      showToast(`名單裡找不到「${plan.student}」`);
      return 'toast';
    }
    askChoose(`名單裡沒有「${plan.student}」——你是說哪一位？`, opts, o => runAskPlan({
      ...plan,
      student: o
    }));
    return 'chooser';
  };

  /* 單元：唯一符合就回它；多個→列出來點；一個都沒有→找長得像的（打錯字）。回 null＝已經問了／講了。 */
  var askResolveUnit = (flat, name, plan, field, what) => {
    var hits = window.askMatchUnits(flat, name);
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) {
      var titles = Array.from(new Set(hits.map(h => h.item.title)));
      if (titles.length === hits.length) askChoose(`符合「${name}」的${what}有 ${hits.length} 個，是哪一個？`, titles, o => runAskPlan({
        ...plan,
        [field]: o
      }));else showToast(`符合「${name}」的${what}有 ${hits.length} 個而且名字一樣——請到畫面上自己點。`);
      return null;
    }
    var opts = window.askSuggest ? window.askSuggest(name, flat.map(x => x.item.title)) : [];
    if (opts.length) askChoose(`找不到「${name}」——你是說哪一個${what}？`, opts, o => runAskPlan({
      ...plan,
      [field]: o
    }));else showToast(`這裡找不到「${name}」這個${what}。`);
    return null;
  };
  var askFlatUnits = wid => {
    var wk = weeksRef.current[wid] || {};
    var flat = [];
    Object.keys(wk.items || {}).forEach(cid => (wk.items[cid] || []).forEach(it => {
      if (it && it.id) flat.push({
        catId: cid,
        item: it
      });
    }));
    return flat;
  };
  var runAskPlan = plan => {
    if (!plan) return;
    var cat0 = openCat || activeCategories[0] && activeCategories[0].id || 'vocab';
    if (plan.intent === 'vocab') {
      /* v533：「我只要 10 題」＝只用前 10 個字（單字題的題數是跟著字數走的）。
         ⚠ 只會**裁短**，絕對不會去湊——湊出來的字不是他要教的。 */
      var ws = plan.nQ && plan.words.length > plan.nQ ? plan.words.slice(0, plan.nQ) : plan.words;
      /* v567：他說「中師單字」→ 放進中師單字那一類（有這一類才放） */
      var vcat = plan.side === 'lt' && activeCategories.find(c => c.id === 'ltvocab') ? 'ltvocab' : cat0;
      setRegenFor({
        name: plan.title || '',
        catId: vcat,
        text: ws.map(w => [w.term, w.zh].filter(Boolean).join(' - ')).join('\n')
      });
      setQuickSetOpen(true);
      if (ws.length < plan.words.length) showToast(`照你說的只用前 ${ws.length} 個字`);
    } else if (plan.intent === 'wordstudy') {
      setAskTopic(plan.topic);
      setWsGenOpen(true);
    } else if (plan.intent === 'grammar') {
      setAskText({
        text: plan.text,
        title: plan.title,
        note: plan.note
      });
      setGnGenOpen(true);
    } else if (plan.intent === 'reading') {
      setAskText({
        text: plan.text,
        title: plan.title,
        note: plan.note
      });
      setRcGenOpen(true);
    } else if (plan.intent === 'exam') {
      setExamScanOpen(true);
    } else if (plan.intent === 'examdraft') {
      /* 🗣 v561：他說的內容原封不動帶進去當第一句話，AI 直接開始擬稿 */
      setExamDraft({
        brief: [plan.text, plan.note].filter(Boolean).join('\n')
      });
    } else if (plan.intent === 'lesson' || plan.intent === 'weak' || plan.intent === 'marking') {
      /* 這三件事住在後台（📒 上課紀錄 / 🎯 弱點分析 / 📋 申論批改）——開後台並指到那一頁。
         🔴 v543：這裡本來寫 `email: plan.email || ''`，但 **router 從來沒有產生過
           plan.email**（它只給 plan.student 名字）——所以從 v517 到現在，
           Alan 說「今天 Nick 的上課內容是…」，後台開起來**連 Nick 都沒選到**，
           他打的內容也完全沒有被帶過去，等於什麼都沒做。 */
      var found = plan.student && window.askFindStudent ? window.askFindStudent(plan.student, askRoster) : null;
      if (plan.student && (!found || !found.email)) {
        /* ⚠ 對不到就老實說，不要猜最像的那一個——
           名單裡真的有 Elroy(G6) 跟 Elory(G4)，猜錯會把整堂課記到別的孩子身上。 */
        if (askStudentMiss(found, plan) === 'chooser') {
          setAskOpen(false);
          return;
        }
      } else if (found && (found.twins || []).length) {
        showToast(`⚠ 名單裡有「${found.twins.join('、')}」這種很像的名字，確認一下是不是 ${found.name}`);
      }
      setDashOpen(true);
      var tab = plan.intent === 'lesson' ? 'lessons' : plan.intent === 'marking' ? 'marking' : 'roster';
      try {
        window.__dashGoto = {
          tab,
          email: found && found.email || ''
        };
        /* v543（Alan：「他卻不會幫我打好，我點進去還是要手動打，那我還要 AI 幹嘛？」）
           把他打的上課內容一起帶過去，後台會**直接開一堂新的紀錄並填好「這次上了什麼」**。
           ⚠ 只填他自己說的那段字——功課與下次進度維持空白，
             那兩欄按「🪄 幫我擬草稿」才會由 AI 依學校進度表擬（有頁碼把關）。 */
        window.__lessonDraft = plan.intent === 'lesson' && found && found.email ? {
          email: found.email,
          did: String(plan.text || '').trim()
        } : null;
      } catch (e) {}

      /* ══ v531：剩下的 5 個也接進來 ══════════════════════════════
         ⚠ 一律走「開既有的畫面、把欄位填好」，不要在這裡另外寫一套生成邏輯——
           生成的程式只有一份，用講的跟用按的才會得到一模一樣的結果。 */
    } else if (plan.intent === 'guided') {
      /* 📑 分段閱讀：開單元編輯器，型別與文章先填好，✂ 分段與 🤖 出題在那裡做。 */
      setEditorCat(cat0);
      setEditorAssign(null);
      setEditorGroups(null);
      setEditorDraft({
        id: cat0[0] + Date.now() + Math.random().toString(36).slice(2, 6),
        _isNew: true,
        type: 'guided-reading',
        title: plan.title || '',
        zh: '',
        duration: '',
        url: '',
        embed: '',
        body: '',
        segments: [{
          id: 'g' + Date.now().toString(36),
          text: plan.text || '',
          questions: []
        }]
      });
      setEditorOpen(true);
    } else if (plan.intent === 'exampaper') {
      /* 📝 考前複習包：它自己會從學校進度表抓這幾週的單字與主題。
         v534：他說「題目需包含…」的話，原話帶進去當這次的特別要求
         （跟每一個一鍵生成的「💬 這次的特別要求」同一個欄位）。 */
      if (plan.note) setAskText({
        text: '',
        title: '',
        note: plan.note
      });
      setExamSide(plan.side || 'it');
    } else if (plan.intent === 'tense') {
      setGrGenOpen(true);
    } else if (plan.intent === 'copyweek') {
      /* 🗓 整週複製。來源沒講就是現在這一週。 */
      var from = plan.fromWeek ? askFindWeek(plan.fromWeek, true) : weekId;
      var to = askFindWeek(plan.toWeek, true);
      if (!from) {
        showToast(`找不到第 ${plan.fromWeek} 週。`);
      } else if (!to) {
        showToast(`找不到第 ${plan.toWeek} 週。`);
      } else if (from === to) {
        showToast('來源跟目標是同一週。');
      } else if (window.confirm(`要把「${(weeksRef.current[from] || {}).label || from}」的全部內容複製到「${(weeksRef.current[to] || {}).label || to}」嗎？（目標週原本的東西會保留）`)) {
        handleCopyWholeWeek(from, to);
      }
    } else if (plan.intent === 'merge') {
      /* 🧩 合併單字再出題：把字接起來、去重、（有講的話）裁到他要的題數，
         然後開「一鍵出單字」並把單字表填好。 */
      /* v592：有哪一組名字打錯（找不到）→ 先問「你是說…？」，不要默默少合併一組 */
      var missG = (plan.groups || []).find(g => !askFindGroupAny(g));
      if (missG) {
        var opts = window.askSuggest ? window.askSuggest(missG, askGroupNames().concat(askUnitTitles())) : [];
        if (!opts.length) opts = askGroupNames(); // v626：一個像的都沒有，就把這週所有組列出來讓他點，不要只說找不到
        if (opts.length) {
          askChoose(`這一週沒有「${missG}」——你是說哪一組？`, opts, o => runAskPlan({
            ...plan,
            groups: plan.groups.map(g => g === missG ? o : g)
          }));
          setAskOpen(false);
          return;
        }
      }
      var _ws = askMergeWords({
        groups: plan.groups,
        weeks: plan.weeks
      });
      /* v534（Alan：「文法題目再加上 或是合併」）：那幾組如果不是單字組，
         就把它們的文法筆記接起來，開「一鍵出文法」。
         ⚠ 文法沒有「單字」可以合併，能合併的是**出題的依據**（srcNotes）。 */
      if (!_ws.length) {
        var notes = (plan.groups || []).map(g => {
          var f = askFindGroupAny(g);
          var gm = f && window.reviewGrammarOf ? window.reviewGrammarOf(f.items) : null;
          return gm && gm.notes ? gm.notes : '';
        }).filter(Boolean);
        if (notes.length) {
          setAskText({
            text: notes.join('\n\n'),
            title: plan.title || (plan.groups || []).join(' + '),
            note: plan.note || ''
          });
          setGnGenOpen(true);
          showToast(`合併了 ${notes.length} 組的文法重點`);
          setAskOpen(false);
          return;
        }
      }
      if (!_ws.length) {
        var names = askGroupNames();
        showToast(names.length ? `這幾組裡找不到單字。這一週有的是：${names.slice(0, 4).join('、')}` : '找不到可以合併的單字。');
      } else {
        var cut = plan.nQ && _ws.length > plan.nQ;
        if (cut) _ws = _ws.slice(0, plan.nQ);
        var text = _ws.map(x => [x.term, x.zh, x.example, x.def].filter(Boolean).join(' - ')).join('\n');
        var imgs = {};
        _ws.forEach(x => {
          if (x.imageUrl) imgs[String(x.term).toLowerCase()] = x.imageUrl;
        });
        setRegenFor({
          catId: cat0,
          name: plan.title || (plan.groups || []).join(' + ') || '合併複習',
          pick: false,
          text,
          images: imgs
        });
        setQuickSetOpen(true);
        showToast(`合併了 ${_ws.length} 個字${cut ? `（照你說的只取前 ${plan.nQ} 個）` : ''}`);
      }
    } else if (plan.intent === 'assign') {
      /* 📌 設定作業期限（Alan：「並且設定期限」）。
         ⚠ 沒講日期就用預設（下一個週日），跟出完順手指派同一套規則。
         ⚠ 他說「不要當作業」的話 due 會是 none → 取消指派。 */
      var _found = askFindGroup(plan.group);
      if (!_found) {
        var _names = askGroupNames();
        showToast(_names.length ? `這一週沒有「${plan.group}」。有的是：${_names.slice(0, 4).join('、')}` : '這一週還沒有任何分組。');
      } else {
        var due = plan.due === 'none' ? '' : window.askDueDate && window.askDueDate(plan.due) || window.askDueDefault && window.askDueDefault() || '';
        handleSetHomeworkMany(_found.items.map(it => it.id), due ? {
          dueDate: due
        } : null);
      }
    } else if (plan.intent === 'remind') {
      /* 🔔 v548：把「這週沒做完」的孩子**選好**在提醒那一頁——送出一定是他按。
         ⚠ 這是會直接響在家長手機上的東西，聊天室不可以替他送出去（跟 LINE 公告同一條規矩）。
         ⚠ 人選是用 askQueryAnswer 算的，跟「這週誰沒做完」那個答案同一份——
           他剛看到的名單跟這裡選好的一定一樣。 */
      (async () => {
        var emails = [],
          names = [];
        if (plan.student) {
          var f = window.askFindStudent && window.askFindStudent(plan.student, askRoster);
          if (!f || !f.email) {
            askStudentMiss(f, plan);
            return;
          }
          emails = [f.email];
          names = [f.name];
        } else {
          var data = await window.askLoadQueryData();
          var ans = window.askQueryAnswer({
            qtype: 'unfinished',
            gradeId: plan.gradeId || '',
            student: ''
          }, {
            roster: askRoster,
            students: data.students,
            gradeData: data.gradeData,
            currentWeekId: window.dashCurrentWeekId
          });
          emails = (ans.rows || []).map(r => r.email).filter(Boolean);
          names = (ans.rows || []).map(r => r.name);
        }
        if (!emails.length) {
          showToast('這週沒有人需要提醒 🎉');
          return;
        }
        try {
          window.__dashGoto = {
            tab: 'hwremind',
            remind: {
              emails,
              note: plan.note || ''
            }
          };
        } catch (e) {}
        setDashOpen(true);
        showToast(`已選好 ${emails.length} 位（${names.slice(0, 4).join('、')}${names.length > 4 ? '…' : ''}）——到「作業提醒」按預覽，確認再發`);
      })();
      setAskOpen(false);
    } else if (plan.intent === 'stars') {
      /* ⭐ v548：給／扣一位孩子的星星。⚠ 星星是他們在乎的東西，寫之前一定確認一次。 */
      var f = window.askFindStudent && window.askFindStudent(plan.student, askRoster);
      if (!f || !f.email) {
        askStudentMiss(f, plan);
      } else {
        var msg = [`${f.name}：${plan.amount > 0 ? '加' : '扣'} ${Math.abs(plan.amount)} 顆星星`, plan.note ? `原因：${plan.note}` : '', (f.twins || []).length ? `\n⚠ 名單裡有長得很像的名字（${f.twins.join('、')}），確認是 ${f.name} 沒錯。` : '', '\n確定嗎？'].filter(Boolean).join('\n');
        if (window.confirm(msg)) {
          window.addStarEntry(f.email, {
            amount: plan.amount,
            note: plan.note || '（聊天室）',
            name: f.name
          }).then(() => showToast(`${f.name} ${plan.amount > 0 ? '+' : ''}${plan.amount} ⭐ 已記下`)).catch(() => showToast('寫入失敗，星星沒有動。'));
        }
      }
      setAskOpen(false);
    } else if (plan.intent === 'redeem') {
      /* 🎁 v685（Alan：「一句話處理兌換，先問我再執行」）：把學生在商店送來的「待兌換」標成已給他並扣點。
         ⚠ 只處理「已經存在的待兌換」——不會憑空扣星星。
         ⚠ 先把要做的事一條一條列出來（誰、什麼、扣多少、他現在有多少），他按確定才動；取消就什麼都不改。
         ⚠ 一句話指到好幾筆又沒說「全部」→ 不猜，請他說清楚。
         ⚠ 先扣點、再標已給（跟後台按鈕同一個順序）：萬一第二步失敗，頂多「扣了但還顯示待兌換」，不會「標已給卻沒扣」。 */
      setAskOpen(false);
      (async () => {
        var lc = x => String(x || '').trim().toLowerCase();
        var email = '';
        if (plan.student) {
          var _f = plan.email ? {
            email: plan.email,
            name: plan.student
          } : window.askFindStudent && window.askFindStudent(plan.student, askRoster);
          if (!_f || !_f.email) {
            askStudentMiss(_f, plan);
            return;
          }
          email = lc(_f.email);
        }
        var cands = (redeemReqs || []).filter(r => r && r.status === 'pending' && (!email || lc(r.email) === email) && (!plan.item || lc(r.itemName).indexOf(lc(plan.item)) >= 0)).map(r => ({
          ...r
        })); // 複製一份：下面會改價錢，不能動到 state
        if (!cands.length) {
          showToast(redeemReqs.length ? `沒有符合的待兌換（現在在等的是：${redeemReqs.slice(0, 4).map(r => `${r.name || r.email} 的 ${r.itemName}`).join('、')}）` : '目前沒有人在等你兌換 👍');
          return;
        }
        if (!plan.student && !plan.item && !plan.all && cands.length > 1) {
          showToast(`有 ${cands.length} 筆在等你（${cands.slice(0, 4).map(r => r.name || r.email).join('、')}）——說是誰的，或說「全部」`);
          return;
        }
        /* v690：申請上的星星數是學生那邊送來的，扣點以「商店現價」為準（對得到同一個商品才換；對不到就用申請上的）。 */
        var shop = await new Promise(res => {
          var un = null,
            done = false;
          var fin = v => {
            if (done) return;
            done = true;
            try {
              un && un();
            } catch (e) {}
            res(v || []);
          };
          try {
            un = window.subscribeShop ? window.subscribeShop(rows => fin(rows), () => fin([])) : (fin([]), null);
            if (done) {
              try {
                un && un();
              } catch (e) {}
            }
          } catch (e) {
            fin([]);
          }
          setTimeout(() => fin([]), 5000);
        });
        cands.forEach(r => {
          var it = shop.find(x => x && String(x.id) === String(r.itemId));
          var sp = it ? Math.round(Number(it.cost) || 0) : 0;
          r.asked = Number(r.cost);
          if (sp > 0) r.cost = sp;
        });
        /* 查每個人現在有多少星星（只是提醒用；查不到就老實寫「沒查到」，不擋） */
        var balOf = {};
        try {
          var d = await window.askLoadQueryData();
          cands.forEach(r => {
            var nm = ((askRoster || []).find(x => lc(x.email) === lc(r.email)) || {}).name || r.name || '';
            if (!nm) return;
            var ans = window.askQueryAnswer({
              qtype: 'balance',
              student: nm,
              gradeId: ''
            }, {
              roster: askRoster,
              students: d.students,
              gradeData: d.gradeData,
              stars: d.stars,
              redeems: d.redeems,
              currentWeekId: window.dashCurrentWeekId
            });
            var m = /現在有 ([\d,]+)/.exec(ans && ans.head || '');
            if (m) balOf[lc(r.email)] = Number(m[1].replace(/,/g, ''));
          });
        } catch (e) {}
        var lines = cands.map(r => {
          var b = balOf[lc(r.email)];
          var short = b != null && b < r.cost;
          return `・${r.name || r.email}：${r.itemName}　扣 ${Number(r.cost).toLocaleString()}🌟` + (r.asked != null && r.asked !== Number(r.cost) ? `（⚠ 申請上寫 ${r.asked.toLocaleString()}，照商店現價扣）` : '') + (b != null ? `（他現在有 ${b.toLocaleString()}🌟${short ? '，⚠ 不夠' : ''}）` : '（沒查到他的星星）');
        });
        var msg = `要把這 ${cands.length} 筆標成「已給他」，並扣掉星星嗎？\n\n${lines.join('\n')}\n\n` + '會各寫一筆「兌換：商品名」的扣點到他的集點紀錄。\n（按「取消」就什麼都不會改。）';
        if (!window.confirm(msg)) {
          showToast('好，沒有動任何東西。');
          return;
        }
        var okN = 0;
        var failed = [],
          skipped = [];
        for (var r of cands) {
          /* v691：確認的當下到真的動手之間，這筆可能已經被處理或被學生取消——再讀一次，不是申請中就不扣 */
          if (window.isRedeemPending && !(await window.isRedeemPending(r.id))) {
            skipped.push(`${r.name || r.email} 的 ${r.itemName}`);
            continue;
          }
          try {
            await window.addStarEntry(r.email, {
              amount: -Math.abs(Number(r.cost)),
              note: `兌換：${r.itemName}`,
              date: new Date().toISOString().slice(0, 10),
              name: r.name || ''
            });
            await window.setRedeemStatus(r.id, 'done');
            okN++;
          } catch (e) {
            failed.push(`${r.name || r.email} 的 ${r.itemName}`);
          }
        }
        showToast((failed.length ? `${okN} 筆完成；這幾筆沒成功，請到後台「集點」檢查（可能已經扣了星星，不要重複扣）：${failed.join('、')}` : `✅ ${okN} 筆兌換處理好了（已扣點、標成已給他）`) + (skipped.length ? `。這幾筆已經被處理或取消了，所以沒扣：${skipped.join('、')}` : ''));
      })();
    } else if (plan.intent === 'roster') {
      /* 👥 v548 學生名單。三種都先確認；⚠ 停用不是刪除（資料與進度都留著，隨時能恢復）。 */
      var me = String(window._currentUser && window._currentUser.email || '').toLowerCase();
      if (plan.rop === 'add') {
        var exists = (askRoster || []).find(r => String(r.email || '').toLowerCase() === plan.newEmail);
        if (exists) showToast(`${exists.name || plan.newEmail} 已經在名單裡了。`);else {
          var g = plan.gradeId || (window.gradeFromEmail ? window.gradeFromEmail(plan.newEmail) : '') || '';
          if (window.confirm(`新增學生：${plan.student}\n帳號：${plan.newEmail}\n年級：${g ? g.toUpperCase() : '（沒有，之後可以補）'}\n\n確定嗎？`)) {
            window.addRosterStudent(plan.newEmail, plan.student, g, me).then(() => showToast(`已新增 ${plan.student}`)).catch(() => showToast('新增失敗。'));
          }
        }
      } else {
        var _f2 = window.askFindStudent && window.askFindStudent(plan.student, askRoster);
        if (!_f2 || !_f2.email) askStudentMiss(_f2, plan);else {
          var on = plan.rop === 'activate';
          if (window.confirm(`${on ? '恢復' : '停用'} ${_f2.name}？\n\n${on ? '他會重新出現在名單與統計裡。' : '停用不是刪除：進度與星星都留著，隨時可以恢復。\n他不會再出現在名單、課表統計與提醒裡。'}`)) {
            window.setRosterStudentActive(_f2.email, on).then(() => showToast(`${_f2.name} 已${on ? '恢復' : '停用'}`)).catch(() => showToast('沒有成功。'));
          }
        }
      }
      setAskOpen(false);
    } else if (plan.intent === 'unit') {
      /* ✏️ v548 改／刪**單一個**單元。⚠ 要**唯一**符合才動手——同一週常有「測驗（1/4）（2/4）…」，
         他只說「測驗」就刪的話，刪錯一個是救不回來的。 */
      var h = askResolveUnit(askFlatUnits(weekId), plan.group, plan, 'group', '單元');
      if (h) {
        if (plan.op === 'delete') {
          if (window.confirm(`刪掉「${h.item.title}」這一個單元嗎？\n\n學生做過的紀錄會留著，但單元會從這一週消失，救不回來。`)) {
            handleDeleteItem(h.item.id); // 它自己會跳出「復原」提示
          }
        } else if (handleRenameUnit(h.catId, h.item.id, plan.title)) {
          showToast(`改好了：${h.item.title} → ${plan.title}`);
        }
      }
      setAskOpen(false);
    } else if (plan.intent === 'compose') {
      /* 📚 v592：把 v591 的「組合複習」叫出來——只負責**挑好、勾好、開視窗**，
         複製本身走同一份 composeApply，而且最後那一下是他按。
         ⚠ 週次只認這個年級真的有的；groups 有講才篩，沒講就是那幾週的全部。 */
      var wNos = plan.weeks || [];
      var srcIds = wNos.length ? wNos.map(n => askFindWeek(n, true)).filter(Boolean) : weekOrder;
      var target = plan.toWeek ? askFindWeek(plan.toWeek, true) : '__new__';
      if (wNos.length && !srcIds.length) showToast('找不到你說的那幾週。');else if (plan.toWeek && !target) showToast(`找不到第 ${plan.toWeek} 週。`);else {
        var seen = new Set(),
          picks = [];
        var add = (wid, it) => {
          var k = wid + '\u0001' + it.id;
          if (it && it.id && !seen.has(k) && wid !== target) {
            seen.add(k);
            picks.push({
              weekId: wid,
              itemId: it.id
            });
          }
        };
        srcIds.forEach(wid => {
          var wk = weeksRef.current[wid];
          if (!wk) return;
          if ((plan.groups || []).length) {
            plan.groups.forEach(g => {
              var f = window.askBestGroup(wk.items, g, askNorm);
              if (f) f.items.forEach(it => add(wid, it));
            });
          } else Object.keys(wk.items || {}).forEach(cid => (wk.items[cid] || []).forEach(it => add(wid, it)));
        });
        if (!picks.length) showToast('那幾週裡找不到符合的單元。');else {
          setComposeOpen({
            picks,
            target,
            newLabel: target === '__new__' ? plan.title || '' : '',
            group: target === '__new__' ? '' : plan.title || '',
            due: plan.due ? window.askDueDate ? window.askDueDate(plan.due) : '' : ''
          });
          showToast(`已幫你勾好 ${picks.length} 個單元——確認後按「帶過去」`);
        }
      }
    } else if (plan.intent === 'qmove') {
      /* ↔ v592：把 v591 的「搬題目」叫出來。找單元要唯一（多個／打錯字都用「你是說…？」問），
         題號超出範圍就老實說，不要裁掉；開視窗時題目與目的地都先選好，搬還是他按。 */
      var src = askResolveUnit(askFlatUnits(weekId), plan.group, plan, 'group', '單元');
      if (src) {
        var info = window.qmoveInfo(src.item);
        if (!info) showToast(`「${src.item.title}」不是一題一題的題目，沒辦法搬題目。`);else {
          var dw = plan.toWeek ? askFindWeek(plan.toWeek, true) : weekId;
          if (!dw) showToast(`找不到第 ${plan.toWeek} 週。`);else {
            var bad = plan.qall ? [] : (plan.qnums || []).filter(n => n > info.list.length);
            if (bad.length) showToast(`「${src.item.title}」只有 ${info.list.length} 題，沒有第 ${bad.join('、')} 題。`);else {
              var cands = askFlatUnits(dw).filter(x => x.item.id !== src.item.id && window.qmoveCompatible(src.item, x.item));
              var dst = askResolveUnit(cands, plan.toGroup, plan, 'toGroup', '單元');
              if (dst) {
                var sel = plan.qall ? info.list.map((_, i) => i) : Array.from(new Set((plan.qnums || []).map(n => n - 1)));
                setQMoveInit({
                  sel,
                  dw,
                  dstId: dst.item.id,
                  copy: !!plan.copy
                });
                setQMoveFor(src.item);
              }
            }
          }
        }
      }
    } else if (plan.intent === 'timetable') {
      /* 🗓 v547 改固定課表（Alan：「改時間」）。
         ⚠ 這會改到孩子的固定上課時段，所以**一定先問**——而且要把「一起上的還有誰」
           「跟誰撞時間」在按確定之前就講出來。
         ⚠ 只改每週固定的那一堂；「只改這一次」現在做不到，要老實說，不可以偷偷改成固定的。 */
      if (plan.once) {
        showToast('「只改這一次」我還不會——上課紀錄裡有「補課」可以記一次性的課。要改固定課表的話跟我說就好。');
      } else {
        (async () => {
          var found = window.askFindStudent && window.askFindStudent(plan.student, askRoster);
          if (!found || !found.email) {
            askStudentMiss(found, plan);
            return;
          }
          var tt = await new Promise(res => {
            var un = null,
              done = false;
            var fin = v => {
              if (done) return;
              done = true;
              try {
                un && un();
              } catch (e) {}
              res(v);
            };
            try {
              un = window.subscribeTimetable(fin);
              if (done) {
                try {
                  un && un();
                } catch (e) {}
              }
            } catch (e) {
              fin(null);
            }
            setTimeout(() => fin(null), 6000);
          });
          if (!tt || !(tt.slots || []).length) {
            showToast('還沒有固定課表——先到「上課紀錄」貼上課表。');
            return;
          }
          var r = window.ttMoveSlot(tt, {
            email: found.email,
            name: found.name,
            fromDay: plan.fromDay,
            toDay: plan.toDay,
            start: plan.start,
            end: plan.end
          });
          if (r.error) {
            showToast(r.error);
            return;
          }
          if (r.ask) {
            showToast(r.ask);
            return;
          }
          var msg = [`把 ${found.name} 的固定課表：`, `  ${r.before}  →  ${r.after}`, r.others.length ? `\n⚠ 這一堂還有 ${r.others.join('、')} 一起上，他們也會一起改。` : '', r.clash.length ? `\n⚠ 跟這幾堂時間重疊：${r.clash.join('；')}` : '', '\n確定要改嗎？'].filter(Boolean).join('\n');
          if (!window.confirm(msg)) return;
          try {
            await window.saveTimetable(r.tt);
            showToast(`改好了：${found.name} ${r.after}`);
          } catch (e) {
            showToast('存檔失敗，課表沒有改。');
          }
        })();
      }
      setAskOpen(false);
    } else if (plan.intent === 'notify') {
      /* 📢 LINE 公告：把稿子先打好、對象先選好，**送出那一下還是他自己按**。
         ⚠ 這是會直接送到家長手機上的東西，不可以由聊天室替他送出去。 */
      setDashOpen(true);
      try {
        window.__dashGoto = {
          tab: 'notify',
          notify: {
            text: plan.text || '',
            target: plan.target || 'all',
            grade: plan.gradeId || ''
          }
        };
      } catch (e) {}
    } else if (plan.intent === 'review' || plan.intent === 'group') {
      /* 🔁 排複習到別週 ／ 📦 整組操作：先在目前這一週把那一組找出來。
         ⚠ 找不到不要安靜地什麼都不做——把這一週有哪些組列給他看（v500 的教訓：
           「靜靜地少做一半比直接失敗更難發現」）。 */
      var _found2 = askFindGroup(plan.group);
      if (!_found2) {
        var _names2 = askGroupNames();
        var _opts = window.askSuggest ? window.askSuggest(plan.group, _names2.concat(askUnitTitles())) : [];
        if (_opts.length) askChoose(`這一週沒有「${plan.group}」——你是說哪一組？`, _opts, o => runAskPlan({
          ...plan,
          group: o
        }));else showToast(_names2.length ? `這一週沒有「${plan.group}」這一組。有的是：${_names2.slice(0, 4).join('、')}` : '這一週還沒有任何分組。');
      } else if (plan.intent === 'review') {
        setReviewFor({
          catId: _found2.catId,
          name: _found2.name,
          items: _found2.items
        });
      } else if (plan.op === 'again') {
        /* 走「在這一組再出一份」那條既有的路（跟單元列的選單同一個 handler）。 */
        var _ws2 = window.reviewWordsOf && window.reviewWordsOf(_found2.items) || [];
        if (_ws2.length >= 2) {
          var _text = _ws2.map(x => [x.term, x.zh, x.example, x.def].filter(Boolean).join(' - ')).join('\n');
          var _imgs = {};
          _ws2.forEach(x => {
            if (x.imageUrl) _imgs[String(x.term).toLowerCase()] = x.imageUrl;
          });
          setRegenFor({
            catId: _found2.catId,
            name: _found2.name,
            pick: false,
            text: _text,
            images: _imgs,
            have: window.qsKindsInGroup && window.qsKindsInGroup(_found2.items) || []
          });
          setQuickSetOpen(true);
        } else {
          setRegenFor({
            catId: _found2.catId,
            name: _found2.name,
            pick: true
          });
        }
      } else if (plan.op === 'rename') {
        /* v544：改名字（跟單元列的「✏️ 改名字…」走同一個 handler）。
           ⚠ 他沒講新名字就不要自己取一個。 */
        var b = String(plan.title || '').trim();
        if (!b) showToast(`「${_found2.name}」要改叫什麼？跟我說新名字就好。`);else handleRenameGroup(_found2.catId, _found2.name, b);
      } else if (plan.op === 'recat') {
        /* v570：整組換類別（「把 Barbed Wire Baseball 移到中師單字」）。
           ⚠ 他沒講搬去哪一類就問，不要自己挑；目標類別必須是這個年級真的有的。 */
        var _to = activeCategories.find(c => c.id === plan.toCat);
        if (!_to) showToast('要搬到哪一類？外師單字、中師單字、文法、字彙學習、閱讀寫作、綜合考卷，跟我說一個就好。');else if (_to.id === _found2.catId) showToast(`「${_found2.name}」本來就在「${_to.titleZh || _to.title}」了。`);else handleMoveGroupCat(_found2.catId, _found2.name, _found2.items.map(it => it.id), _to.id);
      } else if (plan.op === 'delete') {
        /* 🔴 唯一一件會把東西丟掉的事——一定要他自己按下去確認。
           聊天室打錯一個字就刪掉一整組，那是救不回來的。 */
        if (window.confirm(`要刪掉「${_found2.name}」這一組的 ${_found2.items.length} 個單元嗎？這個動作救不回來。`)) {
          handleDeleteItems(_found2.items.map(it => it.id));
        }
      } else {
        /* copy（沿用到別週）／ move（搬過去）：要知道搬去哪一週。
           ⚠ 他沒講週次就不要自己挑一個——把可以選的列給他。 */
        var _target = askFindWeek(plan.toWeek);
        if (!_target) {
          showToast(plan.toWeek ? `找不到第 ${plan.toWeek} 週。` : '要沿用到第幾週？跟我說週次就好。');
        } else {
          handleCopyGroupToWeeks(_found2.catId, _found2.items, [_target], plan.due ? window.askDueDate ? window.askDueDate(plan.due) : '' : '', plan.op === 'move');
          showToast(`${plan.op === 'move' ? '已搬到' : '已沿用到'}${weeksRef.current[_target] && weeksRef.current[_target].label || _target}`);
        }
      }
    }
    setAskOpen(false);
  };
  var handleAddBuiltItems = (list, cat, dueDate) => {
    /* ⚠ _warn 是給聊天室畫面看的校稿提醒，不可以跟著寫進課程資料。 */
    var items = (list || []).filter(Boolean).map(({
      _warn,
      ...it
    }) => it);
    if (!items.length) {
      showToast('沒有東西可以存');
      return false;
    }
    /* v765：蓋上作者（跟閱讀出題一樣）——沒蓋的話「我的單元」看不到自己剛拍的考卷 */
    var me = (user && user.email || '').toLowerCase();
    if (me) items.forEach(it => {
      if (!it.owner) it.owner = me;
    });
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    if (!w[weekId]) {
      showToast('請先選一個週次');
      return false;
    }
    if (!w[weekId].items) w[weekId].items = {};
    if (!Array.isArray(w[weekId].items[cat])) w[weekId].items[cat] = [];
    w[weekId].items[cat] = w[weekId].items[cat].concat(items);
    /* 📌 v521：出完順手指派——跟 handleQuickSet 寫同一個地方（week.homework），
       不要另外發明一種存法。 */
    var note = '';
    if (dueDate) {
      if (!w[weekId].homework) w[weekId].homework = {};
      items.forEach(it => {
        w[weekId].homework[it.id] = {
          dueDate
        };
      });
      note = ` · 已設為作業（${dueDate} 到期）`;
    }
    setWeeks(w);
    saveWeeksSafe(w);
    setOpenCat(cat);
    showToast(`建立了 ${items.length} 個單元${note}`);
  };

  /* v382: 時態出題完成 → 建立成多個單元（Type A→type-answer、Type B→cloze），
     全部丟進「該時態」那個分類底下，並掛同一個 group。 */
  /* v386: 閱讀理解出題完成 → 建立 1~4 個單元（選擇題 / 閱讀技巧題 / 閱讀技巧活動 / 閱讀簡答），
     全部掛同一個 group（＝文章標題），順序交給 QM_TYPE_ORDER 排。
     指派的兩條路跟 handleQuickSet 一樣：學期年級用 week.homework，暑假用 summer_meta。 */
  var handleReadingCreate = ({
    title,
    cat,
    passage,
    mcq,
    sa,
    blocks,
    skillQs,
    background,
    assign,
    prebuilt,
    toWeek
  }) => {
    var wid = toWeek || weekId; // v834
    // v415: skillQs ＝ 閱讀技巧題（多一個 quiz 單元）
    // v428: ✏️ 出文法也走這裡（prebuilt＝已經建好的單元）——存檔、作業期限、指派的邏輯一模一樣
    // v436：background＝讀之前的互動式背景知識（會變成一個 lesson 單元，其他單元要學完才解鎖）
    var items = prebuilt || window.rcBuildItems({
      title,
      passage,
      mcq,
      sa,
      blocks,
      skillQs,
      background
    });
    if (!items.length) {
      showToast('沒有可以建立的題目');
      return false;
    }
    // 蓋上作者：後台「只看我的」會依 owner 篩，沒蓋的話老師看不到自己剛生的單元
    var me = (user && user.email || '').toLowerCase();
    if (me) items.forEach(it => {
      it.owner = me;
    });
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    if (!w[wid]) {
      showToast('找不到要放的那一週，請重新選一次');
      return false;
    }
    if (!w[wid].items) w[wid].items = {};
    if (!Array.isArray(w[wid].items[cat])) w[wid].items[cat] = [];
    w[wid].items[cat] = w[wid].items[cat].concat(items);
    var note = '';
    if (assign && assign.dueDate) {
      if (!w[wid].homework) w[wid].homework = {};
      items.forEach(it => {
        w[wid].homework[it.id] = {
          dueDate: assign.dueDate
        };
      });
      note = ` · 已設為作業（${assign.dueDate} 到期）`;
    }
    setWeeks(w);
    saveWeeksSafe(w);
    if (assign && assign.students && assign.students.length && window.saveSummerStudent) {
      var suffix = String(wid).split('-').pop();
      var metaNow = summerMetaRef.current && summerMetaRef.current.students || {};
      Promise.all(assign.students.map(email => {
        var key = String(email).toLowerCase();
        var prev = metaNow[key] || {
          name: '',
          weeks: {}
        };
        var weeksMap = {
          ...(prev.weeks || {})
        };
        var have = Array.isArray(weeksMap[suffix]) ? weeksMap[suffix] : [];
        weeksMap[suffix] = have.concat(items.map(it => it.id).filter(id => have.indexOf(id) < 0));
        return window.saveSummerStudent(key, {
          ...prev,
          weeks: weeksMap
        });
      })).then(() => showToast(`已指派給 ${assign.students.length} 位學生`)).catch(() => showToast('指派失敗，請到後台再指派一次'));
      note = ' · 指派中…';
    }
    setRcGenOpen(false);
    setGnGenOpen(false);
    if (wid === weekId) setOpenCat(cat);
    var names = items.map(it => it.type === 'type-answer' ? it.variant === 'translate' ? '中翻英' : '填空' : {
      quiz: '選擇題',
      'reading-skill': '閱讀技巧',
      'short-answer': '閱讀簡答',
      lesson: '互動教學'
    }[it.type] || it.type).join('、');
    showToast(`建立了 ${items.length} 個單元 · ${names}${wid === weekId ? '' : ` · 放到「${w[wid].label || wid}」`}${note}`);
  };

  // v428: ✏️ 出文法
  var handleGrammarNotesCreate = payload => {
    var items = window.gnBuildItems(payload);
    return handleReadingCreate({
      cat: payload.cat,
      assign: payload.assign,
      toWeek: payload.toWeek,
      prebuilt: items
    });
  };
  var handleGrammarCreate = payload => {
    var items = window.grBuildItems(payload);
    if (!items.length) {
      setGrGenOpen(false);
      return false;
    }
    var cat = payload.tense; // 分類 id 就是 t1~t5
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    if (!w[weekId]) {
      showToast('找不到題庫週次');
      return false;
    }
    if (!w[weekId].items) w[weekId].items = {};
    if (!Array.isArray(w[weekId].items[cat])) w[weekId].items[cat] = [];
    w[weekId].items[cat] = w[weekId].items[cat].concat(items);
    setWeeks(w);
    saveWeeksSafe(w);
    setGrGenOpen(false);
    setOpenCat(cat);
    var nA = items.filter(i => i.type === 'type-answer').length;
    var nB = items.filter(i => i.type === 'cloze').length;
    showToast(`建立了 ${items.length} 個單元 · 單句 ${nA} 組、短文 ${nB} 篇`);
  };
  var handleAddItem = (catId, assignEmail, groupOptions) => {
    // Pre-generate final ID so the PDF storage path is stable before save.
    // Include random suffix to avoid collisions if called rapidly.
    var newId = catId[0] + Date.now() + Math.random().toString(36).slice(2, 6);
    setEditorCat(catId);
    setEditorAssign(assignEmail || null); // v351: 篩選到某位學生時出的題目 → 存檔後直接指派給他
    // v374(#5): 分組選單只列「目前畫面上看得到的」分組——在某位學生底下出題時，
    //           就只會出現他有的那幾組，不用從全班所有分組裡面找
    setEditorGroups(Array.isArray(groupOptions) ? groupOptions : null);
    setEditorDraft({
      id: newId,
      _isNew: true,
      type: "flashcard",
      // v306: 原本預設 quizlet（已下架、學生看不到）→ 改成會顯示的單字卡
      title: "",
      zh: "",
      duration: "",
      url: "",
      embed: "",
      body: ""
    });
    setEditorOpen(true);
  };
  var handleEditItem = (item, wid) => {
    var src = wid && weeks[wid] || week;
    var catId = Object.keys(src.items).find(k => (src.items[k] || []).some(it => it.id === item.id));
    if (!catId) return;
    setEditorWk(src === week ? null : wid);
    setEditorCat(catId);
    setEditorAssign(null); // 編輯既有單元不動指派（要改指派用單元列的 👤）
    setEditorGroups(null); // 編輯既有單元＝列出整個分類的分組（不限縮）
    setEditorDraft({
      ...item
    });
    setEditorOpen(true);
  };
  var handleSaveItem = form => {
    /* v407：__side ＝「順便一起建立的別種單元」。目前只有一個來源——
       分段閱讀的 🤖 AI 自動出題勾了「閱讀技巧」，而閱讀技巧是另一個 type，
       塞不進 grSegments/grFinal。⚠ 一定要在這裡解構掉，不然會被存進 Firestore。 */
    var {
      _isNew,
      __side,
      ...cleanForm
    } = form;
    var isNew = !!_isNew;
    // v339: 多位老師共用題庫——記下是誰建立的，側欄才能「只看我的單元」。
    // 舊資料沒有 owner，一律視為擁有者(Alan)的。
    if (isNew && !cleanForm.owner) {
      var me = window._currentUser && window._currentUser.email;
      if (me) cleanForm.owner = String(me).toLowerCase();
    }
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var wkId = editorWk || weekId; // v839：存回它原本那一週
    if (!w[wkId]) {
      if (editorWk) {
        showToast('那一週已經不在了，沒有存。');
        return;
      }
      w[wkId] = {
        ...week,
        items: {
          vocab: [],
          grammar: [],
          word: [],
          reading: []
        }
      };
    }
    var list = w[wkId].items[editorCat] || [];
    var saved = isNew ? [...list, cleanForm] : list.map(it => it.id === cleanForm.id ? cleanForm : it);
    /* 附帶單元接在本體後面，owner 跟著本體走（側欄的「只看我的單元」才篩得到）。
       id 撞到就不加——重複 id 會讓側欄與作答進度整個對不上。 */
    var side = (Array.isArray(__side) ? __side : []).filter(x => x && x.id && x.type).filter(x => !saved.some(it => it.id === x.id)).map(x => cleanForm.owner && !x.owner ? {
      ...x,
      owner: cleanForm.owner
    } : x);
    w[wkId].items[editorCat] = saved.concat(side);
    /* v637：雲端還沒準備好就整個停下來——編輯器不關、草稿不清、也不跳「已存檔」。
       草稿等雲端真的寫成功才清（存失敗了，內容還留在草稿裡）。 */
    var savedWeekId = wkId,
      savedFormId = cleanForm.id;
    if (!saveWeeksSafe(w, () => {
      try {
        window.edDraftClear && window.edDraftClear(savedWeekId, savedFormId);
      } catch (e) {}
    })) return;
    setWeeks(w);
    setEditorOpen(false);
    // v351: 在某位學生的篩選底下出的新題目 → 直接寫進他的暑假發派清單，
    //       存完就出現在他的篩選（也就是他的任務）底下，不必再勾一次 👤。
    var assignedName = '';
    if (isNew && editorAssign && String(weekId || '').startsWith('sl') && window.saveSummerStudent) {
      var email = String(editorAssign).toLowerCase();
      var sfx = window.summerWeekSuffix ? window.summerWeekSuffix(weekId) : String(weekId).split('-').pop();
      var plan = (summerMeta.students || {})[email] || {};
      var weeksPlan = {
        ...(plan.weeks || {})
      };
      var cur = new Set(weeksPlan[sfx] || []);
      cur.add(cleanForm.id);
      weeksPlan[sfx] = Array.from(cur);
      assignedName = _englishName(plan.name || '') || email.split('@')[0];
      Promise.resolve(window.saveSummerStudent(email, {
        ...plan,
        name: plan.name || '',
        weeks: weeksPlan
      })).catch(() => showToast(`指派給 ${assignedName} 失敗——請用單元列的 👤 再試一次`));
    }
    setEditorAssign(null);
    // v360: 新出的單元在暑假題庫 → 直接把「指派給哪些學生」打開，一次勾多人
    if (isNew && String(weekId || '').startsWith('sl') && window.isAdminUser && window.isAdminUser(window._currentUser)) {
      setAssignAfterSave(cleanForm.id);
    }
    var nSide = side.length; // 用真的加進去的數量，不是 __side 的長度（重存時會被去重擋掉）
    showToast(nSide ? `另外建立了 ${nSide} 個附帶單元` : isNew ? assignedName ? `新增了單元，指派給 ${assignedName}` : "新增了單元" : "改好了");
  };

  // v360: 依「完整的 id 順序」重排單元——群組內互換、整組上下移都走這裡。
  //       只接受「完整排列」（跟現有清單同一組 id），避免篩選中的畫面把沒列到的單元弄丟。
  var handleReorderItems = (catId, orderedIds) => {
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var list = w[weekId]?.items?.[catId];
    if (!list || !Array.isArray(orderedIds)) return;
    var byId = new Map(list.map(it => [it.id, it]));
    if (orderedIds.length !== list.length || orderedIds.some(id => !byId.has(id))) return; // 不是完整排列＝不動
    w[weekId].items[catId] = orderedIds.map(id => byId.get(id));
    setWeeks(w);
    saveWeeksSafe(w);
  };

  // v364: 依單元名稱（Unit 21、Unit 22…）自動把文章跟同名的單字卡配對，一次配完整個分類
  var unitKeyOf = it => {
    var m = String(it && (it.group || it.title) || '').match(/unit\s*0*(\d+)/i);
    return m ? 'u' + m[1] : null;
  };
  var handleAutoLinkFlashcards = catId => {
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var wk = w[weekId];
    if (!wk) return;
    var all = Object.values(wk.items || {}).flat();
    var fcByKey = new Map();
    all.filter(it => it.type === 'flashcard' && (it.cards || []).length > 0).forEach(f => {
      var k = unitKeyOf(f);
      if (k && !fcByKey.has(k)) fcByKey.set(k, f);
    });
    // ⚠ 只靠 Unit 編號配對會出事：實際資料裡「Unit 21 食物鏈」的文章會配到「Unit 21 固體液體」
    //   的單字卡（兩套教材都用 Unit 編號）。所以一律先把配對結果攤開來讓老師確認再寫。
    var pairs = [],
      miss = [];
    (wk.items[catId] || []).forEach(it => {
      if (it.type !== 'guided-reading') return;
      var k = unitKeyOf(it);
      var fc = k ? fcByKey.get(k) : null;
      if (!fc) {
        miss.push(it.title || it.id);
        return;
      }
      if (it.linkedFlashcardId === fc.id) return; // 已經是這張了
      pairs.push({
        it,
        fc
      });
    });
    if (!pairs.length) {
      showToast(miss.length ? '找不到同編號的單字卡（單元名稱要含 Unit 數字）' : '都已經配對好了');
      return;
    }
    var lines = pairs.map(p => `・${p.it.title || p.it.id}\n    → ${p.fc.title || p.fc.id}`).join('\n');
    if (!confirm(`依 Unit 編號找到 ${pairs.length} 組配對，請先確認主題對不對：\n\n${lines}\n\n` + (miss.length ? `（${miss.length} 篇沒有 Unit 編號，會略過）\n\n` : '') + `⚠️ 編號一樣不代表內容一樣——不對的話按取消，改用每篇自己選。\n確定要綁定嗎？`)) return;
    pairs.forEach(p => {
      p.it.linkedFlashcardId = p.fc.id;
    });
    setWeeks(w);
    saveWeeksSafe(w);
    showToast(`已配對 ${pairs.length} 篇文章`);
  };

  // v367: 群組層級的參考資料——一個群組（例：Grandma and the great gourd）最上面
  //        可以掛文章的 YouTube／檔案／說明，底下的選擇題、手寫題、reading skill 共用。
  //        存在 week.groupRes，key = `分類::群組名`（同名群組可能同時存在不同分類）。
  var groupResKey = (catId, group) => `${catId}::${String(group || '').trim()}`;
  var handleSaveGroupRes = (catId, group, patch) => {
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var wk = w[weekId];
    if (!wk) return;
    if (!wk.groupRes) wk.groupRes = {};
    var k = groupResKey(catId, group);
    var next = {
      ...(wk.groupRes[k] || {}),
      ...patch
    };
    // 三個欄位都空了就整筆刪掉，不要留空殼
    if (!next.yt && !next.fileUrl && !String(next.note || '').trim()) delete wk.groupRes[k];else wk.groupRes[k] = next;
    setWeeks(w);
    saveWeeksSafe(w);
  };

  /* v544（Alan：「群組缺少一個功能 就是改名字」）
     他合併了 6 組，組名變成六個名字串在一起，連單元標題都是那一長串。
     ⚠ 要一起搬的有三樣：單元的 group、單元的 title、以及**群組的參考資料**
       （groupRes 的 key 是 `分類::組名`——不搬的話 📎 參考資料會整個消失，而且不報錯）。 */
  /* v570（Alan：「把原本外師的單字轉移到中師的底下」）：整組換類別。
     ⚠ 只動「放在哪一類」：單元 id 不變 → 進度（weekId_itemId）、作業日期、requires／linked 全都跟著，
       不用搬。📎 參考資料（groupRes）是用「類別::組名」當 key 的，要一起換 key。
     ⚠ 目標類別已經有同名的一組 → 會併成一組（側欄靠 group 歸戶），先問一句。 */
  var handleMoveGroupCat = (fromCat, groupName, itemIds, toCat) => {
    var ids = new Set((itemIds || []).filter(Boolean));
    if (!ids.size || !fromCat || !toCat || fromCat === toCat) return;
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var wk = w[weekId];
    if (!wk || !wk.items || !Array.isArray(wk.items[fromCat])) {
      showToast('找不到那一組');
      return;
    }
    var moving = wk.items[fromCat].filter(it => it && ids.has(it.id));
    if (!moving.length) {
      showToast('找不到那一組');
      return;
    }
    var gname = String(groupName || '').trim();
    var clash = gname && Array.isArray(wk.items[toCat]) && wk.items[toCat].some(it => it && String(it.group || '').trim() === gname);
    if (clash && !confirm(`「${(activeCategories.find(c => c.id === toCat) || {}).titleZh || toCat}」裡已經有一組叫「${gname}」了。\n\n搬過去會跟它變成同一組，確定嗎？`)) return;
    window.moveGroupCatInWeek(wk, fromCat, [...ids], toCat, gname, groupResKey);
    setWeeks(w);
    saveWeeksSafe(w);
    var toZh = (activeCategories.find(c => c.id === toCat) || {}).titleZh || toCat;
    setOpenCat(toCat);
    showToast(`已把「${gname || moving[0].title}」${moving.length} 個單元搬到「${toZh}」`);
  };
  var handleRenameGroup = (catId, oldName, newName) => {
    var a = String(oldName || '').trim(),
      b = String(newName || '').trim();
    if (!a || !b || a === b) return;
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var wk = w[weekId];
    if (!wk || !wk.items || !Array.isArray(wk.items[catId])) return;
    /* ⚠ 同一週已經有同名的另一組＝兩組會被合在一起（側欄靠 group 歸戶）。
       那不一定是他要的，所以先問一句。 */
    var clash = wk.items[catId].some(it => it && String(it.group || '').trim() === b);
    if (clash && !confirm(`這一週已經有一組叫「${b}」了。\n\n改下去兩組會變成同一組，確定嗎？`)) return;
    var mine = wk.items[catId].filter(it => it && String(it.group || '').trim() === a);
    var res = window.renameGroupItems(mine, a, b);
    var byId = new Map(res.items.map(it => [it.id, it]));
    wk.items[catId] = wk.items[catId].map(it => byId.get(it && it.id) || it);
    /* 📎 參考資料跟著搬 */
    if (wk.groupRes) {
      var from = groupResKey(catId, a),
        to = groupResKey(catId, b);
      if (wk.groupRes[from]) {
        wk.groupRes[to] = {
          ...(wk.groupRes[to] || {}),
          ...wk.groupRes[from]
        };
        delete wk.groupRes[from];
      }
    }
    setWeeks(w);
    saveWeeksSafe(w);
    showToast(res.kept ? `改好了：${res.n} 個單元跟著改名，${res.kept} 個你自己取過名字的沒有動` : `改好了：${res.items.length} 個單元都改成「${b}」`);
  };

  /* v548 只改**一個**單元的標題（聊天室「把測驗（2/4）改名叫…」）。
     ⚠ 只動 title，不動 group——它還是留在原本那一組。 */
  var handleRenameUnit = (catId, itemId, newTitle) => {
    var b = String(newTitle || '').trim();
    if (!b) return false;
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var list = w[weekId] && w[weekId].items && w[weekId].items[catId];
    var it = Array.isArray(list) && list.find(x => x && x.id === itemId);
    if (!it) return false;
    it.title = b;
    setWeeks(w);
    saveWeeksSafe(w);
    return true;
  };
  var handleMoveItem = (catId, itemId, dir) => {
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var list = w[weekId]?.items?.[catId];
    if (!list) return;
    var i = list.findIndex(it => it.id === itemId);
    var j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setWeeks(w);
    saveWeeksSafe(w);
  };
  var handleMoveTypeGroup = (catId, type, dir) => {
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var list = w[weekId]?.items?.[catId];
    if (!list) return;
    var seenTypes = [];
    list.forEach(it => {
      if (!seenTypes.includes(it.type)) seenTypes.push(it.type);
    });
    var ti = seenTypes.indexOf(type);
    var si = ti + dir;
    if (ti < 0 || si < 0 || si >= seenTypes.length) return;
    [seenTypes[ti], seenTypes[si]] = [seenTypes[si], seenTypes[ti]];
    var byType = {};
    list.forEach(it => {
      (byType[it.type] = byType[it.type] || []).push(it);
    });
    w[weekId].items[catId] = seenTypes.flatMap(t => byType[t] || []);
    setWeeks(w);
    saveWeeksSafe(w);
  };

  /* v477：把「從某一週拿掉這些單元」抽出來——刪掉整組、搬到別週都要做同一件事。
     🔴 v460（Alan：「家長說作業都做完了，為什麼還在傳未交提醒」）：
       單元拿掉了，homework 裡那一筆 id 要一起拿掉，不然會變成孤兒。
       網站自己到處都會略過這種孤兒（學生看不到、點不進去），所以在網站上完全看不出問題，
       但 LINE 的作業提醒是照 homework 清單算的 → 變成學生**永遠做不掉**的作業，天天催。
       2026-09-29 查線上資料：六個年級共有 38 份這種幽靈（G1 的 34 份裡有 21 份是）。
     ⚠ 只改傳進來的那一週，不存檔——呼叫端做完自己的事再一起存一次。 */
  var stripItemsFrom = (wk, ids) => {
    if (!wk || !wk.items || !ids || !ids.size) return;
    Object.keys(wk.items).forEach(k => {
      wk.items[k] = (wk.items[k] || []).filter(it => !ids.has(it.id));
    });
    ids.forEach(id => {
      if (wk.homework && wk.homework[id]) delete wk.homework[id];
    });
    // 別的單元若「需要先學完這一個」，那個鎖也要解掉（不然學生被一個不存在的教學卡鎖住）
    Object.keys(wk.items).forEach(k => {
      (wk.items[k] || []).forEach(it => {
        if (it && ids.has(it.requires)) delete it.requires;
        if (it && ids.has(it.linkedFlashcardId)) delete it.linkedFlashcardId;
      });
    });
  };

  /* v474：整組刪掉也走這裡（Alan：「整組無法直接刪掉」）。
     ⚠ 不要寫成「迴圈呼叫 handleDeleteItem」——那會存 N 次，
       而且每次都重讀 weeksRef，中間的 setWeeks 還沒生效就會互相蓋掉。
       同一份清理邏輯只留一份，一次處理完再存一次。 */
  var handleDeleteItems = (itemIds, wid = weekId) => {
    var ids = new Set((itemIds || []).filter(Boolean));
    if (!ids.size) return;
    var snap = window.trashSnapshotUnits(weeksRef.current, wid, Array.from(ids)); // v593：先拍快照，再刪
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    stripItemsFrom(w[wid], ids); // 單元＋孤兒作業＋別人指向它的鎖，一起清
    setWeeks(w);
    saveWeeksSafe(w);
    setEditorOpen(false);
    keepInTrash(snap, ids.size > 1 ? `已刪掉 ${ids.size} 個單元` : '已刪掉');
  };
  var handleDeleteItem = itemId => handleDeleteItems([itemId]);

  /* ══ 🗑 v593 垃圾桶 ══════════════════════════════════════════════
     刪除的兩個出口（handleDeleteItems／handleDeleteWeek）都先拍快照再刪，
     所以單元的垃圾桶鈕、整組刪、聊天室刪、刪整週**全部**都救得回來。
     ⚠ 復原的提示用記憶體裡那份快照（不必等雲端）；垃圾桶清單才讀雲端。
     ⚠ 快照存不進雲端要講出來，不可以讓他以為救得回來。 */
  var keepInTrash = (snap, msg) => {
    if (!snap) {
      showToast(msg);
      return;
    }
    showUndoToast(msg, () => restoreFromTrash(snap));
    window.trashPush(grade, snap).then(() => setTrashList(null), () => {
      showToast('⚠ 已刪掉，但垃圾桶沒存到——現在的「復原」按鈕還有效，重新整理就沒了。');
    });
  };
  var restoreFromTrash = entry => {
    if (!entry || !entry.data) return false;
    if (entry.kind === 'week') {
      var r = window.trashRestoreWeek(weeksRef.current, weekOrder, entry);
      if (!r.ok) {
        showToast(r.error === 'exists' ? '那一週已經在了。' : '這筆資料壞掉了，救不回來。');
        return false;
      }
      setWeeks(r.weeks);
      setWeekOrder(r.order);
      saveWeeksSafe(r.weeks);
      window.saveWeekOrder(r.order);
      showToast(`「${entry.label}」整週救回來了 ✓`);
    } else {
      var _r6 = window.trashRestoreUnits(weeksRef.current, entry);
      if (!_r6.ok) {
        showToast(_r6.error === 'noweek' ? `原本那一週（${entry.weekLabel}）已經不在了，先把那一週救回來。` : _r6.error === 'already' ? '這些單元已經在原本那一週了。' : '救不回來。');
        return false;
      }
      setWeeks(_r6.weeks);
      saveWeeksSafe(_r6.weeks);
      showToast(`救回來了：${_r6.restored} 個單元${_r6.skipped ? `（${_r6.skipped} 個本來就在）` : ''} ✓`);
    }
    window.trashRemove(grade, entry.id).then(() => {}, () => {});
    setTrashList(l => (l || []).filter(e => e.id !== entry.id));
    return true;
  };
  var openTrash = () => {
    setTrashOpen(true);
    window.trashLoad(grade).then(setTrashList, () => setTrashList([]));
  };

  // ── Homework handler ────────────────────────────────────
  var handleSetHomework = (itemId, hwData) => {
    // hwData = { dueDate: 'YYYY-MM-DD' } to set, null to remove
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    if (!w[weekId]) return;
    if (!w[weekId].homework) w[weekId].homework = {};
    if (hwData) w[weekId].homework[itemId] = hwData;else delete w[weekId].homework[itemId];
    setWeeks(w);
    saveWeeksSafe(w);
    showToast(hwData ? "設定作業 ✓" : "取消作業");
  };

  /* v454（Alan：「我只能一個一個去改日期…希望可以一整包一起去改」）：
     一次設／取消一整組的截止日——只寫一次 Firestore（一個一個設會存 N 次）。 */
  var handleSetHomeworkMany = (itemIds, hwData) => {
    var ids = (itemIds || []).filter(Boolean);
    if (!ids.length) return;
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    if (!w[weekId]) return;
    if (!w[weekId].homework) w[weekId].homework = {};
    ids.forEach(id => {
      if (hwData) w[weekId].homework[id] = hwData;else delete w[weekId].homework[id];
    });
    setWeeks(w);
    saveWeeksSafe(w);
    showToast(hwData ? `${ids.length} 個單元都設成作業 ✓` : `${ids.length} 個單元取消作業`);
  };

  /* v454：整組沿用到其他週（Alan：「功課要延續到下週當功課」）——
     一次把整組複製過去，dueDate 有值的話在目標週也直接設成作業。 */
  /* v466（Alan：「我想製作一個複習的方式，但題目我又要重新生成」）：
     同一批單字重出一份新題目 → 寫進目標週，組名加「· 複習」。
     ⚠ 單字卡是**照抄**原本那一張（Alan：「單字卡當然不用再換」），
       但 id 要換新的，不然跟原本那一週同 id，學生做完會互相蓋掉進度。 */
  var handleCreateReview = ({
    targetWeekId,
    catId,
    groupName,
    words,
    ai,
    story,
    stories,
    sense,
    kinds,
    dueDate,
    grammar,
    topic
  }) => {
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    if (!w[targetWeekId]) {
      showToast('找不到那一週');
      return;
    }
    var title = `${groupName} · 複習`;
    /* v469：文法的複習走 gnBuildItems。
       ⚠ lesson 傳 null＝不重出互動教學（那一課教的東西沒變），
         所以也不會有 requires，學生進去就能直接練。 */
    var built = grammar ? window.gnBuildItems({
      title,
      topic,
      srcNotes: '',
      lesson: null,
      mcq: grammar.mcq,
      fill: grammar.fill,
      tr: grammar.tr,
      rw: grammar.rw,
      write: grammar.write,
      tf: grammar.tf,
      ord: grammar.ord,
      edit: grammar.edit,
      diag: grammar.diag,
      circle: grammar.circle,
      sort: grammar.sort,
      circleSets: grammar.circleSets,
      sortSets: grammar.sortSets,
      caseMatters: grammar.caseMatters
    }) : window.qsBuildItems({
      words,
      title,
      kinds,
      ai,
      story,
      stories,
      sense
    }); // v473：字義選擇也要傳下去／v542：短文好幾篇
    if (!built.length) {
      showToast('沒有產生任何單元');
      return;
    }
    if (!w[targetWeekId].items) w[targetWeekId].items = {
      vocab: [],
      grammar: [],
      word: [],
      reading: []
    };
    if (!w[targetWeekId].items[catId]) w[targetWeekId].items[catId] = [];
    if (dueDate && !w[targetWeekId].homework) w[targetWeekId].homework = {};
    var taken = new Set(Object.values(w[targetWeekId].items).flat().map(it => it.id));
    built.forEach(it => {
      var id = it.id,
        n = 2;
      while (taken.has(id)) {
        id = `${it.id}-${n}`;
        n++;
      }
      taken.add(id);
      w[targetWeekId].items[catId].push({
        ...it,
        id
      });
      if (dueDate) w[targetWeekId].homework[id] = {
        dueDate
      };
    });
    setWeeks(w);
    saveWeeksSafe(w);
    setReviewFor(null);
    showToast(`已排 ${built.length} 個複習單元到「${w[targetWeekId].label || targetWeekId}」${dueDate ? '，並設成作業' : ''} ✓`);
  };

  /* v477（Alan：「我出錯 week 了，我想整組調整到 week6」）：
     本來只有「沿用」＝複製一份過去、原本那一週照樣留著。
     加上 move＝搬過去（複製完把原本那一週的拿掉）。
     ⚠ 一定要在同一個 w 上做完再存一次——分成兩次存的話，
       中間 setWeeks 還沒生效就會互相蓋掉（v474 已經踩過）。 */
  var handleCopyGroupToWeeks = (catId, items, targetWeekIds, dueDate, move) => {
    var list = (items || []).filter(x => x && x.id);
    if (!list.length || !(targetWeekIds || []).length) return;
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var copied = 0,
      weeksTouched = 0;
    targetWeekIds.forEach(tw => {
      if (!w[tw]) return;
      if (!w[tw].items) w[tw].items = {
        vocab: [],
        grammar: [],
        word: [],
        reading: []
      };
      if (!w[tw].items[catId]) w[tw].items[catId] = [];
      if (dueDate && !w[tw].homework) w[tw].homework = {};
      var any = false;
      list.forEach(item => {
        var taken = new Set(Object.values(w[tw].items).flat().map(it => it.id));
        var id = item.id,
          n = 2;
        while (taken.has(id)) {
          id = `${item.id}-${n}`;
          n++;
        }
        var clone = JSON.parse(JSON.stringify(item));
        clone.id = id;
        /* ⚠ 組內互相指向的 id（教學卡的鎖 requires、單字卡的 linkedFlashcardId）
           要跟著換成複製後的新 id，不然到了新的一週會鎖著一個不存在的單元。 */
        clone.__oldId = item.id;
        w[tw].items[catId].push(clone);
        if (dueDate) w[tw].homework[id] = {
          dueDate
        };
        copied++;
        any = true;
      });
      // 第二輪：把 requires／linkedFlashcardId 對到這一週的新 id
      var map = {};
      w[tw].items[catId].forEach(it => {
        if (it.__oldId) map[it.__oldId] = it.id;
      });
      w[tw].items[catId].forEach(it => {
        if (!it.__oldId) return;
        if (it.requires && map[it.requires]) it.requires = map[it.requires];
        if (it.linkedFlashcardId && map[it.linkedFlashcardId]) it.linkedFlashcardId = map[it.linkedFlashcardId];
        delete it.__oldId;
      });
      if (any) weeksTouched++;
    });
    if (!copied) {
      showToast('沒有可沿用的週');
      return;
    }
    if (move) stripItemsFrom(w[weekId], new Set(list.map(it => it.id)));
    setWeeks(w);
    saveWeeksSafe(w);
    var toLabel = w[targetWeekIds[0]] && (w[targetWeekIds[0]].label || targetWeekIds[0]) || targetWeekIds[0];
    showToast(move ? `整組 ${list.length} 個單元已搬到「${toLabel}」✓` : `整組 ${list.length} 個單元已沿用到 ${weeksTouched} 週${dueDate ? '，並設成作業' : ''} ✓`);
  };

  /* ══ v591：搬單題／跨週挑單元（邏輯在 data.js 的 qmoveApply／composeApply，有測試）══
     ⚠ 都是「算出新的 weeks → 存一次」。新增一週時，週次本身與內容要一起存，
       不要先 handleAddWeek 再複製——兩次存會互相蓋掉（v474 踩過）。 */
  var handleQuestionMove = args => {
    var res = window.qmoveApply(weeksRef.current, args);
    if (!res.ok) return res;
    setWeeks(res.weeks);
    saveWeeksSafe(res.weeks);
    showToast(`${args.copy ? '已複製' : '已搬'} ${res.moved} 題 ✓`);
    setQMoveFor(null);
    setQMoveInit(null);
    return res;
  };
  var handleCompose = ({
    picks,
    target,
    newLabel,
    group,
    dueDate
  }) => {
    var base = JSON.parse(JSON.stringify(weeksRef.current));
    var tid = target,
      nextOrder = null;
    if (target === '__new__') {
      tid = window.composeNextWeekId(weekOrder);
      base[tid] = {
        id: tid,
        label: newLabel || tid,
        dateRange: '—',
        theme: '',
        themeZh: '',
        subtitle: '',
        subtitleZh: '',
        items: {
          vocab: [],
          grammar: [],
          word: [],
          reading: []
        }
      };
      nextOrder = [...weekOrder, tid].sort();
    }
    var res = window.composeApply(base, {
      picks,
      target: tid,
      group,
      dueDate
    });
    if (!res.ok) return res;
    setWeeks(res.weeks);
    saveWeeksSafe(res.weeks);
    if (nextOrder) {
      setWeekOrder(nextOrder);
      window.saveWeekOrder(nextOrder);
    }
    var lab = res.weeks[tid] && (res.weeks[tid].label || tid) || tid;
    showToast(`已把 ${res.copied} 個單元帶到「${lab}」${res.auto ? `（含自動帶上的 ${res.auto} 個單字卡／教學卡）` : ''}${dueDate ? '，並設成作業' : ''} ✓`);
    setComposeOpen(false);
    return {
      ...res,
      weekId: tid
    };
  };

  /* ══ 🗓 v533：整週內容複製到別週 ════════════════════════════════
     Alan：「我說把哪一週的內容複製到哪裡」——以前**整個網站都做不到**，
     只能一組一組沿用（v454）。
     ⚠ 一次做完一次存：照著分類一個一個呼叫 handleCopyGroupToWeeks 的話，
       會連存好幾次雲端，中間任何一次失敗就變成「複製到一半」。
     ⚠ 組內互相指向的 id（教學卡的鎖 requires、單字卡的 linkedFlashcardId）
       要跟著換成新 id——跟整組沿用同一個道理，少做這一步到了新的一週
       就會鎖著一個不存在的單元。
     ⚠ 目標週已經有的東西**不動**（是「加進去」不是「蓋掉」）——
       蓋掉的話他一句話就能把一整週的課程洗掉。 */
  var handleCopyWholeWeek = (fromId, toId) => {
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var src = w[fromId],
      dst = w[toId];
    if (!src || !dst) {
      showToast('找不到那一週');
      return 0;
    }
    if (!dst.items) dst.items = {
      vocab: [],
      grammar: [],
      word: [],
      reading: []
    };
    var n = 0;
    Object.keys(src.items || {}).forEach(catId => {
      var list = (src.items[catId] || []).filter(x => x && x.id);
      if (!list.length) return;
      if (!Array.isArray(dst.items[catId])) dst.items[catId] = [];
      var taken = new Set(Object.values(dst.items).flat().map(it => it && it.id).filter(Boolean));
      var map = {};
      list.forEach(item => {
        var id = item.id,
          k = 2;
        while (taken.has(id)) {
          id = `${item.id}-${k}`;
          k++;
        }
        taken.add(id);
        var clone = JSON.parse(JSON.stringify(item));
        clone.id = id;
        map[item.id] = id;
        dst.items[catId].push(clone);
        n++;
      });
      dst.items[catId].forEach(it => {
        if (it.requires && map[it.requires]) it.requires = map[it.requires];
        if (it.linkedFlashcardId && map[it.linkedFlashcardId]) it.linkedFlashcardId = map[it.linkedFlashcardId];
      });
    });
    if (!n) {
      showToast('那一週沒有東西可以複製');
      return 0;
    }
    setWeeks(w);
    saveWeeksSafe(w);
    showToast(`已把「${src.label || fromId}」的 ${n} 個單元複製到「${dst.label || toId}」✓`);
    return n;
  };

  /* ══ 🧩 v533：把好幾組的單字合併起來，再出一份 ══════════════════
     Alan：「合併哪些單字卡，合併之後再出題，然後我需要多少題目」。
     ⭐ 零件本來就有：reviewWordsOf 會從任何一組反推出單字（沒有單字卡時
       也會從配對／聽寫／短文填空挖出來），qsBuildItems 會把單字變成題目。
       以前沒有的只是「把好幾組的字接起來、去掉重複」這一段。
     ⚠ 去重要用小寫比對，不然 Pursued 跟 pursued 會變成兩個字。
     ⚠ 中文／例句／圖片以**第一次出現**的那一份為準——後面同一個字再出現時
       不要覆蓋，不然他後來補的翻譯會被舊的蓋回去。 */
  var askMergeWords = ({
    groups = [],
    weeks: wkNos = []
  }) => {
    var all = [];
    var seen = new Map();
    var take = items => {
      var ws = window.reviewWordsOf && window.reviewWordsOf(items) || [];
      ws.forEach(x => {
        var k = String(x.term || '').toLowerCase().trim();
        if (!k || seen.has(k)) return;
        seen.set(k, true);
        all.push(x);
      });
    };
    if (wkNos.length) {
      wkNos.forEach(no => {
        var wid = askFindWeek(no) || (weeksRef.current[weekId] && askWeekNo(weekId) === no ? weekId : '');
        var w = weeksRef.current[wid] || null;
        if (!w) return;
        Object.keys(w.items || {}).forEach(cid => take(w.items[cid] || []));
      });
    }
    groups.forEach(gName => {
      var found = askFindGroupAny(gName);
      if (found) take(found.items);
    });
    return all;
  };

  // v294: 沿用題目到其他週——深拷貝一份（各週獨立；進度分開算，因 key = weekId_itemId）。
  // 只帶內容，不自動設為作業（老師到目標週再用 📌 指派）。
  var handleCopyItemToWeeks = (catId, item, targetWeekIds) => {
    if (!item || !targetWeekIds || !targetWeekIds.length) return;
    var w = JSON.parse(JSON.stringify(weeksRef.current));
    var copied = 0;
    targetWeekIds.forEach(tw => {
      if (!w[tw]) return; // 只沿用到已存在的週
      if (!w[tw].items) w[tw].items = {
        vocab: [],
        grammar: [],
        word: [],
        reading: []
      };
      if (!w[tw].items[catId]) w[tw].items[catId] = [];
      var taken = new Set(Object.values(w[tw].items).flat().map(it => it.id));
      var id = item.id,
        n = 2;
      while (taken.has(id)) {
        id = `${item.id}-${n}`;
        n++;
      } // 目標週內 id 撞了就換一個
      var clone = JSON.parse(JSON.stringify(item));
      clone.id = id;
      w[tw].items[catId].push(clone);
      copied++;
    });
    if (!copied) {
      showToast('沒有可沿用的週');
      return;
    }
    setWeeks(w);
    saveWeeksSafe(w);
    showToast(`已沿用到 ${copied} 週 ✓`);
  };

  // v255: 所有題型完成時刷新大廳進度（saveQuizModeCompletion 會呼叫）
  window._bumpQmProgress = () => setQmProgressVersion(v => v + 1);

  // ── Quiz complete handler (streak + XP + badges) ────────
  window._onQuizComplete = async (score, total, wrongList, meta = {}) => {
    var u = window._currentUser;
    setQmProgressVersion(v => v + 1);

    // ── Local streak (works without login) ──
    var localResult = updateLocalStreak();
    setLocalStreak({
      count: localResult.count
    });
    if (localResult.isNew) {
      if (window.playSound) window.playSound('streak');
      setStreakToast({
        count: localResult.count
      });
      setTimeout(() => setStreakToast(null), 3200);
    }
    if (!u) return;
    // Update streak (Firestore — feeds the streak count shown to logged-in students)
    var {
      isNew
    } = await window.updateStreak(u.uid);
    if (isNew) window.playSound('streak');
    // Save wrong answers into the mistakes notebook
    if (meta.itemId && window.saveQuizMistakes) {
      await window.saveQuizMistakes(u.uid, u.displayName || '', u.email || '', meta.itemId, wrongList || []);
    }
  };

  // ── Grade selector handler ─────────────────────────────
  // 專屬年級記憶「跟著帳號走」：每個 Google 帳號一把 key（訪客用共用 key）
  var homeGradeKey = () => user && user.uid ? 'alan-home-grade:' + user.uid : 'alan-home-grade';
  var readHomeGrade = () => {
    try {
      return localStorage.getItem(homeGradeKey());
    } catch (e) {
      return null;
    }
  };

  // 只切資料，不動「已進入」狀態（門口頁 / 帳號切換共用）
  var applyGradeData = g => {
    // Immediately load the correct grade's data so the page never
    // flashes the previous grade's content while Firestore syncs.
    /* 🔴 v755（Alan：「每一個年級都會有這個問題」）：從選年級頁點「目前這一班」時，訂閱不會重來
       （年級沒變），以前卻照樣讀裝置裡的副本蓋掉畫面上剛從雲端拿到的資料——副本舊就一直舊、
       沒有副本就變成空白的第 8 週，要重新整理才好。→ 這次開網站拿過雲端資料就用那一份。 */
    var live = cloudMemRef.current[cloudMemKey(g)];
    var newWeeks = live ? live.weeks : _gradeOf(g, {
      g1: window.loadWeeksG1(),
      g2: window.loadWeeksG2(),
      g4: window.loadWeeksG4(),
      g5: window.loadWeeksG5(),
      g6: window.loadWeeksG6(),
      g3: window.loadWeeks(),
      summer: t => window.summerApi(t).loadWeeks(),
      grammar: window.loadWeeksGR()
    });
    var newOrder = live ? live.order : _gradeOf(g, {
      g1: window.loadWeekOrderG1(),
      g2: window.loadWeekOrderG2(),
      g4: window.loadWeekOrderG4(),
      g5: window.loadWeekOrderG5(),
      g6: window.loadWeekOrderG6(),
      g3: window.loadWeekOrder(),
      summer: t => window.summerApi(t).loadWeekOrder(),
      grammar: window.loadWeekOrderGR()
    });
    if (g !== grade) setCloudRetry(0); // v755：上一班連得慢，不能讓下一班跳過「等雲端／提示」
    try {
      localStorage.setItem('alan-grade', g);
    } catch (e) {}
    setGrade(g);
    setWeeks(newWeeks);
    setWeekOrder(newOrder);
    /* v398：這裡本來一律用完整的 newOrder 算，但 weekIdx 是 viewOrder 的索引——
       學生的 viewOrder 會少掉「沒內容」與「已封存」的那幾週，索引就對不上了。 */
    setWeekIdx(bestWeekIdx(visibleWeekOrder(isTeacherRef.current, newOrder, newWeeks), newWeeks));
    setOpenCat('vocab');
    setCatView(null);
    setPageKey(k => k + 1); // force .page remount → replay fade-in
    scrollPageToTop();
  };
  var handleSelectGrade = g => {
    /* v399: 有綁定就一律以綁定為準（防呆——正常情況下畫面上根本不會出現別的年級）。
       只擋「年級教室」與「暑假」這兩種；五大時態（gr）是跨年級的常設題庫，不屬於任何一班，
       之後對學生開放時不能被綁定擋在門外。 */
    var gradeLike = /^g\d$/.test(g) || !!(window.isSummerTrack && window.isSummerTrack(g));
    var target = boundGrade && gradeLike ? boundGrade : g;
    applyGradeData(target);
    // 記住這個帳號的專屬年級（暑假/題庫不算）；標記本 session 已進入
    if (/^g\d$/.test(target)) {
      try {
        localStorage.setItem(homeGradeKey(), target);
      } catch (e) {}
    }
    setEntered(true);
    try {
      sessionStorage.setItem('alan-entered', '1');
    } catch (e) {}
    if (sprintDue(target)) {
      sprintAutoRef.current = true;
      setSprint(target);
    } // v840：考前這幾天，學生一進教室就直接開始單字總複習
  };
  var sprintDue = g => !!(window.ExamSprint && user && !isTeacher && window.ExamSprint.isOn(g) && window.ExamSprint.nextSide(qmProgress, g) && !(window.santaReady && window.santaReady(user, myTreat, isTeacher)));

  /* v839（Alan：「我到 G3、G4、G5 全部都要重新開，是不是有點麻煩」）：
     老師在教室裡直接換班——不回門口頁、編輯模式不關、停在同一週。學生沒有這個。 */
  var switchGradeHere = g => {
    if (!isTeacher || g === grade || !/^g[1-6]$/.test(g)) return;
    returnWeekRef.current = null;
    setEwFocus(null);
    setEwTrying(false);
    setFlowPage(null);
    setRpOpen(false);
    var wk = String(weekId || '').replace(/^g\d-/, '');
    handleSelectGrade(g);
    wantWeekRef.current = wk || null;
  };

  /* v399：把「現在在哪一班」拉回綁定的年級。會走到這裡的三種情況：
     ① 升年級（去年選過 G2、今年學號算出來是 G3）
     ② 暑假結束還停在 ☀️ 暑假 track
     ③ 有人手動改了 localStorage
     applyGradeData 會把 grade 設成 boundGrade，effect 再跑一次就相等、自然停住。 */
  useAppEffect(() => {
    if (!boundGrade) return;
    try {
      localStorage.setItem(homeGradeKey(), boundGrade);
    } catch (e) {}
    if (grade && grade !== boundGrade && !(window.isGrammarTrack && window.isGrammarTrack(grade))) applyGradeData(boundGrade);
  }, [boundGrade, grade]);

  // ── 帳號切換（登入／登出／換人）→ 回門口頁、載入「這個帳號」的年級 ──
  var prevUidRef = useAppRef(undefined);
  useAppEffect(() => {
    if (!authReady) return;
    var uid = user ? user.uid : null;
    if (prevUidRef.current === undefined) {
      prevUidRef.current = uid;
      return;
    } // 首次解析，不重置
    if (prevUidRef.current === uid) return;
    prevUidRef.current = uid;
    setEntered(false);
    try {
      sessionStorage.removeItem('alan-entered');
    } catch (e) {}
    setCatView(null);
    var hg = user && !window.isAdminUser(user) && window.gradeFromEmail(user.email) || readHomeGrade() || (user ? window.gradeFromEmail(user.email) : null);
    if (hg && /^g\d$/.test(hg)) {
      applyGradeData(hg); // 有自己的年級 → 門口頁顯示「進入 Gx 教室」
    } else {
      try {
        localStorage.removeItem('alan-grade');
      } catch (e) {}
      setGrade(null); // 新帳號第一次 → 選年級
    }
  }, [authReady, user?.uid]);

  // ── 暑假進出 ───────────────────────────────────────────
  var enterSummer = () => {
    if (!hasSummerPlan) return;
    try {
      if (grade && !window.isSummerTrack(grade)) localStorage.setItem('alan-sem-grade', grade);
    } catch (e) {}
    handleSelectGrade(window.SUMMER_ME || 'sme');
  };
  var backToSemester = () => {
    var g = null;
    try {
      g = localStorage.getItem('alan-sem-grade');
    } catch (e) {}
    if (!g) g = readHomeGrade();
    if (g && !(window.isSummerTrack && window.isSummerTrack(g))) {
      handleSelectGrade(g);
    } else {
      // 不知道原本年級 → 回到選年級畫面
      try {
        localStorage.removeItem('alan-grade');
      } catch (e) {}
      setGrade(null);
      setCatView(null);
      scrollPageToTop();
    }
  };

  // ── Determine what to render under the loading overlay ──────────────
  // LoadingScreen MUST stay in one fixed tree-position (Fragment child #1)
  // so React never unmounts/remounts it — that would reset its CSS animations.
  // All "early return" logic is folded into appContent below.
  var appContent = null;
  if (authReady) {
    if (viewLanding) {
      // "回首頁" from inside the app — show the landing again, with a way back.
      var goCourse = () => runWave(() => {
        setSantaCue(false);
        setViewLanding(false);
        var g = boundGrade || readHomeGrade(); // v840：總複習期間，學生按「進入課程」不經過門口頁，直接開始
        if (g && window.ExamSprint && window.ExamSprint.isOn(g) && user && !isTeacher && window.ExamSprint.nextSide(qmProgress, g)) {
          handleSelectGrade(g);
          sprintAutoRef.current = true;
          setSprint(g);
        }
      });
      appContent = /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(window.LoginScreen, {
        onLogin: () => {
          loginFromLandingRef.current = true;
          window.signInWithGoogle();
        },
        onSkip: () => {
          try {
            sessionStorage.setItem('alan-guest', '1');
          } catch (e) {}
          setSkippedLogin(true);
          setEntered(false);
          try {
            sessionStorage.removeItem('alan-entered');
          } catch (e) {}
          setViewLanding(false);
        },
        onBack: grade || skippedLogin || user ? () => {
          if (window.santaReady && window.santaReady(user, myTreat, isTeacher)) {
            window.santaVoice();
            setSantaCue(true);
          } else goCourse();
        } : null,
        loggedIn: !!user,
        userName: user ? _englishName(user.displayName) || user.displayName || null : null,
        onLogout: user ? () => {
          if (confirm('要登出嗎？')) signOutWithFarewell(() => setViewLanding(false));
        } : null
      }), santaCue && user && window.SantaGift && /*#__PURE__*/React.createElement(window.SantaGift, {
        cue: true,
        user: user,
        treat: myTreat,
        isTeacher: isTeacher,
        onDone: goCourse
      }));
    } else if (accessLocked && !isTeacher) {
      appContent = /*#__PURE__*/React.createElement(window.LockScreen, {
        user: user,
        onLogin: () => window.signInWithGoogle(),
        onLogout: () => {
          window.signOutUser();
          try {
            sessionStorage.removeItem('alan-guest');
          } catch (e) {}
          setSkippedLogin(false);
          setAccessLocked(false);
        }
      });
    } else if (!user && !skippedLogin) {
      appContent = /*#__PURE__*/React.createElement(window.LoginScreen, {
        key: pageKey,
        onLogin: () => {
          loginFromLandingRef.current = true;
          window.signInWithGoogle();
        },
        onSkip: () => {
          try {
            sessionStorage.setItem('alan-guest', '1');
          } catch (e) {}
          setSkippedLogin(true);
          // 「先逛逛」一律先到門口頁
          setEntered(false);
          try {
            sessionStorage.removeItem('alan-entered');
          } catch (e) {}
        }
      });
    } else if (!grade || !entered) {
      // 門口頁：第一次選年級；之後每次開啟顯示「進入教室／暑假專區」
      // 年級記憶跟著帳號走（共用電腦的手足各自獨立）
      // 學校帳號（leNN…）自動判定年級 → 新同學第一次登入就直接看到自己的教室卡
      var homeGrade = boundGrade || readHomeGrade() || (user ? window.gradeFromEmail(user.email) : null);
      appContent = /*#__PURE__*/React.createElement(window.GradeSelector, {
        key: pageKey,
        onSelect: g => runWave(() => handleSelectGrade(g)),
        homeGrade: homeGrade,
        who: user ? _englishName(user.displayName) : null,
        summerOnly: summerOnlyDoor && !isTeacher && hasSummerPlan,
        onOpenAdmin: isTeacher ? () => setDashOpen(true) : null,
        onChangeGrade: g => {
          // 換年級 → 回門口頁（教室卡換成新年級），不直接進教室（太突兀）
          applyGradeData(g); // 會 bump pageKey → 門口頁 remount、進場動畫重播
          if (/^g\d$/.test(g)) {
            try {
              localStorage.setItem(homeGradeKey(), g);
            } catch (e) {}
          }
          // 保險：不管從哪條路進來換年級（logo／年級章），都不能殘留「已進入」
          setEntered(false);
          try {
            sessionStorage.removeItem('alan-entered');
          } catch (e) {}
        }
        /* v399（開學）：暑假入口從學生端收起來——開學後門口頁只留自己的教室。
           老師端保留「暑假題庫」（要回去看／改暑假的內容）。
           ⚠ 只是不顯示入口，暑假的資料完全沒動。 */,
        summer: isTeacher ? {
          lib: true,
          mine: hasSummerPlan,
          who: summerWho,
          prog: doorSummerProg
        } : summerOnlyDoor && hasSummerPlan ? {
          lib: false,
          mine: true,
          who: summerWho,
          prog: doorSummerProg
        } : null,
        lockedGrade: !!boundGrade,
        onViewLanding: () => runWave(() => setViewLanding(true)),
        onLogout: user ? () => {
          if (confirm('要登出嗎？')) signOutWithFarewell();
        } : null
      });
    }
  }

  // If authReady + grade, fall through to render the full .page below.
  // appContent stays null in that case.

  // Count wrong questions for the header badge (simple sum, no dedup needed for the count)
  var mistakesCount = useAppMemo(() => {
    var n = 0;
    Object.values(myProgressItems).forEach(p => {
      n += p?.wrongQuestions?.length || 0;
    });
    return n;
  }, [myProgressItems]);

  // ── Single return — LoadingScreen always at the same Fragment position ──
  // IMPORTANT: LoadingScreen must never change its tree position between renders.
  // If it does, React unmounts+remounts it and the CSS animations reset.
  // Solution: one Fragment, appContent slot first, LoadingScreen always last.
  /* v792 今天做這個：只有今天所在的那一週才有；老師開上課模式（投影）時不出現個人份量 */
  var todayPlanProps = !editMode && !isSummerLib && window.TodayPlan && viewOrder.length > 0 && weekIdx === bestWeekIdx(viewOrder, weeks) && !(classMode && isTeacher) ? {
    week,
    weekId,
    allItems,
    categories: activeCategories,
    qmProg: qmProgress,
    weeks,
    weekOrder: viewOrder,
    range: weekRangeOf(week, weekId, new Date()),
    pacing,
    grade,
    user,
    isTeacher,
    progressItems: myProgressItems,
    cloudDaily: myDaily,
    onOpenTask: (cat, itemId) => {
      setCatView({
        ...cat,
        itemId
      });
      scrollPageToTop();
    },
    onOpenPastTask: (wid, cat, itemId) => {
      var idx = viewOrder.indexOf(wid);
      if (idx >= 0 && idx !== weekIdx) {
        returnWeekRef.current = weekIdx;
        setWeekIdx(idx);
      }
      setCatView({
        ...cat,
        itemId
      });
      scrollPageToTop();
    }
  } : null;
  /* v809（Alan 同意）：一般年級的大廳只留「這週進度」——「本週作業」「六大分類」學生端拿掉（老師按編輯才有）。
     暑假、文法專區沒有學校進度表，照舊用那兩塊。 */
  var slimLobby = !isSummer && grade !== (window.GRAMMAR_TRACK || 'gr') && !!window.GuideFlow;
  /* 單元做完 → 路線上的下一個（補做前幾週的不接） */
  var guideNext = slimLobby && !editMode && returnWeekRef.current == null ? itemId => {
    if (!window.wgFin(window.wgPlan({
      pace: paceWeek,
      week,
      weekId,
      categories: activeCategories,
      qmProg: qmProgress,
      weeks,
      weekOrder: viewOrder
    }), itemId)) return null;
    return {
      label: '完成，下一頁 →',
      go: () => {
        setFlowPage({
          p: 'fin',
          wk: weekId,
          id: itemId
        });
        setCatView(null);
        setMainKey(k => k + 1);
        scrollPageToTop();
      }
    };
  } : null;
  var openUnit = (wid, cat, itemId, direct) => {
    var idx = viewOrder.indexOf(wid);
    if (idx >= 0 && idx !== weekIdx) {
      returnWeekRef.current = weekIdx;
      setWeekIdx(idx);
    } // 練習在前一週（中師一篇教 8 週）→ 跟補做一樣，做完回來
    setCatView(direct ? {
      ...cat,
      itemId
    } : {
      ...cat,
      unitOf: itemId
    }); // v807：進那個單元的獨立區（不是直接開第一題）
    scrollPageToTop();
  };
  var leaveLobby = () => runWave(() => {
    setCatView(null);
    setOpenCat(null);
    setEntered(false);
    try {
      sessionStorage.removeItem('alan-entered');
    } catch (e) {}
    scrollPageToTop();
  });
  var showToday = !!todayPlanProps && allItems.some(it => window.getQuizItems([it]).length > 0); // 這週沒有能練的 → 照舊顯示總覽
  /* 大廳的零件：一般年級放進 GuideFlow 的各頁，暑假／文法專區照舊直接排在頁面上 */
  var reviewEl = !editMode && !isSummerLib && viewOrder.length > 0 && (isTeacher || rpProg && rpProg.published) && window.ReviewPathCard && /*#__PURE__*/React.createElement(window.ReviewPathCard, {
    rp: rpProg,
    isTeacher: isTeacher,
    onOpen: () => setRpOpen(true),
    onEdit: () => setRpEdit(true)
  });
  var growthEl = !editMode && viewOrder.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "growth-summary-row"
  }, !editMode && user && window.TeacherLog && /*#__PURE__*/React.createElement(window.TeacherLog, {
    email: String(user.email || '').toLowerCase()
  }), /*#__PURE__*/React.createElement(window.GrowthInlineCard, {
    weeks: weeks,
    weekOrder: viewOrder,
    qmProg: qmProgress,
    categories: activeCategories,
    isSummer: isSummer,
    onOpen: () => setGrowthOpen(true)
  }), /*#__PURE__*/React.createElement(window.WeekSummaryTiles, {
    done: totalDone,
    total: totalItems,
    avg: weekAvgScore,
    streak: localStreak.count || (user && userProfile.streak ? userProfile.streak.count : 0)
  }));
  var lobbyTasks = () => {
    var tasksEl = /*#__PURE__*/React.createElement(window.TodayTasks, {
      slim: slimLobby /* v809：只留「還有 N 項沒補做」那一行＋全部做完的慶祝 */,
      syncing: !cloudSeen,
      week: week,
      allItems: allItems,
      qmProg: qmProgress,
      weekId: weekId,
      planRange: null /* v807：不標「今天」了（Alan：不需要今天要練這個） */,
      categories: activeCategories,
      onOpenTask: (cat, itemId) => {
        setCatView({
          ...cat,
          itemId
        });
        scrollPageToTop();
      }
      /* v340: 之前週次沒完成的作業也要看得到（不然週次一過就「作業不見了」） */,
      weeks: weeks,
      weekOrder: viewOrder,
      onOpenPastTask: (wid, cat, itemId) => {
        var idx = viewOrder.indexOf(wid);
        if (idx >= 0 && idx !== weekIdx) {
          returnWeekRef.current = weekIdx; // 記住原本這一週，補完就回來
          setWeekIdx(idx);
        }
        setCatView({
          ...cat,
          itemId
        });
        scrollPageToTop();
      }
    });
    /* v776 每日練習：有開的人，大廳最上面是「開始今天的練習」，原本的任務清單收在它下面（沒開／還沒載入就是原樣） */
    /* v785：老師開上課模式時，「今天的練習」預覽卡和 🧪 重置按鈕也收起來（只剩原本的任務清單） */
    return dailyOn && dailyReady && window.DailyLobby && !(classMode && isTeacher) ? /*#__PURE__*/React.createElement(React.Fragment, null, slimLobby && tasksEl, /*#__PURE__*/React.createElement(window.DailyLobby, {
      user: user,
      isTeacher: isTeacher,
      weeks: weeks,
      weekOrder: viewOrder,
      weekId: weekId,
      grade: grade,
      qmProg: qmProgress,
      progressItems: myProgressItems,
      cloudDaily: myDaily,
      checkin: myCheckin,
      ready: cloudSeen,
      lockActive: dailyLock
    }, slimLobby ? null : tasksEl)) : tasksEl;
  };
  return /*#__PURE__*/React.createElement(React.Fragment, null, farewell && /*#__PURE__*/React.createElement("div", {
    className: "app-farewell",
    role: "status",
    "aria-live": "polite"
  }, /*#__PURE__*/React.createElement("div", {
    className: "app-farewell-in"
  }, /*#__PURE__*/React.createElement("div", {
    className: "app-farewell-wave",
    "aria-hidden": "true"
  }, (() => {
    try {
      var P = window.mxPetOf && window.mxPetOf(window.MX_PLAIN ? 'clay' : window.mxGetPet());
      if (P && P.art) {
        var Art = P.art;
        return /*#__PURE__*/React.createElement(Art, {
          size: 66
        });
      }
    } catch (e) {}
    return '👋';
  })()), /*#__PURE__*/React.createElement("div", {
    className: "app-farewell-title"
  }, "\u671F\u5F85\u4E0B\u6B21\u898B\u9762"), /*#__PURE__*/React.createElement("div", {
    className: "app-farewell-sub"
  }, "\u6B63\u5728\u767B\u51FA\u2026"))), appContent ? appContent : authReady && grade && /*#__PURE__*/React.createElement("div", {
    key: pageKey,
    className: `page${!catView && !editMode ? ' page-lobby' : ''}${catView && !editMode ? ' page-mission' : ''}${isSummer ? ' page-summer' : ''}`
  }, !catView && !editMode && window.FestSnow && /*#__PURE__*/React.createElement(window.FestSnow, {
    fixed: true
  }), /*#__PURE__*/React.createElement(window.Header, {
    classMode: classMode,
    onToggleClassMode: isTeacher ? toggleClassMode : null,
    week: week,
    weekOrder: viewOrder,
    weekIdx: weekIdx,
    onHome: () => {
      // v302: 品牌 logo 一律直接回「首頁封面」（Alan 指定）——不再回門口頁
      setCatView(null);
      setOpenCat(null);
      runWave(() => setViewLanding(true));
    },
    onPrevWeek: goPrevWeek,
    onNextWeek: goNextWeek,
    weeks: weeks,
    onGoWeek: (id, cat, name) => {
      goWeekId(id, cat);
      if (editMode && cat) setEwFocus({
        cat,
        name,
        n: Date.now()
      });
    },
    canEdit: isTeacher,
    editMode: editMode,
    onToggleEdit: () => {
      setEwTrying(false);
      if (!editMode) setEwFocus(catView ? {
        cat: catView.id,
        itemId: catView.itemId || catView.unitOf || '',
        n: Date.now()
      } : null);
      setEditMode(e => !e);
    },
    onAddWeek: () => setWeekModalOpen(true),
    onCompose: window.ComposeModal ? () => setComposeOpen(true) : null /* v591 */,
    onTrash: window.TrashModal ? openTrash : null /* v593 */,
    onDailyPreview: window.DailyPreviewModal ? () => setDailyPreviewOpen(true) : null /* v775 */,
    onTermSetup: window.isSummerTrack && window.isSummerTrack(grade) || window.isGrammarTrack && window.isGrammarTrack(grade) ? null : () => setTermOpen(true),
    onQuickSet: () => setQuickSetOpen(true),
    onAsk: window.AskPanel ? () => setAskOpen(true) : null /* 💬 v517 */,
    onGrammarGen: window.isGrammarTrack && window.isGrammarTrack(grade) ? () => setGrGenOpen(true) : null,
    onReadingGen: window.isGrammarTrack && window.isGrammarTrack(grade) ? null : () => setRcGenOpen(true),
    onGrammarNotes: window.isGrammarTrack && window.isGrammarTrack(grade) ? null : () => setGnGenOpen(true)
    /* 📸 v516：拍考卷 → 互動版 */,
    onExamScan: window.ExamScanModal ? () => setExamScanOpen(true) : null,
    onExamDraft: window.ExamDraftModal ? () => setExamDraft({
      brief: ''
    }) : null,
    onWordStudy: window.isGrammarTrack && window.isGrammarTrack(grade) ? null : () => setWsGenOpen(true),
    pace: paceWeek,
    nextF: paceNextF,
    onPacing: /^g[1-6]$/.test(String(grade)) ? () => setPaceOpen(true) : null
    /* 📝 v513：formative 那兩塊點下去＝考前複習包 */,
    onExamPrep: pacing && window.ExamPrepModal ? sd => setExamSide(sd) : null,
    onDeleteWeek: handleDeleteWeek,
    onArchiveWeek: handleArchiveWeek,
    onExport: () => setExportOpen(true),
    weekArchived: weekArchived(weeks[weekId]),
    progress: {
      done: totalDone,
      total: totalItems
    },
    user: user,
    onLogin: () => window.signInWithGoogle(),
    onLogout: () => {
      if (confirm('要登出嗎？')) {
        signOutWithFarewell(() => {
          setCatView(null);
          setEntered(false);
        });
      }
    },
    onShowDashboard: () => setDashOpen(true),
    streak: localStreak.count > 0 ? localStreak : user ? userProfile.streak : localStreak,
    onEditWeek: () => setWeekEditOpen(true),
    mistakesCount: mistakesCount,
    onShowMistakes: user ? () => setMistakesOpen(true) : null,
    grade: grade,
    compactLobby: !catView && !editMode,
    starBalance: starsTotal,
    onShowCheckin: user && !(window.isAdminUser && window.isAdminUser(user)) ? () => setCheckinOpen(true) : null,
    checkinDone: !!(window.computeCheckin && window.computeCheckin(myCheckin).signedToday),
    checkinStreak: window.computeCheckin ? window.computeCheckin(myCheckin).streak : 0,
    onShowStars: () => setStarsOpen(true)
    /* v399：年級由學號綁定的學生，右上角的年級章只是一個標籤，不能點去換班。 */,
    onPickGrade: isTeacher && !boundGrade ? switchGradeHere : null,
    onSwitchGrade: boundGrade ? null : () => runWave(() => {
      try {
        localStorage.removeItem('alan-grade');
      } catch (e) {}
      setGrade(null);
      setCatView(null);
      // 跟 logo 一樣要清「已進入」——否則從門口改選年級會直接跳進教室
      setEntered(false);
      try {
        sessionStorage.removeItem('alan-entered');
      } catch (e) {}
      scrollPageToTop();
    })
  }), !catView && !editMode && /*#__PURE__*/React.createElement("div", {
    className: "lobby-deep",
    "aria-hidden": "true"
  }, /*#__PURE__*/React.createElement("span", {
    className: "deep-lite dl-a"
  }, "Aa"), /*#__PURE__*/React.createElement("span", {
    className: "deep-lite dl-c"
  }, "\u2713")), !ewOn && !catView && window.ExamSprintBar && /*#__PURE__*/React.createElement(window.ExamSprintBar, {
    grade: grade,
    qmProg: qmProgress,
    isTeacher: isTeacher,
    onOpen: () => {
      sprintAutoRef.current = false;
      setSprint(grade);
    }
  }), !ewOn && !catView && window.ExamGrammarBar && /*#__PURE__*/React.createElement(window.ExamGrammarBar, {
    grade: grade,
    qmProg: qmProgress,
    isTeacher: isTeacher
  }), /*#__PURE__*/React.createElement("div", {
    key: weekId,
    className: slideDir ? `week-slide-${slideDir}` : ''
  }, ewOn && cloudFor !== grade && !cloudWaitedOut ? /*#__PURE__*/React.createElement("div", {
    className: "shell main-enter"
  }, /*#__PURE__*/React.createElement("p", {
    className: "ew-loading",
    role: "status"
  }, "\u6B63\u5728\u6253\u958B ", String(grade).toUpperCase(), "\u2026")) : ewOn ? /*#__PURE__*/React.createElement("div", {
    key: mainKey,
    className: "shell main-enter"
  }, /*#__PURE__*/React.createElement(window.EditWeekPage, {
    week: week,
    weekId: weekId,
    categories: activeCategories,
    focus: ewFocus,
    weeks: weeks,
    weekOrder: viewOrder,
    pace: paceWeek,
    onGoWeek: (id, cat, itemId) => {
      goWeekId(id, cat);
      setEwFocus({
        cat,
        itemId,
        n: Date.now()
      });
    },
    groupRes: week && week.groupRes || {},
    homework: week.homework || {},
    weekChoices: otherWeeks(),
    onMake: makeFor,
    onAddItem: handleAddItem,
    onEditItem: handleEditItem,
    onDeleteItem: handleDeleteItem,
    onDeleteGroup: gItems => handleDeleteItems((gItems || []).map(it => it.id)),
    onReorderItems: handleReorderItems,
    onSetHomeworkMany: handleSetHomeworkMany,
    onSetHomework: handleSetHomework,
    onRenameGroup: handleRenameGroup,
    onMoveGroupCat: handleMoveGroupCat,
    onCopyToWeeks: handleCopyItemToWeeks,
    onCopyGroupToWeeks: handleCopyGroupToWeeks,
    onRegenGroup: regenGroup,
    onReviewGroup: (catId, name, gItems) => setReviewFor({
      catId,
      name,
      items: gItems
    }),
    onMoveQuestions: item => setQMoveFor(item),
    onSaveGroupRes: handleSaveGroupRes,
    onAutoLinkFlashcards: handleAutoLinkFlashcards,
    onTry: (cat, item) => {
      setEwFocus({
        cat: cat.id,
        itemId: item.id,
        n: Date.now()
      });
      setEwTrying(true);
      setEditMode(false);
      setCatView({
        ...cat,
        itemId: item.id
      });
      scrollPageToTop();
    },
    onUpdateWeek: patch => {
      var w = JSON.parse(JSON.stringify(weeksRef.current));
      if (!w[weekId]) return;
      w[weekId] = {
        ...w[weekId],
        ...patch
      };
      setWeeks(w);
      saveWeeksSafe(w);
    }
  }), /*#__PURE__*/React.createElement(window.WeeklyContactBook, {
    week: week,
    allItems: allItems,
    qmProg: qmProgress,
    weekId: weekId,
    categories: activeCategories,
    onEnterCat: cat => setEwFocus({
      cat: cat.id,
      n: Date.now()
    }),
    editMode: true,
    onUpdateWeek: patch => {
      var w = JSON.parse(JSON.stringify(weeksRef.current));
      if (!w[weekId]) return;
      w[weekId] = {
        ...w[weekId],
        ...patch
      };
      setWeeks(w);
      saveWeeksSafe(w);
    }
  })) : catView ? /*#__PURE__*/React.createElement(window.QuizModeCategoryView, {
    guideNext: guideNext,
    backLabel: slimLobby ? '上一頁' : '',
    key: `${catView.id}-${weekId}-${catView.unitOf || ''}` /* v360: 換週次時重新掛載，才會吃到新那一週的單元 */,
    cat: catView,
    initialItemId: catView.itemId || null,
    openUnitOf: catView.unitOf || null,
    items: (week.items || {})[catView.id] || [],
    weekId: weekId,
    cloudProg: qmProgress,
    reviewRun: rpStep ? {
      title: rpProg.title,
      name: rpStep.name,
      no: rpProg.steps.indexOf(rpStep) + 1,
      count: rpProg.steps.length,
      items: rpStep.items,
      currentId: catView.itemId || null,
      onOpen: it => openReviewItem(it, rpStep),
      onMap: () => backToReviewMap(null)
    } : null,
    onBack: () => {
      // v341: 剛剛是去補做舊週次的作業 → 返回時回到原本那一週
      if (returnWeekRef.current != null) {
        setWeekIdx(returnWeekRef.current);
        returnWeekRef.current = null;
      }
      setCatView(null);
      setMainKey(k => k + 1);
      scrollPageToTop();
    },
    editMode: editMode,
    onAddItem: handleAddItem,
    onEditItem: handleEditItem,
    onDeleteItem: handleDeleteItem,
    onMoveItem: (itemId, dir) => handleMoveItem(catView.id, itemId, dir),
    onReorderItems: ids => handleReorderItems(catView.id, ids),
    weekAllItems: weekAllItems,
    onAutoLinkFlashcards: () => handleAutoLinkFlashcards(catView.id),
    groupRes: week && week.groupRes || {},
    onSaveGroupRes: (g, patch) => handleSaveGroupRes(catView.id, g, patch),
    openAssignFor: assignAfterSave,
    onAssignOpened: () => setAssignAfterSave(null),
    weekChoices: otherWeeks(),
    onMoveQuestions: item => setQMoveFor(item),
    onCopyToWeeks: (item, targetIds) => handleCopyItemToWeeks(catView.id, item, targetIds),
    onCopyGroupToWeeks: (items, targetIds, due, move) => handleCopyGroupToWeeks(catView.id, items, targetIds, due, move)
    /* 🔴 v474（Alan：「這份很明顯就是單字，幹嘛還要選？」
           「選完之後我還要再貼一次單字？這太笨了，因為我本來就有單字了啊」）：
       看得出這一組在教什麼，就直接開那一個生成視窗，而且把現成的內容先填好。
       ⚠ 真的認不出來才退回「要出哪一種」那個選單。 */,
    onDeleteGroup: (gName, gItems) => handleDeleteItems((gItems || []).map(it => it.id)),
    onRenameGroup: (gName, newName) => handleRenameGroup(catView.id, gName, newName),
    onMoveGroupCat: handleMoveGroupCat,
    allCategories: activeCategories,
    onRegenGroup: regenGroup,
    onReviewGroup: (catId, name, gItems) => setReviewFor({
      catId,
      name,
      items: gItems
    }),
    onSetHomeworkMany: handleSetHomeworkMany,
    homework: week.homework || {},
    onSetHomework: handleSetHomework,
    weekQuizItems: weekQuizItems,
    getNextTask: getNextTask,
    onOpenTask: (cat, itemId) => {
      setCatView({
        ...cat,
        itemId
      });
      scrollPageToTop();
    }
  }) : /*#__PURE__*/React.createElement("div", {
    key: mainKey,
    className: "shell main-enter"
  }, !editMode && !(slimLobby && viewOrder.length > 0) && /*#__PURE__*/React.createElement("button", {
    className: "lobby-back",
    onClick: leaveLobby
  }, /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true"
  }, "\u2190"), "\u4E0A\u4E00\u9801"), !slimLobby && !(showToday && !/\bfest-/.test(document.documentElement.className)) && !editMode && (isTeacher || viewOrder.length > 0) && /*#__PURE__*/React.createElement(window.WeekHero, {
    week: week,
    weekIdx: weekIdx,
    weekOrder: viewOrder,
    done: totalDone,
    total: totalItems,
    who: isSummer && !isSummerLib ? summerWho : null,
    onPrevWeek: goPrevWeek,
    onNextWeek: goNextWeek,
    weeks: weeks,
    onGoWeek: goWeekId,
    weekAvg: weekAvgScore,
    syncing: !cloudSeen,
    onOpenGrowth: () => setGrowthOpen(true)
  }), !editMode && !slimLobby && !isSummerLib && window.SchoolWeekCard && viewOrder.length > 0 && /*#__PURE__*/React.createElement(window.SchoolWeekCard, {
    pace: paceWeek,
    nextF: paceNextF,
    week: week,
    weekId: weekId,
    categories: activeCategories,
    qmProg: qmProgress,
    weeks: weeks,
    weekOrder: viewOrder,
    isCurrent: weekIdx === bestWeekIdx(viewOrder, weeks),
    onOpen: openUnit
  }), showToday && !slimLobby && /*#__PURE__*/React.createElement(window.TodayPlan, todayPlanProps), !editMode && !slimLobby && !isSummerLib && !showToday && getNextTask(null) && /*#__PURE__*/React.createElement("div", {
    className: "wh-task-cue",
    "aria-hidden": "true"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24",
    width: "26",
    height: "26",
    stroke: "currentColor",
    strokeWidth: "2",
    fill: "none",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M5 9l7 7 7-7"
  }))), !slimLobby && reviewEl, editMode ? /*#__PURE__*/React.createElement(window.WeeklyContactBook, {
    week: week,
    allItems: allItems,
    qmProg: qmProgress,
    weekId: weekId,
    categories: activeCategories,
    onEnterCat: cat => {
      setCatView(cat);
      scrollPageToTop();
    },
    editMode: editMode,
    onUpdateWeek: patch => {
      var w = JSON.parse(JSON.stringify(weeksRef.current));
      if (!w[weekId]) return;
      w[weekId] = {
        ...w[weekId],
        ...patch
      };
      setWeeks(w);
      saveWeeksSafe(w);
    }
  }) : isSummerLib ? (/* v317 (#6): Alan 要求移除「📌 題庫模式」說明卡（不必要）。 */
  null) : !isTeacher && viewOrder.length === 0 || slimLobby ? null : lobbyTasks(), !isTeacher && viewOrder.length === 0 ?
  /*#__PURE__*/
  /* v377: 這個年級一週內容都還沒有 → 講清楚，不要顯示一排空白週次 */
  React.createElement("div", {
    className: "week-empty"
  }, /*#__PURE__*/React.createElement("div", {
    className: "week-empty-ico"
  }, "\uD83D\uDCDA"), /*#__PURE__*/React.createElement("div", {
    className: "week-empty-title"
  }, cloudSeen ? '老師正在準備這個年級的內容' : '正在讀取課程內容…'), /*#__PURE__*/React.createElement("div", {
    className: "week-empty-sub"
  }, "\u8AB2\u7A0B\u4E00\u653E\u4E0A\u4F86\uFF0C\u9019\u88E1\u5C31\u6703\u51FA\u73FE\u672C\u9031\u8981\u7DF4\u7684\u6771\u897F\u3002"), /*#__PURE__*/React.createElement("button", {
    className: "qm-btn secondary",
    onClick: () => runWave(() => setViewLanding(true))
  }, "\u2190 \u56DE\u9996\u9801")) : slimLobby && !editMode ? null : /*#__PURE__*/React.createElement(window.QuizModeBlocks, {
    syncing: !cloudSeen,
    week: week,
    weekId: weekId,
    cloudProg: qmProgress
    /* v505：v464 的「可以先複習上一週」Alan 要求拿掉，這條路一起收掉 */,
    onEnterCat: cat => {
      setCatView(cat);
      scrollPageToTop();
    },
    editMode: editMode,
    categories: activeCategories,
    onUpdateWeek: patch => {
      var w = JSON.parse(JSON.stringify(weeksRef.current));
      if (!w[weekId]) return;
      w[weekId] = {
        ...w[weekId],
        ...patch
      };
      setWeeks(w);
      saveWeeksSafe(w);
    },
    onAddItem: handleAddItem
  }), !slimLobby && growthEl, !editMode && slimLobby && viewOrder.length > 0 && /*#__PURE__*/React.createElement(window.GuideFlow, {
    page: flowPage,
    setPage: x => {
      setFlowPage(x);
      scrollPageToTop();
    },
    pace: paceWeek,
    nextF: paceNextF,
    week: week,
    weekId: weekId,
    categories: activeCategories,
    qmProg: qmProgress,
    weeks: weeks,
    weekOrder: viewOrder,
    isCurrent: weekIdx === bestWeekIdx(viewOrder, weeks),
    syncing: !cloudSeen,
    onOpen: openUnit,
    onExit: leaveLobby,
    past: lobbyTasks(),
    plan: showToday ? /*#__PURE__*/React.createElement(window.TodayPlan, todayPlanProps) : null,
    review: reviewEl,
    me: growthEl
  }))), (!catView || editMode) && /*#__PURE__*/React.createElement(window.Footer, {
    onOpenGuide: () => setTourOpen(true)
  }), isTeacher && !classMode && window.AskPanel && !askOpen && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("button", {
    className: 'ask-fab' + (catView || editMode ? ' with-nav' : ''),
    onClick: () => setAskOpen(true),
    title: "\u8DDF\u5C0F\u52A9\u624B\u8AAA\u4E00\u53E5\u8A71",
    "aria-label": "\u8DDF\u5C0F\u52A9\u624B\u8AAA\u4E00\u53E5\u8A71"
  }, /*#__PURE__*/React.createElement("span", {
    className: "ask-fab-ico",
    "aria-hidden": "true"
  }, "\uD83D\uDCAC"), /*#__PURE__*/React.createElement("span", {
    className: "ask-fab-txt"
  }, "\u5C0F\u52A9\u624B"), redeemReqs.length > 0 && /*#__PURE__*/React.createElement("span", {
    className: "ask-fab-badge",
    "aria-label": `有 ${redeemReqs.length} 筆兌換申請`
  }, redeemReqs.length)), briefBubble && briefing && briefing.total > 0 && /*#__PURE__*/React.createElement("div", {
    className: 'ask-brief-bubble' + (catView || editMode ? ' with-nav' : ''),
    role: "status"
  }, /*#__PURE__*/React.createElement("button", {
    className: "ask-brief-x",
    onClick: () => setBriefBubble(false),
    "aria-label": "\u95DC\u6389"
  }, "\u2715"), /*#__PURE__*/React.createElement("div", {
    className: "ask-brief-hd"
  }, briefing.todo > 0 ? `📋 今天有 ${briefing.todo} 件事` : '📋 今日簡報'), /*#__PURE__*/React.createElement("ul", null, briefing.lines.slice(0, 5).map(l => /*#__PURE__*/React.createElement("li", {
    key: l.key
  }, l.ico, " ", l.text))), /*#__PURE__*/React.createElement("div", {
    className: "ask-brief-ft"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      setBriefBubble(false);
      setAskOpen(true);
    }
  }, "\u770B\u8A73\u7D30"), /*#__PURE__*/React.createElement("button", {
    className: "ask-brief-mute",
    onClick: toggleBriefMute
  }, "\uD83D\uDD15 \u4E0D\u8981\u518D\u4E3B\u52D5\u8B1B"))), /*#__PURE__*/React.createElement("button", {
    className: 'ask-mute-btn' + (catView || editMode ? ' with-nav' : '') + (briefMuted ? ' muted' : ''),
    onClick: toggleBriefMute,
    title: briefMuted ? '小助手現在是靜音（不會自己講話）——點一下恢復' : '小助手會開機簡報——點一下靜音（在外面不想被打擾時）',
    "aria-label": briefMuted ? '恢復小助手主動簡報' : '小助手靜音',
    "aria-pressed": briefMuted
  }, briefMuted ? '🔕' : '🔔')), ewTrying && !editMode && isTeacher && /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "ew-back",
    onClick: () => {
      setEwTrying(false);
      setCatView(null);
      setEditMode(true);
    }
  }, "\u2190 \u56DE\u5230\u7DE8\u8F2F"), (catView || editMode) && /*#__PURE__*/React.createElement(window.MobileNav, {
    week: week,
    weekIdx: weekIdx,
    weekOrder: viewOrder,
    onPrevWeek: goPrevWeek,
    onNextWeek: goNextWeek,
    weeks: weeks,
    onGoWeek: goWeekId,
    catView: catView,
    onBackFromCat: () => {
      setCatView(null);
      scrollPageToTop();
    },
    user: user
  }), /*#__PURE__*/React.createElement(Lazy, {
    n: "EditorModal",
    open: editorOpen,
    draft: editorDraft,
    weekId: editorWk || weekId,
    cat: editorCat,
    catItems: editorCat ? ((editorWk ? weeks[editorWk] : week) || week).items[editorCat] || [] : [],
    weekItems: editorWk && weeks[editorWk] ? Object.values(weeks[editorWk].items || {}).flat() : weekAllItems,
    groupOptions: editorGroups,
    onClose: () => setEditorOpen(false),
    onSave: handleSaveItem,
    onDelete: id => handleDeleteItems([id], editorWk || weekId)
  }), /*#__PURE__*/React.createElement(Lazy, {
    n: "WeekModal",
    open: weekModalOpen,
    existingIds: weekOrder,
    onClose: () => setWeekModalOpen(false),
    onSave: handleAddWeek
  }), qMoveFor && window.QuestionMoveModal && /*#__PURE__*/React.createElement(window.QuestionMoveModal, {
    item: qMoveFor,
    weekId: weekId,
    weeks: weeks,
    weekOrder: weekOrder,
    catTitles: (() => {
      var o = {};
      (activeCategories || []).forEach(c => {
        o[c.id] = c.titleZh || c.title || c.id;
      });
      return o;
    })(),
    onClose: () => {
      setQMoveFor(null);
      setQMoveInit(null);
    },
    onApply: handleQuestionMove,
    initial: qMoveInit
  }), composeOpen && window.ComposeModal && /*#__PURE__*/React.createElement(window.ComposeModal, {
    weeks: weeks,
    weekOrder: weekOrder,
    curWeekId: weekId,
    catTitles: (() => {
      var o = {};
      (activeCategories || []).forEach(c => {
        o[c.id] = c.titleZh || c.title || c.id;
      });
      return o;
    })(),
    onClose: () => setComposeOpen(false),
    onApply: handleCompose,
    initial: composeOpen === true ? null : composeOpen
  }), rpNote && catView && /*#__PURE__*/React.createElement("div", {
    className: "rp-note",
    role: "status"
  }, /*#__PURE__*/React.createElement("div", {
    className: "rp-note-ico"
  }, rpNote.allDone ? '🏆' : rpNote.stepDone ? '🎉' : '✅'), /*#__PURE__*/React.createElement("div", {
    className: "rp-note-t"
  }, /*#__PURE__*/React.createElement("b", null, rpNote.allDone ? '期中考總複習全部完成！' : rpNote.stepDone ? `${rpNote.stepName} 過關了！` : '這個練習完成了！'), /*#__PURE__*/React.createElement("span", null, rpNote.secs, " \u79D2\u5F8C\u56DE\u5230\u5730\u5716\u770B\u9032\u5EA6")), /*#__PURE__*/React.createElement("button", {
    className: "rp-btn",
    onClick: () => backToReviewMap(rpNote.key)
  }, "\u99AC\u4E0A\u56DE\u5730\u5716"), /*#__PURE__*/React.createElement("button", {
    className: "rp-btn rp-btn-ghost",
    onClick: () => setRpNote(null)
  }, "\u7559\u5728\u9019\u88E1\u770B\u7B54\u6848")), rpOpen && rpProg && window.ReviewPathMap && /*#__PURE__*/React.createElement(window.ReviewPathMap, {
    rp: rpProg,
    isTeacher: isTeacher,
    just: rpJust,
    onClose: () => {
      setRpOpen(false);
      setRpJust(null);
    },
    onOpenItem: openReviewItem,
    onEdit: () => {
      setRpOpen(false);
      setRpEdit(true);
    }
  }), rpEdit && isTeacher && window.ReviewPathEditor && /*#__PURE__*/React.createElement(window.ReviewPathEditor, {
    gradeKey: grade,
    path: reviewPath,
    weeks: weeks,
    weekOrder: viewOrder,
    categories: activeCategories,
    pacing: pacing,
    weekId: weekId,
    onClose: () => setRpEdit(false)
  }), dailyPreviewOpen && window.DailyPreviewModal && isTeacher && /*#__PURE__*/React.createElement(window.DailyPreviewModal, {
    weeks: weeks,
    weekOrder: viewOrder,
    weekId: weekId,
    grade: grade,
    onClose: () => setDailyPreviewOpen(false)
  }), trashOpen && window.TrashModal && /*#__PURE__*/React.createElement(window.TrashModal, {
    entries: trashList,
    onRestore: restoreFromTrash,
    onClear: () => {
      if (window.confirm('清空垃圾桶？這之後就真的救不回來了。')) {
        window.trashClear(grade).then(() => setTrashList([]));
      }
    },
    onClose: () => setTrashOpen(false)
  }), askPick && /*#__PURE__*/React.createElement("div", {
    className: "modal-backdrop",
    onClick: () => setAskPick(null)
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal-head"
  }, /*#__PURE__*/React.createElement("h3", null, "\u4F60\u662F\u8AAA\u54EA\u4E00\u500B\uFF1F"), /*#__PURE__*/React.createElement("button", {
    className: "modal-close",
    "aria-label": "\u95DC\u9589",
    onClick: () => setAskPick(null)
  }, "\u2715")), /*#__PURE__*/React.createElement("div", {
    className: "modal-body"
  }, /*#__PURE__*/React.createElement("div", {
    className: "field-help",
    style: {
      marginBottom: 12
    }
  }, askPick.title), /*#__PURE__*/React.createElement("div", {
    className: "ask-dym"
  }, askPick.options.map(o => /*#__PURE__*/React.createElement("button", {
    key: o,
    type: "button",
    className: "btn primary",
    onClick: () => {
      var f = askPick.onPick;
      setAskPick(null);
      f(o);
    }
  }, o)))), /*#__PURE__*/React.createElement("div", {
    className: "modal-foot"
  }, /*#__PURE__*/React.createElement("button", {
    className: "btn",
    onClick: () => setAskPick(null)
  }, "\u90FD\u4E0D\u662F")))), /*#__PURE__*/React.createElement(Lazy, {
    n: "GrammarGenModal",
    open: grGenOpen,
    defaultTense: openCat && /^t[1-5]$/.test(openCat) ? openCat : 't1',
    onClose: () => setGrGenOpen(false),
    onCreate: handleGrammarCreate
  }), window.PacingImportModal && /*#__PURE__*/React.createElement(window.PacingImportModal, {
    open: paceOpen,
    gradeKey: grade,
    gradeName: String(grade).toUpperCase(),
    existing: pacing,
    onClose: () => setPaceOpen(false),
    onSave: async (g, weeks) => {
      await window.savePacing(g, weeks);
      showToast(`🏫 學校進度表已存（${weeks.length} 週）`);
    }
  }), window.WordStudyModal && /*#__PURE__*/React.createElement(window.WordStudyModal, _extends({
    open: wsGenOpen,
    categories: activeCategories,
    defaultGrade: /^g[1-6]$/.test(String(grade)) ? grade : 'g4',
    perStudent: !!(window.isSummerTrack && window.isSummerTrack(grade)),
    roster: qsRoster,
    defaultCat: openCat || (activeCategories.find(c => c.id === 'word') ? 'word' : activeCategories[0] && activeCategories[0].id) || 'word'
    /* v493：學校這週的 Word Study 主題先填好（例 W7 ＝ Prefixes mis-, en-, & em-）。
       Alan 本來要自己開 Excel 查再手打，打錯週次就白生一次。 */,
    defaultTopic: askTopic || paceWeek && paceWeek.it.wordStudy || '' /* v517：💬 講的主題最優先 */,
    onClose: () => {
      setWsGenOpen(false);
      setAskTopic('');
    }
  }, genDest(), {
    onCreate: handleWordStudy
  })), window.GrammarNotesModal && /*#__PURE__*/React.createElement(window.GrammarNotesModal, _extends({
    open: gnGenOpen,
    categories: activeCategories,
    defaultGrade: /^g[1-6]$/.test(String(grade)) ? grade : 'g4',
    perStudent: !!(window.isSummerTrack && window.isSummerTrack(grade)),
    roster: qsRoster,
    defaultCat: regenFor && regenFor.catId || openCat || (activeCategories.find(c => c.id === 'grammar') ? 'grammar' : activeCategories[0] && activeCategories[0].id) || 'grammar',
    defaultTitle: askText && askText.title || (regenFor ? regenFor.name : '')
    /* v474：原本的教學重點先填好／v493：沒有的話用學校這週的文法主題。
       ⚠ 用 grammarHw 不是 grammar——上 Writing Activity 那週，
         要練的是沿用過來的那個文法主題（Alan 親自講解的規則）。 */,
    defaultText: askText && askText.text || regenFor && regenFor.text || paceWeek && paceWeek.lt.grammarHw || '' /* v517：💬 貼的最優先 */,
    onClose: () => {
      setGnGenOpen(false);
      setRegenFor(null);
      setAskText(null);
    }
  }, genDest(), {
    onCreate: handleGrammarNotesCreate
  })), /*#__PURE__*/React.createElement(Lazy, _extends({
    n: "ReadingGenModal",
    open: rcGenOpen,
    categories: activeCategories,
    perStudent: !!(window.isSummerTrack && window.isSummerTrack(grade)),
    roster: qsRoster,
    defaultCat: regenFor && regenFor.catId || openCat || (activeCategories.find(c => c.id === 'reading') ? 'reading' : activeCategories[0] && activeCategories[0].id) || 'reading',
    defaultTitle: askText && askText.title || (regenFor ? regenFor.name : '')
    /* v517：💬 直接貼一篇文章進來就能出閱讀理解（本來只能在視窗裡貼） */,
    defaultText: askText && askText.text || '',
    onClose: () => {
      setRcGenOpen(false);
      setRegenFor(null);
      setAskText(null);
    }
  }, genDest(), {
    onCreate: handleReadingCreate
  })), window.AskPanel && /*#__PURE__*/React.createElement(window.AskPanel, {
    open: askOpen,
    categories: activeCategories,
    roster: askRoster,
    catalog: askCatalogText,
    grade: grade,
    redeemReqs: redeemReqs,
    briefing: briefing,
    briefBusy: briefBusy,
    onRefreshBriefing: runAskBriefing,
    briefMuted: briefMuted,
    onToggleBriefMute: toggleBriefMute,
    onBriefGo: tab => {
      try {
        window.__dashGoto = {
          tab
        };
      } catch (e) {}
      setAskOpen(false);
      setDashOpen(true);
    },
    onOpenRedeems: () => {
      try {
        window.__dashGoto = {
          tab: 'stars'
        };
      } catch (e) {}
      setAskOpen(false);
      setDashOpen(true);
    },
    onClose: () => setAskOpen(false),
    onRun: runAskPlan,
    onGenerate: askGenerate,
    onSave: (items, plan, dueDate) => {
      var cat = openCat || (plan.intent === 'reading' && activeCategories.find(c => c.id === 'reading') ? 'reading' : '') || (plan.intent === 'exam' && activeCategories.find(c => c.id === 'mock') ? 'mock' : '') || (plan.intent === 'vocab' && plan.side === 'lt' && activeCategories.find(c => c.id === 'ltvocab') ? 'ltvocab' : '') || activeCategories[0] && activeCategories[0].id || 'vocab';
      return handleAddBuiltItems(items, cat, dueDate);
    }
  }), window.ExamScanModal && /*#__PURE__*/React.createElement(window.ExamScanModal, {
    open: examScanOpen,
    categories: activeCategories,
    defaultCat: activeCategories.find(c => c.id === 'mock') ? 'mock' : openCat || 'reading',
    defaultGrade: grade,
    onClose: () => setExamScanOpen(false),
    onCreate: ({
      _cat,
      ...item
    }) => {
      setExamScanOpen(false);
      return handleAddBuiltItems([item], _cat || 'reading');
    }
  }), window.ExamDraftModal && /*#__PURE__*/React.createElement(window.ExamDraftModal, {
    open: !!examDraft,
    brief: examDraft && examDraft.brief,
    categories: activeCategories,
    defaultCat: activeCategories.find(c => c.id === 'mock') ? 'mock' : openCat || 'reading',
    defaultGrade: grade,
    onClose: () => setExamDraft(null),
    onCreate: ({
      _cat,
      ...item
    }) => {
      setExamDraft(null);
      return handleAddBuiltItems([item], _cat || 'reading');
    }
  }), window.ExamPrepModal && /*#__PURE__*/React.createElement(window.ExamPrepModal, {
    open: !!examSide,
    side: examSide,
    pace: pacing,
    weeks: weeks,
    weekOrder: viewOrder,
    weekId: weekId,
    categories: activeCategories,
    onClose: () => setExamSide(null),
    onGenerate: ({
      words,
      title
    }) => {
      setExamSide(null);
      /* 走「在這一組再出一份」那條既有的路：單字先填好，題型預設全開。
         ⚠ 用 regenFor 是因為 QuickSetModal 的 defaultText／defaultTitle 都吃它。 */
      setRegenFor({
        name: title,
        catId: 'vocab',
        text: window.examPasteText ? window.examPasteText(words) : ''
      });
      setQuickSetOpen(true);
    }
  }), /*#__PURE__*/React.createElement(Lazy, _extends({
    n: "QuickSetModal",
    open: quickSetOpen,
    categories: activeCategories,
    perStudent: !!(window.isSummerTrack && window.isSummerTrack(grade)),
    roster: qsRoster,
    defaultCat: regenFor && regenFor.catId || openCat || activeCategories[0] && activeCategories[0].id || 'vocab',
    defaultGrade: grade,
    defaultTitle: regenFor ? regenFor.name : '',
    defaultText: regenFor && regenFor.text || '' /* v474：現成的單字先填好，不用再貼一次 */,
    defaultImages: regenFor && regenFor.images || null /* v475：圖片照抄 */,
    alreadyHave: regenFor && regenFor.have || null /* v475：已經有的題型先取消勾選 */
  }, genDest(), {
    /* v833：可以選放這一組／另開一組／別週 */
    onClose: () => {
      setQuickSetOpen(false);
      setRegenFor(null);
    },
    onCreate: handleQuickSet
  })), /*#__PURE__*/React.createElement(Lazy, {
    n: "TermSetupModal",
    open: termOpen,
    existingIds: weekOrder,
    gradeLabel: _gradeOf(grade, {
      g1: '一年級',
      g2: '二年級',
      g4: '四年級',
      g5: '五年級',
      g6: '六年級',
      g3: '三年級',
      summer: '暑假',
      grammar: '文法核心'
    }),
    prefix: _gradeOf(grade, {
      g1: 'g1-',
      g2: 'g2-',
      g4: 'g4-',
      g5: 'g5-',
      g6: 'g6-',
      g3: '',
      summer: 'sl-',
      grammar: 'gr-'
    }),
    categories: activeCategories,
    onClose: () => setTermOpen(false),
    onCreate: handleCreateTerm
  }), /*#__PURE__*/React.createElement(Lazy, {
    n: "ExportModal",
    open: exportOpen,
    weeks: weeks,
    weekOrder: weekOrder,
    onClose: () => setExportOpen(false),
    showToast: showToast
  }), /*#__PURE__*/React.createElement(Lazy, {
    n: "WeekModal",
    open: weekEditOpen,
    existingIds: weekOrder,
    onClose: () => setWeekEditOpen(false),
    onSave: handleEditWeekSave,
    editWeek: {
      id: weekId,
      label: week.label || '',
      dateRange: week.dateRange || '',
      theme: week.theme || '',
      themeZh: week.themeZh || ''
    }
  }), reviewFor && window.ReviewGroupModal && /*#__PURE__*/React.createElement(window.ReviewGroupModal, {
    open: true,
    groupName: reviewFor.name,
    catId: reviewFor.catId,
    items: reviewFor.items,
    curWeekId: weekId,
    grade: grade,
    weekChoices: viewOrder.map(id => ({
      id,
      label: weeks[id] && (weeks[id].label || weeks[id].id) || id
    })),
    onClose: () => setReviewFor(null),
    onCreate: handleCreateReview
  }), regenFor && regenFor.pick && /*#__PURE__*/React.createElement("div", {
    className: "modal-backdrop",
    onClick: () => setRegenFor(null)
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("div", {
    className: "modal-head"
  }, /*#__PURE__*/React.createElement("h3", null, "\u9019\u7D44\u518D\u51FA\u984C ", /*#__PURE__*/React.createElement("em", null, "\u52A0\u9032\u300C", regenFor.name, "\u300D\u9019\u4E00\u7D44")), /*#__PURE__*/React.createElement("button", {
    className: "modal-close",
    "aria-label": "\u95DC\u9589",
    onClick: () => setRegenFor(null)
  }, "\u2715")), /*#__PURE__*/React.createElement("div", {
    className: "modal-body"
  }, /*#__PURE__*/React.createElement("div", {
    className: "field-help",
    style: {
      marginBottom: 12
    }
  }, "\u51FA\u597D\u7684\u55AE\u5143\u6703\u7528\u540C\u4E00\u500B\u540D\u5B57\uFF0C", /*#__PURE__*/React.createElement("b", null, "\u76F4\u63A5\u6392\u5728\u9019\u4E00\u7D44\u5E95\u4E0B"), "\u2014\u2014\u4E0D\u6703\u8B8A\u6210\u53E6\u5916\u4E00\u7D44\u3002 \u539F\u672C\u7684\u984C\u76EE\u4E00\u984C\u90FD\u4E0D\u6703\u52D5\uFF0C\u4F60\u53EF\u4EE5\u51FA\u5B8C\u518D\u628A\u4E0D\u597D\u7684\u522A\u6389\u3002"), /*#__PURE__*/React.createElement("div", {
    className: "edit-make"
  }, /*#__PURE__*/React.createElement("button", {
    className: "edit-make-btn quick",
    onClick: () => {
      setRegenFor(r => ({
        ...r,
        pick: false
      }));
      setQuickSetOpen(true);
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "emk-ico"
  }, "\uD83D\uDD24"), /*#__PURE__*/React.createElement("span", {
    className: "emk-txt"
  }, /*#__PURE__*/React.createElement("b", null, "\u4E00\u9375\u51FA\u55AE\u5B57"), /*#__PURE__*/React.createElement("em", null, "\u8CBC\u55AE\u5B57\u8868 \u2192 \u55AE\u5B57\u5361\u30FB\u6E2C\u9A57\u30FB\u914D\u5C0D\u30FB\u586B\u7A7A\u30FB\u807D\u5BEB"))), /*#__PURE__*/React.createElement("button", {
    className: "edit-make-btn gn",
    onClick: () => {
      setRegenFor(r => ({
        ...r,
        pick: false
      }));
      setGnGenOpen(true);
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "emk-ico"
  }, "\u270F\uFE0F"), /*#__PURE__*/React.createElement("span", {
    className: "emk-txt"
  }, /*#__PURE__*/React.createElement("b", null, "\u4E00\u9375\u51FA\u6587\u6CD5"), /*#__PURE__*/React.createElement("em", null, "\u4E0A\u50B3\u4F5C\u696D\u7167\u7247\uFF0F\u8CBC\u6587\u5B57 \u2192 \u4E92\u52D5\u6559\u5B78\u30FB\u9078\u64C7\u30FB\u586B\u7A7A\u30FB\u4E2D\u7FFB\u82F1"))), /*#__PURE__*/React.createElement("button", {
    className: "edit-make-btn rc",
    onClick: () => {
      setRegenFor(r => ({
        ...r,
        pick: false
      }));
      setRcGenOpen(true);
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "emk-ico"
  }, "\uD83D\uDCD6"), /*#__PURE__*/React.createElement("span", {
    className: "emk-txt"
  }, /*#__PURE__*/React.createElement("b", null, "\u4E00\u9375\u51FA\u95B1\u8B80\u7406\u89E3"), /*#__PURE__*/React.createElement("em", null, "\u8CBC\u6587\u7AE0 \u2192 \u80CC\u666F\u77E5\u8B58\u30FB\u9078\u64C7\u30FB\u7C21\u7B54\u30FB\u95B1\u8B80\u6280\u5DE7"))))))), toast && (typeof toast === 'string' ? /*#__PURE__*/React.createElement("div", {
    className: "toast"
  }, toast) : /*#__PURE__*/React.createElement("div", {
    className: "toast toast-undo"
  }, toast.msg, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => {
      var f = toast.undo;
      setToast(null);
      f && f();
    }
  }, "\u5FA9\u539F"))), grade && !cloudSeen && !cloudSlow && /*#__PURE__*/React.createElement("div", {
    className: "cloud-sync-pill",
    role: "status"
  }, "\u6B63\u5728\u8B80\u53D6\u6700\u65B0\u5167\u5BB9\u2026"), cloudSlow && !cloudSeen && /*#__PURE__*/React.createElement("div", {
    className: "save-fail-bar cloud-slow-bar"
  }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("b", null, "\u26A0 \u9084\u6C92\u9023\u4E0A\u96F2\u7AEF"), "\uFF1A\u73FE\u5728\u770B\u5230\u7684\u53EF\u80FD\u4E0D\u662F\u6700\u65B0\u7684\u9031\u6B21\u8207\u4F5C\u696D\u3002"), /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      try {
        location.reload();
      } catch (e) {}
    }
  }, "\u91CD\u65B0\u8F09\u5165")), recoverInfo && recoverInfo.grade === grade && (() => {
    /* 出題內容接回來、建立或丟掉之後就從提示裡拿掉 */
    var still = new Set(genKeptFor(grade).map(e => e.id));
    var gen = recoverInfo.gen.filter(e => still.has(e.id));
    var lostN = recoverInfo.missing.length + recoverInfo.edits.length;
    if (!lostN && !recoverInfo.drafts.length && !gen.length) {
      /* v806：修改沒存到，但雲端後來又改過——不能直接蓋，讓老師選 */
      if (recoverInfo.clash.length) return /*#__PURE__*/React.createElement("div", {
        className: "save-fail-bar recover-bar recover-ask",
        role: "status"
      }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("b", null, "\u6709 ", recoverInfo.clash.length, " \u500B\u55AE\u5143\u7684\u4FEE\u6539\u4E0A\u6B21\u6C92\u5B58\u5230\uFF0C\u4F46\u5F8C\u4F86\u53C8\u6539\u904E"), "\uFF08", obxNames(recoverInfo.clash), "\uFF09\u3002\u5982\u679C\u73FE\u5728\u7684\u5167\u5BB9\u662F\u5C0D\u7684\uFF0C\u5C31\u7528\u73FE\u5728\u7684\u3002"), /*#__PURE__*/React.createElement("button", {
        onClick: clashKeep
      }, "\u7528\u73FE\u5728\u7684"), /*#__PURE__*/React.createElement("button", {
        className: "ghost",
        onClick: clashUse
      }, "\u63DB\u56DE\u6C92\u5B58\u5230\u7684\u90A3\u4E00\u7248"));
      if (!recoverInfo.remade.length) return null;
      return /*#__PURE__*/React.createElement("div", {
        className: "save-fail-bar recover-bar recover-ok",
        role: "status"
      }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("b", null, "\u2713 \u6C92\u6709\u6771\u897F\u907A\u5931"), "\uFF1A\u4E0A\u6B21\u6709 ", recoverInfo.remade.length, " \u500B\u55AE\u5143\u6C92\u5B58\u6210\u529F\uFF0C\u4F46\u4F60\u5F8C\u4F86\u91CD\u505A\u7684\u5DF2\u7D93\u5728\u96F2\u7AEF\u4E86\uFF08", obxNames(recoverInfo.remade), "\uFF09\u3002"), /*#__PURE__*/React.createElement("button", {
        onClick: dropRemade
      }, "\u77E5\u9053\u4E86"));
    }
    return /*#__PURE__*/React.createElement("div", {
      className: "save-fail-bar recover-bar"
    }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("b", null, "\u26A0 \u4E0A\u6B21\u6709\u5167\u5BB9\u6C92\u5B58\u9032\u96F2\u7AEF"), recoverInfo.missing.length > 0 && /*#__PURE__*/React.createElement(React.Fragment, null, "\uFF1A\u627E\u5230 ", recoverInfo.missing.length, " \u500B\u55AE\u5143\uFF08", obxNames(recoverInfo.missing), "\uFF09\u3002"), recoverInfo.edits.length > 0 && /*#__PURE__*/React.createElement(React.Fragment, null, recoverInfo.missing.length ? '還有 ' : '：找到 ', recoverInfo.edits.length, " \u500B\u820A\u55AE\u5143\u7684\u4FEE\u6539\uFF08", obxNames(recoverInfo.edits), "\uFF09\u3002"), recoverInfo.drafts.length > 0 && /*#__PURE__*/React.createElement(React.Fragment, null, " \u7DE8\u8F2F\u5230\u4E00\u534A\u7684\u8349\u7A3F\uFF1A", recoverInfo.drafts.slice(0, 3).map(d => `${d.form.title || '(沒標題)'}（${(weeks[d.weekId] || {}).label || d.weekId}）`).join('、'), "\u3002\u5230\u90A3\u4E00\u9031\u6309\u300C\u65B0\u589E\u300D\u9078\u540C\u4E00\u7A2E\u984C\u578B\uFF0C\u5C31\u6703\u554F\u4F60\u8981\u4E0D\u8981\u63A5\u56DE\u4F86\u3002"), gen.length > 0 && /*#__PURE__*/React.createElement(React.Fragment, null, " \u51FA\u597D\u9084\u6C92\u5EFA\u7ACB\u7684\u984C\u76EE\uFF1A", gen.slice(0, 3).map(e => `${e.title || '(沒取名)'}（打開「${GEN_KIND_ZH[e.kind] || e.kind}」接回來）`).join('、'), "\u3002")), lostN > 0 && /*#__PURE__*/React.createElement("button", {
      onClick: restoreMissing
    }, "\u88DC\u56DE ", lostN, " \u500B\u55AE\u5143"), lostN > 0 && /*#__PURE__*/React.createElement("button", {
      className: "ghost",
      onClick: dropMissing
    }, "\u4E0D\u8981\u4E86"), lostN === 0 && recoverInfo.drafts.length > 0 && /*#__PURE__*/React.createElement("button", {
      onClick: () => goWeekId(recoverInfo.drafts[0].weekId)
    }, "\u53BB\u90A3\u4E00\u9031"), /*#__PURE__*/React.createElement("button", {
      className: "ghost",
      onClick: () => setRecoverInfo(null)
    }, "\u5148\u95DC\u6389"));
  })(), saveFail && (() => {
    var here = saveFail.grade === grade;
    var held = obxLoad().filter(e => e.grade === saveFail.grade && saveFail.ids.indexOf(e.item.id) >= 0).concat(oeLoad().filter(e => (saveFail.edits || []).indexOf(oeId(e)) >= 0)); // v806：舊單元的修改也算
    var gName = String(saveFail.grade || '').toUpperCase();
    return /*#__PURE__*/React.createElement("div", {
      className: "save-fail-bar"
    }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("b", null, "\u26A0 ", here ? '剛剛那次變更' : `${gName} 的一次變更`, "\u6C92\u6709\u5B58\u9032\u96F2\u7AEF"), "\uFF1A", saveFail.msg, held.length > 0 && /*#__PURE__*/React.createElement(React.Fragment, null, "\u3000", held.length, " \u500B\u55AE\u5143\u5DF2\u7559\u5E95\u5728\u9019\u53F0\u88DD\u7F6E\uFF08", obxNames(held), "\uFF09\u3002"), keepFailed && /*#__PURE__*/React.createElement(React.Fragment, null, "\u3000\u26A0 \u9019\u53F0\u700F\u89BD\u5668\u7A7A\u9593\u4E0D\u5920\uFF0C\u6C92\u8FA6\u6CD5\u7559\u5E95\u2014\u2014\u5148\u4E0D\u8981\u95DC\u6389\u9019\u500B\u9801\u9762\u3002"), !here && /*#__PURE__*/React.createElement(React.Fragment, null, "\u3000\u5207\u56DE ", gName, " \u624D\u80FD\u518D\u5B58\u3002"), here && saveFail.stale && /*#__PURE__*/React.createElement(React.Fragment, null, "\u3000\u5982\u679C\u9084\u6539\u904E\u5225\u7684\u5730\u65B9\uFF0C\u8ACB\u6AA2\u67E5\u4E00\u4E0B\uFF0C\u6C92\u770B\u5230\u5C31\u518D\u505A\u4E00\u6B21\u3002"), pendingN > 0 && syncSlow && /*#__PURE__*/React.createElement(React.Fragment, null, "\u3000\u26A0 \u53E6\u5916\u9084\u6709\u5167\u5BB9\u5728\u7B49\u96F2\u7AEF\u56DE\u61C9\uFF0C\u5148\u4E0D\u8981\u95DC\u6389\u9019\u500B\u9801\u9762\u3002")), here && !saveFail.stale && /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        if (saveWeeksSafe(saveFail.weeks)) setSaveFail(null);
      }
    }, "\u518D\u5B58\u4E00\u6B21"), here && saveFail.stale && held.length > 0 && /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        var r = restoreUnits(held);
        if (r) {
          setSaveFail(null);
          showToast(`補回 ${r.added + r.fixed} 個單元`);
        }
      }
    }, "\u88DC\u56DE ", held.length, " \u500B\u55AE\u5143"), /*#__PURE__*/React.createElement("button", {
      className: "ghost",
      onClick: () => setSaveFail(null)
    }, "\u5148\u95DC\u6389"));
  })(), isTeacher && !saveFail && (pendingN > 0 || savedAt > 0) && /*#__PURE__*/React.createElement("div", {
    className: 'sync-chip' + (pendingN > 0 ? syncSlow ? ' slow' : '' : ' ok'),
    role: "status"
  }, pendingN === 0 ? '✓ 已存進雲端' : !syncSlow ? '⏳ 存進雲端中…' : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("b", null, "\u26A0 \u9084\u6C92\u5B58\u9032\u96F2\u7AEF"), "\uFF1A", typeof navigator !== 'undefined' && navigator.onLine === false ? '現在沒有網路。' : '雲端一直沒回應。', "\u5148\u4E0D\u8981\u95DC\u6389\u6216\u91CD\u65B0\u6574\u7406\u9019\u500B\u9801\u9762\u3002", keepFailed ? '（這台瀏覽器空間不夠，沒辦法留底）' : '（新建和修改的單元都有留底在這台裝置）')), mistakesOpen && user && /*#__PURE__*/React.createElement(window.MistakesPanel, {
    user: user,
    progressItems: myProgressItems,
    weeks: weeks,
    weekOrder: viewOrder,
    categories: activeCategories,
    fixed: myFixed,
    treat: myTreat,
    onClose: () => setMistakesOpen(false)
  }), user && window.TrickOrTreat && /*#__PURE__*/React.createElement(window.TrickOrTreat, {
    user: user,
    treat: myTreat,
    isTeacher: isTeacher
  }), user && window.SantaGift && /*#__PURE__*/React.createElement(window.SantaGift, {
    user: user,
    treat: myTreat,
    isTeacher: isTeacher
  }), sprint && sprint === grade && window.ExamSprintPlayer && /*#__PURE__*/React.createElement(window.ExamSprintPlayer, {
    key: sprint,
    grade: sprint,
    qmProg: qmProgress,
    isTeacher: isTeacher,
    auto: sprintAutoRef.current,
    onClose: () => {
      setSprint('');
      scrollPageToTop();
    }
  }), starsOpen && user && /*#__PURE__*/React.createElement(window.StarsPanel, {
    user: user,
    onClose: () => setStarsOpen(false),
    weeks: weeks,
    weekOrder: viewOrder,
    progItems: qmProgress,
    checkin: myCheckin,
    fixed: myFixed,
    treat: myTreat,
    mx: userProfile.mx,
    onOpenDress: () => {
      setStarsOpen(false);
      if (window.mxOpenDress) window.mxOpenDress();
    }
  }), checkinOpen && window.CheckinPanel && /*#__PURE__*/React.createElement(window.CheckinPanel, {
    user: user,
    checkin: myCheckin,
    dailyLock: dailyLock,
    onClose: () => setCheckinOpen(false)
  }), growthOpen && /*#__PURE__*/React.createElement(window.GrowthReport, {
    weeks: weeks,
    weekOrder: viewOrder,
    qmProg: qmProgress,
    categories: activeCategories,
    studentName: user ? user.displayName || '' : '',
    onClose: () => setGrowthOpen(false)
  }), reviewOpen && window.ReviewFlashcardModal && /*#__PURE__*/React.createElement(window.ReviewFlashcardModal, {
    words: reviewWords,
    onClose: () => setReviewOpen(false)
  }), tourOpen && /*#__PURE__*/React.createElement(window.SpotlightTour, {
    onClose: dismissTour,
    onEmpty: () => {
      setTourOpen(false);
      setWelcomeOpen(true);
    }
  })), welcomeOpen && /*#__PURE__*/React.createElement(window.WelcomeGuide, {
    onClose: dismissWelcome
  }), dashOpen && isTeacher && /*#__PURE__*/React.createElement(Lazy, {
    n: "TeacherDashboard",
    onClose: () => runWave(() => setDashOpen(false)),
    weeks: weeks,
    weekOrder: weekOrder,
    grade: grade
  }), user && window.WandLayer && /*#__PURE__*/React.createElement(window.WandLayer, {
    treat: myTreat
  }), "   ", starBurst && /*#__PURE__*/React.createElement(window.StarBurst, {
    onDone: () => setStarBurst(false)
  }), showLoader && /*#__PURE__*/React.createElement(window.LoadingScreen, {
    fading: loaderFading
  }));
}
var root = ReactDOM.createRoot(document.getElementById("root"));
root.render(/*#__PURE__*/React.createElement(App, null));