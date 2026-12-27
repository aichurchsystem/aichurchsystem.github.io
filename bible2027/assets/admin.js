/* ============================================================
   성경 1년 1독 · 관리자 화면
   - 입장: 관리자 암호(처음 Church0515, 화면에 인쇄하지 않음) · 5회 실패 시 1분 대기
   - 명부: 엑셀(CSV) 업로드 → 교인 명부 저장, 직분 자유 입력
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
  var IS_CHALLENGE = (ROOM === 'btl');     /* 성경 일독 챌린지 공개 방 — 직분·성별·나이대·이야기 관리 */
  /* 2026-12-26 목사님 지시 — 챌린지 방(btl) 관리자 화면도 교회 방과 똑같이: 초대(설치)·브랜드·입장 범위·입장 비밀번호·초기화 되돌리기 */
  var ROUTES = ['board', 'upload', 'quiz', 'manage', 'notice', 'invite'];
  /* 2026-12-26 — 입장 범위: 'open' 누구나(공개) · 'roster' 이 교회 성도만(명부 확인). 값이 없으면 btl 은 공개, 교회 방은 명부 확인 */
  function entryScope() {
    var es = A.admin && A.admin.entryScope;
    if (es === 'open' || es === 'roster') return es;
    return IS_CHALLENGE ? 'open' : 'roster';
  }
  var CH_ROLES = ['성도', '학생', '목사', '선교사', '강도사', '전도사', '장로', '안수집사', '집사', '권사'];
  var AGE_BANDS = ['10대', '20대', '30대', '40대', '50대', '60대', '70대 이상'];
  var TOTAL_CH = 1189;
  var TOTAL_DAYS = 365;
  var START = '2027-01-01';
  var DEFAULT_PW = String(window.ADMIN_DEFAULT_PW || '0000');
  /* 마스터키 — 대소문자·공백 무시, 늘 통한다(2026-12-22). */
  var MASTER_KEY = 'Church0515';
  /* 성도 처음 비밀번호(일괄) — 2026-12-07 목사님 확정: 0000 (1004·2468 아님).
     이미 들어온 성도의 해시는 그대로 두고, 새로 넣거나 초기화할 때만 이 값을 씁니다. */
  var BATCH_PW = '0000';
  var BACKUP_FRESH_MS = 30 * 86400000;   /* 초기화 전 백업을 되돌릴 수 있는 기간(30일) — 지나면 단추 숨김 */
  function isBatchPw() { return A.admin && (A.admin.pwMode === 'batch' || A.admin.pwMode === '1004'); }
  var SESSION_KEY = 'bible2027.admin.session';
  var ROLE_SUGGEST = ['유치부', '유년부', '소년부', '중등부', '고등부', '대학부', '청년부', '학생', '집사', '권사', '장로', '전도사', '강도사', '목사'];
  var IGNORE_COLS = ['구역', '셀', '소속', '교구', '목장', '주소', '등록일', '세례일', '사진파일명', '번호'];

  var A = {
    plan: [], roster: [], admin: {}, adminChecks: [], members: {}, me: null,
    quizBank: [], quizUpload: null,
    notices: [], topText: '', talkComments: [], noticePendingDel: null,
    resetBackups: {}, restoreUid: null,   /* 2026-12-26 — 초기화 전 백업 목록과 되돌리기 대상 */
    uid: '', route: 'board', q: '', role: '', missOnly: false,
    sex: '', age: '', chat: [],
    upload: null, editing: null, manualQ: '', pwQ: '', addOpen: false,
    dupKey: '', dupAll: false,
    tries: 0, lockUntil: 0, ready: false, conn: 'connecting', connText: '연결 중',
    db: null, busy: false, dirty: false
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
  /* 사람 옆 한 줄 — 직분(없으면 성도) · 성별 · 나이대. 자료가 있는 것만 보인다 */
  function personMeta(x) {
    var bits = [x.role || '성도', x.sex, x.ageBand].filter(Boolean);
    return bits.join(' · ') || '직분 없음';
  }
  function personSub(x) {
    return personMeta(x) + ((x.inRoster || !A.roster.length) ? '' : ' · 명부 밖');
  }

  /* ---------------------------------------------------------------- 사람 */
  function hiddenIds() { return Array.isArray(A.admin.hidden) ? A.admin.hidden : []; }
  function docList() {
    var hid = hiddenIds();
    return Object.keys(A.members).map(function (id) { var m = A.members[id]; m.id = id; return m; })
      .filter(function (m) { return m && m.name && !m.mergedInto && hid.indexOf(m.id) < 0; });
  }
  /* 2026-12-27 — 같은 사람(이름·직분·나이대·성별 모두 같음) 중복 기록 찾기.
     앱(app.js personKey)과 같은 기준: 이름 + (직분|역할) + 나이대 + 성별. */
  function dupKeyOf(m) {
    return normName(m && m.name) + '|' + ((m && (m.role || m.dept)) || '') + '|' + ((m && m.ageBand) || '') + '|' + ((m && m.sex) || '');
  }
  function dupJoinedAt(m) { var t = Date.parse((m && m.joinedAt) || ''); return isNaN(t) ? 9e15 : t; }
  function dupScore(m) { return +((m && m.scores && m.scores.total) || 0); }
  function dupGroups() {
    var by = {}, out = [];
    Object.keys(A.members).forEach(function (id) {
      var m = A.members[id];
      if (!m || !m.name || m.mergedInto) return;
      var k = dupKeyOf(m);
      (by[k] = by[k] || []).push(Object.assign({ id: id }, m));
    });
    Object.keys(by).forEach(function (k) {
      if (by[k].length < 2) return;
      /* 먼저 들어온 기록이 대표 — 앱의 이어 붙이기와 같은 순서 */
      by[k].sort(function (a, b) {
        var ja = dupJoinedAt(a), jb = dupJoinedAt(b);
        if (ja !== jb) return ja - jb;
        return dupScore(b) - dupScore(a) || String(a.id).localeCompare(String(b.id));
      });
      out.push({ key: k, docs: by[k] });
    });
    out.sort(function (a, b) {
      return b.docs.length - a.docs.length || String(a.docs[0].name).localeCompare(String(b.docs[0].name), 'ko');
    });
    return out;
  }
  /* b 문서의 기록을 a 로 합친다 — 읽음·나중에·아멘·나눔·응원은 합집합, 퀴즈·독수는 높은 쪽, 점수는 항목별 큰 값 */
  function mergeDupData(a, b) {
    ['done', 'later', 'amens', 'talk', 'cheer'].forEach(function (f) {
      var x = Object.assign({}, a[f] || {}), y = b[f] || {};
      for (var k in y) { if (y[k] && !x[k]) x[k] = y[k]; }
      a[f] = x;
    });
    var aq = Object.assign({}, a.quiz || {}), bq = b.quiz || {};
    for (var k in bq) {
      var r = bq[k]; if (!r || !r.t) continue;
      var cur = aq[k];
      if (!cur || (r.c / r.t) > (cur.c / (cur.t || 1))) aq[k] = r;
    }
    a.quiz = aq;
    var ar = Object.assign({}, a.dayRounds || {}), br = b.dayRounds || {};
    for (var k2 in br) { var v = Math.round(+br[k2] || 0); if (v > Math.round(+ar[k2] || 0)) ar[k2] = v; }
    a.dayRounds = ar;
    ['comments', 'cheers'].forEach(function (f) {
      var x = Array.isArray(a[f]) ? a[f].slice() : [], seen = {};
      x.forEach(function (c) { if (c && c.id) seen[c.id] = 1; });
      (Array.isArray(b[f]) ? b[f] : []).forEach(function (c) { if (c && c.id && !seen[c.id]) { seen[c.id] = 1; x.push(c); } });
      a[f] = x;
    });
    var as = a.scores || {}, bs = b.scores || {}, sc = {};
    ['read', 'med', 'talk', 'cheer', 'quiz'].forEach(function (f) { sc[f] = Math.max(+as[f] || 0, +bs[f] || 0); });
    var at = +as.total || 0, bt = +bs.total || 0;
    sc.total = Math.max(at, bt);
    a.scores = sc;
    a.rounds = Math.max(Math.round(+(a.rounds || 1)), Math.round(+(b.rounds || 1)));
    a.quizDays = Math.max(+a.quizDays || 0, +b.quizDays || 0);
    if (!(+a.avatar || 0) && +b.avatar) a.avatar = +b.avatar;
    if (b.joinedAt && (!a.joinedAt || String(b.joinedAt) < String(a.joinedAt))) a.joinedAt = b.joinedAt;
    if (b.lastSeen && (!a.lastSeen || String(b.lastSeen) > String(a.lastSeen))) a.lastSeen = b.lastSeen;
    var av = Array.isArray(a.visits) ? a.visits.slice() : [], bv = Array.isArray(b.visits) ? b.visits : [], seenV = {};
    av.forEach(function (v) { if (v && v.in) seenV[v.in] = 1; });
    bv.forEach(function (v) { if (v && v.in && !seenV[v.in]) { seenV[v.in] = 1; av.push(v); } });
    av.sort(function (p, q) { return String(p.in || '') < String(q.in || '') ? -1 : 1; });
    a.visits = av.slice(-80);
    return a;
  }
  /* 실제 합치기 — 대표 문서(먼저 들어온 것)에 합치고, 나머지 문서는 지우지 않고 mergedInto 표시만 남긴다 */
  function doDupMerge(keys) {
    if (!A.db || A.busy) return;
    var groups = dupGroups().filter(function (g) { return keys.indexOf(g.key) >= 0; });
    if (!groups.length) { toast('합칠 중복 기록이 없습니다'); return; }
    A.busy = true;
    var now = nowISO();
    var jobs = [], loserN = 0;
    groups.forEach(function (g) {
      var canonId = g.docs[0].id;
      var canon = Object.assign({}, g.docs[0]); delete canon.id;
      canon.uids = Array.isArray(canon.uids) ? canon.uids.slice() : [];
      if (canon.uids.indexOf(canonId) < 0) canon.uids.push(canonId);
      g.docs.slice(1).forEach(function (d) {
        var b = Object.assign({}, d); delete b.id;
        mergeDupData(canon, b);
        if (canon.uids.indexOf(d.id) < 0) canon.uids.push(d.id);
        loserN++;
      });
      canon.dupMergedAt = now;
      jobs.push(A.db.doc('bible2027/' + ROOM + '/members/' + canonId).set(canon, { merge: true }));
      g.docs.slice(1).forEach(function (d) {
        jobs.push(A.db.doc('bible2027/' + ROOM + '/members/' + d.id).set({ mergedInto: canonId, mergedAt: now }, { merge: true }));
      });
    });
    Promise.all(jobs).then(function () {
      A.busy = false; closeSheet(); render();
      toast(groups.length + '명의 중복 기록 ' + loserN + '건을 하나로 합쳤습니다', true);
    }).catch(function () {
      A.busy = false;
      toast('합치지 못했습니다. 연결을 확인해 주세요');
    });
  }
  function buildPerson(r, m) {
    var uidv = m ? m.id : '';
    var name = r ? r.name : (m.name || '');
    var role = r ? (r.role || '') : ((m && (m.role || m.dept)) || '');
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
    var scRead = +sc.read || 0, scMed = +sc.med || 0, scTalk = +sc.talk || 0, scQuiz = +sc.quiz || 0;
    var rounds = Math.max(1, Math.round(+(m && m.rounds) || 1));
    var ri = (m && m.roundsInfo) || {};
    return {
      key: r ? 'r:' + r.id : 'm:' + (m && m.id), roster: r || null, member: m || null, uid: uidv,
      name: name, role: role, sex: (m && m.sex) || '', ageBand: (m && m.ageBand) || '', done: done, days: days, chapters: chs,
      pct: Math.min(100, chs / TOTAL_CH * 100), start: startS, lastDay: maxDay, lastAt: lastAt,
      week: week, streak: streak, today: !!done[today], inRoster: !!r,
      scores: { read: scRead, med: scMed, talk: scTalk, quiz: scQuiz, total: +sc.total || (scRead + scMed + scTalk + scQuiz) },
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
      /* 공지 — 방 문서 notices 배열(관리자 화면에서만 쓴다) */
      A.notices = Array.isArray(d.notices) ? d.notices : [];
      A.topText = typeof d.topText === 'string' ? d.topText : '';
      if (window.BQ) window.BQ.setCustom(A.quizBank);
      A.room = d;
      A.adminLoaded = true;
      if (A._adminRes) { var res0 = A._adminRes; A._adminRes = null; res0(); }
      setConn('live', '실시간 연결');
      A.ready = true;
      scheduleRender();
    }, function () { setConn('error', '연결 안 됨'); scheduleRender(); });
    A.db.collection('bible2027/' + ROOM + '/members').onSnapshot(function (snap) {
      var m = {};
      snap.forEach(function (doc) { var d = doc.data() || {}; d.id = doc.id; m[doc.id] = d; });
      A.members = m;
      A.ready = true;
      scheduleRender();
    }, function () { scheduleRender(); });
    /* 2026-12-26 — 교회 방에도 이야기(채팅)·댓글이 생겨 관리자가 함께 본다(room 경로는 방별로 분리) */
    A.db.collection('bible2027/' + ROOM + '/chat').orderBy('createdAt').limitToLast(200).onSnapshot(function (snap) {
      var c = [];
      snap.forEach(function (doc) { var d = doc.data() || {}; d.id = doc.id; c.push(d); });
      A.chat = c;
      scheduleRender();
    }, function () { scheduleRender(); });
    /* 이야기 글 댓글 — 신고 대응으로 아무 댓글이나 지울 수 있게 함께 본다 */
    A.db.collection('bible2027/' + ROOM + '/talkcomments').orderBy('createdAt').limitToLast(1000).onSnapshot(function (snap) {
      var cc = [];
      snap.forEach(function (doc) { var d = doc.data() || {}; d.id = doc.id; cc.push(d); });
      A.talkComments = cc;
      scheduleRender();
    }, function () { scheduleRender(); });
    /* 2026-12-26 — 내 기록 초기화 직전 백업 목록(초기화 전으로 되돌리기). 백업이 있는 사람만 단추가 보인다 */
    A.db.collection('bible2027/' + ROOM + '/resetBackup').onSnapshot(function (snap) {
      var rb = {};
      snap.forEach(function (doc) {
        var d = doc.data() || {};
        rb[doc.id] = { uid: doc.id, at: d.at || '', name: d.name || '', hasMeds: !!(d.meds && Object.keys(d.meds).length) };
      });
      A.resetBackups = rb;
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
      $('#scroll').innerHTML = '<div class="card"><div class="cbody" style="padding:26px 16px;text-align:center;color:var(--muted);font-size:12px;font-weight:650">교인 명부와 진도 기록을 불러오는 중입니다…</div></div>';
    } else if (A.route === 'upload') $('#scroll').innerHTML = viewUpload();
    else if (A.route === 'quiz') $('#scroll').innerHTML = viewQuiz();
    else if (A.route === 'manage') $('#scroll').innerHTML = viewManage();
    else if (A.route === 'notice') $('#scroll').innerHTML = viewNotice();
    else if (A.route === 'invite') $('#scroll').innerHTML = viewInvite();
    else $('#scroll').innerHTML = viewBoard();
    renderChrome();
    if (A.dirty) { A.dirty = false; }
  }
  function renderChrome() {
    var rows = people();
    var st = stats(rows);
    var crumb = { board: '교인 명부 <b>› 진도표</b>', upload: '교인 명부 <b>› 엑셀 올리기</b>', quiz: '통독 <b>› 성경 퀴즈 문제은행</b>', manage: '통독 <b>› 진도·비밀번호</b>', notice: '통독 <b>› 공지</b>', invite: '교인 명부 <b>› 초대·앱 설치</b>' }[A.route];
    var tb = $('#crumb'); if (tb) tb.innerHTML = crumb;
    var pill = $('#connPill'); if (pill) pill.textContent = A.connText + ' · 명부 ' + A.roster.length + '명';
    $$('.nav a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-route') === A.route); });
    $$('.anav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-route') === A.route); });
    /* 2026-12-26 — 공지·초대·설치 메뉴는 모든 방에 똑같이 보인다 */
    var nv1 = $('#navNotice'), nv2 = $('#anavNotice');
    if (nv1) nv1.style.display = '';
    if (nv2) nv2.style.display = '';
    var iv1 = $('#navInvite'), iv2 = $('#anavInvite');
    if (iv1) iv1.style.display = '';
    if (iv2) iv2.style.display = '';
    var anav = document.querySelector('.anav');
    if (anav) {
      var vis = 0;
      Array.prototype.forEach.call(anav.children, function (c) { if (c.style.display !== 'none') vis++; });
      anav.style.gridTemplateColumns = 'repeat(' + Math.max(1, vis) + ',1fr)';
    }
    var cnt = $('#navCount'); if (cnt) cnt.textContent = st.total ? String(st.total) : '';
    var who = $('#whoName'); if (who) who.textContent = '박재용 목사';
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
      if (A.sex && x.sex !== A.sex) return false;
      if (A.age && x.ageBand !== A.age) return false;
      if (A.q && normName(x.name).indexOf(normName(A.q)) < 0) return false;
      return true;
    });

    var html = '<div class="page-hd"><div><h1>진도표</h1>' +
      '<p>명부와 앱 기록을 합쳐 매번 다시 계산합니다 · 순위는 고정하지 않습니다.</p></div>' +
      '<div class="right"><button class="btn btn-line btn-sm" data-act="add-open">직접 추가</button>' +
      '<button class="btn btn-gold btn-sm" data-route="upload">엑셀 올리기</button></div></div>';

    /* 2026-12-26 — 모든 방 관리자가 앱 설치 초대 칸을 쉽게 찾게 */
    html += '<div class="invite-bar"><div><b>성도들에게 앱 설치 주소·QR 보내기</b>' +
      '<span>「초대·설치」에서 이 방의 설치 주소와 QR 코드를 보고 복사할 수 있습니다.</span></div>' +
      '<button class="btn btn-gold btn-sm" data-route="invite">초대·설치 열기</button></div>';

    html += '<div class="mini">' +
      '<div class="m"><span>등록 인원</span><b>' + (A.roster.length || st.total) + '<i>명</i></b></div>' +
      '<div class="m"><span>오늘 읽은 사람</span><b>' + st.today + '<i>명</i></b></div>' +
      '<div class="m hi"><span>이번 주 완독률</span><b>' + st.rate + '<i>%</i></b></div>' +
      '<div class="m"><span>연속 참여 상위</span><b>' + (st.top && st.top.streak ? st.top.streak + '<i>일</i>' : '—') + '</b>' +
      (st.top && st.top.streak ? '<em class="nm2">' + esc(st.top.name) + '</em>' : '') + '</div>' +
      '</div>';

    if (!A.roster.length) {
      html += '<div class="adn info">' + ico('info', 14) + '<span>아직 올린 명부가 없습니다. <b>엑셀 올리기</b>에서 교인 명부(CSV)를 올리면 여기에 진도표가 만들어집니다. 앱에 직접 들어온 교인은 이름만으로 함께 집계됩니다.</span></div>';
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
          ((x.sex || x.ageBand) ? '<span class="rk-role">' + esc([x.sex, x.ageBand].filter(Boolean).join(' · ')) + '</span>' : '') +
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
          '<div class="rr-nm"><b>' + esc(x.name) + '</b><span>' + esc(personSub(x)) + '</span></div>' +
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
          '<div class="rr-nm"><b>' + esc(x.name) + '</b><span>' + esc(personMeta(x)) + '</span></div>' +
          '<div class="rr-p">' + x.rounds + '독<span>' + x.days2 + '일 2독' + (x.days3 ? ' · ' + x.days3 + '일 3독' : '') + '</span></div>' +
          '<div class="rr-s"><b>' + fmt1(scoreOf(x)) + '점</b>' + x.days + '일</div></div>';
      }).join('') + '</div>' : '<div style="padding:8px 2px 10px;font-size:11px;color:var(--muted);font-weight:640">아직 2독 이상 표시한 교인이 없습니다.</div>') +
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

    /* 2026-12-26 — 교회 방에도 이야기(채팅)·댓글이 생겨 모든 방에서 함께 본다 */
    {
      var chats = (A.chat || []).slice().sort(function (a, b) { return String(a.createdAt || '') > String(b.createdAt || '') ? -1 : 1; }).slice(0, 30);
      var cmtAll = A.talkComments || [];
      html += '<section class="card" style="margin-bottom:9px"><div class="chd"><h3>이야기 나눔</h3><span class="right">최근 ' + chats.length + '개 · 댓글 ' + cmtAll.length + '개</span></div>' +
        '<div class="cbody" style="padding-top:4px">' +
        (chats.length ? '<div class="rlist" style="max-height:300px;overflow:auto">' + chats.map(function (c) {
          var cc = chatComments(c.id);
          return '<div class="rrow2" style="grid-template-columns:minmax(0,1fr) 58px;align-items:start"><div class="rr-nm"><b>' + esc(c.name || '성도') + ' <span style="font-weight:650;color:#98A0AC">' + esc(fmtTime(c.createdAt)) + '</span></b><span>' + esc(c.text || '') + '</span>' +
            (cc.length ? '<div class="adm-cmts">' + cc.map(function (x) {
              return '<div class="adm-cmt"><div class="ac-t"><b>' + esc(x.name || '성도') + '</b><em class="ac-d">' + esc(fmtTime(x.createdAt)) + '</em><div class="ac-x">' + esc(x.text || '') + '</div></div>' +
                '<button class="btn btn-line" data-act="tcmt-del-admin" data-id="' + esc(x.id) + '">지우기</button></div>';
            }).join('') + '</div>' : '') +
            '</div>' +
            '<div class="rr-s"><button class="btn btn-line" data-act="chat-del" data-id="' + esc(c.id) + '">지우기</button></div></div>';
        }).join('') + '</div>' : '<div style="padding:10px 2px;font-size:11px;color:var(--muted);font-weight:650">아직 이야기가 없습니다.</div>') +
        '<div class="cfoot">참여자가 남긴 이야기와 댓글입니다. 지우기를 누르면 앱에서도 바로 사라지고, 이야기를 지우면 그 글의 댓글도 함께 지워집니다.</div></div></section>';
    }

    /* 명부 */
    var extra = rows.length - A.roster.length;
    var openV = entryScope() === 'open';
    html += '<section class="card"><div class="chd"><h3>' + (openV ? '참여자 명부' : '교인 명부') + '</h3><span class="right">' +
      (openV ? '참여자 ' + rows.length + '명 · 직분·성별·나이대로 구분'
        : '명부 ' + A.roster.length + '명' + (extra > 0 ? ' · 앱에서만 온 ' + extra + '명' : '') + ' · 직분으로 구분') + '</span></div>' +
      '<div class="cbody"><div class="toolbar">' +
      '<input class="inp" data-act="q" placeholder="이름으로 찾기" value="' + esc(A.q) + '">' +
      '<button class="tabchip' + (A.missOnly ? ' on' : '') + '" data-act="miss">미참여<span class="n">' + st.miss + '</span></button>' +
      '</div>' +
      '<div class="hscroll" style="margin-bottom:4px">' +
      '<button class="tabchip' + (!A.role ? ' on' : '') + '" data-act="role" data-role="">전체<span class="n">' + rows.length + '</span></button>' +
      roles.map(function (r) {
        var n = rows.filter(function (x) { return x.role === r; }).length;
        return '<button class="tabchip' + (A.role === r ? ' on' : '') + '" data-act="role" data-role="' + esc(r) + '">' + esc(r) + '<span class="n">' + n + '</span></button>';
      }).join('') + '</div>';
    if (rows.some(function (x) { return x.sex || x.ageBand; })) {
      html += '<div class="hscroll" style="margin-bottom:4px">' +
          '<button class="tabchip' + (!A.sex ? ' on' : '') + '" data-act="fsex" data-sex="">성별 전체<span class="n">' + rows.length + '</span></button>' +
          ['남', '여'].map(function (sv) {
            var n = rows.filter(function (x) { return x.sex === sv; }).length;
            return '<button class="tabchip' + (A.sex === sv ? ' on' : '') + '" data-act="fsex" data-sex="' + sv + '">' + sv + '<span class="n">' + n + '</span></button>';
          }).join('') + '</div>' +
          '<div class="hscroll" style="margin-bottom:4px">' +
          '<button class="tabchip' + (!A.age ? ' on' : '') + '" data-act="fage" data-age="">나이대 전체<span class="n">' + rows.length + '</span></button>' +
          AGE_BANDS.map(function (av) {
            var n = rows.filter(function (x) { return x.ageBand === av; }).length;
            return '<button class="tabchip' + (A.age === av ? ' on' : '') + '" data-act="fage" data-age="' + esc(av) + '">' + esc(av) + '<span class="n">' + n + '</span></button>';
          }).join('') + '</div>';
    }

    if (!list.length) {
      html += '<div style="padding:16px 2px 18px;font-size:11.5px;color:var(--muted);font-weight:640;line-height:1.6">' +
        (rows.length ? '조건에 맞는 교인이 없습니다.' : '명부가 비어 있습니다. 엑셀로 올리거나 직접 추가해 주세요.') + '</div>';
    } else {
      list.forEach(function (x) {
        var miss = x.week === 0;
        html += '<div class="roster-row2' + (miss ? ' miss' : '') + '">' +
          '<div class="nm"><b>' + esc(x.name) + '</b><span>' + esc(personSub(x)) + '</span></div>' +
          '<div class="wk">' + (x.today ? '오늘 읽음' : '이번 주 ' + x.week + '일') + '<span>' + x.chapters.toLocaleString('ko-KR') + '장</span></div>' +
          '<div class="last">' + (x.lastDay ? fmtMD(dateOfDay(x.lastDay)) : '—') + '</div>' +
          '<div class="go">' + (x.inRoster ? '<button class="btn btn-line" data-act="edit" data-id="' + esc(x.roster.id) + '">수정</button>'
            : '<button class="btn btn-line" data-act="hide" data-uid="' + esc(x.uid) + '" data-name="' + esc(x.name) + '">숨기기</button>' +
              '<button class="btn btn-line" style="color:#A3351A;border-color:rgba(163,53,26,.45)" data-act="block" data-uid="' + esc(x.uid) + '" data-name="' + esc(x.name) + '">강퇴</button>') + '</div></div>';
      });
    }
    html += '<div class="cfoot">앱에서 직접 들어온 참여자는 숨기기·강퇴를 할 수 있습니다. 진도표는 화면에만 보이고 파일로 내려받지 않습니다.</div>';
    html += '</div></section>';
    return html;
  }

  /* ---------- 공지 (챌린지 방 · 이야기 탭 맨 위 고정) ---------- */
  function noticeList() {
    return (A.notices || []).filter(function (n) { return n && (n.text || n.title); }).slice()
      .sort(function (a, b) { return String(a.createdAt || '') < String(b.createdAt || '') ? 1 : -1; });
  }
  function fmtNoticeDate(t) {
    var d = new Date(t); if (isNaN(d)) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }
  function chatComments(cid) {
    return (A.talkComments || []).filter(function (c) { return c && c.chatId === cid; })
      .sort(function (a, b) { return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1; });
  }
  function startTextKo() {
    var p = String(START).split('-');
    return (+p[0]) + '년 ' + (+p[1]) + '월 ' + (+p[2]) + '일';
  }
  function viewNotice() {
    var list = noticeList();
    var stxt = startTextKo();
    var html = '<div class="page-hd"><div><h1>공지</h1>' +
      '<p>이야기 탭 맨 위에 고정되어 보이는 공지입니다. 가장 최근 공지가 늘 맨 위에 보이고, 지난 공지는 접혀 있습니다.</p></div>' +
      '<div class="right"><button class="btn btn-gold btn-sm" data-act="notice-new">새 공지 쓰기</button></div></div>';
    html += '<div class="adn info">' + ico('info', 14) + '<span>공지는 <b>이야기 탭 맨 위</b>에 보입니다. 공지를 지우면 앱에서도 바로 사라집니다.</span></div>';
    html += '<section class="card"><div class="chd"><h3>메인 화면 종 모양 줄 문구</h3><span class="right">' + stxt + ' 시작… 자리</span></div>' +
      '<div class="cbody" style="padding-top:6px">' +
      '<div class="field"><input class="inp" id="topTextInp" maxlength="44" value="' + esc(A.topText || '') + '" placeholder="한 줄(44자까지) · 예: ' + stxt + ' 시작합니다"></div>' +
      '<div style="display:flex;gap:7px;align-items:center;margin-top:8px"><button class="btn btn-gold btn-sm" data-act="toptext-save">문구 저장</button>' +
      '<span style="font-size:11px;font-weight:600;color:var(--muted)">비워 두면 ‘' + stxt + ' 시작 · 지금은 1일 차 미리보기입니다’ 기본 문구가 나옵니다.</span></div>' +
      '</div></section>';
    if (!list.length) {
      html += '<section class="card"><div class="cbody" style="padding:26px 14px;text-align:center;font-size:11.5px;font-weight:650;color:var(--muted);line-height:1.7">' +
        '아직 공지가 없습니다.<br>‘새 공지 쓰기’로 첫 공지를 남겨 보세요. 공지가 없는 동안에는 앱의 이야기 탭에 공지 영역이 보이지 않습니다.</div></section>';
      return html;
    }
    html += '<section class="card"><div class="chd"><h3>공지 목록</h3><span class="right">' + list.length + '개 · 최신순</span></div>' +
      '<div class="cbody" style="padding-top:4px">' + list.map(function (n, i) {
        return '<div class="notice-row">' +
          '<div class="nr-hd"><span class="chip gold">' + (i === 0 ? '최신 · 맨 위 고정' : '지난 공지') + '</span>' +
          '<span class="nr-dt">' + esc(fmtNoticeDate(n.createdAt)) + '</span></div>' +
          (n.title ? '<b class="nr-tt">' + esc(n.title) + '</b>' : '') +
          '<div class="nr-tx">' + esc(n.text || '') + '</div>' +
          '<div class="nr-act"><button class="btn btn-line btn-sm" data-act="notice-edit" data-id="' + esc(n.id) + '">수정</button>' +
          '<button class="btn btn-line btn-sm" data-act="notice-del" data-id="' + esc(n.id) + '" style="color:#8E4527;border-color:#EBCDBD;background:#FDF3EE">삭제</button></div>' +
          '</div>';
      }).join('') + '</div>' +
      '<div class="cfoot">가장 최근 공지 1개가 앱 이야기 탭 맨 위에 늘 보입니다. 나머지는 ‘지난 공지 N개 보기’로 펼쳐집니다. 최근 20개까지 저장합니다.</div></section>';
    return html;
  }
  function sheetNotice(id) {
    var n = id ? (A.notices || []).filter(function (x) { return x.id === id; })[0] : null;
    openSheet('<div class="sh-top"><div><h2>' + (n ? '공지 수정' : '새 공지') + '</h2><p>이야기 탭 맨 위에 고정되어 보입니다. 제목은 비워도 됩니다.</p></div>' +
      '<button class="x" data-act="sheet-close">' + ico('close', 14) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="field"><label for="ntTitle">제목</label><input class="inp" id="ntTitle" maxlength="60" value="' + esc(n ? (n.title || '') : '') + '" placeholder="예: 1월 4일 함께 시작합니다"></div>' +
      '<div class="field"><label for="ntText">본문</label><textarea class="inp" id="ntText" maxlength="1000" rows="6" style="height:auto;min-height:120px;line-height:1.6;padding:9px 11px" placeholder="공지 내용을 적어 주세요">' + esc(n ? (n.text || '') : '') + '</textarea></div>' +
      '<div class="sheet-note">공지 작성·수정·삭제는 관리자 화면에서만 할 수 있습니다. 앱 참여자는 공지를 읽기만 합니다.</div>' +
      '</div><div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
      '<button class="btn btn-gold" data-act="notice-save" data-id="' + (n ? esc(n.id) : '') + '">' + (n ? '고치기' : '공지 올리기') + '</button></div>');
  }

  /* ---------- 초대·앱 설치 (교회 방 관리자) ---------- */
  /* 2026-12-26 목사님 지시 — 교회 방의 앱 설치 주소와 QR을 관리자 화면에서 보여 준다.
     QR은 외부 API 없이 브라우저 안에서 그린다(assets/vendor/qrcode.js). */
  function inviteUrl() {
    /* admin.html 에서도 앱 주소(폴더)를 가리키게 파일 이름을 바꿔 끼운다 */
    var base = location.href.replace(/[?#].*$/, '').replace(/index\.html$/i, '').replace(/admin\.html$/i, '');
    if (!/\/$/.test(base)) base += '/';
    return base + '?room=' + encodeURIComponent(ROOM) + '&install=1';
  }
  var QR_CACHE = {};
  function inviteQrDataUrl(url) {
    if (QR_CACHE[url] !== undefined) return QR_CACHE[url];
    var out = '';
    try {
      if (typeof qrcode === 'function') {
        var q = qrcode(0, 'M'); q.addData(url, 'Byte'); q.make();
        out = q.createDataURL(8, 16);
      }
    } catch (e) { out = ''; }
    QR_CACHE[url] = out;
    return out;
  }
  function entryScopeOpts(scope) {
    return '<div class="line" style="display:block"><b style="display:block;margin-bottom:5px">입장 범위</b>' +
      '<div class="opt' + (scope === 'open' ? ' on' : '') + '" data-act="entry-scope" data-scope="open"><span class="rad"></span>' +
      '<div class="ot"><b>누구나(공개)</b><span>초교파 누구나 이름·직분·성별·나이대를 적고 바로 들어옵니다.</span></div></div>' +
      '<div class="opt' + (scope === 'roster' ? ' on' : '') + '" data-act="entry-scope" data-scope="roster"><span class="rad"></span>' +
      '<div class="ot"><b>이 교회 성도만</b><span>교인 명부에 있는 성도만 이름을 고르고 비밀번호로 들어옵니다. 명부에 없는 이름은 들어올 수 없습니다.</span></div></div></div>';
  }
  function viewInvite() {
    var url = inviteUrl();
    var qr = inviteQrDataUrl(url);
    var requirePw = A.admin.requirePw !== false;
    var scope = entryScope();
    var rname = (A.room && A.room.name) ? A.room.name : (ROOM === 'gvch' ? '글로벌비전교회' : (IS_CHALLENGE ? '성경 일독 챌린지' : ROOM));
    var defName = IS_CHALLENGE ? '성경 일독 챌린지' : '성경 1년 1독';
    var defSub = IS_CHALLENGE ? '초교파 · BTL 바이블 타임라인 · 2027' : (rname + ' · 2027');
    var bn = (A.room && typeof A.room.brandName === 'string') ? A.room.brandName : '';
    var bs = (A.room && typeof A.room.brandSub === 'string') ? A.room.brandSub : '';
    var html = '<div class="page-hd"><div><h1>초대 · 앱 설치</h1>' +
      '<p>성도들에게 이 주소나 QR 코드를 보여 주면, 성경 읽기 앱을 홈 화면에 설치하고 <b>' + esc(rname) + '</b> 방으로 바로 들어옵니다.</p></div></div>';

    html += '<div class="inv-grid">';
    html += '<section class="card"><div class="chd"><h3>앱 설치 주소 · QR</h3><span class="right">' + esc(ROOM) + ' 방</span></div>' +
      '<div class="cbody">' +
      '<div class="inv-qr">' + (qr ? '<img src="' + qr + '" alt="앱 설치 주소 QR 코드" width="216" height="216">' : '<div class="inv-noqr">QR 그림을 만들지 못했습니다</div>') + '</div>' +
      '<button type="button" class="inv-url" data-act="copy-invite" title="누르면 복사됩니다"><span>' + esc(url) + '</span><em>복사</em></button>' +
      '<div class="actions">' +
      '<button class="btn btn-gold" data-act="copy-invite">주소 복사</button>' +
      '<button class="btn btn-line" data-act="save-qr"' + (qr ? '' : ' disabled') + '>QR 그림 저장</button>' +
      '</div>' +
      '<div class="inv-guide"><b>설치 방법</b>' +
      '<span>안드로이드 크롬 — 위 <b>⋮</b> 메뉴 → <b>앱 설치</b></span>' +
      '<span>아이폰 사파리 — 아래 <b>공유</b> → <b>홈 화면에 추가</b></span>' +
      '<span>PC 크롬 — 주소창 오른쪽 <b>설치</b> 아이콘</span></div>' +
      '<div class="cfoot">' + (scope === 'open'
        ? '이 주소로 들어온 사람은 이름·직분·성별·나이대를 적고 누구나 바로 함께 읽습니다.'
        : '이 주소로 들어온 성도는 이 방의 교인 명부에서 이름을 고르고 본인 확인 뒤 함께 읽습니다.') + ' 주소를 바꾸지 말고 그대로 보여 주세요.</div>' +
      '</div></section>';

    html += '<section class="card"><div class="chd"><h3>입장 범위 · 방식</h3><span class="right">' +
      (scope === 'open' ? '누구나(공개)' : (requirePw ? '성도만 · 비밀번호로 본인 확인' : '성도만 · 이름만으로 입장')) + '</span></div>' +
      '<div class="cbody"><div class="pwset">' + entryScopeOpts(scope) +
      (scope === 'roster'
        ? '<div class="line"><div style="min-width:0;flex:1"><b>입장 시 비밀번호 받기</b>' +
          '<span>' + (requirePw ? '켜짐 — 성도가 명부에서 이름을 고른 뒤 본인 확인 비밀번호를 받습니다.' : '꺼짐 — 성도가 명부에서 이름을 고르면 비밀번호 없이 바로 들어옵니다.') + '</span></div>' +
          '<span class="tgl' + (requirePw ? ' on' : '') + '" data-act="toggle-pw" role="switch" aria-checked="' + (requirePw ? 'true' : 'false') + '" aria-label="입장 시 비밀번호 받기" title="입장 시 비밀번호 받기"></span></div>'
        : '<div class="line"><div style="min-width:0;flex:1"><b>입장 시 비밀번호 없음</b>' +
          '<span>누구나(공개)에서는 이름·네 칸만 넣고 바로 들어옵니다. 비밀번호는 「이 교회 성도만」에서만 씁니다.</span></div></div>') +
      '</div></div>' +
      '<div class="cfoot" style="margin:10px -14px -14px;padding-left:14px;padding-right:14px">' + (scope === 'roster'
        ? (A.roster.length
            ? '처음 비밀번호(전화번호 뒤 4자리 또는 일괄 0000)와 교인별 초기화는 「진도·비밀번호」 화면에서 다뤄집니다. 「이 교회 성도만」에서는 교인 명부에 없는 이름이 들어올 수 없습니다.'
            : '지금은 교인 명부가 비어 있어 누구나 이름만으로 들어올 수 있습니다. 「엑셀」에서 교인 명부를 올리면 명부에 있는 성도만 들어올 수 있고, 처음 비밀번호(전화번호 뒤 4자리 또는 일괄 0000)는 「진도·비밀번호」에서 다룹니다.')
        : '「이 교회 성도만」으로 바꾸면 교인 명부에 있는 성도만 이름 선택 + 비밀번호로 들어올 수 있습니다. 교인 명부는 「엑셀」에서 올립니다.') +
      '</div></section>';

    html += '<section class="card"><div class="chd"><h3>앱 맨 위 이름 · 부제</h3><span class="right">비워 두면 기본값</span></div>' +
      '<div class="cbody">' +
      '<div class="field"><label for="brandNameInp">이름</label><input class="inp" id="brandNameInp" maxlength="30" value="' + esc(bn) + '" placeholder="예: ' + esc(defName) + '"></div>' +
      '<div class="field"><label for="brandSubInp">부제</label><input class="inp" id="brandSubInp" maxlength="50" value="' + esc(bs) + '" placeholder="예: ' + esc(defSub) + '"></div>' +
      '<div class="actions" style="margin-top:9px"><button class="btn btn-gold" data-act="brand-save">저장</button></div>' +
      '<div class="cfoot" style="margin:10px -14px -14px;padding-left:14px;padding-right:14px">앱 「오늘」 화면 맨 위의 이름·부제와 다른 탭 머리글 부제에 이 값이 보입니다. 두 칸을 모두 비우고 저장하면 기본값(이름 ‘' + esc(defName) + '’ · 부제 ‘' + esc(defSub) + '’)으로 돌아갑니다.</div>' +
      '</div></section>';
    html += '</div>';
    return html;
  }

  /* ---------- 엑셀 올리기 ---------- */
  function viewUpload() {
    var up = A.upload;
    var step = !up ? 1 : 4;
    var html = '<div class="page-hd"><div><h1>교인 명부 엑셀 올리기</h1>' +
      '<p>엑셀에서 <b>CSV(쉼표로 구분)</b>로 저장해 올리면 머리글 이름으로 열을 찾아 채웁니다. 열 순서가 달라도 됩니다.</p></div>' +
      '<div class="right"><button class="btn btn-line btn-sm" data-act="template">공통 양식 내려받기</button></div></div>';

    html += '<div class="steps">' +
      '<span class="s ' + (up ? 'done' : 'on') + '"><b>1</b>파일 선택</span><i class="ln"></i>' +
      '<span class="s ' + (up ? 'done' : '') + '"><b>2</b>열 맞추기</span><i class="ln"></i>' +
      '<span class="s ' + (up ? 'on' : '') + '"><b>3</b>검사</span><i class="ln"></i>' +
      '<span class="s"><b>4</b>등록</span></div>';

    if (!up) {
      html += '<div class="adn info">' + ico('info', 14) + '<span><b>엑셀(.xlsx)은 바로 읽지 못합니다.</b> 엑셀에서 <b>다른 이름으로 저장 → CSV UTF-8</b>로 저장한 뒤 올려 주세요. 구역·셀 열은 무시하고 <b>이름 · 직분 · 전화번호 · 생년월일</b>만 씁니다.</span></div>';
      html += '<section class="card"><div class="cbody" style="padding:14px">' +
        '<div class="drop big" id="dropZone">' +
        ico('upload', 26) + '<span><b>교인 명부 CSV 파일을 여기에 끌어다 놓으세요.</b><br>또는 아래 버튼으로 파일을 고르세요.</span>' +
        '<button class="btn btn-gold btn-sm" data-act="pick">CSV 파일 고르기</button>' +
        '<input type="file" id="fileInput" accept=".csv,text/csv" hidden>' +
        '</div>' +
        '<div style="margin-top:10px;display:flex;gap:7px;flex-wrap:wrap">' +
        '<span class="chip">이름 <b style="color:#8E4527">필수</b></span><span class="chip">전화번호</span><span class="chip">생년월일</span><span class="chip">직분</span>' +
        '</div>' +
        '<div class="cfoot" style="margin:12px -14px -14px;padding-left:14px;padding-right:14px">올린 명부는 교인 앱과 같은 방(Firestore <b>bible2027/' + esc(ROOM) + '</b>)에 저장됩니다. 이 화면 어디에도 명부를 파일로 내려받는 기능은 없습니다.</div>' +
        '</div></section>';
      return html;
    }

    html += '<div class="grid"><div class="colL">';
    html += '<section class="card"><div class="chd"><h3>1. 올린 파일</h3><span class="right"><span class="chip self"><i class="d"></i>읽기 완료</span></span></div>' +
      '<div class="cbody"><div class="file"><span class="ic">' + ico('file') + '</span>' +
      '<span class="ft"><b>' + esc(up.name) + '</b><span>' + esc(up.sizeText) + ' · 첫 줄 머리글 · ' + up.rowCount + '행</span></span>' +
      '<span class="ok">' + ico('check', 10) + '정상</span>' +
      '<span class="acts"><button class="btn btn-line btn-sm" data-act="pick">다시 선택</button></span></div>' +
      '<div class="drop" id="dropZone">' + ico('upload', 16) + '<span>다른 CSV 파일을 끌어다 놓으세요.</span>' +
      '<button class="btn btn-line btn-sm" data-act="pick">파일 고르기</button>' +
      '<input type="file" id="fileInput" accept=".csv,text/csv" hidden></div>' +
      '</div></section>';

    html += '<section class="card"><div class="chd"><h3>2. 열 맞추기</h3><span class="right">머리글 ' + up.headers.length + '개</span></div>' +
      '<div class="cbody" style="padding-top:4px"><table class="maptbl"><thead><tr><th class="cl">열</th><th>CSV 머리글</th><th>앱 항목</th><th>쓰임</th></tr></thead><tbody>';
    up.headers.forEach(function (h, i) {
      var f = up.map[h] || '';
      var label = { name: '이름', role: '직분', phone: '전화번호', birth: '생년월일', note: '비고', seq: '번호' }[f] || '쓰지 않음';
      var need = f === 'name' ? '<span class="need">필수</span>' : (f ? '<span class="need opt">선택</span>' : '<span class="skip">무시</span>');
      html += '<tr><td class="cl">' + String.fromCharCode(65 + (i % 26)) + '</td><td class="hd-name">' + esc(h || '(빈 머리글)') + '</td>' +
        '<td class="fld">' + label + '</td><td>' + need + '</td></tr>';
    });
    html += '</tbody></table>' +
      '<div style="margin-top:7px;font-size:9.5px;font-weight:620;color:var(--muted-2);line-height:1.55">머리글 이름으로 찾기 때문에 <b>열 순서가 달라도</b> 됩니다. ‘구역·셀·소속’ 열은 받지 않고, ‘직분·직책’ 열만 읽습니다.</div>' +
      '</div></section>';
    html += '</div><div class="colR">';

    html += '<section class="card"><div class="chd"><h3>3. 검사 결과</h3><span class="right" style="color:' + (up.issues.length ? 'var(--clay)' : '#3E6B38') + '">' +
      (up.issues.length ? '확인 필요 ' + up.issues.length + '건' : '문제 없음') + '</span></div>' +
      '<div class="cbody" style="padding-top:4px">' +
      '<div class="sumrow"><span class="k">CSV에서 읽은 행</span><span class="v">' + up.rowCount + '행</span></div>' +
      '<div class="sumrow"><span class="k">새로 등록</span><span class="v g">' + up.newN + '명</span></div>' +
      '<div class="sumrow"><span class="k">이미 있는 교인 · 정보 업데이트</span><span class="v">' + up.updN + '명</span></div>' +
      '<div class="sumrow"><span class="k">등록에서 뺌</span><span class="v c">' + up.skipN + '행</span></div>' +
      '</div>';
    if (up.issues.length) {
      html += '<div class="chd" style="padding-top:2px"><h3 style="font-size:12px">확인이 필요한 줄</h3></div><div class="cbody" style="padding-top:2px">';
      up.issues.slice(0, 8).forEach(function (is) {
        html += '<div class="issue"><span class="ico ' + (is.t === 'w' ? 'w' : 'i') + '">' + ico(is.t === 'w' ? 'warn' : 'info', 12) + '</span>' +
          '<div class="tx"><b>' + esc(is.h) + '</b><span>' + esc(is.d) + '</span></div></div>';
      });
      if (up.issues.length > 8) html += '<div style="font-size:10px;color:var(--muted);font-weight:650;padding-top:6px">외 ' + (up.issues.length - 8) + '건</div>';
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
      '<div style="margin-top:7px;font-size:9.5px;font-weight:620;color:var(--muted-2);text-align:center;line-height:1.55">등록에서 뺀 ' + up.skipN + '행은 올리지 않습니다. 고친 뒤 다시 올리면 됩니다.</div>' +
      '</div></section>';
    html += '</div></div>';

    html += '<div class="strip" style="margin-top:12px">' + ico('file', 15) + '<span><b>교인 명부 양식</b> — 이름 · 전화번호 · 생년월일 · 직분. 구역·셀 열은 쓰지 않습니다.</span>' +
      '<span class="cols"><i>이름</i><i>전화번호</i><i>생년월일</i><i>직분</i></span></div>';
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
    /* 2026-12-25 — 강퇴한 사람 목록과 풀기 */
    var blkList = Array.isArray(A.admin.blocked) ? A.admin.blocked : [];
    if (blkList.length) {
      html += '<section class="card"><div class="chd"><h3>강퇴한 사람</h3><span class="right">' + blkList.length + '명</span></div>' +
        blkList.map(function (b) {
          return '<div class="roster-row2"><div class="nm"><b>' + esc(b.name || '(이름 없음)') + '</b><span>' + esc(String(b.at || '').slice(0, 10)) + ' 강퇴</span></div>' +
            '<div class="go"><button class="btn btn-line" data-act="unblock" data-uid="' + esc(b.uid || '') + '">강퇴 풀기</button></div></div>';
        }).join('') + '</section>';
    }

    html += '<div class="mini">' +
      '<div class="m"><span>이번 주 참여</span><b>' + st.week + '<i>명</i></b></div>' +
      '<div class="m"><span>오늘 체크</span><b>' + st.today + '<i>명</i></b></div>' +
      '<div class="m"><span>이번 주 미참여</span><b>' + st.miss + '<i>명</i></b></div>' +
      '<div class="m hi"><span>관리자 대신 체크</span><b>' + A.adminChecks.length + '<i>건</i></b></div></div>';

    /* 2026-12-26 목사님 지시 — 내 기록 초기화 직전 백업(resetBackup/{uid})이 있으면 되돌리기 단추.
       백업이 없거나 30일이 지나 오래되면 단추를 보이지 않는다. */
    var bkeys = Object.keys(A.resetBackups || {}).filter(function (k) {
      var b = A.resetBackups[k];
      if (!b || !b.at) return false;
      var t = Date.parse(b.at);
      return t && (Date.now() - t) <= BACKUP_FRESH_MS;
    }).sort(function (a, b) { return String(A.resetBackups[b].at) < String(A.resetBackups[a].at) ? -1 : 1; });
    if (bkeys.length) {
      html += '<section class="card" style="margin-bottom:9px"><div class="chd"><h3>초기화 전으로 되돌리기</h3><span class="right">' + bkeys.length + '명 · 초기화 직전 백업 있음</span></div>' +
        '<div class="cbody" style="padding-top:4px">' + bkeys.map(function (k) {
          var b = A.resetBackups[k];
          return '<div class="bk-row"><div class="bk-nm"><b>' + esc(b.name || '이름 없음') + '</b>' +
            '<span>' + esc(fmtTime(b.at)) + ' 초기화' + (b.hasMeds ? ' · 묵상 포함' : '') + '</span></div>' +
            '<button class="btn btn-line" data-act="restore-backup" data-id="' + esc(k) + '">초기화 전으로 되돌리기</button></div>';
        }).join('') +
        '<div class="cfoot">앱에서 「내 기록 초기화」를 누른 직전 기록을 여기서 되돌립니다. 되돌리면 초기화 전 기록(완료·묵상·아멘·점수)이 그대로 돌아오고, 30일이 지난 백업은 이 단추가 사라집니다.</div></div></section>';
    }

    /* 2026-12-27 — 같은 사람 중복 기록 묶기. 같은 이름·직분·나이대·성별(personKey) 문서가 둘 이상이면
       먼저 들어온 기록 하나로 합치고, 나머지는 지우지 않고 합쳐짐(mergedInto) 표시만 남긴다. */
    var dups = dupGroups();
    var dupN = 0; dups.forEach(function (g) { dupN += g.docs.length - 1; });
    var mergedCnt = 0; Object.keys(A.members).forEach(function (k) { if (A.members[k] && A.members[k].mergedInto) mergedCnt++; });
    var hidD = hiddenIds();
    html += '<section class="card" style="margin-bottom:9px"><div class="chd"><h3>같은 사람 중복 기록</h3><span class="right">' +
      (dups.length ? dups.length + '묶음 · ' + dupN + '건 합칠 수 있음' : '중복 없음') +
      (mergedCnt ? ' · 합침 보관 ' + mergedCnt + '건' : '') + '</span></div>' +
      '<div class="cbody" style="padding-top:4px">' +
      (dups.length ? dups.map(function (g) {
        var c0 = g.docs[0];
        return '<div class="roster-row2"><div class="nm"><b>' + esc(c0.name) + (hidD.indexOf(c0.id) >= 0 ? ' <span style="font-weight:650;color:#98A0AC">숨김</span>' : '') + '</b>' +
          '<span>' + esc(personMeta(c0)) + ' · ' + g.docs.length + '건 → 1건</span></div>' +
          '<div class="go"><button class="btn btn-line" data-act="dup-merge" data-key="' + esc(g.key) + '">합치기</button></div></div>';
      }).join('') + '<div class="actions" style="margin-top:7px"><button class="btn btn-gold" data-act="dup-merge-all">중복 전부 합치기</button></div>'
        : '<div style="padding:8px 2px;font-size:11px;color:var(--muted);font-weight:650">같은 이름·직분·나이대·성별인 기록이 모두 하나로 정리되어 있습니다.</div>') +
      '<div class="cfoot">같은 이름·직분·나이대·성별이 모두 같은 기록을 가장 먼저 들어온 기록 하나로 합칩니다(읽음·점수·퀴즈·나눔·응원·출입 기록). 나머지 문서는 지우지 않고 합쳐짐 표시만 남깁니다. 그 문서를 쓰던 기기로 다시 들어오면 자동으로 대표 기록으로 이어집니다.</div></div></section>';

    html += '<div class="grid"><div class="colL">';

    /* 체크 이력 */
    html += '<section class="card"><div class="chd"><h3>체크 이력</h3><span class="right">최근 ' + Math.min(uniq.length, 20) + '건</span></div>' +
      '<div class="cbody" style="padding-top:4px">';
    if (!uniq.length) {
      html += '<div style="padding:14px 2px;font-size:11.5px;color:var(--muted);font-weight:640;line-height:1.6">아직 체크 기록이 없습니다. 2027년 1월 1일부터 쌓입니다.</div>';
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
      '<input class="inp" data-act="manual-q" placeholder="이름으로 찾기" value="' + esc(A.manualQ) + '" style="height:34px;font-size:12px;margin-bottom:5px">' +
      '<div class="manual-list" style="max-height:222px;overflow:auto">';
    if (!waiting.length) {
      html += '<div style="padding:12px 2px;font-size:11.5px;color:#3E6B38;font-weight:700">오늘은 모두 체크했습니다.</div>';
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
    var mode = isBatchPw() ? 'batch' : 'phone4';
    var scopeM = entryScope();
    html += '<section class="card"><div class="chd"><h3>본인 확인 · 비밀번호</h3><span class="right">' + (scopeM === 'open' ? '누구나(공개)' : '이 교회 성도만') + '</span></div><div class="cbody" style="padding-top:4px">' +
      '<div class="pwset">' + entryScopeOpts(scopeM) +
      '<div class="line"><div style="min-width:0;flex:1"><b>본인 확인 켜기</b>' +
      '<span>이름을 고른 뒤 비밀번호를 받습니다. 끄면 이름만으로 시작합니다. 「이 교회 성도만」에서만 씁니다.</span></div>' +
      '<span class="tgl' + (requirePw ? ' on' : '') + '" data-act="toggle-pw"></span></div>' +
      '<div class="line" style="display:block"><b style="display:block;margin-bottom:5px">처음 비밀번호</b>' +
      '<div class="opt' + (mode === 'phone4' ? ' on' : '') + '" data-act="pwmode" data-mode="phone4"><span class="rad"></span>' +
      '<div class="ot"><b>전화번호 뒤 4자리</b><span>가장 안전 · 본인이 바로 바꿀 수 있음</span></div><span class="chip gold">권장</span></div>' +
      '<div class="opt' + (mode === 'batch' ? ' on' : '') + '" data-act="pwmode" data-mode="batch"><span class="rad"></span>' +
      '<div class="ot"><b>일괄 ' + BATCH_PW + '</b><span>전 교인 같은 번호 · 첫날 서로의 이름으로 들어갈 수 있음</span></div></div>' +
      '</div></div>' +
      '<div class="warn" style="margin-top:8px">' + ico('warn', 13) + '<span>비밀번호는 화면에 보이지 않고 해시로만 저장됩니다. 잊으면 아래에서 초기화해 주세요.</span></div>' +
      '</div></section>';

    /* 비밀번호 초기화 */
    html += '<section class="card"><div class="chd"><h3>비밀번호 초기화</h3><span class="right">' + (mode === 'batch' ? BATCH_PW + '로' : '전화 뒤 4자리로') + ' 되돌림</span></div>' +
      '<div class="cbody" style="padding-top:4px">' +
      '<input class="inp" data-act="pw-q" placeholder="이름으로 찾기" value="' + esc(A.pwQ) + '" style="height:34px;font-size:12px;margin-bottom:5px">' +
      '<div class="pw-list" style="max-height:230px;overflow:auto">';
    var pwList = rows.filter(function (x) { return x.roster; });
    if (!pwList.length) {
      html += '<div style="padding:10px 2px;font-size:11px;color:var(--muted);font-weight:650">명부에 등록된 교인이 없습니다.</div>';
    } else {
      pwList.forEach(function (x) {
        var r = x.roster;
        html += '<div class="manual" data-name="' + esc(normName(x.name)) + '"><span class="av ' + avClass(x.name) + '">' + esc(firstName(x.name)) + '</span>' +
          '<div class="who"><b>' + esc(x.name) + ' <span style="font-weight:650;color:#98A0AC">' + esc(x.role || '직분 없음') + '</span></b>' +
          '<span>' + (r.pwDefault === false ? '비밀번호 바꿈' : (r.phone4 ? '처음 비밀번호 (전화 뒤 4자리)' : '처음 비밀번호 (' + BATCH_PW + ')')) + '</span></div>' +
          '<button class="btn btn-line" data-act="reset-pw" data-id="' + esc(r.id) + '">초기화</button></div>';
      });
    }
    html += '</div></div><div class="cfoot"><button class="btn btn-line btn-sm" data-act="reset-all" style="height:26px;font-size:10px">전원 초기화</button> ' +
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
      (up ? esc(up.name) + ' · ' + up.n + '문항 읽음' : 'JSON 또는 CSV · 양식과 같은 머리글이면 열 순서는 달라도 됩니다') + '</span>' +
      '<button class="btn btn-gold btn-sm" data-act="quiz-pick">파일 고르기</button>' +
      '<input type="file" id="quizFile" accept=".json,.csv,text/csv,application/json" hidden></div>' +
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
      }).join('') || '<div style="padding:10px 2px;font-size:11px;color:var(--green,#3E6B38);font-weight:700">모든 날에 본문 문제가 있습니다.</div>') +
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
    var reader = new FileReader();
    reader.onload = function () {
      var rows = [];
      try {
        rows = /\.json$/i.test(file.name) ? quizRowsFromJSON(reader.result) : quizRowsFromCSV(reader.result);
      } catch (err) { toast('파일을 읽지 못했습니다. 양식을 확인해 주세요'); return; }
      rows = rows.filter(function (r) { return r.q && r.b && Array.isArray(r.o) && r.o.filter(function (x) { return x; }).length >= 2; });
      if (!rows.length) { toast('문제를 찾지 못했습니다. 책·문제·보기 열을 확인해 주세요'); return; }
      A.quizUpload = { name: file.name, n: rows.length, rows: rows };
      render();
      toast(rows.length + '문항을 읽었습니다', true);
    };
    reader.readAsText(file, 'utf-8');
  }
  function downloadQuizTemplate() {
    var rows = [['책', '장', '성구', '문제', '보기1', '보기2', '보기3', '보기4', '정답', '해설'],
      ['창세기', '1', '창 1:1', '태초에 하나님이 지으신 것은?', '천지', '바다', '해와 달', '사람', '1', '창세기 1:1'],
      ['요한복음', '3', '요 3:16', '하나님이 세상을 이처럼 사랑하사 주신 것은?', '독생자', '천사', '율법', '땅', '1', '요한복음 3:16']];
    var csv = '\uFEFF' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = '성경퀴즈-문제은행-양식.csv';
    document.body.appendChild(a); a.click(); a.remove();
    toast('문제은행 양식을 내려받았습니다');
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
    openSheet('<div class="sh-top"><div><h2>관리자 암호 변경</h2><p>4자 이상(영문·숫자)으로 정해 주세요. 변경 이력은 저장하지 않습니다.</p></div>' +
      '<button class="x" data-act="sheet-close">' + ico('close', 14) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="field"><label>지금 암호</label><input class="inp" id="pwCur" type="password" autocomplete="current-password" maxlength="16"></div>' +
      '<div class="field"><label>새 암호 (4자 이상)</label><input class="inp" id="pwNew" type="password" autocomplete="new-password" maxlength="16"></div>' +
      '<div class="field"><label>새 암호 확인</label><input class="inp" id="pwNew2" type="password" autocomplete="new-password" maxlength="16"></div>' +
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
    name: ['이름', '성명', '교인명', 'name'],
    role: ['직분', '직책', '직급', '직위', 'role'],
    phone: ['전화번호', '휴대폰', '휴대전화', '전화', '연락처', 'phone', 'mobile'],
    birth: ['생년월일', '생일', 'birth', 'birthday'],
    note: ['비고', '메모', 'note'],
    seq: ['번호', '순번', 'no']
  };
  function headKey(h) {
    var n = String(h || '').replace(/\s+/g, '').toLowerCase();
    for (var k in HEAD) if (HEAD[k].indexOf(n) >= 0) return k;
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
  function handleFile(file) {
    if (!file) return;
    if (/\.(xlsx|xls)$/i.test(file.name)) {
      toast('엑셀 파일은 CSV로 저장해서 올려 주세요');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var rows = parseCSV(reader.result);
      if (rows.length < 2) { toast('읽을 내용이 없습니다. 첫 줄이 머리글인지 확인해 주세요'); return; }
      var headers = rows[0].map(function (h) { return String(h).trim(); });
      var map = {}, mapIdx = {};
      headers.forEach(function (h, i) {
        var k = headKey(h);
        if (k && !mapIdx[k]) { mapIdx[k] = i; map[h] = k; }
      });
      var issues = [], parsed = [], seen = {};
      var newN = 0, updN = 0, skipN = 0;
      var hasName = mapIdx.name != null;
      if (!hasName) {
        issues.push({ t: 'w', h: '머리글에 ‘이름’ 열이 없습니다', d: '첫 줄에 이름 머리글이 있어야 합니다. 양식을 내려받아 확인해 주세요.' });
      }
      for (var r = 1; r < rows.length; r++) {
        var row = rows[r];
        var name = String(row[mapIdx.name] == null ? '' : row[mapIdx.name]).trim();
        if (!name) { skipN++; issues.push({ t: 'w', h: (r + 1) + '행 — 이름이 없습니다', d: '이 줄은 등록에서 뺍니다.' }); continue; }
        var role = mapIdx.role != null ? String(row[mapIdx.role] || '').trim() : '';
        var phone = mapIdx.phone != null ? String(row[mapIdx.phone] || '').trim() : '';
        var p4 = phone4(phone);
        if (phone && !p4) { skipN++; issues.push({ t: 'w', h: '전화번호 형식이 아닙니다 — ' + name, d: '‘' + phone + '’ · 고친 뒤 다시 올려 주세요.' }); continue; }
        if (!phone) issues.push({ t: 'i', h: '전화번호가 없습니다 — ' + name, d: '처음 비밀번호가 ' + BATCH_PW + '가 됩니다. 나중에 수정에서 채울 수 있습니다.' });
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
      A.upload = {
        name: file.name, sizeText: (file.size > 1024 ? Math.round(file.size / 1024) + 'KB' : file.size + 'B'),
        headers: headers, map: map, mapIdx: mapIdx, rowCount: rows.length - 1,
        parsed: parsed, issues: issues, newN: newN, updN: updN, skipN: skipN, mode: 'keep'
      };
      render();
      toast(parsed.length + '명을 읽었습니다', true);
    };
    reader.readAsText(file, 'utf-8');
  }
  function downloadTemplate() {
    var rows = [['이름', '전화번호', '생년월일', '직분'],
      ['홍길동', '010-0000-0000', '1980-01-01', '장로'],
      ['김은혜', '010-1111-2222', '1995-03-15', '청년부']];
    var csv = '\uFEFF' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = '교인명부-양식.csv';
    document.body.appendChild(a); a.click(); a.remove();
    toast('양식을 내려받았습니다');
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
      var seed = mode === 'reset' ? BATCH_PW : (rec.phone4 || BATCH_PW);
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
    if (ROUTES.indexOf(h) >= 0) A.route = h;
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
      var master = String(pw || '').trim().toLowerCase() === MASTER_KEY.toLowerCase();
      var ok = master || (stored ? (h && h === stored) : (pw === DEFAULT_PW));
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
    if (act === 'q') return;
    if (act === 'role') { A.role = t.getAttribute('data-role') || ''; A.dirty = true; render(); return; }
    if (act === 'miss') { A.missOnly = !A.missOnly; render(); return; }
    if (act === 'fsex') { A.sex = t.getAttribute('data-sex') || ''; render(); return; }
    if (act === 'fage') { A.age = t.getAttribute('data-age') || ''; render(); return; }
    if (act === 'chat-del') {
      var cid = t.getAttribute('data-id');
      if (!A.db || !cid) return;
      A.db.doc('bible2027/' + ROOM + '/chat/' + cid).delete().then(function () {
        /* 이 이야기에 달린 댓글도 함께 지운다(고아 댓글이 남지 않게) */
        chatComments(cid).forEach(function (x) {
          A.db.doc('bible2027/' + ROOM + '/talkcomments/' + x.id).delete().catch(function () {});
        });
        toast('이야기를 지웠습니다');
      }).catch(function () { toast('이야기를 지우지 못했습니다'); });
      return;
    }
    if (act === 'tcmt-del-admin') {
      if (!A.db || !id) return;
      A.db.doc('bible2027/' + ROOM + '/talkcomments/' + id).delete().then(function () { toast('댓글을 지웠습니다'); })
        .catch(function () { toast('댓글을 지우지 못했습니다'); });
      return;
    }
    if (act === 'notice-new') { sheetNotice(''); return; }
    if (act === 'notice-edit') { sheetNotice(id); return; }
    if (act === 'notice-del') {
      var nn = (A.notices || []).filter(function (x) { return x.id === id; })[0];
      if (!nn) return;
      A.noticePendingDel = id;
      confirmSheet('공지를 지울까요?', '‘' + esc(nn.title || nn.text || '공지') + '’ 공지를 지웁니다. 앱의 이야기 탭에서도 바로 사라집니다.', '공지 지우기', 'notice-del-do', true);
      return;
    }
    if (act === 'notice-del-do') {
      var ndid = A.noticePendingDel; A.noticePendingDel = null;
      if (!ndid) return;
      var outN = noticeList().filter(function (x) { return x.id !== ndid; });
      saveField('notices', outN).then(function () { A.notices = outN; closeSheet(); render(); toast('공지를 지웠습니다'); })
        .catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'toptext-save') {
      var tv = (($('#topTextInp') || {}).value || '').trim().slice(0, 44);
      saveField('topText', tv).then(function () { A.topText = tv; render(); toast(tv ? '문구를 저장했습니다' : '문구를 지웠습니다', true); })
        .catch(function () { toast('저장하지 못했습니다. 연결을 확인해 주세요'); });
      return;
    }
    if (act === 'notice-save') {
      var nid = t.getAttribute('data-id') || '';
      var ttl = (($('#ntTitle') || {}).value || '').trim().slice(0, 60);
      var ntx = (($('#ntText') || {}).value || '').trim();
      if (!ntx) { toast('공지 내용을 적어 주세요'); var nt = $('#ntText'); if (nt) nt.focus(); return; }
      if (ntx.length > 1000) { toast('공지는 1000자까지 적을 수 있습니다'); return; }
      if (A.busy) return;
      var nnow = nowISO();
      var narr = noticeList();
      var nex = nid ? narr.filter(function (x) { return x.id === nid; })[0] : null;
      if (nex) {
        narr = narr.map(function (x) { return x.id === nid ? Object.assign({}, x, { title: ttl, text: ntx, updatedAt: nnow }) : x; });
      } else {
        narr.unshift({ id: uid('n'), title: ttl, text: ntx, createdAt: nnow, updatedAt: nnow });
      }
      narr = narr.slice(0, 20);
      A.busy = true;
      saveField('notices', narr).then(function () {
        A.busy = false; A.notices = narr; closeSheet(); render();
        toast(nex ? '공지를 고쳤습니다' : '공지를 올렸습니다', true);
      }).catch(function () { A.busy = false; toast('저장하지 못했습니다. 연결을 확인해 주세요'); });
      return;
    }
    if (act === 'copy-invite') {
      var iu = inviteUrl();
      var idone = function () { toast('초대 주소를 복사했습니다', true); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(iu).then(idone, function () { toast(iu); });
      } else toast(iu);
      return;
    }
    if (act === 'save-qr') {
      var qurl = inviteUrl(), qdata = inviteQrDataUrl(qurl);
      if (!qdata) { toast('QR 그림을 만들지 못했습니다'); return; }
      var qa = document.createElement('a');
      qa.href = qdata; qa.download = '성경일독-초대-QR-' + ROOM + (qdata.indexOf('data:image/png') === 0 ? '.png' : '.gif');
      document.body.appendChild(qa); qa.click(); qa.remove();
      toast('QR 그림을 저장했습니다', true);
      return;
    }
    if (act === 'brand-save') {
      var bnv = (($('#brandNameInp') || {}).value || '').trim().slice(0, 30);
      var bsv = (($('#brandSubInp') || {}).value || '').trim().slice(0, 50);
      if (A.busy) return;
      A.busy = true;
      Promise.all([saveField('brandName', bnv), saveField('brandSub', bsv)]).then(function () {
        A.busy = false;
        if (A.room) { A.room.brandName = bnv; A.room.brandSub = bsv; }
        render();
        toast((bnv || bsv) ? '맨 위 이름·부제를 저장했습니다' : '기본값으로 되돌렸습니다', true);
      }).catch(function () { A.busy = false; toast('저장하지 못했습니다. 연결을 확인해 주세요'); });
      return;
    }
    if (act === 'dup-merge') {
      var dkey = t.getAttribute('data-key') || '';
      var dg = dupGroups().filter(function (g) { return g.key === dkey; })[0];
      if (!dg || dg.docs.length < 2) { toast('합칠 중복 기록이 없습니다'); return; }
      A.dupKey = dkey; A.dupAll = false;
      confirmSheet('같은 사람 기록을 합칠까요?', '‘' + esc(dg.docs[0].name) + '’(' + esc(personMeta(dg.docs[0])) + ') 기록 ' + dg.docs.length + '건을 가장 먼저 들어온 기록 하나로 합칩니다. 나머지는 지우지 않고 합쳐짐 표시만 남깁니다.', '합치기', 'dup-merge-do');
      return;
    }
    if (act === 'dup-merge-all') {
      var allG = dupGroups();
      if (!allG.length) { toast('합칠 중복 기록이 없습니다'); return; }
      A.dupAll = true; A.dupKey = '';
      confirmSheet('중복 기록을 전부 합칠까요?', allG.length + '명(' + allG.reduce(function (n, g) { return n + g.docs.length - 1; }, 0) + '건)의 중복 기록을 각각 먼저 들어온 기록 하나로 합칩니다. 나머지는 지우지 않고 합쳐짐 표시만 남깁니다.', '전부 합치기', 'dup-merge-do');
      return;
    }
    if (act === 'dup-merge-do') {
      var dKeys = A.dupAll ? dupGroups().map(function (g) { return g.key; }) : (A.dupKey ? [A.dupKey] : []);
      A.dupAll = false; A.dupKey = '';
      doDupMerge(dKeys);
      return;
    }
    if (act === 'restore-backup') {
      var rb = (A.resetBackups || {})[id];
      if (!rb) return;
      A.restoreUid = id;
      confirmSheet('초기화 전으로 되돌릴까요?', '‘' + esc(rb.name || '이름 없음') + '’ 님을 ' + esc(fmtTime(rb.at)) + ' 초기화 전 기록으로 되돌립니다. 지금 쌓인 기록은 그 백업 내용으로 바뀝니다.', '초기화 전으로 되돌리기', 'restore-backup-do');
      return;
    }
    if (act === 'restore-backup-do') {
      var ru = A.restoreUid; A.restoreUid = null;
      if (!ru || !A.db || A.busy) return;
      var runame = ((A.resetBackups || {})[ru] || {}).name || '';
      A.busy = true;
      A.db.doc('bible2027/' + ROOM + '/resetBackup/' + ru).get().then(function (snap) {
        if (!snap || !snap.exists) throw new Error('no backup');
        var bk = snap.data() || {};
        var mem = bk.member || {};
        var meds = bk.meds || {};
        var jobs = [A.db.doc('bible2027/' + ROOM + '/members/' + ru).set(mem, { merge: false })];
        Object.keys(meds).forEach(function (mid) {
          jobs.push(A.db.doc('bible2027/' + ROOM + '/meditations/' + mid).set(meds[mid], { merge: false }));
        });
        return Promise.all(jobs).then(function () {
          return A.db.doc('bible2027/' + ROOM + '/resetBackup/' + ru).delete().catch(function () {});
        });
      }).then(function () {
        A.busy = false; closeSheet();
        toast((runame || '교인') + ' 님을 초기화 전으로 되돌렸습니다', true);
        render();
      }).catch(function () { A.busy = false; toast('되돌리지 못했습니다. 잠시 후 다시 시도해 주세요'); });
      return;
    }
    if (act === 'mode') { if (A.upload) { A.upload.mode = t.getAttribute('data-mode'); render(); } return; }
    if (act === 'cancel') { A.upload = null; render(); return; }
    if (act === 'pick') { var fi = $('#fileInput'); if (fi) fi.click(); return; }
    if (act === 'template') { downloadTemplate(); return; }
    if (act === 'register') { register(); return; }
    if (act === 'add-open') { sheetAdd(); return; }
    if (act === 'edit') { sheetEdit(id); return; }
    if (act === 'del') {
      var rr = A.roster.filter(function (x) { return x.id === id; })[0];
      if (!rr) return;
      confirmSheet('명부에서 뺄까요?', '‘' + esc(rr.name) + '’ 님을 명부에서 뺍니다. 교인 앱의 기록은 지워지지 않습니다.', '명부에서 빼기', 'del-do', true);
      return;
    }
    if (act === 'del-do') {
      var did = A.editing;
      var out = A.roster.filter(function (x) { return x.id !== did; });
      saveField('roster', out).then(function () { A.roster = out; closeSheet(); render(); toast('명부에서 뺐습니다'); })
        .catch(function () { toast('저장하지 못했습니다'); });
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
      sha256(isBatchPw() ? BATCH_PW : (rec.phone4 || BATCH_PW)).then(function (h) {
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
    if (act === 'entry-scope') {
      var sc2 = t.getAttribute('data-scope') === 'open' ? 'open' : 'roster';
      if (entryScope() === sc2 || A.busy) return;
      var adm3 = Object.assign({}, A.admin, { entryScope: sc2, updatedAt: nowISO() });
      A.busy = true;
      saveField('admin', adm3).then(function () {
        A.busy = false; A.admin = adm3; render();
        toast(sc2 === 'open' ? '입장 범위를 「누구나(공개)」로 바꿨습니다' : '입장 범위를 「이 교회 성도만」으로 바꿨습니다', true);
      }).catch(function () { A.busy = false; toast('저장하지 못했습니다. 연결을 확인해 주세요'); });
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
      var seed2 = isBatchPw() ? BATCH_PW : (rp.phone4 || BATCH_PW);
      sha256(seed2).then(function (h) {
        var out3 = A.roster.map(function (x) { return x.id === id ? Object.assign({}, x, { pwh: h, pwDefault: true, pwAt: nowISO() }) : x; });
        return saveField('roster', out3).then(function () { A.roster = out3; render(); toast(rp.name + ' 님 비밀번호를 초기화했습니다', true); });
      }).catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'reset-all') {
      confirmSheet('전원 비밀번호를 초기화할까요?', (isBatchPw() ? '모든 교인의 비밀번호가 ' + BATCH_PW + '가 됩니다.' : '모든 교인의 비밀번호가 전화번호 뒤 4자리로 돌아갑니다.') + ' 각자 바꾼 비밀번호도 초기값으로 돌아갑니다.', '전원 초기화', 'reset-all-do', true);
      return;
    }
    if (act === 'reset-all-do') {
      var mode2 = isBatchPw() ? BATCH_PW : '';
      Promise.all(A.roster.map(function (x) {
        return sha256(mode2 || x.phone4 || BATCH_PW).then(function (h) { return Object.assign({}, x, { pwh: h, pwDefault: true, pwAt: nowISO() }); });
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
    if (act === 'block') {
      var bu = t.getAttribute('data-uid'), bn = t.getAttribute('data-name') || '';
      if (!window.confirm('"' + bn + '" 님을 강퇴할까요?\n이 이름으로는 방에 들어올 수 없고, 목록에서도 빠집니다.')) return;
      var cur = Array.isArray(A.admin.blocked) ? A.admin.blocked.slice() : [];
      if (!cur.some(function (b) { return b && (b.uid === bu || (bn && b.name === bn)); })) cur.push({ uid: bu, name: bn, at: nowISO() });
      var hidNow = hiddenIds().indexOf(bu) < 0 ? hiddenIds().concat([bu]) : hiddenIds();
      var adm5 = Object.assign({}, A.admin, { blocked: cur, hidden: hidNow, updatedAt: nowISO() });
      saveField('admin', adm5).then(function () { A.admin = adm5; render(); toast(bn + ' 님을 강퇴했습니다'); })
        .catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'unblock') {
      var uu = t.getAttribute('data-uid');
      var cur2 = (Array.isArray(A.admin.blocked) ? A.admin.blocked : []).filter(function (b) { return b && b.uid !== uu; });
      var adm6 = Object.assign({}, A.admin, { blocked: cur2, updatedAt: nowISO() });
      saveField('admin', adm6).then(function () { A.admin = adm6; render(); toast('강퇴를 풀었습니다'); })
        .catch(function () { toast('저장하지 못했습니다'); });
      return;
    }
    if (act === 'admin-pw') { sheetAdminPw(); return; }
    if (act === 'save-admin-pw') {
      var cur = (($('#pwCur') || {}).value || '').trim();
      var n1 = (($('#pwNew') || {}).value || '').trim();
      var n2 = (($('#pwNew2') || {}).value || '').trim();
      if (!/^[A-Za-z0-9]{4,16}$/.test(n1)) { toast('새 암호는 영문·숫자 4자 이상으로 정해 주세요'); return; }
      if (n1 !== n2) { toast('새 암호가 서로 다릅니다'); return; }
      waitAdmin().then(function () {
      var stored = A.admin && A.admin.pwh;
      sha256(cur).then(function (h) {
        var curMaster = String(cur || '').trim().toLowerCase() === MASTER_KEY.toLowerCase();
        var ok = curMaster || (stored ? (h && h === stored) : (cur === DEFAULT_PW));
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
    if (t.id === 'fileInput' && t.files && t.files[0]) handleFile(t.files[0]);
    if (t.id === 'quizFile' && t.files && t.files[0]) handleQuizFile(t.files[0]);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Enter' && e.target && e.target.id === 'gatePw') doLogin(e.target.value);
  });
  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace('#', '');
    if (ROUTES.indexOf(h) >= 0 && h !== A.route) {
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
  /* 2026-12-26 — 「앱으로」·「교인 앱 열기」·「← 교인 앱으로」 링크가 방 코드를 잃지 않게 같은 방으로 보낸다 */
  function syncAppLinks() {
    $$('a[href^="index.html"]').forEach(function (a) {
      a.setAttribute('href', 'index.html?room=' + encodeURIComponent(ROOM));
    });
  }
  function boot() {
    syncAppLinks();
    fetch(IS_CHALLENGE ? 'assets/plan-btl.json' : 'assets/plan.json', { cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (p) { A.plan = p; if (Array.isArray(p) && p.length) TOTAL_DAYS = p.length; if (IS_CHALLENGE) START = '2027-01-04'; }).catch(function () { A.plan = []; })
      .then(function () {
        initFirebase();
        if (window.BQ) window.BQ.load().then(function () { if (A.ready) render(); });
        var h = (location.hash || '').replace('#', '');
        if (ROUTES.indexOf(h) >= 0) A.route = h;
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
