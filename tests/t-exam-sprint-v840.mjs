/* v840：期末單字總複習——題庫品質、選題、流程接線 */
import { createRequire } from 'module'; import fs from 'fs';
const ES = createRequire(import.meta.url)('../exam-sprint.js');
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const want = { g3it: 54, g3lt: 16, g4it: 48, g4lt: 16, g6it: 30, g6lt: 20 };
for (const g of ['g3', 'g4', 'g6']) for (const s of ['it', 'lt']) {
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
/* 逐字對過 Alan 網站上的單字卡（12/30）。要改範圍，先看他的單字卡，不要自己加 */
const LIST = {
  g3it: 'nature,arrange,patterns,order,sequence,repeat,garden,objects,numbers,colors,rainbow,seasons,symmetry,butterfly,snowflake,beautiful,world,predators,protection,survival,immune to,danger,species,guide,warn,parasites,blind,burrow,colony,approaches,detect,emerges,allies,island,depended on,well-being,wolves,raft,drifted,mainland,shore,population,available,hungry,hunt,share,bark,returned,balance,shortage,compete,weakened,recover,ecosystem',
  g3lt: 'habitat,threaten,livestock,solitary,control,multiply,important,belong,eliminate,decision,rancher,admit,prey,reduce,reintroduce,suffer',
  g4it: 'mimicry,predators,species,features,models,Batesian,environment,defenses,arranged,poisonous,markings,Müllerian,toxin,self-mimicry,eyespots,habitat,rapids,boulder,marsh,crawfish,swirled,shimmering,cawing,flocking,desire,burrowed,hibernation,floods,ambush,upholstered,shallow,deserted,tender,bubbles,clustery,swirl,spout,drought,foam,froth,excreted,vessels,nutrients,steeped,cicadas,perfume,ultraviolet,toxic',
  g4lt: 'unique,monotreme,adaptation,sensor,creature,mammal,rare,burrow,specimen,collection,forage,notable,hatch,similar,survival,sense',
  g6it: 'vanished,miserable,irritable,threateningly,impetuous,dominate,ravine,foliage,retreated,community,therapeutic,strength,beneficial,motivation,hesitant,paralyzed,dressage,equestrian,independence,stability,stray,trespass,disappear,mongrel,frost,engrossed,intercede,waifs,vexation,clamor',
  g6lt: 'companion,anxiety,illustrate,hurdle,handler,exclude,objective,benefit,elaborate,volunteer,mill,skitter,quivering,bluff,corral,mustang,stallion,ravine,whinny,triumphantly' };
ok('⭐ v848 G6：vanished／disappear 同義，不會出現在同一題', !ES.bank('g6', 'it').some(q => /vanish/.test([q.ans, ...q.bad]) && /disappear/.test([q.ans, ...q.bad])));
ok('⭐ v845 六份字單跟老師的單字卡一字不差', Object.entries(LIST).every(([k, v]) => ES.words(k.slice(0, 2), k.slice(2)).map(w => w.w).join() === v));
ok('⭐ v845 G4 中師：「額外單字」不考也不當選項', !ES.bank('g4', 'lt').some(q => [q.w, ...q.bad].some(x => /^(fabulously|poke|prob|rotten|detect|electrical signal|locate|classify|exclusively|flexible|hibernation|keratin)$/i.test(x))));
const f1 = ES.pick('g3', 'it', {}), f2 = ES.pick('g3', 'it', ES.remember({}, f1, f1.slice(0, 6).map(q => q.id)));
ok('⭐ 沒過再出 20 題：錯的 6 個字全部再考一次（換另一句），其他是沒出過的', f1.slice(0, 6).every(q => f2.some(x => x.w === q.w && x.id !== q.id)) && f2.filter(x => f1.some(q => q.w === x.w)).length === 6);
const p1 = ES.pick('g3', 'lt', {}), m1 = ES.remember({}, p1, [p1[0].id]);
ok('⭐ 錯過的字下一輪一定再出現；重練的 20 題先出沒看過的句子', ES.pick('g3', 'it', ES.remember({}, ES.pick('g3', 'it', {}), [])).length === 20 && !!m1.x[p1[0].w] && ES.pick('g3', 'lt', m1).some(q => q.w === p1[0].w));
const p2 = ES.pick('g3', 'it', {}), sent = new Set(p2.map(q => q.s.replace(/[\[\]]/g, '').replace('___', q.ans)));
ok('⭐ 單字卡的例句不是等一下要考的那一句', ES.words('g3', 'it', p2.map(q => q.id)).every(w => !sent.has(w.ex)));
const T = (x) => Date.parse(x + '+08:00');
ok('⭐ 12/30 到 1/6（三）整天；只有 G3、G4、G6', ES.isOn('g3', T('2026-12-30T00:00:00')) && ES.isOn('g4', T('2027-01-06T23:59:00')) && !ES.isOn('g4', T('2027-01-07T00:00:00')) && ES.isOn('g6', T('2027-01-01T00:00:00')) && !ES.isOn('g5', T('2027-01-01T00:00:00')));
const at = T('2027-01-02T12:00:00'), k = ES.keyOf('g4', 'it', at);
ok('⭐ 外師、中師分開算；哪一天過關都算；沒到 80 分不算', !ES.passed({}, 'g4', 'it') && !ES.passed({ [k]: { done: 0 } }, 'g4', 'it') && ES.passed({ [k]: { done: 20 } }, 'g4', 'it') && !ES.passed({ [k]: { done: 20 } }, 'g4', 'lt'));
const app = R('app.jsx'), qm = R('components-quiz-mode.jsx');
ok('⭐ v846 不自動跳出來：選練習那頁自己點；老師不存紀錄', !/sprint|ExamReviewCard/i.test(app.replace(/window\.ExamSprint( &&|\.weekOpen)/g, '')) && /<window\.GuideFlow grade=\{grade\} isTeacher/.test(app) && /if \(!isTeacher\) \{\n\s*const key = ES\.keyOf/.test(qm));
const w3 = p2.slice(0, 3).map(q => ({ ...q })), rd = ES.redo('g3', 'it', w3);
ok('⭐ v841 錯題再練：錯幾個字就幾題，換另一句', rd.length === 3 && rd.every(x => w3.some(q => q.w === x.w && q.id !== x.id) && x.opts.length === 4));
ok('⭐ v841 背單字是全部的字，不是只有要考的；錯的練到對才往下', /setCards\(all\.slice\(\)/.test(qm) && /<window\.FlashcardPlayer item=\{deck\} onCardView=\{seeCard\}/.test(qm) && /<ExamSprintPlayer weeks=\{weeks\}/.test(qm) && /if \(w\.length\) startFix\(w\)/.test(qm));
{ const mk = R('components-mistakes.jsx'), a = mk.indexOf('function mkFromSaved'), f = new Function(mk.slice(a, mk.indexOf('\n}\n', a) + 2) + '; return mkFromSaved;')();
  const id = 'g4-2026F-W18_chal-feit-20261230', r = f({ q: 'Q', answer: 'b', itemId: id, itemTitle: id }, { itemTitle: '總複習', wrongQuestions: [{ q: 'Q', answer: 'b', choices: 'a / b / c / d' }] });
  ok('⭐ v841 錯題本：有名字、重練有原本四個選項', r.itemTitle === '總複習' && r.options.join() === 'a,b,c,d' && r.correct === 1 && f({ q: 'Q', itemId: 'x' }, undefined).q === 'Q'); }
ok('v841 考到一半離開可以接著考；老師預覽不留', /saveRun\(\{ qs, cz, ca: 0, at: at \+ 1/.test(qm) && /const saveRun = \(x\) => \{ if \(isTeacher\) return/.test(qm));
ok('⭐ 外師／中師可以直接換；學生考試中不行', /onClick=\{\(\) => begin\(s\.id\)\} disabled=\{busy\}/.test(qm) && /busy = \(phase === 'quiz' \|\| phase === 'cloze'\) && !isTeacher/.test(qm));
ok('⭐ v846 考前的信：G3、G4、G6 的 W18／W19 才有，考完自動不見', ['2026F-W18', 'g4-2026F-W18', 'g6-2026F-W18'].every(w => /下個禮拜就要考期末考/.test((ES.letter(w, T('2026-12-31T12:00:00')) || [])[0])) && /這個禮拜/.test(ES.letter('g4-2026F-W19', T('2027-01-05T12:00:00'))[0]) && !ES.letter('g4-2026F-W18', T('2027-01-07T00:00:00')) && !ES.letter('g4-2026F-W17', at) && !ES.letter('2026-W18', at) && !ES.letter('g5-2026F-W18', at));
ok('⭐ v846 點進去直接背單字／看重點，中間沒有多一頁；中師做完接文法', /if \(phase === 'start' && !paused\) goCards\(\)/.test(qm) && /if \(phase === 'start' && !paused\) setPhase\('notes'\)/.test(qm) && /接著做文法總複習/.test(qm));
{ const bad = []; for (const g of ['g3', 'g4', 'g6']) for (const s of ['it', 'lt']) { const L = ES.words(g, s).map(w => w.w), cs = ES.clozes(g, s); if (cs.length < 2) bad.push(g + s + ' 不到兩篇');
    cs.forEach(c => { const b = c.ans.concat(c.extra), body = c.s.replace(/\{[^}]+\}/g, '___').toLowerCase();
      if (c.ans.length !== 6 || c.extra.length !== 4 || new Set(b).size !== 10) bad.push(c.t + ' 字數'); b.forEach(w => { if (!L.includes(w)) bad.push(c.t + ' 不在字單：' + w); if (new RegExp('\\b' + w + '\\b', 'i').test(body)) bad.push(c.t + ' 文章裡洩漏：' + w); });
      (body.match(/\b(an?) ___/g) || []).forEach((m, i) => { if (/^an /.test(m)) bad.push(c.t + ' an 洩漏'); });
      if ((c.s.match(/\[/g) || []).length < 6 || /\[[^\]]*\{/.test(c.s)) bad.push(c.t + ' 線索'); }); }
  if (bad.length) console.log(bad);
  ok('⭐ v847 文章填空：每篇 10 個字填 6 個、4 個用不到，都在字單裡，答案沒有洩漏在文章裡，每格有線索', !bad.length);
  const a = ES.pickCloze('g3', 'it', {}), m = ES.remember({}, [], [], a, ['raft']), b = ES.pickCloze('g3', 'it', m);
  ok('v847 一次兩篇、下次換沒做過的；填錯的字下次先考', a.length === 2 && a[0].bank.length === 10 && !b.some(x => a.some(y => y.id === x.id)) && m.x.raft === 1); }
ok('⭐ v856 開放給學生（Alan 2027-01-02）', ES.OPEN === true && /ES && \(isTeacher \|\| ES\.OPEN\) && ES\.letter\(weekId\)/.test(qm) && (qm.match(/<ExamSprintPlayer /g) || []).length === 1 && (qm.match(/<ExamGrammarPlayer /g) || []).length === 2 && /exS = !!exLines && /.test(qm));
ok('v847 期末複習那兩週，上面不寫學校進度和 Formative', /const top = exLines \? \[\] : wgTop\(/.test(qm));
ok('v850 期末複習頁不放「期末考總複習地圖」和「接下來想做什麼」；右上角沒有錯題按鈕', /\{!exLines && review\}\{!exLines && planEl\}/.test(qm) && !/mistakes-btn/.test(R('components-shell.jsx')));
ok('網頁和離線快取都有這個檔', /exam-sprint\.js\?v=/.test(R('index.html')) && /\/exam-sprint\.js/.test(R('sw.js')));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
