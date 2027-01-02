// sw.js — Service Worker for Alan's English Class PWA
//
// 快取分兩層（v392 起）：
//   CACHE  = 跟版本走（html / css / js / jsx / data）——每次 deploy 換名字、舊的整包刪掉。
//   STATIC = 跟版本無關（圖片與 icon）——deploy 不動它，圖片換檔名時才手動把 v1 往上加。
// 為什麼要分：Alan 一個月內從 v375 跳到 v391（16 次 deploy），舊版 activate 會刪掉所有
// key !== CACHE 的快取，等於每次 deploy 都把每個學生的圖片也一起清空重新冷啟動。
// 圖片其實一整年都沒變，沒有理由跟著版本號陪葬。
const CACHE = 'alans-english-v860';
const STATIC = 'alans-static-v1';
const SW_PATH = new URL(self.location.href).pathname;
const BASE = SW_PATH.includes('/Alan-s-English-Class/') ? '/Alan-s-English-Class' : '';
const asset = path => BASE + path;

// 跟版本走的檔案：URL 上都帶 ?v=N，所以 cache-first 是安全的（改版就換 URL）。
/* 🔴 v594：這份清單以前**寫死 ?v=521**，但頁面實際要的是 ?v=593（每次 deploy 只換 index.html 與 CACHE 名字，
   這份清單沒人改）。結果：預先快取的全是**從來沒人用的 URL**（頁面要的 URL 對不上），
   第一次來的學生等於額外再下載一整份（約 1.9MB）去存一堆用不到的東西，
   而且跟頁面自己的請求搶頻寬——正好是最需要快的那幾秒。
   → 版本號直接從 CACHE 的名字取（CACHE 與 index.html 的 ?v= 一定一起升，tests 會擋不一致）。
   ⚠ 老師專用的 components-editor／components-dashboard **刻意不放進來**：放進來就是每個學生都下載一次。
     老師第一次載入後，下面 fetch 的「用到才快取」會接手。 */
const V = CACHE.replace(/^.*-v/, '');
const q = '?v=' + V;
const PRECACHE = [
  asset('/'), asset('/index.html'), asset('/manifest.json' + q),
  asset('/dist/css/styles.css' + q), asset('/dist/css/styles-part2.css' + q), asset('/dist/css/styles-quiz.css' + q),
  asset('/dist/css/styles-flashcard.css' + q), asset('/dist/css/styles-auth.css' + q), asset('/dist/css/styles-quiz-mode.css' + q),
  asset('/dist/css/styles-mistakes.css' + q), asset('/dist/css/styles-theme.css' + q), asset('/dist/css/styles-home.css' + q),
  asset('/dist/css/styles-fx.css' + q), asset('/dist/css/styles-tune.css' + q),
  asset('/data-split.js' + q), asset('/ai-auth.js' + q), asset('/skills.js' + q), asset('/today-plan.js' + q), asset('/word-roots.js' + q), asset('/affix-path.js' + q), asset('/plural-path.js' + q), asset('/phonics-path.js' + q), asset('/grammar-path.js' + q), asset('/reading-path.js' + q), asset('/vocab-clear.js' + q), asset('/exam-sprint.js' + q), asset('/exam-grammar.js' + q), asset('/exam-grammar-g6.js' + q), asset('/exam-wordstudy-g4.js' + q), asset('/challenge.js' + q), asset('/dist/data-core.js' + q), asset('/xmas-gift.js' + q), asset('/data-g1.js' + q), asset('/data-g2.js' + q), asset('/data-g4.js' + q), asset('/data-g5.js' + q), asset('/data-g6.js' + q), asset('/data-summer.js' + q), asset('/data-grammar.js' + q),
  asset('/dist/components-shell.js' + q), asset('/dist/components-quiz.js' + q),
  asset('/dist/components-flashcard.js' + q), asset('/dist/components-quiz-mode.js' + q),
  asset('/dist/components-mistakes.js' + q), asset('/dist/app.js' + q), asset('/dist/components-fx.js' + q),
  // v594：React／Firebase 自己放（檔名帶版本，不用 ?v=）
  asset('/vendor/react-18.3.1.production.min.js'), asset('/vendor/react-dom-18.3.1.production.min.js'),
  asset('/vendor/firebase-app-compat-9.23.0.js'), asset('/vendor/firebase-firestore-compat-9.23.0.js'),
  asset('/vendor/firebase-storage-compat-9.23.0.js'), asset('/vendor/firebase-auth-compat-9.23.0.js'),
  // 暑假預約那頁有自己的版本號（?v=167…），而且不是每個學生都會進去，所以不在這裡預先快取（用到才快取）。
];

