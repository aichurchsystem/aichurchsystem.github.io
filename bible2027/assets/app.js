/* ============================================================
   성경 1년 1독 · 공동체 앱
   2027-01-01 시작 · 365일 · 1,189장 · 글로벌비전교회
   ------------------------------------------------------------
   · localStorage에 먼저 저장(오프라인에서도 기록 유지)
   · Firebase Firestore(bible2027/rooms/gvch)로 방 안의 사람들과 실시간 공유
   · 묵상은 공개/비공개 선택. 비공개는 보안 규칙으로 본인만 읽을 수 있습니다.
   ============================================================ */
(function () {
  'use strict';

  var START = '2027-01-01';
  var DEFAULT_ROOM = 'gvch';
  var TOTAL_DAYS = 365;
  var TOTAL_CH = 1189;
  var TAGS = ['감사', '순종', '기도', '소망', '회개', '사랑', '믿음', '기쁨', '인내', '은혜'];
  /* 직분 제안 — 주일학교 부서 → 교역자·임원 순. 목록에 없는 값도 직접 입력해 저장할 수 있습니다. */
  var DEPTS = ['유치부', '유년부', '소년부', '중등부', '고등부', '대학부', '청년부', '집사', '권사', '장로', '전도사', '강도사', '목사'];
  var LS = { me: 'bible2027.me', data: 'bible2027.data', preview: 'bible2027.preview', draft: 'bible2027.draft', room: 'bible2027.room', fs: 'bible2027.fs' };
  var LS_EPOCH = 'bible2027.epoch';

  var S = {
    plan: [],
    me: { id: '', name: '', dept: '', joinedAt: '', rosterId: '', epoch: '' },
    startDate: START,   // 방 문서의 시작일(연도 초기화 뒤에는 다음 해 1월 1일)
    epoch: '',          // 방의 연도 초기화 시각 — 이 값이 바뀌면 새해로 다시 등록한다
    resetNotice: false, // 새해 등록 안내를 띄울지
    fs: '',             // 글자 크기 s/m/l (참석자가 고른 값, 없으면 관리자 값)
    done: {}, later: {}, amens: {}, comments: [], cheers: [], meds: [],
    rounds: {},         // day -> 독수(2 이상만 저장). 없으면 1독
    dayQuiz: {},        // day -> {c,t,at} 그날 퀴즈 최고 기록
    quizRun: null,      // 지금 푸는 중인 퀴즈 {day,list,idx,ans,done}
    quizBank: [],       // 관리자가 올린 문제은행(방 문서)
    members: {},        // uid -> member doc (다른 사람)
    roster: [],         // 관리자가 올린 교인 명부(방 문서)
    admin: {},          // 관리자 설정(본인 확인·비밀번호 방식)
    adminChecks: [],    // 관리자가 대신 체크한 기록
    rosterFilter: '',   // 명부 직분 필터
    obRoster: null,     // 온보딩에서 고른 명부 항목
    obTry: 0, obLockUntil: 0, roomDocLoaded: false,
    feed: [],           // 공개 묵상
    myMeds: [],         // 내 묵상(비공개 포함)
    room: DEFAULT_ROOM,
    roomName: '글로벌비전교회',
    tab: 'today',
    month: null,
    daySel: null,
    filter: 'all',
    cheerTarget: null,
    preview: null,      // 미리보기 일차(없으면 실제 오늘)
    conn: { state: 'local', text: '기기 저장' },
    draft: { day: null, text: '', open: false, pub: true, tags: [] },
    sheet: null,
    ready: false
  };

  /* ---------------------------------------------------------------- utils */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function todayISO() { return iso(new Date()); }
  function startDate() { return parseISO(S.startDate || START); }
  function startYear() { return String(S.startDate || START).slice(0, 4); }
  function daysBetween(a, b) { // b - a (일)
    return Math.round((parseISO(b) - parseISO(a)) / 86400000);
  }
  function dateOfDay(n) {
    var d = startDate(); d.setDate(d.getDate() + (n - 1)); return iso(d);
  }
  function dayOfDate(s) { return daysBetween(S.startDate || START, s) + 1; }
  function wdOf(s) { return ['일', '월', '화', '수', '목', '금', '토'][parseISO(s).getDay()]; }
  function fmtTime(t) {
    var d = new Date(t); if (isNaN(d)) return '';
    var h = d.getHours(), m = d.getMinutes();
    return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + ':' + pad(m);
  }
  function fmtDateLong(s) {
    var d = parseISO(s);
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + wdOf(s) + '요일';
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function uid() { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function avClass(key) {
    var h = 0, s = String(key || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997;
    return 'a' + (h % 6 + 1);
  }
  function firstName(name) { return String(name || '?').trim().slice(0, 1); }
  function toast(msg, gold) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.className = 'toast' + (gold ? ' gold' : ''); t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2400);
  }

  function roomNameOf(code) { return code === DEFAULT_ROOM ? '글로벌비전교회' : '공동체 방 ' + code; }
  function normName(s) { return String(s == null ? '' : s).replace(/\s+/g, '').trim(); }
  /* 비밀번호는 서버에 그대로 두지 않고 SHA-256 해시로만 저장·대조합니다. */
  function sha256(s) {
    try {
      if (!window.crypto || !window.crypto.subtle || !window.TextEncoder) return Promise.resolve('');
      var buf = new TextEncoder().encode('bible2027:' + String(s));
      return window.crypto.subtle.digest('SHA-256', buf).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      }).catch(function () { return ''; });
    } catch (e) { return Promise.resolve(''); }
  }
  function adminDoneOf(m, day) {
    if (!m) return '';
    for (var i = 0; i < S.adminChecks.length; i++) {
      var c = S.adminChecks[i];
      if (!c || !c.day || +c.day !== +day) continue;
      if ((c.uid && c.uid === m.id) || (c.rid && m.rosterId && c.rid === m.rosterId)) return c.at || '';
    }
    return '';
  }
  function memberDoneAt(m, day) {
    return (m.done && m.done[day]) || adminDoneOf(m, day) || '';
  }
  function rosterOf(name) {
    var n = normName(name);
    return S.roster.filter(function (r) { return normName(r.name) === n; });
  }
  function rosterRoles() {
    var seen = {};
    S.roster.forEach(function (r) { if (r && r.role) seen[r.role] = true; });
    var extra = Object.keys(seen).filter(function (r) { return DEPTS.indexOf(r) < 0; }).sort();
    return DEPTS.filter(function (d) { return seen[d]; }).concat(extra);
  }
  function setRoom(code) {
    code = String(code || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
    if (code.length < 2) code = DEFAULT_ROOM;
    S.room = code; S.roomName = roomNameOf(code);
    try { localStorage.setItem(LS.room, code); } catch (e) {}
  }

  /* ---------------------------------------------------------------- 저장 */
  function loadLocal() {
    try { var rc = localStorage.getItem(LS.room); if (rc) setRoom(rc); } catch (e) {}
    try { var lf = localStorage.getItem(LS.fs); if (lf === 's' || lf === 'm' || lf === 'l') S.fs = lf; } catch (e) {}
    try { var le = localStorage.getItem(LS_EPOCH); if (le) S.epoch = le; } catch (e) {}
    try { S.me = Object.assign(S.me, JSON.parse(localStorage.getItem(LS.me) || '{}')); } catch (e) {}
    try {
      var d = JSON.parse(localStorage.getItem(LS.data) || '{}');
      ['done', 'later', 'amens'].forEach(function (k) { if (d[k] && typeof d[k] === 'object') S[k] = d[k]; });
      if (Array.isArray(d.comments)) S.comments = d.comments;
      if (Array.isArray(d.cheers)) S.cheers = d.cheers;
      if (Array.isArray(d.meds)) S.meds = d.meds;
      if (d.rounds && typeof d.rounds === 'object') S.rounds = d.rounds;
      if (d.dayQuiz && typeof d.dayQuiz === 'object') S.dayQuiz = d.dayQuiz;
    } catch (e) {}
    try {
      var p = parseInt(localStorage.getItem(LS.preview) || '', 10);
      if (p >= 1 && p <= TOTAL_DAYS) S.preview = p;
    } catch (e) {}
  }
  function saveLocal() {
    try { localStorage.setItem(LS.me, JSON.stringify(S.me)); } catch (e) {}
    try {
      localStorage.setItem(LS.data, JSON.stringify({
        done: S.done, later: S.later, amens: S.amens, comments: S.comments, cheers: S.cheers, meds: S.meds,
        rounds: S.rounds, dayQuiz: S.dayQuiz
      }));
    } catch (e) {}
    try {
      if (S.preview) localStorage.setItem(LS.preview, String(S.preview));
      else localStorage.removeItem(LS.preview);
    } catch (e) {}
  }

  /* ---------------------------------------------------------------- 날짜/일차 */
  function realDay() { return clamp(dayOfDate(todayISO()), 1, TOTAL_DAYS); }
  function isBeforeStart() { return todayISO() < START; }
  function curDay() { return S.preview || realDay(); }
  function planOf(n) { return S.plan[clamp(n, 1, TOTAL_DAYS) - 1]; }
  function isPreviewing() { return !!S.preview && S.preview !== realDay(); }
  function dayState(n) { // done / later / miss / today / fut
    if (S.done[n]) return 'done';
    if (n === curDay()) return 'today';
    if (S.later[n]) return 'later';
    if (n < curDay()) return 'miss';
    return 'fut';
  }
  function streak() {
    var n = curDay(), s = 0;
    if (!S.done[n]) n = n - 1;
    while (n >= 1 && S.done[n]) { s++; n--; }
    return s;
  }
  function longestStreak() {
    var best = 0, cur = 0;
    for (var n = 1; n <= TOTAL_DAYS; n++) {
      if (S.done[n]) { cur++; if (cur > best) best = cur; } else cur = 0;
    }
    return best;
  }
  function doneDays() { var c = 0; for (var k in S.done) if (S.done[k]) c++; return c; }
  function chaptersDone() {
    var c = 0; for (var k in S.done) if (S.done[k]) { var p = planOf(+k); if (p) c += p.chapters; }
    return c;
  }
  function missedDays() {
    var out = [];
    for (var n = 1; n < curDay(); n++) if (!S.done[n]) out.push(n);
    return out;
  }
  function chaptersOf(list) { var c = 0; list.forEach(function (n) { c += planOf(n).chapters; }); return c; }
  function minutesOf(list) { var m = 0; list.forEach(function (n) { m += planOf(n).minutes; }); return m; }

  /* ---------------------------------------------------------------- 점수 (1,000점 만점)
     읽기 600 · 묵상 200 · 퀴즈 200 — 하루 배점은 각 600/365 · 200/365 · 200/365
     독수(2독·3독)는 그날 점수에 그대로 곱한다. 퀴즈를 안 풀고 묵상을 안 해도
     읽은 날은 그대로 저장되고 독수도 함께 남는다. */
  function roundsOf(day) { var r = Math.round(+S.rounds[day] || 0); return r >= 1 ? r : 1; }
  function medDaySet() {
    var set = {};
    S.meds.forEach(function (m) { if (m && m.day) set[+m.day] = 1; });
    S.myMeds.forEach(function (m) { if (m && m.day) set[+m.day] = 1; });
    return set;
  }
  function dayScoreOf(day, medSet) {
    var q = S.dayQuiz[day];
    return BQ.dayScore({
      done: !!S.done[day], med: !!(medSet ? medSet[day] : myMedForDay(day)),
      quizC: q ? q.c : 0, quizT: q ? q.t : 0, rounds: roundsOf(day)
    });
  }
  function myScores() {
    var medSet = medDaySet(), read = 0, med = 0, quiz = 0, days2 = 0, days3 = 0, maxR = 1,qzDays = 0;
    /* 누적 점수는 실제 날짜가 지난 날까지만 센다(미리보기로 앞날을 표시해도 총점은 그대로). */
    var limit = clamp(dayOfDate(todayISO()), 1, TOTAL_DAYS);
    for (var n = 1; n <= limit; n++) {
      var s = dayScoreOf(n, medSet);
      read += s.read; med += s.med; quiz += s.quiz;
      if (S.dayQuiz[n] && S.dayQuiz[n].t) qzDays++;
      if (S.done[n] && roundsOf(n) > 1) { days2++; if (roundsOf(n) > 2) days3++; }
      if (roundsOf(n) > maxR) maxR = roundsOf(n);
    }
    return { read: read, med: med, quiz: quiz, total: read + med + quiz,
      rounds: maxR, days2: days2, days3: days3, quizDays: qzDays, limit: limit };
  }
  function scoreText(v) { return BQ.fmtNum(v, 1); }
  function maxScoreText() { var r = myScores().rounds; return r > 1 ? (1000 * r).toLocaleString('ko-KR') : '1,000'; }

  /* ---------------------------------------------------------------- 공동체 계산 */
  function memberList() {
    var out = [];
    if (S.me.name) {
      out.push({ id: S.me.id, name: S.me.name, dept: S.me.dept, rosterId: S.me.rosterId || '', done: S.done, later: S.later,
        amens: S.amens, comments: S.comments, cheers: S.cheers, me: true, rounds: myScores().rounds });
    }
    var hid = (S.admin && Array.isArray(S.admin.hidden)) ? S.admin.hidden : [];
    Object.keys(S.members).forEach(function (id) {
      var m = S.members[id]; if (!m || !m.name) return;
      if (m.id === S.me.id || m.id === FB.uid || hid.indexOf(id) >= 0) return;
      if (!memberVisible(id, m)) return;
      out.push({ id: id, name: m.name, dept: m.dept || '', rosterId: m.rosterId || '', done: m.done || {}, later: m.later || {},
        amens: m.amens || {}, comments: Array.isArray(m.comments) ? m.comments : [],
        cheers: Array.isArray(m.cheers) ? m.cheers : [], me: false,
        scores: m.scores || null, rounds: Math.max(1, Math.round(+m.rounds || 1)),
        roundsInfo: m.roundsInfo || null, quizDays: +m.quizDays || 0 });
    });
    return out;
  }
  function scoresOfMember(m) {
    if (m && m.me) return myScores();
    var s = (m && m.scores) || {};
    var read = +s.read || 0, med = +s.med || 0, quiz = +s.quiz || 0;
    return { read: read, med: med, quiz: quiz, total: +s.total || (read + med + quiz), rounds: Math.max(1, Math.round(+(m && m.rounds) || 1)) };
  }
  function doneCountOf(m) { var c = 0; for (var k in m.done) if (m.done[k]) c++; return c; }
  function chaptersOfMember(m) {
    var c = 0; for (var k in m.done) if (m.done[k]) { var p = planOf(+k); if (p) c += p.chapters; }
    return c;
  }
  function streakOf(done, day) {
    var n = day, s = 0;
    if (!done[n]) n = n - 1;
    while (n >= 1 && done[n]) { s++; n--; }
    return s;
  }
  function todayReaders() {
    var d = curDay();
    return memberList().filter(function (m) { return !!m.done[d]; });
  }
  function amenCount(id) {
    var c = 0;
    memberList().forEach(function (m) { if (m.amens[id]) c++; });
    return c;
  }
  function commentsFor(id) {
    var out = [];
    memberList().forEach(function (m) {
      (m.comments || []).forEach(function (c) { if (c && c.medId === id) out.push(Object.assign({ who: m.name, dept: m.dept }, c)); });
    });
    out.sort(function (a, b) { return (a.at || '') < (b.at || '') ? -1 : 1; });
    return out;
  }
  function cheersFor(id) {
    var n = 0;
    memberList().forEach(function (m) { (m.cheers || []).forEach(function (c) { if (c && c.to === id) n++; }); });
    return n;
  }
  function weekRate7() {
    var total = memberList().length, sum = 0, cnt = 0;
    for (var i = 0; i < 7; i++) {
      var n = curDay() - i; if (n < 1) continue;
      var r = 0;
      memberList().forEach(function (m) { if (m.done[n]) r++; });
      sum += total ? r / total : 0; cnt++;
    }
    return cnt ? Math.round(sum / cnt * 100) : 0;
  }
  function maxStreakAll() {
    var best = 0;
    memberList().forEach(function (m) { var s = streakOf(m.done, curDay()); if (s > best) best = s; });
    return best;
  }
  function communityChapters() {
    var total = 0;
    memberList().forEach(function (m) { total += chaptersOfMember(m); });
    return total;
  }

  /* ---------------------------------------------------------------- 연도 초기화 · 글자 크기 */
  function resetAt() {
    var y = S.admin && S.admin.yearReset;
    return (y && y.at) ? String(y.at) : '';
  }
  function removedSet() {
    var set = {};
    var adm = S.admin || {};
    (Array.isArray(adm.removed) ? adm.removed : []).forEach(function (x) {
      if (!x) return;
      if (x.uid) set['u:' + x.uid] = x.at || '1';
      if (x.rid) set['r:' + x.rid] = x.at || '1';
    });
    (Array.isArray(adm.hidden) ? adm.hidden : []).forEach(function (u) { if (!set['u:' + u]) set['u:' + u] = '1'; });
    return set;
  }
  /* 관리자가 뺀 사람 — 그 뒤에 다시 등록했으면 새 사람으로 다시 보인다. */
  function isRemoved(key, at) {
    var k = removedSet()[key];
    if (!k) return false;
    if (k === '1') return true;
    return !(at && String(at) > String(k));
  }
  function memberVisible(id, m) {
    if (!m || !m.name) return false;
    if (isRemoved('u:' + id, m.joinedAt)) return false;
    if (m.rosterId && isRemoved('r:' + m.rosterId, m.joinedAt)) return false;
    var at = resetAt();
    if (at && String(m.epoch || '') !== at) return false;
    return true;
  }
  function medVisible(m) {
    if (!m) return false;
    var at = resetAt();
    if (at && String(m.at || '') < at) return false;
    if (m.owner) {   /* 명부에서 뺀 사람의 지난 묵상도 함께 숨긴다(새로 쓴 것은 보인다) */
      var k = removedSet()['u:' + m.owner];
      if (k) return k === '1' ? false : String(m.at || '') > k;   /* 뺀 뒤에 쓴 묵상만 보인다 */
    }
    return true;
  }
  /* 관리자가 연도를 초기화하면 이 기기의 지난해 기록을 비우고 새해 등록으로 돌린다. */
  function syncYearReset() {
    var at = resetAt();
    if (!at) return;
    if (at === S.epoch) return;
    S.epoch = at;
    S.resetNotice = true;
    try { localStorage.setItem(LS_EPOCH, at); } catch (e) {}
    if (!S.me.name) { if (typeof showOnboard === 'function') showOnboard(); return; }   /* 아직 등록 전이면 새해 등록 안내만 */
    if (String(S.me.epoch || '') === at) return;  /* 이미 새해로 등록한 기기 */
    S.done = {}; S.later = {}; S.rounds = {}; S.dayQuiz = {}; S.amens = {}; S.comments = []; S.cheers = [];
    S.meds = []; S.myMeds = []; S.feed = [];
    S.draft = { day: null, text: '', open: false, pub: true, tags: [] };
    S.me = { id: FB.uid || '', name: '', dept: '', joinedAt: '', rosterId: '', epoch: at };
    S.obRoster = null; S.obTry = 0; S.resetNotice = true;
    try {
      localStorage.removeItem(LS.me); localStorage.removeItem(LS.data); localStorage.removeItem('bible2027.verified');
      localStorage.removeItem(LS.draft);
    } catch (e) {}
    if (FB.ready && FB.uid) {
      FB.db.doc('bible2027/' + S.room + '/members/' + FB.uid).set({
        name: '', dept: '', rosterId: '', done: {}, later: {}, amens: {}, comments: [], cheers: [],
        scores: { read: 0, med: 0, quiz: 0, total: 0 }, rounds: 1, dayRounds: {}, roundsInfo: { days2: 0, days3: 0, maxRound: 1 },
        quiz: {}, quizDays: 0, epoch: at, updatedAt: new Date().toISOString()
      }, { merge: false }).catch(function () {});
    }
    saveLocal();
    if (typeof showOnboard === 'function') showOnboard();
    toast('새해 등록을 다시 해 주세요', true);
  }
  /* 글자 크기 — 참석자가 고른 값이 있으면 그것, 없으면 관리자가 정한 값 */
  function fontSizeOf() {
    var mine = S.fs;
    if (mine === 's' || mine === 'm' || mine === 'l') return mine;
    var v = S.admin && S.admin.fontSize;
    return (v === 's' || v === 'm' || v === 'l') ? v : 'm';
  }
  function applyFontScale() {
    var v = fontSizeOf();
    if (document.documentElement.getAttribute('data-fs') !== v) document.documentElement.setAttribute('data-fs', v);
  }
  function setFontSize(v) {
    S.fs = (v === 's' || v === 'm' || v === 'l') ? v : '';
    try { if (S.fs) localStorage.setItem(LS.fs, S.fs); else localStorage.removeItem(LS.fs); } catch (e) {}
    applyFontScale();
  }

  /* ---------------------------------------------------------------- Firebase */
  var FB = { app: null, db: null, auth: null, uid: '', unsub: [], ready: false, writing: 0 };

  function setConn(state, text) {
    S.conn = { state: state, text: text };
    var el = $('[data-live]');
    if (el) { el.setAttribute('data-state', state); el.querySelector('[data-live-text]').textContent = text; }
  }

  function initFirebase() {
    var CFG = window.FIREBASE_CONFIG;
    if (!CFG || !window.firebase) { setConn('local', '기기 저장'); return; }
    try {
      FB.app = window.firebase.apps.length ? window.firebase.app() : window.firebase.initializeApp(CFG);
      FB.db = window.firebase.firestore();
      FB.auth = window.firebase.auth();
      setConn('connecting', '연결 중');
      FB.auth.onAuthStateChanged(function (u) {
        if (u) { FB.uid = u.uid; onSignedIn(); } else signIn();
      });
    } catch (e) {
      setConn('offline', '기기 저장');
    }
  }
  var signTries = 0;
  function signIn() {
    if (!FB.auth) return;
    FB.auth.signInAnonymously().then(function () { signTries = 0; }).catch(function (err) {
      var code = (err && err.code) || '';
      signTries++;
      if (/too-many-requests/.test(code)) {
        setConn('offline', '연결 대기');
        if (signTries <= 8) setTimeout(function () { if (!FB.auth.currentUser) signIn(); }, 60000);
        return;
      }
      setConn('error', '연결 안 됨');
      if (signTries <= 5) setTimeout(function () { if (!FB.auth.currentUser) signIn(); }, 4000 * signTries);
    });
  }

  function onSignedIn() {
    S.me.id = FB.uid;
    S.me.joinedAt = S.me.joinedAt || new Date().toISOString();
    saveLocal();
    var base = FB.db.doc('bible2027/' + S.room + '/members/' + FB.uid);
    // 방 정보(최초 1회, 쓰기 권한 있는 사용자면 무해)
    var roomSeed = { name: S.roomName, note: '성경 1년 1독' };
    if (!S.roomDocLoaded) roomSeed.startDate = S.startDate || START;   /* 이미 정해진 시작일은 건드리지 않는다 */
    FB.db.doc('bible2027/' + S.room).set(roomSeed, { merge: true }).catch(function () {});

    FB.unsub.push(base.onSnapshot(function (snap) {
      FB.ready = true;
      var d = snap.data();
      if (d) mergeRemote(d);
      setConn('live', '실시간 연결');
      pushMine();
      flushMeds();
      scheduleRender();
    }, function () { setConn('error', '연결 안 됨'); }));

    FB.unsub.push(FB.db.collection('bible2027/' + S.room + '/members').onSnapshot(function (snap) {
      var m = {};
      snap.forEach(function (doc) {
        if (doc.id === FB.uid) return;
        var d = doc.data() || {}; d.id = doc.id; m[doc.id] = d;
      });
      S.members = m;
      scheduleRender();
    }, function () {}));

    // 관리자가 올린 명부·설정·대신 체크한 기록 (방 문서)
    FB.unsub.push(FB.db.doc('bible2027/' + S.room).onSnapshot(function (snap) {
      var d = snap.data() || {};
      S.roster = Array.isArray(d.roster) ? d.roster : [];
      S.admin = (d.admin && typeof d.admin === 'object') ? d.admin : {};
      S.adminChecks = Array.isArray(d.adminChecks) ? d.adminChecks : [];
      if (typeof d.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.startDate)) S.startDate = d.startDate;
      if (Array.isArray(d.quizBank)) { S.quizBank = d.quizBank; BQ.setCustom(d.quizBank); }
      S.roomDocLoaded = true;
      applyFontScale();
      syncYearReset();
      if (S._rosterRes) { var rr = S._rosterRes; S._rosterRes = null; rr(); }
      var changed = false;
      S.adminChecks.forEach(function (c) {
        if (!c || !c.day) return;
        var mine = (c.uid && c.uid === FB.uid) || (c.rid && S.me.rosterId && c.rid === S.me.rosterId);
        if (mine && !S.done[c.day]) { S.done[c.day] = c.at || new Date().toISOString(); changed = true; }
      });
      if (changed) saveLocal();
      scheduleRender();
    }, function () {}));

    FB.unsub.push(FB.db.collection('bible2027/' + S.room + '/meditations')
      .where('public', '==', true).limit(200)
      .onSnapshot(function (snap) {
        var out = [];
        snap.forEach(function (doc) { var d = doc.data() || {}; d.id = doc.id; out.push(d); });
        out.sort(function (a, b) { return (a.at || '') < (b.at || '') ? 1 : -1; });
        S.feed = out;
        scheduleRender();
      }, function () {}));

    FB.unsub.push(FB.db.collection('bible2027/' + S.room + '/meditations')
      .where('owner', '==', FB.uid)
      .onSnapshot(function (snap) {
        var out = [];
        snap.forEach(function (doc) { var d = doc.data() || {}; d.id = doc.id; d.mine = true; out.push(d); });
        // 로컬에만 있던 묵상은 유지(아직 못 올라간 것)
        S.myMeds = out.filter(medVisible);
        scheduleRender();
      }, function () {}));
  }

  function mergeRemote(d) {
    var changed = false;
    if (S.epoch && String(d.epoch || '') !== S.epoch) return;   /* 지난해 문서는 새해 기록에 섞지 않는다 */
    if (d.name && !S.me.name) { S.me.name = d.name; changed = true; }
    if (d.name) S.me.name = d.name;
    if (typeof d.dept === 'string' && d.dept) S.me.dept = d.dept;
    if (d.rosterId) S.me.rosterId = d.rosterId;
    var done = d.done || {};
    Object.keys(done).forEach(function (k) { if (done[k] && !S.done[k]) { S.done[k] = done[k]; changed = true; } });
    var later = d.later || {};
    Object.keys(later).forEach(function (k) { if (later[k] && !S.later[k]) S.later[k] = later[k]; });
    var amens = d.amens || {};
    Object.keys(amens).forEach(function (k) { if (amens[k]) S.amens[k] = true; });
    if (Array.isArray(d.comments)) {
      var ids = {};
      S.comments.forEach(function (c) { ids[c.id] = true; });
      d.comments.forEach(function (c) { if (c && c.id && !ids[c.id]) { S.comments.push(c); changed = true; } });
    }
    if (Array.isArray(d.cheers)) {
      var ids2 = {};
      S.cheers.forEach(function (c) { ids2[c.id] = true; });
      d.cheers.forEach(function (c) { if (c && c.id && !ids2[c.id]) S.cheers.push(c); });
    }
    /* 독수 · 퀴즈 기록은 기기 사이에 합친다(큰 쪽·높은 쪽을 남긴다) */
    var dr = d.dayRounds || {};
    Object.keys(dr).forEach(function (k) {
      var v = Math.round(+dr[k] || 0);
      if (v > roundsOf(+k)) { S.rounds[k] = v; changed = true; }
    });
    var dq = d.quiz || {};
    Object.keys(dq).forEach(function (k) {
      var r = dq[k]; if (!r || !r.t) return;
      var cur = S.dayQuiz[k];
      if (!cur || (r.c / r.t) > (cur.c / (cur.t || 1))) { S.dayQuiz[k] = { c: r.c, t: r.t, at: r.at || '' }; changed = true; }
    });
    if (changed) saveLocal();
  }

  var pushT = null;
  function pushMine() {
    if (!FB.ready || !FB.uid) return;
    clearTimeout(pushT);
    pushT = setTimeout(function () {
      var sc = myScores();
      var r1 = function (v) { return Math.round((+v || 0) * 10) / 10; };
      var payload = {
        name: S.me.name || '', dept: S.me.dept || '', rosterId: S.me.rosterId || '', joinedAt: S.me.joinedAt || new Date().toISOString(),
        done: S.done, later: S.later, amens: S.amens, comments: S.comments, cheers: S.cheers,
        scores: { read: r1(sc.read), med: r1(sc.med), quiz: r1(sc.quiz), total: r1(sc.total) },
        rounds: sc.rounds, dayRounds: S.rounds, roundsInfo: { days2: sc.days2, days3: sc.days3, maxRound: sc.rounds },
        quiz: S.dayQuiz, quizDays: sc.quizDays,
        epoch: S.epoch || '',
        lastSeen: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      FB.db.doc('bible2027/' + S.room + '/members/' + FB.uid).set(payload, { merge: true })
        .catch(function () { setConn('offline', '저장 대기'); });
    }, 350);
  }

  var medPushT = null;
  function flushMeds() {
    if (!FB.ready || !FB.uid) return;
    clearTimeout(medPushT);
    medPushT = setTimeout(function () {
      S.meds.forEach(function (m) {
        if (m.synced) return;
        FB.db.doc('bible2027/' + S.room + '/meditations/' + m.id).set({
          owner: FB.uid, day: m.day, text: m.text, public: !!m.public, tags: m.tags || [], at: m.at,
          name: S.me.name, dept: S.me.dept
        }, { merge: true }).then(function () {
          m.synced = true; saveLocal();
        }).catch(function () {});
      });
    }, 250);
  }

  /* ---------------------------------------------------------------- 앱 동작 */
  function setDone(day, on) {
    if (on) { S.done[day] = new Date().toISOString(); delete S.later[day]; if (!S.rounds[day]) S.rounds[day] = 1; }
    else { delete S.done[day]; delete S.rounds[day]; }
    saveLocal(); pushMine(); render(); if (on) toast(day + '일차 · 읽었어요 표시했습니다', true);
  }
  /* 독수 — 1독·2독·3독… 고르면 그날 점수에 그만큼 곱한다. 2독 이상은 읽음으로도 표시된다. */
  function setRound(day, n) {
    n = clamp(Math.round(+n || 1), 1, 9);
    if (n > 1) { if (!S.done[day]) { S.done[day] = new Date().toISOString(); delete S.later[day]; } S.rounds[day] = n; }
    else delete S.rounds[day];
    saveLocal(); pushMine(); render();
    var s = dayScoreOf(day);
    toast(n > 1 ? day + '일차 · ' + n + '독 (그날 점수 ' + n + '배 · ' + scoreText(s.total) + '점)' : day + '일차 · 1독으로 되돌렸습니다', n > 1);
  }
  function toggleLater(day) {
    if (S.later[day]) { delete S.later[day]; toast('보류를 취소했습니다'); }
    else { S.later[day] = true; delete S.done[day]; toast('나중에 읽기로 표시했습니다'); }
    saveLocal(); pushMine(); render();
  }
  function saveMeditation(day, text, isPublic, tags) {
    text = String(text || '').trim();
    if (!text) { toast('묵상 내용을 먼저 적어 주세요'); return; }
    var existing = myMedForDay(day);
    var id = existing ? existing.id : (FB.uid ? FB.uid.slice(0, 8) + '-' + day : uid());
    var rec = { id: id, day: day, text: text, public: !!isPublic, tags: tags || [], at: new Date().toISOString() };
    S.meds = S.meds.filter(function (m) { return m.id !== id; }).concat([rec]);
    saveLocal();
    if (FB.ready) {
      FB.db.doc('bible2027/' + S.room + '/meditations/' + id).set({
        owner: FB.uid, day: day, text: text, public: !!isPublic, tags: tags || [], at: rec.at,
        name: S.me.name, dept: S.me.dept
      }, { merge: true }).then(function () { rec.synced = true; saveLocal(); }).catch(function () {});
    }
    S.draft = { day: day, text: '', open: false, pub: true, tags: [] };
    try { localStorage.removeItem(LS.draft); } catch (e) {}
    pushMine();
    toast(isPublic ? '묵상이 공동체 피드에 올라갔습니다' : '나만 보는 묵상으로 저장했습니다', true);
    render();
  }
  function toggleAmen(medId) {
    if (S.amens[medId]) delete S.amens[medId]; else S.amens[medId] = true;
    saveLocal(); pushMine(); render();
  }
  function addComment(medId, text) {
    text = String(text || '').trim(); if (!text) return;
    S.comments.push({ id: uid(), medId: medId, text: text, at: new Date().toISOString() });
    saveLocal(); pushMine(); render();
    toast('댓글을 남겼습니다');
  }
  function sendCheer(toId) {
    S.cheers.push({ id: uid(), to: toId, at: new Date().toISOString() });
    saveLocal(); pushMine();
    toast('응원을 보냈습니다', true);
  }

  /* ---------------------------------------------------------------- 성경 퀴즈 */
  function quizPlan(day) { return planOf(day); }
  function quizListFor(day) { return BQ.pick(quizPlan(day), day, 10); }
  function quizInCount(list) { return list.filter(function (x) { return x.t === 'in'; }).length; }
  function quizStart(day) {
    var list = quizListFor(day);
    if (!list.length) { toast('문제를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요'); return; }
    S.quizRun = { day: day, list: list, idx: 0, ans: [], done: false };
    openSheet('<div id="qzRoot"></div>', { name: 'quiz' });
    quizSheetRender();
  }
  function quizPick(i) {
    var r = S.quizRun; if (!r || r.done) return;
    if (r.ans[r.idx] != null) return;
    r.ans[r.idx] = i;
    quizSheetRender();
  }
  function quizNext() {
    var r = S.quizRun; if (!r) return;
    if (r.ans[r.idx] == null) { toast('보기를 먼저 골라 주세요'); return; }
    if (r.idx >= r.list.length - 1) { quizFinish(); return; }
    r.idx++;
    quizSheetRender();
  }
  function quizFinish() {
    var r = S.quizRun; if (!r) return;
    var c = 0, t = r.list.length;
    r.list.forEach(function (q, i) { if (r.ans[i] === q.a) c++; });
    var prev = S.dayQuiz[r.day];
    var best = !prev || (c / t) >= (prev.c / (prev.t || 1));
    if (best) S.dayQuiz[r.day] = { c: c, t: t, at: new Date().toISOString() };
    r.done = true;
    r.result = { c: c, t: t, best: best, points: BQ.quizScore(c, t) * roundsOf(r.day) };
    saveLocal(); pushMine(); quizSheetRender(); render();
    toast('퀴즈 ' + t + '문제 중 ' + c + '문제 정답 · +' + scoreText(QZ_earned(r.day)) + '점', true);
  }
  function QZ_earned(day) { var q = S.dayQuiz[day]; return q ? BQ.quizScore(q.c, q.t) * roundsOf(day) : 0; }
  var QZ_NUM = ['\u2460', '\u2461', '\u2462', '\u2463', '\u2464', '\u2465'];
  function quizTagOf(q) {
    if (q.t === 'in') return '<span class="qtag in">본문</span>';
    if (q.t === 'book') return '<span class="qtag bk">같은 책 복습</span>';
    return '<span class="qtag bk">복습</span>';
  }
  function quizBodyHTML() {
    var r = S.quizRun; if (!r) return '';
    var p = planOf(r.day), t = r.list.length;
    var head = '<div class="sh-top"><div><h2>오늘의 성경 퀴즈</h2><p>' + r.day + '일차 · ' + esc(p.label) + '</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>';
    if (r.done) {
      var res = r.result || { c: 0, t: t, points: 0 };
      var prev = S.dayQuiz[r.day];
      return head + '<div class="sh-body"><div class="qz-result">' +
        '<div class="qz-rtop"><span class="qz-rlabel">정답</span><b>' + res.c + '</b><small>/ ' + t + '</small></div>' +
        '<div class="qz-rpts">+' + scoreText(res.points) + '<small>점</small></div>' +
        '<div class="qz-rnote">' + (res.best ? '이번 기록으로 저장했습니다' : '이전에 더 잘 푼 기록을 그대로 둡니다') +
        ' · 하루 퀴즈 만점 ' + scoreText(BQ.P.PER_DAY_QUIZ * roundsOf(r.day)) + '점' + (roundsOf(r.day) > 1 ? ' (' + roundsOf(r.day) + '독)' : '') + '</div></div>' +
        '<div class="qz-list">' + r.list.map(function (q, i) {
          var ok = r.ans[i] === q.a;
          return '<div class="qz-row ' + (ok ? 'ok' : 'no') + '"><span class="n">' + (i + 1) + '</span>' +
            '<div><b>' + esc(q.q) + '</b><span>' + (ok ? '정답' : '오답 · 정답 ' + QZ_NUM[q.a] + ' ' + esc(q.o[q.a] || '')) + ' · ' + esc(q.r) + '</span></div></div>';
        }).join('') + '</div></div>' +
        '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">닫기</button>' +
        '<button class="btn btn-gold" data-act="quiz-retry" data-day="' + r.day + '">다시 풀기</button></div>';
    }
    var q = r.list[r.idx];
    if (!q) return head + '<div class="sh-body"><div class="p">문제가 없습니다.</div></div>';
    var pick = r.ans[r.idx];
    var answered = pick != null;
    var correct = answered && pick === q.a;
    var inN = quizInCount(r.list);
    var opts = q.o.map(function (o, i) {
      var cls = '';
      if (answered) {
        if (i === q.a) cls = ' right';
        else if (i === pick) cls = ' wrong';
        else cls = ' dim';
      }
      return '<button class="qz-opt' + cls + '" data-act="quiz-ans" data-i="' + i + '"' + (answered ? ' disabled' : '') + '>' +
        '<b>' + QZ_NUM[i] + '</b><span>' + esc(o) + '</span></button>';
    }).join('');
    var fb = '';
    if (answered) {
      fb = '<div class="qz-fb ' + (correct ? 'ok' : 'no') + '"><b>' + (correct ? '정답입니다' : '아닙니다 · 정답은 ' + QZ_NUM[q.a] + ' ' + esc(q.o[q.a] || '')) + '</b>' +
        (q.e ? '<span>' + esc(q.e) + '</span>' : '') + '<em>' + esc(q.r) + '</em></div>';
    }
    return head + '<div class="sh-body qz">' +
      '<div class="qz-hd"><span class="qz-step">문제 <b>' + (r.idx + 1) + '</b> / ' + r.list.length + '</span>' +
      '<span class="qz-meta">' + (inN ? '본문 ' + inN + ' · ' : '') + '복습 ' + (r.list.length - inN) + '</span>' +
      '<span class="qz-now">' + scoreText(QZ_earned(r.day)) + '점</span></div>' +
      '<div class="qz-prog"><i style="width:' + Math.round((r.idx + (answered ? 1 : 0)) / r.list.length * 100) + '%"></i></div>' +
      '<div class="qz-q"><div class="qz-ref">' + quizTagOf(q) + '<span>' + esc(q.b) + '</span></div><p>' + esc(q.q) + '</p></div>' +
      '<div class="qz-opts">' + opts + '</div>' + fb + '</div>' +
      '<div class="sh-foot">' + (r.idx > 0 ? '<button class="btn btn-line" data-act="quiz-prev">이전</button>' : '<button class="btn btn-line" data-act="sheet-close">그만두기</button>') +
      '<button class="btn btn-gold" data-act="quiz-next"' + (answered ? '' : ' disabled') + '>' +
      (r.idx >= r.list.length - 1 ? '결과 보기' : '다음 문제') + '</button></div>';
  }
  function quizSheetRender() {
    var el = $('#qzRoot'); if (!el) { if (S.quizRun) openSheet('<div id="qzRoot"></div>', { name: 'quiz' }); el = $('#qzRoot'); }
    if (el) el.innerHTML = quizBodyHTML();
  }
  function quizCardHTML(n) {
    var list = quizListFor(n);
    var inN = quizInCount(list), bk = list.length - inN;
    var q = S.dayQuiz[n];
    var pts = QZ_earned(n);
    var max = BQ.P.PER_DAY_QUIZ * roundsOf(n);
    var pct = q && q.t ? Math.round(q.c / q.t * 100) : 0;
    var ring = q ? '<div class="qzn"><b>' + q.c + '</b><small>/' + q.t + '</small></div>' : '<div class="qzn"><b>' + list.length + '</b><small>문제</small></div>';
    return '<section class="card quiz"><div class="card-hd"><h3>오늘의 성경 퀴즈</h3>' +
      '<div class="right">' + (inN ? '<span class="chip gold">본문 ' + inN + '</span>' : '') +
      (bk ? '<span class="chip navy">복습 ' + bk + '</span>' : '') + '</div></div>' +
      '<div class="qz-bar"><div class="qz-ico">' + ico('book', 17) + '</div>' +
      '<div class="qz-tx"><b>' + (q ? '정답률 ' + pct + '% · +' + scoreText(pts) + '점' : '그날 본문에서 ' + list.length + '문제') + '</b>' +
      '<span>' + esc(planOf(n).label) + ' · 하루 만점 ' + scoreText(max) + '점' + (roundsOf(n) > 1 ? ' (' + roundsOf(n) + '독)' : '') + '</span></div>' + ring + '</div>' +
      '<div class="qz-progl"><i style="width:' + (q ? pct : 0) + '%"></i></div>' +
      '<button class="btn ' + (q ? 'btn-line' : 'btn-gold') + '" style="width:100%;height:34px;margin-top:9px" data-act="quiz-open" data-day="' + n + '">' +
      (q ? '다시 풀기' : '퀴즈 풀기') + '</button></section>';
  }

  /* ---------------------------------------------------------------- 렌더 */
  var renderQueued = false;
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    setTimeout(function () {
      renderQueued = false;
      var ae = document.activeElement;
      if (ae && /INPUT|TEXTAREA/.test(ae.tagName) && $('#view').contains(ae)) {
        setTimeout(scheduleRender, 1200);   // 입력 중이면 잠시 뒤 다시 그린다
        return;
      }
      render();
    }, 40);
  }

  function mark() {
    return '<svg class="mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">' +
      '<circle cx="20" cy="20" r="18.3" stroke="url(#mg)" stroke-width="1.1" opacity=".9"/>' +
      '<path d="M19.4 15.6c-2.2-1.3-4.8-1.8-7.7-1.8-.5 0-.9.4-.9.9v9.3c0 .5.4.9.9.9 2.9 0 5.5.5 7.7 1.8" fill="url(#mb)" stroke="#93712F" stroke-width=".75" stroke-linejoin="round"/>' +
      '<path d="M20.6 15.6c2.2-1.3 4.8-1.8 7.7-1.8.5 0 .9.4.9.9v9.3c0 .5-.4.9-.9.9-2.9 0-5.5.5-7.7 1.8" fill="url(#mb)" stroke="#93712F" stroke-width=".75" stroke-linejoin="round"/>' +
      '<path d="M20 15.9v10.2" stroke="#6E5222" stroke-width=".9" opacity=".45"/></svg>';
  }

  var ICON = {
    today: '<path d="M12 6.6C9.9 5.2 7.3 4.7 4 4.7v13.6c3.3 0 5.9.5 8 1.9 2.1-1.4 4.7-1.9 8-1.9V4.7c-3.3 0-5.9.5-8 1.9z"/><path d="M12 6.6v13.6"/>',
    plan: '<rect x="3.2" y="5" width="17.6" height="15.4" rx="3"/><path d="M3.2 9.6h17.6M8 3.4v3.2M16 3.4v3.2"/><path d="M7.6 13.4h1.2M11.4 13.4h1.2M15.2 13.4h1.2M7.6 16.8h1.2M11.4 16.8h1.2"/>',
    feed: '<path d="M4.2 19.8c-.4-3.1.6-6.3 3.2-8.9 2.6-2.6 6.4-4 10.4-4.6.6 4-.8 7.8-3.4 10.4-2.6 2.6-5.8 3.6-8.9 3.2z"/><path d="M4.6 19.4L14 10"/><path d="M9.4 14.6h4.4"/>',
    together: '<circle cx="9" cy="8.4" r="3.2"/><path d="M3.2 19.4c.5-3 2.9-5 5.8-5s5.3 2 5.8 5"/><path d="M16.4 6.1a3 3 0 0 1 0 5.8"/><path d="M17.6 14.6c2.1.5 3.6 2.3 3.9 4.8"/>',
    me: '<path d="M4 20h16"/><path d="M6.4 20v-6.2M11 20V6.6M15.6 20v-8.8M20.2 20V9.8"/>',
    bell: '<path d="M18 15.6V10a6 6 0 1 0-12 0v5.6l-1.6 2.2h15.2z"/><path d="M9.6 20.4a2.6 2.6 0 0 0 4.8 0"/>',
    gear: '<circle cx="12" cy="12" r="3.1"/><path d="M19.4 14.4a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2a1.9 1.9 0 1 1-3.8 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a1.9 1.9 0 1 1 0-3.8h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a1.9 1.9 0 1 1 3.8 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1h.2a1.9 1.9 0 1 1 0 3.8h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    check: '<path d="M4.5 12.6l4.7 4.7L19.6 7"/>',
    fire: '<path d="M12.7 2.2c.4 3 2.1 4.3 3.5 5.7 1.6 1.6 2.8 3.2 2.8 5.8 0 3.9-3.1 7-6.9 7s-6.9-3.1-6.9-7c0-2 .9-3.6 2-5 .3 1.4 1.1 2.3 2 2.6-.5-3.6.8-6.9 3.5-9.1z"/>',
    amen: '<path d="M12 21V3M8.2 6.6L12 3l3.8 3.6"/><path d="M6 21h12"/>',
    cmt: '<path d="M20.4 12.2c0 4-3.8 7.2-8.4 7.2-1 0-2-.15-2.9-.42L4.4 20.4l1.3-3.6c-1.2-1.3-1.9-2.9-1.9-4.6 0-4 3.8-7.2 8.4-7.2s8.2 3.2 8.2 7.2z"/>',
    heart: '<path d="M12 20.4c-4.6-2.6-7.6-5.4-7.6-9A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.6 3.8c0 3.6-3 6.4-7.6 9z"/>',
    left: '<path d="M14.5 5.5L8 12l6.5 6.5"/>', right: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.4"/><path d="M15.6 15.6L21 21"/>',
    users: '<circle cx="9" cy="8.4" r="3.2"/><path d="M3.2 19.4c.5-3 2.9-5 5.8-5s5.3 2 5.8 5"/><path d="M16.4 6.1a3 3 0 0 1 0 5.8"/><path d="M17.6 14.6c2.1.5 3.6 2.3 3.9 4.8"/>',
    book: '<path d="M12 6.6C9.9 5.2 7.3 4.7 4 4.7v13.6c3.3 0 5.9.5 8 1.9 2.1-1.4 4.7-1.9 8-1.9V4.7c-3.3 0-5.9.5-8 1.9z" stroke-linejoin="round"/><path d="M12 6.6v13.6"/>',
    medal: '<circle cx="12" cy="14.6" r="5.2"/><path d="M8.4 10.2L6 3.4h4.2L12 7l1.8-3.6H18l-2.4 6.8"/>'
  };
  function ico(name, w) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' +
      (w ? ' width="' + w + '" height="' + w + '"' : '') + '>' + ICON[name] + '</svg>';
  }
  function fireIcon() {
    return '<svg viewBox="0 0 24 24" fill="currentColor">' + ICON.fire + '</svg>';
  }

  function render() {
    if (!S.ready) return;
    applyFontScale();
    var onboard = $('#onboard');
    if (!S.me.name) { showOnboard(); obRenderBoard(); return; }
    if (onboard) onboard.hidden = true;

    renderAppbar(); renderTabbar(); renderRails();
    var v = $('#view');
    var scroll = v.scrollTop;
    var focus = document.activeElement;
    var focusId = focus && focus.dataset && focus.dataset.focus ? focus.dataset.focus : null;
    var selStart = focus && focus.selectionStart, selEnd = focus && focus.selectionEnd;

    if (S.tab === 'today') v.innerHTML = viewToday();
    else if (S.tab === 'plan') v.innerHTML = viewPlan();
    else if (S.tab === 'feed') v.innerHTML = viewFeed();
    else if (S.tab === 'together') v.innerHTML = viewTogether();
    else v.innerHTML = viewMe();

    if (focusId) {
      var again = $('[data-focus="' + focusId + '"]');
      if (again) { again.focus(); try { again.setSelectionRange(selStart, selEnd); } catch (e) {} }
    }
  }

  function renderAppbar() {
    var d = planOf(curDay());
    var titles = { plan: '통독표', feed: '묵상', together: '함께 걷는 중', me: '내 기록' };
    var subs = {
      plan: '365일 · 1,189장 · 66권',
      feed: d.md + ' · ' + d.label,
      together: S.roomName + ' · ' + memberList().length + '명',
      me: S.me.name + ' · ' + d.md
    };
    var right = '<div data-live class="live" data-state="' + S.conn.state + '"><i></i><span data-live-text>' + esc(S.conn.text) + '</span></div>' +
      '<button class="icon-btn" data-act="settings" aria-label="설정">' + ico('gear') + '</button>';
    var html;
    if (S.tab === 'today') {
      html = '<div class="brand"><div class="brand-txt"><div class="brand-name">성경 1년 1독</div>' +
        '<div class="brand-sub">' + esc(S.roomName) + ' · ' + startYear() + '</div></div></div><div class="spacer"></div>' + right;
    } else {
      html = '<div class="appbar-title">' + titles[S.tab] + '<small>' + esc(subs[S.tab]) + '</small></div><div class="spacer"></div>' + right;
    }
    $('#appbar').innerHTML = html;
  }

  function renderTabbar() {
    var list = [['today', '오늘'], ['plan', '통독표'], ['feed', '묵상'], ['together', '함께'], ['me', '내 기록']];
    var count = todayPublicMeds().length;
    $('#tabbar').innerHTML = list.map(function (t) {
      var badge = (t[0] === 'feed' && count) ? '<span class="tab-badge">' + count + '</span>' : '';
      return '<button class="tab' + (S.tab === t[0] ? ' on' : '') + '" data-act="tab" data-tab="' + t[0] + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ICON[t[0]] + '</svg>' +
        '<span>' + t[1] + '</span>' + badge + '</button>';
    }).join('');
  }

  function renderRails() {
    var d = planOf(curDay());
    var readers = todayReaders();
    var l = '<div class="rl-brand">' + mark() + '<div><b>성경 1년 1독</b><span>' + esc(S.roomName) + '</span></div></div>' +
      '<div class="rl-nav">' + [['today', '오늘'], ['plan', '통독표'], ['feed', '묵상'], ['together', '함께'], ['me', '내 기록']].map(function (t) {
        var cnt = t[0] === 'feed' ? todayPublicMeds().length : (t[0] === 'together' ? memberList().length : 0);
        return '<a class="a' + (S.tab === t[0] ? ' on' : '') + '" data-act="tab" data-tab="' + t[0] + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ICON[t[0]] + '</svg>' + t[1] +
          (cnt ? '<span class="cnt">' + cnt + '</span>' : '') + '</a>';
      }).join('') + '</div>' +
      '<div class="rl-note">' + startYear() + '년 1월 1일 시작<br>365일 · 1,189장 · 66권</div>' +
      '<div class="rl-user"><div class="me">' + esc(firstName(S.me.name)) + '</div><div><b>' + esc(S.me.name) + '</b><span>' +
      esc(S.me.dept || '공동체') + ' · ' + curDay() + '일째</span></div></div>';
    $('#railL').innerHTML = l;

    var r = '<div class="rcard"><h4>오늘 함께 읽는 사람</h4>' +
      (readers.length ? readers.slice(0, 6).map(function (m) {
        return '<div class="mini-row"><div class="av ' + avClass(m.id) + '" style="width:24px;height:24px;font-size:calc(12px * var(--fs,1));margin:0">' +
          esc(firstName(m.name)) + '</div><b>' + esc(m.name) + '</b><span>' + fmtTime(m.done[curDay()]) + '</span></div>';
      }).join('') : '<div class="rtext" style="font-size:calc(12.5px * var(--fs,1));color:#767F8E">아직 오늘 읽은 사람이 없습니다. 내가 먼저 시작해 보세요.</div>') +
      '<div style="font-size:calc(12px * var(--fs,1));color:#767F8E;font-weight:650;padding-top:8px">오늘 ' + readers.length + '명 · 공개 묵상 ' +
      todayPublicMeds().length + '편</div></div>' +
      '<div class="rcard"><h4>오늘의 묵상 안내</h4><div class="rtext">“오늘 읽은 본문에서 한 구절을 붙들고, 하나님께서 내게 하시는 말씀을 두세 문장으로 적어 보세요.”</div>' +
      '<div class="rref">' + esc(d.label) + ' · ' + esc(d.title) + '</div></div>' +
      '<div class="rcard"><h4>이어서 읽기</h4>' +
      [1, 2, 3].map(function (i) {
        var n = curDay() + i; if (n > TOTAL_DAYS) return '';
        var p = planOf(n);
        return '<div class="mini-row"><b>' + p.md + ' (' + p.wd + ')</b><span>' + esc(p.label) + '</span></div>';
      }).join('') + '</div>';
    $('#railR').innerHTML = r;
  }

  /* ---------------------------------------------------------------- 오늘 */
  function viewToday() {
    var n = curDay(), d = planOf(n), done = !!S.done[n], later = !!S.later[n];
    var pct = doneDays() / TOTAL_DAYS;
    var C = 2 * Math.PI * 38;
    var ring = (pct * C).toFixed(1);
    var ws = weekDays(n);
    var readers = todayReaders();
    var pubCount = todayPublicMeds().length;
    var verseId = 'v' + n;
    var amenN = amenCount(verseId);
    var draft = S.draft && S.draft.day === n ? S.draft : { day: n, text: '', open: false, pub: true, tags: [] };
    var myMed = myMedForDay(n);

    var html = '';

    // 상단 사진 띠 — 헬라어 신약 사본 사진이 크게 보이는 자리
    html += '<section class="cover" aria-hidden="true"><div class="cv-cap"><span>365일 · 1,189장 · 66권</span><span>' + startYear() + '</span></div></section>';

    if (isPreviewing() || isBeforeStart()) {
      html += '<div class="previewbar">' + ico('bell', 14) + '<span>' +
        (isBeforeStart() ? startYear() + '년 1월 1일 시작 · 지금은 <b>' + n + '일차</b> 미리보기입니다' : '미리보기 <b>' + n + '일차</b> · 기록은 그대로 저장됩니다') +
        '</span><button data-act="preview-off">실제 오늘로</button></div>';
    }

    html += '<section class="hero' + (done ? ' done-hero' : '') + '">' +
      '<div class="h-top"><span class="day-tag">DAY ' + n + '</span><span class="h-date">' + fmtDateLong(dateOfDay(n)) + '</span></div>' +
      '<div class="h-body"><div class="h-main"><div class="reading">' + heroReading(d) + '</div>' +
      '<div class="h-meta">' + d.chapters + '장 · 약 ' + d.minutes + '분 <i></i> ' + esc(d.title) + '</div></div>' +
      '<div class="ring"><svg viewBox="0 0 88 88"><circle class="r-bg" cx="44" cy="44" r="38"/>' +
      '<circle class="r-fg" cx="44" cy="44" r="38" stroke-dasharray="' + ring + ' ' + C.toFixed(1) + '" stroke-dashoffset="0"/>' +
      '<line class="r-tick" x1="6" y1="44" x2="9.6" y2="44"/><line class="r-tick" x1="82" y1="44" x2="78.4" y2="44"/>' +
      '<line class="r-tick" x1="44" y1="82" x2="44" y2="78.4"/></svg>' +
      '<div class="r-txt"><div class="r-num">' + doneDays() + '<small>/365</small></div><div class="r-pct">' + Math.round(doneDays() / TOTAL_DAYS * 100) + '%</div></div></div></div>' +
      '<div class="h-foot"><button class="btn ' + (done ? 'is-done' : 'btn-gold') + '" data-act="toggle-done" data-day="' + n + '">' +
      (done ? ico('check', 15) + '읽었어요 · 완료' : ico('check', 15) + '읽었어요') + '</button>' +
      '<button class="btn btn-ghost' + (later ? ' on' : '') + '" data-act="later" data-day="' + n + '">' + (later ? '보류 중' : '나중에') + '</button>' +
      '<div class="h-stat">' + fireIcon() + ' <b>' + streak() + '</b>일 연속</div></div>' +
      '<div class="rounds"><span class="rl">독수</span>' +
      [1, 2, 3].map(function (k) {
        return '<button class="rchip' + (roundsOf(n) === k ? ' on' : '') + '" data-act="set-round" data-day="' + n + '" data-n="' + k + '">' + k + '독</button>';
      }).join('') +
      (roundsOf(n) > 3 ? '<button class="rchip on" data-act="set-round" data-day="' + n + '" data-n="' + roundsOf(n) + '">' + roundsOf(n) + '독</button>' : '') +
      '<span class="rn">' + (roundsOf(n) > 1 ? roundsOf(n) + '독 · 그날 점수 ' + roundsOf(n) + '배' : '2독부터 그날 점수 2배') + '</span></div></section>';

    html += '<div class="weekstrip">' + ws.map(function (x) {
      var st = x.st, cls = st === 'done' ? 'done' : st === 'today' ? 'today' : st === 'miss' ? 'miss' : st === 'out' ? 'out' : '';
      var label = st === 'done' ? (roundsOf(x.n) > 1 ? roundsOf(x.n) + '독' : '완료') : st === 'today' ? '오늘' : st === 'miss' ? '밀림' : st === 'later' ? '보류' : st === 'out' ? '시작 전' : (x.ch + '장');
      var chk = st === 'done' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + ICON.check + '</svg>' : '';
      var tag = x.n ? 'button data-act="day-open" data-day="' + x.n + '"' : 'div';
      var close = x.n ? 'button' : 'div';
      return '<' + tag + ' class="wd ' + cls + '"><div class="wd-n">' + x.wd + '</div>' +
        '<div class="wd-d">' + x.md + chk + '</div><div class="wd-l">' + label + '</div></' + close + '>';
    }).join('') + '</div>';

    html += '<section class="card verse"><div class="v-top"><div class="kicker"><span class="bar"></span>오늘의 한 절</div>' +
      '<div class="ref">' + esc(d.ref) + '</div></div><p>' + esc(d.verse) + '</p>' +
      '<div class="v-foot"><button class="amen" data-act="amen" data-med="' + verseId + '" style="' + (S.amens[verseId] ? '' : 'opacity:.7') + '">' +
      ico('amen', 13) + '아멘 ' + amenN + '</button>' +
      '<span class="v-note">요약 성구 · 오늘 ' + readers.length + '명이 함께 읽는 중</span></div></section>';

    // 묵상 작성
    if (myMed && !draft.open) {
      html += '<section class="card write"><div class="card-hd"><h3>오늘의 묵상</h3><div class="right">' +
        '<span class="chip ' + (myMed.public ? 'gold' : '') + '">' + (myMed.public ? '공개' : ico('lock', 11) + ' 나만 보기') + '</span></div></div>' +
        '<div class="w-body" style="padding:10px 11px"><p style="font-size:calc(13.5px * var(--fs,1));line-height:1.66;color:#E6DFD0;white-space:pre-wrap">' + esc(myMed.text) + '</p></div>' +
        '<div class="w-tools">' + (myMed.tags || []).map(function (t) { return '<span class="tag on"># ' + esc(t) + '</span>'; }).join('') +
        '<span class="w-meta">' + fmtTime(myMed.at) + ' 저장됨</span></div></section>';
      html += '<button class="btn btn-line" data-act="edit-med" data-day="' + n + '" style="width:100%;height:36px;margin-top:-2px">묵상 고쳐 쓰기</button>';
    } else {
      var v = draft.text || '';
      html += '<section class="card write"><div class="card-hd"><h3>오늘의 묵상</h3><div class="right">' +
        '<div class="seg"><button class="' + (draft.pub !== false ? 'on gold' : '') + '" data-act="draft-pub" data-val="1">공개</button>' +
        '<button class="' + (draft.pub === false ? 'on' : '') + '" data-act="draft-pub" data-val="0">나만 보기</button></div></div></div>' +
        '<div class="w-body"><textarea data-focus="med" data-act="draft-input" placeholder="오늘 읽은 본문에서 붙든 한 구절과, 나에게 하시는 말씀을 적어 보세요." maxlength="1200">' + esc(v) + '</textarea>' +
        '<div class="w-count">' + v.length + '자</div></div>' +
        '<div class="tagrow">' + TAGS.map(function (t) {
          var on = (draft.tags || []).indexOf(t) >= 0;
          return '<button class="tag' + (on ? ' on' : '') + '" data-act="draft-tag" data-tag="' + esc(t) + '"># ' + esc(t) + '</button>';
        }).join('') + '</div>' +
        '<div class="w-tools"><span class="w-meta" style="margin-left:0">' + (draft.pub === false ? '나만 보기로 저장됩니다' : '공동체 피드에 올라갑니다') + '</span>' +
        '<button class="btn btn-gold btn-sm" style="margin-left:auto" data-act="save-med" data-day="' + n + '">묵상 저장</button></div></section>';
    }

    /* 오늘의 성경 퀴즈 — 그날 본문 문제를 최대 10개 */
    html += quizCardHTML(n);

    html += '<div class="strip"><div class="stack">' + (readers.slice(0, 5).map(function (m, i) {
      return '<div class="av ' + avClass(m.id) + '"' + (i ? '' : '') + '>' + esc(firstName(m.name)) + '</div>';
    }).join('') || '<div class="av a1">?</div>') +
      (readers.length > 5 ? '<div class="av more">+' + (readers.length - 5) + '</div>' : '') + '</div>' +
      '<div class="st-txt"><b>오늘 ' + readers.length + '명이 함께 읽었어요</b><span>공개 묵상 ' + pubCount + '편 · 아멘 ' + totalAmens() + '회</span></div>' +
      '<span class="arrow" data-act="tab" data-tab="together">' + ico('right') + '</span></div>';

    if (readers.length) {
      html += '<section class="card" style="padding:10px 12px 6px"><div class="card-hd" style="margin-bottom:2px"><h3 style="font-size:calc(14px * var(--fs,1))">오늘 함께 읽은 성도</h3>' +
        '<div class="right"><span style="font-size:calc(12px * var(--fs,1));color:#767F8E;font-weight:650">' + readers.length + '명</span></div></div><div class="rowlist">' +
        readers.slice(0, 6).map(function (m) {
          return '<div class="row"><div class="av ' + avClass(m.id) + '" style="width:28px;height:28px;font-size:calc(12px * var(--fs,1));margin:0">' + esc(firstName(m.name)) + '</div>' +
            '<div class="rng"><b>' + esc(m.name) + (m.me ? '<span class="selfmark">(나)</span>' : '') + '</b><span>' + esc(m.dept || '공동체') + '</span></div>' +
            '<div class="state ok">' + fmtTime(m.done[curDay()]) + '</div></div>';
        }).join('') + '</div></section>';
    }
    html += '<div class="foot-link"><span>성경 1년 1독 · ' + startYear() + ' · 365일 · 1,189장</span><a href="admin.html">관리자</a></div>';
    return html;
  }
  function heroReading(d) {
    var label = String(d.label || '');
    var m1 = label.match(/^(.+?) (\d+)장–(\d+)장$/);
    if (m1) return esc(m1[1]) + ' <em>' + m1[2] + '–' + m1[3] + '</em>장';
    var m2 = label.match(/^(.+?) (\d+)장–(.+?) (\d+)장$/);
    if (m2) return esc(m2[1]) + ' <em>' + m2[2] + '</em>장–' + esc(m2[3]) + ' <em>' + m2[4] + '</em>장';
    return esc(label);
  }
  function rangeText(d) {
    // '창세기 37–39장' -> '37–39'
    var m = String(d.label).match(/(\d+)(?:[–-](\d+))?장$/);
    if (!m) return '';
    return m[2] ? m[1] + '–' + m[2] : m[1];
  }
  function weekDays(n) {
    var date = parseISO(dateOfDay(n));
    var dow = date.getDay();
    var start = new Date(date); start.setDate(start.getDate() - dow);
    var out = [];
    for (var i = 0; i < 7; i++) {
      var dd = new Date(start); dd.setDate(start.getDate() + i);
      var s = iso(dd), num = dayOfDate(s);
      if (num < 1 || num > TOTAL_DAYS) { out.push({ n: 0, wd: ['일', '월', '화', '수', '목', '금', '토'][i], md: dd.getDate(), st: 'out', ch: 0 }); continue; }
      out.push({ n: num, wd: wdOf(s), md: dd.getDate(), st: dayState(num), ch: planOf(num).chapters });
    }
    return out;
  }
  function totalAmens() {
    var n = 0;
    memberList().forEach(function (m) { n += Object.keys(m.amens || {}).length; });
    return n;
  }
  function todayPublicMeds() {
    var n = curDay();
    return S.feed.filter(function (m) { return +m.day === n && medVisible(m); });
  }
  function myMedForDay(day) {
    var local = S.meds.filter(function (m) { return +m.day === day; })[0];
    if (local) return local;
    return S.myMeds.filter(function (m) { return +m.day === day; })[0] || null;
  }

  /* ---------------------------------------------------------------- 통독표 */
  function viewPlan() {
    var n = curDay(), d = planOf(n);
    if (!S.month) S.month = parseISO(dateOfDay(n)).getMonth() + 1;
    var month = S.month;
    var mDays = [];
    for (var i = 1; i <= 12; i++) {
      var cnt = 0, total = 0, doneC = 0;
      S.plan.forEach(function (p) {
        if (parseISO(p.date).getMonth() + 1 !== i) return;
        total++; if (S.done[p.day]) doneC++;
      });
      cnt = doneC;
      mDays.push({ m: i, done: cnt, total: total, elapsed: S.plan.filter(function (p) { return parseISO(p.date).getMonth() + 1 === i && p.day <= n; }).length });
    }
    var missed = missedDays();
    var missedCh = chaptersOf(missed), missedMin = minutesOf(missed);

    var html = '<div class="hscroll">' + mDays.map(function (m) {
      return '<button class="tabchip' + (m.m === month ? ' on' : '') + '" data-act="month" data-m="' + m.m + '">' + m.m + '월' +
        '<span class="n">' + (m.elapsed ? m.done + '/' + m.elapsed : m.total) + '</span></button>';
    }).join('') + '</div>';

    // 달력
    var first = S.plan.filter(function (p) { return parseISO(p.date).getMonth() + 1 === month; })[0];
    var last = S.plan.filter(function (p) { return parseISO(p.date).getMonth() + 1 === month; }).slice(-1)[0];
    var monthDone = 0, monthTotal = 0, monthCh = 0;
    S.plan.forEach(function (p) {
      if (parseISO(p.date).getMonth() + 1 !== month) return;
      monthTotal++; if (S.done[p.day]) { monthDone++; monthCh += p.chapters; }
    });
    var pad0 = parseISO(first.date).getDay();
    var monthMissed = S.plan.filter(function (p) {
      return parseISO(p.date).getMonth() + 1 === month && p.day < n && !S.done[p.day];
    }).length;

    html += '<section class="card" style="padding:10px 11px 9px">' +
      '<div class="card-hd" style="margin-bottom:6px"><h3 style="font-size:calc(14px * var(--fs,1))">' + month + '월 · ' + esc(first.label.split('–')[0]) + ' – ' + esc(last.label.split('–').slice(-1)[0]) + '</h3>' +
      '<div class="right"><span class="chip gold" style="height:22px;font-size:calc(12px * var(--fs,1))"><i class="d"></i>완료 ' + monthDone + '</span>' +
      (monthMissed ? '<span class="chip clay" style="height:22px;font-size:calc(12px * var(--fs,1))"><i class="d"></i>밀림 ' + monthMissed + '</span>' : '') + '</div></div>' +
      '<div class="cal-head"><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div><div class="cal">' +
      Array(pad0).fill('<div class="c empty"></div>').join('') +
      S.plan.filter(function (p) { return parseISO(p.date).getMonth() + 1 === month; }).map(function (p) {
        var st = dayState(p.day);
        var cls = st === 'done' ? 'done' : st === 'today' ? 'today' : st === 'miss' ? 'miss' : st === 'later' ? 'later' : 'fut';
        if (parseISO(p.date).getDay() === 0 && st !== 'today') cls += ' sun';
        if (S.daySel === p.day) cls += ' sel';
        return '<button class="c ' + cls + '" data-act="day-open" data-day="' + p.day + '" aria-label="' + p.md + ' ' + esc(p.label) + '">' + parseISO(p.date).getDate() + '</button>';
      }).join('') + '</div>' +
      '<div class="legend"><span><i class="g"></i>완료 ' + monthDone + '일</span>' +
      (monthMissed ? '<span><i class="c"></i>밀림 ' + monthMissed + '일</span>' : '') +
      '<span><i class="n"></i>오늘</span><span style="margin-left:auto">' + monthTotal + '일 중 ' + monthCh + '장 읽음</span></div>';

    if (missed.length) {
      html += '<div style="display:flex;align-items:center;gap:8px;margin-top:8px;padding:8px 9px;border-radius:10px;background:linear-gradient(100deg,rgba(224,138,98,.18),rgba(224,138,98,.07));border:1px solid rgba(224,138,98,.42)">' +
        '<div style="flex:1;min-width:0"><div style="font-size:calc(12.5px * var(--fs,1));font-weight:750;color:#F2B69A;letter-spacing:-.02em">밀린 ' + missed.length + '일 · ' +
        esc(planOf(missed[0]).label.split('–')[0]) + (missed.length > 1 ? '–' + esc(planOf(missed[missed.length - 1]).label.split('–').slice(-1)[0]) : '') + '</div>' +
        '<div style="font-size:calc(12px * var(--fs,1));color:#D8A88E;font-weight:620;margin-top:1px">' + missedCh + '장 · 약 ' + missedMin + '분이면 따라잡습니다</div></div>' +
        '<button class="btn btn-gold btn-sm" data-act="missed">모아 읽기</button></div>';
    }
    html += '</section>';

    // 이번 주
    var ws = weekDays(n).filter(function (x) { return x.n; });
    var weekLeft = ws.filter(function (x) { return !S.done[x.n]; }).reduce(function (a, x) { return a + planOf(x.n).chapters; }, 0);
    html += '<section class="card" style="padding:10px 12px 4px"><div class="card-hd" style="margin-bottom:2px"><h3 style="font-size:calc(14px * var(--fs,1))">이번 주</h3>' +
      '<div class="right"><span style="font-size:calc(12px * var(--fs,1));color:#767F8E;font-weight:650">' + ws[0].md + '–' + ws[ws.length - 1].md + '일 · ' + weekLeft + '장 남음</span></div></div>' +
      '<div class="rowlist">' + ws.map(function (x) {
        var p = planOf(x.n), st = dayState(x.n);
        var state = st === 'done' ? '<div class="state ok">' + ico('check', 13) + '완료</div>' :
          st === 'today' ? '<div class="state now">오늘</div>' :
            st === 'later' ? '<div class="state" style="color:#D9BB7E">보류</div>' :
              st === 'miss' ? '<div class="state miss">밀림</div>' : '<div class="state" style="color:#98A0AC">예정</div>';
        return '<div class="row" data-act="day-open" data-day="' + x.n + '"><div class="dt" style="width:34px"><b style="font-size:calc(13.5px * var(--fs,1))">' + parseISO(p.date).getDate() + '</b><span>' + p.wd + '</span></div>' +
          '<div class="rng' + (st === 'miss' ? ' over' : '') + '"><b>' + esc(p.label) + '</b><span>' + p.chapters + '장 · ' + esc(p.title) + '</span></div>' + state + '</div>';
      }).join('') + '</div></section>';

    // 다음 달 안내
    var next = month < 12 ? S.plan.filter(function (p) { return parseISO(p.date).getMonth() + 1 === month + 1; })[0] : null;
    if (next) {
      html += '<div class="strip" style="padding:9px 12px"><div class="st-txt"><b>' + (month + 1) + '월은 ' + esc(next.label.split('–')[0]) + '부터입니다</b>' +
        '<span>' + (month + 1) + '월 1일 · ' + esc(next.label) + '</span></div></div>';
    }
    return html;
  }

  /* ---------------------------------------------------------------- 묵상 */
  function viewFeed() {
    var n = curDay(), d = planOf(n);
    var all = S.feed.filter(medVisible).slice().sort(function (a, b) { return (a.at || '') < (b.at || '') ? 1 : -1; });
    var today = all.filter(function (m) { return +m.day === n; });
    var base = today.length ? today : all;
    var list = base.filter(function (m) {
      if (S.filter === 'amen') return !!S.amens[m.id];
      if (S.filter === 'mine') return m.owner === (FB.uid || S.me.id);
      if (S.filter === 'comment') return S.comments.some(function (c) { return c.medId === m.id; });
      return true;
    });
    var aN = 0;
    base.forEach(function (m) { aN += amenCount(m.id); });

    var html = '<section class="card" style="padding:11px 14px 10px;background:linear-gradient(160deg,#12253F,#0A1626);border-color:rgba(230,204,149,.28)">' +
      '<div style="display:flex;align-items:flex-end;gap:12px"><div style="flex:1;min-width:0">' +
      '<div class="kicker" style="color:#C9B98F;font-size:calc(12px * var(--fs,1))"><span class="bar" style="background:#C9B98F"></span>오늘의 묵상</div>' +
      '<div style="font-family:var(--serif);font-size:calc(21px * var(--fs,1));font-weight:700;color:#FFFCF3;letter-spacing:-.035em;line-height:1.22;margin-top:4px">' + esc(d.label) + '을 읽고</div>' +
      '<div style="font-size:calc(12px * var(--fs,1));color:#A9B7C9;font-weight:600;margin-top:3px">' + d.md + ' ' + d.wd + '요일 · ' +
      memberList().length + '명 중 ' + todayReaders().length + '명 참여</div></div>' +
      '<div style="text-align:right;flex:0 0 auto;padding-bottom:2px"><div style="font-family:var(--serif);font-size:calc(27px * var(--fs,1));font-weight:700;color:#E6CC95;line-height:1;letter-spacing:-.03em">' + today.length + '</div>' +
      '<div style="font-size:calc(12px * var(--fs,1));color:#93A3B8;font-weight:650;letter-spacing:.04em;margin-top:3px">아멘 ' + aN + '</div></div></div></section>';

    var filters = [['all', '전체', base.length], ['amen', '아멘한 글', base.filter(function (m) { return S.amens[m.id]; }).length],
      ['mine', '내 묵상', base.filter(function (m) { return m.owner === (FB.uid || S.me.id); }).length],
      ['comment', '댓글 단 글', base.filter(function (m) { return S.comments.some(function (c) { return c.medId === m.id; }); }).length]];
    html += '<div class="hscroll">' + filters.map(function (f) {
      return '<button class="tabchip' + (S.filter === f[0] ? ' on' : '') + '" data-act="filter" data-f="' + f[0] + '">' + f[1] + '<span class="n">' + f[2] + '</span></button>';
    }).join('') + '</div>';

    if (!list.length) {
      html += '<div class="empty">' + ico('feed', 22) + '<b>' + (today.length ? '조건에 맞는 묵상이 없습니다' : '아직 오늘 올라온 묵상이 없습니다') + '</b>' +
        '<span>첫 번째 묵상을 남겨 보세요. 공개로 저장하면 이 방의 모든 사람이 함께 읽습니다.</span>' +
        '<button class="btn btn-gold btn-sm" style="margin-top:4px" data-act="tab" data-tab="today">오늘 묵상 쓰기</button></div>';
    }

    list.forEach(function (m) {
      var mine = m.owner === (FB.uid || S.me.id);
      var amen = !!S.amens[m.id], cnt = amenCount(m.id);
      var cmts = commentsFor(m.id);
      var open = S.commentOpen === m.id;
      var p = planOf(+m.day);
      html += '<section class="card feed" style="padding:11px 13px 9px"><div class="feed-hd">' +
        '<div class="av ' + avClass(m.owner || m.name) + '" style="margin:0;width:32px;height:32px">' + esc(firstName(m.name)) + '</div>' +
        '<div class="who"><b>' + esc(m.name || '성도') + (mine ? '<span class="selfmark">(나)</span>' : '') + '</b>' +
        '<span>' + esc(m.dept || '공동체') + ' · ' + fmtTime(m.at) + '</span></div>' +
        '<span class="rngchip">' + esc(p ? p.label : '') + '</span></div>' +
        '<p>' + esc(m.text) + '</p>' +
        ((m.tags || []).length ? '<div style="display:flex;gap:4px;flex-wrap:wrap">' + m.tags.map(function (t) { return '<span class="tag on"># ' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
        '<div class="fp"><button class="act' + (amen ? ' on' : '') + '" data-act="amen" data-med="' + m.id + '">' + ico('amen', 14) + '아멘 ' + cnt + '</button>' +
        '<button class="act" data-act="cmt-toggle" data-med="' + m.id + '">' + ico('cmt', 14) + cmts.length + '</button></div>';

      if (cmts.length || open) {
        html += '<div class="cmts">' + cmts.map(function (c) {
          return '<div class="cmt"><b>' + esc(c.who) + '</b><div>' + esc(c.text) + '</div><span>' + fmtTime(c.at) + '</span></div>';
        }).join('') +
          (open ? '<div class="cmt-form"><input class="inp" data-focus="cmt-' + m.id + '" data-act="cmt-input" data-med="' + m.id + '" placeholder="짧은 격려를 남겨 주세요" maxlength="200">' +
            '<button class="btn btn-gold" data-act="cmt-send" data-med="' + m.id + '">남기기</button></div>' : '') + '</div>';
      }
      html += '</section>';
    });

    if (all.length > today.length && today.length) {
      html += '<button class="btn btn-line" style="width:100%;height:34px;background:rgba(255,255,255,.07)" data-act="feed-all">' +
        (S.feedAll ? '오늘 묵상만 보기' : '지난 묵상 ' + (all.length - today.length) + '편 더 보기') + '</button>';
      if (S.feedAll) {
        all.filter(function (m) { return +m.day !== n; }).slice(0, 40).forEach(function (m) {
          var p2 = planOf(+m.day);
          html += '<section class="card feed" style="padding:10px 13px 8px;opacity:.96"><div class="feed-hd">' +
            '<div class="av ' + avClass(m.owner || m.name) + '" style="margin:0;width:28px;height:28px;font-size:calc(12px * var(--fs,1))">' + esc(firstName(m.name)) + '</div>' +
            '<div class="who"><b>' + esc(m.name) + '</b><span>' + esc(m.dept || '') + ' · ' + fmtTime(m.at) + '</span></div>' +
            '<span class="rngchip">' + esc(p2 ? p2.label : '') + '</span></div><p>' + esc(m.text) + '</p>' +
            '<div class="fp"><button class="act' + (S.amens[m.id] ? ' on' : '') + '" data-act="amen" data-med="' + m.id + '">' + ico('amen', 14) + '아멘 ' + amenCount(m.id) + '</button></div></section>';
        });
      }
    }
    return html;
  }

  /* ---------------------------------------------------------------- 교인 명부(관리자 등록) */
  function rosterMatch(r) {
    var list = memberList();
    var i;
    for (i = 0; i < list.length; i++) if (list[i].rosterId && list[i].rosterId === r.id) return list[i];
    var same = list.filter(function (x) { return normName(x.name) === normName(r.name); });
    if (r.role) {
      var byRole = same.filter(function (x) { return normName(x.dept) === normName(r.role); });
      if (byRole.length === 1) return byRole[0];
    }
    return same.length === 1 ? same[0] : null;
  }
  function weekDoneOf(m) {
    var n = curDay(), c = 0;
    for (var i = 0; i < 7; i++) { var d = n - i; if (d >= 1 && m && memberDoneAt(m, d)) c++; }
    return c;
  }
  function rosterStatus(m) {
    if (!m) return { key: 'out', text: '앱 미참여', wk: 0 };
    var wk = weekDoneOf(m);
    if (memberDoneAt(m, curDay())) return { key: 'today', text: '오늘 읽음', wk: wk };
    return { key: wk ? 'week' : 'none', text: wk ? '이번 주 ' + wk + '일' : '아직', wk: wk };
  }
  function rosterRows() {
    return S.roster.map(function (r) {
      var m = rosterMatch(r);
      return { r: r, m: m, st: rosterStatus(m) };
    });
  }
  function rosterChipsHTML(rows, f) {
    var roles = rosterRoles();
    return '<button class="tabchip' + (!f ? ' on' : '') + '" data-act="roster-filter" data-role="">전체<span class="n">' + rows.length + '</span></button>' +
      roles.map(function (role) {
        var n = rows.filter(function (x) { return x.r.role === role; }).length;
        return '<button class="tabchip' + (f === role ? ' on' : '') + '" data-act="roster-filter" data-role="' + esc(role) + '">' +
          esc(role) + '<span class="n">' + n + '</span></button>';
      }).join('');
  }
  function viewRosterCard() {
    if (!S.roster.length) return '';
    var rows = rosterRows(), f = S.rosterFilter;
    var joined = rows.filter(function (x) { return x.st.wk > 0; }).length;
    var todayN = rows.filter(function (x) { return x.st.key === 'today'; }).length;
    var list = rows.filter(function (x) { return !f || x.r.role === f; });
    return '<section class="card roster">' +
      '<div class="card-hd"><h3>교인 명부</h3><div class="right">' +
      '<span class="chip gold" style="height:22px;font-size:calc(12px * var(--fs,1))"><i class="d"></i>오늘 ' + todayN + '명</span>' +
      '<span style="font-size:calc(12px * var(--fs,1));color:#767F8E;font-weight:650">' + rows.length + '명</span></div></div>' +
      '<div class="hscroll roster-chips">' + rosterChipsHTML(rows, f) + '</div>' +
      '<div class="rowlist roster-list">' + list.slice(0, 5).map(function (x) {
        return '<div class="row rrow"><div class="rng"><b>' + esc(x.r.name) + '</b><span>' + esc(x.r.role || '직분 없음') + '</span></div>' +
          '<span class="rstat ' + x.st.key + '">' + x.st.text + '</span></div>';
      }).join('') + (list.length ? '' : '<div class="roster-empty">이 직분에는 아직 명부가 없습니다.</div>') + '</div>' +
      (list.length > 5 ? '<div class="roster-more"><button class="btn btn-line btn-sm" data-act="roster-all">명부 전체 보기 (' + list.length + '명)</button></div>' : '') +
      '<div class="roster-foot">이번 주 참여 <b>' + joined + '</b> / ' + rows.length + '명</div>' +
      '</section>';
  }
  function sheetRoster() {
    var rows = rosterRows(), f = S.rosterFilter;
    var list = rows.filter(function (x) { return !f || x.r.role === f; });
    openSheet('<div class="sh-top"><div><h2>교인 명부</h2><p>' + rows.length + '명 · 관리자가 올린 명부를 그대로 보여 드립니다</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><input class="inp" data-act="roster-q" placeholder="이름으로 찾기" style="height:38px">' +
      '<div class="hscroll">' + rosterChipsHTML(rows, f) + '</div>' +
      '<div class="setlist roster-sheet-list" style="max-height:54vh;overflow:auto">' + list.map(function (x) {
        return '<div class="setrow roster-row" data-name="' + esc(normName(x.r.name)) + '"><div class="av ' + avClass(x.r.name) + '">' + esc(firstName(x.r.name)) + '</div>' +
          '<div><b>' + esc(x.r.name) + '</b><span>' + esc(x.r.role || '직분 없음') + '</span></div>' +
          '<span class="v rstat ' + x.st.key + '">' + x.st.text + '</span></div>';
      }).join('') + '</div></div>', { name: 'roster' });
  }

  /* ---------------------------------------------------------------- 함께 */
  function viewTogether() {
    var n = curDay();
    var members = memberList();
    var readers = todayReaders();
    var rate = weekRate7();
    var totalToday = members.length;
    var buckets = distBuckets(n, members);
    var people = members.slice().sort(function (a, b) {
      var ad = a.done[n] ? 1 : 0, bd = b.done[n] ? 1 : 0;
      if (ad !== bd) return bd - ad;
      return scoresOfMember(b).total - scoresOfMember(a).total || doneCountOf(b) - doneCountOf(a) || a.name.localeCompare(b.name);
    });

    var html = '<section class="hero" style="padding:11px 15px 11px">' +
      '<div class="h-top" style="margin-bottom:7px"><span class="day-tag">TOGETHER</span><span class="h-date">최근 7일 · ' + planOf(Math.max(1, n - 6)).md + '–' + planOf(n).md + '</span></div>' +
      '<div style="display:flex;align-items:flex-end;gap:12px"><div style="flex:1;min-width:0">' +
      '<div style="font-family:var(--serif);font-size:calc(34px * var(--fs,1));font-weight:700;color:#FFFDF6;line-height:1;letter-spacing:-.04em">' + rate +
      '<em style="font-style:normal;font-size:calc(17px * var(--fs,1));color:#E6CC95;margin-left:2px">%</em></div>' +
      '<div style="font-size:calc(12px * var(--fs,1));color:#AEBACB;font-weight:600;margin-top:5px">우리 공동체 최근 7일 완료율</div></div>' +
      '<div style="text-align:right"><div style="font-size:calc(12px * var(--fs,1));color:#93A3B8;font-weight:640;letter-spacing:.04em">오늘 참여</div>' +
      '<div style="font-family:var(--serif);font-size:calc(18px * var(--fs,1));color:#F3E5BE;font-weight:700;margin-top:2px">' + readers.length +
      ' <span style="font-size:calc(12px * var(--fs,1));color:#93A3B8;font-family:var(--sans);font-weight:650">/ ' + totalToday + '명</span></div></div></div>' +
      '<div style="margin-top:10px;height:6px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden">' +
      '<div style="width:' + rate + '%;height:100%;border-radius:3px;background:linear-gradient(90deg,#E6CC95,#C6A052 70%,#A8823A)"></div></div>' +
      '<div style="display:flex;gap:13px;margin-top:9px;font-size:calc(12px * var(--fs,1));color:#A9B7C9;font-weight:620">' +
      '<span>함께 읽은 장 <b style="color:#F3E5BE">' + communityChapters().toLocaleString('ko-KR') + '장</b></span>' +
      '<span>최장 연속 <b style="color:#F3E5BE">' + maxStreakAll() + '일</b></span>' +
      '<span style="margin-left:auto">오늘 완료 <b style="color:#F3E5BE">' + readers.length + '명</b></span></div></section>';

    html += '<section class="card" style="padding:11px 12px 10px"><div class="card-hd" style="margin-bottom:7px"><h3 style="font-size:calc(14px * var(--fs,1))">완료 일수 분포</h3>' +
      '<div class="right"><span style="font-size:calc(12px * var(--fs,1));color:#767F8E;font-weight:650">' + members.length + '명 · 순위 아님</span></div></div><div class="dist">' +
      buckets.map(function (b) {
        var max = Math.max.apply(null, buckets.map(function (x) { return x.n; })) || 1;
        return '<div class="d-row"><span class="d-l">' + b.label + '</span><div class="d-track"><div class="d-fill' + (b.soft ? ' soft' : '') + '" style="width:' +
          Math.round(b.n / max * 100) + '%"></div></div><span class="d-n">' + b.n + '명</span></div>';
      }).join('') + '</div></section>';

    html += viewRosterCard();

    html += '<section class="card" style="padding:11px 11px 9px"><div class="card-hd" style="margin-bottom:7px"><h3 style="font-size:calc(14px * var(--fs,1))">함께 걷는 사람들</h3>' +
      '<div class="right"><span class="chip gold" style="height:23px;font-size:calc(12px * var(--fs,1))"><i class="d"></i>오늘 ' + readers.length + '명</span></div></div><div class="people">' +
      people.slice(0, 12).map(function (m) {
        var st = streakOf(m.done, n), dc = doneCountOf(m), chs = chaptersOfMember(m);
        var sc = scoresOfMember(m);
        var cheered = S.cheers.some(function (c) { return c.to === m.id && c.at.slice(0, 10) === todayISO(); });
        return '<button class="person' + (cheered ? ' cheered' : '') + '" data-act="cheer" data-who="' + esc(m.id) + '">' +
          '<div class="av ' + avClass(m.id) + '">' + esc(firstName(m.name)) + '</div>' +
          '<div class="p-t"><b>' + esc(m.name) + (sc.rounds > 1 ? '<i class="p-round">' + sc.rounds + '독</i>' : '') + '</b>' +
          '<span>' + scoreText(sc.total) + '점 · ' + dc + '일 · ' + chs + '장</span></div>' +
          (st ? '<span class="fire">' + fireIcon() + st + '</span>' : '<span class="fire none">–</span>') + '</button>';
      }).join('') +
      (people.length > 12 ? '<div class="person" style="border-style:dashed;background:rgba(255,255,255,.06)"><div class="p-t" style="text-align:center"><b style="color:#E4C88E">+ ' + (people.length - 12) + '명</b><span>오늘도 함께</span></div></div>' : '') +
      '</div>' + (people.length ? '<div style="font-size:calc(12px * var(--fs,1));color:#8FA0B4;font-weight:650;text-align:center;margin-top:8px">사람을 누르면 응원을 보냅니다</div>' : '') + '</section>';

    html += '<section class="card" style="padding:11px 12px 10px;background:linear-gradient(110deg,rgba(216,179,106,.16),rgba(216,179,106,.06))">' +
      '<div style="display:flex;gap:10px;align-items:center">' +
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#D8B36A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="flex:0 0 auto">' + ICON.heart + '</svg>' +
      '<div style="flex:1"><div style="font-family:var(--serif);font-size:calc(13.5px * var(--fs,1));font-weight:700;color:var(--navy-ink);letter-spacing:-.02em">순위를 매기지 않습니다</div>' +
      '<div style="font-size:calc(12px * var(--fs,1));line-height:1.55;color:#D9D3C4;margin-top:2px">앞선 사람과 뒤처진 사람이 아니라, 같은 말씀 앞에 함께 서 있는 사람들입니다.</div></div>' +
      '<button class="btn btn-gold btn-sm" style="flex:0 0 auto" data-act="cheer-all">응원 보내기</button></div></section>';
    return html;
  }
  function distBuckets(n, members) {
    var max = Math.max(12, n);
    var edges = [0, 0.25, 0.5, 0.75, 1].map(function (f) { return Math.max(1, Math.round(max * f)); });
    var out = [];
    for (var i = 0; i < 5; i++) {
      var lo = i === 0 ? 0 : edges[i - 1] + 1;
      var hi = i === 4 ? Math.max(max, 12) : edges[i];
      if (lo > max) continue;
      var c = 0;
      members.forEach(function (m) { var d = doneCountOf(m); if (d >= lo && d <= hi) c++; });
      out.push({ label: (lo === 0 ? '0–' : lo + '–') + hi + '일', n: c, soft: i < 2 });
    }
    return out;
  }

  /* ---------------------------------------------------------------- 내 기록 */
  function viewMe() {
    var n = curDay();
    if (!S.month) S.month = parseISO(dateOfDay(n)).getMonth() + 1;
    var month = S.month;
    var dc = doneDays(), st = streak(), chs = chaptersDone();
    var meds = allMyMeds();
    var monthList = S.plan.filter(function (p) { return parseISO(p.date).getMonth() + 1 === month; });
    var monthCh = 0; monthList.forEach(function (p) { if (S.done[p.day]) monthCh += p.chapters; });

    var html = '<section class="hero profile" style="padding:13px 14px 12px"><div class="p-top">' +
      '<div class="p-av" style="width:44px;height:44px;font-size:calc(18px * var(--fs,1))">' + esc(firstName(S.me.name)) + '</div>' +
      '<div class="p-name"><b>' + esc(S.me.name) + '</b><span>' + esc(S.me.dept || '공동체') + ' · ' + startYear() + '년 1월 1일 시작</span></div>' +
      '<div class="p-day"><b style="font-size:calc(19px * var(--fs,1))">' + n + '일</b><span>함께 걷는 중</span></div></div>' +
      '<div class="pstats" style="margin-top:11px;padding-top:9px">' +
      '<div class="pstat"><b>' + dc + '<small>일</small></b><span>완료</span></div>' +
      '<div class="pstat"><b>' + st + '<small>일</small></b><span>연속</span></div>' +
      '<div class="pstat"><b>' + chs + '<small>장</small></b><span>읽음</span></div>' +
      '<div class="pstat"><b>' + meds.length + '<small>편</small></b><span>묵상</span></div></div></section>';

    /* 점수 · 독수 */
    var sc = myScores();
    html += '<section class="card scorecard"><div class="sc-top"><div class="sc-k"><span class="bar"></span>나의 점수</div>' +
      '<span class="sc-round">' + (sc.rounds > 1 ? sc.rounds + '독 진행 중' : '1독') + '</span></div>' +
      '<div class="sc-main"><b>' + scoreText(sc.total) + '</b><small>/ ' + maxScoreText() + '점</small></div>' +
      '<div class="sc-bars">' +
      [['br', '성경 읽기', sc.read, 600], ['bm', '묵상 나눔', sc.med, 200], ['bq', '성경 퀴즈', sc.quiz, 200]].map(function (b) {
        return '<div class="sc-row ' + b[0] + '"><span class="sc-l">' + b[1] + '</span>' +
          '<i><b style="width:' + BQ.pct(b[2], b[3]).toFixed(1) + '%"></b></i>' +
          '<span class="sc-v">' + scoreText(b[2]) + '<em>/' + b[3] + '</em></span></div>';
      }).join('') + '</div>' +
      '<div class="sc-foot"><span>1독 ' + dc + '일</span>' +
      (sc.days2 ? '<span>2독 ' + sc.days2 + '일</span>' : '') +
      (sc.days3 ? '<span>3독 ' + sc.days3 + '일</span>' : '') +
      '<span>퀴즈 푼 날 ' + sc.quizDays + '일</span></div>' +
      '<div class="sc-note">읽기 600 · 묵상 200 · 퀴즈 200 = 1,000점(1독). 2독은 그날 점수 2배로 2,000점 만점. 퀴즈를 안 풀어도 읽은 날과 독수는 그대로 남습니다.</div></section>';

    // 히트맵
    var first = monthList[0], pad0 = parseISO(first.date).getDay();
    var weekRead = weekDays(n).filter(function (x) { return x.n && S.done[x.n]; }).length;
    html += '<section class="card" style="padding:10px 11px 9px"><div class="card-hd" style="margin-bottom:6px"><h3 style="font-size:calc(14px * var(--fs,1))">' + month + '월 통독 달력</h3>' +
      '<div class="right"><span style="font-size:calc(12px * var(--fs,1));color:#767F8E;font-weight:650">' + monthCh + '장 · 약 ' + Math.round(monthCh * 4.3) + '분</span></div></div>' +
      '<div style="display:flex;gap:11px"><div style="flex:0 0 auto">' +
      '<div class="heat-head">' + ['일', '월', '화', '수', '목', '금', '토'].map(function (w) {
        return '<span style="text-align:center;font-size:calc(12px * var(--fs,1));font-weight:700;color:#8A929F">' + w + '</span>';
      }).join('') + '</div><div class="heat-grid">' +
      Array(pad0).fill('<div class="hm" style="background:transparent;border:0"></div>').join('') +
      monthList.map(function (p) {
        var stt = dayState(p.day);
        var cls = 'hm';
        if (stt === 'done') cls += ' l' + (p.chapters >= 4 ? 4 : 3);
        else if (stt === 'miss') cls += ' miss';
        else if (stt === 'today') cls += ' today';
        else if (stt === 'later') cls += ' miss';
        return '<div class="' + cls + '" data-act="day-open" data-day="' + p.day + '" title="' + p.md + ' ' + esc(p.label) + '"></div>';
      }).join('') + '</div></div>' +
      '<div style="flex:1;min-width:0;border-left:1px solid var(--line-2);padding-left:10px;display:flex;flex-direction:column;justify-content:center;gap:9px">' +
      '<div><div style="font-size:calc(12px * var(--fs,1));font-weight:700;color:#767F8E;letter-spacing:.02em">이번 주 읽은 날</div>' +
      '<div style="font-family:var(--serif);font-size:calc(17px * var(--fs,1));font-weight:700;color:var(--navy-ink);letter-spacing:-.03em;line-height:1.1">' + weekRead +
      '<span style="font-size:calc(12px * var(--fs,1));font-family:var(--sans);color:#767F8E;font-weight:650"> 일</span></div></div>' +
      '<div><div style="font-size:calc(12px * var(--fs,1));font-weight:700;color:#767F8E;letter-spacing:.02em">최장 연속</div>' +
      '<div style="font-family:var(--serif);font-size:calc(17px * var(--fs,1));font-weight:700;color:var(--navy-ink);letter-spacing:-.03em;line-height:1.1">' + longestStreak() +
      '<span style="font-size:calc(12px * var(--fs,1));font-family:var(--sans);color:#767F8E;font-weight:650"> 일</span></div></div>' +
      '<div style="display:flex;align-items:center;gap:4px;font-size:calc(12px * var(--fs,1));font-weight:650;color:#8A929F">' +
      '<i class="hm l3" style="width:8px;height:8px;border-radius:2px;display:block"></i><i class="hm l4" style="width:8px;height:8px;border-radius:2px;display:block"></i>' +
      '<i class="hm miss" style="width:8px;height:8px;border-radius:2px;display:block"></i> 적게→많이</div>' +
      '</div></div>' +
      '<div class="mnav" style="margin:9px 0 0;padding-top:8px;border-top:1px dashed var(--line)">' +
      '<button data-act="month-prev" style="width:26px;height:26px;border-radius:8px;background:var(--paper-2);border:1px solid var(--line);display:grid;place-items:center;color:var(--ink-2)">' + ico('left', 14) + '</button>' +
      '<b style="font-size:calc(13.5px * var(--fs,1))">' + month + '월 통독</b>' +
      '<div class="arw"><button data-act="month-next">' + ico('right', 14) + '</button></div></div>' +
      '</section>';

    // 배지
    var badges = badgeList();
    var got = badges.filter(function (b) { return b.got; }).length;
    html += '<section class="card" style="padding:10px 11px 9px"><div class="card-hd" style="margin-bottom:7px"><h3 style="font-size:calc(14px * var(--fs,1))">배지</h3>' +
      '<div class="right"><span class="chip gold" style="height:22px;font-size:calc(12px * var(--fs,1))">' + got + ' / ' + badges.length + ' 달성</span></div></div>' +
      '<div class="badges">' + badges.map(function (b) {
        return '<div class="badge' + (b.got ? '' : ' lock') + '" style="padding:7px 4px 6px"><div class="b-ic" style="width:25px;height:25px;margin-bottom:4px">' +
          '<svg viewBox="0 0 24 24" fill="' + (b.got ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + b.icon + '</svg></div>' +
          '<b>' + b.name + '</b><span>' + b.sub + '</span>' +
          (!b.got && b.pct != null ? '<div class="b-bar"><i style="width:' + b.pct + '%"></i></div>' : '') + '</div>';
      }).join('') + '</div></section>';

    // 내 묵상
    html += '<section class="card" style="padding:10px 12px 4px"><div class="card-hd" style="margin-bottom:2px"><h3 style="font-size:calc(14px * var(--fs,1))">내 묵상 모아보기</h3>' +
      '<div class="right"><span style="font-size:calc(12px * var(--fs,1));color:#E4C88E;font-weight:700">전체 ' + meds.length + '편</span></div></div>';
    if (!meds.length) {
      html += '<div style="padding:14px 4px 16px;font-size:calc(12.5px * var(--fs,1));color:#767F8E;font-weight:620;line-height:1.6">아직 남긴 묵상이 없습니다. 오늘 탭에서 첫 묵상을 적어 보세요.</div>';
    } else {
      html += '<div class="rowlist">' + meds.slice(0, 20).map(function (m) {
        var p = planOf(+m.day);
        return '<div class="row" data-act="day-open" data-day="' + m.day + '" style="align-items:flex-start;padding:7px 0">' +
          '<div class="dt" style="width:34px"><b style="font-size:calc(13.5px * var(--fs,1))">' + parseISO(p.date).getDate() + '</b><span>' + p.wd + '</span></div>' +
          '<div class="rng"><b>' + esc(p.label) + ' ' + (m.public ? '' : '<span style="color:#8FA0B4;font-size:calc(12px * var(--fs,1))">· 나만 보기</span>') + '</b>' +
          '<span style="font-size:calc(12px * var(--fs,1));color:#5A6472;margin-top:2px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + esc(m.text) + '</span></div>' +
          '<div class="state ok" style="margin-top:1px">아멘 ' + amenCount(m.id) + '</div></div>';
      }).join('') + '</div>';
    }
    html += '</section>';
    return html;
  }
  function allMyMeds() {
    var byId = {};
    S.myMeds.forEach(function (m) { byId[m.id] = m; });
    S.meds.forEach(function (m) { byId[m.id] = Object.assign({}, byId[m.id] || {}, m); });
    var list = Object.keys(byId).map(function (k) { return byId[k]; }).filter(medVisible);
    list.sort(function (a, b) { return +b.day - +a.day; });
    return list;
  }
  function badgeList() {
    var dc = doneDays(), st = longestStreak(), meds = allMyMeds().length;
    var genDone = 0; for (var i = 1; i <= 16; i++) if (S.done[i]) genDone++;
    var ps = { 148: 1, 149: 1, 150: 1, 151: 1, 152: 1, 153: 1, 154: 1, 155: 1, 156: 1, 157: 1, 158: 1, 159: 1, 160: 1, 161: 1, 162: 1, 163: 1, 164: 1, 165: 1, 166: 1, 167: 1, 168: 1, 169: 1, 170: 1, 171: 1, 172: 1, 173: 1 };
    var psDone = 0; Object.keys(ps).forEach(function (k) { if (S.done[k]) psDone++; });
    return [
      { name: '첫걸음', sub: dc ? '달성' : '1일 완료', got: dc >= 1, icon: ICON.check, pct: null },
      { name: '3일 연속', sub: st >= 3 ? '달성' : st + ' / 3', got: st >= 3, icon: ICON.fire, pct: Math.min(100, Math.round(st / 3 * 100)) },
      { name: '6일 연속', sub: st >= 6 ? '달성' : st + ' / 6', got: st >= 6, icon: ICON.fire, pct: Math.min(100, Math.round(st / 6 * 100)) },
      { name: '10일 연속', sub: st >= 10 ? '달성' : st + ' / 10', got: st >= 10, icon: ICON.fire, pct: Math.min(100, Math.round(st / 10 * 100)) },
      { name: '창세기 완주', sub: genDone + ' / 16일', got: genDone >= 16, icon: ICON.today, pct: Math.round(genDone / 16 * 100) },
      { name: '시편 완주', sub: psDone + ' / 26일', got: psDone >= 26, icon: ICON.today, pct: Math.round(psDone / 26 * 100) },
      { name: '묵상 10편', sub: meds + ' / 10편', got: meds >= 10, icon: ICON.feed, pct: Math.min(100, meds * 10) },
      { name: '365 완주', sub: dc + ' / 365일', got: dc >= 365, icon: ICON.heart, pct: Math.round(dc / 365 * 100) }
    ].map(function (b) { if (b.got) b.pct = null; return b; });
  }

  /* ---------------------------------------------------------------- 내 기록 엑셀 */
  function exportMine() {
    if (!window.ExcelTemplate) { toast('엑셀 생성기를 불러오지 못했습니다. 새로고침해 주세요'); return; }
    var sc = myScores();
    var meds = allMyMeds();
    var summary = [
      ['이름', S.me.name || ''], ['직분', S.me.dept || ''], ['방', S.roomName + ' (' + S.room + ')'],
      ['시작일', (S.startDate || START)], ['내려받은 때', todayISO()],
      ['완료', doneDays() + '일'], ['읽은 장', chaptersDone() + '장'], ['연속', streak() + '일'],
      ['총점', Math.round(sc.total * 10) / 10], ['읽기점수', Math.round(sc.read * 10) / 10],
      ['묵상점수', Math.round(sc.med * 10) / 10], ['퀴즈점수', Math.round(sc.quiz * 10) / 10],
      ['독수', (sc.rounds || 1) + '독']
    ];
    var readRows = Object.keys(S.done).filter(function (k) { return S.done[k]; }).map(function (k) {
      var d = +k; return [d, dateOfDay(d), planOf(d) ? planOf(d).label : '', planOf(d) ? planOf(d).chapters : 0,
        roundsOf(d), String(S.done[k]).slice(0, 16).replace('T', ' ')];
    }).sort(function (a, b) { return a[0] - b[0]; });
    var medRows = meds.map(function (m) {
      var p = planOf(+m.day) || {};
      return [+m.day, p.label || '', m.public ? '공개' : '나만 보기', String(m.at || '').slice(0, 16).replace('T', ' '), String(m.text || '')];
    });
    var quizRows = Object.keys(S.dayQuiz).map(function (k) {
      var q = S.dayQuiz[k] || {};
      return [+k, +q.c || 0, +q.t || 0, Math.round(((window.BQ && BQ.quizScore) ? BQ.quizScore(+q.c || 0, +q.t || 0) : 0) * 10) / 10];
    }).sort(function (a, b) { return a[0] - b[0]; });
    try {
      window.ExcelTemplate.download('성경읽기-내기록-' + todayISO() + '.xlsx', { sheets: [
        { name: '요약', header: ['항목', '내용'], widths: [16, 40], rows: summary },
        { name: '읽기', header: ['일차', '날짜', '본문', '장수', '독수', '체크시각'], widths: [7, 12, 24, 7, 7, 18], formats: { 0: 'int', 3: 'int', 4: 'int' }, rows: readRows },
        { name: '묵상', header: ['일차', '본문', '공개', '쓴 때', '묵상'], widths: [7, 24, 10, 18, 70], formats: { 0: 'int' }, rows: medRows },
        { name: '퀴즈', header: ['일차', '맞은수', '문항수', '점수'], widths: [7, 9, 9, 9], formats: { 0: 'int', 1: 'int', 2: 'int', 3: 'dec1' }, rows: quizRows }
      ] });
      toast('내 기록을 엑셀로 내려받았습니다', true);
    } catch (e) { toast('엑셀 파일을 만들지 못했습니다'); }
  }

  /* ---------------------------------------------------------------- 시트 */
  function openSheet(html, opts) {
    var w = $('#sheetWrap'), s = $('#sheet');
    s.innerHTML = html;
    w.hidden = false;
    document.body.style.overflow = 'hidden';
    S.sheet = (opts && opts.name) || 'sheet';
  }
  function closeSheet() {
    var w = $('#sheetWrap'); if (w) { w.hidden = true; w.classList.remove('ob-sheet'); }
    var s = $('#sheet'); if (s) s.innerHTML = '';
    var ob = $('#onboard');
    document.body.style.overflow = (ob && !ob.hidden) ? 'hidden' : '';
    S.sheet = null;
  }

  function sheetSettings() {
    var n = curDay();
    var opts = [['', '실제 오늘 (' + realDay() + '일차)'], ['1', '1일차 · 창세기 1–3장'], ['12', '12일차 · 창세기 37–39장'],
      ['40', '40일차 · 민수기 11–13장'], ['90', '90일차 · 사무엘하 24–열왕기상 2장'], ['180', '180일차 · 시편 106–108장'],
      ['270', '270일차 · 요엘–아모스 1장'], ['365', '365일차 · 요한계시록 20–22장']];
    openSheet(
      '<div class="sh-top"><div><h2>설정</h2><p>' + esc(S.roomName) + ' 방 · ' + esc(S.conn.text) + '</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="setlist">' +
      '<button class="setrow" data-act="edit-profile"><div><b>' + esc(S.me.name) + '</b><span>' + esc(S.me.dept || '직분 없음') + '</span></div><span class="v">이름·직분 변경</span></button>' +
      '<div class="setrow" style="display:block"><b style="font-size:calc(13.5px * var(--fs,1))">글자 크기</b><span style="display:block;margin:2px 0 8px">' +
      '관리자가 정한 크기(<b>' + ({ s: '소', m: '중', l: '대' }[fontSizeOf()] || '중') + '</b>)로 보입니다. 이 기기만 따로 키울 수 있습니다.</span>' +
      '<div class="fsrow">' + [['s', '보통'], ['m', '크게'], ['l', '아주 크게']].map(function (o) {
        return '<button class="fsopt' + (S.fs === o[0] ? ' on' : '') + '" data-act="fs-set" data-fs="' + o[0] + '">' + o[1] + '</button>';
      }).join('') +
      (S.fs ? '<button class="fsopt resetfs" data-act="fs-set" data-fs="">관리자 설정 따르기</button>' : '') + '</div></div>' +
      '<div class="setrow"><div><b>방 코드 · ' + esc(S.room) + '</b><span>같은 방에 모일 때 쓰는 코드입니다. 다른 기기 주소 끝에 ?room=' + esc(S.room) + ' 를 붙이면 같은 방으로 들어옵니다.</span></div></div>' +
      '<div class="setrow" style="display:block"><b style="font-size:calc(13.5px * var(--fs,1))">미리보기 날짜</b><span style="display:block;margin:2px 0 8px">시작 전 점검용입니다. 실제 날짜와 다른 일차를 열어 볼 수 있습니다.</span>' +
      '<select class="inp" data-act="preview-set">' + opts.map(function (o) {
        var sel = (o[0] === '' && !S.preview) || (o[0] !== '' && +o[0] === S.preview) ? ' selected' : '';
        return '<option value="' + o[0] + '"' + sel + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' +
      '<button class="setrow" data-act="export"><div><b>내 기록 백업</b><span>이 기기 기록을 엑셀 파일로 내려받습니다</span></div><span class="v">엑셀</span></button>' +
      '<a class="setrow admin-entry" href="admin.html"><div><b>관리자 화면</b><span>명부 올리기 · 진도·비밀번호 관리</span></div><span class="v">열기 ›</span></a>' +
      '<button class="setrow" data-act="leave"><div><b>이 기기에서 나가기</b><span>이 기기의 이름과 기록을 지우고 처음 화면으로 돌아갑니다</span></div><span class="v">나가기</span></button>' +
      '<button class="setrow danger" data-act="reset-me"><div><b>내 기록 초기화</b><span>완료·묵상·아멘을 모두 지웁니다(서버 포함)</span></div><span class="v">' + doneDays() + '일</span></button>' +
      '</div>' +
      '<div class="sheet-note">' + (S.conn.state === 'live'
        ? '같은 방의 사람들과 실시간으로 연결되어 있습니다. 이 기기에서 남긴 기록은 바로 공동체에 반영됩니다.'
        : '지금은 기기 저장 모드입니다. 기록은 이 기기에 안전하게 남고, 연결되면 공동체에 함께 반영됩니다.') + '</div>' +
      '<div class="sheet-note">성경 1년 1독 v1.1 · ' + startYear() + '년 1월 1일 시작 · 365일 · 1,189장<br>오늘의 한 절은 저작권 걱정 없는 요약 성구입니다.</div>' +
      '</div>');
  }

  function sheetProfile() {
    openSheet('<div class="sh-top"><div><h2>이름·직분</h2><p>방에서 함께 보이는 이름입니다.</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="field"><label>이름</label><input class="inp" id="pfName" data-focus="pfName" value="' + esc(S.me.name) + '" placeholder="예: 이서연"></div>' +
      '<div class="field"><label>직분</label><input class="inp" id="pfDept" data-focus="pfDept" value="' + esc(S.me.dept) + '" placeholder="예: 장로 · 권사 · 청년부"></div>' +
      '<div class="tagrow">' + DEPTS.map(function (d) {
        return '<button class="tag' + (S.me.dept === d ? ' on' : '') + '" data-act="dept-pick" data-dept="' + esc(d) + '">' + esc(d) + '</button>';
      }).join('') + '</div></div>' +
      '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button><button class="btn btn-gold" data-act="save-profile">저장</button></div>');
  }

  function sheetDay(day) {
    var p = planOf(day), st = dayState(day);
    var med = myMedForDay(day);
    var label = st === 'done' ? '완료' : st === 'today' ? '오늘' : st === 'miss' ? '밀린 날' : st === 'later' ? '보류' : '예정';
    openSheet('<div class="sh-top"><div><h2>' + day + '일차 · ' + esc(p.label) + '</h2>' +
      '<p>' + esc(p.md) + ' ' + p.wd + '요일 · ' + p.chapters + '장 · 약 ' + p.minutes + '분 · ' + label + '</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="card verse" style="box-shadow:none;background:rgba(16,26,40,.92)">' +
      '<div class="v-top"><div class="kicker"><span class="bar"></span>' + esc(p.title) + '</div><div class="ref">' + esc(p.ref) + '</div></div>' +
      '<p>' + esc(p.verse) + '</p></div>' +
      (med ? '<div class="sheet-note" style="white-space:pre-wrap">내 묵상 · ' + (med.public ? '공개' : '나만 보기') + '\n' + esc(med.text) + '</div>' : '') +
      '<div class="day-score"><div><b>이 날 점수</b><span>' + esc(p.label) + '</span></div>' +
      '<div class="ds-v">' + scoreText(dayScoreOf(day).total) + '<small>점</small></div></div>' +
      '<div class="rounds" style="margin:8px 2px 0"><span class="rl">독수</span>' +
      [1, 2, 3].map(function (k) {
        return '<button class="rchip' + (roundsOf(day) === k ? ' on' : '') + '" data-act="set-round" data-day="' + day + '" data-n="' + k + '">' + k + '독</button>';
      }).join('') +
      '<span class="rn">' + (roundsOf(day) > 1 ? roundsOf(day) + '독 · 점수 ' + roundsOf(day) + '배' : '2독부터 점수 2배') + '</span></div>' +
      '</div><div class="sh-foot">' +
      '<button class="btn ' + (st === 'done' ? 'btn-line' : 'btn-gold') + '" data-act="toggle-done-sheet" data-day="' + day + '">' +
      (st === 'done' ? ico('check', 15) + '완료 취소' : ico('check', 15) + '읽었어요') + '</button>' +
      (st !== 'today' ? '<button class="btn btn-line" data-act="go-day" data-day="' + day + '">이 날 보기</button>' : '') +
      '</div>');
  }

  function sheetMissed() {
    var list = missedDays();
    var ch = chaptersOf(list), min = minutesOf(list);
    openSheet('<div class="sh-top"><div><h2>밀린 분량 모아 읽기</h2><p>' + list.length + '일 · ' + ch + '장 · 약 ' + min + '분</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="sheet-note">밀린 날을 탓하지 않아도 됩니다. 오늘 모아 읽고 한 번에 표시할 수 있습니다. 읽은 날만 골라 표시해도 됩니다.</div>' +
      '<div class="setlist" style="max-height:42vh;overflow:auto">' + list.map(function (n) {
        var p = planOf(n);
        return '<label class="setrow" style="cursor:pointer"><input type="checkbox" class="ck" value="' + n + '" style="width:16px;height:16px;accent-color:#C6A052">' +
          '<div><b>' + p.md + ' (' + p.wd + ') · ' + esc(p.label) + '</b><span>' + p.chapters + '장 · ' + esc(p.title) + '</span></div></label>';
      }).join('') + '</div></div>' +
      '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">닫기</button>' +
      '<button class="btn btn-gold" data-act="missed-all">모두 읽었어요</button></div>');
  }

  function sheetCheer(who) {
    var members = memberList().filter(function (m) { return !m.me; });
    if (who) {
      var m = members.filter(function (x) { return x.id === who; })[0] ||
        (S.me.id === who ? { id: who, name: S.me.name, dept: S.me.dept } : null);
      if (!m) { toast('응원할 사람을 찾지 못했습니다'); return; }
      openSheet('<div class="sh-top"><div><h2>' + esc(m.name) + '님에게 응원</h2><p>' + esc(m.dept || '공동체') + ' · ' + doneCountOf(m) + '일 · ' + chaptersOfMember(m) + '장</p></div>' +
        '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
        '<div class="sh-body"><div class="sheet-note">짧은 응원이 오늘의 힘이 됩니다. 순위를 매기지 않고, 함께 걷는 마음만 전합니다.</div></div>' +
        '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
        '<button class="btn btn-gold" data-act="cheer-send" data-who="' + esc(m.id) + '">응원 보내기</button></div>');
      return;
    }
    openSheet('<div class="sh-top"><div><h2>응원 보내기</h2><p>함께 걷는 사람에게 마음을 전하세요.</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="setlist">' + members.slice(0, 40).map(function (m) {
        return '<button class="setrow" data-act="cheer-send" data-who="' + esc(m.id) + '"><div class="av ' + avClass(m.id) + '" style="width:28px;height:28px;font-size:calc(12px * var(--fs,1));margin:0">' +
          esc(firstName(m.name)) + '</div><div><b>' + esc(m.name) + '</b><span>' + esc(m.dept || '공동체') + ' · ' + doneCountOf(m) + '일</span></div>' +
          '<span class="v">응원</span></button>';
      }).join('') + '</div>' + (!members.length ? '<div class="sheet-note">아직 이 방에 함께 온 사람이 없습니다. 앱 주소를 나눠 보세요.</div>' : '') + '</div>');
  }

  /* ---------------------------------------------------------------- 온보딩 */
  function verifiedOnDevice(rid) {
    try {
      var v = JSON.parse(localStorage.getItem('bible2027.verified') || 'null');
      if (v && v.id === rid && v.at && (Date.now() - new Date(v.at).getTime()) < 30 * 86400000) return true;
    } catch (e) {}
    return false;
  }
  /* 명부를 아직 못 읽었으면 잠깐 기다렸다가 본인 확인을 합니다(명부를 건너뛰고 들어가지 않도록). */
  function waitRoster() {
    if (S.roomDocLoaded || !FB.auth) return Promise.resolve();
    if (!S._rosterWait) {
      S._rosterWait = new Promise(function (res) {
        S._rosterRes = res;
        setTimeout(function () { if (!S.roomDocLoaded && S._rosterRes) { S._rosterRes = null; res(); } }, 3000);
      });
    }
    return S._rosterWait;
  }
  function obNeedPw() {
    if (!S.obRoster || !S.obRoster.pwh) return false;
    if (S.admin && S.admin.requirePw === false) return false;
    return !verifiedOnDevice(S.obRoster.id);
  }
  function obRenderMatch() {
    var box = $('#obMatch'); if (!box) return;
    var inp = $('#obName');
    var q = normName(inp ? inp.value : '');
    if (!S.roster.length || q.length < 1 || (S.obRoster && normName(S.obRoster.name) === q && S.obRoster.role)) {
      box.innerHTML = ''; box.hidden = true; return;
    }
    var hits = S.roster.filter(function (r) { return normName(r.name).indexOf(q) >= 0; }).slice(0, 5);
    if (!hits.length) {
      box.innerHTML = '<div class="ob-none">명부에 없는 이름입니다. 그대로 시작할 수 있습니다.</div>';
      box.hidden = false; return;
    }
    box.innerHTML = '<div class="ob-none">교인 명부에서 찾았습니다</div>' + hits.map(function (r) {
      return '<button type="button" data-act="ob-pick" data-id="' + esc(r.id) + '"><b>' + esc(r.name) + '</b>' +
        '<span class="role">' + esc(r.role || '직분 없음') + '</span></button>';
    }).join('');
    box.hidden = false;
  }
  function obRenderPw() {
    var wrap = $('#obPwWrap'); if (!wrap) return;
    if (!obNeedPw()) { wrap.innerHTML = ''; wrap.hidden = true; return; }
    wrap.hidden = false;
    wrap.innerHTML = '<div class="ob-pw"><div class="lbl">' + ico('lock', 12) + '<span>본인 확인 · ' + esc(S.obRoster.name) +
      (S.obRoster.role ? ' · ' + esc(S.obRoster.role) : '') + '</span></div>' +
      '<p>처음 비밀번호는 <b>전화번호 뒤 4자리</b>입니다. 잊으면 관리자가 풀어 드립니다.</p>' +
      '<input class="inp" id="obPw" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="비밀번호 4자리">' +
      '<label class="ob-keep"><input type="checkbox" id="obKeep" checked> 이 기기에서 30일 동안 기억</label></div>';
  }
  function obJoin(name, dept, verified) {
    S.me.name = name.slice(0, 20); S.me.dept = dept.slice(0, 24);
    S.me.rosterId = S.obRoster ? S.obRoster.id : '';
    if (verified && S.obRoster) {
      var keep = $('#obKeep') ? $('#obKeep').checked : true;
      try {
        if (keep) localStorage.setItem('bible2027.verified', JSON.stringify({ id: S.obRoster.id, at: new Date().toISOString() }));
        else localStorage.removeItem('bible2027.verified');
      } catch (e) {}
    }
    S.me.id = S.me.id || uid();
    S.me.joinedAt = S.me.joinedAt || new Date().toISOString();
    S.me.epoch = S.epoch || '';
    saveLocal();
    var el = $('#onboard'); if (el) el.hidden = true;
    document.body.classList.remove('ob-open');
    document.body.style.overflow = '';
    if (FB.uid && FB.ready) pushMine(); else if (FB.auth && FB.auth.currentUser) { FB.uid = FB.auth.currentUser.uid; }
    render();
    toast(name + '님, 함께 걷겠습니다', true);
  }
  function obSubmit(name, dept) {
    if (!S.obRoster) {
      var cand = rosterOf(name);
      if (cand.length === 1) { S.obRoster = cand[0]; obRenderPw(); }
    }
    if (obNeedPw()) {
      if (Date.now() < S.obLockUntil) { toast('잠시 뒤에 다시 시도해 주세요'); return; }
      var pw = ($('#obPw') ? $('#obPw').value : '').trim();
      if (!pw) { if ($('#obPw')) $('#obPw').focus(); toast('비밀번호를 입력해 주세요'); return; }
      var rid = S.obRoster;
      sha256(pw).then(function (h) {
        if (h && h === rid.pwh) { obJoin(name, dept, true); return; }
        S.obTry++;
        if (S.obTry >= 5) { S.obLockUntil = Date.now() + 60000; S.obTry = 0; toast('5회 틀렸습니다. 1분 뒤 다시 시도해 주세요'); }
        else toast('비밀번호가 맞지 않습니다 (' + S.obTry + '/5)');
      });
      return;
    }
    obJoin(name, dept, false);
  }
  function showOnboard() {
    var el = $('#onboard');
    if (!el) {
      el = document.createElement('div');
      el.className = 'onboard'; el.id = 'onboard';
      document.body.appendChild(el);
      el.innerHTML = '<div class="ob-card">' +
        '<div class="ob-brand">' + mark().replace('class="mark"', 'class="mark ob-mark"') +
        '<h1>성경 1년 1독</h1><p class="ob-sub">' + startYear() + '년 1월 1일부터 365일, 1,189장.<br>' + esc(S.roomName) + '가 같은 방에서 함께 읽습니다.</p></div>' +
        '<div class="ob-newnote" id="obNewYear" hidden>' + startYear() + '년 새해 등록입니다 · 이름을 적고 시작해 주세요</div>' +
        '<div class="ob-fields">' +
        '<div class="field"><label for="obName">이름</label><input class="inp" id="obName" data-focus="obName" placeholder="예: 이서연" autocomplete="name"></div>' +
        '<div id="obMatch" class="ob-match" hidden></div>' +
        '<div class="field"><label>직분 <span class="hint">(선택)</span></label>' +
        '<button type="button" class="ob-dept" id="obDeptBtn" data-act="ob-dept-open" aria-haspopup="dialog">' +
        '<span id="obDeptTxt">직분 선택</span>' + ico('right', 15) + '</button>' +
        '<input type="hidden" id="obDept"></div>' +
        '<div id="obPwWrap" class="ob-pw-wrap" hidden></div></div>' +
        '<button class="btn btn-gold" id="obStart">함께 시작하기</button>' +
        '<div class="ob-note">회원가입 없이 바로 시작합니다. 이름과 완료 여부는 같은 방에 함께 공개되고, 묵상은 공개·비공개를 직접 고릅니다.</div>' +
        '<section class="ob-board"><div class="ob-hd"><h3>진도·점수 순위 <i class="ob-demo" id="obDemoTag" hidden>데모</i></h3><span>상위 10명 · 1,000점 만점</span></div>' +
        '<div class="ob-legend"><span><i class="lg-read"></i>성경 읽기</span><span><i class="lg-med"></i>묵상 나눔</span><span><i class="lg-quiz"></i>성경 퀴즈</span></div>' +
        '<div id="obBoard"></div></section>' +
        '<section class="ob-people"><div class="ob-hd"><h3>함께하는 사람</h3><span id="obPeopleN"></span></div>' +
        '<div id="obPeople"></div></section>' +
        '<a class="ob-admin" href="admin.html">관리자 화면</a></div>';
      $('#obStart').addEventListener('click', function () {
        var name = ($('#obName').value || '').trim();
        var dept = ($('#obDept').value || '').trim();
        if (!name) { $('#obName').focus(); toast('이름을 적어 주세요'); return; }
        waitRoster().then(function () { obSubmit(name, dept); });
      });
      // 명단에서 내 이름을 고르면 그 이름·직분으로 채워 준다
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-ob-name]');
        if (!b) return;
        var nm = $('#obName'), dp = $('#obDept');
        if (nm) nm.value = b.getAttribute('data-ob-name') || '';
        obSetDept(b.getAttribute('data-ob-dept') || '');
        obRenderMatch(); obRenderPw();
        if (nm) nm.focus();
        toast('이 이름으로 시작합니다');
      });
      $('#obName').addEventListener('input', obRenderMatch);
      $('#obDept').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#obStart').click(); });
      $('#obName').addEventListener('keydown', function (e) { if (e.key === 'Enter') { if (obNeedPw() && $('#obPw')) $('#obPw').focus(); else $('#obDept').focus(); } });
    }
    el.hidden = false;
    var nn = $('#obNewYear');
    if (nn) nn.hidden = !(S.resetNotice || (resetAt() && !S.me.name));
    document.body.classList.add('ob-open');
    document.body.style.overflow = 'hidden';
    obRenderMatch();
    obRenderPw();
    obRenderBoard();
  }


  /* ---------------------------------------------------------------- 온보딩 · 직분·순위 */
  function obSetDept(v) {
    v = String(v || '').slice(0, 24);
    var inp = $('#obDept'); if (inp) inp.value = v;
    var t = $('#obDeptTxt'); if (t) t.textContent = v || '직분 선택';
    var b = $('#obDeptBtn'); if (b) b.classList.toggle('has', !!v);
  }
  function obDeptSheet() {
    var cur = $('#obDept') ? $('#obDept').value : '';
    var tags = DEPTS.map(function (d) {
      return '<button type="button" class="tag' + (d === cur ? ' on' : '') + '" data-act="ob-dept-pick" data-dept="' + esc(d) + '">' + esc(d) + '</button>';
    }).join('');
    openSheet(
      '<div class="sh-top"><div><h2>직분 선택</h2><p>이름표에 함께 보이는 값입니다. 없으면 건너뛰어도 됩니다.</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="ob-tags ob-tags-sheet">' + tags + '</div>' +
      '<div class="field"><label for="obDeptFree">직접 입력</label>' +
      '<input class="inp" id="obDeptFree" maxlength="24" placeholder="예: 장로 · 권사 · 청년부" value="' + esc(cur) + '"></div></div>' +
      '<div class="sh-foot"><button class="btn btn-line" data-act="ob-dept-clear">선택 안 함</button>' +
      '<button class="btn btn-gold" data-act="ob-dept-ok">확인</button></div>',
      { name: 'obDept' });
    var w = $('#sheetWrap'); if (w) w.classList.add('ob-sheet');
  }
  function obNum(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
  function obScore(m) {
    var sc = (m && m.scores && typeof m.scores === 'object') ? m.scores : {};
    var read = obNum(m.readScore), med = obNum(m.medScore), quiz = obNum(m.quizScore), total = obNum(m.score);
    if (read == null) read = obNum(sc.read); if (read == null) read = obNum(sc.reading);
    if (med == null) med = obNum(sc.med); if (med == null) med = obNum(sc.meditation);
    if (quiz == null) quiz = obNum(sc.quiz);
    if (total == null) total = obNum(sc.total); if (total == null) total = obNum(m.points); if (total == null) total = obNum(m.totalScore);
    var has = (read != null || med != null || quiz != null || total != null);
    if (read == null) read = 0; if (med == null) med = 0; if (quiz == null) quiz = 0;
    if (total == null) total = read + med + quiz;
    return { read: read, med: med, quiz: quiz, total: total, has: has };
  }
  /* 데모 — 실제 방 데이터와 섞지 않는다. 화면 표시용 상수 */
  var OB_DEMO = [
    { name: '베드로', dept: '제자', days: 40, ch: 160, read: 600, med: 200, quiz: 200, twice: false },
    { name: '요한', dept: '제자', days: 38, ch: 152, read: 540, med: 200, quiz: 200, twice: false },
    { name: '야고보', dept: '제자', days: 36, ch: 144, read: 510, med: 180, quiz: 180, twice: false },
    { name: '안드레', dept: '제자', days: 34, ch: 136, read: 480, med: 160, quiz: 160, twice: false },
    { name: '도마', dept: '제자', days: 22, ch: 180, read: 410, med: 200, quiz: 0, twice: true },
    { name: '마태', dept: '제자', days: 31, ch: 124, read: 340, med: 120, quiz: 80, twice: false },
    { name: '빌립', dept: '제자', days: 28, ch: 112, read: 300, med: 100, quiz: 70, twice: false },
    { name: '바돌로매', dept: '제자', days: 24, ch: 96, read: 250, med: 80, quiz: 60, twice: false },
    { name: '다대오', dept: '제자', days: 20, ch: 80, read: 200, med: 60, quiz: 40, twice: false },
    { name: '셀롯인 시몬', dept: '제자', days: 16, ch: 64, read: 150, med: 40, quiz: 20, twice: false },
    { name: '맛디아', dept: '제자', days: 12, ch: 48, read: 90, med: 20, quiz: 10, twice: false },
    { name: '알패오의 야고보', dept: '제자', days: 8, ch: 32, read: 50, med: 10, quiz: 0, twice: false }
  ];
  function obDemoList() {
    return OB_DEMO.map(function (m, i) {
      return { id: 'demo' + i, name: m.name, dept: m.dept, days: m.days, ch: m.ch, read: m.read, med: m.med, quiz: m.quiz,
        total: m.read + m.med + m.quiz, has: true, twice: !!m.twice, demo: true };
    });
  }
  function obMembers() {
    var out = [];
    Object.keys(S.members).forEach(function (id) {
      var m = S.members[id];
      if (!memberVisible(id, m)) return;
      var d = m.done || {}, days = 0, ch = 0;
      for (var k in d) { if (d[k]) { days++; var p = planOf(+k); if (p) ch += p.chapters; } }
      var sc = obScore(m);
      out.push({ id: id, name: m.name, dept: m.dept || '', days: days, ch: ch, read: sc.read, med: sc.med, quiz: sc.quiz, total: sc.total, has: sc.has });
    });
    out.sort(function (a, b) {
      if (b.total !== a.total) return b.total - a.total;
      if (b.days !== a.days) return b.days - a.days;
      return b.ch - a.ch;
    });
    // 아직 이 방에 들어온 사람이 없으면, 화면을 보여 드리기 위한 데모(열두 제자)를 쓴다.
    // 저장·전송하지 않고 온보딩 화면에만 그린다. 연도를 초기화한 뒤에는 빈 상태 그대로 둔다.
    if (!out.length && !resetAt()) out = obDemoList();
    return out;
  }
  function obPct(v, max) { var p = Math.max(0, Math.min(1, (v || 0) / max)); return (p * 100).toFixed(1) + '%'; }
  function obNum1(v) {
    var n = Math.round((+v || 0) * 10) / 10;
    return n % 1 === 0 ? n.toLocaleString('ko-KR') : n.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  function obRenderBoard() {
    var box = $('#obBoard'); if (!box) return;
    var list = obMembers();
    if (!list.length) {
      box.innerHTML = '<div class="ob-empty">아직 함께하는 분이 없습니다 · 첫 번째로 시작해 보세요</div>';
      var tg0 = $('#obDemoTag'); if (tg0) tg0.hidden = true;
      var pp0 = $('#obPeople'); if (pp0) pp0.innerHTML = '';
      var nn0 = $('#obPeopleN'); if (nn0) nn0.textContent = '0명';
      return;
    }
    var isDemo = !!list[0].demo;
    $('#obDemoTag') && ($('#obDemoTag').hidden = !isDemo);
    var anyScore = list.some(function (m) { return m.total > 0; });
    var html = (isDemo ? '<div class="ob-demo-note">예시로 보여 드리는 화면입니다 · 이름을 누르면 실제로 시작합니다</div>' : '') +
      '<ol class="ob-rank">' + list.slice(0, 10).map(function (m, i) {
      var rk = i + 1, cls = rk <= 3 ? ' rk' + rk : '';
      return '<li class="ob-row' + cls + '">' +
        '<div class="rk-top"><span class="rk-b">' + rk + '</span>' +
        '<span class="av ' + avClass(m.id) + '">' + esc(firstName(m.name)) + '</span>' +
        '<span class="nm"><b>' + esc(m.name) + (m.twice ? '<i class="dbl">2독</i>' : '') + '</b><span>' + esc(m.dept || '공동체') + ' · ' + m.days + '일 · ' + m.ch + '장</span></span>' +
        '<span class="tot"><b>' + obNum1(m.total) + '</b><small>점</small></span></div>' +
        '<div class="ob-bars">' +
        '<div class="bcol br"><span class="bl">읽기 <b>' + obNum1(m.read) + '</b></span><i><b style="width:' + obPct(m.read, 600) + '"></b></i></div>' +
        '<div class="bcol bm"><span class="bl">묵상 <b>' + obNum1(m.med) + '</b></span><i><b style="width:' + obPct(m.med, 200) + '"></b></i></div>' +
        '<div class="bcol bq"><span class="bl">퀴즈 <b>' + obNum1(m.quiz) + '</b></span><i><b style="width:' + obPct(m.quiz, 200) + '"></b></i></div>' +
        '</div></li>';
    }).join('') + '</ol>';
    if (!anyScore) html += '<div class="ob-hint">1월 1일부터 점수가 쌓입니다</div>';
    box.innerHTML = html;

    var ppl = $('#obPeople'); if (!ppl) return;
    var n = $('#obPeopleN'); if (n) n.textContent = list.length + '명';
    ppl.innerHTML = '<div class="ob-people-grid">' + list.map(function (m) {
      return '<button type="button" class="ob-person" data-ob-name="' + esc(m.name) + '" data-ob-dept="' + esc(m.dept) + '">' +
        '<span class="av ' + avClass(m.id) + '">' + esc(firstName(m.name)) + '</span>' +
        '<span class="pt"><b>' + esc(m.name) + '</b><span>' + esc(m.dept || '공동체') + '</span></span></button>';
    }).join('') + '</div>';
  }

  /* ---------------------------------------------------------------- 이벤트 */
  function setTab(tab) {
    S.tab = tab;
    if (tab === 'plan' || tab === 'me') { /* keep month */ }
    closeSheet();
    render();
    window.scrollTo(0, 0);
    var v = $('#view'); if (v) v.scrollTop = 0;
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) {
      if (e.target.id === 'sheetDim') closeSheet();
      return;
    }
    var act = t.getAttribute('data-act');
    var day = +t.getAttribute('data-day');

    if (act === 'tab') { setTab(t.getAttribute('data-tab')); return; }
    if (act === 'settings') { sheetSettings(); return; }
    if (act === 'ob-dept-open') { obDeptSheet(); return; }
    if (act === 'ob-dept-pick') { obSetDept(t.getAttribute('data-dept') || ''); closeSheet(); return; }
    if (act === 'ob-dept-clear') { obSetDept(''); closeSheet(); return; }
    if (act === 'ob-dept-ok') { var df = $('#obDeptFree'); obSetDept(df ? df.value : ''); closeSheet(); return; }
    if (act === 'ob-pick') {
      var rid = t.getAttribute('data-id');
      var pr = S.roster.filter(function (x) { return x.id === rid; })[0];
      if (pr) {
        S.obRoster = pr;
        if ($('#obName')) $('#obName').value = pr.name;
        if ($('#obDept')) $('#obDept').value = pr.role || '';
        $$('.ob-tags button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-ob-dept') === pr.role); });
        obRenderMatch(); obRenderPw();
        if (obNeedPw() && $('#obPw')) $('#obPw').focus();
      }
      return;
    }
    if (act === 'roster-filter') {
      S.rosterFilter = t.getAttribute('data-role') || '';
      if (S.sheet === 'roster') sheetRoster(); else render();
      return;
    }
    if (act === 'roster-all') { S.sheet = null; sheetRoster(); return; }
    if (act === 'sheet-close') { closeSheet(); return; }
    if (act === 'edit-profile') { sheetProfile(); return; }
    if (act === 'toggle-done') { setDone(day, !S.done[day]); return; }
    if (act === 'set-round') { setRound(day, +t.getAttribute('data-n')); return; }
    if (act === 'quiz-open') { quizStart(day); return; }
    if (act === 'quiz-ans') { quizPick(+t.getAttribute('data-i')); return; }
    if (act === 'quiz-next') { quizNext(); return; }
    if (act === 'quiz-prev') {
      if (S.quizRun && S.quizRun.idx > 0) { S.quizRun.idx--; quizSheetRender(); }
      return;
    }
    if (act === 'quiz-retry') { quizStart(day); return; }
    if (act === 'toggle-done-sheet') { setDone(day, !S.done[day]); closeSheet(); return; }
    if (act === 'later') { toggleLater(day); return; }
    if (act === 'day-open') { sheetDay(day); return; }
    if (act === 'go-day') { S.preview = day; saveLocal(); closeSheet(); setTab('today'); return; }
    if (act === 'preview-off') { S.preview = null; saveLocal(); render(); return; }
    if (act === 'month') { S.month = +t.getAttribute('data-m'); render(); return; }
    if (act === 'month-prev') { S.month = Math.max(1, (S.month || 1) - 1); render(); return; }
    if (act === 'month-next') { S.month = Math.min(12, (S.month || 1) + 1); render(); return; }
    if (act === 'filter') { S.filter = t.getAttribute('data-f'); render(); return; }
    if (act === 'feed-all') { S.feedAll = !S.feedAll; render(); return; }
    if (act === 'amen') { toggleAmen(t.getAttribute('data-med')); return; }
    if (act === 'cmt-toggle') {
      var id = t.getAttribute('data-med');
      S.commentOpen = S.commentOpen === id ? null : id;
      render();
      var inp = $('[data-focus="cmt-' + id + '"]'); if (inp) inp.focus();
      return;
    }
    if (act === 'cmt-send') {
      var mid = t.getAttribute('data-med');
      var input = $('[data-focus="cmt-' + mid + '"]') || $('.cmt-form .inp[data-med="' + mid + '"]');
      if (input) { addComment(mid, input.value); S.commentOpen = mid; }
      return;
    }
    if (act === 'draft-pub') { S.draft.pub = t.getAttribute('data-val') === '1'; render(); return; }
    if (act === 'draft-tag') {
      var tag = t.getAttribute('data-tag');
      var tags = S.draft.tags || (S.draft.tags = []);
      var i = tags.indexOf(tag);
      if (i >= 0) tags.splice(i, 1); else tags.push(tag);
      render(); return;
    }
    if (act === 'save-med') { saveMeditation(day, S.draft.text, S.draft.pub !== false, S.draft.tags || []); return; }
    if (act === 'edit-med') {
      var mm = myMedForDay(day);
      if (mm) { S.draft = { day: day, text: mm.text, open: true, pub: mm.public !== false, tags: mm.tags || [] }; }
      render();
      var ta = $('[data-focus="med"]'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      return;
    }
    if (act === 'missed') { sheetMissed(); return; }
    if (act === 'missed-all') {
      var list = missedDays();
      list.forEach(function (n2) { S.done[n2] = new Date().toISOString(); delete S.later[n2]; });
      saveLocal(); pushMine(); closeSheet(); render();
      toast(list.length + '일을 읽은 것으로 표시했습니다', true); return;
    }
    if (act === 'cheer') { sheetCheer(t.getAttribute('data-who')); return; }
    if (act === 'cheer-all') { sheetCheer(); return; }
    if (act === 'cheer-send') {
      var who = t.getAttribute('data-who');
      sendCheer(who); closeSheet(); render(); return;
    }
    if (act === 'dept-pick') {
      var v = t.getAttribute('data-dept');
      var inp = $('#pfDept'); if (inp) inp.value = v;
      $$('.tagrow .tag', $('#sheet')).forEach(function (x) { x.classList.remove('on'); if (x.getAttribute('data-dept') === v) x.classList.add('on'); });
      return;
    }
    if (act === 'save-profile') {
      var nm = ($('#pfName').value || '').trim();
      var dp = ($('#pfDept').value || '').trim();
      if (!nm) { toast('이름을 적어 주세요'); return; }
      S.me.name = nm.slice(0, 20); S.me.dept = dp.slice(0, 24);
      saveLocal(); pushMine();
      S.myMeds.forEach(function (m) {
        if (FB.ready) FB.db.doc('bible2027/' + S.room + '/meditations/' + m.id).set({ name: S.me.name, dept: S.me.dept }, { merge: true }).catch(function () {});
      });
      closeSheet(); render(); toast('이름·직분을 저장했습니다', true); return;
    }
    if (act === 'export') { exportMine(); return; }
    if (act === 'fs-set') { setFontSize(t.getAttribute('data-fs')); sheetSettings(); toast('글자 크기를 바꿨습니다', true); return; }
    if (act === 'reset-me') {
      openSheet('<div class="sh-top"><div><h2>내 기록 초기화</h2><p>완료 표시, 묵상, 아멘, 댓글이 이 기기와 공동체에서 모두 지워집니다.</p></div>' +
        '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
        '<div class="sh-body"><div class="sheet-note">되돌릴 수 없습니다. 시작 전 연습 기록을 지우거나, 처음부터 다시 시작할 때만 사용하세요.</div></div>' +
        '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
        '<button class="btn" style="background:rgba(224,138,98,.16);border:1px solid rgba(224,138,98,.45);color:#F2B69A" data-act="reset-do">초기화</button></div>');
      return;
    }
    if (act === 'leave') {
      openSheet('<div class="sh-top"><div><h2>이 기기에서 나가기</h2><p>이 기기에 저장된 이름과 기록을 지웁니다. 공동체에 이미 올라간 내 기록은 서버에 남습니다.</p></div>' +
        '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
        '<div class="sh-body"><div class="sheet-note">다른 사람이 이 기기로 잠깐 쓸 때 사용하세요. 다시 들어오면 이름을 새로 적고 시작합니다.</div></div>' +
        '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
        '<button class="btn btn-gold" data-act="leave-do">나가기</button></div>');
      return;
    }
    if (act === 'leave-do') {
      try { Object.keys(LS).forEach(function (k) { localStorage.removeItem(LS[k]); }); } catch (e) {}
      try { if (FB.auth) FB.auth.signOut(); } catch (e) {}
      location.reload();
      return;
    }
    if (act === 'reset-do') {
      S.done = {}; S.later = {}; S.amens = {}; S.comments = []; S.cheers = [];
      S.rounds = {}; S.dayQuiz = {}; S.quizRun = null;
      var oldMeds = allMyMeds();
      S.meds = []; S.myMeds = [];
      saveLocal();
      if (FB.ready) {
        FB.db.doc('bible2027/' + S.room + '/members/' + FB.uid).set({
          name: S.me.name, dept: S.me.dept, done: {}, later: {}, amens: {}, comments: [], cheers: [],
          scores: { read: 0, med: 0, quiz: 0, total: 0 }, rounds: 1, dayRounds: {}, quiz: {},
          updatedAt: new Date().toISOString()
        }, { merge: false }).catch(function () {});
        oldMeds.forEach(function (m) {
          FB.db.doc('bible2027/' + S.room + '/meditations/' + m.id).delete().catch(function () {});
        });
      }
      closeSheet(); render(); toast('내 기록을 초기화했습니다'); return;
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t) return;
    if (t.getAttribute && t.getAttribute('data-act') === 'draft-input') {
      S.draft.text = t.value;
      S.draft.day = curDay();
      var c = t.parentNode.querySelector('.w-count');
      if (c) c.textContent = t.value.length + '자';
      try { localStorage.setItem(LS.draft, JSON.stringify({ day: S.draft.day, text: t.value })); } catch (err) {}
    }
    if (t.getAttribute && t.getAttribute('data-act') === 'roster-q') {
      var q = normName(t.value);
      $$('#sheet .roster-row').forEach(function (row) {
        var nm = row.getAttribute('data-name') || '';
        row.style.display = (!q || nm.indexOf(q) >= 0) ? '' : 'none';
      });
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute('data-act') === 'preview-set') {
      var v = t.value;
      S.preview = v ? +v : null;
      saveLocal(); closeSheet(); render();
      toast(v ? (+v) + '일차 미리보기로 열었습니다' : '실제 오늘로 돌아왔습니다', true);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Enter' && e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'cmt-input') {
      var mid = e.target.getAttribute('data-med');
      addComment(mid, e.target.value); S.commentOpen = mid;
      e.preventDefault();
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target && e.target.getAttribute &&
      e.target.getAttribute('data-act') === 'draft-input') {
      saveMeditation(curDay(), S.draft.text, S.draft.pub !== false, S.draft.tags || []);
      e.preventDefault();
    }
  });

  /* ---------------------------------------------------------------- 시작 */
  function initFromURL() {
    try {
      var q = new URLSearchParams(location.search);
      var d = parseInt(q.get('day'), 10);
      if (d >= 1 && d <= TOTAL_DAYS) { S.preview = d; }
      var rm = q.get('room');
      if (rm) setRoom(rm);
      var tab = q.get('tab');
      if (tab && ['today', 'plan', 'feed', 'together', 'me'].indexOf(tab) >= 0) S.tab = tab;
    } catch (e) {}
  }

  function boot() {
    loadLocal();
    initFromURL();
    fetch('assets/plan.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (plan) {
      S.plan = plan;
      if (S.preview) saveLocal();
      try {
        var d = JSON.parse(localStorage.getItem(LS.draft) || 'null');
        if (d && d.text && +d.day === curDay()) S.draft = { day: +d.day, text: d.text, open: false, pub: true, tags: [] };
      } catch (e) {}
      S.ready = true;
      render();
      BQ.load().then(function () {
        BQ.setCustom(S.quizBank);
        scheduleRender();
      });
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js?v=20261206q').catch(function () {});
      }
      initFirebase();
    }).catch(function (err) {
      $('#view').innerHTML = '<div class="empty"><b>자료를 불러오지 못했습니다</b><span>인터넷 연결을 확인한 뒤 새로고침해 주세요.</span></div>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__bible = {
    S: S, render: render,
    setDone: setDone, setRound: setRound, myScores: myScores, quizListFor: quizListFor, quizStart: quizStart,
    dayScoreOf: dayScoreOf, roundsOf: roundsOf, BQ: window.BQ,
    stopSync: function () {
      (FB.unsub || []).forEach(function (f) { try { f(); } catch (e) {} });
      FB.unsub = []; FB.ready = false;
    }
  };
})();
