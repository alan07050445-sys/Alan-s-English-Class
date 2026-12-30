/* v840：期末單字總複習——題庫品質、選題、流程接線 */
import { createRequire } from 'module'; import fs from 'fs';
const ES = createRequire(import.meta.url)('../exam-sprint.js');
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const want = { g3it: 54, g3lt: 16, g4it: 48, g4lt: 27 };
for (const g of ['g3', 'g4']) for (const s of ['it', 'lt']) {
  const b = ES.bank(g, s), bad = [];
  b.forEach(q => { const t = q.s.replace(/[\[\]]/g, '');
    if (q.s.split('___').length !== 2 || !/\[[^\]]+\]/.test(q.s)) bad.push('格式 ' + q.s);
    if (new Set([q.ans, ...q.bad].map(x => x.toLowerCase())).size !== 4) bad.push('選項 ' + q.s);
    if (t.toLowerCase().includes(q.w.toLowerCase())) bad.push('洩漏 ' + q.s);
    const m = t.match(/\b(an?) ___/i); if (m) [q.ans, ...q.bad].forEach(o => { if (/^[aeiou]/i.test(o) !== (m[1].toLowerCase() === 'an')) bad.push('a/an ' + o + ' | ' + q.s); });
  });
  ok(`⭐ ${g}${s}：${want[g + s]} 個字、每字兩句，四個選項都不同、有線索、a/an 不洩漏`, ES.words(g, s).length === want[g + s] && b.length === want[g + s] * 2 && !bad.length); if (bad.length) console.log(bad);
  let mem = {}, seen = new Set(), good = true;
  for (let i = 0; i < 6; i++) { const p = ES.pick(g, s, mem); if (p.length !== 20 || new Set(p.map(q => q.id)).size !== 20 || p.some(q => q.opts.length !== 4 || !q.opts.includes(q.ans))) good = false; p.forEach(q => seen.add(q.w)); mem = ES.remember(mem, p, []); if (i === 2 && seen.size !== want[g + s]) good = false; }
  ok(`${g}${s}：每次 20 題不重複，三輪內每個字都出過`, good);
}
const f1 = ES.pick('g3', 'it', {}), f2 = ES.pick('g3', 'it', ES.remember({}, f1, f1.slice(0, 6).map(q => q.id)));
ok('⭐ 沒過再出 20 題：錯的 6 個字全部再考一次（換另一句），其他是沒出過的', f1.slice(0, 6).every(q => f2.some(x => x.w === q.w && x.id !== q.id)) && f2.filter(x => f1.some(q => q.w === x.w)).length === 6);
const p1 = ES.pick('g3', 'lt', {}), m1 = ES.remember({}, p1, [p1[0].id]);
ok('⭐ 錯過的字下一輪一定再出現；重練的 20 題先出沒看過的句子', ES.pick('g3', 'it', ES.remember({}, ES.pick('g3', 'it', {}), [])).length === 20 && !!m1.x[p1[0].w] && ES.pick('g3', 'lt', m1).some(q => q.w === p1[0].w));
const p2 = ES.pick('g3', 'it', {}), sent = new Set(p2.map(q => q.s.replace(/[\[\]]/g, '').replace('___', q.ans)));
ok('⭐ 單字卡的例句不是等一下要考的那一句', ES.words('g3', 'it', p2.map(q => q.id)).every(w => !sent.has(w.ex)));
const T = (x) => Date.parse(x + '+08:00');
ok('⭐ 12/30 到 1/6（三）整天；只有 G3、G4', ES.isOn('g3', T('2026-12-30T00:00:00')) && ES.isOn('g4', T('2027-01-06T23:59:00')) && !ES.isOn('g4', T('2027-01-07T00:00:00')) && !ES.isOn('g6', T('2027-01-01T00:00:00')));
const at = T('2027-01-02T12:00:00'), k = ES.keyOf('g4', 'it', at);
ok('⭐ 外師過了才輪中師；不同天過關也算，兩邊都過就完成', ES.nextSide({}, 'g4', at) === 'it' && ES.nextSide({ [k]: { done: 0 } }, 'g4', at) === 'it' && ES.nextSide({ [k]: { done: 20 } }, 'g4', at) === 'lt' && ES.nextSide({ [k]: { done: 20 }, [ES.keyOf('g4', 'lt', at + 864e5)]: { done: 20 } }, 'g4') === null);
const app = R('app.jsx'), qm = R('components-quiz-mode.jsx');
ok('⭐ 進入課程直接開始；老師不會被擋、不存紀錄', /user && !isTeacher && window\.ExamSprint\.nextSide\(qmProgress, g\)\) \{ handleSelectGrade\(g\); sprintAutoRef\.current = true; setSprint\(g\); \}/.test(app) && /if \(!isTeacher\) \{\n\s*const key = ES\.keyOf/.test(qm));
const w3 = p2.slice(0, 3).map(q => ({ ...q })), rd = ES.redo('g3', 'it', w3);
ok('⭐ v841 錯題再練：錯幾個字就幾題，換另一句', rd.length === 3 && rd.every(x => w3.some(q => q.w === x.w && q.id !== x.id) && x.opts.length === 4));
ok('⭐ v841 背單字是全部的字，不是只有要考的；錯的練到對才往下', /all\.filter\(w => !ks\.has/.test(qm) && /if \(w\.length\) startFix\(w\)/.test(qm));
{ const mk = R('components-mistakes.jsx'), a = mk.indexOf('function mkFromSaved'), f = new Function(mk.slice(a, mk.indexOf('\n}\n', a) + 2) + '; return mkFromSaved;')();
  const id = 'g4-2026F-W18_chal-feit-20261230', r = f({ q: 'Q', answer: 'b', itemId: id, itemTitle: id }, { itemTitle: '總複習', wrongQuestions: [{ q: 'Q', answer: 'b', choices: 'a / b / c / d' }] });
  ok('⭐ v841 錯題本：有名字、重練有原本四個選項', r.itemTitle === '總複習' && r.options.join() === 'a,b,c,d' && r.correct === 1 && f({ q: 'Q', itemId: 'x' }, undefined).q === 'Q'); }
ok('v841 考到一半離開可以接著考；老師預覽不留', /saveRun\(\{ qs, at: at \+ 1/.test(qm) && /const saveRun = \(x\) => \{ if \(isTeacher\) return/.test(qm));
ok('網頁和離線快取都有這個檔', /exam-sprint\.js\?v=/.test(R('index.html')) && /\/exam-sprint\.js/.test(R('sw.js')));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
