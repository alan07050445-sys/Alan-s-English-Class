// v759 每日簽到：里程碑的「+10／+20」壓在日期格子上、手機日期數字蓋住星星
import fs from 'fs';
const css = fs.readFileSync(new URL('../styles-auth.css', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

/* 里程碑字的底部（相對進度條上緣）要在格子上緣之上：-12 + 圓點13 + 間距5 + 兩行字 */
const mb = +(css.match(/\.ci-rail \{ position: relative; margin: 26px 6px (\d+)px; \}/) || [])[1];
const lab = css.match(/\.ci-mark-lab \{[^}]*font-size: ([\d.]+)px; line-height: ([\d.]+);/);
const gap = lab ? (5 + mb) - (-12 + 13 + 5 + 2 * lab[1] * lab[2]) : -99;
ok(`⭐⭐ 里程碑字和日期格子之間有空隙（算出來 ${gap.toFixed(1)}px）`, gap >= 8);
ok('⭐ 手機：格子內容靠下，數字不蓋星星', /@media \(max-width: 640px\) \{[\s\S]*?\.ci-cell \{ aspect-ratio: auto; min-height: 60px; justify-content: flex-end;/.test(css));
ok('矮的橫向畫面把格子壓扁', /@media \(min-width: 641px\) and \(max-height: 760px\) \{\n  \.ci-cell \{ aspect-ratio: 5 \/ 4; \}/.test(css));

console.log(fail ? `\n❌ t-v759：${pass} 過 / ${fail} 失敗` : `\n✅ t-v759：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
