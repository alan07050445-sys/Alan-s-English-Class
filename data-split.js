/* data-split.js — 課程內容「一週一份文件」
 *
 * 為什麼：一個年級的所有週次存在同一份文件，Firestore 上限 1 MB，G4 快滿了。
 *
 * 做法：window.courseDoc('data_g4') 回傳一個長得跟 Firestore 文件一樣的東西
 * （onSnapshot／get／set），各年級的程式照舊用它，底下自己決定讀寫哪裡：
 *
 *   舊格式（預設）  class/data_g4                  ← 跟以前完全一樣
 *   新格式          class/data_g4__index           { split:true, weekIds, weekOrder }
 *                   class/data_g4__w__<週次>       { week: {...} }
 *                   class/data_g4                  留著不動（拆週後課程不再讀它；排行榜仍在這裡）
 *
 * 切換只看雲端的 __index，不用重新上線。搬資料／退回用 window.courseSplit（老師登入才寫得進去）。
 * 放在同一個 class 集合，沿用現有規則（大家可讀、老師可寫），不用改 firestore.rules。
 *
 * ⚠ 最怕的事：只載到一部分就當成全部（以前整個年級被空白蓋掉過）。所以：
 *   · 還沒從伺服器確認用哪種格式之前，不送任何資料、也不准存。
 *   · 新格式要每一週都到齊才送出；有一週缺就不送（寧可顯示「還沒連上雲端」）。
 *   · 只有明確的 FieldValue.delete() 才刪週次文件，「這次沒帶到」不算刪除。
 */
