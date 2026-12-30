/* xmas-gift.js — v822 🎅 聖誕老人的禮盒（Alan 2026-12-22：倒數結束後，聖誕老人從右上角騎馴鹿下來送禮盒，300~2000）
 *
 * 規則跟萬聖節的南瓜一樣：
 *   · 獎品由「帳號＋活動」算出來，不是當場抽——重新整理不會變，雲端也只存「領取時間」，改數字沒有用。
 *   · 只有活動期間的領取時間才算數；每個人只有一次。
 *   · 存在 progress/{uid}.treat.xmas2026，跟南瓜同一個欄位，所以讀取和老師後台都不用另外接。
 * 這裡把 window.computeTreatStars 包一層（南瓜＋禮盒），右上角星星、星星面板、老師後台三處會一起算進來。
 * v823：window.computeAutoStars 也包一層＝12/25 當天練習雙倍。
 * ⚠ 這個檔案聖誕節過後也不能拿掉，不然學生拿到的星星會變少。
 * 必須排在 data 之後載入。畫面在 components-shell.jsx 的 SantaGift。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.XmasGift = api; api.install(root); }
})(typeof self !== 'undefined' ? self : this, function () {
  const KEY = 'xmas2026';
  const OPEN = Date.parse('2026-12-25T00:00:00+08:00');
  const END  = Date.parse('2026-12-28T00:00:00+08:00');   // 12/27（日）整天都還能領，週末才上線的孩子也拿得到
  /* v823（Alan：「當天練習 points double」）：12/25 當天第一次完成的練習，星星 ×2 */
  const DBL_FROM = OPEN, DBL_TO = Date.parse('2026-12-26T00:00:00+08:00');
  /* [點數, 權重]（合計 100）→ 平均約 479 */
  const TABLE = [[300, 26], [350, 16], [400, 14], [450, 10], [500, 10], [600, 8], [700, 5], [800, 4], [900, 2.5], [1000, 2], [1200, 1.2], [1500, .8], [2000, .5]];

  /* v838（Alan 2026-12-30）：有兩位學生聖誕那三天沒打開，補開一天，只給他們。
     who＝tagOf(uid)，不放名字和帳號。⚠ 這段以後也不能拿掉，不然他們那天領的星星會消失。 */
  const EXTRA = { from: Date.parse('2026-12-30T00:00:00+08:00'), to: Date.parse('2026-12-31T00:00:00+08:00'), who: ['1koj9n7', 'lcv3ab'] };

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
    return h >>> 0;
  }
  const unit = (str) => hash(str) / 4294967296;   // 字串 → 0~1 固定的數
  const tagOf = (uid) => hash('xmas2026b:' + uid).toString(36);
  function pick(u) {
    let left = u * TABLE.reduce((n, t) => n + t[1], 0);
    for (const [v, w] of TABLE) { left -= w; if (left < 0) return v; }
    return TABLE[0][0];
  }
  const prize = (uid) => (uid ? pick(unit(KEY + ':' + uid)) : 0);
  const isOpen = (at, uid) => {
    const t = at === undefined ? Date.now() : at;
    return typeof t === 'number' && ((t >= OPEN && t < END) || (!!uid && t >= EXTRA.from && t < EXTRA.to && EXTRA.who.includes(tagOf(uid))));
  };
  const claimedAt = (treat, uid) => { const t = treat && treat[KEY]; return isOpen(t === undefined ? null : t, uid) ? t : 0; };

  /* v829（Alan：「星星魔法棒當作禮物的附贈，延續整個 Christmas」）：打開過禮盒的人，魔法棒用到 12/31 晚上。
     不另外存東西——有領取時間就是有魔法棒。開關存在各自的裝置。 */
  const WAND_END = Date.parse('2027-01-01T00:00:00+08:00');
  const wandOn = (treat, at, uid) => !!claimedAt(treat, uid) && (at === undefined ? Date.now() : at) < WAND_END;

  function stars(treat, uid) {
    const at = claimedAt(treat, uid);
    if (!at || !uid) return { total: 0, entries: [] };
    const d = new Date(at), p2 = (n) => String(n).padStart(2, '0');
    const amount = prize(uid);
    return { total: amount, entries: [{ id: 'treat-' + KEY, date: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, amount, note: '🎅 聖誕老人的禮盒' }] };
  }

  /* 只寫領取時間。先跟伺服器確認有沒有領過，所以沒網路會直接失敗（畫面請他再點一次），不會假裝領到。 */
  async function claim(db, uid) {
    if (!db || !uid || !isOpen(undefined, uid)) throw new Error('not-open');
    const ref = db.collection('progress').doc(uid);
    const slow = new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 12000));
    const work = (async () => {
      const snap = await ref.get({ source: 'server' });
      if (claimedAt(snap.exists && (snap.data() || {}).treat, uid)) return false;
      await ref.set({ treat: { [KEY]: Date.now() } }, { merge: true });
      return true;
    })();
    return Promise.race([work, slow]);
  }

  const doubleAt = (t) => typeof t === 'number' && t >= DBL_FROM && t < DBL_TO;
  const doubleOn = () => doubleAt(Date.now());
  /* 雙倍：把「12/25 第一次完成」的那些練習挑出來再算一次，加上去。
     看的是第一次完成的時間（earnedAtOf，跟萬聖節雙倍同一個規則）→ 之後重做不會讓星星變少，以前做過的重做也不會變雙倍。 */
  function doubled(base, earnedAt) {
    const f = function (weeks, order, items, opts) {
      const a = base(weeks, order, items, opts), sub = {};
      let n = 0;
      Object.keys(items || {}).forEach(k => { if (doubleAt(earnedAt(items[k]))) { sub[k] = items[k]; n++; } });
      if (!n) return a;
      const b = base(weeks, order, sub, opts);
      if (!b.total) return a;
      return { ...a, total: a.total + b.total, entries: [...a.entries, ...b.entries.map(x => ({ ...x, id: x.id + '-xmas2', note: '🎅 聖誕節雙倍 · ' + (x.note || '') }))] };
    };
    f._xmas = true;
    return f;
  }

  function install(w) {
    if (w.computeAutoStars && w.earnedAtOf && !w.computeAutoStars._xmas) w.computeAutoStars = doubled(w.computeAutoStars, w.earnedAtOf);
    const base = w.computeTreatStars;
    if (base && base._xmas) return;
    const both = (treat, uid) => {
      const a = base ? base(treat, uid) : { total: 0, entries: [] }, b = stars(treat, uid);
      return b.total ? { total: a.total + b.total, entries: [...a.entries, ...b.entries] } : a;
    };
    both._xmas = true;
    w.computeTreatStars = both;
  }
  return { KEY, OPEN, END, EXTRA, tagOf, TABLE, prize, pick, isOpen, doubleAt, doubleOn, doubled, claimedAt, WAND_END, wandOn, stars, claim, install };
});
