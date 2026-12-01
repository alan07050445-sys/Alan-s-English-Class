// v760 iPad 閱讀練習：查單字視窗看不到字、教學的 ✕／開始練習沒反應、排序題要捲上捲下、批改回饋與成績表
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const q = rd('components-quiz-mode.jsx'), tune = rd('styles-tune.css'), xmas = rd('styles-holiday-xmas.css'), hw = rd('styles-holiday-hw.css');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const lastBg = (css, sel) => { let v = null; for (const [, s, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) { if (!s.split(',').some(x => x.trim() === sel)) continue; const m = body.match(/(?<![-\w])background(?:-color)?\s*:\s*([^;]+)/); if (m) v = m[1].trim(); } return v; };

console.log('【浮在畫面上的要不透明】');
for (const c of ['gr-word-pop', 'rs-pass', 'fc-zoom-panel', 'qm-due-popover', 'growth-sheet', 'ca-sheet', 'cloze-bank', 'dm-foot']) {
  ok(`聖誕 .${c}`, /^(#|linear-gradient\([^)]*#)/.test(lastBg(xmas, 'html.fest-xmas .' + c) || ''));
}
ok('⭐⭐ 萬聖節的查單字視窗也不透明', lastBg(hw, 'html.fest-hw .gr-word-pop') === '#2A1B45');

console.log('\n【批改回饋】');
const a = q.indexOf('function wfScoreDesc'); const desc = new Function(q.slice(a, q.indexOf('function WritingFeedback')) + 'return wfScoreDesc;')();
const out = desc('⭐⭐⭐☆☆ (3/5)\n中文：只答對 1 個重點（共 3 個）。\nEnglish: 1 of 3 points.');
ok('⭐⭐ 數字、括號、換行都留著', out === '中文：只答對 1 個重點（共 3 個）。\nEnglish: 1 of 3 points.');
ok('只有星星和分數 → 空的', desc('⭐⭐⭐⭐⭐ (5/5)') === '' && desc('★★★ 3/5 - 很好') === '很好');

console.log('\n【互動教學】');
ok('⭐⭐ ✕ 和「回單元列表」真的離開', /const leaveLesson = \(\) => \{ setSelectedItem\(null\); setPhase\('intro'\); setSidebarHidden\(false\); \};/.test(q) && /onBack=\{leaveLesson\}/.test(q));
ok('⭐⭐ 「開始練習」打開被它鎖著的練習', /it\.requires === selectedItem\.id/.test(q) && /onNextTask=\{nextInGroup \? onNextTask : \(lessonPractice \|\| onNextTask\)\}/.test(q));
ok('退回按鈕不再叫「開始練習」', !/backLabel="開始練習 →"/.test(q));

console.log('\n【版面】');
ok('iPad 橫放排序：左格子右卡片', /\.rs-side \{ display: contents; \}/.test(tune) && /\.rs-shell:has\(\.rs-seq\) > \.rs-side \{[^}]*position: sticky/.test(tune) && /<div className="rs-side">/.test(q));
ok('簡答成績表不再 12px、星星有間距', /className="wp-done-word wp-done-q"/.test(q) && /\.wp-done-row \{ gap: 16px;/.test(tune));
ok('分段閱讀「下一題」對齊', /\.gr-q \.wp-next \{ margin-left: 0; margin-right: 0; width: 100%;/.test(tune));

console.log(fail ? `\n❌ t-v760：${pass} 過 / ${fail} 失敗` : `\n✅ t-v760：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
