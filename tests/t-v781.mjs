// v781：測試用「重置今天的練習」——只有老師或 ?dailytest=1 才看得到；不動簽到
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const d = rd('components-daily.jsx'), app = rd('app.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
ok('⭐ 重置按鈕只有老師或 alans-daily-test 才顯示', /const testMode = isTeacher \|\| /.test(d) && /\{testMode && <div className="dl-test">/.test(d));
ok('?dailytest=1 才會記住測試旗標', /dailytest=\(\[01\]\)/.test(app) && /alans-daily-test/.test(app));
ok('⭐ 重置只刪今天的 session，不碰簽到', /k\.slice\(0, 10\) === today/.test(d) && !/checkInToday/.test(d.slice(d.indexOf('const resetToday'), d.indexOf('const active'))));
ok('雲端欄位用 FieldValue.delete 直接刪（一般同步不會刪 skills／fc）', /FV\.delete\(\)/.test(d) && /new FP\('daily', 'skills'/.test(d) && /new FP\('daily', 'fc'/.test(d));
ok('重置前有確認視窗', /window\.confirm\(deep/.test(d));
console.log(fail ? `\n❌ t-v781：${pass} 過 / ${fail} 失敗` : `\n✅ t-v781：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
