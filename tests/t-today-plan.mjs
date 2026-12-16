// v792 ▶ 今天做這個：份量、考前範圍、弱點、自動觀念標籤，以及畫面有接上
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TP = require('../today-plan.js');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

const D = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const range = { start: new Date(2026, 11, 7), end: new Date(2026, 11, 13) };   // 週一～週日
const T = (n, doneIdx = [], doneAt = {}) => Array.from({ length: n }, (_, i) => ({ id: 'u' + i, done: doneIdx.includes(i), doneAt: doneAt[i] || (doneIdx.includes(i) ? D(2026, 12, 8) : 0) }));

console.log('\n【今天的份量】');
ok('週一、14 個都沒做 → 今天 2 個（14 ÷ 7）', TP.planToday({ tasks: T(14), now: D(2026, 12, 7), range }).quota === 2);
ok('週日還剩 5 個 → 今天全部 5 個', TP.planToday({ tasks: T(5), now: D(2026, 12, 13), range }).quota === 5);
ok('週次已經過了（還停在這週）→ 剩下的今天做完', TP.planToday({ tasks: T(3), now: D(2026, 12, 15), range }).quota === 3);
ok('週次還沒開始 → 用整週 7 天算', TP.daysLeft(D(2026, 12, 5), range) === 7);
ok('只剩 1 個 → 份量最少 1', TP.planToday({ tasks: T(1), now: D(2026, 12, 7), range }).quota === 1);
{
  const today = D(2026, 12, 9, 15);
  const r = TP.planToday({ tasks: T(10, [0, 1, 2], { 0: D(2026, 12, 8), 1: D(2026, 12, 9, 9), 2: D(2026, 12, 9, 10) }), now: today, range });
  ok('⭐ 份量用「今天一開始還剩幾個」算，做完不會跟著縮（9 ÷ 5 → 2）', r.quota === 2 && r.doneToday === 2);
  ok('⭐ 今天做到份量就算完成', r.todayDone === true && r.allDone === false);
  ok('下一個＝第一個沒做的', r.nextId === 'u3');
}
ok('全部做完 → allDone', TP.planToday({ tasks: T(2, [0, 1]), now: D(2026, 12, 9), range }).allDone === true);
ok('沒有單元 → 不算完成、份量 0', (r => r.quota === 0 && !r.todayDone)(TP.planToday({ tasks: [], now: D(2026, 12, 9), range })));

console.log('\n【Formative】');
const pace = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ n, it: { assess: n % 3 === 0 ? 'IT Formative ' + n / 3 : '' }, lt: { assess: n % 4 === 0 ? 'LT Formative ' + n / 4 : '' } }));
ok('範圍＝上一次之後到這一次（W7 → W7–W9）', (r => r.from === 7 && r.to === 9 && r.in === 2)(TP.examRange(pace, 'g4-2026F-W07', 'it')));
ok('前面沒考過就從第 1 週算', TP.examRange(pace, 'g4-2026F-W02', 'lt').from === 1);
ok('⭐ 外師、中師挑比較近的（W7：中師 W8 下週）', (x => x.length === 1 && x[0].side === 'lt' && x[0].in === 1)(TP.nextExams(pace, 'g4-2026F-W07')));
ok('一樣近就兩個都列（W12 不存在 → 空）', TP.nextExams(pace, 'g4-2026F-W12').length === 0);
ok('說法：這週／下週／還有 N 週', TP.examWhen(0) === '這週' && TP.examWhen(1) === '下週' && TP.examWhen(3) === '還有 3 週');

console.log('\n【弱點與考前複習】');
const att = [
  { skill: 'g_adverb', score: 5, total: 10, at: 1 }, { skill: 'g_adverb', score: 6, total: 10, at: 2 },
  { skill: 'v_meaning', score: 9, total: 10, at: 3 }, { skill: '', score: 1, total: 10, at: 4 }, { skill: 'w_suffix', score: null, total: null, at: 5 },
];
ok('⭐ 只算有觀念、有分數的；由弱到強', (s => s.length === 2 && s[0].skill === 'g_adverb' && s[0].pct === 55)(TP.skillStats(att)));
ok('要加強＝平均不到 80 分', (w => w.length === 1 && w[0].skill === 'g_adverb')(TP.weakSkills(att)));
const units = [
  { wid: 'g4-2026F-W07', id: 'a', skill: 'v_meaning', playable: true, homework: true },
  { wid: 'g4-2026F-W08', id: 'b', skill: 'g_adverb', playable: true, homework: true },
  { wid: 'g4-2026F-W08', id: 'c', skill: 'g_adverb', playable: true, homework: false },
  { wid: 'g4-2026F-W09', id: 'd', skill: '', playable: true, homework: true },
  { wid: 'g4-2026F-W05', id: 'e', skill: 'g_adverb', playable: true, homework: true },
  { wid: 'g4-2026F-W09', id: 'f', skill: '', playable: false, homework: true },
];
const qm = { 'g4-2026F-W07_a': { done: 1, score: 70, total: 100 }, 'g4-2026F-W08_b': { done: 1, score: 85, total: 100 }, 'g4-2026F-W08_c': { score: 40, total: 100 }, 'g4-2026F-W05_e': { score: 10, total: 100 } };
const rv = TP.examReview({ units, range: { from: 7, to: 9 }, qmProg: qm, weak: TP.weakSkills(att), limit: 5 });
ok('⭐ 範圍外的週次不算（W5 那個 10 分的不出現）', !rv.some(u => u.id === 'e'));
ok('⭐ 弱的觀念排前面，同觀念分數低的先（c 40 → b 85 → a 70）', rv.map(u => u.id).join() === 'c,b,a,d');
ok('沒題目的單元不算', !rv.some(u => u.id === 'f'));
ok('最多回 3 個（預設）', TP.examReview({ units, range: { from: 7, to: 9 }, qmProg: qm, weak: [] }).length === 3);
ok('這 7 天練了幾天', TP.activeDays({ x: { ts: D(2026, 12, 9) }, y: { ts: D(2026, 12, 9, 18) }, z: { ts: D(2026, 11, 20) } }, [{ at: D(2026, 12, 10) }], D(2026, 12, 11)) === 2);

