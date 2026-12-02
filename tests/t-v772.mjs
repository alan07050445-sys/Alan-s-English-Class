// v772 先預測、再揭曉（Prediction 題）＋ 短答不重複放文章
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const qm = rd('components-quiz-mode.jsx'), ed = rd('components-editor.jsx'), css = rd('styles-quiz-mode.css');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
ok('⭐⭐ 揭曉的文字要預測與解釋寫完才給按、揭曉後前面鎖住', /hasRv && !opened/.test(qm) && /disabled=\{!ready\}/.test(qm) && /const lock = \(i\) => sent \|\| \(hasRv && !!ans\[rvKey\] && i < after\)/.test(qm));
ok('交卷後全部攤開（含揭曉文字）', /const opened = sent \|\| !!ans\[rvKey\]/.test(qm));
ok('AI 批改拿得到揭曉的文字（才判得出「預測對不對」）', /What really happens: /.test(qm));
ok('⭐ 同一篇文章在短答題不會重複放（點開再看一次）', /String\(pt\.passage \|\| ''\)\.trim\(\) !== String\(pt\.readText \|\| ''\)\.trim\(\) && readBlock/.test(qm));
ok('老師編輯畫面有揭曉欄', /revealAfter/.test(ed) && /題寫完才揭曉/.test(ed));
ok('樣式', /\.ex-reveal \{/.test(css));
console.log(fail ? `\n❌ t-v772：${pass} 過 / ${fail} 失敗` : `\n✅ t-v772：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
