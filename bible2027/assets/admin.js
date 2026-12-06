/* ============================================================
   성경 1년 1독 · 관리자 화면
   - 입장: 관리자 암호(처음 1004, 화면에 인쇄하지 않음) · 5회 실패 시 1분 대기
   - 명부: 엑셀(.xlsx)·CSV 업로드 → 교인 명부 저장, 직분 자유 입력
   - 진도: 교인 앱의 읽기 기록 + 관리자가 대신 체크한 기록을 모아 순위·그래프
   - 저장 위치: Firestore bible2027/gvch (방 문서) — 기존 앱이 쓰는 경로
     · roster      교인 명부 배열
     · admin       관리자 설정(본인 확인·비밀번호 방식·암호 해시)
     · adminChecks 관리자가 대신 체크한 기록
   개인정보는 이 화면 밖으로 내보내지 않습니다(내려받기 기능 없음).
   ============================================================ */
(function () {
  'use strict';

  var ROOM = (function () {
    try {
      var q = new URLSearchParams(location.search).get('room');
      if (q && /^[a-z0-9_-]{2,32}$/i.test(q)) return q.toLowerCase();
    } catch (e) {}
    return 'gvch';
  })();
  var TOTAL_CH = 1189;
  var TOTAL_DAYS = 365;
  var START = '2027-01-01';
  var DEFAULT_PW = String(window.ADMIN_DEFAULT_PW || '1004');
  var SESSION_KEY = 'bible2027.admin.session';
  var ROLE_SUGGEST = ['유치부', '유년부', '소년부', '중등부', '고등부', '대학부', '청년부', '집사', '권사', '장로', '전도사', '강도사', '목사'];
  var IGNORE_COLS = ['구역', '셀', '소속', '교구', '목장', '주소', '등록일', '세례일', '사진파일명', '번호'];

  var A = {
    plan: [], roster: [], admin: {}, adminChecks: [], members: {}, me: null, meds: [], medsLoaded: false,
    quizBank: [], quizUpload: null,
    uid: '', route: 'board', q: '', role: '', missOnly: false,
    upload: null, editing: null, manualQ: '', pwQ: '', addOpen: false,
    tries: 0, lockUntil: 0, ready: false, conn: 'connecting', connText: '연결 중',
    db: null, busy: false, dirty: false,
    selected: {}, reset: null, fsPreview: '', roomDoc: null, pendingRemove: null
  };

  /* ---------------------------------------------------------------- utils */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { n = +n; return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function todayISO() { return iso(new Date()); }
  function dateOfDay(n) {
    var d = parseISO(START); d.setDate(d.getDate() + (n - 1)); return iso(d);
  }
  function dayOfDate(s) { return Math.round((parseISO(s) - parseISO(START)) / 86400000) + 1; }
  function realDay() { var n = dayOfDate(todayISO()); return Math.max(1, Math.min(TOTAL_DAYS, n)); }
  function planOf(n) { return A.plan[Math.max(1, Math.min(TOTAL_DAYS, n)) - 1] || { chapters: 0 }; }
  function normName(s) { return String(s == null ? '' : s).replace(/\s+/g, '').trim(); }
  function fmtTime(t) {
    var d = new Date(t); if (isNaN(d)) return '';
    return pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtMD(s) {
    if (!s) return '—';
    var p = String(s).split('-'); if (p.length < 3) return '—';
    return (+p[1]) + '.' + pad(+p[2]);
  }
  function nowISO() { return new Date().toISOString(); }
  function uid(prefix) { return (prefix || 'r') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function toast(msg, gold) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.className = 'toast' + (gold ? ' gold' : ''); t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function sha256(s) {
    try {
      if (!window.crypto || !window.crypto.subtle || !window.TextEncoder) return Promise.resolve('');
      var buf = new TextEncoder().encode('bible2027:' + String(s));
      return window.crypto.subtle.digest('SHA-256', buf).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      }).catch(function () { return ''; });
    } catch (e) { return Promise.resolve(''); }
  }

  var ICON = {
    users: '<circle cx="9" cy="8.4" r="3.2"/><path d="M3.2 19.4c.5-3 2.9-5 5.8-5s5.3 2 5.8 5"/><path d="M16.4 6.1a3 3 0 0 1 0 5.8"/><path d="M17.6 14.6c2.1.5 3.6 2.3 3.9 4.8"/>',
    upload: '<path d="M12 15.6V4.2M7.6 8.6L12 4.2l4.4 4.4"/><path d="M4.2 14.4v4.2a1.8 1.8 0 0 0 1.8 1.8h12a1.8 1.8 0 0 0 1.8-1.8v-4.2"/>',
    chart: '<path d="M4 20h16"/><path d="M6.4 20v-6.2M11 20V6.6M15.6 20v-8.8M20.2 20V9.8"/>',
    gear: '<circle cx="12" cy="12" r="3.1"/><path d="M19.4 14.4a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2a1.9 1.9 0 1 1-3.8 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a1.9 1.9 0 1 1 0-3.8h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a1.9 1.9 0 1 1 3.8 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1h.2a1.9 1.9 0 1 1 0 3.8h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
    help: '<circle cx="12" cy="12" r="8.6"/><path d="M9.8 9.4a2.3 2.3 0 1 1 3.1 2.2c-.6.3-.9.8-.9 1.4v.3M12 16.6v.2"/>',
    app: '<rect x="6.5" y="2.6" width="11" height="18.8" rx="2.6"/><path d="M10.6 5.4h2.8"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M4.5 12.6l4.7 4.7L19.6 7"/>',
    file: '<path d="M6 3.4h7.4L19 9v11.6H6z" stroke-linejoin="round"/><path d="M13.2 3.4V9H19"/><path d="M8.8 13.4h6M8.8 16.6h4" stroke-linecap="round"/>',
    warn: '<path d="M12 4.6l8 14H4z" stroke-linejoin="round"/><path d="M12 10v4M12 16.4v.2" stroke-linecap="round"/>',
    info: '<circle cx="12" cy="12" r="8.4"/><path d="M12 8.4v.2M12 11v4.6" stroke-linecap="round"/>',
    refresh: '<path d="M20.4 12a8.4 8.4 0 1 1-2.5-6"/><path d="M20.6 4.2v5h-5" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  function ico(name, w) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' +
      (w ? ' width="' + w + '" height="' + w + '"' : '') + '>' + ICON[name] + '</svg>';
  }
  function mark() {
    return '<svg class="mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">' +
      '<circle cx="20" cy="20" r="18.3" stroke="url(#mg)" stroke-width="1.1" opacity=".9"/>' +
      '<path d="M19.4 15.6c-2.2-1.3-4.8-1.8-7.7-1.8-.5 0-.9.4-.9.9v9.3c0 .5.4.9.9.9 2.9 0 5.5.5 7.7 1.8" fill="url(#mb)" stroke="#93712F" stroke-width=".75" stroke-linejoin="round"/>' +
      '<path d="M20.6 15.6c2.2-1.3 4.8-1.8 7.7-1.8.5 0 .9.4.9.9v9.3c0 .5-.4.9-.9.9-2.9 0-5.5.5-7.7 1.8" fill="url(#mb)" stroke="#93712F" stroke-width=".75" stroke-linejoin="round"/>' +
      '<path d="M20 15.9v10.2" stroke="#6E5222" stroke-width=".9" opacity=".45"/></svg>';
  }
  function avClass(key) {
    var h = 0, s = String(key || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997;
    return 'a' + (h % 6 + 1);
  }
  function firstName(name) { return String(name || '?').trim().slice(0, 1); }

  /* ---------------------------------------------------------------- 사람 */
  function hiddenIds() { return Array.isArray(A.admin.hidden) ? A.admin.hidden : []; }
  /* 빼기 — 방 문서의 제외 목록(admin.removed).
     보안 규칙상 남의 참가자 문서는 지울 수 없어(403) 문서는 두고,
     명부·함께·인원·순위 어디에도 나오지 않게 이 목록으로 거른다. */
  function removedList() { return Array.isArray(A.admin.removed) ? A.admin.removed : []; }
  /* 값은 '뺀 시각'. 그 뒤에 다시 등록(joinedAt)하면 새 사람으로 다시 보인다. */
  function removedKeys() {
    var set = {};
    removedList().forEach(function (x) { if (!x) return; if (x.uid) set['u:' + x.uid] = x.at || '1'; if (x.rid) set['r:' + x.rid] = x.at || '1'; });
    hiddenIds().forEach(function (u) { if (!set['u:' + u]) set['u:' + u] = '1'; });
    return set;
  }
  function isRemoved(key, at) {
    var k = removedKeys()[key];
    if (!k) return false;
    if (k === '1') return true;                 /* 예전 숨기기 */
    return !(at && String(at) > String(k));     /* 뺀 뒤 다시 등록했으면 새 사람 */
  }
  function yearReset() { var y = A.admin.yearReset; return (y && y.at) ? y : null; }
  function yearResetAt() { var y = yearReset(); return y ? String(y.at) : ''; }
  function docVisible(m) {
    if (!m || !m.name) return false;
    if (isRemoved('u:' + m.id, m.joinedAt)) return false;
    if (m.rosterId && isRemoved('r:' + m.rosterId, m.joinedAt)) return false;
    var y = yearResetAt();
    if (y && String(m.epoch || '') !== y) return false;   /* 지난해 기록은 새해 명부에 세지 않는다 */
    return true;
  }
  function docList() {
    return Object.keys(A.members).map(function (id) { var m = A.members[id]; m.id = id; return m; })
      .filter(docVisible);
  }
  function buildPerson(r, m) {
    var uidv = m ? m.id : '';
    var name = r ? r.name : (m.name || '');
    var role = r ? (r.role || '') : (m.dept || '');
    var done = {};
    if (m && m.done && typeof m.done === 'object') {
      for (var k in m.done) if (m.done[k]) done[k] = m.done[k];
    }
    A.adminChecks.forEach(function (c) {
      if (!c || !c.day) return;
      var hit = (uidv && c.uid === uidv) || (r && c.rid === r.id);
      if (hit && !done[c.day]) done[c.day] = c.at || '';
    });
    var days = 0, chs = 0, minDay = 0, maxDay = 0, lastAt = '', week = 0;
    var today = realDay();
    Object.keys(done).forEach(function (k) {
      var d = +k; if (!(d >= 1 && d <= TOTAL_DAYS)) return;
      days++; chs += planOf(d).chapters || 0;
      if (!minDay || d < minDay) minDay = d;
      if (d > maxDay) maxDay = d;
      if (!lastAt || String(done[k]) > lastAt) lastAt = String(done[k]);
    });
    for (var i = 0; i < 7; i++) { var dd = today - i; if (dd >= 1 && done[dd]) week++; }
    var streak = 0, n = done[today] ? today : today - 1;
    while (n >= 1 && done[n]) { streak++; n--; }
    var startS = minDay ? dateOfDay(minDay) : ((m && m.joinedAt) ? String(m.joinedAt).slice(0, 10) : (r && r.addedAt ? String(r.addedAt).slice(0, 10) : ''));
    var sc = (m && m.scores && typeof m.scores === 'object') ? m.scores : {};
    var scRead = +sc.read || 0, scMed = +sc.med || 0, scQuiz = +sc.quiz || 0;
    var rounds = Math.max(1, Math.round(+(m && m.rounds) || 1));
    var ri = (m && m.roundsInfo) || {};
    return {
      key: r ? 'r:' + r.id : 'm:' + (m && m.id), roster: r || null, member: m || null, uid: uidv,
      name: name, role: role, done: done, days: days, chapters: chs,
      pct: Math.min(100, chs / TOTAL_CH * 100), start: startS, lastDay: maxDay, lastAt: lastAt,
      week: week, streak: streak, today: !!done[today], inRoster: !!r,
      scores: { read: scRead, med: scMed, quiz: scQuiz, total: +sc.total || (scRead + scMed + scQuiz) },
      rounds: rounds, days2: +ri.days2 || 0, days3: +ri.days3 || 0, quizDays: +(m && m.quizDays) || 0
    };
  }
  function people() {
    var docs = docList();
    var byRid = {}, byName = {};
    docs.forEach(function (m) {
      if (m.rosterId) byRid[m.rosterId] = m;
      var k = normName(m.name);
      (byName[k] = byName[k] || []).push(m);
    });
    var used = {}, out = [];
    A.roster.forEach(function (r) {
      var m = byRid[r.id];
      if (!m) {
        var same = (byName[normName(r.name)] || []).filter(function (x) { return !used[x.id]; });
        if (r.role) {
          var byRole = same.filter(function (x) { return normName(x.dept) === normName(r.role); });
          if (byRole.length === 1) m = byRole[0];
        }
        if (!m && same.length === 1) m = same[0];
      }
      if (m) used[m.id] = true;
      out.push(buildPerson(r, m || null));
    });
    docs.forEach(function (m) { if (!used[m.id]) out.push(buildPerson(null, m)); });
    out.sort(function (a, b) {
      return b.chapters - a.chapters || b.days - a.days || a.name.localeCompare(b.name, 'ko');
    });
    return out;
  }
  function scoreOf(x) { return x && x.scores ? (+x.scores.total || 0) : 0; }
  function fmt1(v) { return (window.BQ && BQ.fmtNum) ? BQ.fmtNum(v, 1) : (Math.round((+v || 0) * 10) / 10).toFixed(1); }
  function stats(rows) {
    var today = realDay();
    var todayN = rows.filter(function (x) { return x.today; }).length;
    var weekN = rows.filter(function (x) { return x.week > 0; }).length;
    var total = rows.length;
    var sum = 0, cnt = 0;
    for (var i = 0; i < 7; i++) {
      var d = today - i; if (d < 1) break;
      var r = rows.filter(function (x) { return x.done[d]; }).length;
      sum += total ? r / total : 0; cnt++;
    }
    var rate = cnt ? Math.round(sum / cnt * 100) : 0;
    var top = rows.slice().sort(function (a, b) { return b.streak - a.streak || b.chapters - a.chapters; })[0];
    var miss = rows.filter(function (x) { return x.week === 0; }).length;
    return { total: total, today: todayN, week: weekN, rate: rate, miss: miss, top: top };
  }
  function roleCounts(rows) {
    var seen = {};
    rows.forEach(function (x) { if (x.role) seen[x.role] = (seen[x.role] || 0) + 1; });
    var extra = Object.keys(seen).filter(function (r) { return ROLE_SUGGEST.indexOf(r) < 0; }).sort();
    return ROLE_SUGGEST.filter(function (r) { return seen[r]; }).concat(extra);
  }

  /* ---------------------------------------------------------------- 글자 크기 */
  /* 참석자 화면 글자 크기를 관리자가 정한다: 소(s) · 중(m) · 대(l).
     기본값은 중. 참석자 기기에서 따로 고른 값이 있으면 그쪽이 우선이다(app.js). */
  function fontSizeOf() {
    var v = A.admin && A.admin.fontSize;
    return (v === 's' || v === 'm' || v === 'l') ? v : 'm';
  }
  function applyFontScale() {
    var v = A.fsPreview || fontSizeOf();
    if (document.documentElement.getAttribute('data-fs') !== v) document.documentElement.setAttribute('data-fs', v);
  }
  var FS_LABEL = { s: '소', m: '중', l: '대' };
  var FS_NOTE = { s: '지금보다 조금 크게', m: '한 단계 더 크게 (권장)', l: '두 단계 더 크게 · 노안이 심할 때' };

  /* ---------------------------------------------------------------- 엑셀(.xlsx) 내려받기 */
  function xlsxReady() { return !!(window.ExcelTemplate && window.ExcelTemplate.download); }
  function xlsxName(prefix) { return prefix + '-' + todayISO() + '.xlsx'; }
  function xlsxDownload(name, sheets) {
    if (!xlsxReady()) { toast('엑셀 생성기를 불러오지 못했습니다. 새로고침해 주세요'); return; }
    try { window.ExcelTemplate.download(name, { sheets: sheets }); }
    catch (e) { toast('엑셀 파일을 만들지 못했습니다'); return; }
    toast(name + ' 내려받았습니다', true);
  }
  function sheetAttendees(rows) {
    rows = rows || people();
    return {
      name: '참석자', header: ['이름', '직분', '명부', '완료일수', '읽은장', '진도%', '연속일', '점수', '읽기점수', '묵상점수', '퀴즈점수', '독수', '퀴즈푼날', '시작', '마지막읽기'],
      widths: [16, 12, 8, 10, 9, 8, 8, 9, 10, 10, 10, 7, 10, 12, 12],
      formats: { 3: 'int', 4: 'int', 5: 'dec1', 6: 'int', 7: 'dec1', 8: 'dec1', 9: 'dec1', 10: 'dec1', 11: 'int', 12: 'int' },
      rows: rows.map(function (x) {
        return [x.name, x.role || '', x.inRoster ? '명부' : '앱', x.days, x.chapters, Math.round(x.pct * 10) / 10, x.streak,
          Math.round(scoreOf(x) * 10) / 10, Math.round((x.scores.read || 0) * 10) / 10, Math.round((x.scores.med || 0) * 10) / 10,
          Math.round((x.scores.quiz || 0) * 10) / 10, x.rounds || 1, x.quizDays || 0,
          x.start || '', x.lastDay ? dateOfDay(x.lastDay) : ''];
      })
    };
  }
  function sheetReading(rows) {
    rows = rows || people();
    var out = [];
    rows.forEach(function (x) {
      Object.keys(x.done).forEach(function (k) {
        var d = +k; if (!(d >= 1 && d <= TOTAL_DAYS)) return;
        var at = String(x.done[k] || '');
        var adminCheck = A.adminChecks.some(function (c) {
          return c && +c.day === d && ((x.uid && c.uid === x.uid) || (x.roster && c.rid === x.roster.id) || (!x.uid && !x.roster && normName(c.name) === normName(x.name)));
        });
        out.push([x.name, x.role || '', d, dateOfDay(d), planOf(d).chapters || 0, (x.member && x.member.dayRounds && +x.member.dayRounds[k]) || 1,
          at ? at.slice(0, 16).replace('T', ' ') : '', adminCheck ? '관리자' : '본인']);
      });
    });
    out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] - b[2]; });
    return { name: '읽기체크', header: ['이름', '직분', '일차', '날짜', '장수', '독수', '체크시각', '체크한사람'],
      widths: [16, 12, 7, 12, 7, 7, 18, 11], formats: { 2: 'int', 4: 'int', 5: 'int' }, rows: out };
  }
  function sheetScores(rows) {
    rows = rows || people();
    return { name: '점수·독수', header: ['이름', '직분', '총점', '읽기', '묵상', '퀴즈', '독수', '완료일수', '읽은장', '퀴즈푼날'],
      widths: [16, 12, 9, 8, 8, 8, 7, 9, 9, 10], formats: { 2: 'dec1', 3: 'dec1', 4: 'dec1', 5: 'dec1', 6: 'int', 7: 'int', 8: 'int', 9: 'int' },
      rows: rows.map(function (x) {
        return [x.name, x.role || '', Math.round(scoreOf(x) * 10) / 10, Math.round((x.scores.read || 0) * 10) / 10,
          Math.round((x.scores.med || 0) * 10) / 10, Math.round((x.scores.quiz || 0) * 10) / 10,
          x.rounds || 1, x.days, x.chapters, x.quizDays || 0];
      }) };
  }
  function sheetMeds(resetAt) {
    var out = (A.meds || []).filter(function (m) { return m && (!resetAt || String(m.at || '') >= resetAt); });
    out.sort(function (a, b) { return String(a.at || '') < String(b.at || '') ? 1 : -1; });
    return { name: '묵상', header: ['이름', '직분', '일차', '공개', '올린시각', '묵상'],
      widths: [16, 12, 7, 7, 18, 70], formats: { 2: 'int' },
      rows: out.map(function (m) {
        return [m.name || '', m.dept || '', +m.day || '', m.public ? '공개' : '나만', String(m.at || '').slice(0, 16).replace('T', ' '), String(m.text || '')];
      }) };
  }
  function sheetQuiz(rows) {
    rows = rows || people();
    var out = [];
    rows.forEach(function (x) {
      var q = (x.member && x.member.quiz) || {};
      Object.keys(q).forEach(function (k) {
        var v = q[k] || {};
        out.push([x.name, x.role || '', +k, +v.c || 0, +v.t || 0,
          Math.round(((window.BQ && BQ.quizScore) ? BQ.quizScore(+v.c || 0, +v.t || 0) : 0) * 10) / 10]);
      });
    });
    out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] - b[2]; });
    return { name: '퀴즈', header: ['이름', '직분', '일차', '맞은수', '문항수', '점수'],
      widths: [16, 12, 7, 8, 8, 9], formats: { 2: 'int', 3: 'int', 4: 'int', 5: 'dec1' }, rows: out };
  }
  function sheetRoles(rows) {
    rows = rows || people();
    var names = roleCounts(rows);
    return { name: '직분별', header: ['직분', '인원'], widths: [18, 8], formats: { 1: 'int' },
      rows: names.map(function (r) { return [r, rows.filter(function (x) { return x.role === r; }).length]; }) };
  }
  function exportRoster() {
    var rows = people();
    xlsxDownload(xlsxName('성경읽기-명부'), [sheetAttendees(rows), sheetReading(rows), sheetScores(rows), sheetRoles(rows)]);
  }
  function exportScores() {
    var rows = people();
    xlsxDownload(xlsxName('성경읽기-점수독수'), [sheetScores(rows), sheetAttendees(rows), sheetQuiz(rows)]);
  }
  function exportResetBackup() {
    var rows = people();
    var at = yearResetAt();
    var meta = {
      name: '요약', header: ['항목', '내용'], widths: [22, 46],
      rows: [
        ['내려받은 때', nowISO().slice(0, 19).replace('T', ' ')],
        ['방', 'bible2027/' + ROOM],
        ['참석자', rows.length + '명'],
        ['명부에 올린 교인', A.roster.length + '명'],
        ['읽기 체크', rows.reduce(function (n, x) { return n + Object.keys(x.done).length; }, 0) + '건'],
        ['공개 묵상', (A.meds || []).filter(function (m) { return !at || String(m.at || '') >= at; }).length + '편 (비공개 묵상은 보안 규칙상 관리자도 내려받을 수 없습니다)'],
        ['퀴즈 기록', rows.reduce(function (n, x) { var q = (x.member && x.member.quiz) || {}; return n + Object.keys(q).length; }, 0) + '건'],
        ['목적', '연도 초기화 전 보관용 — 초기화하면 화면·집계에서 사라집니다']
      ]
    };
    xlsxDownload(xlsxName('성경읽기-기록백업'), [meta, sheetAttendees(rows), sheetReading(rows), sheetScores(rows), sheetMeds(at), sheetQuiz(rows)]);
  }

  /* ---------------------------------------------------------------- 빼기 · 초기화 실행 */
  function removeEntries(list, done) {
    if (!list || !list.length || A.busy) return;
    A.busy = true;
    var now = nowISO();
    var rmRid = {}, add = [];
    list.forEach(function (x) {
      if (x.roster && x.roster.id) rmRid[x.roster.id] = 1;
      add.push({
        uid: x.uid || '', rid: (x.roster && x.roster.id) || '', name: x.name || '', at: now,
        r: x.roster ? Object.assign({}, x.roster) : null   /* 되돌릴 때 명부 줄을 되살린다 */
      });
    });
    var roster = A.roster.filter(function (r) { return !rmRid[r.id]; });
    var adm = Object.assign({}, A.admin, { removed: removedList().concat(add), updatedAt: now });
    var jobs = [];
    if (roster.length !== A.roster.length) jobs.push(saveField('roster', roster));
    jobs.push(saveField('admin', adm));
    Promise.all(jobs).then(function () {
      A.busy = false;
      A.roster = roster; A.admin = adm; A.selected = {};
      closeSheet(); render();
      toast((list.length === 1 ? list[0].name + ' 님을' : list.length + '명을') + ' 명부에서 뺐습니다', true);
      if (done) done();
    }).catch(function () {
      A.busy = false;
      toast('저장하지 못했습니다. 연결을 확인해 주세요');
    });
  }
  function personByKey(key) {
    var rows = people();
    for (var i = 0; i < rows.length; i++) if (rows[i].key === key) return rows[i];
    return null;
  }
  function selectedPeople() {
    return Object.keys(A.selected).filter(function (k) { return A.selected[k]; }).map(personByKey).filter(Boolean);
  }
  function nextStartDate() {
    var start = String((A.roomDoc && A.roomDoc.startDate) || START);
    var y = parseInt(start.slice(0, 4), 10);
    if (!(y > 1900)) y = new Date().getFullYear();
    return (y + 1) + '-01-01';
  }
  function resetCounts() {
    var rows = people();
    var checks = 0, quiz = 0;
    rows.forEach(function (x) {
      checks += Object.keys(x.done).length;
      var q = (x.member && x.member.quiz) || {};
      quiz += Object.keys(q).length;
    });
    var at = yearResetAt();
    var meds = (A.meds || []).filter(function (m) { return m && (!at || String(m.at || '') >= at); }).length;
    var start = String((A.roomDoc && A.roomDoc.startDate) || START);
    return { people: rows.length, roster: A.roster.length, checks: checks, quiz: quiz, meds: meds,
      year: start.slice(0, 4) || String(new Date().getFullYear()), next: nextStartDate() };
  }
  function doYearReset(pw, typed) {
    if (A.busy) return;
    if (String(typed || '').trim() !== '초기화') { toast('확인 글자 ‘초기화’를 그대로 적어 주세요'); return; }
    A.busy = true;
    waitAdmin().then(function () {
      var stored = A.admin && A.admin.pwh;
      sha256(pw).then(function (h) {
        var ok = stored ? (h && h === stored) : (String(pw || '').trim() === DEFAULT_PW);
        if (!ok) { A.busy = false; toast('관리자 암호가 맞지 않습니다'); return; }
        var now = nowISO();
        var c = resetCounts();
        var adm = Object.assign({}, A.admin, {
          removed: [], hidden: [],
          yearReset: { at: now, year: c.year, next: c.next, by: '관리자', people: c.people },
          updatedAt: now
        });
        var room = { startDate: c.next, adminChecks: [], roster: [], admin: adm };
        A.db.doc('bible2027/' + ROOM).set(room, { merge: true }).then(function () {
          A.admin = adm; A.adminChecks = []; A.roster = []; A.selected = {}; A.reset = null;
          A.busy = false; closeSheet(); render();
          toast(c.year + '년 기록을 초기화했습니다 · ' + c.next.slice(0, 4) + '년부터 새로 시작합니다', true);
        }).catch(function () {
          A.busy = false;
          toast('초기화하지 못했습니다. 연결을 확인해 주세요');
        });
      });
    });
  }

  /* ---------------------------------------------------------------- Firebase */
  function setConn(state, text) {
    A.conn = state; A.connText = text;
    var el = $('#connPill'); if (el) { el.textContent = text; }
  }
  function initFirebase() {
    var CFG = window.FIREBASE_CONFIG;
    if (!CFG || !window.firebase) { setConn('local', '기기 저장'); return; }
    try {
      var app = window.firebase.apps.length ? window.firebase.app() : window.firebase.initializeApp(CFG);
      A.db = window.firebase.firestore();
      window.firebase.auth().onAuthStateChanged(function (u) {
        if (u) { A.uid = u.uid; watch(); }
        else window.firebase.auth().signInAnonymously().catch(function () { setConn('error', '연결 안 됨'); });
      });
    } catch (e) { setConn('error', '연결 안 됨'); }
  }
  function watch() {
    if (!A.db || A.watching) return;
    A.watching = true;
    A.db.doc('bible2027/' + ROOM).onSnapshot(function (snap) {
      var d = snap.data() || {};
      A.roster = Array.isArray(d.roster) ? d.roster : [];
      A.admin = (d.admin && typeof d.admin === 'object') ? d.admin : {};
      A.adminChecks = Array.isArray(d.adminChecks) ? d.adminChecks : [];
      A.quizBank = Array.isArray(d.quizBank) ? d.quizBank : [];
      if (window.BQ) window.BQ.setCustom(A.quizBank);
      A.room = d;
      A.roomDoc = d;
      A.adminLoaded = true;
      applyFontScale();
      if (A._adminRes) { var res0 = A._adminRes; A._adminRes = null; res0(); }
      setConn('live', '실시간 연결');
      A.ready = true;
      scheduleRender();
    }, function () { setConn('error', '연결 안 됨'); scheduleRender(); });
    /* 연도 초기화 백업용 — 공개 묵상만 읽힌다(비공개는 규칙상 관리자도 못 읽음) */
    A.db.collection('bible2027/' + ROOM + '/meditations').where('public', '==', true).limit(2000)
      .onSnapshot(function (snap) {
        var out = [];
        snap.forEach(function (doc) { var d = doc.data() || {}; d.id = doc.id; out.push(d); });
        out.sort(function (a, b) { return String(a.at || '') < String(b.at || '') ? 1 : -1; });
        A.meds = out; A.medsLoaded = true;
        scheduleRender();
      }, function () { A.medsLoaded = true; });
    A.db.collection('bible2027/' + ROOM + '/members').onSnapshot(function (snap) {
      var m = {};
      snap.forEach(function (doc) { var d = doc.data() || {}; d.id = doc.id; m[doc.id] = d; });
      A.members = m;
      A.ready = true;
      scheduleRender();
    }, function () { scheduleRender(); });
  }
  function saveField(field, value) {
    if (!A.db) { toast('연결되지 않아 저장하지 못했습니다'); return Promise.reject(); }
    var o = {}; o[field] = value;
    var opt = { mergeFields: [field] };
    return A.db.doc('bible2027/' + ROOM).set(o, opt).catch(function () {
      return A.db.doc('bible2027/' + ROOM).set(o, { merge: true });
    });
  }

  /* ---------------------------------------------------------------- 화면 */
  var renderT = null;
  function scheduleRender() {
    if (renderT) return;
    renderT = setTimeout(function () {
      renderT = null;
      var ae = document.activeElement;
      if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && $('#scroll') && $('#scroll').contains(ae)) {
        scheduleRender(); return;
      }
      render();
    }, 120);
  }
  function routeTo(r) {
    A.route = r;
    try { location.hash = r; } catch (e) {}
    closeSheet();
    render();
    if ($('#scroll')) $('#scroll').scrollTop = 0;
  }
  function render() {
    if (!A.ready) {
      $('#scroll').innerHTML = '<div class="card"><div class="cbody" style="padding:26px 16px;text-align:center;color:var(--muted);font-size:calc(13px * var(--fs,1));font-weight:650">교인 명부와 진도 기록을 불러오는 중입니다…</div></div>';
    } else if (A.route === 'upload') $('#scroll').innerHTML = viewUpload();
    else if (A.route === 'quiz') $('#scroll').innerHTML = viewQuiz();
    else if (A.route === 'manage') $('#scroll').innerHTML = viewManage();
    else if (A.route === 'settings') $('#scroll').innerHTML = viewSettings();
    else $('#scroll').innerHTML = viewBoard();
    renderChrome();
    if (A.dirty) { A.dirty = false; }
  }
  function renderChrome() {
    var rows = people();
    var st = stats(rows);
    var crumb = { board: '교인 명부 <b>› 진도표</b>', upload: '교인 명부 <b>› 엑셀 올리기</b>', quiz: '통독 <b>› 성경 퀴즈 문제은행</b>', manage: '통독 <b>› 진도·비밀번호</b>', settings: '관리자 <b>› 설정</b>' }[A.route];
    var tb = $('#crumb'); if (tb) tb.innerHTML = crumb;
    var pill = $('#connPill'); if (pill) pill.textContent = A.connText + ' · 명부 ' + A.roster.length + '명';
    $$('.nav a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-route') === A.route); });
    $$('.anav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-route') === A.route); });
    var cnt = $('#navCount'); if (cnt) cnt.textContent = st.total ? String(st.total) : '';
    var who = $('#whoName'); if (who) who.textContent = '박재용 목사';
    var vy = $('#verYear');
    if (vy) vy.textContent = String((A.roomDoc && A.roomDoc.startDate) || START).slice(0, 4) || '2027';
  }

  /* ---------- 명부 · 진도표 ---------- */
  function viewBoard() {
    var rows = people();
    var st = stats(rows);
    var top = rows.slice(0, 10), rest = rows.slice(10);
    var roles = roleCounts(rows);
    var list = rows.filter(function (x) {
      if (A.missOnly && x.week > 0) return false;
      if (A.role && normName(x.role) !== normName(A.role)) return false;
      if (A.q && normName(x.name).indexOf(normName(A.q)) < 0) return false;
      return true;
    });
    var selN = list.filter(function (x) { return A.selected[x.key]; }).length;

    var html = '<div class="page-hd"><div><h1>진도표</h1>' +
      '<p>명부와 앱 기록을 합쳐 매번 다시 계산합니다 · 순위는 고정하지 않습니다.</p></div>' +
      '<div class="right"><button class="btn btn-line btn-sm" data-act="export-roster">명부 엑셀</button>' +
      '<button class="btn btn-line btn-sm" data-act="add-open">직접 추가</button>' +
      '<button class="btn btn-gold btn-sm" data-route="upload">엑셀 올리기</button></div></div>';

    html += '<div class="mini">' +
      '<div class="m"><span>등록 인원</span><b>' + (A.roster.length || st.total) + '<i>명</i></b></div>' +
      '<div class="m"><span>오늘 읽은 사람</span><b>' + st.today + '<i>명</i></b></div>' +
      '<div class="m hi"><span>이번 주 완독률</span><b>' + st.rate + '<i>%</i></b></div>' +
      '<div class="m"><span>연속 참여 상위</span><b>' + (st.top && st.top.streak ? st.top.streak + '<i>일</i>' : '—') + '</b>' +
      (st.top && st.top.streak ? '<em class="nm2">' + esc(st.top.name) + '</em>' : '') + '</div>' +
      '</div>';

    if (!A.roster.length) {
      html += '<div class="adn info">' + ico('info', 14) + '<span>아직 올린 명부가 없습니다. <b>엑셀 올리기</b>에서 교인 명부(엑셀)를 올리면 여기에 진도표가 만들어집니다. 앱에 직접 들어온 교인은 이름만으로 함께 집계됩니다.</span></div>';
    }

    /* 상위 10명 그래프 */
    html += '<section class="card" style="margin-bottom:9px"><div class="rank-head"><h3>진도 순위 · 상위 10명</h3>' +
      '<span class="right">' + (st.total > 10 ? '10위 밖은 아래 표' : '전체 ' + st.total + '명') + '</span></div><div class="rank-body">';
    if (!top.length) {
      html += '<div class="rank-empty">아직 사람이 없습니다. 명부를 올리면 순위가 나타납니다.</div>';
    } else {
      top.forEach(function (x, i) {
        html += '<div class="rk' + (i < 3 ? ' top' + (i + 1) : '') + '">' +
          '<div class="rk-top"><span class="rk-n">' + (i + 1) + '</span><b class="rk-nm">' + esc(x.name) + '</b>' +
          (x.role ? '<span class="rk-role">' + esc(x.role) + '</span>' : '') +
          '<span class="rk-pct">' + x.pct.toFixed(1) + '%</span></div>' +
          '<div class="rk-bar"><i style="width:' + Math.max(x.pct, 0).toFixed(2) + '%"></i></div>' +
          '<div class="rk-meta"><span>점수 <b>' + fmt1(scoreOf(x)) + '점</b></span><span>시작 <b>' + fmtMD(x.start) + '</b></span><span>연속 <b>' + x.streak + '일</b></span><span>' + x.chapters.toLocaleString('ko-KR') + '장</span>' +
          (x.rounds > 1 ? '<span>' + x.rounds + '독</span>' : '') + '</div>' +
          '</div>';
      });
    }
    html += '</div></section>';

    /* 10위 밖 */
    if (rest.length) {
      html += '<section class="card" style="margin-bottom:9px"><div class="chd"><h3>10위 밖</h3>' +
        '<span class="right">' + rest.length + '명 · 진도가 오르면 위 그래프로 올라갑니다</span></div><div class="cbody" style="padding-top:4px"><div class="rlist">';
      rest.forEach(function (x, i) {
        html += '<div class="rrow2"><span class="rr-n">' + (i + 11) + '</span>' +
          '<div class="rr-nm"><b>' + esc(x.name) + '</b><span>' + esc(x.role || '직분 없음') + (x.inRoster ? '' : ' · 명부 밖') + '</span></div>' +
          '<div class="rr-p">' + x.pct.toFixed(1) + '%<span>' + x.chapters.toLocaleString('ko-KR') + '장</span></div>' +
          '<div class="rr-s"><b>시작 ' + fmtMD(x.start) + '</b>연속 ' + x.streak + '일</div></div>';
      });
      html += '</div></div></section>';
    }

    /* 독수 현황 — 퀴즈·묵상을 안 해도 몇 독 했는지는 따로 모아 본다 */
    var r1 = rows.filter(function (x) { return x.rounds === 1 && x.days > 0; }).length;
    var r2 = rows.filter(function (x) { return x.rounds === 2; }).length;
    var r3 = rows.filter(function (x) { return x.rounds >= 3; }).length;
    var multi = rows.filter(function (x) { return x.rounds > 1; }).sort(function (a, b) { return b.rounds - a.rounds || scoreOf(b) - scoreOf(a); });
    html += '<section class="card" style="margin-bottom:9px"><div class="chd"><h3>독수(몇 독) 현황</h3>' +
      '<span class="right">퀴즈·묵상을 안 해도 읽은 독수는 그대로 쌓입니다</span></div><div class="cbody" style="padding-top:4px">' +
      '<div class="mini" style="margin-bottom:6px">' +
      '<div class="m"><span>1독</span><b>' + r1 + '<i>명</i></b></div>' +
      '<div class="m"><span>2독</span><b>' + r2 + '<i>명</i></b></div>' +
      '<div class="m"><span>3독 이상</span><b>' + r3 + '<i>명</i></b></div>' +
      '<div class="m hi"><span>최고 독수</span><b>' + (multi.length ? multi[0].rounds + '<i>독</i>' : '—') + '</b>' +
      (multi.length ? '<em class="nm2">' + esc(multi[0].name) + '</em>' : '') + '</div></div>' +
      (multi.length ? '<div class="rlist">' + multi.slice(0, 8).map(function (x) {
        return '<div class="rrow2" style="grid-template-columns:minmax(0,1fr) 84px 52px">' +
          '<div class="rr-nm"><b>' + esc(x.name) + '</b><span>' + esc(x.role || '직분 없음') + '</span></div>' +
          '<div class="rr-p">' + x.rounds + '독<span>' + x.days2 + '일 2독' + (x.days3 ? ' · ' + x.days3 + '일 3독' : '') + '</span></div>' +
          '<div class="rr-s"><b>' + fmt1(scoreOf(x)) + '점</b>' + x.days + '일</div></div>';
      }).join('') + '</div>' : '<div style="padding:8px 2px 10px;font-size:calc(12px * var(--fs,1));color:var(--muted);font-weight:640">아직 2독 이상 표시한 교인이 없습니다.</div>') +
      '</div></section>';

    /* 퀴즈 문제은행 현황 */
    var qstat = quizStats();
    html += '<section class="card" style="margin-bottom:9px"><div class="chd"><h3>성경 퀴즈 문제은행</h3>' +
      '<span class="right">' + (qstat.ready ? '본문 맞춤 ' + qstat.cover + '/365일' : '문제은행 불러오는 중') + '</span></div>' +
      '<div class="cbody" style="padding-top:4px"><div class="sumrow"><span class="k">기본 문제</span><span class="v">' + qstat.base + '문항</span></div>' +
      '<div class="sumrow"><span class="k">관리자가 올린 문제</span><span class="v g">' + qstat.user + '문항</span></div>' +
      '<div class="sumrow"><span class="k">본문 문제가 있는 날</span><span class="v">' + qstat.cover + '일</span></div>' +
      '<div class="actions" style="margin-top:7px"><button class="btn btn-line" data-route="quiz">문제은행 열기</button></div>' +
      '<div class="cfoot" style="margin:10px -14px -14px;padding-left:14px;padding-right:14px">문제는 그날 본문(책·장)에 맞춰 최대 10개가 나갑니다. 본문 문제가 모자란 날은 같은 책 복습으로 채우고, 여기에 문제은행을 올리면 본문 문제로 바뀝니다.</div>' +
      '</div></section>';

    /* 명부 */
    var extra = rows.length - A.roster.length;
    html += '<section class="card"><div class="chd"><h3>교인 명부</h3><span class="right">명부 ' + A.roster.length + '명' + (extra > 0 ? ' · 앱에서만 온 ' + extra + '명' : '') + ' · 직분으로 구분</span></div>' +
      '<div class="cbody"><div class="toolbar">' +
      '<input class="inp" data-act="q" placeholder="이름으로 찾기" value="' + esc(A.q) + '">' +
      '<button class="tabchip' + (A.missOnly ? ' on' : '') + '" data-act="miss">미참여<span class="n">' + st.miss + '</span></button>' +
      '<button class="tabchip" data-act="sel-all">' + (list.length && list.every(function (x) { return A.selected[x.key]; }) ? '선택 해제' : '전체 선택') + '</button>' +
      (selN ? '<button class="tabchip selgo" data-act="remove-selected">선택한 ' + selN + '명 빼기</button>' : '') +
      '</div>' +
      '<div class="hscroll" style="margin-bottom:4px">' +
      '<button class="tabchip' + (!A.role ? ' on' : '') + '" data-act="role" data-role="">전체<span class="n">' + rows.length + '</span></button>' +
      roles.map(function (r) {
        var n = rows.filter(function (x) { return x.role === r; }).length;
        return '<button class="tabchip' + (A.role === r ? ' on' : '') + '" data-act="role" data-role="' + esc(r) + '">' + esc(r) + '<span class="n">' + n + '</span></button>';
      }).join('') + '</div>';

    if (!list.length) {
      html += '<div style="padding:16px 2px 18px;font-size:calc(12.5px * var(--fs,1));color:var(--muted);font-weight:640;line-height:1.6">' +
        (rows.length ? '조건에 맞는 교인이 없습니다.' : '명부가 비어 있습니다. 엑셀로 올리거나 직접 추가해 주세요.') + '</div>';
    } else {
      list.forEach(function (x) {
        var miss = x.week === 0;
        var sel = !!A.selected[x.key];
        html += '<div class="roster-row2' + (miss ? ' miss' : '') + (sel ? ' sel' : '') + '">' +
          '<label class="pick" aria-label="' + esc(x.name) + ' 선택"><input type="checkbox" data-act="pick-one" data-key="' + esc(x.key) + '"' + (sel ? ' checked' : '') + '></label>' +
          '<button class="nm" data-act="row-open" data-key="' + esc(x.key) + '"><b>' + esc(x.name) + '</b><span>' + esc(x.role || '직분 없음') + (x.inRoster ? '' : ' · 명부 밖') + '</span></button>' +
          '<div class="wk">' + (x.today ? '오늘 읽음' : '이번 주 ' + x.week + '일') + '<span>' + x.chapters.toLocaleString('ko-KR') + '장</span></div>' +
          '<div class="last">' + (x.lastDay ? fmtMD(dateOfDay(x.lastDay)) : '—') + '</div>' +
          '<div class="go"><button class="btn btn-line btn-del" data-act="remove" data-key="' + esc(x.key) + '">빼기</button></div></div>';
      });
    }
    html += '<div class="cfoot">이름을 누르면 고칠 수 있고, <b>빼기</b>를 누르면 명부·함께 탭·인원·순위에서 모두 빠집니다. 내려받는 파일은 엑셀(.xlsx) 하나입니다.</div>';
    html += '</div></section>';
    return html;
  }

  /* ---------- 엑셀 올리기 ---------- */
  function viewUpload() {
    var up = A.upload;
    var step = !up ? 1 : 4;
    var html = '<div class="page-hd"><div><h1>교인 명부 엑셀 올리기</h1>' +
      '<p>엑셀 파일(.xlsx)을 그대로 올리면 머리글 이름으로 열을 찾아 채웁니다. CSV도 됩니다. 열 순서가 달라도 됩니다.</p></div>' +
      '<div class="right"><button class="btn btn-line btn-sm" data-act="template">양식 내려받기(엑셀)</button>' +
      '<button class="btn btn-line btn-sm" data-act="template-csv" style="margin-left:6px">CSV 양식</button></div></div>';

    html += '<div class="steps">' +
      '<span class="s ' + (up ? 'done' : 'on') + '"><b>1</b>파일 선택</span><i class="ln"></i>' +
      '<span class="s ' + (up ? 'done' : '') + '"><b>2</b>열 맞추기</span><i class="ln"></i>' +
      '<span class="s ' + (up ? 'on' : '') + '"><b>3</b>검사</span><i class="ln"></i>' +
      '<span class="s"><b>4</b>등록</span></div>';

    if (!up) {
      html += '<div class="adn info">' + ico('info', 14) + '<span><b>엑셀 파일을 그대로 올리면 됩니다.</b> .xlsx · .xls · CSV 모두 첫 시트(첫 표)를 읽습니다. 구역·셀 열은 무시하고 <b>이름 · 직분 · 전화번호 · 생년월일</b>만 씁니다.</span></div>';
      html += '<section class="card"><div class="cbody" style="padding:14px">' +
        '<div class="drop big" id="dropZone">' +
        ico('upload', 26) + '<span><b>교인 명부 엑셀(.xlsx) 파일을 여기에 끌어다 놓으세요.</b><br>CSV 파일도 바로 읽습니다. 또는 아래 버튼으로 파일을 고르세요.</span>' +
        '<button class="btn btn-gold btn-sm" data-act="pick">엑셀·CSV 파일 고르기</button>' +
        '<input type="file" id="fileInput" accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden>' +
        '</div>' +
        '<div style="margin-top:10px;display:flex;gap:7px;flex-wrap:wrap">' +
        '<span class="chip">이름 <b style="color:#8E4527">필수</b></span><span class="chip">전화번호</span><span class="chip">생년월일</span><span class="chip">직분</span>' +
        '</div>' +
        '<div class="cfoot" style="margin:12px -14px -14px;padding-left:14px;padding-right:14px">올린 명부는 교인 앱과 같은 방(Firestore <b>bible2027/gvch</b>)에 저장됩니다. 이 화면 어디에도 명부를 파일로 내려받는 기능은 없습니다.</div>' +
        '</div></section>';
      return html;
    }

    html += '<div class="grid"><div class="colL">';
    html += '<section class="card"><div class="chd"><h3>1. 올린 파일</h3><span class="right"><span class="chip self"><i class="d"></i>읽기 완료</span></span></div>' +
      '<div class="cbody"><div class="file"><span class="ic">' + ico('file') + '</span>' +
      '<span class="ft"><b>' + esc(up.name) + '</b><span>' + esc(up.sizeText) + ' · 첫 줄 머리글 · ' + up.rowCount + '행</span></span>' +
      '<span class="ok">' + ico('check', 10) + '정상</span>' +
      '<span class="acts"><button class="btn btn-line btn-sm" data-act="pick">다시 선택</button></span></div>' +
      '<div class="drop" id="dropZone">' + ico('upload', 16) + '<span>다른 엑셀·CSV 파일을 끌어다 놓으세요.</span>' +
      '<button class="btn btn-line btn-sm" data-act="pick">파일 고르기</button>' +
      '<input type="file" id="fileInput" accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden></div>' +
      '</div></section>';

    html += '<section class="card"><div class="chd"><h3>2. 열 맞추기</h3><span class="right">머리글 ' + up.headers.length + '개</span></div>' +
      '<div class="cbody" style="padding-top:4px"><table class="maptbl"><thead><tr><th class="cl">열</th><th>머리글</th><th>앱 항목</th><th>쓰임</th></tr></thead><tbody>';
    up.headers.forEach(function (h, i) {
      var f = up.map[h] || '';
      var label = { name: '이름', role: '직분', phone: '전화번호', birth: '생년월일', note: '비고', seq: '번호' }[f] || '쓰지 않음';
      var need = f === 'name' ? '<span class="need">필수</span>' : (f ? '<span class="need opt">선택</span>' : '<span class="skip">무시</span>');
      html += '<tr><td class="cl">' + String.fromCharCode(65 + (i % 26)) + '</td><td class="hd-name">' + esc(h || '(빈 머리글)') + '</td>' +
        '<td class="fld">' + label + '</td><td>' + need + '</td></tr>';
    });
    html += '</tbody></table>' +
      '<div style="margin-top:7px;font-size:calc(12px * var(--fs,1));font-weight:620;color:var(--muted-2);line-height:1.55">머리글 이름으로 찾기 때문에 <b>열 순서가 달라도</b> 됩니다. ‘구역·셀·소속’ 열은 받지 않고, ‘직분·직책’ 열만 읽습니다.</div>' +
      '</div></section>';
    html += '</div><div class="colR">';

    html += '<section class="card"><div class="chd"><h3>3. 검사 결과</h3><span class="right" style="color:' + (up.issues.length ? 'var(--clay)' : '#3E6B38') + '">' +
      (up.issues.length ? '확인 필요 ' + up.issues.length + '건' : '문제 없음') + '</span></div>' +
      '<div class="cbody" style="padding-top:4px">' +
      '<div class="sumrow"><span class="k">파일에서 읽은 행</span><span class="v">' + up.rowCount + '행</span></div>' +
      '<div class="sumrow"><span class="k">새로 등록</span><span class="v g">' + up.newN + '명</span></div>' +
      '<div class="sumrow"><span class="k">이미 있는 교인 · 정보 업데이트</span><span class="v">' + up.updN + '명</span></div>' +
      '<div class="sumrow"><span class="k">등록에서 뺌</span><span class="v c">' + up.skipN + '행</span></div>' +
      '</div>';
    if (up.issues.length) {
      html += '<div class="chd" style="padding-top:2px"><h3 style="font-size:calc(13px * var(--fs,1))">확인이 필요한 줄</h3></div><div class="cbody" style="padding-top:2px">';
      up.issues.slice(0, 8).forEach(function (is) {
        html += '<div class="issue"><span class="ico ' + (is.t === 'w' ? 'w' : 'i') + '">' + ico(is.t === 'w' ? 'warn' : 'info', 12) + '</span>' +
          '<div class="tx"><b>' + esc(is.h) + '</b><span>' + esc(is.d) + '</span></div></div>';
      });
      if (up.issues.length > 8) html += '<div style="font-size:calc(12px * var(--fs,1));color:var(--muted);font-weight:650;padding-top:6px">외 ' + (up.issues.length - 8) + '건</div>';
      html += '</div>';
    }
    html += '</section>';

    html += '<section class="card"><div class="chd"><h3>4. 진도 처리</h3></div><div class="cbody" style="padding-top:4px">' +
      '<div class="opt' + (up.mode === 'keep' ? ' on' : '') + '" data-act="mode" data-mode="keep"><span class="rad"></span>' +
      '<div class="ot"><b>기존 진도 유지</b><span>이미 체크한 기록은 그대로 둡니다</span></div><span class="chip gold">권장</span></div>' +
      '<div class="opt' + (up.mode === 'reset' ? ' on' : '') + '" data-act="mode" data-mode="reset"><span class="rad"></span>' +
      '<div class="ot"><b>새로 시작</b><span>이 화면의 진도 집계를 지금부터 다시 셉니다(교인 앱 기록은 그대로)</span></div></div>' +
      '<div class="actions"><button class="btn btn-line" data-act="cancel">취소</button>' +
      '<button class="btn btn-gold" data-act="register"' + (up.parsed.length ? '' : ' disabled') + '>' + (up.newN + up.updN) + '명 등록하기</button></div>' +
      '<div style="margin-top:7px;font-size:calc(12px * var(--fs,1));font-weight:620;color:var(--muted-2);text-align:center;line-height:1.55">등록에서 뺀 ' + up.skipN + '행은 올리지 않습니다. 고친 뒤 다시 올리면 됩니다.</div>' +
      '</div></section>';
    html += '</div></div>';

    html += '<div class="strip" style="margin-top:12px">' + ico('file', 15) + '<span><b>엑셀 양식</b> — 이름 · 전화번호 · 생년월일 · 직분 · 비고. 위의 <b>양식 내려받기(엑셀)</b>를 누르면 바로 입력할 수 있는 파일이 받아집니다. 구역·셀·주소 열은 쓰지 않습니다.</span>' +
      '<span class="cols"><i>이름</i><i>전화번호</i><i>생년월일</i><i>직분</i><i>비고</i></span></div>';
    return html;
  }

  /* ---------- 진도·비밀번호 ---------- */
  function viewManage() {
    var rows = people();
    var st = stats(rows);
    var today = realDay();
    var roles = roleCounts(rows);

    var logs = [];
    rows.forEach(function (x) {
      Object.keys(x.done).forEach(function (k) {
        var d = +k; if (!(d >= 1 && d <= TOTAL_DAYS)) return;
        logs.push({ at: String(x.done[k] || ''), name: x.name, role: x.role, day: d, by: 'self', uid: x.uid, rid: x.roster ? x.roster.id : '' });
      });
    });
    A.adminChecks.forEach(function (c) {
      if (!c || !c.day) return;
      logs.push({ at: String(c.at || ''), name: c.name || '', day: +c.day, by: 'admin', id: c.id, uid: c.uid || '', rid: c.rid || '' });
    });
    logs = logs.filter(function (l) { return l.at; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    /* 같은 사람·같은 날은 한 줄로 */
    var seen = {}, uniq = [];
    logs.forEach(function (l) { var k = (l.uid || l.rid || l.name) + '|' + l.day; if (seen[k]) return; seen[k] = 1; uniq.push(l); });

    var html = '<div class="page-hd"><div><h1>진도 · 비밀번호 관리</h1>' +
      '<p>누가 언제 무엇을 읽었는지 확인하고, 비밀번호를 풀어 드립니다.</p></div>' +
      '<div class="right"><button class="btn btn-line btn-sm" data-act="admin-pw">관리자 암호 변경</button></div></div>';

    html += '<div class="mini">' +
      '<div class="m"><span>이번 주 참여</span><b>' + st.week + '<i>명</i></b></div>' +
      '<div class="m"><span>오늘 체크</span><b>' + st.today + '<i>명</i></b></div>' +
      '<div class="m"><span>이번 주 미참여</span><b>' + st.miss + '<i>명</i></b></div>' +
      '<div class="m hi"><span>관리자 대신 체크</span><b>' + A.adminChecks.length + '<i>건</i></b></div></div>';

    html += '<div class="grid"><div class="colL">';

    /* 체크 이력 */
    html += '<section class="card"><div class="chd"><h3>체크 이력</h3><span class="right">최근 ' + Math.min(uniq.length, 20) + '건</span></div>' +
      '<div class="cbody" style="padding-top:4px">';
    if (!uniq.length) {
      html += '<div style="padding:14px 2px;font-size:calc(12.5px * var(--fs,1));color:var(--muted);font-weight:640;line-height:1.6">아직 체크 기록이 없습니다. 2027년 1월 1일부터 쌓입니다.</div>';
    } else {
      uniq.slice(0, 20).forEach(function (l) {
        var p = planOf(l.day);
        var isAdmin = l.by === 'admin';
        html += '<div class="logrow"><span class="lt">' + fmtTime(l.at) + '</span>' +
          '<div class="lm"><b>' + esc(l.name || '이름 없음') + (l.role ? ' <span style="color:#98A0AC;font-weight:650">' + esc(l.role) + '</span>' : '') + '</b>' +
          '<span>' + l.day + '일차 · ' + esc(p.label || '') + ' · ' + (isAdmin ? '관리자 체크' : '본인 체크') + '</span></div>' +
          '<div class="la">' + (isAdmin ? '<button class="undo" data-act="undo" data-id="' + esc(l.id) + '">되돌리기</button>' : '<span class="state-undo">본인</span>') + '</div></div>';
      });
    }
    html += '</div><div class="cfoot">본인이 체크한 기록은 본인만 되돌릴 수 있습니다(보안 규칙). 관리자가 대신 체크한 기록은 여기서 되돌릴 수 있습니다.</div></section>';

    /* 수동 체크 */
    var waiting = rows.filter(function (x) { return !x.today; });
    html += '<section class="card"><div class="chd"><h3>수동 체크</h3><span class="right">오늘 아직 체크하지 않은 교인 · ' + waiting.length + '명</span></div>' +
      '<div class="cbody" style="padding-top:4px">' +
      '<input class="inp" data-act="manual-q" placeholder="이름으로 찾기" value="' + esc(A.manualQ) + '" style="height:34px;font-size:calc(13px * var(--fs,1));margin-bottom:5px">' +
      '<div class="manual-list" style="max-height:222px;overflow:auto">';
    if (!waiting.length) {
      html += '<div style="padding:12px 2px;font-size:calc(12.5px * var(--fs,1));color:#3E6B38;font-weight:700">오늘은 모두 체크했습니다.</div>';
    } else {
      waiting.forEach(function (x) {
        html += '<div class="manual" data-name="' + esc(normName(x.name)) + '"><span class="av ' + avClass(x.name) + '">' + esc(firstName(x.name)) + '</span>' +
          '<div class="who"><b>' + esc(x.name) + ' <span style="font-weight:650;color:#98A0AC">' + esc(x.role || '직분 없음') + '</span></b>' +
          '<span>이번 주 ' + x.week + '일 · ' + (x.lastDay ? '마지막 ' + fmtMD(dateOfDay(x.lastDay)) : '기록 없음') + '</span></div>' +
          '<button class="btn btn-line" data-act="manual" data-uid="' + esc(x.uid) + '" data-rid="' + esc(x.roster ? x.roster.id : '') + '" data-name="' + esc(x.name) + '">오늘 체크</button></div>';
      });
    }
    html += '</div></div><div class="cfoot">관리자가 대신 체크하면 교인 앱에도 읽은 것으로 표시됩니다.</div></section>';

    html += '</div><div class="colR">';

    /* 본인 확인 · 비밀번호 */
    var requirePw = A.admin.requirePw !== false;
    var mode = A.admin.pwMode === '1004' ? '1004' : 'phone4';
    html += '<section class="card"><div class="chd"><h3>본인 확인 · 비밀번호</h3></div><div class="cbody" style="padding-top:4px">' +
      '<div class="pwset"><div class="line"><div style="min-width:0;flex:1"><b>본인 확인 켜기</b>' +
      '<span>이름을 고른 뒤 비밀번호를 받습니다. 끄면 이름만으로 시작합니다.</span></div>' +
      '<span class="tgl' + (requirePw ? ' on' : '') + '" data-act="toggle-pw"></span></div>' +
      '<div class="line" style="display:block"><b style="display:block;margin-bottom:5px">처음 비밀번호</b>' +
      '<div class="opt' + (mode === 'phone4' ? ' on' : '') + '" data-act="pwmode" data-mode="phone4"><span class="rad"></span>' +
      '<div class="ot"><b>전화번호 뒤 4자리</b><span>가장 안전 · 본인이 바로 바꿀 수 있음</span></div><span class="chip gold">권장</span></div>' +
      '<div class="opt' + (mode === '1004' ? ' on' : '') + '" data-act="pwmode" data-mode="1004"><span class="rad"></span>' +
      '<div class="ot"><b>일괄 1004</b><span>전 교인 같은 번호 · 첫날 서로의 이름으로 들어갈 수 있음</span></div></div>' +
      '</div></div>' +
      '<div class="warn" style="margin-top:8px">' + ico('warn', 13) + '<span>비밀번호는 화면에 보이지 않고 해시로만 저장됩니다. 잊으면 아래에서 초기화해 주세요.</span></div>' +
      '</div></section>';

    /* 비밀번호 초기화 */
    html += '<section class="card"><div class="chd"><h3>비밀번호 초기화</h3><span class="right">' + (mode === '1004' ? '1004로' : '전화 뒤 4자리로') + ' 되돌림</span></div>' +
      '<div class="cbody" style="padding-top:4px">' +
      '<input class="inp" data-act="pw-q" placeholder="이름으로 찾기" value="' + esc(A.pwQ) + '" style="height:34px;font-size:calc(13px * var(--fs,1));margin-bottom:5px">' +
      '<div class="pw-list" style="max-height:230px;overflow:auto">';
    var pwList = rows.filter(function (x) { return x.roster; });
    if (!pwList.length) {
      html += '<div style="padding:10px 2px;font-size:calc(12px * var(--fs,1));color:var(--muted);font-weight:650">명부에 등록된 교인이 없습니다.</div>';
    } else {
      pwList.forEach(function (x) {
        var r = x.roster;
        html += '<div class="manual" data-name="' + esc(normName(x.name)) + '"><span class="av ' + avClass(x.name) + '">' + esc(firstName(x.name)) + '</span>' +
          '<div class="who"><b>' + esc(x.name) + ' <span style="font-weight:650;color:#98A0AC">' + esc(x.role || '직분 없음') + '</span></b>' +
          '<span>' + (r.pwDefault === false ? '비밀번호 바꿈' : (r.phone4 ? '처음 비밀번호 (전화 뒤 4자리)' : '처음 비밀번호 (1004)')) + '</span></div>' +
          '<button class="btn btn-line" data-act="reset-pw" data-id="' + esc(r.id) + '">초기화</button></div>';
      });
    }
    html += '</div></div><div class="cfoot"><button class="btn btn-line btn-sm" data-act="reset-all" style="height:26px;font-size:calc(12px * var(--fs,1))">전원 초기화</button> ' +
      '명부를 다시 올려도 이미 바꾼 비밀번호는 유지됩니다.</div></section>';

    html += '</div></div>';
    return html;
  }

  /* ---------------------------------------------------------------- 성경 퀴즈 문제은행 */
  function quizStats() {
    var B = window.BQ;
    if (!B || !B.bank) return { ready: false, base: 0, user: 0, cover: 0 };
    var base = (B.bank.bank || []).length, user = Math.max(0, ((B.bank.all || []).length) - base);
    var cover = 0, total = 0;
    if (A.plan && A.plan.length && B.ranges) {
      A.plan.forEach(function (p) {
        var rs = B.ranges(p);
        var hit = (B.bank.all || []).some(function (q) {
          for (var i = 0; i < rs.length; i++) if (q.b === rs[i].b && q.c >= rs[i].c1 && q.c <= rs[i].c2) return true;
          return false;
        });
        if (hit) cover++;
        total++;
      });
    }
    return { ready: true, base: base, user: user, cover: cover, days: total };
  }
  function viewQuiz() {
    var st = quizStats();
    var B = window.BQ || {};
    var userList = (B.bank && B.bank.custom) || [];
    var up = A.quizUpload;
    var html = '<div class="page-hd"><div><h1>성경 퀴즈 문제은행</h1>' +
      '<p>교인 앱의 오늘 퀴즈는 <b>그날 본문(책·장)</b>에 맞춰 최대 10문제가 나갑니다. 여기에 문제를 올리면 기본 문제은행과 합쳐 함께 씁니다.</p></div>' +
      '<div class="right"><button class="btn btn-line btn-sm" data-act="quiz-template">양식 내려받기</button></div></div>';

    html += '<div class="mini">' +
      '<div class="m"><span>기본 문제</span><b>' + st.base + '<i>문항</i></b></div>' +
      '<div class="m"><span>올린 문제</span><b>' + st.user + '<i>문항</i></b></div>' +
      '<div class="m hi"><span>본문 맞춤 커버리지</span><b>' + st.cover + '<i>/365일</i></b></div>' +
      '<div class="m"><span>본문 없이 복습으로</span><b>' + Math.max(0, 365 - st.cover) + '<i>일</i></b></div></div>';

    html += '<div class="grid"><div class="colL">';
    html += '<section class="card"><div class="chd"><h3>문제은행 파일 올리기</h3><span class="right">JSON · CSV · 엑셀에서 CSV로 저장</span></div>' +
      '<div class="cbody" style="padding-top:4px">' +
      '<div class="adn info">' + ico('info', 14) + '<span><b>성경 문제만</b> 넣어 주세요. 한 문항은 <b>책 · 장 · 성구 · 문제 · 보기 4개 · 정답 번호 · 해설</b>입니다. 양식을 내려받아 그대로 채우면 됩니다.</span></div>' +
      '<div class="drop" id="quizDrop">' + ico('upload', 22) + '<span><b>문제은행 파일을 여기에 끌어다 놓으세요.</b><br>' +
      (up ? esc(up.name) + ' · ' + up.n + '문항 읽음' : '엑셀(.xlsx) 양식 · 같은 머리글이면 열 순서는 달라도 됩니다') + '</span>' +
      '<button class="btn btn-gold btn-sm" data-act="quiz-pick">파일 고르기</button>' +
      '<input type="file" id="quizFile" accept=".xlsx,.xls,.json,.csv,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></div>' +
      '<div class="actions" style="margin-top:9px"><button class="btn btn-line" data-act="quiz-template">CSV 양식 내려받기</button>' +
      '<button class="btn btn-gold" data-act="quiz-save"' + (up && up.rows.length ? '' : ' disabled') + '>' + (up ? up.rows.length + '문항 저장하기' : '파일을 먼저 골라 주세요') + '</button></div>' +
      '<div class="cfoot" style="margin:12px -14px -14px;padding-left:14px;padding-right:14px">올린 문제는 이 방(bible2027/' + ROOM + ')의 quizBank에만 저장되어 같은 방의 교인 앱이 함께 씁니다. 기존에 올린 문제를 지우지 않고 이어 붙입니다.</div>' +
      '</div></section>';

    if (userList.length) {
      html += '<section class="card"><div class="chd"><h3>올린 문제</h3><span class="right">' + userList.length + '문항</span></div>' +
        '<div class="cbody" style="padding-top:4px"><div class="rlist" style="max-height:330px;overflow:auto">' +
        userList.slice(0, 60).map(function (q) {
          return '<div class="rrow2" style="grid-template-columns:minmax(0,1fr) 74px"><div class="rr-nm"><b>' + esc(q.q) + '</b><span>' + esc(q.b) + ' ' + (q.c || '') + '장 · ' + esc(q.r || '') + '</span></div>' +
            '<div class="rr-s"><b>정답 ' + (q.a + 1) + '번</b>' + esc((q.o && q.o[q.a]) || '') + '</div></div>';
        }).join('') + '</div>' +
        '<div class="actions" style="margin-top:8px"><button class="btn btn-line" data-act="quiz-clear">올린 문제 모두 지우기</button></div></div></section>';
    }
    html += '</div><div class="colR">';

    html += '<section class="card"><div class="chd"><h3>어떻게 출제되나</h3></div><div class="cbody" style="padding-top:2px">' +
      '<div class="sumrow"><span class="k">하루 퀴즈 배점</span><span class="v">200/365 = 0.5479점</span></div>' +
      '<div class="sumrow"><span class="k">2독 표시한 날</span><span class="v">그날 점수 × 2</span></div>' +
      '<div class="sumrow"><span class="k">읽기 · 묵상</span><span class="v">600 · 200점</span></div>' +
      '<div class="sumrow"><span class="k">1독 만점</span><span class="v g">1,000점</span></div>' +
      '<div class="cfoot" style="margin:10px -14px -14px;padding-left:14px;padding-right:14px">본문 문제가 모자라는 날은 <b>같은 책 → 같은 약속(구약·신약)</b> 순서로 복습 문제를 붙여 최대 10문제를 채웁니다. 문항 수가 적은 날은 그 문항만으로 하루 배점을 나누므로, 다 맞히면 하루 만점은 같습니다.</div></div></section>';

    html += '<section class="card"><div class="chd"><h3>본문 맞춤이 빈 날</h3><span class="right">여기에 문제를 채우면 좋습니다</span></div>' +
      '<div class="cbody" style="padding-top:4px"><div class="rlist" style="max-height:300px;overflow:auto">' +
      (A.plan.filter(function (p) {
        var rs = B.ranges ? B.ranges(p) : [];
        return !(B.bank && B.bank.all || []).some(function (q) {
          for (var i = 0; i < rs.length; i++) if (q.b === rs[i].b && q.c >= rs[i].c1 && q.c <= rs[i].c2) return true;
          return false;
        });
      }).slice(0, 24).map(function (p) {
        return '<div class="rrow2" style="grid-template-columns:minmax(0,1fr) 90px"><div class="rr-nm"><b>' + esc(p.label) + '</b><span>' + p.md + ' (' + p.wd + ')</span></div><div class="rr-s"><b>' + esc(p.title) + '</b></div></div>';
      }).join('') || '<div style="padding:10px 2px;font-size:calc(12px * var(--fs,1));color:var(--green,#3E6B38);font-weight:700">모든 날에 본문 문제가 있습니다.</div>') +
      '</div><div class="cfoot" style="margin:10px -14px -14px;padding-left:14px;padding-right:14px">앞 24일만 보입니다. 같은 책 복습 문제로 채워져 지금도 10문제는 나갑니다.</div></div></section>';
    html += '</div></div>';
    return html;
  }

  var QUIZ_HEAD = {
    book: ['책', '성경책', 'book'], ch: ['장', 'chapter', 'ch'],
    ref: ['성구', '구절', 'ref', 'reference'], q: ['문제', '질문', 'question', 'q'],
    a: ['정답', 'answer', 'a'], e: ['해설', '설명', 'explain', 'explanation', 'e']
  };
  function qHeadKey(h) {
    var n = String(h || '').replace(/\s+/g, '').toLowerCase();
    if (/^보기[1-6]$/.test(n)) return 'o' + n.slice(2);
    for (var k in QUIZ_HEAD) if (QUIZ_HEAD[k].indexOf(n) >= 0) return k;
    return '';
  }
  function quizRowsFromCSV(text) {
    var rows = parseCSV(text);
    if (rows.length < 2) return [];
    var head = rows[0].map(function (h) { return String(h).trim(); });
    var idx = {};
    head.forEach(function (h, i) { var k = qHeadKey(h); if (k) idx[k] = i; });
    var out = [];
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var o = [];
      for (var k = 1; k <= 4; k++) o.push(idx['o' + k] != null ? String(row[idx['o' + k]] || '').trim() : '');
      var ans = idx.a != null ? String(row[idx.a] || '').trim() : '';
      var aNum = +String(ans).replace(/[^0-9]/g, '') - 1;
      if (!(aNum >= 0 && aNum < 4) && o.indexOf(ans) >= 0) aNum = o.indexOf(ans);
      out.push({
        b: idx.book != null ? String(row[idx.book] || '').trim() : '',
        c: idx.ch != null ? String(row[idx.ch] || '').trim() : '',
        r: idx.ref != null ? String(row[idx.ref] || '').trim() : '',
        q: idx.q != null ? String(row[idx.q] || '').trim() : '',
        o: o, a: aNum, e: idx.e != null ? String(row[idx.e] || '').trim() : ''
      });
    }
    return out;
  }
  function quizRowsFromJSON(text) {
    var d = JSON.parse(text);
    var arr = Array.isArray(d) ? d : (d.questions || d.bank || []);
    return (arr || []).map(function (x) {
      var o = x.o || x.options || x['보기'] || [];
      if (!Array.isArray(o)) o = [];
      var a = x.a != null ? x.a : (x.answer != null ? x.answer : x['정답']);
      if (typeof a === 'string' && o.indexOf(a) >= 0) a = o.indexOf(a);
      return {
        b: x.b || x.book || x['성경책'] || '', c: x.c != null ? x.c : (x.ch || x.chapter || ''),
        r: x.r || x.ref || x['성구'] || '', q: x.q || x.question || x['문제'] || '',
        o: o.slice(0, 4), a: Math.round(+a || 0), e: x.e || x.explain || x['해설'] || ''
      };
    });
  }
  function handleQuizFile(file) {
    if (!file) return;
    var done = function (rows) {
      rows = rows.filter(function (r) { return r.q && r.b && Array.isArray(r.o) && r.o.filter(function (x) { return x; }).length >= 2; });
      if (!rows.length) { toast('문제를 찾지 못했습니다. 책·문제·보기 열을 확인해 주세요'); return; }
      A.quizUpload = { name: file.name, n: rows.length, rows: rows };
      render();
      toast(rows.length + '문항을 읽었습니다', true);
    };
    if (/\.(xlsx|xls)$/i.test(file.name) && window.XLSX) {
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var wb = window.XLSX.read(new Uint8Array(fr.result), { type: 'array' });
          var ws = wb.Sheets[wb.SheetNames[0]];
          done(userRowsFromAOA(window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false })));
        } catch (err) { toast('엑셀 파일을 읽지 못했습니다. 양식을 확인해 주세요'); }
      };
      fr.readAsArrayBuffer(file);
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var rows = [];
      try {
        rows = /\.json$/i.test(file.name) ? quizRowsFromJSON(reader.result) : quizRowsFromCSV(reader.result);
      } catch (err) { toast('파일을 읽지 못했습니다. 양식을 확인해 주세요'); return; }
      done(rows);
    };
    reader.readAsText(file, 'utf-8');
  }
  function downloadQuizTemplate() {
    var rows = [['창세기', 1, '창 1:1', '태초에 하나님이 지으신 것은?', '천지', '바다', '해와 달', '사람', 1, '창세기 1:1'],
      ['요한복음', 3, '요 3:16', '하나님이 세상을 이처럼 사랑하사 주신 것은?', '독생자', '천사', '율법', '땅', 1, '요한복음 3:16']];
    xlsxDownload(xlsxName('성경퀴즈-문제은행-양식'), [{
      name: '문제은행',
      header: ['책', '장', '성구', '문제', '보기1', '보기2', '보기3', '보기4', '정답', '해설'],
      widths: [14, 6, 12, 46, 16, 16, 16, 16, 6, 24],
      formats: { 1: 'int', 8: 'int' },
      rows: rows
    }]);
  }
  /* 엑셀 표(2차원 배열) → 문제은행 문항 */
  function userRowsFromAOA(aoa) { return quizRowsFromAOA(aoa); }
  function quizRowsFromAOA(aoa) {
    if (!aoa || aoa.length < 2) return [];
    var head = (aoa[0] || []).map(function (h) { return String(h).trim(); });
    var idx = {};
    head.forEach(function (h, i) { var k = qHeadKey(h); if (k) idx[k] = i; });
    var out = [];
    for (var r = 1; r < aoa.length; r++) {
      var row = aoa[r] || [];
      var cell = function (k) { return idx[k] != null ? String(row[idx[k]] == null ? '' : row[idx[k]]).trim() : ''; };
      var o = [cell('o1'), cell('o2'), cell('o3'), cell('o4')];
      var ans = cell('a');
      var aNum = +String(ans).replace(/[^0-9]/g, '') - 1;
      if (!(aNum >= 0 && aNum < 4) && o.indexOf(ans) >= 0) aNum = o.indexOf(ans);
      out.push({ b: cell('book'), c: cell('ch'), r: cell('ref'), q: cell('q'), o: o, a: aNum, e: cell('e') });
    }
    return out;
  }

  /* ---------- 설정 ---------- */
  function viewSettings() {
    var c = resetCounts();
    var fs = A.fsPreview || fontSizeOf();
    var html = '<div class="page-hd"><div><h1>설정</h1>' +
      '<p>참석자 화면 글자 크기를 정하고, 한 해가 끝나면 기록을 초기화합니다.</p></div></div>';

    /* 글자 크기 */
    html += '<section class="card" style="margin-bottom:9px"><div class="chd"><h3>참석자 화면 글자 크기</h3>' +
      '<span class="right">관리자가 정하면 참석자 화면에 그대로 적용됩니다</span></div><div class="cbody" style="padding-top:6px">' +
      '<div class="fsseg">' + ['s', 'm', 'l'].map(function (k) {
        return '<button class="fsbtn' + (fs === k ? ' on' : '') + '" data-act="fs" data-fs="' + k + '">' +
          '<b>' + FS_LABEL[k] + '</b><span>' + FS_NOTE[k] + '</span></button>';
      }).join('') + '</div>' +
      '<div class="fsprev" aria-hidden="true"><div class="fp-k">참석자 화면 미리보기</div>' +
      '<div class="fp-r"><b>김은혜</b><span>청년부 · 12일 · 132장</span></div>' +
      '<div class="fp-r"><b>이서연</b><span>권사 · 9일 · 104장</span></div>' +
      '<div class="fp-n">글자 크기 미리보기 · 지금 고른 크기로 참석자 화면이 보입니다</div></div>' +
      '<div class="cfoot" style="margin:10px -14px -14px;padding-left:14px;padding-right:14px">참석자가 자기 기기에서 따로 고른 크기가 있으면 그쪽이 우선입니다. 아무것도 고르지 않은 기기는 여기서 정한 크기로 봅니다.</div>' +
      '</div></section>';

    /* 내려받기 */
    html += '<section class="card" style="margin-bottom:9px"><div class="chd"><h3>엑셀로 내려받기</h3><span class="right">두 번 누르면 엑셀이 열립니다</span></div>' +
      '<div class="cbody" style="padding-top:4px"><div class="actions" style="margin:0">' +
      '<button class="btn btn-line" data-act="export-roster">명부·진도 내려받기</button>' +
      '<button class="btn btn-line" data-act="export-scores">점수·독수 내려받기</button></div>' +
      '<div class="cfoot" style="margin:10px -14px -14px;padding-left:14px;padding-right:14px">명부·읽기 체크·점수·독수·공개 묵상이 시트로 나뉘어 담깁니다. 비공개 묵상은 보안 규칙상 관리자도 내려받을 수 없습니다.</div>' +
      '</div></section>';

    /* 뺀 사람 */
    var rm = removedList();
    if (rm.length) {
      html += '<section class="card" style="margin-bottom:9px"><div class="chd"><h3>뺀 사람</h3>' +
        '<span class="right">' + rm.length + '명 · 잘못 뺐으면 되돌릴 수 있습니다</span></div>' +
        '<div class="cbody" style="padding-top:4px"><div class="rlist" style="max-height:230px;overflow:auto">' +
        rm.slice().reverse().map(function (x, i) {
          return '<div class="rrow2" style="grid-template-columns:minmax(0,1fr) 74px">' +
            '<div class="rr-nm"><b>' + esc(x.name || '이름 없음') + '</b><span>' + String(x.at || '').slice(0, 10) + ' 뺌</span></div>' +
            '<div class="rr-s"><button class="btn btn-line" data-act="unremove" data-i="' + (rm.length - 1 - i) + '">되돌리기</button></div></div>';
        }).join('') + '</div>' +
        '<div class="cfoot" style="margin:10px -14px -14px;padding-left:14px;padding-right:14px">되돌리면 다시 명부·함께·순위에 나옵니다. 지운 기록 자체는 돌아오지 않습니다(참가자 문서는 그대로 남아 있어 그 기기 기록은 다시 보입니다).</div>' +
        '</div></section>';
    }

    /* 연도 초기화 */
    html += '<section class="card resetcard"><div class="chd"><h3>' + esc(c.year) + '년 연도 초기화</h3>' +
      '<span class="right">한 해가 끝나면 한 번</span></div><div class="cbody" style="padding-top:6px">' +
      '<div class="mini" style="margin-bottom:8px">' +
      '<div class="m"><span>참석자</span><b>' + c.people + '<i>명</i></b></div>' +
      '<div class="m"><span>읽기 체크</span><b>' + c.checks + '<i>건</i></b></div>' +
      '<div class="m"><span>공개 묵상</span><b>' + c.meds + '<i>편</i></b></div>' +
      '<div class="m"><span>퀴즈</span><b>' + c.quiz + '<i>건</i></b></div></div>' +
      '<div class="warn">' + ico('warn', 13) + '<span>초기화하면 <b>' + esc(c.year) + '년 기록 ' + c.people + '명분</b>이 화면과 집계에서 모두 사라집니다. ' +
      '명부·읽기 체크·묵상·점수·독수·퀴즈가 함께 비워지고, 성도들은 <b>' + esc(c.next.slice(0, 4)) + '년 1월 1일</b>부터 다시 등록해 새로 시작합니다. 되돌릴 수 없습니다.</span></div>' +
      '<div class="actions" style="margin-top:10px"><button class="btn btn-line" data-act="export-backup">초기화 전 백업 (엑셀)</button>' +
      '<button class="btn btn-danger" data-act="reset-open">연도 초기화</button></div>' +
      '</div></section>';
    return html;
  }
  function sheetReset(step) {
    A.reset = { step: step || 1 };
    if (step === 2) return openResetStep2();
    var c = resetCounts();
    openSheet('<div class="sh-top"><div><h2>연도 초기화</h2><p><b>' + esc(c.year) + '년 기록 ' + c.people + '명분</b>이 모두 사라집니다. 되돌릴 수 없습니다.</p></div>' +
      '<button class="x" data-act="sheet-close">' + ico('close', 14) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="sumrow"><span class="k">참석자</span><span class="v">' + c.people + '명 (명부 ' + c.roster + '명)</span></div>' +
      '<div class="sumrow"><span class="k">읽기 체크</span><span class="v">' + c.checks + '건</span></div>' +
      '<div class="sumrow"><span class="k">공개 묵상</span><span class="v">' + c.meds + '편</span></div>' +
      '<div class="sumrow"><span class="k">퀴즈 기록</span><span class="v">' + c.quiz + '건</span></div>' +
      '<div class="sumrow"><span class="k">점수·독수</span><span class="v">모두 지움</span></div>' +
      '<div class="sumrow"><span class="k">새 시작</span><span class="v g">' + esc(c.next.slice(0, 4)) + '년 1월 1일</span></div>' +
      '<div class="warn" style="margin-top:9px">' + ico('warn', 13) + '<span>먼저 백업을 내려받으시길 권합니다. 지난해 기록은 백업 파일에만 남습니다.</span></div>' +
      '<div class="actions" style="margin-top:9px"><button class="btn btn-line" data-act="export-backup">백업 내려받기 (엑셀)</button></div>' +
      '<div class="sheet-note">백업 없이도 진행할 수 있지만, 되돌릴 수 없으니 한 번 내려받아 두시길 권합니다.</div>' +
      '</div><div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
      '<button class="btn btn-danger" data-act="reset-next">백업 확인 · 계속</button></div>');
  }
  function openResetStep2() {
    var c = resetCounts();
    openSheet('<div class="sh-top"><div><h2>마지막 확인</h2><p><b>' + esc(c.year) + '년 기록 ' + c.people + '명분</b>이 모두 사라집니다. 되돌릴 수 없습니다.</p></div>' +
      '<button class="x" data-act="sheet-close">' + ico('close', 14) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="field"><label>관리자 암호</label><input class="inp" id="rsPw" type="password" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="관리자 암호"></div>' +
      '<div class="field"><label>확인 글자 — <b>초기화</b> 라고 적어 주세요</label><input class="inp" id="rsWord" placeholder="초기화" autocomplete="off"></div>' +
      '<div class="warn">' + ico('warn', 13) + '<span>누르는 즉시 지워집니다. 초기화 뒤에는 성도들이 <b>' + esc(c.next.slice(0, 4)) + '년</b> 등록 화면에서 이름을 다시 적고 시작합니다.</span></div>' +
      '<div class="actions" style="margin-top:9px"><button class="btn btn-line" data-act="reset-back">이전</button>' +
      '<button class="btn btn-danger" data-act="reset-go" id="rsGo" disabled>초기화 실행</button></div>' +
      '</div><div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button></div>');
    var w = $('#rsWord');
    if (w) {
      var en = function () {
        var b = $('#rsGo'); if (!b) return;
        var okWord = String($('#rsWord') ? $('#rsWord').value : '').trim() === '초기화';
        var okPw = String($('#rsPw') ? $('#rsPw').value : '').trim().length >= 4;
        b.disabled = !(okWord && okPw);
      };
      w.addEventListener('input', en);
      var p = $('#rsPw'); if (p) p.addEventListener('input', en);
      w.focus();
    }
  }

  /* ---------------------------------------------------------------- 시트 */
  function openSheet(html) {
    var w = $('#sheetWrap'), s = $('#sheet');
    s.innerHTML = html; w.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    var w = $('#sheetWrap'); if (w) w.hidden = true;
    var s = $('#sheet'); if (s) s.innerHTML = '';
    document.body.style.overflow = 'hidden';
    A.editing = null;
  }
  function roleField(id, val) {
    return '<input class="inp" id="' + id + '" list="roleList" value="' + esc(val || '') + '" placeholder="예: 장로 · 청년부">' +
      '<div class="tagrow" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:6px">' +
      ROLE_SUGGEST.map(function (r) { return '<button type="button" class="chip" data-act="role-pick" data-field="' + id + '" data-role="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') +
      '</div>';
  }
  function sheetEdit(id) {
    var r = A.roster.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    A.editing = id;
    openSheet('<div class="sh-top"><div><h2>교인 정보 수정</h2><p>직분은 직접 입력해도 됩니다. 목록에 없는 직분도 저장됩니다.</p></div>' +
      '<button class="x" data-act="sheet-close">' + ico('close', 14) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="field"><label>이름</label><input class="inp" id="edName" value="' + esc(r.name) + '"></div>' +
      '<div class="field"><label>직분</label>' + roleField('edRole', r.role) + '</div>' +
      '<div class="field"><label>전화번호 뒤 4자리 <span style="color:var(--muted-2);font-weight:600">(비밀번호 초기값)</span></label>' +
      '<input class="inp" id="edPhone" inputmode="numeric" maxlength="4" value="' + esc(r.phone4 || '') + '"></div>' +
      '<div class="field"><label>생년월일</label><input class="inp" id="edBirth" value="' + esc(r.birth || '') + '" placeholder="YYYY-MM-DD"></div>' +
      '<div class="field"><label>비고</label><input class="inp" id="edNote" value="' + esc(r.note || '') + '"></div>' +
      '</div>' +
      '<div class="sh-foot"><button class="btn btn-line" data-act="del" data-id="' + esc(r.id) + '" style="color:#8E4527;border-color:#EBCDBD;background:#FDF3EE;flex:0 0 auto">명부에서 빼기</button>' +
      '<button class="btn btn-gold" data-act="save-edit" data-id="' + esc(r.id) + '">저장</button></div>');
  }
  function sheetAdd() {
    A.addOpen = true;
    openSheet('<div class="sh-top"><div><h2>교인 직접 추가</h2><p>명부에 한 사람을 더합니다.</p></div>' +
      '<button class="x" data-act="sheet-close">' + ico('close', 14) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="field"><label>이름</label><input class="inp" id="adName" placeholder="예: 홍길동"></div>' +
      '<div class="field"><label>직분</label>' + roleField('adRole', '') + '</div>' +
      '<div class="field"><label>전화번호 뒤 4자리</label><input class="inp" id="adPhone" inputmode="numeric" maxlength="4" placeholder="010-0000-0000의 뒤 4자리"></div>' +
      '<div class="field"><label>생년월일</label><input class="inp" id="adBirth" placeholder="YYYY-MM-DD"></div>' +
      '</div><div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
      '<button class="btn btn-gold" data-act="save-add">명부에 추가</button></div>');
  }
  function sheetAdminPw() {
    openSheet('<div class="sh-top"><div><h2>관리자 암호 변경</h2><p>4자리 숫자로 정해 주세요. 변경 이력은 저장하지 않습니다.</p></div>' +
      '<button class="x" data-act="sheet-close">' + ico('close', 14) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="field"><label>지금 암호</label><input class="inp" id="pwCur" type="password" inputmode="numeric" maxlength="6"></div>' +
      '<div class="field"><label>새 암호 (4자리)</label><input class="inp" id="pwNew" type="password" inputmode="numeric" maxlength="4"></div>' +
      '<div class="field"><label>새 암호 확인</label><input class="inp" id="pwNew2" type="password" inputmode="numeric" maxlength="4"></div>' +
      '<div class="sheet-note">잊으셨다면 이 화면을 만든 사람에게 초기값을 확인해 주세요. 초기값은 화면에 표시하지 않습니다.</div>' +
      '</div><div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
      '<button class="btn btn-gold" data-act="save-admin-pw">저장</button></div>');
  }
  function confirmSheet(title, desc, actLabel, act, danger) {
    openSheet('<div class="sh-top"><div><h2>' + esc(title) + '</h2><p>' + desc + '</p></div>' +
      '<button class="x" data-act="sheet-close">' + ico('close', 14) + '</button></div>' +
      '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
      '<button class="btn ' + (danger ? '' : 'btn-gold') + '" data-act="' + act + '"' + (danger ? ' style="background:#F6E6DD;border:1px solid #E0B9A6;color:#8E4527"' : '') + '>' + esc(actLabel) + '</button></div>');
  }

  /* ---------------------------------------------------------------- CSV */
  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, '');
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c === '\r') { }
      else cell += c;
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  }
  var HEAD = {
    name: ['이름', '성명', '교인명', '성함', 'name'],
    phone: ['전화번호', '휴대폰번호', '휴대전화', '휴대폰', '핸드폰', '전화', '연락처', 'phone', 'mobile', 'tel'],
    birth: ['생년월일', '생일', '출생일', 'birth', 'birthday'],
    role: ['직분', '직책', '직급', '직위', 'role'],
    note: ['비고', '메모', 'note'],
    seq: ['번호', '순번', '연번', 'no']
  };
  var HEAD_ORDER = ['name', 'phone', 'birth', 'role', 'note', 'seq'];
  function headNorm(s) {
    return String(s == null ? '' : s)
      .replace(/[\s\u00a0()\[\]{}\/\\·ㆍ,.\-_*:]/g, '')
      .toLowerCase();
  }
  function headKey(h) {
    var n = headNorm(h);
    if (!n) return '';
    if (n.indexOf('주민') >= 0) return '';
    for (var a = 0; a < HEAD_ORDER.length; a++) {
      var k = HEAD_ORDER[a], list = HEAD[k];
      for (var i = 0; i < list.length; i++) if (headNorm(list[i]) === n) return k;
    }
    /* ‘연락처(휴대폰)’, ‘이름(성명)’처럼 괄호·군더더기가 붙은 머리글 */
    for (var b = 0; b < HEAD_ORDER.length; b++) {
      var k2 = HEAD_ORDER[b], list2 = HEAD[k2];
      if (k2 === 'seq') continue;
      for (var j = 0; j < list2.length; j++) {
        var alias = headNorm(list2[j]);
        if (alias.length >= 2 && (n.indexOf(alias) >= 0 || (n.length >= 2 && alias.indexOf(n) >= 0))) return k2;
      }
    }
    return '';
  }
  function phone4(v) {
    var d = String(v || '').replace(/[^0-9]/g, '');
    if (!d) return '';
    if (d.length < 4) return '';
    return d.slice(-4);
  }
  function birthOf(v) {
    var d = String(v || '').trim(); if (!d) return '';
    var m = d.match(/(\d{4})[.\-\/년 ]*(\d{1,2})[.\-\/월 ]*(\d{1,2})/);
    if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    m = d.match(/^(\d{2})(\d{2})(\d{2})$/);
    if (m) { var yy = +m[1]; yy += yy > 30 ? 1900 : 2000; return yy + '-' + m[2] + '-' + m[3]; }
    m = d.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    return d;
  }
  /* 파일 하나를 표(행 배열)로 읽는다 — 엑셀(.xlsx/.xls)은 첫 시트, CSV는 그대로 */
  function cellText(v) {
    if (v == null) return '';
    if (v instanceof Date) return iso(v);
    if (typeof v === 'number') return isFinite(v) ? String(v) : '';
    return String(v).trim();
  }
  function rowsFromAOA(aoa) {
    return (aoa || []).map(function (r) {
      var row = (r || []).map(cellText);
      while (row.length && row[row.length - 1] === '') row.pop();
      return row;
    }).filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  }
  function readSheet(file) {
    return new Promise(function (resolve, reject) {
      var name = String(file.name || '').toLowerCase();
      var isExcel = /\.(xlsx|xls)$/.test(name) || /sheet|excel/.test(String(file.type || '').toLowerCase());
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('파일을 읽지 못했습니다')); };
      if (isExcel) {
        if (typeof XLSX === 'undefined') { reject(new Error('엑셀 읽기 부품을 불러오지 못했습니다. 화면을 새로 고친 뒤 다시 해 주세요')); return; }
        reader.onload = function () {
          try {
            var wb = XLSX.read(new Uint8Array(reader.result), { type: 'array', cellDates: true });
            var ws = wb.Sheets[wb.SheetNames[0]];
            if (!ws) { reject(new Error('읽을 시트가 없습니다')); return; }
            resolve(rowsFromAOA(XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: false })));
          } catch (err) { reject(new Error('엑셀 파일을 읽지 못했습니다. 파일이 열리는지 확인해 주세요')); }
        };
        reader.readAsArrayBuffer(file);
      } else {
        reader.onload = function () { resolve(parseCSV(reader.result)); };
        reader.readAsText(file, 'utf-8');
      }
    });
  }
  /* 첫 줄이 ‘○○년 교인 명부’ 같은 제목 행이면 건너뛰고 머리글 줄을 찾는다 */
  function findHeaderRow(rows) {
    var limit = Math.min(rows.length, 6);
    for (var i = 0; i < limit; i++) {
      var keys = (rows[i] || []).map(headKey).filter(Boolean);
      if (keys.indexOf('name') >= 0 && keys.length >= 2) return i;
    }
    for (var j = 0; j < limit; j++) {
      if ((rows[j] || []).map(headKey).filter(Boolean).length >= 3) return j;
    }
    return 0;
  }
  function handleFile(file) {
    if (!file) return;
    readSheet(file).then(function (rows) {
      if (rows.length < 2) { toast('읽을 내용이 없습니다. 첫 줄이 머리글인지 확인해 주세요'); return; }
      var hIdx = findHeaderRow(rows);
      var headers = (rows[hIdx] || []).map(function (h) { return String(h).trim(); });
      var map = {}, mapIdx = {};
      headers.forEach(function (h, i) {
        var k = headKey(h);
        if (k && !mapIdx[k]) { mapIdx[k] = i; map[h] = k; }
      });
      var issues = [], parsed = [], seen = {};
      var newN = 0, updN = 0, skipN = 0, exampleN = 0;
      var hasName = mapIdx.name != null;
      if (hIdx > 0) {
        issues.push({ t: 'i', h: '앞의 ' + hIdx + '줄은 제목으로 보고 건너뛰였습니다', d: '머리글은 ' + (hIdx + 1) + '번째 줄입니다.' });
      }
      if (!hasName) {
        issues.push({ t: 'w', h: '머리글에 ‘이름’ 열이 없습니다', d: '첫 줄에 이름 머리글이 있어야 합니다. 양식을 내려받아 확인해 주세요.' });
      }
      for (var r = hIdx + 1; r < rows.length; r++) {
        var row = rows[r];
        if (row && row.some(function (c) { return String(c).indexOf('예시입니다') >= 0; })) { exampleN++; continue; }
        var name = String(row[mapIdx.name] == null ? '' : row[mapIdx.name]).trim();
        if (!name) { skipN++; issues.push({ t: 'w', h: (r + 1) + '행 — 이름이 없습니다', d: '이 줄은 등록에서 뺍니다.' }); continue; }
        var role = mapIdx.role != null ? String(row[mapIdx.role] || '').trim() : '';
        var phone = mapIdx.phone != null ? String(row[mapIdx.phone] || '').trim() : '';
        var p4 = phone4(phone);
        if (phone && !p4) { skipN++; issues.push({ t: 'w', h: '전화번호 형식이 아닙니다 — ' + name, d: '‘' + phone + '’ · 고친 뒤 다시 올려 주세요.' }); continue; }
        if (!phone) issues.push({ t: 'i', h: '전화번호가 없습니다 — ' + name, d: '처음 비밀번호가 1004가 됩니다. 나중에 수정에서 채울 수 있습니다.' });
        var key = normName(name) + '|' + p4;
        if (seen[key]) { skipN++; issues.push({ t: 'i', h: '같은 이름·전화번호가 두 번 있습니다 — ' + name, d: '앞줄만 등록합니다.' }); continue; }
        seen[key] = 1;
        var rec = {
          name: name.slice(0, 20), role: role.slice(0, 20), phone4: p4,
          birth: mapIdx.birth != null ? birthOf(row[mapIdx.birth]) : '',
          note: mapIdx.note != null ? String(row[mapIdx.note] || '').trim().slice(0, 60) : '',
          seq: mapIdx.seq != null ? String(row[mapIdx.seq] || '').trim() : String(r)
        };
        var exists = A.roster.some(function (x) { return normName(x.name) === normName(rec.name) && (x.phone4 || '') === (rec.phone4 || ''); });
        var sameName = A.roster.filter(function (x) { return normName(x.name) === normName(rec.name); });
        if (!exists && sameName.length && rec.phone4 && sameName[0].phone4 !== rec.phone4) {
          issues.push({ t: 'i', h: '같은 이름이 이미 있습니다 — ' + rec.name, d: '전화번호가 달라 동명이인으로 따로 등록합니다.' });
        }
        if (exists) updN++; else newN++;
        parsed.push(rec);
      }
      if (!parsed.length && exampleN) {
        issues.push({ t: 'i', h: '예시 줄 ' + exampleN + '개만 있습니다', d: '양식의 예시(홍길동)를 지우고 실제 명부를 넣어 주세요.' });
      }
      A.upload = {
        name: file.name, sizeText: (file.size > 1024 ? Math.round(file.size / 1024) + 'KB' : file.size + 'B'),
        headers: headers, map: map, mapIdx: mapIdx, rowCount: Math.max(0, rows.length - 1 - hIdx - exampleN),
        parsed: parsed, issues: issues, newN: newN, updN: updN, skipN: skipN, mode: 'keep'
      };
      render();
      toast(parsed.length + '명을 읽었습니다' + (exampleN ? ' (예시 ' + exampleN + '줄 건너뜀)' : ''), true);
    }).catch(function (err) {
      toast((err && err.message) ? err.message : '파일을 읽지 못했습니다');
    });
  }
  function downloadTemplate() {
    var header = ['이름', '전화번호', '생년월일', '직분', '비고'];
    var rows = [
      ['홍길동', '010-1234-5678', '1980-01-01', '장로', '예시입니다. 지우고 쓰세요'],
      ['김은혜', '010-1111-2222', '1995-03-15', '청년부', '예시입니다. 지우고 쓰세요']
    ];
    if (window.ExcelTemplate) {
      window.ExcelTemplate.download('교인명부-양식.xlsx', {
        sheets: [{ name: '교인명부', header: header, rows: rows, widths: [12, 16, 14, 10, 30] }]
      });
      toast('엑셀 양식을 내려받았습니다', true);
      return;
    }
    downloadTemplateCSV();
  }
  function downloadTemplateCSV() {
    var rows = [['이름', '전화번호', '생년월일', '직분', '비고'],
      ['홍길동', '010-1234-5678', '1980-01-01', '장로', '예시입니다. 지우고 쓰세요'],
      ['김은혜', '010-1111-2222', '1995-03-15', '청년부', '예시입니다. 지우고 쓰세요']];
    var csv = '\uFEFF' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = '교인명부-양식.csv';
    document.body.appendChild(a); a.click(); a.remove();
    toast('CSV 양식을 내려받았습니다');
  }
  function register() {
    var up = A.upload;
    if (!up || !up.parsed.length || A.busy) return;
    A.busy = true;
    var mode = up.mode === 'reset' ? 'reset' : 'keep';
    var arr = A.roster.slice();
    var now = nowISO();
    var adds = [], ups = [];
    up.parsed.forEach(function (rec) {
      var hit = -1;
      for (var i = 0; i < arr.length; i++) {
        if (normName(arr[i].name) === normName(rec.name) && (arr[i].phone4 || '') === (rec.phone4 || '')) { hit = i; break; }
      }
      if (hit >= 0) ups.push({ i: hit, rec: rec }); else adds.push(rec);
    });
    Promise.all(adds.map(function (rec) {
      var seed = mode === 'reset' ? '1004' : (rec.phone4 || '1004');
      return sha256(seed).then(function (pwh) {
        return { id: uid('r'), name: rec.name, role: rec.role, phone4: rec.phone4, birth: rec.birth, note: rec.note, seq: rec.seq,
          addedAt: now, updatedAt: now, pwh: pwh, pwDefault: true };
      });
    })).then(function (created) {
      var out = arr.concat(created);
      ups.forEach(function (u) {
        var r = out[u.i];
        r.role = u.rec.role || r.role;
        r.birth = u.rec.birth || r.birth;
        r.note = u.rec.note || r.note;
        r.phone4 = u.rec.phone4 || r.phone4;
        r.updatedAt = now;
      });
      var adm = Object.assign({}, A.admin, { updatedAt: now });
      if (mode === 'reset') adm.resetAt = now;
      return saveField('roster', out).then(function () { return saveField('admin', adm); }).then(function () { return out; });
    }).then(function (out) {
      A.roster = out;
      A.busy = false;
      A.upload = null;
      toast(up.newN + up.updN + '명 등록했습니다', true);
      routeTo('board');
    }).catch(function () {
      A.busy = false;
      toast('저장하지 못했습니다. 연결을 확인해 주세요');
    });
  }

  /* ---------------------------------------------------------------- 동작 */
  function openAdmin() {
    $('#gate').hidden = true;
    $('#adminRoot').hidden = false;
    var h = (location.hash || '').replace('#', '');
    if (['board', 'upload', 'quiz', 'manage'].indexOf(h) >= 0) A.route = h;
    render();
  }
  /* 관리자 암호는 Firestore에서 먼저 읽어야 대조할 수 있습니다.
     아직 못 읽었으면 잠깐 기다렸다가 확인합니다(초기값으로 잘못 통과하지 않도록). */
  function waitAdmin() {
    if (A.adminLoaded) return Promise.resolve();
    if (!A._adminPromise) {
      A._adminPromise = new Promise(function (res) {
        A._adminRes = res;
        setTimeout(function () { if (!A.adminLoaded && A._adminRes) { A._adminRes = null; res(); } }, 5000);
      });
    }
    return A._adminPromise;
  }
  function doLogin(pw) {
    if (Date.now() < A.lockUntil) { gateMsg('잠시 뒤 다시 시도해 주세요'); return; }
    pw = String(pw || '').trim();
    if (!pw) { gateMsg('암호를 입력해 주세요'); return; }
    gateMsg('확인 중…');
    waitAdmin().then(function () { checkAndEnter(pw); });
  }
  function checkAndEnter(pw) {
    var stored = A.admin && A.admin.pwh;
    sha256(pw).then(function (h) {
      var ok = stored ? (h && h === stored) : (pw === DEFAULT_PW);
      if (ok) {
        A.tries = 0;
        try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) {}
        gateMsg('', true);
        openAdmin();
      } else {
        A.tries++;
        if (A.tries >= 5) {
          A.lockUntil = Date.now() + 60000; A.tries = 0;
          var left = 60;
          gateMsg('5회 틀렸습니다. ' + left + '초 뒤 다시 시도해 주세요');
          var iv = setInterval(function () {
            left--;
            if (left <= 0) { clearInterval(iv); gateMsg('다시 시도해 주세요'); return; }
            gateMsg('5회 틀렸습니다. ' + left + '초 뒤 다시 시도해 주세요');
          }, 1000);
        } else gateMsg('암호가 맞지 않습니다 (' + A.tries + '/5)');
      }
    });
  }
  function gateMsg(t, ok) {
    var el = $('#gateMsg'); if (!el) return;
    el.textContent = t || ''; el.className = 'gate-msg' + (ok ? ' ok' : '');
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act],[data-route]');
    if (!t) { if (e.target.id === 'sheetDim') closeSheet(); return; }
    var act = t.getAttribute('data-act');
    if (!act && t.getAttribute('data-route')) {
      routeTo(t.getAttribute('data-route')); return;
    }
    var id = t.getAttribute('data-id');

    if (act === 'sheet-close') { closeSheet(); return; }
    if (act === 'export-roster') { exportRoster(); return; }
    if (act === 'export-scores') { exportScores(); return; }
    if (act === 'export-backup') { exportResetBackup(); return; }
    if (act === 'sel-all') {
      var vis = people().filter(function (x) {
        if (A.missOnly && x.week > 0) return false;
        if (A.role && normName(x.role) !== normName(A.role)) return false;
        if (A.q && normName(x.name).indexOf(normName(A.q)) < 0) return false;
        return true;
      });
      var allOn = vis.length && vis.every(function (x) { return A.selected[x.key]; });
      A.selected = {};
      if (!allOn) vis.forEach(function (x) { A.selected[x.key] = true; });
      render(); return;
    }
    if (act === 'remove-selected') {
      var pick = selectedPeople();
      if (!pick.length) { toast('먼저 뺄 사람을 골라 주세요'); return; }
      A.pendingRemove = pick;
      confirmSheet('선택한 ' + pick.length + '명을 뺄까요?',
        esc(pick.map(function (x) { return x.name; }).join(', ')) + ' 님을 명부에서 뺍니다.<br>기록도 함께 사라지며 되돌릴 수 없습니다.<br>다시 등록하면 새 사람으로 들어올 수는 있습니다.',
        '선택한 ' + pick.length + '명 빼기', 'remove-do', true);
      return;
    }
    if (act === 'remove') {
      var one = personByKey(t.getAttribute('data-key'));
      if (!one) return;
      A.pendingRemove = [one];
      confirmSheet(esc(one.name) + ' 님을 뺄까요?',
        esc(one.name) + ' 님을 명부에서 뺍니다.<br>기록도 함께 사라지며 되돌릴 수 없습니다.<br>다시 등록하면 새 사람으로 들어올 수는 있습니다.',
        '명부에서 빼기', 'remove-do', true);
      return;
    }
    if (act === 'remove-do') {
      var list = A.pendingRemove || [];
      A.pendingRemove = null;
      removeEntries(list);
      return;
    }
    if (act === 'row-open') {
      var p1 = personByKey(t.getAttribute('data-key'));
      if (!p1) return;
      if (p1.roster) { sheetEdit(p1.roster.id); return; }
      A.pendingRemove = [p1];
      openSheet('<div class="sh-top"><div><h2>' + esc(p1.name) + '</h2><p>앱으로 들어온 참석자입니다 · 명부에는 없습니다</p></div>' +
        '<button class="x" data-act="sheet-close">' + ico('close', 14) + '</button></div>' +
        '<div class="sh-body"><div class="sumrow"><span class="k">직분</span><span class="v">' + esc(p1.role || '—') + '</span></div>' +
        '<div class="sumrow"><span class="k">완료</span><span class="v">' + p1.days + '일 · ' + p1.chapters.toLocaleString('ko-KR') + '장</span></div>' +
        '<div class="sumrow"><span class="k">점수</span><span class="v">' + fmt1(scoreOf(p1)) + '점</span></div>' +
        '<div class="sumrow"><span class="k">독수</span><span class="v">' + (p1.rounds || 1) + '독</span></div>' +
        '<div class="sheet-note">이 사람을 빼면 함께 탭·인원·순위에서도 사라집니다. 앱에서 다시 등록하면 새 사람으로 들어옵니다.</div></div>' +
        '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">닫기</button>' +
        '<button class="btn" style="background:#F6E6DD;border:1px solid #E0B9A6;color:#8E4527" data-act="remove">빼기</button></div>');
      return;
    }
    if (act === 'fs') {
      var fv = t.getAttribute('data-fs');
      A.fsPreview = fv;
      applyFontScale();
      var adm = Object.assign({}, A.admin, { fontSize: fv, updatedAt: nowISO() });
      saveField('admin', adm).then(function () {
        A.admin = adm; A.fsPreview = '';
        render();
        toast('참석자 화면 글자 크기를 ‘' + FS_LABEL[fv] + '’로 바꿨습니다 · 참석자 화면에 적용되었습니다', true);
      }).catch(function () { A.fsPreview = ''; applyFontScale(); render(); toast('저장하지 못했습니다'); });
      render();
      return;
    }
    if (act === 'unremove') {
      var idx = +t.getAttribute('data-i');
      var list2 = removedList().slice();
      if (!(idx >= 0 && idx < list2.length)) return;
      var gone = list2.splice(idx, 1)[0];
      var adm5 = Object.assign({}, A.admin, { removed: list2, updatedAt: nowISO() });
      var jobs = [saveField('admin', adm5)];
      if (gone && gone.r && gone.r.id && !A.roster.some(function (r) { return r.id === gone.r.id; })) {
        var back = A.roster.concat([gone.r]);
        jobs.push(saveField('roster', back));
      }
      Promise.all(jobs).then(function () {
        A.admin = adm5;
        if (gone && gone.r && gone.r.id && !A.roster.some(function (r) { return r.id === gone.r.id; })) A.roster = A.roster.concat([gone.r]);
        render();
        toast((gone && gone.name ? gone.name + ' 님을' : '뺀 사람을') + ' 되돌렸습니다', true);
      }).catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'reset-open') { sheetReset(1); return; }
    if (act === 'reset-next') { sheetReset(2); return; }
    if (act === 'reset-back') { sheetReset(1); return; }
    if (act === 'reset-go') {
      doYearReset(($('#rsPw') || {}).value, ($('#rsWord') || {}).value);
      return;
    }
    if (act === 'q') return;
    if (act === 'role') { A.role = t.getAttribute('data-role') || ''; A.dirty = true; render(); return; }
    if (act === 'miss') { A.missOnly = !A.missOnly; render(); return; }
    if (act === 'mode') { if (A.upload) { A.upload.mode = t.getAttribute('data-mode'); render(); } return; }
    if (act === 'cancel') { A.upload = null; render(); return; }
    if (act === 'pick') { var fi = $('#fileInput'); if (fi) fi.click(); return; }
    if (act === 'template') { downloadTemplate(); return; }
    if (act === 'template-csv') { downloadTemplateCSV(); return; }
    if (act === 'register') { register(); return; }
    if (act === 'add-open') { sheetAdd(); return; }
    if (act === 'edit') { sheetEdit(id); return; }
    if (act === 'del') {
      var pend = A.editing ? personByKey('r:' + A.editing) : null;
      var rr = A.roster.filter(function (x) { return x.id === id; })[0];
      if (!rr) return;
      A.pendingRemove = pend ? [pend] : [{ key: 'r:' + rr.id, name: rr.name, uid: '', roster: rr }];
      confirmSheet(esc(rr.name) + ' 님을 뺄까요?',
        esc(rr.name) + ' 님을 명부에서 뺍니다.<br>기록도 함께 사라지며 되돌릴 수 없습니다.<br>다시 등록하면 새 사람으로 들어올 수는 있습니다.',
        '명부에서 빼기', 'remove-do', true);
      return;
    }
    if (act === 'role-pick') {
      var fld = t.getAttribute('data-field');
      var inp = $('#' + fld); if (inp) inp.value = t.getAttribute('data-role');
      return;
    }
    if (act === 'save-edit') {
      var rid = t.getAttribute('data-id');
      var nm = ($('#edName') || {}).value || '';
      if (!nm.trim()) { toast('이름을 적어 주세요'); return; }
      var out2 = A.roster.map(function (x) {
        if (x.id !== rid) return x;
        return Object.assign({}, x, {
          name: nm.trim().slice(0, 20),
          role: (($('#edRole') || {}).value || '').trim().slice(0, 20),
          phone4: (($('#edPhone') || {}).value || '').replace(/[^0-9]/g, '').slice(-4),
          birth: (($('#edBirth') || {}).value || '').trim(),
          note: (($('#edNote') || {}).value || '').trim().slice(0, 60),
          updatedAt: nowISO()
        });
      });
      saveField('roster', out2).then(function () { A.roster = out2; closeSheet(); render(); toast('저장했습니다', true); })
        .catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'save-add') {
      var an = ($('#adName') || {}).value || '';
      if (!an.trim()) { toast('이름을 적어 주세요'); return; }
      var rec = { id: uid('r'), name: an.trim().slice(0, 20), role: (($('#adRole') || {}).value || '').trim().slice(0, 20),
        phone4: (($('#adPhone') || {}).value || '').replace(/[^0-9]/g, '').slice(-4),
        birth: (($('#adBirth') || {}).value || '').trim(), note: '', addedAt: nowISO(), updatedAt: nowISO(), pwDefault: true };
      sha256(A.admin.pwMode === '1004' ? '1004' : (rec.phone4 || '1004')).then(function (h) {
        rec.pwh = h;
        var arr = A.roster.concat([rec]);
        saveField('roster', arr).then(function () { A.roster = arr; closeSheet(); render(); toast(rec.name + ' 님을 추가했습니다', true); })
          .catch(function () { toast('저장하지 못했습니다'); });
      });
      return;
    }
    if (act === 'toggle-pw') {
      var adm = Object.assign({}, A.admin, { requirePw: A.admin.requirePw === false, updatedAt: nowISO() });
      saveField('admin', adm).then(function () { A.admin = adm; render(); toast(adm.requirePw ? '본인 확인을 켰습니다' : '본인 확인을 껐습니다', true); })
        .catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'pwmode') {
      var adm2 = Object.assign({}, A.admin, { pwMode: t.getAttribute('data-mode'), updatedAt: nowISO() });
      saveField('admin', adm2).then(function () { A.admin = adm2; render(); toast('처음 비밀번호 방식을 바꿨습니다', true); })
        .catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'reset-pw') {
      var rp = A.roster.filter(function (x) { return x.id === id; })[0];
      if (!rp) return;
      var seed2 = A.admin.pwMode === '1004' ? '1004' : (rp.phone4 || '1004');
      sha256(seed2).then(function (h) {
        var out3 = A.roster.map(function (x) { return x.id === id ? Object.assign({}, x, { pwh: h, pwDefault: true, pwAt: nowISO() }) : x; });
        return saveField('roster', out3).then(function () { A.roster = out3; render(); toast(rp.name + ' 님 비밀번호를 초기화했습니다', true); });
      }).catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'reset-all') {
      confirmSheet('전원 비밀번호를 초기화할까요?', (A.admin.pwMode === '1004' ? '모든 교인의 비밀번호가 1004가 됩니다.' : '모든 교인의 비밀번호가 전화번호 뒤 4자리로 돌아갑니다.') + ' 각자 바꾼 비밀번호도 초기값으로 돌아갑니다.', '전원 초기화', 'reset-all-do', true);
      return;
    }
    if (act === 'reset-all-do') {
      var mode2 = A.admin.pwMode === '1004' ? '1004' : '';
      Promise.all(A.roster.map(function (x) {
        return sha256(mode2 || x.phone4 || '1004').then(function (h) { return Object.assign({}, x, { pwh: h, pwDefault: true, pwAt: nowISO() }); });
      })).then(function (out4) {
        return saveField('roster', out4).then(function () { A.roster = out4; closeSheet(); render(); toast('전원 초기화했습니다', true); });
      }).catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'manual') {
      var muid = t.getAttribute('data-uid') || '', mrid = t.getAttribute('data-rid') || '', mname = t.getAttribute('data-name') || '';
      var exists = A.adminChecks.some(function (c) { return c && +c.day === realDay() && ((muid && c.uid === muid) || (!muid && mrid && c.rid === mrid)); });
      if (exists) { toast('이미 오늘 체크되어 있습니다'); return; }
      var checks = A.adminChecks.concat([{ id: uid('c'), uid: muid, rid: mrid, name: mname, day: realDay(), at: nowISO(), by: 'admin' }]);
      saveField('adminChecks', checks).then(function () { A.adminChecks = checks; render(); toast(mname + ' 님을 오늘 읽은 것으로 표시했습니다', true); })
        .catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'undo') {
      var checks2 = A.adminChecks.filter(function (c) { return c.id !== id; });
      saveField('adminChecks', checks2).then(function () { A.adminChecks = checks2; render(); toast('되돌렸습니다'); })
        .catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'hide') {
      var hu = t.getAttribute('data-uid'), hn = t.getAttribute('data-name') || '';
      var adm4 = Object.assign({}, A.admin, { hidden: hiddenIds().concat([hu]), updatedAt: nowISO() });
      saveField('admin', adm4).then(function () { A.admin = adm4; render(); toast(hn + ' 님을 목록에서 숨겼습니다'); })
        .catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'admin-pw') { sheetAdminPw(); return; }
    if (act === 'save-admin-pw') {
      var cur = (($('#pwCur') || {}).value || '').trim();
      var n1 = (($('#pwNew') || {}).value || '').trim();
      var n2 = (($('#pwNew2') || {}).value || '').trim();
      if (!/^[0-9]{4}$/.test(n1)) { toast('새 암호는 숫자 4자리로 정해 주세요'); return; }
      if (n1 !== n2) { toast('새 암호가 서로 다릅니다'); return; }
      waitAdmin().then(function () {
      var stored = A.admin && A.admin.pwh;
      sha256(cur).then(function (h) {
        var ok = stored ? (h && h === stored) : (cur === DEFAULT_PW);
        if (!ok) { toast('지금 암호가 맞지 않습니다'); return; }
        return sha256(n1).then(function (h2) {
          var adm3 = Object.assign({}, A.admin, { pwh: h2, pwSet: true, updatedAt: nowISO() });
          return saveField('admin', adm3).then(function () {
            A.admin = adm3; A.adminLoaded = true; closeSheet(); toast('관리자 암호를 바꿨습니다', true);
          });
        });
      }).catch(function () { toast('저장하지 못했습니다'); });
      });
      return;
    }
    if (act === 'lock') {
      try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
      location.reload();
      return;
    }
    if (act === 'quiz-pick') { var qf = $('#quizFile'); if (qf) qf.click(); return; }
    if (act === 'quiz-template') { downloadQuizTemplate(); return; }
    if (act === 'quiz-save') {
      var up = A.quizUpload;
      if (!up || !up.rows.length || A.busy) return;
      var B = window.BQ;
      var add = up.rows.map(function (x) { return B ? B.normQ(x, 'user') : null; }).filter(Boolean);
      var have = {};
      A.quizBank.forEach(function (x) { have[String(x.q || '').replace(/\s+/g, '')] = 1; });
      var merged = A.quizBank.slice(), added = 0;
      add.forEach(function (x) {
        var k = String(x.q || '').replace(/\s+/g, '');
        if (have[k]) return;
        have[k] = 1; merged.push(x); added++;
      });
      if (!added && add.length) { toast('이미 올린 문제입니다'); return; }
      A.busy = true;
      saveField('quizBank', merged).then(function () {
        A.quizBank = merged; A.quizUpload = null; A.busy = false;
        if (window.BQ) window.BQ.setCustom(merged);
        render(); toast(added + '문항을 더했습니다 (모두 ' + merged.length + '문항)', true);
      }).catch(function () { A.busy = false; toast('저장하지 못했습니다. 연결을 확인해 주세요'); });
      return;
    }
    if (act === 'quiz-clear') {
      confirmSheet('올린 문제를 모두 지울까요?', '관리자가 올린 문제은행만 지웁니다. 기본 문제은행과 교인 기록은 그대로입니다.', '모두 지우기', 'quiz-clear-do', true);
      return;
    }
    if (act === 'quiz-clear-do') {
      saveField('quizBank', []).then(function () {
        A.quizBank = []; closeSheet(); if (window.BQ) window.BQ.setCustom([]); render(); toast('올린 문제를 지웠습니다');
      }).catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'refresh') { location.reload(); return; }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var act = t.getAttribute('data-act');
    if (act === 'q') {
      A.q = t.value;
      var q = normName(t.value);
      $$('.roster-row2').forEach(function (row) {
        var b = row.querySelector('.nm b');
        var nm = normName(b ? b.textContent : '');
        row.style.display = (!q || nm.indexOf(q) >= 0) ? '' : 'none';
      });
    }
    if (act === 'manual-q') {
      var mq = normName(t.value);
      $$('.manual-list .manual').forEach(function (row) {
        var nm = row.getAttribute('data-name') || '';
        row.style.display = (!mq || nm.indexOf(mq) >= 0) ? '' : 'none';
      });
    }
    if (act === 'pw-q') {
      var pq = normName(t.value);
      $$('.pw-list .manual').forEach(function (row) {
        var nm = row.getAttribute('data-name') || '';
        row.style.display = (!pq || nm.indexOf(pq) >= 0) ? '' : 'none';
      });
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t) return;
    if (t.getAttribute && t.getAttribute('data-act') === 'pick-one') {
      var key = t.getAttribute('data-key');
      if (t.checked) A.selected[key] = true; else delete A.selected[key];
      render();
      return;
    }
    if (t.id === 'fileInput' && t.files && t.files[0]) handleFile(t.files[0]);
    if (t.id === 'quizFile' && t.files && t.files[0]) handleQuizFile(t.files[0]);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Enter' && e.target && e.target.id === 'gatePw') doLogin(e.target.value);
  });
  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace('#', '');
    if (['board', 'upload', 'quiz', 'manage', 'settings'].indexOf(h) >= 0 && h !== A.route) {
      A.route = h; closeSheet(); render();
    }
  });
  ['dragenter', 'dragover'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (!e.target.closest || !e.target.closest('#dropZone')) return;
      e.preventDefault(); var d = $('#dropZone'); if (d) d.classList.add('hot');
    });
  });
  document.addEventListener('dragleave', function (e) {
    var d = $('#dropZone'); if (d) d.classList.remove('hot');
  });
  document.addEventListener('drop', function (e) {
    if (!e.target.closest) return;
    var qd = e.target.closest('#quizDrop');
    if (qd) {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) handleQuizFile(e.dataTransfer.files[0]);
      return;
    }
    if (!e.target.closest('#dropZone')) return;
    e.preventDefault();
    var d = $('#dropZone'); if (d) d.classList.remove('hot');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
  });

  /* ---------------------------------------------------------------- 시작 */
  function boot() {
    fetch('assets/plan.json', { cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (p) { A.plan = p; }).catch(function () { A.plan = []; })
      .then(function () {
        initFirebase();
        if (window.BQ) window.BQ.load().then(function () { if (A.ready) render(); });
        var h = (location.hash || '').replace('#', '');
        if (['board', 'upload', 'quiz', 'manage'].indexOf(h) >= 0) A.route = h;
        try { if (sessionStorage.getItem(SESSION_KEY) === '1') openAdmin(); } catch (e) {}
        $('#gateForm').addEventListener('submit', function (e) {
          e.preventDefault();
          doLogin(($('#gatePw') || {}).value);
        });
        setTimeout(function () { var p1 = $('#gatePw'); if (p1 && !$('#gate').hidden) p1.focus(); }, 200);
      });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__admin = { A: A, render: render };
})();
