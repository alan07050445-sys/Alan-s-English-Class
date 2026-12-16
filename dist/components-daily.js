/* ══════════════════════════════════════════════════════════════════════════
   v776 每日自動複習 版本 C：大廳「開始今天的練習」＋今日 Session 作答畫面
   ──────────────────────────────────────────────────────────────────────────
   • 只有「老師」或「開了每日練習旗標的帳號」才會載入這支檔案（index.html 的 loadDailyBundle）。
     一般學生完全不會下載、也看不到任何變化。
   • 題目怎麼選、怎麼記，全部在 daily-core.js／daily-pool.js／daily-store.js（有測試）；這裡只管畫面。
   • 老師的紀錄只存本機（老師沒有學生進度，不要寫雲端）；學生存本機＋progress/{uid}.daily。
   • 完成「今天的第 1 輪」才點亮簽到（寫進原本的 checkin.dates，只會寫一次）；再練一輪照樣更新熟練度，但不領獎。
   ══════════════════════════════════════════════════════════════════════════ */
var {
  useState: useDl,
  useEffect: useDlE,
  useMemo: useDlM,
  useRef: useDlR
} = React;
var DL_REASON = {
  assignment: '老師作業',
  mistake: '錯題複習',
  due: '到期複習',
  week: '本週內容',
  confirm: '確認還記得',
  challenge: '挑戰題'
};

