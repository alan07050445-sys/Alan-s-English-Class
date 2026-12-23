/* v826：iPad 封面／門口頁／單元路線／小視窗照電腦比例縮；做題畫面不可以被縮 */
import { readFileSync as rd } from 'fs';
let bad = 0; const ok = (n, c) => { console.log((c ? '✅ ' : '❌ ') + n); if (!c) bad++; };
const css = rd('styles-tune.css', 'utf8'), v = css.slice(css.indexOf('/* ══ v826')).replace(/\/\*[\s\S]*?\*\//g, '');
const heads = v.match(/@media[^{]+/g) || [];
ok('有 v826 區塊', heads.length >= 4);
ok('每一段都只給觸控平板（電腦、手機不動）', heads.every(h => /pointer: coarse/.test(h) && /min-width: (641|901|1280)px/.test(h) && /max-width: (1400|1279|1100)px/.test(h)));
const zoomed = [...v.matchAll(/([^{}]+)\{[^{}]*zoom:[^{}]*\}/g)].map(m => m[1].trim()).join(',').split(',').map(x => x.trim());
const allow = /^(\.lc-cover > |\.grade-selector-inner$|\.page\.page-mission:has\(\.uz\)$|\.sp-panel$|\.ci-panel$|\.wg-sheet$)/;
ok('只縮封面、門口頁、單元路線、小視窗', zoomed.length > 8 && zoomed.every(x => allow.test(x)));
ok('整張封面沒有縮（背景雪景會露邊）', !zoomed.includes('.lc-cover'));
ok('做題時 .uz 不在 → 練習畫面不縮', /\.page\.page-mission:has\(\.uz\) \{ zoom: 0\.8; \}/.test(v) && !/\.page-mission \{[^}]*zoom/.test(v));
ok('學習成長不重複縮（大廳已縮過）', !zoomed.some(x => /growth/.test(x)));
const sh = rd('components-shell.jsx', 'utf8'), i = sh.indexOf('<div className={`st-root');
ok('導覽亮框掛在 body', sh.slice(i - 60, i).includes('createPortal('));
const x = rd('styles-holiday-xmas.css', 'utf8');
ok('聖誕：我的成績數字是深字', /\.gf \.gi-big \{ color: #2B241B/.test(x));
process.exit(bad ? 1 : 0);
