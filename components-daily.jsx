/* ══════════════════════════════════════════════════════════════════════════
   v776 每日自動複習 版本 C：大廳「開始今天的練習」＋今日 Session 作答畫面
   ──────────────────────────────────────────────────────────────────────────
   • 只有「老師」或「開了每日練習旗標的帳號」才會載入這支檔案（index.html 的 loadDailyBundle）。
     一般學生完全不會下載、也看不到任何變化。
   • 題目怎麼選、怎麼記，全部在 daily-core.js／daily-pool.js／daily-store.js（有測試）；這裡只管畫面。
   • 老師的紀錄只存本機（老師沒有學生進度，不要寫雲端）；學生存本機＋progress/{uid}.daily。
   • 完成「今天的第 1 輪」才點亮簽到（寫進原本的 checkin.dates，只會寫一次）；再練一輪照樣更新熟練度，但不領獎。
   ══════════════════════════════════════════════════════════════════════════ */
const { useState: useDl, useEffect: useDlE, useMemo: useDlM, useRef: useDlR } = React;

const DL_REASON = { assignment: '老師作業', mistake: '錯題複習', due: '到期複習', week: '本週內容', confirm: '確認還記得', challenge: '挑戰題' };

/* 單字卡先看／作答中補看：把「單字卡」的某一組卡片放進全螢幕視窗 */
function DlFlashcardView({ item, onCardView, onDone, doneLabel, onClose, allViewed }) {
  const FP = window.FlashcardPlayer;
  return (
    <div className="dl-fc">
      <div className="dl-fc-bar">
        <b>🃏 {item.title || '單字卡'}</b>
        {/* 「開始練習」放在最上面：單字卡本身很高，放在底下會被擠到畫面外 */}
        {doneLabel && <button className="dl-btn primary dl-fc-go" disabled={!allViewed} onClick={onDone}>{allViewed ? doneLabel : '每一張都看過就能開始'}</button>}
        {onClose && <button className="dl-x" onClick={onClose} aria-label="關閉">看完了，回去答題</button>}
      </div>
      <div className="dl-fc-body">{FP ? <FP item={item} onCardView={onCardView} onComplete={onDone}/> : <div className="dl-empty">單字卡載入中…</div>}</div>
    </div>
  );
}

