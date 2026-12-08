import fs from 'node:fs';
let pass=0, fail=0; const ok=(c,m)=>{ if(c) pass++; else { fail++; console.log('❌ '+m); } };
const css=fs.readFileSync('styles-theme.css','utf8');
ok(/\.tt-cele-title \{[^}]*color: #15130e/.test(css), '慶祝視窗標題要固定深色');
ok(/\.tt-cele-sub \{[^}]*color: #5c554a/.test(css), '慶祝視窗副標要固定深色');
ok(/cele && ReactDOM\.createPortal/.test(fs.readFileSync('components-quiz-mode.jsx','utf8')), '慶祝視窗要放到 body');
console.log(`${fail?'❌':'✅'} t-v786：${pass} 過 / ${fail} 失敗`); process.exit(fail?1:0);
