// v763 考卷新做法的畫面部分：指定答案的圈選、表格自動批改、改錯「錯字→改好」、整句打字
// （算分那一段在瀏覽器裡實測過，這支不讀資料層的檔案）
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const qm = rd('components-quiz-mode.jsx'), css = rd('styles-quiz-mode.css'), ed = rd('components-editor.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

console.log('【指定答案的圈選】');
ok('⭐⭐ 記的是「第幾個字」，同一個字兩次分得開', /pt\.check === 'marked' && \(\(\) =>/.test(qm) && /p\.concat\(\[tk\.i\]\)/.test(qm));
ok('原本的拼字規則圈選照舊', /pt\.kind === 'circle' && pt\.check !== 'marked' && \(\(\) =>/.test(qm));
ok('交卷後漏掉的畫虛線框', /\.ex-w\.miss \{/.test(css));

console.log('\n【表格自動批改／改錯兩格】');
ok('表格一句一張卡', /pt\.kind === 'grid' && \(\(\) =>/.test(qm) && /\.ex-grid-cells \{/.test(css));
ok('改錯有箭頭答案時出兩格，沒有的照舊一格', /className="ex-pairs"/.test(qm) && /className="ex-fixgrid"/.test(qm));
ok('老師編輯畫面寫得出這兩種怎麼打', /grid: '第一行＝欄名/.test(ed) && /第一行寫 marked/.test(ed));

console.log('\n【打字與題目】');
ok('整句的打字題用會換行的框', /<textarea className="ex-spin ex-splong"/.test(qm) && /\.ex-spell\.long \{ grid-template-columns: 1fr/.test(css));
ok('題目裡 **字** 畫成重點字', /function examKeyText/.test(qm) && /\.ex-key \{/.test(css));
ok('大題說明的換行留得住', /\.ex-inst \{[^}]*white-space: pre-line/.test(css));
console.log(fail ? `\n❌ t-v763：${pass} 過 / ${fail} 失敗` : `\n✅ t-v763：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
