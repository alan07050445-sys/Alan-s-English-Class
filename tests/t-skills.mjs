/* t-skills — 觀念清單與作答紀錄（純 Node） */
import fs from 'fs';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const added = [];
let fail = false;
const firebase = { firestore: () => ({ collection: (a) => ({ doc: (uid) => ({ collection: (b) => ({ add: (rec) => {
  added.push({ path: `${a}/${uid}/${b}`, rec });
  return fail ? Promise.reject({ code: 'permission-denied' }) : Promise.resolve();
} }) }) }) }) };
const window = {};
new Function('window', 'firebase', R('skills.js'))(window, firebase);

const ids = [].concat(...Object.values(window.SKILLS)).map(s => s[0]);
ok(new Set(ids).size === ids.length, `觀念 id 不重複（共 ${ids.length} 個）`);
ok(window.skillsFor('ltvocab') === window.skillsFor('vocab') && window.skillsFor('mock').length === ids.length, '中師單字共用、考卷列全部');

const item = { title: 'Adverbs', type: 'quiz', skill: 'g_adverb' };
ok(window.recordAttempt('u1', item, { score: 3, total: 5 }) === null && !added.length, '沒登入不記');
window._currentUser = { uid: 'S1' };
await window.recordAttempt('u1', item, { score: 3, total: 5, wrongQuestions: [{ q: 'x'.repeat(500), nested: { a: 1 }, n: 2 }, 'plain'] });
const { path, rec } = added[0];
ok(path === 'progress/S1/attempts', '寫在自己的 attempts 底下');
ok(rec.skill === 'g_adverb' && rec.score === 3 && rec.total === 5 && rec.wrong.length === 2, '帶觀念、分數、錯題');
ok(rec.wrong[0].q.length === 200 && !('nested' in rec.wrong[0]) && rec.wrong[1].q === 'plain', '錯題有裁短');
const allowed = /hasOnly\(\['at', 'unitKey'[^\]]*\]\)/.exec(R('firestore.rules'))[0];
ok(Object.keys(rec).every(k => allowed.includes(`'${k}'`)), '欄位都在資料庫規則允許的清單裡');
fail = true;
await window.recordAttempt('u1', item, { score: null, total: 1 });
ok(true, '寫入被拒不會丟錯出來');
window.isAdminUser = () => true; added.length = 0;
window.recordAttempt('u1', item, { score: 1, total: 1 });
ok(!added.length, '老師試做不記');
ok(/recordAttempt/.test(R('components-quiz-mode.jsx')) && /recordAttempt/.test(R('components-quiz.jsx')), '兩條交卷路都有接');

// v794：G6 只寫詞性的單元
const sg = window.suggestSkill;
ok(sg('grammar', { title: 'Verbs · 找出來', type: 'circle-answer' }) === 'g_verb', 'Verbs → 動詞種類');
ok(sg('vocab', { title: 'Nouns · 先學一下', type: 'lesson' }) === 'g_noun_common_proper', '單字分類裡的 Nouns 教學 → 名詞');
ok(sg('grammar', { title: 'Plural Nouns · 填空', type: 'fillblank' }) === 'g_noun_plural', '複數名詞不被「名詞」蓋掉');
ok(sg('vocab', { title: 'Nouns 單字卡', type: 'flashcard' }) === 'v_meaning', '單字卡照題型，不看標題');

console.log(bad ? `\n❌ ${bad} 項失敗` : '\n全部通過');
process.exit(bad ? 1 : 0);
