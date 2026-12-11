// v775（每日練習 版本 B）接線：老師預覽的入口與預覽的規矩
// （三個檔案只在老師包載入、學生包沒有任何變化，這兩點在瀏覽器裡實測過，這支不讀網站首頁的檔案）
import fs from 'fs';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = rd('app.jsx'), shell = rd('components-shell.jsx'), dash = rd('components-dashboard.jsx');
let pass = 0, fail = 0;
const ok = (m, c) => { if (c) { pass++; console.log('  ✅', m); } else { fail++; console.log('  ❌', m); } };
const body = dash.slice(dash.indexOf('function DailyPreviewModal'), dash.indexOf('Object.assign(window, { TeacherDashboard'));
ok('⭐ 入口在老師編輯模式的「更多」裡', /onDailyPreview && \(/.test(shell) && /今日練習預覽（測試中）/.test(shell));
ok('⭐⭐ 只有老師打得開（isTeacher 才渲染）；元件沒載入時按鈕根本不出現', /dailyPreviewOpen && window\.DailyPreviewModal && isTeacher/.test(app) && /onDailyPreview=\{window\.DailyPreviewModal \?/.test(app));
ok('⭐⭐ 預覽只存本機（預覽專用的假學生 id），完全不碰雲端寫入', /const uid = 'preview-'/.test(body) && !/saveProgressItem|saveCloud|firebase|firestore|_db\b/.test(body));
ok('預覽用的是核心、題目池、存取三個模組（不另外寫一份邏輯）', /DailyCore/.test(body) && /DailyPool/.test(body) && /DailyStore/.test(body) && /DS\.ensureSession/.test(body));
ok('預覽匯出到 window（老師包載入後才有）', /Object\.assign\(window, \{[^}]*\bDailyPreviewModal\b[^}]*\}/.test(dash));
console.log(fail ? `\n❌ t-v775：${pass} 過 / ${fail} 失敗` : `\n✅ t-v775：${pass} 過 / 0 失敗`);
process.exit(fail ? 1 : 0);
