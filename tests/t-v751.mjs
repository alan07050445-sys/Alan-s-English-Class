// v751 內容不可以悄悄不見：沒存進雲端的單元留底、出好還沒建立的題目留底、出文法不再整頁白掉
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = rd('app.jsx'), ed = rd('components-editor.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };

/* 把 app.jsx 裡記帳用的純函式拿出來實際跑 */
const a = app.indexOf('const OUTBOX_KEY'), b = app.indexOf('/* 提示條上的名字');
const mem = {};
const ls = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const F = new Function('localStorage', app.slice(a, b) + '\nreturn { obxLoad, obxStore, obxUnits, obxTrack, obxConfirm, saveFailAfterOk, saveFailAfterBad, obxClassify, oeLoad, oeStore, oeHash, oeId, oeUnits, oeTrack, oeState, oeClassify, oeApply };')(ls);
const wk = (ids, hw) => ({ w1: { items: { vocab: ids.map(id => ({ id, title: id })) }, homework: hw || {} } });

console.log('\n【留底：一個單元一筆，雲端回覆成功才劃掉】');
const base = wk(['old']);
const t1 = F.obxTrack([], 'g6', base, wk(['old', 'horse'], { horse: { dueDate: '2026-12-06' } }), 1);
ok('⭐ 新單元記下來（含週次、分類、作業期限）', t1.list.length === 1 && t1.list[0].item.id === 'horse'
  && t1.list[0].weekId === 'w1' && t1.list[0].cat === 'vocab' && t1.list[0].hw.dueDate === '2026-12-06');
ok('本來就在雲端的不記', !t1.list.some(e => e.item.id === 'old'));
ok('⭐ 別的年級存成功，不可以劃掉它', F.obxConfirm(t1.list, 'g3', wk(['x'])).length === 1);
ok('⭐ 同年級另一次存檔成功但沒帶到它，也不可以劃掉', F.obxConfirm(t1.list, 'g6', wk(['old', 'other'])).length === 1);
ok('真的寫進雲端才劃掉', F.obxConfirm(t1.list, 'g6', wk(['old', 'horse'])).length === 0);
/* 失敗後雲端回滾：下一次存檔的 prev / next 都沒有 horse */
const t2 = F.obxTrack(t1.list, 'g6', base, wk(['old', 'other']), 2);
ok('⭐ 失敗回滾後再建別的，之前那一筆還在', t2.list.map(e => e.item.id).sort().join() === 'horse,other');
ok('這次存檔只會確認它帶到的那一筆', t2.ids.join() === 'other');
/* 斷網中又存一次：horse 還在畫面上 */
const t3 = F.obxTrack(t1.list, 'g6', wk(['old', 'horse']), wk(['old', 'horse', 'b']), 3);
ok('還沒確認的跟著下一次存檔一起確認', t3.ids.sort().join() === 'b,horse');
ok('⭐ 老師自己刪掉的就劃掉（不要一直叫他補回）',
  F.obxTrack(t1.list, 'g6', wk(['old', 'horse']), wk(['old']), 4).list.length === 0);
ok('localStorage 讀寫', F.obxStore(t1.list) && F.obxLoad().length === 1 && F.obxStore([]) && !('alan-outbox.v1' in mem));

console.log('\n【失敗提示什麼時候收掉】');
const fw = wk(['old', 'horse']);
const f = { grade: 'g6', weeks: fw, ids: ['horse'], msg: 'x', stale: false };
ok('⭐ 別的年級成功：原封不動', F.saveFailAfterOk(f, 'g3', wk(['z'])) === f);
const f2 = F.saveFailAfterOk(f, 'g6', wk(['old', 'other']));
ok('⭐ 同年級別的存檔成功：還掛著，而且不能整份重送', f2 && f2.stale === true && f2.ids.join() === 'horse');
ok('那個單元進雲端了才收掉', F.saveFailAfterOk(f2, 'g6', wk(['old', 'other', 'horse'])) === null);
ok('同一份重送成功就收掉', F.saveFailAfterOk(f, 'g6', fw) === null);
ok('沒有新單元的改動失敗，之後別的成功了也還要講', F.saveFailAfterOk({ ...f, ids: [] }, 'g6', wk(['old'])).stale === true);

console.log('\n【v752：連續失敗、整週沒存到、舊截止日】');
/* A 失敗（畫面退回）→ 再建 B 也失敗：B 那一份裡沒有 A */
const bad1 = F.saveFailAfterBad(null, 'g6', wk(['old', 'A']), 'x', ['A'], 1);
ok('第一次失敗可以整份重送', bad1.stale === false);
const bad2 = F.saveFailAfterBad({ ...bad1, stale: true }, 'g6', wk(['old', 'B']), 'x', ['B'], 2);
ok('⭐ 後面那次沒帶到前面的單元：不給整份重送，兩個都列著', bad2.stale === true && bad2.ids.sort().join() === 'A,B');
ok('兩次都還沒回覆就一起失敗（後面那份有帶到前面的）：可以重送',
  F.saveFailAfterBad(bad1, 'g6', wk(['old', 'A', 'B']), 'x', ['A', 'B'], 2).stale === false);
ok('⭐ 前一次是沒有新單元的改動，之後才送的又失敗：也不給整份重送',
  F.saveFailAfterBad({ grade: 'g6', ids: [], stale: true }, 'g6', wk(['old']), 'x', [], 3).stale === true);
ok('別的年級的舊失敗不混進來', F.saveFailAfterBad({ ...bad1, grade: 'g4', stale: true }, 'g6', wk(['B']), 'x', ['B'], 4).ids.join() === 'B');
const u = F.obxUnits({ w9: { id: 'w9', label: 'Week 9', items: { vocab: [{ id: 'z' }] }, homework: {} } }).get('z');
ok('⭐ 留底帶著週次資料（整週沒存到才補得回來）', u.week && u.week.label === 'Week 9' && !u.week.items && !u.week.homework);
ok('補回時週次不在就建回去、順序也存', /w\[wid\] = \{ \.\.\.week, id: wid, items: \{\}, homework: \{\} \}/.test(app) && /window\.saveWeekOrder\(order\);/.test(app));
ok('⭐ 接回舊內容不照抄過期的截止日', (ed.match(/gkDue\(d\.due, setDue\)/g) || []).length === 4 && !/setDue\(d\.due\)/.test(ed));

ok('⭐ 視窗開著時提示不蓋住取消／建立', /body:has\(\.modal-backdrop\) \.save-fail-bar \{ z-index: 90; \}/.test(rd('styles-tune.css')));

console.log('\n【v805：看內容，不是只看編號】');
{
  const A = 1797131265409, B = 1797131369692;   // 第一次（沒存成功）、重做的那次
  const set = (t, title, terms, q) => [
    { id: `qs${t}fc`, type: 'flashcard', title, cards: terms.map(x => ({ term: x })) },
    { id: `qs${t}qz0`, type: 'quiz', title: title + '（1/2）', linkedFlashcardId: `qs${t}fc`, questions: [{ id: 'q' + t, q }] },
    { id: `qs${t}wr0`, type: 'writing-practice', title: title + '（1/4）', linkedFlashcardId: `qs${t}fc`, targets: terms },
  ];
  const ent = (items, w = 'w1', cat = 'vocab') => items.map(item => ({ grade: 'g4', t: A, weekId: w, cat, item }));
  const cloud = (items) => ({ w1: { items: { vocab: items } }, w2: { items: {} } });
  const n = (r) => [r.same.length, r.remade.length, r.lost.length].join();
  const old = set(A, 'Minn', ['marsh', 'rapids'], 'old question');
  const redo = set(B, 'Minn', ['rapids', 'marsh'], 'new question');
  ok('⭐ 存失敗後用一樣的單字重做：不算遺失', n(F.obxClassify(ent(set(A, 'Minn', ['marsh', 'rapids'], 'old question')), cloud(redo))) === '0,3,0');
  ok('單字卡後來改過名字也認得', n(F.obxClassify(ent(old), cloud([{ ...redo[0], title: 'Minn 全部' }, ...redo.slice(1)]))) === '0,3,0');
  ok('內容一模一樣（只有編號不同）→ 直接劃掉', n(F.obxClassify(ent(old), cloud(set(B, 'Minn', ['marsh', 'rapids'], 'old question')))) === '3,0,0');
  ok('⭐ 雲端什麼都沒有 → 全部警告', n(F.obxClassify(ent(old), cloud([]))) === '0,0,3');
  ok('⭐ 標題一樣但單字不同 → 整組都要警告', n(F.obxClassify(ent(old), cloud(set(B, 'Minn', ['desire', 'floods'], 'new question')))) === '0,0,3');
  ok('⭐ 重做時少了一個題型 → 少的那個要警告', F.obxClassify(ent(old), cloud(redo.slice(0, 1).concat(redo[2]))).lost.map(e => e.item.type).join() === 'quiz');
  ok('⭐ 本來就有的舊單元不算重做', n(F.obxClassify(ent(redo), cloud(old))) === '0,0,3');
  ok('⭐ 做在別週不算', n(F.obxClassify(ent(old, 'w2'), cloud(redo))) === '0,0,3');
  ok('⭐ 沒連單字卡、只有標題一樣（造句練習）→ 警告', n(F.obxClassify(
    ent([{ id: `v${A}abc`, type: 'writing-practice', title: '造句練習', targets: ['a'] }]),
    cloud([{ id: `v${B}xyz`, type: 'writing-practice', title: '造句練習', targets: ['b'] }]))) === '0,0,1');
  ok('那一週整個不見也不會壞掉', n(F.obxClassify(ent(old, 'w9'), cloud(redo))) === '0,0,3');
  const sf = { grade: 'g4', weeks: {}, ids: old.map(x => x.id), msg: 'x', stale: true };
  ok('重做成功後失敗提示收掉；沒重做的還掛著', F.saveFailAfterOk(sf, 'g4', cloud(redo), new Set(sf.ids)) === null
    && F.saveFailAfterOk(sf, 'g4', cloud([]), new Set(sf.ids.slice(1))).ids.length === 1);
}

console.log('\n【v806：舊單元的修改也要補得回來】');
{
  const J = x => JSON.parse(JSON.stringify(x));
  const W = (q, hw, extra) => ({ w1: { items: { vocab: [{ id: 'u', title: 'U', q }] }, homework: hw ? { u: hw } : {} }, w2: { items: { vocab: [{ id: 'u', title: 'U', q: 'other week' }].concat(extra || []) }, homework: {} } });
  const kinds = (l, w) => { const r = F.oeClassify(l, w); return [r.done.length, r.lost.length, r.clash.length].join(); };
  const o = W('old'), e1 = W('new');
  const l1 = F.oeTrack([], 'g4', o, e1, 1);
  ok('⭐ 改了舊單元就記一筆；另一週同編號的不會混在一起', l1.length === 1 && l1[0].weekId === 'w1' && l1[0].item.q === 'new');
  ok('沒改不記（欄位順序不同也不算改）', F.oeTrack([], 'g4', o, J(o), 1).length === 0
    && F.oeHash({ a: 1, b: 2, c: undefined }) === F.oeHash({ b: 2, a: 1 }));
  ok('⭐ 雲端還是舊的 → 沒存到', kinds(l1, o) === '0,1,0');
  ok('雲端已經是新的 → 存好了', kinds(l1, e1) === '1,0,0');
  ok('⭐ 雲端後來又改成別的 → 不直接蓋，要問', kinds(l1, W('third')) === '0,0,1');
  const l2 = F.oeTrack(l1, 'g4', o, W('old', null, [{ id: 'n', title: 'N' }]), 2);
  ok('⭐ 失敗退回舊版後，別的存檔成功，不會把修改當成存好', l2.length === 1 && l2[0].item.q === 'new' && kinds(l2, W('old')) === '0,1,0');
  const l3 = F.oeTrack(l1, 'g4', e1, W('newer'), 2);
  ok('還沒確認又接著改 → 同一筆，用最新的', l3.length === 1 && l3[0].item.q === 'newer' && kinds(l3, o) === '0,1,0');
  ok('⭐ 前一次存到、後一次沒存到 → 算沒存到，不是後來又改過', kinds(l3, e1) === '0,1,0');
  ok('同樣的修改重做一次不會變兩筆', F.oeTrack(l1, 'g4', o, e1, 3).length === 1);
  ok('老師刪掉單元就劃掉；別的年級不動', F.oeTrack(l1, 'g4', e1, { w1: { items: { vocab: [] } }, w2: o.w2 }, 3).length === 0
    && F.oeTrack(l1, 'g3', e1, { w1: { items: { vocab: [] } }, w2: o.w2 }, 3).length === 1);
  const a1 = J(o); F.oeApply(a1, l1[0]);
  ok('⭐ 補回：換成改過的內容，不會多一個，另一週不動', a1.w1.items.vocab.length === 1 && a1.w1.items.vocab[0].q === 'new' && a1.w2.items.vocab[0].q === 'other week');
  const due = { dueDate: '2026-12-20' }, h1 = F.oeTrack([], 'g4', o, W('old', due), 1);
  ok('只改作業期限也記', h1.length === 1 && kinds(h1, o) === '0,1,0');
  const a2 = W('content changed later'); F.oeApply(a2, h1[0]);
  ok('⭐ 只補有改的那一半：補期限不會蓋掉後來改的題目', kinds(h1, W('content changed later')) === '0,1,0' && a2.w1.items.vocab[0].q === 'content changed later' && a2.w1.homework.u.dueDate === '2026-12-20');
  const a3 = W('old', due); F.oeApply(a3, F.oeTrack([], 'g4', W('old', due), o, 1)[0]);
  ok('取消作業沒存到，補回＝取消', !a3.w1.homework.u);
  ok('單元在雲端被刪掉 → 要問；補回會放回去；整週不在就不補', kinds(l1, { w1: { items: {} } }) === '0,0,1'
    && (() => { const x = { w1: { items: {} } }; return F.oeApply(x, l1[0]) && x.w1.items.vocab[0].q === 'new'; })() && F.oeApply({}, l1[0]) === false);
  ok('還沒進雲端的新單元不重複記', F.oeTrack([], 'g4', o, e1, 1, new Set(['u'])).length === 0);
  ok('localStorage 讀寫', F.oeStore(l1) && F.oeLoad().length === 1 && F.oeStore([]) && F.oeLoad().length === 0);
  const id = F.oeId(l1[0]);
  const b1 = F.saveFailAfterBad(null, 'g4', e1, 'x', [], 1, [id]);
  ok('第一次失敗可以整份重送', b1.stale === false && b1.edits.length === 1);
  ok('⭐ 又失敗一次、那份沒帶到前面的修改 → 不給整份重送', F.saveFailAfterBad(b1, 'g4', W('old'), 'x', [], 2, []).stale === true);
  ok('⭐ 別的存檔成功，修改還沒進去 → 提示繼續掛著；進去了才收', F.saveFailAfterOk(b1, 'g4', W('old'), null, new Set([id])).edits.length === 1
    && F.saveFailAfterOk(b1, 'g4', W('new'), null, new Set()) === null);
}

console.log('\n【app.jsx 接線】');
ok('⭐ 不再有「任何成功就刪掉整份備份」', !/const ok = \(\) => \{[\s\S]{0,200}removeItem\('alan-unsaved-weeks'\)/.test(app));
ok('⭐ 失敗的那一份是別的年級時，不給「再存一次」（會寫進現在這個年級）', /\{here && !saveFail\.stale && <button/.test(app));
ok('舊版整份備份會搬進新的留底', /localStorage\.getItem\('alan-unsaved-weeks'\)[\s\S]{0,700}removeItem\('alan-unsaved-weeks'\)/.test(app));
ok('開機找回要等「這個年級」的雲端資料', /cloudFor !== grade\) return;/.test(app) && /setCloudFor\(grade\)/.test(app));
ok('⭐ 雲端回覆前不說「已存」，6 秒沒回應就掛著', /✓ 已存進雲端/.test(app) && /還沒存進雲端/.test(app) && /setTimeout\(off, 6000\)/.test(app));
ok('建立的訊息不再寫「已建立」', !/showToast\([^)]*已建立/.test(app));
ok('離開網頁前也看出題視窗', /window\.genUnsaved && window\.genUnsaved\(\)/.test(app));

console.log('\n【出題視窗】');
const body = (fn) => { const i = ed.indexOf('\nfunction ' + fn + '('); return ed.slice(i, ed.indexOf('\n}\n', i)); };
const kinds = { GrammarGenModal: 'grgen', QuickSetModal: 'quickset', WordStudyModal: 'wordstudy', ExamScanModal: 'examscan',
  ExamDraftModal: 'examdraft', GrammarNotesModal: 'grnotes', ReadingGenModal: 'reading', AskPanel: 'ask', ReviewGroupModal: 'review' };
Object.keys(kinds).forEach(fn => ok(`${fn} 有留底`, body(fn).includes(`useGenKeep('${kinds[fn]}'`)));
Object.keys(kinds).filter(fn => fn !== 'AskPanel').forEach(fn =>
  ok(`⭐ ${fn} 的 ✕／取消都先問`, !/onClick=\{onClose\}/.test(body(fn)) && /keep\.close\(onClose\)/.test(body(fn))));
['GrammarGenModal', 'QuickSetModal', 'WordStudyModal', 'ExamScanModal', 'ExamDraftModal', 'GrammarNotesModal', 'ReadingGenModal']
  .forEach(fn => ok(`${fn} 建立成功才丟掉留底`, /!== false\)[\s\S]{0,40}keep\.done\(\)/.test(body(fn))));

console.log('\n【hook 一定要在提早 return 之前】');
/* GrammarNotesModal 在 if (!res) return 之後又呼叫 useS → 題目一出好整頁白掉（React #310） */
const bad = [];
['app.jsx', ...fs.readdirSync(new URL('..', import.meta.url)).filter(x => /^components-.*\.jsx$/.test(x))].forEach(file => {
  let fn = null, early = false, inIf = false;
  rd(file).split('\n').forEach((s, i) => {
    const m = s.match(/^(?:export )?(?:async )?function ([A-Z]\w*|use[A-Z]\w*)\s*\(/);
    if (m) { fn = m[1]; early = false; inIf = false; return; }
    if (/^}/.test(s)) { fn = null; return; }
    if (!fn) return;
    if (/^  if \(.*\)\s*return\b/.test(s)) early = true;
    else if (/^  if \(.*\)\s*\{\s*(\/\/.*)?$/.test(s)) inIf = true;
    else if (inIf && /^    return\b/.test(s)) early = true;
    else if (/^  }/.test(s)) inIf = false;
    if (early && /^  \S.*\b(React\.)?use[A-Z_]\w*\s*\(/.test(s)) bad.push(`${file}:${i + 1} ${fn}`);
  });
});
if (bad.length) console.log('    ' + bad.join('\n    '));
ok('⭐ 沒有元件在提早 return 之後才呼叫 hook', bad.length === 0);

console.log(fail ? `\n❌ t-v751：${pass} 過 / ${fail} 失敗` : `\n✅ t-v751：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
