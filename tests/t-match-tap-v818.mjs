/* v818 配對一碰就算、老師編輯後練習畫面直接更新 */
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const fc = rd('components-flashcard.jsx'), qm = rd('components-quiz-mode.jsx');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) pass++; else { fail++; console.log('✗ ' + n); } };
ok('手指一碰就算，不等 click；縫隙也算最近的那張', /onPointerDown=\{down\}/.test(fc) && /best\.getAttribute\('data-tid'\)/.test(fc));
ok('click 只留給鍵盤（不會算兩次）', /if \(e\.detail === 0\) handleMatchTap\(tile\)/.test(fc));
ok('配錯後馬上按也收得到', /if \(g\.wrongTimer\) \{ clearTimeout/.test(fc) && !/if \(matchWrong\.length > 0\) return/.test(fc));
ok('同一張再按不會取消', /if \(g\.sel === tile\.id\) return;/.test(fc));
ok('編輯視窗打開時可以捲', /closest\('\.modal-backdrop'\)\) return/.test(fc));
ok('單字改了：做到一半的題目也換', /liveCardsRef/.test(fc) && /setMatchTiles\(l => l\.map/.test(fc) && /setTestChoices\(o =>/.test(fc));
ok('只有老師會即時換，學生做到一半不換', /if \(!isTeacherView \|\| !selectedItem\) return;\s*const now = \(items/.test(qm));
ok('編輯模式下單字卡照樣練、上方有編輯鈕只給老師', /=== 0 && !\(selectedItem\.type === 'flashcard'/.test(qm) && /onEdit=\{isTeacherView && onEditItem/.test(qm));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
