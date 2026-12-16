// v765 iPad 拍考卷：縮圖整頁＋頁碼、✕ 不蓋住圖、讀完收起縮圖、存檔列固定在下緣
// （讀卷那一段用真的 AI 在瀏覽器裡實測過，這支不讀資料層的檔案）
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ed = rd('components-editor.jsx'), css = rd('styles-auth.css');
const m = ed.slice(ed.indexOf('function ExamScanModal'), ed.indexOf('function ExamDraftModal'));
let pass = 0, fail = 0;
const ok = (msg, c) => { if (c) { pass++; console.log('  ✅', msg); } else { fail++; console.log('  ❌', msg); } };

console.log('【選照片】');
ok('⭐ 縮圖整頁看得到（不裁）', /\.exs-shot img \{[^}]*object-fit: contain/.test(css));
ok('每一張有頁碼', /<i className="exs-no">\{i \+ 1\}<\/i>/.test(m));
ok('⭐ ✕ 是正方形 44px、不會被拉成橢圓', /\.modal \.exs-shot button \{[^}]*width: 44px; height: 44px; min-height: 44px/.test(css));
ok('讀的時候不能刪照片', /aria-label=\{`刪掉第 \$\{i \+ 1\} 張`\} disabled=\{!!busy\}/.test(m));
ok('讀的時候講大概要多久', /className="exs-wait"/.test(m));

console.log('\n【校稿】');
ok('⭐ 讀完縮圖收起來', /\{!got && <div className="field">/.test(m));
ok('⭐⭐ 存檔鈕固定在視窗下緣（含分類）', /className="exs-foot exs-bar"/.test(m) && /className="exs-cat"/.test(m) && /\.exs-bar \{ position: sticky; bottom: 0/.test(css));
console.log('\n【編輯單元】（打字行為在瀏覽器裡用真的按鍵實測過）');
const qm = rd('components-quiz-mode.jsx');
ok('⭐⭐ 考卷內容框打字時留著原文（空白、換行不會被吃掉）', /function ExamPartBox/.test(ed) && /<ExamPartBox pt=\{pt\}/.test(ed) && !/value=\{window\.examPartText \? window\.examPartText\(pt\)/.test(ed));
ok('考卷用寬版視窗、內容框滿寬', /form\.type === "exam"\) \? "wide"/.test(ed) && /\.exed-part textarea \{ display: block; width: 100%/.test(rd('styles-quiz-mode.css')));
ok('刪大題先問', /confirm\(`刪掉「/.test(ed));
ok('⭐⭐ 編輯模式的單元列表不會收合不見', /sidebarHidden && !editMode && !zoneOn \? ' sidebar-hidden'/.test(qm));
ok('拍考卷存的單元蓋上作者', /items\.forEach\(it => \{ if \(!it\.owner\) it\.owner = me; \}\)/.test(rd('app.jsx')));
console.log(fail ? `\n❌ t-v765：${pass} 過 / ${fail} 失敗` : `\n✅ t-v765：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
