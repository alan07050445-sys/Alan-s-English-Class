// components-dashboard.jsx — Teacher class-report panel

const { useState: useDash, useEffect: useDashE, useMemo: useDashM } = React;

/* ── Weekly Report Modal (single student) ─────────────── */
function WeeklyReportModal({ student, weeks, weekOrder, initialWeekId, onClose }) {
  const [selWeekId, setSelWeekId] = useDash(() =>
    initialWeekId || (weekOrder && weekOrder.length > 0 ? weekOrder[weekOrder.length - 1] : null)
  );
  const [copied, setCopied] = useDash(false);
  const [note, setNote] = useDash('');

  const report = useDashM(() =>
    window.buildWeeklyReport(student, weeks, weekOrder, { weekId: selWeekId }),
    [student, weeks, weekOrder, selWeekId]
  );
  const name = friendlyName(student);
  const textReport = useDashM(() => window.formatReportAsText(report, name), [report, name]);

  const handleCopy = () => {
    navigator.clipboard.writeText(textReport).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }).catch(() => {});
  };

  const openVisual = () => {
    if (!window.buildReportHTML) return;
    const html = window.buildReportHTML(report, name, note);
    const w = window.open('', '_blank');
    if (w) { w.document.open(); w.document.write(html); w.document.close(); }
  };

  return (
    <div className="report-modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="report-modal">
        <div className="report-modal-head">
          <h3 className="report-modal-title">📋 學習週報 — {name}</h3>
          <button className="icon-btn" onClick={onClose}><window.Icon name="close" size={16}/></button>
        </div>
        <div className="report-modal-controls">
          <label className="report-week-label">週次</label>
          <select className="report-week-select" value={selWeekId || ''} onChange={e => setSelWeekId(e.target.value)}>
            {(weekOrder || []).slice().reverse().map(wid => (
              <option key={wid} value={wid}>
                {weeks[wid]?.label || wid}{weeks[wid]?.dateRange ? `  (${weeks[wid].dateRange})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="report-note-field">
          <label className="report-week-label">老師的話（會出現在圖文週報，可留空）</label>
          <textarea
            className="report-note-input"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="例如：語桐這週單字進步很多，文法的第三人稱單數再多練習就更穩了！"
            rows={3}
          />
        </div>
        <button className="report-visual-btn" onClick={openVisual}>
          🖼️ 開啟圖文週報（給家長 · 截圖傳 LINE）
        </button>
        <div className="report-preview">
          <pre className="report-preview-text">{textReport}</pre>
        </div>
        <button className={`report-copy-btn${copied ? ' copied' : ''}`} onClick={handleCopy}>
          {copied ? '已複製 ✓' : '📋 複製文字版（貼到 LINE）'}
        </button>
      </div>
    </div>
  );
}

/* ── All-Class Report Modal ────────────────────────────── */
function AllClassReportModal({ students, weeks, weekOrder, weeksFor, dataFor, initialWeekId, onClose }) {
  const [selWeekId, setSelWeekId] = useDash(() =>
    initialWeekId || (weekOrder && weekOrder.length > 0 ? weekOrder[weekOrder.length - 1] : null)
  );
  const [copied, setCopied] = useDash(false);

  const allText = useDashM(() => {
    if (!selWeekId || !students.length) return '尚無學生資料。';
    return students.map(s => {
      // v434：各年級各一份作業——用這位學生自己年級的那一份（週次自動對應）
      const d = (dataFor && dataFor(s)) || { weeks: weeksFor ? weeksFor(s) : weeks, order: weekOrder, weekId: selWeekId };
      const r = window.buildWeeklyReport(s, d.weeks, d.order, { weekId: d.weekId || selWeekId });
      return window.formatReportAsText(r, friendlyName(s));
    }).join('\n\n' + '－'.repeat(28) + '\n\n');
  }, [students, weeks, weekOrder, selWeekId, weeksFor, dataFor]);

  const handleCopy = () => {
    navigator.clipboard.writeText(allText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }).catch(() => {});
  };

  return (
    <div className="report-modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="report-modal report-modal-wide">
        <div className="report-modal-head">
          <h3 className="report-modal-title">📋 全班週報</h3>
          <button className="icon-btn" onClick={onClose}><window.Icon name="close" size={16}/></button>
        </div>
        <div className="report-modal-controls">
          <label className="report-week-label">週次</label>
          <select className="report-week-select" value={selWeekId || ''} onChange={e => setSelWeekId(e.target.value)}>
            {(weekOrder || []).slice().reverse().map(wid => (
              <option key={wid} value={wid}>
                {weeks[wid]?.label || wid}{weeks[wid]?.dateRange ? `  (${weeks[wid].dateRange})` : ''}
              </option>
            ))}
          </select>
          <span className="report-student-count">{students.length} 位學生</span>
        </div>
        <div className="report-preview report-preview-tall">
          <pre className="report-preview-text">{allText}</pre>
        </div>
        <button className={`report-copy-btn${copied ? ' copied' : ''}`} onClick={handleCopy}>
          {copied ? '已複製 ✓' : '📋 複製全班週報'}
        </button>
      </div>
    </div>
  );
}

/* ── Class week overview (traffic-light, at-a-glance) ──── */
const CWO_CATS = [
  { id: 'vocab',   short: '單字' },
  { id: 'grammar', short: '文法' },
  { id: 'word',    short: '字根' },
  { id: 'reading', short: '閱讀' },
];
function ClassWeekOverview({ students, weeks, weekOrder, weeksFor, dataFor, currentGrade, onSelect, selWeekId, setSelWeekId }) {
  // v251: selWeekId 由 TeacherDashboard 統一管理（進學生詳情返回不再重置、預設=今天所在週）
  // v307 (Finding 6): 預設篩選＝目前載入的年級——KPI 平均、燈號只算本年級，跨年級不再假紅字（可切「全部」看全校）
  const [gradeFilter, setGradeFilter] = useDash(currentGrade || 'all'); // v237: 年級篩選
  const [q, setQ] = useDash('');                         // v237: 學生搜尋
  const [notifyOpen, setNotifyOpen] = useDash(false);    // v294: 家長通知文字視窗
  const [notifyText, setNotifyText] = useDash('');
  const [notifyCopied, setNotifyCopied] = useDash(false);

  // v294: 一鍵產生「本週作業」LINE 通知文字——列出本週 📌 作業＋截止日＋練習連結
  const SITE_URL = 'https://alan07050445-sys.github.io/Alan-s-English-Class/';
  const buildNotifyText = () => {
    const wk = weeks[selWeekId];
    if (!wk) return '';
    const label = wk.label || selWeekId;
    const hw = wk.homework || {};
    const byId = {};
    Object.values(wk.items || {}).forEach(arr => (arr || []).forEach(it => { byId[it.id] = it; }));
    const fmtDue = (d) => { try { const x = new Date(d + 'T00:00:00'); return `${x.getMonth() + 1}/${x.getDate()}`; } catch (e) { return d; } };
    const lines = Object.keys(hw).map(id => {
      const it = byId[id];
      const due = hw[id] && hw[id].dueDate ? `（截止 ${fmtDue(hw[id].dueDate)}）` : '';
      return `・${(it && it.title) || id}${due}`;
    });
    const head = `📚 ${label} 本週作業來囉！`;
    const body = lines.length ? lines.join('\n') : '本週練習已更新，快來看看！';
    const note = (wk.parentNote || '').trim();
    return [head, '', body, note ? '\n' + note : '', '', `👉 開始練習：${SITE_URL}`, '（登入後點「進入課程」就看得到囉～）'].filter(x => x !== undefined).join('\n');
  };
  const openNotify = () => { setNotifyText(buildNotifyText()); setNotifyCopied(false); setNotifyOpen(true); };
  const copyNotify = () => { navigator.clipboard.writeText(notifyText).then(() => { setNotifyCopied(true); setTimeout(() => setNotifyCopied(false), 2200); }).catch(() => {}); };
  const sendViaLine = () => { window.open('https://line.me/R/msg/text/?' + encodeURIComponent(notifyText), '_blank', 'noopener'); };

  const rows = useDashM(() => {
    if (!selWeekId) return [];
    return students.map(s => {
      /* v434：用「這位學生自己年級」的作業與同一週（id 規則見 TeacherDashboard 的 weekIdForGrade） */
      const d = (dataFor && dataFor(s)) || { weeks: weeksFor ? weeksFor(s) : weeks, order: weekOrder, weekId: selWeekId, ok: true };
      /* ⚠ weekId 給 null 的話 buildWeeklyReport 會退回「那個年級的最後一週」（見 data.js），
         那是別週的資料——這裡改用一個一定不存在的 id，讓它乾乾淨淨回空的（那一列會灰掉）。 */
      const r = window.buildWeeklyReport(s, d.weeks, d.order, { weekId: d.weekId || '__no_week__' }); // v238: 暑假=只算派給他的
      const catMap = {};
      (window.CATEGORIES || []).forEach(c => { catMap[c.titleZh] = { done: 0, total: 0 }; });
      r.completed.forEach(x => { if (catMap[x.cat]) { catMap[x.cat].done++; catMap[x.cat].total++; } });
      r.pending.forEach(x => { if (catMap[x.cat]) { catMap[x.cat].total++; } });
      const done = r.completed.length, total = r.totalItems;
      // v266: 待批改——這週已交照片但還沒給分的上傳作業數；v307(F10): 也算「本週有沒有已過期的作業」
      const wk = d.weeks[d.weekId];
      let pendingGrade = 0, anyPastDue = false;
      if (wk) {
        const hw = wk.homework || {};
        const now = Date.now();
        anyPastDue = Object.keys(hw).some(id => {
          const dd = hw[id] && hw[id].dueDate;
          if (!dd) return false;
          const d = new Date(dd + 'T23:59:59');
          return !isNaN(d.getTime()) && d.getTime() < now;
        });
        (window.CATEGORIES || []).forEach(c => ((wk.items || {})[c.id] || []).forEach(it => {
          const its2 = s.items || {};
          const pr = its2[`${d.weekId}_${it.id}`] || its2[it.id] ||
            its2[Object.keys(its2).find(k => k.endsWith('_' + it.id)) || ''] || null;
          if (pr && pr.files && pr.files.length && pr.score == null) pendingGrade++;
        }));
      }
      // v307 (F10): 燈號納入截止日——還沒到期又沒人開始＝中性 wait（不再每週一整面假紅）；過期未完成才紅
      const status = total === 0 ? 'none' : (done === 0 ? (anyPastDue ? 'red' : 'wait') : (r.completionRate >= 80 ? 'green' : 'yellow'));
      const cats = (window.CATEGORIES || []).map((c, i) => {
        const m = catMap[c.titleZh] || { done: 0, total: 0 };
        const st = m.total === 0 ? 'none' : (m.done === 0 ? (anyPastDue ? 'red' : 'wait') : (m.done >= m.total ? 'green' : 'yellow'));
        return { short: (CWO_CATS[i] || {}).short || c.titleZh, ...m, st };
      });
      return { s, name: friendlyName(s), grade: window.gradeFromEmail(s.email), done, total, pct: r.completionRate, avg: r.avgScore, status, cats, last: s.updatedAt, late: r.lateCount || 0, pendingGrade, noData: !d.ok };
    });
  }, [students, weeks, weekOrder, selWeekId, weeksFor, dataFor]);

  const orderRank = { red: 0, yellow: 1, wait: 2, none: 3, green: 4 };
  const sorted = useDashM(() =>
    [...rows].sort((a, b) =>
      (orderRank[a.status] - orderRank[b.status]) || (a.pct - b.pct) || a.name.localeCompare(b.name)
    ), [rows]);

  // v237: 年級篩選 + 搜尋（KPI 跟著篩選後的名單計算）
  const gradeChips = useDashM(() => {
    const present = new Set(rows.map(r => r.grade).filter(Boolean));
    const chips = ['all', ...['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].filter(g => present.has(g))];
    if (rows.some(r => !r.grade)) chips.push('other');
    return chips;
  }, [rows]);
  const shown = useDashM(() => sorted.filter(r =>
    (gradeFilter === 'all' || (gradeFilter === 'other' ? !r.grade : r.grade === gradeFilter)) &&
    (!q.trim() || (r.name + ' ' + (r.s.email || '')).toLowerCase().includes(q.trim().toLowerCase()))
  ), [sorted, gradeFilter, q]);

  /* v307 (F6) 當時是「不是目前這一班就灰掉、不算平均」——那時後台只載入一個年級，別班學生會假裝 0 完成。
     v434 之後每位學生都用自己年級的作業算，所以不用再灰；只有「那個年級這一週真的讀不到」才灰。 */
  const isOffGrade = (r) => !!r.noData;

  const sum = useDashM(() => {
    let green = 0, yellow = 0, red = 0, none = 0, sp = 0, n = 0;
    shown.forEach(r => {
      if (r.status === 'green') green++; else if (r.status === 'yellow') yellow++;
      else if (r.status === 'red') red++; else none++;
      if (r.total > 0 && !isOffGrade(r)) { sp += r.pct; n++; }
    });
    // v434：「本週 N 項練習」跟著現在篩選的名單走（切到 G6 就顯示 G6 這一週有幾項）
    return { green, yellow, red, none, avgPct: n ? Math.round(sp / n) : 0,
             items: (shown.length ? shown : rows).reduce((m, r) => Math.max(m, r.total), 0) };
  }, [shown, rows, gradeFilter, currentGrade]);

  const fmtLast = (t) => {
    if (!t) return '—';
    const days = Math.floor((Date.now() - t) / 86400000);
    return days <= 0 ? '今天' : days === 1 ? '昨天' : days < 7 ? `${days} 天前`
      : new Date(t).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' });
  };

  const exportCsv = () => {
    const head = ['姓名', 'Email', '年級', '完成', '總數', '完成率%', '平均分', '補交', '最後活動'];
    const lines = shown.map(r => [r.name, r.s.email || '', r.grade ? r.grade.toUpperCase() : '',
      r.done, r.total, r.pct, r.avg != null ? r.avg : '', r.late || 0, r.last ? new Date(r.last).toLocaleDateString('zh-TW') : '']);
    const csv = '\uFEFF' + [head, ...lines].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const aEl = document.createElement('a');
    aEl.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    aEl.download = `班級總覽_${(weeks[selWeekId] && weeks[selWeekId].label) || selWeekId || ''}.csv`;
    document.body.appendChild(aEl); aEl.click(); aEl.remove();
  };

  return (
    <div className="cwo">
      <div className="cwo-controls">
        <label className="report-week-label">週次</label>
        <select className="report-week-select" value={selWeekId || ''} onChange={e => setSelWeekId(e.target.value)}>
          {(weekOrder || []).slice().reverse().map(wid => (
            <option key={wid} value={wid}>
              {weeks[wid]?.label || wid}{weeks[wid]?.dateRange ? `  (${weeks[wid].dateRange})` : ''}
            </option>
          ))}
        </select>
        <span className="cwo-itemcount">本週 {sum.items} 項練習</span>
        {gradeChips.length > 2 && (
          <div className="cwo-fchips">
            {gradeChips.map(g => (
              <button key={g} className={`cwo-fchip${gradeFilter === g ? ' on' : ''}`} onClick={() => setGradeFilter(g)}>
                {g === 'all' ? '全部' : g === 'other' ? '其他' : g.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        <input className="cwo-search" placeholder="🔍 搜尋學生…" value={q} onChange={e => setQ(e.target.value)}/>
        <button className="cwo-export" onClick={exportCsv} title="下載目前名單的 CSV（Excel 可開）">⬇ CSV</button>
        <button className="cwo-notify" onClick={openNotify} title="產生本週作業的 LINE 通知文字，貼到班級群組送出">📣 通知家長</button>
      </div>

      {/* v294: 家長通知文字——LINE 一鍵傳送 / 複製 */}
      {notifyOpen && (
        <div className="nt-overlay" onClick={() => setNotifyOpen(false)}>
          <div className="nt-modal" onClick={e => e.stopPropagation()}>
            <div className="nt-head">
              <div className="nt-title">📣 本週作業通知</div>
              <button className="nt-x" onClick={() => setNotifyOpen(false)} aria-label="關閉">✕</button>
            </div>
            <div className="nt-sub">貼到班級 LINE 群組送出，家長小孩就會看到。內容可以直接改。</div>
            <textarea className="nt-text" value={notifyText} onChange={e => setNotifyText(e.target.value)} rows={10}/>
            <div className="nt-actions">
              <button className="nt-line" onClick={sendViaLine}>用 LINE 傳送 →</button>
              <button className="nt-copy" onClick={copyNotify}>{notifyCopied ? '✓ 已複製' : '複製文字'}</button>
            </div>
            <div className="nt-hint">💡「用 LINE 傳送」會打開 LINE 讓你選要貼到哪個群組；電腦上若沒反應，改用「複製文字」再自己貼。</div>
          </div>
        </div>
      )}

      <div className="cwo-summary">
        <div className="cwo-stat cwo-stat-big">
          <div className="cwo-stat-num">{sum.avgPct}%</div>
          <div className="cwo-stat-label">全班平均完成率</div>
        </div>
        <div className="cwo-stat st-green"><div className="cwo-stat-num">{sum.green}</div><div className="cwo-stat-label">🟢 完成</div></div>
        <div className="cwo-stat st-yellow"><div className="cwo-stat-num">{sum.yellow}</div><div className="cwo-stat-label">🟡 進行中</div></div>
        <div className="cwo-stat st-red"><div className="cwo-stat-num">{sum.red}</div><div className="cwo-stat-label">🔴 未開始</div></div>
      </div>

      {students.length === 0 ? (
        <div className="dt-empty">
          <p>還沒有學生資料</p>
          <p className="dt-empty-hint">學生用 Google 帳號登入並完成題目後，就會出現在這裡。</p>
        </div>
      ) : (
        <div className="cwo-list">
          {shown.map(r => (
            <div key={r.s.uid} className={`cwo-row st-${r.status}${isOffGrade(r) ? ' cwo-off-grade' : ''}`} onClick={() => onSelect(r.s)} title={isOffGrade(r) ? '此學生屬於其他年級，本頁未載入該年級課程，數據僅供參考' : '點擊查看詳情與週報'}>
              <span className={`cwo-light st-${r.status}`}/>
              <div className="cwo-name-wrap">
                <span className="cwo-name">{r.name}{r.grade && <span className="dash-grade">{r.grade.toUpperCase()}</span>}{isOffGrade(r) && <span className="cwo-offgrade-note" title="切到該年級教室才看得到真實進度">· 此年級課程未載入</span>}{r.late > 0 && <span className="cwo-late" title="截止日之後才完成的項目數">⏰ {r.late} 補交</span>}{r.pendingGrade > 0 && <span className="cwo-grading" title="已交作業照片、等你批改">⏳ {r.pendingGrade} 待批改</span>}</span>
                <span className="cwo-email">{r.s.email || ''}</span>
              </div>
              <div className="cwo-prog">
                <div className="cwo-prog-top">
                  <span className="cwo-count">{r.done}/{r.total}</span>
                  <span className="cwo-pct">{r.pct}%</span>
                </div>
                <div className="cwo-bar"><div className={`cwo-bar-fill st-${r.status}`} style={{ width: r.pct + '%' }}/></div>
              </div>
              <div className="cwo-cats">
                {r.cats.map((c, i) => (
                  <span key={i} className={`cwo-cat st-${c.st}`} title={`${c.short} ${c.done}/${c.total}`}>{c.short}</span>
                ))}
              </div>
              <span className="cwo-avg">{r.avg != null ? r.avg + '分' : '—'}</span>
              <span className="cwo-last">{fmtLast(r.last)}</span>
            </div>
          ))}
        </div>
      )}
      <p className="cwo-hint">依「需要關注」排序：未開始 → 進行中 → 完成。點任一位學生可看詳情並產生家長週報。</p>
    </div>
  );
}

/* ── Detect Firebase-UID-like strings (28 chars [A-Za-z0-9]) ── */
function isUid(str) {
  return !str || /^[A-Za-z0-9]{20,}$/.test(str.trim());
}
function friendlyName(s) {
  if (!isUid(s.name)) return s.name;
  // Fall back to email prefix, then "未命名學生"
  return s.email ? s.email.split('@')[0] : '未命名學生';
}

/* ── v251 週次工具：解析 "Jul 1 – Jul 5" 日期區間、找「今天所在的週」 ── */
function _dashParseRange(dr) {
  if (!dr) return null;
  const parts = String(dr).split(/[–—]|-(?= )/).map(x => x.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const yr = new Date().getFullYear();
  const start = new Date(parts[0] + ' ' + yr);
  const end = new Date(parts[1] + ' ' + yr);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;
  end.setHours(23, 59, 59, 999);
  return { start, end };
}
/* v434：同一週在各年級的 id 只差前綴（G3「2026F-W02」、G4「g4-2026F-W02」）。
   先照規則猜，猜不到就用「日期區間一樣」的那一週，再不行就回 null＝這個年級沒有這一週
   （後台會把那一列灰掉，而不是假裝他一題都沒做）。 */
function dashWeekIdForGrade(gd, srcWeeks, g, wid) {
  if (!gd || !gd.order || !gd.order.length || !wid) return null;
  const bare = String(wid).replace(/^g\d-/, '');
  const guess = (g === 'g3') ? bare : `${g}-${bare}`;
  if (gd.order.indexOf(guess) >= 0) return guess;
  if (gd.order.indexOf(wid) >= 0) return wid;
  const src = (srcWeeks || {})[wid];
  const dr = src && src.dateRange;
  if (dr && dr !== '—') {
    const hit = gd.order.find(id => gd.weeks[id] && gd.weeks[id].dateRange === dr);
    if (hit) return hit;
  }
  return null;
}
function dashCurrentWeekId(weeks, order) {
  const now = new Date();
  let lastStarted = null;
  for (const wid of (order || [])) {
    const r = _dashParseRange(weeks[wid] && weeks[wid].dateRange);
    if (!r) continue;
    if (now >= r.start && now <= r.end) return wid;
    if (r.start <= now) lastStarted = wid;
  }
  return lastStarted || (order && order.length ? order[order.length - 1] : null);
}

/* ── 暑假發派（v251：週次 × 單元×學生 勾選矩陣——一眼看全班、整列批次發派）──── */
function SummerAdmin() {
  const [roster, setRoster] = useDash([]);
  const [meta, setMeta]     = useDash({ students: {} });
  const [lib, setLib]       = useDash({ weeks: null, order: [] });
  const [sfx, setSfx]       = useDash(null);   // 當前週 suffix（SW01…）
  const [err, setErr]       = useDash(null);
  const [busy, setBusy]     = useDash(false);

  useDashE(() => window.subscribeRoster(setRoster, () => setErr('讀取名單失敗')), []);
  useDashE(() => (window.subscribeSummerMeta ? window.subscribeSummerMeta(setMeta, () => setErr('讀取暑假設定失敗')) : undefined), []);
  useDashE(() => {
    if (!window.summerApi) return;
    return window.summerApi(window.SUMMER_LIB || 'sl')
      .subscribe((w, o) => setLib({ weeks: w, order: o }), () => setErr('讀取題庫失敗'));
  }, []);

  // v358: 存檔紀錄（誰／什麼時候／幾題）——這次事故查不出是誰寫的，以後查得到
  const [audit, setAudit] = useDash([]);
  const [auditOpen, setAuditOpen] = useDash(false);
  useDashE(() => (window.subscribeSummerLibAudit ? window.subscribeSummerLibAudit(setAudit, () => {}) : undefined), []);

  // v355: 這台裝置開機當下的題庫快照——雲端被寫空時可以從這裡還原
  const boot = (window.summerLibBoot ? window.summerLibBoot() : { count: 0 });
  const cloudN = lib.weeks
    ? Object.values(lib.weeks).reduce((n, wk) => n + Object.values((wk || {}).items || {}).reduce((m, a) => m + ((a && a.length) || 0), 0), 0)
    : null;
  // v356: 這台裝置能補回幾個「雲端沒有的」單元（老師機／學生機都算，可以一台一台累積）
  const merged = (lib.weeks && window.mergeSummerLibFromBoot) ? window.mergeSummerLibFromBoot(lib.weeks) : { added: 0 };
  const canRestore = merged.added > 0;
  const doRestore = async () => {
    if (!confirm(
      `這台裝置上找到 ${merged.added} 個雲端沒有的單元，要加回題庫嗎？\n\n` +
      `雲端目前：${cloudN} 個單元 → 還原後：${cloudN + merged.added} 個\n` +
      (boot.meCount > 0 ? `（其中 ${boot.meCount} 個來自這台裝置的學生帳號快取）\n` : '') +
      `\n只會「新增」缺少的單元，不會刪掉雲端已經有的。發派清單不受影響。\n` +
      `可以在不同裝置重複做，一台一台把內容補齊。`
    )) return;
    setBusy(true);
    try {
      await window.summerApi(window.SUMMER_LIB || 'sl').forceSaveWeeks(merged.weeks);
      alert(`✅ 已加回 ${merged.added} 個單元。請重新整理看看。`);
    } catch (e) { alert('還原失敗：' + ((e && e.message) || e)); }
    setBusy(false);
  };

  const suffixes = window.SUMMER_WEEK_SUFFIXES || [];
  const cats     = window.SUMMER_CATEGORIES || [];
  const active   = roster.filter(st => st.active !== false).slice().sort((a, b) => {
    const ga = window.gradeFromEmail(a.email) || a.grade || 'zz';
    const gb = window.gradeFromEmail(b.email) || b.grade || 'zz';
    return String(ga).localeCompare(String(gb)) || String(a.name || a.email).localeCompare(String(b.name || b.email), 'zh-Hant');
  });

  const libWeekOf = (suffix) => {
    const wid = (lib.order || []).find(id => String(id).endsWith(suffix));
    return (wid && lib.weeks && lib.weeks[wid]) || null;
  };

  // 預設選「今天所在的暑假週」
  useDashE(() => {
    if (sfx || !lib.order || !lib.order.length) return;
    const wid = dashCurrentWeekId(lib.weeks || {}, lib.order);
    const suf = wid ? suffixes.find(x => String(wid).endsWith(x)) : null;
    setSfx(suf || suffixes[0] || null);
  }, [lib.order]);

  const groups = useDashM(() => {
    if (!sfx) return [];
    const w = libWeekOf(sfx);
    if (!w) return [];
    return cats.map(c => ({ cat: c, items: (w.items || {})[c.id] || [] })).filter(g => g.items.length > 0);
  }, [lib, sfx]);
  const allIds = groups.flatMap(g => g.items.map(it => it.id));

  // v251b: 樂觀更新——連續快速勾選時不等 Firestore 快照回來，避免互相蓋寫
  const [optimistic, setOptimistic] = useDash({}); // email → weeks map（本地最新意圖）
  const planOf = (email) => (meta.students || {})[String(email || '').toLowerCase()] || null;
  const weeksOf = (stu) => optimistic[String(stu.email).toLowerCase()] || ((planOf(stu.email) || {}).weeks || {});
  const setOf  = (stu) => new Set((weeksOf(stu) || {})[sfx] || []);
  const shortName = (stu) => {
    const m = String(stu.name || '').match(/[A-Za-z]+/);
    return m ? m[0] : String(stu.name || stu.email).slice(0, 4);
  };

  // 寫回這位學生「本週」的完整清單（其他週保留原樣）
  const writePlan = async (stu, ids) => {
    const base = weeksOf(stu);
    const full = {};
    suffixes.forEach(x => { full[x] = base[x] || []; });
    full[sfx] = ids;
    setOptimistic(prev => ({ ...prev, [String(stu.email).toLowerCase()]: full }));
    try {
      await window.saveSummerStudent(stu.email, {
        name: stu.name || String(stu.email).split('@')[0],
        weeks: full,
      });
    } catch (e) { alert('儲存失敗：' + ((e && e.message) || e)); }
  };
  const toggleCell = (stu, itemId) => {
    const cur = setOf(stu);
    if (cur.has(itemId)) cur.delete(itemId); else cur.add(itemId);
    writePlan(stu, Array.from(cur));
  };
  const toggleRow = async (itemId) => {         // 整列：這個單元 → 全班發派／全班取消
    const everyone = active.length > 0 && active.every(stu => setOf(stu).has(itemId));
    setBusy(true);
    await Promise.all(active.map(stu => {
      const cur = setOf(stu);
      if (everyone) cur.delete(itemId); else cur.add(itemId);
      return writePlan(stu, Array.from(cur));
    }));
    setBusy(false);
  };
  // v323: 整組（一篇文章的全部單元）→ 全班一鍵發派／取消
  const toggleGroup = async (items) => {
    const ids = (items || []).map(it => it.id);
    if (!ids.length) return;
    const everyone = active.length > 0 && active.every(stu => { const s = setOf(stu); return ids.every(id => s.has(id)); });
    setBusy(true);
    await Promise.all(active.map(stu => {
      const cur = setOf(stu);
      ids.forEach(id => { if (everyone) cur.delete(id); else cur.add(id); });
      return writePlan(stu, Array.from(cur));
    }));
    setBusy(false);
  };
  const toggleCol = (stu) => {                  // 整欄：這位學生本週 全選／清空
    const cur = setOf(stu);
    writePlan(stu, cur.size >= allIds.length ? [] : allIds.slice());
  };

  // v253: 「＋出題給他」——從學生視角直接出題：存進題庫＋自動發派給這位學生
  const [compose, setCompose] = useDash(null); // { stu, catId?, draft? }
  const startCompose = (catId) => setCompose(prev => ({
    ...prev,
    catId,
    draft: {
      id: catId[0] + Date.now() + Math.random().toString(36).slice(2, 6),
      _isNew: true,
      type: 'flashcard',
      title: '', zh: '', duration: '', url: '', embed: '', body: '',
    },
  }));
  const saveCompose = async (form) => {
    const { _isNew, ...clean } = form;
    const wid = (lib.order || []).find(id => String(id).endsWith(sfx));
    if (!wid || !lib.weeks) { alert('題庫還沒載入，稍等再試。'); return; }
    const w = JSON.parse(JSON.stringify(lib.weeks));
    if (!w[wid].items) w[wid].items = {};
    const list = w[wid].items[compose.catId] || [];
    w[wid].items[compose.catId] = [...list, clean];
    try {
      await window.summerApi(window.SUMMER_LIB || 'sl').saveWeeks(w);
    } catch (e) { alert('儲存失敗：' + ((e && e.message) || e)); return; }
    setLib(prev => ({ ...prev, weeks: w })); // 樂觀更新（快照回來會覆蓋成一致）
    const cur = setOf(compose.stu);
    cur.add(clean.id);
    await writePlan(compose.stu, Array.from(cur));
    setCompose(null);
  };

  return (
    <div className="sa">
      {err && <div className="sa-err">{err}</div>}
      {/* v357: 隨時看得到的狀態列——不用猜「題目到底在不在」 */}
      <div className="sa-status">
        雲端題庫：<b>{cloudN === null ? '讀取中…' : `${cloudN} 個單元`}</b>
        <span className="sa-status-sep">·</span>
        這台裝置的備份：<b>{boot.count} 個單元</b>
        {boot.count > 0 && <span className="sa-status-src">（題庫 {boot.libCount}／學生端 {boot.meCount}）</span>}
        {audit.length > 0 && (
          <button className="sa-status-log" onClick={() => setAuditOpen(o => !o)}>
            最後存檔：{audit[0].by} · {new Date(audit[0].at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · {audit[0].n} 題 {auditOpen ? '▴' : '▾'}
          </button>
        )}
      </div>
      {auditOpen && (
        <div className="sa-auditlog">
          <div className="sa-auditlog-head">最近的存檔紀錄（誰、什麼時候、存完剩幾題）</div>
          {audit.map((a, i) => (
            <div key={i} className={'sa-auditlog-row' + (a.n === 0 ? ' danger' : '')}>
              <span>{new Date(a.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
              <b>{a.by}</b>
              <span>{a.dev || ''}</span>
              <span>{a.kind === 'restore' ? '還原' : '存檔'}</span>
              <span>{a.n} 題</span>
            </div>
          ))}
        </div>
      )}
      {/* v355: 雲端題庫比這台裝置的備份少 → 可能被誤蓋了，給一個還原出口 */}
      {canRestore && (
        <div className="sa-restore">
          <div>
            <b>🩹 這台裝置可以補回 {merged.added} 個題庫裡沒有的單元</b>
            <span>
              雲端目前 <b>{cloudN}</b> 個單元{boot.at ? `，本機快取時間 ${new Date(boot.at).toLocaleString('zh-TW')}` : ''}。
              只會新增缺少的，不會刪掉現有的——可以到不同裝置重複按，一台一台把內容補齊。
            </span>
          </div>
          <button className="sa-restore-btn" onClick={doRestore} disabled={busy}>
            {busy ? '還原中…' : `🩹 加回 ${merged.added} 個單元`}
          </button>
        </div>
      )}
      <div className="sa-hint">
        先到「暑假題庫」出題，再回這裡勾選發派。同一單元發給多位學生時<b>共用同一份內容</b>——題庫改了，所有人同步更新。
      </div>

      <div className="sa-weeks">
        {suffixes.map((x, i) => {
          const w = libWeekOf(x);
          if (!w) return null;
          const has = cats.some(c => ((w.items || {})[c.id] || []).length > 0);
          if (!has) return null;
          return (
            <button key={x} className={`sa-wchip${sfx === x ? ' on' : ''}`} onClick={() => setSfx(x)}>
              <b>Week {i + 1}</b>
              {w.dateRange ? <span>{w.dateRange}</span> : null}
            </button>
          );
        })}
      </div>

      {groups.length === 0 ? (
        <div className="sa-empty">這一週題庫還沒有內容——先到暑假題庫出題，這裡就會出現可勾選的單元。</div>
      ) : active.length === 0 ? (
        <div className="sa-empty">名單是空的——先到「學生名單」新增學生。</div>
      ) : (
        <div className="sa-mx-wrap">
          <table className="sa-mx">
            <thead>
              <tr>
                <th className="sa-mx-unitcol">單元 × 學生</th>
                {active.map(stu => (
                  <th key={stu.email}>
                    <div className="sa-mx-stuwrap">
                      <button className="sa-mx-stu" onClick={() => toggleCol(stu)} title={`${stu.name || stu.email}：點一下＝本週全選／清空`}>
                        <b>{shortName(stu)}</b>
                        <span className={setOf(stu).size > 0 ? 'on' : ''}>{setOf(stu).size}/{allIds.length}</span>
                      </button>
                      <button className="sa-mx-add" title={`出題給 ${shortName(stu)}：新單元存進題庫並直接發派給他`} onClick={() => setCompose({ stu })}>＋</button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* v323: 每個分類內再「依文章分組」（跟學生端側欄同一套 qmGroupByArticle），
                  題目多的時候一眼看出哪些單元是同一篇的，好發派；每組還可「整組全班」一次發派整篇。 */}
              {groups.map(g => {
                const ags = window.qmGroupByArticle ? window.qmGroupByArticle(g.items) : (g.items || []).map(it => ({ single: it }));
                const itemRow = (it) => (
                  <tr key={it.id}>
                    <td className="sa-mx-unitcol">
                      <span className="sa-mx-title">{it.title}</span>
                      {/* v259: 空項目提示——沒有題目的單元就算發派了，學生頁也不會顯示 */}
                      {window.getQuizItems && window.getQuizItems([it]).length === 0 && (
                        <span className="sa-mx-empty" title="這個單元還沒有題目，學生頁不會顯示。到題庫點鉛筆補題目。">⚠ 沒有題目</span>
                      )}
                      <button className="sa-mx-all" disabled={busy} onClick={() => toggleRow(it.id)} title="這個單元：全班一鍵發派／取消">全班</button>
                    </td>
                    {active.map(stu => {
                      const onIt = setOf(stu).has(it.id);
                      return (
                        <td key={stu.email} className="sa-mx-cell">
                          <button
                            className={`sa-mx-chk${onIt ? ' on' : ''}`}
                            onClick={() => toggleCell(stu, it.id)}
                            aria-label={`${stu.name || stu.email} · ${it.title}${onIt ? '（已發派）' : ''}`}
                          >{onIt ? '✓' : ''}</button>
                        </td>
                      );
                    })}
                  </tr>
                );
                return (
                  <React.Fragment key={g.cat.id}>
                    {/* v352: 往右滑看別的學生時，分類名要跟著釘在左邊（span 才釘得住，td 比畫面寬） */}
                    <tr className="sa-mx-cat"><td colSpan={active.length + 1}><span className="sa-mx-cat-name">{g.cat.titleZh}</span></td></tr>
                    {ags.map((ag, agi) => ag.items ? (
                      <React.Fragment key={ag.key || ('g' + agi)}>
                        <tr className="sa-mx-agroup">
                          <td colSpan={active.length + 1}>
                            <span className="sa-mx-agroup-name">📄 {ag.name || '（未分組）'}</span>
                            <span className="sa-mx-agroup-n">{ag.items.length} 個單元</span>
                            <button className="sa-mx-agroup-all" disabled={busy} onClick={() => toggleGroup(ag.items)} title="這一整組（整篇）：全班一鍵發派／取消">整組全班</button>
                          </td>
                        </tr>
                        {ag.items.map(itemRow)}
                      </React.Fragment>
                    ) : itemRow(ag.single))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="cwo-hint">格子打勾＝發派給該學生；「全班」＝整列一鍵發派／取消；點學生名字＝該生本週全選／清空；欄頭「＋」＝直接出題給他。</p>

      {compose && !compose.catId && (
        <div className="report-modal-overlay" onClick={e => { if (e.target === e.currentTarget) setCompose(null); }}>
          <div className="report-modal sa-compose">
            <div className="report-modal-head">
              <h3 className="report-modal-title">＋ 出題給 {shortName(compose.stu)}</h3>
              <button className="icon-btn" onClick={() => setCompose(null)}><window.Icon name="close" size={16}/></button>
            </div>
            <p className="sa-compose-hint">
              選擇分類後開啟出題編輯器——儲存後會存進題庫，並<b>自動發派給 {shortName(compose.stu)}</b>（之後也能在矩陣勾給其他學生）。
            </p>
            <div className="sa-compose-cats">
              {cats.map(c => (
                <button key={c.id} onClick={() => startCompose(c.id)}>{c.titleZh}</button>
              ))}
            </div>
          </div>
        </div>
      )}
      {compose && compose.catId && compose.draft && window.EditorModal && (
        <window.EditorModal
          open={true}
          draft={compose.draft}
          weekId={(lib.order || []).find(id => String(id).endsWith(sfx)) || ''}
          catItems={(libWeekOf(sfx) && libWeekOf(sfx).items && libWeekOf(sfx).items[compose.catId]) || []}
          onClose={() => setCompose(null)}
          onSave={saveCompose}
          onDelete={() => setCompose(null)}
        />
      )}
    </div>
  );
}

/* ── Roster management tab (學生名單) ──────────────────── */
/* ══ 📅 v497 固定課表 ═══════════════════════════════════════════════════
   Alan 2026-10-13 給了整份課表，連著兩次更正打掉我的假設：
     ① 他先說「我是一對一」→ 實際上 Elvis & Elory、Joyce & Lydia 是**兩人一起上**
     ② 我以為同一行就是一起上 → 「Eric & Tayler 只是兄弟我寫在一起，時間是分開的」
   所以：**同一個時段寫兩個名字，不代表一起上**。
   每個時段都能切「一起上／分開上」，而且整列都能直接改（含把一個時段拆成兩堂），
   我不去猜他怎麼切時間。 */
function TimetableCard({ roster, tt, onSave }) {
  const [open, setOpen] = useDash(false);
  const [paste, setPaste] = useDash('');
  const [msg, setMsg] = useDash('');
  const [twins, setTwins] = useDash([]);   // 名單裡長得很像的名字，要人工確認
  const [lost, setLost] = useDash([]);     // 貼上時沒對到人的名字（v500：這個一定要留在畫面上）
  const slots = (tt && tt.slots) || [];
  const nameOf = (e) => {
    const s = (roster || []).find(x => x.email === e);
    return (s && s.name) || e;
  };
  /* ⚠ Alan 的名單裡有 Elroy（G6）跟 Elory（G4）——只差一個字母的位置。
     名字旁邊一律標年級，才看得出來那一格對到的是哪一個。 */
  /* ⚠ v499：名單的 grade 欄常常是空的——康橋學號 email（le12…＝G4）才是唯一依據
     （data.js 的 gradeFromEmail，v399 之後學生端就是靠它分班）。
     不回退的話，進度表會對不到年級而整個不顯示，而且**不會報錯**。 */
  const gradeOf = (e) => {
    const s = (roster || []).find(x => x.email === e);
    const g = (s && s.grade) || (window.gradeFromEmail && window.gradeFromEmail(e)) || '';
    return g ? String(g).toUpperCase() : '';
  };
  const put = (next) => onSave({ slots: next });
  const upd = (id, patch) => put(slots.map(s => s.id === id ? { ...s, ...patch } : s));
  /* v749：有排學生的時段先問——iPad 上很容易點到，而且沒有復原 */
  const del = (id) => {
    const s = slots.find(x => x.id === id);
    if (s && (s.students || []).length
        && !confirm(`刪掉週${window.TT_DAYS[s.day]} ${s.start}–${s.end}（${s.students.map(nameOf).join('、')}）這個時段？`)) return;
    put(slots.filter(x => x.id !== id));
  };
  const add = () => put(slots.concat([{ id: 's' + Date.now().toString(36), day: 1, start: '18:00', end: '20:00', students: [], together: false }]));
  /* 把一個時段切成前後兩堂——Eric & Tayler 那種「同一個區塊但分開上」用得到。
     ⚠ 平分只是起點，Alan 自己再把時間調成實際的。 */
  const split = (s) => {
    const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const fmt = (v) => String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0');
    const mid = fmt(Math.round((mins(s.start) + mins(s.end)) / 2 / 5) * 5);
    const a = { ...s, end: mid, students: s.students.slice(0, 1), together: false };
    const b = { ...s, id: s.id + 'b', start: mid, students: s.students.slice(1), together: false };
    put(slots.flatMap(x => x.id === s.id ? [a, b] : [x]));
  };
  const doPaste = () => {
    const r = window.timetableParse(paste, roster);
    if (!r) { setMsg('讀不出來——格式像這樣：「星期一」換行「Elroy：18:00–20:00」'); return; }
    put(r.slots);
    /* 🔴 v500：本來只用一行 setMsg 帶過，Alan 整個滑過去——
       結果 12 個時段裡有 10 位學生沒對上，而畫面看起來一切正常。
       沒對到的名字要**留在畫面上**，而且要看得出來少了幾位。 */
    setMsg(`建好 ${r.slots.length} 個時段 ✓`);
    setLost(r.unknown || []);
    setTwins(r.twins || []);
    setPaste('');
  };
  const hrs = window.timetableHours ? window.timetableHours(tt) : 0;

  return (
    <div className="tt">
      <button className="tt-bar" onClick={() => setOpen(v => !v)}>
        <b>📅 固定課表</b>
        <span className="tt-sum">{slots.length} 個時段 · 一週 {hrs.toFixed(1)} 小時</span>
        <span className="tt-chev">{open ? '收起 ⌃' : '展開 ⌄'}</span>
      </button>
      {open && (
        <div className="tt-body">
          {msg && <div className="tt-msg">{msg}</div>}
          {/* 🔴 v500：沒對到人的名字一定要留在畫面上——
              滑過去的代價是「課表看起來建好了，但有一半的課沒有人」。 */}
          {lost.length > 0 && (
            <div className="tt-lost">
              <b>⚠️ 有 {lost.length} 個名字在學生名單裡找不到：{lost.join('、')}</b>
              <span>那幾堂現在沒有學生。要嘛到「學生名單」確認拼法，
                要嘛在下面那一格直接用「＋ 加學生」選。</span>
              <button onClick={() => setLost([])}>我處理好了</button>
            </div>
          )}
          {/* 幫他一眼看出「有幾堂還沒有人」——這是最容易漏掉的狀態 */}
          {(() => {
            const empty = slots.filter(x => !(x.students || []).length).length;
            return empty > 0 ? (
              <div className="tt-lost soft">還有 <b>{empty}</b> 個時段沒有學生——那幾堂記不了課。</div>
            ) : null;
          })()}
          {/* ⚠⚠ Elroy（G6）／Elory（G4）這種只差一個字母的名字，打錯不會報錯，
              只會把課記到別的孩子身上，而且要等家長問起才會發現。 */}
          {twins.length > 0 && (
            <div className="tt-twin">
              ⚠️ 名單裡有長得很像的名字：<b>{twins.join('、')}</b>——
              請一格一格確認對到的是正確的人（名字旁邊有年級可以對照）。
              <button onClick={() => setTwins([])}>我確認過了</button>
            </div>
          )}
          <div className="tt-grid">
            {window.TT_DAYS.map((d, i) => {
              const day = window.timetableOfDay(tt, i);
              return (
                <div key={i} className="tt-day">
                  <div className="tt-day-h">週{d}{day.length === 0 && <em>沒有課</em>}</div>
                  {day.map(s => (
                    <div key={s.id} className={'tt-slot' + ((s.students || []).length ? '' : ' empty')}>
                      <div className="tt-slot-t">
                        <input type="time" value={s.start} onChange={e => upd(s.id, { start: e.target.value })}/>
                        <span>–</span>
                        <input type="time" value={s.end} onChange={e => upd(s.id, { end: e.target.value })}/>
                        <select value={s.day} onChange={e => upd(s.id, { day: Number(e.target.value) })}>
                          {window.TT_DAYS.map((x, k) => <option key={k} value={k}>週{x}</option>)}
                        </select>
                      </div>
                      <div className="tt-slot-s">
                        {(s.students || []).map(e => (
                          <span key={e} className="tt-chip">{nameOf(e)}
                            {gradeOf(e) && <i>{gradeOf(e)}</i>}
                            <button onClick={() => upd(s.id, { students: s.students.filter(x => x !== e) })}>✕</button>
                          </span>
                        ))}
                        <select value="" onChange={e => {
                          const v = e.target.value; if (!v) return;
                          upd(s.id, { students: (s.students || []).concat([v]) });
                        }}>
                          <option value="">＋ 加學生</option>
                          {(roster || []).filter(x => x.active !== false && (s.students || []).indexOf(x.email) < 0)
                            .map(x => <option key={x.email} value={x.email}>
                              {x.name || x.email}{x.grade ? `（${String(x.grade).toUpperCase()}）` : ''}</option>)}
                        </select>
                      </div>
                      <div className="tt-slot-f">
                        {(s.students || []).length > 1 && (
                          <>
                            <label className="tt-tog">
                              <input type="checkbox" checked={!!s.together}
                                onChange={e => upd(s.id, { together: e.target.checked })}/>
                              一起上（記一次、兩人共用內容）
                            </label>
                            {!s.together && <button className="tt-mini" onClick={() => split(s)}>拆成兩堂</button>}
                          </>
                        )}
                        <span className="tt-gap"/>
                        <button className="tt-mini del" onClick={() => del(s.id)}>刪掉</button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="tt-foot">
            <button className="btn" onClick={add}>＋ 新增時段</button>
            <details className="tt-paste">
              <summary>整份貼上（每學期調整時最快）</summary>
              <textarea value={paste} onChange={e => setPaste(e.target.value)}
                placeholder={'星期一\nElroy：18:00–20:00\nElvis & Elory：20:00–22:00\n\n星期二\n…'}/>
              <div className="tt-paste-f">
                <span>⚠ 會整份取代現有課表。同一行寫兩個名字時，預設當成「一起上」，貼完再自己切掉。</span>
                <button className="btn primary" disabled={!paste.trim()} onClick={doPaste}>建立課表</button>
              </div>
            </details>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══ 🏫 v501 三個年級的進度表狀態 ═══════════════════════════════════
   Alan：「哪邊可以匯入三個年級進度表？」
   本來只在網站的編輯模式裡（切年級→進編輯→⋯更多→🏫，三個年級要切三次）。
   他的學生橫跨 G3／G4／G6，所以直接在這裡把三個年級的狀態一次列出來，
   哪個沒匯就點哪個。 */
function PacingStrip({ grades, onOpen }) {
  const [map, setMap] = useDash({});
  useDashE(() => {
    if (!window.subscribePacing || !grades.length) return;
    const offs = grades.map(g => window.subscribePacing(g, (p) =>
      setMap(m => ({ ...m, [g]: p ? p.length : 0 }))));
    return () => offs.forEach(f => { try { f && f(); } catch (e) {} });
  }, [grades.join()]);
  if (!grades.length) return null;
  return (
    <div className="pstrip">
      <b>🏫 學校進度表</b>
      {grades.map(g => {
        const n = map[g];
        return (
          <button key={g} className={'pstrip-g' + (n ? ' ok' : ' no')} onClick={() => onOpen(g)}>
            {g.toUpperCase()}
            <em>{n == null ? '讀取中…' : n ? `${n} 週 ✓` : '未匯入'}</em>
          </button>
        );
      })}
      <span className="pstrip-tip">沒匯入的話，上課紀錄裡就看不到「學校這週在教什麼」</span>
    </div>
  );
}

/* ══ 📒 v496 上課紀錄 ═══════════════════════════════════════════════════
   Alan 一對一教學，每個學生固定時段上課。他要記的是：
   這次上了什麼／掌握度幾 %／功課／下次進度。

   ⭐ 這個畫面的重點是**少打字**，不是欄位多：
     · 日期自動帶下一個固定時段
     · **上一堂寫的「下次進度」自動填進這一堂的「這次上了什麼」**
     · 學校那一週在教什麼自動顯示（接 v493 的進度表，照學生的年級抓）
   ⚠ 老師私人備註（note）跟其他欄位分開——之後要給家長看時不給看。 */
/* v749（iPad 模擬實測：上課紀錄）打到一半換學生／切分頁／iPad 重新載入，本來整段消失。
   一位學生留一份草稿，只存在老師自己的裝置；按「儲存」或「取消」就清掉。 */
const LL_DRAFT_KEY = 'alan.lessonDraft.v1';
function llLoadDrafts() { try { return JSON.parse(localStorage.getItem(LL_DRAFT_KEY)) || {}; } catch (e) { return {}; } }
function llPutDraft(email, val) {
  try {
    const all = llLoadDrafts();
    if (val) all[email] = val; else delete all[email];
    localStorage.setItem(LL_DRAFT_KEY, JSON.stringify(all));
  } catch (e) {}
}

function LessonLog({ roster, myEmail }) {
  /* 🔴 v500（Alan 截到「為什麼我的畫面只有這些學生？而且有些不是我的學生」）：
     v496 用 roster 的 `teacher` 欄位篩「我的學生」——**那個欄位記的是「誰把他加進名單的」**
     （addRosterStudent 寫的是 owner），不是「誰在教他」。
     結果：別的老師加的學生跑進來、他自己真正的學生反而被擋掉。
     ⭐ 改用**課表**判斷：排在課表裡的就是他在教的，這個訊號自己會維護
       （加一個學生到課表，他就出現；不用再去維護一個欄位）。
     課表還沒建時退回「全部在用中的學生」，不然第一次進來是空的。 */
  const all = (roster || []).filter(st => st.active !== false);
  const [showAll, setShowAll] = useDash(false);
  const [who, setWho] = useDash(null);
  const [got, setGot] = useDash(null);          // v749: { who, data }——紀錄要認人，換學生那一瞬間才不會拿到上一位的
  const doc = got && got.who === who ? got.data : undefined;   // undefined＝還在讀（null＝這位沒有紀錄）
  const [saving, setSaving] = useDash(false);
  const [saveErr, setSaveErr] = useDash('');
  const pristine = React.useRef('');           // 剛打開表單時長什麼樣——一樣就不算草稿
  const whoRef = React.useRef(null);
  const mainRef = React.useRef(null);
  const [pace, setPace] = useDash(null);
  const [editing, setEditing] = useDash(null);   // 正在編的那一堂（date）
  const [draft, setDraft] = useDash(null);
  const [msg, setMsg] = useDash('');
  const [tt, setTt] = useDash(null);            // v497 固定課表
  const [paceFor, setPaceFor] = useDash(null); // v501：在這裡就能匯入學校進度表
  const [aiBusy, setAiBusy] = useDash(false);  // v512：AI 擬草稿
  const [aiWarn, setAiWarn] = useDash(null);   // v512：草稿裡對不上學校進度表的頁碼
  const [aiUndo, setAiUndo] = useDash(null);   // v512：套用前的內容（按錯了可以還原）
  useDashE(() => {
    if (!window.subscribeTimetable) return;
    return window.subscribeTimetable(setTt);
  }, []);
  const inTT = useDashM(() => {
    const ids = new Set(((tt && tt.slots) || []).flatMap(s => s.students || []));
    return all.filter(st => ids.has(st.email));
  }, [tt, roster]);
  const list = (showAll || !inTT.length) ? all : inTT;

  const stu = list.find(x => x.email === who) || null;
  useDashE(() => {
    whoRef.current = who;
    setGot(null); setEditing(null); setDraft(null); setMsg(''); setSaveErr(''); setAiUndo(null); setAiWarn(null);
    if (!who || !window.subscribeLessons) return;
    return window.subscribeLessons(who, (d) => { if (whoRef.current === who) setGot({ who, data: d || null }); });
  }, [who]);
  const loaded = doc !== undefined;

  /* v749：表單有改過就留草稿（draft._who 記是誰的，換人那一瞬間才不會寫到別人名下） */
  useDashE(() => {
    if (!editing || !draft || !draft._who) return;
    if (JSON.stringify([editing, draft]) === pristine.current) return;
    llPutDraft(draft._who, { date: editing, draft, at: Date.now() });
  }, [editing, draft]);

  /* 打開某一天的表單。rec 有值＝改既有的那一筆 */
  const openForm = (date, rec, prefill) => {
    const d = { ...prefill, ...(rec || {}), _who: who, _from: rec ? date : '' };
    if (rec && typeof rec.pct !== 'number') d.pct = null;   // 沒填過掌握度就維持沒填，不要存成 0%
    pristine.current = JSON.stringify([date, d]);
    setEditing(date); setDraft(d); setSaveErr('');
  };
  const closeForm = () => { llPutDraft(who, null); setEditing(null); setDraft(null); setSaveErr(''); };

  /* v749：讀完紀錄後，有沒存的草稿就接著打 */
  useDashE(() => {
    if (!who || !loaded || editing || fromAsk.current) return;
    const kept = llLoadDrafts()[who];
    if (!kept || !kept.draft) return;
    const rec = doc && doc.log && doc.log[kept.date];
    if (rec && (rec.at || 0) > kept.at) { llPutDraft(who, null); return; }   // 別台裝置後來存過了
    pristine.current = '';
    setEditing(kept.date); setDraft({ ...kept.draft, _who: who });
    setMsg('接著上次還沒儲存的內容——不要的話按「取消」。');
  }, [who, loaded]);

  /* v749：換學生時，內容的開頭如果捲到畫面外就帶回來（直式 iPad 名單黏在上緣） */
  useDashE(() => {
    const el = mainRef.current;
    const box = el && el.closest && el.closest('.tdash-content');
    if (!who || !box) return;
    const gap = el.getBoundingClientRect().top - box.getBoundingClientRect().top;
    const strip = window.matchMedia('(pointer: coarse) and (max-width: 860px)').matches
      ? el.parentNode.querySelector('.ll2-side') : null;
    const want = strip ? strip.offsetHeight + 8 : 0;
    if (gap < want - 4) box.scrollTop += gap - want;
  }, [who]);
  /* 年級：名單沒填就用學號 email 算（見 TimetableCard 的 gradeOf 說明）。 */
  const gradeKey = stu
    ? ((stu.grade || (window.gradeFromEmail && window.gradeFromEmail(stu.email)) || '') || '')
    : '';
  useDashE(() => {
    setPace(null);
    if (!gradeKey || !window.subscribePacing) return;
    return window.subscribePacing(gradeKey, setPace);
  }, [gradeKey]);

  const rows = window.lessonRows ? window.lessonRows(doc) : [];
  const avg = window.lessonAvgPct ? window.lessonAvgPct(doc, 5) : null;
  const slot = (doc && doc.slot) || null;
  const DAYS = ['日', '一', '二', '三', '四', '五', '六'];
  const paceOf = (dateISO) => {
    if (!pace || !window.lessonWeekOf) return null;
    const n = window.lessonWeekOf(dateISO);
    return pace.find(w => w.n === n) || null;
  };

  const openNew = (extraDid) => {
    if (!loaded) return;
    setAiWarn(null); setAiUndo(null); setMsg('');
    /* ⚠ v497：本來用 lessonNextDate(單一固定時段)，但 Alan 多數學生**一週兩堂**
       （Eric 二＋四、Nick 三＋日…）→ 要在他所有時段裡挑最近的那一個。 */
    const date = (tt && window.timetableNextDate) ? window.timetableNextDate(tt, who) : window.lessonNextDate(slot);
    const more = typeof extraDid === 'string' ? extraDid : '';
    /* 聊天室帶東西進來、而他手上還有沒存的 → 接在那一份後面，不要蓋掉 */
    const kept = more ? llLoadDrafts()[who] : null;
    if (kept && kept.draft) {
      pristine.current = '';
      setEditing(kept.date);
      setDraft({ ...kept.draft, _who: who, did: kept.draft.did ? kept.draft.did + '\n' + more : more });
      return;
    }
    /* 🔴 v749：那一天已經記過了就打開原本那一筆——以前開一張空白的，一按儲存整筆被蓋掉。 */
    const had = doc && doc.log && doc.log[date];
    if (had) {
      openForm(date, had);
      if (more) setDraft(x => ({ ...x, did: x.did ? x.did + '\n' + more : more }));
      setMsg(`${date} 已經記過了，打開的是原本那一筆。`);
      return;
    }
    const prev = window.lessonPrev(doc, date);
    /* ⭐ 上一堂的「下次進度」自動變成這一堂的「這次上了什麼」——
       課堂之間自己接起來，Alan 不用再翻上一次寫了什麼。 */
    openForm(date, null, { kind: 'normal', pct: 80, did: (prev && prev.next) || '', hw: '', next: '', note: '' });
    if (more) setDraft(x => ({ ...x, did: more }));
  };
  const openEdit = (r) => {
    if (editing && draft && llLoadDrafts()[who] && editing !== r.date
        && !confirm(`${editing} 那一筆還沒儲存，要放掉嗎？`)) return;
    llPutDraft(who, null);
    setMsg(''); setAiWarn(null); setAiUndo(null); openForm(r.date, (doc.log || {})[r.date] || r);
  };
  /* ══ v543 聊天室交下來的一堂 ═══════════════════════════════════════
     Alan：「今天 Nick 我的上課內容是：中師 … 外師 …」
     以前只是把後台開到這一頁（學生沒選、欄位全空），他還要整段重打一次。
     ⭐ 現在：選好學生 → 開一堂新的 → 把他打的字直接放進「這次上了什麼」。
     ⚠ 功課與下次進度**刻意留空**：那兩欄要照學校進度表擬（頁碼要把關），
       按「🪄 幫我擬草稿」才生——AI 不可以憑空編頁碼給家長。 */
  const fromAsk = React.useRef(null);
  useDashE(() => {
    let g = null;
    try { g = window.__lessonDraft; window.__lessonDraft = null; } catch (e) {}
    if (!g || !g.email) return;
    fromAsk.current = g;
    setShowAll(true);          // ⚠ 不在固定課表裡的孩子也要選得到
    setWho(g.email);
  }, []);
  useDashE(() => {
    const g = fromAsk.current;
    if (!g || who !== g.email) return;
    /* ⚠ 等課表或這個孩子的紀錄其中一邊回來再開——日期是從課表算的，
       太早開會抓到預設時段（記到錯的日期比沒填還糟）。 */
    if (!loaded) return;
    fromAsk.current = null;
    openNew(g.did || '');
    setMsg('已經把你說的內容填進「這次上了什麼」——功課與下次進度按 🪄 擬草稿，或自己打。');
  }, [who, tt, doc]);


  /* 🪄 v512：擬草稿。材料全都是系統裡現成的——學校這週／下週的進度、上一堂寫了什麼、
     上次交代的功課做了沒。AI 只負責寫成他會寫的句子，以及把功課與下次進度一起擬出來
     （那兩欄本來每次都要重打）。
     🔴 頁碼一定要跟學校進度表對過：編出來的頁碼看起來完全正常，但小孩會整份寫錯。 */
  const aiDraft = async () => {
    if (!editing || !draft || !window.aiDraftLesson) return;
    setAiBusy(true); setAiWarn(null); setMsg('');
    const forWho = who;                        // 擬到一半換人的話，結果不可以套到別人身上
    try {
      const n = window.lessonWeekOf(editing);
      const cur = paceOf(editing);
      const nextWk = pace ? (pace.find(w => w.n === n + 1) || null) : null;
      const pv = window.lessonPrev(doc, editing);
      const rv = (window.REVIEW_STATES || []).find(x => x.id === draft.review);
      const got = await window.aiDraftLesson({
        name: (stu && stu.name) || '', grade: gradeKey, dateISO: editing, weekNo: n,
        cur, nextWk, prev: pv, review: rv ? rv.zh : '',
      });
      if (whoRef.current !== forWho) { setAiBusy(false); return; }
      if (!got) { setMsg('擬不出來——通常是這一週還沒有學校進度表，或網路不穩。'); setAiBusy(false); return; }
      setAiUndo({ did: draft.did || '', hw: draft.hw || '', next: draft.next || '' });
      setDraft(x => (x && x._who === forWho ? { ...x, did: got.did || x.did, hw: got.hw || x.hw, next: got.next || x.next } : x));
      if ((got.badPages || []).length) setAiWarn(got.badPages);
    } catch (e) { setMsg('擬不出來，等一下再試一次。'); }
    setAiBusy(false);
  };
  /* 這一堂跟誰一起上（只有課表標記「一起上」的才算）。 */
  const buddiesOf = (dateISO) => {
    if (!tt || !window.timetableSlotOn) return [];
    const sl = window.timetableSlotOn(tt, who, dateISO);
    return (sl && sl.together) ? (sl.students || []).filter(e => e !== who) : [];
  };
  const save = async () => {
    if (!editing || !draft || saving) return;
    const forWho = who;
    /* v749：改過日期、而那一天本來就有紀錄 → 先問 */
    if (doc && doc.log && doc.log[editing] && draft._from !== editing
        && !confirm(`${editing} 已經有一筆紀錄，要用現在這份蓋掉嗎？`)) return;
    setSaving(true); setSaveErr('');
    try {
      const off = draft.kind === 'off';
      const base = {
        wk: window.lessonWeekOf(editing), kind: draft.kind, pct: draft.kind === 'off' ? null : draft.pct == null ? null : Number(draft.pct),
        review: draft.review || '', did: draft.did || '', prev: draft.prev || '',
        hw: draft.hw || '', next: draft.next || '', note: draft.note || '',
      };
      await window.saveLesson(forWho, editing, base);
      /* ⭐ v497（Alan：「只有 Elvis & Elory、Joyce & Lydia 一起上課」）：
         一起上的那一堂，**共用的內容複製給同伴**（上了什麼／功課／下次進度），
         但 **掌握度與備註不複製**——那是每個孩子各自的，要分別填。
         🔴 v749：「不複製」＝**這幾欄完全不寫**。以前寫成空值，存第二位時
         會把第一位已經填好的掌握度、備註清掉。 */
      const mates = buddiesOf(editing);
      for (const m of mates) {
        await window.saveLesson(m, editing, {
          wk: base.wk, kind: base.kind, did: base.did, prev: base.prev,
          hw: base.hw, next: base.next, ...(off ? { pct: null } : {}),
        });
      }
      llPutDraft(forWho, null);
      if (whoRef.current === forWho) {
        setEditing(null); setDraft(null);
        setMsg(mates.length ? `已儲存 ✓ 共用內容也記給了 ${mates.map(e => {
          const st = list.find(x => x.email === e); return (st && st.name) || e;
        }).join('、')}（掌握度與備註請各自填）` : '已儲存 ✓');
        setTimeout(() => setMsg(m => (m.indexOf('已儲存') === 0 ? '' : m)), 4200);   // 只收自己那一句
      }
    } catch (e) { setSaveErr('存檔失敗：' + ((e && e.message) || '')); }
    setSaving(false);
  };
  const copyParent = (r) => {
    const t = window.lessonParentText(r, stu && stu.name, paceOf(r.date));
    try { navigator.clipboard.writeText(t); setMsg('已複製給家長的摘要 ✓'); setTimeout(() => setMsg(''), 2200); }
    catch (e) { setMsg('複製失敗，請手動選取'); }
  };
  const pctCls = (p) => p >= 85 ? 'hi' : p >= 60 ? 'mid' : 'lo';

  /* 學生實際橫跨哪幾個年級（Alan 現在是 G3／G4／G6）——只訂閱這幾個，不要全部六個。 */
  const gradesInUse = useDashM(() => {
    const g = new Set();
    list.forEach(st => {
      const k = (st.grade || (window.gradeFromEmail && window.gradeFromEmail(st.email)) || '').toLowerCase();
      if (/^g[1-6]$/.test(k)) g.add(k);
    });
    return [...g].sort();
  }, [list]);

  const todayISO = window.lessonISO(new Date());
  const todaySlots = tt && window.timetableOfDay ? window.timetableOfDay(tt, new Date().getDay()) : [];

  return (
    <>
    {/* 🔴 v500：這裡本來傳 `list`（篩過的 4 個人），
        所以貼課表時只比對得到那 4 個名字 → 12 個時段裡只有 2 位學生對上，
        其餘 10 位靜靜地沒有人。**比對名字一定要給完整名單。** */}
    <TimetableCard roster={all} tt={tt} onSave={(x) => window.saveTimetable(x)}/>
    <PacingStrip grades={gradesInUse} onOpen={setPaceFor}/>
    {window.PacingImportModal && (
      <window.PacingImportModal
        open={!!paceFor}
        gradeKey={paceFor || ''}
        gradeName={String(paceFor || '').toUpperCase()}
        existing={paceFor === gradeKey ? pace : null}
        onClose={() => setPaceFor(null)}
        onSave={async (g, weeks) => {
          await window.savePacing(g, weeks);
          setMsg(`🏫 ${String(g).toUpperCase()} 進度表已存（${weeks.length} 週）`);
          setTimeout(() => setMsg(''), 3000);
        }}
      />
    )}
    {todaySlots.length > 0 && (
      <div className="ll2-today">
        <b>今天（週{window.TT_DAYS[new Date().getDay()]}）有 {todaySlots.length} 堂</b>
        {todaySlots.map(sl => (
          <span key={sl.id} className="ll2-today-s">
            {sl.start}–{sl.end}
            {(sl.students || []).map(e => {
              const st = list.find(x => x.email === e);
              return (
                <button key={e} className={'ll2-today-b' + (who === e ? ' on' : '')}
                  onClick={() => setWho(e)}>{(st && st.name) || e}</button>
              );
            })}
            {sl.together && <em>一起</em>}
          </span>
        ))}
      </div>
    )}
    <div className="ll2">
      <div className="ll2-side">
        <div className="ll2-side-h">
          學生（{list.length}）
          {inTT.length > 0 && inTT.length < all.length && (
            <button className="ll2-all" onClick={() => setShowAll(v => !v)}>
              {showAll ? '只看課表上的' : `全部 ${all.length}`}
            </button>
          )}
        </div>
        {list.length === 0 && <div className="ll2-empty">名單裡還沒有學生——先到「學生名單」加。</div>}
        {list.map(st => (
          <button key={st.email} className={'ll2-stu' + (who === st.email ? ' on' : '')}
            onClick={() => setWho(st.email)}>
            <b>{st.name || st.email}</b>
            {llLoadDrafts()[st.email] && <i className="ll2-unsaved" title="有還沒儲存的內容">✎ 未存</i>}
            <em>{String(st.grade || '').toUpperCase()}
              {(() => {
                const n = tt && window.timetableOfStudent ? window.timetableOfStudent(tt, st.email).length : 0;
                return n ? ` · 週${n}堂` : '';
              })()}</em>
          </button>
        ))}
      </div>

      <div className="ll2-main" ref={mainRef}>
        {!stu ? (
          <div className="ll2-pick">← 左邊選一位學生</div>
        ) : (
          <>
            <div className="ll2-head">
              <div className="ll2-head-l">
                <h3>{stu.name || stu.email}</h3>
                <span className="ll2-grade">{gradeKey.toUpperCase() || '沒有年級'}</span>
                {avg != null && <span className={'ll2-avg ' + pctCls(avg)}>近 5 堂平均 {avg}%</span>}
                {/* 🔴 v501（Alan：「哪邊可以匯入三個年級進度表？」）：
                    本來只放在網站的編輯模式裡（要切年級→進編輯→⋯更多→🏫，三個年級切三次）。
                    他人就站在這個畫面、而且畫面正在跟他說「還沒匯入」——按鈕就該在這裡。 */}
                {gradeKey && (pace
                  ? <button className="ll2-pace-ok" onClick={() => setPaceFor(gradeKey)}>
                      🏫 {gradeKey.toUpperCase()} 進度表 {pace.length} 週 · 重新匯入
                    </button>
                  : <button className="ll2-nopace" onClick={() => setPaceFor(gradeKey)}>
                      🏫 {gradeKey.toUpperCase()} 還沒匯入學校進度表 — 點這裡匯入
                    </button>)}
              </div>
              <div className="ll2-head-r">
                <label className="ll2-slot">
                  固定時段
                  <select value={slot ? slot.day : ''} onChange={e => {
                    const v = e.target.value;
                    window.saveLessonSlot(who, v === '' ? null : { day: Number(v), time: (slot && slot.time) || '' });
                  }}>
                    <option value="">未設定</option>
                    {DAYS.map((d, i) => <option key={i} value={i}>週{d}</option>)}
                  </select>
                  <input type="time" value={(slot && slot.time) || ''} disabled={!slot}
                    onChange={e => window.saveLessonSlot(who, { day: slot.day, time: e.target.value })}/>
                </label>
                <button className="btn primary" disabled={!loaded || !!editing} onClick={() => openNew()}>＋ 新增一堂</button>
              </div>
            </div>
            {msg && <div className="ll2-msg">{msg}</div>}

            {editing && draft && (() => {
              const p = paceOf(editing);
              return (
                <div className="ll2-form">
                  <div className="ll2-form-h">
                    <input type="date" value={editing} onChange={e => {
                      const d = e.target.value; if (!d) return;
                      const had = doc && doc.log && doc.log[d];
                      /* 還沒打任何字就換到有紀錄的日子 → 直接打開那一筆 */
                      if (had && JSON.stringify([editing, draft]) === pristine.current) { llPutDraft(who, null); openForm(d, had); return; }
                      const prev = window.lessonPrev(doc, d);
                      setEditing(d);
                      setDraft(x => ({ ...x, did: x.did || (prev && prev.next) || '' }));
                    }}/>
                    <span className="ll2-wk">第 {window.lessonWeekOf(editing)} 週</span>
                    <span className="ll2-gap"/>
                    {window.LESSON_KINDS.map(k => (
                      <button key={k.id} className={'ll2-kind' + (draft.kind === k.id ? ' on' : '')}
                        onClick={() => setDraft(x => ({ ...x, kind: k.id }))}>{k.ico} {k.zh}</button>
                    ))}
                  </div>

                  {doc && doc.log && doc.log[editing] && draft._from !== editing && (
                    <div className="ll2-ai-warn">⚠ {editing} 已經有一筆紀錄，儲存會蓋掉它。
                      <button className="ll2-mini" onClick={() => { llPutDraft(who, null); openForm(editing, doc.log[editing]); }}>改看原本那一筆</button>
                    </div>
                  )}

                  {/* 🏫 學校那一週在教什麼——免得 Alan 還要自己翻 */}
                  {/* 🔴 v503（Alan：「U1W1 這個不用特別寫出來，因為根本沒人看，我只需要看重點」
                      ＋「請把什麼 book 寫清楚，像是 LAW、Word Study WB、Grammar WB」）：
                      · 編號前綴（U1W5 - ／Skill 1 - ）一律拿掉，只留內容
                      · 頁數一定要帶書名，而且書名**從 Excel 的欄位標題來**（G6 是 Writing、G3 是 Homework） */}
                  {p && (() => {
                    const C = window.pacingClean, B = window.pacingBooks;
                    const books = (side) => B(side).map((x, i) => (
                      <span key={i} className="ll2-bk"><em>{x.book}</em>{x.pages}</span>
                    ));
                    return (
                    <div className="ll2-pace">
                      <div className="ll2-pl">
                        <b>外師</b>
                        <span className="ll2-main2">{p.it.reading || '—'}</span>
                        {p.it.vocab && <span className="ll2-part">{p.it.vocab}</span>}
                        {p.it.wordStudy && <span className="ll2-tp">{C(p.it.wordStudy)}</span>}
                        {p.it.skill && <span className="ll2-tp">{C(p.it.skill)}</span>}
                      </div>
                      {B(p.it).length > 0 && <div className="ll2-pl bk">📕 {books(p.it)}</div>}
                      <div className="ll2-pl">
                        <b>中師</b>
                        <span className="ll2-main2">{C(p.lt.grammar) || '—'}</span>
                        {p.lt._carry && p.lt.grammarHw && (
                          <span className="ll2-tp carry">↩ 作業是 {C(p.lt.grammarHw)}</span>
                        )}
                        {p.lt.grammarBold && <span className="ll2-bold">只教 pp. {p.lt.grammarBold.join(', ')}</span>}
                      </div>
                      {B(p.lt).length > 0 && <div className="ll2-pl bk">📕 {books(p.lt)}</div>}
                      {p.note && <div className="ll2-note">📅 {p.note}</div>}
                      <button className="ll2-use" onClick={() => setDraft(x => ({
                        ...x, did: (x.did ? x.did + '\n' : '') + [
                          p.it.reading && `${p.it.reading}${p.it.vocab ? ' ' + p.it.vocab : ''}`,
                          C(p.it.wordStudy), C(p.it.skill), C(p.lt.grammarHw),
                        ].filter(Boolean).join('、'),
                      }))}>↓ 帶進「這次上了什麼」</button>
                    </div>
                    );
                  })()}

                  {(() => {
                    const mates = buddiesOf(editing);
                    if (!mates.length) return null;
                    const nm = mates.map(e => { const st = list.find(x => x.email === e); return (st && st.name) || e; });
                    return <div className="ll2-mate">👥 這一堂跟 <b>{nm.join('、')}</b> 一起上——
                      存檔時「上了什麼／功課／下次進度」會一起記給他，
                      <b>掌握度與備註不會</b>（那要各自填）。</div>;
                  })()}

                  {draft.kind !== 'off' && (
                    <div className="ll2-pct">
                      <label>掌握度</label>
                      <input type="range" min="0" max="100" step="5" value={draft.pct == null ? 80 : draft.pct}
                        onChange={e => setDraft(x => ({ ...x, pct: Number(e.target.value) }))}/>
                      <b className={draft.pct == null ? 'none' : pctCls(draft.pct)}>{draft.pct == null ? '未填' : `${draft.pct}%`}</b>
                      <span className="ll2-quick">
                        {[50, 70, 85, 95].map(v => (
                          <button key={v} onClick={() => setDraft(x => ({ ...x, pct: v }))}>{v}</button>
                        ))}
                      </span>
                    </div>
                  )}

                  {/* 🔁 v499（Alan：「以及有沒有完成複習之類的」）：
                      上一堂交代的複習／功課，這次來有沒有做。 */}
                  {draft.kind !== 'off' && (
                    <div className="ll2-rev">
                      <label>上次的複習／功課</label>
                      {window.REVIEW_STATES.map(r => (
                        <button key={r.id} className={'ll2-rv' + (draft.review === r.id ? ' on ' + r.id : '')}
                          onClick={() => setDraft(x => ({ ...x, review: x.review === r.id ? '' : r.id }))}>
                          {r.ico} {r.zh}
                        </button>
                      ))}
                      {(() => {
                        const pv = window.lessonPrev(doc, editing);
                        return pv && pv.hw ? <em className="ll2-rev-hw">上次交代：{pv.hw}</em> : null;
                      })()}
                    </div>
                  )}

                  {/* 🪄 v512：一鍵把上了什麼／功課／下次進度都擬好，他只要改 */}
                  {draft.kind !== 'off' && window.aiDraftLesson && (
                    <div className="ll2-ai">
                      <button className="ll2-ai-go" disabled={aiBusy} onClick={aiDraft}>
                        {aiBusy ? '擬草稿中…' : '🪄 幫我擬草稿'}
                      </button>
                      {aiUndo && !aiBusy && (
                        <button className="ll2-ai-undo" onClick={() => {
                          setDraft(x => ({ ...x, ...aiUndo })); setAiUndo(null); setAiWarn(null);
                        }}>↩ 還原</button>
                      )}
                      <em>上了什麼／功課／下次進度一起擬，掌握度與備註不碰</em>
                    </div>
                  )}
                  {aiWarn && aiWarn.length > 0 && (
                    <div className="ll2-ai-warn">
                      ⚠ 草稿裡的 <b>p.{aiWarn.join('、p.')}</b> 不在這一週的學校進度表上——
                      AI 可能自己編了頁碼，存檔前請對一下。
                    </div>
                  )}

                  {[['did', '📘 這次上了什麼', '上一堂的「下次進度」會自動帶進來'],
                    ['prev', '🔭 先預習了什麼', '有時候會超前——寫在這裡，家長也看得到'],
                    ['hw', '📕 回家功課', '例：LAW p20-23、單字卡 8 個字'],
                    ['next', '➡️ 下次進度', '寫在這裡，下一堂會自動帶進「這次上了什麼」'],
                    ['note', '🔒 我的備註（只有我看得到）', '例：prefix 跟 suffix 還是會搞混']].map(([k, lab, ph]) => (
                    <label key={k} className="ll2-f">
                      <span>{lab}</span>
                      {/* v543 ⚠ 從聊天室帶進來的「這次上了什麼」常常是三四行（中師一行、外師一行、
                          閱讀技巧一行）——固定高度會把最後一行切掉，而且他不一定會發現底下還有字。
                          → 照行數長高（最多 10 行，再多就自己捲）。 */}
                      <textarea value={draft[k] || ''} placeholder={ph}
                        rows={Math.min(10, Math.max(2, String(draft[k] || '').split('\n').length + 1))}
                        onChange={e => setDraft(x => ({ ...x, [k]: e.target.value }))}/>
                    </label>
                  ))}

                  {saveErr && <div className="ll2-ai-warn" role="alert">⚠ {saveErr}</div>}
                  <div className="ll2-form-foot">
                    <button className="btn ghost" onClick={closeForm}>取消</button>
                    {doc && doc.log && doc.log[editing] && (
                      <button className="btn danger" onClick={async () => {
                        if (!confirm(`刪掉 ${editing} 這一堂？`)) return;
                        await window.deleteLesson(who, editing);
                        closeForm();
                      }}>刪掉這一堂</button>
                    )}
                    <button className="btn primary" disabled={saving} onClick={save}>{saving ? '儲存中…' : '儲存'}</button>
                  </div>
                </div>
              );
            })()}

            {!loaded && <div className="ll2-empty2" role="status">讀取紀錄中…</div>}
            {loaded && rows.length === 0 && !editing && <div className="ll2-empty2">還沒有任何紀錄——按「＋ 新增一堂」開始。</div>}
            <div className="ll2-rows">
              {rows.map(r => {
                const k = window.LESSON_KINDS.find(x => x.id === r.kind) || window.LESSON_KINDS[0];
                return (
                  <div key={r.date} className={'ll2-row' + (r.kind === 'off' ? ' off' : '')}>
                    <div className="ll2-row-h">
                      <b>{r.date}</b>
                      <span className="ll2-wk2">第 {r.wk || window.lessonWeekOf(r.date)} 週</span>
                      <span className="ll2-kind2">{k.ico} {k.zh}</span>
                      {typeof r.pct === 'number' && <span className={'ll2-p ' + pctCls(r.pct)}>{r.pct}%</span>}
                      <span className="ll2-gap"/>
                      <button className="ll2-mini" onClick={() => copyParent(r)}>📋 複製給家長</button>
                      <button className="ll2-mini" onClick={() => openEdit(r)}>修改</button>
                    </div>
                    {r.review && (() => {
                      const rv = window.REVIEW_STATES.find(x => x.id === r.review);
                      return rv ? <div className={'ll2-row-f rv ' + r.review}><em>🔁 上次複習</em>{rv.ico} {rv.zh}</div> : null;
                    })()}
                    {r.did  && <div className="ll2-row-f"><em>📘 上了</em>{r.did}</div>}
                    {r.prev && <div className="ll2-row-f"><em>🔭 預習</em>{r.prev}</div>}
                    {r.hw   && <div className="ll2-row-f"><em>📕 功課</em>{r.hw}</div>}
                    {r.next && <div className="ll2-row-f"><em>➡️ 下次</em>{r.next}</div>}
                    {r.note && <div className="ll2-row-f priv"><em>🔒 備註</em>{r.note}</div>}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
    </>
  );
}

function RosterManager() {
  const [rosterAll, setRoster] = useDash([]);
  const [email, setEmail]     = useDash('');
  const [name, setName]       = useDash('');
  const [grade, setGrade]     = useDash('g3');
  const [err, setErr]         = useDash(null);
  const [busy, setBusy]       = useDash(false);
  // v339: 多位老師各帶各的——預設只看自己帶的學生；擁有者可切「全部」
  const [scope, setScope]     = useDash('mine'); // 'mine' | 'all'

  useDashE(() => window.subscribeRoster(setRoster, () => setErr('讀取名單失敗 — 請先到 Firebase Console 部署新版 firestore.rules')), []);

  const myEmail = String((window._currentUser && window._currentUser.email) || '').toLowerCase();
  const isOwner = !!(window.isOwnerUser && window.isOwnerUser(window._currentUser));
  const ownerEmail = String((window.OWNER_EMAILS || [])[0] || '').toLowerCase();
  // 舊資料沒 teacher 欄位 → 視為擁有者(Alan)帶的
  const teacherOf = (s) => String(s.teacher || ownerEmail).toLowerCase();
  const roster = scope === 'all' ? rosterAll : rosterAll.filter(s => teacherOf(s) === myEmail);
  const othersN = rosterAll.length - rosterAll.filter(s => teacherOf(s) === myEmail).length;

  const handleAdd = async () => {
    setErr(null);
    if (!email.trim().includes('@')) { setErr('請輸入有效的 email'); return; }
    setBusy(true);
    try {
      await window.addRosterStudent(email, name, grade);
      setEmail(''); setName('');
    } catch(e) { setErr('新增失敗：' + (e.code || e.message)); }
    setBusy(false);
  };

  return (
    <div className="roster-wrap">
      {/* v339: 多位老師各帶各的學生——預設只看自己的，需要時才切「全部」 */}
      {othersN > 0 && (
        <div className="qm-ownerfilter roster-scope">
          <button className={scope === 'mine' ? 'on' : ''} onClick={() => setScope('mine')}>我帶的學生</button>
          <button className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>全部（{rosterAll.length}）</button>
        </div>
      )}
      <div className="roster-form">
        <input
          className="roster-input"
          placeholder="學生 Google email（學校帳號會自動帶年級）"
          value={email}
          onChange={e => {
            const v = e.target.value;
            setEmail(v);
            const g = window.gradeFromEmail(v);
            if (g) setGrade(g); // leNN 開頭 → 自動選對年級
          }}
          onKeyDown={e => e.key === 'Enter' && handleAdd()}
        />
        <input
          className="roster-input roster-input-name"
          placeholder="姓名"
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleAdd()}
        />
        <select className="roster-input roster-input-grade" value={grade} onChange={e => setGrade(e.target.value)}>
          {['g1','g2','g3','g4','g5','g6'].map(g => <option key={g} value={g}>{g.toUpperCase()}</option>)}
        </select>
        <button className="roster-add-btn" onClick={handleAdd} disabled={busy}>＋ 新增</button>
      </div>
      {err && <div className="roster-err">⚠️ {err}</div>}

      <div className="roster-hint">
        名單在「部署新版 firestore.rules」後才會生效 — 屆時只有名單內（啟用中）的學生能看到課程內容。
      </div>

      {roster.length === 0 ? (
        <div className="dt-empty"><p>名單是空的</p><p className="dt-empty-hint">把學生的 Google email 加進來，部署規則後就只有他們能使用。</p></div>
      ) : (
        <div className="roster-list">
          {roster.map(s => (
            <div key={s.email} className={`roster-row${s.active === false ? ' inactive' : ''}`}>
              <div className="roster-row-info">
                <span className="roster-row-name">{s.name || '—'}</span>
                <span className="roster-row-email">{s.email}</span>
              </div>
              {/* 看「全部」時標出這位學生是誰帶的 */}
              {scope === 'all' && teacherOf(s) !== myEmail && (
                <span className="roster-row-teacher" title={teacherOf(s)}>
                  {teacherOf(s).split('@')[0]} 帶
                </span>
              )}
              <span className="roster-row-grade">{(s.grade || '').toUpperCase()}</span>
              <button
                className="roster-toggle-btn"
                onClick={() => window.setRosterStudentActive(s.email, s.active === false)}
                title={s.active === false ? '重新啟用' : '停用（保留資料）'}
              >{s.active === false ? '已停用' : '啟用中'}</button>
              <button
                className="roster-del-btn"
                onClick={() => { if (confirm(`確定刪除 ${s.email}？`)) window.deleteRosterStudent(s.email); }}
                title="刪除"
              ><window.Icon name="trash" size={13}/></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── LINE 通知（發公告）分頁 ───────────────────────────── */
function LineNotify() {
  /* v534：聊天室擬好的稿子（app.jsx 放的字條）。讀完要清掉，
     不然他下次自己開這一頁，上次那篇又會跑出來。 */
  const draft = (() => { try { const d = window.__notifyDraft; window.__notifyDraft = null; return d || null; }
                         catch (e) { return null; } })();
  const [text, setText]     = useDash(draft ? (draft.text || '') : '');
  const [pass, setPass]     = useDash(() => {
    try { return localStorage.getItem('lineAdminPass') || ''; } catch (e) { return ''; }
  });
  const [busy, setBusy]     = useDash(false);
  const [msg,  setMsg]      = useDash(null);       // { type:'ok'|'err', text }
  const [target, setTarget] = useDash(draft ? (draft.target || 'all') : 'all'); // 'all' | 'grade' | 'students'
  const [grade, setGrade]   = useDash(draft ? (draft.grade || '') : '');        // 選定年級
  const [picked, setPicked] = useDash([]);         // 選定學生 email
  const [roster, setRoster] = useDash([]);

  useDashE(() => window.subscribeRoster(setRoster, () => {}), []);

  const activeStudents = roster.filter(s => s.active !== false);
  const grades = Array.from(new Set(activeStudents.map(s => s.grade).filter(Boolean))).sort();

  const targetLabel = target === 'all' ? '全班（所有好友）'
    : target === 'grade' ? (grade ? grade.toUpperCase() + ' 年級' : '（尚未選年級）')
    : (picked.length ? `指定 ${picked.length} 位學生` : '（尚未選學生）');

  const send = async () => {
    setMsg(null);
    const t = text.trim();
    if (!t)                                     { setMsg({ type: 'err', text: '請先輸入公告內容' }); return; }
    if (!pass.trim())                           { setMsg({ type: 'err', text: '請先輸入管理密碼' }); return; }
    if (target === 'grade' && !grade)           { setMsg({ type: 'err', text: '請先選一個年級' }); return; }
    if (target === 'students' && !picked.length){ setMsg({ type: 'err', text: '請先選至少一位學生' }); return; }
    if (!confirm(`確定發送給「${targetLabel}」嗎？\n\n${t.slice(0, 80)}${t.length > 80 ? '…' : ''}`)) return;

    setBusy(true);
    try {
      try { localStorage.setItem('lineAdminPass', pass); } catch (e) {}
      let result;
      if (target === 'all')        result = await window.lineBroadcast(t, pass);
      else if (target === 'grade') result = await window.linePush({ type: 'grade', grade }, t, pass);
      else                         result = await window.linePush({ type: 'students', emails: picked }, t, pass);
      const n = result && result.count;
      setMsg({ type: 'ok', text: `✅ 已送出${n ? `給 ${n} 位家長` : ''}！` });
      setText('');
    } catch (e) {
      const m = e.message === 'unauthorized'  ? '管理密碼錯誤，請確認和 Worker 設定的 ADMIN_PASS 一致'
              : e.message === 'no_recipients' ? '這個對象目前沒有已綁定的家長 — 請先請他們加好友＋回覆姓名綁定'
              : e.message === 'empty'         ? '內容是空的'
              : e.message === 'too_long'      ? '內容太長了（上限 4900 字）'
              : 'LINE 發送失敗（' + (e.message || '') + '）' + (e.detail ? '：' + e.detail : '');
      setMsg({ type: 'err', text: '⚠️ ' + m });
    }
    setBusy(false);
  };

  return (
    <div className="notify-wrap">
      <div className="notify-card">
        <label className="notify-label">發送對象</label>
        <div className="notify-target">
          <button className={target === 'all' ? 'on' : ''} onClick={() => setTarget('all')}>全班</button>
          <button className={target === 'grade' ? 'on' : ''} onClick={() => setTarget('grade')}>年級</button>
          <button className={target === 'students' ? 'on' : ''} onClick={() => setTarget('students')}>個別</button>
        </div>

        {target === 'grade' && (
          <div className="notify-picker">
            {grades.length === 0
              ? <span className="notify-hint">名單裡還沒有年級資料</span>
              : grades.map(g => (
                  <button key={g} className={`notify-chip${grade === g ? ' on' : ''}`} onClick={() => setGrade(g)}>{g.toUpperCase()}</button>
                ))}
          </div>
        )}
        {target === 'students' && (
          <div className="notify-picker notify-picker-list">
            {activeStudents.length === 0
              ? <span className="notify-hint">名單是空的（先到「學生名單」新增）</span>
              : activeStudents.map(s => {
                  const on = picked.includes(s.email);
                  return (
                    <button
                      key={s.email}
                      className={`notify-chip${on ? ' on' : ''}`}
                      onClick={() => setPicked(on ? picked.filter(e => e !== s.email) : [...picked, s.email])}
                    >{s.name || s.email}<em>{(s.grade || '').toUpperCase()}</em></button>
                  );
                })}
          </div>
        )}
        {target !== 'all' && <div className="notify-hint">年級／個別只會發給「已綁定」的家長（未綁定收不到）。</div>}

        <label className="notify-label">公告內容</label>
        <textarea
          className="notify-textarea"
          placeholder="例如：這週作業請在週五前完成，有問題隨時問老師 📚"
          value={text}
          maxLength={4900}
          rows={5}
          onChange={e => setText(e.target.value)}
        />
        <div className="notify-count">{text.length} / 4900</div>

        <label className="notify-label">管理密碼</label>
        <input
          className="notify-pass"
          type="password"
          placeholder="你在 Worker 設定的 ADMIN_PASS"
          value={pass}
          onChange={e => setPass(e.target.value)}
        />
        <div className="notify-hint">密碼只存在你這台裝置的瀏覽器，不會上傳、也不寫進程式碼。</div>

        <button className="notify-send" onClick={send} disabled={busy}>
          {busy ? '發送中…' : `📢 發送給${target === 'all' ? '全班' : target === 'grade' ? (grade ? grade.toUpperCase() : '年級') : (picked.length ? picked.length + '位學生' : '個別')}`}
        </button>

        {msg && <div className={`notify-msg ${msg.type}`}>{msg.text}</div>}
      </div>

      <aside className="notify-side">
        <h4>三種對象</h4>
        <ol>
          <li><b>全班</b>：發給所有加好友的人（含未綁定）</li>
          <li><b>年級</b>：只發某年級（要已綁定）</li>
          <li><b>個別</b>：只發選定的學生（要已綁定）</li>
        </ol>
        <p className="notify-note">「年級／個別」靠家長綁定才知道發給誰 → 見「🔗 LINE 綁定」分頁。</p>
      </aside>
    </div>
  );
}

/* ── LINE 綁定管理分頁 ─────────────────────────────────── */
function LineLink() {
  const [roster, setRoster] = useDash([]);
  const [links,  setLinks]  = useDash(null); // { lineUserId: [{email,name,grade}] }
  const [busy,   setBusy]   = useDash(false);
  const [msg,    setMsg]    = useDash(null);
  const [pass,   setPass]   = useDash(() => {
    try { return localStorage.getItem('lineAdminPass') || ''; } catch (e) { return ''; }
  });

  const [diag,   setDiag]   = useDash(null);   // v425：最近 30 則 LINE 訊息的處理紀錄

  useDashE(() => window.subscribeRoster(setRoster, () => {}), []);

  const load = async (r, p) => {
    const rr = r || roster;
    const pp = (p != null ? p : pass).trim();
    if (!pp) { setMsg({ type: 'err', text: '請先輸入管理密碼（和發公告用的同一組）' }); return; }
    setBusy(true); setMsg(null);
    try {
      try { localStorage.setItem('lineAdminPass', pp); } catch (e) {}
      await window.lineSyncRoster(rr, pp);        // 先把最新名單推上 Worker
      const data = await window.lineGetLinks(pp); // 再讀綁定狀態
      setLinks(data.links || {});
      // 診斷紀錄讀不到（Worker 還沒更新）也不影響綁定狀態
      try { const d = await window.lineDiag(pp); setDiag(d.list || []); } catch (e) { setDiag(null); }
    } catch (e) {
      setMsg({ type: 'err', text: e.message === 'unauthorized' ? '⚠️ 管理密碼錯誤' : ('⚠️ 讀取失敗：' + (e.message || '')) });
    }
    setBusy(false);
  };

  // 名單到齊且已有密碼 → 自動同步並讀綁定（只跑一次）
  useDashE(() => {
    if (roster.length && pass.trim() && links === null) load(roster, pass);
  }, [roster]);

  const doUnlink = async (uid, email, name) => {
    if (!confirm(`確定解除「${name}」的綁定嗎？之後這位家長就收不到與 ${name} 有關的提醒。`)) return;
    try { await window.lineUnlink(uid, email, pass); await load(); }
    catch (e) { setMsg({ type: 'err', text: '⚠️ 解除失敗：' + (e.message || '') }); }
  };

  const boundEmails = new Set();
  Object.values(links || {}).forEach(arr => (arr || []).forEach(x => boundEmails.add(String(x.email).toLowerCase())));
  const activeStudents = roster.filter(s => s.active !== false);
  // v418：家長是用「名字」綁定的，所以名單本身要先體檢。
  // 康橋帳號綁的是英文名字 → 只要全是英文，LINE 就會直接叫家長「回覆英文名字」。
  // v425：沒填名字的（例如老師自己的測試帳號）Worker 本來就不會拿來比對，
  //       這裡以前卻把它算成「不是英文名字」→ 跳出一個假警告。分開算。
  const noName = activeStudents.filter(s => !String(s.name || '').trim());
  const named = activeStudents.filter(s => String(s.name || '').trim());
  const badNames = named.filter(s => !/^[A-Za-z][A-Za-z .'\u2019-]*$/.test(String(s.name || '').trim()));
  const dupNames = (() => {
    const seen = {}, out = [];
    activeStudents.forEach(s => {
      const k = String(s.name || '').toLowerCase().replace(/[\s.'\u2019_-]/g, '');
      if (!k) return;
      if (seen[k]) { if (out.indexOf(seen[k].name) < 0) out.push(seen[k].name); } else seen[k] = s;
    });
    return out;
  })();
  const allEnglish = named.length > 0 && badNames.length === 0;
  const unbound = activeStudents.filter(s => !boundEmails.has(String(s.email).toLowerCase()));
  const linkEntries = Object.entries(links || {});

  return (
    <div className="notify-wrap">
      <div className="notify-card">
        <div className="linkbind-head">
          <div>
            <b>家長綁定狀態</b>
            {links !== null && (
              <span className="linkbind-summary">
                {linkEntries.length} 個 LINE 已綁 · {boundEmails.size}/{activeStudents.length} 位學生已連結
              </span>
            )}
          </div>
          <button className="roster-toggle-btn" onClick={() => load()} disabled={busy}>
            {busy ? '更新中…' : '↻ 重新整理'}
          </button>
        </div>

        {/* v394: 本來是「有密碼就不顯示輸入框」——密碼存錯時會變成
            只看到「管理密碼錯誤」卻沒有地方可以改，是死路。改成一律顯示。 */}
        {(true) && (
          <div className="linkbind-passrow">
            <input
              className="notify-pass" type="password" placeholder="管理密碼（ADMIN_PASS）"
              value={pass} onChange={e => setPass(e.target.value)}
            />
            <button className="notify-send linkbind-passbtn" onClick={() => load(roster, pass)} disabled={busy}>確認</button>
          </div>
        )}

        {msg && <div className={`notify-msg ${msg.type}`}>{msg.text}</div>}

        {/* v418：名單體檢——家長打字綁定成不成功，全看這裡 */}
        {activeStudents.length > 0 && (
          <div className={'linkbind-check' + (badNames.length || dupNames.length ? ' warn' : '')}>
            {allEnglish
              ? <p>✅ 名單 {named.length} 位<b>全部都是英文名字</b>——LINE 會直接請家長「回覆孩子的英文名字」。</p>
              : <p>⚠️ 有 {badNames.length} 位<b>不是純英文名字</b>，LINE 會改用「請回覆孩子的姓名」這種說法：
                  {' '}{badNames.slice(0, 8).map(s => s.name || s.email).join('、')}{badNames.length > 8 ? ' …' : ''}
                </p>}
            {dupNames.length > 0 && (
              <p>⚠️ 名單裡有<b>同名</b>的學生（{dupNames.join('、')}）——家長打這個名字時系統不會亂猜，會請他聯絡你，你再手動處理。</p>
            )}
            {noName.length > 0 && (
              <p className="soft">ℹ️ 有 {noName.length} 位<b>沒有填名字</b>（{noName.map(s => s.email).join('、')}），家長沒辦法用名字綁定——是測試帳號的話不用理它。</p>
            )}
          </div>
        )}

        {links === null ? (
          !busy && pass.trim() && <div className="roster-hint">載入中…（若一直沒反應，按「重新整理」）</div>
        ) : (
          <>
            {/* 已綁定 */}
            {linkEntries.length === 0 ? (
              <div className="dt-empty"><p>還沒有人綁定</p><p className="dt-empty-hint">請家長加官方帳號好友後，依照對話回覆孩子的名字即可綁定（一個 LINE 最多 2 位孩子）。</p></div>
            ) : (
              <div className="roster-list">
                {linkEntries.map(([uid, arr]) => (
                  <div key={uid} className="linkbind-row">
                    <div className="linkbind-kids">
                      {(arr || []).map(x => (
                        <span key={x.email} className="linkbind-kid">
                          {x.name}<em>{(x.grade || '').toUpperCase()}</em>
                          <button className="linkbind-x" title="解除綁定" onClick={() => doUnlink(uid, x.email, x.name)}>×</button>
                        </span>
                      ))}
                    </div>
                    <span className="linkbind-uid" title={uid}>LINE …{String(uid).slice(-6)}</span>
                  </div>
                ))}
              </div>
            )}

            {/* 未綁定 */}
            {unbound.length > 0 && (
              <div className="linkbind-unbound">
                <b>尚未綁定（{unbound.length}）</b>
                <div className="linkbind-unbound-list">
                  {unbound.map(s => (
                    <span key={s.email} className="linkbind-chip">{s.name || s.email}<em>{(s.grade || '').toUpperCase()}</em></span>
                  ))}
                </div>
                <p className="linkbind-note">提醒這些孩子的家長：加官方帳號好友 <b>@247igfhl</b> → 依照對話回覆孩子的名字即可。</p>
              </div>
            )}

            {/* v425：家長說「傳了沒反應」時，這裡看得到每一則是怎麼處理的 */}
            {diag && (
              <details className="diag-box">
                <summary>🩺 最近的 LINE 對話紀錄（{diag.length} 則）—— 家長說「沒回應」時看這裡</summary>
                {diag.length === 0 ? <p className="linkbind-note">還沒有紀錄（Worker 更新之後的訊息才會記）。</p> : (
                  <div className="diag-list">
                    {diag.map((d, i) => {
                      const okReply = d.reply === 200 || d.push === 200 || d.kind === 'quiet' || d.kind === 'ignored';
                      const kindZh = { welcome: '加好友', homework: '查作業', text: '文字回覆', contact: '請私訊老師本人', quiet: '沒有回覆', ignored: '貼圖/其他' }[d.kind] || d.kind || '—';
                      // v427：看得出這一則是走哪條路——⚡ 關鍵字秒回、🤖 問了 AI、📋 AI 沒回退回規則、🧮 今天 AI 次數用完
                      const p = String(d.path || '');
                      const pathZh = !p ? '' : p === 'fast' ? '⚡ 秒回' : p === 'rules' ? '📋 規則（AI 沒回）' : p === 'quota' ? '🧮 今天 AI 次數用完'
                        : p.indexOf('ai:') === 0 ? '🤖 AI' + (typeof d.aiMs === 'number' ? ` ${(d.aiMs / 1000).toFixed(1)}s` : '') : p;
                      return (
                        <div key={i} className={'diag-row' + (okReply && !d.err ? '' : ' bad')}>
                          <span className="diag-at">{d.at}</span>
                          <span className="diag-u">{d.u}</span>
                          <span className="diag-t">{d.text || '（' + (d.type || '') + '）'}</span>
                          <span className="diag-k">{kindZh}{d.kids ? `・${d.kids} 位孩子` : ''}{pathZh ? `・${pathZh}` : ''}</span>
                          <span className="diag-r">
                            {d.err ? '❌ 程式錯誤'
                              : d.reply === 200 ? '✅ 已回覆'
                              : d.push === 200 ? '⚠️ 回覆失敗，已改用推播補送'
                              : d.reply ? '❌ 回覆失敗 ' + d.reply
                              : '—'}
                            {typeof d.ms === 'number' ? `（${(d.ms / 1000).toFixed(1)} 秒）` : ''}
                          </span>
                          {(d.err || d.replyErr || d.pushErr) && <code className="diag-e">{d.err || d.pushErr || d.replyErr}</code>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </details>
            )}
          </>
        )}
      </div>

      <aside className="notify-side">
        <h4>家長怎麼綁定？</h4>
        <ol>
          <li>加官方帳號好友 <b>@247igfhl</b></li>
          <li>官方帳號的歡迎訊息之後，會再問一次孩子的名字</li>
          <li>回覆{allEnglish ? '孩子的英文名字（例：Emma）' : '孩子的姓名'}，系統自動配對名單</li>
          <li>綁好第一位後會問「還有第二位嗎？」<br />有就再打一個名字，沒有就回「沒有」</li>
        </ol>
        <p className="notify-note">
          兩位孩子也可以<b>一次打完</b>：<code>Emma &amp; Ryan</code>（逗號、頓號、and、和、跟 都通）。
          大小寫、空格都沒關係。
        </p>
        <p className="notify-note">一個 LINE <b>最多綁 2 位</b>孩子；第三位以上請家長聯絡你，由你在上面手動處理。</p>
        <p className="notify-note">綁定後才收得到「按年級／個別」通知與作業提醒。配不到名字時系統不會亂猜，會請家長聯絡你。</p>

        <h4>家長在聊天室能做的三件事</h4>
        <ol className="notify-cmds">
          <li><code>練習</code>　拿到練習網站連結</li>
          <li><code>作業</code>　現場查孩子還有哪些沒完成</li>
          <li><code>孩子</code>　新增或刪除要收通知的孩子<br />（<code>新增 Eric</code>／<code>刪除 Eric</code> 一句就完成）</li>
        </ol>
        <p className="notify-note">
          不一定要用選單——「網站在哪」「功課寫完了嗎」「弟弟也要收」這種話都聽得懂。
          其他無關的訊息會隨機回一句有禮貌的話，<b>同一個人 10 分鐘內只回一次</b>，
          家長連打好幾句不會被洗版；那些話請到 <b>LINE 官方帳號管理後台 → 聊天</b> 看。
        </p>
      </aside>
    </div>
  );
}

/* ── 集點（星星）v342 ──────────────────────────────────── */
const MX_KIND_ZH = { hat: '頭飾', item: '配件', fx: '特效', voice: '聲音', dance: '動作', pet: '夥伴' };   // rename 不標（名字本身就是「改名卡」）

/* ══ v698 ✏️ 修正單字卡資料錯誤 ═════════════════════════════════════════════
   例句殘留底線／錯字、多餘空白、中文尾巴的「；」、缺句號——規則寫死在 data.js 的 CARD_FIX_RULES（Alan 逐組確認過 A~F）。
   流程：掃描（只讀）→ 每一組列出「改之前 → 改之後」→ 你勾選 → 先備份（這台裝置＋下載檔案）→ 套用（交易裡重新驗舊文字）。 */
const CARDFIX_GROUPS = {
  A: 'A　例句殘留底線／錯字', B: 'B　壞掉的整句（用新寫的句子）', C: 'C　多餘空白（頭尾、連續）',
  D: 'D　中文結尾多了「；」', E: 'E　中文改寫', F: 'F　例句缺結尾句號',
};
function CardFix() {
  const [scan, setScan] = useDash(null);
  const [sel, setSel]   = useDash({ A: true, B: true, C: true, D: true, E: true, F: true });
  const [busy, setBusy] = useDash(false);
  const [msg, setMsg]   = useDash(null);
  const [err, setErr]   = useDash(null);
  const GN = { g1: 'G1', g2: 'G2', g3: 'G3', g4: 'G4', g5: 'G5', g6: 'G6' };
  const ALL = Object.keys(CARDFIX_GROUPS);

  const doScan = async () => {
    setBusy(true); setErr(null);
    try { setScan(await window.scanCardFixes(ALL)); } catch (e) { setErr('掃描失敗：' + (e.code || e.message)); }
    setBusy(false);
  };
  useDashE(() => { doScan(); }, []);

  const rows = scan ? Object.keys(scan).flatMap(g => scan[g].map(c => ({ g, ...c }))) : [];
  const byGrp = {}; rows.forEach(r => { (byGrp[r.grp] = byGrp[r.grp] || []).push(r); });
  const chosenGroups = ALL.filter(k => sel[k] && (byGrp[k] || []).length);
  const nChosen = chosenGroups.reduce((n, k) => n + byGrp[k].length, 0);

  const doApply = async () => {
    if (!nChosen) return;
    if (!window.confirm(`要修正這 ${nChosen} 處單字卡文字嗎？\n\n${chosenGroups.map(k => CARDFIX_GROUPS[k] + '：' + byGrp[k].length + ' 處').join('\n')}\n\n改之前會先備份到這台裝置並下載一份檔案。`)) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      const backup = { at: Date.now(), note: 'v698 修正單字卡前的備份（每一處：年級／週次／類別／單元／第幾張卡／欄位／改之前／改之後）',
        changes: rows.filter(r => chosenGroups.indexOf(r.grp) >= 0).map(({ g, wid, cat, itemId, itemTitle, cardIdx, term, field, before, after, grp }) => ({ g, wid, cat, itemId, itemTitle, cardIdx, term, field, before, after, grp })) };
      const json = JSON.stringify(backup, null, 1);
      localStorage.setItem('alans-english-cardfix-backup-' + backup.at, json);   // 備份寫不進去就不改
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        a.download = `cardfix-backup-${new Date(backup.at).toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) {}
      const r = await window.applyCardFixes(chosenGroups);
      const n = Object.keys(r).reduce((k, g) => k + r[g], 0);
      setMsg(`✅ 已修正 ${n} 處。`);
      await doScan();
    } catch (e) { setErr('修正失敗：' + (e.code || e.message) + '——沒改到的部分原樣保留。'); }
    setBusy(false);
  };

  return (
    <div className="seedc cardfix">
      <h3>✏️ 修正單字卡資料</h3>
      <p className="seedc-hint">規則是你確認過的（A～F）。只在「現在的文字剛好等於舊文字」時才改——你之後自己改過的卡不會被蓋掉。只動單字卡的單字、中文、例句三個欄位。</p>
      {err && <div className="seedc-err">⚠ {err}</div>}
      {msg && <div className="seedc-ok">{msg}</div>}
      {busy && !scan && <div className="seedc-hint">讀取雲端中…</div>}
      {scan && rows.length === 0 && <div className="seedc-ok">✨ 沒有需要修正的了。</div>}
      {ALL.map(k => (byGrp[k] || []).length > 0 && (
        <div key={k} className="seedc-grade">
          <label className="cardfix-hd">
            <input type="checkbox" disabled={busy} checked={!!sel[k]} onChange={e => setSel(s => ({ ...s, [k]: e.target.checked }))}/>
            <b>{CARDFIX_GROUPS[k]}</b><em>{byGrp[k].length} 處</em>
          </label>
          <details>
            <summary>看每一處（改之前 → 改之後）</summary>
            {byGrp[k].map((r, i) => (
              <div key={i} className="seedc-row">
                <code>{GN[r.g]} {r.wid}</code><span>{r.itemTitle} · {r.term}（{r.field}）</span>
                <div className="cardfix-diff"><s>{JSON.stringify(r.before)}</s><br/><b>{JSON.stringify(r.after)}</b></div>
              </div>
            ))}
          </details>
        </div>
      ))}
      <div className="seedc-btns">
        <button className="btn ghost" onClick={doScan} disabled={busy}>↻ 重新掃描</button>
        <button className="btn danger" onClick={doApply} disabled={busy || !nChosen}>修正選取的 {nChosen} 處</button>
      </div>
    </div>
  );
}

/* ══ v693 🧹 清理「看不到的種子週」══════════════════════════════════════
   舊版把種子週寫進雲端 G2／G5／G6／G3 的課程文件：留在 weeks 裡、不在週次順序裡——畫面看不到，只是垃圾。
   流程：① 掃描（只讀）列出名單上、雲端真的有的週 → ② 你確認 → ③ 先把這幾週的完整內容備份（存在這台裝置＋下載一份檔案）
         → ④ 交易裡再驗一次（不在週次順序、0 題）才刪。
   ⚠ 名單寫死在 data.js 的 SEED_CLEANUP_LIST（Alan 逐筆確認過），不是「掃到什麼刪什麼」；有內容的週永遠不會被勾選或刪除。 */
function SeedCleanup() {
  const [scan, setScan]   = useDash(null);     // { g: [{ id, label, dateRange, items, inOrder, ok, why, week }] }
  const [sel, setSel]     = useDash({});       // 'g|id' → true
  const [busy, setBusy]   = useDash(false);
  const [msg, setMsg]     = useDash(null);
  const [err, setErr]     = useDash(null);
  const GN = { g2: 'G2', g3: 'G3', g5: 'G5', g6: 'G6' };

  const doScan = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await window.scanHiddenSeedWeeks();
      setScan(r);
      const s = {}; Object.keys(r).forEach(g => r[g].forEach(x => { if (x.ok) s[g + '|' + x.id] = true; })); setSel(s);
    } catch (e) { setErr('掃描失敗：' + (e.code || e.message)); }
    setBusy(false);
  };
  useDashE(() => { doScan(); }, []);

  const chosen = scan ? Object.keys(scan).flatMap(g => scan[g].filter(x => x.ok && sel[g + '|' + x.id]).map(x => ({ g, ...x }))) : [];
  const total = scan ? Object.keys(scan).reduce((n, g) => n + scan[g].length, 0) : 0;

  const doDelete = async () => {
    if (!chosen.length) return;
    const list = chosen.map(x => `${GN[x.g]}　${x.id}`).join('\n');
    if (!window.confirm(`要刪掉這 ${chosen.length} 個「看不到的空白種子週」嗎？\n\n${list}\n\n刪除前會先備份到這台裝置並下載一份檔案。\n這些週不在週次順序裡、也沒有任何題目。`)) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      /* ① 先備份——存在這台裝置＋下載成檔案。備份寫不進去（滿了／被擋）就不刪。 */
      const backup = { at: Date.now(), note: 'v693 清理看不到的種子週前的備份（每個年級 → 週次 id → 整週內容）', removed: {} };
      chosen.forEach(x => { (backup.removed[x.g] = backup.removed[x.g] || {})[x.id] = x.week; });
      const json = JSON.stringify(backup, null, 1);
      localStorage.setItem('alans-english-seedclean-backup-' + backup.at, json);
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        a.download = `seed-weeks-backup-${new Date(backup.at).toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) {}
      /* ② 真的刪（交易裡再驗一次） */
      const sel2 = {}; chosen.forEach(x => { (sel2[x.g] = sel2[x.g] || []).push(x.id); });
      const r = await window.purgeHiddenSeedWeeks(sel2);
      const n = Object.keys(r.deleted).reduce((k, g) => k + r.deleted[g].length, 0);
      setMsg(`✅ 已刪掉 ${n} 個種子週。` + (r.skipped.length ? `　另外 ${r.skipped.length} 個沒刪（${r.skipped.map(x => `${GN[x.g]} ${x.id}：${x.why}`).join('；')}）。` : ''));
      await doScan();
    } catch (e) { setErr('刪除失敗：' + (e.code || e.message) + '——沒有刪到的部分原樣保留。'); }
    setBusy(false);
  };

  return (
    <div className="seedc">
      <h3>🧹 清理看不到的種子週</h3>
      <p className="seedc-hint">這些是舊版留在雲端的空白種子週：<b>不在週次順序裡、一題都沒有</b>，所以畫面和學生都看不到，只是垃圾。名單是你確認過的（G2 6 筆、G5 8 筆、G6 8 筆、G3 的 2025-W13 與 2025-W17）。</p>
      {err && <div className="seedc-err">⚠ {err}</div>}
      {msg && <div className="seedc-ok">{msg}</div>}
      {busy && !scan && <div className="seedc-hint">讀取雲端中…</div>}
      {scan && total === 0 && <div className="seedc-ok">✨ 名單上的種子週雲端都已經沒有了，沒有需要清理的。</div>}
      {scan && Object.keys(scan).map(g => scan[g].length > 0 && (
        <div key={g} className="seedc-grade">
          <b>{GN[g]}（{scan[g].length}）</b>
          {scan[g].map(x => (
            <label key={x.id} className={'seedc-row' + (x.ok ? '' : ' no')}>
              <input type="checkbox" disabled={!x.ok || busy} checked={!!sel[g + '|' + x.id]}
                onChange={e => setSel(s => ({ ...s, [g + '|' + x.id]: e.target.checked }))}/>
              <code>{x.id}</code>
              <span>{x.label || '—'}　{x.dateRange || ''}</span>
              <em>{x.ok ? '空白、不在週次順序 → 可以刪' : '⛔ 不會刪：' + x.why}</em>
            </label>
          ))}
        </div>
      ))}
      <div className="seedc-btns">
        <button className="btn ghost" onClick={doScan} disabled={busy}>↻ 重新掃描</button>
        <button className="btn danger" onClick={doDelete} disabled={busy || !chosen.length}>刪除選取的 {chosen.length} 個</button>
      </div>
    </div>
  );
}

function StarsManager({ roster, myEmail, ownerEmail, stuScope, students, weeksFor, weekOrder, dataFor }) {
  const [stars, setStars] = useDash({});
  const [sel, setSel]     = useDash(null);     // 選中的學生 email
  const [amount, setAmount] = useDash('');
  const [note, setNote]     = useDash('');
  const [date, setDate]     = useDash(() => new Date().toISOString().slice(0, 10));
  const [err, setErr]       = useDash(null);
  const [busy, setBusy]     = useDash(false);

  useDashE(() => window.subscribeAllStars(setStars, () => setErr('讀取失敗 — 請先在 Firebase Console 發布新版 firestore.rules')), []);
  /* v681（Alan：「學生按兌換我都收不到」）：學生的兌換申請（redeems）。申請不扣星星，
     老師按「已給他，扣點」才寫一筆負數到 stars。 */
  const [redeems, setRedeems] = useDash([]);
  const [redeemErr, setRedeemErr] = useDash(null);
  /* v690：兌換申請裡的星星數是學生那邊送來的（可以被改），扣點一律以「商店現價」為準。 */
  const [shopNow, setShopNow] = useDash(null);
  useDashE(() => (window.subscribeShop ? window.subscribeShop(setShopNow, () => {}) : undefined), []);
  const priceOf = (r) => {
    const it = (shopNow || []).find(x => x && String(x.id) === String(r.itemId));
    const shop = it ? Math.round(Number(it.cost) || 0) : 0;
    return { cost: shop > 0 ? shop : Number(r.cost), shop: shop > 0 ? shop : null, asked: Number(r.cost) };
  };
  useDashE(() => (window.subscribeAllRedeems
    ? window.subscribeAllRedeems(setRedeems, () => setRedeemErr('讀不到兌換申請 — 請先在 Firebase Console 發布新版 firestore.rules（v681 新增 redeems）'))
    : undefined), []);

  // 只列自己帶的學生（跟後台其他分頁一致）
  const teacherOf = (s) => String(s.teacher || ownerEmail).toLowerCase();
  const list = (roster || [])
    .filter(s => s.active !== false)
    .filter(s => stuScope === 'all' || teacherOf(s) === myEmail);

  // v361: 自動集點（完成練習給的星星）——跟學生端用同一個函式算，兩邊數字才會一致
  const autoOf = useDashM(() => {
    const m = {};
    if (!window.computeAutoStars) return m;
    (students || []).forEach(st => {
      const em = String(st.email || '').toLowerCase();
      if (!em) return;
      // v434：自動集點也要用這位學生自己年級的課程，不然別班的星星算不出來
      const d = dataFor ? dataFor(st) : null;
      const wk = d ? d.weeks : (weeksFor ? weeksFor(st) : null);
      if (!wk) return;
      const a = window.computeAutoStars(wk, (d && d.order) || weekOrder, st.items || {}, { cloudShape: true });
      // v362: 每日簽到
      const c = window.computeCheckin ? window.computeCheckin(st.checkin) : { total: 0, entries: [] };
      // v612：訂正錯題與 Trick or Treat——學生端早就算進去了，後台以前少了訂正這一塊，兩邊對不起來
      const f = window.computeFixedStars ? window.computeFixedStars(st.fixed) : { total: 0, entries: [] };
      const tr = window.computeTreatStars ? window.computeTreatStars(st.treat, st.uid) : { total: 0, entries: [] };
      m[em] = { total: a.total + c.total + f.total + tr.total, entries: [...a.entries, ...c.entries, ...f.entries, ...tr.entries] };
    });
    return m;
  }, [students, weeksFor, weekOrder, dataFor]);
  const autoTotal = (email) => ((autoOf[String(email || '').toLowerCase()] || {}).total || 0);
  /* v448（Alan：「Tayler 的點數應該不是 570，因為他有買裝扮了」）——
     學生端的星星本來就是「賺到的 − 花掉的」（v442），老師端卻只加不減 → 兩邊對不起來。
     花掉的＝買吉祥物裝扮（記在 progress/{uid}.mx），所以這裡用同一個 mxSpent 算。 */
  const mxOf = useDashM(() => {
    const m = {};
    (students || []).forEach(st => { const em = String(st.email || '').toLowerCase(); if (em) m[em] = st.mx || {}; });
    return m;
  }, [students]);
  const uidOf = useDashM(() => {
    const m = {};
    (students || []).forEach(st => { const em = String(st.email || '').toLowerCase(); if (em) m[em] = st.uid; });
    return m;
  }, [students]);
  const spentOf = (email) => (window.mxSpent ? window.mxSpent(mxOf[String(email || '').toLowerCase()] || {}) : 0);
  const balanceOf = (email) => (((stars[String(email || '').toLowerCase()] || {}).balance) || 0) + autoTotal(email) - spentOf(email);

  const cur = sel ? (stars[String(sel).toLowerCase()] || { balance: 0, entries: [] }) : null;
  const curAuto = sel ? (autoOf[String(sel).toLowerCase()] || { total: 0, entries: [] }) : { total: 0, entries: [] };
  const curMx = sel ? (mxOf[String(sel).toLowerCase()] || {}) : {};
  const curSpent = sel ? spentOf(sel) : 0;
  const curBuys = (sel && window.mxPurchases) ? window.mxPurchases(curMx) : [];
  const curStudent = list.find(s => String(s.email).toLowerCase() === String(sel).toLowerCase());

  /* v448：退掉一件裝扮。星星是算出來的——東西一拿掉，點數自己就回去了。 */
  const refund = async (b) => {
    const uid = uidOf[String(sel).toLowerCase()];
    if (!uid) { setErr('這位學生還沒有登入過（找不到他的進度資料），沒辦法退。'); return; }
    if (!confirm(`確定把「${b.zh}」退掉嗎？\n${b.cost} 顆星星會退回給他。`)) return;
    setBusy(true);
    setErr(null);
    const r = await window.mxRefund(uid, b.id, curMx);
    if (!r.ok) {
      setErr(r.reason === 'save'
        ? '退費失敗（權限）——請先到 Firebase Console 發布新版 firestore.rules（v448 加了「老師可以退學生的裝扮」那一條）。'
        : '退費失敗：' + r.reason);
    }
    setBusy(false);
  };

  const add = async (signedAmount) => {
    setErr(null);
    const n = Number(signedAmount != null ? signedAmount : amount);
    if (!sel) { setErr('請先選一位學生'); return; }
    if (!n || !isFinite(n)) { setErr('請輸入星星數（扣點請加負號，例如 -3000）'); return; }
    setBusy(true);
    try {
      await window.addStarEntry(sel, { amount: n, note, date, name: (curStudent && curStudent.name) || '' });
      setAmount(''); setNote('');
    } catch (e) {
      setErr(e.message === 'invalid-amount' ? '星星數不正確' : '寫入失敗：' + (e.code || e.message));
    }
    setBusy(false);
  };

  /* v385: 吉祥物帽子是虛擬商品——扣點的註記必須含帽子名稱，學生端才認得出來買到了。
     所以給老師一鍵按鈕，不用自己打字（打錯就不會生效）。 */
  const buyHat = async (zh, cost) => {
    if (!sel) { setErr('請先選一位學生'); return; }
    if (!confirm(`確定幫這位學生扣 ${cost} 顆星星，換「${zh}」嗎？`)) return;
    setBusy(true);
    try {
      await window.addStarEntry(sel, { amount: -cost, note: `兌換：${zh}`, date,
        name: (curStudent && curStudent.name) || '' });
    } catch (e) { setErr('寫入失敗：' + (e.code || e.message)); }
    setBusy(false);
  };

  /* v681：把申請標成「已給他」並扣點。先扣點、再改狀態：萬一第二步失敗，頂多是「扣了但還顯示待兌換」，
     不會變成「標成已給卻沒扣」；而且扣點的備註含商品名稱，吉祥物帽子（虛擬商品）才認得出來。 */
  const fulfillRedeem = async (r) => {
    const em = String(r.email || '').toLowerCase();
    const bal = balanceOf(em);
    const stuName = r.name || (list.find(s => String(s.email).toLowerCase() === em) || {}).name || r.email;
    const pr = priceOf(r);
    const diff = pr.shop != null && pr.asked !== pr.shop ? `\n⚠ 申請上寫 ${pr.asked.toLocaleString()}🌟，但商店現價是 ${pr.shop.toLocaleString()}🌟——我會照商店現價扣。` : '';
    if (bal < pr.cost && !confirm(`${stuName} 現在只有 ${bal.toLocaleString()}🌟，不夠 ${pr.cost.toLocaleString()}🌟。\n還是要扣嗎？（餘額會變成負的，系統顯示會停在 0）`)) return;
    if (!confirm(`確定已經把「${r.itemName}」給 ${stuName} 了嗎？\n會扣 ${pr.cost.toLocaleString()}🌟，並把這筆申請標成「已給他」。${diff}`)) return;
    setBusy(true); setErr(null);
    if (window.isRedeemPending && !(await window.isRedeemPending(r.id))) {
      setErr('這筆申請已經被處理或取消了（可能是別的裝置、別位老師、或學生自己取消），所以我沒有扣點。');
      setBusy(false); return;
    }
    try {
      await window.addStarEntry(em, { amount: -Math.abs(pr.cost), note: `兌換：${r.itemName}`, date: new Date().toISOString().slice(0, 10), name: stuName });
      await window.setRedeemStatus(r.id, 'done');
    } catch (e) { setErr('處理失敗：' + (e.code || e.message) + '（如果星星已經被扣了，請到下面的流水帳確認，不要重複扣）'); }
    setBusy(false);
  };
  const cancelRedeemT = async (r) => {
    if (!confirm(`取消「${r.itemName}」這筆申請嗎？不會扣星星。`)) return;
    try { await window.setRedeemStatus(r.id, 'cancelled'); } catch (e) { setErr('取消失敗：' + (e.code || e.message)); }
  };
  const pendingReq = redeems.filter(r => r.status === 'pending');
  const doneReq    = redeems.filter(r => r.status !== 'pending').slice(0, 15);

  const del = async (entry) => {
    if (!confirm(`確定刪除這筆嗎？\n${entry.date}　${entry.amount > 0 ? '+' : ''}${entry.amount}🌟　${entry.note || ''}`)) return;
    try { await window.deleteStarEntry(sel, entry.id); }
    catch (e) { setErr('刪除失敗：' + (e.code || e.message)); }
  };

  return (
    <>
    {/* v681：學生按「兌換」送來的申請——最上面，一進來就看得到 */}
    <div className={'stars-req' + (pendingReq.length ? ' has' : '')}>
      <div className="stars-req-head">
        📬 待兌換 {pendingReq.length > 0 ? <b>{pendingReq.length}</b> : null}
        <span>學生在商店按「兌換」會出現在這裡；你把東西給他之後按「已給他，扣點」才會扣星星。</span>
      </div>
      {redeemErr && <div className="stars-req-err">⚠ {redeemErr}</div>}
      {pendingReq.length === 0 && !redeemErr && <div className="stars-req-empty">目前沒有人在等你兌換 👍</div>}
      {pendingReq.map(r => {
        const em = String(r.email || '').toLowerCase();
        const bal = balanceOf(em);
        const stuName = r.name || (list.find(s => String(s.email).toLowerCase() === em) || {}).name || r.email;
        return (
          <div key={r.id} className="stars-req-row">
            <span className="stars-req-who"><b>{stuName}</b><i>{r.at ? new Date(r.at).toLocaleDateString('zh-TW') : ''}</i></span>
            <span className="stars-req-item">{r.emoji ? r.emoji + ' ' : ''}{r.itemName}</span>
            <span className="stars-req-cost">{priceOf(r).cost.toLocaleString()}🌟<i className={bal < priceOf(r).cost ? 'short' : ''}>（他現在有 {bal.toLocaleString()}）</i>
              {priceOf(r).shop != null && priceOf(r).asked !== priceOf(r).shop && <i className="short" title="申請上的星星數跟商店現價不同，扣點會照商店現價">⚠ 申請寫 {priceOf(r).asked.toLocaleString()}</i>}</span>
            <button className="stars-req-ok" disabled={busy} onClick={() => fulfillRedeem(r)}>已給他，扣點</button>
            <button className="stars-req-no" disabled={busy} onClick={() => cancelRedeemT(r)}>取消</button>
          </div>
        );
      })}
      {doneReq.length > 0 && (
        <details className="stars-req-done">
          <summary>已處理的申請（{doneReq.length}）</summary>
          {doneReq.map(r => (
            <div key={r.id} className="stars-req-row done">
              <span className="stars-req-who"><b>{r.name || r.email}</b><i>{r.at ? new Date(r.at).toLocaleDateString('zh-TW') : ''}</i></span>
              <span className="stars-req-item">{r.itemName}</span>
              <span className="stars-req-cost">{Number(r.cost).toLocaleString()}🌟</span>
              <span className="stars-req-st">{r.status === 'done' ? '✅ 已給他' : '✖ 已取消'}</span>
            </div>
          ))}
        </details>
      )}
    </div>
    <div className="stars-wrap">
      {/* 左：學生清單（含目前星星數） */}
      <div className="stars-side">
        <div className="stars-side-head">學生（{list.length}）</div>
        {list.length === 0 ? (
          <div className="roster-hint">名單是空的——先到「學生名單」新增。</div>
        ) : list.map(s => {
          const e = String(s.email).toLowerCase();
          const b = balanceOf(e);
          return (
            <button key={e} className={'stars-stu' + (String(sel).toLowerCase() === e ? ' on' : '')} onClick={() => setSel(s.email)}>
              <span className="stars-stu-name">{s.name || s.email}</span>
              <span className="stars-stu-bal">{b.toLocaleString()}🌟</span>
            </button>
          );
        })}
      </div>

      {/* 右：選中學生的流水帳 */}
      <div className="stars-main">
        {/* v352: 手機上名單在「上面」不是左邊——提示改成不指方向的講法 */}
        {!sel ? (
          <div className="dt-empty"><p>選一位學生</p><p className="dt-empty-hint">在名單上點一下，就能給星星或扣點。</p></div>
        ) : (
          <>
            <div className="stars-bal-card">
              <span className="stars-bal-name">{(curStudent && curStudent.name) || sel}</span>
              <span className="stars-bal-num">{((cur.balance || 0) + curAuto.total - curSpent).toLocaleString()}<em>🌟</em></span>
              {/* v361: 拆給老師看——哪些是你手動記的、哪些是完成練習自動給的；v448：再減掉買裝扮花掉的 */}
              {(curAuto.total > 0 || curSpent > 0) && (
                <span className="stars-bal-split">
                  手動 {(cur.balance || 0).toLocaleString()} ＋ 自動 {curAuto.total.toLocaleString()}
                  {curSpent > 0 ? ` − 買裝扮 ${curSpent.toLocaleString()}` : ''}
                </span>
              )}
            </div>
            {curAuto.entries.length > 0 && (
              <details className="stars-auto">
                <summary>⚡ 自動集點 {curAuto.total.toLocaleString()}🌟（{curAuto.entries.length} 筆·完成練習給的）</summary>
                <div className="stars-list">
                  {curAuto.entries.map(en => (
                    <div key={en.id} className="stars-row">
                      <span className="stars-row-date">{en.date || '—'}</span>
                      <span className="stars-row-amt">+{en.amount}⭐</span>
                      <span className="stars-row-note">{en.note}</span>
                    </div>
                  ))}
                </div>
              </details>
            )}

            {/* v448：他買了什麼（吉祥物裝扮）＋一鍵退掉 */}
            {curBuys.length > 0 && (
              <details className="stars-buys" open>
                <summary>🧸 買過的裝扮 {curBuys.length} 件 · 共花掉 {curSpent.toLocaleString()}🌟（退掉星星就回去）</summary>
                <div className="stars-list">
                  {curBuys.map((b, i) => (
                    <div key={b.id + i} className="stars-row">
                      <span className="stars-row-date">{b.at ? new Date(b.at).toISOString().slice(0, 10) : '—'}</span>
                      <span className="stars-row-amt minus">−{b.cost.toLocaleString()}🌟</span>
                      <span className="stars-row-note">{b.zh}{MX_KIND_ZH[b.kind] ? `（${MX_KIND_ZH[b.kind]}）` : ''}</span>
                      <button className="stars-refund-btn" disabled={busy} onClick={() => refund(b)}>退掉</button>
                    </div>
                  ))}
                </div>
              </details>
            )}

            <div className="stars-form">
              <input className="roster-input stars-in-date" type="date" value={date} onChange={e => setDate(e.target.value)}/>
              <input
                className="roster-input stars-in-amt" type="number" placeholder="星星數（扣點用負數）"
                value={amount} onChange={e => setAmount(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && add()}
              />
              <input
                className="roster-input" placeholder="備註（例：上課集點、期末考 99）"
                value={note} onChange={e => setNote(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && add()}
              />
              <button className="roster-add-btn" onClick={() => add()} disabled={busy}>＋ 記一筆</button>
            </div>
            <div className="stars-quick">
              快速給點：
              {[100, 300, 500, 800, 1000].map(v => (
                <button key={v} onClick={() => add(v)} disabled={busy}>+{v}</button>
              ))}
            </div>
            <div className="stars-quick stars-quick-hat">
              兌換吉祥物帽子：
              <button onClick={() => buyHat('派對帽', 500)}  disabled={busy}>🎉 派對帽 −500</button>
              <button onClick={() => buyHat('皇冠', 1000)} disabled={busy}>👑 皇冠 −1000</button>
              <span>扣了之後學生的吉祥物就會戴上（長按吉祥物可以換）</span>
            </div>

            {err && <div className="notify-msg err">⚠️ {err}</div>}

            {/* v451：手動記的 ＋ 買裝扮／改名卡／退費，全部排在同一張清單（買的那幾筆不能刪，要退請按上面的「退掉」） */}
            {(() => {
              const mxRows = window.mxStarRows ? window.mxStarRows(curMx) : [];
              const rows = (cur.entries || []).concat(mxRows)
                .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
              if (!rows.length) return <div className="roster-hint">還沒有紀錄——上面記第一筆吧！</div>;
              return (
                <div className="stars-list">
                  {rows.map(en => (
                    <div key={en.id} className={'stars-row' + (en.amount < 0 ? ' minus' : '') + (en.mx ? ' mx' : '')}>
                      <span className="stars-row-date">{en.date || '—'}</span>
                      <span className="stars-row-amt">{en.amount > 0 ? '+' : ''}{en.amount.toLocaleString()}🌟</span>
                      <span className="stars-row-note">{en.note || ''}</span>
                      {en.mx
                        ? <span className="stars-row-tag">學生自己買的</span>
                        : <button className="roster-del-btn" title="刪除這筆" onClick={() => del(en)}>
                            <window.Icon name="trash" size={13}/>
                          </button>}
                    </div>
                  ))}
                </div>
              );
            })()}
          </>
        )}
      </div>
    </div>
    </>
  );
}

/* ── v346: 建議商品清單（一鍵載入）────────────────────────
   ⚠ 價格是「台灣行情的估價」，不是即時報價——蝦皮擋機器人抓取（API 403、
     搜尋頁是 JS 才渲染），拿不到即時價格與商品網址，所以不編造商品連結。
     每樣附的是「蝦皮搜尋連結」＝真實有效、永遠不會壞；老師要換成特定商品連結隨時可改。
   星星 = 估價 NT$ × 20（Alan 訂的換算）。 */
/* ── 商店商品維護（v343）──────────────────────────────── */
/* 🔴 v472：這個函式**從來沒有被寫出來**（v347 加了「批次貼上蝦皮連結」的畫面與
   bulkAdd，但解析那一段漏掉了）——按「加入商品」就 ReferenceError，按鈕等於是死的。
   是 v472 新的「用了但沒宣告」檢查撈出來的。

   四種貼法都要認得（畫面上的提示就是這樣寫的）：
     【日本百樂PILOT】Juice果汁筆 0.5mm $45 https://shopee.tw/aaa-i.1.2   蝦皮分享的整段
     https://shopee.tw/卡皮巴拉玩偶-i.789.012  450                        網址＋價格
     卡皮巴拉吊飾  150                                                    沒連結也可以
     https://shopee.tw/xxx-i.1.2 | 自己打名稱 | 380                       用 | 分開
   ⚠ 價格優先認 "$45"；沒有 $ 才認「結尾一個獨立的數字」——
     不然「0.5mm」裡的 0.5 會被當成價格。 */
function shopNameFromUrl(url) {
  try {
    const seg = String(url).split('?')[0].replace(/\/+$/, '').split('/').pop() || '';
    return decodeURIComponent(seg).replace(/-i\.[\d.]+$/i, '').replace(/[-_]+/g, ' ').trim();
  } catch (e) { return ''; }
}
function parseShopLines(text) {
  const items = [], bad = [];
  String(text || '').split(/\r?\n/).forEach(raw => {
    const line = raw.trim();
    if (!line) return;
    let name = '', url = '', price = null;
    if (line.indexOf('|') >= 0) {
      line.split('|').map(x => x.trim()).filter(Boolean).forEach(part => {
        if (/^https?:\/\//i.test(part)) url = url || part;
        else if (/^\$?\s*\d+(?:\.\d+)?$/.test(part)) price = parseFloat(part.replace(/[^\d.]/g, ''));
        else name = name || part;
      });
    } else {
      let rest = line;
      const u = rest.match(/https?:\/\/\S+/i);
      if (u) { url = u[0]; rest = (rest.slice(0, u.index) + ' ' + rest.slice(u.index + u[0].length)).trim(); }
      const d = rest.match(/\$\s*(\d+(?:\.\d+)?)/);
      if (d) { price = parseFloat(d[1]); rest = (rest.slice(0, d.index) + ' ' + rest.slice(d.index + d[0].length)).trim(); }
      else {
        const t = rest.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*$/);
        if (t) { price = parseFloat(t[1]); rest = rest.slice(0, t.index).trim(); }
      }
      name = rest.replace(/\s+/g, ' ').trim();
    }
    if (!name && url) name = shopNameFromUrl(url);
    if (!name) { bad.push(line); return; }                 // 看不懂的行會回報給老師，不是默默吃掉
    items.push({ name: name.slice(0, 60), price: (price != null && price > 0) ? price : null, url });
  });
  return { items, bad };
}

function ShopManager() {
  const [items, setItems] = useDash(null);   // null = 還沒載到
  const [err, setErr]     = useDash(null);
  const [ok, setOk]       = useDash(null);
  const [busyId, setBusyId] = useDash(null);
  const fileRef = React.useRef(null);
  const pickFor = React.useRef(null);        // 正在換圖片的商品 id
  // v347: 批次貼上蝦皮連結
  const [bulkOpen, setBulkOpen] = useDash(false);
  const [bulkText, setBulkText] = useDash('');
  const [bulkTag, setBulkTag]   = useDash('文具');

  useDashE(() => window.subscribeShop(
    (list) => setItems(list || (window.SHOP_ITEMS || []).map(x => ({ ...x }))),
    () => setErr('讀取失敗——請確認已發布新版 firestore.rules')
  ), []);

  const save = async (next) => {
    setItems(next); setErr(null); setOk(null);
    try { await window.saveShopItems(next); setOk('已儲存'); setTimeout(() => setOk(null), 1500); }
    catch (e) { setErr('儲存失敗：' + (e.code || e.message)); }
  };
  const upd = (id, patch) => save((items || []).map(x => x.id === id ? { ...x, ...patch } : x));
  const add = () => save([...(items || []), {
    id: 'p' + Date.now().toString(36), name: '新商品', cost: 500, tag: '文具', emoji: '🎁', img: '', url: '',
  }]);
  const del = (it) => { if (confirm(`確定刪除「${it.name}」？`)) save((items || []).filter(x => x.id !== it.id)); };
  const move = (it, dir) => {
    const arr = (items || []).slice();
    const i = arr.findIndex(x => x.id === it.id), j = i + dir;
    if (i < 0 || j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    save(arr);
  };
  // v347: 把貼上的連結批次變成商品
  const bulkAdd = () => {
    const { items: parsed, bad } = parseShopLines(bulkText);
    if (!parsed.length) { setErr('沒有解析到商品——請每行貼一個蝦皮商品連結（後面可加價格）'); return; }
    const noPrice = parsed.filter(p => p.price == null).length;
    if (!confirm(
      `解析到 ${parsed.length} 樣商品，要加入嗎？\n` +
      `分類：${bulkTag}\n` +
      (noPrice ? `⚠️ 其中 ${noPrice} 樣沒填價格，星星會先設 0，記得之後補\n` : '') +
      (bad.length ? `⚠️ 有 ${bad.length} 行看不懂會略過\n` : '')
    )) return;
    const add = parsed.map(p => ({
      id: 'b' + Math.random().toString(36).slice(2, 8),
      name: p.name,
      cost: p.price != null ? Math.round(p.price * 20) : 0,   // 星星＝價格×20
      tag: bulkTag,
      emoji: '🎁',
      img: '',
      url: p.url || '',
    }));
    save([...(items || []), ...add]);
    setBulkText(''); setBulkOpen(false);
    setOk(`已加入 ${add.length} 樣商品`); setTimeout(() => setOk(null), 2500);
  };

  const pickImage = (id) => { pickFor.current = id; if (fileRef.current) fileRef.current.click(); };
  const onFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    const id = pickFor.current;
    if (!f || !id) return;
    setBusyId(id); setErr(null);
    try {
      const url = await window.uploadFlashcardImage(f);   // 沿用單字卡的圖片上傳（自動縮圖）
      upd(id, { img: url });
    } catch (ex) { setErr('圖片上傳失敗：' + (ex.message || '')); }
    setBusyId(null);
  };

  if (items === null) return <div className="roster-hint">載入中…</div>;

  return (
    <div className="shopm-wrap">
      <div className="shopm-head">
        <div>
          <b>兌換商品（{items.length}）</b>
          <span className="linkbind-summary">學生在「⭐ 星星 → 🛍️ 商店」看到的就是這些</span>
        </div>
        <div className="shopm-head-btns">
          <button className="roster-toggle-btn" onClick={() => setBulkOpen(o => !o)}>📋 批次貼上蝦皮連結</button>
          <button className="roster-add-btn" onClick={add}>＋ 新增商品</button>
        </div>
      </div>

      {/* v347: 批次貼上——蝦皮擋自動抓取，改由老師貼連結，這裡自動解析名稱＋算星星 */}
      {bulkOpen && (
        <div className="shopm-bulk">
          <div className="shopm-bulk-head">
            <b>📋 批次貼上蝦皮連結</b>
            <span>
              在蝦皮商品頁按「分享 → 複製連結」，一行貼一個，星星自動 ×20。
              <b>直接貼蝦皮分享的整段文字也可以</b>（它本來就含商品名和 $價格），不用自己打。
            </span>
          </div>
          <div className="shopm-bulk-row">
            <label>這批的分類</label>
            {['文具', '娃娃', '休閒娛樂'].map(t => (
              <button key={t} className={'notify-chip' + (bulkTag === t ? ' on' : '')} onClick={() => setBulkTag(t)}>{t}</button>
            ))}
            <input className="roster-input shopm-bulk-tag" placeholder="或自訂分類"
              value={bulkTag} onChange={e => setBulkTag(e.target.value)}/>
          </div>
          <textarea
            className="notify-textarea"
            rows={7}
            value={bulkText}
            onChange={e => setBulkText(e.target.value)}
            placeholder={
              '【日本百樂PILOT】Juice果汁筆 0.5mm $45 https://shopee.tw/aaa-i.1.2\n' +
              '   ↑ 蝦皮分享的整段文字直接貼，名稱和價格都會自動抓出來\n\n' +
              'https://shopee.tw/卡皮巴拉玩偶-i.789.012  450   ← 網址＋空兩格＋價格\n' +
              '卡皮巴拉吊飾  150                              ← 沒連結也可以\n' +
              'https://shopee.tw/xxx-i.1.2 | 自己打名稱 | 380'
            }
          />
          <div className="shopm-bulk-actions">
            <button className="roster-add-btn" onClick={bulkAdd}>加入商品</button>
            <button className="roster-toggle-btn" onClick={() => { setBulkText(''); setBulkOpen(false); }}>取消</button>
          </div>
        </div>
      )}

      {err && <div className="notify-msg err">⚠️ {err}</div>}
      {ok && <div className="notify-msg ok">✅ {ok}</div>}

      <div className="roster-hint">
        💡 想放蝦皮商品：在蝦皮把商品圖<b>截圖</b>下來，用下面的「換圖片」上傳（最穩、不會變破圖），
        再把蝦皮商品網址貼到「連結」——學生就能點「看商品 ↗」開蝦皮看細節。
      </div>

      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFile}/>

      <div className="shopm-list">
        {items.map((it, i) => (
          <div key={it.id} className="shopm-row">
            <button className="shopm-img" onClick={() => pickImage(it.id)} title="換圖片">
              {busyId === it.id
                ? <span className="shopm-img-busy">上傳中…</span>
                : it.img
                  ? <img src={it.img} alt={it.name}/>
                  : <span className="shopm-img-emoji">{it.emoji || '🎁'}</span>}
              <span className="shopm-img-edit">換圖片</span>
            </button>

            <div className="shopm-fields">
              <input className="roster-input" value={it.name} placeholder="商品名稱"
                onChange={e => setItems(items.map(x => x.id === it.id ? { ...x, name: e.target.value } : x))}
                onBlur={e => upd(it.id, { name: e.target.value })}/>
              <div className="shopm-row2">
                <input className="roster-input shopm-cost" type="number" value={it.cost} placeholder="星星"
                  onChange={e => setItems(items.map(x => x.id === it.id ? { ...x, cost: e.target.value } : x))}
                  onBlur={e => upd(it.id, { cost: Math.max(0, Math.round(Number(e.target.value) || 0)) })}/>
                <input className="roster-input shopm-tag" value={it.tag || ''} placeholder="分類（娃娃/玩具/文具）"
                  onChange={e => setItems(items.map(x => x.id === it.id ? { ...x, tag: e.target.value } : x))}
                  onBlur={e => upd(it.id, { tag: e.target.value.trim() })}/>
              </div>
              <input className="roster-input" value={it.url || ''} placeholder="蝦皮商品連結（選填，貼上網址）"
                onChange={e => setItems(items.map(x => x.id === it.id ? { ...x, url: e.target.value } : x))}
                onBlur={e => upd(it.id, { url: e.target.value.trim() })}/>
            </div>

            <div className="shopm-tools">
              <button onClick={() => move(it, -1)} disabled={i === 0} title="上移">↑</button>
              <button onClick={() => move(it, 1)} disabled={i === items.length - 1} title="下移">↓</button>
              <button className="roster-del-btn" onClick={() => del(it)} title="刪除">
                <window.Icon name="trash" size={13}/>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── 作業自動提醒（功能B）分頁 ─────────────────────────── */
/* v421：老師端把「家長在 LINE 上看到的那顆泡泡」照著畫一次。
   資料來自 Worker 回傳的 sections，跟真的 Flex Message 是同一份，不會走鐘。 */
function HwBubble({ name, secs, title, note }) {
  // v422：三區長相統一——【週次小標】＋【四大類各幾項】
  const SEC = [
    ['week',    '▍本週作業',       '',                 'now'],
    ['overdue', '▍前幾週還沒完成', '請盡快補完',       'old'],
    ['preview', '▍可以先預習',     '還沒開始，不用急', 'soon'],
  ];
  return (
    <div className="lnb">
      <div className="lnb-head">
        <span>{title || '📚 作業提醒'}</span>
        <b>{name || '同學'}</b>
      </div>
      <div className="lnb-body">
        {note ? <div className="lnb-note">{note}</div> : null}
        {SEC.map(([k, title, note, tone]) => {
          const groups = ((secs[k] || {}).groups) || [];
          if (!groups.length) return null;
          return (
            <div key={k} className={'lnb-sec ' + tone}>
              <div className="lnb-t">{title}{note ? <em>{note}</em> : null}</div>
              {groups.map((g, gi) => (
                <div key={gi} className="lnb-g">
                  {g.head ? <div className="lnb-h">{g.head}</div> : null}
                  {(g.rows || []).map((r, i) => (
                    <div key={i} className="lnb-r"><span>{r.label}</span><b>{r.n} 項</b></div>
                  ))}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div className="lnb-foot"><span className="lnb-btn">打開練習</span><small>Alan 老師</small></div>
    </div>
  );
}

function HwRemind() {
  // v426：Alan「自動提醒是自動提醒 但我主動提醒是主動提醒 不要混在一起」
  // 🔴 v514（Alan：「固定自動提醒幫我關閉，現在全部改成我手動提醒，家長覺得很吵」）：
  //   每天 18:00 的自動提醒已經停掉（Worker 的 scheduled() 不再發送）。
  //   這一區沒有整個拿掉，是因為「誰還沒完成」這份清單本身很有用——
  //   改成老師自己決定要不要照它發，按下去才會發。
  const [pass, setPass]     = useDash(() => { try { return localStorage.getItem('lineAdminPass') || ''; } catch (e) { return ''; } });
  const [roster, setRoster] = useDash([]);
  useDashE(() => window.subscribeRoster(setRoster, () => {}), []);

  const [aBusy, setABusy] = useDash(false);
  const [aRes, setARes]   = useDash(null);
  /* v460（Alan：「自動推播怎麼不會出現在官方 LINE 的聊天裡？家長卻有收到」）：
     用 Messaging API 推出去的訊息不會進 LINE 官方帳號後台的聊天室
     ——那裡只留「從聊天室手動打的」與「家長傳進來的」。
     所以老師本來完全沒有紀錄可看。Worker 現在會把每天 18:00 跑的結果留下來，
     這裡就能看到「幾點發的、發給誰、內容一字不差是什麼」。 */
  const [logs, setLogs]   = useDash(null);
  const [lBusy, setLBusy] = useDash(false);
  const [lOpen, setLOpen] = useDash({});
  const [aMsg, setAMsg]   = useDash(null);

  /* v548 聊天室「提醒這週沒做完的人」留下的字條：人選與附話先填好。
     ⚠ 讀完要清掉；⚠ 只是選好——預覽與送出都還是他自己按（那是會響在家長手機上的東西）。 */
  const draft0 = (() => { let g = null; try { g = window.__remindDraft; window.__remindDraft = null; } catch (e) {} return g; })();
  const [target, setTarget] = useDash(draft0 ? 'students' : 'all');
  const [grade, setGrade]   = useDash('');
  const [picked, setPicked] = useDash(draft0 ? (draft0.emails || []) : []);
  const [note, setNote]     = useDash(draft0 ? (draft0.note || '') : '');
  const [mBusy, setMBusy]   = useDash(false);
  const [mRes, setMRes]     = useDash(null);
  const [mMsg, setMMsg]     = useDash(null);

  const students = roster.filter(s => s.active !== false && String(s.name || '').trim());
  /* v750：名單的 grade 欄常常空著——跟 Worker 一樣以學號為準，名單只當備援 */
  const gradeOfS = (s) => String((window.gradeFromEmail && window.gradeFromEmail(s.email)) || s.grade || '').toLowerCase();
  const grades = Array.from(new Set(students.map(gradeOfS).filter(Boolean))).sort();
  const nameOf = (em) => (students.find(s => String(s.email).toLowerCase() === String(em).toLowerCase()) || {}).name || em;
  const errText = (e) => e.message === 'unauthorized' ? '管理密碼錯誤'
    : e.message === 'no_firebase_sa' ? 'Firebase 服務金鑰還沒設定'
    : String(e.message || '').indexOf('no_access_token') >= 0 ? 'Firebase 金鑰無效或權限不足，請重新產生金鑰'
    : e.message === 'not_found' ? 'Worker 還是舊版——請先到 Cloudflare 貼上新的 line-notify-worker.js'
    : (e.message || '執行失敗');
  /* 發完要老實講：有人沒發成功就不能只顯示綠色的「已發送」 */
  const sentMsg = (R) => {
    const list = R.sends || [];
    const lines = list.reduce((a, x) => a + (x.to || 0), 0);
    const bad = (R.errors || []).filter(x => String(x).indexOf('push_failed') === 0).length;
    if (bad) return { type: 'err', text: `⚠️ ${bad} 位沒有發成功（原因在下面），其他 ${Math.max(0, list.length - bad)} 位已發送` };
    if (!list.length) return { type: 'ok', text: '這次沒有人需要提醒，什麼都沒發。' };
    return { type: 'ok', text: `✅ 已發送：${list.length} 位孩子、共 ${lines} 個 LINE` };
  };
  const usePass = () => { const p = pass.trim(); if (p) { try { localStorage.setItem('lineAdminPass', p); } catch (e) {} } return p; };

  const previewAuto = async () => {
    const p = usePass();
    if (!p) { setAMsg({ type: 'err', text: '請先輸入管理密碼' }); return; }
    setABusy(true); setAMsg(null); setARes(null);
    try { setARes(await window.lineRunReminders(true, p)); }
    catch (e) { setAMsg({ type: 'err', text: '⚠️ ' + errText(e) }); }
    setABusy(false);
  };

  /* v514：本來這份清單只有系統自己會發。自動提醒停掉之後，
     改成老師看完預覽、自己決定要不要發——按下去才會送出去。 */
  const [aSendBusy, setASendBusy] = useDash(false);
  const sendAuto = async () => {
    const p = usePass();
    if (!p) { setAMsg({ type: 'err', text: '請先輸入管理密碼' }); return; }
    /* 🔴 v750：Worker 回的是 sends，這裡以前讀 sent——這顆按鈕從 v514 起一次都沒出現過 */
    const list = (aRes && aRes.sends) || [];
    if (!list.length) return;
    if (!confirm(`確定現在發出去嗎？\n\n會傳給 ${list.length} 位孩子的家長：${list.map(x => x.name || x.email).join('、')}\n內容就是下面預覽的那些。`)) return;
    setASendBusy(true); setAMsg(null);
    try {
      const d = await window.lineRunReminders(false, p);
      setARes(d);
      setAMsg(sentMsg(d));
    } catch (e) { setAMsg({ type: 'err', text: '⚠️ ' + errText(e) }); }
    setASendBusy(false);
  };

  const loadLogs = async () => {
    const p = usePass();
    if (!p) { setAMsg({ type: 'err', text: '請先輸入管理密碼' }); return; }
    setLBusy(true); setAMsg(null);
    try { const d = await window.lineRunLog(p); setLogs(d.runs || []); }
    catch (e) { setAMsg({ type: 'err', text: '⚠️ ' + errText(e) }); setLogs(null); }
    setLBusy(false);
  };

  const tgtLabel = target === 'all' ? '所有已綁定的家長'
    : target === 'grade' ? (grade ? grade.toUpperCase() + ' 的家長' : '（還沒選年級）')
    : (picked.length ? picked.map(nameOf).join('、') + ' 的家長' : '（還沒選孩子）');
  /* v750：改了對象或附的話，舊的預覽就不算數了 */
  const mKey = JSON.stringify([target, grade, picked, note]);
  const mKeyRef = React.useRef(mKey);
  useDashE(() => { mKeyRef.current = mKey; setMRes(null); setMMsg(null); }, [mKey]);
  const runManual = async (dry) => {
    if (mBusy) return;
    const p = usePass();
    if (!p) { setMMsg({ type: 'err', text: '請先輸入管理密碼' }); return; }
    if (target === 'grade' && !grade) { setMMsg({ type: 'err', text: '請先選一個年級' }); return; }
    if (target === 'students' && !picked.length) { setMMsg({ type: 'err', text: '請先選至少一位孩子' }); return; }
    const tgt = target === 'all' ? { type: 'all' } : target === 'grade' ? { type: 'grade', grade } : { type: 'students', emails: picked };
    if (!dry && !confirm(`確定現在發送主動提醒給「${tgtLabel}」嗎？\n\n只會發給還有作業沒完成的孩子的家長。${note.trim() ? '\n\n附上的話：' + note.trim().slice(0, 60) : ''}`)) return;
    const asked = mKey;
    setMBusy(dry ? 'preview' : 'send'); setMMsg(null); setMRes(null);
    try {
      const R = await window.lineManual(tgt, note.trim(), dry, p);
      // 預覽還在跑的時候他又改了 → 這份預覽丟掉；真的發出去的結果一定要顯示
      if (!(dry && mKeyRef.current !== asked)) {
        setMRes(R);
        setMMsg(dry ? { type: 'ok', text: '✅ 預覽完成（還沒發出去）' } : sentMsg(R));
      }
    } catch (e) { setMMsg({ type: 'err', text: '⚠️ ' + errText(e) }); }
    setMBusy(false);
  };

  /* v795 📊 每週學習報告（Worker v10）：預覽、現在發、週日晚上自動發的開關（預設關） */
  const [wBusy, setWBusy] = useDash(false);
  const [wRes, setWRes]   = useDash(null);
  const [wMsg, setWMsg]   = useDash(null);
  const [wAuto, setWAuto] = useDash(null);    // null＝還不知道
  const wErr = (e) => e.message === 'not_found' ? 'LINE 程式還是舊版——請先到 Cloudflare 貼上新的 line-notify-worker.js 再按 Deploy' : errText(e);
  const runWeekly = async (dry) => {
    const p = usePass();
    if (!p) { setWMsg({ type: 'err', text: '請先輸入管理密碼' }); return; }
    if (!dry) {
      const n = (wRes && wRes.dryRun && (wRes.sends || []).length) || 0;
      if (!n) { setWMsg({ type: 'err', text: '請先按「預覽」看一下內容' }); return; }
      if (!confirm(`確定現在把本週學習報告發給 ${n} 位孩子的家長嗎？\n\n內容就是下面預覽的那些。`)) return;
    }
    setWBusy(dry ? 'preview' : 'send'); setWMsg(null);
    try {
      const R = await window.lineWeekly(dry, p);
      setWRes(R);
      setWMsg(dry ? { type: 'ok', text: `✅ 預覽完成（還沒發出去）：${(R.sends || []).length} 位會收到` } : sentMsg(R));
      if (wAuto == null) { try { setWAuto((await window.lineWeeklyAuto(null, p)).on); } catch (e) {} }
    } catch (e) { setWMsg({ type: 'err', text: '⚠️ ' + wErr(e) }); }
    setWBusy(false);
  };
  const toggleWeekly = async () => {
    const p = usePass();
    if (!p) { setWMsg({ type: 'err', text: '請先輸入管理密碼' }); return; }
    const next = !wAuto;
    if (next && !confirm('打開之後，每個星期日晚上 7 點會自動把「本週學習報告」發給所有已綁定的家長。\n\n確定要打開嗎？')) return;
    setWBusy('auto');
    try { const d = await window.lineWeeklyAuto(next, p); setWAuto(d.on); setWMsg({ type: 'ok', text: d.on ? '✅ 已打開：每週日晚上 7 點自動發' : '已關閉：不會自動發' }); }
    catch (e) { setWMsg({ type: 'err', text: '⚠️ ' + wErr(e) }); }
    setWBusy(false);
  };

  return (
    <div className="notify-wrap">
      <div className="notify-card">
        <div className="linkbind-passrow">
          <input className="notify-pass" type="password" placeholder="管理密碼（ADMIN_PASS）" value={pass} onChange={e => setPass(e.target.value)} />
        </div>

        {/* ── 📋 還沒完成的清單（v514：自動發已停用，改成老師自己發）── */}
        <section className="hwr-sec auto">
          <div className="hwr-sec-head">
            <b>📋 誰還沒完成</b>
            <span>每天 18:00 的自動提醒<b className="hwr-off">已經關掉</b>了。這份清單還在，但要你按才會發。</span>
          </div>
          <div className="hwr-offnote">
            家長想知道功課，請他們在官方 LINE 輸入「<b>作業</b>」就查得到——那條路沒有關。
          </div>
          <button className="notify-send hwr-preview" onClick={previewAuto} disabled={aBusy}>
            {aBusy ? '讀取中…' : '🔍 看現在誰還沒完成'}
          </button>
          {aRes && aRes.dryRun && (aRes.sends || []).length > 0 && (
            <button className="notify-send hwr-sendnow" onClick={sendAuto} disabled={aSendBusy} style={{ marginTop: 8 }}>
              {aSendBusy ? '發送中…' : `📤 就照這份發出去（${aRes.sends.length} 位孩子的家長）`}
            </button>
          )}
          <button className="notify-send hwr-preview" onClick={loadLogs} disabled={lBusy} style={{ marginTop: 8 }}>
            {lBusy ? '讀取中…' : '📜 看實際發出去的紀錄'}
          </button>
          {aMsg && <div className={`notify-msg ${aMsg.type}`}>{aMsg.text}</div>}
          {aRes && <HwResult R={aRes} mode="auto" />}
          {logs && (
            <div className="hwlog">
              <div className="hwlog-note">
                LINE 官方帳號後台的聊天室<b>不會</b>顯示系統推播（那裡只留你手動打的、和家長傳進來的），
                所以要看系統發了什麼，看這裡。（下面「📣 主動提醒」發的不在這份紀錄裡。）
              </div>
              {logs.length === 0
                ? <div className="hwlog-empty">還沒有紀錄。按「就照這份發出去」之後會出現在這裡。</div>
                : logs.map((r, i) => {
                    const when = (() => { try { return new Date(r.at).toLocaleString('zh-TW', { hour12: false }); } catch (e) { return r.at; } })();
                    const open = !!lOpen[i];
                    return (
                      <div className={'hwlog-run' + (r.ok ? '' : ' bad')} key={r.at + i}>
                        <button className="hwlog-head" onClick={() => setLOpen(o => ({ ...o, [i]: !o[i] }))}>
                          <span className="hwlog-chev">{open ? '▾' : '▸'}</span>
                          <b>{when}</b>
                          <span className="hwlog-tag">{r.how === 'manual' ? '照清單發的' : '每天 18:00（舊）'}</span>
                          <span className="hwlog-n">發出 {(r.sends || []).length} 位</span>
                          <span className="hwlog-sub">全部做完 {r.allDone} · 已通知過 {r.quiet} · 家長沒綁 {r.noBind}</span>
                        </button>
                        {!!(r.errors || []).length && <div className="hwlog-err">⚠️ {r.errors.join('；')}</div>}
                        {open && (
                          (r.sends || []).length === 0
                            ? <div className="hwlog-empty">這一次沒有發給任何人。</div>
                            : <div className="hwlog-list">
                                {r.sends.map(x => (
                                  <div className="hwlog-item" key={x.email}>
                                    <div className="hwlog-who">
                                      <b>{x.name || x.email}</b>
                                      <span>{x.count} 項未完成 · 送到 {x.to} 個 LINE</span>
                                      {x.buckets && <span>本週 {x.buckets.thisWeek} · 前幾週 {x.buckets.overdue}</span>}
                                    </div>
                                    {/* 家長收到的一字不差就是這段（Flex 版面不同，文字一樣） */}
                                    <pre className="hwlog-text">{x.text}</pre>
                                  </div>
                                ))}
                              </div>
                        )}
                      </div>
                    );
                  })}
            </div>
          )}
        </section>

        {/* ── 📣 主動提醒 ── */}
        <section className="hwr-sec manual">
          <div className="hwr-sec-head">
            <b>📣 主動提醒</b>
            <span>老師自己決定現在提醒誰。標題是「Alan 老師提醒」，跟上面那份清單分開記。</span>
          </div>

          <label className="notify-label">要提醒誰</label>
          <div className="notify-target">
            <button className={target === 'all' ? 'on' : ''} onClick={() => setTarget('all')}>全部</button>
            <button className={target === 'grade' ? 'on' : ''} onClick={() => setTarget('grade')}>年級</button>
            <button className={target === 'students' ? 'on' : ''} onClick={() => setTarget('students')}>個別孩子</button>
          </div>
          {target === 'grade' && (
            <div className="notify-picker">
              {grades.length === 0 ? <span className="notify-hint">名單裡還沒有年級資料</span>
                : grades.map(g => <button key={g} className={`notify-chip${grade === g ? ' on' : ''}`} onClick={() => setGrade(g)}>{g.toUpperCase()}</button>)}
            </div>
          )}
          {target === 'students' && picked.length > 0 && (
            <div className="hwr-picked">已選 <b>{picked.length}</b> 位：{picked.map(nameOf).join('、')}
              <button type="button" onClick={() => setPicked([])}>全部取消</button></div>
          )}
          {target === 'students' && (
            <div className="notify-picker notify-picker-list">
              {students.map(s => {
                const on = picked.includes(s.email);
                return <button key={s.email} className={`notify-chip${on ? ' on' : ''}`}
                  onClick={() => setPicked(on ? picked.filter(e => e !== s.email) : [...picked, s.email])}>{s.name}<em>{gradeOfS(s).toUpperCase()}</em></button>;
              })}
            </div>
          )}

          <label className="notify-label">想對家長說的話（選填）</label>
          <textarea className="notify-textarea" rows={3} maxLength={200}
            placeholder="例如：這週五要小考，請提醒孩子把單字練完 💪"
            value={note} onChange={e => setNote(e.target.value)} />
          <div className="notify-count">{note.length} / 200</div>

          <div className="hwr-btns">
            <button className="notify-send hwr-preview" onClick={() => runManual(true)} disabled={!!mBusy}>{mBusy === 'preview' ? '預覽中…' : '🔍 預覽'}</button>
            <button className="notify-send" onClick={() => runManual(false)} disabled={!!mBusy}>{mBusy === 'send' ? '發送中…' : '📤 發送主動提醒'}</button>
          </div>
          {mMsg && <div className={`notify-msg ${mMsg.type}`}>{mMsg.text}</div>}
          {mRes && <HwResult R={mRes} mode="manual" nameOf={nameOf} />}
        </section>

        {/* ── 📊 每週學習報告（v795）── */}
        <section className="hwr-sec weekly">
          <div className="hwr-sec-head">
            <b>📊 每週學習報告</b>
            <span>每個孩子一張卡：本週作業完成幾項、這週練了幾天、挑戰題幾輪、前幾週還沒完成的、最近要加強的觀念。這週什麼都沒有的孩子不會發。</span>
          </div>
          <div className="hwr-btns">
            <button className="notify-send hwr-preview" onClick={() => runWeekly(true)} disabled={!!wBusy}>{wBusy === 'preview' ? '讀取中…' : '🔍 預覽這週的報告'}</button>
            <button className="notify-send" onClick={() => runWeekly(false)} disabled={!!wBusy || !(wRes && wRes.dryRun && (wRes.sends || []).length)}>{wBusy === 'send' ? '發送中…' : '📤 現在就發'}</button>
          </div>
          <div className="wk-auto">
            <span>週日晚上 7 點自動發：<b className={wAuto ? 'on' : 'off'}>{wAuto == null ? '（預覽後會顯示）' : wAuto ? '開' : '關'}</b></span>
            {wAuto != null && <button className="notify-chip" onClick={toggleWeekly} disabled={!!wBusy}>{wAuto ? '關掉自動發' : '打開自動發'}</button>}
          </div>
          {wMsg && <div className={`notify-msg ${wMsg.type}`}>{wMsg.text}</div>}
          {wRes && (wRes.sends || []).length > 0 && (
            <div className="hwlog-list">
              {wRes.sends.map(x => (
                <div className="hwlog-item" key={x.email}>
                  <div className="hwlog-who"><b>{x.name || x.email}</b><span>送到 {x.to} 個 LINE</span></div>
                  <pre className="hwlog-text">{x.text}</pre>
                </div>
              ))}
            </div>
          )}
          {wRes && (wRes.skipped || []).length > 0 && <div className="notify-hint">這週沒有作業也沒有練習、不會發：{wRes.skipped.join('、')}</div>}
          {wRes && (wRes.errors || []).length > 0 && <div className="hwlog-err">⚠️ {wRes.errors.join('；')}</div>}
        </section>
      </div>

      <aside className="notify-side">
        <h4>📋 「誰還沒完成」清單列誰</h4>
        <ol>
          <li>出現<b>沒被通知過的新作業</b></li>
          <li>有家長<b>剛綁定</b>、還沒收過這位孩子的提醒</li>
          <li>每週<b>星期一</b>固定回報一次</li>
          <li>本週有作業<b>明天到期</b></li>
        </ol>
        <p className="notify-note">只剩「可以先預習」的不列。看完按「就照這份發出去」才會發。</p>

        <h4>📣 主動提醒</h4>
        <p className="notify-note">
          你想提醒的時候再用。可以只挑一個年級或幾位孩子，也可以附一句話（例如小考、補交）。
          只發給還有作業沒完成的；家長看到的標題是「📣 Alan 老師提醒」。
        </p>

        <h4>訊息長什麼樣</h4>
        <p className="notify-note">
          三區：本週<b style={{color:'#1B7A3E'}}>綠</b>、前幾週還沒完成<b style={{color:'#C62828'}}>紅</b>、可以先預習灰。
          每行只寫「哪一類・幾項」，手機看不會折行。
        </p>
      </aside>
    </div>
  );
}

/* v426：自動／主動共用的結果區（預覽時一定講清楚誰會收到、誰不會、為什麼） */
function HwResult({ R, mode, nameOf }) {
  const REASON = { new: '有新作業', weekly: '每週一回報', due1: '明天到期', bind: '剛綁定、還沒收過' };
  const sends = R.sends || [];
  return (
    <div className="hwr-result">
      <div className="hwr-meta">
        今天 {R.today}
        {mode === 'auto' ? <> ｜ 學期作業 {R.homeworkCount} 份 ｜ {R.dryRun ? '清單上' : '已發送'} {sends.length} 位孩子</> : <> ｜ {R.dryRun ? '預覽' : '已發送'} {sends.length} 位孩子</>}
      </div>
      {mode === 'auto' && R.homeworkByGrade && (
        <div className="hwr-grades">
          {Object.keys(R.homeworkByGrade).sort().map(g => (
            <span key={g} className={'hwr-grade' + (R.homeworkByGrade[g] ? '' : ' zero')}>{g.toUpperCase()}<em>{R.homeworkByGrade[g]}</em></span>
          ))}
        </div>
      )}
      {sends.length === 0
        ? <div className="roster-hint">{mode === 'auto' ? '目前清單上沒有人（原因見下方）。' : '這個對象目前沒有要提醒的（見下方原因）。'}</div>
        : (
          <div className="hwr-list">
            {sends.map(s => (
              <div key={s.email} className="hwr-row">
                <b>{s.name || s.email}</b>
                <div className="hwr-buckets">
                  {s.buckets && <>
                    <span>本週 <em>{s.buckets.thisWeek}</em></span>
                    <span>前幾週沒完成 <em>{s.buckets.overdue}</em></span>
                    <span className="soft">可以先預習 <em>{s.buckets.preview}</em></span>
                  </>}
                  {mode === 'auto' && s.reason && <span className="soft">原因：{REASON[s.reason] || s.reason}</span>}
                  {s.to > 1 && <span className="soft">{s.to} 個 LINE</span>}
                </div>
                {s.sections
                  ? <HwBubble name={s.name} secs={s.sections} title={mode === 'manual' ? '📣 Alan 老師提醒' : null} note={mode === 'manual' ? R.note : null} />
                  : s.text ? <pre className="hwr-msg">{s.text}</pre> : null}
              </div>
            ))}
          </div>
        )}
      {(R.skippedQuiet || []).length > 0 && (
        <div className="hwr-warn soft">🔕 這次不在清單上（這批作業通知過了）：{R.skippedQuiet.map(x => x.name).join('、')}。要現在提醒他們，用下面的「📣 主動提醒」。</div>
      )}
      {(R.skippedDone || []).length > 0 && (
        <div className="hwr-warn soft">🎉 都做完了（只剩預習或全部完成）：{R.skippedDone.join('、')}</div>
      )}
      {(R.noBind || []).length > 0 && (
        <div className="hwr-warn">⚠️ 家長還沒綁定，收不到：{R.noBind.map(e => (nameOf ? nameOf(e) : e)).join('、')}</div>
      )}
      {(R.skippedNoBind || []).length > 0 && (
        <div className="hwr-warn">⚠️ 有作業但家長還沒綁定（收不到）：{R.skippedNoBind.join('、')}</div>
      )}
      {(R.skippedNoGrade || []).length > 0 && (
        <div className="hwr-warn soft">ℹ️ 不是學校帳號（學號不是 le○○ 開頭），不發學期作業：{R.skippedNoGrade.join('、')}</div>
      )}
      {(R.errors || []).length > 0 && <div className="notify-msg err">發送錯誤：{R.errors.join('；')}</div>}
    </div>
  );
}

/* ── 管理者維護（v337）— 只有擁有者看得到 ───────────────── */
function AdminManager() {
  const [admins, setAdmins] = useDash([]);
  const [email, setEmail]   = useDash('');
  const [name, setName]     = useDash('');
  const [err, setErr]       = useDash(null);
  const [ok, setOk]         = useDash(null);
  const [busy, setBusy]     = useDash(false);

  useDashE(() => window.subscribeAdmins(setAdmins, () => setErr('讀取失敗 — 請確認已在 Firebase Console 發布新版 firestore.rules')), []);

  const owner = (window.OWNER_EMAILS || [])[0] || '';

  const handleAdd = async () => {
    setErr(null); setOk(null);
    const e = email.trim().toLowerCase();
    if (!e.includes('@')) { setErr('請輸入有效的 Google email'); return; }
    if (!confirm(
      `確定把「${e}」設為管理者嗎？\n\n` +
      `他將可以：\n` +
      `・編輯／刪除所有課程內容\n` +
      `・看到全班學生的成績、完成度與錯題\n` +
      `・看到暑假報名的家長資料\n\n` +
      `請確認這是你信任的老師本人帳號。`
    )) return;
    setBusy(true);
    try {
      await window.addAdmin(e, name);
      setEmail(''); setName('');
      setOk(`已將 ${e} 設為管理者。請他重新整理網頁即可看到後台。`);
    } catch (ex) {
      setErr(ex.message === 'invalid-email' ? 'email 格式不正確'
           : ex.message === 'owner-already' ? '這已經是擁有者帳號了'
           : '新增失敗：' + (ex.code || ex.message));
    }
    setBusy(false);
  };

  const handleRemove = async (a) => {
    if (!confirm(`確定移除「${a.email}」的管理者權限嗎？\n他將立刻失去後台與學生資料的存取權。`)) return;
    setErr(null); setOk(null);
    try { await window.removeAdmin(a.email); setOk(`已移除 ${a.email}`); }
    catch (ex) { setErr('移除失敗：' + (ex.code || ex.message)); }
  };

  return (
    <div className="notify-wrap">
      <div className="notify-card">
        <div className="linkbind-head">
          <div>
            <b>管理者（老師帳號）</b>
            <span className="linkbind-summary">擁有者 1 位 · 其他管理者 {admins.length} 位</span>
          </div>
        </div>

        <div className="roster-form">
          <input className="roster-input" placeholder="老師的 Google email"
            value={email} onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}/>
          <input className="roster-input roster-input-name" placeholder="姓名（選填）"
            value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}/>
          <button className="roster-add-btn" onClick={handleAdd} disabled={busy}>＋ 設為管理者</button>
        </div>

        {err && <div className="notify-msg err">⚠️ {err}</div>}
        {ok && <div className="notify-msg ok">✅ {ok}</div>}

        <div className="roster-list">
          <div className="roster-row">
            <div className="roster-row-info">
              <span className="roster-row-name">👑 {owner}</span>
              <span className="roster-row-email">擁有者 — 永久權限，無法被移除</span>
            </div>
          </div>
          {admins.map(a => (
            <div key={a.email} className="roster-row">
              <div className="roster-row-info">
                <span className="roster-row-name">{a.name || '（未填姓名）'}</span>
                <span className="roster-row-email">{a.email}</span>
              </div>
              <button className="roster-del-btn" title="移除管理者" onClick={() => handleRemove(a)}>
                <window.Icon name="trash" size={13}/>
              </button>
            </div>
          ))}
        </div>

        <div className="roster-hint">
          新增後對方<b>重新整理網頁</b>就會看到後台。若他還需要「上傳 PDF／單字卡圖片」，
          要另外把他的信箱加進 <code>storage.rules</code> 再發布一次（Firebase 平台限制，Storage 讀不到這份名單）。
        </div>
      </div>

      <aside className="notify-side">
        <h4>⚠️ 給管理者權限＝</h4>
        <ol>
          <li>編輯／刪除所有課程內容</li>
          <li>看到全班成績、完成度、錯題</li>
          <li>看到暑假報名的家長資料</li>
        </ol>
        <p className="notify-note">
          只有你（擁有者）能增減管理者——其他老師無法自己加人、也無法把你移除。
          離職或不再合作時，記得回來移除。
        </p>
      </aside>
    </div>
  );
}

/* ── Student list overview ─────────────────────────────── */
function TeacherDashboard({ onClose, weeks, weekOrder, grade }) {
  const [students,       setAllStudents]   = useDash([]);
  const [selected,       setSelected]      = useDash(null);
  const [refreshKey,     setRefreshKey]    = useDash(0);
  const [allReportOpen,  setAllReportOpen] = useDash(false);
  const [tab,            setTab]           = useDash('overview'); // 'overview' | 'report' | 'roster'
  /* 🔴 v531：聊天室說「幫 Eric 擬紀錄」「我要改申論」時，app.jsx 會先放一張字條
     （window.__dashGoto）再把後台打開。**這張字條從 v517 起就沒有人讀**——
     後台只是開起來，停在「總覽」，他還要自己再點一次。
     ⚠ 讀完要清掉，不然下次自己開後台又會被帶走。 */
  useDashE(() => {
    let g = null;
    try { g = window.__dashGoto; window.__dashGoto = null; } catch (e) {}
    if (g && g.tab) setTab(g.tab);
    /* 🔴 v543：`window.__dashEmail` 從 v531 寫到現在**沒有任何人讀**——
       跟 v531 的 __dashGoto 是同一個坑（寫 window.__xxx 當字條一定要確認有人讀）。
       → 這裡不再轉存一個沒人要的欄位；📒 上課紀錄那一頁自己去讀 __lessonDraft。 */
    /* v534：公告的稿子先打好（LineNotify 自己會讀這張字條）。
       ⚠ 只是填好——**送出那一下還是老師自己按**，這是會直接送到家長手機的東西。 */
    if (g && g.notify) { try { window.__notifyDraft = g.notify; } catch (e) {} }
    /* v548：提醒那一頁的人選也先選好（HwRemind 自己會讀）。⚠ 一樣只是選好，送出是他按。 */
    if (g && g.remind) { try { window.__remindDraft = g.remind; } catch (e) {} }
  }, []);
  const [hotOpen,        setHotOpen]       = useDash(null);       // v307 (F11): 展開哪一列常錯題看「哪些孩子錯」

  useDashE(() => window.subscribeAllStudents(setAllStudents), [refreshKey]);

  // v339: 多位老師各帶各的——後台（總覽/成績/常錯題/週報）只看自己帶的學生。
  // 名單裡沒指定老師的舊資料 → 算擁有者(Alan)的。看得到「全部」的只有擁有者。
  const [rosterAll, setRosterAll] = useDash([]);
  const [stuScope, setStuScope]   = useDash('mine'); // 'mine' | 'all'
  useDashE(() => window.subscribeRoster(setRosterAll, () => {}), []);
  const myEmailD    = String((window._currentUser && window._currentUser.email) || '').toLowerCase();
  const isOwnerD    = !!(window.isOwnerUser && window.isOwnerUser(window._currentUser));
  const ownerEmailD = String((window.OWNER_EMAILS || [])[0] || '').toLowerCase();
  const myStudentEmails = useDashM(() => new Set(
    rosterAll.filter(s => String(s.teacher || ownerEmailD).toLowerCase() === myEmailD)
             .map(s => String(s.email).toLowerCase())
  ), [rosterAll, myEmailD, ownerEmailD]);
  const otherStudentsN = useDashM(
    () => students.filter(s => !myStudentEmails.has(String(s.email || '').toLowerCase())).length,
    [students, myStudentEmails]
  );
  const visibleStudents = useDashM(
    () => (stuScope === 'all' ? students : students.filter(s => myStudentEmails.has(String(s.email || '').toLowerCase()))),
    [students, myStudentEmails, stuScope]
  );

  /* v435（Alan：「我怎麼看不到有新的學生？」）：學生要「在名單裡而且是我帶的」才會出現在
     「我的學生」。新同學第一次用 Google 登入時只會產生進度資料，名單裡還沒有他 →
     舊版是什麼都不說、他就這樣被藏起來。這裡把這種人抓出來，一鍵加進我的名單。
     ⚠ 完全沒登入的「訪客」不會在這裡：他沒有帳號，紀錄只留在那台裝置上（下面那行字有寫）。 */
  const rosterEmails = useDashM(
    () => new Set(rosterAll.map(s => String(s.email || '').toLowerCase()).filter(Boolean)),
    [rosterAll]);
  const newcomers = useDashM(() => students.filter(s => {
    const em = String(s.email || '').toLowerCase();
    if (!em || rosterEmails.has(em)) return false;
    if (em === myEmailD || em === ownerEmailD) return false;     // 老師自己的帳號不算
    return true;
  }), [students, rosterEmails, myEmailD, ownerEmailD]);
  const [addingNew, setAddingNew] = useDash('');
  const addNewcomer = async (s) => {
    const em = String(s.email || '').toLowerCase();
    setAddingNew(em);
    try {
      await window.addRosterStudent(em, friendlyName(s), (window.gradeFromEmail && window.gradeFromEmail(em)) || 'g3');
    } catch (e) { alert('加入名單失敗：' + (e.code || e.message)); }
    setAddingNew('');
  };

  // v251: 範圍切換——「教室（目前年級）」／「☀️ 暑假」，後台自己訂閱暑假題庫，不必出去繞一圈
  const appIsSummer = useDashM(
    () => (weekOrder || []).some(wid => window.isSummerTrack && window.isSummerTrack(String(wid).split('-')[0])),
    [weekOrder]
  );
  const [scope, setScope] = useDash('app'); // 'app' | 'summer'
  const [sumLib, setSumLib] = useDash({ weeks: null, order: [] });
  useDashE(() => {
    if (!window.summerApi) return;
    return window.summerApi(window.SUMMER_LIB || 'sl')
      .subscribe((w, o) => setSumLib({ weeks: w, order: o }), () => {});
  }, []);
  const useSummerScope = scope === 'summer' && !appIsSummer;
  const dWeeks = useSummerScope ? (sumLib.weeks || {}) : weeks;
  const dOrder = useSummerScope ? (sumLib.order || []) : (weekOrder || []);

  // v251: 選中的週統一管理——進學生詳情按 Back 不再重置；預設＝今天所在的週
  const [selWeekId, setSelWeekId] = useDash(null);
  useDashE(() => {
    if (!dOrder.length) return;
    if (selWeekId && dOrder.indexOf(selWeekId) !== -1) return;
    setSelWeekId(dashCurrentWeekId(dWeeks, dOrder));
  }, [dOrder, scope]);

  // v238: 暑假發派名單——暑假模式下，每個學生的總數只算「發派給他」的單元
  const [summerMeta, setSummerMeta] = useDash({ students: {} });
  useDashE(() => (window.subscribeSummerMeta ? window.subscribeSummerMeta(setSummerMeta, () => {}) : undefined), []);
  const isSummerData = useSummerScope || appIsSummer;

  // v307 (Finding 6): 目前載入的是哪個年級的週次——用來標示＆預設篩選，避免跨年級假紅字。
  // grade prop 缺時由 dOrder[0] 前綴推導（gN-…）；G3 週次無前綴 → 預設 g3；暑假模式不套用。
  const currentGrade = useDashM(() => {
    if (isSummerData) return null;
    if (grade) return grade;
    const m = String(dOrder && dOrder[0] || '').match(/^g(\d)/);
    return m ? 'g' + m[1] : 'g3';
  }, [grade, dOrder, isSummerData]);

  /* ══ v434（Alan：「我進 G4 只能看 G4；切到 G6 只會看到 G6 有沒有做 G4 的作業，
        但 G6 只會有 G6 的作業」）══════════════════════════════════════════════
     每個年級的作業各存一份（class/data、class/data_g1…data_g6），後台以前只載入
     「目前打開的那間教室」那一份 → 別班學生一律被拿去對這一份算，當然全是 0/20。
     （這跟 v419 LINE 提醒發到別班是同一個坑：一份資料當成全部。）
     改成六個年級全部訂閱，每位學生用**他自己年級**的那一份算。 */
  const [gradeData, setGradeData] = useDash({});     // { g3: { weeks, order }, g4: {...} … }
  useDashE(() => {
    const subs = [];
    const add = (g, fn) => {
      if (typeof fn !== 'function') return;
      try {
        subs.push(fn(
          (w, o) => setGradeData(prev => Object.assign({}, prev, { [g]: { weeks: w || {}, order: (o || []).slice() } })),
          () => {}));
      } catch (e) { /* 某個年級讀不到就少那一個年級，其他照常 */ }
    };
    add('g1', window.subscribeToClassDataG1); add('g2', window.subscribeToClassDataG2);
    add('g3', window.subscribeToClassData);   add('g4', window.subscribeToClassDataG4);
    add('g5', window.subscribeToClassDataG5); add('g6', window.subscribeToClassDataG6);
    return () => subs.forEach(u => { try { u && u(); } catch (e) {} });
  }, []);

  const gradeOfStu = (s) => (window.gradeFromEmail ? window.gradeFromEmail((s && s.email) || '') : null) || null;
  const weekIdForGrade = (g, wid) => dashWeekIdForGrade(gradeData[g], dWeeks, g, wid);
  /* 一位學生要用「哪一份作業、哪一週」——暑假照舊（暑假題庫是全校共用一份）。 */
  const dataForStudent = (s) => {
    if (isSummerData) return { weeks: weeksForStudent(s), order: dOrder, weekId: selWeekId, ok: true };
    const g = gradeOfStu(s);
    const gd = g && gradeData[g];
    if (!gd || !gd.order.length) return { weeks: dWeeks, order: dOrder, weekId: selWeekId, ok: !g || g === currentGrade };
    const wid = weekIdForGrade(g, selWeekId);
    return { weeks: gd.weeks, order: gd.order, weekId: wid, ok: !!wid };
  };

  const weeksForStudent = (s) => {
    if (isSummerData) {
      if (!window.filterWeeksForPlan) return dWeeks;
      const plan = (summerMeta.students || {})[String((s && s.email) || '').toLowerCase()] || null;
      return window.filterWeeksForPlan(dWeeks, dOrder, plan);
    }
    const g = gradeOfStu(s);
    const gd = g && gradeData[g];
    return (gd && gd.order.length) ? gd.weeks : dWeeks;
  };
  const orderForStudent = (s) => {
    if (isSummerData) return dOrder;
    const g = gradeOfStu(s);
    const gd = g && gradeData[g];
    return (gd && gd.order.length) ? gd.order : dOrder;
  };
  const allItemsFor = (s) => {
    const w = weeksForStudent(s);
    const sharedIds = window.sharedItemIds ? window.sharedItemIds(w, orderForStudent(s)) : new Set();   // v596
    return orderForStudent(s).flatMap(wid => {
      const wk = w[wid];
      if (!wk) return [];
      return window.CATEGORIES.flatMap(c =>
        (wk.items[c.id] || []).map(it => ({
          id: it.id,
          progressId: `${wid}_${it.id}`,
          shared: sharedIds.has(it.id),   // v596：這個 id 出現在好幾週 → 進度只認自己這一週
          title: it.title || it.id,
          weekId: wid,        // v307 (F8): 用來把「當前這週」置頂＋標示
          weekLabel: wk.label,
          cat: c.title,
          dueDate: ((wk.homework || {})[it.id] || {}).dueDate || null, // v257: 遲交判定用
        }))
      );
    });
  };
  useDashE(() => {
    if (!selected) return;
    const fresh = visibleStudents.find(s => s.uid === selected.uid);
    if (fresh && fresh !== selected) setSelected(fresh);
  }, [visibleStudents, selected?.uid]);

  // Flatten all items across every week (for "X / total" calculation)
  const allItems = useDashM(() => {
    const sharedIds = window.sharedItemIds ? window.sharedItemIds(dWeeks, dOrder) : new Set();   // v596
    return dOrder.flatMap(wid => {
      const w = dWeeks[wid];
      if (!w) return [];
      return window.CATEGORIES.flatMap(c =>
        (w.items[c.id] || []).map(it => ({
          id: it.id,
          progressId: `${wid}_${it.id}`,
          shared: sharedIds.has(it.id),
          title: it.title || it.id,
          weekLabel: w.label,
          cat: c.title,
        }))
      );
    });
  }, [dWeeks, dOrder]);

  const total = allItems.length;

  // v239: 常錯題只統計「目前範圍」的項目（暑假模式=暑假題庫），不再混到學期舊紀錄
  const currentIds = useDashM(() => new Set(allItems.map(it => it.id)), [allItems]);
  // v307 (F11): itemId → 單元標題，讓常錯題標出「出自哪個單元」
  const titleById = useDashM(() => {
    const m = {};
    allItems.forEach(it => { m[it.id] = it.title; });
    return m;
  }, [allItems]);
  const questionStats = useDashM(() => {
    const map = {};
    visibleStudents.forEach(s => {
      Object.entries(s.items || {}).forEach(([itemId, prog]) => {
        const bare = itemId.includes('_') ? itemId.slice(itemId.lastIndexOf('_') + 1) : itemId;
        if (!currentIds.has(bare) && !currentIds.has(itemId)) return;
        (prog?.wrongQuestions || []).forEach(w => {
          const key = `${itemId}::${w.q}::${w.answer}`;
          if (!map[key]) map[key] = { itemId, unit: titleById[bare] || titleById[itemId] || '', q: w.q, answer: w.answer, count: 0, students: new Set() };
          map[key].count += 1;
          map[key].students.add(friendlyName(s));
        });
      });
    });
    return Object.values(map).sort((a, b) => b.count - a.count).slice(0, 8)
      .map(x => ({ ...x, students: Array.from(x.students) }));
  }, [visibleStudents, currentIds, titleById]);

  // v287: 分段閱讀各段答對率——「哪一段全班最卡」一眼看到（資料來自 progress.grStats）
  const grSegRates = useDashM(() => {
    const map = {};
    visibleStudents.forEach(s => {
      Object.entries(s.items || {}).forEach(([itemId, prog]) => {
        const bare = itemId.includes('_') ? itemId.slice(itemId.lastIndexOf('_') + 1) : itemId;
        if (!currentIds.has(bare) && !currentIds.has(itemId)) return;
        const g = prog && prog.grStats;
        if (!g || !Array.isArray(g.segs)) return;
        const key = prog.itemTitle || bare;
        if (!map[key]) map[key] = { title: key, segs: [], final: { ok: 0, total: 0 }, n: 0 };
        const m = map[key];
        m.n += 1;
        g.segs.forEach((st, i) => {
          if (!m.segs[i]) m.segs[i] = { ok: 0, total: 0 };
          m.segs[i].ok += st.ok || 0;
          m.segs[i].total += st.total || 0;
        });
        if (g.final) { m.final.ok += g.final.ok || 0; m.final.total += g.final.total || 0; }
      });
    });
    return Object.values(map).filter(m => m.segs.some(st => st && st.total > 0) || m.final.total > 0);
  }, [visibleStudents, currentIds]);

  const stats = (s) => {
    const its = s.items || {};
    const list = allItemsFor(s); // v238: 暑假模式只算發派給這位學生的

    // Match by progressId (weekId_itemId), bare itemId, OR any key ending in _itemId
    // — handles cases where weekId changed (week rebuilt / grade switched)
    const isDone = (it) => window.progKeysFor(its, it).some(k => its[k]?.done);   // v596：重複 id 只認自己這一週
    const done = list.filter(isDone).length;

    // Score: only count items that also have 'done' (avoids ghost scores from deleted items)
    // and cap at 100 to prevent impossible percentages from data corruption
    // v239: 平均分只算目前範圍內（且派給他）的項目——學期舊成績不會混進暑假報告
    const progFor = (it) => { const k = window.progKeysFor(its, it)[0]; return k ? its[k] : null; };
    const scores = list.map(progFor).filter(pr => pr && pr.done && pr.score != null).map(pr => Math.min(100, pr.score || 0));
    const avg = scores.length ? Math.round(scores.reduce((acc, v) => acc + v, 0) / scores.length) : null;
    const last = s.updatedAt
      ? new Date(s.updatedAt).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' })
      : '—';
    return { done, avg, last, total: list.length };
  };

  // v236: 專業後台外殼——側欄導覽 + 頂列，內容元件不變
  // v257: 「學習報告」分頁與總覽重複（同樣是學生×完成度×平均分）——合併：
  // 總覽＝紅黃綠燈＋全班常錯題；個人成績細節在學生詳情、家長版在週報。
  /* v377（Alan：「太多沒什麼用的功能、也很亂」）：一個都不刪，只分成
     「每天會用的」和「偶爾設定一次的」兩區——8 個平起平坐的分頁很難掃。 */
  /* v681：有學生按「兌換」就在側欄「集點」旁邊掛紅點數字——老師不用點進去才知道有人在等 */
  const [redeemPending, setRedeemPending] = useDash(0);
  useDashE(() => (window.subscribeAllRedeems
    ? window.subscribeAllRedeems(rows => setRedeemPending(rows.filter(r => r.status === 'pending').length), () => {})
    : undefined), []);
  const NAV = [
    { id: 'overview', ico: '🚦', label: '總覽', sub: '完成度與常錯題', sec: '每天用' },
    { id: 'today',    ico: '📅', label: '今日概況', sub: '誰還沒做・全班弱點', sec: '每天用' },   // v792
    { id: 'roster',   ico: '👥', label: '學生名單', sub: '帳號管理',     sec: '每天用' },
    /* v496（Alan：「我是一對一…要寫這次上課這位小朋友掌握度幾 percentage、
       以及有什麼功課、以及下次上課進度」）*/
    { id: 'lessons',  ico: '📒', label: '上課紀錄', sub: '掌握度／功課／下次進度', sec: '每天用' },
    { id: 'stars',    ico: '⭐', label: '集點', sub: '給星星／兌換扣點', sec: '每天用', badge: redeemPending },
    /* v530（Alan：「Rubri's 加上去吧」）——康橋 Formative 的申論題照 rubric 三項手改 */
    { id: 'marking',  ico: '📋', label: '申論批改', sub: '三項評分（AI 先給建議）', sec: '每天用' },
    { id: 'notify',   ico: '📢', label: 'LINE 通知', sub: '發送公告',    sec: '每天用' },
    { id: 'hwremind', ico: '🔔', label: '作業提醒', sub: '手動發（自動已關）', sec: '每天用' },
    { id: 'linelink', ico: '🔗', label: 'LINE 綁定', sub: '家長綁定狀態', sec: '設定一次' },
    { id: 'shop',     ico: '🛍️', label: '商店', sub: '兌換商品維護',     sec: '設定一次' },
    { id: 'summer',   ico: '☀️', label: '暑假發派', sub: '每人任務清單', sec: '設定一次' },
    // v337: 只有「擁有者」看得到管理者維護（規則同樣只允許擁有者寫）
    ...(window.isOwnerUser && window.isOwnerUser(window._currentUser)
      ? [{ id: 'admins', ico: '👑', label: '管理者', sub: '老師帳號權限', sec: '設定一次' },
         { id: 'seedclean', ico: '🧹', label: '清理種子週', sub: '看不到的空白週', sec: '設定一次' },
         { id: 'cardfix', ico: '✏️', label: '修正單字卡', sub: '例句／中文錯誤', sec: '設定一次' }] : []),
  ];
  const cur = NAV.find(n => n.id === tab) || NAV[0];

  // v352: 手機的分頁列是一條可左右滑的膠囊列——換分頁後把目前這顆捲進畫面，
  //       不然切到後面幾個分頁時看不到自己站在哪裡。
  // v715: 後台開著時鎖住背後的頁面（iPad 滑動會外溢到背景）
  useDashE(() => {
    document.documentElement.classList.add('tdash-lock');
    return () => document.documentElement.classList.remove('tdash-lock');
  }, []);

  useDashE(() => {
    const el = document.querySelector('.tdash-nav-item.on');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [tab]);

  return (
    <div className="dash-overlay tdash">
      <div className="tdash-shell">
        <aside className="tdash-side">
          <div className="tdash-brand">
            <span className="tdash-brand-a">A<i>.</i></span>
            <span className="tdash-brand-t">老師後台<em>Admin Console</em></span>
          </div>
          <nav className="tdash-nav">
            {NAV.map((n, i) => (
              <React.Fragment key={n.id}>
              {(i === 0 || NAV[i - 1].sec !== n.sec) && <div className="tdash-nav-sec">{n.sec}</div>}
              <button
                className={`tdash-nav-item${tab === n.id ? ' on' : ''}`}
                onClick={() => { setTab(n.id); setSelected(null); }}
              >
                <span className="tdash-nav-ico">{n.ico}</span>
                <span className="tdash-nav-txt">{n.label}<em>{n.sub}</em></span>
                {n.badge > 0 && <span className="tdash-nav-badge" title="有學生在等你兌換">{n.badge}</span>}
              </button>
              </React.Fragment>
            ))}
          </nav>
          <div className="tdash-side-foot">
            <button className="tdash-side-btn" onClick={() => setAllReportOpen(true)}>📋 全班週報</button>
            <button className="tdash-side-btn" onClick={() => setRefreshKey(k => k + 1)}>↻ 重新整理</button>
            <button className="tdash-side-btn tdash-exit" onClick={onClose}>← 回到網站</button>
          </div>
        </aside>

        <main className="tdash-main">
          <header className="tdash-top">
            <div className="tdash-top-title">
              <h2>
                {selected ? `${selected.name || '學生'} 的學習紀錄` : cur.label}
                {!selected && !isSummerData && currentGrade && (
                  <span className="tdash-grade-label">目前：{currentGrade.toUpperCase()} 教室</span>
                )}
              </h2>
              <span className="tdash-top-meta">
                {selected ? '個人完成度、分數與錯題' : cur.sub}
              </span>
            </div>
            {window.summerApi && !appIsSummer && (
              <div className="tdash-scope" role="tablist" aria-label="資料範圍">
                <button role="tab" aria-selected={scope === 'app'} className={scope === 'app' ? 'on' : ''} onClick={() => setScope('app')}>教室</button>
                <button role="tab" aria-selected={scope === 'summer'} className={scope === 'summer' ? 'on' : ''} onClick={() => setScope('summer')}>☀️ 暑假</button>
              </div>
            )}
            {/* v339: 多位老師各帶各的——預設只看自己帶的學生，需要時才切「全部」 */}
            {otherStudentsN > 0 && (
              <div className="tdash-scope" role="tablist" aria-label="學生範圍">
                <button role="tab" aria-selected={stuScope === 'mine'} className={stuScope === 'mine' ? 'on' : ''} onClick={() => setStuScope('mine')}>我的學生</button>
                <button role="tab" aria-selected={stuScope === 'all'} className={stuScope === 'all' ? 'on' : ''} onClick={() => setStuScope('all')}>全部</button>
              </div>
            )}
            <button className="tdash-close" onClick={onClose} title="關閉後台">
              <window.Icon name="close" size={16}/>
            </button>
          </header>

          {/* Body */}
          <div className="dash-body tdash-content">
          {tab === 'today' ? (
            <window.Boom where="今日概況"><TodayBoard students={visibleStudents} gradeData={gradeData} gradeOf={gradeOfStu}/></window.Boom>
          ) : tab === 'roster' ? (
            <RosterManager/>
          ) : tab === 'lessons' ? (
            /* v502：包一層，壞掉時顯示錯誤而不是整頁白掉 */
            <window.Boom where="上課紀錄"><LessonLog roster={rosterAll} myEmail={myEmailD}/></window.Boom>
          ) : tab === 'notify' ? (
            <LineNotify/>
          ) : tab === 'linelink' ? (
            <LineLink/>
          ) : tab === 'marking' ? (
            <ExamMarking students={visibleStudents}/>
          ) : tab === 'stars' ? (
            <StarsManager roster={rosterAll} myEmail={myEmailD} ownerEmail={ownerEmailD} stuScope={stuScope}
              students={students} weeksFor={weeksForStudent} weekOrder={dOrder} dataFor={dataForStudent}/>
          ) : tab === 'shop' ? (
            <ShopManager/>
          ) : tab === 'hwremind' ? (
            <HwRemind/>
          ) : tab === 'admins' ? (
            <AdminManager/>
          ) : tab === 'seedclean' ? (
            <SeedCleanup/>
          ) : tab === 'cardfix' ? (
            <CardFix/>
          ) : tab === 'summer' ? (
            <SummerAdmin/>
          ) : selected ? (
            /* ── Individual student detail ── */
            <StudentDetail
              student={selected}
              allItems={allItemsFor(selected)}
              weeks={weeksForStudent(selected)}
              weekOrder={orderForStudent(selected)}
              selWeekId={(dataForStudent(selected) || {}).weekId || selWeekId}
              onBack={() => setSelected(null)}
            />
          ) : (
            /* ── 總覽（v257: 併入原「學習報告」的全班常錯題）── */
            <>
              {newcomers.length > 0 && (
                <div className="dash-newcomers">
                  <div className="dash-nc-head">
                    👋 有 {newcomers.length} 位學生登入過，但還不在你的名單裡——加進來才會出現在「我的學生」
                  </div>
                  <div className="dash-nc-list">
                    {newcomers.map(s => {
                      const em = String(s.email || '').toLowerCase();
                      const g = (window.gradeFromEmail && window.gradeFromEmail(em)) || null;
                      return (
                        <div key={s.uid} className="dash-nc-row">
                          <b>{friendlyName(s)}</b>
                          {g && <span className="dash-nc-grade">{g.toUpperCase()}</span>}
                          <span className="dash-nc-mail">{s.email}</span>
                          <button className="dash-nc-add" disabled={addingNew === em} onClick={() => addNewcomer(s)}>
                            {addingNew === em ? '加入中…' : '＋ 加入我的名單'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="dash-nc-hint">沒有登入的「訪客」不會出現在這裡——他們沒有帳號，練習紀錄只留在那台裝置上。</div>
                </div>
              )}
              <ClassWeekOverview
                students={visibleStudents}
                weeks={dWeeks}
                weekOrder={dOrder}
                weeksFor={weeksForStudent}
                dataFor={dataForStudent}
                currentGrade={currentGrade}
                onSelect={setSelected}
                selWeekId={selWeekId}
                setSelWeekId={setSelWeekId}
              />
              <div className="dash-hot">
                <div className="dash-section-title">全班常錯題 · Most Missed</div>
                {questionStats.length === 0 ? (
                  <div className="dash-hot-empty">學生完成測驗後，這裡會顯示全班最常錯的題目。</div>
                ) : questionStats.map((q, i) => {
                  const hasKids = q.students && q.students.length > 0;
                  return (
                  <div key={`${q.itemId}-${i}`} className="dash-hot-rowwrap">
                    <div className={`dash-hot-row${hasKids ? ' clickable' : ''}`} onClick={hasKids ? () => setHotOpen(hotOpen === i ? null : i) : undefined}>
                      <span className="dash-hot-rank">{i + 1}</span>
                      <span className="dash-hot-q">{q.q}{q.unit && <span className="dash-hot-unit"> · {q.unit}</span>}</span>
                      <span className="dash-hot-a">{q.answer}</span>
                      <span className="dash-hot-count">{q.count}x{hasKids && <span className="dash-hot-caret">{hotOpen === i ? ' ⌃' : ' ⌄'}</span>}</span>
                    </div>
                    {hotOpen === i && hasKids && (
                      <div className="dash-hot-students"><b>錯的孩子：</b>{q.students.join('、')}</div>
                    )}
                  </div>
                  );
                })}
              </div>
              {/* v287: 分段閱讀各段答對率——答對率最低的段落標紅，備課時知道哪段要多講 */}
              {grSegRates.length > 0 && (
                <div className="dash-hot dash-grseg">
                  <div className="dash-section-title">分段閱讀 · 各段答對率</div>
                  {grSegRates.map(m => {
                    const rows = m.segs.map((st, i) => ({ label: `第 ${i + 1} 段`, ...(st || { ok: 0, total: 0 }) })).filter(r => r.total > 0);
                    if (m.final.total > 0) rows.push({ label: '📚 綜合題', ok: m.final.ok, total: m.final.total });
                    const rates = rows.map(r => Math.round((r.ok / r.total) * 100));
                    const minRate = Math.min(...rates);
                    const markLow = (rate) => rows.length > 1 && rate === minRate && rate < 100;
                    return (
                      <div key={m.title} className="dash-grseg-item">
                        <div className="dash-grseg-title">📖 {m.title} <span>· {m.n} 人次</span></div>
                        {rows.map((r, i) => (
                          <div key={i} className="dash-grseg-row">
                            <span className="dash-grseg-label">{r.label}</span>
                            <span className="dash-grseg-bar"><i className={markLow(rates[i]) ? 'low' : ''} style={{ width: Math.max(4, rates[i]) + '%' }}/></span>
                            <span className={'dash-grseg-rate' + (markLow(rates[i]) ? ' low' : '')}>{rates[i]}%</span>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
          </div>
        </main>

        {allReportOpen && (
          <AllClassReportModal
            students={visibleStudents}
            weeks={dWeeks}
            weekOrder={dOrder}
            weeksFor={weeksForStudent}
            dataFor={dataForStudent}
            initialWeekId={selWeekId}
            onClose={() => setAllReportOpen(false)}
          />
        )}
      </div>
    </div>
  );
}

/* ── Per-student detail view ───────────────────────────── */

/* ══ 🎯 v511：這孩子的弱點 → 針對性練習 ════════════════════════════════════
   Alan：「有哪些也可以使用到 AI 的地方 可以幫助學習」→ 這是第一順位。
   網站本來 13 個 AI 功能全部在「出題」那一端，沒有一個在看「這個小孩做得怎麼樣」。

   三層，由便宜到貴：
     ① 程式分群（免費、即時）——先給老師看得到的東西，不用等 AI
     ② AI 診斷「他為什麼錯」——⭐ 舉的例子必須真的在他的錯題裡，否則整條丟掉
     ③ 針對那個毛病出 5 題——程式驗 ＋ 第二個 AI 交叉檢查
   存進 practice/{email}（個人收件匣），不碰整個年級共用的週次內容。 */
/* ══ v530 📋 申論批改（Rubri：Explanation / Relevant / Effort）══════════
   Alan 的康橋 Formative 最後一大題是申論，照 rubric 三項手改。

   ⭐ 三方分工（這一版最重要的設計）：
     · **學生**寫的字存在 progress（他自己寫的，老師只能讀）
     · **AI** 只給「建議分數」，而且**老師按下存檔之前學生一個字都看不到**
     · **老師**是最後一關，改幾分都可以，AI 的建議只是先把格子填好
   ⚠ 申論題的分數是會被拿去跟家長討論的，不能讓沒有人看過的機器分數
     直接變成成績——所以這裡刻意**沒有**「全部自動改完」這顆按鈕。
   ⚠ 分數寫進 practice/{email}（老師寫、學生讀自己的），跟加強練習同一條路，
     **不用再加 Firestore 規則**。 */
/* v748（iPad 模擬實測：申論批改）改到一半的分數先留在這台裝置——
   切到別的分頁、關掉後台、iPad 把 Safari 分頁重新載入，本來全部歸零。
   ⚠ 只存在老師自己的裝置，**學生看不到**；按「存檔」才會送出，送出後草稿就清掉。 */
const MK_DRAFT_KEY = 'alan.markDraft.v1';
function mkLoadDrafts() { try { return JSON.parse(localStorage.getItem(MK_DRAFT_KEY)) || {}; } catch (e) { return {}; } }
function mkStoreDrafts(all) { try { localStorage.setItem(MK_DRAFT_KEY, JSON.stringify(all)); } catch (e) {} }
/* 孩子的作答指紋：他重寫過（作答變了），舊草稿就不能套上去 */
function mkSig(written) {
  const s = Object.keys(written || {}).sort().map(k =>
    ((written[k] || {}).qs || []).map(q => (q.a || '') + '|' + (q.img || '')).join('|')).join('#');
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return h;
}
/* ⚠ Firestore 不收陣列裡的空洞：只改第 2、3 小題時陣列前面是空的，整份存檔會被拒絕 → 補成 null */
function mkDense(byPart) {
  const out = {};
  Object.keys(byPart || {}).forEach(k => { out[k] = Array.from(byPart[k] || [], x => x || null); });
  return out;
}

function ExamMarking({ students }) {
  const [sel, setSel]   = useDash(null);     // 選到的學生 email
  const [mark, setMark] = useDash({});       // progressKey → { [partKey]: [ {explain,relevant,effort,note} ] }
  const [busy, setBusy] = useDash('');
  const [msg,  setMsg]  = useDash('');
  const [saved, setSaved] = useDash({});
  const [pic, setPic] = useDash(null);       // v742: 放大看中的學生畫作 { url, title }
  const [dirty, setDirty] = useDash(() => {  // v748: 改過還沒存檔的 sel → 改的時間
    const o = {}; const all = mkLoadDrafts(); Object.keys(all).forEach(k => { o[k] = all[k].at; }); return o;
  });
  const mainRef = React.useRef(null);

  /* 哪些孩子有申論等著改——從他們的 progress 撈 examWritten */
  const pending = useDashM(() => {
    const out = [];
    (students || []).forEach(st => {
      const items = st.items || {};
      Object.keys(items).forEach(k => {
        const it = items[k];
        if (!it || !it.examWritten) return;
        out.push({ email: String(st.email || '').toLowerCase(), name: st.name || st.email,
                   key: k, title: it.examTitle || '考卷', at: it.done || it.ts || 0,
                   written: it.examWritten });
      });
    });
    return out.sort((a, b) => (b.at || 0) - (a.at || 0));
  }, [students]);

  /* 老師已經改過哪些——讀 practice/{email}.marks */
  useDashE(() => {
    const emails = [...new Set(pending.map(p => p.email))];
    if (!emails.length || !window.subscribePractice) return;
    const offs = emails.map(em => window.subscribePractice(em, (doc) => {
      setSaved(s => ({ ...s, [em]: (doc && doc.marks) || {} }));
    }));
    return () => offs.forEach(f => { try { f(); } catch (e) {} });
  }, [pending.map(p => p.email).join()]);

  const cur = pending.find(p => p.email + '|' + p.key === sel) || null;
  /* v536：準則與等第照那一大題自己的設定——康橋寫作卷是七項、只有 7/5/3/0 四個等第。
     ⚠ 等第不是 0~max 的連續分，硬排成一排 0~7 的按鈕老師很容易點錯。 */
  const rubOf = (w) => (window.examRubricOf ? window.examRubricOf(w)
    : { criteria: window.EXAM_RUBRIC || [], max: 4, bands: [] });
  const maxOf = (w) => rubOf(w).max;

  const cell = (partKey, qi) => ((mark[sel] || {})[partKey] || [])[qi] || {};
  const setCell = (partKey, qi, patch) => {
    setMark(m => {
      const one = { ...(m[sel] || {}) };
      const arr = (one[partKey] || []).slice();
      arr[qi] = { ...(arr[qi] || {}), ...patch };
      one[partKey] = arr;
      return { ...m, [sel]: one };
    });
    setDirty(d => ({ ...d, [sel]: Date.now() }));
  };

  /* v748：改過的就寫進草稿 */
  useDashE(() => {
    const all = mkLoadDrafts(); let changed = false;
    Object.keys(dirty).forEach(k => {
      const p = pending.find(x => x.email + '|' + x.key === k);
      if (!p || !mark[k]) return;
      all[k] = { byPart: mark[k], sig: mkSig(p.written), at: dirty[k] }; changed = true;
    });
    if (changed) mkStoreDrafts(all);
  }, [mark, dirty]);

  /* 把老師已經存過的分數帶回畫面（不然每次點進來都是空的）
     v748：**要等讀到「存過的分數」才填**——以前點得比讀取快，會先填 AI 建議，
     老師改過的分數就進不來，再按存檔就被 AI 蓋掉。 */
  const ready = !!cur && saved[cur.email] !== undefined;
  useDashE(() => {
    if (!ready || mark[sel]) return;
    const had = (saved[cur.email] || {})[cur.key] || {};
    const all = mkLoadDrafts(); const draft = all[sel];
    if (draft) {
      // 草稿比存檔新、而且孩子的作答沒變 → 接著改；不然（別台裝置存過了／他重寫了）丟掉
      if (draft.sig === mkSig(cur.written) && draft.at > (had.at || 0)) { setMark(m => ({ ...m, [sel]: draft.byPart })); return; }
      delete all[sel]; mkStoreDrafts(all);
      setDirty(d => { const n = { ...d }; delete n[sel]; return n; });
    }
    if (had.byPart) setMark(m => ({ ...m, [sel]: had.byPart }));
    /* v575：老師還沒存過 → 把學生交卷時 AI 先改好的帶進來（老師確認或改完按「存檔」才算數） */
    else {
      const pre = {};
      Object.keys(cur.written).forEach(k => { if (cur.written[k].aiMarks) pre[k] = cur.written[k].aiMarks; });
      if (Object.keys(pre).length) setMark(m => ({ ...m, [sel]: pre }));
    }
  }, [sel, ready]);

  /* v748：換一位學生時把畫面帶到他那份的開頭——直式 iPad 名單排在上面，
     點了名字內容出現在畫面下方，看起來像沒反應。 */
  useDashE(() => {
    const el = mainRef.current;
    const box = el && el.closest && el.closest('.tdash-content');
    if (!cur || !box) return;
    const gap = el.getBoundingClientRect().top - box.getBoundingClientRect().top;
    const strip = window.matchMedia('(pointer: coarse) and (max-width: 860px)').matches
      ? box.querySelector('.mk-side') : null;      // 直式的名單黏在上緣，要讓出它的高度
    const want = strip ? strip.offsetHeight + 8 : 0;
    if (gap < 0 || gap > want + 40) box.scrollTop += gap - want;
  }, [sel, ready]);

  const aiOne = async (partKey, qi, q, max, w) => {
    const who = sel;                       // 忙碌狀態要認人：換學生時別在別人身上轉圈
    setMsg(''); setBusy(who + partKey + qi);
    let ok = false;
    try {
      const got = await window.aiGradeRubric(q.q, q.a, { max, keyPoints: q.keyPoints, part: w, passage: w.passage || '' });
      if (!got) { setMsg('這一題 AI 沒有給出可靠的建議（它引用不到孩子真的寫過的字）——請直接自己改。'); }
      else {
        const R2 = rubOf(w).criteria;
        const patch = { note: got.next || '' , _ai: true };
        R2.forEach(c => { patch[c.id] = got[c.id] ? got[c.id].n : 0; });
        patch._why = R2.map(c => `${c.zh}：${(got[c.id] || {}).why || ''}`).join('　');
        patch._quote = got.quote || '';
        /* v565：小錯（拼字／文法）另外數——每 3 個扣 1 分，個數老師可以改 */
        patch._errN = got._errN || 0;
        patch._errList = got._errList || [];
        setCell(partKey, qi, patch);
        ok = true;
      }
    } catch (e) { setMsg('AI 現在叫不動，等一下再試，或直接自己改。'); }
    setBusy('');
    return ok;
  };

  /* v748：整大題一起改——畫圖題跳過（AI 看不到圖，空白答案會被打 0 分還附一句「先試著寫」），
     老師自己按過分數或寫過評語的也不蓋掉；沒改成的題號最後一次列出來。 */
  const aiAll = async (partKey, max, w) => {
    const qs = w.qs || [], kept = [], miss = [], draw = [];
    for (let k = 0; k < qs.length; k++) {
      if (qs[k].img) { draw.push(k + 1); continue; }
      if (cell(partKey, k)._ai === false) { kept.push(k + 1); continue; }
      if (!(await aiOne(partKey, k, qs[k], max, w))) miss.push(k + 1);
    }
    const notes = [];
    if (kept.length) notes.push(`第 ${kept.join('、')} 題你改過了，沒有蓋掉（要重改按那一題的「AI 先改」）`);
    if (draw.length) notes.push(`第 ${draw.join('、')} 題是畫圖題，請看圖給分`);
    if (miss.length) notes.push(`第 ${miss.join('、')} 題 AI 沒改成，請自己改`);
    setMsg(notes.join('；') + (notes.length ? '。' : ''));
  };

  const save = async () => {
    if (!cur) return;
    const who = sel, stamp = dirty[sel];
    setMsg(''); setBusy('save');
    try {
      await window.saveExamMarks(cur.email, cur.key, { byPart: mkDense(mark[sel]), title: cur.title });
      // 存檔期間又改了東西的話，草稿留著
      setDirty(d => {
        if (d[who] !== stamp) return d;
        const n = { ...d }; delete n[who];
        const all = mkLoadDrafts(); delete all[who]; mkStoreDrafts(all);
        return n;
      });
      setMsg('存好了，學生那邊就看得到分數與評語了。');
    } catch (e) { setMsg('存不進去——可能是 Firestore 規則還沒更新。'); }
    setBusy('');
  };

  const doneCount = (p) => {
    const by = ((saved[p.email] || {})[p.key] || {}).byPart || {};
    let n = 0, t = 0;
    Object.keys(p.written).forEach(pk => {
      const cs = rubOf(p.written[pk]).criteria;
      (p.written[pk].qs || []).forEach((_, i) => {
        t++;
        const m = (by[pk] || [])[i];
        if (m && cs.some(c => m[c.id] != null)) n++;
      });
    });
    return { n, t };
  };

  return (
    <div className="mk-wrap">
      <div className="mk-side">
        <div className="mk-side-h">待批改 <b>{pending.filter(p => { const d = doneCount(p); return d.n < d.t; }).length}</b></div>
        {pending.length === 0 && <p className="mk-empty">還沒有人交申論題。考卷裡有「問答（老師改）」那一大題，學生交卷之後就會出現在這裡。</p>}
        {pending.map(p => {
          const d = doneCount(p);
          const k = p.email + '|' + p.key;
          return (
            <button key={k} className={'mk-stu' + (sel === k ? ' on' : '') + (d.n >= d.t ? ' done' : '')}
              onClick={() => { setSel(k); setMsg(''); }}>
              <b>{p.name}</b>
              <span>{p.title}</span>
              <em>{dirty[k] ? '✎ 改到一半・還沒存檔' : d.n >= d.t ? '已改完' : (d.n === 0 && Object.keys(p.written).some(k => p.written[k].aiMarks) ? '🤖 AI 已先改・待確認' : `${d.n} / ${d.t}`)}</em>
            </button>
          );
        })}
      </div>

      <div className="mk-main" ref={mainRef}>
        {!cur ? <p className="mk-empty">選一位學生開始改。</p> : !ready ? <p className="mk-empty" role="status">讀取之前的分數中…</p> : (
          <>
            <div className="mk-head">
              <b>{cur.name}</b><span>{cur.title}</span>
            </div>
            {Object.keys(cur.written).map(pk => {
              const w = cur.written[pk];
              const RB = rubOf(w);
              const max = RB.max;
              const rp = window.examRubricPart
                ? window.examRubricPart({ pts: w.pts, questions: w.qs, rubricMax: max,
                                          rubricSet: w.rubricSet }, (mark[sel] || {})[pk])
                : { got: 0, max: w.pts };
              return (
                <div className="mk-part" key={pk}>
                  <div className="mk-part-h">
                    <b>{w.title || '申論'}</b>
                    <button className="btn ghost mk-allai" disabled={!!busy}
                      title="這一大題每一小題都請 AI 先給建議（不會存檔，你還是要按下面的存檔）"
                      onClick={() => aiAll(pk, max, w)}>
                      🤖 這一大題全部 AI 先改
                    </button>
                    <span>{rp.got} / {w.pts} 分</span>
                  </div>
                  {(w.qs || []).map((q, i) => {
                    const c = cell(pk, i);
                    return (
                      <div className="mk-q" key={i}>
                        <p className="mk-qt">{i + 1}. {q.q}</p>
                        <div className="mk-ans">{q.a || <i>（空白）</i>}</div>
                        {q.img && <a href={q.img} target="_blank" rel="noopener" className="mk-img"
                          onClick={(e) => { e.preventDefault(); setPic({ url: q.img, title: `${cur.name} · 第 ${i + 1} 題` }); }}><img src={q.img} alt="學生畫的圖"/></a>}
                        <div className="mk-rub">
                          {RB.criteria.map(cr => (
                            <label className="mk-cr" key={cr.id}>
                              <span className="mk-cr-n">{cr.zh}<i>{cr.en}</i></span>
                              <span className="mk-cr-btns">
                                {(window.examBandsOf ? window.examBandsOf(RB, cr) : RB.bands).map(b => (
                                  <button key={b.n} className={c[cr.id] === b.n ? 'on' : ''}
                                    title={b.zh ? `${b.zh}（${cr.tip}）` : cr.tip}
                                    onClick={() => setCell(pk, i, { [cr.id]: b.n, _ai: false })}>{b.n}</button>
                                ))}
                              </span>
                            </label>
                          ))}
                        </div>
                        {c._why && <p className="mk-ai-why">🤖 {c._why}{c._quote ? `　引用：「${c._quote}」` : ''}</p>}
                        {/* v565：拼字文法的小錯——每 3 個才扣 1 分（有上限），個數可以自己改 */}
                        <div className="mk-err">
                          <label>小錯
                            <input type="number" min="0" max="30" inputMode="numeric" value={c._errN == null ? '' : c._errN} placeholder="0"
                              onChange={e => setCell(pk, i, { _errN: Math.max(0, parseInt(e.target.value, 10) || 0), _ai: false })}/>
                            個
                          </label>
                          <span>→ 扣 <b>{window.examErrDeduct ? window.examErrDeduct(c._errN, w.rubricSet) : 0}</b> 分
                            <i>（每 {(window.EXAM_ERR_RULE || {}).per || 3} 個扣 1 分，最多扣 {((window.EXAM_ERR_RULE || { cap: {} }).cap[w.rubricSet] != null ? window.EXAM_ERR_RULE.cap[w.rubricSet] : (window.EXAM_ERR_RULE || { cap: {} }).cap.default) || 2} 分）</i></span>
                          {(c._errList || []).length > 0 && (
                            <em>{c._errList.map(x => `${x.w} → ${x.fix}`).join('　·　')}</em>
                          )}
                        </div>
                        <div className="mk-q-foot">
                          <input className="mk-note" placeholder="給他的一句話（學生看得到）"
                            value={c.note || ''} onChange={e => setCell(pk, i, { note: e.target.value, _ai: false })}/>
                          <button className="btn ghost" disabled={!!busy || !!q.img}
                            title={q.img ? '畫圖由老師直接看圖給分' : undefined}
                            onClick={() => aiOne(pk, i, q, max, w)}>
                            {busy === sel + pk + i ? '看一下…' : '🤖 AI 先改'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
            {msg && <p className="mk-msg" role="status">{msg}</p>}
            {pic && <PhotoViewer files={[pic.url]} title={pic.title} onClose={() => setPic(null)}/>}
            <div className="mk-foot">
              <span className="mk-foot-hint">{dirty[sel] ? <b className="mk-unsaved">✎ 還沒存檔（改的內容先留在這台裝置，學生還看不到）。</b> : null}學生交卷時 AI 已先改好，學生會先看到 AI 的分數（標明「老師還會再看過」）；你確認或調整後按存檔，就換成老師的分數。</span>
              <button className="btn primary" onClick={save} disabled={busy === 'save'}>
                {busy === 'save' ? '存檔中…' : '存檔並讓學生看到'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function WeakSpotModal({ student, weeks, weekOrder, onClose }) {
  const [rows, setRows]   = useDash([]);
  const [pats, setPats]   = useDash(null);     // null = 還沒診斷
  const [busy, setBusy]   = useDash('');
  const [err,  setErr]    = useDash('');
  const [made, setMade]   = useDash({});       // patternIdx → 出好的題目
  const [sent, setSent]   = useDash({});       // patternIdx → 已送出
  const email = String(student.email || '').toLowerCase();
  const grade = (window.gradeFromEmail && window.gradeFromEmail(email)) || 'g4';

  useDashE(() => {
    const cats = window.CATEGORIES || [];
    const r = window.collectWrongQuestions
      ? window.collectWrongQuestions(student.items || {}, weeks, weekOrder, cats) : [];
    setRows(r);
  }, [student, weeks, weekOrder]);

  const stats = window.mkStats ? window.mkStats(rows) : { n: 0, byCat: {}, repeats: [] };
  const catName = (id) => ((window.CATEGORIES || []).find(c => c.id === id) || {}).titleZh || '其他';

  const diagnose = async () => {
    setErr(''); setBusy('diag');
    try {
      const got = await window.aiDiagnoseMistakes(rows, { grade });
      setPats(got);
      if (!got.length) setErr('看不出固定的毛病——可能是錯得太散，或錯題還不夠多（至少要 3 題）。');
    } catch (e) { setErr('診斷失敗，等一下再試一次。'); }
    setBusy('');
  };

  const makeSet = async (p, i) => {
    setErr(''); setBusy('fix' + i);
    try {
      const qs = await window.aiMakeFixSet(p, { grade, n: 5 });
      if (!qs.length) setErr('這一輪出的題目都沒通過檢查（答案不只一個、或正解一看就太長）。再按一次試試。');
      setMade(m => ({ ...m, [i]: qs }));
    } catch (e) { setErr('出題失敗，等一下再試一次。'); }
    setBusy('');
  };

  const send = async (p, i) => {
    setBusy('send' + i);
    try {
      const ok = await window.savePracticeSet(email, {
        zh: p.zh, why: p.why, catId: p.catId || '', cat: p.cat || '',
        questions: (made[i] || []).map((q, k) => ({ id: 'fx' + k, ...q })),
      });
      if (ok) setSent(x => ({ ...x, [i]: true }));
      else setErr('沒存成功。');
    } catch (e) {
      setErr('沒存成功——如果一直失敗，多半是 firestore.rules 還沒貼新版（practice 那一段）。');
    }
    setBusy('');
  };

  return ReactDOM.createPortal(
    <div className="modal-backdrop ws-top" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ws-panel" onClick={e => e.stopPropagation()}>
        <div className="ws-head">
          <div>
            <span className="ws-kicker">Weak Spots</span>
            <h3>🎯 {friendlyName(student)} 的弱點</h3>
          </div>
          <button className="modal-close" onClick={onClose}><window.Icon name="close" size={16}/></button>
        </div>

        {/* ① 程式先算的——不用等 AI，打開就有 */}
        <div className="ws-stats">
          <div className="ws-stat"><b>{stats.n}</b><span>累積錯題</span></div>
          {Object.entries(stats.byCat).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => (
            <div className="ws-stat" key={c}><b>{n}</b><span>{catName(c)}</span></div>
          ))}
        </div>
        {stats.repeats.length > 0 && (
          <div className="ws-rep">
            <em>一錯再錯</em>
            {stats.repeats.slice(0, 8).map((r, i) => (
              <span className="ws-rep-w" key={i}>{r.answer}<i>×{r.n}</i>
                {r.picked.length > 0 && <u>他寫成 {r.picked.slice(0, 2).join('、')}</u>}</span>
            ))}
          </div>
        )}

        {err && <div className="ws-err">{err}</div>}

        {pats === null ? (
          <button className="ws-go" disabled={stats.n < 3 || busy === 'diag'} onClick={diagnose}>
            {busy === 'diag' ? '讀他的錯題中…' : stats.n < 3 ? '錯題還太少（至少 3 題）' : '🔍 找出他的毛病'}
          </button>
        ) : (
          <div className="ws-pats">
            {pats.map((p, i) => (
              <div className="ws-pat" key={i}>
                <div className="ws-pat-h"><b>{p.zh}</b>{p.cat && <span>{p.cat}</span>}</div>
                {p.why && <p className="ws-pat-why">{p.why}</p>}
                <div className="ws-pat-ex">
                  {p.examples.map((e, k) => <span key={k}>{e}</span>)}
                  <i>← 這些是他真的錯過的</i>
                </div>
                {!made[i] ? (
                  <button className="ws-make" disabled={busy === 'fix' + i} onClick={() => makeSet(p, i)}>
                    {busy === 'fix' + i ? '出題中…' : '🎯 針對這個出 5 題'}
                  </button>
                ) : (
                  <>
                    <ol className="ws-qs">
                      {made[i].map((q, k) => (
                        <li key={k}>
                          <b>{q.q}</b>
                          <span className="ws-opts">
                            {q.options.map((o, oi) => (
                              <em key={oi} className={oi === q.answer ? 'ok' : ''}>{o}</em>
                            ))}
                          </span>
                        </li>
                      ))}
                    </ol>
                    {sent[i]
                      ? <div className="ws-sent">✅ 已經送到 {friendlyName(student)} 的「我的錯題」裡了</div>
                      : <button className="ws-send" disabled={busy === 'send' + i} onClick={() => send(p, i)}>
                          {busy === 'send' + i ? '送出中…' : `📤 送給 ${friendlyName(student)}（${made[i].length} 題）`}
                        </button>}
                    <button className="ws-again" onClick={() => makeSet(p, i)} disabled={busy === 'fix' + i}>↻ 再出一份</button>
                  </>
                )}
              </div>
            ))}
            {!pats.length && <div className="ws-none">這次看不出固定的毛病。</div>}
          </div>
        )}
        <p className="ws-note">
          AI 只負責「看出他錯在哪」與「想題材」；答案是程式驗的，而且另一個 AI 會重讀一次確認只有一個選項對。
        </p>
      </div>
    </div>, document.body);
}

/* v741（Alan：「照片放大看要做」）：在後台原畫面放大看學生交的作業——左右換張、旋轉（只影響這次觀看）、
   點照片放大兩倍可拖著看；分數／評語欄（children）放在照片下方，邊看邊打分。
   ⚠ 高度跟著 visualViewport 走：iPad 鍵盤跳出來時，下面的分數欄才不會被蓋住。 */
function PhotoViewer({ files, start, title, onClose, children }) {
  const [idx, setIdx] = useDash(start || 0);
  const [rot, setRot] = useDash({});       // 每一張各自記角度
  const [zoom, setZoom] = useDash(false);
  const [nat, setNat] = useDash(null);     // { url, w, h }
  const [box, setBox] = useDash({ w: 0, h: 0 });
  const [vv, setVv] = useDash(null);
  const stageRef = React.useRef(null);
  const i = Math.min(idx, files.length - 1);
  const url = files[i];
  const go = (d) => { setIdx((i + d + files.length) % files.length); setZoom(false); };

  useDashE(() => {
    const measure = () => { const el = stageRef.current; if (el) setBox({ w: el.clientWidth, h: el.clientHeight }); };
    const view = window.visualViewport;
    const onView = () => { if (view) setVv({ h: view.height, top: view.offsetTop }); measure(); };
    onView();
    const ro = window.ResizeObserver ? new ResizeObserver(measure) : null;
    if (ro && stageRef.current) ro.observe(stageRef.current);
    if (view) { view.addEventListener('resize', onView); view.addEventListener('scroll', onView); }
    window.addEventListener('resize', onView);
    return () => {
      if (ro) ro.disconnect();
      if (view) { view.removeEventListener('resize', onView); view.removeEventListener('scroll', onView); }
      window.removeEventListener('resize', onView);
    };
  }, []);
  useDashE(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const deg = rot[url] || 0;
  const side = deg % 180 !== 0;
  let wrap = null, pic = null;
  if (nat && nat.url === url && box.w && box.h) {
    const rw = side ? nat.h : nat.w, rh = side ? nat.w : nat.h;
    const fit = Math.min(box.w / rw, box.h / rh);
    const k = zoom ? Math.max(box.w / rw, fit * 2) : fit;
    wrap = { width: Math.floor(rw * k), height: Math.floor(rh * k) };
    pic = { width: Math.floor(nat.w * k), height: Math.floor(nat.h * k), transform: `translate(-50%, -50%) rotate(${deg}deg)` };
  }

  return ReactDOM.createPortal(
    <div className="pv" role="dialog" aria-modal="true" aria-label="看作業照片" style={vv ? { height: vv.h, top: vv.top } : undefined}>
      <div className="pv-bar">
        <span className="pv-title">{title}</span>
        <span className="pv-count">{i + 1} / {files.length}</span>
        <button type="button" onClick={() => setRot(r => ({ ...r, [url]: ((r[url] || 0) + 90) % 360 }))}>↻ 旋轉</button>
        <button type="button" onClick={() => setZoom(z => !z)} aria-pressed={zoom}>{zoom ? '🔍 縮小' : '🔍 放大'}</button>
        <a href={url} target="_blank" rel="noreferrer">原圖 ↗</a>
        <button type="button" className="pv-x" onClick={onClose} aria-label="關閉">✕</button>
      </div>
      <div className="pv-mid">
        {files.length > 1 && <button type="button" className="pv-nav prev" onClick={() => go(-1)} aria-label="上一張">‹</button>}
        <div className="pv-stage" ref={stageRef}>
          <div className="pv-wrap" style={wrap || { width: 0, height: 0 }} onClick={() => setZoom(z => !z)}>
            <img key={url} src={url} alt={`作業照片 ${i + 1}`} style={pic || { visibility: 'hidden' }}
              onLoad={(e) => setNat({ url, w: e.target.naturalWidth || 1, h: e.target.naturalHeight || 1 })}/>
          </div>
          {!wrap && <span className="pv-loading">照片載入中…</span>}
        </div>
        {files.length > 1 && <button type="button" className="pv-nav next" onClick={() => go(1)} aria-label="下一張">›</button>}
      </div>
      {children && <div className="pv-foot">{children}</div>}
    </div>,
    document.body
  );
}

/* ══ v792 📅 今日概況（Alan 2026-12-12：「我不用每天排」——但要看得到誰今天還沒做、全班哪裡弱）══
   每位學生用「他自己年級、今天所在的那一週」算：本週作業做了幾個、今天做了幾個。
   觀念弱點來自作答紀錄 progress/{uid}/attempts（v789 起才開始記，越久越準）。 */
/* v858 期末總複習：每張卡過幾關、每一關最高幾分（考完那天過後自動不見） */
function TbExam({ students, gradeOf }) {
  const ES = window.ExamSprint; if (!ES || !ES.OPEN || !ES.summary) return null;
  const rows = students.map(s => ({ s, g: gradeOf(s) })).filter(r => r.g && ES.isOn(r.g)).map(r => ({ ...r, cards: ES.summary(r.s.items, r.g, window.ExamGrammar) }))
    .sort((a, b) => (a.g < b.g ? -1 : a.g > b.g ? 1 : 0) || a.cards.reduce((n, c) => n + c.did, 0) - b.cards.reduce((n, c) => n + c.did, 0));
  if (!rows.length) return null;
  const cols = Array.from(new Set(rows.flatMap(r => r.cards.map(c => c.name))));
  return (<div className="tb-ex"><div className="tb-h">期末總複習做到哪裡（80 分過關）</div>
    <table className="tb-tbl"><thead><tr><th>學生</th>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.s.uid}><td>{friendlyName(r.s)}<em> {r.g.toUpperCase()}</em></td>{cols.map(n => { const c = r.cards.find(x => x.name === n), tr = c ? c.parts.filter(x => x.tried) : [];
        return <td key={n}>{!c ? '—' : <><b className={c.did === c.total ? 'ok' : ''}>{c.did === c.total ? '✓ 全部過關' : tr.length ? `過 ${c.did} / ${c.total} 關` : '還沒做'}</b>{tr.length > 0 && <em>{tr.map(x => `${x.n} ${x.pct == null ? '做過' : x.pct + ' 分'}`).join('、')}</em>}</>}</td>; })}</tr>)}</tbody></table></div>);
}
function TodayBoard({ students, gradeData, gradeOf }) {
  const TP = window.TodayPlanCore;
  const [att, setAtt] = useDash({});          // uid → 最近 14 天的作答紀錄
  const [loading, setLoading] = useDash(true);
  const uids = students.map(s => s.uid).filter(Boolean).join(',');
  useDashE(() => {
    let dead = false; setLoading(true);
    const since = Date.now() - 14 * 86400000;
    const db = window.firebase.firestore();
    Promise.all(students.filter(s => s.uid).map(s =>
      db.collection('progress').doc(s.uid).collection('attempts').where('at', '>=', since).orderBy('at', 'desc').limit(200).get()
        .then(q => [s.uid, q.docs.map(d => d.data())]).catch(() => [s.uid, []])))
      .then(rows => { if (!dead) { setAtt(Object.fromEntries(rows)); setLoading(false); } });
    return () => { dead = true; };
  }, [uids]);
  if (!TP) return null;
  const today = TP.dayKey(Date.now());
  const rows = students.map(s => {
    const g = gradeOf(s); const gd = g && gradeData[g];
    const wid = gd && gd.order.length ? dashCurrentWeekId(gd.weeks, gd.order) : null;
    const w = wid && gd.weeks[wid];
    const its = s.items || {};
    const pr = (id) => its[`${wid}_${id}`] || null;
    const hwIds = w ? Object.keys(w.homework || {}).filter(id => Object.values(w.items || {}).some(l => (l || []).some(it => it && it.id === id && window.getQuizItems([it]).length))) : [];
    const done = hwIds.filter(id => { const p = pr(id); return p && p.done; }).length;
    const doneToday = Object.values(its).filter(p => p && p.done && TP.dayKey(+p.done) === today).length;
    const a = att[s.uid] || [];
    const triedToday = a.some(x => TP.dayKey(x.at) === today);
    const weak = TP.weakSkills(a)[0] || null;
    return { s, g, done, total: hwIds.length, doneToday, today: doneToday > 0 || triedToday, weak, last: s.updatedAt || 0 };
  }).sort((x, y) => (x.today ? 1 : 0) - (y.today ? 1 : 0) || (x.total ? x.done / x.total : 1) - (y.total ? y.done / y.total : 1));
  const allAtt = Object.values(att).flat();
  const classWeak = TP.skillStats(allAtt).filter(x => x.pct < 85).slice(0, 6).map(x => ({
    ...x, who: students.filter(s => (att[s.uid] || []).some(a => a.skill === x.skill)).length }));
  const nToday = rows.filter(r => r.today).length;
  const nm = (id) => (window.skillName && window.skillName(id)) || id;
  return (
    <div className="tb">
      <div className="tb-top">
        <div className="tb-big"><div><b>{nToday}</b> / {rows.length}</div><span>今天有練習的學生</span></div>
        <div className="tb-weak">
          <div className="tb-h">全班最近 14 天最弱的觀念</div>
          {loading ? <div className="tb-muted">讀取作答紀錄中…</div>
            : classWeak.length ? classWeak.map(x => (
              <div key={x.skill} className="tb-wk"><span>{nm(x.skill)}</span><em>平均 {x.pct} 分 · {x.who} 人 · {x.n} 次</em></div>))
            : <div className="tb-muted">作答紀錄還不夠（12/11 起才開始記；單元有標觀念才算得出來）。</div>}
        </div>
      </div>
      <TbExam students={students} gradeOf={gradeOf}/>
      <table className="tb-tbl">
        <thead><tr><th>學生</th><th>今天</th><th>本週作業</th><th>最近要加強</th><th>最後上線</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.s.uid} className={r.today ? '' : 'tb-no'}>
              <td>{friendlyName(r.s)}{r.g && <em> {r.g.toUpperCase()}</em>}</td>
              <td>{r.today ? `✓ 做了 ${r.doneToday} 個` : '還沒'}</td>
              <td>{r.total ? `${r.done} / ${r.total}` : '—'}</td>
              <td>{r.weak ? `${nm(r.weak.skill)}（${r.weak.pct} 分）` : '—'}</td>
              <td>{r.last ? new Date(r.last).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* v793：🚀 挑戰題被學生按「這題怪怪的」——AI 出的題目，老師看一眼對不對 */}
      {(() => {
        const flags = students.flatMap(st => (att[st.uid] || []).filter(x => x.type === 'challenge-flag').map(x => ({ st, x }))).sort((a, b) => b.x.at - a.x.at).slice(0, 20);
        if (!flags.length) return null;
        return (
          <div className="tb-flags">
            <div className="tb-h">🤔 學生覺得怪怪的挑戰題（最近 14 天）</div>
            {flags.map(({ st, x }, k) => { const w = (x.wrong || [])[0] || {}; return (
              <div key={k} className="tb-flag">
                <div><b>{friendlyName(st)}</b><em>{new Date(x.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</em></div>
                <div>{w.q || x.title}</div>
                <div className="tb-muted">選項：{w.options || '—'}｜AI 的答案：<b>{w.answer || '—'}</b>{w.picked ? `｜學生選：${w.picked}` : ''}</div>
              </div>); })}
          </div>);
      })()}
    </div>
  );
}

function StudentDetail({ student, allItems, weeks, weekOrder, selWeekId, onBack }) {
  const [reportOpen, setReportOpen] = useDash(false);
  const [wrongOpen, setWrongOpen] = useDash(null); // v251: 展開中的錯題單元 id
  const [filesOpen, setFilesOpen] = useDash(null); // v263: 展開中的作業照片單元 id
  const [gradeDraft, setGradeDraft] = useDash({}); // v263: 打分數的輸入框草稿 { itemId: '85' }
  const [commentDraft, setCommentDraft] = useDash({}); // v266: 評語草稿
  const [viewer, setViewer] = useDash(null);           // v741: 放大看中的照片 { key, start }
  const [savedMsg, setSavedMsg] = useDash('');         // v741: 放大畫面裡按完「給分」的回饋
  const [growthOpen, setGrowthOpen] = useDash(false);  // v307 (F7): 成長曲線 modal
  const [weakOpen, setWeakOpen] = useDash(false);      // v511: 弱點分析 → 針對性練習

  const its = student.items || {};
  const progFor = (it) => {
    const pk = window.progKeysFor(its, it)[0];   // v596
    return pk ? its[pk] : null;
  };
  const done = allItems.filter(it => progFor(it)?.done).length;

  // v307 (F7): 把老師端 items（score 已是百分比）轉成 computeGrowthData 吃的格式（total 設 100 → score/100*100 保留原百分比）
  const qmForGrowth = {};
  Object.entries(its).forEach(([k, p]) => {
    if (!p || !p.done) return;
    qmForGrowth[k] = { done: p.done, score: p.score, total: p.score != null ? 100 : (p.total || 1) };
  });
  // v307 (F9): 本週有幾件待批改（已交照片、還沒給分）
  const needsGradingCount = allItems.filter(it => { const p = progFor(it); return !!(p && p.files && p.files.length && p.score == null); }).length;

  // Group items by week (v307 F8: key by weekId; current week pinned first + highlighted)
  const byWeek = {};
  allItems.forEach(it => {
    const wid = it.weekId || it.weekLabel;
    if (!byWeek[wid]) byWeek[wid] = { label: (weeks[wid] && weeks[wid].label) || it.weekLabel || wid, items: [] };
    byWeek[wid].items.push(it);
  });
  const allWids = Object.keys(byWeek); // dOrder 順序＝舊→新
  const orderedWids = (selWeekId && byWeek[selWeekId])
    ? [selWeekId, ...allWids.filter(w => w !== selWeekId).reverse()]
    : [...allWids].reverse();
  // v307 (F8): 本週摘要
  const curItems = (byWeek[selWeekId] && byWeek[selWeekId].items) || [];
  const curDone = curItems.filter(it => progFor(it)?.done).length;
  const curScored = curItems.map(it => { const p = progFor(it); return (p && p.score != null) ? Math.min(100, p.score) : null; }).filter(s => s != null);
  const curAvg = curScored.length ? Math.round(curScored.reduce((a, b) => a + b, 0) / curScored.length) : null;

  return (
    <>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:4}}>
        <button className="dash-back" onClick={onBack} style={{marginBottom:0}}>
          <window.Icon name="arrow-left" size={14}/> Back
        </button>
        <div style={{display:'flex',gap:8}}>
          {window.aiDiagnoseMistakes && (
            <button className="report-gen-btn ws-btn" onClick={() => setWeakOpen(true)}
              title="讀他累積的錯題，找出固定的毛病，針對那個毛病出題給他">
              🎯 弱點分析
            </button>
          )}
          {window.GrowthReport && (
            <button className="report-gen-btn" onClick={() => setGrowthOpen(true)} title="看這位學生的每週分數趨勢">
              📈 成長曲線
            </button>
          )}
          <button className="report-gen-btn" onClick={() => setReportOpen(true)} title="產生學習週報">
            📋 產生週報
          </button>
        </div>
      </div>

      <div className="sdetail-header">
        <div>
          <h3 className="sdetail-name">{friendlyName(student)}</h3>
          <p className="sdetail-email">{student.email}</p>
        </div>
        <div className="sdetail-stat">
          <span className="sdetail-count">{done}<span style={{fontSize:'14px',fontFamily:'var(--mono)',color:'var(--ink-3)'}}> / {allItems.length}</span></span>
          <span className="sdetail-count-label">items done</span>
        </div>
      </div>

      {/* v307 (F8): 本週摘要——最想看的「這孩子這週怎樣」一開就看到 */}
      {byWeek[selWeekId] && (
        <div className="sdetail-thisweek">
          <span className="sdetail-tw-label">本週 {byWeek[selWeekId].label}</span>
          <span className="sdetail-tw-stat">完成 {curDone}/{curItems.length}{curAvg != null ? ` · 平均 ${curAvg} 分` : ''}</span>
          {needsGradingCount > 0 && <span className="sdetail-tw-grade">⏳ {needsGradingCount} 件待批改</span>}
        </div>
      )}

      {reportOpen && (
        <WeeklyReportModal
          student={student}
          weeks={weeks}
          weekOrder={weekOrder}
          initialWeekId={selWeekId}
          onClose={() => setReportOpen(false)}
        />
      )}

      {weakOpen && (
        <WeakSpotModal student={student} weeks={weeks} weekOrder={weekOrder} onClose={() => setWeakOpen(false)}/>
      )}

      {growthOpen && window.GrowthReport && (
        <window.GrowthReport
          weeks={weeks}
          weekOrder={weekOrder}
          qmProg={qmForGrowth}
          categories={window.CATEGORIES}
          studentName={friendlyName(student)}
          onClose={() => setGrowthOpen(false)}
        />
      )}

      {orderedWids.map(wid => {
        const wk = byWeek[wid];
        const items = wk.items;
        const isCurWeek = wid === selWeekId;
        return (
        <div key={wid} className={`sdetail-week${isCurWeek ? ' sdetail-week-cur' : ''}`}>
          <p className="sdetail-wlabel">{wk.label}{isCurWeek && <span className="sdetail-wcur-tag">本週</span>}</p>
          <div className="sdetail-items">
            {items.map(it => {
              // Fuzzy match: try progressId, bare id, or any key ending in _itemId
              // v257: 把「所有」對得上的 key 都找出來——刪除單筆成績時要整組刪乾淨
              const progKeys = [...new Set([
                its[it.progressId] ? it.progressId : null,
                its[it.id] ? it.id : null,
                ...(it.shared ? [] : Object.keys(its).filter(k => k.endsWith('_' + it.id))),   // v596：重複 id 不連別週一起刪
              ].filter(Boolean))];
              const prog = progKeys.length ? its[progKeys[0]] : null;
              const isDone = !!prog?.done;
              const score  = prog?.score != null ? Math.min(100, prog.score) : null;
              const wrongs = prog?.wrongQuestions || [];
              const wOpen  = wrongOpen === it.id;
              // v263: 上傳作業——照片與批改
              const files  = prog?.files || [];
              const draws  = (prog?.draws || []).filter(d => d && d.u);   // v816 🖍️ 畫出你看到的：不打分，只給老師看
              const fOpen  = filesOpen === it.id;
              const needsGrading = files.length > 0 && prog?.score == null;
              // v257: 遲交——截止日 23:59 之後才完成
              const dueEnd = it.dueDate ? new Date(it.dueDate + 'T23:59:59').getTime() : null;
              const isLate = !!(isDone && dueEnd && typeof prog.done === 'number' && prog.done > dueEnd);
              const doneDay = isDone && typeof prog.done === 'number'
                ? new Date(prog.done).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })
                : null;
              const viewKey = wid + '|' + it.id;
              const gradeRow = files.length > 0 ? (
                      <div className="sdetail-grade-row">
                        <input
                          type="number" min="0" max="100" inputMode="numeric"
                          className="sdetail-grade-input"
                          placeholder="分數 0–100"
                          value={gradeDraft[it.id] !== undefined ? gradeDraft[it.id] : (prog.score != null ? prog.score : '')}
                          onChange={e => setGradeDraft(d => ({ ...d, [it.id]: e.target.value }))}
                        />
                        {/* v266: 選填評語——學生上傳頁看得到 */}
                        <input
                          type="text"
                          className="sdetail-comment-input"
                          placeholder="評語（選填）：例：字再工整一點"
                          maxLength={120}
                          value={commentDraft[it.id] !== undefined ? commentDraft[it.id] : (prog.comment || '')}
                          onChange={e => setCommentDraft(d => ({ ...d, [it.id]: e.target.value }))}
                        />
                        <button
                          className="sdetail-grade-btn"
                          type="button"
                          onClick={() => {
                            setSavedMsg('');
                            const raw = gradeDraft[it.id] !== undefined ? gradeDraft[it.id] : prog.score;
                            const n = Math.round(Number(raw));
                            if (raw === '' || raw == null || Number.isNaN(n) || n < 0 || n > 100) { alert('請輸入 0–100 的分數'); return; }
                            const comment = String(commentDraft[it.id] !== undefined ? commentDraft[it.id] : (prog.comment || '')).trim();
                            window.saveProgressItem(student.uid, '', '', progKeys[0], { ...prog, score: n, comment, graded: true, gradedAt: Date.now() });
                            setSavedMsg(`✓ 已給 ${n} 分`);
                          }}
                        >✓ 給分</button>
                        {prog.graded && prog.score != null && <span className="sdetail-graded-note">已批改 · 學生會看到 {prog.score} 分{prog.comment ? '＋評語' : ''}</span>}
                        {prog.submittedAt && (
                          <span className="sdetail-submitted-at">
                            交於 {new Date(prog.submittedAt).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })}
                          </span>
                        )}
                      </div>
              ) : null;
              return (
                <React.Fragment key={it.id}>
                  <div className={`sdetail-item${isDone ? ' done' : ''}`}>
                    <span className={`sdetail-check${isDone ? ' done' : ''}`}>
                      {isDone ? '✓' : '○'}
                    </span>
                    {/* v257: chip／錯題鈕都收在名稱欄裡——row 是固定欄位的 grid，多一格就會爆行 */}
                    <span className="sdetail-iname">
                      {it.title}
                      {isLate && (
                        <span className="sdetail-late" title={`截止 ${it.dueDate}，${doneDay} 才完成`}>
                          ⏰ 補交 · {doneDay}
                        </span>
                      )}
                      {wrongs.length > 0 && (
                        <button
                          className={`sdetail-wrongbtn${wOpen ? ' on' : ''}`}
                          onClick={() => setWrongOpen(wOpen ? null : it.id)}
                          title="看這個單元錯了哪些題"
                        >✗ 錯 {wrongs.length} 題 {wOpen ? '⌃' : '⌄'}</button>
                      )}
                      {files.length > 0 && (
                        <button
                          className={`sdetail-filesbtn${fOpen ? ' on' : ''}${needsGrading ? ' grading' : ''}`}
                          onClick={() => setFilesOpen(fOpen ? null : it.id)}
                          title="看學生交的作業照片、打分數"
                        >📎 {files.length} 張{needsGrading ? ' · ⏳ 待批改' : ''} {fOpen ? '⌃' : '⌄'}</button>
                      )}
                      {draws.length > 0 && (
                        <button className={`sdetail-filesbtn${fOpen ? ' on' : ''}`} onClick={() => setFilesOpen(fOpen ? null : it.id)}>🖍️ 看畫 {draws.length} 張 {fOpen ? '⌃' : '⌄'}</button>
                      )}
                    </span>
                    <span className="sdetail-cat">{it.cat}</span>
                    <span className="sdetail-score">
                      {score != null ? score + '%' : ''}
                    </span>
                    {prog ? (
                      <button
                        className="sdetail-del"
                        title="刪除這筆成績（清除誤登入／共用電腦造成的錯誤紀錄）"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!window.confirm(`確定刪除 ${friendlyName(student)} 的「${it.title}」這筆成績？\n\n刪除後無法復原（用來清掉共用電腦誤登入造成的錯誤紀錄）。`)) return;
                          progKeys.forEach(k => window.saveProgressItem(student.uid, '', '', k, null));
                        }}
                      >✕</button>
                    ) : <span/>}
                  </div>
                  {wOpen && (
                    <div className="sdetail-wrongs">
                      {wrongs.map((w, wi) => (
                        <div className="sdetail-wrong-row" key={wi}>
                          <span className="sdetail-wrong-q">{w.q}</span>
                          <span className="sdetail-wrong-a">正解：{w.answer}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {fOpen && draws.length > 0 && (
                    <div className="sdetail-files">
                      <div className="viz-wall">
                        {draws.map((d, di) => (
                          <figure key={di} className="viz-pic">
                            <a href={d.u} target="_blank" rel="noreferrer" title="點開看大圖" onClick={(e) => { e.preventDefault(); setSavedMsg(''); setViewer({ key: viewKey, start: di }); }}>
                              <img src={d.u} alt={`第 ${di + 1} 張畫`} loading="lazy"/></a>
                            <figcaption>{d.t}<small>原文：{d.q}</small></figcaption>
                          </figure>
                        ))}
                      </div>
                    </div>
                  )}
                  {((fOpen && files.length > 0) || needsGrading) && (
                    /* v263: 作業照片＋打分數；v307(F9): 待批改的自動展開，不用逐一點開找 */
                    <div className={`sdetail-files${needsGrading && !fOpen ? ' sdetail-files-auto' : ''}`}>
                      <div className="sdetail-files-grid">
                        {files.map((url, fi) => (
                          <a key={fi} href={url} target="_blank" rel="noreferrer" title="點開看大圖"
                            onClick={(e) => { e.preventDefault(); setSavedMsg(''); setViewer({ key: viewKey, start: fi }); }}>
                            <img src={url} alt={`作業照片 ${fi + 1}`} loading="lazy"/>
                          </a>
                        ))}
                      </div>
                      {gradeRow}
                    </div>
                  )}
                  {/* 放在展開區塊外面：給完分那一區會自動收合，放大畫面不能跟著關掉 */}
                      {viewer && viewer.key === viewKey && files.length > 0 && (
                        <PhotoViewer files={files} start={viewer.start} title={`${friendlyName(student)} · ${it.title}`} onClose={() => setViewer(null)}>
                          {gradeRow}
                          {savedMsg && <div className="pv-saved" role="status">{savedMsg}</div>}
                        </PhotoViewer>
                      )}
                  {viewer && viewer.key === viewKey && !files.length && draws.length > 0 && (
                    <PhotoViewer files={draws.map(d => d.u)} start={viewer.start} title={`${friendlyName(student)} · ${it.title}`} onClose={() => setViewer(null)}/>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
        );
      })}
    </>
  );
}


/* ══════════════════════════════════════════════════════════════════════════
   📅 v775 今日練習預覽（版本 B，只有老師看得到）
   把「今天的練習」會怎麼組出來攤開給老師看：選了哪些知識點、為什麼選、難度、題目與答案。
   ⚠ 預覽的紀錄只存在這台電腦（localStorage 'alans-daily-v1:u:preview-年級'），
     不寫雲端、學生看不到、不影響任何學生的進度與星星。
   用法：「模擬今天作答」＝約 70% 答對，再按「下一天」看明天會複習什麼。 */
const DPV_REASON = { assignment: '老師作業', mistake: '最近答錯', due: '到期複習', week: '本週內容', confirm: '確認還記得', challenge: '挑戰' };
function DailyPreviewModal({ weeks, weekOrder, weekId, grade, onClose }) {
  const DC = window.DailyCore, DP = window.DailyPool, DS = window.DailyStore;
  const uid = 'preview-' + (grade || 'g');
  const [daily, setDaily] = useDash(() => DS.loadLocal(uid));
  const [offset, setOffset] = useDash(0);
  const [round, setRound] = useDash(1);
  const today = DC.dayKey(Date.now() + offset * DC.DAY_MS);
  const save = (d) => { setDaily(d); DS.saveLocal(uid, d); };

  const info = useDashM(() => {
    const pool = DP.buildQuestionPool({ weeks, weekOrder, currentWeekId: weekId });
    const groups = DP.flashcardGroups({ weeks, weekOrder, currentWeekId: weekId });
    return { pool, groups,
      currentWeek: DP.currentWeekSkills({ weeks, weekId }),
      assignments: DP.homeworkAssignments({ weeks, weekOrder, currentWeekId: weekId, qmProg: {} }) };
  }, [weeks, weekOrder, weekId]);

  const built = useDashM(() => {
    const flash = DC.selectFlashcardsToLearn({ flashcards: info.groups, skillProgress: daily.skills, flashcardProgress: daily.fc, limit: 5 });
    return DS.ensureSession(daily, { seedKey: 'preview', skillProgress: daily.skills, mistakes: [], questionPool: info.pool,
      currentWeek: info.currentWeek, assignments: info.assignments, today, count: 9, flashcardsToLearn: flash }, round);
  }, [daily, info, today, round]);
  useDashE(() => { if (built.created) save(built.daily); }, [built.created, today, round]);

  const s = built.session;
  const pq = {}; info.pool.forEach(q => { pq[q.questionId] = q; });
  const prog = DS.normalizeDaily(built.daily).skills;
  const answered = Object.keys(s.results || {}).length;

  const simulate = () => {
    let d = built.daily;
    (s.items || []).forEach((it, i) => {
      if (s.results && s.results[it.questionId]) return;
      const bad = DC.rng('sim|' + today + '|' + it.questionId)() < 0.3;
      d = DS.answerQuestion(d, { date: today, round, questionId: it.questionId, result: bad ? 'wrong' : 'correct', at: Date.now() + offset * DC.DAY_MS + i * 1000 }).daily;
    });
    d = DS.completeToday(d, today, round, Date.now() + offset * DC.DAY_MS).daily;
    save(d);
  };
  const tdy = (ts) => ts ? DC.dayKey(ts) : '—';
  const skillRows = Object.keys(prog).map(id => DC.normalizeSkill(prog[id], id)).sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  const byDomain = {}; info.pool.forEach(q => { byDomain[q.domain] = (byDomain[q.domain] || 0) + 1; });

  return ReactDOM.createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide dpv" onClick={e => e.stopPropagation()}>
        <div className="modal-head"><h3>📅 今日練習預覽 <em>（測試中・學生看不到）</em></h3>
          <button className="modal-close" onClick={onClose}><Icon name="close" size={14}/></button></div>
        <div className="modal-body">
          <p className="dpv-note">這裡只是預覽「系統會怎麼組今天的練習」。紀錄只存在這台電腦，不會寫到雲端，也不會影響任何學生。</p>
          <div className="dpv-stats">
            <span>題目池 <b>{info.pool.length}</b> 題（單字 {byDomain.vocab || 0}・文法 {byDomain.grammar || 0}・其他 {byDomain.other || 0}）</span>
            <span>本週知識點 <b>{info.currentWeek.length}</b></span>
            <span>老師作業涵蓋 <b>{info.assignments.filter(a => !a.completed).length}</b> 個知識點</span>
          </div>
          <div className="dpv-ctl">
            <button className="btn ghost" onClick={() => { setOffset(o => o - 1); setRound(1); }} disabled={offset <= 0}>← 前一天</button>
            <b>{today}{offset ? `（第 ${offset + 1} 天）` : '（今天）'}</b>
            <button className="btn ghost" onClick={() => { setOffset(o => o + 1); setRound(1); }}>下一天 →</button>
            <span className="dpv-sp"/>
            <button className="btn primary" onClick={simulate} disabled={!s.questionIds.length || (s.completed && round === 1 && false)}>模擬作答（約 70% 答對）</button>
            <button className="btn ghost" onClick={() => setRound(r => r + 1)}>再練一輪</button>
            <button className="btn ghost" onClick={() => { if (confirm('清掉預覽用的紀錄，回到「全新學生」？')) { save(DS.emptyDaily()); setOffset(0); setRound(1); } }}>清除預覽紀錄</button>
          </div>

          {!s.questionIds.length && !(s.flashcards || []).length
            ? <div className="dpv-empty">題目池是空的——這個年級還沒有單字卡、填空或選擇題單元，學生會看到原本的練習清單。</div>
            : (
              <div className="dpv-card">
                <div className="dpv-title">今天的練習</div>
                <div className="dpv-sub">約 {s.estimatedMinutes} 分鐘・共 {s.questionIds.length} 題{round > 1 ? `（第 ${round} 輪）` : ''}{s.completed ? '　✅ 已完成' : answered ? `　已答 ${answered}` : ''}</div>
                <ol className="dpv-secs">
                  {(s.sections || []).map((x, i) => (
                    <li key={i}>{x.kind === 'flashcard' ? `${x.title}：看 ${x.count} 個新單字` : `${x.title}：${x.count} 題`}</li>
                  ))}
                </ol>
                {(s.flashcards || []).map((f, i) => (
                  <div className="dpv-fc" key={i}>🃏 單字卡「{f.title || f.flashcardId}」先看：{(f.terms || []).map(t => t.term).join('、')}</div>
                ))}
              </div>
            )}

          {(s.items || []).length > 0 && (
            <table className="dpv-tbl">
              <thead><tr><th>#</th><th>小段</th><th>知識點</th><th>難度</th><th>為什麼選</th><th>題目</th><th>答案</th><th></th></tr></thead>
              <tbody>
                {s.items.map((it, i) => {
                  const q = pq[it.questionId] || {}; const r = s.results && s.results[it.questionId];
                  return (
                    <tr key={it.questionId} className={r ? (r.result === 'correct' ? 'ok' : 'bad') : ''}>
                      <td>{i + 1}</td><td>{(s.sections.find(x => x.key === it.section) || {}).title || it.section}</td>
                      <td><code>{it.skillId}</code></td>
                      <td>L{it.difficultyLevel}{it.targetLevel && it.targetLevel !== it.difficultyLevel ? <i>（目標 L{it.targetLevel}）</i> : null}</td>
                      <td>{DPV_REASON[it.reason] || it.reason}</td>
                      <td className="dpv-q">{String(q.q || '（題目已被改掉）').slice(0, 80)}</td>
                      <td>{q.answer || ''}</td>
                      <td>{r ? (r.result === 'correct' ? '✓' : '✗') : ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {skillRows.length > 0 && (
            <>
              <h4 className="dpv-h">預覽學生的知識點紀錄（{skillRows.length}）</h4>
              <table className="dpv-tbl">
                <thead><tr><th>知識點</th><th>熟練度</th><th>目前等級</th><th>連對</th><th>對／錯</th><th>下次複習</th><th></th></tr></thead>
                <tbody>
                  {skillRows.map(k => (
                    <tr key={k.skillId}><td><code>{k.skillId}</code></td><td>{k.mastery}</td><td>L{k.currentLevel}</td><td>{k.correctStreak}</td>
                      <td>{k.totalCorrect}／{k.totalWrong}</td><td>{tdy(k.nextReviewAt)}</td><td>{k.needsSupport ? '需要加強' : ''}</td></tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </div>, document.body);
}

Object.assign(window, { TeacherDashboard, ExamMarking, LessonLog, HwRemind, dashCurrentWeekId, DailyPreviewModal, TodayBoard });   // 後兩個匯出給對照頁單獨跑