/* 單字卡先看／作答中補看：把「單字卡」的某一組卡片放進全螢幕視窗 */
function DlFlashcardView({
  item,
  onCardView,
  onDone,
  doneLabel,
  onClose,
  allViewed
}) {
  var FP = window.FlashcardPlayer;
  return /*#__PURE__*/React.createElement("div", {
    className: "dl-fc"
  }, /*#__PURE__*/React.createElement("div", {
    className: "dl-fc-bar"
  }, /*#__PURE__*/React.createElement("b", null, "\uD83C\uDCCF ", item.title || '單字卡'), doneLabel && /*#__PURE__*/React.createElement("button", {
    className: "dl-btn primary dl-fc-go",
    disabled: !allViewed,
    onClick: onDone
  }, allViewed ? doneLabel : '每一張都看過就能開始'), onClose && /*#__PURE__*/React.createElement("button", {
    className: "dl-x",
    onClick: onClose,
    "aria-label": "\u95DC\u9589"
  }, "\u770B\u5B8C\u4E86\uFF0C\u56DE\u53BB\u7B54\u984C")), /*#__PURE__*/React.createElement("div", {
    className: "dl-fc-body"
  }, FP ? /*#__PURE__*/React.createElement(FP, {
    item: item,
    onCardView: onCardView,
    onComplete: onDone
  }) : /*#__PURE__*/React.createElement("div", {
    className: "dl-empty"
  }, "\u55AE\u5B57\u5361\u8F09\u5165\u4E2D\u2026")));
}
function DailyPlayer({
  session,
  pool,
  groups,
  weeks,
  daily,
  onUpdate,
  onClose,
  onFinish,
  live,
  checkinState,
  isTeacher,
  round,
  kind
}) {
  var mis = kind === 'mistake'; // v792 錯題複習：完成畫面與標題換字，不領星星
  var DC = window.DailyCore,
    DP = window.DailyPool,
    DS = window.DailyStore;
  var qById = useDlM(() => {
    var m = {};
    (pool || []).forEach(q => {
      m[q.questionId] = q;
    });
    return m;
  }, [pool]);
  var items = session.items || [];
  var answeredIds = session.results || {};
  var firstOpen = items.findIndex(it => !answeredIds[it.questionId]);
  var flash = session.flashcards || [];
  var fcViewedAll = f => {
    var v = new Set(((daily.fc || {})[f.flashcardId] || {}).viewedTerms || []);
    return (f.terms || []).every(t => v.has(t.term));
  };
  var needFlash = flash.length > 0 && firstOpen === 0 && flash.some(f => !fcViewedAll(f)) && Object.keys(answeredIds).length === 0;
  var [phase, setPhase] = useDl(() => needFlash ? 'flash' : firstOpen < 0 ? 'done' : 'quiz');
  var [picked, setPicked] = useDl(null); // 這一題剛作答的結果 { result, given }
  var [typed, setTyped] = useDl('');
  var [rescued, setRescued] = useDl({}); // questionId → 先複習過單字卡
  var [rescue, setRescue] = useDl(null); // 作答中開著的單字卡
  var [finishInfo, setFinishInfo] = useDl(null);
  /* ⚠ 位置自己記：答完一題後 results 就更新了，如果直接用「第一個沒答的」，回饋還沒看就跳到下一題 */
  var [idx, setIdx] = useDl(firstOpen < 0 ? items.length : firstOpen);
  var cur = items[idx];
  var q = cur ? qById[cur.questionId] : null;
  var itemOfGroup = (g, onlyTerms) => {
    var w = weeks && weeks[g.weekId];
    var list = w && w.items && w.items[g.catId] || [];
    var it = list.find(x => x && x.id === g.id);
    if (!it) return null;
    var cards = onlyTerms ? (it.cards || []).filter(c => onlyTerms.has(String(c.term || '').trim())) : it.cards || [];
    return {
      ...it,
      cards
    };
  };
  var groupOf = id => (groups || []).find(g => g.id === id);
  var onCardView = f => card => {
    var term = String(card.term || '').trim();
    if (!term) return;
    var g = groupOf(f.flashcardId);
    onUpdate(d => DS.recordFlashcardView(d, {
      flashcardId: f.flashcardId,
      viewedTerms: [term],
      allTerms: g ? g.terms.map(t => t.term) : f.terms.map(t => t.term),
      at: Date.now()
    }));
  };
  var submit = given => {
    if (!q || !cur || picked) return;
    var ok = DP.checkAnswer(q, given);
    var used = !!rescued[cur.questionId];
    setPicked({
      result: ok ? 'correct' : 'wrong',
      given
    });
    onUpdate(d => DS.answerQuestion(d, {
      date: session.date,
      round: session.round || 1,
      questionId: cur.questionId,
      result: ok ? 'correct' : 'wrong',
      usedHint: used,
      reviewedBeforeAnswer: used,
      attemptCount: 1,
      studentAnswer: q.typed ? String(given) : undefined,
      at: Date.now()
    }).daily);
  };
  var next = () => {
    setPicked(null);
    setTyped('');
    if (idx + 1 >= items.length) finish();else setIdx(idx + 1);
  };
  var finish = () => {
    onUpdate(d => DS.completeToday(d, session.date, session.round || 1, Date.now()).daily);
    setPhase('done');
    if (onFinish) onFinish(session).then(setFinishInfo).catch(() => {});
  };
  // 重新整理後回來：全都答完了但還沒按完成
  useDlE(() => {
    if (phase === 'quiz' && firstOpen < 0 && !picked) finish();else if (phase === 'done' && onFinish) onFinish(session).then(setFinishInfo).catch(() => {}); // 之前完成了但星星沒寫成功（離線）→ 再試一次，重複也只會點亮一次
  }, []);
  if (phase === 'flash') {
    var f = flash.find(x => !fcViewedAll(x)) || flash[0];
    var _g = groupOf(f.flashcardId);
    var item = _g && itemOfGroup(_g, new Set((f.terms || []).map(t => t.term)));
    var all = flash.every(fcViewedAll);
    return /*#__PURE__*/React.createElement("div", {
      className: "dl-ov"
    }, /*#__PURE__*/React.createElement("div", {
      className: "dl-panel dl-panel-fc"
    }, /*#__PURE__*/React.createElement("div", {
      className: "dl-top"
    }, /*#__PURE__*/React.createElement("span", null, "\u5148\u770B\u4E00\u4E0B\u4ECA\u5929\u7684\u65B0\u55AE\u5B57"), /*#__PURE__*/React.createElement("button", {
      className: "dl-x",
      onClick: onClose
    }, "\u96E2\u958B")), item ? /*#__PURE__*/React.createElement(DlFlashcardView, {
      item: item,
      onCardView: onCardView(f),
      allViewed: all,
      doneLabel: "\u6211\u770B\u5B8C\u4E86\uFF0C\u958B\u59CB\u7DF4\u7FD2 \u2192",
      onDone: () => setPhase(firstOpen < 0 ? 'done' : 'quiz')
    }) : /*#__PURE__*/React.createElement("div", {
      className: "dl-empty"
    }, "\u627E\u4E0D\u5230\u9019\u7D44\u55AE\u5B57\u5361\uFF0C\u76F4\u63A5\u958B\u59CB\u7DF4\u7FD2\u3002", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("button", {
      className: "dl-btn primary",
      onClick: () => setPhase('quiz')
    }, "\u958B\u59CB\u7DF4\u7FD2"))));
  }
  if (phase === 'done') {
    var sum = DC.summarizeSession({
      session: DS.getSession(daily, session.date, session.round || 1) || session,
      skillProgress: daily.skills,
      today: session.date
    });
    return /*#__PURE__*/React.createElement("div", {
      className: "dl-ov"
    }, /*#__PURE__*/React.createElement("div", {
      className: "dl-panel dl-done"
    }, /*#__PURE__*/React.createElement("div", {
      className: "dl-big"
    }, "\uD83C\uDF89"), /*#__PURE__*/React.createElement("h2", null, mis ? '錯題複習完成！' : (session.round || 1) >= 90 ? '綜合複習完成！' : (session.round || 1) > 1 ? '再練一輪完成！' : '今天的練習完成了！'), /*#__PURE__*/React.createElement("div", {
      className: "dl-score"
    }, /*#__PURE__*/React.createElement("b", null, sum.correct), " / ", sum.total, " \u984C\u7B54\u5C0D"), !mis && (session.round || 1) === 1 && !isTeacher && /*#__PURE__*/React.createElement("div", {
      className: "dl-reward"
    }, finishInfo && finishInfo.lit ? '⭐ 今天已點亮，簽到星星已經幫你記下來了！' : finishInfo && finishInfo.alreadyLit ? '✅ 今天已經點亮了' : '正在記錄…'), !mis && (session.round || 1) === 1 && isTeacher && /*#__PURE__*/React.createElement("div", {
      className: "dl-reward dl-note"
    }, "\uFF08\u8001\u5E2B\u9810\u89BD\uFF1A\u4E0D\u6703\u9EDE\u4EAE\u7C3D\u5230\u3001\u4E5F\u4E0D\u5BEB\u96F2\u7AEF\uFF09"), mis && /*#__PURE__*/React.createElement("div", {
      className: "dl-reward dl-note"
    }, "\u932F\u984C\u8907\u7FD2\u4E0D\u9818\u661F\u661F\uFF1B\u7B54\u5C0D\u7684\u984C\u76EE\u4E4B\u5F8C\u6703\u9694\u4E45\u4E00\u9EDE\u518D\u51FA\u73FE\uFF0C\u7B54\u932F\u7684\u660E\u5929\u518D\u7DF4\u3002"), !mis && (session.round || 1) > 1 && /*#__PURE__*/React.createElement("div", {
      className: "dl-reward dl-note"
    }, (session.round || 1) >= 90 ? '這是複習以前幾週的字，不會領星星；你的熟練度照樣更新。' : '這一輪是額外練習，不會再領星星；你的熟練度照樣更新。'), sum.tomorrowReviewCount > 0 && /*#__PURE__*/React.createElement("div", {
      className: "dl-tmr"
    }, "\u660E\u5929\u6703\u518D\u8907\u7FD2 ", sum.tomorrowReviewCount, " \u500B\u9084\u4E0D\u592A\u719F\u7684\u5B57\u3002"), /*#__PURE__*/React.createElement("div", {
      className: "dl-acts"
    }, (mis || (session.round || 1) < 90) && /*#__PURE__*/React.createElement("button", {
      className: "dl-btn primary",
      onClick: () => onClose('again')
    }, mis ? '再練一輪錯題' : '再練一輪（不會再領星星）'), /*#__PURE__*/React.createElement("button", {
      className: "dl-btn",
      onClick: () => onClose()
    }, "\u56DE\u5927\u5EF3"))));
  }
  if (!cur || !q) {
    // 這一題的內容找不到（單元被老師刪了）：當作答錯跳過太不公平，直接略過不計
    return /*#__PURE__*/React.createElement("div", {
      className: "dl-ov"
    }, /*#__PURE__*/React.createElement("div", {
      className: "dl-panel"
    }, /*#__PURE__*/React.createElement("div", {
      className: "dl-empty"
    }, "\u9019\u4E00\u984C\u7684\u5167\u5BB9\u5DF2\u7D93\u4E0D\u5728\u4E86\u3002", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("button", {
      className: "dl-btn primary",
      onClick: () => {
        onUpdate(d => DS.answerQuestion(d, {
          date: session.date,
          round: session.round || 1,
          questionId: cur ? cur.questionId : '',
          result: 'correct',
          usedHint: true,
          at: Date.now()
        }).daily);
      }
    }, "\u7565\u904E\u9019\u984C"))));
  }
  var g = (groups || []).find(x => x.terms.some(t => t.skillId === cur.skillId));
  var canRescue = cur.domain === 'vocab' && !!g && !picked;
  var total = items.length;
  return /*#__PURE__*/React.createElement("div", {
    className: "dl-ov"
  }, /*#__PURE__*/React.createElement("div", {
    className: "dl-panel"
  }, /*#__PURE__*/React.createElement("div", {
    className: "dl-top"
  }, /*#__PURE__*/React.createElement("span", null, mis ? '錯題複習・' : (session.round || 1) >= 90 ? '綜合複習・' : (session.round || 1) > 1 ? `再練一輪・` : '', "\u7B2C ", /*#__PURE__*/React.createElement("b", null, idx + 1), " / ", total, " \u984C"), /*#__PURE__*/React.createElement("span", {
    className: "dl-tag"
  }, DL_REASON[cur.reason] || '練習'), /*#__PURE__*/React.createElement("button", {
    className: "dl-x",
    onClick: onClose
  }, "\u96E2\u958B\uFF08\u9032\u5EA6\u6703\u5B58\uFF09")), /*#__PURE__*/React.createElement("div", {
    className: "dl-bar"
  }, /*#__PURE__*/React.createElement("i", {
    style: {
      width: Math.round(idx / Math.max(1, total) * 100) + '%'
    }
  })), /*#__PURE__*/React.createElement("div", {
    className: "dl-q"
  }, q.hint && /*#__PURE__*/React.createElement("div", {
    className: "dl-hint"
  }, q.hint), /*#__PURE__*/React.createElement("div", {
    className: "dl-qtext"
  }, q.q), !q.typed ? /*#__PURE__*/React.createElement("div", {
    className: "dl-opts"
  }, q.options.map((o, i) => {
    var state = !picked ? '' : i === q.correct ? ' good' : picked.given === i ? ' bad' : '';
    return /*#__PURE__*/React.createElement("button", {
      key: i,
      className: 'dl-opt' + state,
      disabled: !!picked,
      onClick: () => submit(i)
    }, /*#__PURE__*/React.createElement("span", {
      className: "dl-no"
    }, i + 1), o);
  })) : /*#__PURE__*/React.createElement("div", {
    className: "dl-type"
  }, /*#__PURE__*/React.createElement("input", {
    className: "dl-input",
    autoFocus: true,
    value: typed,
    disabled: !!picked,
    placeholder: "\u8F38\u5165\u7B54\u6848",
    autoCapitalize: "off",
    autoCorrect: "off",
    spellCheck: "false",
    onChange: e => setTyped(e.target.value),
    onKeyDown: e => {
      if (e.key === 'Enter' && typed.trim() && !picked) submit(typed);else if (e.key === 'Enter' && picked) next();
    }
  }), !picked && /*#__PURE__*/React.createElement("button", {
    className: "dl-btn primary",
    disabled: !typed.trim(),
    onClick: () => submit(typed)
  }, "\u78BA\u8A8D")), picked && /*#__PURE__*/React.createElement("div", {
    className: 'dl-fb ' + (picked.result === 'correct' ? 'good' : 'bad')
  }, picked.result === 'correct' ? '✅ 答對了！' : /*#__PURE__*/React.createElement(React.Fragment, null, "\u274C \u6B63\u78BA\u7B54\u6848\uFF1A", /*#__PURE__*/React.createElement("b", null, q.typed ? q.answer : q.options[q.correct])), q.explain && /*#__PURE__*/React.createElement("div", {
    className: "dl-exp"
  }, q.explain), rescued[cur.questionId] && /*#__PURE__*/React.createElement("div", {
    className: "dl-exp"
  }, "\uFF08\u9019\u984C\u5148\u770B\u904E\u55AE\u5B57\u5361\uFF0C\u6240\u4EE5\u4E0D\u7B97\u300C\u5B8C\u5168\u9760\u81EA\u5DF1\u300D\uFF0C\u719F\u7DF4\u5EA6\u4E0D\u6703\u76F4\u63A5\u5347\u7D1A\u3002\uFF09")), /*#__PURE__*/React.createElement("div", {
    className: "dl-foot"
  }, canRescue && /*#__PURE__*/React.createElement("button", {
    className: "dl-btn ghost",
    onClick: () => setRescue(g)
  }, "\uD83C\uDCCF \u5148\u8907\u7FD2\u55AE\u5B57\u5361"), /*#__PURE__*/React.createElement("span", {
    className: "dl-sp"
  }), picked && /*#__PURE__*/React.createElement("button", {
    className: "dl-btn primary",
    autoFocus: !q.typed,
    onClick: next
  }, idx + 1 >= total ? '完成 ✓' : '下一題 →'))), rescue && (() => {
    var it = itemOfGroup(rescue);
    return it ? /*#__PURE__*/React.createElement("div", {
      className: "dl-ov dl-ov2"
    }, /*#__PURE__*/React.createElement("div", {
      className: "dl-panel dl-panel-fc"
    }, /*#__PURE__*/React.createElement(DlFlashcardView, {
      item: it,
      onCardView: onCardView({
        flashcardId: rescue.id,
        terms: rescue.terms
      }),
      onClose: () => {
        setRescued(r => ({
          ...r,
          [cur.questionId]: true
        }));
        setRescue(null);
      }
    }))) : null;
  })()));
}
function DailyLobby({
  user,
  isTeacher,
  weeks,
  weekOrder,
  weekId,
  grade,
  qmProg,
  progressItems,
  cloudDaily,
  checkin,
  ready,
  lockActive,
  children
}) {
  var DC = window.DailyCore,
    DP = window.DailyPool,
    DS = window.DailyStore;
  var uid = user && user.uid || 'anon';
  var live = !isTeacher;
  var [daily, setDaily] = useDl(() => DS.loadLocal(uid));
  var dailyRef = useDlR(daily);
  var cloudRef = useDlR(DS.emptyDaily());
  var timer = useDlR(0);
  var [open, setOpen] = useDl(false);
  var [showAll, setShowAll] = useDl(false);
  var [round, setRound] = useDl(1);
  var mountedAt = useDlR(Date.now());
  var [mixOpen, setMixOpen] = useDl(false);
  var today = useDlM(() => DC.dayKey(Date.now()), []);
  var flush = () => {
    if (!live || !window.firebase || !user) return;
    var local = dailyRef.current;
    DS.saveCloud({
      db: window.firebase.firestore(),
      FieldValue: window.firebase.firestore.FieldValue,
      uid,
      cloud: cloudRef.current,
      local
    }).then(r => {
      if (r && r.written) cloudRef.current = local;
    }).catch(e => console.warn('daily save', e));
  };
  var update = fn => {
    var next = DS.pruneDaily(fn(dailyRef.current), {
      now: Date.now()
    });
    dailyRef.current = next;
    setDaily(next);
    DS.saveLocal(uid, next);
    if (live) {
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 800);
    }
  };
  useDlE(() => () => {
    clearTimeout(timer.current);
    flush();
  }, []);
  /* 🧪 測試用：重置今天的練習。deep＝連這一週的單字卡進度、熟練度也清掉（可以重新看到整組單字卡）。
     不動簽到、星星、別週的紀錄。雲端欄位直接刪掉（一般的同步不會刪 skills／fc，所以這裡自己寫）。 */
  var testMode = isTeacher || (() => {
    try {
      return localStorage.getItem('alans-daily-test') === '1';
    } catch (e) {
      return false;
    }
  })();
  var [resetting, setResetting] = useDl(false);
  var resetToday = async deep => {
    if (resetting || !info) return;
    if (!window.confirm(deep ? '重置今天的練習，並清掉這一週的單字卡看過紀錄與熟練度？（簽到與星星不會動）' : '重置今天的練習？題目會重新出一份（簽到與星星不會動）')) return;
    setResetting(true);
    try {
      clearTimeout(timer.current);
      var d = DS.normalizeDaily(dailyRef.current);
      var sessions = {};
      var dropS = [];
      Object.keys(d.sessions).forEach(k => {
        if (k.slice(0, 10) === today) dropS.push(k);else sessions[k] = d.sessions[k];
      });
      var skills = {
        ...d.skills
      };
      var fc = {
        ...d.fc
      };
      var dropK = [];
      var dropF = [];
      if (deep) {
        info.ids.forEach(id => {
          if (skills[id]) {
            delete skills[id];
            dropK.push(id);
          }
        });
        info.groups.forEach(g => {
          if (fc[g.id]) {
            delete fc[g.id];
            dropF.push(g.id);
          }
        });
      }
      if (live && window.firebase && user) {
        var F = window.firebase.firestore;
        var FV = F.FieldValue;
        var FP = F.FieldPath;
        var args = [];
        dropS.forEach(k => args.push(new FP('daily', 'sessions', k), FV.delete()));
        dropK.forEach(k => args.push(new FP('daily', 'skills', k), FV.delete()));
        dropF.forEach(k => args.push(new FP('daily', 'fc', k), FV.delete()));
        if (args.length) await F().collection('progress').doc(uid).update(...args);
      }
      var next = {
        ...d,
        sessions,
        skills,
        fc
      };
      dailyRef.current = next;
      cloudRef.current = next;
      setDaily(next);
      DS.saveLocal(uid, next);
      setOpen(false);
      setMixOpen(false);
      setRound(1);
    } catch (e) {
      console.warn('daily reset', e);
      window.alert('重置失敗：' + (e && e.message ? e.message : e));
    }
    setResetting(false);
  };
  // 雲端第一次送來（或之後有別台裝置的更新）→ 跟本機合併（誰比較新用誰的）
  useDlE(() => {
    if (cloudDaily === undefined) return;
    cloudRef.current = DS.normalizeDaily(cloudDaily);
    var m = DS.mergeDaily(dailyRef.current, cloudDaily);
    dailyRef.current = m;
    setDaily(m);
    DS.saveLocal(uid, m);
  }, [cloudDaily]);
  var active = !!(ready && (isTeacher || cloudDaily !== undefined));
  /* ⚠ 範圍（Alan 2026-12-02 決定）：「今天的練習」只用「正在看的這一週」的內容，不混其他週。
     舊週的到期單字另外放在「🔁 綜合複習」。 */
  var info = useDlM(() => {
    if (!ready) return null;
    var pool = DP.buildQuestionPool({
      weeks,
      weekOrder,
      currentWeekId: weekId,
      maxWeeks: 1
    });
    var poolAll = DP.buildQuestionPool({
      weeks,
      weekOrder,
      currentWeekId: weekId
    });
    return {
      pool,
      poolAll,
      ids: new Set(pool.map(q => q.skillId)),
      groups: DP.flashcardGroups({
        weeks,
        weekOrder,
        currentWeekId: weekId,
        maxWeeks: 1
      }),
      groupsAll: DP.flashcardGroups({
        weeks,
        weekOrder,
        currentWeekId: weekId
      }),
      currentWeek: DP.currentWeekSkills({
        weeks,
        weekId
      })
    };
  }, [ready, weeks, weekOrder, weekId]);
  var pick = (skills, keep) => {
    var o = {};
    Object.keys(skills).forEach(id => {
      if (keep(id)) o[id] = skills[id];
    });
    return o;
  };
  var built = useDlM(() => {
    if (!active || !info || !info.pool.length) return null;
    var d = daily;
    /* 同一天只有一份第 1 輪。如果它是別的週開的：還沒答過就換成這一週；已經答過就先不換（不把人家做到一半的弄丟） */
    var ex = round === 1 ? DS.getSession(d, today, 1) : null;
    if (ex && ex.weekId && ex.weekId !== weekId) {
      if (Object.keys(ex.results || {}).length) return {
        mismatch: true,
        session: ex,
        daily: d,
        created: false
      };
      var ss = {
        ...d.sessions
      };
      delete ss[today];
      d = {
        ...d,
        sessions: ss
      };
    }
    var assignments = DP.homeworkAssignments({
      weeks,
      weekOrder,
      currentWeekId: weekId,
      qmProg: qmProg || {},
      maxWeeks: 1
    });
    var mistakes = DP.mistakeSkills({
      progressItems: progressItems || {},
      pool: info.pool
    });
    var sk = pick(d.skills, id => info.ids.has(id)); // 只拿這一週的知識點來排（其他週的熟練紀錄照樣留著，只是今天不排）
    var flash = round === 1 ? DC.selectFlashcardsToLearn({
      flashcards: info.groups,
      skillProgress: sk,
      flashcardProgress: d.fc,
      limit: 8
    }) : [];
    /* 🆕 前幾天看過單字卡、還沒考過的字：排進今天（新單字保證），不重看單字卡 */
    var pendingNew = [];
    info.groups.forEach(g => {
      var vt = new Set(((d.fc || {})[g.id] || {}).viewedTerms || []);
      (g.terms || []).forEach(t => {
        if (t.skillId && vt.has(t.term) && !sk[t.skillId]) pendingNew.push(t.skillId);
      });
    });
    return DS.ensureSession(d, {
      weekId,
      seedKey: uid,
      skillProgress: sk,
      mistakes,
      questionPool: info.pool,
      currentWeek: info.currentWeek,
      assignments,
      today,
      count: 9,
      flashcardsToLearn: flash,
      pendingNew: round === 1 ? pendingNew : []
    }, round);
  }, [active, info, daily, qmProg, progressItems, round, today, weekId]);
  useDlE(() => {
    if (built && built.created) update(() => built.daily);
  }, [built && built.created, round, today, weekId]);

  /* 🔁 綜合複習：只出「其他週」已經到期的單字（今天的練習不會出現的那些）。不領星星、不影響簽到。 */
  var MIX = 90;
  var mixIds = useDlM(() => {
    if (!info) return [];
    var endT = DC.endOfDay(Date.now());
    var all = new Set(info.poolAll.map(q => q.skillId));
    return Object.keys(daily.skills).filter(id => !info.ids.has(id) && all.has(id) && DC.normalizeSkill(daily.skills[id], id).nextReviewAt && DC.normalizeSkill(daily.skills[id], id).nextReviewAt <= endT);
  }, [info, daily]);
  var mixBuilt = useDlM(() => {
    if (!mixOpen || !info) return null;
    var sk = pick(daily.skills, id => !info.ids.has(id));
    return DS.ensureSession(daily, {
      weekId: '',
      seedKey: uid + '|mix',
      skillProgress: sk,
      mistakes: [],
      questionPool: info.poolAll.filter(q => !info.ids.has(q.skillId)),
      currentWeek: [],
      assignments: [],
      today,
      count: 9,
      flashcardsToLearn: []
    }, MIX);
  }, [mixOpen, info, daily, today]);
  useDlE(() => {
    if (mixBuilt && mixBuilt.created) update(() => mixBuilt.daily);
  }, [mixBuilt && mixBuilt.created]);

  /* 完成第 1 輪 → 點亮簽到（同一天只會寫一次；老師預覽不寫）。回傳給完成畫面顯示 */
  var onFinish = async session => {
    if ((session.round || 1) > 1 || !live || !user) return {
      lit: false,
      alreadyLit: false
    };
    var ev = DC.evaluateDailyCompletion({
      session: {
        ...session,
        completed: true
      },
      checkinDates: checkin && checkin.dates,
      today
    });
    if (!ev.light) return {
      lit: false,
      alreadyLit: ev.alreadyLit
    };
    await window.checkInToday(user.uid, user.displayName || '', user.email || '');
    return {
      lit: true,
      alreadyLit: false
    };
  };
  var hasToday = !!(built && built.session && (built.session.questionIds.length || (built.session.flashcards || []).length));
  useDlE(() => {
    window.dispatchEvent(new CustomEvent('alans-daily-avail', {
      detail: live && hasToday
    }));
    return () => window.dispatchEvent(new CustomEvent('alans-daily-avail', {
      detail: false
    }));
  }, [hasToday, live]);
  useDlE(() => {
    var h = () => setOpen(true);
    window.addEventListener('alans-daily-open', h);
    return () => window.removeEventListener('alans-daily-open', h);
  }, []);
  /* 完成一整份老師指定的任務（今天）也算——只在簽到已改成「完成才點亮」時才幫忙點亮，之前照舊 */
  var hwToday = useDlM(() => Object.keys(qmProg || {}).some(k => {
    var v = qmProg[k];
    return v && v.done && v.ts && DC.dayKey(v.ts) === today;
  }), [qmProg, today]);
  useDlE(() => {
    if (!lockActive || !live || !user || !hwToday) return;
    var ev = DC.evaluateDailyCompletion({
      session: null,
      checkinDates: checkin && checkin.dates,
      today,
      homeworkDoneToday: true
    });
    if (ev.light && window.checkInToday) window.checkInToday(user.uid, user.displayName || '', user.email || '').catch(() => {});
  }, [lockActive, hwToday, checkin]);
  var nextRound = () => {
    var r = 1;
    for (;;) {
      var x = DS.getSession(dailyRef.current, today, r);
      if (x && x.completed) r++;else return r;
    }
  };
  var s = built && built.session;
  if (!built || built.mismatch || !s || !s.questionIds.length && !(s.flashcards || []).length) return /*#__PURE__*/React.createElement(React.Fragment, null, children);
  var sess = DS.getSession(daily, today, round) || s;
  var ans = Object.keys(sess.results || {}).length;
  var r1 = DS.getSession(daily, today, 1);
  var finished = !!sess.completed;
  var todayDone = !!(r1 && r1.completed);
  var sections = (s.sections || []).map(x => x.kind === 'flashcard' ? `看 ${x.count} 個新單字` : `${x.title} ${x.count} 題`).join('・');
  var mixSess = mixOpen && mixBuilt ? DS.getSession(daily, today, MIX) || mixBuilt.session : null;
  var playing = mixSess || sess;
  return /*#__PURE__*/React.createElement("div", {
    className: "dl-lobby"
  }, /*#__PURE__*/React.createElement("div", {
    className: 'dl-card' + (todayDone ? ' done' : '')
  }, /*#__PURE__*/React.createElement("div", {
    className: "dl-card-main"
  }, /*#__PURE__*/React.createElement("div", {
    className: "dl-card-t"
  }, todayDone && round === 1 ? '✅ 今天的練習完成了' : '📅 今天的練習', isTeacher && /*#__PURE__*/React.createElement("em", null, "\uFF08\u8001\u5E2B\u9810\u89BD\u30FB\u53EA\u5B58\u9019\u53F0\u96FB\u8166\uFF09")), /*#__PURE__*/React.createElement("div", {
    className: "dl-card-s"
  }, "\u7D04 ", s.estimatedMinutes, " \u5206\u9418\u30FB\u5171 ", s.questionIds.length, " \u984C", round > 1 ? `（第 ${round} 輪）` : '', sections ? `　${sections}` : '')), /*#__PURE__*/React.createElement("button", {
    className: "dl-start",
    onClick: () => {
      if (Date.now() - mountedAt.current < 800) return;
      setMixOpen(false);
      setOpen(true);
    }
  }, "   ", finished ? round > 1 ? '看結果' : '看今天的結果' : ans ? `繼續今天的練習（${ans}/${s.questionIds.length}）` : '開始今天的練習'), todayDone && /*#__PURE__*/React.createElement("button", {
    className: "dl-more",
    onClick: () => {
      setMixOpen(false);
      setRound(nextRound());
      setOpen(true);
    }
  }, "\u518D\u7DF4\u4E00\u8F2A")), testMode && /*#__PURE__*/React.createElement("div", {
    className: "dl-test"
  }, "\uD83E\uDDEA \u6E2C\u8A66\uFF1A", /*#__PURE__*/React.createElement("button", {
    className: "dl-toggle",
    disabled: resetting,
    onClick: () => resetToday(false)
  }, "\u91CD\u7F6E\u4ECA\u5929\u7684\u7DF4\u7FD2"), "\u30FB", /*#__PURE__*/React.createElement("button", {
    className: "dl-toggle",
    disabled: resetting,
    onClick: () => resetToday(true)
  }, "\u91CD\u7F6E\u4ECA\u5929\uFF0B\u672C\u9031\u55AE\u5B57\u5361\u9032\u5EA6")), mixIds.length > 0 && /*#__PURE__*/React.createElement("button", {
    className: "dl-mix",
    onClick: () => {
      setMixOpen(true);
      setOpen(true);
    }
  }, "\uD83D\uDD01 \u7D9C\u5408\u8907\u7FD2\uFF1A\u4E4B\u524D\u5E7E\u9031\u6709 ", mixIds.length, " \u500B\u5B57\u8A72\u8907\u7FD2\u4E86"), children && /*#__PURE__*/React.createElement("button", {
    className: "dl-toggle",
    onClick: () => setShowAll(v => !v)
  }, showAll ? '收起 ▴' : '查看全部老師指定任務 ▾'), showAll && /*#__PURE__*/React.createElement("div", {
    className: "dl-all"
  }, children), open && playing && ReactDOM.createPortal(
  /*#__PURE__*/
  /* ⚠ 放到 body：大廳裡的層疊順序比頂端列低，不搬出去頂端列會蓋在作答畫面上 */
  React.createElement(DailyPlayer, {
    key: (mixSess ? 'm' : 'r') + round,
    session: playing,
    pool: mixSess ? info.poolAll : info.pool,
    groups: info.groupsAll,
    weeks: weeks,
    daily: daily,
    onUpdate: update,
    isTeacher: isTeacher,
    live: live,
    onFinish: onFinish,
    onClose: act => {
      setOpen(false);
      setMixOpen(false);
      if (act === 'again') {
        setRound(nextRound());
        setTimeout(() => setOpen(true), 60);
      }
    }
  }), document.body));
}

