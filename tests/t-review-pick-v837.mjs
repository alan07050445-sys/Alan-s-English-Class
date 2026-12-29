/* v837：闖關地圖選題找得到「放在別週、這週大廳也出現」的中師單字；編輯頁一組照題型分小段 */
import fs from 'fs';
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ed = R('components-editor.jsx'), app = R('app.jsx'), qm = R('components-quiz-mode.jsx');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const fn = (s, n) => { const i = s.indexOf(`function ${n}(`); return s.slice(i, s.indexOf('\n}\n', i) + 2); };
const cut = (a, b) => qm.slice(qm.indexOf(a), qm.indexOf(b));
const window = {};
Object.assign(window, new Function('window', 'getQuizItems', 'qmTermKey',
  cut('const QM_TYPE_ZH = {', 'const QM_TYPE_ICO') + qm.match(/const QM_TYPE_WORDS =[^\n]*\n(?:[^\n]*\n)??(?=\S|\n)/)[0] + ['qmGroupByArticle', 'qmShortLabel', 'swkTitleMatch', 'swkRows'].map(n => fn(qm, n)).join('\n') +
  '\n' + cut('const _swkStrip', '/* 單元標題跟學校進度') + '\nreturn { qmGroupByArticle, qmShortLabel, swkRows, qmTypeZh: (t) => QM_TYPE_ZH[t] || "" };')(window, (l) => l, () => 'f'));
const F = new Function('window', ['rpUnitsOf', 'rpUnitHit', 'ewKinds'].map(n => fn(ed, n)).join('\n') + '\nreturn { rpUnitsOf, rpUnitHit, ewKinds };')(window);
const cats = [{ id: 'vocab', titleZh: '外師單字' }, { id: 'ltvocab', titleZh: '中師單字' }];
const lt = { id: 'x', type: 'flashcard', title: "Welcome Back Wolves + Wolves Don't Belong In Yellowstone", group: '期末考中師單字總複習' };
const weeks = { w14: { label: 'Week 14', items: { ltvocab: [lt] } }, w18: { label: 'Week 18', items: { vocab: [{ id: 'a', type: 'flashcard', title: 'Wolf Island', group: 'Wolf Island' }] } } };
const pace = { it: { reading: 'Wolf Island' }, lt: { reading: "Welcome Back Wolves! & Wolves Don't Belong in Yellowstone" } }, base = { weeks, wid: 'w18', categories: cats, weekOrder: ['w14', 'w18'] };
const us = F.rpUnitsOf({ ...base, pace }), z = us.find(u => u.c === 'ltvocab');
ok('⭐ Week 18 選題看得到放在 Week 14 的中師單字，用組名顯示', us.length === 2 && z && z.name === '期末考中師單字總複習' && z.far);
ok('⭐ 存的是真正那一週（不然學生打不開）', z && z.w === 'w14' && z.items[0].id === 'x');
ok('沒有進度表也不會壞', F.rpUnitsOf(base).length === 1 && F.rpUnitsOf({ ...base, wid: 'no' }).length === 0);
ok('自己那一週就有中師單字時不重複', F.rpUnitsOf({ ...base, wid: 'w14', pace }).filter(u => u.c === 'ltvocab').length === 1);
ok('⭐ 搜「中師」「期末考」「Yellowstone」「中師 單字卡」都找得到', ['中師', '期末考', 'yellowstone', '中師 單字卡'].every(q => F.rpUnitHit(z, q)) && !F.rpUnitHit(z, '外師'));
const G = 'Wolf Island - part 2', mk = (type, tail) => ({ id: type + tail, type, title: G + tail });
const big = [mk('flashcard', ''), mk('quiz', '（1/2）'), mk('quiz', '（2/2）'), mk('spelling', '（1/2）'), mk('spelling', '（2/2）'), mk('quiz', ' · 字義選擇（1/2）'), mk('quiz', ' · 字義選擇（2/2）'), mk('cloze', ' · 短文填空（1/3）'), mk('cloze', ' · 短文填空（2/3）'), mk('cloze', ' · 短文填空（3/3）')];
const ks = F.ewKinds(big, G);
ok('⭐ 照題型分段，字義選擇不混進測驗', ks && ks.map(x => x.label + x.items.length).join() === '單字卡1,測驗2,聽寫2,字義選擇2,短文填空3' || (console.log(ks && ks.map(x => x.label + x.items.length)), false));
ok('⭐ 一個都沒少', ks.reduce((n, x) => n + x.items.length, 0) === big.length);
ok('少的不分段', F.ewKinds(big.slice(0, 7), G) === null);
ok('⭐ 選題視窗接了進度表和目前這一週', /<window\.ReviewPathEditor [^>]*pacing=\{pacing\} weekId=\{weekId\}/.test(app));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
