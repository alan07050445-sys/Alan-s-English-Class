/* v839：編輯頁看得到、改得到放在別週的練習；老師在教室裡直接換年級 */
import fs from 'fs';
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ed = R('components-editor.jsx'), app = R('app.jsx'), sh = R('components-shell.jsx');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const cut = (s, a, b) => { const i = s.indexOf(a); return s.slice(i, s.indexOf(b, i)); };
/* 真的跑 handleEditItem＋handleSaveItem：存在 W14 的題目，從 W18 打開來改 */
const src = cut(app, 'const handleEditItem = ', '  const handleSaveItem = ') + cut(app, 'const handleSaveItem = ', '\n  // v360: 依「完整的 id 順序」');
const run = (item, wid, edit) => {
  const weeks = { W14: { items: { ltvocab: [{ id: 'x', title: 'old' }, { id: 'y' }] } }, W18: { items: { vocab: [{ id: 'a', title: 'a' }] } } };
  const S = { editorWk: null, editorCat: null, saved: null }, N = () => {};
  const mk = () => new Function('weeks', 'week', 'weekId', 'editorWk', 'editorCat', 'editorAssign', 'weeksRef', 'summerMeta', 'window', 'S', 'N', `
    const setEditorWk = v => { S.editorWk = v; }, setEditorCat = v => { S.editorCat = v; }, setEditorAssign = N, setEditorGroups = N, setEditorDraft = N, setEditorOpen = N, setAssignAfterSave = N, showToast = N, _englishName = N,
      setWeeks = N, saveWeeksSafe = (w) => { S.saved = w; return true; };
    ${src}\n return { handleEditItem, handleSaveItem };`)(weeks, weeks.W18, 'W18', S.editorWk, S.editorCat, null, { current: weeks }, {}, {}, S, N);
  mk().handleEditItem(item, wid); mk().handleSaveItem(edit); return S;
};
let s = run({ id: 'x' }, 'W14', { id: 'x', title: 'new' });
ok('⭐ 放在別週的練習：存回它原本那一週，這一週沒有多一份', s.saved.W14.items.ltvocab.map(i => i.title || i.id).join() === 'new,y' && JSON.stringify(s.saved.W18.items) === '{"vocab":[{"id":"a","title":"a"}]}');
s = run({ id: 'a' }, undefined, { id: 'a', title: 'A2' });
ok('這一週的練習照舊', s.editorWk === null && s.saved.W18.items.vocab[0].title === 'A2' && s.saved.W14.items.ltvocab[0].title === 'old');
ok('⭐ 視窗裡的刪除、草稿也認得那一週；關掉就歸零', /onDelete=\{\(id\) => handleDeleteItems\(\[id\], editorWk \|\| weekId\)\}/.test(app) && /weekId=\{editorWk \|\| weekId\}/.test(app) && /if \(!editorOpen\) setEditorWk\(null\)/.test(app));
ok('編輯頁有類別按鈕、別週的練習可以直接按編輯', /className="ew-tabs"/.test(ed) && /onEditItem\(it, u\.w\)/.test(ed));
ok('⭐ 只有老師有年級選單，學生照舊', /onPickGrade=\{isTeacher && !boundGrade \? switchGradeHere : null\}/.test(app) && /if \(!isTeacher \|\| g === grade/.test(app) && /onPickGrade && onSwitchGrade/.test(sh));
ok('⭐ 換年級後雲端資料還沒到，不給編輯', /ewOn && cloudFor !== grade && !cloudWaitedOut \?/.test(app));
ok('⭐ 換年級停在同一週，用過就清掉', /wantWeekRef\.current = null;\n\s*setWeekIdx\(same >= 0 \? same : bestWeekIdx\(seen0, newWeeks\)\)/.test(app));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
