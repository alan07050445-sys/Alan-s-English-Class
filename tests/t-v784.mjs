// v784：老師端「上課模式」——一鍵收起吉祥物、小助手、鈴鐺（學生端不受影響）
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = rd('app.jsx'), shell = rd('components-shell.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
ok('⭐ 開關只有老師拿得到', /onToggleClassMode=\{isTeacher \? toggleClassMode : null\}/.test(app) && /\{onToggleClassMode && \(/.test(shell));
ok('⭐ 小助手、簡報泡泡、鈴鐺一起收起', /\{isTeacher && !classMode && window\.AskPanel && !askOpen && \(/.test(app));
ok('⭐ 吉祥物收起（只影響老師帳號，學生不受影響）', /!\(classMode && window\.isAdminUser\(user\)\)/.test(app));
ok('開關狀態記在這台裝置', /localStorage\.setItem\('alan-class-mode', '1'\)/.test(app) && /localStorage\.removeItem\('alan-class-mode'\)/.test(app));
console.log(fail ? `\n❌ t-v784：${pass} 過 / ${fail} 失敗` : `\n✅ t-v784：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
