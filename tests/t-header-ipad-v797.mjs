/* v797 iPad 直放頂列塞不下：品牌名可縮、進度條／Report／名字在平板寬度收起 */
import fs from 'fs';
const src = fs.readFileSync(new URL('../components-shell.jsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles-tune.css', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) pass++; else { fail++; console.log('✗ ' + n); } };
const seg = css.slice(css.indexOf('v797'));
ok('頂列兩處品牌名都包了 brand-rest', (src.match(/<span className="brand-rest"> English Class<\/span>/g) || []).length === 2);
ok('登入頁的大標題沒動', /<div className="ls-name">Alan<em>'s<\/em> English Class<\/div>/.test(src));
ok('平板寬度：右欄只佔需要的寬度', /@media \(min-width: 561px\) and \(max-width: 1199px\) \{\s*\.header-inner \{ grid-template-columns: minmax\(0, 1fr\) auto auto; \}/.test(seg));
ok('平板寬度：進度條收起', /max-width: 1199px\)[^@]*\.progress-pill \{ display: none; \}/.test(seg));
ok('平板寬度：Report 只留圖示、名字收起', /max-width: 1199px\)[^@]*\.dashboard-btn \.db-label \{ display: none; \}[^@]*\.user-name \{ display: none; \}/.test(seg));
ok('小筆電：老師端只收文字、進度條保留', /min-width: 1200px\) and \(max-width: 1439px\)(?:(?!progress-pill)[^@])*\}/.test(seg));
ok('學生 ≤1023 只留 Alan\'s', /\(max-width: 1023px\) \{ \.brand-rest \{ display: none; \} \}/.test(seg));
ok('老師 ≤1439 只留 Alan\'s', /\(max-width: 1439px\) \{ \.header-inner:has\(\.dashboard-btn\) \.brand-rest \{ display: none; \} \}/.test(seg));
ok('手機最窄間距收緊', /@media \(max-width: 420px\) \{\s*\.header-right, \.header-auth \{ gap: 5px; \}/.test(seg));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
