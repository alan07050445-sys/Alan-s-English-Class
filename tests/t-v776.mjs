// v776（每日練習 版本 C）接線：只有老師／開旗標的人才載入、學生沒開就完全不變
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = rd('app.jsx'), daily = rd('components-daily.jsx'), fc = rd('components-flashcard.jsx'), build = rd('tools/build-jsx.js');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
ok('⭐ 只有老師或開了旗標的帳號才載入每日練習檔案（dailyOn 才呼叫 loadDailyBundle）', /dailyOn = \(\(\) =>/.test(app) && /isTeacher \|\| localStorage\.getItem\('alans-daily-on'\) === '1'/.test(app) && /if \(!dailyOn \|\| dailyReady/.test(app));
ok('⭐⭐ 沒開旗標／還沒載入：大廳還是原本的 TodayTasks（沒有 DailyLobby）', /\(dailyOn && dailyReady && window\.DailyLobby && !\(classMode && isTeacher\)\) \? \(/.test(app) && /\) : tasksEl;/.test(app));
ok('原本的任務清單整個保留，收在「查看全部老師指定任務」裡面（children）', /查看全部老師指定任務/.test(daily) && /\{showAll && <div className="dl-all">\{children\}<\/div>\}/.test(daily));
ok('雲端讀回的 daily 傳進大廳；沒回來（undefined）之前不組今天的練習', /setMyDaily\(daily \|\| null\)/.test(app) && /cloudDaily !== undefined/.test(daily));
ok('⭐ 老師預覽只存本機（live = !isTeacher 才寫雲端、才點亮簽到）', /const live = !isTeacher/.test(daily) && /if \(live\) \{ clearTimeout/.test(daily) && /!live \|\| !user/.test(daily));
ok('⭐ 只有第 1 輪才點亮簽到；再練一輪不領獎', /\(session\.round \|\| 1\) > 1 \|\| !live/.test(daily) && /ev\.light/.test(daily) && /window\.checkInToday/.test(daily));
ok('⭐ 作答中補看單字卡：記成 usedHint＋reviewedBeforeAnswer（不直接升級）', /usedHint: used, reviewedBeforeAnswer: used/.test(daily) && /先複習單字卡/.test(daily));
ok('單字卡新單字先看：看過的字用 onCardView 記到 daily.fc', /onCardView/.test(fc) && /DS\.recordFlashcardView/.test(daily) && /FlashcardPlayer/.test(daily));
ok('單字卡原本的行為沒動：沒傳 onCardView 就什麼都不做', /if \(!onCardView\) return;/.test(fc));
ok('這支檔案有進 build、也算學生端的樣式（才不會被切到老師專用樣式表）', /components-daily\.jsx/.test(build) && /components-daily\.jsx/.test(rd('tools/split-css.js')));
console.log(fail ? `\n❌ t-v776：${pass} 過 / ${fail} 失敗` : `\n✅ t-v776：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
