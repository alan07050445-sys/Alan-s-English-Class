/* v796 🟢 Elroy 專屬 DOOMSDAY 倒數 */
import fs from 'fs';
const src = fs.readFileSync(new URL('../components-shell.jsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles-tune.css', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) pass++; else { fail++; console.log('✗ ' + n); } };
ok('只認 G6＋名字有 Elroy', /return g === 'g6' && \/elroy\/i\.test\(String\(u\.displayName \|\| ''\)\)/.test(src));
ok('沒有把學號或 email 寫進程式', !/le\d{2}\d+@/i.test(src.slice(src.indexOf('v796'), src.indexOf('function DoomBg'))));
ok('倒數到 12/18 00:00 美東', /DOOM_AT = Date\.parse\('2026-12-18T00:00:00-05:00'\)/.test(src));
ok('聖誕主題 12/22 開始前就消失', /DOOM_UNTIL = Date\.parse\('2026-12-22T00:00:00\+08:00'\)/.test(src));
ok('封面與門口頁都有', (src.match(/\{doomOn\(\) && <DoomCountdown\/>\}/g) || []).length === 2);
ok('Elroy 的封面拿掉四張卡片', /\.lc-doom \.lc-fan \{ display: none !important; \}/.test(css));
ok('沒有用電影圖片', !/\.(webp|jpe?g|png)/i.test(css.slice(css.indexOf('v796'))));
// doomParts 算法
const body = src.slice(src.indexOf('function doomParts'), src.indexOf('function DoomCountdown'));
const doomParts = new Function('DOOM_AT', body + '; return doomParts;')(Date.parse('2026-12-18T00:00:00-05:00'));
const p = doomParts(Date.parse('2026-12-12T16:16:00+08:00'));
ok('12/12 16:16 → 0 月 5 天 20 時 44 分', p.mo === 0 && p.d === 5 && p.h === 20 && p.m === 44 && !p.over);
ok('時間到 → over', doomParts(Date.parse('2026-12-18T14:00:00+08:00')).over);
console.log(`t-doom-elroy: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
