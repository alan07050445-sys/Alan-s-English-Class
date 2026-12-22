/* xmas-gift.js — v822 🎅 聖誕老人的禮盒（Alan 2026-12-22：倒數結束後，聖誕老人從右上角騎馴鹿下來送禮盒，300~2000）
 *
 * 規則跟萬聖節的南瓜一樣：
 *   · 獎品由「帳號＋活動」算出來，不是當場抽——重新整理不會變，雲端也只存「領取時間」，改數字沒有用。
 *   · 只有活動期間的領取時間才算數；每個人只有一次。
 *   · 存在 progress/{uid}.treat.xmas2026，跟南瓜同一個欄位，所以讀取和老師後台都不用另外接。
 * 這裡把 window.computeTreatStars 包一層（南瓜＋禮盒），右上角星星、星星面板、老師後台三處會一起算進來。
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
  /* [點數, 權重]（合計 100）→ 平均約 479 */
  const TABLE = [[300, 26], [350, 16], [400, 14], [450, 10], [500, 10], [600, 8], [700, 5], [800, 4], [900, 2.5], [1000, 2], [1200, 1.2], [1500, .8], [2000, .5]];

  function unit(str) {   // 字串 → 0~1 固定的數
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function pick(u) {
    let left = u * TABLE.reduce((n, t) => n + t[1], 0);
    for (const [v, w] of TABLE) { left -= w; if (left < 0) return v; }
    return TABLE[0][0];
  }
  const prize = (uid) => (uid ? pick(unit(KEY + ':' + uid)) : 0);
  const isOpen = (at) => { const t = at === undefined ? Date.now() : at; return typeof t === 'number' && t >= OPEN && t < END; };
  const claimedAt = (treat) => { const t = treat && treat[KEY]; return isOpen(t === undefined ? null : t) ? t : 0; };

  function stars(treat, uid) {
    const at = claimedAt(treat);
    if (!at || !uid) return { total: 0, entries: [] };
    const d = new Date(at), p2 = (n) => String(n).padStart(2, '0');
    const amount = prize(uid);
    return { total: amount, entries: [{ id: 'treat-' + KEY, date: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, amount, note: '🎅 聖誕老人的禮盒' }] };
  }

  /* 只寫領取時間。先跟伺服器確認有沒有領過，所以沒網路會直接失敗（畫面請他再點一次），不會假裝領到。 */
  async function claim(db, uid) {
    if (!db || !uid || !isOpen()) throw new Error('not-open');
    const ref = db.collection('progress').doc(uid);
    const slow = new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 12000));
    const work = (async () => {
      const snap = await ref.get({ source: 'server' });
      if (claimedAt(snap.exists && (snap.data() || {}).treat)) return false;
      await ref.set({ treat: { [KEY]: Date.now() } }, { merge: true });
      return true;
    })();
    return Promise.race([work, slow]);
  }

  function install(w) {
    const base = w.computeTreatStars;
    if (base && base._xmas) return;
    const both = (treat, uid) => {
      const a = base ? base(treat, uid) : { total: 0, entries: [] }, b = stars(treat, uid);
      return b.total ? { total: a.total + b.total, entries: [...a.entries, ...b.entries] } : a;
    };
    both._xmas = true;
    w.computeTreatStars = both;
  }
  return { KEY, OPEN, END, TABLE, prize, pick, isOpen, claimedAt, stars, claim, install };
});
