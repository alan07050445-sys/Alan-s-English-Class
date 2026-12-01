// v758 iPad 單字卡練習：專心模式按鈕被切、★ 壓到數字、測驗繼承高度／從上次那一題開始、聖誕主題成績頁看不清楚
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const fc = rd('components-flashcard.jsx'), tune = rd('styles-tune.css'), xmas = rd('styles-holiday-xmas.css');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

ok('⭐⭐ 專心模式不再寫死「視窗高 − 205px」', !/calc\(100d?vh - 205px\)/.test(tune));
ok('⭐ 兩條專心模式高度都用量到的 --fc-fit', (tune.match(/html\.focus-on \.fc-player[^{]*\{ height: min\(\d+px, var\(--fc-fit, calc\(100dvh - 250px\)\)\) !important;/g) || []).length === 2);
ok('量到的高度交給 CSS', /el\.style\.setProperty\('--fc-fit', el\.style\.height\);/.test(fc));
ok('⭐ 離開單字卡／學習時清掉固定高度（測驗沿用同一個框）', /el\.style\.height = ''; el\.style\.minHeight = ''; el\.style\.removeProperty\('--fc-fit'\);\n    \};\n  \}, \[enabled\]\);/.test(fc));
ok('⭐⭐ 開始測驗一定從第 1 題', /setQuestionTypes\(qt\);\n    setTestPage\(0\);/.test(fc));
ok('學習模式進度條真的讓出 ★ 的位置', /\.fc-player\.fc-p-learn > \.fc-dual-bar \{ margin-right: 52px !important; width: auto; \}/.test(tune));
ok('矮的 iPad 橫放：測驗收緊', /max-height: 710px\) \{\n  \.fc-test-paged \.fc-test-img/.test(tune));
ok('聖誕主題成績頁的答案字用淺色', /html\.fest-xmas \.fc-review-wrong \{ color: #FF9E8C; \}/.test(xmas) && /html\.fest-xmas \.fc-review-correct \{ color: #86E3AC; \}/.test(xmas));

console.log(fail ? `\n❌ t-v758：${pass} 過 / ${fail} 失敗` : `\n✅ t-v758：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
