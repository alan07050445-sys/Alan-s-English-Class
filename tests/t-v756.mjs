// v756 做過的單字，圖片直接拿來用（不用再找一次）
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const fc = rd('components-flashcard.jsx'), ed = rd('components-editor.jsx'), app = rd('app.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

/* 把比對那一段拿出來真的跑 */
const a = fc.indexOf('const WI_DOCS = ['), b = fc.indexOf('/* 視窗開著就去讀');
const db = {}; let reads = 0, broken = new Set();
const firebase = { firestore: () => ({ collection: () => ({ doc: (id) => ({ get: () => { reads++;
  return broken.has(id) ? Promise.reject(new Error('offline'))
    : Promise.resolve({ exists: !!db[id], data: () => ({ weeks: db[id] }) }); } }) }) }) };
const W = new Function('firebase', fc.slice(a, b) + '\nreturn { wiLoad, wiFind, wiPick, wiNote, wiTermKey, wiSameMeaning, wiUsable };')(firebase);
const card = (term, zh, imageUrl) => ({ term, zh, imageUrl });
const week = (label, startISO, cards) => ({ label, startISO, items: { vocab: [{ type: 'flashcard', cards }], reading: [{ type: 'quiz' }] } });
db.data_g4 = { a: week('Week 8', '2026-10-19', [card('league', 'n. 聯盟；聯賽', 'https://x/old.jpg'), card('performance', 'n. 性能', 'https://x/perf.jpg')]),
               b: week('Week 9', '2026-10-26', [card('League', 'n. 聯盟', 'https://x/new.jpg'), card('claimed', '宣稱', 'https://pixabay.com/get/abc.jpg'), card('empty', '空', '')]) };
db.data_summer_lib = { s: week('Summer Week 3', '', [card('track (v.)', '追蹤', 'https://x/track.jpg')]) };

console.log('【找得到】');
ok('第一次讀 7 份（六個年級＋暑假題庫）', await W.wiLoad() === true && reads === 7);
await W.wiLoad();
ok('10 分鐘內不重讀', reads === 7);
ok('⭐ 大小寫、詞性括號、前後標點不影響', W.wiPick('LEAGUE', '').url && W.wiPick('track', '追蹤').url === 'https://x/track.jpg' && W.wiPick(' league. ', '').url);
ok('同一個字好幾張 → 先給最近用的', W.wiPick('league', '').url === 'https://x/new.jpg' && W.wiFind('league', '').length === 2);
ok('中文一字不差的那張優先', W.wiPick('league', 'n. 聯盟；聯賽').url === 'https://x/old.jpg');
ok('寫得出是哪裡來的', W.wiPick('league', '').from === 'G4 Week 9');

console.log('\n【寧可沒有圖，也不要放錯的圖】');
ok('⭐⭐ 中文對不上 → 不自動帶，但列得出來', W.wiPick('performance', 'n. 表演') === null && W.wiFind('performance', 'n. 表演')[0].same === false);
ok('詞性不同 → 不自動帶', W.wiPick('performance', 'v. 性能') === null);
ok('只因為都有「的」不算同一個意思', W.wiSameMeaning({ term: 'a', zh: '了不起的' }, { term: 'a', zh: '紅色的' }) === false);
ok('沒打中文 → 照樣帶', !!W.wiPick('performance', ''));
ok('⭐ 壞掉的 Pixabay 暫時網址不抄', W.wiPick('claimed', '宣稱') === null && !W.wiUsable('https://pixabay.com/get/abc.jpg'));
ok('沒做過的字／沒圖的卡 → 沒有', W.wiPick('zzz', '') === null && W.wiPick('empty', '') === null);

console.log('\n【這次剛加的也找得到】');
W.wiNote('g2', { n: week('Week 14', '2026-11-30', [card('otter', '水獺', 'https://x/otter.jpg')]) });
ok('⭐ 開著網站剛做好的馬上能用', W.wiPick('otter', '水獺').from === 'G2 Week 14');
W.wiNote('g4', { b: week('Week 9', '2026-10-26', [card('league', 'n. 聯盟', '')]) });
ok('老師剛把圖拿掉 → 那一班以畫面上的為準', W.wiPick('league', '') === null);

console.log('\n【有一份沒讀到】');
const W2 = new Function('firebase', fc.slice(a, b) + '\nreturn { wiLoad, wiPick };')(firebase);
broken = new Set(['data_g6']); reads = 0;
ok('其他六份照樣能用', await W2.wiLoad() === true && !!W2.wiPick('league', ''));
await W2.wiLoad();
ok('下次開視窗會再讀一次', reads === 14);

console.log('\n【接到畫面上】');
ok('一鍵出單字：視窗裡看得到、可以點掉', /\{imagePanel\(\)\}[\s\S]*\{imagePanel\(\)\}/.test(ed) && /noImage: true/.test(ed));
ok('⭐ 老師點掉的不會在建立時又被補回去', /!w\.imageUrl && !w\.noImage && window\.wordImages/.test(ed));
ok('單字卡編輯：匯入、打字、按鈕三條路', /const r = fillList\(parsed\)/.test(fc) && /onBlur=\{e=>leaveFields\(e, card\.id\)\}/.test(fc) && /帶入以前的圖/.test(fc));
ok('按過 Remove 的不自動帶回來', /noAutoRef\.current\.add\(card\.id\)/.test(fc));
ok('換圖視窗列出以前用過的', /以前用過的圖/.test(fc));
ok('只有老師的畫面交週次給它', /if \(isTeacher && cloudSeen && window\.wordImages\) window\.wordImages\.note\(grade, weeks\)/.test(app));

console.log(fail ? `\n❌ t-v756：${pass} 過 / ${fail} 失敗` : `\n✅ t-v756：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
