// v754 舊週次又跑出來（Alan：「G4 week14 又變成沒有任何題目，重新整理又出現了」）
// 根因：開站先畫上次存在裝置的副本；每個年級存兩份，localStorage 塞滿後 setItem 默默失敗，舊副本永遠留著。
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = rd('app.jsx'), data = rd('data.js'), qm = rd('components-quiz-mode.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

/* 把副本那一段程式拿出來，用假的、有容量上限的儲存真的跑 */
const a = app.indexOf('const _CLOUD_CACHE_KEYS'), b = app.indexOf('/* 🔴 v669：清掉');
const src = app.slice(a, b);
function world(limit, seed) {
  const st = { ...seed }, baks = {};
  const used = () => Object.entries(st).reduce((n, [k, v]) => n + k.length + v.length, 0);
  const LS = {
    getItem: k => (k in st ? st[k] : null),
    setItem: (k, v) => { v = String(v); const n = used() - (k in st ? k.length + st[k].length : 0) + k.length + v.length; if (n > limit) throw new Error('QuotaExceededError'); st[k] = v; },
    removeItem: k => { delete st[k]; },
  };
  const run = (f) => { if (f) f(); };
  const idb = { open: () => { const req = {}; queueMicrotask(() => {
    req.result = { createObjectStore() {}, close() {}, transaction: () => { const tx = { objectStore: () => ({ put: (v, k) => { baks[k] = v; } }) }; queueMicrotask(() => run(tx.oncomplete)); return tx; } };
    run(req.onsuccess); }); return req; } };
  const api = new Function('localStorage', 'indexedDB', src + '\nreturn { cloudCacheStore, cloudCacheOld };')(LS, idb);
  return { st, baks, api };
}
const K = 'alans-english-g4-data-v1', O = 'alans-english-g4-order-v1';
const big = (c, n) => ({ w: c.repeat(n) });

console.log('\n【副本存不下】');
{
  const w = world(5000, { [K]: JSON.stringify(big('舊', 1500)), [K + ':at']: '1', 'alans-english-data-v3': 'x'.repeat(1500), 'alans-english-data-v3:bak': 'x'.repeat(1500), 'alans-english-week-order-v1': '[]', 'alan-grade': 'g4' });
  const fine = w.api.cloudCacheStore(K, O, big('新', 2500), ['w']);
  ok('⭐ 塞滿時清掉別的年級的副本，新的存得進去', fine && w.st[K].includes('新新') && !('alans-english-data-v3' in w.st) && !('alans-english-week-order-v1' in w.st));
  ok('跟課程副本無關的東西不動', w.st['alan-grade'] === 'g4');
  ok('記下存檔時間，剛存的不算舊', !w.api.cloudCacheOld(K));
}
{
  const w = world(3000, { [K]: JSON.stringify(big('舊', 1500)), [O]: '["w"]', [K + ':at']: '1', other: 'y'.repeat(1000) });
  const fine = w.api.cloudCacheStore(K, O, big('新', 2800), ['w']);
  ok('⭐⭐ 怎麼清都放不下 → 舊副本一定拿掉（絕不拿舊的當新的）', !fine && !(K in w.st) && !(O in w.st) && !((K + ':at') in w.st));
}

console.log('\n【開機整理】');
{
  const w = world(1e6, { [K]: '{}', [O]: '[]', [K + ':bak']: '{"n":3}', 'alans-english-g6-data-v1': '{}', 'alans-english-g6-data-v1:at': String(Date.now()) });
  ok('⭐ 沒有存檔時間的舊副本丟掉重抓', !(K in w.st) && !(O in w.st));
  ok('有時間的留著', 'alans-english-g6-data-v1' in w.st);
  await new Promise(r => setTimeout(r, 5));
  ok('⭐ 救援備份搬到大容量儲存，搬成功才刪', w.baks[K] === '{"n":3}' && !((K + ':bak') in w.st));
}
{
  const w = world(1e6, { [K]: '{}', [K + ':at']: String(Date.now() - 3 * 3600e3) });
  ok('超過一小時算舊、沒有時間也算舊', w.api.cloudCacheOld(K) && w.api.cloudCacheOld('nothing'));
}
ok('不再把第二份寫進 localStorage', !/localStorage\.setItem\([^)]*':bak'/.test(app));

console.log('\n【畫面與重讀】');
ok('⭐ 副本太舊要等雲端', /localStorage\.getItem\(k\) == null \|\| cloudCacheOld\(k\)/.test(app));
ok('⭐⭐ 載入畫面收掉後不再翻動（不然背景重讀會整頁重掛）', /if \(!showLoader\) return false;/.test(app));
ok('⭐ 雲端沒回來不講「老師正在準備／沒有指定作業」', /syncing \? '正在讀取最新內容…'/.test(qm) && /syncing \? '正在讀取最新的作業…'/.test(qm) && /syncing \? '讀取中…'/.test(qm) && (app.match(/syncing=\{!cloudSeen\}/g) || []).length === 4);   // v809：進度卡也要
ok('⭐ 離開太久／睡眠回來會重新連線重讀', /hiddenAt >= CLOUD_RESYNC_AFTER\) resync\(\)/.test(app) && /gap >= CLOUD_RESYNC_AFTER\) resync\(\)/.test(app) && /window\.cloudReconnect\(\)\.then\(start, start\)/.test(app));
ok('重連＝關掉再打開，最多等 2.5 秒', /_db\.disableNetwork\(\)\.then\(\(\) => _db\.enableNetwork\(\)\)/.test(data) && /setTimeout\(r, 2500\)/.test(data));
ok('⭐⭐ 重讀完成前不准存檔', /cloudReadyRef\.current = false;[\s\S]{0,400}if \(cloudRetry === 0\)/.test(app));
ok('內容一樣就沿用原本那份（做到一半不重來）', /setWeeks\(keepSame\(newWeeks\)\)/.test(app));
ok('背景重讀不跳週；學生端用看得到的週次定位', /if \(pickSigRef\.current !== sig\)/.test(app) && /const keep {2}= curId \? seen\.indexOf\(curId\) : -1;/.test(app));

console.log(fail ? `\n❌ t-v754：${pass} 過 / ${fail} 失敗` : `\n✅ t-v754：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
