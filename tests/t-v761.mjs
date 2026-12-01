// v761 iPad 文法練習：整句輸入框看不到全句、分類整句被擠成一字一行、深色底上的深紅深綠字、喇叭太小、底欄縫隙
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const q = rd('components-quiz-mode.jsx'), qm = rd('styles-quiz-mode.css'), tune = rd('styles-tune.css');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const ta = q.slice(q.indexOf('function TypeAnswerPlayer'), q.indexOf('QUICK FLASHCARD REVIEW'));

console.log('【打整句】');
ok('⭐⭐ 中翻英／改寫／句型轉換用會換行的框', /const isLong = isTr \|\| isRw \|\| isTf;/.test(ta) && /const FieldTag = isLong \? 'textarea' : 'input';/.test(ta) && /<FieldTag/.test(ta));
ok('⭐ Enter 是送出、不插入換行', /e\.preventDefault\(\);[^\n]*\n      if \(result === null\) check\(\);/.test(ta));
ok('中文選字的 Enter 不送出', /isComposing\) return;/.test(ta));
ok('樣式撐滿、不能亂拉大小', /textarea\.ta-input\.long \{ display: block; width: 100%; resize: none; \}/.test(tune));
ok('填空開始畫面不重複同一句', /\{!item\.instruction && <div className="qm-intro-rule-row"><span>✏️<\/span><span>把 ________ 填上正確的字/.test(q));

console.log('\n【版面】');
ok('⭐ 分類：整句照自己的寬度排', /\.ws-col-body\.wrap \{ display: flex; flex-direction: row; flex-wrap: wrap;/.test(qm) && !/\.ws-col-body\.wrap \{ display: grid;/.test(qm));
ok('手指點得到喇叭', /\.gnl-say-btn \{ min-width: 44px; min-height: 44px;/.test(tune));
ok('短文填空底欄下面不露字', /0 14px 0 0 var\(--bg-paper, #FBF8F1\)/.test(tune));

console.log('\n【深色底看得清楚】');
for (const [f, k] of [['styles-holiday-xmas.css', 'xmas'], ['styles-holiday-hw.css', 'hw']]) {
  const css = rd(f);
  ok(`${k}：錯的紅字、對的綠字換淺色`, ['.gnl-chip-now.no', '.gnl-blank.ok', '.qm-wrong-a', '.cloze-right-ans', '.cloze-wrong-ans', '.circle-correction'].every(s => css.includes(`html.fest-${k} ${s}`)));
}
console.log(fail ? `\n❌ t-v761：${pass} 過 / ${fail} 失敗` : `\n✅ t-v761：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