/* ══ v792 🔁 錯題複習（Alan 2026-12-12：今日任務做完之後「複習做錯的題目」）══════════════
   大廳最上面的 TodayPlan 點了才載入這支檔案、才掛上這個元件。
   • 只出「做錯過的」和「到了該複習的」——不混老師作業、本週新內容、確認題、挑戰題。
   • 範圍：正在看的這一週往前 8 週（題目池同 DailyLobby 的綜合複習）。
   • 存法跟今天的練習一樣（progress/{uid}.daily；老師只存本機）。round 80～89＝錯題複習，不領星星、不影響簽到。 */
var DL_MIS = 80;
function DailyMistakeReview({
  user,
  isTeacher,
  weeks,
  weekOrder,
  weekId,
  progressItems,
  cloudDaily,
  onClose
}) {
  var DC = window.DailyCore,
    DP = window.DailyPool,
    DS = window.DailyStore;
  var uid = user && user.uid || 'anon';
  var live = !isTeacher;
  var [daily, setDaily] = useDl(() => DS.loadLocal(uid));
  var dailyRef = useDlR(daily);
  var cloudRef = useDlR(DS.emptyDaily());
  var timer = useDlR(0);
  var today = useDlM(() => DC.dayKey(Date.now()), []);
  var flush = () => {
    if (!live || !window.firebase || !user) return;
    var local = dailyRef.current;
    DS.saveCloud({
      db: window.firebase.firestore(),
      FieldValue: window.firebase.firestore.FieldValue,
      uid,
      cloud: cloudRef.current,
      local
    }).then(r => {
      if (r && r.written) cloudRef.current = local;
    }).catch(e => console.warn('daily save', e));
  };
  var update = fn => {
    var next = DS.pruneDaily(fn(dailyRef.current), {
      now: Date.now()
    });
    dailyRef.current = next;
    setDaily(next);
    DS.saveLocal(uid, next);
    if (live) {
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 800);
    }
  };
  useDlE(() => () => {
    clearTimeout(timer.current);
    flush();
  }, []);
  useDlE(() => {
    if (cloudDaily === undefined || cloudDaily === null) return;
    cloudRef.current = DS.normalizeDaily(cloudDaily);
    var m = DS.mergeDaily(dailyRef.current, cloudDaily);
    dailyRef.current = m;
    setDaily(m);
    DS.saveLocal(uid, m);
  }, [cloudDaily]);
  var pool = useDlM(() => DP.buildQuestionPool({
    weeks,
    weekOrder,
    currentWeekId: weekId
  }), [weeks, weekOrder, weekId]);
  var groups = useDlM(() => DP.flashcardGroups({
    weeks,
    weekOrder,
    currentWeekId: weekId
  }), [weeks, weekOrder, weekId]);
  var [round, setRound] = useDl(() => {
    for (var r = DL_MIS; r < DL_MIS + 9; r++) {
      var s = DS.getSession(daily, today, r);
      if (!s || !s.completed) return r;
    }
    return DL_MIS + 9;
  });
  var built = useDlM(() => {
    if (!pool.length) return null;
    var ids = new Set(pool.map(q => q.skillId));
    var endT = DC.endOfDay(Date.now());
    var mistakes = DP.mistakeSkills({
      progressItems: progressItems || {},
      pool
    });
    /* 只把「需要加強」或「到期」的知識點交給選題——其他熟練的字不會被拿去當確認題湊數 */
    var sk = {};
    Object.keys(daily.skills || {}).forEach(id => {
      if (!ids.has(id)) return;
      var s = DC.normalizeSkill(daily.skills[id], id);
      if (s.needsSupport || s.nextReviewAt && s.nextReviewAt <= endT) sk[id] = daily.skills[id];
    });
    if (!mistakes.length && !Object.keys(sk).length) return {
      empty: true
    };
    return DS.ensureSession(daily, {
      weekId: '',
      seedKey: uid + '|mis',
      skillProgress: sk,
      mistakes,
      questionPool: pool,
      currentWeek: [],
      assignments: [],
      today,
      count: 9,
      flashcardsToLearn: [],
      quotas: {
        main: 0,
        review: 1,
        confirm: 0,
        challenge: 0
      }
    }, round);
  }, [pool, daily, progressItems, round, today]);
  useDlE(() => {
    if (built && built.created) update(() => built.daily);
  }, [built && built.created, round]);
  var shell = body => ReactDOM.createPortal(/*#__PURE__*/React.createElement("div", {
    className: "dl-ov"
  }, /*#__PURE__*/React.createElement("div", {
    className: "dl-panel dl-done"
  }, body)), document.body);
  if (!built || built.empty || !built.session || !built.session.questionIds.length) {
    return shell(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: "dl-big"
    }, "\uD83C\uDF89"), /*#__PURE__*/React.createElement("h2", null, "\u76EE\u524D\u6C92\u6709\u8981\u8907\u7FD2\u7684\u932F\u984C"), /*#__PURE__*/React.createElement("div", {
      className: "dl-reward dl-note"
    }, "\u505A\u932F\u7684\u984C\u76EE\u3001\u5230\u4E86\u8A72\u8907\u7FD2\u7684\u55AE\u5B57\u6703\u81EA\u52D5\u6536\u96C6\u5230\u9019\u88E1\u3002"), /*#__PURE__*/React.createElement("div", {
      className: "dl-acts"
    }, /*#__PURE__*/React.createElement("button", {
      className: "dl-btn primary",
      onClick: onClose
    }, "\u56DE\u5927\u5EF3"))));
  }
  var sess = DS.getSession(daily, today, round) || built.session;
  return ReactDOM.createPortal(/*#__PURE__*/React.createElement(DailyPlayer, {
    key: 'mis' + round,
    session: sess,
    pool: pool,
    groups: groups,
    weeks: weeks,
    daily: daily,
    onUpdate: update,
    isTeacher: isTeacher,
    live: live,
    kind: "mistake",
    onFinish: () => Promise.resolve({
      lit: false,
      alreadyLit: false
    }),
    onClose: act => {
      if (act === 'again' && round < DL_MIS + 9) setRound(round + 1);else onClose();
    }
  }), document.body);
}
Object.assign(window, {
  DailyLobby,
  DailyPlayer,
  DailyMistakeReview
});