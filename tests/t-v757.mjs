// v757 Pixabay 的暫時網址會失效 → 選到就存一份到自己的雲端；已經壞掉的看得出來、換得掉
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const fc = rd('components-flashcard.jsx'), ed = rd('components-editor.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

const a = fc.indexOf('function imageExpires'), b = fc.indexOf('/* v442（Alan：「可以讓 AI 自己找給我？」）');
const TEMP = 'https://pixabay.com/get/big_1280.jpg', SMALL = 'https://pixabay.com/get/small_640.jpg';
function make({ dead = [], type = 'image/jpeg', upload, wait } = {}) {
  const log = { fetched: [], uploaded: 0 };
  const fetch = async (u) => { log.fetched.push(u);
    if (dead.includes(u)) return { ok: false };
    return { ok: true, blob: async () => ({ type, from: u }) }; };
  const window = { uploadFlashcardImage: upload || (async (blob) => { log.uploaded++; return 'https://storage/kept' + log.uploaded + '.jpg'; }) };
  let src = fc.slice(a, b);
  if (wait) src = src.replace('const KEEP_WAIT = 30000;', 'const KEEP_WAIT = ' + wait + ';');
  const m = new Function('fetch', 'window', src + '\nreturn { imageExpires, keepImage };')(fetch, window);
  return { ...m, log };
}
const rejects = (p) => p.then(() => false, () => true);

console.log('【哪些網址要存】');
let m = make();
ok('pixabay.com/get/ 會失效', m.imageExpires(TEMP));
ok('Pexels、自己的雲端、cdn.pixabay.com 不動', ![ 'https://images.pexels.com/a.jpg', 'https://firebasestorage.googleapis.com/x', 'https://cdn.pixabay.com/photo/a_150.jpg', '' ].some(m.imageExpires));
ok('不會失效的網址原樣回傳、不上傳', await m.keepImage('https://images.pexels.com/a.jpg') === 'https://images.pexels.com/a.jpg' && !m.log.fetched.length && !m.log.uploaded);

console.log('\n【存一份】');
ok('⭐⭐ 暫時網址 → 下載、上傳、回傳永久網址', await m.keepImage(TEMP, SMALL) === 'https://storage/kept1.jpg' && m.log.fetched[0] === TEMP);
ok('同一張再選一次不重複上傳', await m.keepImage(TEMP, SMALL) === 'https://storage/kept1.jpg' && m.log.uploaded === 1);
m = make({ dead: [TEMP] });
ok('大圖抓不到 → 用備用的', await m.keepImage(TEMP, SMALL) === 'https://storage/kept1.jpg' && m.log.fetched[1] === SMALL);
ok('⭐⭐ 兩張都抓不到 → 失敗（不回傳暫時網址）', await rejects(make({ dead: [TEMP, SMALL] }).keepImage(TEMP, SMALL)));
ok('抓回來的不是圖片 → 失敗', await rejects(make({ type: 'text/html' }).keepImage(TEMP)));
ok('⭐ 上傳失敗 → 失敗', await rejects(make({ upload: async () => { throw new Error('denied'); } }).keepImage(TEMP)));
ok('雲端一直沒回應 → 到時間就說失敗', await rejects(make({ upload: () => new Promise(() => {}), wait: 30 }).keepImage(TEMP)));

console.log('\n【接到畫面上】');
ok('⭐ AI 自動配圖也存一份', /if \(hit\) return await keepImage\(hit\.largeImageURL \|\| hit\.webformatURL, hit\.webformatURL\);/.test(fc));
ok('⭐ 圖庫點圖、貼網址都走存圖', /onClick=\{\(\) => choose\(img\.full, img\.backup\)\}/.test(fc) && /choose\(u\);/.test(fc) && !/onSelect\(img\.full\)/.test(fc));
ok('存圖中不能連點、失敗會講', /disabled=\{!!saving\}/.test(fc) && /沒有存進你的雲端/.test(fc));
ok('壞掉的卡看得出來', /wi-dead/.test(fc) && /圖片失效/.test(fc));
ok('壞掉的卡可以用「帶入以前的圖」換掉', /c\.imageUrl && !imageExpires\(c\.imageUrl\)/.test(fc));
ok('再出一份不照抄失效的舊圖', /window\.wordImages\.expires\(u\) \? '' : u/.test(ed) && /imageUrl: kept \|\| \(past && past\.url\) \|\| ''/.test(ed));

ok('搜尋字拿掉詞性括號', /const \[q, setQ\] = useFC\(firstQ\);/.test(fc) && /search\(firstQ, 1, "pexels"\)/.test(fc));

console.log(fail ? `\n❌ t-v757：${pass} 過 / ${fail} 失敗` : `\n✅ t-v757：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
