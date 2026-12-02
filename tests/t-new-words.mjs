// 新單字保證：看過單字卡的新字，當天題目至少 3 個；不增加總題數；不動錯題／到期；未考到的留明天
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const D = require('../daily-core.js');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const SK = Array.from({ length: 30 }, (_, i) => 'vocab_w' + i);
const pool = []; SK.forEach(id => [1, 2, 3].forEach(lv => pool.push({ questionId: id + '#' + lv, skillId: id, domain: 'vocab', difficultyLevel: lv })));
const week = SK.slice(0, 8).map(id => ({ skillId: id, domain: 'vocab' }));
const newIds = ['vocab_w20', 'vocab_w21', 'vocab_w22', 'vocab_w23', 'vocab_w24'];
const flash = [{ flashcardId: 'f1', title: 't', terms: newIds.map(id => ({ term: id, skillId: id })) }];
const mk = (extra) => D.buildDailySession({ weekId: 'W1', seedKey: 'u', assignments: [], skillProgress: {}, mistakes: [], questionPool: pool, currentWeek: week, today: '2026-12-03', count: 9, flashcardsToLearn: flash, ...extra });
const cnt = (s, ids) => s.items.filter(i => ids.includes(i.skillId)).length;
const s = mk();
ok('⭐ 看過的新字至少 3 個出現在當天題目', cnt(s, newIds) >= 3);
ok('不是全部 5 個都塞進去', cnt(s, newIds) <= 4);
ok('⭐ 總題數不變（9）、沒有重複題', s.items.length === 9 && new Set(s.questionIds).size === 9);
// 有錯題／到期時不被換掉
const now = Date.parse('2026-12-03T10:00:00');
const prog = {}; ['vocab_w0', 'vocab_w1', 'vocab_w2'].forEach(id => { prog[id] = { skillId: id, domain: 'vocab', currentLevel: 1, needsSupport: true, nextReviewAt: now - 86400000, lastAnsweredAt: now - 3 * 86400000, totalAttempts: 3, totalCorrect: 1, recentResults: [{ result: 'wrong', at: now - 3 * 86400000 }] }; });
const s2 = mk({ skillProgress: prog });
const keep = D.buildDailySession({ weekId: 'W1', seedKey: 'u', assignments: [], skillProgress: prog, mistakes: [], questionPool: pool, currentWeek: week, today: '2026-12-03', count: 9, flashcardsToLearn: [] });
const protectedBefore = keep.items.filter(i => i.reason === 'mistake' || i.reason === 'due').map(i => i.questionId);
ok('⭐ 錯題／到期複習不會被新字換掉', protectedBefore.every(q => s2.questionIds.includes(q)) && cnt(s2, newIds) >= 3 && s2.items.length === 9);
// 前幾天看過、還沒考的字（pendingNew）
const s3 = mk({ flashcardsToLearn: [], pendingNew: newIds });
ok('⭐ 前幾天看過還沒考的字，隔天自動排進來（≥3）', cnt(s3, newIds) >= 3);
// 沒有新字＝完全照舊
const base = mk({ flashcardsToLearn: [] });
ok('沒有新字時結果與沒有此功能完全一樣', JSON.stringify(base.questionIds) === JSON.stringify(D.buildDailySession({ weekId: 'W1', seedKey: 'u', assignments: [], skillProgress: {}, mistakes: [], questionPool: pool, currentWeek: week, today: '2026-12-03', count: 9 }).questionIds));
// 題庫沒有這些字的題 → 不硬塞
const s4 = mk({ questionPool: pool.filter(q => !newIds.includes(q.skillId)) });
ok('題庫沒有題目的新字不硬塞、不當機', s4.items.length === 9 && cnt(s4, newIds) === 0);
// 只有 2 個新字有題 → 保證 2 個
const s5 = mk({ questionPool: pool.filter(q => !newIds.slice(2).includes(q.skillId)) });
ok('可用的新字不到 3 個時，有幾個放幾個', cnt(s5, newIds) === 2);
// 同一天重複建立結果一樣（種子固定）
ok('同樣輸入結果一樣', JSON.stringify(mk().questionIds) === JSON.stringify(mk().questionIds));
console.log(fail ? `\n❌ t-new-words：${pass} 過 / ${fail} 失敗` : `\n✅ t-new-words：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
