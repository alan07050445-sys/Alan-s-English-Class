// v783：頁面轉場泡泡擋住點擊（iPad 卡頓時穿透到新頁面直接開始題目）
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = rd('styles-auth.css'), shell = rd('components-shell.jsx'), daily = rd('components-daily.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const pw = css.slice(css.indexOf('.pw {'), css.indexOf('.pw-veil {'));
ok('⭐ 轉場層會擋住點擊（pointer-events:auto），不再穿透', /pointer-events:\s*auto/.test(pw) && !/pointer-events:\s*none/.test(pw));
ok('轉場層一定會移除（ttl 計時器還在）', /setTimeout\(\(\) => \{ try \{ root\.remove\(\); \}/.test(shell));
ok('觸控裝置泡泡減半', /\(pointer: coarse\)/.test(shell) && /i % 2 === 0/.test(shell));
ok('⭐ 每日練習的開始鍵：剛進頁面 0.8 秒內的點擊不算', /Date\.now\(\) - mountedAt\.current < 800/.test(daily));
console.log(fail ? `\n❌ t-v783：${pass} 過 / ${fail} 失敗` : `\n✅ t-v783：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
