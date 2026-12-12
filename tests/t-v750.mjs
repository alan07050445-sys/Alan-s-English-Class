/* t-v750 — 作業提醒（iPad 模擬實測）：照清單發的按鈕、版面、舊預覽、發送失敗要講 */
import fs from 'fs';
const ROOT = new URL('..', import.meta.url);
const dash = fs.readFileSync(new URL('components-dashboard.jsx', ROOT), 'utf8');
const css = fs.readFileSync(new URL('styles-auth.css', ROOT), 'utf8');
const worker = fs.readFileSync(new URL('line-notify-worker.js', ROOT), 'utf8');
const fnEnd = (s, a) => { const i = s.indexOf(a); const j = s.indexOf('\n}\n', i); return s.slice(i, j + 2); };
const hw = fnEnd(dash, 'function HwRemind(');

let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } };

ok('Worker 的清單欄位叫 sends', /homeworkCount: 0, summerStudents: 0,\s*sends: \[\]/.test(worker));
ok('⭐⭐ 畫面讀的也是 sends（不是 sent）', /aRes && aRes\.dryRun && \(aRes\.sends \|\| \[\]\)\.length > 0/.test(hw) && !/\.sent \|\| \[\]|\.sent\)\.length/.test(hw.replace(/\/\*[\s\S]*?\*\//g, '')));
ok('⭐ 發出去之後按鈕收起來（只有預覽的結果能發）', /aRes\.dryRun &&/.test(hw));
ok('⭐ 發之前列出名字再確認', /confirm\(`確定現在發出去嗎？[\s\S]{0,120}list\.map\(x => x\.name \|\| x\.email\)/.test(hw));
ok('⭐ 有人沒發成功不可以只顯示已發送', /indexOf\('push_failed'\) === 0/.test(hw) && (hw.match(/sentMsg\(/g) || []).length >= 2 && /: sentMsg\(R\)\);/.test(hw));
ok('⭐ 改了對象或附的話，舊預覽清掉', /setMRes\(null\); setMMsg\(null\); \}, \[mKey\]\)/.test(hw));
ok('預覽中與發送中分得出來', /mBusy === 'send' \? '發送中…'/.test(hw) && /mBusy === 'preview' \? '預覽中…'/.test(hw));
ok('年級以學號為準', /window\.gradeFromEmail && window\.gradeFromEmail\(s\.email\)\) \|\| s\.grade/.test(hw));
ok('畫面不再說「今晚會發」', !/今晚會發|今晚 18:00|今天 18:00 跑過/.test(dash));
ok('⭐ 兩區排成直欄', /\.hwr-sec \{ display: flex; flex-direction: column; \}/.test(css) && /\.hwr-sec-head > b \{ display: block;/.test(css));

ok('直式 iPad 單欄', /max-width: 900px\) \{ \.dash-overlay\.tdash \.notify-wrap \{ grid-template-columns: minmax\(0, 1fr\); \} \}/.test(css));

console.log(`\n${fail ? '❌' : '✅'} t-v750：${pass} 過 / ${fail} 失敗`);
process.exit(fail ? 1 : 0);
