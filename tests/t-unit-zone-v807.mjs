/* v807 單元獨立區／這週進度／吉祥物變回原本（跑編譯後的真程式） */
import fs from 'fs';
const rd = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const src = rd('components-quiz-mode.jsx'), dist = rd('dist/components-quiz-mode.js'), fx = rd('components-fx.jsx'), shell = rd('components-shell.jsx'), app = rd('app.jsx');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) pass++; else { fail++; console.log('✗ ' + n); } };
const cut = (a, b) => { const i = dist.indexOf(a), j = dist.indexOf(b, i); if (i < 0 || j < 0) throw new Error('cut ' + a); return dist.slice(i, j); };
const F = new Function(cut('var QM_TYPE_ZH', 'function qmSyllables') + cut('function qmUnitName', 'function UnitHub') + cut('function qmSubGroups', 'function QmDoneNavBtns')
  + cut('var QM_TYPE_WORDS', 'function qmTermKey') + cut('function qmGroupByArticle', 'function QuizModeCategoryView') + '\nreturn { qmUnitName, qmWhatToDo, qmUnits, qmUnitHint };')();
ok('合併組名不重複課名', F.qmUnitName('from Minn of the Mississippi - part 1 + from Minn of the Mississippi - part 2') === 'from Minn of the Mississippi - part 1 + part 2');
ok('一般名字不動', F.qmUnitName('Feathers, Not Just For Flying') === 'Feathers, Not Just For Flying' && F.qmUnitName('A + B') === 'A + B');
const mk = (g, id, type, title, x) => ({ id: g + id, group: g, type, title, ...x });
const set = (g) => [mk(g, 'sp', 'spelling', g), mk(g, 'qz', 'quiz', g, { questions: [{ q: '沼澤', options: ['marsh', 'rapids'] }] }), mk(g, 'se', 'quiz', g + ' · 字義選擇', { questions: [{ q: 'What?', options: ['a'] }] }),
  mk(g, 'fc', 'flashcard', g, { cards: ['marsh', 'rapids', 'desire', 'floods', 'ambush', 'cawing'].map(term => ({ term })) })];
const us = F.qmUnits(set('P1').concat(set('P2')), 'W', { W_P1fc: { done: 1 } });
ok('同一週兩份單字＝兩個單元，互不混在一起', us.length === 2 && us[0].items.every(i => i.group === 'P1') && us[1].items.every(i => i.group === 'P2'));
ok('照學習順序：單字卡最前面；下一步＝第一個沒做的', us[0].items[0].type === 'flashcard' && us[0].done === 1 && us[0].next.type === 'quiz');
const full = [['wr', 'writing-practice', 'P · 造句練習'], ['st', 'cloze', 'P · 短文填空（1/2）'], ['st2', 'cloze', 'P · 短文填空（2/2）'], ['se', 'quiz', 'P · 字義選擇'], ['sp', 'spelling', 'P'], ['fb', 'fillblank', 'P'], ['qz', 'quiz', 'P'], ['dm', 'def-match', 'P'], ['fc', 'flashcard', 'P']].map(x => mk('P', x[0], x[1], x[2], x[1] === 'flashcard' ? { cards: [{ term: 'a' }] } : {}));
const at = (prog) => F.qmUnits(full, 'W', prog)[0];
ok('⭐ 路線：單字卡→配對→選擇題→填空→字義選擇→短文填空→聽寫→造句', at({}).steps.map(s => s.items[0].id).join() === 'Pfc,Pdm,Pqz,Pfb,Pse,Pst,Psp,Pwr' && at({}).total === 8);
ok('一開始只開第一關', at({}).openTo === 0 && at({}).next.id === 'Pfc');
ok('單字卡過了才開第二關', at({ W_Pfc: { done: 1 } }).openTo === 1);
ok('⭐ 沒到 80 分：放行到下一關，但那一關不算完成', (() => { const u = at({ W_Pfc: { done: 1 }, W_Pdm: { done: null, score: 5, total: 10 } }); return u.openTo === 2 && u.done === 1 && u.next.id === 'Pqz'; })());
ok('全部做過但有一關沒過 → 還不算完成，指回那一關', (() => { const g = {}; full.forEach(i => g['W_' + i.id] = { done: 1 }); g.W_Pdm = { done: null, score: 5, total: 10 }; const u = at(g); return u.next.id === 'Pdm' && u.done === 7; })());
ok('老師自己排過順序的照老師的', F.qmUnits([mk('Q', 'a', 'flashcard', 'Q', { order: 2 }), mk('Q', 'b', 'spelling', 'Q', { order: 1 })], 'W', {})[0].items[0].type === 'spelling');
ok('單元下面列出單字', F.qmUnitHint(us[0], 4) === '6 個單字：marsh、rapids、desire、floods…');
ok('選擇題寫得出在考什麼', F.qmWhatToDo(set('P')[1]) === '看中文意思，選出正確的英文單字' && /文章裡的意思/.test(F.qmWhatToDo(set('P')[2])));
const types = Object.keys(new Function(cut('var QM_TYPE_ZH', 'var QM_TYPE_ICO') + 'return QM_TYPE_ZH')());
ok('每一種題型都有一句說明：' + types.filter(t => !F.qmWhatToDo({ type: t })).join(), types.every(t => F.qmWhatToDo({ type: t })));
ok('獨立區沒有側欄；編輯模式、題庫、複習地圖照舊', /const zoneOn = !editMode && !reviewRun && !String\(weekId \|\| ''\)\.startsWith\('sl'\)/.test(src) && /\{!zoneOn && <div className="qm-sidebar">/.test(src));
ok('從進度卡進去是單元首頁', /setCatView\(\{ \.\.\.cat, unitOf: itemId \}\)/.test(app));
ok('吉祥物只畫原本的 Claudius', /const MX_PLAIN = true;/.test(fx) && /mxPetOf\(MX_PLAIN \? 'clay' : petId\)/.test(fx) && /MX_PLAIN \? <Art hat="none" cos="" acc=""\/>/.test(fx));
ok('裝扮室、表演、換夥伴、商店都藏起來', (fx.match(/\{!MX_PLAIN && /g) || []).length === 3 && /const cosmetics = !window\.MX_PLAIN &&/.test(shell));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
