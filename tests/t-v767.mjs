// v767 考卷：白紙＋翻頁（一頁一個 Section）
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const qm = rd('components-quiz-mode.jsx'), css = rd('styles-quiz-mode.css'), xm = rd('styles-holiday-xmas.css'), hw = rd('styles-holiday-hw.css');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
console.log('【白紙】');
ok('⭐⭐ 考卷固定白底深字，變數整組寫回亮色', /\.ex-paper \{[^}]*background: #fff; color: #15130E; color-scheme: light/.test(css) && /--ink: #15130E;/.test(css));
ok('⭐ 節慶主題不再替考卷上深色（不然白紙上是白字）', !/fest-(xmas|hw) \.ex-(q|opt|head|read|result|w|bw|manual|grid)/.test(xm + hw));
console.log('\n【翻頁】');
ok('⭐⭐ 一頁一個 Section，交卷後整份攤開', /const paged = !sent && visIdx\.length > 1;/.test(qm) && /paged && si !== visIdx\[curPg\]/.test(qm));
ok('頁碼列：可跳頁、寫完的打勾、交卷後跳到那一區', /ex-pagebar/.test(qm) && /secUnfilled\(si\) === 0/.test(qm) && /getElementById\('ex-sec-'/.test(qm));
ok('上一頁／下一頁；只有最後一頁才有交卷', /← 上一頁/.test(qm) && /下一頁 →/.test(qm) && /curPg === visIdx\.length - 1/.test(qm));
ok('⭐ 交卷前提醒講出哪幾頁沒寫完', /第 \$\{x\[0\]\} 頁 \$\{x\[1\]\} 大題/.test(qm));
ok('表格／改錯只填空字串不算作答', /const filled = \(x\) => Array\.isArray\(x\)/.test(qm));
ok('⭐⭐ 頁碼列上方的白色遮罩只在翻頁作答時有（交卷後會蓋掉成績表）', /\.ex-pagebar\.paging::before/.test(css) && !/\.ex-pagebar::before/.test(css) && /'ex-pagebar' \+ \(paged \? ' paging' : ''\)/.test(qm));
console.log(fail ? `\n❌ t-v767：${pass} 過 / ${fail} 失敗` : `\n✅ t-v767：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