console.log('\n【自動觀念標籤】');
const W = {}; new Function('window', 'firebase', rd('skills.js'))(W, {});
const S = W.suggestSkill;
ok('單字類照題型（單字卡＝字義、拼字＝拼字、填空＝用在句子裡）', S('vocab', { type: 'flashcard' }) === 'v_meaning' && S('ltvocab', { type: 'spelling' }) === 'v_spelling' && S('vocab', { type: 'fillblank' }) === 'v_usage');
ok('文法照標題', S('grammar', { title: 'Comparative & Superlative · 選擇題' }) === 'g_adjective_compare' && S('grammar', { title: 'adverb - 時間頻率' }) === 'g_adverb_frequency' && S('grammar', { title: 'Tricky Adverb' }) === 'g_adverb');
ok('字詞照標題，字詞分類裡的單字練習照題型', S('word', { title: 'Suffixes: -ty, -ity' }) === 'w_suffix' && S('word', { title: 'Feathers - week2', type: 'spelling' }) === 'v_spelling');
ok('閱讀照題型', S('reading', { type: 'guided-reading' }) === 'r_general' && S('reading', { type: 'story-mountain' }) === 'r_sequence');
ok('⭐ Formative 綜合卷不猜', S('mock', { title: 'Grade 4 Formative 2', type: 'exam' }) === '');
ok('已經標的不改', S('grammar', { title: 'Tricky Adverb', skill: 'g_other' }) === 'g_other');
ok('猜不到就空白', S('grammar', { title: 'Something Else' }) === '');
ok('作答紀錄沒標觀念時用猜的', /item\.skill \|\| suggestSkill\(item\._cat, item\)/.test(rd('skills.js')));

console.log('\n【畫面有接上】');
const app = rd('app.jsx'), qmj = rd('components-quiz-mode.jsx'), html = rd('index.html'), sw = rd('sw.js'), daily = rd('components-daily.jsx'), dash = rd('components-dashboard.jsx');
ok('首頁載入 today-plan.js，離線快取也有', /<script src="today-plan\.js\?v=\d+"><\/script>/.test(html) && sw.includes("asset('/today-plan.js' + q)"));
ok('⭐ 只在今天所在的那一週顯示', /window\.TodayPlan && viewOrder\.length > 0 && weekIdx === bestWeekIdx\(viewOrder, weeks\)/.test(app));
ok('⭐ 放在任務清單前面、不是包住它（左右版面只認 .shell > .tt）', /!slimLobby && <window\.TodayPlan/.test(app) && app.indexOf('!slimLobby && <window.TodayPlan') < app.lastIndexOf('lobbyTasks()}'));
ok('TodayPlan 有匯出', /TodayTasks, TodayPlan,/.test(qmj));
ok('⭐ 錯題複習用到才載入（學生平常不下載每日練習）', /window\.loadDailyBundle\(\)\.then\(\(\) => setMisOpen\(true\)\)/.test(qmj));
ok('錯題複習只出錯題與到期（作業／本週／確認／挑戰都是 0）', /quotas: \{ main: 0, review: 1, confirm: 0, challenge: 0 \}/.test(daily) && /currentWeek: \[\], assignments: \[\]/.test(daily));
ok('⭐ 錯題複習不領星星、不點亮簽到', /kind="mistake" onFinish=\{\(\) => Promise\.resolve\(\{ lit: false/.test(daily));
ok('⭐ 不可以叫 MistakeReview（components-mistakes 已經有同名元件，會互相蓋掉、整頁白掉）', !/\bMistakeReview\b/.test(daily.replace(/DailyMistakeReview/g, '')) && !/window\.MistakeReview\b/.test(qmj));
ok('錯題複習有匯出', /DailyLobby, DailyPlayer, DailyMistakeReview/.test(daily));
ok('老師後台有「今日概況」', /id: 'today',\s+ico: '📅', label: '今日概況'/.test(dash) && /tab === 'today' \? \(/.test(dash) && /function TodayBoard\(/.test(dash));
ok('學生端讀作答紀錄只讀自己的、最近 60 天', /collection\('progress'\)\.doc\(user\.uid\)\.collection\('attempts'\)\s*\.where\('at', '>=', Date\.now\(\) - 60 \* 86400000\)/.test(qmj));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
