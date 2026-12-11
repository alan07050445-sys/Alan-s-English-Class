// v753 🎄 聖誕節主題：自己開自己關、只在節慶 class 底下作用、作答頁不下雪、聖誕帽不改存檔
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const data = rd('data.js'), css = rd('styles-holiday-xmas.css'), html = rd('index.html'),
  shell = rd('components-shell.jsx'), fx = rd('components-fx.jsx'), app = rd('app.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

const stub = new Proxy(function () {}, { get: () => stub, apply: () => stub, construct: () => stub });
const store = {};
const LS = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const W = {}; new Function('window', 'document', 'firebase', 'localStorage', data)(W, { documentElement: { classList: { toggle() {} } } }, stub, LS);
const on = (y, m, d) => W.festIs('xmas', new Date(y, m - 1, d, 12));

console.log('\n【日期】');
let n = 0;
for (let m = 1; m <= 12; m++) for (let d = 1; d <= 31; d++) { if (new Date(2026, m - 1, d).getMonth() === m - 1 && on(2026, m, d)) n++; }
ok('⭐ 一年只有 12/22–12/25 這 4 天（v791：聖誕節前 3 天才開）', n === 4);
ok('⭐ 12/21 關、12/22 開、12/25 開、12/26 自己關掉', !on(2026, 12, 21) && on(2026, 12, 22) && on(2026, 12, 25) && !on(2026, 12, 26));
ok('倒數的目標是 12/25，當天講「今天」', W.festCountParts(new Date(2026, 11, 24, 12)).h === 12 && W.festIsDay(new Date(2026, 11, 25, 9)));
ok('跟前兩套節慶的日期沒有重疊', W.FESTS.every((a, i) => W.FESTS.every((b, j) => i >= j || a.to < b.from || b.to < a.from)));
ok('<head> 那份節慶表有聖誕節', html.includes("{ id: 'xmas', from: '12-22', to: '12-25', css: 'styles-holiday-xmas.css' }"));

console.log('\n【樣式只在聖誕節作用】');
const body = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)/g, 'URL');
const sels = body.split('}').map(b => b.split('{')[0].trim()).filter(s => s && !s.startsWith('@'))
  .flatMap(s => s.split(/,(?![^()]*\))/).map(x => x.trim())).filter(Boolean);
const bad = sels.filter(s => !s.startsWith('@') && !s.startsWith('html.fest-xmas') && !/^(from|to|\d+%)$/.test(s)
  && !/^\.fest-(ribbon|day|tick|snow|greet)/.test(s) && !/^\.hw-trail/.test(s));
if (bad.length) console.log('    ', bad.slice(0, 6));
ok('⭐ 每條規則都掛在 html.fest-xmas 底下（共用裝飾元素除外）', bad.length === 0);
ok('沒有留下萬聖節的變數或 class', !/--hw-|fest-hw|hw-x2/.test(css));
const uris = [...css.matchAll(/url\("(data:image\/svg\+xml,[^"]*)"\)/g)].map(m => m[1]);
ok('⭐ 插圖全是 data URI、裡面沒有裸 # 或雙引號', uris.length >= 15 && uris.every(u => !u.includes('#')) && !/url\(['"]?(?!data:)[^)]*\.(png|jpe?g|svg|webp|gif)/i.test(css));
ok('大括號成對', (body.match(/{/g) || []).length === (body.match(/}/g) || []).length);
ok('⭐ 會動的東西尊重「減少動態效果」', /prefers-reduced-motion: reduce\) \{\s*html\.fest-xmas \.fest-snow i, html\.fest-xmas \.header::after \{ animation: none; \}/.test(css));
ok('裝飾不擋點擊', /\.fest-snow \{[^}]*pointer-events: none/.test(css) && /\.hw-trail \{[\s\S]{0,220}pointer-events:\s*none/.test(css));

console.log('\n【飄雪與祝福語】');
ok('⭐ 沒有 snow／en 就什麼都不畫', /if \(!f \|\| !f\.snow\) return null;/.test(shell) && /f && f\.en \? /.test(shell));
ok('⭐ 大廳才下雪，作答頁與編輯模式沒有', /\{!catView && !editMode && window\.FestSnow && <window\.FestSnow fixed\/>\}/.test(app));
ok('祝福語從節慶表來，沒寫死在畫面程式裡', !/>\s*Merry Christmas\s*</.test(shell) && /en: 'Merry Christmas'/.test(data));

console.log('\n【聖誕帽】');
const a = fx.indexOf('function mxFestHat'), src = fx.slice(a, fx.indexOf('\n}\n', a) + 2);
const mk = (xmas) => new Function('window', src + '\nreturn mxFestHat;')({ festIs: id => xmas && id === 'xmas' });
ok('⭐ 沒戴帽子的夥伴補一頂聖誕帽', mk(true)('none', undefined) === 'hat_santa' && mk(true)(undefined, '') === 'hat_santa');
ok('⭐ 自己買的帽子照戴、穿造型時不加', mk(true)('hat_crown', '') === 'hat_crown' && mk(true)('none', 'cos_witch') === 'none');
ok('節慶過了就沒有', mk(false)('none', '') === 'none');
ok('只改畫面，不寫回存檔', !/mxSetWear|mxSaveField|update\(/.test(src) && /hat_santa: \(/.test(fx));
ok('聖誕帽不是商品（不能買、不佔格子）', !/id: 'hat_santa'/.test(data));

console.log(fail ? `\n❌ t-v753：${pass} 過 / ${fail} 失敗` : `\n✅ t-v753：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
