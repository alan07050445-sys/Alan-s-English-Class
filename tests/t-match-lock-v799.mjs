/* v799 配對遊戲中畫面固定不動 */
import fs from 'fs';
const src = fs.readFileSync(new URL('../components-flashcard.jsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles-tune.css', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) pass++; else { fail++; console.log('✗ ' + n); } };
const body = src.slice(src.indexOf('function MatchFitGrid'), src.indexOf('function _fcScrollHost'));
ok('鎖在 MatchFitGrid（只有遊戲中才會出現）', /v799/.test(body) && /useEffect\(\(\) => \{/.test(body));
ok('捲動容器先回到最上面再鎖住', /n\.scrollTop = 0;[\s\S]*n\.style\.overflow = 'hidden';/.test(body));
ok('擋單指滑動、雙指放大照常', /e\.touches && e\.touches\.length > 1\) return;[\s\S]*e\.preventDefault\(\)/.test(body));
ok('touchmove 用 passive:false 才擋得住', /addEventListener\('touchmove', stop, \{ passive: false \}\)/.test(body));
ok('離開就還原', /removeEventListener\('touchmove', stop/.test(body) && /n\.style\.overflow = o;/.test(body));
ok('準備畫面與結算畫面沒有用 MatchFitGrid', (src.match(/<MatchFitGrid\b/g) || []).length === 1);
ok('格子長按不選字', /\.fc-match-tile \{ -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;/.test(css));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
