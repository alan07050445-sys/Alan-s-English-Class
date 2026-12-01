// v755 每個年級：從選年級頁點進去，不可以用裝置裡的舊副本蓋掉剛從雲端拿到的資料
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = rd('app.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

/* 把 applyGradeData 拿出來真的跑：副本是舊的／沒有副本，雲端資料已經在手上 */
const a = app.indexOf('const applyGradeData = (g) => {');
const src = app.slice(a, app.indexOf('\n  };', a) + 5);
function run({ grade, target, live, uid = 'u1' }) {
  const got = { retry: null };
  const mem = { current: live ? { [live.g + '|' + (live.uid || 'u1')]: live } : {} };
  const loaders = new Proxy({}, { get: (_, k) => (k === 'isSummerTrack' ? () => false : () => (/Order/.test(k) ? ['副本'] : { from: '副本' })) });
  const gradeOf = (g, map) => map[g];
  const noop = () => {};
  new Function('window', '_gradeOf', 'cloudMemRef', 'cloudMemKey', 'grade', 'localStorage', 'setGrade', 'setWeeks', 'setWeekOrder', 'setWeekIdx', 'bestWeekIdx', 'visibleWeekOrder', 'isTeacherRef', 'setOpenCat', 'setCatView', 'setPageKey', 'scrollPageToTop', 'setCloudRetry',
    src + '\napplyGradeData(' + JSON.stringify(target) + ');')(
    loaders, gradeOf, mem, (g) => g + '|' + uid, grade, { setItem: noop }, noop,
    (w) => { got.weeks = w; }, (o) => { got.order = o; }, noop, () => 0, () => [], { current: true }, noop, noop, noop, noop,
    (n) => { got.retry = n; });
  return got;
}
for (const g of ['g1', 'g2', 'g3', 'g4', 'g5', 'g6']) {
  const live = { g, weeks: { from: '雲端' }, order: ['雲端'] };
  const same = run({ grade: g, target: g, live });
  ok(`⭐⭐ ${g.toUpperCase()}：點目前這一班 → 用雲端那份，不用副本`, same.weeks.from === '雲端' && same.order[0] === '雲端');
}
ok('⭐ 切走再切回來也用這次拿過的雲端資料', run({ grade: null, target: 'g4', live: { g: 'g4', weeks: { from: '雲端' }, order: [] } }).weeks.from === '雲端');
ok('這次還沒拿過雲端資料的年級 → 照舊先用副本（訂閱馬上會換掉）', run({ grade: 'g4', target: 'g6' }).weeks.from === '副本');
ok('換了帳號不沿用上一個人拿到的', run({ grade: 'g4', target: 'g4', live: { g: 'g4', uid: 'other', weeks: { from: '雲端' }, order: [] } }).weeks.from === '副本');
ok('⭐ 換年級才把重連次數歸零', run({ grade: 'g4', target: 'g6' }).retry === 0 && run({ grade: 'g4', target: 'g4' }).retry === null);

console.log('\n【「已經讀到雲端」要分年級】');
ok('⭐⭐ 記的是年級，切年級那一刻就不算讀到', /const cloudSeen = !!grade && cloudSeenFor === grade;/.test(app) && /setCloudSeenFor\(yes \? grade : ''\)/.test(app));
ok('雲端回來時記進記憶體（種子不算）', /if \(!isSeed\) cloudMemRef\.current\[cloudMemKey\(grade\)\] = \{ weeks: newWeeks, order: newOrder \};/.test(app));
ok('只有這兩個地方可以拿裝置副本當畫面資料（開機、切年級）', (app.match(/window\.loadWeeksG4\(\)/g) || []).length === 3);

console.log(fail ? `\n❌ t-v755：${pass} 過 / ${fail} 失敗` : `\n✅ t-v755：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
