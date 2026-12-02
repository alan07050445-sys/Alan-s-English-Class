// v773 照片排在文章旁邊（每隻動物的照片在它那一段的右邊）；一個地方可以有好幾張圖
// （讀卷／裁圖那一段在瀏覽器裡用真的 AI 與真的圖實測過，這支不讀資料層的檔案）
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const qm = rd('components-quiz-mode.jsx'), ed = rd('components-editor.jsx'), css = rd('styles-quiz-mode.css');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
ok('⭐⭐ 畫面：有圖的那一段變成「文字＋圖」兩欄，圖在它講的那段旁邊', /ex-para has-pic/.test(qm) && /\.ex-para\.has-pic \{ display: grid/.test(css));
ok('沒指定段落的圖排在整篇旁邊、可選左右', /className=\{'ex-whole'/.test(qm) && /\.ex-whole\.left/.test(css));
ok('編輯單元：可以加照片、設在第幾段旁邊與左右', /exed-pic/.test(ed) && /段旁邊（0＝整篇）/.test(ed));
console.log(fail ? `\n❌ t-v773：${pass} 過 / ${fail} 失敗` : `\n✅ t-v773：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
