/* t-v749 — 上課紀錄（iPad 模擬實測）：不蓋掉已記的那一天、不清掉同伴的掌握度與備註、草稿不掉 */
import fs from 'fs';
const ROOT = new URL('..', import.meta.url);
const dash = fs.readFileSync(new URL('components-dashboard.jsx', ROOT), 'utf8');
const css = fs.readFileSync(new URL('styles-tune.css', ROOT), 'utf8');
const fnEnd = (s, a) => { const i = s.indexOf(a); const j = s.indexOf('\n}\n', i); return s.slice(i, j + 2); };
const ll = fnEnd(dash, 'function LessonLog(');
const tt = fnEnd(dash, 'function TimetableCard(');

let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } };

ok('⭐ 那一天記過了就打開原本那一筆', /const had = doc && doc\.log && doc\.log\[date\];\s*if \(had\) \{\s*openForm\(date, had\);/.test(ll));
ok('⭐ 改日期撞到既有紀錄，存檔前先問', /draft\._from !== editing\s*&& !confirm\(/.test(ll));
ok('⭐ 紀錄還沒讀到不給按新增', /disabled=\{!loaded \|\| !!editing\}/.test(ll) && /if \(!loaded\) return;/.test(ll));
ok('⭐ 紀錄認人（換學生那一瞬間不拿到上一位的）', /got && got\.who === who \? got\.data : undefined/.test(ll));
const mate = ll.slice(ll.indexOf('await window.saveLesson(m, editing'), ll.indexOf('llPutDraft(forWho, null)'));
ok('⭐ 同伴那份完全不寫掌握度／複習／備註', mate.length > 50 && !/note|review|pct: base/.test(mate));
ok('⭐ 沒填掌握度的紀錄打開再存，不會變 0%', /d\.pct = null/.test(ll) && /'未填'/.test(ll));
ok('⭐ 草稿記是誰的', /llPutDraft\(draft\._who,/.test(ll));
ok('取消與刪除會清草稿', /const closeForm = \(\) => \{ llPutDraft\(who, null\)/.test(ll) && (ll.match(/closeForm/g) || []).length >= 3);
ok('AI 擬稿回來時換人了就丟掉', /if \(whoRef\.current !== forWho\)/.test(ll) && /x && x\._who === forWho \?/.test(ll));
ok('存檔中按鈕鎖住，錯誤顯示在按鈕旁', /disabled=\{saving\}/.test(ll) && /\{saveErr && <div/.test(ll));
ok('課表：有學生的時段刪除前先問', /students \|\| \[\]\)\.length\s*&& !confirm\(/.test(tt));
ok('橫式課表依寬度排欄', /\.dash-overlay\.tdash \.tt-grid \{ grid-template-columns: repeat\(auto-fill, minmax\(250px, 1fr\)\); \}/.test(css));
ok('直式名單橫滑（用 flex，Safari 才黏得住）', /\.dash-overlay\.tdash \.ll2 \{ display: flex; flex-direction: column;/.test(css) && /\.dash-overlay\.tdash \.mk-wrap \{ display: flex; flex-direction: column;/.test(css));

console.log(`\n${fail ? '❌' : '✅'} t-v749：${pass} 過 / ${fail} 失敗`);
process.exit(fail ? 1 : 0);
