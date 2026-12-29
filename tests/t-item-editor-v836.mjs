/* v836：編輯練習一打開就是題目；其他設定收起來；一題一列 */
import fs from 'fs';
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ed = R('components-editor.jsx'), qz = R('components-quiz.jsx'), fc = R('components-flashcard.jsx'), qm = R('components-quiz-mode.jsx');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const M = ed.slice(ed.indexOf('function EditorModal('), ed.indexOf('/* ───── PDF upload'));
const body = M.slice(M.indexOf('<div className="modal-body">')), set = body.slice(body.indexOf("className={'edx-set'"), body.indexOf('{form.type === "flashcard" ? ('));
ok('⭐ 改舊的練習時，題目前面只有「其他設定」一條', ['{isNew && fType}', '{isNew && fTitle}', '{isNew && fGroup}'].every(x => body.includes(x)) && /\{setOpen && \(/.test(set));
ok('⭐ 每一個設定都還找得到', ['fTitle', 'fGroup', 'fLink', 'fShuffle', 'fSpellZh', 'fZh', 'fSkill', 'fDur', 'fType'].every(x => new RegExp(`\\{(!isNew && )?${x}\\}`).test(set)));
ok('⭐ 每一個設定都還寫回原本的欄位', ['title', 'group', 'zh', 'skill', 'duration', 'type', 'shuffle', 'linkedFlashcardId', 'spellShowZh'].every(k => M.includes(`update("${k}"`)));
ok('換一份練習就收起來', /setSetOpen\(false\); \}, \[open, draft && draft\.id\]/.test(M));
ok('⭐ 沒標題存不了時，把標題那一欄打開給老師看', /!form\.title\?\.trim\(\)\) \{ if \(!form\._isNew\) setSetOpen\(true\)/.test(M));
ok('⭐ 所有 hook 都在提早 return 之前', !/use[SE]\(/.test(M.slice(M.indexOf('if (!open || !form) return null;'))));
const Q = qz.slice(qz.indexOf('function QuizEditor('));
ok('選擇題一題一列，點了才展開', /const \[openQ, setOpenQ\] = useQS\(-1\)/.test(Q) && /\{openQ === qi && <>/.test(Q));
/* 刪除／移動時「展開的那一題」要跟著走 */
const del = new Function('idx', 'o', 'return ' + Q.match(/setOpenQ\(o => (\(o === idx \? -1[^;]*)\);/)[1]);
const mv = new Function('idx', 'j', 'o', 'return ' + Q.match(/setOpenQ\(o => (\(o === idx \? j [^;]*)\);/)[1]);
ok('⭐ 刪掉前面的題目，展開的還是同一題', del(1, 3) === 2 && del(3, 3) === -1 && del(4, 3) === 3);
ok('⭐ 上下移動，展開的還是同一題', mv(2, 1, 2) === 1 && mv(2, 1, 1) === 2 && mv(2, 1, 5) === 5);
ok('沒有答案的題目會標出來', /⚠ 還沒有答案/.test(Q));
ok('新加的題目直接展開', /setOpenQ\(list\.length\)/.test(Q) && /setOpenQ\(id\);/.test(fc.slice(fc.indexOf('function FillBlankEditor('))));
ok('按鈕改名：這組再出題', /這組再出題<\/button>/.test(ed) && /✨ 這組再出題/.test(qm) && !/>再出一份<\/button>/.test(ed));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