// 跟版本無關的圖片／icon（合計約 417KB）。原本完全沒進快取，而 GitHub Pages 全站
// cache-control: max-age=600 ＝ 每 10 分鐘就要重抓一次，門口頁與大廳每次都在等圖。
// ⚠ 這些路徑一律不加 ?v=，因為 HTML/JSX 裡就是裸路徑引用，帶了查詢字串會對不上。
const STATIC_PRECACHE = [
  asset('/cards/vocab.jpg'), asset('/cards/ltvocab.jpg'), asset('/cards/grammar.jpg'),
  asset('/cards/word.jpg'), asset('/cards/reading.jpg'),
  asset('/feat-mark.png'), asset('/feat-week.png'), asset('/feat-record.png'),
  asset('/demo-apple.png'),
  asset('/icon-vocab.webp'), asset('/icon-word.webp'),
  asset('/icon-grammar.webp'), asset('/icon-reading.webp'),
  asset('/icon-ltvocab.webp'), asset('/icon-mock.webp'),
  asset('/icon.svg'), asset('/icon-512.png'), asset('/apple-touch-icon.png'),
];

// fetch 時用 pathname 判斷該進哪一層（STATIC_PRECACHE 的字串本身就已經是完整 pathname）。
const STATIC_PATHS = new Set(STATIC_PRECACHE);

// 逐檔 add + 各自 catch。原本是 c.addAll(PRECACHE).catch(() => {})，
// 而 addAll 是「全有全無」：清單裡只要任何一個檔案 404（改名、忘了 deploy、路徑打錯），
// 整批都不會寫進快取，而且外層 .catch 會把錯誤吞掉，完全看不出來。
// 改成逐檔就變成「壞一個只掉一個」，其餘照樣進快取。
const addEach = (cache, list) => Promise.all(list.map(u => cache.add(u).catch(() => {})));

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(Promise.all([
    caches.open(CACHE).then(c => addEach(c, PRECACHE)),
    caches.open(STATIC).then(c => addEach(c, STATIC_PRECACHE)),
  ]));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      // 只清掉「舊版的 alans-english-*」，STATIC 與其他 cache 一律留著不動。
      .then(keys => Promise.all(
        keys.filter(k => k.startsWith('alans-english-') && k !== CACHE)
            .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Pass through Firebase, fonts, CDN requests
  if (url.origin !== location.origin) return;
  // v824：音檔不經過快取——Safari 播音檔要分段拿（Range／206），從快取給整份會播不出來
  if (/\.m4a$/.test(url.pathname)) return;

  // Navigations (index.html) — NETWORK FIRST so a new deploy is never masked by
  // a stale cached page. Falls back to cache only when offline.
  // ⚠ 這段是防止舊頁面卡住新 deploy 的保命符，絕對不可以為了速度改成 cache-first。
  const isNav = e.request.mode === 'navigate' ||
                (e.request.method === 'GET' && e.request.headers.get('accept')?.includes('text/html'));
  if (isNav) {
    e.respondWith(
      /* v509：連 HTTP 快取也要跳過。GitHub Pages 回 cache-control: max-age=600，
         所以就算這裡是 network-first，deploy 完的前 10 分鐘 fetch 仍可能從瀏覽器的
         HTTP 快取拿到**舊的 index.html**（Alan 實測：v505 上線後他看到的還是舊畫面，
         以為功能沒改）。'no-cache' ＝ 一定跟伺服器對一次（If-None-Match），
         沒變就回 304，幾乎不花流量。 */
      fetch(e.request, { cache: 'no-cache' })
        .then(res => { const c = res.clone(); caches.open(CACHE).then(ch => ch.put(e.request, c)); return res; })
        .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // 圖片走 STATIC，其餘（帶 ?v=N 的版本化檔案）維持現況走 CACHE。
  // 兩邊都是 cache first：版本化檔案改版就換 URL 所以安全；圖片換內容時改檔名或升 STATIC 版號。
  const bucket = STATIC_PATHS.has(url.pathname) ? STATIC : CACHE;
  e.respondWith(
    caches.open(bucket).then(c =>
      c.match(e.request).then(cached => {
        if (cached) return cached;
        return fetch(e.request).then(res => {
          if (e.request.method !== 'GET' || !res.ok) return res;
          c.put(e.request, res.clone());
          return res;
        });
      })
    )
  );
});
