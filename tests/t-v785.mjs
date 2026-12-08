import fs from 'node:fs';
let pass=0, fail=0; const ok=(c,m)=>{ if(c) pass++; else { fail++; console.log('❌ '+m); } };
const app=fs.readFileSync('app.jsx','utf8'), dist=fs.readFileSync('dist/app.js','utf8');
ok(app.includes('window.DailyLobby && !(classMode && isTeacher)'), '上課模式要收起今天的練習（只限老師）');
ok(/classMode && isTeacher/.test(dist), 'dist 要有編進去');
console.log(`${fail?'❌':'✅'} t-v785：${pass} 過 / ${fail} 失敗`); process.exit(fail?1:0);