function DailyPlayer({ session, pool, groups, weeks, daily, onUpdate, onClose, onFinish, live, checkinState, isTeacher, round, kind }) {
  const mis = kind === 'mistake';   // v792 錯題複習：完成畫面與標題換字，不領星星
  const DC = window.DailyCore, DP = window.DailyPool, DS = window.DailyStore;
  const qById = useDlM(() => { const m = {}; (pool || []).forEach(q => { m[q.questionId] = q; }); return m; }, [pool]);
  const items = session.items || [];
  const answeredIds = session.results || {};
  const firstOpen = items.findIndex(it => !answeredIds[it.questionId]);
  const flash = (session.flashcards || []);
  const fcViewedAll = (f) => { const v = new Set(((daily.fc || {})[f.flashcardId] || {}).viewedTerms || []); return (f.terms || []).every(t => v.has(t.term)); };
  const needFlash = flash.length > 0 && firstOpen === 0 && flash.some(f => !fcViewedAll(f)) && Object.keys(answeredIds).length === 0;
  const [phase, setPhase] = useDl(() => (needFlash ? 'flash' : (firstOpen < 0 ? 'done' : 'quiz')));
  const [picked, setPicked] = useDl(null);          // 這一題剛作答的結果 { result, given }
  const [typed, setTyped] = useDl('');
  const [rescued, setRescued] = useDl({});          // questionId → 先複習過單字卡
  const [rescue, setRescue] = useDl(null);          // 作答中開著的單字卡
  const [finishInfo, setFinishInfo] = useDl(null);
  /* ⚠ 位置自己記：答完一題後 results 就更新了，如果直接用「第一個沒答的」，回饋還沒看就跳到下一題 */
  const [idx, setIdx] = useDl(firstOpen < 0 ? items.length : firstOpen);
  const cur = items[idx]; const q = cur ? qById[cur.questionId] : null;
  const itemOfGroup = (g, onlyTerms) => {
    const w = weeks && weeks[g.weekId]; const list = (w && w.items && w.items[g.catId]) || []; const it = list.find(x => x && x.id === g.id);
    if (!it) return null;
    const cards = onlyTerms ? (it.cards || []).filter(c => onlyTerms.has(String(c.term || '').trim())) : (it.cards || []);
    return { ...it, cards };
  };
  const groupOf = (id) => (groups || []).find(g => g.id === id);

  const onCardView = (f) => (card) => {
    const term = String(card.term || '').trim(); if (!term) return;
    const g = groupOf(f.flashcardId);
    onUpdate(d => DS.recordFlashcardView(d, { flashcardId: f.flashcardId, viewedTerms: [term], allTerms: g ? g.terms.map(t => t.term) : f.terms.map(t => t.term), at: Date.now() }));
  };

  const submit = (given) => {
    if (!q || !cur || picked) return;
    const ok = DP.checkAnswer(q, given);
    const used = !!rescued[cur.questionId];
    setPicked({ result: ok ? 'correct' : 'wrong', given });
    onUpdate(d => DS.answerQuestion(d, { date: session.date, round: session.round || 1, questionId: cur.questionId, result: ok ? 'correct' : 'wrong',
      usedHint: used, reviewedBeforeAnswer: used, attemptCount: 1, studentAnswer: q.typed ? String(given) : undefined, at: Date.now() }).daily);
  };
  const next = () => {
    setPicked(null); setTyped('');
    if (idx + 1 >= items.length) finish(); else setIdx(idx + 1);
  };
  const finish = () => {
    onUpdate(d => DS.completeToday(d, session.date, session.round || 1, Date.now()).daily);
    setPhase('done');
    if (onFinish) onFinish(session).then(setFinishInfo).catch(() => {});
  };
  // 重新整理後回來：全都答完了但還沒按完成
  useDlE(() => {
    if (phase === 'quiz' && firstOpen < 0 && !picked) finish();
    else if (phase === 'done' && onFinish) onFinish(session).then(setFinishInfo).catch(() => {});   // 之前完成了但星星沒寫成功（離線）→ 再試一次，重複也只會點亮一次
  }, []);

  if (phase === 'flash') {
    const f = flash.find(x => !fcViewedAll(x)) || flash[0]; const g = groupOf(f.flashcardId);
    const item = g && itemOfGroup(g, new Set((f.terms || []).map(t => t.term)));
    const all = flash.every(fcViewedAll);
    return (
      <div className="dl-ov"><div className="dl-panel dl-panel-fc">
        <div className="dl-top"><span>先看一下今天的新單字</span><button className="dl-x" onClick={onClose}>離開</button></div>
        {item ? <DlFlashcardView item={item} onCardView={onCardView(f)} allViewed={all} doneLabel="我看完了，開始練習 →" onDone={() => setPhase(firstOpen < 0 ? 'done' : 'quiz')}/>
          : <div className="dl-empty">找不到這組單字卡，直接開始練習。<br/><button className="dl-btn primary" onClick={() => setPhase('quiz')}>開始練習</button></div>}
      </div></div>
    );
  }

  if (phase === 'done') {
    const sum = DC.summarizeSession({ session: DS.getSession(daily, session.date, session.round || 1) || session, skillProgress: daily.skills, today: session.date });
    return (
      <div className="dl-ov"><div className="dl-panel dl-done">
        <div className="dl-big">🎉</div>
        <h2>{mis ? '錯題複習完成！' : (session.round || 1) >= 90 ? '綜合複習完成！' : ((session.round || 1) > 1 ? '再練一輪完成！' : '今天的練習完成了！')}</h2>
        <div className="dl-score"><b>{sum.correct}</b> / {sum.total} 題答對</div>
        {!mis && (session.round || 1) === 1 && !isTeacher && (
          <div className="dl-reward">{finishInfo && finishInfo.lit ? '⭐ 今天已點亮，簽到星星已經幫你記下來了！' : (finishInfo && finishInfo.alreadyLit ? '✅ 今天已經點亮了' : '正在記錄…')}</div>
        )}
        {!mis && (session.round || 1) === 1 && isTeacher && <div className="dl-reward dl-note">（老師預覽：不會點亮簽到、也不寫雲端）</div>}
        {mis && <div className="dl-reward dl-note">錯題複習不領星星；答對的題目之後會隔久一點再出現，答錯的明天再練。</div>}
        {!mis && (session.round || 1) > 1 && <div className="dl-reward dl-note">{(session.round || 1) >= 90 ? '這是複習以前幾週的字，不會領星星；你的熟練度照樣更新。' : '這一輪是額外練習，不會再領星星；你的熟練度照樣更新。'}</div>}
        {sum.tomorrowReviewCount > 0 && <div className="dl-tmr">明天會再複習 {sum.tomorrowReviewCount} 個還不太熟的字。</div>}
        <div className="dl-acts">
          {(mis || (session.round || 1) < 90) && <button className="dl-btn primary" onClick={() => onClose('again')}>{mis ? '再練一輪錯題' : '再練一輪（不會再領星星）'}</button>}
          <button className="dl-btn" onClick={() => onClose()}>回大廳</button>
        </div>
      </div></div>
    );
  }

  if (!cur || !q) {
    // 這一題的內容找不到（單元被老師刪了）：當作答錯跳過太不公平，直接略過不計
    return (
      <div className="dl-ov"><div className="dl-panel"><div className="dl-empty">這一題的內容已經不在了。<br/>
        <button className="dl-btn primary" onClick={() => { onUpdate(d => DS.answerQuestion(d, { date: session.date, round: session.round || 1, questionId: cur ? cur.questionId : '', result: 'correct', usedHint: true, at: Date.now() }).daily); }}>略過這題</button></div></div></div>
    );
  }

  const g = (groups || []).find(x => x.terms.some(t => t.skillId === cur.skillId));
  const canRescue = cur.domain === 'vocab' && !!g && !picked;
  const total = items.length;
  return (
    <div className="dl-ov"><div className="dl-panel">
      <div className="dl-top">
        <span>{mis ? '錯題複習・' : (session.round || 1) >= 90 ? '綜合複習・' : ((session.round || 1) > 1 ? `再練一輪・` : '')}第 <b>{idx + 1}</b> / {total} 題</span>
        <span className="dl-tag">{DL_REASON[cur.reason] || '練習'}</span>
        <button className="dl-x" onClick={onClose}>離開（進度會存）</button>
      </div>
      <div className="dl-bar"><i style={{ width: Math.round(idx / Math.max(1, total) * 100) + '%' }}/></div>
      <div className="dl-q">
        {q.hint && <div className="dl-hint">{q.hint}</div>}
        <div className="dl-qtext">{q.q}</div>
        {!q.typed ? (
          <div className="dl-opts">
            {q.options.map((o, i) => {
              const state = !picked ? '' : (i === q.correct ? ' good' : (picked.given === i ? ' bad' : ''));
              return <button key={i} className={'dl-opt' + state} disabled={!!picked} onClick={() => submit(i)}><span className="dl-no">{i + 1}</span>{o}</button>;
            })}
          </div>
        ) : (
          <div className="dl-type">
            <input className="dl-input" autoFocus value={typed} disabled={!!picked} placeholder="輸入答案" autoCapitalize="off" autoCorrect="off" spellCheck="false"
              onChange={e => setTyped(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && typed.trim() && !picked) submit(typed); else if (e.key === 'Enter' && picked) next(); }}/>
            {!picked && <button className="dl-btn primary" disabled={!typed.trim()} onClick={() => submit(typed)}>確認</button>}
          </div>
        )}
        {picked && (
          <div className={'dl-fb ' + (picked.result === 'correct' ? 'good' : 'bad')}>
            {picked.result === 'correct' ? '✅ 答對了！' : <>❌ 正確答案：<b>{q.typed ? q.answer : q.options[q.correct]}</b></>}
            {q.explain && <div className="dl-exp">{q.explain}</div>}
            {rescued[cur.questionId] && <div className="dl-exp">（這題先看過單字卡，所以不算「完全靠自己」，熟練度不會直接升級。）</div>}
          </div>
        )}
        <div className="dl-foot">
          {canRescue && <button className="dl-btn ghost" onClick={() => setRescue(g)}>🃏 先複習單字卡</button>}
          <span className="dl-sp"/>
          {picked && <button className="dl-btn primary" autoFocus={!q.typed} onClick={next}>{idx + 1 >= total ? '完成 ✓' : '下一題 →'}</button>}
        </div>
      </div>
      {rescue && (() => { const it = itemOfGroup(rescue); return it ? (
        <div className="dl-ov dl-ov2"><div className="dl-panel dl-panel-fc">
          <DlFlashcardView item={it} onCardView={onCardView({ flashcardId: rescue.id, terms: rescue.terms })} onClose={() => { setRescued(r => ({ ...r, [cur.questionId]: true })); setRescue(null); }}/>
        </div></div>) : null; })()}
    </div></div>
  );
}

