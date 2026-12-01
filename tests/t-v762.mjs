// v762 門口頁只留年級／回主頁／登出；單字卡測驗全部做完交卷才批改
// （唸單字不唸詞性那一段在瀏覽器裡實測過，這支不讀資料層的檔案）
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const sh = rd('components-shell.jsx'), fc = rd('components-flashcard.jsx'), app = rd('app.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

console.log('【單字卡測驗：交卷才改】');
const t = fc.slice(fc.indexOf('/* Test questions */'), fc.indexOf('MATCH MODE'));
ok('⭐⭐ 作答當下不標對錯、不鎖', !/writtenLocked|lockWritten|" correct"|" wrong"|readOnly/.test(t));
ok('⭐ 作答當下沒有對錯音效，交卷才響一聲', (t.match(/playSound/g) || []).length === 2 && /playSound\('complete'\)/.test(t) && !/playSound\((ok|ch)/.test(t));
ok('可以回頭改答案（點別的選項就換）', /setTestAnswers\(prev => \(\{\.\.\.prev, \[card\.id\]: ch\.id\}\)\);/.test(t) && !/if \(testAnswers\[card\.id\]\) return/.test(t));
ok('手寫沒有「確認」鈕，有打字就算答了', !/fc-written-ok/.test(t) && /return !!\(typedAnswers\[card\.id\] \|\| ""\)\.trim\(\);/.test(t));
ok('平板一次一題照舊：第一次答自動換下一題', /testPaged && first && qi < tCards\.length - 1/.test(t));

console.log('\n【門口頁】');
const door = sh.slice(sh.indexOf('function GradeSelector'), sh.indexOf('Lock Screen'));
ok('⭐⭐ 底下只有：改選年級／回到主頁／登出', />改選年級<\/button>/.test(door) && />回到主頁<\/button>/.test(door) && />登出<\/button>/.test(door) && !/新手教學<\/button>/.test(door) && !/換帳號<\/button>/.test(door));
ok('⭐ 其他題庫收進「改選年級」那一頁', /\{!doorMode && stashCards\.length > 0 && \(/.test(door));
ok('學生（年級綁學號）沒有改選年級', /\{doorMode && !lockedGrade && \(/.test(door));
ok('登出前先問', /confirm\('要登出嗎？'\)/.test(app));
console.log(fail ? `\n❌ t-v762：${pass} 過 / ${fail} 失敗` : `\n✅ t-v762：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
