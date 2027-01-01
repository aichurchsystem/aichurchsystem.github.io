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

  /* quiz.js를 받지 못해도(서비스워커·캐시 문제) 읽기·체크 화면은 그대로 열린다.
     그때 퀴즈만 '문제를 불러오지 못했습니다'로 안내하고 점수는 0으로 둔다. */
  var BQ = window.BQ || {
    P: { PER_DAY_QUIZ: 200 / 365, PER_DAY_TALK: 0, PER_DAY_CHEER: 0 },
    load: function () { return Promise.resolve({ err: 'load' }); },
    count: function () { return 0; },
    randomPick: function () { return []; },
    setCustom: function () {},
    pick: function () { return []; },
    quizScore: function () { return 0; },
    dayScore: function () { return { mult: 1, read: 0, med: 0, talk: 0, cheer: 0, quiz: 0, total: 0 }; },
    fmt: function (n, d) { return Number(n || 0).toFixed(d == null ? 1 : d); },
    fmtNum: function (n, d) { return Number(n || 0).toFixed(d == null ? 1 : d); },
    pct: function () { return 0; }
  };

  var DEFAULT_ROOM = 'gvch';
  var TOTAL_CH = 1189;
  /* 통독 배치(버전) — 방 문서의 plan 값으로 고릅니다.
     · canon: 정경 순서 365일(기본, 글로벌비전교회 방)
     · btl: BTL 바이블 타임라인 — 주 5일 260읽기일, 2027-01-04 시작(성경 일독 챌린지 방)
     달력 날짜 하루하루(365/364칸)를 plan 파일에 담고, 토요일(복습)·주일(묵상)은 chapters 0인 선택일입니다. */
  var PLANS = {
    canon: {
      key: 'canon', file: 'assets/plan.json', start: '2027-01-01', readDays: 365,
      name: '성경 1년 1독', note: '365일 · 1,189장 · 66권', startText: '2027년 1월 1일',
      footText: '성경 1년 1독 · 2027 · 365일 · 1,189장', verseLabel: '오늘의 한 절', verseNote: '요약 성구'
    },
    btl: {
      key: 'btl', file: 'assets/plan-btl.json', start: '2027-01-04', readDays: 260,
      name: 'BTL 바이블 타임라인', note: '260일 · 주 5일 · 1,189장 · 66권', startText: '2027년 1월 4일',
      footText: '성경 일독 챌린지 · BTL 바이블 타임라인 · 2027 · 260일 · 1,189장', verseLabel: '오늘의 말씀 한 줄', verseNote: '배경 설명에서 고른 한 줄'
    }
  };
  var PLAN = PLANS.canon;
  var START = PLAN.start;
  var TOTAL_DAYS = 365;
  /* 공개(초교파) 방 — 관리자 명부 없이 이름만 넣고 누구나 들어오는 방. 방 코드 → 그 방의 통독 배치 */
  var PUBLIC_ROOMS = { btl: 'btl' };
  var ROOM_NAMES = { btl: '성경 일독 챌린지' };
  /* 2027-01-01 — 오늘 본문 카드 머리의 유튜브 단추(tb-yt)가 여는 곳 = 그날 영상(btlYtHref).
     · byDay 에 { 일차: '주소' } 로 넣은 날은 그 영상으로 가고, 아직 없는 날은 BTL 재생목록.
     · 1일차(창세기 1–5장) 영상 myDNtCwRZG4 연결(2027-01-01 목사님 지시).
     · 화면 맨 위 today-yt 단추는 날짜와 상관없이 BTL_YT.list(전용 재생목록)로 간다. */
  var BTL_YT = { list: 'https://www.youtube.com/playlist?list=PLGJzKq3hB00k', byDay: { 1: 'https://www.youtube.com/watch?v=myDNtCwRZG4' } };
  function btlYtHref(n) { return (BTL_YT.byDay && BTL_YT.byDay[n]) || BTL_YT.list; }
  var TAGS = ['감사', '순종', '기도', '소망', '회개', '사랑', '믿음', '기쁨', '인내', '은혜'];
  /* 직분 제안 — 주일학교 부서 → 교역자·임원 순. 목록에 없는 값도 직접 입력해 저장할 수 있습니다. */
  var DEPTS = ['유치부', '유년부', '소년부', '중등부', '고등부', '대학부', '청년부', '학생', '집사', '권사', '장로', '전도사', '강도사', '목사'];
  /* 챌린지 공개 방 직분 목록 — 잘 모르면 「성도」가 기본값 */
  var CH_ROLES = ['성도', '학생', '목사', '선교사', '강도사', '전도사', '장로', '안수집사', '집사', '권사'];
  var AGE_BANDS = ['10대', '20대', '30대', '40대', '50대', '60대', '70대 이상'];
  /* 1독 만점 배분. 챌린지 방은 읽기 900, 묵상 150, 나눔 50, 응원 195, 퀴즈 205 — 하루 1,500점이다(2026-12-28 목사님 확정).
     2026-12-28 목사님 지시 — 응원은 보낸 사람 0.25·받은 사람 0.5(하루 1명 보내기·1명 받기) → 0.75 × 260일 = 195점.
     ※ 배분을 바꿀 때는 CHALLENGE_SCORE 한 곳만 고치면 계산·표기가 함께 바뀐다. */
  var SCORE_DEFAULT = { read: 600, med: 200, talk: 0, cheer: 0, quiz: 200 };
  var CHALLENGE_SCORE = { read: 900, med: 150, talk: 50, cheer: 195, quiz: 205 };
  /* 2026-12-25 목사님 지시 — 1독을 끝까지 마치면 보너스 1,000점. 중간에 그친 사람은 못 받는다 */
  var FINISH_BONUS = 1000;
  function scoreScheme() {
    var sc = isChallenge() ? CHALLENGE_SCORE : SCORE_DEFAULT;
    var t = +sc.talk || 0, c = +sc.cheer || 0;
    return { read: sc.read, med: sc.med, talk: t, cheer: c, quiz: sc.quiz, total: sc.read + sc.med + t + c + sc.quiz };
  }
  var SCORE = { read: 600, med: 200, talk: 0, cheer: 0, quiz: 200, total: 1000 };
  var LS = { me: 'bible2027.me', data: 'bible2027.data', preview: 'bible2027.preview', draft: 'bible2027.draft', room: 'bible2027.room' };

  var S = {
    plan: [],
    me: { id: '', name: '', dept: '', role: '', sex: '', ageBand: '', joinedAt: '' },
    done: {}, later: {}, amens: {}, comments: [], cheers: [], meds: [],
    rounds: {},         // day -> 독수(2 이상만 저장). 없으면 1독
    dayQuiz: {},        // day -> {c,t,at} 그날 퀴즈 최고 기록
    talkDays: {},       // day -> 그날 첫 이야기(채팅) 글 시각. 하루 첫 글 1건만 점수
    cheerDays: {},      // day -> 그날 첫 응원 시각. 하루 첫 응원 1건만 점수
    chat: [],           // 챌린지 방 이야기(채팅) 최근 글
    chatLoaded: false,
    talkDraft: '',      // 쓰다 만 이야기 글
    talkSentAt: 0,      // 연속 전송 막기(2초)
    talkComments: [],   // 이야기 글 댓글(bible2027/{room}/talkcomments) — 실시간
    talkCommentsLoaded: false,
    commentOn: null,    // 댓글 시트를 연 이야기 글 id
    commentDraft: '',   // 쓰다 만 댓글
    commentSentAt: 0,   // 연속 댓글 전송 막기(2초)
    notices: [],        // 방 문서 notices — 최신 공지가 이야기 탭 맨 위에 고정
    noticesOpen: false, // 지난 공지 펼침
    topText: '',        // 관리자가 정한 메인 화면 맨 위 문구(비어 있으면 기본 안내)
    brandName: '', brandSub: '',   // 교회 관리자가 정한 맨 위 이름·부제(비면 기본값)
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
    tbFs: 1,            // 본문 글씨 단계 1=소 2=중 3=대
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
  function startDate() { return parseISO(START); }
  function daysBetween(a, b) { // b - a (일)
    return Math.round((parseISO(b) - parseISO(a)) / 86400000);
  }
  function dateOfDay(n) {
    var d = startDate(); d.setDate(d.getDate() + (n - 1)); return iso(d);
  }
  function dayOfDate(s) { return daysBetween(START, s) + 1; }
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
  /* 2026-12-25 목사님 지시 — 성령의 아홉 가지 열매(갈 5:22-23) 중에서 고른다 */
  var AV_N = 9;
  var AV_NAMES = ['사랑', '희락', '화평', '오래 참음', '자비', '양선', '충성', '온유', '절제'];
  function avSrc(n) { var i = Math.max(1, Math.min(AV_N, Math.round(+n || 1))); return 'assets/av9/f0' + i + '.png'; }
  function avName(n) { return AV_NAMES[Math.max(1, Math.min(AV_N, Math.round(+n || 1))) - 1] || ''; }
  function avBox(m) {
    if (m && m.avatar) return '<span class="av av-img' + (m.me ? ' me' : '') + '"><img src="' + avSrc(m.avatar) + '" alt="" draggable="false"></span>';
    return '<span class="av ' + avClass((m && (m.id || m.name)) || '') + '">' + esc(firstName(m && m.name)) + '</span>';
  }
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

  function roomNameOf(code) {
    if (code === DEFAULT_ROOM) return '글로벌비전교회';
    if (ROOM_NAMES[code]) return ROOM_NAMES[code];
    return '공동체 방 ' + code;
  }
  var roomNameGiven = false;   /* 주소에 교회 이름이 붙어 왔는지 (?room=…&name=교회명) */
  /* 공개(초교파) 방 — 성경 일독 챌린지. 누구나 이름만 넣고 들어오고, 직분은 묻지 않습니다. */
  function isPublicRoom() { return !!PUBLIC_ROOMS[S.room]; }
  /* 2026-12-26 목사님 지시 — 입장 범위. 방 문서 admin.entryScope 가 'open' 이면 누구나(공개), 'roster' 면 이 교회 성도만(명부 확인).
     값이 없으면 지금까지처럼 공개 방(btl)은 누구나, 교회 방은 명부 확인 방식이다. */
  function entryScopeOf() {
    var es = S.admin && S.admin.entryScope;
    if (es === 'open' || es === 'roster') return es;
    return isPublicRoom() ? 'open' : 'roster';
  }
  function isOpenEntry() { return entryScopeOf() === 'open'; }
  /* 2026-12-26 목사님 지시 — BTL 방의 디자인·기능(스킨·금박 배지·아바타·이야기·댓글·공지·리더보드·후원 카드 등)을
     교회 방에도 똑같이 입힌다. 공개 방 고유 규칙(자유 입장 네 칸, 묵상 늘 공개, 이름으로 기록 잇기)만 isPublicRoom() 으로 가른다. */
  function isChallenge() { return true; }
  function planKeyOfRoom(code) { return PUBLIC_ROOMS[code] || 'canon'; }
  function deptLabel(m) {
    if (isOpenEntry()) return (m && (m.role || m.dept)) ? (m.role || m.dept) : '성도';
    return (m && (m.dept || m.role)) ? (m.dept || m.role) : '공동체';
  }
  /* 2026-12-26 목사님 지시 — 맨 위 이름·부제는 방 문서의 brandName·brandSub 로 교회 관리자가 바꿀 수 있다. 비면 기본값 */
  function roomBrandName() { return String(S.brandName || '').trim() || (isPublicRoom() ? '성경 일독 챌린지' : PLAN.name); }
  function roomBrandSub() { return String(S.brandSub || '').trim() || (isPublicRoom() ? '초교파 · BTL 바이블 타임라인 · 2027' : S.roomName + ' · 2027'); }
  function docTitle() {
    if (String(S.brandName || '').trim()) return String(S.brandName).trim() + ' · ' + (isPublicRoom() ? 'BTL 바이블 타임라인' : S.roomName);
    return (isPublicRoom() ? '성경 일독 챌린지 · 초교파 성경 읽기' : PLAN.name) + ' · ' + (isPublicRoom() ? 'BTL 바이블 타임라인' : S.roomName);
  }
  /* 2026-12-26 목사님 지시 — 오늘 화면 BTL 커버(금박 레터링) 아래 빈 자리에 시작일까지 남은 날수(D-9 / D-DAY). 시작일이 지나면 영역째 숨긴다. */
  function kstTodayISO() { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); }
  function ddayDiff() {
    var a = parseISO(START), b = parseISO(kstTodayISO());
    if (isNaN(a) || isNaN(b)) return null;
    return Math.round((a - b) / 86400000);
  }
  /* 2027-01-01 목사님 지시 — 표지의 D-day 자리
     · 시작 전: 디데이(D-3) 크게 + 시작일
     · 시작 뒤: 그 자리에 「DAY 48」 + 그날 날짜(2027년 3월 10일 수요일)
     · 아래에 「260일」 안내(PLAN.note)와 읽은 장 수/전체 1,189장/퍼센트를 함께 */
  function ddayHTML() {
    var diff = ddayDiff();
    if (diff == null) return '';
    var p = String(START).split('-');
    var startTxt = (+p[0]) + '년 ' + (+p[1]) + '월 ' + (+p[2]) + '일 시작';
    var big, dateTxt;
    if (diff > 0) { big = 'D-' + diff; dateTxt = startTxt; }
    else if (diff === 0) { big = 'D-DAY'; dateTxt = startTxt; }
    else { big = dayTag(curDay()); dateTxt = fmtDateLong(dateOfDay(curDay())); }
    var ch = chaptersDone(), total = TOTAL_CH, pct = total ? Math.floor(ch / total * 100) : 0;
    var totTxt = total.toLocaleString('en-US');
    return '<div class="cv-dday">' +
      '<b class="dd-n">' + esc(big) + '</b>' +
      '<span class="dd-s">' + esc(dateTxt) + '</span>' +
      '<span class="dd-note">' + esc(PLAN.note) + '</span>' +
      '<span class="dd-prog">' + totTxt + '장 · <b id="ddCh">' + ch.toLocaleString('en-US') + '</b> / ' + totTxt + ' · <b id="ddPct">' + pct + '%</b></span>' +
      '</div>';
  }
  /* 이름 옆 한 줄 — 챌린지 방은 직분 · 성별 · 나이대, 교회 방은 직분만 */
  function whoMeta(m) {
    if (!isChallenge()) return deptLabel(m);
    var s = deptLabel(m);
    if (m && m.sex) s += ' · ' + m.sex;
    if (m && m.ageBand) s += ' · ' + m.ageBand;
    return s;
  }
  function applyPlan(key) {
    var p = PLANS[key] || PLANS.canon;
    PLAN = p; START = p.start;
    /* 하루 배점 — 1독 만점 1,000점(SCORE 배분)을 그 배치의 읽기일 수로 나눕니다. */
    SCORE = scoreScheme();
    BQ.P.DAYS = p.readDays;
    BQ.P.READ_MAX = SCORE.read; BQ.P.MED_MAX = SCORE.med; BQ.P.TALK_MAX = SCORE.talk; BQ.P.CHEER_MAX = SCORE.cheer; BQ.P.QUIZ_MAX = SCORE.quiz;
    BQ.P.PER_DAY_READ = SCORE.read / p.readDays;
    BQ.P.PER_DAY_MED = SCORE.med / p.readDays;
    BQ.P.PER_DAY_TALK = SCORE.talk / p.readDays;
    /* 2026-12-28 목사님 지시 — 응원: 보낸 사람 0.25, 받은 사람 0.5. 하루 한 명에게 보내고 한 명에게 받는 것만 점수 */
    BQ.P.PER_DAY_CHEER = SCORE.cheer ? 0.25 : 0;
    BQ.P.PER_DAY_CHEER_RECV = SCORE.cheer ? 0.5 : 0;
    BQ.P.PER_DAY_QUIZ = SCORE.quiz / p.readDays;
    BQ.P.PER_QUESTION = SCORE.quiz / p.readDays / 10;
    try {
      document.title = docTitle();
      /* 2026-12-26 목사님 지시 — BTL 스킨(남색 가죽·금박·양피지)을 교회 방에도 입힌다. body 에 스킨 클래스를 늘 붙인다. */
      document.body.classList.toggle('btl-skin', isChallenge());
      /* 2026-12-25 2차 — 금박 덩굴 문양 테두리(화면 고정) */
      var btlFr = document.querySelector('.btl-frame');
      if (isChallenge() && !btlFr) {
        btlFr = document.createElement('div'); btlFr.className = 'btl-frame'; btlFr.setAttribute('aria-hidden', 'true');
        btlFr.innerHTML = '<i class="fr fr-t"></i><i class="fr fr-b"></i><i class="fr fr-l"></i><i class="fr fr-r"></i>' +
          '<i class="cr cr-tl"></i><i class="cr cr-tr"></i><i class="cr cr-bl"></i><i class="cr cr-br"></i>';
        document.body.appendChild(btlFr);
      } else if (!isChallenge() && btlFr && btlFr.parentNode) { btlFr.parentNode.removeChild(btlFr); }
    } catch (e) {}
  }
  /* BTL 일독 배지 그림 — 스킨이 켜진 방에서 화면 머리글 로고로 쓴다 */
  function badgeLogo(cls) {
    return '<img class="' + (cls || 'brand-badge') + '" src="assets/bg/btl-seal.png" alt="BTL 금박 원형 배지" draggable="false">';
  }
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
    applyPlan(planKeyOfRoom(code));
  }
  /* 2026-12-26 — 교회 방은 홈 화면에 설치한 앱이 그 교회 방으로 바로 열리게, 매니페스트의 start_url 을 방 코드와 함께 바꾸어
     끼운다(같은 출처 안의 manifest.webmanifest 는 ?room=btl 로 고정돼 있어 교회 방 설치가 챌린지 방으로 열린다).
     챌린지 공개 방(btl)은 지금 매니페스트 그대로 둔다. */
  function applyRoomManifest() {
    if (isPublicRoom()) return;
    try {
      var base = location.href.replace(/[?#].*$/, '').replace(/index\.html$/i, '');
      if (!/\/$/.test(base)) base += '/';
      var scope = base;
      var icons = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'].map(function (f, i) {
        return { src: scope + 'icons/' + f + '?v=20261225icon', sizes: i === 0 ? '192x192' : '512x512', type: 'image/png', purpose: i === 2 ? 'maskable' : 'any' };
      });
      var m = {
        name: '성경 일독 챌린지', short_name: '성경 일독 챌린지',
        description: '성경을 1년에 1독하는 교회 공동체 앱입니다.',
        start_url: base + '?room=' + encodeURIComponent(S.room), scope: scope,
        display: 'standalone', orientation: 'portrait', background_color: '#0B1728', theme_color: '#0B1728', lang: 'ko', icons: icons
      };
      var l = document.querySelector('link[rel="manifest"]');
      if (l) l.href = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(m));
    } catch (e) {}
  }

  /* ---------------------------------------------------------------- 저장 */
  function loadLocal() {
    try { var rc = localStorage.getItem(LS.room); if (rc) setRoom(rc); } catch (e) {}
    try { S.me = Object.assign(S.me, JSON.parse(localStorage.getItem(LS.me) || '{}')); } catch (e) {}
    try {
      var d = JSON.parse(localStorage.getItem(LS.data) || '{}');
      ['done', 'later', 'amens'].forEach(function (k) { if (d[k] && typeof d[k] === 'object') S[k] = d[k]; });
      if (Array.isArray(d.comments)) S.comments = d.comments;
      if (Array.isArray(d.cheers)) S.cheers = d.cheers;
      if (Array.isArray(d.meds)) S.meds = d.meds;
      if (isPublicRoom()) S.meds.forEach(function (m) { if (m && m.public === false) { m.public = true; m.synced = false; } });
      if (d.rounds && typeof d.rounds === 'object') S.rounds = d.rounds;
      if (d.dayQuiz && typeof d.dayQuiz === 'object') S.dayQuiz = d.dayQuiz;
      if (d.talkDays && typeof d.talkDays === 'object') S.talkDays = d.talkDays;
      if (d.cheerDays && typeof d.cheerDays === 'object') S.cheerDays = d.cheerDays;
    } catch (e) {}
    try {
      var p = parseInt(localStorage.getItem(LS.preview) || '', 10);
      if (p >= 1 && p <= TOTAL_DAYS) S.preview = p;
    } catch (e) {}
    try {      /* 2027-01-01 — 본문 글씨 단계(소·중·대), 이 기기에 남긴다 */
      var fsv = parseInt(localStorage.getItem('bible2027.tbfs') || '', 10);
      if (fsv >= 1 && fsv <= 3) S.tbFs = fsv;
    } catch (e) {}
  }
  function saveLocal() {
    try { localStorage.setItem(LS.me, JSON.stringify(S.me)); } catch (e) {}
    try {
      localStorage.setItem(LS.data, JSON.stringify({
        done: S.done, later: S.later, amens: S.amens, comments: S.comments, cheers: S.cheers, meds: S.meds,
        rounds: S.rounds, dayQuiz: S.dayQuiz, talkDays: S.talkDays, cheerDays: S.cheerDays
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
  /* 정독일(읽기일)과 선택일(토 복습·주일 묵상) — 기본 배치는 모든 날이 정독일입니다. */
  function isReadDay(n) { var p = planOf(n); return !!(p && (!p.kind || p.kind === 'read')); }
  function readDaysTotal() { return PLAN.readDays; }
  function readDaysDone() { var c = 0; for (var k in S.done) if (S.done[k] && isReadDay(+k)) c++; return c; }
  function readIndex(n) { var c = 0; for (var i = 1; i <= n && i <= TOTAL_DAYS; i++) if (isReadDay(i)) c++; return c; }
  function dayNum(n) { var p = planOf(n); return (p && p.rday) ? p.rday : readIndex(n); }
  function dayWord(n) { var p = planOf(n); if (p && p.kind === 'review') return '토요일 복습'; if (p && p.kind === 'worship') return '주일 묵상'; return dayNum(n) + '일차'; }
  function dayShortLabel(n) { var p = planOf(n); if (p && p.kind === 'review') return '복습일'; if (p && p.kind === 'worship') return '주일 묵상'; return dayNum(n) + '일차'; }
  function dayTag(n) { var p = planOf(n); if (p && p.kind === 'review') return '복습일'; if (p && p.kind === 'worship') return '주일 묵상'; return 'DAY ' + dayNum(n); }
  function dayState(n) { // done / later / miss / today / fut
    if (S.done[n]) return 'done';
    if (n === curDay()) return 'today';
    if (S.later[n]) return 'later';
    if (n < curDay() && isReadDay(n)) return 'miss';
    return 'fut';
  }
  function streak() {
    var n = curDay(), s = 0;
    if (!S.done[n]) n = n - 1;
    while (n >= 1) {
      if (!isReadDay(n)) { n--; continue; }
      if (S.done[n]) { s++; n--; } else break;
    }
    return s;
  }
  function longestStreak() {
    var best = 0, cur = 0;
    for (var n = 1; n <= TOTAL_DAYS; n++) {
      if (!isReadDay(n)) continue;
      if (S.done[n]) { cur++; if (cur > best) best = cur; } else cur = 0;
    }
    return best;
  }
  function doneDays() { var c = 0; for (var k in S.done) if (S.done[k] && isReadDay(+k)) c++; return c; }
  function chaptersDone() {
    var c = 0; for (var k in S.done) if (S.done[k]) { var p = planOf(+k); if (p) c += p.chapters; }
    return c;
  }
  function missedDays() {
    var out = [];
    for (var n = 1; n < curDay(); n++) if (!S.done[n] && isReadDay(n)) out.push(n);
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
    /* 같은 사람으로 묶인 다른 기기로 남긴 공개 묵상도 내 묵상 */
    var ids = myOwnerIds();
    S.feed.forEach(function (m) { if (m && m.day && m.owner && ids.indexOf(m.owner) >= 0) set[+m.day] = 1; });
    return set;
  }
  /* 2026-12-28 목사님 지시 — 받은 응원. 하루에 처음 받은 한 사람의 응원만 점수(0.5)가 된다.
     받은 응원은 다른 사람들 문서의 cheers[].to 가 내 문서 열쇠(myOwnerIds)인 것을 센다. */
  function cheerRecvDays() {
    var set = {}, ids = myOwnerIds();
    if (!ids.length) return set;
    Object.keys(S.members).forEach(function (id) {
      var m = S.members[id]; if (!m) return;
      (m.cheers || []).forEach(function (c) {
        if (!c || !c.to || ids.indexOf(c.to) < 0 || !c.at) return;
        var t = Date.parse(c.at); if (!t) return;
        var d = dayOfDate(iso(new Date(t)));
        if (d >= 1 && d <= TOTAL_DAYS && !set[d]) set[d] = c.at;
      });
    });
    return set;
  }
  /* 2027-01-01 목사님 지시 — 그날 안에 못 읽고 다음 날이나 주말에 따라 읽은 날은 그날 읽기 점수의 10%를 감점한다.
     판정: S.done[day] 에 들어 있는 완료 시각(하루 날짜, 한국 시간 기준)이 그 날짜(dateOfDay(day))보다 뒤면 늦게 읽은 날.
     토·주일에 밀린 분을 채워도·「말린 분량 모아 읽기」로 채워도 그 기록 시각이 그날이 아니면 같이 잡힌다. */
  var LATE_PENALTY = 0.10;
  function kstDateOfStamp(v) {
    if (v == null || v === true) return '';
    var s = String(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;         /* 이미 날짜만 적힌 기록 */
    var t = Date.parse(s);
    if (!t) return '';
    return new Date(t + 9 * 3600000).toISOString().slice(0, 10);   /* UTC → 한국 날짜 */
  }
  function isLateRead(day) {
    var v = S.done[day];
    if (!v) return false;
    var p = planOf(day) || {};
    if (!p.date || (p.kind && p.kind !== 'read')) return false;      /* 선택일은 점수가 없으니 감점도 없다 */
    var at = kstDateOfStamp(v);
    if (!at) return false;
    return at > String(p.date).slice(0, 10);
  }
  function dayScoreOf(day, medSet, recvSet) {
    var p = planOf(day) || {};
    var q = S.dayQuiz[day];
    /* 토 복습·주일 묵상 같은 선택일은 체크해도 점수에 넣지 않습니다(1독 1,000점 = 정독 260일 기준). */
    var opt = (p.kind && p.kind !== 'read');
    /* 2026-12-25 목사님 지시 — 묵상·나눔·응원은 그날 하루 한 번만. 지난날 것을 뒤에 채워 점수를 받지 못한다 */
    var isToday = (day === realDay());
    var recv = recvSet || cheerRecvDays();
    var s = BQ.dayScore({
      done: !opt && !!S.done[day], med: !opt && isToday && !!(medSet ? medSet[day] : myMedForDay(day)),
      talk: !opt && isToday && !!S.talkDays[day],
      cheer: !opt && isToday && !!S.cheerDays[day],
      cheerR: !opt && isToday && !!recv[day],
      quizC: opt ? 0 : (q ? q.c : 0), quizT: opt ? 0 : (q ? q.t : 0), rounds: roundsOf(day)
    });
    /* 2027-01-01 — 늦게 읽은 날은 그날 읽기 점수의 10%를 던다(독수 배수 적용된 읽기 몫에서) */
    if (!opt && s.read > 0 && isLateRead(day)) {
      var cut = s.read * LATE_PENALTY;
      s.read -= cut; s.total -= cut; s.late = cut;
    } else s.late = 0;
    return s;
  }
  function myScores() {
    var medSet = medDaySet(), recvSet = cheerRecvDays(), read = 0, med = 0, talk = 0, cheer = 0, quiz = 0, days2 = 0, days3 = 0, maxR = 1,qzDays = 0, lateDays = 0, lateDeduct = 0;
    /* 누적 점수는 실제 날짜가 지난 날까지만 센다(미리보기로 앞날을 표시해도 총점은 그대로). */
    var limit = clamp(dayOfDate(todayISO()), 1, TOTAL_DAYS);
    for (var n = 1; n <= limit; n++) {
      var s = dayScoreOf(n, medSet, recvSet);
      read += s.read; med += s.med; talk += (s.talk || 0); cheer += (s.cheer || 0); quiz += s.quiz;
      if (s.late) { lateDays++; lateDeduct += s.late; }
      if (S.dayQuiz[n] && S.dayQuiz[n].t) qzDays++;
      if (S.done[n] && roundsOf(n) > 1) { days2++; if (roundsOf(n) > 2) days3++; }
      if (roundsOf(n) > maxR) maxR = roundsOf(n);
    }
    var fin = (readDaysDone() >= readDaysTotal());
    var bonus = fin ? FINISH_BONUS : 0;
    return { read: read, med: med, talk: talk, cheer: cheer, quiz: quiz, bonus: bonus, finished: fin,
      total: read + med + talk + cheer + quiz + bonus,
      rounds: maxR, days2: days2, days3: days3, quizDays: qzDays, limit: limit, lateDays: lateDays, lateDeduct: lateDeduct };
  }
  function scoreText(v) { return BQ.fmtNum(v, 1); }
  function maxScoreText() { var ms = myScores(), r = ms.rounds, base = r > 1 ? (SCORE.total * r - SCORE.cheer * (r - 1)) : SCORE.total; if (ms.finished) base += FINISH_BONUS; return base.toLocaleString('ko-KR'); }

  /* ---------------------------------------------------------------- 공동체 계산 */
  /* 2026-12-25 목사님 지시 — 같은 이름이면 한 사람으로 이어 붙인다.
     기기마다 익명 열쇠가 달라 같은 분이 두 줄로 뜨던 것을 이름으로 묶는다. */
  function nameKey(s) { return normName(s || ''); }
  /* 동명이인이 있을 수 있어 이름·직분·나이대·성별이 모두 같을 때만 같은 사람으로 본다 */
  function personKey(o) {
    o = o || {};
    return nameKey(o.name) + '|' + (o.role || o.dept || '') + '|' + (o.ageBand || '') + '|' + (o.sex || '');
  }
  function mergeMemberInto(a, b) {
    /* b 를 a 에 합친다 — 읽음·나중에 표시는 합집합, 점수는 더 큰 쪽 */
    ['done', 'later'].forEach(function (f) {
      var x = Object.assign({}, a[f] || {}), y = b[f] || {}, ch = false;
      for (var k in y) { if (y[k] && !x[k]) { x[k] = y[k]; ch = true; } }
      if (ch) a[f] = x;
    });
    var at = (a.scores && +a.scores.total) || 0, bt = (b.scores && +b.scores.total) || 0;
    if (bt > at) { a.scores = b.scores; a.rounds = Math.max(a.rounds || 1, b.rounds || 1); a.quizDays = Math.max(a.quizDays || 0, b.quizDays || 0); }
    if ((b.rounds || 1) > (a.rounds || 1)) a.rounds = b.rounds;
    return a;
  }
  /* 2026-12-27 — 한 사람의 기록 문서 열쇠.
     기기를 새로 깔면 익명 열쇠(FB.uid)가 새로 생겨 같은 사람이 방에 새 기록으로 또 들어오던 문제를 고친다.
     이름·직분·나이대·성별(personKey)이 같은 기존 기록이 있으면 새 문서를 만들지 않고
     가장 먼저 들어온 그 기록 문서로 이어 쓴다(S.me.id 가 내 기록 문서 열쇠가 된다). */
  function myDocId() { return (S.me && S.me.id) || FB.uid || ''; }
  function personJoinedAt(m) { var t = Date.parse((m && m.joinedAt) || ''); return isNaN(t) ? 9e15 : t; }
  function personWeight(m) {
    var c = 0, d = (m && m.done) || {};
    for (var k in d) if (d[k]) c++;
    return c * 1000 + ((m && m.scores && +m.scores.total) || 0);
  }
  /* 같은 personKey 의 다른 기록들 — 관리자가 합쳐 둔 문서(mergedInto)는 뺀다 */
  function samePersonDocs() {
    var nk = personKey(S.me), out = [];
    if (!S.me.name) return out;
    Object.keys(S.members).forEach(function (id) {
      var mm = S.members[id];
      if (!mm || !mm.name || mm.mergedInto) return;
      if (personKey(mm) !== nk) return;
      out.push({ id: id, m: mm });
    });
    return out;
  }
  /* 같은 사람으로 묶인 기기(문서 열쇠)들 — 그 기기가 남긴 묵상도 '내 묵상'으로 본다 */
  function myOwnerIds() {
    var ids = [], nk = S.me.name ? personKey(S.me) : '';
    if (FB.uid) ids.push(FB.uid);
    if (S.me.id && ids.indexOf(S.me.id) < 0) ids.push(S.me.id);
    if (!nk) return ids;
    Object.keys(S.members).forEach(function (id) {
      var mm = S.members[id];
      if (!mm || !mm.name) return;
      if (personKey(mm) === nk && ids.indexOf(id) < 0) ids.push(id);
    });
    return ids;
  }
  function isMyOwner(owner) { return !!owner && myOwnerIds().indexOf(owner) >= 0; }
  function memberList() {
    var out = [];
    var myKey = S.me.name ? personKey(S.me) : '';
    if (S.me.name) {
      out.push({ id: S.me.id, name: S.me.name, dept: S.me.dept, role: S.me.role || '', sex: S.me.sex || '', ageBand: S.me.ageBand || '',
        rosterId: S.me.rosterId || '', avatar: S.me.avatar || '', done: S.done, later: S.later,
        amens: S.amens, comments: S.comments, cheers: S.cheers, me: true, rounds: myScores().rounds });
    }
    var hid = (S.admin && Array.isArray(S.admin.hidden)) ? S.admin.hidden : [];
    Object.keys(S.members).forEach(function (id) {
      var m = S.members[id]; if (!m || !m.name || m.mergedInto) return;
      if (m.id === S.me.id || m.id === FB.uid || hid.indexOf(id) >= 0) return;
      if (myKey && personKey(m) === myKey) return;   /* 이름·직분·나이대·성별이 모두 같은 한 사람 — 내 기록으로 이어져 있으므로 한 줄만 */
      var ent = { id: id, name: m.name, dept: m.dept || '', role: m.role || '', sex: m.sex || '', ageBand: m.ageBand || '', avatar: m.avatar || '',
        rosterId: m.rosterId || '', done: Object.assign({}, m.done || {}), later: Object.assign({}, m.later || {}),
        amens: m.amens || {}, comments: Array.isArray(m.comments) ? m.comments : [],
        cheers: Array.isArray(m.cheers) ? m.cheers : [], me: false,
        scores: m.scores || null, rounds: Math.max(1, Math.round(+m.rounds || 1)),
        roundsInfo: m.roundsInfo || null, quizDays: +m.quizDays || 0 };
      /* 같은 이름·직분·나이대·성별의 기록이 여럿이면 한 줄로 합쳐 보여 준다(공개 방·교회 방 모두) */
      var same = null;
      for (var i = 0; i < out.length; i++) { if (!out[i].me && personKey(out[i]) === personKey(m)) { same = out[i]; break; } }
      if (same) { mergeMemberInto(same, ent); return; }
      out.push(ent);
    });
    return out;
  }
  function scoresOfMember(m) {
    if (m && m.me) return myScores();
    var s = (m && m.scores) || {};
    var read = +s.read || 0, med = +s.med || 0, talk = +s.talk || 0, cheer = +s.cheer || 0, quiz = +s.quiz || 0;
    var mfin = (doneCountOf(m) >= readDaysTotal()), mbonus = mfin ? FINISH_BONUS : 0;
    return { read: read, med: med, talk: talk, cheer: cheer, quiz: quiz, bonus: mbonus, finished: mfin,
      total: (read + med + talk + cheer + quiz + mbonus), rounds: Math.max(1, Math.round(+(m && m.rounds) || 1)) };
  }
  function doneCountOf(m) { var c = 0; for (var k in m.done) if (m.done[k] && isReadDay(+k)) c++; return c; }
  /* 2026-12-25 목사님 지시 — 점수가 같으면 빨리 읽은 사람이 위. 읽음 표시한 마지막 시각이 이른 사람 */
  function lastDoneAt(m) {
    var t = 0, d = (m && m.done) || {};
    for (var k in d) { if (!d[k]) continue; var ms = Date.parse(d[k]); if (ms && (!t || ms < t)) t = ms; }
    return t || 9999999999999;
  }
  function chaptersOfMember(m) {
    var c = 0; for (var k in m.done) if (m.done[k]) { var p = planOf(+k); if (p) c += p.chapters; }
    return c;
  }
  function streakOf(done, day) {
    var n = day, s = 0;
    if (!done[n]) n = n - 1;
    while (n >= 1) {
      if (!isReadDay(n)) { n--; continue; }
      if (done[n]) { s++; n--; } else break;
    }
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
      if (isReadDay(n)) {
        var r = 0;
        memberList().forEach(function (m) { if (m.done[n]) r++; });
        sum += total ? r / total : 0; cnt++;
      }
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

  /* ---------------------------------------------------------------- Firebase */
  var FB = { app: null, db: null, auth: null, uid: '', unsub: [], ready: false, writing: 0 };
  /* 마지막 접속 시각(lastSeen) — 앱이 화면에 보이는 동안 5분에 한 번만 가볍게 남긴다.
     스냅샷에 반응해 쓰지 않는다(스냅샷 → 쓰기 → 스냅샷 무한 반복 방지). */
  var HB = { timer: null, at: 0 };
  function startHeartbeat() {
    if (!HB.timer) HB.timer = setInterval(heartbeatLastSeen, 60000);
  }
  function heartbeatLastSeen() {
    if (!FB.ready || !FB.uid || !S.me.name) return;      // 이름 없이 들어온 방문자는 문서를 만들지 않는다
    if (document.visibilityState !== 'visible') return;   // 탭이 안 보이면 건너뛴다
    var now = Date.now();
    if (now - HB.at < 300000) return;                     // 5분에 한 번만
    HB.at = now;
    FB.db.doc('bible2027/' + S.room + '/members/' + myDocId())
      .set({ lastSeen: new Date().toISOString() }, { merge: true })
      .catch(function () {});
  }

  function setConn(state, text) {
    S.conn = { state: state, text: text };
    var el = $('[data-live]');
    if (el) { el.setAttribute('data-state', state); el.querySelector('[data-live-text]').textContent = text; }
  }

  function initFirebase() {
    var CFG = window.FIREBASE_CONFIG;
    if (!CFG || !window.firebase) { setConn('local', '기기 저장'); S.chatLoaded = true; return; }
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

  /* 내 기록 문서(myDocId) 구독과 입장 직후 한 번의 이어 붙이기.
     2026-12-27 — 스냅샷을 받을 때마다 쓰지 않는다(무한 쓰기 방지). 입장 직후와 다른 기기 스냅샷이
     새로 도착했을 때만 adoptSamePerson() 한 번 → pushMine() 한 번. */
  var myDoc = null, myDocUnsub = null, membersLoaded = false, joinSyncT = null, joinSynced = false, cheerRecvSig = '';
  function subscribeMyDoc() {
    if (myDocUnsub) { try { myDocUnsub(); } catch (e) {} myDocUnsub = null; }
    myDoc = null;
    var id = myDocId(); if (!id) return;
    var base = FB.db.doc('bible2027/' + S.room + '/members/' + id);
    var un = base.onSnapshot(function (snap) {
      var wasReady = FB.ready;
      FB.ready = true;
      var d = snap.exists ? snap.data() : null;
      myDoc = d;
      /* 관리자가 이 기록을 다른 기록 하나로 합쳐 두었으면(mergedInto) 그 대표 문서로 따라간다 */
      if (d && d.mergedInto && d.mergedInto !== S.me.id) {
        S.me.id = d.mergedInto; saveLocal();
        joinSynced = false;
        subscribeMyDoc();
        scheduleJoinSync();
        setTimeout(pushMine, 1500);
        return;
      }
      var changed = d ? mergeRemote(d) : false;
      setConn('live', '실시간 연결');
      /* 스냅샷에 반응해 내 문서를 다시 쓰지 않는다.
         입장 직후 첫 연결이면(이름은 있고 아직 확인 전) 같은 사람 기록을 이어 붙이는 한 번의 동작만 예약한다. */
      if (!wasReady && S.me.name) scheduleJoinSync();
      flushMeds();
      /* 돌아온 스냅샷이 새로 더한 내용이 없으면 화면을 다시 그리지 않는다. */
      if (changed || !wasReady) scheduleRender();
    }, function () { setConn('error', '연결 안 됨'); });
    myDocUnsub = un;
    FB.unsub.push(function () { try { if (myDocUnsub === un) { un(); myDocUnsub = null; } } catch (e) {} });
  }
  /* 입장 직후: 다른 사람 기록 목록이 도착할 때까지 잠깐(최대 2.5초) 기다렸다가
     같은 사람(personKey)의 기존 기록이 있으면 그 문서로 이어 붙이고, 그 뒤 한 번만 내 문서를 올린다. */
  function scheduleJoinSync() {
    if (joinSyncT) return;
    var started = Date.now();
    joinSyncT = setInterval(function () {
      var waited = Date.now() - started;
      if (!S.me.name) { if (waited > 8000) { clearInterval(joinSyncT); joinSyncT = null; } return; }
      if (!FB.ready || !(membersLoaded || waited > 2500)) { if (waited <= 8000) return; clearInterval(joinSyncT); joinSyncT = null; return; }
      clearInterval(joinSyncT); joinSyncT = null;
      if (!joinSynced) { joinSynced = true; adoptSamePerson(); }
      pushMine();
      scheduleRender();
    }, 120);
  }

  function onSignedIn() {
    /* 2026-12-27 — 이미 이어 쓸 기록 문서 열쇠(S.me.id)가 있으면 그대로 둔다. 없을 때만 이 기기의 익명 열쇠 */
    if (!S.me.id) S.me.id = FB.uid;
    S.me.joinedAt = S.me.joinedAt || new Date().toISOString();
    saveLocal();
    // 방 정보(최초 1회, 쓰기 권한 있는 사용자면 무해)
    /* 방 정보 — 처음 열 때 만들고, 주소에 교회 이름(?name=)이 있으면 그 이름으로 맞춥니다.
       이미 이름이 있는 방을 나중에 들어온 성도가 '공동체 방 …'으로 덮어쓰지 않게 합니다. */
    var roomRef = FB.db.doc('bible2027/' + S.room);
    roomRef.get().then(function (snap) {
      if (snap && snap.exists && !roomNameGiven) return null;
      /* 방 문서에는 통독 배치(plan)와 시작일만 남깁니다. 배치 표는 공용 plan 파일에서 불러옵니다. */
      var roomDoc = { name: S.roomName, startDate: START, note: PLAN.key === 'btl' ? 'BTL 바이블 타임라인 · 주 5일 260일 · 1,189장' : '성경 1년 1독' };
      if (PLAN.key === 'btl') roomDoc.plan = 'btl';
      return roomRef.set(roomDoc, { merge: true });
    }).catch(function () {});

    subscribeMyDoc();

    FB.unsub.push(FB.db.collection('bible2027/' + S.room + '/members').onSnapshot(function (snap) {
      var m = {};
      snap.forEach(function (doc) {
        if (doc.id === myDocId()) return;
        var d = doc.data() || {}; d.id = doc.id;
        delete d.lastSeen; delete d.updatedAt;   // 화면에 쓰지 않는 값 — 하트비트만으로는 다시 그리지 않는다
        m[doc.id] = d;
      });
      membersLoaded = true;
      var sig = JSON.stringify(m);
      if (sig === membersSig) return;
      membersSig = sig;
      S.members = m;
      /* 2026-12-28 — 아침에 받은 응원이 늘면 내 점수도 바뀌므로 내 문서에 다시 올린다 */
      var rsig = JSON.stringify(Object.keys(cheerRecvDays()).sort());
      if (S.me.name && rsig !== cheerRecvSig) { cheerRecvSig = rsig; pushMine(); }
      /* 같은 사람의 기존 기록이 뒤늦게 도착했으면 이어 붙인다(입장 직후 이미 이름이 있을 때) */
      if (S.me.name && FB.uid && !joinSynced) scheduleJoinSync();
      scheduleRender();
    }, function () { membersLoaded = true; }));

    // 관리자가 올린 명부·설정·대신 체크한 기록 (방 문서)
    FB.unsub.push(FB.db.doc('bible2027/' + S.room).onSnapshot(function (snap) {
      var d = snap.data() || {};
      S.roster = Array.isArray(d.roster) ? d.roster : [];
      S.admin = (d.admin && typeof d.admin === 'object') ? d.admin : {};
      S.adminChecks = Array.isArray(d.adminChecks) ? d.adminChecks : [];
      /* 공지 — 관리자 화면(admin.html?room=btl)에서만 쓰고, 앱은 읽기만 한다 */
      S.notices = Array.isArray(d.notices) ? d.notices : [];
      S.topText = typeof d.topText === 'string' ? d.topText : '';
      /* 2026-12-26 — 교회 관리자가 정한 맨 위 이름·부제(비면 기본값) */
      var bn = typeof d.brandName === 'string' ? d.brandName : '', bs = typeof d.brandSub === 'string' ? d.brandSub : '';
      if (bn !== S.brandName || bs !== S.brandSub) { S.brandName = bn; S.brandSub = bs; try { document.title = docTitle(); } catch (e) {} }
      if (Array.isArray(d.quizBank)) { S.quizBank = d.quizBank; BQ.setCustom(d.quizBank); }
      S.roomDocLoaded = true;
      /* 방 문서의 plan 이 지금 배치와 다르면 그 배치로 바꿉니다(예: 방 문서 plan:'btl'). */
      if (d.plan && PLANS[d.plan] && PLANS[d.plan].key !== PLAN.key) switchPlan(d.plan);
      if (S._rosterRes) { var rr = S._rosterRes; S._rosterRes = null; rr(); }
      var changed = false;
      S.adminChecks.forEach(function (c) {
        if (!c || !c.day) return;
        var mine = (c.uid && (c.uid === FB.uid || c.uid === S.me.id)) || (c.rid && S.me.rosterId && c.rid === S.me.rosterId);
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
        S.myMeds = out;
        scheduleRender();
      }, function () {}));

    /* 챌린지 공개 방 — 이야기(채팅) 실시간 구독 */
    if (isChallenge()) {
      FB.unsub.push(FB.db.collection('bible2027/' + S.room + '/chat').orderBy('createdAt').limitToLast(200)
        .onSnapshot(function (snap) {
          var out = [];
          snap.forEach(function (doc) { var d = doc.data() || {}; d.id = doc.id; out.push(d); });
          out.sort(function (a, b) { return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1; });
          S.chat = out; S.chatLoaded = true;
          scheduleRender();
        }, function () { S.chatLoaded = true; scheduleRender(); }));

      /* 챌린지 공개 방 — 이야기 글 댓글 실시간 구독 (방 컬렉션 talkcomments, chatId 로 글에 연결) */
      FB.unsub.push(FB.db.collection('bible2027/' + S.room + '/talkcomments').orderBy('createdAt').limitToLast(1000)
        .onSnapshot(function (snap) {
          var out = [];
          snap.forEach(function (doc) { var d = doc.data() || {}; d.id = doc.id; out.push(d); });
          out.sort(function (a, b) { return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1; });
          S.talkComments = out; S.talkCommentsLoaded = true;
          scheduleRender();
          if (S.sheet === 'talk-comments') refreshCommentSheet();
        }, function () { S.talkCommentsLoaded = true; scheduleRender(); }));
    }

    /* lastSeen 하트비트 — 60초마다 깨어나 보이는 동안 5분에 한 번만 쓴다 */
    startHeartbeat();
  }

  function mergeRemote(d) {
    var changed = false;
    if (d.name && !S.me.name) { S.me.name = d.name; changed = true; }
    if (d.name) { if (S.me.name !== d.name) changed = true; S.me.name = d.name; }
    if (typeof d.dept === 'string' && d.dept) { if (S.me.dept !== d.dept) changed = true; S.me.dept = d.dept; }
    if (typeof d.role === 'string' && d.role) { if (S.me.role !== d.role) changed = true; S.me.role = d.role; }
    if (typeof d.sex === 'string' && d.sex) { if (S.me.sex !== d.sex) changed = true; S.me.sex = d.sex; }
    if (typeof d.ageBand === 'string' && d.ageBand) { if (S.me.ageBand !== d.ageBand) changed = true; S.me.ageBand = d.ageBand; }
    if (d.rosterId) { if (S.me.rosterId !== d.rosterId) changed = true; S.me.rosterId = d.rosterId; }
    var tk = d.talk || {};
    Object.keys(tk).forEach(function (k) { if (tk[k] && !S.talkDays[k]) { S.talkDays[k] = tk[k]; changed = true; } });
    var ck = d.cheer || {};
    Object.keys(ck).forEach(function (k) { if (ck[k] && !S.cheerDays[k]) { S.cheerDays[k] = ck[k]; changed = true; } });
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
    return changed;
  }

  var membersSig = '';

  var pushT = null;
  function pushMine() {
    if (!FB.ready || !FB.uid) return;
    startHeartbeat();
    clearTimeout(pushT);
    pushT = setTimeout(function () {
      var sc = myScores();
      HB.at = Date.now();   // 방금 lastSeen 을 썼으니 하트비트도 5분 뒤로 미룬다
      var r1 = function (v) { return Math.round((+v || 0) * 100) / 100; };
      var payload = {
        name: S.me.name || '', dept: S.me.dept || '', rosterId: S.me.rosterId || '', joinedAt: S.me.joinedAt || new Date().toISOString(),
        done: S.done, later: S.later, amens: S.amens, comments: S.comments, cheers: S.cheers,
        scores: { read: r1(sc.read), med: r1(sc.med), talk: r1(sc.talk), cheer: r1(sc.cheer), quiz: r1(sc.quiz), total: r1(sc.total) },
        rounds: sc.rounds, dayRounds: S.rounds, roundsInfo: { days2: sc.days2, days3: sc.days3, maxRound: sc.rounds },
        quiz: S.dayQuiz, quizDays: sc.quizDays,
        lastSeen: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      if (isOpenEntry()) {
        delete payload.dept;
        payload.role = S.me.role || '성도';
        payload.sex = S.me.sex || '';
        payload.ageBand = S.me.ageBand || '';
      }
      /* 2026-12-26 — 아바타·이야기(나눔)·응원은 교회 방에서도 함께 저장한다 */
      if (S.me.avatar) payload.avatar = +S.me.avatar || 1; else payload.avatar = 0;
      payload.talk = S.talkDays;
      payload.cheer = S.cheerDays;
      FB.db.doc('bible2027/' + S.room + '/members/' + myDocId()).set(payload, { merge: true })
        .catch(function () { setConn('offline', '저장 대기'); });
    }, 350);
  }

  /* 묵상 문서에 함께 남기는 내 표시 — 공개 방은 직분·성별·나이대, 교회 방은 직분 */
  function myAuthor() {
    var o = { name: S.me.name };
    if (isOpenEntry()) { o.role = S.me.role || '성도'; o.sex = S.me.sex || ''; o.ageBand = S.me.ageBand || ''; }
    else o.dept = S.me.dept;
    return o;
  }
  var medPushT = null;
  function flushMeds() {
    if (!FB.ready || !FB.uid) return;
    clearTimeout(medPushT);
    medPushT = setTimeout(function () {
      S.meds.forEach(function (m) {
        if (m.synced) return;
        FB.db.doc('bible2027/' + S.room + '/meditations/' + m.id).set(Object.assign({
          owner: FB.uid, day: m.day, text: m.text, public: !!m.public, tags: m.tags || [], at: m.at
        }, myAuthor()), { merge: true }).then(function () {
          m.synced = true; saveLocal();
        }).catch(function () {});
      });
    }, 250);
  }

  /* ---------------------------------------------------------------- 앱 동작 */
  function setDone(day, on) {
    var was = !!S.done[day];
    if (on) { S.done[day] = new Date().toISOString(); delete S.later[day]; if (!S.rounds[day]) S.rounds[day] = 1; }
    else { delete S.done[day]; delete S.rounds[day]; }
    saveLocal(); pushMine(); render();
    if (!on) btlLeavesCancel();                       /* 완료를 풀면 날아가던 잎도 멈춘다 */
    else if (!was) btlLeafAfterDone(day);             /* 새로 완료로 바뀔 때만 날아와 붙는다 */
    if (on) toast(day + '일차 · 읽었어요 표시했습니다', true);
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
    /* 2026-12-25 목사님 지시 — 챌린지(공개) 방 묵상은 고르지 않고 늘 공개로 저장 (교회 방은 공개/나만 보기 그대로) */
    if (isPublicRoom()) isPublic = true;
    var existing = myMedForDay(day);
    var id = existing ? existing.id : (FB.uid ? FB.uid.slice(0, 8) + '-' + day : uid());
    var rec = { id: id, day: day, text: text, public: !!isPublic, tags: tags || [], at: new Date().toISOString() };
    S.meds = S.meds.filter(function (m) { return m.id !== id; }).concat([rec]);
    saveLocal();
    if (FB.ready) {
      FB.db.doc('bible2027/' + S.room + '/meditations/' + id).set(Object.assign({
        owner: FB.uid, day: day, text: text, public: !!isPublic, tags: tags || [], at: rec.at
      }, myAuthor()), { merge: true }).then(function () { rec.synced = true; saveLocal(); }).catch(function () {});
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
  /* 2026-12-25 목사님 지시 — 응원에 이모지를 붙이고, 하루 첫 응원도 나눔 점수(50점 배분)에 들어간다 */
  var CHEER_EMOJI = ['🙏', '❤️', '🔥', '👏', '🌱'];
  /* 2027-01-01 목사님 지시 — 응원 보내기는 하루 한 번·한 사람에게만. 그날 이미 보냈으면 그 응원 기록을 돌려준다(없으면 null) */
  function cheerSentToday() {
    var day = curDay(), stamp = S.cheerDays && S.cheerDays[day];
    var key = stamp ? String(stamp).slice(0, 10) : todayISO();
    var list = S.cheers || [], i, c;
    if (stamp) for (i = list.length - 1; i >= 0; i--) { c = list[i]; if (c && c.at === stamp) return c; }
    for (i = list.length - 1; i >= 0; i--) { c = list[i]; if (c && c.at && String(c.at).slice(0, 10) === key) return c; }
    return null;
  }
  function cheerTodayName(c) {
    if (!c) return '';
    var id = c.to || '';
    if (S.me.id && id === S.me.id) return S.me.name || '나';
    var m = memberList().filter(function (x) { return x.id === id; })[0];
    return (m && m.name) || '함께하는 분';
  }
  function sendCheer(toId, emoji) {
    var sent = cheerSentToday();
    if (sent) { toast('오늘은 ' + cheerTodayName(sent) + '님에게 응원을 보냈어요'); return; }   /* 하루 한 사람에게만 */
    var now = new Date().toISOString();
    var day = curDay();
    S.cheers.push({ id: uid(), to: toId, emoji: emoji || '', at: now });
    /* 2026-12-25 목사님 지시 — 응원은 따로 50점. 그날 첫 응원 한 번만 점수가 들어간다 */
    var firstCheer = isReadDay(day) && !S.cheerDays[day];
    if (firstCheer) S.cheerDays[day] = now;
    saveLocal(); pushMine();
    if (firstCheer) toast((emoji ? emoji + ' ' : '') + '응원을 보냈습니다 · 오늘 첫 응원 +' + scoreText(BQ.P.PER_DAY_CHEER) + '점', true);
    else toast((emoji ? emoji + ' ' : '') + '응원을 보냈습니다', true);
  }
  /* 받은 응원 — 이모지별 개수 */
  function cheersGot(id) {
    var out = {}, total = 0;
    memberList().forEach(function (m) { (m.cheers || []).forEach(function (c) {
      if (c && c.to === id && c.emoji) { out[c.emoji] = (out[c.emoji] || 0) + 1; total++; }
    }); });
    return { byEmoji: out, total: total };
  }

  /* ---------------------------------------------------------------- 성경 퀴즈 */
  function quizPlan(day) { return planOf(day); }
  function quizListFor(day) { return BQ.pick(quizPlan(day), day, 10); }
  function quizInCount(list) { return list.filter(function (x) { return x.t === 'in'; }).length; }
  function quizStart(day) {
    if (isBeforeStart()) { prelockShow(); return; }   /* 2026-12-28 — 오픈 전에는 문제를 풀 수 없다 */
    /* 2027-01-01 목사님 지시 — 오늘의 본문(모든 절·첫 독)을 다 체크해 「읽었어요」까지 마쳐야 오늘의 퀴즈를 풀 수 있다 */
    if (!quizUnlocked(day)) { quizLockNotice(day); return; }
    var list = quizListFor(day);
    if (!list.length) { toast('문제를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요'); return; }
    S.quizRun = { day: day, mode: 'daily', list: list, idx: 0, ans: [], done: false };
    openSheet('<div id="qzRoot"></div>', { name: 'quiz' });
    quizSheetRender();
  }
  function quizUnlocked(day) { return !isReadDay(day) || !!S.done[day]; }
  /* 퀴즈 잠금 안내표 — 장 차례 잠금 안내표와 같은 모양 */
  function quizLockNotice(day) {
    var hs = tbvStats(day);
    var sub = hs.total > 0 ? ('오늘 본문 ' + hs.read + '/' + hs.total + '절') : '';
    openSheet(
      '<div class="sh-top"><div><h2>오늘의 퀴즈는 아직 잠겨 있어요</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="tb-lock-msg">오늘의 본문을 다 읽어야 문제를 푸실 수 있습니다.</div></div>' +
      '<div class="sh-foot"><button class="btn btn-gold" data-act="sheet-close">확인</button></div>',
      { name: 'quiz-lock' });
  }
  /* 문제은행 연습·시험 — 점수와 상관없이 들어 있는 문항을 그대로, 들어올 때마다 무작위 순서로 푼다. */
  function isFreeRun(r) { return !!(r && r.mode && r.mode !== 'daily'); }
  function freeQuizReady(then) {
    if (BQ.count && BQ.count()) { then(); return; }
    BQ.load().then(function () {
      if (BQ.setCustom) BQ.setCustom(S.quizBank || []);
      then();
    });
  }
  function freeQuizStart(mode, n) {
    if (isBeforeStart()) { prelockShow(); return; }   /* 2026-12-28 — 오픈 전에는 문제를 풀 수 없다 */
    var cnt = (n == null) ? 10 : +n;
    if (!(cnt >= 0)) cnt = 10;
    freeQuizReady(function () {
      var list = BQ.randomPick(cnt);
      if (!list.length) { toast('문제를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요'); return; }
      S.quizRun = { day: curDay(), mode: mode === 'exam' ? 'exam' : 'practice', list: list, idx: 0, ans: [], done: false };
      openSheet('<div id="qzRoot"></div>', { name: 'quiz' });
      quizSheetRender();
    });
  }
  function quizModeSheet() {
    var total = BQ.count ? (BQ.count() || 318) : 318;
    var opts = [
      { m: 'practice', n: 10, t: '연습 10문제', s: '보기를 고르면 바로 정답·해설' },
      { m: 'practice', n: 30, t: '연습 30문제', s: '한 번에 더 많이 익히기' },
      { m: 'exam', n: 20, t: '시험 20문제', s: '다 풀고 나서 채점' },
      { m: 'exam', n: 50, t: '시험 50문제', s: '길게 보고 다 풀고 채점' },
      { m: 'practice', n: 0, t: '연습 전체 ' + total + '문항', s: '문제은행을 처음부터 끝까지' }
    ];
    openSheet('<div class="sh-top"><div><h2>성경 문제</h2><p>문제은행 ' + total + '문항 · 들어올 때마다 무작위 순서</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="qz-modes">' + opts.map(function (o) {
        return '<button class="btn btn-line qz-mode" data-act="qfree" data-mode="' + o.m + '" data-n="' + o.n + '">' +
          '<b>' + o.t + '</b><span>' + o.s + '</span></button>';
      }).join('') + '</div></div>', { name: 'qmode' });
  }
  function quizPick(i) {
    var r = S.quizRun; if (!r || r.done) return;
    if (isFreeRun(r) && r.mode === 'exam') { r.ans[r.idx] = i; quizSheetRender(); return; }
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
    if (isFreeRun(r)) {
      r.done = true;
      r.result = { c: c, t: t, free: true };
      quizSheetRender();
      toast((r.mode === 'exam' ? '시험 ' : '연습 ') + t + '문제 중 ' + c + '문제 정답', true);
      return;
    }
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
    var free = isFreeRun(r), t = r.list.length;
    var head;
    if (free) {
      head = '<div class="sh-top"><div><h2>' + (r.mode === 'exam' ? '성경 문제 · 시험' : '성경 문제 · 연습') + '</h2>' +
        '<p>' + ((BQ.count && t >= BQ.count()) ? '전체 ' + t  + '문항' : '무작위 ' + t + '문제') + ' · ' + (r.mode === 'exam' ? '다 풀고 채점' : '정답 바로 보기') + '</p></div>' +
        '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>';
    } else {
      var p = planOf(r.day);
      head = '<div class="sh-top"><div><h2>오늘의 성경 퀴즈</h2><p>' + dayWord(r.day) + ' · ' + esc(p.label) + '</p></div>' +
        '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>';
    }
    if (r.done && free) {
      var rf = r.result || { c: 0, t: t };
      var doneN = r.ans.filter(function (x) { return x != null; }).length;
      return head + '<div class="sh-body"><div class="qz-result">' +
        '<div class="qz-rtop"><span class="qz-rlabel">정답</span><b>' + rf.c + '</b><small>/ ' + t + '</small></div>' +
        '<div class="qz-rpts">' + (t ? Math.round(rf.c / t * 100) : 0) + '<small>%</small></div>' +
        '<div class="qz-rnote">' + (r.mode === 'exam' ? '시험 채점 결과입니다. ' : '') +
        (doneN < t ? (t - doneN) + '문제는 풀지 않았습니다. ' : '') + '틀린 문제는 해설과 본문을 보고 다시 익히세요.</div></div>' +
        '<div class="qz-list">' + r.list.map(function (q, i) {
          var ok = r.ans[i] === q.a, no = r.ans[i] == null;
          return '<div class="qz-row ' + (ok ? 'ok' : 'no') + '"><span class="n">' + (i + 1) + '</span><div>' +
            '<b>' + esc(q.q) + '</b><span>' + (no ? '풀지 않음 · 정답 ' : ok ? '정답 · ' : '오답 · 정답 ') + QZ_NUM[q.a] + ' ' + esc(q.o[q.a] || '') + (q.r ? ' · ' + esc(q.r) : '') + '</span>' +
            (q.e ? '<span>' + esc(q.e) + '</span>' : '') + '</div></div>';
        }).join('') + '</div></div>' +
        '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">닫기</button>' +
        '<button class="btn btn-line" data-act="qmode">문제 고르기</button>' +
        '<button class="btn btn-gold" data-act="qfree" data-mode="' + r.mode + '" data-n="' + (t >= (BQ.count ? BQ.count() : 0) ? 0 : t) + '">다시 풀기</button></div>';
    }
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
    var exam = free && r.mode === 'exam';
    var correct = answered && pick === q.a;
    var inN = quizInCount(r.list);
    var opts = q.o.map(function (o, i) {
      var cls = '';
      if (exam) {
        if (i === pick) cls = ' sel';
      } else if (answered) {
        if (i === q.a) cls = ' right';
        else if (i === pick) cls = ' wrong';
        else cls = ' dim';
      }
      return '<button class="qz-opt' + cls + '" data-act="quiz-ans" data-i="' + i + '"' + (answered && !exam ? ' disabled' : '') + '>' +
        '<b>' + QZ_NUM[i] + '</b><span>' + esc(o) + '</span></button>';
    }).join('');
    var fb = '';
    if (answered && !exam) {
      fb = '<div class="qz-fb ' + (correct ? 'ok' : 'no') + '"><b>' + (correct ? '정답입니다' : '아닙니다 · 정답은 ' + QZ_NUM[q.a] + ' ' + esc(q.o[q.a] || '')) + '</b>' +
        (q.e ? '<span>' + esc(q.e) + '</span>' : '') + (q.r ? '<em>' + esc(q.r) + '</em>' : '') + '</div>';
    }
    var meta, now, refHTML;
    if (free) {
      var ansN = r.ans.filter(function (x) { return x != null; }).length, okN = 0;
      r.list.forEach(function (x, i) { if (r.ans[i] === x.a) okN++; });
      meta = exam ? '답한 ' + ansN + ' / ' + t : '정답 ' + okN + ' / ' + ansN;
      now = '';
      refHTML = '<span class="qtag in">' + esc(q.r || q.b) + '</span>';
    } else {
      meta = (inN ? '본문 ' + inN + ' · ' : '') + '복습 ' + (t - inN);
      now = scoreText(QZ_earned(r.day)) + '점';
      refHTML = quizTagOf(q) + '<span>' + esc(q.b) + '</span>';
    }
    return head + '<div class="sh-body qz">' +
      '<div class="qz-hd"><span class="qz-step">문제 <b>' + (r.idx + 1) + '</b> / ' + t + '</span>' +
      '<span class="qz-meta">' + meta + '</span>' +
      '<span class="qz-now">' + now + '</span></div>' +
      '<div class="qz-prog"><i style="width:' + Math.round((r.idx + (answered && !exam ? 1 : 0)) / t * 100) + '%"></i></div>' +
      '<div class="qz-q"><div class="qz-ref">' + refHTML + (free ? '' : '<span>' + esc(q.b) + '</span>') + '</div><p>' + esc(q.q) + '</p></div>' +
      '<div class="qz-opts">' + opts + '</div>' + fb + '</div>' +
      '<div class="sh-foot">' + (r.idx > 0 ? '<button class="btn btn-line" data-act="quiz-prev">이전</button>' : '<button class="btn btn-line" data-act="sheet-close">그만두기</button>') +
      '<button class="btn btn-gold" data-act="quiz-next"' + (answered ? '' : ' disabled') + '>' +
      (r.idx >= t - 1 ? (exam ? '채점하기' : '결과 보기') : '다음 문제') + '</button></div>';
  }
  /* 문제은행 전체(318문항) 연습·시험 — 점수와 상관없이 무작위로 낸다 */
  function freeQuizCardHTML() {
    var n = (BQ.count && BQ.count()) || 0;
    if (!n) n = 318;
    return '<section class="card quiz"><div class="card-hd"><h3>성경 문제 풀기</h3>' +
      '<div class="right"><span class="chip gold">' + n + '문항</span></div></div>' +
      '<div class="qz-bar"><div class="qz-ico">' + ico('book', 17) + '</div>' +
      '<div class="qz-tx"><b>문제은행에서 무작위로</b><span>들어올 때마다 새 순서 · 정답·해설·본문 표시</span></div></div>' +
      '<div style="display:flex;gap:7px;margin-top:9px">' +
      '<button class="btn btn-gold" style="flex:1;height:34px" data-act="qfree" data-mode="practice" data-n="10">연습 10문제</button>' +
      '<button class="btn btn-line" style="flex:1;height:34px" data-act="qfree" data-mode="exam" data-n="20">시험 20문제</button></div>' +
      '<button class="btn btn-ghost" style="width:100%;height:30px;margin-top:7px" data-act="qmode">문제 수 고르기 · 전체 ' + n + '문항</button></section>';
  }
  function quizSheetRender() {
    var el = $('#qzRoot'); if (!el) { if (S.quizRun) openSheet('<div id="qzRoot"></div>', { name: 'quiz' }); el = $('#qzRoot'); }
    if (el) el.innerHTML = quizBodyHTML();
  }
  function quizCardHTML(n) {
    /* 토 복습·주일 묵상 같은 선택일은 그날 본문 퀴즈가 없습니다(문제은행 무작위 연습은 위 카드에서). */
    if (!isReadDay(n)) return '';
    var list = quizListFor(n);
    var inN = quizInCount(list), bk = list.length - inN;
    var q = S.dayQuiz[n];
    var pts = QZ_earned(n);
    var max = BQ.P.PER_DAY_QUIZ * roundsOf(n);
    var pct = q && q.t ? Math.round(q.c / q.t * 100) : 0;
    var ring = q ? '<div class="qzn"><b>' + q.c + '</b><small>/' + q.t + '</small></div>' : '<div class="qzn"><b>' + list.length + '</b><small>문제</small></div>';
    /* 2027-01-01 목사님 지시 — 제목은 「오늘의 퀴즈 문제 풀기」. 카드 아무 곳이나 눌러도 연다(잠겨 있으면 안내표) */
    return '<section class="card quiz" data-quiz-day="' + n + '"><div class="card-hd"><h3>오늘의 퀴즈 문제 풀기</h3>' +
      '<div class="right">' + (inN ? '<span class="chip gold">본문 ' + inN + '</span>' : '') +
      (bk ? '<span class="chip navy">복습 ' + bk + '</span>' : '') + '</div></div>' +
      '<div class="qz-bar"><div class="qz-ico">' + ico('book', 17) + '</div>' +
      '<div class="qz-tx"><b>' + (q ? '정답률 ' + pct + '% · +' + scoreText(pts) + '점' : '그날 본문에서 ' + list.length + '문제') + '</b>' +
      '<span>' + esc(planOf(n).label) + ' · 하루 만점 ' + scoreText(max) + '점' + (roundsOf(n) > 1 ? ' (' + roundsOf(n) + '독)' : '') + '</span></div>' + ring + '</div>' +
      '<div class="qz-progl"><i style="width:' + (q ? pct : 0) + '%"></i></div>' +
      '<button class="btn ' + (q ? 'btn-line' : 'btn-gold') + '" style="width:100%;height:34px;margin-top:9px" data-act="quiz-open" data-day="' + n + '">' +
      (q ? '다시 풀기' : '퀴즈 풀기') + '</button></section>';
  }
  /* 2027-01-01 목사님 지시 — 오늘의 묵상 카드를 한 줄로 접어 둔다.
     · 평소: 「오늘의 묵상」 + (쓰셨으면 첫 한 줄 미리보기·공개 표시) + 「쓰기」/화살표 한 줄(38px)
     · 줄을 누르면(med-open) 펼쳐져 기존 textarea·공개/나만 보기·묵상 저장이 나오고, 저장하면 다시 한 줄로 접힌다
     · 해시태그 줄은 뺐다(저장된 태그 값은 지우지 않는다) */
  function medCardHTML(n, myMed, draft) {
    var open = !!(draft && draft.open);
    var chev = '<span class="med-fold-ct" aria-hidden="true">' + ico('right', 13) + '</span>';
    if (!open) {
      var txt = myMed ? String(myMed.text || '') : String((draft && draft.text) || '');
      var one = txt.replace(/\s+/g, ' ').trim();
      if (myMed) {
        var pub = !!(myMed.public || isPublicRoom());
        return '<section class="card med-fold is-done"><button type="button" class="med-fold-row" data-act="med-open" data-day="' + n + '" aria-label="오늘의 묵상 고쳐 쓰기">' +
          '<span class="med-fold-t">오늘의 묵상</span>' +
          '<span class="med-fold-pv">' + esc(one) + '</span>' +
          (isPublicRoom() ? '' : '<span class="med-fold-pub' + (pub ? '' : ' priv') + '">' + (pub ? '공개' : ico('lock', 10) + '나만 보기') + '</span>') +
          chev + '</button></section>';
      }
      return '<section class="card med-fold"><button type="button" class="med-fold-row" data-act="med-open" data-day="' + n + '" aria-label="오늘의 묵상 쓰기">' +
        '<span class="med-fold-t">오늘의 묵상</span>' +
        (one ? '<span class="med-fold-pv">' + esc(one) + '</span>' : '') +
        '<span class="med-fold-go">' + (one ? '이어 쓰기' : '쓰기') + '</span>' + chev + '</button></section>';
    }
    var v = draft.text || '';
    return '<section class="card write"><div class="card-hd"><h3>오늘의 묵상</h3><div class="right">' +
      (isPublicRoom() ? '' : '<div class="seg"><button class="' + (draft.pub !== false ? 'on gold' : '') + '" data-act="draft-pub" data-val="1">공개</button>' +
      '<button class="' + (draft.pub === false ? 'on' : '') + '" data-act="draft-pub" data-val="0">나만 보기</button></div>') + '</div></div>' +
      '<div class="w-body"><textarea data-focus="med" data-act="draft-input" placeholder="오늘 읽은 본문에서 붙든 한 구절을 적어 보세요." maxlength="300">' + esc(v) + '</textarea>' +
      '<div class="w-count">' + v.length + '자</div></div>' +
      '<div class="w-tools"><button type="button" class="med-fold-back" data-act="med-fold">접기</button>' +
      (isPublicRoom() ? '' : '<span class="w-meta" style="margin-left:0">' + (draft.pub !== false ? '공동체 피드에 올라갑니다' : '나만 보기로 저장됩니다') + '</span>') +
      '<button class="btn btn-gold btn-sm" style="margin-left:auto" data-act="save-med" data-day="' + n + '">묵상 저장</button></div></section>';
  }

  /* ---------------------------------------------------------------- 렌더 */
  /* 같은 내용이면 DOM 을 다시 그리지 않는다(스냅샷이 겹쳐 올 때 버튼·입력칸이 끊기지 않게). */
  var lastHTML = {};
  function setHTML(el, html) {
    if (!el) return;
    if (lastHTML[el.id] === html) return;
    el.innerHTML = html;
    lastHTML[el.id] = html;
  }

  var renderQueued = false;
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    setTimeout(function () {
      renderQueued = false;
      var ae = document.activeElement;
      /* 쓰는 중인 입력칸은 다시 그리지 않고 잠시 뒤로 미룬다.
         단, 이야기(채팅) 입력칸은 새 글이 실시간으로 보이도록 그대로 다시 그린다(쓰던 글은 S.talkDraft 로 복원). */
      var typingTalk = !!(ae && ae.getAttribute && ae.getAttribute('data-act') === 'talk-input');
      if (ae && /INPUT|TEXTAREA/.test(ae.tagName) && $('#view').contains(ae) && !typingTalk) {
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
    talk: '<path d="M4 5.2h11.2a1.8 1.8 0 0 1 1.8 1.8v5.2a1.8 1.8 0 0 1-1.8 1.8H9.6L6 17.2V14H4a1.8 1.8 0 0 1-1.8-1.8V7A1.8 1.8 0 0 1 4 5.2z"/><path d="M17.6 8.4h2.4a1.8 1.8 0 0 1 1.8 1.8v4.6a1.8 1.8 0 0 1-1.8 1.8h-1.4v2.6l-3.2-2.6h-3"/>',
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

  function prelockShow() {
    var el = $('#prelock'); if (!el) return;
    el.hidden = false;
    if (!el._wired) {
      el._wired = true;
      el.addEventListener('click', function () { el.hidden = true; });
    }
  }

  function normName(x) { return String(x || '').replace(/\s+/g, ''); }
  var _blkSync = false;
  /* 2026-12-25 목사님 지시 — 블랙리스트. 강퇴된 기기가 새 이름으로, 같은 이름이 새 기기로 들어오면 그것도 목록에 더해 다시 못 들어오게 한다 */
  function blockAddSync(b, byUid) {
    if (_blkSync || !FB.ready) return;
    var cur = (S.admin && Array.isArray(S.admin.blocked)) ? S.admin.blocked.slice() : [];
    var add = null;
    if (byUid && S.me.name && !cur.some(function (x) { return x && normName(x.name) === normName(S.me.name); }))
      add = { uid: FB.uid || S.me.id, name: S.me.name, at: new Date().toISOString(), auto: true };
    else if (!byUid && FB.uid && !cur.some(function (x) { return x && x.uid === FB.uid; }))
      add = { uid: FB.uid, name: S.me.name || (b && b.name) || '', at: new Date().toISOString(), auto: true };
    if (!add) return;
    _blkSync = true;
    var adm = Object.assign({}, S.admin || {}, { blocked: cur.concat([add]), updatedAt: new Date().toISOString() });
    FB.db.doc('bible2027/' + S.room).set({ admin: adm }, { mergeFields: ['admin'] })
      .then(function () { S.admin = adm; })
      .catch(function () { _blkSync = false; });
  }
  function isBlockedHere() {
    var bl = (S.admin && Array.isArray(S.admin.blocked)) ? S.admin.blocked : [];
    if (!bl.length) return null;
    for (var i = 0; i < bl.length; i++) {
      var b = bl[i]; if (!b) continue;
      var byUid = !!(b.uid && (b.uid === FB.uid || b.uid === S.me.id));
      var byName = !!(b.name && S.me.name && normName(b.name) === normName(S.me.name));
      if (byUid || byName) { blockAddSync(b, byUid); return b; }
    }
    return null;
  }
  /* 2026-12-25 목사님 지시 — 누가 언제 들어오고 나갔는지 조용히 남겨 둔다(내 문서 visits 배열, 최근 80회) */
  var VIS = { done: false, at: '' };
  var RESET_BUSY = false;   /* 내 기록 초기화(백업 저장 → 삭제)가 진행 중인지 */
  function logVisitIn() {
    if (VIS.done || !FB.ready || !FB.uid || !S.me.name) return;
    /* 2026-12-27 — 같은 사람 기록으로 이어 붙이기 전에 방문 기록을 쓰면 빈 새 문서가 생긴다 */
    if (!joinSynced) { scheduleJoinSync(); return; }
    VIS.done = true;
    var iso = new Date().toISOString(); VIS.at = iso;
    var ref = FB.db.doc('bible2027/' + S.room + '/members/' + myDocId());
    ref.get().then(function (snap) {
      var d = (snap && snap.data()) || {};
      var v = Array.isArray(d.visits) ? d.visits.slice() : [];
      v.push({ name: S.me.name, in: iso, out: '' });
      if (v.length > 80) v = v.slice(-80);
      return ref.set({ visits: v }, { merge: true });
    }).catch(function () {});
  }
  function logVisitOut() {
    if (!VIS.done || !FB.uid || !VIS.at) return;
    var iso = new Date().toISOString();
    var ref = FB.db.doc('bible2027/' + S.room + '/members/' + myDocId());
    ref.get().then(function (snap) {
      var d = (snap && snap.data()) || {};
      var v = Array.isArray(d.visits) ? d.visits.slice() : [];
      if (!v.length) return;
      var last = v[v.length - 1];
      if (last && last.in === VIS.at && !last.out) { last.out = iso; return ref.set({ visits: v }, { merge: true }); }
    }).catch(function () {});
  }
  /* 2026-12-25 목사님 지시 — 관리자가 강퇴한 참여자는 이 방에 들어올 수 없다 */
  function renderBlocked(b) {
    var el = $('#blocked'); if (!el) { el = document.createElement('div'); el.id = 'blocked'; document.body.appendChild(el); }
    el.innerHTML = '<div class="blk-card"><h2>참여가 제한되었습니다</h2>' +
      '<p>이 방의 운영자에 의해 참여가 제한된 이름입니다.<br>문의가 있으시면 방 운영자에게 연락해 주세요.</p></div>';
    el.hidden = false;
    document.body.classList.add('blk-open');
    var ob = $('#onboard'); if (ob) ob.hidden = true;
  }
  function render() {
    if (!S.ready) return;
    var blk = isBlockedHere();
    if (blk) { renderBlocked(blk); return; }
    var blEl = $('#blocked'); if (blEl) { blEl.hidden = true; document.body.classList.remove('blk-open'); }
    if (S.me.name) logVisitIn();
    var pl = $('#prelock'); if (pl) pl.hidden = true;
    /* 2026-12-24 목사님 지시 — 시작일 전에도 정식 화면을 그대로 보여 주고, 안에서 누르면 잠금 안내가 뜬다 */
    var onboard = $('#onboard');
    if (!S.me.name) { showOnboard(); obRenderBoard(); return; }
    if (onboard) onboard.hidden = true;

    renderAppbar(); renderTabbar(); renderRails();
    var v = $('#view');
    v.classList.toggle('is-today', S.tab === 'today');      /* 2027-01-01 — 오늘 화면만 좁은 폭 */
    var scroll = v.scrollTop;
    var focus = document.activeElement;
    var focusId = focus && focus.dataset && focus.dataset.focus ? focus.dataset.focus : null;
    var selStart = focus && focus.selectionStart, selEnd = focus && focus.selectionEnd;

    var html;
    if (S.tab === 'today') html = viewToday();
    else if (S.tab === 'plan') html = viewPlan();
    else if (S.tab === 'feed') html = viewFeed();
    else if (S.tab === 'talk' && isChallenge()) html = viewTalk();
    else if (S.tab === 'together') html = viewTogether();
    else html = viewMe();
    var sameView = (lastHTML.view === html);
    setHTML(v, html);
    btlAudioSync();          /* 다른 날·다른 탭으로 가면 듣던 소리를 멈춘다 */
    btlAudioPaint();         /* 듣기 단추의 지금 상태(재생 중·경과 시간)를 제자리에서 맞춘다 */
    tbReadPaint();           /* 장 단추 줄·읽기 창 아래 빛을 지금 상태에 맞춘다 */
    if (!sameView) {
      if (S.tab === 'talk' && isChallenge()) { var tlEl = $('#talkList'); if (tlEl) tlEl.scrollTop = tlEl.scrollHeight; }
      if (focusId) {
        var again = $('[data-focus="' + focusId + '"]');
        if (again) { again.focus(); try { again.setSelectionRange(selStart, selEnd); } catch (e) {} }
      }
    }
  }

  function renderAppbar() {
    var d = planOf(curDay());
    var titles = { plan: '통독표', feed: '묵상', talk: '이야기', together: '함께 걷는 중', me: '내 기록' };
    var subs = {
      plan: PLAN.note,
      feed: d.md + ' · ' + d.label,
      talk: '서로 존중하며 나눠 주세요',
      together: S.roomName + ' · ' + memberList().length + '명',
      me: S.me.name + ' · ' + d.md
    };
    var right = '<div data-live class="live" data-state="' + S.conn.state + '"><i></i><span data-live-text>' + esc(S.conn.text) + '</span></div>' +
      '<button class="icon-btn" data-act="settings" aria-label="설정">' + ico('gear') + '</button>';
    var html;
    if (S.tab === 'today') {
      html = '<div class="brand">' + badgeLogo('brand-badge') + '<div class="brand-txt"><div class="brand-name">' + esc(roomBrandName()) + '</div>' +
        '<div class="brand-sub">' + esc(roomBrandSub()) + '</div></div></div><div class="spacer"></div>' + right;
    } else {
      /* 2026-12-26 — 교회가 정한 이름·부제가 있으면 다른 탭 머리글 부제에도 같은 값을 쓴다(없으면 지금 부제 그대로) */
      var hasBrand = !!(String(S.brandName || '').trim() || String(S.brandSub || '').trim());
      var subTxt = hasBrand ? (roomBrandName() + ' · ' + roomBrandSub()) : subs[S.tab];
      html = '<div class="appbar-title has-badge">' + badgeLogo('brand-badge sm') + '<div class="at-txt">' + titles[S.tab] + '<small>' + esc(subTxt) + '</small></div></div>' +
        '<div class="spacer"></div>' + right;
    }
    setHTML($('#appbar'), html);
  }

  function tabList() {
    var t = [['today', '오늘'], ['plan', '통독표'], ['feed', '묵상']];
    if (isChallenge()) t.push(['talk', '이야기']);
    t.push(['together', '함께'], ['me', '내 기록']);
    return t;
  }
  function renderTabbar() {
    var list = tabList();
    var count = todayPublicMeds().length;
    var tbEl = $('#tabbar');
    setHTML(tbEl, list.map(function (t) {
      var badge = (t[0] === 'feed' && count) ? '<span class="tab-badge">' + count + '</span>' : '';
      return '<button class="tab' + (S.tab === t[0] ? ' on' : '') + '" data-act="tab" data-tab="' + t[0] + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ICON[t[0]] + '</svg>' +
        '<span>' + t[1] + '</span>' + badge + '</button>';
    }).join(''));
    tbEl.style.gridTemplateColumns = 'repeat(' + list.length + ',1fr)';
  }

  function renderRails() {
    var d = planOf(curDay());
    var readers = todayReaders();
    var l = '<div class="rl-brand">' + badgeLogo('brand-badge rail-badge') + '<div><b>' + esc(roomBrandName()) + '</b><span>' + esc(S.roomName) + '</span></div></div>' +
      '<div class="rl-nav">' + tabList().map(function (t) {
        var cnt = t[0] === 'feed' ? todayPublicMeds().length : (t[0] === 'together' ? memberList().length : (t[0] === 'talk' ? S.chat.length : 0));
        return '<a class="a' + (S.tab === t[0] ? ' on' : '') + '" data-act="tab" data-tab="' + t[0] + '">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ICON[t[0]] + '</svg>' + t[1] +
          (cnt ? '<span class="cnt">' + cnt + '</span>' : '') + '</a>';
      }).join('') + '</div>' +
      '<div class="rl-note">' + PLAN.startText + ' 시작<br>' + PLAN.note + '</div>' +
      '<div class="rl-user"><div class="me">' + esc(firstName(S.me.name)) + '</div><div><b>' + esc(S.me.name) + '</b><span>' +
      esc(whoMeta(S.me)) + ' · ' + dayNum(curDay()) + '일째</span></div></div>';
    setHTML($('#railL'), l);

    var r = '<div class="rcard"><h4>오늘 함께 읽는 사람</h4>' +
      (readers.length ? (isChallenge()
        ? '<div class="rtext" style="font-size:11.5px;color:#767F8E">오늘 <b style="color:#F3E5BE">' + readers.length + '명</b>이 함께 읽었습니다.</div>'
        : readers.slice(0, 6).map(function (m) {
        return '<div class="mini-row"><div class="av ' + avClass(m.id) + '" style="width:24px;height:24px;font-size:9.5px;margin:0">' +
          esc(firstName(m.name)) + '</div><b>' + esc(m.name) + '</b><span>' + fmtTime(m.done[curDay()]) + '</span></div>';
      }).join('')) : '<div class="rtext" style="font-size:11.5px;color:#767F8E">아직 오늘 읽은 사람이 없습니다. 내가 먼저 시작해 보세요.</div>') +
      '<div style="font-size:10.8px;color:#767F8E;font-weight:650;padding-top:8px">오늘 ' + readers.length + '명 · 공개 묵상 ' +
      todayPublicMeds().length + '편</div></div>' +
      '<div class="rcard"><h4>오늘의 묵상 안내</h4><div class="rtext">“오늘 읽은 본문에서 한 구절을 붙들고, 하나님께서 내게 하시는 말씀을 두세 문장으로 적어 보세요.”</div>' +
      '<div class="rref">' + esc(d.label) + ' · ' + esc(d.title) + '</div></div>' +
      '<div class="rcard"><h4>이어서 읽기</h4>' +
      [1, 2, 3].map(function (i) {
        var n = curDay() + i; if (n > TOTAL_DAYS) return '';
        var p = planOf(n);
        return '<div class="mini-row"><b>' + p.md + ' (' + p.wd + ')</b><span>' + esc(p.label) + '</span></div>';
      }).join('') + '</div>';
    setHTML($('#railR'), r);
  }

  /* ---------------------------------------------------------------- 오늘 */
  function viewToday() {
    var n = curDay(), d = planOf(n), done = !!S.done[n], later = !!S.later[n];
    var readDay = isReadDay(n);
    var ws = weekDays(n);
    var readers = todayReaders();
    var pubCount = todayPublicMeds().length;
    var verseId = 'v' + n;
    var amenN = amenCount(verseId);
    var draft = S.draft && S.draft.day === n ? S.draft : { day: n, text: '', open: false, pub: true, tags: [] };
    var myMed = myMedForDay(n);

    var html = '';

    // 상단 사진 띠 — 2026-12-26 목사님 지시: BTL 스킨을 교회 방에도 입히며 두루마리 성경 그림 위 금박 레터링 표제를 늘 보여 준다
    // 그 아래 빈 자리에 시작일까지 남은 날수(D-day) — 시작일이 지나면 영역째 숨긴다
    html += '<section class="cover btl-cover" aria-hidden="true"><div class="cv-title">' +
        '<img class="cv-ko" src="assets/bg/btl-title-ko.png" alt="" draggable="false">' +
        (S.me.name ? '<div class="cv-who">' + esc(S.me.name) + '</div>' : '') +
        '<img class="cv-btl" src="assets/bg/btl-lettering-btl.png" alt="" draggable="false">' +
        '<img class="cv-tl" src="assets/bg/btl-lettering-timeline.png" alt="" draggable="false">' +
        '</div>' + ddayHTML() + '</section>';

    /* 2026-12-25 목사님 지시 — 들어온 뒤 오늘 화면에도 유튜브 BTL 영상 링크. 2026-12-26 교회 방은 숨김(볼 수 없으니까)
       2027-01-01 목사님 지시 — 맨 위 단추는 BTL 영상만 모아 둔 전용 재생목록(BTL_YT.list)으로. 문구는 「▶ 유튜브에서 디테일 영상 보기」 */
    if (isPublicRoom()) html += '<a class="today-yt" href="' + esc(BTL_YT.list) + '" target="_blank" rel="noopener">▶ 유튜브에서 BTL 전체 영상 보기</a>';
    var _pre = isPreviewing() || isBeforeStart();
    /* 2026-12-25 목사님 지시 — 관리자 화면에서 적은 문구가 있으면 그 문구를 맨 위에 보여 준다
       2027-01-01 목사님 지시 — BTL 방(room=btl)에서는 이 안내 띠를 아예 그리지 않는다(미리보기여도·topText 가 있어도) */
    if ((_pre || S.topText) && !isPublicRoom()) {
      html += '<div class="previewbar">' + ico('bell', 14) + '<span>' +
        (S.topText ? esc(S.topText) : (isBeforeStart() ? PLAN.startText + ' 시작 · 지금은 <b>' + dayWord(n) + '</b> 미리보기입니다' : '미리보기 <b>' + dayWord(n) + '</b> · 기록은 그대로 저장됩니다')) +
        '</span>' + (_pre ? '<button data-act="preview-off">실제 오늘로</button>' : '') + '</div>';
    }

    /* 2027-01-01 목사님 지시 — 본문 카드와 날짜 카드를 하나로 합친다.
       읽는 날은 todayBibleHTML 이 머리(DAY·날짜·제목·진행률 링)부터 꼬리(읽었어요·나중에·연속·독수)까지 한 카드로 그리고,
       복습일·주일 묵상일(본문 없음)만 예전 날짜 카드(todayHeroHTML)를 그대로 둔다. */
    if (d && d.parts && d.parts.length) html += todayBibleHTML(n, d, done);
    else html += todayHeroHTML(n, d, done, later);

    /* 2027-01-01 목사님 지시 — 요일 줄(일~토 7칸)은 BTL 방에서는 그리지 않는다(지난 날 이동은 통독표 탭에서) */
    if (!isPublicRoom()) html += '<div class="weekstrip">' + ws.map(function (x) {
      var st = x.st, cls = st === 'done' ? 'done' : st === 'today' ? 'today' : st === 'miss' ? 'miss' : st === 'out' ? 'out' : '';
      var label = st === 'done' ? (roundsOf(x.n) > 1 && x.kind === 'read' ? roundsOf(x.n) + '독' : '완료') : st === 'today' ? '오늘' : st === 'miss' ? '밀림' : st === 'later' ? '보류' : st === 'out' ? '시작 전' : (x.ch ? x.ch + '장' : (x.kind === 'review' ? '복습' : x.kind === 'worship' ? '주일' : '0장'));
      var chk = st === 'done' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + ICON.check + '</svg>' : '';
      var tag = x.n ? 'button data-act="day-open" data-day="' + x.n + '"' : 'div';
      var close = x.n ? 'button' : 'div';
      return '<' + tag + ' class="wd ' + cls + '"><div class="wd-n">' + x.wd + '</div>' +
        '<div class="wd-d">' + x.md + chk + '</div><div class="wd-l">' + label + '</div></' + close + '>';
    }).join('') + '</div>';

    /* 2027-01-01 목사님 지시 — 리더보드(상위 10명) 보드는 빼고, 함께 읽는 사람 수 한 줄만. 내 순위는 「내 기록」에 */
    if (isChallenge()) html += '<div class="ch-people-line">' + ico('users', 14) + '<span>함께 읽는 사람 <b>' + memberList().length + '</b>명</span></div>';

    /* 2026-12-24 목사님 지시 — 맨 위 「성경 문제 풀기」(문제은행 연습·시험) 카드는 없앴다 */

    /* 2026-12-25 목사님 지시 — 오늘 화면의 「오늘의 말씀 한 줄」 카드는 없앤다 */

    /* 2027-01-01 목사님 지시 — 오늘의 퀴즈 문제 풀기 카드를 오늘의 묵상 위로 올린다 */
    html += quizCardHTML(n);

    /* 2027-01-01 목사님 지시 — 오늘의 묵상은 한 줄로 접어 둔다. 줄을 누르면 펼쳐지고 저장하면 다시 접힌다.
       해시태그 줄은 없앤다(저장된 값은 그대로 두고 화면에만 보이지 않는다) */
    html += medCardHTML(n, myMed, draft);

    html += '<div class="strip"><div class="stack">' + (readers.slice(0, 5).map(function (m, i) {
      return '<div class="av ' + avClass(m.id) + '"' + (i ? '' : '') + '>' + esc(firstName(m.name)) + '</div>';
    }).join('') || '<div class="av a1">?</div>') +
      (readers.length > 5 ? '<div class="av more">+' + (readers.length - 5) + '</div>' : '') + '</div>' +
      '<div class="st-txt"><b>오늘 ' + readers.length + '명이 함께 읽었어요</b><span>공개 묵상 ' + pubCount + '편 · 아멘 ' + totalAmens() + '회</span></div>' +
      '<span class="arrow" data-act="tab" data-tab="together">' + ico('right') + '</span></div>';

    if (readers.length) {
      html += '<section class="card" style="padding:10px 12px 6px"><div class="card-hd" style="margin-bottom:2px"><h3 style="font-size:13.5px">오늘 함께 읽은 성도</h3>' +
        '<div class="right"><span style="font-size:11px;color:#767F8E;font-weight:650">' + readers.length + '명</span></div></div><div class="rowlist">' +
        readers.slice(0, 6).map(function (m) {
          return '<div class="row"><div class="av ' + avClass(m.id) + '" style="width:28px;height:28px;font-size:10.5px;margin:0">' + esc(firstName(m.name)) + '</div>' +
            '<div class="rng"><b>' + esc(m.name) + (m.me ? '<span class="selfmark">(나)</span>' : '') + '</b><span>' + esc(whoMeta(m)) + '</span></div>' +
            '<div class="state ok">' + fmtTime(m.done[curDay()]) + '</div></div>';
        }).join('') + '</div></section>';
    }
    html += '<div class="foot-link"><span>' + PLAN.footText + '</span>' + (isPublicRoom() ? '' : '<a href="admin.html?room=' + encodeURIComponent(S.room) + '">관리자</a>') + '</div>';
    return html;
  }
  /* 2027-01-01 목사님 지시 — 오늘 화면 hero 의 meta 줄은 「5장 · 창조에서 족장으로」 꼴로(약 N분은 쑤지 않는다).
     복습·주일 묵상날은 예전처럼 metaText 그대로. */
  function heroMetaText(d) {
    if (d.kind === 'review' || d.kind === 'worship') return metaText(d);
    return (d.chapters || 0) + '장';
  }
  function metaText(d) {
    if (d.kind === 'review') return '복습 · 약 ' + d.minutes + '분';
    if (d.kind === 'worship') return '읽기 없음 · 예배와 묵상';
    return d.chapters + '장 · 약 ' + d.minutes + '분';
  }
  function checkLabel(d, done) {
    var a = d.kind === 'review' ? '복습했어요' : d.kind === 'worship' ? '주일 묵상' : '읽었어요';
    return done ? a + ' · 완료' : a;
  }
  function heroReading(d) {
    var label = String(d.label || '');
    var m1 = label.match(/^(.+?) (\d+)장–(\d+)장$/);
    if (m1) return esc(m1[1]) + ' <em>' + m1[2] + '–' + m1[3] + '</em>장';
    var m2 = label.match(/^(.+?) (\d+)장–(.+?) (\d+)장$/);
    if (m2) return esc(m2[1]) + ' <em>' + m2[2] + '</em>장–' + esc(m2[3]) + ' <em>' + m2[4] + '</em>장';
    return esc(label);
  }
  /* ---------------------------------------------------------------- 오늘 본문 (개역개정)
     2027-01-01 목사님 지시 — 「오늘」 화면 위쪽에서 오늘 읽을 본문을 그대로 펼쳐 보여 준다.
     · 권별 파일: assets/ktb/{권이름}.json = {"name":"창세기","chapters":{"1":{"titles":["천지 창조"],"verses":{"1":"…"}}}}
       (선택) "titleAt":[1] — 소제목이 놓이는 절 번호. 없으면 그 장 소제목을 장 표제 옆에 모아 보여 준다.
     · 한 번 받은 권은 메모리(KTB.data)에 두고, 오프라인에서는 서비스워커가 받아 둔 캐시에서 읽힌다.
       파일이 아직 없는 권·날짜는 본문 자리에 「본문 준비 중」 안내만 조용히 보인다. */
  var KTB = { data: {}, busy: {} };
  /* 2027-01-01 목사님 지시 — 오늘 본문은 장 단추(1장·2장…)로 한 장씩 본다. 고른 장은 날(일차)마다 기억하고,
     화면을 다시 그려도(재생 중 render() 등) 그대로 유지한다. 열쇠를 '책|장' 으로 두어 책이 늦게 받아져도 어긋나지 않는다. */
  var TB_SEL = {};
  function tbChapKey(b, c) { return b + '|' + c; }
  function tbTabReveal(tab) {
    var box = tab && tab.parentNode;
    if (!box || !box.classList || !box.classList.contains('tb-tabs')) return;
    if (box.scrollWidth <= box.clientWidth + 1) return;      /* 다 보이면 그대로 */
    var br = box.getBoundingClientRect(), tr = tab.getBoundingClientRect();
    if (tr.left < br.left) box.scrollLeft -= (br.left - tr.left + 12);
    else if (tr.right > br.right) box.scrollLeft += (tr.right - br.right + 12);
  }
  function tbTabsPaint() {
    var on = document.querySelector('.today-bible .tb-tabs .tb-tab.on');
    if (on) tbTabReveal(on);
  }
  /* 읽기 창(약 10줄) 끝에 닿았으면 아래 빛을 거둔다 — 더 읽을 글이 남았을 때만 깔린다 */
  function tbReadEdge(read) {
    var v = read && read.parentNode;
    if (!v || !v.classList || !v.classList.contains('tb-view')) return;
    var end = read.scrollTop + read.clientHeight >= read.scrollHeight - 3;
    v.classList.toggle('at-end', end);
  }
  function tbReadPaint() {
    var r = document.querySelector('.today-bible .tb-read');
    if (r) tbReadEdge(r);
    tbTabsPaint();
    tbTabsStuck();
  }
  /* 장 단추 줄이 화면 위에 붙었을 때(is-stuck) — 자그마한 금빛 덩쿨 테두리(btl-frame, 26px)에 가리지 않게
     그 아래(top:26px)에 붙이고, 붙은 동안에는 그 위 26px 도 종이빛으로 이어 준다 */
  function tbTabsStuck() {
    var w = document.querySelector('.today-bible .tb-tabsw'); if (!w) return;
    var sy = window.pageYOffset || document.documentElement.scrollTop || 0;
    w.classList.toggle('is-stuck', w.getBoundingClientRect().top <= 26.5 && sy > 0);
  }
  window.addEventListener('scroll', tbTabsStuck, { passive: true });
  function tbPagerPaint(sec, idx, total) {
    if (!sec || idx < 0) return;
    var prev = sec.querySelector('.tb-pg-prev'), next = sec.querySelector('.tb-pg-next'), num = sec.querySelector('.tb-pg-n');
    if (prev) prev.disabled = (idx <= 0);
    if (next) next.disabled = (idx >= total - 1);
    if (num) num.textContent = (idx + 1) + ' / ' + total;
  }
  /* 장 단추를 누르면 — 그 장 본문만 보이고 나머지 장은 hidden. 화면 전체를 다시 그리지 않아 페이지 스크롤·소리가 끊기지 않는다.
     읽기 창은 늘 그 자리(약 10줄 높이)라서 장을 바꾸면 그 창만 맨 위로 되돌린다. */
  function tbTabSelect(n, key) {
    var sec = document.getElementById('todayBible'); if (!sec) return;
    var tabs = sec.querySelectorAll('.tb-tab'), picked = null, i;
    for (i = 0; i < tabs.length; i++) if (tabs[i].getAttribute('data-key') === key) picked = tabs[i];
    if (!picked) return;
    var chs = sec.querySelectorAll('.tb-ch'), curIdx = -1, tgtIdx = -1;
    for (i = 0; i < chs.length; i++) {
      if (!chs[i].hidden) curIdx = i;
      if (chs[i].getAttribute('data-tbkey') === key) tgtIdx = i;
    }
    /* 2027-01-01 목사님 지시 — 장 차례 잠금: 앞 장들을 다 체크하지 않았으면 뒷장으로 넘어가지 않고 안내표를 보여 준다.
       뒤로 가기(이전 장·앞선 장 보기)는 막지 않는다 */
    if (curIdx >= 0 && tgtIdx > curIdx) {
      var vb = tbvStats(n), order = tbLockOrder(sec), lk = tbLockMap(order, vb.byKey, !!S.done[n]);
      if (lk[key]) {
        var blockKey = '', j;
        for (j = 0; j < order.length; j++) {
          var stt = vb.byKey[order[j]];
          if (!(stt && stt.full)) { blockKey = order[j]; break; }
        }
        tbLockNotice(n, key, blockKey || order[Math.max(0, tgtIdx - 1)]);
        return;
      }
    }
    TB_SEL[n] = key;
    var chs0 = sec.querySelectorAll('.tb-ch');
    for (i = 0; i < chs0.length; i++) {
      var on = chs0[i].getAttribute('data-tbkey') === key;
      chs0[i].hidden = !on;
    }
    for (i = 0; i < tabs.length; i++) {
      var t = (tabs[i] === picked);
      tabs[i].classList.toggle('on', t);
      tabs[i].setAttribute('aria-pressed', t ? 'true' : 'false');
    }
    tbPagerPaint(sec, tgtIdx, chs0.length);
    var read = sec.querySelector('.tb-read');
    if (read) { read.scrollTop = 0; tbReadEdge(read); }
    tbTabReveal(picked);
  }
  /* 장 차례 잠금 도우미 — 그날 본문 목록 순서에서 앞 장이 하나라도 덜 채워졌으면 그 뒤 장은 잠긴다.
     앞 장을 다 채운 기록이 이 기기에 남아 있으면(byKey[k].full) 그 장은 바로 열린다(1독·2독·3독 차례 모두 같은 규칙). 1장은 늘 열림. */
  function tbLockOrder(sec) {
    var chs = sec ? sec.querySelectorAll('.tb-ch') : [], out = [];
    for (var i = 0; i < chs.length; i++) out.push(chs[i].getAttribute('data-tbkey'));
    return out;
  }
  function tbLockMap(order, byKey, done) {
    var out = {}, ok = true;
    for (var i = 0; i < order.length; i++) {
      var k = order[i], st = byKey[k];
      out[k] = done ? false : !ok;      /* 그날 본문을 다 마친 날(읽었어요)은 잠기지 않는다 — 위아래로 자유롭게 본다 */
      if (ok && !(st && st.full)) ok = false;
    }
    return out;
  }
  /* 지금 단계에서 「다 채움」을 재는 절 수 칸 — tbvStats 의 pick 과 같다 */
  function tbvPickOf(hs) {
    if (hs.phase === 1) return 'c1';
    if (hs.phase === 4) return 'c3';
    if (hs.phase === 3) return hs.n3 > 0 ? 'c3' : 'c2';
    return hs.n2 > 0 ? 'c2' : 'c1';
  }
  function tbChapLabelOf(sec, key) {
    var kp = String(key || '').split('|'), tabs = sec ? sec.querySelectorAll('.tb-tab[data-key]') : [], books = {}, i;
    for (i = 0; i < tabs.length; i++) books[String(tabs[i].getAttribute('data-key')).split('|')[0]] = 1;
    var multi = Object.keys(books).length > 1;
    return (multi && kp[0] ? kp[0] + ' ' : '') + (kp[1] || '') + '장';
  }
  /* 막힌 장을 넘기려 할 때 안내표 — 목사님 문구 그대로, 작은 줄에 남은 절 수 */
  function tbLockNotice(n, targetKey, blockKey) {
    var sec = document.getElementById('todayBible');
    var vb = tbvStats(n), pick = tbvPickOf(vb), bs = vb.byKey[blockKey] || { total: 0, c1: 0, c2: 0, c3: 0 };
    var remain = Math.max(0, (bs.total || 0) - (bs[pick] || 0));
    var tLab = tbChapLabelOf(sec, targetKey), bLab = tbChapLabelOf(sec, blockKey);
    openSheet(
      '<div class="sh-top"><div><h2>' + esc(tLab) + '은 아직 잠겨 있어요</h2>' +
      (remain > 0 ? '<p>' + esc(bLab) + '의 남은 절 ' + remain + '개</p>' : '') + '</div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="tb-lock-msg">읽으신 절은 앞절에 체크하셔야 됩니다</div></div>' +
      '<div class="sh-foot"><button class="btn btn-gold" data-act="sheet-close">확인</button></div>',
      { name: 'tb-lock' });
  }
  /* 「이전 장」·「다음 장」 단추와 옆으로 밀기(스와이프) — 2027-01-01 목사님 지시 */
  function tbStep(n, dir) {
    var sec = document.getElementById('todayBible'); if (!sec || !dir) return;
    var chs = sec.querySelectorAll('.tb-ch'), cur = -1, i;
    for (i = 0; i < chs.length; i++) if (!chs[i].hidden) cur = i;
    if (cur < 0) return;
    var nx = cur + dir; if (nx < 0 || nx >= chs.length) return;
    tbTabSelect(n, chs[nx].getAttribute('data-tbkey'));
  }
  /* 옆으로 밀기 — 읽기 창 안에서 손가락을 왼쪽으로 밀면 다음 장, 오른쪽으로 밀면 이전 장. 세로 스크롤이 더 크면 그냥 스크롤 */
  var TB_TOUCH = null;
  document.addEventListener('touchstart', function (e) {
    TB_TOUCH = null;
    if (!e.touches || e.touches.length !== 1) return;
    var t = e.target && e.target.closest ? e.target.closest('.tb-read') : null;
    if (!t) return;
    TB_TOUCH = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!TB_TOUCH) return;
    var st = TB_TOUCH; TB_TOUCH = null;
    var tt = (e.changedTouches && e.changedTouches[0]) || null; if (!tt) return;
    var dx = tt.clientX - st.x, dy = tt.clientY - st.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    tbStep(curDay(), dx < 0 ? 1 : -1);
  }, { passive: true });
  document.addEventListener('touchcancel', function () { TB_TOUCH = null; }, { passive: true });
  /* 읽기 창 안의 스크롤(scroll 은 위로 올라오지 않으므로 capture 로 받는다) — 끝에 닿으면 아래 빛을 거둔다 */
  document.addEventListener('scroll', function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains('tb-read')) tbReadEdge(t);
  }, true);
  function ktbLoad(book) {
    if (KTB.data[book] !== undefined || KTB.busy[book]) return;
    KTB.busy[book] = true;
    fetch('assets/ktb/' + encodeURIComponent(book) + '.json').then(function (r) {
      if (!r.ok) throw 0;
      return r.json();
    }).then(function (j) {
      KTB.data[book] = (j && j.chapters) ? j : null;
    }).catch(function () {
      KTB.data[book] = null;      /* 아직 없는 책 — 이번 실행 동안은 다시 받지 않는다 */
    }).then(function () { scheduleRender(); });
  }
  /* ---------------------------------------------------------------- 절마다 동그라미 체크 (읽은 횟수 3단계 — 노랑 · 황금 · 짙은 황금)
     2027-01-01 목사님 지시 — 오늘 본문 창을 손가락으로 드래그하는 대신, 절마다 큰 동그라미 체크 자리를 두고
     손으로 눌러 그 절을 읽은 것으로 표시한다. 그날 본문(모든 장·모든 절)을 다 채워야 「읽었어요」가 열린다.
     · 완독 전: 한 번 누르면 노랑(1독, 「1」) — 다시 누르면 풀린다.
     · 완독(모든 절 체크 → 「읽었어요」)해야 1독. 그 뒤 그 절을 다시 누를 때마다 한 단계씩 짙어진다:
         1독 노랑(--tb-check-1) → 2독 황금(--tb-check-2) → 3독 짙은 황금(--tb-check-3) → 다시 노랑
       (3독이 끝 — 이 위로 더 올리지 않는다)
     · 절을 다시 다 채우면 「2독 읽었어요」·「3독 읽었어요」가 열려 그 독수(그날 점수 배수)로 이어진다.
     · 체크 상태는 이 기기에만 저장한다(localStorage). 점수·독수 계산(roundsOf·dayScoreOf)은 건드리지 않는다. */
  var TBV_LS = 'bible2027.tbverse';
  var TBV = { data: {} };
  function tbvLoad() {
    try { var j = JSON.parse(localStorage.getItem(TBV_LS) || '{}'); TBV.data = (j && typeof j === 'object' && !Array.isArray(j)) ? j : {}; } catch (e) { TBV.data = {}; }
  }
  function tbvSave() {
    try {
      var cut = curDay() - 30, k;
      for (k in TBV.data) if (+k < cut) delete TBV.data[k];      /* 30일 넘은 날의 절 체크는 버린다 */
      localStorage.setItem(TBV_LS, JSON.stringify(TBV.data));
    } catch (e) {}
  }
  /* day → { '책|장': { '절번호': 1|2|3 } } — 누른(읽은) 횟수 = 색 단계 */
  function tbvDay(n) { var k = String(n), d = TBV.data[k]; if (!d || typeof d !== 'object' || Array.isArray(d)) d = TBV.data[k] = {}; return d; }
  function tbvChap(n, key) { var d = tbvDay(n), m = d[key]; if (!m || typeof m !== 'object' || Array.isArray(m)) m = d[key] = {}; return m; }
  /* 저장해 둔 절 겹 수(0·1·2·3 — 누른 횟수) — 그날 상태(완독 여부·독수)에 맞춰 화면에 보일 단계로 바꾼다.
     · 아직 완독 전: 체크한 절은 1단계(노랑) 하나뿐
     · 완독 뒤: 누른 횟수만큼 — 1 노랑 · 2 황금 · 3 짙은 황금 (그 절을 다시 읽을 때마다 한 단계씩)
     · 3독 완료: 모든 절이 3단계(짙은 황금) */
  function tbvShown(stored, R, done) {
    var lv = stored >= 3 ? 3 : (stored >= 2 ? 2 : (stored >= 1 ? 1 : 0));
    if (!done) return lv >= 1 ? 1 : 0;
    if (R >= 3) return 3;
    return lv >= 1 ? lv : 1;      /* 완독한 날은 예전 기록(절 체크 없음)도 1단계 노랑으로 보인다 */
  }
  function tbvLvCls(lv) { return lv >= 3 ? ' on l3' : (lv === 2 ? ' on l2' : (lv === 1 ? ' on l1' : '')); }
  function tbvNums(ch) {
    var vs = (ch && ch.verses) || {}, out = [];
    for (var k in vs) if (vs[k] != null) out.push(+k);
    out.sort(function (a, b) { return a - b; });
    return out;
  }
  /* 그날 본문(모든 장)의 절 수와 채운 절 수.
     phase 1 = 아직 완독 전(1독 읽는 중) · phase 2 = 1독 완료 뒤 2독 읽는 중 · phase 3 = 2독 완료
     · read/total 은 지금 보여 줄 진행. 본문 책이 아직 안 받아졌으면 pending.
     · 1독을 막 마친 뒤(아직 2독을 한 절도 안 채우기 전)에는 「1독 완료」 꽉 찬 모습을 그대로 둔다
     · phase 1 완독 전 · 2 1독 완료(2독 읽는 중) · 3 2독 완료(3독 읽는 중) · 4 3독 완료
     · c1·c2·c3 = 노랑·황금·짙은 황금으로 채운 절 수 */
  function tbvStats(n) {
    var d = planOf(n), parts = (d && d.parts) || [], R = Math.max(1, roundsOf(n)), done = !!S.done[n];
    var phase = !done ? 1 : (R >= 3 ? 4 : (R >= 2 ? 3 : 2));
    var total = 0, n1 = 0, n2 = 0, n3 = 0, pending = false, byKey = {}, day = TBV.data[String(n)] || {};
    parts.forEach(function (pt) {
      var bk = KTB.data[pt.b];
      if (bk === undefined) { pending = true; return; }      /* 아직 받는 중 */
      if (!bk) return;                                       /* 본문 파일이 없는 책 — 셀 절이 없다 */
      for (var c = pt.c1; c <= pt.c2; c++) {
        var ch = bk.chapters && bk.chapters[String(c)]; if (!ch) continue;
        var key = tbChapKey(pt.b, c), nums = tbvNums(ch), map = day[key] || {}, c1 = 0, c2 = 0, c3 = 0;
        for (var i = 0; i < nums.length; i++) {
          var lv = tbvShown(+map[String(nums[i])] || 0, R, done);
          if (lv >= 1) c1++;
          if (lv >= 2) c2++;
          if (lv >= 3) c3++;
        }
        if (phase === 4) { c1 = nums.length; c2 = nums.length; c3 = nums.length; }
        total += nums.length; n1 += c1; n2 += c2; n3 += c3;
        byKey[key] = { total: nums.length, c1: c1, c2: c2, c3: c3, full: false };
      }
    });
    var read, lb, pick;
    if (phase === 1) { read = n1; lb = '읽은 절'; pick = 'c1'; }
    else if (phase === 4) { read = total; lb = '3독 완료'; pick = 'c3'; }
    else if (phase === 3) { if (n3 === 0) { read = total; lb = '2독 완료'; pick = 'c2'; } else { read = n3; lb = '3독 읽은 절'; pick = 'c3'; } }
    else if (n2 === 0) { read = total; lb = '1독 완료'; pick = 'c1'; }
    else { read = n2; lb = '2독 읽은 절'; pick = 'c2'; }
    for (var kk in byKey) byKey[kk].full = byKey[kk].total > 0 && byKey[kk][pick] >= byKey[kk].total;
    return {
      phase: phase, rounds: R, done: done, total: total, read: read, pending: pending, lb: lb,
      n1: n1, n2: n2, n3: n3,
      all: total > 0 && !pending && read >= total,
      ready2: phase === 2 && total > 0 && !pending && n2 >= total,
      ready3: phase === 3 && total > 0 && !pending && n3 >= total,
      byKey: byKey
    };
  }
  /* 「읽었어요」 단추의 상태 — 잠김(아직 덜 채움) / 읽었어요(다 채움) / 완료 / 2독 읽었어요 / 3독 읽었어요 */
  function tbvBtnSpec(n, st) {
    var d = planOf(n);
    if (st.phase === 1) {
      if (st.all || (!st.total && !st.pending)) return { cls: 'btn btn-gold', act: 'toggle-done', ic: 'check', label: '읽었어요', aria: '' };
      return { cls: 'btn is-locked', act: 'tb-done-lock', ic: 'lock', label: '읽었어요', aria: '아직 다 읽지 않았어요' };
    }
    if (st.phase === 2 && st.ready2) return { cls: 'btn btn-gold', act: 'tb-round2', ic: 'check', label: '2독 읽었어요', aria: '2독 읽었어요' };
    if (st.phase === 3 && st.ready3) return { cls: 'btn btn-gold', act: 'tb-round3', ic: 'check', label: '3독 읽었어요', aria: '3독 읽었어요' };
    return { cls: 'btn is-done', act: 'toggle-done', ic: 'check', label: checkLabel(d, true), aria: '' };
  }
  /* 절 체크를 누르면 — 화면 전체를 다시 그리지 않고(읽기 창 스크롤이 튀지 않게) 그 자리만 바꾼다
     · 완독 전: 누르면 노랑 체크, 다시 누르면 풀린다
     · 완독 뒤: 누를 때마다 한 단계씩 짙어진다 — 노랑 → 황금 → 짙은 황금 → 다시 노랑 */
  function tbvToggle(n, key, v, btn) {
    var R = Math.max(1, roundsOf(n)), done = !!S.done[n];
    if (done && R >= 3) return;                   /* 3독 완료 — 더 짙게 올리지 않는다 */
    var map = tbvChap(n, key), cur = tbvShown(+map[String(v)] || 0, R, done), nxt;
    if (!done) nxt = cur >= 1 ? 0 : 1;            /* 1독 읽는 중 — 누르면 채우고 다시 누르면 풀린다 */
    else nxt = cur >= 3 ? 1 : cur + 1;            /* 1독 완료 뒤 — 노랑(1) → 황금(2) → 짙은 황금(3) → 노랑 */
    if (nxt === 0) delete map[String(v)]; else map[String(v)] = nxt;
    tbvSave();
    var shown = tbvShown(nxt, R, done), cls = tbvLvCls(shown);
    if (btn) {
      var pv = btn.closest ? btn.closest('.tb-pv') : null;
      if (pv) { pv.className = 'tb-pv' + cls; pv.setAttribute('data-lv', String(shown)); }
      btn.className = 'tb-ck' + cls;
      btn.setAttribute('data-lv', String(shown));
      btn.setAttribute('aria-checked', shown > 0 ? 'true' : 'false');
      btn.setAttribute('aria-label', v + '절' + (shown ? ' ' + shown + '독 읽음' : ' 읽음'));
      var nn = btn.querySelector('.tb-ckn'); if (nn) nn.setAttribute('data-lv', String(shown));
    }
    tbvPaint(n);
    var hs = tbvStats(n);
    if (hs.phase === 1 && hs.all && nxt > 0) toast('오늘 본문 ' + hs.total + '절을 다 채웠어요 · 「읽었어요」를 누르세요', true);
    else if (hs.phase === 2 && hs.ready2 && shown === 2) toast('2독 ' + hs.total + '절을 다 채웠어요 · 「2독 읽었어요」를 누르세요', true);
    else if (hs.phase === 3 && hs.ready3 && shown === 3) toast('3독 ' + hs.total + '절을 다 채웠어요 · 「3독 읽었어요」를 누르세요', true);
  }
  /* 절 체크가 바뀌면 진행 줄·장 단추 표시·「읽었어요」 단추만 제자리에서 맞춘다 */
  function tbvPaint(n) {
    var sec = document.getElementById('todayBible'); if (!sec) return;
    var hs = tbvStats(n), prog = sec.querySelector('.tb-prog');
    if (prog) {
      var lb = prog.querySelector('.tb-prog-lb'); if (lb) lb.textContent = hs.lb;
      var b = prog.querySelector('.tb-prog-n b'); if (b) b.textContent = String(hs.read);
      var t = prog.querySelector('.tb-prog-t'); if (t) t.textContent = '/' + hs.total + '절';
      var bar = prog.querySelector('.tb-prog-bar i'); if (bar) bar.style.width = (hs.total ? Math.round(hs.read / hs.total * 100) : 0) + '%';
      prog.classList.toggle('is-all', !!hs.all);
    }
    var tabs = sec.querySelectorAll('.tb-tab[data-key]');
    var lk = tbLockMap(tbLockOrder(sec), hs.byKey, !!hs.done);
    for (var i = 0; i < tabs.length; i++) {
      var k = tabs[i].getAttribute('data-key'), stt = hs.byKey[k];
      tabs[i].classList.toggle('is-full', !!(stt && stt.full));
      var lked = !!lk[k];
      tabs[i].classList.toggle('is-locked', lked);
      if (lked) tabs[i].setAttribute('aria-disabled', 'true'); else tabs[i].removeAttribute('aria-disabled');
    }
    var btn = sec.querySelector('.tb-done');
    if (btn) {
      var bs = tbvBtnSpec(n, hs);
      btn.className = bs.cls + ' tb-done';
      btn.setAttribute('data-act', bs.act);
      if (bs.aria) btn.setAttribute('aria-label', bs.aria); else btn.removeAttribute('aria-label');
      btn.innerHTML = ico(bs.ic, 18) + bs.label;
    }
  }
  /* tabKey — 장 단추가 가리키는 열쇠('책|장'). 고르지 않은 장은 hidden 으로 접어 둔다. */
  function ktbChapterHTML(cnum, ch, showBook, bookName, newBook, tabKey, on, day, done, rnd) {
    var vs = (ch && ch.verses) || {};
    var max = 0, k, kv;
    for (k in vs) { kv = +k; if (kv > max) max = kv; }
    var titles = (ch && ch.titles) || [], at = (ch && ch.titleAt) || [];
    var subAt = {}, head = [];
    for (var i = 0; i < titles.length; i++) {
      var tv = +at[i];
      if (tv >= 2) (subAt[tv] = subAt[tv] || []).push(titles[i]);
      else head.push(titles[i]);
    }
    var h = '<div class="tb-ch' + (newBook ? ' tb-newbook' : '') + '" data-tbkey="' + esc(tabKey) + '"' + (on ? '' : ' hidden') + '><div class="tb-ch-hd">' +
      (showBook ? '<span class="tb-ch-bk">' + esc(bookName) + '</span>' : '') +
      '<span class="tb-ch-no">' + cnum + '장</span>' +
      (head.length ? '<span class="tb-ch-sub">' + esc(head.join(' · ')) + '</span>' : '') +
      '</div>';
    var buf = '', open = false;
    var vmap = (TBV.data[String(day)] || {})[tabKey] || {};
    var lockCk = done && rnd >= 3;      /* 3독 완료 — 더 짙게 누를 수 없다 */
    function flush() { if (open) { h += '<p class="tb-p">' + buf + '</p>'; buf = ''; open = false; } }
    for (var v = 1; v <= max; v++) {
      var t = vs[String(v)];
      if (t == null) continue;
      if (subAt[v]) {
        flush();
        h += '<h4 class="tb-sub"><span>' + esc(subAt[v].join(' · ')) + '</span></h4>';
      }
      /* 절 번호가 줄 끝에 홀로 떨어지지 않게 — 숫자와 그 절 첫 글자 사이에 보이지 않는 줄바꿈 금지 문자(U+2060) */
      /* 절마다 큰 동그라미 체크 자리 — 누르면 그 절을 읽은 것으로. 1독 노랑 「1」 · 2독 황금 「2」 · 3독 짙은 황금 「3」 */
      var vlv = tbvShown(+vmap[String(v)] || 0, rnd, done), vcls = tbvLvCls(vlv);
      buf += '<span class="tb-pv' + vcls + '" data-lv="' + vlv + '"><button type="button" class="tb-ck' + vcls + '" role="checkbox" aria-checked="' + (vlv > 0 ? 'true' : 'false') + '" data-lv="' + vlv + '"' +
        (lockCk ? ' disabled' : ' data-act="tb-vchk" data-day="' + day + '" data-key="' + esc(tabKey) + '" data-v="' + v + '"') +
        ' aria-label="' + v + '절' + (vlv ? ' ' + vlv + '독 읽음' : ' 읽음') + '"><i class="tb-ckn" data-lv="' + vlv + '" aria-hidden="true"></i></button>' +
        '<span class="tb-n">' + v + '</span>\u2060' + esc(t) + '</span> ';
      open = true;
    }
    flush();
    return h + '</div>';
  }
  function tbTitleHTML(d) {
    var parts = (d && d.parts) || [];
    if (parts.length < 2) return heroReading(d);
    return parts.map(function (pt) {
      var r = pt.c2 > pt.c1 ? (pt.c1 + '–' + pt.c2) : ('' + pt.c1);
      return '<span class="tb-ti">' + esc(pt.b) + ' <em>' + r + '</em>장</span>';
    }).join(', ');
  }
  /* ---------------------------------------------------------------- 오늘 본문 듣기 (오디오)
     2027-01-01 목사님 지시 — 오늘 본문 카드 머리에 1일차 영상의 소리(박재용 목사 해설 + 에스더 낭독)를 듣는 단추.
     · 파일 규칙: assets/btl-audio/day-{세 자리}.mp3  (1일차 → day-001.mp3). 날이 늘면 mp3 를 넣고 manifest 에 한 줄 더한다.
     · 목록: assets/btl-audio/index.json = {"days":{"1":{"file":"day-001.mp3","sec":1067.72}}}
       목록에 없는 날은 단추를 보이지 않는다.
     · 소리는 <audio preload="none"> 하나만 몸(body)에 달아 두고, 단추를 누를 때만 받아 재생한다.
       화면을 다시 그려도 소리가 끊기지 않도록 audio 는 #view 밖에 두고, 단추·시간 표시만 제자리에서 바꾼다. */
  var BTL_AUDIO = { list: null, busy: false, day: 0, el: null, playing: false, loading: false, ended: false, err: false, cur: 0, dur: 0 };
  var BTL_AUDIO_SVG = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 5.4v13.2L19 12z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.6" y="5" width="3.8" height="14" rx="1" fill="currentColor"/><rect x="13.6" y="5" width="3.8" height="14" rx="1" fill="currentColor"/></svg>'
  };
  function btlAudioLoad() {
    if (BTL_AUDIO.list || BTL_AUDIO.busy) return;
    BTL_AUDIO.busy = true;
    fetch('assets/btl-audio/index.json').then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { BTL_AUDIO.list = (j && j.days) || {}; })
      .catch(function () { BTL_AUDIO.list = {}; })        /* 목록이 없으면 단추 없이 조용히 지나간다 */
      .then(function () { BTL_AUDIO.busy = false; scheduleRender(); });
  }
  function btlAudioFile(n) {
    var d = BTL_AUDIO.list && BTL_AUDIO.list[String(n)];
    if (!d) return null;
    return typeof d === 'string' ? d : (d.file || ('day-' + ('00' + n).slice(-3) + '.mp3'));
  }
  function btlAudioSec(n) {
    var d = BTL_AUDIO.list && BTL_AUDIO.list[String(n)];
    return (d && +d.sec) || 0;
  }
  function btlAudioFmt(s) {
    s = Math.max(0, Math.floor(s || 0));
    var m = Math.floor(s / 60), r = s % 60;
    return (m >= 60 ? Math.floor(m / 60) + ':' + ('0' + (m % 60)).slice(-2) : m) + ':' + ('0' + r).slice(-2);
  }
  function btlAudioState(n) {
    var on = BTL_AUDIO.day === n;
    return {
      on: on, playing: on && BTL_AUDIO.playing, loading: on && BTL_AUDIO.loading,
      err: on && BTL_AUDIO.err, ended: on && BTL_AUDIO.ended,
      cur: on ? BTL_AUDIO.cur : 0,
      dur: (on && BTL_AUDIO.dur) ? BTL_AUDIO.dur : btlAudioSec(n)
    };
  }
  function btlAudioLabel(st) {
    if (st.loading) return '여는 중';
    if (st.playing) return '일시정지';
    if (st.err) return '다시 시도';
    if (st.ended) return '다시 듣기';
    if (st.cur > 0) return '이어 듣기';
    return '듣기';
  }
  function btlAudioTime(st) {
    if (!st.dur) return '';
    if (st.playing || st.cur > 0) return btlAudioFmt(st.cur) + ' / ' + btlAudioFmt(st.dur);
    return btlAudioFmt(st.dur);
  }
  /* 2027-01-01 목사님 지시 — 본문 「듣기」는 시작일(2027-01-04)부터. 시작 전에는 누르면 잠금 안내(prelockShow)가 뜬다.
     다만 미리보기(설정의 미리보기 날짜·?day= 링크로 S.preview 가 잡힌 화면)에서는 목사님이 먼저 들어 볼 수 있게 열어 준다.
     시작 전에는 realDay() 가 1일차로 잘려 1일차 미리보기에서도 isPreviewing() 이 false 이므로 S.preview 도 함께 본다. */
  function btlAudioLocked() {
    if (!isBeforeStart()) return false;
    return !(S.preview || isPreviewing());
  }
  function btlAudioLockLabel() {
    return (+String(START).slice(5, 7)) + '월 ' + (+String(START).slice(8, 10)) + '일부터';
  }
  /* 단추의 겉모습은 늘 같은 html 로 그린다(재생 중에도 화면 html 이 바뀌지 않도록).
     지금 상태(재생 중·시간)는 그린 뒤 btlAudioPaint() 가 제자리에서 채운다. */
  function btlAudioBtnHTML(n) {
    if (!btlAudioFile(n)) return '';
    if (btlAudioLocked()) {
      return '<button type="button" class="tb-audio is-locked" data-act="btl-audio" data-day="' + n + '" aria-label="오늘 본문 듣기 · ' + esc(btlAudioLockLabel()) + ' 열립니다" aria-pressed="false">' +
        '<span class="tb-a-ico">' + ico('lock', 18) + '</span>' +
        '<span class="tb-a-lb">듣기</span>' +
        '<span class="tb-a-tm">' + esc(btlAudioLockLabel()) + '</span></button>';
    }
    return '<button type="button" class="tb-audio" data-act="btl-audio" data-day="' + n + '" aria-label="오늘 본문 듣기" aria-pressed="false">' +
      '<span class="tb-a-ico" data-i="play">' + BTL_AUDIO_SVG.play + '</span>' +
      '<span class="tb-a-lb">듣기</span>' +
      '<span class="tb-a-tm">' + btlAudioFmt(btlAudioSec(n)) + '</span></button>';
  }
  function btlAudioEl() {
    if (BTL_AUDIO.el) return BTL_AUDIO.el;
    var a = document.createElement('audio');
    a.id = 'btlAudio'; a.preload = 'none'; a.setAttribute('playsinline', '');
    a.style.display = 'none';
    a.addEventListener('loadedmetadata', function () {
      if (isFinite(a.duration) && a.duration > 0) BTL_AUDIO.dur = a.duration;
      btlAudioPaint();
    });
    a.addEventListener('play', function () { BTL_AUDIO.playing = true; BTL_AUDIO.loading = false; BTL_AUDIO.ended = false; BTL_AUDIO.err = false; btlAudioPaint(); });
    a.addEventListener('playing', function () { BTL_AUDIO.playing = true; BTL_AUDIO.loading = false; btlAudioPaint(); });
    a.addEventListener('timeupdate', function () { BTL_AUDIO.cur = a.currentTime || 0; btlAudioPaint(); });
    a.addEventListener('pause', function () {
      /* 끝까지 듣고 멈춘 것(ended)은 「일시정지」가 아니라 「다시 듣기」로 */
      if (!a.ended) BTL_AUDIO.playing = false;
      btlAudioPaint();
    });
    a.addEventListener('ended', function () {
      BTL_AUDIO.playing = false; BTL_AUDIO.ended = true;
      BTL_AUDIO.cur = BTL_AUDIO.dur || a.duration || 0;
      btlAudioPaint();
    });
    a.addEventListener('error', function () { BTL_AUDIO.playing = false; BTL_AUDIO.loading = false; BTL_AUDIO.err = true; btlAudioPaint(); });
    document.body.appendChild(a);
    BTL_AUDIO.el = a;
    return a;
  }
  function btlAudioPaint() {
    var btn = document.querySelector('.tb-audio');
    if (!btn || btn.classList.contains('is-locked')) return;      /* 잠긴 단추(시작 전)는 그대로 둔다 */
    var n = +btn.getAttribute('data-day') || curDay();
    var st = btlAudioState(n);
    btn.classList.toggle('on', !!st.playing);
    btn.setAttribute('aria-pressed', st.playing ? 'true' : 'false');
    var ic = btn.querySelector('.tb-a-ico'), want = st.playing ? 'pause' : 'play';
    if (ic && ic.getAttribute('data-i') !== want) { ic.setAttribute('data-i', want); ic.innerHTML = BTL_AUDIO_SVG[want]; }
    var lb = btn.querySelector('.tb-a-lb'), lbl = btlAudioLabel(st);
    if (lb && lb.textContent !== lbl) lb.textContent = lbl;
    var tm = btn.querySelector('.tb-a-tm'), tmt = btlAudioTime(st);
    if (tm && tm.textContent !== tmt) tm.textContent = tmt;
  }
  function btlAudioToggle(n) {
    if (btlAudioLocked()) { prelockShow(); return; }             /* 시작 전 — 잠금 안내 (미리보기면 열린다) */
    var file = btlAudioFile(n); if (!file) return;
    var a = btlAudioEl();
    if (BTL_AUDIO.day !== n) {
      try { a.pause(); } catch (e) {}
      BTL_AUDIO.day = n; BTL_AUDIO.cur = 0; BTL_AUDIO.dur = btlAudioSec(n);
      BTL_AUDIO.ended = false; BTL_AUDIO.err = false; BTL_AUDIO.playing = false; BTL_AUDIO.loading = true;
      a.setAttribute('src', 'assets/btl-audio/' + encodeURIComponent(file));
      try { a.load(); } catch (e) {}
      btlAudioPaint();
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function () { BTL_AUDIO.loading = false; BTL_AUDIO.playing = false; btlAudioPaint(); });
      return;
    }
    if (!a.paused && !a.ended) { a.pause(); return; }     /* 재생 중이면 일시정지 */
    if (BTL_AUDIO.ended || a.ended) { try { a.currentTime = 0; } catch (e) {} BTL_AUDIO.ended = false; BTL_AUDIO.cur = 0; }
    if (BTL_AUDIO.err) { BTL_AUDIO.err = false; try { a.load(); } catch (e) {} }
    BTL_AUDIO.loading = true;
    btlAudioPaint();
    var p = a.play();
    if (p && p.catch) p.catch(function () { BTL_AUDIO.loading = false; BTL_AUDIO.playing = false; btlAudioPaint(); });
  }
  function btlAudioReset() {
    var a = BTL_AUDIO.el;
    if (a) {
      try { a.pause(); } catch (e) {}
      try { a.removeAttribute('src'); a.load(); } catch (e) {}
    }
    BTL_AUDIO.day = 0; BTL_AUDIO.cur = 0; BTL_AUDIO.dur = 0;
    BTL_AUDIO.playing = false; BTL_AUDIO.loading = false; BTL_AUDIO.ended = false; BTL_AUDIO.err = false;
  }
  /* 화면을 그릴 때마다 — 오늘 탭이 아니거나 다른 날을 보고 있으면 소리를 멈추고 비운다 */
  function btlAudioSync() {
    if (S.tab !== 'today') { if (BTL_AUDIO.day || BTL_AUDIO.playing) btlAudioReset(); return; }
    /* 듣기 단추가 있는 화면이면 <audio preload="none"> 를 미리 달아 둔다 — 소스(src)는 누를 때 붙는다 */
    if (!BTL_AUDIO.el) { if (document.querySelector('.tb-audio')) btlAudioEl(); return; }
    if (BTL_AUDIO.day !== curDay()) {
      if (BTL_AUDIO.day || BTL_AUDIO.playing) btlAudioReset();
    }
  }
  window.addEventListener('pagehide', function () { if (BTL_AUDIO.el) { try { BTL_AUDIO.el.pause(); } catch (e) {} } });

  /* ---------------------------------------------------------------- 오늘 본문 배경 설명
     2027-01-01 목사님 지시 — 하루 본문 앞 「배경 설명」 글(260일 원고)을 장 단추 줄 맨 앞의 「배경」 단추로 따로 열어 본다(기존 바텀시트).
     · 파일: assets/btl-bg/day-{세 자리}.json = {"date":"2027-01-04","text":"…"} — 그날 몫 하나씩.
     · 그날 파일이 없으면 단추가 나타나지 않는다. 받은 날은 메모리(BTL_BG.data)에 둔다. */
  var BTL_BG = { data: {}, busy: {} };
  function btlBgLoad(n) {
    if (BTL_BG.data[n] !== undefined || BTL_BG.busy[n]) return;
    BTL_BG.busy[n] = true;
    fetch('assets/btl-bg/day-' + ('00' + n).slice(-3) + '.json').then(function (r) {
      if (!r.ok) throw 0;
      return r.json();
    }).then(function (j) {
      BTL_BG.data[n] = (j && j.text) ? String(j.text) : null;
    }).catch(function () {
      BTL_BG.data[n] = null;
    }).then(function () { BTL_BG.busy[n] = false; scheduleRender(); });
  }
  function btlBgText(n) { return BTL_BG.data[n] || ''; }
  function sheetBtlBg(n) {
    var t = btlBgText(n), p = planOf(n) || {};
    if (!t) { toast('배경 설명이 아직 없습니다'); return; }
    var paras = t.split(/\n+/).map(function (x) { var s = x.trim(); return s ? '<p>' + esc(s) + '</p>' : ''; }).join('');
    openSheet('<div class="sh-top"><div><h2>' + dayWord(n) + ' · 배경 설명</h2><p>' + esc(p.label || '') + ' · 본문 앞 배경 설명</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="tb-bgsheet">' + paras + '</div></div>' +
      '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">닫기</button></div>', { name: 'btl-bg' });
  }
  /* 복습일·주일 묵상일(본문 없음) — 예전 날짜 카드 그대로 */
  /* 2027-01-01 목사님 지시 — 「읽었어요」를 누르면 그날 분량(보통 5장)의 잎이 날아와 나무 가지에 붙는다.
     · 나무: assets/tree/tree-bare.png (841×896, 금빛 나무만 누끼 딴 앙상한 가지)
     · 잎 하나 = 성경 한 장 — 모두 1,189장. 다섯 가지 끝 자리(아래 왼→오른, 가운데, 꼭대기)를 중심으로
       여러 겹(밀집 층)에 촘촘히 앉힌다. 완료한 날의 장 수만큼 잎이 붙어 있고(아래 가지부터), 「읽었어요」를 풀면 그 수만큼 사라진다.
     · 나무에는 숫자·퍼센트를 쓰지 않는다 — 진행(1,189장 · 읽은 장 / 1,189 · %)은 표지 위줄에 있다 */
  var BTL_TREE_W = 841, BTL_TREE_H = 896;
  var BTL_TREE_LEAF_N = 1189;
  var BTL_LEAF_CLUSTERS = [
    { ax: 150, ay: 560, rx: 150, ry:  86, rot: -58, turn:  0.85, ph: 0.0 },
    { ax: 660, ay: 555, rx: 150, ry:  86, rot:  55, turn: -0.90, ph: 1.4 },
    { ax: 150, ay: 420, rx: 150, ry: 110, rot: -52, turn:  0.95, ph: 0.6 },
    { ax: 670, ay: 420, rx: 150, ry: 110, rot:  50, turn: -1.00, ph: 2.1 },
    { ax: 430, ay: 200, rx: 250, ry: 170, rot:   6, turn:  1.05, ph: 1.0 }
  ];
  var BTL_LEAVES = (function () {
    var out = [], C = BTL_LEAF_CLUSTERS, cn = C.length, per = Math.ceil(BTL_TREE_LEAF_N / cn);
    var GA = Math.PI * (3 - Math.sqrt(5));      /* 황금각 — 한 겹씩 고르게 퍼지는 배열 */
    for (var i = 0; i < BTL_TREE_LEAF_N; i++) {
      var c = i % cn, m = Math.floor(i / cn), K = C[c];
      var rr = Math.sqrt((m + 0.55) / per);
      var th = m * GA + c * 1.7;
      var dx = Math.cos(th) * K.rx * rr, dy = Math.sin(th) * K.ry * rr;
      var ax = Math.max(16, Math.min(BTL_TREE_W - 16, K.ax + dx));
      var ay = Math.max(18, Math.min(BTL_TREE_H - 40, K.ay + dy));
      var outw = Math.atan2(dy, dx) * 180 / Math.PI + 90;
      var rot = Math.round((K.rot * 0.42 + outw * 0.58 + Math.sin(m * 2.13 + c * 1.7) * 15) * 10) / 10;
      out.push({ i: i, n: (i % 5) + 1, ax: ax, ay: ay, rot: rot, turn: K.turn, ph: K.ph });
    }
    return out;
  })();
  var BTL_DAY_START_CACHE = null;
  /* 날짜별 첫 잎 번호 — 1일차는 0번부터, 그날 장 수만큼 이어서 */
  function btlDayStarts() {
    if (BTL_DAY_START_CACHE && BTL_DAY_START_CACHE.key === PLAN.key) return BTL_DAY_START_CACHE.arr;
    var arr = [], acc = 0;
    for (var d = 1; d <= TOTAL_DAYS; d++) { arr[d] = acc; var p = planOf(d); if (p && p.chapters) acc += p.chapters; }
    BTL_DAY_START_CACHE = { key: PLAN.key, arr: arr };
    return arr;
  }
  function btlDayLeafIdx(day) {
    var p = planOf(day), cnt = (p && p.chapters) || 0, st = btlDayStarts()[day] || 0, out = [];
    for (var i = 0; i < cnt && st + i < BTL_TREE_LEAF_N; i++) out.push(st + i);
    return out;
  }
  /* 완료한 날의 장 수만큼 잎을 켠다 — 「읽었어요」를 풀면 그날 몫만 꺼진다 */
  function btlLeafOnMap() {
    var on = {}, starts = btlDayStarts();
    for (var d = 1; d <= TOTAL_DAYS; d++) {
      if (!S.done[d]) continue;
      var p = planOf(d); if (!p || !p.chapters) continue;
      for (var k = 0; k < p.chapters; k++) on[starts[d] + k] = 1;
    }
    return on;
  }
  function btlChPct(ch) { return TOTAL_CH ? Math.floor(ch / TOTAL_CH * 100) : 0; }
  /* 표지 위줄의 「1,189장 · 읽은 장 / 1,189 · %」 숫자만 제자리에서 맞춘다 */
  function btlDdPaint(ch, pct) {
    var cEl = document.getElementById('ddCh'), pEl = document.getElementById('ddPct');
    if (cEl) cEl.textContent = (ch == null ? chaptersDone() : ch).toLocaleString('en-US');
    if (pEl) pEl.textContent = (pct == null ? btlChPct(chaptersDone()) : pct) + '%';
  }
  function btlLeafHTML(L, on) {
    var st = 'left:' + (L.ax / BTL_TREE_W * 100).toFixed(3) + '%;top:' + (L.ay / BTL_TREE_H * 100).toFixed(3) + '%;' +
      'transform:translate(-50%,-8%) rotate(' + L.rot + 'deg)';
    return '<img class="tb-lf' + (on ? ' on' : '') + '" src="assets/tree/leaf-' + L.n + '.png" alt="" draggable="false" style="' + st + '">';
  }
  function btlTreeHTML(n) {
    var doneN = doneDays(), totalN = readDaysTotal();
    var on = !!S.done[n];
    var onMap = btlLeafOnMap(), leaves = '';
    for (var i = 0; i < BTL_LEAVES.length; i++) leaves += btlLeafHTML(BTL_LEAVES[i], !!onMap[i]);
    return '<div class="tb-tree' + (on ? ' is-on' : '') + '" role="img" aria-label="' + totalN + '일 중 ' + doneN + '일 읽음">' +
      '<div class="tb-tree-w"><img class="tb-tree-img" src="assets/tree/tree-bare.png" alt="" draggable="false">' + leaves + '</div></div>';
  }

  /* ---------- 「읽었어요」 → 그날 장 수만큼의 잎이 회오리쳐 날아와 붙는 연출 ----------
     render() 가 화면을 통째로 다시 그리므로 날아가는 잎은 document.body 의 fixed 층에 띄우고,
     착지 좌표는 렌더 직후 실제 나무 그림의 자리(getBoundingClientRect)로 잡는다. */
  var BTL_FX = null;          /* 지금 날고 있는 잎들의 상태 */
  var BTL_LEAF_FROM = null;   /* 방금 누른 「읽었어요」 단추 자리(화면 좌표) — setDone 직전에 잡아 둔다 */
  function btlReducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function btlFxEase(x) { x = x < 0 ? 0 : (x > 1 ? 1 : x); return 1 - Math.pow(1 - x, 3); }
  function btlLeavesCancel() {
    if (!BTL_FX) return;
    var fx = BTL_FX; BTL_FX = null;
    if (fx.raf) cancelAnimationFrame(fx.raf);
    clearTimeout(fx.scrollT); clearTimeout(fx.endT);
    if (fx.overlay && fx.overlay.parentNode) fx.overlay.parentNode.removeChild(fx.overlay);
    /* 화면에 남은 나무는 지금 상태 그대로 맞춰 둔다 — 완료한 날의 잎만 켜짐, 완료를 풀었으면 그날 몫은 꺼짐 */
    var tr = document.querySelector('.tb-tree');
    if (tr) {
      var ls = tr.querySelectorAll('.tb-lf'), onMap = btlLeafOnMap();
      for (var i = 0; i < ls.length; i++) ls[i].classList.toggle('on', !!onMap[i]);
      btlDdPaint();
    }
  }
  function btlLeafAfterDone(day) {
    var from = BTL_LEAF_FROM; BTL_LEAF_FROM = null;
    if (!from || Date.now() - (from.at || 0) > 1500) from = null;
    if (S.tab !== 'today' || day !== curDay()) return;
    if (btlReducedMotion()) return;      /* 움직임 줄이기 — 날지 않고 이미 붙은 상태로 그려진다 */
    btlLeafPlay(day, from);
  }
  /* 나선 길 — 단추 자리에서 나무 둘레로 활처럼 올라온 뒤, 가지 끝을 중심으로 회오리쳐 파고든다
     (pp 0..1 → [화면 x, 화면 y]) */
  function btlLeafPath(S, h, pp) {
    var dx = S.x - h.x, dy = S.y - h.y;
    var D = Math.sqrt(dx * dx + dy * dy) || 1;
    var a0 = Math.atan2(dy, dx), R0 = h.r0, pA = 0.46, ang, r;
    if (pp < pA) {
      var u = pp / pA, su = u * u * (3 - 2 * u);
      ang = a0 + h.turn * Math.PI * 2 * 0.16 * su;          /* 올라오는 동안 살짝 감긴다 */
      r = R0 + (D - R0) * Math.pow(1 - u, 2);
    } else {
      var v = (pp - pA) / (1 - pA), e = 1 - Math.pow(1 - v, 2);
      ang = a0 + h.turn * Math.PI * 2 * (0.16 + 0.84 * e);  /* 가지 끝을 한 바퀴 안팎으로 감으며 */
      r = R0 * Math.pow(1 - e, 0.95) * (1 - 0.10 * Math.sin(v * Math.PI * 3 + h.ph) * Math.sin(Math.PI * v));
    }
    return [h.x + r * Math.cos(ang), h.y + r * Math.sin(ang)];
  }
  function btlLeafPlay(day, from) {
    var totalN = readDaysTotal();
    var idxList = btlDayLeafIdx(day);
    var newCh = chaptersDone(), oldCh = Math.max(0, newCh - idxList.length);
    var newPct = btlChPct(newCh), oldPct = btlChPct(oldCh);
    var newDone = doneDays(), oldDone = Math.max(0, newDone - (isReadDay(day) ? 1 : 0));
    btlLeavesCancel();
    var tree = document.querySelector('.tb-tree');
    if (!tree) return;
    var img = tree.querySelector('.tb-tree-img');
    var leafEls = [].slice.call(tree.querySelectorAll('.tb-lf'));
    if (!img || !idxList.length || leafEls.length < BTL_TREE_LEAF_N) return;
    /* 그날 몫 잎만 떼어 두고(다른 날 잎은 그대로), 다 붙으면 표지 위줄 숫자를 새 값으로 바꾼다 */
    idxList.forEach(function (ix) { if (leafEls[ix]) leafEls[ix].classList.remove('on'); });
    btlDdPaint(oldCh, oldPct);
    var fx = BTL_FX = {
      day: day, totalN: totalN, oldDone: oldDone, newDone: newDone, oldPct: oldPct, newPct: newPct,
      oldCh: oldCh, newCh: newCh, idxList: idxList,
      tree: tree, leafEls: leafEls,
      overlay: null, raf: 0, scrollT: 0, endT: 0, landed: 0, numShown: false, t0: 0
    };
    /* 나무가 화면 밖으로 밀려나 있으면(「읽었어요」까지 내려온 자리) 나무가 보이게 살짝 올린 뒤 날린다 */
    var vh = window.innerHeight || document.documentElement.clientHeight || 844;
    var tbEl = document.querySelector('.tabbar');
    var tabH = tbEl ? Math.round(vh - tbEl.getBoundingClientRect().top) : 0;
    if (tabH > 200 || tabH < 0) tabH = 64;
    fx.vh = vh; fx.tabH = tabH;
    var tr = tree.getBoundingClientRect();
    if (tr.top < 34 || tr.bottom > vh - tabH - 4) {
      /* 나무를 감싼 카드(hero) 맨 위가 화면 위 테두리 아래에 오도록 올린다 */
      var cardEl = tree.closest ? (tree.closest('.today-bible') || tree.closest('.hero') || tree.parentNode) : tree.parentNode;
      var alignEl = cardEl, prevEl = cardEl.previousElementSibling;
      if (prevEl) { var prc = prevEl.getBoundingClientRect(); if (prc.height > 4 && prc.height < 90) alignEl = prevEl; }
      var targetY = Math.max(0, window.pageYOffset + alignEl.getBoundingClientRect().top - 34);
      try { window.scrollTo({ top: targetY, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, targetY); }
      var lastY = -1, stable = 0, tries = 0;
      (function waitScroll() {
        if (BTL_FX !== fx) return;
        var y = window.pageYOffset;
        if (y === lastY) stable++; else { stable = 0; lastY = y; }
        tries++;
        if ((stable >= 2 && tries >= 3) || tries > 28) { btlLeafStart(fx, from); return; }
        fx.scrollT = setTimeout(waitScroll, 40);
      })();
    } else {
      btlLeafStart(fx, from);
    }
  }
  function btlLeafStart(fx, from) {
    if (BTL_FX !== fx) return;
    var tree = fx.tree;
    if (!tree.isConnected) { tree = document.querySelector('.tb-tree'); if (!tree) { btlLeavesCancel(); return; } }
    var img = tree.querySelector('.tb-tree-img');
    if (!img) { btlLeavesCancel(); return; }
    var ir = img.getBoundingClientRect(), vw = window.innerWidth || 390, vh = fx.vh, tabH = fx.tabH;
    var tw = ir.width || 120, n = fx.idxList.length;
    var LW = Math.max(6, tw * 0.05), LH = LW * 420 / 160;       /* 잎 하나 크기 — 나무 크기에 비례 */
    var FR = Math.max(4, tw * 6 / 148);                         /* 착지 반짝임 반지름 */
    var SPK = 5;
    function landH(rect) {
      return fx.idxList.map(function (ix) {
        var L = BTL_LEAVES[ix];
        var hx = rect.left + L.ax / BTL_TREE_W * rect.width, hy = rect.top + L.ay / BTL_TREE_H * rect.height;
        var r0 = Math.max(26, Math.min(64, (rect.width || 120) * 0.42));
        r0 = Math.max(20, Math.min(r0, hx - 6, vw - hx - 6, hy - 28));
        return { x: hx, y: hy, rot: L.rot, turn: L.turn, ph: L.ph, r0: r0 };
      });
    }
    var H = landH(ir);
    /* 출발 자리 — 지금 화면에 보이는 「읽었어요」 단추 자리. (자동으로 올라온 뒤라) 단추가 화면 밖이면 화면 아래쪽 */
    var bEl = document.querySelector('.tb-done');
    if (bEl) {
      var brc = bEl.getBoundingClientRect();
      if (brc.top >= 60 && brc.bottom <= vh - tabH - 4 && brc.width > 1) {
        from = { left: brc.left, top: brc.top, width: brc.width, height: brc.height, bottom: brc.bottom };
      } else from = null;
    }
    var cx, cy, bw;
    if (from) { cx = from.left + from.width / 2; cy = from.top + from.height / 2; bw = from.width; }
    else { cx = vw / 2; cy = vh - 6; bw = 240; }
    var S = fx.idxList.map(function (L, k) {
      return { x: cx + (k - (n - 1) / 2) * Math.max(16, Math.min(24, bw * 0.15 / Math.max(1, n / 5))), y: cy + (k % 2 ? -5 : 5) };
    });
    /* 화면 위 fixed 층 — 그날 잎 · 반짝이 꼬리 · 착지 섬광 */
    var ov = document.createElement('div');
    ov.className = 'btl-fx';
    var html = '';
    fx.idxList.forEach(function (ix) {
      html += '<img class="btl-fx-lf" src="assets/tree/leaf-' + BTL_LEAVES[ix].n + '.png" alt=""><div class="btl-fx-flash"></div>';
      for (var j = 0; j < SPK; j++) html += '<div class="btl-fx-spark"></div>';
    });
    ov.innerHTML = html;
    document.body.appendChild(ov);
    fx.overlay = ov; fx.H = H; fx.S = S; fx.LW = LW; fx.LH = LH; fx.FR = FR;
    var lfs = [].slice.call(ov.querySelectorAll('.btl-fx-lf'));
    var fls = [].slice.call(ov.querySelectorAll('.btl-fx-flash'));
    var sps = [].slice.call(ov.querySelectorAll('.btl-fx-spark'));
    lfs.forEach(function (el) { el.style.width = LW.toFixed(2) + 'px'; el.style.height = LH.toFixed(2) + 'px'; });
    fls.forEach(function (el) { el.style.width = (FR * 2).toFixed(2) + 'px'; el.style.height = (FR * 2).toFixed(2) + 'px'; });
    var T0 = 90, GAP = n > 1 ? Math.min(400, Math.round(1700 / (n - 1))) : 0, DUR = 840;
    var T_NUM = T0 + (n - 1) * GAP + DUR, T_END = T_NUM + 640;
    function repick() {
      var nt = document.querySelector('.tb-tree');
      if (!nt) return false;
      fx.tree = nt;
      fx.leafEls = [].slice.call(nt.querySelectorAll('.tb-lf'));
      for (var q = 0; q < fx.idxList.length; q++) if (fx.leafEls[fx.idxList[q]] && q < fx.landed) fx.leafEls[fx.idxList[q]].classList.add('on');
      btlDdPaint(fx.numShown ? fx.newCh : fx.oldCh, fx.numShown ? fx.newPct : fx.oldPct);
      var ir2 = nt.querySelector('.tb-tree-img').getBoundingClientRect();
      fx.H = landH(ir2);
      return true;
    }
    fx.t0 = performance.now();
    function frame(now) {
      if (BTL_FX !== fx) return;
      var t = now - fx.t0;
      if (!fx.tree.isConnected && !repick()) { btlLeavesCancel(); return; }
      for (var k = 0; k < n; k++) {
        var h = fx.H[k], s0 = fx.S[k], el = lfs[k], fl = fls[k];
        var sp0 = k * SPK;
        var t0 = T0 + k * GAP, t1 = t0 + DUR;
        if (t < t0) {
          el.style.opacity = '0'; fl.style.opacity = '0';
          for (var j = 0; j < SPK; j++) sps[sp0 + j].style.opacity = '0';
          continue;
        }
        if (t < t1) {
          var pgr = (t - t0) / DUR;
          var P = btlLeafPath(s0, h, pgr), P2 = btlLeafPath(s0, h, Math.min(1, pgr + 0.012));
          var head = Math.atan2(P2[1] - P[1], P2[0] - P[0]) * 180 / Math.PI + 90;
          var rot = head + (h.rot - head) * Math.pow(pgr, 3) + 16 * Math.sin(pgr * Math.PI * 6 + h.ph) * (1 - pgr);
          var sc = 0.5 + 0.5 * btlFxEase(pgr);
          el.style.opacity = String(Math.min(1, pgr / 0.10));
          el.style.transform = 'translate3d(' + (P[0] - LW / 2).toFixed(2) + 'px,' + (P[1] - LH * 0.08).toFixed(2) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + sc.toFixed(3) + ')';
          for (var j2 = 0; j2 < SPK; j2++) {
            var qq = pgr - (j2 + 1) * 0.045, dot = sps[sp0 + j2];
            if (qq <= 0) { dot.style.opacity = '0'; continue; }
            var Q = btlLeafPath(s0, h, qq);
            var age = (j2 + 1) * 0.045;
            dot.style.opacity = String(Math.max(0, 0.75 * (1 - age / 0.30) * (1 - j2 / SPK)));
            dot.style.transform = 'translate3d(' + (Q[0] - 1.5).toFixed(2) + 'px,' + (Q[1] - 1.5).toFixed(2) + 'px,0) scale(' + (1 - j2 * 0.12).toFixed(2) + ')';
          }
          fl.style.opacity = '0';
        } else {
          var tau = (t - t1) / 1000;
          if (tau < 0.26) {
            var wedge = Math.exp(-tau * 10);
            var fsc = 1 - 0.15 * wedge * Math.cos(tau * 27);
            var frot = h.rot + 6 * Math.exp(-tau * 9) * Math.sin(tau * 26);
            el.style.opacity = '1';
            el.style.transform = 'translate3d(' + (h.x - LW / 2).toFixed(2) + 'px,' + (h.y - LH * 0.08).toFixed(2) + 'px,0) rotate(' + frot.toFixed(2) + 'deg) scale(' + fsc.toFixed(3) + ')';
          } else {
            if (el.style.opacity !== '0') {
              el.style.opacity = '0';
              if (fx.landed < k + 1) fx.landed = k + 1;
              var lix = fx.idxList[k];
              if (fx.leafEls[lix]) fx.leafEls[lix].classList.add('on');
            }
          }
          var fg = Math.min(1, tau / 0.46);
          fl.style.opacity = String(tau < 0.46 ? 0.9 * Math.pow(1 - fg, 1.7) : 0);
          fl.style.transform = 'translate3d(' + (h.x - FR).toFixed(2) + 'px,' + (h.y + LH * 0.30 - FR).toFixed(2) + 'px,0) scale(' + (0.55 + 0.85 * btlFxEase(fg)).toFixed(3) + ')';
          for (var j3 = 0; j3 < SPK; j3++) sps[sp0 + j3].style.opacity = '0';
        }
      }
      if (!fx.numShown && t >= T_NUM) {
        fx.numShown = true;
        btlDdPaint(fx.newCh, fx.newPct);
      }
      if (t >= T_END) {
        for (var q2 = 0; q2 < fx.idxList.length; q2++) if (fx.leafEls[fx.idxList[q2]]) fx.leafEls[fx.idxList[q2]].classList.add('on');
        if (ov.parentNode) ov.parentNode.removeChild(ov);
        BTL_FX = null;
        return;
      }
      fx.raf = requestAnimationFrame(frame);
    }
    fx.raf = requestAnimationFrame(frame);
  }

  function todayHeroHTML(n, d, done, later) {
    var readDay = isReadDay(n);
    return '<section class="hero' + (isChallenge() ? ' btl-hero' : '') + (done ? ' done-hero' : '') + '">' +
      '<div class="h-top"><span class="day-tag">' + dayTag(n) + '</span><span class="h-date">' + fmtDateLong(dateOfDay(n)) + '</span></div>' +
      '<div class="h-body"><div class="h-main"><div class="reading">' + heroReading(d) + '</div>' +
      '<div class="h-meta">' + heroMetaText(d) + ' <i></i> ' + esc(d.title) + '</div></div>' +
      btlTreeHTML(n) + '</div>' +
      '<div class="h-foot"><button class="btn ' + (done ? 'is-done' : 'btn-gold') + '" data-act="toggle-done" data-day="' + n + '">' +
      ico('check', 15) + checkLabel(d, done) + '</button>' +
      '<button class="btn btn-ghost' + (later ? ' on' : '') + '" data-act="later" data-day="' + n + '">' + (later ? '보류 중' : '나중에') + '</button>' +
      '<div class="h-stat">' + fireIcon() + ' <b>' + streak() + '</b>일 연속</div></div>' +
      (readDay ? '<div class="rounds"><span class="rl">독수</span>' +
      [1, 2, 3].map(function (k) {
        return '<button class="rchip' + (roundsOf(n) === k ? ' on' : '') + '" data-act="set-round" data-day="' + n + '" data-n="' + k + '">' + k + '독</button>';
      }).join('') +
      (roundsOf(n) > 3 ? '<button class="rchip on" data-act="set-round" data-day="' + n + '" data-n="' + roundsOf(n) + '">' + roundsOf(n) + '독</button>' : '') +
      '<span class="rn">' + (roundsOf(n) > 1 ? roundsOf(n) + '독 · 그날 점수 ' + roundsOf(n) + '배' : '2독부터 그날 점수 2배') + '</span></div>' : '') + '</section>';
  }

  /* 2027-01-01 목사님 지시 — 본문 글씨 3단계(보통·중간·아주 크게). 성경 본문 말씀(tb-p)만 커진다.
     고른 단계는 이 기기에 저장해 다시 열어도 그대로다(장을 바꾸거나 화면을 다시 그려도 유지). */
  var TB_FS_KEY = 'bible2027.tbfs';
  function tbFs() { var v = +S.tbFs || 1; return (v >= 1 && v <= 3) ? v : 1; }
  function tbFsPaint(sec) {
    sec = sec || document.getElementById('todayBible'); if (!sec) return;
    var v = tbFs();
    sec.setAttribute('data-tbfs', String(v));
    var btns = sec.querySelectorAll('.tb-fs-b');
    for (var i = 0; i < btns.length; i++) {
      var on = (+btns[i].getAttribute('data-fs') === v);
      btns[i].classList.toggle('on', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  function tbFsSet(v) {
    v = clamp(Math.round(+v || 1), 1, 3);
    S.tbFs = v;
    try { localStorage.setItem(TB_FS_KEY, String(v)); } catch (e) {}
    tbFsPaint();
    var r = document.querySelector('.today-bible .tb-read');
    if (r) tbReadEdge(r);
    toast('본문 글씨 ' + ['소', '중', '대'][v - 1], true);
  }
  function tbFsBarHTML() {
    var v = tbFs();
    var names = ['소', '중', '대'];
    return '<div class="tb-fs" role="group" aria-label="본문 글씨 크기">' + [1, 2, 3].map(function (k) {
      return '<button type="button" class="tb-fs-b tb-fs-' + k + (k === v ? ' on' : '') + '" data-act="tb-fs" data-fs="' + k + '"' +
        ' aria-pressed="' + (k === v ? 'true' : 'false') + '" aria-label="본문 글씨 ' + names[k - 1] + '" title="본문 글씨 ' + names[k - 1] + '">' + names[k - 1] + '</button>';
    }).join('') + '</div>';
  }

  function todayBibleHTML(n, d, done) {
    var parts = (d && d.parts) || [];
    if (!parts.length) return '';        /* 복습일·주일 묵상일 — 오늘 새로 읽을 본문이 없다 */
    btlAudioLoad();
    btlBgLoad(n);
    var multi = parts.length > 1, books = {}, multiBook = false;
    parts.forEach(function (pt) { books[pt.b] = 1; });
    multiBook = Object.keys(books).length > 1;      /* 책이 둘 이상인 날은 단추에 책 이름을 함께 적는다 */
    var pending = '', list = [];
    parts.forEach(function (pt, pi) {
      var bk = KTB.data[pt.b];
      if (!bk) { if (bk === undefined) ktbLoad(pt.b); pending += '<div class="tb-empty">' + esc(pt.b) + ' 본문 준비 중입니다</div>'; return; }
      for (var c = pt.c1; c <= pt.c2; c++) {
        var ch = bk.chapters && bk.chapters[String(c)];
        if (!ch) continue;
        list.push({ b: pt.b, c: c, ch: ch, showBook: multi && c === pt.c1, newBook: pi > 0 && c === pt.c1, key: tbChapKey(pt.b, c) });
      }
    });
    /* 고른 장 — 처음 열면 첫 장. 저장해 둔 장이 이 날 본문에 없으면 첫 장으로 돌아간다 */
    var sel = TB_SEL[n] || '', found = false, i;
    for (i = 0; i < list.length; i++) if (list[i].key === sel) found = true;
    if (!found) { sel = list.length ? list[0].key : ''; if (sel) TB_SEL[n] = sel; }
    var vb = tbvStats(n);        /* 절 체크 현황(그날 모든 장) */
    var lockMap = tbLockMap(list.map(function (x) { return x.key; }), vb.byKey, done);   /* 장 차례 잠금 */
    var tabs = '', body = pending, pager = '';
    if (list.length) {
      var selIdx = 0;
      for (i = 0; i < list.length; i++) if (list[i].key === sel) selIdx = i;
      /* 장 단추 줄 맨 앞에 「배경」 — 1장 앞에 같은 모습의 단추로(2027-01-01 목사님 지시) */
      var bgBtn = btlBgText(n) ? '<button type="button" class="tb-tab tb-tab-bg" data-act="btl-bg" data-day="' + n + '" aria-label="오늘 본문 배경 설명 보기"><span class="tb-tab-no">배경</span></button>' : '';
      tabs = '<div class="tb-tabsw"><div class="tb-tabs" role="group" aria-label="오늘 본문 장 선택">' + bgBtn + list.map(function (x) {
        var on = (x.key === sel);
        var full = !!(vb.byKey[x.key] && vb.byKey[x.key].full);      /* 그 장의 절을 다 채웠으면 작은 금빛 체크 */
        var locked = !!lockMap[x.key];                                /* 앞 장을 다 채우기 전엔 잠김 */
        return '<button type="button" class="tb-tab' + (on ? ' on' : '') + (full ? ' is-full' : '') + (locked ? ' is-locked' : '') + '" data-act="tb-tab" data-day="' + n + '" data-key="' + esc(x.key) + '"' +
          ' aria-pressed="' + (on ? 'true' : 'false') + '"' + (locked ? ' aria-disabled="true"' : '') + (multiBook ? ' aria-label="' + esc(x.b + ' ' + x.c + '장') + '"' : '') + '>' +
          (multiBook ? '<span class="tb-tab-bk">' + esc(x.b) + '</span>' : '') +
          '<span class="tb-tab-no">' + x.c + '장</span>' +
          '<span class="tb-tab-lk" aria-hidden="true">' + ico('lock', 10) + '</span></button>';
      }).join('') + '</div></div>';
      pager = '<div class="tb-pager">' +
        '<button type="button" class="tb-pg tb-pg-prev" data-act="tb-step" data-day="' + n + '" data-step="-1" aria-label="이전 장"' + (selIdx <= 0 ? ' disabled' : '') + '>' +
          ico('left', 16) + '<span>이전 장</span></button>' +
        '<span class="tb-pg-n" aria-live="polite">' + (selIdx + 1) + ' / ' + list.length + '</span>' +
        '<button type="button" class="tb-pg tb-pg-next" data-act="tb-step" data-day="' + n + '" data-step="1" aria-label="다음 장"' + (selIdx >= list.length - 1 ? ' disabled' : '') + '>' +
          '<span>다음 장</span>' + ico('right', 16) + '</button>' +
      '</div>';
      var vrnd = Math.min(3, Math.max(1, roundsOf(n)));
      body += list.map(function (x) {
        return ktbChapterHTML(x.c, x.ch, x.showBook, x.b, x.newBook, x.key, x.key === sel, n, done, vrnd);
      }).join('');
    }
    if (!body) body = '<div class="tb-empty">본문 준비 중입니다</div>';
    /* 2027-01-01 목사님 지시 — 본문 카드와 날짜 카드를 하나로 합친다.
       머리(DAY·날짜·제목·진행률 링) → 오늘 본문(듣기·유튜브) → 장 단추 줄 → 10줄 읽기 창 → 이전/다음 장 → 꼬리(읽었어요·나중에·연속·독수) */
    var later = !!S.later[n], readDay = isReadDay(n);
    /* 2027-01-01 목사님 지시 — 「DAY N | 날짜」 줄은 표지 위줄로 옮겼다. 히어로 카드는 제목·나무만 얇게 */
    var heroTop = '<div class="hero btl-hero tb-hero' + (done ? ' done-hero' : '') + '">' +
      '<div class="h-body"><div class="h-main"><div class="reading">' + heroReading(d) + '</div>' +
      '<div class="h-meta">' + heroMetaText(d) + ' <i></i> ' + esc(d.title) + '</div></div>' +
      btlTreeHTML(n) + '</div>' +
      '</div>';
    var rounds = readDay ? '<div class="rounds"><span class="rl">독수</span>' +
      [1, 2, 3].map(function (k) {
        return '<button class="rchip' + (roundsOf(n) === k ? ' on' : '') + '" data-act="set-round" data-day="' + n + '" data-n="' + k + '">' + k + '독</button>';
      }).join('') +
      (roundsOf(n) > 3 ? '<button class="rchip on" data-act="set-round" data-day="' + n + '" data-n="' + roundsOf(n) + '">' + roundsOf(n) + '독</button>' : '') +
      '<span class="rn">' + (roundsOf(n) > 1 ? roundsOf(n) + '독 · 그날 점수 ' + roundsOf(n) + '배' : '2독부터 그날 점수 2배') + '</span></div>' : '';
    return '<section class="card today-bible" id="todayBible" aria-label="오늘 본문" data-tbfs="' + tbFs() + '">' +
      heroTop +
      /* 2027-01-01 목사님 지시 — 「듣기」 한 줄을 따로 차지하지 않게, 장 탭 줄 바로 위 얇은 줄에
         듣기·오늘 본문 유튜브 보기·본문 글씨 3단계를 나란히 둔다 */
      '<div class="tb-tools">' +
        btlAudioBtnHTML(n) +
        '<a class="tb-yt" href="' + esc(btlYtHref(n)) + '" target="_blank" rel="noopener" aria-label="오늘 본문 유튜브 보기" title="오늘 본문 유튜브 보기">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.4 7.2v9.6l8.4-4.8z" fill="currentColor"/></svg><span>유튜브 보기</span></a>' +
        tbFsBarHTML() +
      '</div>' +
      tabs +
      '<div class="tb-body"><div class="tb-view"><div class="tb-read" id="tbRead">' + body + '</div></div>' + pager + '</div>' +
      '<div class="tb-foot">' +
        (vb.total > 0 ? '<div class="tb-prog' + (vb.all ? ' is-all' : '') + '" aria-live="polite">' +
          '<span class="tb-prog-lb">' + vb.lb + '</span>' +
          '<span class="tb-prog-n"><b>' + vb.read + '</b><span class="tb-prog-t">/' + vb.total + '절</span></span>' +
          '<span class="tb-prog-bar"><i style="width:' + Math.round(vb.read / vb.total * 100) + '%"></i></span>' +
        '</div>' : '') +
        '<div class="tb-frow">' +
        '<button class="' + tbvBtnSpec(n, vb).cls + ' tb-done" data-act="' + tbvBtnSpec(n, vb).act + '" data-day="' + n + '"' +
          (tbvBtnSpec(n, vb).aria ? ' aria-label="' + tbvBtnSpec(n, vb).aria + '"' : '') + '>' + ico(tbvBtnSpec(n, vb).ic, 18) + tbvBtnSpec(n, vb).label + '</button>' +
        '<button class="btn btn-ghost tb-later' + (later ? ' on' : '') + '" data-act="later" data-day="' + n + '">' + (later ? '보류 중' : '나중에') + '</button>' +
        '<div class="h-stat">' + fireIcon() + ' <b>' + streak() + '</b>일 연속</div>' +
      '</div>' + rounds + '</div>' +
      '</section>';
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
      var pp = planOf(num) || {};
      out.push({ n: num, wd: wdOf(s), md: dd.getDate(), st: dayState(num), ch: pp.chapters || 0, kind: pp.kind || 'read' });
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
    return S.feed.filter(function (m) { return +m.day === n; });
  }
  function myMedForDay(day) {
    var local = S.meds.filter(function (m) { return +m.day === day; })[0];
    if (local) return local;
    var mine = S.myMeds.filter(function (m) { return +m.day === day; })[0];
    if (mine) return mine;
    /* 같은 사람으로 묶인 다른 기기에서 남긴 공개 묵상 */
    return S.feed.filter(function (m) { return +m.day === day && isMyOwner(m.owner); })[0] || null;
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
    var mReads = S.plan.filter(function (p) { return parseISO(p.date).getMonth() + 1 === month && isReadDay(p.day); });
    var firstRead = mReads[0], lastRead = mReads[mReads.length - 1];
    var monthDone = 0, monthTotal = 0, monthCh = 0;
    S.plan.forEach(function (p) {
      if (parseISO(p.date).getMonth() + 1 !== month) return;
      monthTotal++; if (S.done[p.day]) { monthDone++; monthCh += p.chapters; }
    });
    var pad0 = parseISO(first.date).getDay();
    var monthMissed = S.plan.filter(function (p) {
      return parseISO(p.date).getMonth() + 1 === month && p.day < n && !S.done[p.day] && isReadDay(p.day);
    }).length;

    html += '<section class="card" style="padding:10px 11px 9px">' +
      '<div class="card-hd" style="margin-bottom:6px"><h3 style="font-size:13.5px">' + month + '월 · ' + esc(firstRead ? firstRead.label.split('–')[0] : first.label.split('–')[0]) + ' – ' + esc(lastRead ? lastRead.label.split('–').slice(-1)[0] : last.label.split('–').slice(-1)[0]) + '</h3>' +
      '<div class="right"><span class="chip gold" style="height:22px;font-size:11px"><i class="d"></i>완료 ' + monthDone + '</span>' +
      (monthMissed ? '<span class="chip clay" style="height:22px;font-size:11px"><i class="d"></i>밀림 ' + monthMissed + '</span>' : '') + '</div></div>' +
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
        '<div style="flex:1;min-width:0"><div style="font-size:11.6px;font-weight:750;color:#F2B69A;letter-spacing:-.02em">밀린 ' + missed.length + '일 · ' +
        esc(planOf(missed[0]).label.split('–')[0]) + (missed.length > 1 ? '–' + esc(planOf(missed[missed.length - 1]).label.split('–').slice(-1)[0]) : '') + '</div>' +
        '<div style="font-size:11px;color:#D8A88E;font-weight:620;margin-top:1px">' + missedCh + '장 · 약 ' + missedMin + '분이면 따라잡습니다</div></div>' +
        '<button class="btn btn-gold btn-sm" data-act="missed">모아 읽기</button></div>';
    }
    html += '</section>';

    // 이번 주
    var ws = weekDays(n).filter(function (x) { return x.n; });
    var weekLeft = ws.filter(function (x) { return !S.done[x.n]; }).reduce(function (a, x) { return a + planOf(x.n).chapters; }, 0);
    html += '<section class="card" style="padding:10px 12px 4px"><div class="card-hd" style="margin-bottom:2px"><h3 style="font-size:13.5px">이번 주</h3>' +
      '<div class="right"><span style="font-size:11px;color:#767F8E;font-weight:650">' + ws[0].md + '–' + ws[ws.length - 1].md + '일 · ' + weekLeft + '장 남음</span></div></div>' +
      '<div class="rowlist">' + ws.map(function (x) {
        var p = planOf(x.n), st = dayState(x.n);
        var state = st === 'done' ? '<div class="state ok">' + ico('check', 13) + '완료</div>' :
          st === 'today' ? '<div class="state now">오늘</div>' :
            st === 'later' ? '<div class="state" style="color:#D9BB7E">보류</div>' :
              st === 'miss' ? '<div class="state miss">밀림</div>' : '<div class="state" style="color:#98A0AC">예정</div>';
        return '<div class="row" data-act="day-open" data-day="' + x.n + '"><div class="dt" style="width:34px"><b style="font-size:12.5px">' + parseISO(p.date).getDate() + '</b><span>' + p.wd + '</span></div>' +
          '<div class="rng' + (st === 'miss' ? ' over' : '') + '"><b>' + esc(p.label) + '</b><span>' + (p.chapters ? p.chapters + '장 · ' : '') + esc(p.title) + '</span></div>' + state + '</div>';
      }).join('') + '</div></section>';

    // 다음 달 안내
    var nextMonth = month < 12 ? S.plan.filter(function (p) { return parseISO(p.date).getMonth() + 1 === month + 1; }) : [];
    var next = nextMonth.filter(function (p) { return isReadDay(p.day); })[0] || nextMonth[0] || null;
    if (next) {
      html += '<div class="strip" style="padding:9px 12px"><div class="st-txt"><b>' + (month + 1) + '월은 ' + esc(next.label.split('–')[0]) + '부터입니다</b>' +
        '<span>' + (month + 1) + '월 1일 · ' + esc(next.label) + '</span></div></div>';
    }
    return html;
  }

  /* ---------------------------------------------------------------- 묵상 */
  function viewFeed() {
    var n = curDay(), d = planOf(n);
    var all = S.feed.slice().sort(function (a, b) { return (a.at || '') < (b.at || '') ? 1 : -1; });
    var today = all.filter(function (m) { return +m.day === n; });
    var base = today.length ? today : all;
    var list = base.filter(function (m) {
      if (S.filter === 'amen') return !!S.amens[m.id];
      if (S.filter === 'mine') return isMyOwner(m.owner);
      if (S.filter === 'comment') return S.comments.some(function (c) { return c.medId === m.id; });
      return true;
    });
    var aN = 0;
    base.forEach(function (m) { aN += amenCount(m.id); });

    var html = '<section class="card" style="padding:11px 14px 10px;background:linear-gradient(160deg,#12253F,#0A1626);border-color:rgba(230,204,149,.28)">' +
      '<div style="display:flex;align-items:flex-end;gap:12px"><div style="flex:1;min-width:0">' +
      '<div class="kicker" style="color:#C9B98F;font-size:11px"><span class="bar" style="background:#C9B98F"></span>오늘의 묵상</div>' +
      '<div style="font-family:var(--serif);font-size:20px;font-weight:700;color:#FFFCF3;letter-spacing:-.035em;line-height:1.22;margin-top:4px">' + esc(d.label) + (isReadDay(n) ? '을 읽고' : ' 묵상') + '</div>' +
      '<div style="font-size:11px;color:#A9B7C9;font-weight:600;margin-top:3px">' + d.md + ' ' + d.wd + '요일 · ' +
      memberList().length + '명 중 ' + todayReaders().length + '명 참여</div></div>' +
      '<div style="text-align:right;flex:0 0 auto;padding-bottom:2px"><div style="font-family:var(--serif);font-size:26px;font-weight:700;color:#E6CC95;line-height:1;letter-spacing:-.03em">' + today.length + '</div>' +
      '<div style="font-size:11px;color:#93A3B8;font-weight:650;letter-spacing:.04em;margin-top:3px">아멘 ' + aN + '</div></div></div></section>';

    var filters = [['all', '전체', base.length], ['amen', '아멘한 글', base.filter(function (m) { return S.amens[m.id]; }).length],
      ['mine', '내 묵상', base.filter(function (m) { return isMyOwner(m.owner); }).length],
      ['comment', '댓글 단 글', base.filter(function (m) { return S.comments.some(function (c) { return c.medId === m.id; }); }).length]];
    html += '<div class="hscroll">' + filters.map(function (f) {
      return '<button class="tabchip' + (S.filter === f[0] ? ' on' : '') + '" data-act="filter" data-f="' + f[0] + '">' + f[1] + '<span class="n">' + f[2] + '</span></button>';
    }).join('') + '</div>';

    if (!list.length) {
      html += '<div class="empty">' + ico('feed', 22) + '<b>' + (today.length ? '조건에 맞는 묵상이 없습니다' : '아직 오늘 올라온 묵상이 없습니다') + '</b>' +
        '<span>첫 번째 묵상을 남겨 보세요. 저장하면 이 방의 모든 사람이 함께 읽습니다.</span>' +
        '<button class="btn btn-gold btn-sm" style="margin-top:4px" data-act="tab" data-tab="today">오늘 묵상 쓰기</button></div>';
    }

    list.forEach(function (m) {
      var mine = isMyOwner(m.owner);
      var amen = !!S.amens[m.id], cnt = amenCount(m.id);
      var cmts = commentsFor(m.id);
      var open = S.commentOpen === m.id;
      var p = planOf(+m.day);
      html += '<section class="card feed" style="padding:11px 13px 9px"><div class="feed-hd">' +
        '<div class="av ' + avClass(m.owner || m.name) + '" style="margin:0;width:32px;height:32px">' + esc(firstName(m.name)) + '</div>' +
        '<div class="who"><b>' + esc(m.name || '성도') + (mine ? '<span class="selfmark">(나)</span>' : '') + '</b>' +
        '<span>' + esc(whoMeta(m)) + ' · ' + fmtTime(m.at) + '</span></div>' +
        '<span class="rngchip">' + esc(p ? p.label : '') + '</span></div>' +
        '<p>' + esc(m.text) + '</p>' +
            /* 2027-01-01 목사님 지시 — 해시태그는 화면에 보이지 않는다(저장된 값은 그대로) */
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

    if (S.feed.length > today.length && today.length) {
      html += '<button class="btn btn-line" style="width:100%;height:34px;background:rgba(255,255,255,.07)" data-act="feed-all">' +
        (S.feedAll ? '오늘 묵상만 보기' : '지난 묵상 ' + (all.length - today.length) + '편 더 보기') + '</button>';
      if (S.feedAll) {
        all.filter(function (m) { return +m.day !== n; }).slice(0, 40).forEach(function (m) {
          var p2 = planOf(+m.day);
          html += '<section class="card feed" style="padding:10px 13px 8px;opacity:.96"><div class="feed-hd">' +
            '<div class="av ' + avClass(m.owner || m.name) + '" style="margin:0;width:28px;height:28px;font-size:10px">' + esc(firstName(m.name)) + '</div>' +
            '<div class="who"><b>' + esc(m.name) + '</b><span>' + esc(isChallenge() ? whoMeta(m) : (m.dept || '')) + ' · ' + fmtTime(m.at) + '</span></div>' +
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
      '<span class="chip gold" style="height:22px;font-size:11px"><i class="d"></i>오늘 ' + todayN + '명</span>' +
      '<span style="font-size:11px;color:#767F8E;font-weight:650">' + rows.length + '명</span></div></div>' +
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

  /* ---------------------------------------------------------------- 성경 일독 챌린지 리더보드 */
  function challengeBoard(limit) {
    var list = memberList().map(function (m) {
      var sc = scoresOfMember(m);
      return { id: m.id, name: m.name, dept: m.dept || '', role: m.role || '', sex: m.sex || '', ageBand: m.ageBand || '', avatar: m.avatar || '', me: !!m.me,
        days: doneCountOf(m), ch: chaptersOfMember(m), done1: doneCountOf(m) >= readDaysTotal(),
        read: +sc.read || 0, med: +sc.med || 0, talk: +sc.talk || 0, cheer: +sc.cheer || 0, quiz: +sc.quiz || 0, total: +sc.total || 0 };
    });
    /* 2026-12-25 목사님 지시 — 1독을 마친 사람이 맨 위. 중간에 그친 사람이 완주자보다 위에 오지 않는다 */
    list.sort(function (a, b) {
      if (a.done1 !== b.done1) return a.done1 ? -1 : 1;
      return b.total - a.total || lastDoneAt(a) - lastDoneAt(b) || b.days - a.days || String(a.name).localeCompare(String(b.name));
    });
    return list.slice(0, limit || 10);
  }
  /* 2027-01-01 목사님 지시 — 남의 순위 목록은 빼고, 내 기록에 내 순위만 한 줄로 */
  function myRankHTML() {
    var all = challengeBoard(Math.max(1, memberList().length)), rk = 0;
    for (var i = 0; i < all.length; i++) if (all[i].me) { rk = i + 1; break; }
    if (!rk) return '';
    return '<div class="p-rank">내 순위 <b>' + rk + '위</b> · 함께 읽는 사람 ' + all.length + '명 중</div>';
  }
  /* 2026-12-25 목사님 지시 — 함께 탭은 리더보드가 아니라 함께 걷는 사람들 소개.
     순위 번호·총점 없이 이름과 소개, 읽기·묵상·나눔·퀴즈·응원, 이모지 응원 버튼만 보여 준다. */
  function cheerBarHTML(m) {
    var got = cheersGot(m.id);
    if (m.me) return '';
    var sent = cheerSentToday();
    return '<div class="cheer-bar">' + CHEER_EMOJI.map(function (e) {
      return '<button class="cheer-btn' + (sent ? ' is-locked' : '') + '" data-act="cheer-emoji" data-who="' + esc(m.id) + '" data-emoji="' + e + '" aria-label="응원 보내기">' + e + '</button>';
    }).join('') + (got.total ? '<span class="cheer-got">받은 ' + got.total + '</span>' : '') + '</div>';
  }
  function challengeMemberRowHTML(m) {
    var got = cheersGot(m.id);
    return '<li class="ob-row mem">' +
      '<div class="rk-top">' +
      avBox(m) +
      '<span class="nm"><b>' + esc(m.name) + (m.me ? '<span class="selfmark">(나)</span>' : '') + '</b>' +
      '<span>' + esc(whoMeta(m)) + ' · ' + m.days + '일 · ' + m.ch + '장</span></span></div>' +
      '<div class="mem-chips">' +
      '<span class="mchip br">읽기 <b>' + obNum1(m.read) + '</b></span>' +
      '<span class="mchip bm">묵상 <b>' + obNum1(m.med) + '</b></span>' +
      '<span class="mchip bt">나눔 <b>' + obNum1(m.talk) + '</b></span>' +
      '<span class="mchip bq">퀴즈 <b>' + obNum1(m.quiz) + '</b></span>' +
      '<span class="mchip bc">응원 <b>' + obNum1(m.cheer) + '</b></span>' +
      '</div>' + cheerBarHTML(m) + '</li>';
  }
  function challengeMemberCardHTML() {
    var list = challengeBoard(Math.max(1, memberList().length));
    var html = '<section class="card ch-board ch-people"><div class="card-hd"><h3>함께하는 사람들</h3>' +
      '<div class="right"><span style="font-size:11px;color:#767F8E;font-weight:650">' + list.length + '명</span></div></div>';
    if (!list.length) html += '<div class="ob-empty">아직 함께하는 사람이 없습니다.</div>';
    else {
      /* 2026-12-25 목사님 지시 — 함께하는 사람들도 한 번에 4명씩, 옆으로 넘겨 본다 */
      var pages = [];
      for (var i = 0; i < list.length; i += 4) pages.push(list.slice(i, i + 4));
      html += '<div class="mem-pager" id="memPager">' + pages.map(function (pg) {
        return '<div class="mem-page"><ol class="ob-rank">' + pg.map(function (m) { return challengeMemberRowHTML(m); }).join('') + '</ol></div>';
      }).join('') + '</div>' +
      (pages.length > 1 ? '<div class="mem-nav"><button class="mem-arw" data-act="mem-prev" aria-label="이전">‹</button>' +
        '<div class="mem-dots">' + pages.map(function (_, j) { return '<i class="mem-dot' + (j === 0 ? ' on' : '') + '"></i>'; }).join('') + '</div>' +
        '<button class="mem-arw" data-act="mem-next" aria-label="다음">›</button></div>' : '') +
      '<div class="ob-hint">초교파 누구나 함께합니다 · 지금 함께 걷는 ' + list.length + '명</div>';
    }
    return html + '</section>';
  }
  function challengePodiumHTML(list) {
    /* 2026-12-25 목사님 지시 — 리더보드는 번호와 이름만 한 줄로. 성(姓) 동그라미·점수·세부 칸 없이 가장 짧게 */
    return '<div class="pod-row">' + list.map(function (m, i) {
      var rk = i + 1;
      return '<div class="pod rk' + rk + '"><span class="rk-b">' + rk + '</span>' +
        '<span class="pod-nm"><b>' + esc(m.name) + (m.me ? '<span class="selfmark">(나)</span>' : '') + '</b></span></div>';
    }).join('') + '</div>';
  }
  function challengeRowHTML(m, rk) {
    var cls = rk >= 1 && rk <= 3 ? ' rk' + rk : '';
    return '<li class="ob-row' + cls + '">' +
      '<div class="rk-top">' + (rk ? '<span class="rk-b">' + rk + '</span>' : '') +
      avBox(m) +
      '<span class="nm"><b>' + esc(m.name) + (m.me ? '<span class="selfmark">(나)</span>' : '') + '</b>' +
      '<span>' + esc(whoMeta(m)) + ' · ' + m.days + '일 · ' + m.ch + '장</span></span>' +
      '<span class="tot"><b>' + obNum1(m.total) + '</b><small>점</small></span></div>' +
      '<div class="ob-bars five">' +
      '<div class="bcol br"><span class="bl">읽기 <b>' + obNum1(m.read) + '</b></span><i><b style="width:' + obPct(m.read, SCORE.read) + '"></b></i></div>' +
      '<div class="bcol bm"><span class="bl">묵상 <b>' + obNum1(m.med) + '</b></span><i><b style="width:' + obPct(m.med, SCORE.med) + '"></b></i></div>' +
      '<div class="bcol bt"><span class="bl">나눔 <b>' + obNum1(m.talk) + '</b></span><i><b style="width:' + obPct(m.talk, SCORE.talk) + '"></b></i></div>' +
      '<div class="bcol bc"><span class="bl">응원 <b>' + obNum1(m.cheer) + '</b></span><i><b style="width:' + obPct(m.cheer, SCORE.cheer) + '"></b></i></div>' +
      '<div class="bcol bq"><span class="bl">퀴즈 <b>' + obNum1(m.quiz) + '</b></span><i><b style="width:' + obPct(m.quiz, SCORE.quiz) + '"></b></i></div>' +
      '</div></li>';
  }
  function challengeBoardCardHTML(limit, opts) {
    /* 2026-12-24 목사님 지시 — 챌린지 방 리더보드는 상위 3명(1·2·3)만 보여 준다
       2026-12-25 목사님 지시 — 함께 탭은 모든 참여자를 순위 번호 없이 다 보여 준다(opts.all) */
    opts = opts || {};
    var all = !!opts.all;
    var lim = all ? Math.max(1, memberList().length) : (isChallenge() ? 3 : (limit || 10));
    var list = challengeBoard(lim);
    var html = '<section class="card ch-board"><div class="card-hd"><h3>' + (opts.title || '성경 일독 챌린지 리더보드') + '</h3>' +
      '<div class="right">' + (all
        ? '<span style="font-size:11px;color:#767F8E;font-weight:650">' + list.length + '명</span>'
        : '<span class="chip gold" style="height:22px;font-size:11px"><i class="d"></i>상위 ' + lim + '명</span>') + '</div></div>' +
      '';
    if (!list.length) {
      html += '<div class="ob-empty">아직 리더보드가 비어 있습니다. 이름을 적고 첫 걸음을 내디뎌 보세요.</div>';
    } else {
      html += all ? '<ol class="ob-rank">' + list.map(function (m) { return challengeRowHTML(m, 0); }).join('') + '</ol>' : challengePodiumHTML(list);
      html += '<div class="ob-hint">' + (all ? '초교파 누구나 함께합니다 · 지금 함께 걷는 ' + list.length + '명' : (list.length < 3 ? '초교파 누구나 함께합니다 · 참여할수록 리더보드가 채워집니다' : '초교파 누구나 함께합니다 · 매일 점수가 쌓입니다')) + '</div>';
    }
    return html + '</section>';
  }

  /* ---------------------------------------------------------------- 이야기(채팅) — 챌린지 방 전용 */
  /* 공지 — 최신순. 방 문서 notices 배열(관리자 화면에서만 씀) */
  function noticeList() {
    return (S.notices || []).filter(function (n) { return n && (n.text || n.title); }).slice()
      .sort(function (a, b) { return String(a.createdAt || '') < String(b.createdAt || '') ? 1 : -1; });
  }
  function fmtNoticeDate(t) {
    var d = new Date(t); if (isNaN(d)) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }
  /* 이야기 탭 맨 위에 고정되는 공지 영역 — 공지가 없으면 영역 자체를 숨긴다 */
  function viewNotices() {
    var list = noticeList();
    if (!list.length) return '';
    var lat = list[0], rest = list.slice(1);
    var html = '<section class="notice-card" id="noticeCard" aria-label="공지">' +
      '<div class="notice-hd"><span class="notice-badge">공지</span><span class="notice-date">' + esc(fmtNoticeDate(lat.createdAt)) + '</span></div>' +
      (lat.title ? '<div class="notice-title">' + esc(lat.title) + '</div>' : '') +
      '<div class="notice-text">' + esc(lat.text || '') + '</div>';
    if (rest.length) {
      if (S.noticesOpen) {
        html += '<div class="notice-old">' + rest.map(function (n) {
          return '<div class="notice-oi"><div class="notice-oh"><b>' + esc(n.title || '공지') + '</b><span>' + esc(fmtNoticeDate(n.createdAt)) + '</span></div>' +
            '<div class="notice-ot">' + esc(n.text || '') + '</div></div>';
        }).join('') + '</div>';
      }
      html += '<button class="notice-more" data-act="notice-more" aria-expanded="' + (S.noticesOpen ? 'true' : 'false') + '">' +
        (S.noticesOpen ? '지난 공지 접기 ▴' : '지난 공지 ' + rest.length + '개 보기 ▾') + '</button>';
    }
    return html + '</section>';
  }
  function talkCommentsOf(chatId) {
    return (S.talkComments || []).filter(function (c) { return c && c.chatId === chatId; })
      .sort(function (a, b) { return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1; });
  }
  function talkCommentItem(c) {
    var mine = !!(FB.uid && c.uid === FB.uid);
    return '<div class="talk-msg' + (mine ? ' mine' : '') + '">' +
      '<div class="av ' + avClass(c.uid || c.name) + '">' + esc(firstName(c.name)) + '</div>' +
      '<div class="tm-b"><div class="tm-h"><b>' + esc(c.name || '성도') + (mine ? '<span class="selfmark">(나)</span>' : '') + '</b>' +
      '<span class="tm-t">' + esc(fmtTime(c.createdAt)) + '</span>' +
      (mine ? '<button class="tm-del" data-act="tcmt-del" data-id="' + esc(c.id) + '" aria-label="내 댓글 지우기">' + ico('close', 11) + '</button>' : '') +
      '</div><div class="tm-x">' + esc(c.text || '') + '</div></div></div>';
  }
  function talkCommentsSheetHTML(chatId) {
    var m = (S.chat || []).filter(function (x) { return x.id === chatId; })[0];
    if (!m) {
      return '<div class="sh-top"><div><h2>댓글</h2><p>이야기를 찾을 수 없습니다.</p></div>' +
        '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>';
    }
    var list = talkCommentsOf(chatId);
    return '<div class="sh-top"><div><h2>댓글 <span class="tcmt-n">' + list.length + '</span></h2>' +
      '<p>‘' + esc(m.name || '성도') + '’ 님의 이야기에 남긴 댓글입니다. 서로 존중하며 나눠 주세요.</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="sheet-note tcmt-parent"><b>' + esc(m.name || '성도') + '</b> · ' + esc(fmtTime(m.createdAt)) + '<br>' + esc(m.text || '') + '</div>' +
      '<div class="tcmt-list" id="tcmtList">' +
      (list.length ? list.map(talkCommentItem).join('') : '<div class="tcmt-empty">아직 댓글이 없습니다. 첫 댓글을 남겨 보세요.</div>') +
      '</div>' +
      '<div class="talk-form tcmt-form">' +
      '<textarea class="inp talk-inp" id="tcmtText" data-act="tcmt-input" data-chat="' + esc(chatId) + '" maxlength="300" rows="2" placeholder="이 이야기에 짧은 댓글을 남겨 주세요">' + esc(S.commentDraft || '') + '</textarea>' +
      '<div class="talk-foot"><span class="talk-cnt" id="tcmtCnt">' + String(S.commentDraft || '').length + '/300</span>' +
      '<span class="talk-tip">댓글은 나눔 점수에 들어가지 않습니다</span>' +
      '<button class="btn btn-gold btn-sm" data-act="tcmt-send" data-id="' + esc(chatId) + '">댓글 남기기</button></div>' +
      '</div></div>';
  }
  /* 댓글 시트가 열려 있을 때 실시간 스냅샷을 반영한다(쓰던 글은 S.commentDraft 로 유지) */
  function refreshCommentSheet() {
    if (S.sheet !== 'talk-comments' || !S.commentOn) return;
    var s = $('#sheet'); if (!s) return;
    var ae = document.activeElement, typing = !!(ae && ae.id === 'tcmtText');
    var pos = typing ? ae.selectionStart : null;
    var listEl = $('#tcmtList');
    var wasBottom = listEl ? (listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 30) : true;
    s.innerHTML = talkCommentsSheetHTML(S.commentOn);
    var l2 = $('#tcmtList'); if (l2 && (wasBottom || !typing)) l2.scrollTop = l2.scrollHeight;
    if (typing) { var inp = $('#tcmtText'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) {} } }
  }
  function sheetTalkComments(chatId) {
    if (!isChallenge() || !chatId) return;
    var m = (S.chat || []).filter(function (x) { return x.id === chatId; })[0];
    if (!m) { toast('이야기를 찾을 수 없습니다'); return; }
    S.commentOn = chatId; S.commentDraft = '';
    openSheet(talkCommentsSheetHTML(chatId), { name: 'talk-comments' });
    var l = $('#tcmtList'); if (l) l.scrollTop = l.scrollHeight;
  }
  function sendTalkComment(chatId) {
    if (!isChallenge()) return;
    var el = $('#tcmtText');
    var text = String(el ? el.value : (S.commentDraft || '')).replace(/\s+$/, '').trim();
    if (!text) { toast('댓글을 적어 주세요'); if (el) el.focus(); return; }
    if (text.length > 300) { toast('댓글은 300자까지 적을 수 있습니다'); return; }
    if (Date.now() - (S.commentSentAt || 0) < 2000) { toast('잠시 뒤에 다시 보내 주세요'); return; }
    if (!FB.ready || !FB.uid) { toast('지금은 연결되지 않아 보내지 못했습니다'); return; }
    var parent = (S.chat || []).filter(function (x) { return x.id === chatId; })[0];
    if (!parent) { toast('원래 이야기를 찾을 수 없습니다'); return; }
    S.commentSentAt = Date.now();
    var now = new Date().toISOString();
    FB.db.collection('bible2027/' + S.room + '/talkcomments').add({
      chatId: chatId, name: S.me.name || '', text: text, createdAt: now, uid: FB.uid
    }).then(function () {
      S.commentDraft = '';
      var e2 = $('#tcmtText'); if (e2) e2.value = '';
      var c2 = $('#tcmtCnt'); if (c2) c2.textContent = '0/300';
      toast('댓글을 남겼습니다', true);
      scheduleRender();
    }).catch(function (err) {
      S.commentSentAt = 0;
      var code = String((err && (err.code || err.message)) || '');
      toast('댓글을 올리지 못했습니다' + (/permission|insufficient/i.test(code) ? ' · 권한을 확인해 주세요' : ''));
    });
  }
  function deleteTalkComment(id) {
    if (!FB.ready || !FB.uid || !isChallenge() || !id) return;
    FB.db.doc('bible2027/' + S.room + '/talkcomments/' + id).delete().then(function () {
      toast('댓글을 지웠습니다'); scheduleRender();
    }).catch(function () { toast('댓글을 지우지 못했습니다'); });
  }

  function viewTalk() {
    if (!isChallenge()) return '';
    var list = S.chat || [];
    /* 글마다 댓글 수 — talkcomments 를 chatId 로 묶어 센다 */
    var cByChat = {};
    (S.talkComments || []).forEach(function (c) { if (c && c.chatId) (cByChat[c.chatId] = cByChat[c.chatId] || []).push(c); });
    var html = viewNotices();
    html += '<section class="talk-hero"><div class="th-ico">' + ico('talk', 20) + '</div>' +
      '<div><h2>함께 나누는 이야기</h2><p>서로 존중하며 나눠 주세요.</p></div>' +
      '<span class="th-n">' + list.length + '개</span></section>';
    html += '<section class="card talk-card"><div class="talk-list" id="talkList">';
    if (!S.chatLoaded && !list.length) {
      html += '<div class="talk-empty">이야기를 불러오는 중입니다…</div>';
    } else if (!list.length) {
      html += '<div class="talk-empty">아직 이야기가 없습니다.<br>첫 이야기를 남겨 보세요.</div>';
    } else {
      html += list.map(function (m) {
        var mine = !!(FB.uid && m.uid === FB.uid);
        var cnum = (cByChat[m.id] || []).length;
        return '<div class="talk-msg' + (mine ? ' mine' : '') + '">' +
          '<div class="av ' + avClass(m.uid || m.name) + '">' + esc(firstName(m.name)) + '</div>' +
          '<div class="tm-b"><div class="tm-h"><b>' + esc(m.name || '성도') + (mine ? '<span class="selfmark">(나)</span>' : '') + '</b>' +
          '<span class="tm-t">' + esc(fmtTime(m.createdAt)) + '</span>' +
          (mine ? '<button class="tm-del" data-act="talk-del" data-id="' + esc(m.id) + '" aria-label="내 이야기 지우기">' + ico('close', 11) + '</button>' : '') +
          '</div><div class="tm-x">' + esc(m.text || '') + '</div>' +
          '<div class="tm-cf"><button class="tm-cbtn" data-act="talk-cmt" data-id="' + esc(m.id) + '" aria-label="댓글">' + ico('cmt', 12) +
          '<span>댓글' + (cnum ? ' <b>' + cnum + '</b>' : '') + '</span></button></div>' +
          '</div></div>';
      }).join('');
    }
    html += '</div>' +
      '<div class="talk-form">' +
      '<textarea class="inp talk-inp" id="talkText" data-focus="talkText" data-act="talk-input" maxlength="300" rows="2" placeholder="서로를 세워 주는 한마디를 남겨 주세요">' + esc(S.talkDraft || '') + '</textarea>' +
      '<div class="talk-foot"><span class="talk-cnt" id="talkCnt">' + String(S.talkDraft || '').length + '/300</span>' +
      '<span class="talk-tip">오늘 첫 글은 나눔 점수에 들어갑니다</span>' +
      '<button class="btn btn-gold btn-sm" data-act="talk-send">보내기</button></div>' +
      '</div></section>';
    return html;
  }
  function sheetTalkDel(id) {
    var m = (S.chat || []).filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    openSheet('<div class="sh-top"><div><h2>이야기 지우기</h2><p>내가 남긴 이야기를 지웁니다.</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="sheet-note">' + esc(m.name || '') + ' · ' + esc(fmtTime(m.createdAt)) + '<br>' + esc(m.text || '') + '</div></div>' +
      '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
      '<button class="btn" style="background:rgba(224,138,98,.16);border:1px solid rgba(224,138,98,.45);color:#F2B69A" data-act="talk-del-ok" data-id="' + esc(id) + '">지우기</button></div>');
  }
  function deleteTalk(id) {
    if (!FB.ready || !FB.uid || !isChallenge()) return;
    FB.db.doc('bible2027/' + S.room + '/chat/' + id).delete().then(function () {
      /* 이 이야기에 달린 댓글도 함께 지운다(남을 댓글이 고아로 남지 않게) */
      talkCommentsOf(id).forEach(function (c) {
        FB.db.doc('bible2027/' + S.room + '/talkcomments/' + c.id).delete().catch(function () {});
      });
      if (S.commentOn === id) closeSheet();
      toast('이야기를 지웠습니다'); scheduleRender();
    }).catch(function () { toast('이야기를 지우지 못했습니다'); });
  }
  /* 이야기 보내기 — 300자 제한 · 2초 연속 전송 막기 · 빈 글 막기 · 하루 첫 글 1건만 나눔 점수 */
  function sendTalk() {
    if (!isChallenge()) return;
    var el = $('#talkText');
    var text = String(el ? el.value : (S.talkDraft || '')).replace(/\s+$/, '').trim();
    if (!text) { toast('나눌 이야기를 적어 주세요'); if (el) el.focus(); return; }
    if (text.length > 300) { toast('한 글은 300자까지 적을 수 있습니다'); return; }
    if (Date.now() - (S.talkSentAt || 0) < 2000) { toast('잠시 뒤에 다시 보내 주세요'); return; }
    if (!FB.ready || !FB.uid) { toast('지금은 연결되지 않아 보내지 못했습니다'); return; }
    S.talkSentAt = Date.now();
    var now = new Date().toISOString();
    FB.db.collection('bible2027/' + S.room + '/chat').add({
      name: S.me.name || '', text: text, createdAt: now, uid: FB.uid
    }).then(function () {
      S.talkDraft = '';
      var e2 = $('#talkText'); if (e2) e2.value = '';
      var day = curDay();
      if (!S.talkDays[day]) {
        S.talkDays[day] = now;
        saveLocal(); pushMine();
        toast('이야기를 남겼습니다 · 오늘 첫 글 나눔 +' + scoreText(BQ.P.PER_DAY_TALK * roundsOf(day)) + '점', true);
      } else {
        toast('이야기를 남겼습니다', true);
      }
      scheduleRender();
      var tl = $('#talkList'); if (tl) tl.scrollTop = tl.scrollHeight;
    }).catch(function (err) {
      S.talkSentAt = 0;
      var code = String((err && (err.code || err.message)) || '');
      toast('이야기를 올리지 못했습니다' + (/permission|insufficient/i.test(code) ? ' · 권한을 확인해 주세요' : ''));
    });
  }

  /* ---------------------------------------------------------------- 함께 */
  /* 2026-12-25 — 함께하는 사람들 4명씩 옆으로 넘기기 */
  function memPager() { return document.getElementById('memPager'); }
  function memSetDot() {
    var w = memPager(); if (!w) return;
    var i = Math.round(w.scrollLeft / Math.max(1, w.clientWidth));
    var ds = w.parentNode.querySelectorAll('.mem-dot');
    for (var k = 0; k < ds.length; k++) ds[k].classList.toggle('on', k === i);
    var pv = w.parentNode.querySelector('.mem-arw[data-act="mem-prev"]'), nx = w.parentNode.querySelector('.mem-arw[data-act="mem-next"]');
    if (pv) pv.disabled = i <= 0;
    if (nx) nx.disabled = i >= ds.length - 1;
  }
  function memPage(dir) {
    var w = memPager(); if (!w) return;
    w.scrollBy({ left: dir * w.clientWidth, behavior: 'smooth' });
    setTimeout(memSetDot, 260);
  }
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
      return scoresOfMember(b).total - scoresOfMember(a).total || lastDoneAt(a) - lastDoneAt(b) || doneCountOf(b) - doneCountOf(a) || a.name.localeCompare(b.name);
    });

    var html = '<section class="hero" style="padding:11px 15px 11px">' +
      '<div class="h-top" style="margin-bottom:7px"><span class="day-tag">TOGETHER</span><span class="h-date">최근 7일 · ' + planOf(Math.max(1, n - 6)).md + '–' + planOf(n).md + '</span></div>' +
      '<div style="display:flex;align-items:flex-end;gap:12px"><div style="flex:1;min-width:0">' +
      '<div style="font-family:var(--serif);font-size:33px;font-weight:700;color:#FFFDF6;line-height:1;letter-spacing:-.04em">' + rate +
      '<em style="font-style:normal;font-size:16px;color:#E6CC95;margin-left:2px">%</em></div>' +
      '<div style="font-size:11px;color:#AEBACB;font-weight:600;margin-top:5px">우리 공동체 최근 7일 완료율</div></div>' +
      '<div style="text-align:right"><div style="font-size:11px;color:#93A3B8;font-weight:640;letter-spacing:.04em">오늘 참여</div>' +
      '<div style="font-family:var(--serif);font-size:17px;color:#F3E5BE;font-weight:700;margin-top:2px">' + readers.length +
      ' <span style="font-size:11px;color:#93A3B8;font-family:var(--sans);font-weight:650">/ ' + totalToday + '명</span></div></div></div>' +
      '<div style="margin-top:10px;height:6px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden">' +
      '<div style="width:' + rate + '%;height:100%;border-radius:3px;background:linear-gradient(90deg,#E6CC95,#C6A052 70%,#A8823A)"></div></div>' +
      '<div style="display:flex;gap:13px;margin-top:9px;font-size:11px;color:#A9B7C9;font-weight:620">' +
      '<span>함께 읽은 장 <b style="color:#F3E5BE">' + communityChapters().toLocaleString('ko-KR') + '장</b></span>' +
      '<span>최장 연속 <b style="color:#F3E5BE">' + maxStreakAll() + '일</b></span>' +
      '<span style="margin-left:auto">오늘 완료 <b style="color:#F3E5BE">' + readers.length + '명</b></span></div></section>';

    /* 2026-12-25 목사님 지시 — 함께하는 사람이 늘어나도 묻히지 않게 「함께 응원합니다」를 맨 위로 */
    var cheerCard = '<section class="card cheer-banner" style="padding:11px 12px 10px;background:linear-gradient(110deg,rgba(216,179,106,.16),rgba(216,179,106,.06))">' +
      '<div style="display:flex;gap:10px;align-items:center">' +
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#D8B36A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="flex:0 0 auto">' + ICON.heart + '</svg>' +
      '<div style="flex:1"><div style="font-family:var(--serif);font-size:13px;font-weight:700;color:var(--navy-ink);letter-spacing:-.02em">' + (isChallenge() ? '함께 응원합니다' : '순위를 매기지 않습니다') + '</div>' +
      '<div class="cheer-sub" style="font-size:11.2px;line-height:1.55;color:#D9D3C4;margin-top:2px">' + (isChallenge() ? '리더보드 위에서도, 아래에서도 같은 말씀 앞에 함께 서 있습니다. 서로 응원해 주세요.' : '앞선 사람과 뒤처진 사람이 아니라, 같은 말씀 앞에 함께 서 있는 사람들입니다.') + '</div></div>' +
      '<button class="btn btn-gold btn-sm" style="flex:0 0 auto" data-act="cheer-all">응원 보내기</button></div></section>';
    /* 2026-12-25 목사님 지시 — 함께 탭 맨 위에 순위 기준 공지 */
    if (isChallenge()) html += '<section class="card ch-notice">' +
      '<div class="ntc-hd"><span class="ntc-tag">공지</span><span class="ntc-t">순위는 이렇게 정해집니다</span></div>' +
      '<div class="ntc-body">' +
      '<p><b>1등·2등·3등은 이 순서로 갈립니다.</b> 먼저 1독을 끝까지 마친 분이 위에 오릅니다. 그다음은 점수가 높은 순서예요. 읽기 900점, 묵상 150점, 나눔 50점, 응원 195점, 퀴즈 205점으로 1독 1,500점이고, 1독을 완주하면 보너스 1,000점이 더해집니다. 묵상·나눔은 하루 한 번, 응원은 하루 한 명에게 보내면 0.25점·한 명에게 받으면 0.5점만 점수가 쌓입니다.</p>' +
      '<p>점수가 같으면 그 점수를 먼저 올린 분, 그것도 같으면 완료한 날이 많은 분, 그래도 같으면 이름 순서로 순위가 정해집니다.</p>' +
      '</div>' +
      '</section>';
    if (isChallenge()) html += cheerCard;
    /* 2026-12-25 목사님 지시 — 함께 탭은 모든 참여자를 순위 번호 없이 다 보여 준다 */
    if (isChallenge()) html += challengeMemberCardHTML();

    html += '<section class="card" style="padding:11px 12px 10px"><div class="card-hd" style="margin-bottom:7px"><h3 style="font-size:13.5px">완료 일수 분포</h3>' +
      '<div class="right"><span style="font-size:11px;color:#767F8E;font-weight:650">' + members.length + '명 · 순위 아님</span></div></div><div class="dist">' +
      buckets.map(function (b) {
        var max = Math.max.apply(null, buckets.map(function (x) { return x.n; })) || 1;
        return '<div class="d-row"><span class="d-l">' + b.label + '</span><div class="d-track"><div class="d-fill' + (b.soft ? ' soft' : '') + '" style="width:' +
          Math.round(b.n / max * 100) + '%"></div></div><span class="d-n">' + b.n + '명</span></div>';
      }).join('') + '</div></section>';

    html += viewRosterCard();

    if (!isChallenge()) html += '<section class="card" style="padding:11px 11px 9px"><div class="card-hd" style="margin-bottom:7px"><h3 style="font-size:13.5px">함께 걷는 사람들</h3>' +
      '<div class="right"><span class="chip gold" style="height:23px;font-size:11px"><i class="d"></i>오늘 ' + readers.length + '명</span></div></div><div class="people">' +
      people.slice(0, 12).map(function (m) {
        var st = streakOf(m.done, n), dc = doneCountOf(m), chs = chaptersOfMember(m);
        var sc = scoresOfMember(m);
        var cheered = S.cheers.some(function (c) { return c.to === m.id && c.at.slice(0, 10) === todayISO(); });
        return '<button class="person' + (cheered ? ' cheered' : '') + '" data-act="cheer" data-who="' + esc(m.id) + '">' +
          '<div class="av ' + avClass(m.id) + '">' + esc(firstName(m.name)) + '</div>' +
          '<div class="p-t"><b>' + esc(m.name) + (sc.rounds > 1 ? '<i class="p-round">' + sc.rounds + '독</i>' : '') + '</b>' +
          '<span>' + (isChallenge() ? esc(whoMeta(m)) + ' · ' : '') + scoreText(sc.total) + '점 · ' + dc + '일 · ' + chs + '장</span></div>' +
          (st ? '<span class="fire">' + fireIcon() + st + '</span>' : '<span class="fire none">–</span>') + '</button>';
      }).join('') +
      (people.length > 12 ? '<div class="person" style="border-style:dashed;background:rgba(255,255,255,.06)"><div class="p-t" style="text-align:center"><b style="color:#E4C88E">+ ' + (people.length - 12) + '명</b><span>오늘도 함께</span></div></div>' : '') +
      '</div>' + (people.length ? '<div style="font-size:10.8px;color:#8FA0B4;font-weight:650;text-align:center;margin-top:8px">사람을 누르면 응원을 보냅니다</div>' : '') + '</section>';

    if (!isChallenge()) html += cheerCard;
    return html;
  }
  function distBuckets(n, members) {
    var max = Math.max(12, readIndex(n));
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
      (isChallenge()
        ? '<button type="button" class="p-av p-av-pick" data-act="av-pick" aria-label="성령의 아홉 가지 열매 고르기">' +
          (S.me.avatar ? '<img src="' + avSrc(S.me.avatar) + '" alt="" draggable="false">' : esc(firstName(S.me.name))) + '</button>'
        : '<div class="p-av" style="width:44px;height:44px;font-size:17px">' + esc(firstName(S.me.name)) + '</div>') +
      '<div class="p-name"><b>' + esc(S.me.name) + '</b><span>' + esc(whoMeta(S.me)) + ' · ' + PLAN.startText + ' 시작</span></div>' +
      '<div class="p-day"><b style="font-size:18px">' + dayNum(n) + '일</b><span>함께 걷는 중</span></div></div>' +
      '<div class="pstats" style="margin-top:11px;padding-top:9px">' +
      '<div class="pstat"><b>' + dc + '<small>일</small></b><span>완료</span></div>' +
      '<div class="pstat"><b>' + st + '<small>일</small></b><span>연속</span></div>' +
      '<div class="pstat"><b>' + chs + '<small>장</small></b><span>읽음</span></div>' +
      '<div class="pstat"><b>' + meds.length + '<small>편</small></b><span>묵상</span></div></div>' +
      myRankHTML() + '</section>';

    /* 점수 · 독수 */
    var sc = myScores();
    html += '<section class="card scorecard"><div class="sc-top"><div class="sc-k"><span class="bar"></span>나의 점수</div>' +
      '<span class="sc-round">' + (sc.rounds > 1 ? sc.rounds + '독 진행 중' : '1독') + '</span></div>' +
      '<div class="sc-main"><b>' + scoreText(sc.total) + '</b><small>/ ' + maxScoreText() + '점</small></div>' +
      '<div class="sc-bars">' +
      [['br', '성경 읽기', sc.read, SCORE.read], ['bm', '묵상 나눔', sc.med, SCORE.med]]
        .concat(isChallenge() ? [['bt', '나눔', sc.talk, SCORE.talk], ['bc', '응원', sc.cheer, SCORE.cheer]] : [])
        .concat([['bq', '성경 퀴즈', sc.quiz, SCORE.quiz]])
        .concat(sc.lateDeduct > 0 ? [['bd', '늦음 감점', -sc.lateDeduct, 0]] : [])
        .concat(isChallenge() ? [['bf', '완주 보너스', sc.bonus, FINISH_BONUS]] : []).map(function (b) {
        var neg = b[2] < 0;
        var wpc = b[3] > 0 ? BQ.pct(Math.abs(b[2]), b[3]) : 0;      /* 감점 줄은 막대를 채우지 않는다 */
        return '<div class="sc-row ' + b[0] + (neg ? ' is-neg' : '') + '"><span class="sc-l">' + b[1] + (b[0] === 'bd' ? ' <em>' + sc.lateDays + '일</em>' : '') + '</span>' +
          '<i><b style="width:' + wpc.toFixed(1) + '%"></b></i>' +
          '<span class="sc-v">' + scoreText(b[2]) + '<em>/' + b[3] + '</em></span></div>';
      }).join('') + '</div>' +
      '<div class="sc-foot"><span>1독 ' + dc + '일</span>' +
      (sc.lateDays ? '<span class="sc-late">늦게 읽은 날 ' + sc.lateDays + '일 · -' + scoreText(sc.lateDeduct) + '점</span>' : '') +
      (sc.days2 ? '<span>2독 ' + sc.days2 + '일</span>' : '') +
      (sc.days3 ? '<span>3독 ' + sc.days3 + '일</span>' : '') +
      '<span>퀴즈 푼 날 ' + sc.quizDays + '일</span></div>' +
      '<div class="sc-note">' + (isChallenge()
        ? '읽기 ' + SCORE.read + ' · 묵상 ' + SCORE.med + ' · 나눔 ' + SCORE.talk + ' · 응원 ' + SCORE.cheer + ' · 퀴즈 ' + SCORE.quiz + ' = ' + SCORE.total.toLocaleString('ko-KR') + '점(1독). 나눔은 이야기 탭 하루 첫 글 1건, 응원은 하루 한 명 보내면 0.25점·한 명 받으면 0.5점만 그날 들어갑니다. '
        : '읽기 600 · 묵상 200 · 퀴즈 200 = 1,000점(1독). ') +
      '늦게 읽은 날은 그날 읽기 점수의 10%가 감점됩니다. ' +
      '2독은 그날 점수 2배(응원만 하루 한 번 1배). 퀴즈를 안 풀어도 읽은 날과 독수는 그대로 남습니다.' + (isChallenge() ? ' 1독을 끝까지 마치면 완주 보너스 ' + FINISH_BONUS.toLocaleString('ko-KR') + '점이 더해져 ' + (SCORE.total + FINISH_BONUS).toLocaleString('ko-KR') + '점 만점이 됩니다.' : '') + '</div>' +
      /* 2026-12-25 목사님 지시 — 1,000점 배점표를 점수 카드 아래에 한눈에 */
      '<div class="sc-table">' + (isChallenge()
        ? [['br', '읽기', SCORE.read], ['bm', '묵상', SCORE.med], ['bt', '나눔', SCORE.talk], ['bc', '응원', SCORE.cheer], ['bq', '퀴즈', SCORE.quiz]]
        : [['br', '읽기', SCORE.read], ['bm', '묵상', SCORE.med], ['bq', '퀴즈', SCORE.quiz]]
      ).map(function (t) {
        return '<div class="st ' + t[0] + '"><i></i><span>' + t[1] + '</span><b>' + t[2] + '</b></div>';
      }).join('') + '</div>' +
      (isChallenge() ? '<div class="sc-bonus"><span>완주 보너스</span><b>+' + FINISH_BONUS.toLocaleString('ko-KR') + '점</b><em>1독을 끝까지 마치면 더해집니다 · 중간에 그치면 없음</em></div>' : '') +
      '</section>';

    // 히트맵
    var first = monthList[0], pad0 = parseISO(first.date).getDay();
    var weekRead = weekDays(n).filter(function (x) { return x.n && S.done[x.n]; }).length;
    html += '<section class="card" style="padding:10px 11px 9px"><div class="card-hd" style="margin-bottom:6px"><h3 style="font-size:13.5px">' + month + '월 통독 달력</h3>' +
      '<div class="right"><span style="font-size:11px;color:#767F8E;font-weight:650">' + monthCh + '장 · 약 ' + Math.round(monthCh * 4.3) + '분</span></div></div>' +
      '<div style="display:flex;gap:11px"><div style="flex:0 0 auto">' +
      '<div class="heat-head">' + ['일', '월', '화', '수', '목', '금', '토'].map(function (w) {
        return '<span style="text-align:center;font-size:11px;font-weight:700;color:#8A929F">' + w + '</span>';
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
      '<div><div style="font-size:11px;font-weight:700;color:#767F8E;letter-spacing:.02em">이번 주 읽은 날</div>' +
      '<div style="font-family:var(--serif);font-size:16px;font-weight:700;color:var(--navy-ink);letter-spacing:-.03em;line-height:1.1">' + weekRead +
      '<span style="font-size:11px;font-family:var(--sans);color:#767F8E;font-weight:650"> 일</span></div></div>' +
      '<div><div style="font-size:11px;font-weight:700;color:#767F8E;letter-spacing:.02em">최장 연속</div>' +
      '<div style="font-family:var(--serif);font-size:16px;font-weight:700;color:var(--navy-ink);letter-spacing:-.03em;line-height:1.1">' + longestStreak() +
      '<span style="font-size:11px;font-family:var(--sans);color:#767F8E;font-weight:650"> 일</span></div></div>' +
      '<div style="display:flex;align-items:center;gap:4px;font-size:10.5px;font-weight:650;color:#8A929F">' +
      '<i class="hm l3" style="width:8px;height:8px;border-radius:2px;display:block"></i><i class="hm l4" style="width:8px;height:8px;border-radius:2px;display:block"></i>' +
      '<i class="hm miss" style="width:8px;height:8px;border-radius:2px;display:block"></i> 적게→많이</div>' +
      '</div></div>' +
      '<div class="mnav" style="margin:9px 0 0;padding-top:8px;border-top:1px dashed var(--line)">' +
      '<button data-act="month-prev" style="width:26px;height:26px;border-radius:8px;background:var(--paper-2);border:1px solid var(--line);display:grid;place-items:center;color:var(--ink-2)">' + ico('left', 14) + '</button>' +
      '<b style="font-size:12.5px">' + month + '월 통독</b>' +
      '<div class="arw"><button data-act="month-next">' + ico('right', 14) + '</button></div></div>' +
      '</section>';

    // 배지
    var badges = badgeList();
    var got = badges.filter(function (b) { return b.got; }).length;
    html += '<section class="card" style="padding:10px 11px 9px"><div class="card-hd" style="margin-bottom:7px"><h3 style="font-size:13.5px">배지</h3>' +
      '<div class="right"><span class="chip gold" style="height:22px;font-size:11px">' + got + ' / ' + badges.length + ' 달성</span></div></div>' +
      '<div class="badges">' + badges.map(function (b) {
        return '<div class="badge' + (b.got ? '' : ' lock') + '" style="padding:7px 4px 6px"><div class="b-ic" style="width:25px;height:25px;margin-bottom:4px">' +
          '<svg viewBox="0 0 24 24" fill="' + (b.got ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + b.icon + '</svg></div>' +
          '<b>' + b.name + '</b><span>' + b.sub + '</span>' +
          (!b.got && b.pct != null ? '<div class="b-bar"><i style="width:' + b.pct + '%"></i></div>' : '') + '</div>';
      }).join('') + '</div></section>';

    // 내 묵상
    html += '<section class="card" style="padding:10px 12px 4px"><div class="card-hd" style="margin-bottom:2px"><h3 style="font-size:13.5px">내 묵상 모아보기</h3>' +
      '<div class="right"><span style="font-size:11px;color:#E4C88E;font-weight:700">전체 ' + meds.length + '편</span></div></div>';
    if (!meds.length) {
      html += '<div style="padding:14px 4px 16px;font-size:11.6px;color:#767F8E;font-weight:620;line-height:1.6">아직 남긴 묵상이 없습니다. 오늘 탭에서 첫 묵상을 적어 보세요.</div>';
    } else {
      html += '<div class="rowlist">' + meds.slice(0, 20).map(function (m) {
        var p = planOf(+m.day);
        return '<div class="row" data-act="day-open" data-day="' + m.day + '" style="align-items:flex-start;padding:7px 0">' +
          '<div class="dt" style="width:34px"><b style="font-size:12.5px">' + parseISO(p.date).getDate() + '</b><span>' + p.wd + '</span></div>' +
          '<div class="rng"><b>' + esc(p.label) + ' ' + (m.public ? '' : '<span style="color:#8FA0B4;font-size:10.5px">· 나만 보기</span>') + '</b>' +
          '<span style="font-size:11px;color:#5A6472;margin-top:2px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + esc(m.text) + '</span></div>' +
          '<div class="state ok" style="margin-top:1px">아멘 ' + amenCount(m.id) + '</div></div>';
      }).join('') + '</div>';
    }
    html += '</section>';

    // 후원 계좌 — 2026-12-25 목사님 지시로 목회지원센터 엔학고레 계좌를 내 기록 맨 아래에 둔다
    if (isChallenge()) {
      html += '<section class="card donate"><div class="card-hd" style="margin-bottom:6px"><h3 style="font-size:13.5px">후원</h3></div>' +
        '<p class="dn-lead">작은 후원으로 목회지원센터 엔학고레의 사역이 함께 세워집니다. 계좌를 누르면 번호가 복사돼요.</p>' +
        '<button type="button" class="dn-acc" data-act="copy-acc">' +
        '<span class="dn-bank">카카오뱅크</span><b class="dn-num">3333-39-2548341</b><span class="dn-cp">복사</span></button>' +
        '<p class="dn-owner">예금주 박재용(목회지원센터 엔학고레)</p></section>';
    }
    return html;
  }
  function allMyMeds() {
    var byId = {};
    S.myMeds.forEach(function (m) { byId[m.id] = m; });
    S.meds.forEach(function (m) { byId[m.id] = Object.assign({}, byId[m.id] || {}, m); });
    var list = Object.keys(byId).map(function (k) { return byId[k]; });
    list.sort(function (a, b) { return +b.day - +a.day; });
    return list;
  }
  function bookDays(book) {
    var out = {};
    for (var i = 1; i <= TOTAL_DAYS; i++) {
      var p = planOf(i); if (!p || !isReadDay(i)) continue;
      var hit = false;
      if (Array.isArray(p.parts) && p.parts.length) hit = p.parts.some(function (x) { return x.b === book; });
      else hit = String(p.label || '').indexOf(book) >= 0;
      if (hit) out[i] = 1;
    }
    return out;
  }
  function bookBadge(book) {
    var days = bookDays(book), done = 0, total = Object.keys(days).length;
    Object.keys(days).forEach(function (k) { if (S.done[k]) done++; });
    return { done: done, total: total };
  }
  function badgeList() {
    var dc = doneDays(), st = longestStreak(), meds = allMyMeds().length;
    var genDone = 0; for (var i = 1; i <= 16; i++) if (S.done[i]) genDone++;
    var ps = { 148: 1, 149: 1, 150: 1, 151: 1, 152: 1, 153: 1, 154: 1, 155: 1, 156: 1, 157: 1, 158: 1, 159: 1, 160: 1, 161: 1, 162: 1, 163: 1, 164: 1, 165: 1, 166: 1, 167: 1, 168: 1, 169: 1, 170: 1, 171: 1, 172: 1, 173: 1 };
    var psDone = 0; Object.keys(ps).forEach(function (k) { if (S.done[k]) psDone++; });
    /* BTL 배치에서는 책이 나오는 날을 표에서 직접 찾아 셉니다(창세기 13일 · 시편 56일). */
    var gb = PLAN.key === 'btl' ? bookBadge('창세기') : { done: genDone, total: 16 };
    var pb = PLAN.key === 'btl' ? bookBadge('시편') : { done: psDone, total: 26 };
    return [
      { name: '첫걸음', sub: dc ? '달성' : '1일 완료', got: dc >= 1, icon: ICON.check, pct: null },
      { name: '3일 연속', sub: st >= 3 ? '달성' : st + ' / 3', got: st >= 3, icon: ICON.fire, pct: Math.min(100, Math.round(st / 3 * 100)) },
      { name: '6일 연속', sub: st >= 6 ? '달성' : st + ' / 6', got: st >= 6, icon: ICON.fire, pct: Math.min(100, Math.round(st / 6 * 100)) },
      { name: '10일 연속', sub: st >= 10 ? '달성' : st + ' / 10', got: st >= 10, icon: ICON.fire, pct: Math.min(100, Math.round(st / 10 * 100)) },
      { name: '창세기 완주', sub: gb.done + ' / ' + gb.total + '일', got: gb.total > 0 && gb.done >= gb.total, icon: ICON.today, pct: gb.total ? Math.round(gb.done / gb.total * 100) : 0 },
      { name: '시편 완주', sub: pb.done + ' / ' + pb.total + '일', got: pb.total > 0 && pb.done >= pb.total, icon: ICON.today, pct: pb.total ? Math.round(pb.done / pb.total * 100) : 0 },
      { name: '묵상 10편', sub: meds + ' / 10편', got: meds >= 10, icon: ICON.feed, pct: Math.min(100, meds * 10) },
      { name: readDaysTotal() + ' 완주', sub: dc + ' / ' + readDaysTotal() + '일', got: dc >= readDaysTotal(), icon: ICON.heart, pct: Math.round(dc / readDaysTotal() * 100) }
    ].map(function (b) { if (b.got) b.pct = null; return b; });
  }

  /* ---------------------------------------------------------------- 시트 */
  function openSheet(html, opts) {
    var w = $('#sheetWrap'), s = $('#sheet');
    s.innerHTML = html;
    /* 이름 넣기 화면(온보딩) 위에서도 시트가 보이도록 한 층 올린다 */
    var ob = $('#onboard');
    w.classList.toggle('ob-sheet', !!(ob && !ob.hidden));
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
    S.commentOn = null; S.commentDraft = ''; S.commentSentAt = 0;
  }

  function sheetAvatar() {
    var cur = +S.me.avatar || 0;
    var cells = '';
    for (var i = 1; i <= AV_N; i++) {
      cells += '<button type="button" class="av-cell' + (i === cur ? ' on' : '') + '" data-act="av-set" data-n="' + i + '" aria-label="' + AV_NAMES[i - 1] + '">' +
        '<span class="avc-img"><img src="' + avSrc(i) + '" alt="" draggable="false"></span><b class="avc-nm">' + AV_NAMES[i - 1] + '</b></button>';
    }
    openSheet(
      '<div class="sh-top"><div><h2>성령의 아홉 가지 열매</h2><p>고른 열매가 함께하는 사람들에 보입니다</p></div>' +
      '<button class="sh-x" data-act="sheet-close" aria-label="닫기">' + ico('x', 18) + '</button></div>' +
      '<div class="av-grid">' + cells + '</div>', { name: 'avatar' });
  }
  function sheetSettings() {
    var n = curDay();
    var picks = PLAN.key === 'btl'
      ? S.plan.filter(function (p) { return p.rday === 1 || (p.rday && p.rday % 50 === 0); }).map(function (p) { return p.day; })
      : [1, 12, 40, 90, 180, 270, 365];
    var opts = [['', '실제 오늘 (' + dayWord(realDay()) + ')']].concat(picks.map(function (d) {
      if (d < 1 || d > TOTAL_DAYS) return null;
      var p = planOf(d);
      return [String(d), dayShortLabel(d) + ' · ' + p.label];
    }).filter(Boolean));
    openSheet(
      '<div class="sh-top"><div><h2>설정</h2><p>' + esc(S.roomName) + ' 방 · ' + esc(S.conn.text) + '</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="setlist">' +
      '<button class="setrow" data-act="edit-profile"><div><b>' + esc(S.me.name) + '</b><span>' + esc(isOpenEntry() ? whoMeta(S.me) : (S.me.dept || '직분 없음')) + '</span></div><span class="v">' + (isOpenEntry() ? '내 정보 변경' : '이름·직분 변경') + '</span></button>' +
      (isOpenEntry()
        ? '<div class="setrow"><div><b>공개 방 · ' + esc(S.roomName) + '</b><span>초교파 공개 방입니다. 주소 끝에 ?room=' + esc(S.room) + ' 를 붙인 링크를 받은 누구나 이름·직분·성별·나이대를 적고 함께 읽습니다.</span></div></div>'
        : '<div class="setrow"><div><b>방 코드 · ' + esc(S.room) + '</b><span>같은 방에 모일 때 쓰는 코드입니다. 다른 기기 주소 끝에 ?room=' + esc(S.room) + ' 를 붙이면 같은 방으로 들어옵니다.</span></div></div>') +
      '<div class="setrow" style="display:block"><b style="font-size:12.8px">미리보기 날짜</b><span style="display:block;margin:2px 0 8px">시작 전 점검용입니다. 실제 날짜와 다른 일차를 열어 볼 수 있습니다.</span>' +
      '<select class="inp" data-act="preview-set">' + opts.map(function (o) {
        var sel = (o[0] === '' && !S.preview) || (o[0] !== '' && +o[0] === S.preview) ? ' selected' : '';
        return '<option value="' + o[0] + '"' + sel + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' +
      '<button class="setrow" data-act="export"><div><b>내 기록 백업</b><span>이 기기 기록을 파일로 내려받습니다</span></div><span class="v">JSON</span></button>' +
      (isPublicRoom() ? '' : '<a class="setrow admin-entry" href="admin.html?room=' + encodeURIComponent(S.room) + '"><div><b>관리자 화면</b><span>명부 올리기 · 진도·비밀번호 관리</span></div><span class="v">열기 ›</span></a>') +
      '<button class="setrow" data-act="leave"><div><b>이 기기에서 나가기</b><span>이 기기의 이름과 기록을 지우고 처음 화면으로 돌아갑니다</span></div><span class="v">나가기</span></button>' +
      '<button class="setrow danger" data-act="reset-me"><div><b>내 기록 초기화</b><span>완료·묵상·아멘을 모두 지웁니다(서버 포함) · 관리자가 안에서 되돌릴 수 있습니다</span></div><span class="v">' + doneDays() + '일</span></button>' +
      '</div>' +
      '<div class="sheet-note">' + (S.conn.state === 'live'
        ? '같은 방의 사람들과 실시간으로 연결되어 있습니다. 이 기기에서 남긴 기록은 바로 공동체에 반영됩니다.'
        : '지금은 기기 저장 모드입니다. 기록은 이 기기에 안전하게 남고, 연결되면 공동체에 함께 반영됩니다.') + '</div>' +
      '<div class="sheet-note">' + (isOpenEntry()
        ? '성경 일독 챌린지 · BTL 바이블 타임라인 · 2027년 1월 4일 시작 · 260일(주 5일) · 1,189장<br>초교파 누구나 함께하는 성경 읽기 챌린지입니다.'
        : PLAN.name + ' · ' + PLAN.startText + ' 시작 · ' + PLAN.readDays + '일 · 1,189장<br>오늘의 한 절은 저작권 걱정 없는 요약 성구입니다.') + '</div>' +
      '</div>');
  }

  function sheetProfile() {
    var ch = isOpenEntry();
    var chFields = ch
      ? '<div class="ob-two"><div class="field"><label for="pfRole">직분</label><select class="inp" id="pfRole">' +
          CH_ROLES.map(function (r) { return '<option value="' + esc(r) + '"' + ((S.me.role || '성도') === r ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') +
          '</select></div>' +
        '<div class="field"><label for="pfAge">나이대</label><select class="inp" id="pfAge"><option value="">선택</option>' +
          AGE_BANDS.map(function (a) { return '<option value="' + esc(a) + '"' + (S.me.ageBand === a ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') +
          '</select></div></div>' +
        '<div class="field"><label>성별</label><div class="ob-seg" id="pfSexRow">' +
          ['남', '여'].map(function (v) { return '<button type="button" class="ob-opt' + (S.me.sex === v ? ' on' : '') + '" data-act="pf-sex" data-v="' + v + '">' + v + '</button>'; }).join('') +
          '</div><input type="hidden" id="pfSex" value="' + esc(S.me.sex) + '"></div>'
      : '<div class="field"><label>직분</label><input class="inp" id="pfDept" data-focus="pfDept" value="' + esc(S.me.dept) + '" placeholder="예: 장로 · 권사 · 청년부"></div>' +
        '<div class="tagrow">' + DEPTS.map(function (d) {
          return '<button class="tag' + (S.me.dept === d ? ' on' : '') + '" data-act="dept-pick" data-dept="' + esc(d) + '">' + esc(d) + '</button>';
        }).join('') + '</div>';
    openSheet('<div class="sh-top"><div><h2>' + (ch ? '내 정보' : '이름·직분') + '</h2><p>' + (ch ? '이름·직분·성별·나이대는 같은 방 참여자에게 보여집니다.' : '방에서 함께 보이는 이름입니다.') + '</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body"><div class="field"><label for="pfName">이름</label><input class="inp" id="pfName" data-focus="pfName" value="' + esc(S.me.name) + '" placeholder="' + (ch ? '예: 김은혜' : '예: 이서연') + '"></div>' +
      chFields + '</div>' +
      '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button><button class="btn btn-gold" data-act="save-profile">저장</button></div>');
  }

  function sheetDay(day) {
    var p = planOf(day), st = dayState(day);
    var med = myMedForDay(day);
    var label = st === 'done' ? '완료' : st === 'today' ? '오늘' : st === 'miss' ? '밀린 날' : st === 'later' ? '보류' : '예정';
    if (p.kind === 'review') label = '복습일';
    if (p.kind === 'worship') label = '주일 묵상';
    openSheet('<div class="sh-top"><div><h2>' + dayWord(day) + ' · ' + esc(p.label) + '</h2>' +
      '<p>' + esc(p.md) + ' ' + p.wd + '요일 · ' + metaText(p) + ' · ' + label + '</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body">' +
      '<div class="card verse" style="box-shadow:none;background:rgba(16,26,40,.92)">' +
      '<div class="v-top"><div class="kicker"><span class="bar"></span>' + esc(p.title) + '</div><div class="ref">' + esc(p.ref) + '</div></div>' +
      '<p>' + esc(p.verse) + '</p></div>' +
      (med ? '<div class="sheet-note" style="white-space:pre-wrap">내 묵상 · ' + (med.public ? '공개' : '나만 보기') + '\n' + esc(med.text) + '</div>' : '') +
      (isReadDay(day) ? '<div class="day-score"><div><b>이 날 점수</b><span>' + esc(p.label) + '</span></div>' +
      '<div class="ds-v">' + scoreText(dayScoreOf(day).total) + '<small>점</small></div></div>' +
      '<div class="rounds" style="margin:8px 2px 0"><span class="rl">독수</span>' +
      [1, 2, 3].map(function (k) {
        return '<button class="rchip' + (roundsOf(day) === k ? ' on' : '') + '" data-act="set-round" data-day="' + day + '" data-n="' + k + '">' + k + '독</button>';
      }).join('') +
      '<span class="rn">' + (roundsOf(day) > 1 ? roundsOf(day) + '독 · 점수 ' + roundsOf(day) + '배' : '2독부터 점수 2배') + '</span></div>'
        : '<div class="sheet-note">복습일·주일 묵상 같은 선택일은 체크해도 점수에 들어가지 않습니다. 점수는 정독 260일을 기준으로 합니다.</div>') +
      '</div><div class="sh-foot">' +
      '<button class="btn ' + (st === 'done' ? 'btn-line' : 'btn-gold') + '" data-act="toggle-done-sheet" data-day="' + day + '">' +
      (st === 'done' ? ico('check', 15) + '완료 취소' : ico('check', 15) + checkLabel(p, false)) + '</button>' +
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
    var sent = cheerSentToday();       /* 2027-01-01 — 오늘 이미 응원을 보낸 사람이면 그 기록 */
    var sentNote = sent ? '<div class="sheet-note cheer-sent-note">오늘은 <b>' + esc(cheerTodayName(sent)) + '</b>님에게 응원을 보냈어요. 응원은 하루에 한 사람에게만 보낼 수 있습니다.</div>' : '';
    if (who) {
      var m = members.filter(function (x) { return x.id === who; })[0] ||
        (S.me.id === who ? { id: who, name: S.me.name, dept: S.me.dept, role: S.me.role || '', sex: S.me.sex || '', ageBand: S.me.ageBand || '' } : null);
      if (!m) { toast('응원할 사람을 찾지 못했습니다'); return; }
      var mine = !!(sent && sent.to === who);
      openSheet('<div class="sh-top"><div><h2>' + esc(m.name) + '님에게 응원</h2><p>' + esc(whoMeta(m)) + ' · ' + doneCountOf(m) + '일 · ' + chaptersOfMember(m) + '장</p></div>' +
        '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
        '<div class="sh-body">' + (mine ? '<div class="sheet-note">오늘 ' + esc(m.name) + '님에게 응원을 보냈어요.</div>' : (sent ? sentNote : '<div class="sheet-note">짧은 응원이 오늘의 힘이 됩니다. 순위를 매기지 않고, 함께 걷는 마음만 전합니다.</div>')) + '</div>' +
        '<div class="sh-foot"><button class="btn btn-line" data-act="sheet-close">취소</button>' +
        '<button class="btn ' + (sent ? 'btn-line' : 'btn-gold') + '" data-act="cheer-send" data-who="' + esc(m.id) + '">' + (sent ? '오늘은 보냈어요' : '응원 보내기') + '</button></div>');
      return;
    }
    openSheet('<div class="sh-top"><div><h2>응원 보내기</h2><p>함께 걷는 사람에게 마음을 전하세요.</p></div>' +
      '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
      '<div class="sh-body">' + sentNote + '<div class="setlist">' + members.slice(0, 40).map(function (m) {
        var isSent = !!(sent && sent.to === m.id);
        return '<button class="setrow' + (sent && !isSent ? ' is-locked' : '') + '" data-act="cheer-send" data-who="' + esc(m.id) + '"><div class="av ' + avClass(m.id) + '" style="width:28px;height:28px;font-size:10.5px;margin:0">' +
          esc(firstName(m.name)) + '</div><div><b>' + esc(m.name) + '</b><span>' + esc(whoMeta(m)) + ' · ' + doneCountOf(m) + '일</span></div>' +
          '<span class="v">' + (isSent ? '보냄' : (sent ? '잠김' : '응원')) + '</span></button>';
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
    if (isOpenEntry()) return false;
    if (!S.obRoster || !S.obRoster.pwh) return false;
    if (S.admin && S.admin.requirePw === false) return false;
    return !verifiedOnDevice(S.obRoster.id);
  }
  function obRenderMatch() {
    var box = $('#obMatch'); if (!box) return;
    var inp = $('#obName');
    var q = normName(inp ? inp.value : '');
    /* 누구나(공개) 입장 — 명부 목록을 보여 주지 않고 그냥 들어온다 */
    if (isOpenEntry()) { box.innerHTML = ''; box.hidden = true; return; }
    /* 이름을 바꾸면 앞서 고른 명부 항목은 지운다(다른 이름에 남의 비밀번호 칸이 남지 않게) */
    if (S.obRoster && normName(S.obRoster.name) !== q) { S.obRoster = null; obRenderPw(); }
    /* 2026-12-26 — 이 교회 성도만(명부 확인): 명부에 없는 이름은 들어올 수 없다.
       다만 아직 명부를 올리지 않은 방(명부 0명)은 지금까지처럼 이름만으로 들어올 수 있게 둔다. */
    if (!S.roster.length) {
      box.innerHTML = '<div class="ob-none">아직 교인 명부가 올라오지 않았습니다. 지금은 이름만으로 들어올 수 있습니다.</div>';
      box.hidden = false; return;
    }
    if (q.length < 1 || (S.obRoster && normName(S.obRoster.name) === q && S.obRoster.role)) {
      box.innerHTML = ''; box.hidden = true; return;
    }
    var hits = S.roster.filter(function (r) { return normName(r.name).indexOf(q) >= 0; }).slice(0, 5);
    if (!hits.length) {
      box.innerHTML = '<div class="ob-none">명부에 없는 이름입니다. 이 방은 교인 명부에 있는 성도만 들어올 수 있습니다.</div>';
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
  /* 2026-12-25 목사님 지시 — 이름·직분·나이대·성별이 모두 같은 기록이 있으면 이 기기로 이어받는다.
     2026-12-27 — 이어받기만 하고 새 문서를 또 만들던 것을 고침: 같은 personKey의 기존 기록 중
     가장 먼저 들어온 문서(대표) 하나로 내 기록 문서 열쇠(S.me.id)를 옮겨 그 문서에 이어 쓴다.
     새 문서를 만들지 않으므로 다시 들어와도 같은 사람이 한 줄로 남는다. 공개 방·교회 방 모두. */
  function adoptSamePerson() {
    if (!S.me.name || !FB.uid) return false;
    var cur = myDocId();
    var cands = samePersonDocs();
    if (myDoc && myDoc.name && !myDoc.mergedInto) {
      var has = false;
      for (var i = 0; i < cands.length; i++) if (cands[i].id === cur) { has = true; break; }
      if (!has) cands.push({ id: cur, m: myDoc });
    }
    if (!cands.length) return false;                         /* 같은 사람 기록 없음 — 이 기기 기록만 그대로 */
    if (cands.length === 1 && cands[0].id === cur) return false;  /* 내가 유일한 기록 */
    cands.sort(function (a, b) {
      var ja = personJoinedAt(a.m), jb = personJoinedAt(b.m);
      if (ja !== jb) return ja - jb;                        /* 먼저 들어온 기록이 대표 */
      return personWeight(b.m) - personWeight(a.m) || String(a.id).localeCompare(String(b.id));
    });
    var best = cands[0];
    if (best.id === cur) return false;                       /* 이미 대표 기록에 이어져 있음 */
    mergeRemote(best.m);                                      /* 기존 기록(완료·점수·퀴즈·나눔·응원·아멘·댓글)을 이 기기로 */
    if (!S.me.avatar && best.m.avatar) S.me.avatar = +best.m.avatar || 0;
    if (best.m.joinedAt && (!S.me.joinedAt || String(best.m.joinedAt) < String(S.me.joinedAt))) S.me.joinedAt = best.m.joinedAt;
    S.me.id = best.id;
    S.me.linkedFrom = best.id;
    if (S.members[best.id]) delete S.members[best.id];       /* 이제 그 문서는 내 문서 — 목록에서 뺌 */
    saveLocal();
    subscribeMyDoc();                                         /* 대표 문서를 내 문서로 구독한다 */
    return true;
  }
  function obJoin(name, dept, verified, extra) {
    S.me.name = name.slice(0, 20); S.me.dept = dept.slice(0, 24);
    if (extra) {
      S.me.role = String(extra.role || '성도').slice(0, 12) || '성도';
      S.me.sex = String(extra.sex || '').slice(0, 4);
      S.me.ageBand = String(extra.ageBand || '').slice(0, 12);
    }
    S.me.rosterId = S.obRoster ? S.obRoster.id : '';
    if (verified && S.obRoster) {
      var keep = $('#obKeep') ? $('#obKeep').checked : true;
      try {
        if (keep) localStorage.setItem('bible2027.verified', JSON.stringify({ id: S.obRoster.id, at: new Date().toISOString() }));
        else localStorage.removeItem('bible2027.verified');
      } catch (e) {}
    }
    if (!S.me.id && FB.uid) S.me.id = FB.uid;
    S.me.joinedAt = S.me.joinedAt || new Date().toISOString();
    joinSynced = false;
    /* 다른 사람 기록 목록이 이미 와 있으면 바로 같은 사람 기록으로 이어 붙인다.
       이어 붙이기 전에 방문 기록(logVisitIn)이 새 문서로 생기지 않게 한다. */
    if (FB.uid && FB.ready && membersLoaded) { joinSynced = true; adoptSamePerson(); }
    saveLocal();
    var el = $('#onboard'); if (el) el.hidden = true;
    document.body.classList.remove('ob-open');
    document.body.style.overflow = '';
    if (FB.uid && FB.ready) scheduleJoinSync();
    else if (FB.auth && FB.auth.currentUser) { FB.uid = FB.auth.currentUser.uid; if (!S.me.id) S.me.id = FB.uid; }
    render();
    toast(name + '님, 함께 걷겠습니다', true);
  }
  function obSubmit(name, dept, extra) {
    if (!S.obRoster) {
      var cand = rosterOf(name);
      if (cand.length === 1) { S.obRoster = cand[0]; obRenderPw(); }
    }
    /* 이 교회 성도만(명부 확인) — 명부가 있으면 명부에 없는 이름은 입장할 수 없다 */
    if (!isOpenEntry() && !S.obRoster && S.roster.length) {
      toast('교인 명부에 있는 성도만 들어올 수 있습니다');
      obRenderMatch();
      return;
    }
    if (obNeedPw()) {
      if (Date.now() < S.obLockUntil) { toast('잠시 뒤에 다시 시도해 주세요'); return; }
      var pw = ($('#obPw') ? $('#obPw').value : '').trim();
      if (!pw) { if ($('#obPw')) $('#obPw').focus(); toast('비밀번호를 입력해 주세요'); return; }
      var rid = S.obRoster;
      sha256(pw).then(function (h) {
        if (h && h === rid.pwh) { obJoin(name, dept, true, extra); return; }
        S.obTry++;
        if (S.obTry >= 5) { S.obLockUntil = Date.now() + 60000; S.obTry = 0; toast('5회 틀렸습니다. 1분 뒤 다시 시도해 주세요'); }
        else toast('비밀번호가 맞지 않습니다 (' + S.obTry + '/5)');
      });
      return;
    }
    obJoin(name, dept, false, extra);
  }
  function showOnboard() {
    var el = $('#onboard');
    var ch = isChallenge();             /* 2026-12-26 — BTL 표제판·배지 디자인은 교회 방에도 */
    var pub = isPublicRoom();          /* 공개 방 표시(초교파 배지·유튜브 링크) */
    var open = isOpenEntry();          /* 2026-12-26 입장 범위 — 누구나(공개)면 네 칸 자유 입장, 성도만이면 명부 확인 */
    var obTitle = ch ? roomBrandName() : PLAN.name;
    if (!el) {
      el = document.createElement('div');
      el.className = 'onboard'; el.id = 'onboard';
      document.body.appendChild(el);
      /* 명단에서 내 이름을 고르면 그 이름·직분으로 채워 준다 */
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-ob-name]');
        if (!b) return;
        var nm = $('#obName'), dp = $('#obDept');
        if (nm) nm.value = b.getAttribute('data-ob-name') || '';
        if (dp) obSetDept(b.getAttribute('data-ob-dept') || '');
        obRenderMatch(); obRenderPw();
        if (nm) nm.focus();
        toast('이 이름으로 시작합니다');
      });
    }
    var obKey = (open ? 'open' : 'roster') + '|' + obTitle + '|' + S.roomName + '|' + (pub ? 'p' : 'c');
    /* 2026-12-26 — 방 문서가 늦게 와 입장 범위(entryScope)나 이름이 바뀌면 입장 화면을 그 값에 맞게 다시 그린다 */
    if (el._scope !== obKey) {
      el._scope = obKey;
      var obSub = open
        ? '성경을 사모하는 그리스도인들이 초교파로 함께 모여<br>' + PLAN.startText + '부터 ' + PLAN.readDays + '일(주 5일) · 1,189장<br>BTL 바이블 타임라인'
        : PLAN.startText + '부터 ' + PLAN.readDays + '일, 1,189장.<br>' + esc(S.roomName) + '가 같은 방에서 함께 읽습니다.';
      el.innerHTML = '<div class="ob-card">' +
        '<div class="ob-brand">' + (ch
          ? '<div class="ob-titleplate">' +
            '<img class="tp-ko" src="assets/bg/btl-title-ko.png" alt="" draggable="false">' +
            '<img class="tp-btl" src="assets/bg/btl-lettering-btl.png" alt="" draggable="false">' +
            '<img class="tp-tl" src="assets/bg/btl-lettering-timeline.png" alt="Bible Timeline" draggable="false">' +
            '<em class="ch-pill">' + (open ? '초교파' : esc(S.roomName)) + '</em></div><h1 class="ob-h1-sr">' + esc(obTitle) + '</h1>'
          : mark().replace('class="mark"', 'class="mark ob-mark"') + '<h1>' + esc(obTitle) + '</h1>') +
        '<p class="ob-sub">' + obSub + '</p>' +
        /* 2026-12-25 목사님 지시 — 제목 아래 유튜브(BTL 재생목록) 링크. 2026-12-26 교회 방은 숨김 */
        (pub ? '<a class="ob-yt" href="https://www.youtube.com/playlist?list=PLGJzKq3hB00k" target="_blank" rel="noopener">▶ 유튜브에서 BTL 영상 보기</a>' : '') +
        '</div>' +
        '<div class="ob-fields">' +
        '<div class="field"><label for="obName">이름</label><input class="inp" id="obName" data-focus="obName" placeholder="' + (open ? '예: 김은혜' : '예: 이서연') + '" autocomplete="name"></div>' +
        '<div id="obMatch" class="ob-match" hidden></div>' +
        (open
          ? '<div class="ob-two">' +
            '<div class="field"><label for="obRole">직분</label><select class="inp" id="obRole">' +
              CH_ROLES.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join('') + '</select></div>' +
            '<div class="field"><label for="obAge">나이대</label><select class="inp" id="obAge"><option value="">선택</option>' +
              AGE_BANDS.map(function (a) { return '<option value="' + esc(a) + '">' + esc(a) + '</option>'; }).join('') + '</select></div>' +
            '</div>' +
            '<div class="field"><label>성별</label><div class="ob-seg" id="obSexRow">' +
              '<button type="button" class="ob-opt" data-act="ob-sex" data-v="남">남</button>' +
              '<button type="button" class="ob-opt" data-act="ob-sex" data-v="여">여</button>' +
            '</div><input type="hidden" id="obSex" value=""></div>'
          : '<div class="field"><label>직분 <span class="hint">(선택)</span></label>' +
            '<button type="button" class="ob-dept" id="obDeptBtn" data-act="ob-dept-open" aria-haspopup="dialog">' +
            '<span id="obDeptTxt">직분 선택</span>' + ico('right', 15) + '</button>' +
            '<input type="hidden" id="obDept"></div>') +
        '<div id="obPwWrap" class="ob-pw-wrap" hidden></div></div>' +
        '<button class="btn btn-gold" id="obStart">함께 시작하기</button>' +
        '<button class="btn btn-line" data-act="qmode" style="width:100%;margin-top:8px">이름 없이 문제부터 풀기</button>' +
        '<div class="ob-note">' + (open
          ? '이름·직분·성별·나이대는 같은 방 참여자에게 보여집니다.<br>회원가입 없이 바로 시작하고, 초교파 누구나 함께 읽습니다. 매일 점수가 쌓여 최상위권은 리더보드에 노출됩니다. 묵상은 같은 방에 함께 공개됩니다.'
          : '회원가입 없이 바로 시작합니다. 이 방은 교인 명부에 있는 성도만 들어올 수 있습니다. 이름·완료 여부·묵상은 같은 방에 함께 공개됩니다.') + '</div>' +
        '<section class="ob-board"><div class="ob-hd"><h3>' + '챌린지 리더보드' + ' <i class="ob-demo" id="obDemoTag" hidden>데모</i></h3>' + '<span>상위 3명</span>' + '</div>' +
        '<div id="obBoard"></div></section>' +
        '<section class="ob-people"><div class="ob-hd"><h3>함께하는 사람</h3><span id="obPeopleN"></span></div>' +
        '<div id="obPeople"></div></section>' +
        (isPublicRoom() ? '' : '<a class="ob-admin" href="admin.html?room=' + encodeURIComponent(S.room) + '">관리자 화면</a>') + '</div>';
      $('#obStart').addEventListener('click', function () {
        var name = ($('#obName').value || '').trim();
        var dept = ($('#obDept') ? $('#obDept').value : '').trim();
        if (!name) { $('#obName').focus(); toast('이름을 적어 주세요'); return; }
        if (isOpenEntry()) {
          var role = ($('#obRole') ? $('#obRole').value : '') || '성도';
          var sex = ($('#obSex') ? $('#obSex').value : '');
          var age = ($('#obAge') ? $('#obAge').value : '');
          if (!sex) { toast('성별을 골라 주세요'); return; }
          if (!age) { if ($('#obAge')) $('#obAge').focus(); toast('나이대를 골라 주세요'); return; }
          obSubmit(name, dept, { role: role, sex: sex, ageBand: age });
        }
        else waitRoster().then(function () { obSubmit(name, dept); });
      });
      $('#obName').addEventListener('input', obRenderMatch);
      if ($('#obDept')) $('#obDept').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#obStart').click(); });
      $('#obName').addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        if (obNeedPw() && $('#obPw')) $('#obPw').focus();
        else if ($('#obDept')) $('#obDept').focus();
        else $('#obStart').click();
      });
    }
    el.hidden = false;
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
    var read = obNum(m.readScore), med = obNum(m.medScore), talk = obNum(m.talkScore), cheer = obNum(m.cheerScore), quiz = obNum(m.quizScore), total = obNum(m.score);
    if (read == null) read = obNum(sc.read); if (read == null) read = obNum(sc.reading);
    if (med == null) med = obNum(sc.med); if (med == null) med = obNum(sc.meditation);
    if (talk == null) talk = obNum(sc.talk);
    if (cheer == null) cheer = obNum(sc.cheer);
    if (quiz == null) quiz = obNum(sc.quiz);
    if (total == null) total = obNum(sc.total); if (total == null) total = obNum(m.points); if (total == null) total = obNum(m.totalScore);
    var has = (read != null || med != null || talk != null || cheer != null || quiz != null || total != null);
    if (read == null) read = 0; if (med == null) med = 0; if (talk == null) talk = 0; if (cheer == null) cheer = 0; if (quiz == null) quiz = 0;
    if (total == null) total = read + med + talk + cheer + quiz;
    return { read: read, med: med, talk: talk, cheer: cheer, quiz: quiz, total: total, has: has };
  }
  function obMembers() {
    var hid = (S.admin && Array.isArray(S.admin.hidden)) ? S.admin.hidden : [];
    var out = [], byKey = {};
    Object.keys(S.members).forEach(function (id) {
      var m = S.members[id];
      if (!m || !m.name || m.mergedInto || hid.indexOf(id) >= 0) return;
      var d = m.done || {};
      var sc = obScore(m);
      /* 2026-12-27 — 같은 이름·직분·나이대·성별(personKey)의 기록이 여럿이면 입장 화면도 한 사람 한 줄로 합친다 */
      var pk2 = personKey(m), same = byKey[pk2];
      if (same) {
        for (var k2 in d) { if (d[k2] && !same._d[k2]) { same._d[k2] = d[k2]; } }
        if (sc.total > same.total) { same.read = sc.read; same.med = sc.med; same.talk = sc.talk; same.cheer = sc.cheer; same.quiz = sc.quiz; same.total = sc.total; same.has = same.has || sc.has; }
        return;
      }
      var ent = { id: id, name: m.name, dept: m.dept || '', role: m.role || '', sex: m.sex || '', ageBand: m.ageBand || '',
        days: 0, ch: 0, read: sc.read, med: sc.med, talk: sc.talk, cheer: sc.cheer, quiz: sc.quiz, total: sc.total, has: sc.has,
        _d: Object.assign({}, d) };
      byKey[pk2] = ent; out.push(ent);
    });
    out.forEach(function (o) {
      var days = 0, ch = 0;
      for (var k in o._d) { if (o._d[k]) { var pk = planOf(+k); if (pk) { if (isReadDay(+k)) days++; ch += pk.chapters; } } }
      o.days = days; o.ch = ch; delete o._d;
    });
    out.sort(function (a, b) {
      if (b.total !== a.total) return b.total - a.total;
      if (b.days !== a.days) return b.days - a.days;
      return b.ch - a.ch;
    });
    return out;
  }
  function obPct(v, max) { var p = Math.max(0, Math.min(1, (v || 0) / max)); return (p * 100).toFixed(1) + '%'; }
  function obNum1(v) {
    var n = Math.round((+v || 0) * 10) / 10;
    return n % 1 === 0 ? n.toLocaleString('ko-KR') : n.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  function obPodiumHTML(list) {
    /* 2026-12-25 목사님 지시 — 입장 화면 리더보드도 번호와 이름만 */
    return '<div class="pod-row">' + list.map(function (m, i) {
      var rk = i + 1;
      return '<div class="pod rk' + rk + '"><span class="rk-b">' + rk + '</span>' +
        '<span class="pod-nm"><b>' + esc(m.name) + (m.twice ? '<span class="selfmark">2독</span>' : '') + '</b></span></div>';
    }).join('') + '</div>';
  }
  function obRenderBoard() {
    var box = $('#obBoard'); if (!box) return;
    var list = obMembers();
    if (!list.length) {
      box.innerHTML = '<div class="ob-empty">아직 함께하는 분이 없습니다 · 첫 번째로 시작해 보세요</div>';
      return;
    }
    var anyScore = list.some(function (m) { return m.total > 0; });
    /* 2026-12-25 목사님 지시 — 입장 화면 리더보드도 한 줄에 1·2·3 세 사람 나란히 */
    if (isChallenge()) {
      box.innerHTML = obPodiumHTML(list.slice(0, 3)) + (!anyScore ? '<div class="ob-hint">' + PLAN.startText + '부터 점수가 쌓입니다</div>' : '');
      var ppl2 = $('#obPeople');
      if (ppl2) {
        var psec2 = ppl2.closest ? ppl2.closest('.ob-people') : null;
        if (psec2) psec2.style.display = 'none';
        ppl2.innerHTML = '';
      }
      return;
    }
    var html =
      '<ol class="ob-rank">' + list.slice(0, isChallenge() ? 3 : 10).map(function (m, i) {
      var rk = i + 1, cls = rk <= 3 ? ' rk' + rk : '';
      return '<li class="ob-row' + cls + '">' +
        '<div class="rk-top"><span class="rk-b">' + rk + '</span>' +
        '<span class="av ' + avClass(m.id) + '">' + esc(firstName(m.name)) + '</span>' +
        '<span class="nm"><b>' + esc(m.name) + (m.twice ? '<i class="dbl">2독</i>' : '') + '</b><span>' + esc(whoMeta(m)) + ' · ' + m.days + '일 · ' + m.ch + '장</span></span>' +
        '<span class="tot"><b>' + obNum1(m.total) + '</b><small>점</small></span></div>' +
        '<div class="ob-bars' + (isChallenge() ? ' five' : '') + '">' +
        '<div class="bcol br"><span class="bl">읽기 <b>' + obNum1(m.read) + '</b></span><i><b style="width:' + obPct(m.read, SCORE.read) + '"></b></i></div>' +
        '<div class="bcol bm"><span class="bl">묵상 <b>' + obNum1(m.med) + '</b></span><i><b style="width:' + obPct(m.med, SCORE.med) + '"></b></i></div>' +
        (isChallenge() ? '<div class="bcol bt"><span class="bl">나눔 <b>' + obNum1(m.talk) + '</b></span><i><b style="width:' + obPct(m.talk, SCORE.talk) + '"></b></i></div>' + '<div class="bcol bc"><span class="bl">응원 <b>' + obNum1(m.cheer) + '</b></span><i><b style="width:' + obPct(m.cheer, SCORE.cheer) + '"></b></i></div>' : '') +
        '<div class="bcol bq"><span class="bl">퀴즈 <b>' + obNum1(m.quiz) + '</b></span><i><b style="width:' + obPct(m.quiz, SCORE.quiz) + '"></b></i></div>' +
        '</div></li>';
    }).join('') + '</ol>';
    if (!anyScore) html += '<div class="ob-hint">' + PLAN.startText + '부터 점수가 쌓입니다</div>';
    box.innerHTML = html;

    var ppl = $('#obPeople'); if (!ppl) return;
    /* 2026-12-24 목사님 지시 — 챌린지 방(공개)에서는 상위 3명 외에는 누가 읽는지 보이지 않게 한다 */
    if (isChallenge()) {
      var psec = ppl.closest ? ppl.closest('.ob-people') : null;
      if (psec) psec.style.display = 'none';
      ppl.innerHTML = '';
      return;
    }
    var n = $('#obPeopleN'); if (n) n.textContent = list.length + '명';
    ppl.innerHTML = '<div class="ob-people-grid">' + list.map(function (m) {
      return '<button type="button" class="ob-person" data-ob-name="' + esc(m.name) + '" data-ob-dept="' + esc(m.dept) + '">' +
        '<span class="av ' + avClass(m.id) + '">' + esc(firstName(m.name)) + '</span>' +
        '<span class="pt"><b>' + esc(m.name) + '</b><span>' + esc(whoMeta(m)) + '</span></span></button>';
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

  /* 2026-12-25 목사님 지시 — 내 기록 화면 왼쪽 위 BTL 금박 심벌을 세 번 누르면 관리자 화면으로. 화면에는 아무 표시도 두지 않는다 */
  var sealN = 0, sealLast = 0;
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.appbar-title.has-badge .brand-badge') : null;
    if (!t || !isChallenge() || S.tab !== 'me') return;
    var now = Date.now();
    if (now - sealLast > 1400) sealN = 0;
    sealLast = now; sealN++;
    if (sealN >= 3) { sealN = 0; location.href = 'admin.html?room=' + encodeURIComponent(S.room); }
  }, true);

  /* 2026-12-24 목사님 지시 — 시작일 전에는 어느 것을 눌러도 잠금 안내가 먼저 뜬다(관리자 입구는 통과) */
  document.addEventListener('scroll', function (e) {
    if (e.target && e.target.id === 'memPager') memSetDot();
  }, true);
  document.addEventListener('click', function (e) {
    if (!isBeforeStart()) return;
    var c = e.target && e.target.closest ? e.target : null;
    if (c && c.closest('#prelock')) { var plk = $('#prelock'); if (plk) plk.hidden = true; return; }
    /* 시작일 전 닫는 것 — «읽었다» 표시, 그날 성경 읽기, 그리고 퀴즈(2026-12-28 목사님 지시: 오픈 전에는 문제를 못 풀게). 회원가입·참여자 등록·응원은 그대로 연다 */
    if (c && c.closest('[data-act="toggle-done"], [data-act="toggle-done-sheet"], [data-act="day-open"], [data-act="quiz-open"], [data-act="qmode"], [data-act="qfree"], [data-act="quiz-retry"], [data-act="tb-vchk"], [data-act="tb-done-lock"], [data-act="tb-round2"], [data-act="tb-round3"], [data-act="set-round"]')) {
      e.preventDefault(); e.stopPropagation();
      prelockShow();
    }
  }, true);

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) {
      if (e.target.id === 'sheetDim') closeSheet();
      /* 2027-01-01 목사님 지시 — 오늘의 퀴즈 카드를 눌러도 연다(잠겨 있으면 안내표) */
      var qc = e.target.closest ? e.target.closest('.card.quiz[data-quiz-day]') : null;
      if (qc) quizStart(+qc.getAttribute('data-quiz-day') || curDay());
      return;
    }
    var act = t.getAttribute('data-act');
    var day = +t.getAttribute('data-day');

    /* 「읽었어요」를 누른 단추 자리 — 잎 5장이 이 자리에서 날아오른다(완료로 바뀔 때만 씀) */
    if (act === 'toggle-done' || act === 'tb-done-lock' || act === 'toggle-done-sheet') {
      var fr = t.getBoundingClientRect();
      BTL_LEAF_FROM = { left: fr.left, top: fr.top, width: fr.width, height: fr.height, bottom: fr.bottom, at: Date.now() };
    }

    if (act === 'tab') { setTab(t.getAttribute('data-tab')); return; }
    if (act === 'btl-audio') { btlAudioToggle(+t.getAttribute('data-day') || curDay()); return; }
    if (act === 'tb-tab') { tbTabSelect(+t.getAttribute('data-day') || curDay(), t.getAttribute('data-key') || ''); return; }
    if (act === 'tb-vchk') { tbvToggle(+t.getAttribute('data-day') || curDay(), t.getAttribute('data-key') || '', +t.getAttribute('data-v') || 0, t); return; }
    if (act === 'tb-done-lock') {
      var lkn = day || curDay(), lhs = tbvStats(lkn);
      if (lhs.all) { setDone(lkn, true); return; }
      toast(lhs.pending ? '본문을 불러오는 중이에요 · 잠시 뒤에 다시 눌러 주세요' : ('아직 다 읽지 않았어요 · ' + lhs.read + '/' + lhs.total + '절'));
      return;
    }
    if (act === 'tb-round2') {
      var r2n = day || curDay(), r2s = tbvStats(r2n);
      if (r2s.phase === 2 && r2s.ready2) { setRound(r2n, 2); return; }
      return;
    }
    if (act === 'tb-round3') {
      var r3n = day || curDay(), r3s = tbvStats(r3n);
      if (r3s.phase === 3 && r3s.ready3) { setRound(r3n, 3); return; }
      return;
    }
    if (act === 'tb-step') { tbStep(+t.getAttribute('data-day') || curDay(), +t.getAttribute('data-step') || 0); return; }
    if (act === 'btl-bg') { sheetBtlBg(+t.getAttribute('data-day') || curDay()); return; }
    if (act === 'tb-fs') { tbFsSet(t.getAttribute('data-fs')); return; }
    if (act === 'settings') { sheetSettings(); return; }
    if (act === 'ob-sex') {
      var sv = t.getAttribute('data-v') || '';
      var sbox = $('#obSex'); if (sbox) sbox.value = sv;
      $$('#obSexRow .ob-opt').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-v') === sv); });
      return;
    }
    if (act === 'pf-sex') {
      var pv = t.getAttribute('data-v') || '';
      var pbox = $('#pfSex'); if (pbox) pbox.value = pv;
      $$('#pfSexRow .ob-opt').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-v') === pv); });
      return;
    }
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
    if (act === 'mem-prev' || act === 'mem-next') { memPage(act === 'mem-next' ? 1 : -1); return; }
    if (act === 'copy-acc') {
      var acc = '3333-39-2548341';
      var done = function () { toast('계좌번호를 복사했습니다', true); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(acc).then(done).catch(function () { toast(acc); });
      } else { toast(acc); }
      return;
    }
    if (act === 'av-pick') { sheetAvatar(); return; }
    if (act === 'av-set') { S.me.avatar = +t.getAttribute('data-n') || 1; saveLocal(); closeSheet(); pushMine(); render(); return; }
    if (act === 'talk-send') { sendTalk(); return; }
    if (act === 'talk-cmt') { sheetTalkComments(t.getAttribute('data-id')); return; }
    if (act === 'tcmt-send') { sendTalkComment(t.getAttribute('data-id')); return; }
    if (act === 'tcmt-del') { deleteTalkComment(t.getAttribute('data-id')); return; }
    if (act === 'notice-more') { S.noticesOpen = !S.noticesOpen; render(); return; }
    if (act === 'talk-del') { sheetTalkDel(t.getAttribute('data-id')); return; }
    if (act === 'talk-del-ok') { var tid = t.getAttribute('data-id'); closeSheet(); deleteTalk(tid); return; }
    if (act === 'edit-profile') { sheetProfile(); return; }
    if (act === 'toggle-done') { setDone(day, !S.done[day]); return; }
    if (act === 'set-round') {
      /* 2027-01-01 목사님 지시 — 독수는 날 본문을 절마다 다 체크해 완독했을 때만 오른다(1독 → 2독 → 3독, 3독이 끝).
         칩을 눌러도 절을 다 채우기 전에는 오르지 않고 안내만 준다. 내리는 것(1독으로)은 그대로. */
      var srn = day || curDay(), sn = +t.getAttribute('data-n') || 1;
      if (isReadDay(srn) && sn > 1 && sn > Math.max(1, roundsOf(srn))) {
        var sst = tbvStats(srn);
        var sok = (sn === 2 && sst.phase === 2 && sst.ready2) || (sn === 3 && sst.phase === 3 && sst.ready3);
        if (!sok) {
          var smsg;
          if (sn > 3) smsg = '독수 표시는 3독까지예요';
          else if (sn === 2) smsg = sst.phase === 1 ? '절마다 다 체크하고 「읽었어요」를 누른 뒤에 2독이 됩니다' : '절을 모두 다시 체크하면 2독이 됩니다';
          else smsg = sst.phase === 1 ? '절마다 다 체크하고 「읽었어요」 → 「2독 읽었어요」를 누른 뒤에 3독이 됩니다'
            : (sst.phase === 2 ? '「2독 읽었어요」로 2독을 마친 뒤 절을 모두 다시 체크하면 3독이 됩니다' : '절을 모두 다시 체크하면 3독이 됩니다');
          toast(smsg);
          return;
        }
      }
      setRound(srn, sn); return;
    }
    if (act === 'quiz-open') { quizStart(day); return; }
    if (act === 'qmode') { quizModeSheet(); return; }
    if (act === 'qfree') {
      var qn = t.getAttribute('data-n');
      freeQuizStart(t.getAttribute('data-mode'), qn == null ? 10 : +qn);
      return;
    }
    if (act === 'quiz-ans') { quizPick(+t.getAttribute('data-i')); return; }
    if (act === 'quiz-next') { quizNext(); return; }
    if (act === 'quiz-prev') {
      if (S.quizRun && S.quizRun.idx > 0) { S.quizRun.idx--; quizSheetRender(); }
      return;
    }
    if (act === 'quiz-retry') { if (isFreeRun(S.quizRun)) { freeQuizStart(S.quizRun.mode, S.quizRun.list.length); } else { quizStart(day); } return; }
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
    if (act === 'edit-med' || act === 'med-open') {
      var mm = myMedForDay(day);
      if (mm) S.draft = { day: day, text: mm.text, open: true, pub: isPublicRoom() ? true : mm.public !== false, tags: mm.tags || [] };
      else S.draft = { day: day, text: (S.draft && S.draft.day === day) ? (S.draft.text || '') : '', open: true, pub: true, tags: [] };
      render();
      var ta = $('[data-focus="med"]'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      return;
    }
    if (act === 'med-fold') {
      if (S.draft) S.draft.open = false;
      render();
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
    if (act === 'cheer-emoji') {
      sendCheer(t.getAttribute('data-who'), t.getAttribute('data-emoji'));
      return;
    }
    if (act === 'dept-pick') {
      var v = t.getAttribute('data-dept');
      var inp = $('#pfDept'); if (inp) inp.value = v;
      $$('.tagrow .tag', $('#sheet')).forEach(function (x) { x.classList.remove('on'); if (x.getAttribute('data-dept') === v) x.classList.add('on'); });
      return;
    }
    if (act === 'save-profile') {
      var nm = ($('#pfName').value || '').trim();
      if (!nm) { toast('이름을 적어 주세요'); return; }
      if (isPublicRoom()) {
        var rl = ($('#pfRole') ? $('#pfRole').value : '') || '성도';
        var sx = ($('#pfSex') ? $('#pfSex').value : '');
        var ag = ($('#pfAge') ? $('#pfAge').value : '');
        if (!sx) { toast('성별을 골라 주세요'); return; }
        if (!ag) { if ($('#pfAge')) $('#pfAge').focus(); toast('나이대를 골라 주세요'); return; }
        S.me.name = nm.slice(0, 20); S.me.role = rl; S.me.sex = sx; S.me.ageBand = ag;
        saveLocal(); pushMine();
        S.myMeds.forEach(function (m) {
          if (FB.ready) FB.db.doc('bible2027/' + S.room + '/meditations/' + m.id).set(myAuthor(), { merge: true }).catch(function () {});
        });
        closeSheet(); render(); toast('내 정보를 저장했습니다', true); return;
      }
      var dpEl = $('#pfDept');
      var dp = dpEl ? (dpEl.value || '').trim() : (S.me.dept || '').trim();
      S.me.name = nm.slice(0, 20); S.me.dept = dp.slice(0, 24);
      saveLocal(); pushMine();
      S.myMeds.forEach(function (m) {
        if (FB.ready) FB.db.doc('bible2027/' + S.room + '/meditations/' + m.id).set({ name: S.me.name, dept: S.me.dept }, { merge: true }).catch(function () {});
      });
      closeSheet(); render(); toast('이름·직분을 저장했습니다', true); return;
    }
    if (act === 'export') {
      var blob = new Blob([JSON.stringify({ me: S.me, done: S.done, later: S.later, amens: S.amens,
        comments: S.comments, meds: allMyMeds() }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = '성경일독-내기록-' + todayISO() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      toast('내 기록을 내려받았습니다'); return;
    }
    if (act === 'reset-me') {
      openSheet('<div class="sh-top"><div><h2>내 기록 초기화</h2><p>완료 표시, 묵상, 아멘, 댓글이 이 기기와 공동체에서 모두 지워집니다.</p></div>' +
        '<button class="x" data-act="sheet-close" aria-label="닫기">' + ico('close', 15) + '</button></div>' +
        '<div class="sh-body"><div class="sheet-note">초기화하기 전 기록은 자동으로 한 벌 백업됩니다. 실수로 초기화했어도 관리자가 안에서(관리자 화면) 되돌릴 수 있습니다.</div></div>' +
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
      /* 2026-12-26 목사님 지시 — 지우기 직전에 그 사람의 member 문서(전부)와 meditations 문서들을 통째로
         bible2027/{ROOM}/resetBackup/{uid} 에 백업한다. 백업 저장이 실패하면 초기화하지 않는다. */
      if (RESET_BUSY) return;
      if (!FB.ready || !FB.uid) { toast('지금은 연결되지 않아 초기화할 수 없습니다. 잠시 후 다시 시도해 주세요'); return; }
      RESET_BUSY = true;
      var oldMeds = allMyMeds();
      var uidNow = myDocId();          /* 내 기록 문서 열쇠(이어 쓴 대표 문서일 수 있음) */
      var ownerNow = FB.uid;           /* 묵상 문서의 주인은 이 기기의 익명 열쇠 */
      var roomBase = 'bible2027/' + S.room;
      var mref = FB.db.doc(roomBase + '/members/' + uidNow);
      var mcol = FB.db.collection(roomBase + '/meditations');
      mref.get().then(function (msnap) {
        var memberData = (msnap && msnap.exists) ? (msnap.data() || {}) : {};
        return mcol.where('owner', '==', ownerNow).get().then(function (qs) {
          var meds = {};
          qs.forEach(function (doc) { meds[doc.id] = doc.data() || {}; });
          var extra = oldMeds.filter(function (m) { return m && m.id && !meds[m.id]; });
          return Promise.all(extra.map(function (m) {
            return mcol.doc(m.id).get().then(function (s) { if (s && s.exists) meds[m.id] = s.data() || {}; }).catch(function () {});
          })).then(function () {
            extra.forEach(function (m) {
              if (meds[m.id]) return;
              meds[m.id] = { owner: ownerNow, day: m.day, text: m.text, public: !!m.public, tags: m.tags || [], at: m.at || '' };
            });
            return FB.db.doc(roomBase + '/resetBackup/' + uidNow).set({
              at: new Date().toISOString(), name: S.me.name || '', uid: uidNow, member: memberData, meds: meds
            });
          });
        });
      }).then(function () {
        /* 백업 저장 완료 — 이제 지운다 */
        S.done = {}; S.later = {}; S.amens = {}; S.comments = []; S.cheers = [];
        S.rounds = {}; S.dayQuiz = {}; S.quizRun = null; S.talkDays = {}; S.cheerDays = {};
        S.meds = []; S.myMeds = [];
        saveLocal();
        var resetDoc = {
          name: S.me.name, done: {}, later: {}, amens: {}, comments: [], cheers: [],
          scores: { read: 0, med: 0, talk: 0, cheer: 0, quiz: 0, total: 0 },
          rounds: 1, dayRounds: {}, quiz: {}, updatedAt: new Date().toISOString()
        };
        if (isOpenEntry()) { resetDoc.role = S.me.role || '성도'; resetDoc.sex = S.me.sex || ''; resetDoc.ageBand = S.me.ageBand || ''; }
        else resetDoc.dept = S.me.dept;
        resetDoc.avatar = S.me.avatar ? +S.me.avatar : 0;
        resetDoc.talk = {}; resetDoc.cheer = {};
        mref.set(resetDoc, { merge: false }).catch(function () {});
        oldMeds.forEach(function (m) {
          FB.db.doc(roomBase + '/meditations/' + m.id).delete().catch(function () {});
        });
        RESET_BUSY = false;
        closeSheet(); render();
        toast('내 기록을 초기화했습니다 · 관리자 화면에서 되돌릴 수 있습니다', true);
      }).catch(function () {
        RESET_BUSY = false;
        toast('잠시 후 다시 시도해 주세요 (초기화 전 기록을 저장하지 못했습니다)');
      });
      return;
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t) return;
    if (t.getAttribute && t.getAttribute('data-act') === 'talk-input') {
      S.talkDraft = t.value;
      var tc = $('#talkCnt'); if (tc) tc.textContent = t.value.length + '/300';
      return;
    }
    if (t.getAttribute && t.getAttribute('data-act') === 'tcmt-input') {
      S.commentDraft = t.value;
      var tc2 = $('#tcmtCnt'); if (tc2) tc2.textContent = t.value.length + '/300';
      return;
    }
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
      toast(v ? dayWord(+v) + ' 미리보기로 열었습니다' : '실제 오늘로 돌아왔습니다', true);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'talk-input') {
      e.preventDefault(); sendTalk(); return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'tcmt-input') {
      e.preventDefault(); sendTalkComment(e.target.getAttribute('data-chat')); return;
    }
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
      var rm = q.get('room');
      if (rm) setRoom(rm);
      /* 2026-12-26 — 시작 전 잠금 안내의 「관리자」 링크도 지금 방 코드를 붙인다(방 코드를 잃고 gvch 로 떨어지지 않게) */
      var pla = document.querySelector('.prelock-admin');
      if (pla) pla.setAttribute('href', 'admin.html?room=' + encodeURIComponent(S.room));
      /* 교회가 산 방 주소 — ?room=방코드&name=교회명. 이름이 오면 방 이름으로 씁니다. */
      var nm = String(q.get('name') || '').replace(/[<>]/g, '').trim().slice(0, 40);
      if (nm) { S.roomName = nm; roomNameGiven = true; }
      applyPlan(planKeyOfRoom(S.room));
      applyRoomManifest();
      var d = parseInt(q.get('day'), 10);
      if (d >= 1 && d <= TOTAL_DAYS) { S.preview = d; }
      var tab = q.get('tab');
      if (tab && ['today', 'plan', 'feed', 'talk', 'together', 'me'].indexOf(tab) >= 0) S.tab = tab;
      /* ?quiz=1|practice|exam|all — 이름 넣기없이 문제부터 바로 연다(폰 링크용) */
      var qz = q.get('quiz');
      if (qz != null && qz !== '' && qz !== '0') {
        var qmode = qz === 'exam' ? 'exam' : 'practice';
        var qn = parseInt(q.get('n'), 10);
        if (qz === 'all') { qmode = 'practice'; qn = 0; }
        else if (!(qn >= 0)) qn = qmode === 'exam' ? 20 : 10;
        S.autoQuiz = { mode: qmode, n: qn };
      }
    } catch (e) {}
  }

  var planLoading = false;
  function switchPlan(key) {
    if (!PLANS[key] || key === PLAN.key || planLoading) return;
    planLoading = true;
    applyPlan(key);
    fetch(PLAN.file, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (plan) {
      if (Array.isArray(plan) && plan.length) { S.plan = plan; TOTAL_DAYS = plan.length; }
      planLoading = false;
      scheduleRender();
    }).catch(function () { planLoading = false; });
  }

  function boot() {
    loadLocal();
    tbvLoad();          /* 절마다 체크(읽은 절 금빛) — 이 기기에 저장한 절 체크 상태 */
    initFromURL();
    fetch(PLAN.file, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (plan) {
      S.plan = plan;
      TOTAL_DAYS = plan.length;
      if (S.preview && S.preview > TOTAL_DAYS) S.preview = TOTAL_DAYS;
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
        if (S.autoQuiz) { var aq = S.autoQuiz; S.autoQuiz = null; freeQuizStart(aq.mode, aq.n); }
      });
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js?v=20270101btlverse4').catch(function () {});
      }
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') heartbeatLastSeen();
        else logVisitOut();
      });
      window.addEventListener('pagehide', logVisitOut);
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
    freeQuizStart: freeQuizStart, quizModeSheet: quizModeSheet,
    dayScoreOf: dayScoreOf, roundsOf: roundsOf, BQ: BQ,
    tbvStats: tbvStats, tbvToggle: tbvToggle, tbvPaint: tbvPaint, tbvLoad: tbvLoad, TBV: TBV,
    stopSync: function () {
      (FB.unsub || []).forEach(function (f) { try { f(); } catch (e) {} });
      FB.unsub = []; FB.ready = false;
      if (HB.timer) { clearInterval(HB.timer); HB.timer = null; }
    }
  };
})();