function DailyLobby({ user, isTeacher, weeks, weekOrder, weekId, grade, qmProg, progressItems, cloudDaily, checkin, ready, lockActive, children }) {
  const DC = window.DailyCore, DP = window.DailyPool, DS = window.DailyStore;
  const uid = (user && user.uid) || 'anon';
  const live = !isTeacher;
  const [daily, setDaily] = useDl(() => DS.loadLocal(uid));
  const dailyRef = useDlR(daily);
  const cloudRef = useDlR(DS.emptyDaily());
  const timer = useDlR(0);
  const [open, setOpen] = useDl(false);
  const [showAll, setShowAll] = useDl(false);
  const [round, setRound] = useDl(1);
  const mountedAt = useDlR(Date.now());
  const [mixOpen, setMixOpen] = useDl(false);
  const today = useDlM(() => DC.dayKey(Date.now()), []);

  const flush = () => {
    if (!live || !window.firebase || !user) return;
    const local = dailyRef.current;
    DS.saveCloud({ db: window.firebase.firestore(), FieldValue: window.firebase.firestore.FieldValue, uid, cloud: cloudRef.current, local })
      .then(r => { if (r && r.written) cloudRef.current = local; }).catch(e => console.warn('daily save', e));
  };
  const update = (fn) => {
    const next = DS.pruneDaily(fn(dailyRef.current), { now: Date.now() });
    dailyRef.current = next; setDaily(next); DS.saveLocal(uid, next);
    if (live) { clearTimeout(timer.current); timer.current = setTimeout(flush, 800); }
  };
  useDlE(() => () => { clearTimeout(timer.current); flush(); }, []);
  /* 🧪 測試用：重置今天的練習。deep＝連這一週的單字卡進度、熟練度也清掉（可以重新看到整組單字卡）。
     不動簽到、星星、別週的紀錄。雲端欄位直接刪掉（一般的同步不會刪 skills／fc，所以這裡自己寫）。 */
  const testMode = isTeacher || (() => { try { return localStorage.getItem('alans-daily-test') === '1'; } catch (e) { return false; } })();
  const [resetting, setResetting] = useDl(false);
  const resetToday = async (deep) => {
    if (resetting || !info) return;
    if (!window.confirm(deep ? '重置今天的練習，並清掉這一週的單字卡看過紀錄與熟練度？（簽到與星星不會動）' : '重置今天的練習？題目會重新出一份（簽到與星星不會動）')) return;
    setResetting(true);
    try {
      clearTimeout(timer.current);
      const d = DS.normalizeDaily(dailyRef.current);
      const sessions = {}; const dropS = [];
      Object.keys(d.sessions).forEach(k => { if (k.slice(0, 10) === today) dropS.push(k); else sessions[k] = d.sessions[k]; });
      const skills = { ...d.skills }; const fc = { ...d.fc }; const dropK = []; const dropF = [];
      if (deep) {
        info.ids.forEach(id => { if (skills[id]) { delete skills[id]; dropK.push(id); } });
        info.groups.forEach(g => { if (fc[g.id]) { delete fc[g.id]; dropF.push(g.id); } });
      }
      if (live && window.firebase && user) {
        const F = window.firebase.firestore; const FV = F.FieldValue; const FP = F.FieldPath; const args = [];
        dropS.forEach(k => args.push(new FP('daily', 'sessions', k), FV.delete()));
        dropK.forEach(k => args.push(new FP('daily', 'skills', k), FV.delete()));
        dropF.forEach(k => args.push(new FP('daily', 'fc', k), FV.delete()));
        if (args.length) await F().collection('progress').doc(uid).update(...args);
      }
      const next = { ...d, sessions, skills, fc };
      dailyRef.current = next; cloudRef.current = next; setDaily(next); DS.saveLocal(uid, next);
      setOpen(false); setMixOpen(false); setRound(1);
    } catch (e) { console.warn('daily reset', e); window.alert('重置失敗：' + (e && e.message ? e.message : e)); }
    setResetting(false);
  };
  // 雲端第一次送來（或之後有別台裝置的更新）→ 跟本機合併（誰比較新用誰的）
  useDlE(() => {
    if (cloudDaily === undefined) return;
    cloudRef.current = DS.normalizeDaily(cloudDaily);
    const m = DS.mergeDaily(dailyRef.current, cloudDaily);
    dailyRef.current = m; setDaily(m); DS.saveLocal(uid, m);
  }, [cloudDaily]);

  const active = !!(ready && (isTeacher || cloudDaily !== undefined));
  /* ⚠ 範圍（Alan 2026-12-02 決定）：「今天的練習」只用「正在看的這一週」的內容，不混其他週。
     舊週的到期單字另外放在「🔁 綜合複習」。 */
  const info = useDlM(() => {
    if (!ready) return null;
    const pool = DP.buildQuestionPool({ weeks, weekOrder, currentWeekId: weekId, maxWeeks: 1 });
    const poolAll = DP.buildQuestionPool({ weeks, weekOrder, currentWeekId: weekId });
    return { pool, poolAll, ids: new Set(pool.map(q => q.skillId)), groups: DP.flashcardGroups({ weeks, weekOrder, currentWeekId: weekId, maxWeeks: 1 }),
      groupsAll: DP.flashcardGroups({ weeks, weekOrder, currentWeekId: weekId }), currentWeek: DP.currentWeekSkills({ weeks, weekId }) };
  }, [ready, weeks, weekOrder, weekId]);
  const pick = (skills, keep) => { const o = {}; Object.keys(skills).forEach(id => { if (keep(id)) o[id] = skills[id]; }); return o; };
  const built = useDlM(() => {
    if (!active || !info || !info.pool.length) return null;
    let d = daily;
    /* 同一天只有一份第 1 輪。如果它是別的週開的：還沒答過就換成這一週；已經答過就先不換（不把人家做到一半的弄丟） */
    const ex = round === 1 ? DS.getSession(d, today, 1) : null;
    if (ex && ex.weekId && ex.weekId !== weekId) {
      if (Object.keys(ex.results || {}).length) return { mismatch: true, session: ex, daily: d, created: false };
      const ss = { ...d.sessions }; delete ss[today]; d = { ...d, sessions: ss };
    }
    const assignments = DP.homeworkAssignments({ weeks, weekOrder, currentWeekId: weekId, qmProg: qmProg || {}, maxWeeks: 1 });
    const mistakes = DP.mistakeSkills({ progressItems: progressItems || {}, pool: info.pool });
    const sk = pick(d.skills, id => info.ids.has(id));   // 只拿這一週的知識點來排（其他週的熟練紀錄照樣留著，只是今天不排）
    const flash = round === 1 ? DC.selectFlashcardsToLearn({ flashcards: info.groups, skillProgress: sk, flashcardProgress: d.fc, limit: 8 }) : [];
    /* 🆕 前幾天看過單字卡、還沒考過的字：排進今天（新單字保證），不重看單字卡 */
    const pendingNew = []; info.groups.forEach(g => { const vt = new Set(((d.fc || {})[g.id] || {}).viewedTerms || []); (g.terms || []).forEach(t => { if (t.skillId && vt.has(t.term) && !sk[t.skillId]) pendingNew.push(t.skillId); }); });
    return DS.ensureSession(d, { weekId, seedKey: uid, skillProgress: sk, mistakes, questionPool: info.pool, currentWeek: info.currentWeek, assignments, today, count: 9, flashcardsToLearn: flash, pendingNew: round === 1 ? pendingNew : [] }, round);
  }, [active, info, daily, qmProg, progressItems, round, today, weekId]);
  useDlE(() => { if (built && built.created) update(() => built.daily); }, [built && built.created, round, today, weekId]);

  /* 🔁 綜合複習：只出「其他週」已經到期的單字（今天的練習不會出現的那些）。不領星星、不影響簽到。 */
  const MIX = 90;
  const mixIds = useDlM(() => {
    if (!info) return [];
    const endT = DC.endOfDay(Date.now()); const all = new Set(info.poolAll.map(q => q.skillId));
    return Object.keys(daily.skills).filter(id => !info.ids.has(id) && all.has(id) && DC.normalizeSkill(daily.skills[id], id).nextReviewAt && DC.normalizeSkill(daily.skills[id], id).nextReviewAt <= endT);
  }, [info, daily]);
  const mixBuilt = useDlM(() => {
    if (!mixOpen || !info) return null;
    const sk = pick(daily.skills, id => !info.ids.has(id));
    return DS.ensureSession(daily, { weekId: '', seedKey: uid + '|mix', skillProgress: sk, mistakes: [], questionPool: info.poolAll.filter(q => !info.ids.has(q.skillId)), currentWeek: [], assignments: [], today, count: 9, flashcardsToLearn: [] }, MIX);
  }, [mixOpen, info, daily, today]);
  useDlE(() => { if (mixBuilt && mixBuilt.created) update(() => mixBuilt.daily); }, [mixBuilt && mixBuilt.created]);

  /* 完成第 1 輪 → 點亮簽到（同一天只會寫一次；老師預覽不寫）。回傳給完成畫面顯示 */
  const onFinish = async (session) => {
    if ((session.round || 1) > 1 || !live || !user) return { lit: false, alreadyLit: false };
    const ev = DC.evaluateDailyCompletion({ session: { ...session, completed: true }, checkinDates: checkin && checkin.dates, today });
    if (!ev.light) return { lit: false, alreadyLit: ev.alreadyLit };
    await window.checkInToday(user.uid, user.displayName || '', user.email || '');
    return { lit: true, alreadyLit: false };
  };

  const hasToday = !!(built && built.session && (built.session.questionIds.length || (built.session.flashcards || []).length));
  useDlE(() => { window.dispatchEvent(new CustomEvent('alans-daily-avail', { detail: live && hasToday })); return () => window.dispatchEvent(new CustomEvent('alans-daily-avail', { detail: false })); }, [hasToday, live]);
  useDlE(() => { const h = () => setOpen(true); window.addEventListener('alans-daily-open', h); return () => window.removeEventListener('alans-daily-open', h); }, []);
  /* 完成一整份老師指定的任務（今天）也算——只在簽到已改成「完成才點亮」時才幫忙點亮，之前照舊 */
  const hwToday = useDlM(() => Object.keys(qmProg || {}).some(k => { const v = qmProg[k]; return v && v.done && v.ts && DC.dayKey(v.ts) === today; }), [qmProg, today]);
  useDlE(() => {
    if (!lockActive || !live || !user || !hwToday) return;
    const ev = DC.evaluateDailyCompletion({ session: null, checkinDates: checkin && checkin.dates, today, homeworkDoneToday: true });
    if (ev.light && window.checkInToday) window.checkInToday(user.uid, user.displayName || '', user.email || '').catch(() => {});
  }, [lockActive, hwToday, checkin]);
  const nextRound = () => { let r = 1; for (;;) { const x = DS.getSession(dailyRef.current, today, r); if (x && x.completed) r++; else return r; } };
  const s = built && built.session;
  if (!built || built.mismatch || !s || (!s.questionIds.length && !(s.flashcards || []).length)) return <>{children}</>;
  const sess = DS.getSession(daily, today, round) || s;
  const ans = Object.keys(sess.results || {}).length;
  const r1 = DS.getSession(daily, today, 1);
  const finished = !!(sess.completed);
  const todayDone = !!(r1 && r1.completed);
  const sections = (s.sections || []).map(x => x.kind === 'flashcard' ? `看 ${x.count} 個新單字` : `${x.title} ${x.count} 題`).join('・');
  const mixSess = mixOpen && mixBuilt ? (DS.getSession(daily, today, MIX) || mixBuilt.session) : null;
  const playing = mixSess || sess;
  return (
    <div className="dl-lobby">
      <div className={'dl-card' + (todayDone ? ' done' : '')}>
        <div className="dl-card-main">
          <div className="dl-card-t">{todayDone && round === 1 ? '✅ 今天的練習完成了' : '📅 今天的練習'}{isTeacher && <em>（老師預覽・只存這台電腦）</em>}</div>
          <div className="dl-card-s">約 {s.estimatedMinutes} 分鐘・共 {s.questionIds.length} 題{round > 1 ? `（第 ${round} 輪）` : ''}{sections ? `　${sections}` : ''}</div>
        </div>
        <button className="dl-start" onClick={() => { if (Date.now() - mountedAt.current < 800) return; setMixOpen(false); setOpen(true); }}>   {/* v783：剛進頁面 0.8 秒內的點擊多半是上一頁穿透過來的，不開始練習 */}
          {finished ? (round > 1 ? '看結果' : '看今天的結果') : (ans ? `繼續今天的練習（${ans}/${s.questionIds.length}）` : '開始今天的練習')}
        </button>
        {todayDone && <button className="dl-more" onClick={() => { setMixOpen(false); setRound(nextRound()); setOpen(true); }}>再練一輪</button>}
      </div>
      {testMode && <div className="dl-test">🧪 測試：<button className="dl-toggle" disabled={resetting} onClick={() => resetToday(false)}>重置今天的練習</button>・<button className="dl-toggle" disabled={resetting} onClick={() => resetToday(true)}>重置今天＋本週單字卡進度</button></div>}
      {mixIds.length > 0 && <button className="dl-mix" onClick={() => { setMixOpen(true); setOpen(true); }}>🔁 綜合複習：之前幾週有 {mixIds.length} 個字該複習了</button>}
      {children && <button className="dl-toggle" onClick={() => setShowAll(v => !v)}>{showAll ? '收起 ▴' : '查看全部老師指定任務 ▾'}</button>}
      {showAll && <div className="dl-all">{children}</div>}
      {open && playing && ReactDOM.createPortal(   /* ⚠ 放到 body：大廳裡的層疊順序比頂端列低，不搬出去頂端列會蓋在作答畫面上 */
        <DailyPlayer key={(mixSess ? 'm' : 'r') + round} session={playing} pool={mixSess ? info.poolAll : info.pool} groups={info.groupsAll} weeks={weeks} daily={daily} onUpdate={update}
          isTeacher={isTeacher} live={live} onFinish={onFinish}
          onClose={(act) => { setOpen(false); setMixOpen(false); if (act === 'again') { setRound(nextRound()); setTimeout(() => setOpen(true), 60); } }}/>,
        document.body)}
    </div>
  );
}

