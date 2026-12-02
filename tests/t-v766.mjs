// v766 編輯框打字：不要每按一個鍵就「解析再組回去」（空白、逗號、換行被吃掉）
// （真的按鍵在瀏覽器裡實測過：排順序框可以打空白與換行）
import fs from 'fs';
const ed = fs.readFileSync(new URL('../components-editor.jsx', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
ok('⭐⭐ 有共用的 SyncedField（框裡留原文）', /function SyncedField/.test(ed));
ok('排順序框用它', /<SyncedField multiline rows=\{8\}/.test(ed) && !/value=\{\(form\.orderQuestions \|\| \[\]\)\.map\(q => \(q\.words/.test(ed));
ok('字塊句子（兩處）用它', (ed.match(/<SyncedField canon=\{(st|\(x)\.words/g) || []).length === 2);
ok('Word Bank 用它', /canon=\{\(wordBank \|\| \[\]\)\.join\(', '\)\}/.test(ed));
ok('規則筆記的 JSON 框用它，格式不對時框裡的字照樣留著', /toCanon=\{t => \{ try \{ return show/.test(ed));
console.log(fail ? `\n❌ t-v766：${pass} 過 / ${fail} 失敗` : `\n✅ t-v766：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