(function () {
  const col = () => firebase.firestore().collection('class');
  const indexId = (base) => base + '__index';
  const weekId = (base, wid) => base + '__w__' + wid;

  function stable(v) {
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') {
      return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined)
        .map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    }
    return JSON.stringify(v === undefined ? null : v);
  }
  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return s.length + ':' + (h >>> 0).toString(36);
  }
  const isDelete = (v) => {
    try { return !!(v && typeof v.isEqual === 'function' && v.isEqual(firebase.firestore.FieldValue.delete())); }
    catch (e) { return false; }
  };
  const hasSentinel = (v) => {
    if (!v || typeof v !== 'object') return false;
    if (typeof v.isEqual === 'function') return true;
    return Object.values(v).some(hasSentinel);
  };
  const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const synth = (exists, data, fromCache) => ({ exists, data: () => clone(data), metadata: { fromCache: !!fromCache } });
  const SERVER = { source: 'server' };

  function makeCourseDoc(base) {
    const baseRef = () => col().doc(base);
    const idxRef = () => col().doc(indexId(base));
    const weekRef = (wid) => col().doc(weekId(base, wid));

    const subs = new Set();
    let st = null;   // 有人訂閱時才存在

    const fresh = () => ({ mode: null, index: null, baseSnap: null, weeks: new Map(), unWeek: new Map(), unIdx: null, unBase: null, last: null });

    // 各年級的程式只看這三樣；_version 一定要帶，不然會被當成新文件、拿種子寫回去
    const shape = (index, weeks) => ({
      _version: index._version, weeks, weekOrder: index.weekOrder || Object.keys(weeks).sort(),
    });

    function fail(err) { subs.forEach(s => s.err && s.err(err)); }

    function assembled() {
      if (!st || !st.index) return null;
      const weeks = {};
      let fromCache = false;
      for (const wid of st.index.weekIds || []) {
        const s = st.weeks.get(wid);
        if (!s || !s.exists) return null;           // 缺一週就不送
        weeks[wid] = (s.data() || {}).week;
        if (s.metadata && s.metadata.fromCache) fromCache = true;
      }
      return synth(true, shape(st.index, weeks), fromCache);
    }

    function emit() {
      if (!st || !st.mode) return;
      const snap = st.mode === 'legacy' ? st.baseSnap : assembled();
      if (!snap) return;
      st.last = snap;
      subs.forEach(s => s.next(snap));
    }

    function stopWeeks() {
      st.unWeek.forEach(un => un());
      st.unWeek.clear();
      st.weeks.clear();
    }

    function watchWeeks(ids) {
      const want = new Set(ids);
      st.unWeek.forEach((un, wid) => { if (!want.has(wid)) { un(); st.unWeek.delete(wid); st.weeks.delete(wid); } });
      const mine = st;
      ids.forEach(wid => {
        if (mine.unWeek.has(wid)) return;
        mine.unWeek.set(wid, () => {});               // 先佔位，避免快取同步回呼時重複訂閱
        const un = weekRef(wid).onSnapshot(s => {
          if (st !== mine || !mine.unWeek.has(wid)) return;
          mine.weeks.set(wid, s);
          emit();
        }, fail);
        mine.unWeek.set(wid, un);
      });
    }

    // 先看索引、再決定讀什麼：拆週後就不用下載那份舊的大文件
    function start() {
      st = fresh();
      const mine = st;
      mine.unIdx = idxRef().onSnapshot({ includeMetadataChanges: true }, s => {
        if (st !== mine) return;
        const d = s.exists ? (s.data() || {}) : null;
        const fromCache = !!(s.metadata && s.metadata.fromCache);
        if (d && d.split === true) {
          const switched = mine.mode !== 'split';
          const changed = switched || stable(mine.index) !== stable(d);
          if (switched) { mine.unBase && mine.unBase(); mine.unBase = null; mine.baseSnap = null; mine.last = null; }
          mine.mode = 'split';
          mine.index = d;
          if (changed) { watchWeeks(d.weekIds || []); emit(); }
          return;
        }
        if (fromCache) return;                        // 本機說「沒有拆」不算數，等伺服器
        if (mine.mode === 'legacy') return;
        mine.mode = 'legacy';
        mine.index = null;
        mine.last = null;
        stopWeeks();
        mine.unBase = baseRef().onSnapshot(b => {
          if (st !== mine || mine.mode !== 'legacy') return;
          mine.baseSnap = b;
          emit();
        }, fail);
      }, fail);
    }

    function stop() {
      if (!st) return;
      stopWeeks();
      st.unIdx && st.unIdx();
      st.unBase && st.unBase();
      st = null;
    }

    function onSnapshot(next, err) {
      const sub = { next, err };
      subs.add(sub);
      if (!st) start();
      else if (st.last) next(st.last);
      return () => { subs.delete(sub); if (!subs.size) stop(); };
    }

    async function readIndex() {
      if (st && st.mode) return st.mode === 'split' ? st.index : null;
      const s = await idxRef().get(SERVER);
      const d = s.exists ? (s.data() || {}) : null;
      return d && d.split === true ? d : null;
    }

    async function get(opts) {
      const idx = (opts && opts.source === 'server')
        ? await idxRef().get(SERVER).then(s => (s.exists && s.data().split === true ? s.data() : null))
        : await readIndex();
      if (!idx) return baseRef().get(opts);
      const ws = await Promise.all((idx.weekIds || []).map(w => weekRef(w).get(opts)));
      const weeks = {};
      (idx.weekIds || []).forEach((wid, i) => {
        if (!ws[i].exists) throw new Error('缺少週次資料：' + wid);
        weeks[wid] = ws[i].data().week;
      });
      return synth(true, shape(idx, weeks), false);
    }

    async function set(payload, opts) {
      const idx = await readIndex();
      if (!idx) return baseRef().set(payload, opts);
      if (!opts || !opts.merge) throw new Error('課程資料只能用 merge 存');
      const { weeks, weekOrder, ...rest } = payload || {};
      const ready = !subs.size || !!(st && st.last);   // 這次連線至少完整載入過一次
      if (weeks && !ready) throw new Error('課程資料還沒載完整，先不要存');
      const batch = firebase.firestore().batch();
      const FV = firebase.firestore.FieldValue;
      const have = new Set(idx.weekIds || []);
      const added = [], removed = [];
      let n = 0;
      Object.entries(weeks || {}).forEach(([wid, w]) => {
        if (isDelete(w)) {
          if (!have.has(wid)) return;
          batch.delete(weekRef(wid)); removed.push(wid); n++;
          return;
        }
        const old = st && st.weeks.get(wid);
        const same = have.has(wid) && old && old.exists && !hasSentinel(w) && stable(old.data().week) === stable(w);
        if (same) return;                             // 沒改到的週不寫
        batch.set(weekRef(wid), { week: w }, { merge: true }); n++;
        if (!have.has(wid)) added.push(wid);
      });
      const idxPatch = { ...rest };
      if (weekOrder) idxPatch.weekOrder = weekOrder;
      if (added.length) idxPatch.weekIds = FV.arrayUnion(...added);
      if (Object.keys(idxPatch).length) { batch.set(idxRef(), idxPatch, { merge: true }); n++; }
      if (removed.length) { batch.set(idxRef(), { weekIds: FV.arrayRemove(...removed) }, { merge: true }); n++; }
      if (n) await batch.commit();
    }

    return { onSnapshot, get, set, baseId: base };
  }

  const cache = {};
  window.courseDoc = (base) => cache[base] || (cache[base] = makeCourseDoc(base));

  /* ── 搬資料／退回／檢查（在老師登入的瀏覽器主控台執行）───────────── */
  async function loadServer(base) {
    const [b, i] = await Promise.all([col().doc(base).get(SERVER), col().doc(indexId(base)).get(SERVER)]);
    return { base: b.exists ? b.data() : null, index: i.exists ? i.data() : null };
  }

  async function migrate(base) {
    const { base: d, index } = await loadServer(base);
    if (index && index.split) throw new Error(base + ' 已經是新格式');
    if (!d || !d.weeks || !Object.keys(d.weeks).length) throw new Error(base + ' 沒有可搬的週次');
    const ids = Object.keys(d.weeks);
    const before = stable(d.weeks);
    for (const wid of ids) await col().doc(weekId(base, wid)).set({ week: d.weeks[wid] });
    const back = {};
    for (const wid of ids) {
      const s = await col().doc(weekId(base, wid)).get(SERVER);
      back[wid] = s.exists ? s.data().week : null;
    }
    if (stable(back) !== before) throw new Error('複製後比對不一致，沒有切換');
    const again = (await col().doc(base).get(SERVER)).data();
    if (stable(again.weeks) !== before) throw new Error('搬的途中有人改了內容，沒有切換，請重跑');
    await col().doc(indexId(base)).set({
      split: true, weekIds: ids, _version: d._version || 1,
      weekOrder: Array.isArray(d.weekOrder) && d.weekOrder.length ? d.weekOrder : ids.slice().sort(),
      baseHash: hash(before), at: Date.now(),
    });
    return { weeks: ids.length, bytes: before.length };
  }

  async function rollback(base) {
    const { index } = await loadServer(base);
    if (!index || !index.split) throw new Error(base + ' 目前不是新格式');
    const weeks = {};
    for (const wid of index.weekIds) {
      const s = await col().doc(weekId(base, wid)).get(SERVER);
      if (!s.exists) throw new Error('缺少週次資料：' + wid);
      weeks[wid] = s.data().week;
    }
    // update 會整個換掉 weeks 欄位（超過 1 MB 會直接失敗，開關維持新格式、資料不受影響）
    await col().doc(base).update({ weeks, weekOrder: index.weekOrder });
    await col().doc(indexId(base)).set({ split: false, at: Date.now() }, { merge: true });
    return { weeks: index.weekIds.length };
  }

  // 切換之後有沒有舊分頁又寫進舊文件
  async function check(base) {
    const { base: d, index } = await loadServer(base);
    const split = !!(index && index.split);
    return { split, weeks: split ? index.weekIds.length : Object.keys((d && d.weeks) || {}).length,
      oldDocChanged: split ? hash(stable((d && d.weeks) || {})) !== index.baseHash : false };
  }

  async function isSplit(base) {
    const s = await col().doc(indexId(base)).get(SERVER);
    return !!(s.exists && s.data().split);
  }

  window.courseSplit = { migrate, rollback, check, isSplit };
})();