/* ══ v792 🔁 錯題複習（Alan 2026-12-12：今日任務做完之後「複習做錯的題目」）══════════════
   大廳最上面的 TodayPlan 點了才載入這支檔案、才掛上這個元件。
   • 只出「做錯過的」和「到了該複習的」——不混老師作業、本週新內容、確認題、挑戰題。
   • 範圍：正在看的這一週往前 8 週（題目池同 DailyLobby 的綜合複習）。
   • 存法跟今天的練習一樣（progress/{uid}.daily；老師只存本機）。round 80～89＝錯題複習，不領星星、不影響簽到。 */
const DL_MIS = 80;
function DailyMistakeReview({ user, isTeacher, weeks, weekOrder, weekId, progressItems, cloudDaily, onClose }) {
  const DC = window.DailyCore, DP = window.DailyPool, DS = window.DailyStore;
  const uid = (user && user.uid) || 'anon';
  const live = !isTeacher;
  const [daily, setDaily] = useDl(() => DS.loadLocal(uid));
  const dailyRef = useDlR(daily);
  const cloudRef = useDlR(DS.emptyDaily());
  const timer = useDlR(0);
  const today = useDlM(() => DC.dayKey(Date.now()), []);
  const flush = () => {
    if (!live || !window.firebase || !user) return;
    const local = dailyRef.current;
    DS.saveCloud({ db: window.firebase.firestore(), FieldValue: window.firebase.firestore.FieldValue, uid, cloud: cloudRef.current, local })
      .then(r => { if (r && r.written) cloudRef.current = local; }).catch(e => console.warn('daily save', e));
  };
  const update = (fn) => {
    const next = DS.pruneDaily(fn(dailyRef.current), { now: Date.now() });
    dailyRef.current = next; setDaily(next); DS.saveLocal(uid, next);
    if (live) { clearTimeout(timer.current); timer.current = setTimeout(flush, 800); }
  };
  useDlE(() => () => { clearTimeout(timer.current); flush(); }, []);
  useDlE(() => {
    if (cloudDaily === undefined || cloudDaily === null) return;
    cloudRef.current = DS.normalizeDaily(cloudDaily);
    const m = DS.mergeDaily(dailyRef.current, cloudDaily);
    dailyRef.current = m; setDaily(m); DS.saveLocal(uid, m);
  }, [cloudDaily]);

  const pool = useDlM(() => DP.buildQuestionPool({ weeks, weekOrder, currentWeekId: weekId }), [weeks, weekOrder, weekId]);
  const groups = useDlM(() => DP.flashcardGroups({ weeks, weekOrder, currentWeekId: weekId }), [weeks, weekOrder, weekId]);
  const [round, setRound] = useDl(() => {
    for (let r = DL_MIS; r < DL_MIS + 9; r++) { const s = DS.getSession(daily, today, r); if (!s || !s.completed) return r; }
    return DL_MIS + 9;
  });
  const built = useDlM(() => {
    if (!pool.length) return null;
    const ids = new Set(pool.map(q => q.skillId));
    const endT = DC.endOfDay(Date.now());
    const mistakes = DP.mistakeSkills({ progressItems: progressItems || {}, pool });
    /* 只把「需要加強」或「到期」的知識點交給選題——其他熟練的字不會被拿去當確認題湊數 */
    const sk = {};
    Object.keys(daily.skills || {}).forEach(id => {
      if (!ids.has(id)) return;
      const s = DC.normalizeSkill(daily.skills[id], id);
      if (s.needsSupport || (s.nextReviewAt && s.nextReviewAt <= endT)) sk[id] = daily.skills[id];
    });
    if (!mistakes.length && !Object.keys(sk).length) return { empty: true };
    return DS.ensureSession(daily, { weekId: '', seedKey: uid + '|mis', skillProgress: sk, mistakes, questionPool: pool, currentWeek: [], assignments: [],
      today, count: 9, flashcardsToLearn: [], quotas: { main: 0, review: 1, confirm: 0, challenge: 0 } }, round);
  }, [pool, daily, progressItems, round, today]);
  useDlE(() => { if (built && built.created) update(() => built.daily); }, [built && built.created, round]);

  const shell = (body) => ReactDOM.createPortal(<div className="dl-ov"><div className="dl-panel dl-done">{body}</div></div>, document.body);
  if (!built || built.empty || !built.session || !built.session.questionIds.length) {
    return shell(<>
      <div className="dl-big">🎉</div>
      <h2>目前沒有要複習的錯題</h2>
      <div className="dl-reward dl-note">做錯的題目、到了該複習的單字會自動收集到這裡。</div>
      <div className="dl-acts"><button className="dl-btn primary" onClick={onClose}>回大廳</button></div>
    </>);
  }
  const sess = DS.getSession(daily, today, round) || built.session;
  return ReactDOM.createPortal(
    <DailyPlayer key={'mis' + round} session={sess} pool={pool} groups={groups} weeks={weeks} daily={daily} onUpdate={update}
      isTeacher={isTeacher} live={live} kind="mistake" onFinish={() => Promise.resolve({ lit: false, alreadyLit: false })}
      onClose={(act) => { if (act === 'again' && round < DL_MIS + 9) setRound(round + 1); else onClose(); }}/>,
    document.body);
}

Object.assign(window, { DailyLobby, DailyPlayer, DailyMistakeReview });
