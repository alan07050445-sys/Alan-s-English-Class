/* t-santa-v822 — Alan 12/22：倒數結束後聖誕老人從右上角騎馴鹿下來送禮盒，300~2000 */
import fs from 'fs';
import { createRequire } from 'module';
const X = createRequire(import.meta.url)('../xmas-gift.js');
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } };
const T = (s) => Date.parse(s + '+08:00');
const all = Array.from({ length: 40000 }, (_, i) => X.prize('uid' + i));
ok('獎品全部在 300~2000，兩頭都有人抽到', Math.min(...all) === 300 && Math.max(...all) === 2000);
ok('同一個人永遠同一個數字', X.prize('abc') === X.prize('abc'));
const avg = all.reduce((a, b) => a + b) / all.length;
ok(`平均約 480（實測 ${avg.toFixed(0)}）——真的會花的錢`, avg > 455 && avg < 505);
ok('倒數結束前不能領', !X.isOpen(T('2026-12-24T23:59:59')));
ok('12/25 零點開始、12/27 晚上還能領、12/28 結束', X.isOpen(T('2026-12-25T00:00:00')) && X.isOpen(T('2026-12-27T23:59:00')) && !X.isOpen(T('2026-12-28T00:00:00')));
const at = T('2026-12-25T09:00:00');
ok('領過 → 加上那個人的獎品；另外塞數字沒用', X.stars({ xmas2026: at, amount: 9999 }, 'u').total === X.prize('u'));
ok('時間不對、亂寫的都不算', [true, 'x', 0, null, undefined, T('2026-12-01T00:00:00')].every(v => X.stars({ xmas2026: v }, 'u').total === 0) && X.stars(null, 'u').total === 0);
const w = { computeTreatStars: () => ({ total: 100, entries: [{ id: 'hw' }] }) };
X.install(w); X.install(w);
ok('跟南瓜加在一起，而且不會包兩層重複算', w.computeTreatStars({ xmas2026: at }, 'u').total === 100 + X.prize('u') && w.computeTreatStars({ xmas2026: at }, 'u').entries.length === 2);
/* 領取：假資料庫 */
const real = Date.now; const mk = (doc) => { const wr = []; return { wr, collection: () => ({ doc: () => ({ get: async () => ({ exists: !!doc, data: () => doc }), set: async (d, o) => { wr.push([d, o]); } }) }) }; };
Date.now = () => at;
let db = mk(null); ok('第一次領：只寫時間、合併寫入', (await X.claim(db, 'u')) === true && JSON.stringify(db.wr) === JSON.stringify([[{ treat: { xmas2026: at } }, { merge: true }]]));
db = mk({ treat: { xmas2026: at - 5000 } }); ok('領過再按：不會覆蓋', (await X.claim(db, 'u')) === false && db.wr.length === 0);
Date.now = () => T('2026-12-24T12:00:00'); db = mk(null);
ok('時間還沒到：硬按也不會寫', await X.claim(db, 'u').then(() => false, () => db.wr.length === 0));
Date.now = real;
const sh = R('components-shell.jsx'), html = R('index.html');
ok('雲端沒回來（undefined）不跳', /treat !== undefined/.test(sh));
ok('老師試看不寫雲端、學生用不到', /!!isTeacher && \/\[\?&\]santa=1/.test(sh) && /preview \? Promise\.resolve\(\) : X\.claim/.test(sh));
ok('載入順序：在 data-core 之後、畫面之前', html.indexOf('data-core.js') < html.indexOf('xmas-gift.js') && html.indexOf('xmas-gift.js') < html.indexOf('dist/components-shell.js'));
ok('離線快取和 app 都有接上', /xmas-gift\.js/.test(R('sw.js')) && /window\.SantaGift/.test(R('app.jsx')));
/* v823：說話、封面按鈕觸發、當天雙倍 */
const app = R('app.jsx');
ok('封面「進入課程」一按就觸發，收下後才進教室', /santaReady\(user, myTreat, isTeacher\)\) \{ window\.santaVoice\(\); setSantaCue\(true\); \} else goCourse\(\)/.test(app) && /<window\.SantaGift cue [^>]*onDone=\{goCourse\}/.test(app));
ok('真人錄音：檔案在、按下去就播、快取不攔音檔', fs.statSync(new URL('../santa-hoho.m4a', import.meta.url)).size > 20000 && /if \(!cue\) santaVoice\(\)/.test(sh) && /\\\.m4a\$/.test(R('sw.js')));
ok('點綴：拖尾用畫布、離開會收乾淨、減少動態時不出現；雪村不借用 12/26 就收掉的主題圖', /!calm && <SantaSparkle/.test(sh) && /L\.forEach\(x => window\.removeEventListener/.test(sh) && /clearInterval\(dust\)/.test(sh) && !/xg-[^}]*var\(--x-/.test(R('styles-fx.css')));
ok('右上角先說話再飛', /不要急著做練習/.test(sh) && /useState\('talk'\)/.test(sh));
const D = { earnedAtOf: (p) => p.first || p.done || 0,
  computeAutoStars: (w0, o0, items) => { const en = Object.keys(items || {}).filter(k => items[k].done).map(k => ({ id: k, amount: 10, note: k })); return { total: en.length * 10, entries: en }; } };
X.install(D); X.install(D);
const st = (items) => D.computeAutoStars({}, [], items).total;
ok('12/25 當天 ×2（00:00 到 23:59）', st({ a: { done: T('2026-12-25T00:00:01') } }) === 20 && st({ a: { done: T('2026-12-25T23:59:00') } }) === 20);
ok('12/24、12/26 不加倍', st({ a: { done: T('2026-12-24T23:59:00') } }) === 10 && st({ a: { done: T('2026-12-26T00:00:01') } }) === 10);
ok('當天做的、之後重做：雙倍還在；以前做過、當天重做：不會變雙倍', st({ a: { done: T('2026-12-30T12:00:00'), first: at } }) === 20 && st({ a: { done: at, first: T('2026-12-01T12:00:00') } }) === 10);
ok('只有當天那一個加倍；沒完成的沒有', st({ a: { done: at }, b: { done: T('2026-12-20T12:00:00') }, c: { done: null, first: 0 } }) === 30);
ok('明細看得出哪幾顆是雙倍來的', D.computeAutoStars({}, [], { a: { done: at } }).entries.some(x => /聖誕節雙倍/.test(x.note)));
/* v829 魔法棒 */
ok('魔法棒：打開過禮盒才有，用到 12/31 晚上', X.wandOn({ xmas2026: at }, T('2026-12-31T23:59:00')) && !X.wandOn({ xmas2026: at }, T('2027-01-01T00:00:00')) && !X.wandOn(null, at) && !X.wandOn({}, at) && !X.wandOn(undefined, at));
ok('拿到之前禮盒畫面沒有拖尾（才是驚喜）', /ph\.current === 'wand' \? E\.trail/.test(sh));
ok('iPad 捲動時拖尾不會斷（用 touchmove、不擋捲動）', /\['touchmove', tm\]/.test(sh) && /passive: true/.test(sh));
{ const q = new Function('document', sh.slice(sh.indexOf('const WAND_WORK'), sh.indexOf('function WandLayer')) + 'return wandQuiet;');
  const doc = (f) => ({ documentElement: { classList: { contains: () => f } } });
  const page = (uz) => ({ classList: { contains: (c) => c === 'page-mission' }, querySelector: () => uz });
  const el = (p, fc) => ({ closest: (s) => (s === '.fc-player' ? fc : p) });
  ok('做題時安靜；大廳、單元路線照常', q(doc(false))(el(page(null))) === true && q(doc(false))(el(page({}))) === false && q(doc(false))(el(null)) === false && q(doc(true))(el(null)) === true); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
