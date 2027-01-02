/* =====================================================================
   글로벌비전교회 교육자 사역 앱 — app.js (1차본, 2026-12-27)
   · 저장: js/store.js (이 기기 localStorage + 교회 공유 저장 Firebase Firestore · gd27/gvch-edu-state)
   · 웹주보·UUPG: 열릴 때마다 gvch-home-bg의 jubo-data.js · uupg-data.js를 직접 읽음
                  (네트워크가 없을 때만 저장해 둔 마지막 사본 / 내장 사본)
   ===================================================================== */
(function () {
'use strict';

var SEED = window.EDU_SEED || { issues: [], uupgItems: [], verses: [], gcal: [] };
var Store = window.EduStore;

var DATA_BASE = 'https://aichurchsystem.github.io/gvch-home-bg/';
var JUBO_PAGE = DATA_BASE + 'jubo.html';
var JUBO_APP = 'https://aichurchsystem.github.io/jubo-preview/';
var GV_HOME = 'https://aichurchsystem.github.io/gvch-home-bg/';
var GV_MOTTO_2027 = '한 영혼을 향해 전력하는 교회!';
var GV_GOAL_2027 = '말씀으로 무장하고 무릎으로 승부하자!';
var GV_SONG_2027 = '보내소서';
var UUPG_PAGE = DATA_BASE + 'uupg.html';

var ADMIN_ID = 'church';
var ADMIN_PW = '0000';
var MASTER_KEY = 'church0515';   /* 대소문자 무관 */

/* ---------- 주일 헌금 명단 — 홈페이지 서버(api.gvchurch.kr · data:offerings)와 바로 연동 (2027-01-02 목사님 지시) ----------
 * · 「예배」 화면 안의 「헌금 명단」 서브탭 — 박재용 목사 · 전자옥 전도사(관리자 포함)만 본다
 * · 저장소는 홈페이지 서버 하나뿐 — 이 앱의 Firestore(gd27/gvch-edu-state)에는 남기지 않는다
 * · 로그인한 코드로 offeringAppLogin 을 불러 받은 offering_only 토큰을 sessionStorage 에만 잠시 둔다 (로그아웃 때 지움) */
var OFFERING_API = 'https://api.gvchurch.kr/api';
var OFFERING_TOKEN_KEY = 'gvch-edu-offering-token-v1';
var OFFERING_BAND_DEFAULT = '향기로운 예물';

/* ---------- 네 교역자 + 간사(교육자) — 미리 만들어 둔 4자리 코드 (관리자 화면에서 바꿈) ---------- */
/* 2027-01-02 목사님 지시 — 간사도 들어와서 예배 설교자 화면을 본다. 이름·역할 모두 「간사」, 코드 5193.
   2027-01-02 지시 — 사임한 전도사(주보 1/3)는 교역자 목록에서 빼고 그 코드로는 들어오지 못한다 (store.js BLOCKED_EDU_*) */
var EDUCATORS = [
  { id: 'park',   name: '박재용 목사', role: '담임목사', code: '7352' },
  { id: 'kim',    name: '김성미 목사', role: '부목사',   code: '4821' },
  { id: 'jeonmy', name: '전미영 강도사', role: '강도사', code: '6094' },
  { id: 'jeonok', name: '전자옥 전도사', role: '전도사', code: '8357' },
  { id: 'gansa',  name: '간사', role: '간사', code: '5193' }
];

/* ---------- 예배 준비 체크리스트 ---------- */
var CHECK_MAIN = [
  { id: 'm1',  label: '강단 모니터' },
  { id: 'm2',  label: '방송실 모니터' },
  { id: 'm3',  label: '음향 마이크' },
  { id: 'm4',  label: '강대상 마이크' },
  { id: 'm5',  label: '기도자 마이크' },
  { id: 'm6',  label: '녹화 카메라' },
  { id: 'm7',  label: 'OBS' },
  { id: 'm8',  label: 'PPT' },
  { id: 'm9',  label: '방송 송출' },
  { id: 'm10', label: '강단 현수막' },
  { id: 'm11', label: '절기 및 행사 현수막' }
];
var CHECK_EXTRA = [
  { id: 'x1', label: '카메라 배터리 · SD카드 여유' },
  { id: 'x2', label: 'X32 장면 불러오기' },
  { id: 'x3', label: '조명' }
];
var CHECK_ALL = CHECK_MAIN.concat(CHECK_EXTRA);

/* ---------- 예배 정의 ---------- */
/* 설교 구분 (2026-12-27 목사님): 주일 예배 = 절기 따라 주제 설교 / 수요·금요 철야 = 한 책을 이어 가는 강해(강의) 설교 */
var SVC = {
  /* 2026-12-27 09:05~ 목사님 지시 — 빠진 담당 칸을 다 넣음: 설거지 담당(dishes)·강단 물(water)·주방 담당(kitchen),
     주일 성찬(성찬·분잔·분병 담당), 수요·철야에도 예배 인도·기도 */
  sunday: { name: '주일 예배', time: '오전 11:00', kind: '주제', fields: ['lead', 'prayer', 'uupg', 'offering', 'title', 'scripture', 'preach', 'water', 'kitchen', 'dishes', 'clean'] },
  sunday_last: { name: '주일 예배', time: '오전 11:00', kind: '주제', fields: ['lead', 'prayer', 'uupg', 'offering', 'title', 'scripture', 'preach', 'communion', 'cup', 'bread', 'water', 'kitchen', 'dishes', 'clean'] },
  dream: { name: '꿈이있는 예배', time: '오후 2:00', kind: '', fields: ['lead', 'prayer', 'title', 'scripture', 'preach'] },
  hc: { name: '현천식품 준비 예배', time: '오후 2:00', kind: '', fields: [] },
  site: { name: '현천식품 사업장 예배', time: '오후 5:00', kind: '', fields: [] },
  wed: { name: '수요 예배', time: '오후 7:00', kind: '강해', fields: ['lead', 'prayer', 'series', 'scripture', 'title', 'preach'] },
  fri: { name: '금요 심야 예배', time: '오후 8:00', kind: '강해', fields: ['lead', 'prayer', 'series', 'scripture', 'title', 'preach'] }
};
var FLABEL = {
  lead: '예배 인도', prayer: '기도', uupg: 'UUPG', offering: '헌금 위원', preach: '설교',
  communion: '성찬 담당자', cup: '분잔 담당자', bread: '분병 담당자',
  water: '강단 물', kitchen: '주방 담당', dishes: '설거지 담당', clean: '청소 담당',
  title: '설교 제목', scripture: '설교 본문', series: '강해 시리즈'
};
var VTYPE = { call: '전화', face: '대면', msg: '문자·카톡' };
var VTYPE_ORDER = ['call', 'face', 'msg'];

/* ---------- 사역자 소개 (사진: 박재용 목사만 있음 / 나머지 세 분은 이름 머리글) ---------- */
var STAFF = [
  {
    id: 'park', name: '박재용 목사', role: '담임목사', photo: 'assets/pastor-official.jpg',
    roleFull: '대한예수교장로회 글로벌비전교회 담임목사',
    quote: '"우리가 그를 전파하여 각 사람을 권하고 모든 지혜로 각 사람을 가르침은 그리스도 안에서 완전한 자로 세우려 함이니"',
    quoteCite: '골로새서 1:28',
    bio: [
      '성경 중심의 개혁주의 신학에 뿌리를 두고, 1997년부터 청소년 사역과 다음 세대 교육을 이어 오고 있습니다. 말씀으로 죄의 본성을 드러내어 세상 가치의 벽을 허물고, 그리스도의 복음으로 참 자유와 진리를 가르치며, 그리스도인의 바른 정체성을 세워 완전한 자로 세우는 교회를 꿈꿉니다.',
      '위기청소년과 다음세대를 향한 사랑으로 글로벌비전교회를 섬기고 있습니다.'
    ],
    cols: [
      { h: '학력', items: ['백석대 목회학 석사 (M.Div.)', '백석대 실천신학 석사 (Th.M.)', '백석대 기독교전문대학원 신학 박사 (Th.D.)'] },
      { h: '사역과 경력', items: ['글로벌비전교회 담임목사', '사단법인 GV청소년문화교육원 대표', 'GV청소년선교회 담임', "유튜브 '박재용 목사 설교' · 'AI 목회 도구' 운영"] },
      { h: '강의 분야', items: ['생명존중교육 · 흡연·음주·약물 예방교육 · 성(性)교육', '청소년 복음화 · 설교와 신앙교육', '조직신학 · 웨스트민스터 소요리문답', '목회자를 위한 AI 활용'] },
      { h: '자격', items: ['평생교육사 · 성인권상담사 · 가정폭력상담사', '심리분석사 · 심리상담사 · 약물오남용지도사', '흡연·음주예방교육강사 · 바리스타 1급'] }
    ]
  },
  {
    id: 'kim', name: '김성미 목사', role: '부목사', initial: '김성미', color: 'teal',
    lines: ['글로벌비전교회 부목사', '2024. 5. 5 강도사 부임', '2024. 6. 4 목사 임직']
  },
  {
    id: 'jeonmy', name: '전미영 강도사', role: '강도사', initial: '전미영', color: 'gold',
    lines: ['글로벌비전교회 강도사', '2026. 6. 14 부임']
  },
  {
    id: 'jeonok', name: '전자옥 전도사', role: '전도사', initial: '전자옥', color: 'navy',
    lines: ['글로벌비전교회 전임전도사', '안내 섬김 담당']
  }
];

/* ---------- 아이콘 (인라인 SVG) ---------- */
var ICONS = {
  table: '<path d="M4 5h16v14H4z"/><path d="M4 10h16M4 15h16M10 5v14"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 7a4 4 0 0 1 7 3.4C19 15.6 12 20 12 20z"/>',
  check: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12.5l2.6 2.6L16 9.5"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M4 10h16"/>',
  doc: '<path d="M7 4h7l4 4v12H7z"/><path d="M14 4v4h4M10 12h5M10 16h5"/>',
  cal2: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M4 10h16M9 14h2M14 14h2"/>',
  userplus: '<circle cx="10" cy="8.5" r="3.2"/><path d="M4.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><path d="M18 9v4M16 11h4"/>',
  pray: '<path d="M12 4v7"/><path d="M9 11c0 3 1.3 5 3 7 1.7-2 3-4 3-7"/><path d="M5 20h14"/>',
  people: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.5-3 2.6-4.5 5.5-4.5s5 1.5 5.5 4.5"/><circle cx="17" cy="10" r="2.4"/><path d="M15.5 14.6c2.5-.2 4.4 1.2 5 4.4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5V6M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2L18 18M18 6l-1.8 1.8M7.8 16.2L6 18"/>',
  book: '<path d="M4 5.5c2.8-.8 5.4-.3 8 1.5 2.6-1.8 5.2-2.3 8-1.5v13c-2.8-.8-5.4-.3-8 1.5-2.6-1.8-5.2-2.3-8-1.5z"/><path d="M12 7v13"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 3.8 5.3 3.8 8.5s-1.3 6.1-3.8 8.5c-2.5-2.4-3.8-5.3-3.8-8.5S9.5 5.9 12 3.5z"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4h6v3H9zM8.5 11h7M8.5 15h7"/>',
  church: '<path d="M12 3v18M8.5 8.5h7"/><path d="M5 21h14"/><path d="M6 21V11l6-4 6 4v10"/>',
  logout: '<path d="M10 5H6v14h4"/><path d="M14 8l4 4-4 4M18 12H9"/>'
};
function ic(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>'; }

/* ---------- 날짜 도우미 ---------- */
var WD_KO = ['주일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
var WD_S = ['주일', '월', '화', '수', '목', '금', '토'];
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function isoOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function parseISO(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function addDays(s, n) { var d = parseISO(s); d.setDate(d.getDate() + n); return isoOf(d); }
function wdOf(s) { return parseISO(s).getDay(); }
function weekStart(s) { var d = parseISO(s); d.setDate(d.getDate() - d.getDay()); return isoOf(d); }
function todayISO() { return isoOf(new Date()); }
function thisMonth() { return todayISO().slice(0, 7); }
function addMonths(ym, n) { var d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
function daysInMonth(ym) { return new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(); }
function lastSundayOfMonth(ym) { var d = new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0); d.setDate(d.getDate() - d.getDay()); return isoOf(d); }
function isLastSunday(s) { return wdOf(s) === 0 && s === lastSundayOfMonth(s.slice(0, 7)); }
/* 꿈이있는 예배가 있는 주일인가 — 2027 설교 계획(편성/없음)이 기준.
   2027-01-02 목사님 순환 재편성: 3월~12월 첫째~넷째 주 편성 · 다섯째 주 없는 달(5·8·10월)의 다섯째 주와 1/31·2/28만 없음.
   (설교 계획이 없는 2026년 날짜는 예전대로 마지막 주일만 없음) */
function hasDreamService(s) {
  if (wdOf(s) !== 0) return false;
  var e = planEntryFor('꿈이있는예배', s);
  if (e) return planIsPinned(e);
  return s < '2027-01-01' ? !isLastSunday(s) : false;
}
function firstFridayOfMonth(ym) {
  var d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1);
  d.setDate(1 + ((5 - d.getDay() + 7) % 7));
  return isoOf(d);
}
function isFirstFriday(s) { return wdOf(s) === 5 && s === firstFridayOfMonth(s.slice(0, 7)); }
function siteDateOfWeek(w) { var f = addDays(w, 5); return isFirstFriday(f) ? f : ''; }
function dateLabelKr(s) { var d = parseISO(s); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
function mdLabel(s) { var d = parseISO(s); return (d.getMonth() + 1) + '. ' + d.getDate(); }
function mdnLabel(s) { var d = parseISO(s); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
function weekRangeLabel(w) {
  var a = parseISO(w), b = parseISO(addDays(w, 6));
  return (a.getMonth() + 1) + '. ' + a.getDate() + '(' + WD_S[a.getDay()] + ') ~ ' + (b.getMonth() + 1) + '. ' + b.getDate() + '(' + WD_S[b.getDay()] + ')';
}
function time12(t) {
  if (!t) return '';
  var p = t.split(':'); var h = +p[0], m = +p[1];
  var ap = h < 12 ? '오전' : '오후'; var hh = h % 12; if (hh === 0) hh = 12;
  return ap + ' ' + hh + ':' + pad2(m);
}
function fmtWhen(iso) {
  try {
    var d = new Date(iso); var h = d.getHours(); var ap = h < 12 ? '오전' : '오후'; var hh = h % 12; if (hh === 0) hh = 12;
    return (d.getMonth() + 1) + '. ' + d.getDate() + ' ' + ap + ' ' + hh + ':' + pad2(d.getMinutes());
  } catch (e) { return ''; }
}

/* ---------- 글 도우미 ---------- */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function mdBold(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }

/* `#### app state ####` */
var state = {
  route: 'cover',
  week: weekStart(todayISO()),
  month: thisMonth(),
  checkDate: todayISO(),
  visitWho: null,
  uupgOpen: false,
  linkErr: '',
  ready: false,
  admTab: 'todo',
  memberQuery: '',
  deptId: 'kids',
  exportPhone: false,
  planMonth: '2027-01',
  boardMonth: '',
  boardWeek: '',
  woMonth: '',
  reportOpen: '',
  plan2027Month: '2027-01',
  plan2027Filter: 'all',
  plan2027Scope: 'month',
  coverPlanOpen: false,
  coverPlanDawn: false,
  q: '',
  qDate: '',
  pendingLink: null,
  offeringYear: '',
  offeringSel: '',
  offeringEdit: '',      /* '' 닫힘 | 'new' 새로 올리기 | 'YYYY-MM-DD' 고치기 */
  offeringForm: null
};

/* ---------- 웹주보 · UUPG 실시간 자료 ---------- */
var LIVE = { status: 'idle', jubo: null, uupg: null, at: null, note: '' };

function compactIssue(it) {
  return {
    week: it.week, volume: it.volume || '', issue: it.issue || '', dateLabel: it.dateLabel || '',
    season: it.season || '', sermon: it.sermon || '', scripture: it.scripture || '',
    preacher: it.preacher || '', time: it.time || '', place: it.place || '',
    motto: it.motto || [], order: it.order || [], notices: it.notices || [], uupg: it.uupg || null
  };
}
function compactUupgItem(it) {
  return { id: it.id, no: it.no, title: it.title || '', en: it.en || '', date: it.date || '', imgs: it.imgs || [], b: it.b || [], url: it.url || '' };
}
function fetchScript(url) {
  var ctrl = new AbortController();
  var timer = setTimeout(function () { ctrl.abort(); }, 12000);
  return fetch(url, { signal: ctrl.signal, cache: 'no-cache' }).then(function (r) {
    clearTimeout(timer);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
  }, function (e) { clearTimeout(timer); throw e; });
}
function runDataScript(text, globalName) {
  var w = {};
  var fn = new Function('window', text + '\n;return window["' + globalName + '"];');
  return fn(w);
}
function loadLive() {
  LIVE.status = 'loading';
  if (state.ready) render();
  var p1 = fetchScript(DATA_BASE + 'jubo-data.js');
  var p2 = fetchScript(DATA_BASE + 'uupg-data.js');
  Promise.all([p1, p2]).then(function (arr) {
    var J = runDataScript(arr[0], 'JUBO');
    var U = runDataScript(arr[1], 'UUPG');
    if (!J || !J.issues || !J.issues.length) throw new Error('jubo 형식');
    if (!U || !U.items || !U.items.length) throw new Error('uupg 형식');
    LIVE.jubo = { updated: J.updated || '', issues: J.issues.slice(0, 10).map(compactIssue) };
    LIVE.uupg = { updated: U.updated || '', latest: U.latest || '', items: U.items.slice(0, 3).map(compactUupgItem) };
    LIVE.status = 'live'; LIVE.at = Store.nowISO(); LIVE.note = '';
    Store.setLiveSnapshot({ jubo: LIVE.jubo, uupg: LIVE.uupg, at: LIVE.at });
    if (state.ready) render();
  }).catch(function (e) {
    var snap = Store.liveSnapshot();
    if (snap && snap.jubo && snap.uupg) {
      LIVE.jubo = snap.jubo; LIVE.uupg = snap.uupg; LIVE.status = 'cached'; LIVE.at = snap.at || '';
    } else {
      LIVE.jubo = { updated: SEED.juboUpdated || '', issues: SEED.issues || [] };
      LIVE.uupg = { updated: SEED.uupgUpdated || '', latest: SEED.uupgLatest || '', items: SEED.uupgItems || [] };
      LIVE.status = 'seed'; LIVE.at = '';
    }
    LIVE.note = (e && e.message) || '';
    if (state.ready) render();
  });
}
function issues() {
  return (LIVE.jubo && LIVE.jubo.issues && LIVE.jubo.issues.length) ? LIVE.jubo.issues : (SEED.issues || []);
}
function issueForWeek(w) {
  var l = issues();
  for (var i = 0; i < l.length; i++) if (l[i].week === w) return l[i];
  return null;
}
function latestIssueBefore(date) {
  var l = issues();
  for (var i = 0; i < l.length; i++) if (l[i].week <= date) return l[i];
  return l[0] || null;
}
function uupgItems() {
  return (LIVE.uupg && LIVE.uupg.items && LIVE.uupg.items.length) ? LIVE.uupg.items : (SEED.uupgItems || []);
}
function splitUupgTitle(t) {
  var m = /^UUPG\s*(제?\s*\d+\s*번째)\s*[:\-–—]\s*(.+)$/.exec(t || '');
  if (m) return { no: 'UUPG ' + m[1].replace(/\s+/g, ' '), name: m[2].replace(/\s*\([^)]*\)\s*$/, '') };
  return { no: '', name: t || '' };
}
function normUupg(w) {
  var iss = issueForWeek(w);
  if (iss && iss.uupg && iss.uupg.t) {
    var b = (iss.uupg.b || []).map(function (t) { return { t: t, h: false }; });
    return { title: iss.uupg.t, en: iss.uupg.en || '', src: iss.uupg.src || '', img: iss.uupg.img || '', date: w, paras: b, url: UUPG_PAGE, from: 'jubo' };
  }
  var list = uupgItems();
  if (!list.length) return null;
  var it = null;
  for (var i = 0; i < list.length; i++) { if ((list[i].date || '') <= addDays(w, 6)) { it = list[i]; break; } }
  if (!it) it = list[0];
  var paras = (it.b || []).map(function (p) { return typeof p === 'string' ? { t: p, h: false } : { t: p.t, h: !!p.h }; });
  return { title: it.title || '', en: it.en || '', src: '', img: (it.imgs && it.imgs[0]) || '', date: it.date || '', paras: paras, url: it.url || '', from: 'uupg' };
}
function imgURL(p) { if (!p) return ''; return /^https?:/.test(p) ? p : DATA_BASE + p; }
function liveStatusText() {
  if (LIVE.status === 'live') return '방금 불러왔어요 · ' + (LIVE.jubo && LIVE.jubo.updated ? 'updated ' + LIVE.jubo.updated : '');
  if (LIVE.status === 'loading') return '불러오는 중…';
  if (LIVE.status === 'cached') return '오프라인 — 저장해 둔 마지막 사본' + (LIVE.at ? ' (' + fmtWhen(LIVE.at) + ')' : '');
  if (LIVE.status === 'seed') return '저장해 둔 사본(내장) — 네트워크 없음';
  return '';
}
function verseFor(date) {
  var v = SEED.verses || [];
  for (var i = 0; i < v.length; i++) if (v[i].date === date) return v[i];
  return null;
}
function gcalItems() {
  var out = (SEED.gcal || []).slice();
  var db = Store.get();
  (db.events || []).forEach(function (e) { /* 일정 추가는 교회 일정에만 */ });
  return out;
}

/* =====================================================================
   저장 자료 기본값
   ===================================================================== */
function defaultDepts() {
  /* 부서 여섯 (2026-12-27 목사님 정정) — 주일학교(유·초등부) · 중·고등부 · 청년부 · 성인부 · 새신자부 · 전도부 */
  return [
    { id: 'kids', name: '주일학교(유·초등부)', teacher: '', teachers: [], students: [], attendance: {} },
    { id: 'youth', name: '중·고등부', teacher: '', teachers: [], students: [], attendance: {} },
    { id: 'college', name: '청년부', teacher: '', teachers: [], students: [], attendance: {} },
    { id: 'adult', name: '성인부', teacher: '', teachers: [], students: [], attendance: {} },
    { id: 'newcomer', name: '새신자부', teacher: '', teachers: [], students: [], attendance: {}, linked: 'newcomers' },
    { id: 'evangel', name: '전도부', teacher: '', teachers: [], students: [], attendance: {}, linked: 'evangelism' }
  ];
}

function makeDefaultDB(isBase) {
  var db = {
    v: 1,
    createdAt: Store.nowISO(),
    educators: EDUCATORS.map(function (e) { return { id: e.id, name: e.name, role: e.role, code: e.code, initCode: e.code }; }),
    roster: {},        /* 예배 담당: { 'W:2026-12-27:sunday': { lead:'', ... } } */
    rosterMeta: {},    /* 예배 담당 수정 기록: { 'W:2026-12-27:sunday|uupg': { by, at } } */
    visits: [],        /* 심방 보고 */
    regular: {},       /* 정기 심방 (주간 키 = 그 주일 날짜) */
    checklist: {},     /* 날짜별 체크·비고: { '2026-12-27': { m1:{by,at,note,noteBy,noteAt} } } */
    diary: [],         /* 사역 다이어리 */
    diaryCats: ['설교', '심방', '전도', '상담', '행사'],
    minutes: [],       /* 교육자 회의록 */
    events: [],        /* 교회 일정 (추가분) */
    newcomers: [],     /* 새신자 · 전도 기록 */
    prayers: [],       /* 교회 기도제목 (직접 적은 것) */
    members: [],       /* 성도 명단 (이름 · 전화번호) — 빈칸으로 시작, 관리자가 등록 */
    assignments: {},   /* 주간 심방 배정: { '2026-12-27': { memberId: eduId } } */
    submissions: {},   /* 주간 보고 제출: { '2026-12-27': { eduId: { at, by } } } */
    depts: defaultDepts(),  /* 교육부: 부서명 · 담당 교역자 · 교사 · 학생 명단 · 주일 출석 */
    studies: {},       /* 주간 바이블 스터디: { '2026-12-27': { title, chapter, chapterSum, catechism, questions, summary, present:[] } } */
    studyNotes: []     /* 교역자 나눔 기록: [{ id, week, who, name, text, at }] */
  };
  if (!isBase) seedSamples(db);
  return db;
}

function seedSamples(db) {
  /* 예시 항목 — 지우거나 고쳐서 쓰세요 (화면에 「예시」로 표시됨) */
  db.diary = [
    { id: 'd_s1', date: '2026-12-27', cat: '설교', title: '주일 예배 「남아 있는 숯불을 끄고」', note: '사무엘하 14:1-10 · 성찬 예배', sample: true },
    { id: 'd_s2', date: '2026-12-27', cat: '행사', title: '현천식품 준비 예배', note: '매월 마지막 주일 · 현천식품', sample: true },
    { id: 'd_s3', date: '2026-12-25', cat: '설교', title: '새벽 예배 「아름다운 소식을 전하십시오」', note: '이사야 61:1-11', sample: true },
    { id: 'd_s4', date: '2026-12-18', cat: '전도', title: '금요 노방 전도', note: '오후 2시~4시', sample: true },
    { id: 'd_s5', date: '2026-12-15', cat: '심방', title: '전화 심방 2가정 · 대면 심방 1가정', note: '', sample: true },
    { id: 'd_s6', date: '2026-12-09', cat: '상담', title: '성도 상담 1건', note: '', sample: true },
    { id: 'd_s7', date: '2026-12-04', cat: '전도', title: '금요 노방 전도', note: '오후 2시~4시', sample: true }
  ];
  db.minutes = [
    {
      id: 'm_s1', date: '2026-12-06', kind: '정기회의', place: '본당 2층 교육관',
      attendees: EDUCATORS.map(function (e) { return { id: e.id, name: e.name, present: true }; }),
      content: '예시) 1. 다음 달 예배 담당 분담\n2. 성도 심방 배정 나눔\n3. 교육자 회의 날짜 조정',
      decision: '예시) 1. 주간 심방 배정은 관리자가 정하고, 각 교역자가 그 주 안에 보고한다.\n2. 다음 교육자 회의는 1월 첫 주일에 모인다.',
      sample: true
    }
  ];
  db.events = [
    { id: 'e_s1', date: '2026-12-31', time: '23:00', title: '송구영신예배', note: '주보 알림 · 12월 31일 저녁 11시' }
  ];
  /* 수요 강해 — 2026-12-23은 여호수아 강해 23강 · 본문 여호수아 9:16~21 (2026-12-27 목사님 말씀) */
  db.roster['D:2026-12-23:wed'] = { series: '여호수아 강해 23강', scripture: '여호수아 9:16~21' };
  /* 주간 바이블 스터디(db.studies)는 진도표(EDU_BP)에서 장을 자동으로 잡으므로 비워 둠 — 관리자가 쓰면 채워짐 */
}

/* =====================================================================
   로그인 · 세션
   ===================================================================== */
var loginView, appView, main, sheetWrap, sheetTitle, sheetBody, toastEl;

function session() { return Store.session(); }
function isAdmin() { var s = session(); return !!(s && s.kind === 'admin'); }
function myId() { var s = session(); return (s && s.kind === 'edu') ? s.id : null; }
/* 예배 준비 체크리스트 — 박재용 목사(관리자 · 마스터키 포함)만 체크 (2026-12-27 07:47 지시 · 2027-01-02 사임한 전도사 제외) */
function canCheck() { return isAdmin() || myId() === 'park'; }
/* 예배 담당자 · 예배 설교자(주일) — 입력·수정은 전자옥 전도사 · 박재용 목사(관리자 · 마스터키 포함), 나머지는 보기만 (2026-12-27 07:48~07:59 · 14:24 지시) */
function canBoardEdit() { return isAdmin() || myId() === 'jeonok' || myId() === 'park'; }
/* 방문 카드 · 새신자 등록 — 입력·수정·삭제는 전자옥 전도사 · 박재용 목사 (관리자 · 마스터키 포함, 2026-12-27 08:27 · 14:24 지시) */
function canNewcomer() { return isAdmin() || myId() === 'jeonok' || myId() === 'park'; }
/* 예배 「헌금 명단」 — 박재용 목사 · 전자옥 전도사(관리자 포함)만 보이고 열림 (2027-01-02 목사님 지시) */
function canOffering() { return isAdmin() || myId() === 'park' || myId() === 'jeonok'; }
function displayName() { var s = session(); if (!s) return '손님'; return s.kind === 'admin' ? '관리자' : s.name; }
function eduById(id) {
  var db = Store.get();
  for (var i = 0; i < db.educators.length; i++) if (db.educators[i].id === id) return db.educators[i];
  return null;
}

function whoGridSig(list) {
  return (list || []).map(function (e) { return [e.id, e.name, e.role].join(':'); }).join('|');
}
function buildWhoGrid() {
  var db = Store.get();
  var grid = document.getElementById('whoGrid');
  if (!grid) return;
  grid.innerHTML = db.educators.map(function (e) {
    return '<button type="button" class="who" data-who="' + esc(e.id) + '" role="radio" aria-checked="false">' + esc(e.name) + '<small>' + esc(e.role) + '</small></button>';
  }).join('');
  grid.setAttribute('data-sig', whoGridSig(db.educators));
  grid.querySelectorAll('.who').forEach(function (b) {
    b.addEventListener('click', function () {
      grid.querySelectorAll('.who').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b ? 'true' : 'false'); });
    });
  });
}
/* 다른 기기의 공유 저장이 이름 목록을 바꿨을 때(예: 간사 추가)만 로그인 이름 단추를 다시 그린다 */
function refreshWhoGridIfChanged() {
  var grid = document.getElementById('whoGrid');
  if (!grid) return;
  if (grid.getAttribute('data-sig') !== whoGridSig(Store.get().educators)) buildWhoGrid();
}
function selectedWho() {
  var el = document.querySelector('#whoGrid .who.on');
  return el ? el.getAttribute('data-who') : '';
}

function loginEducator(id, code) {
  var ed = eduById(id);
  if (!ed) return '이름을 골라 주세요.';
  if (String(ed.code) !== String(code || '').trim()) return '코드가 맞지 않습니다. 다시 확인해 주세요.';
  state.pendingLink = null;
  Store.setSession({ kind: 'edu', id: ed.id, name: ed.name, role: ed.role, at: Store.nowISO() });
  if (ed.id === 'park' || ed.id === 'jeonok') offeringAppSignIn(ed.id, String(code || '').trim());
  enterApp();
  return '';
}
function loginAdmin(id, pw) {
  var i = String(id || '').trim().toLowerCase(), p = String(pw || '').trim();
  var master = (p.toLowerCase() === MASTER_KEY) || (i === MASTER_KEY);
  if (master || (i === ADMIN_ID && p === ADMIN_PW)) {
    state.pendingLink = null;
    Store.setSession({ kind: 'admin', id: 'admin', name: '관리자', at: Store.nowISO() });
    offeringAppSignIn('admin', p || i);
    enterApp();
    return '';
  }
  return '아이디 또는 비밀번호가 맞지 않습니다.';
}

function showLogin() {
  document.body.classList.remove('route-cover');
  appView.hidden = true; loginView.hidden = false;
  document.getElementById('eduErr').textContent = state.linkErr || '';
  document.getElementById('admErr').textContent = '';
  state.linkErr = '';
}
function enterApp() {
  var s = session();
  if (!s) { showLogin(); return; }
  loginView.hidden = true; appView.hidden = false;
  if (s.kind === 'edu' && !state.visitWho) state.visitWho = s.id;
  if (s.kind === 'admin' && !state.visitWho) state.visitWho = 'park';
  state.ready = true;
  var r = routeFromHash();
  state.route = r || 'cover';
  render();
  window.scrollTo(0, 0);
}
function routeFromHash() {
  var h = (location.hash || '').replace(/^#\/?/, '').trim();
  return h || '';
}
function logout() {
  Store.clearSession();
  offeringTokenClear();
  OFF = { token: '', loaded: false, loading: false, err: '', days: [], updated: '', busy: false };
  state.offeringYear = ''; state.offeringSel = ''; state.offeringEdit = ''; state.offeringForm = null;
  state.ready = false; state.route = 'cover'; state.visitWho = null; state.pendingLink = null;
  state.reportOpen = '';
  if (location.hash) { history.replaceState(null, '', location.pathname + location.search); }
  showLogin();
}

function handleLinkLogin() {
  var q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  var u = q.get('u'), c = q.get('c');
  if (!u && !c) return;
  state.pendingLink = { u: u, c: c };
  if (!tryPendingLink()) {
    state.linkErr = '전용 링크가 맞지 않습니다(코드가 바뀌었을 수 있습니다). 이름과 코드로 들어와 주세요.';
  }
  /* 주소창에서 코드를 지움 */
  try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
}
/* 이 기기에 예전 이름 목록(간사 없음)이 남아 있어도, 공유 저장을 받아 이름 목록이 갖춰지면 링크로 들어간다 */
function tryPendingLink() {
  var pl = state.pendingLink;
  if (!pl || !pl.u || !pl.c) { state.pendingLink = null; return false; }
  var ed = null, list = Store.get().educators || [];
  for (var i = 0; i < list.length; i++) if (list[i].id === String(pl.u).toLowerCase()) ed = list[i];
  if (!ed || String(ed.code) !== String(pl.c).trim()) return false;
  state.pendingLink = null; state.linkErr = '';
  Store.setSession({ kind: 'edu', id: ed.id, name: ed.name, role: ed.role, at: Store.nowISO() });
  if (ed.id === 'park' || ed.id === 'jeonok') offeringAppSignIn(ed.id, String(pl.c).trim());
  return true;
}

/* =====================================================================
   공통 조각
   ===================================================================== */
function pageHead(kicker, title, lead) {
  return '<header class="page-head"><p class="page-kicker">' + esc(kicker) + '</p><h1>' + esc(title) + '</h1>' + (lead ? '<p class="page-lead">' + lead + '</p>' : '') + '</header>';
}
function wkbar(sub) {
  return '<div class="wkbar">'
    + '<button type="button" class="wk-btn" data-wk="-1" aria-label="이전 주">◀</button>'
    + '<div class="wk-mid"><b>' + weekRangeLabel(state.week) + '</b><span>' + (sub || '일요일부터 토요일까지 한 주') + '</span></div>'
    + '<button type="button" class="wk-btn" data-wk="1" aria-label="다음 주">▶</button>'
    + '<button type="button" class="wk-today" data-wk="0">이번 주</button>'
    + '</div>';
}
function mobar(sub) {
  var ym = state.month; var y = ym.slice(0, 4), m = +ym.slice(5, 7);
  return '<div class="wkbar">'
    + '<button type="button" class="wk-btn" data-mo="-1" aria-label="이전 달">◀</button>'
    + '<div class="wk-mid"><b>' + y + '년 ' + m + '월</b><span>' + (sub || '') + '</span></div>'
    + '<button type="button" class="wk-btn" data-mo="1" aria-label="다음 달">▶</button>'
    + '<button type="button" class="wk-today" data-mo="0">이번 달</button>'
    + '</div>';
}
function daybar(sub) {
  return '<div class="wkbar">'
    + '<button type="button" class="wk-btn" data-day="-1" aria-label="이전 날">◀</button>'
    + '<div class="wk-mid"><b>' + mdnLabel(state.checkDate) + ' ' + WD_KO[wdOf(state.checkDate)] + '</b><span>' + (sub || '') + '</span></div>'
    + '<button type="button" class="wk-btn" data-day="1" aria-label="다음 날">▶</button>'
    + '<button type="button" class="wk-today" data-day="0">오늘</button>'
    + '</div>';
}
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { toastEl.classList.remove('on'); }, 1900);
}
function openSheet(title, html, onMount) {
  sheetTitle.textContent = title;
  sheetBody.innerHTML = html;
  sheetWrap.hidden = false;
  if (onMount) onMount(sheetBody);
}
function closeSheet() { sheetWrap.hidden = true; sheetBody.innerHTML = ''; }

/* ---------- 예배 담당 자료 접근 ---------- */
function rosterKey(code, date) {
  if (code === 'sunday' || code === 'dream' || code === 'hc') return 'W:' + state.week + ':' + code;
  if (code === 'dawn') return 'D:' + date + ':dawn';
  return 'D:' + date + ':' + code;
}
function rosterVal(key, field) {
  var db = Store.get(); var r = db.roster[key];
  return (r && r[field]) ? r[field] : '';
}
function rosterDefault(code, field, week) {
  /* 1) 2027 설교 계획 574건에서 날짜로 자동 채움 (편성된 예배만 — 설교 계획에 없거나 휴무·미정이면 지어내지 않음) */
  var pv = planAutoValue(code, field, week);
  if (pv) return pv;
  /* 2) 주일은 주보(이번 주 웹주보)로 보탬 — 설교 계획이 없는 2026년 날짜 등 */
  if (code === 'sunday') {
    var iss = issueForWeek(week);
    if (iss) {
      if (field === 'preach') return iss.preacher;
      if (field === 'title') return iss.sermon;
      if (field === 'scripture') return iss.scripture;
    }
  }
  /* 3) 2027 설교 계획 이전(2026년) 수요 강해 번호 — 2026-12-23 23강에서 이어진다 */
  if ((code === 'wed' || code === 'fri') && field === 'series' && planDateFor(code, week) < '2027-01-01') {
    if (code === 'wed') return '여호수아 강해 ' + sermonNoWed(addDays(week, 3)) + '강';
    return prevSeries(code, week);
  }
  /* 4) 새벽 설교자는 매일 박재용 목사 (본문이 있는 날이면) */
  if (code === 'dawn' && field === 'preach') {
    for (var i = 0; i < 7; i++) if (dawnInfo(addDays(week, i))) return '박재용 목사';
  }
  return '';
}
/* 강해 시리즈 칸의 안내 글 (설교 계획에 없을 때만 2026년 이어 번호) */
function seriesPlaceholder(code, week) {
  var svc = planSvcFor(code); if (!svc) return '';
  var date = planDateFor(code, week);
  var e = planEntryFor(svc, date);
  if (e) {
    if (planIsPinned(e)) return e['강해'] || '';
    return e['상태'] === '휴무' ? '휴무' : '다음 책 — 목사님 미정';
  }
  if (date < '2027-01-01') {
    if (code === 'wed') return '여호수아 강해 ' + sermonNoWed(addDays(week, 3)) + '강';
    return prevSeries(code, week) || '책 이름 (예: 여호수아)';
  }
  return '';
}
function sermonNoWed(date) { return 23 + Math.round((parseISO(date).getTime() - parseISO('2026-12-23').getTime()) / (7 * 86400000)); }
function prevSeries(code, week) {
  for (var i = 1; i <= 16; i++) {
    var w = addDays(week, -7 * i);
    var rk = code === 'wed' ? ('D:' + addDays(w, 3) + ':wed') : ('D:' + addDays(w, 5) + ':fri');
    var v = rosterVal(rk, 'series');
    if (v) return v;
  }
  return '';
}
function setRosterVal(key, field, val) {
  var db = Store.get();
  db.roster[key] = db.roster[key] || {};
  db.rosterMeta = db.rosterMeta || {};
  var mk = key + '|' + field;
  if (val) {
    db.roster[key][field] = val;
    db.rosterMeta[mk] = { by: isAdmin() ? '박재용 목사' : displayName(), at: Store.nowISO() };
  } else {
    delete db.roster[key][field];
    delete db.rosterMeta[mk];
  }
  Store.save();
}

/* =====================================================================
   표지 — 2026-12-27 목사님 지시: 타일 6개만 한 화면에 꽉 차게
   ===================================================================== */
function servicesOn(date) {
  var w = weekStart(date), d = wdOf(date), out = [];
  var v = dawnInfo(date);
  out.push({
    time: '05:30', name: '새벽 예배',
    detail: v ? (v.passage + (v.title ? ' 「' + v.title + '」' : '') + ' · 설교 박재용 목사') : '본문 준비 중 · 설교 박재용 목사',
    tags: []
  });
  if (d === 0) {
    var sunPreach = rosterVal('W:' + w + ':sunday', 'preach') || rosterDefault('sunday', 'preach', w);
    var sunTitle = rosterVal('W:' + w + ':sunday', 'title') || rosterDefault('sunday', 'title', w);
    var sunScr = rosterVal('W:' + w + ':sunday', 'scripture') || rosterDefault('sunday', 'scripture', w);
    var det = sunTitle ? ('「' + sunTitle + '」 ' + sunScr + (sunPreach ? ' · ' + sunPreach : '')) : (sunPreach || '설교 미정');
    out.push({ time: '11:00', name: '주일 예배', detail: det, tags: isLastSunday(w) ? ['성찬 예배'] : [] });
    if (hasDreamService(w)) {
      var dp = rosterVal('W:' + w + ':dream', 'preach') || rosterDefault('dream', 'preach', w);
      out.push({ time: '14:00', name: '꿈이있는 예배', detail: dp ? ('설교 ' + dp) : '설교 · 기도 (예배 담당자에서 적습니다)', tags: [] });
    }
    if (isLastSunday(w)) out.push({ time: '14:00', name: '현천식품 준비 예배', detail: hasDreamService(w) ? '매월 마지막 주일' : '꿈이있는 예배 대신', tags: [] });
  } else if (d === 3) {
    var wp = rosterVal('D:' + date + ':wed', 'preach') || rosterDefault('wed', 'preach', w);
    var wt = planEntryFor('수요', date);
    out.push({ time: '19:00', name: '수요 예배', detail: (wt && planIsPinned(wt) && wt['제목']) ? ('「' + wt['제목'] + '」 ' + (wt['본문'] || '') + (wp ? ' · ' + wp : '')) : (wp ? ('설교 ' + wp) : '설교'), tags: [] });
  } else if (d === 5) {
    if (isFirstFriday(date)) out.push({ time: '17:00', name: '현천식품 사업장 예배', detail: '현천식품 (포천)', tags: [] });
    var fp = rosterVal('D:' + date + ':fri', 'preach') || rosterDefault('fri', 'preach', w);
    out.push({ time: '20:00', name: '금요 심야 예배', detail: fp ? ('설교 ' + fp) : '설교 · 기도 · 항목 확인 중', tags: [] });
  }
  return out;
}

/* 표지 3D 큐빅 타일 — 보석 반짝임 별(4꼭지) SVG 그라디언트 정의 (2026-12-27 목사님 지시 '3D 보석·큐빅 느낌') */
var COVER_SPK_GRAD = {
  gold: ['#FFFFFF', '#FFE9A8', '#F7C243'],
  violet: ['#FFFFFF', '#E6DAFF', '#A78BFA'],
  amber: ['#FFFFFF', '#FFE2B0', '#E3A64C'],
  blue: ['#FFFFFF', '#D6E4FF', '#6EA0F5'],
  teal: ['#FFFFFF', '#CFFAF1', '#2DD4BF'],
  green: ['#FFFFFF', '#D3F7E4', '#4AC891']
};
function coverSparkDefs() {
  return '<svg class="cover-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>'
    + '<path id="ctile-spk" d="M12 0c.65 6.6 4.75 10.7 12 12-7.25 1.3-11.35 5.4-12 12-.65-6.6-4.75-10.7-12-12C7.25 10.7 11.35 6.6 12 0z"/>'
    + Object.keys(COVER_SPK_GRAD).map(function (k) {
        var g = COVER_SPK_GRAD[k];
        return '<linearGradient id="ctile-spk-' + k + '" x1="0" y1="0" x2="1" y2="1">'
          + '<stop offset="0" stop-color="' + g[0] + '"/><stop offset=".5" stop-color="' + g[1] + '"/><stop offset="1" stop-color="' + g[2] + '"/>'
          + '</linearGradient>';
      }).join('')
    + '</defs></svg>';
}
function coverSpark(th, small) {
  return '<svg class="ctile-spark' + (small ? ' sm' : '') + '" viewBox="0 0 24 24" aria-hidden="true">'
    + '<use href="#ctile-spk" fill="url(#ctile-spk-' + th + ')"/></svg>';
}

function vCover() {
  var tiles = [
    { go: 'jubo', ic: 'clip', t: '웹주보', sub: '매주 발행 · UUPG 포함', th: 'gold' },
    { go: 'minutes', ic: 'people', t: '사역 미팅', sub: '회의록 · 교회 기도제목', th: 'violet' },
    { go: 'study', ic: 'book', t: '주간 바이블 스터디', sub: '하나님의 빅 픽처', th: 'amber' },
    { go: 'worship', ic: 'church', t: '예배', sub: '체크리스트 · 담당자', th: 'blue' },
    { go: 'report', ic: 'doc', t: 'MINISTRY REPORT', sub: '주간 보고 · 심방 · 전도', th: 'teal' },
    { go: 'calendar', ic: 'cal2', t: '교회 일정', sub: '교회 일정 · 목회 스케줄', th: 'green' }
  ];
  var html = '<section class="cover" aria-label="표지">';
  html += coverSparkDefs();
  html += '<div class="cover-mini">'
    + '<span class="cover-sym"><img src="assets/symbol-church-gold.png" alt="글로벌비전교회 로고"></span>'
    + '<div class="cover-mtxt"><div class="cover-toprow"><p class="cover-kicker">GLOBAL VISION CHURCH</p>'
    + '<a class="cover-home" href="' + GV_HOME + '" target="_blank" rel="noopener">교회 홈페이지 →</a></div>'
    + '<b class="cover-name">글로벌비전교회</b></div>'
    + '</div>';
  html += '<div class="cover-motto">'
    + '<p class="cm-row"><b class="cm-tag">2027 표어</b><span class="cm-tx">' + esc(GV_MOTTO_2027) + '</span><small class="cm-ref">눅 19:10</small></p>'
    + '<p class="cm-row"><b class="cm-tag">지표</b><span class="cm-tx">' + esc(GV_GOAL_2027) + '</span><small class="cm-ref">행 6:4</small></p>'
    + '</div>';
  html += '<p class="cover-song">주제 찬양: <b>' + esc(GV_SONG_2027) + '</b></p>';
  html += '<div class="cover-tiles">' + tiles.map(function (x) {
    return '<button type="button" class="ctile th-' + x.th + '" data-go="' + x.go + '">'
      + coverSpark(x.th, false) + coverSpark(x.th, true)
      + '<span class="ctile-top"><span class="ctile-ic">' + ic(x.ic) + '</span>'
      + '<span class="ctile-arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></span></span>'
      + '<span class="ctile-wm" aria-hidden="true">' + ic(x.ic) + '</span>'
      + '<span class="ctile-tx"><b>' + esc(x.t) + '</b><small>' + esc(x.sub) + '</small></span></button>';
  }).join('') + '</div>';
  if (isAdmin()) html += coverPlanHTML();
  html += '</section>';
  return html;
}

/* 2027년 설교 계획 스케줄 — 표지 아래 달력형 표 (관리자만 · 확정 574건) */
var PLAN2027_SVC_ORDER = { '새벽': 0, '주일': 1, '꿈이있는예배': 2, '수요': 3, '철야': 4 };
var PLAN2027_SVCS = ['새벽', '주일', '꿈이있는예배', '수요', '철야'];
var PLAN2027_SVC_CLASS = { '새벽': 'svc-dawn', '주일': 'svc-sun', '꿈이있는예배': 'svc-dream', '수요': 'svc-wed', '철야': 'svc-fri' };

/* ---------- 2027 설교 계획 574건 — 날짜별 자동 채움 (2026-12-27 목사님 지시) ----------
   · 예배 담당자(수요·금요 심야·주일·꿈이있는예배·새벽)와 예배 설교자 다이어리에
     설교자 · 시리즈 강해 편수 · 제목 · 본문을 날짜로 맞춰 채웁니다.
   · 설교 계획에 없는 날짜 · 휴무 · 미정은 지어내지 않고 빈칸으로 둡니다. */
var PLAN_IDX = null;
function planIndex() {
  if (PLAN_IDX && PLAN_IDX.src === PLAN2027) return PLAN_IDX;
  var by = {};
  ((PLAN2027 || {}).entries || []).forEach(function (e) {
    var d = String(e['날짜'] || ''), s = e['예배종류'] || '';
    if (d && s) by[d + '|' + s] = e;
  });
  PLAN_IDX = { src: PLAN2027, by: by };
  return PLAN_IDX;
}
function planEntryFor(svc, date) { if (!svc || !date) return null; return planIndex().by[date + '|' + svc] || null; }
function planIsPinned(e) { return !!e && (e['상태'] || '편성') === '편성'; }
function planSvcFor(code) {
  return code === 'sunday' ? '주일' : code === 'dream' ? '꿈이있는예배' : code === 'wed' ? '수요'
    : code === 'fri' ? '철야' : code === 'dawn' ? '새벽' : '';
}
function planDateFor(code, week) {
  return code === 'wed' ? addDays(week, 3) : code === 'fri' ? addDays(week, 5) : week;
}
function planAutoValue(code, field, week) {
  var svc = planSvcFor(code); if (!svc) return '';
  var e = planEntryFor(svc, planDateFor(code, week));
  if (!planIsPinned(e)) return '';
  if (field === 'preach') return svc === '꿈이있는예배' ? (e['담당'] || '') : '박재용 목사';
  if (field === 'title') return e['제목'] || '';
  if (field === 'scripture') return e['본문'] || '';
  if (field === 'series') return e['강해'] || '';
  return '';
}
function planPinnedEntry(code, week) {
  var svc = planSvcFor(code); if (!svc) return null;
  var e = planEntryFor(svc, planDateFor(code, week));
  return planIsPinned(e) ? e : null;
}
/* 그 주 예배 카드에 붙는 설교 계획 자동 안내 한 줄 */
function planAutoNote(code, week) {
  var svc = planSvcFor(code); if (!svc || svc === '새벽') return '';
  var e = planEntryFor(svc, planDateFor(code, week));
  if (!e) return '';
  if (!planIsPinned(e)) {
    if (e['상태'] === '휴무') return '<p class="note plan-auto"><b>2027 설교 계획</b> — 이 주는 <b>휴무</b>' + (e['비고'] ? ' (' + esc(e['비고']) + ')' : '') + '</p>';
    return '<p class="note plan-auto"><b>2027 설교 계획</b> — <b>' + esc(e['제목'] || '미정') + '</b>' + (e['비고'] ? ' · ' + esc(e['비고']) : '') + '</p>';
  }
  var bits = [];
  if (svc === '주일' && e['절기']) bits.push(e['절기']);
  if (svc === '수요' || svc === '철야') { if (e['강해']) bits.push(e['강해']); if (e['단락제목']) bits.push(e['단락제목']); }
  if (e['제목']) bits.push('「' + e['제목'] + '」');
  if (e['본문']) bits.push(e['본문']);
  bits.push(svc === '꿈이있는예배' ? ('담당 ' + (e['담당'] || '미정')) : '설교 박재용 목사');
  if (e['성찬여부']) bits.push('성찬' + (e['성찬의미'] ? ' · ' + e['성찬의미'] : ''));
  if ((e['기념일'] || []).length) bits.push((e['기념일'] || []).join(' · '));
  if (e['비고'] && svc === '수요') { /* 비고는 길어서 접음 */ }
  return '<p class="note plan-auto"><b>2027 설교 계획 자동</b> — ' + esc(bits.join(' · ')) + '</p>';
}
/* 새벽 예배 본문 — 설교 계획(2027) 우선, 없으면 기존 seed(2026) */
function dawnInfo(date) {
  var e = planEntryFor('새벽', date);
  if (e) return { passage: e['본문'] || '', title: e['제목'] || '', status: e['상태'] || '편성', source: 'plan' };
  var v = verseFor(date);
  if (v) return { passage: v.passage || '', title: v.title || '', status: '편성', source: 'seed' };
  return null;
}

function plan2027SvcLabel(t) {
  return t === '새벽' ? '새벽 05:30' : t === '주일' ? '주일 11:00' : t === '꿈이있는예배' ? '꿈이있는예배'
    : t === '수요' ? '수요 19:00' : t === '철야' ? '철야 20:00' : t;
}
function plan2027Counts() {
  var c = { all: 0 };
  PLAN2027_SVCS.forEach(function (s) { c[s] = 0; });
  ((PLAN2027 || {}).entries || []).forEach(function (e) {
    c.all++;
    if (c[e['예배종류']] != null) c[e['예배종류']]++;
  });
  return c;
}
function plan2027Entries(filter, ym) {
  var list = ((PLAN2027 || {}).entries || []).filter(function (e) {
    if (filter && filter !== 'all' && e['예배종류'] !== filter) return false;
    if (ym && String(e['날짜'] || '').slice(0, 7) !== ym) return false;
    return true;
  });
  list.sort(function (a, b) {
    if (a['날짜'] !== b['날짜']) return a['날짜'] < b['날짜'] ? -1 : 1;
    var oa = PLAN2027_SVC_ORDER[a['예배종류']], ob = PLAN2027_SVC_ORDER[b['예배종류']];
    return (oa == null ? 9 : oa) - (ob == null ? 9 : ob);
  });
  return list;
}
function plan2027RowHTML(e, detail) {
  var d = String(e['날짜'] || '');
  var wd = e['요일'] || WD_S[wdOf(d)];
  var st = e['상태'] || '편성';
  var svc = e['예배종류'] || '';
  var off = st !== '편성';
  var chips = '';
  if (st === '휴무') chips += '<span class="chip line">휴무</span>';
  else if (st === '미정') chips += '<span class="chip orange">미정</span>';
  else if (st === '없음') chips += '<span class="chip line">없음</span>';
  if (e['성찬여부']) chips += '<span class="chip gold">성찬' + (e['성찬의미'] ? ' · ' + esc(e['성찬의미']) : '') + '</span>';
  (e['기념일'] || []).forEach(function (x) { if (x) chips += '<span class="chip teal">' + esc(x) + '</span>'; });
  if (e['절기']) chips += '<span class="chip line">' + esc(e['절기']) + '</span>';
  var body = e['본문'] ? '<b class="cp-pass">' + esc(e['본문']) + '</b>' : '';
  var title = e['제목'] ? '<span class="cp-ti">' + esc(e['제목']) + '</span>' : '';
  var pending = '';
  if (!off && svc === '새벽' && !e['제목']) pending = '<span class="cp-ti cp-pending">제목 · 설교문 준비 중</span>';
  var who = '';
  if (svc === '꿈이있는예배' && e['담당']) who = '<span class="cp-who">담당 <b>' + esc(e['담당']) + '</b></span>';
  var sub = '';
  if (svc === '수요' || svc === '철야') {
    var sA = e['강해'] ? '<span class="cp-sermon">' + esc(e['강해']) + '</span>' : '';
    var sB = e['단락제목'] ? '<span class="cp-sec">' + (sA ? '· ' : '') + esc(e['단락제목']) + '</span>' : '';
    if (sA || sB) sub = '<div class="cp-sub">' + sA + sB + '</div>';
  }
  var note = e['비고'] ? '<div class="cp-note">' + esc(e['비고']) + '</div>' : '';
  var muse = '';
  if (detail && e['묵상']) muse = '<details class="cp-muse"><summary>묵상 보기</summary><p>' + esc(e['묵상']).replace(/\n/g, '<br>') + '</p></details>';
  return '<div class="cp-row' + (off ? ' off' : '') + '" data-svc="' + esc(svc) + '" data-date="' + esc(d) + '">'
    + '<div class="cp-date"><b>' + (+d.slice(5, 7)) + '.' + (+d.slice(8, 10)) + '</b><span>' + esc(wd) + '</span></div>'
    + '<div class="cp-main"><div class="cp-line"><span class="cp-svc ' + (PLAN2027_SVC_CLASS[svc] || '') + '">' + esc(plan2027SvcLabel(svc)) + '</span>'
    + body + title + pending + who + '</div>' + sub
    + (chips ? '<div class="cp-chips">' + chips + '</div>' : '') + note + muse + '</div></div>';
}
function coverPlanHTML() {
  var data = PLAN2027 || {};
  var ym = state.plan2027Month || '2027-01';
  var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  var cnt = plan2027Counts();
  var monthAll = plan2027Entries('all', ym);
  var dawnOn = !!state.coverPlanDawn;
  var ents = monthAll.filter(function (e) { return dawnOn || e['예배종류'] !== '새벽'; });
  var dawnN = monthAll.filter(function (e) { return e['예배종류'] === '새벽'; }).length;
  var html = '<details class="cover-plan" id="coverPlan"' + (state.coverPlanOpen ? ' open' : '') + '>';
  html += '<summary class="cp-head"><span class="cp-title"><b>2027년 설교 계획 스케줄</b><span class="chip gold">확정</span></span>'
    + '<span class="cp-sum-r"><b class="cp-month">' + y + '년 ' + m + '월</b><i aria-hidden="true">▾</i></span></summary>';
  html += '<div class="cp-body">';
  html += '<p class="cp-motto"><b>2027 표어</b> ' + esc(GV_MOTTO_2027) + ' <small>(눅 19:10)</small><br><b>지표</b> ' + esc(GV_GOAL_2027) + ' <small>(행 6:4)</small></p>';
  html += '<div class="cp-nav"><button type="button" class="cp-btn" data-act="plan2027-mo" data-id="-1" aria-label="이전 달">◀</button>'
    + '<b class="cp-month">' + y + '년 ' + m + '월</b>'
    + '<button type="button" class="cp-btn" data-act="plan2027-mo" data-id="1" aria-label="다음 달">▶</button></div>';
  html += '<div class="cp-tools"><button type="button" class="cp-dawnbtn' + (dawnOn ? ' on' : '') + '" data-act="plan2027-dawn" aria-pressed="' + (dawnOn ? 'true' : 'false') + '">'
    + (dawnOn ? '새벽 05:30 접기' : '새벽 365일 보기 · 이 달 ' + dawnN + '일') + '</button>'
    + '<span class="cp-count">이 달 ' + ents.length + '건</span></div>';
  html += '<div class="card cp-card">';
  if (!ents.length) html += '<p class="note">이 달의 설교 계획이 없습니다.</p>';
  ents.forEach(function (e) { html += plan2027RowHTML(e, false); });
  html += '</div>';
  html += '<p class="note cp-foot">확정 — 2026-12-27 목사님 승인 · 항목 ' + cnt.all + '건 (새벽 ' + cnt['새벽'] + ' · 주일 ' + cnt['주일'] + ' · 꿈이있는예배 ' + cnt['꿈이있는예배'] + ' · 수요 ' + cnt['수요'] + ' · 철야 ' + cnt['철야'] + ') · 새벽 365일은 「새벽 365일 보기」로 펼칩니다.</p>';
  html += '</div></details>';
  return html;
}

/* =====================================================================
   예배 담당자 — 한 달(4주 · 5주 있는 달은 5주) 주차별 표 (2026-12-27 14:15~14:21 목사님 지시)
   · 행 7줄: 기도 · UUPG · 헌금 위원 · 강단물 · 주방 담당 · 설거지 · 청소 (2027-01-02 「청소」 칸 추가)
   · 설교(제목 · 본문 · 설교자) · 예배 인도 · 성찬은 이 표에 넣지 않는다 (설교는 「예배 설교자」 쪽)
   · 저장: db.roster['W:' + 그 주 주일 날짜 + ':sunday'] 에 { prayer, uupg, offering, water, kitchen, dishes, clean }
   · 입력 · 수정은 전자옥 전도사 · 박재용 목사(관리자 · 마스터키 포함), 나머지는 보기만.
   ===================================================================== */
var WO_MONTHS = ['2026-12','2027-01','2027-02','2027-03','2027-04','2027-05','2027-06','2027-07','2027-08','2027-09','2027-10','2027-11','2027-12'];
var WO_ROWS = [
  { f: 'prayer', label: '기도' },
  { f: 'uupg', label: 'UUPG' },
  { f: 'offering', label: '헌금 위원' },
  { f: 'water', label: '강단물' },
  { f: 'kitchen', label: '주방 담당' },
  { f: 'dishes', label: '설거지' },
  { f: 'clean', label: '청소' }
];
function woMonthCur() {
  if (WO_MONTHS.indexOf(state.woMonth) >= 0) return state.woMonth;
  var tm = todayISO().slice(0, 7);
  return WO_MONTHS.indexOf(tm) >= 0 ? tm : WO_MONTHS[0];
}
function woSundays(ym) {
  var out = [], n = daysInMonth(ym);
  for (var d = 1; d <= n; d++) { var ds = ym + '-' + pad2(d); if (wdOf(ds) === 0) out.push(ds); }
  return out;
}
/* 주보 데이터에 담당자가 들어 있으면 보탬 (지어내지 않음 — 주보 순서의 담당 자리에 적혀 있는 것만) */
function woJuboHint(w, field) {
  var iss = issueForWeek(w);
  if (!iss || !iss.order) return '';
  var match = field === 'prayer' ? function (t) { return t === '예배기도' || t === '대표기도'; }
    : field === 'uupg' ? function (t) { return t.indexOf('UUPG') >= 0; } : null;
  if (!match) return '';
  var skip = { '다같이': 1, '성도': 1, '인도자': 1 };
  for (var i = 0; i < iss.order.length; i++) {
    var items = iss.order[i].it || [];
    for (var j = 0; j < items.length; j++) {
      var t = String(items[j].t || ''), b = String(items[j].b || '').trim();
      if (match(t) && b && !skip[b]) return b;
    }
  }
  return '';
}
function worshipBody() {
  var ym = woMonthCur();
  var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  var suns = woSundays(ym);
  var can = canBoardEdit();
  var html = '';
  html += '<div class="wkbar">'
    + '<button type="button" class="wk-btn" data-act="wo-step" data-id="-1" aria-label="이전 달">◀</button>'
    + '<div class="wk-mid"><b>' + y + '년 ' + m + '월</b><span>' + suns.length + '주 · ' + esc(mdLabel(suns[0])) + ' ~ ' + esc(mdLabel(suns[suns.length - 1])) + ' 주일 담당</span></div>'
    + '<button type="button" class="wk-btn" data-act="wo-step" data-id="1" aria-label="다음 달">▶</button>'
    + '<button type="button" class="wk-today" data-act="wo-today">이번 달</button>'
    + '</div>';
  html += '<div class="wo-monthsel"><label for="woMonthSel">달 선택</label><select id="woMonthSel" data-wo-month aria-label="달 선택">'
    + WO_MONTHS.map(function (x) { return '<option value="' + x + '"' + (x === ym ? ' selected' : '') + '>' + x.slice(0, 4) + '년 ' + (+x.slice(5, 7)) + '월</option>'; }).join('')
    + '</select></div>';
  html += '<div class="card wo-card"><div class="wo-table" data-wo-month="' + ym + '" style="grid-template-columns:var(--wo-lw,66px) repeat(' + suns.length + ',minmax(0,1fr))">';
  html += '<div class="wo-hl">담당</div>';
  suns.forEach(function (w, i) {
    html += '<div class="wo-h" data-wo-week="' + w + '"><b>' + (i + 1) + '주</b><small>' + (+w.slice(5, 7)) + '/' + (+w.slice(8, 10)) + '</small></div>';
  });
  WO_ROWS.forEach(function (row) {
    html += '<div class="wo-rl">' + esc(row.label) + '</div>';
    suns.forEach(function (w) {
      var rk = 'W:' + w + ':sunday';
      var v = rosterVal(rk, row.f);
      var hint = woJuboHint(w, row.f);
      if (can) {
        html += '<div class="wo-c"><input type="text" data-rk="' + esc(rk) + '" data-rf="' + row.f + '" data-wo-week="' + w + '" value="' + esc(v || '') + '" placeholder="' + esc(hint ? '주보: ' + hint : '이름') + '" aria-label="' + esc(mdLabel(w) + ' ' + row.label) + '"></div>';
      } else {
        html += '<div class="wo-c">' + (v ? '<span class="wo-v">' + esc(v) + '</span>' : (hint ? '<span class="wo-hint">주보: ' + esc(hint) + '</span>' : '<span class="wo-nv">—</span>')) + '</div>';
      }
    });
  });
  html += '</div></div>';
  var latest = null;
  suns.forEach(function (w) {
    WO_ROWS.forEach(function (row) {
      var mm = (Store.get().rosterMeta || {})['W:' + w + ':sunday|' + row.f];
      if (mm && (!latest || (mm.at || '') > (latest.at || ''))) latest = mm;
    });
  });
  if (latest) html += '<p class="note wo-meta">최근 수정 — ' + esc(latest.by || '') + ' · ' + esc(fmtWhen(latest.at)) + '</p>';
  return html;
}

/* 성경 책 이름 단축 표기 — 새벽 예배 두 줄 표시에 같은 이름을 줄여 넣습니다 (2026-12-27 08:04~08:06 지시) */
var BOOK_SHORT = {
  '창세기': '창', '출애굽기': '출', '레위기': '레', '민수기': '민', '신명기': '신', '여호수아': '수', '사사기': '삿', '룻기': '룻',
  '사무엘상': '삼상', '사무엘하': '삼하', '열왕기상': '왕상', '열왕기하': '왕하', '역대상': '대상', '역대하': '대하', '에스라': '스', '느헤미야': '느', '에스더': '에',
  '욥기': '욥', '시편': '시', '잠언': '잠', '전도서': '전', '아가': '아', '이사야': '사', '예레미야': '렘', '예레미야애가': '애', '에스겔': '겔', '다니엘': '단',
  '호세아': '호', '요엘': '욜', '아모스': '암', '오바댜': '옵', '요나': '욘', '미가': '미', '나훔': '나', '하박국': '합', '스바냐': '습', '학개': '학', '스가랴': '슥', '말라기': '말',
  '마태복음': '마', '마가복음': '막', '누가복음': '눅', '요한복음': '요', '사도행전': '행', '로마서': '롬', '고린도전서': '고전', '고린도후서': '고후', '갈라디아서': '갈',
  '에베소서': '엡', '빌립보서': '빌', '골로새서': '골', '데살로니가전서': '살전', '데살로니가후서': '살후', '디모데전서': '딤전', '디모데후서': '딤후', '디도서': '딛',
  '빌레몬서': '몬', '히브리서': '히', '야고보서': '약', '베드로전서': '벧전', '베드로후서': '벧후', '요한일서': '요일', '요한이서': '요이', '요한삼서': '요삼', '유다서': '유', '요한계시록': '계'
};
function shortPassage(p) {
  var s = String(p || '').trim();
  if (!s) return '';
  var sp = s.indexOf(' ');
  var book = sp < 0 ? s : s.slice(0, sp);
  var rest = sp < 0 ? '' : s.slice(sp + 1).trim();
  var ab = BOOK_SHORT[book] || book;
  if (rest) {
    rest = rest.replace(/^(\d+):(\d+)\s*[-~]\s*(\d+):(\d+)$/, function (m, c1, v1, c2, v2) {
      return String(c1) === String(c2) ? (c1 + ':' + v1 + '-' + v2) : (c1 + ':' + v1 + '-' + c2 + ':' + v2);
    });
  }
  return ab + (rest ? ' ' + rest : '');
}

/* =====================================================================
   예배 설교자 — 월별 다이어리 (2026-12-27 목사님 지시 · 이름 확정 「예배 설교자」)
   · 남기는 두 예배: 주일 예배 · 꿈이있는 예배. 맨 뒤에 「새벽 예배」 (자동 표시).
   · 주일 예배 아래에 그 주 주보의 예배 순서 (jubo-data.js issues[].order) 를 읽기 전용으로 보여 준다.
   · 2027 설교 계획(574건)에서 설교자 · 제목 · 본문을 날짜로 자동으로 채웁니다.
   · 입력·수정: 주일 예배는 전자옥 전도사 · 박재용 목사(관리자 · 마스터키 포함), 꿈이있는 예배는 교육자 다섯 명 모두.
   · 그 달에 실제 있는 주일 수만큼(1주~5주) 칸이 생깁니다.
   ===================================================================== */
function kvRow(label, val) {
  return '<div class="kv"><dt>' + esc(label) + '</dt><dd' + (val ? '' : ' style="color:#b3b7c3"') + '>' + esc(val || '—') + '</dd></div>';
}
/* ---------- 예배 설교자 다이어리 — 칸 정의 (2026-12-27 14:15~14:21 목사님 지시) ----------
   · 주일 예배(오전): 설교 제목 · 설교 본문 · 설교자 (574건 설교 계획에서 자동)
   · 꿈이있는 예배(주일 오후): 설교 제목 · 설교 본문 · 설교자 · 찬양 — 교육자 다섯 명 모두 입력 가능
   · 수요 예배 · 금요 심야 예배 · 현천식품 준비 예배 · 현천식품 사업장 예배 칸은 뺐습니다.
   · 새벽 예배: 주차 카드 맨 뒤에 월~금 + 주일을 dawnInfo()에서 자동으로 (입력칸 없음 · 설교자 박재용 목사 고정) */
var BOARD_FIELDS = {
  sunday: [['title', '설교 제목'], ['scripture', '설교 본문'], ['preach', '설교자']],
  dream: [['title', '설교 제목'], ['scripture', '설교 본문'], ['preach', '설교자'], ['praise', '찬양']]
};
function boardMonths() {
  return WO_MONTHS.slice();   /* 2026-12 ~ 2027-12 */
}
function boardMonthCur() {
  if (boardMonths().indexOf(state.boardMonth) >= 0) return state.boardMonth;
  return boardWeekDefault().slice(0, 7);
}
function boardSundays(ym) {
  var out = [], n = daysInMonth(ym);
  for (var d = 1; d <= n; d++) { var ds = ym + '-' + pad2(d); if (wdOf(ds) === 0) out.push(ds); }
  return out;
}
function boardAllSundays() {
  return boardMonths().reduce(function (a, ym) { return a.concat(boardSundays(ym)); }, []);
}
function boardWeekDefault() {
  var s = weekStart(todayISO());
  var all = boardAllSundays();
  if (s < all[0]) return all[0];
  if (s > all[all.length - 1]) return all[all.length - 1];
  return s;
}
function boardWeekClamp(s) {
  var all = boardAllSundays();
  if (s < all[0]) return all[0];
  if (s > all[all.length - 1]) return all[all.length - 1];
  return s;
}
function boardSvcKey(code, w) {
  if (code === 'sunday') return 'W:' + w + ':sunday';
  if (code === 'dream') return 'W:' + w + ':dream';
  return '';
}
/* 이 칸을 고칠 수 있는가 — 꿈이있는 예배는 교육자 다섯 명 모두, 주일 예배는 전자옥 전도사 · 박재용 목사(관리자 · 마스터키 포함) */
function boardCanEditSvc(code) {
  if (code === 'dream') return isAdmin() || !!myId();
  return canBoardEdit();
}
function boardAuto(code, field, w) {
  if (field === 'praise') return '';
  return rosterDefault(code, field, w);
}
/* 설교 계획 비고에서 「현천식품」이 들어간 조각은 화면에 내지 않는다 (2026-12-27 14:15 지시 — 이 화면에서 뺀 예배) */
function boardCleanNote(t) {
  return String(t || '').split(/\s*[·—]\s*/).filter(function (x) { return x && x.indexOf('현천식품') < 0; }).join(' · ');
}
function boardPlanNote(code, w) {
  var e = planEntryFor(planSvcFor(code), planDateFor(code, w));
  if (!e) return '';
  if (!planIsPinned(e)) {
    var cn = boardCleanNote(e['비고']);
    if (e['상태'] === '휴무') return '<div class="bd-note off">이 주는 휴무' + (cn ? ' — ' + esc(cn) : '') + '</div>';
    if (e['상태'] === '없음') return '<div class="bd-note off">이 주는 ' + (code === 'dream' ? '꿈이있는 예배' : '예배') + '가 없습니다' + (cn ? ' — ' + esc(cn) : '') + '</div>';
    return '<div class="bd-note warn">' + esc(e['제목'] || '미정') + (cn ? ' · ' + esc(cn) : '') + '</div>';
  }
  var bits = [];
  if (e['절기']) bits.push(esc(e['절기']));
  if (e['단락제목']) bits.push(esc(e['단락제목']));
  if (e['성찬여부']) bits.push('성찬' + (e['성찬의미'] ? ' · ' + esc(e['성찬의미']) : ''));
  (e['기념일'] || []).forEach(function (x) { if (x) bits.push(esc(x)); });
  var bn = boardCleanNote(e['비고']);
  if (bn) bits.push(esc(bn));
  return bits.length ? '<div class="bd-note">' + bits.join(' · ') + '</div>' : '';
}
function boardFieldHTML(code, w, key, field, label) {
  var can = boardCanEditSvc(code);
  var v = rosterVal(key, field);
  var d = boardAuto(code, field, w);
  if (can) {
    var ph = d ? d : (field === 'praise' ? '찬양 담당' : (field === 'preach' ? '설교자' : ''));
    return '<label class="bd-f"><span>' + esc(label) + '</span>'
      + '<input type="text" data-bd-field="' + field + '" data-bd-svc="' + code + '" data-week="' + w + '" value="' + esc(v) + '" placeholder="' + esc(ph) + '" aria-label="' + esc(mdnLabel(w) + ' ' + label) + '"></label>';
  }
  var shown = v || d;
  return '<div class="bd-f ro"><span>' + esc(label) + '</span><div class="bd-val' + (shown ? '' : ' none') + '">' + esc(shown || '—') + '</div></div>';
}
function boardBlockMeta(code, w) {
  var key = boardSvcKey(code, w);
  var metas = Store.get().rosterMeta || {};
  var latest = null;
  (BOARD_FIELDS[code] || []).forEach(function (f) { var m = metas[key + '|' + f[0]]; if (m && (!latest || (m.at || '') > (latest.at || ''))) latest = m; });
  return latest;
}
function boardSvcBlock(w, code, title, timeTxt, tagHtml, noteHtml) {
  var key = boardSvcKey(code, w);
  var fields = BOARD_FIELDS[code].map(function (f) { return boardFieldHTML(code, w, key, f[0], f[1]); }).join('');
  var meta = boardBlockMeta(code, w);
  return '<div class="bd-svc" data-bd-svc="' + code + '">'
    + '<div class="bd-svc-h"><b>' + esc(title) + '</b><small>' + esc(timeTxt) + '</small>' + (tagHtml || '') + '</div>'
    + '<div class="bd-fields n' + BOARD_FIELDS[code].length + '">' + fields + '</div>'
    + (noteHtml || '')
    + (meta ? '<div class="bd-meta">입력 — ' + esc(meta.by || '') + ' · ' + esc(fmtWhen(meta.at)) + '</div>' : '')
    + '</div>';
}
/* 주일 예배 순서 — 그 주 주보(gvch-home-bg/jubo-data.js issues[].order)를 간단한 줄로 (읽기 전용) */
function boardOrderHTML(w) {
  var iss = issueForWeek(w);
  if (!iss || !iss.order || !iss.order.length) {
    return '<div class="bd-order" data-bd-order="none"><div class="bd-order-h"><b>주일 예배 순서</b></div><p class="bd-order-none">이 주 주보 순서가 아직 없습니다</p></div>';
  }
  var parts = iss.order.map(function (o) {
    var rows = (o.it || []).map(function (it) {
      var num = '<span class="on-n' + (it.n ? '' : ' empty') + '">' + esc(it.n || '') + '</span>';
      var sub = it.s ? '<small>' + esc(it.s) + '</small>' : '';
      var by = it.b ? '<span class="on-b">' + esc(it.b) + '</span>' : '';
      return '<li class="' + (it.h ? 'hl' : '') + '">' + num + '<span class="on-t">' + esc(it.t || '') + sub + '</span>' + by + '</li>';
    }).join('');
    return '<div class="bo-part"><div class="bo-pt">' + esc(o.t || '') + '</div><ol class="bo-list">' + rows + '</ol></div>';
  }).join('');
  return '<div class="bd-order" data-bd-order="' + esc(iss.week || w) + '">'
    + '<div class="bd-order-h"><b>주일 예배 순서</b><span>' + esc(iss.dateLabel || mdLabel(w)) + ' 주보</span></div>'
    + parts + '</div>';
}
/* 새벽 예배 — 주차 카드 맨 뒤 · 월~금 + 주일 6일 (토요일은 예배 없음 — 표시에서만 뺌) · dawnInfo() 자동 · 입력칸 없음 */
function boardDawnBlock(w) {
  var days = [addDays(w, 1), addDays(w, 2), addDays(w, 3), addDays(w, 4), addDays(w, 5), w];
  var cells = days.map(function (d) {
    var v = dawnInfo(d); var sun = wdOf(d) === 0;
    return '<div class="dawn-row" data-dawn-date="' + d + '"><div class="da-date' + (sun ? ' sun' : '') + '"><b>' + mdLabel(d) + '</b><span>' + WD_S[wdOf(d)] + '</span></div><div class="da-main">'
      + (v ? '<div class="da-pass">' + esc(shortPassage(v.passage)) + '</div>' + (v.title ? '<div class="da-title">「' + esc(v.title) + '」</div>' : '')
              : '<div class="da-pass none">본문 미등록</div>')
      + '<div class="da-pre">설교 박재용 목사 · 고정</div></div></div>';
  }).join('');
  return '<div class="bd-svc bd-dawn" data-bd-svc="dawn">'
    + '<div class="bd-svc-h"><b>새벽 예배</b><small>매일 새벽 5:30</small></div>'
    + '<div class="dawn-grid">' + cells + '</div>'
    + '</div>';
}
function boardWeekLastMeta(w) {
  var latest = null;
  ['sunday', 'dream'].forEach(function (code) {
    var m = boardBlockMeta(code, w);
    if (m && (!latest || (m.at || '') > (latest.at || ''))) latest = m;
  });
  return latest;
}
var BOARD_ORD = ['첫째 주', '둘째 주', '셋째 주', '넷째 주', '다섯째 주'];
function boardWeekHTML(w, idx, cur) {
  var last = isLastSunday(w);
  var html = '<div class="bd-week' + (cur ? ' cur' : '') + '" data-week="' + w + '">';
  html += '<div class="bd-wkhead"><span class="bd-no">' + (+w.slice(5, 7)) + '월 ' + BOARD_ORD[idx] + '</span>'
    + '<b class="bd-date">' + esc((+w.slice(5, 7)) + '/' + (+w.slice(8, 10))) + ' 주일</b>'
    + '<span class="bd-range">' + esc(mdnLabel(w) + ' ~ ' + mdnLabel(addDays(w, 6))) + '</span>'
    + (last ? '<span class="chip gold">성찬 예배</span>' : '')
    + (cur ? '<span class="chip teal">이 주</span>' : '') + '</div>';
  /* 주일 예배 — 설교 제목 · 설교 본문 · 설교자 (자동) */
  var sunTag = planPinnedEntry('sunday', w) ? '<span class="bd-tag auto">설교 계획 자동</span>' : '';
  html += boardSvcBlock(w, 'sunday', '주일 예배', '주일 오전 11:00', sunTag, boardPlanNote('sunday', w));
  /* 주일 예배 순서 — 그 주 주보 (읽기 전용) */
  html += boardOrderHTML(w);
  /* 주일 오후 — 꿈이있는 예배 (2027 설교 계획: 편성/없음 — 없음은 다섯째 주가 있는 달의 다섯째 주 · 성찬 예배) */
  if (!hasDreamService(w)) {
    html += '<div class="bd-svc off" data-bd-svc="dream" data-bd-off="1">'
      + '<div class="bd-svc-h"><b>꿈이있는 예배</b><small>주일 오후 2:00</small><span class="bd-tag gold">성찬 예배 · 꿈이있는 예배 없음</span></div>'
      + '<div class="bd-note">이 주는 성찬 예배로 드려 꿈이있는 예배가 없습니다.</div></div>';
  } else {
    html += boardSvcBlock(w, 'dream', '꿈이있는 예배', '주일 오후 2:00', '<span class="bd-tag free">교육자 모두 입력</span>', boardPlanNote('dream', w));
  }
  /* 맨 뒤 — 새벽 예배 (자동 표시, 입력칸 없음) */
  html += boardDawnBlock(w);
  var meta = boardWeekLastMeta(w);
  if (meta) html += '<div class="bd-meta week">최근 수정 — ' + esc(meta.by || '') + ' · ' + esc(fmtWhen(meta.at)) + '</div>';
  html += '</div>';
  return html;
}
function assignBody() {
  var bm = boardMonthCur();
  var cur = state.boardWeek || '';
  var suns = boardSundays(bm);
  var html = '';
  html += '<div class="who-tabs wrap bd-months" role="tablist" aria-label="월">' + boardMonths().map(function (ym) {
    var on = ym === bm;
    return '<button type="button" class="who-tab' + (on ? ' on' : '') + '" role="tab" aria-selected="' + on + '" data-act="board-mo" data-id="' + ym + '">' + (+ym.slice(5, 7)) + '월</button>';
  }).join('') + '</div>';
  html += '<div class="wkbar"><button type="button" class="wk-btn" data-act="board-step" data-id="-1" aria-label="이전 달">◀</button>'
    + '<div class="wk-mid"><b>' + bm.slice(0, 4) + '년 ' + (+bm.slice(5, 7)) + '월</b><span>' + suns.length + '주 · ' + esc(mdnLabel(suns[0])) + ' ~ ' + esc(mdnLabel(suns[suns.length - 1])) + '</span></div>'
    + '<button type="button" class="wk-btn" data-act="board-step" data-id="1" aria-label="다음 달">▶</button>'
    + '<button type="button" class="wk-today" data-act="board-today">이번 주</button></div>';
  html += '<div class="bd-weeknav"><button type="button" class="btn line sm" data-act="board-wk" data-id="-1">◀ 지난 주</button>'
    + '<b>' + (cur ? esc(mdnLabel(cur) + ' ' + WD_KO[0]) : '지난 주 · 다음 주로 이동') + '</b>'
    + '<button type="button" class="btn line sm" data-act="board-wk" data-id="1">다음 주 ▶</button></div>';
  html += '<div class="bd-list">' + suns.map(function (w, i) { return boardWeekHTML(w, i, w === cur); }).join('') + '</div>';
  html += '<p class="note">월별 다이어리 — 그 달에 실제 있는 주일 수만큼(1주~5주) 칸이 생깁니다. 주일 예배 아래에 그 주 주보의 예배 순서가 보이고, 맨 뒤 새벽 예배는 날짜별 본문 · 제목을 자동으로 보여 줍니다.</p>';
  return html;
}

/* =====================================================================
   성도 심방
   ===================================================================== */
function vtypeChip(type) {
  var cls = type === 'call' ? 'teal' : (type === 'face' ? 'gold' : 'orange');
  return '<span class="chip ' + cls + '">' + esc(VTYPE[type] || type) + '</span>';
}
/* 기록한 사역자 이름 — who의 교역자 이름 (없으면 byName) */
function visitWhoName(r) {
  if (!r) return '';
  var e = r.who ? eduById(r.who) : null;
  return (e && e.name) || r.byName || '';
}

function visitBody() {
  var db = Store.get();
  var w = state.week;
  var who = state.visitWho || myId() || 'park';
  var ed = eduById(who) || db.educators[0];
  var asg = db.assignments[w] || {};
  var mine = db.members.filter(function (m) { return asg[m.id] === who; });
  var recs = db.visits.filter(function (r) { return r.week === w && r.who === who; });
  var byMember = {}; recs.forEach(function (r) { if (r.memberId) byMember[r.memberId] = r; });
  var doneN = mine.filter(function (m) { return byMember[m.id]; }).length;
  var mineIds = {}; mine.forEach(function (m) { mineIds[m.id] = 1; });
  var extra = recs.filter(function (r) { return !(r.memberId && mineIds[r.memberId]); });
  var canEditForWho = isAdmin() || myId() === who;
  var last = isLastSunday(w);

  var html = '';
  html += wkbar(last ? '매월 마지막 주일' : '일요일부터 토요일까지 한 주');

  html += '<div class="who-tabs" role="tablist" aria-label="교역자">' + db.educators.map(function (e) {
    var n = db.visits.filter(function (r) { return r.week === w && r.who === e.id; }).length;
    return '<button type="button" class="who-tab' + (e.id === who ? ' on' : '') + '" role="tab" aria-selected="' + (e.id === who) + '" data-act="who" data-id="' + e.id + '">' + esc(e.name.replace(' 목사', '').replace(' 강도사', '').replace(' 전도사', '')) + '<small>' + esc(e.role) + (n ? ' · ' + n : '') + '</small></button>';
  }).join('') + '</div>';

  if (!canEditForWho) html += '<p class="note">' + esc(ed.name) + '님의 페이지는 보기만 됩니다. 내 보고는 내 이름 탭에서 씁니다.</p>';

  html += '<div class="visit-sum">'
    + '<div class="vstat"><b>' + mine.length + '</b><span>배정</span></div>'
    + '<div class="vstat"><b>' + doneN + '</b><span>완료</span></div>'
    + '<div class="vstat"><b>' + (mine.length - doneN) + '</b><span>미완</span></div>'
    + '<div class="vstat"><b>' + extra.length + '</b><span>추가 심방</span></div>'
    + '</div>';

  /* 이번 주 배정된 성도 */
  html += '<div class="sec"><div class="sec-h"><h2>이번 주 배정된 성도</h2><span class="sec-sub">' + esc(ed.name) + '</span></div>';
  if (!mine.length) {
    html += '<div class="empty"><b>이번 주 배정된 성도가 없습니다</b>'
      + (db.members.length ? '관리자 화면의 「주간 심방 배정」에서 성도를 배정하면 여기에 나옵니다.'
        : '아직 성도 명단이 비어 있습니다. 관리자(목사님)가 관리자 화면에서 성도 이름을 등록하고 주간 배정을 합니다.')
      + '</div>';
  } else {
    mine.forEach(function (m) {
      var r = byMember[m.id];
      if (r) {
        html += '<div class="assign-item done"><div class="ai-name">' + esc(m.name) + '<div class="ai-meta">' + esc(VTYPE[r.type] || '') + ' · ' + esc(mdLabel(r.date)) + (r.prayer ? ' · 기도제목 있음' : '') + '</div></div>'
          + '<button type="button" class="ai-go" data-act="edit-visit" data-id="' + r.id + '">' + (canEditForWho ? '보기' : '내용') + '</button></div>';
      } else {
        html += '<div class="assign-item"><div class="ai-name">' + esc(m.name) + '<div class="ai-meta">미완 · 아직 심방 기록이 없습니다</div></div>'
          + (canEditForWho ? '<button type="button" class="ai-go" data-act="new-visit" data-member="' + m.id + '">심방 기록</button>' : '<span class="chip line">미완</span>')
          + '</div>';
      }
    });
  }
  html += '</div>';

  /* 2026-12-27 08:18 목사님 지시 — 정기 심방 · 현천식품 카드와 기록 버튼은 뺐습니다. */

  /* 이번 주 심방 보고 */
  html += '<div class="sec"><div class="sec-h"><h2>이번 주 심방 보고</h2><span class="sec-sub">' + recs.length + '건</span></div>';
  if (!recs.length) {
    html += '<div class="empty"><b>이번 주에 올라온 심방 보고가 없습니다</b>전화 · 대면 · 문자·카톡 심방을 기록하면 여기에 쌓입니다.</div>';
  } else {
    recs.slice().sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); }).forEach(function (r) {
      var canRec = isAdmin() || r.who === myId();
      html += '<div class="visit-rec"><div class="vr-top">' + vtypeChip(r.type) + '<span class="vr-name">' + esc(r.name) + '</span><span class="vr-date">' + esc(mdLabel(r.date)) + ' (' + WD_S[wdOf(r.date)] + ')</span></div>'
        + '<div class="vr-by">기록한 사역자 · <b>' + esc(visitWhoName(r)) + '</b></div>'
        + (r.content ? '<div class="vr-content">' + esc(r.content) + '</div>' : '')
        + (r.prayer ? '<div class="vr-prayer"><b>기도제목</b>' + esc(r.prayer) + '</div>' : '')
        + (canRec ? '<div class="vr-act"><button type="button" data-act="edit-visit" data-id="' + r.id + '">고치기</button><button type="button" data-act="del-visit" data-id="' + r.id + '">삭제</button></div>' : '')
        + '</div>';
    });
  }
  html += '</div>';

  if (canEditForWho) html += '<button type="button" class="btn teal block" data-act="new-visit">+ 심방 기록 추가</button>';
  html += '<p class="note">심방 종류는 <b>전화 · 대면 · 문자·카톡</b> 세 가지입니다. 배정된 성도는 그 주 안에 기록하면 <b>완료</b>로 바뀝니다. 주간 심방 배정은 <b>관리자(목사님)만</b> 정하고, 심방 기록은 로그인한 사역자 이름으로 자동 저장됩니다.</p>';
  return html;
}

/* =====================================================================
   예배 준비 체크리스트
   ---------------------------------------------------------------------
   저장 모양: db.checklist[날짜][항목id] = { by, at, note?, noteBy?, noteAt? }
     · by · at  : 체크한 사람(표시 이름)과 시각 — by 가 빈 문자열이면 "체크 안 함"(해제 흔적)
     · note     : 비고 한 줄 (문자열) — 이상이 있을 때 적는 메모
     · noteBy · noteAt : 비고를 쓴 사람과 시각
   · 2026-12-27 목사님 지시로 항목마다 비고 칸을 더했습니다(체크하지 않은 항목에도 쓸 수 있음).
   · 상단 진행률 ·「모두 확인했습니다」는 지금처럼 체크(by)만 셉니다.
   ===================================================================== */
function chkDone(r) { return !!(r && r.by); }
function chkNoteMeta(r) {
  if (!r || !r.note) return '';
  var a = [];
  if (r.noteBy) a.push(r.noteBy);
  if (r.noteAt) a.push(fmtWhen(r.noteAt));
  return a.join(' · ');
}
function chkNoteHTML(id, r, can) {
  var note = (r && r.note) || '';
  var meta = chkNoteMeta(r);
  if (can) {
    return '<div class="chk-note"><label class="chk-note-k" for="chkNote_' + esc(id) + '">비고</label>'
      + '<input type="text" class="chk-note-in" id="chkNote_' + esc(id) + '" data-chk-note="' + esc(id) + '" value="' + esc(note) + '" placeholder="이상 있으면 메모" maxlength="200" autocomplete="off" enterkeyhint="done"></div>'
      + '<div class="chk-note-meta" data-chk-note-meta="' + esc(id) + '"' + (meta ? '' : ' hidden') + '>' + esc(meta) + '</div>';
  }
  if (!note) return '';
  return '<div class="chk-note ro"><span class="chk-note-k">비고</span><span class="chk-note-v">' + esc(note) + '</span></div>'
    + (meta ? '<div class="chk-note-meta" data-chk-note-meta="' + esc(id) + '">' + esc(meta) + '</div>' : '');
}
function syncLineHTML() {
  var st = (Store.syncState && Store.syncState()) || { state: 'local' };
  var txt = (Store.syncLineText && Store.syncLineText()) || '이 기기에만 저장';
  return '<div class="sync-line st-' + esc(st.state || 'local') + '" data-sync data-state="' + esc(st.state || 'local') + '"><i aria-hidden="true"></i><span>' + esc(txt) + '</span></div>';
}

function checkBody() {
  var d = state.checkDate;
  var rec = Store.get().checklist[d] || {};
  var mainDone = CHECK_MAIN.filter(function (i) { return chkDone(rec[i.id]); }).length;
  var can = canCheck();
  var pct = Math.round(mainDone / CHECK_MAIN.length * 100);
  var html = '';
  html += daybar('날짜별로 따로 저장됩니다');
  var svcsDay = servicesOn(d);
  html += '<div class="chiprow" style="padding:0 2px">' + svcsDay.map(function (x) { return '<span class="chip navy">' + x.time + ' ' + esc(x.name) + (x.tags && x.tags.length ? ' · ' + esc(x.tags[0]) : '') + '</span>'; }).join('') + '</div>';
  html += '<div class="progress"><div class="progress-num">' + mainDone + '<small> / ' + CHECK_MAIN.length + '</small></div>'
    + '<div style="flex:1"><div class="progress-bar"><i style="width:' + pct + '%"></i></div><div class="progress-label" style="margin-top:5px">' + (mainDone === CHECK_MAIN.length ? '모두 확인했습니다' : (CHECK_MAIN.length - mainDone) + '개 남았습니다') + '</div></div></div>';
  html += '<p class="note chk-permit">예배 준비 체크와 비고는 <b>박재용 목사</b>가 맡습니다.' + (can ? ' 누가 언제 확인·기록했는지 남습니다.' : ' 지금은 보기만 됩니다.') + '</p>';
  html += syncLineHTML();
  html += '<p class="note chk-guide">항목 옆 <b>비고</b> 칸에는 이상이 있을 때 메모를 적습니다. 체크하지 않은 항목에도 쓸 수 있고, 함께 보는 분에게 바로 보입니다.</p>';

  function group(title, list, extraCls) {
    var out = '<div class="chk-group"><h3>' + title + '</h3>';
    list.forEach(function (it) {
      var r = rec[it.id] || {};
      var done = chkDone(r);
      var inner = '<span class="chk-box"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>'
        + '<span class="chk-txt"><b>' + esc(it.label) + '</b>' + (done ? '<small>' + esc(r.by) + ' · ' + fmtWhen(r.at) + '</small>' : '<small>아직 확인 전</small>') + '</span>';
      var row;
      if (can) row = '<button type="button" class="chk-row' + (done ? ' done' : '') + '" data-act="chk" data-id="' + it.id + '" aria-pressed="' + (done ? 'true' : 'false') + '">' + inner + '</button>';
      else row = '<div class="chk-row readonly' + (done ? ' done' : '') + '">' + inner + '</div>';
      out += '<div class="chk-item" data-chk-item="' + it.id + '">' + row + chkNoteHTML(it.id, r, can) + '</div>';
    });
    return out + '</div>';
  }
  html += group('예배 준비 항목 <span class="chip teal">' + mainDone + ' / ' + CHECK_MAIN.length + '</span>', CHECK_MAIN);
  html += group('추가 제안 <span class="chip line">아직 확정 전</span>', CHECK_EXTRA);
  html += '<p class="note">「추가 제안」 세 항목(카메라 배터리·SD카드 여유, X32 장면 불러오기, 조명)은 제안으로 넣어 둔 것이고, 목사님이 확인하시면 정식 항목으로 올립니다.</p>';
  return html;
}

/* =====================================================================
   사역 다이어리
   ===================================================================== */
var CAT_COLORS = ['#2a8f9c', '#d99a3e', '#e2714f', '#2a5872', '#4f8f5b', '#8b6bb1', '#b5657a', '#3f7fae'];
function catColor(cats, cat) { var i = cats.indexOf(cat); return CAT_COLORS[(i < 0 ? 0 : i) % CAT_COLORS.length]; }

function vDiary() {
  /* 2026-12-27 09:05~09:06 목사님 지시 — 사역 다이어리는 관리자(목사님 · 마스터키)만 봅니다. 데이터는 그대로 보관. */
  if (!isAdmin()) {
    return '<section class="page">' + pageHead('MINISTRY DIARY · 사역 다이어리', '사역 다이어리', '')
      + '<div class="page-body"><div class="empty"><b>관리자(담임 목사님)만 보는 화면입니다</b>사역 다이어리는 관리자 계정(Church / 0000 또는 마스터키)으로 들어왔을 때만 보입니다.</div></div></section>';
  }
  var db = Store.get(); var ym = state.month;
  var items = db.diary.filter(function (e) { return e.date.slice(0, 7) === ym; }).sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
  var cats = db.diaryCats.slice();
  items.forEach(function (e) { if (cats.indexOf(e.cat) < 0) cats.push(e.cat); });
  var counts = {}; cats.forEach(function (c) { counts[c] = 0; });
  items.forEach(function (e) { counts[e.cat] = (counts[e.cat] || 0) + 1; });
  var max = 1; cats.forEach(function (c) { if (counts[c] > max) max = counts[c]; });
  var y = ym.slice(0, 4), m = +ym.slice(5, 7);

  var html = '<section class="page">' + pageHead('MINISTRY DIARY · 사역 다이어리', '사역 다이어리',
    '한 달 동안 어떤 사역이 얼마큼 있었는지 적고, 분류별로 셉니다.');
  html += '<div class="page-body">';
  html += mobar('월별 사역 집계');
  html += '<div class="card"><div class="sec-h" style="padding-bottom:2px"><h2>' + y + '년 ' + m + '월</h2><span class="sec-sub">분류별 집계</span></div>'
    + '<div class="diary-total"><b>' + items.length + '</b><span>건</span></div>';
  cats.forEach(function (c) {
    var n = counts[c] || 0;
    html += '<div class="cat-row"><span class="cat-name"' + (n ? '' : ' style="color:#b3b7c3"') + '>' + esc(c) + '</span>'
      + '<span class="cat-bar"><i style="width:' + (n ? Math.max(8, Math.round(n / max * 100)) : 0) + '%;background:' + catColor(cats, c) + '"></i></span><span class="cat-n">' + n + '</span></div>';
  });
  html += '</div>';
  if (isAdmin()) html += '<button type="button" class="btn teal block" data-act="add-diary">+ 사역 기록 추가</button>';

  html += '<div class="sec"><div class="sec-h"><h2>이 달의 기록</h2><span class="sec-sub">' + items.length + '건</span></div>';
  if (!items.length) {
    html += '<div class="empty"><b>이 달에 적어 둔 사역이 없습니다</b>설교 · 심방 · 전도 · 상담 · 행사로 나누어 적어 주세요.</div>';
  } else {
    html += '<div class="card">' + items.map(function (e) {
      var dd = parseISO(e.date);
      return '<div class="diary-item"><div class="di-date"><b>' + pad2(dd.getDate()) + '</b><span>' + WD_S[dd.getDay()] + '</span></div>'
        + '<div class="di-main"><div class="chiprow"><span class="chip" style="background:' + catColor(cats, e.cat) + '1a;color:' + catColor(cats, e.cat) + '">' + esc(e.cat) + '</span>' + (e.sample ? ' <span class="chip line">예시</span>' : '') + '</div>'
        + '<div class="di-title">' + esc(e.title) + '</div>' + (e.note ? '<div class="di-note">' + esc(e.note) + '</div>' : '')
        + (isAdmin() ? '<div class="di-act"><button type="button" data-act="edit-diary" data-id="' + e.id + '">고치기</button><button type="button" data-act="del-diary" data-id="' + e.id + '">삭제</button></div>' : '')
        + '</div></div>';
    }).join('') + '</div>';
  }
  html += '<p class="note">분류는 기본으로 <b>설교 · 심방 · 전도 · 상담 · 행사</b>가 있고, 기록을 넣을 때 새 분류를 더할 수 있습니다. <b>예시</b> 딱지가 붙은 항목은 지우고 쓰시면 됩니다.</p>';
  html += '<button type="button" class="btn line block" data-go="search">지난 기록 찾기 (날짜 · 검색어) →</button>';
  html += '</div></div></section>';
  return html;
}

/* =====================================================================
   사역자 소개
   ===================================================================== */
function vStaff() {
  if (!isAdmin()) {
    return '<section class="page">' + pageHead('STAFF · 사역자 소개', '사역자 소개', '')
      + '<div class="page-body"><div class="empty"><b>관리자(담임 목사님)만 보는 화면입니다</b>사역자 소개는 관리자 계정(Church / 0000 또는 마스터키)으로 들어왔을 때만 보입니다.</div></div></section>';
  }
  var html = '<section class="page">' + pageHead('STAFF · 사역자 소개', '사역자 소개',
    '글로벌비전교회를 섬기는 네 교역자입니다. 담임목사 · 부목사 · 강도사 · 전도사.');
  html += '<div class="page-body">';
  var p = STAFF[0];
  html += '<div class="staff-hero"><figure class="staff-photo"><img src="' + esc(p.photo) + '" alt="박재용 목사 정면 공식 사진">'
    + '<figcaption class="sp-cap"><b>' + esc(p.name) + '</b><span>' + esc(p.role) + ' · 글로벌비전교회</span></figcaption></figure>'
    + '<div class="staff-body"><p class="staff-role">' + esc(p.roleFull) + '</p>'
    + '<blockquote class="staff-quote">' + esc(p.quote) + '<cite>' + esc(p.quoteCite) + '</cite></blockquote>'
    + p.bio.map(function (b) { return '<p class="staff-bio">' + esc(b) + '</p>'; }).join('')
    + '<div class="staff-cols">' + p.cols.map(function (c) {
        return '<div class="staff-col"><h4>' + esc(c.h) + '</h4><ul>' + c.items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
      }).join('') + '</div></div></div>';

  for (var i = 1; i < STAFF.length; i++) {
    var s = STAFF[i];
    html += '<div class="staff-card" style="margin-top:10px"><div class="staff-initial ' + s.color + '" aria-hidden="true">' + esc(s.initial) + '</div>'
      + '<div class="staff-info"><b>' + esc(s.name) + '</b><span class="si-role">' + esc(s.role) + '</span>'
      + s.lines.map(function (l) { return '<div class="si-line">' + esc(l) + '</div>'; }).join('') + '</div></div>';
  }
  html += '<p class="note">김성미 · 전미영 · 전자옥 세 분의 사진은 교회 홈과 드라이브에서 찾지 못해 이름 머리글로 대신했습니다. 사진이 준비되면 그 자리에 넣습니다.</p>';
  html += '</div></section>';
  return html;
}

/* =====================================================================
   담임 목사 목회 스케줄 — 2027-목회스케줄.json (2027 목회 스케줄)에서 달별로 (2027-01-02 목사님 지시)
   ===================================================================== */
function scheduleBody() {
  var ym = state.month; var m = +ym.slice(5, 7);
  var list = calMonthEvents(ym);
  var html = '';
  html += mobar('담임 목사 스케줄 · 월별');
  if (!list.length) {
    html += '<div class="empty"><b>이 달 담임 목사 스케줄이 없습니다</b>2027-목회스케줄.json에는 2027년 1월~12월 일정이 들어 있습니다.</div>';
  } else {
    var groups = {}; var order = [];
    list.forEach(function (g) { var d = g.date; if (!groups[d]) { groups[d] = []; order.push(d); } groups[d].push(g); });
    order.sort();
    html += '<div class="card">';
    order.forEach(function (d, idx) {
      var wd = wdOf(d);
      html += '<div class="sch-day"' + (idx === order.length - 1 ? ' style="border-bottom:0"' : '') + '><div class="sch-date' + (wd === 0 ? ' sun' : '') + '"><b>' + (+d.slice(5, 7)) + '.' + (+d.slice(8, 10)) + '</b><span>' + WD_KO[wd] + '</span></div><div class="sch-items">';
      groups[d].forEach(function (g) {
        var tm = calTimeLabel(g.time || '');
        html += '<div class="sch-item' + (g.hl === 'meet' ? ' meet' : '') + '"><span class="si-time">' + esc(tm) + '</span><span class="si-t">' + esc(g.title)
          + (g.cat ? ' <span class="chip line">' + esc(g.cat) + '</span>' : '')
          + (g.nc ? ' <span class="chip line">확인 필요</span>' : '')
          + (g.loc ? ' <span style="display:block;font-size:12.5px;color:var(--ink-3);font-weight:700">' + esc(g.loc) + '</span>' : '')
          + (g.note ? ' <span style="display:block;font-size:12.5px;color:var(--ink-3);font-weight:600">' + esc(g.note) + '</span>' : '')
          + '</span></div>';
      });
      html += '</div></div>';
    });
    html += '</div>';
  }
  html += '<button type="button" class="btn line block" data-go="search">지난 스케줄 찾기 →</button>';
  html += '<p class="note">2027-목회스케줄.json (2027 목회 스케줄 — 구글 캘린더 · 주보 · 목사님 지시)에서 그 달 몫을 그대로 옮겼습니다. 「교회 일정」 탭 옆에도 같은 스케줄이 그 달 몫으로 보입니다.</p>';
  return html;
}

/* =====================================================================
   웹주보
   ===================================================================== */
function vJubo() {
  var html = '<section class="page jubo-page">' + pageHead('BULLETIN · 웹주보', '웹주보',
    '글로벌비전교회 웹주보 앱을 그대로 보여 줍니다 — 표지·예배순서·교우소식·헌금·UUPG·성경공부를 테마별로 한 장씩 넘겨 보세요.');
  html += '<div class="page-body jubo-body">';
  html += '<div class="jubo-bar"><span class="jubo-src">aichurchsystem.github.io/jubo-preview</span>'
    + '<a class="btn gold sm jubo-open" href="' + JUBO_APP + '" target="_blank" rel="noopener">새 창에서 열기 ↗</a></div>';
  html += '<iframe class="jubo-frame" src="' + JUBO_APP + '" title="글로벌비전교회 웹주보" loading="eager"></iframe>';
  html += '<p class="note">웹주보 앱이 보이지 않으면 위 <b>새 창에서 열기</b>를 누르거나 <a href="' + JUBO_APP + '" target="_blank" rel="noopener" style="color:var(--teal);font-weight:800">aichurchsystem.github.io/jubo-preview</a>를 직접 열어 주세요. 앱 안에 주보 데이터를 따로 복제하지 않고, 웹주보 앱을 그대로 연결합니다.</p>';
  html += '</div></section>';
  return html;
}

/* =====================================================================
   UUPG
   ===================================================================== */
function vUupg() {
  var w = state.week; var u = normUupg(w);
  var html = '<section class="page">' + pageHead('UUPG · 미전도종족 중보', 'UUPG 중보',
    '그 주의 UUPG(미전도종족) 중보 제목과 기도입니다.');
  html += '<div class="page-body">';
  html += wkbar('그 주의 UUPG');
  if (!u) {
    html += '<div class="empty"><b>불러온 UUPG 자료가 없습니다</b>UUPG 페이지에서 볼 수 있습니다.</div>';
  } else {
    var sp = splitUupgTitle(u.title);
    var img = imgURL(u.img);
    var total = u.paras.length;
    var lim = state.uupgOpen ? total : Math.min(total, 3);
    html += '<div class="card">';
    if (img) html += '<img class="uupg-img" src="' + esc(img) + '" alt="' + esc(sp.name) + '" onerror="this.style.display=\'none\'">';
    html += '<div style="margin-top:12px">' + (sp.no ? '<p class="page-kicker" style="color:#b97c22;letter-spacing:1.6px">' + esc(sp.no) + '</p>' : '')
      + '<h2 class="uupg-title">' + esc(sp.name) + '</h2>' + (u.en ? '<p class="uupg-en">' + esc(u.en) + '</p>' : '') + '</div>';
    html += '<div class="uupg-body">' + u.paras.slice(0, lim).map(function (p) { return '<p' + (p.h ? ' class="h"' : '') + '>' + esc(p.t) + '</p>'; }).join('') + '</div>';
    if (total > 3) html += '<div style="text-align:center;margin-top:10px"><button type="button" class="btn line sm" data-act="uupg-toggle">' + (state.uupgOpen ? '접기' : '더 보기 (' + total + '문단)') + '</button></div>';
    if (u.src) html += '<p class="uupg-src">' + esc(u.src) + '</p>';
    html += '<a class="jubo-go" href="' + UUPG_PAGE + '" target="_blank" rel="noopener">UUPG 페이지 열기 →</a>';
    html += '</div>';
  }
  html += '<p class="note">불러온 곳: gvch-home-bg <b>uupg-data.js</b> · 최신 ' + esc((LIVE.uupg && LIVE.uupg.latest) || SEED.uupgLatest || '') + ' · ' + esc(liveStatusText()) + '</p>';
  html += '</div></section>';
  return html;
}

/* =====================================================================
   교회 기도제목
   ===================================================================== */
function prayerBody() {
  var w = weekStart(todayISO());
  var iss = issueForWeek(w) || latestIssueBefore(todayISO());
  var db = Store.get();
  var html = '';
  if (iss && iss.notices && iss.notices.length) {
    iss.notices.forEach(function (n) {
      html += '<div class="card"><div class="pray-cat">' + esc(n.t) + '</div>' + (n.it || []).map(function (x) { return '<div class="pray-item">' + mdBold(x) + '</div>'; }).join('') + '</div>';
    });
    html += '<p class="note">' + esc((iss.issue || '') + ' 주보(' + (iss.dateLabel || iss.week) + ')의 알립니다에서 가져왔습니다.') + '</p>';
  } else {
    html += '<div class="empty"><b>주보 기도제목을 불러오지 못했습니다</b></div>';
  }
  if (isAdmin()) html += '<button type="button" class="btn teal block" data-act="add-prayer">+ 기도제목 추가</button>';
  if (db.prayers.length) {
    html += '<div class="sec"><div class="sec-h"><h2>우리 교회 기도제목</h2><span class="sec-sub">' + db.prayers.length + '개</span></div>';
    db.prayers.forEach(function (p) {
      html += '<div class="card"><div class="pray-cat">' + esc(p.cat || '교회 기도제목') + '</div><div class="pray-item">' + mdBold(p.text) + '</div>'
        + (isAdmin() ? '<div class="di-act"><button type="button" data-act="del-prayer" data-id="' + p.id + '">삭제</button></div>' : '') + '</div>';
    });
    html += '</div>';
  }
  return html;
}

/* =====================================================================
   교육자 회의록
   ===================================================================== */
function minutesBody() {
  var db = Store.get(); var ym = state.month;
  var items = db.minutes.filter(function (m) { return m.date.slice(0, 7) === ym; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  var html = '';
  html += mobar('회의 날짜 기준');
  if (isAdmin()) html += '<button type="button" class="btn teal block" data-act="add-minute">+ 회의록 쓰기</button>';
  if (!items.length) {
    html += '<div class="empty"><b>이 달에 적어 둔 회의록이 없습니다</b>회의 날짜·참석·내용·의결을 적어 남겨 주세요.</div>';
  } else {
    items.forEach(function (m) {
      var d = parseISO(m.date);
      var att = (m.attendees || []).map(function (a) {
        return '<span class="chip ' + (a.present ? 'teal' : 'line') + '">' + esc(a.name) + (a.present ? '' : ' · 불참') + '</span>';
      }).join('');
      html += '<div class="min-card"><div class="min-top"><span class="min-date">' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WD_KO[d.getDay()] + ')</span>'
        + (m.kind ? '<span class="chip navy">' + esc(m.kind) + '</span>' : '') + (m.sample ? '<span class="chip line">예시</span>' : '') + '</div>'
        + (m.place ? '<div class="min-meta">' + esc(m.place) + '</div>' : '')
        + '<div class="min-sec"><h4>참석</h4><div class="min-att">' + att + '</div></div>'
        + (m.content ? '<div class="min-sec"><h4>내용</h4><p>' + esc(m.content) + '</p></div>' : '')
        + (m.decision ? '<div class="min-sec"><h4>의결</h4><p>' + esc(m.decision) + '</p></div>' : '')
        + (isAdmin() ? '<div class="di-act"><button type="button" data-act="edit-minute" data-id="' + m.id + '">고치기</button><button type="button" data-act="del-minute" data-id="' + m.id + '">삭제</button></div>' : '')
        + '</div>';
    });
  }
  html += '<p class="note"><b>예시</b> 딱지가 붙은 회의록은 화면을 잡기 위한 표본입니다 — 지우고 쓰시면 됩니다.</p>';
  return html;
}

/* =====================================================================
   교회 일정
   ===================================================================== */
function monthSchedule(ym) {
  var db = Store.get();
  var out = [];
  var n = daysInMonth(ym);
  for (var dd = 1; dd <= n; dd++) {
    var ds = ym + '-' + pad2(dd); var wd = wdOf(ds); var items = [];
    if (wd === 0) {
      items.push({ tm: '11:00', t: '주일 예배' });
      yearHolyFor(ds).forEach(function (h) { items.push({ t: h, tag: 'gold' }); });
      var bpE = bpEntryForWeek(ds);
      if (bpE && bpE.orient) items.push({ tm: '스터디', t: '주간 바이블 스터디 오리엔테이션', tag: 'teal' });
      else if (bpE && typeof bpE.u === 'number') { var bu = bpUnit(bpE.u); if (bu) items.push({ tm: '스터디', t: '주간 바이블 스터디 — ' + bu.no + ' ' + bu.title, tag: 'teal' }); }
      if (isLastSunday(ds)) {
        items.push({ t: '성찬 예배', tag: 'gold' });
        items.push({ tm: '14:00', t: '현천식품 준비 예배', tag: 'gold' });
      }
      if (hasDreamService(ds)) items.push({ tm: '14:00', t: '꿈이있는 예배' });
    }
    if (wd === 3) items.push({ tm: '19:00', t: '수요 예배' });
    if (wd === 5) {
      if (isFirstFriday(ds)) items.push({ tm: '17:00–18:30', t: '현천식품 사업장 예배', tag: 'gold', note: '현천식품 (포천) · 매월 첫째 주 금요일' });
      items.push({ tm: '14:00–16:00', t: '금요 노방 전도' }); items.push({ tm: '20:00', t: '금요 심야 예배' });
    }
    db.events.filter(function (e) { return e.date === ds; }).forEach(function (e) { items.push({ tm: e.time ? time12(e.time) : '', t: e.title, tag: 'orange', note: e.note, id: e.id }); });
    if (items.length) out.push({ ds: ds, items: items });
  }
  return out;
}

/* =====================================================================
   교회 일정 — 교회력 절기 · 정기 예배 · 설교 본문 · 2027 목회 스케줄 (2027-01-02 목사님 지시)
   · 달력 격자: 절기 · 주일·꿈이있는·수요·금요 철야·새벽 예배 · 교회 일정 · 특별 일정
   · 「이 달의 예배와 설교 본문」: 날짜별로 예배 시간 · 제목 · 본문을 그대로 보여 줌
   · 옆에 「담임 목사 스케줄」: 2027-목회스케줄.json (2027 목회 스케줄)에서 그 달 몫
   · 매월 마지막 주 토요일 「사역자 회의 (교육자 회의)」 — 오렌지 음영 (hl='meet')
   · 자료: js/cal2027.js (build_calendar_2027.py ← plan-2027.json · 2027-목회스케줄.json)
   · 2027년 이전(2026년 12월)은 예전처럼 db.events(특별 일정)만 보입니다. */
var CAL2027 = window.EDU_CAL2027 || { feasts: {}, zoom: [], events: [], rec: [] };
function calData() { return CAL2027; }
var CAL_SVC = {
  '새벽': { n: '새벽예배', s: '새벽', t: '05:30', c: 'dawn' },
  '주일': { n: '주일예배', s: '주일', t: '10:45', c: 'sun' },
  '꿈이있는예배': { n: '꿈이있는 예배', s: '꿈이있는', t: '14:00', c: 'dream' },
  '수요': { n: '수요예배', s: '수요', t: '19:00', c: 'wed' },
  '철야': { n: '금요 철야예배', s: '철야', t: '20:00', c: 'fri' }
};
function calTimeLabel(t) {
  if (!t) return '';
  var m = /^(\d{2}:\d{2})\s*[–~]\s*(\d{2}:\d{2})$/.exec(t);
  if (m) {
    var a = time12(m[1]), b = time12(m[2]);
    return a + '–' + (a.slice(0, 2) === b.slice(0, 2) ? b.slice(3) : b);
  }
  if (/^\d{2}:\d{2}$/.test(t)) return time12(t);
  return t;
}
function calFeasts(ds) { return (calData().feasts || {})[ds] || []; }
function calZoomOn(ds) { return (calData().zoom || []).indexOf(ds) >= 0; }
function calEventsOn(ds) {
  return (calData().events || []).filter(function (e) { var end = e.endDate || e.date; return e.date <= ds && ds <= end; });
}
function calWorshipOn(ds) {
  var wd = wdOf(ds); var out = [];
  var order = { '새벽': 0, '주일': 1, '꿈이있는예배': 2, '수요': 3, '철야': 4 };
  (PLAN2027.entries || []).forEach(function (e) {
    if (e['날짜'] !== ds) return;
    var k = e['예배종류']; if (!CAL_SVC[k]) return;
    if (k === '새벽' && wd === 6) return;              /* 새벽예배는 주일~금 (토요일 없음) */
    if (e['상태'] === '없음') return;
    out.push(e);
  });
  out.sort(function (a, b) { return order[a['예배종류']] - order[b['예배종류']]; });
  return out;
}
/* 그 날의 모든 항목 — 절기 · 예배 · 정기 · 2027 목회 스케줄 일정 · 특별 일정(db.events) */
function calDayItems(ds) {
  var out = [];
  calFeasts(ds).forEach(function (f) { out.push({ t: 'feast', k: 'feast', cls: 'feast', name: f, short: f, time: '' }); });
  calWorshipOn(ds).forEach(function (e) {
    var k = e['예배종류']; var meta = CAL_SVC[k];
    out.push({
      t: 'svc', k: k, cls: meta.c, name: meta.n, short: meta.s, time: meta.t,
      zoom: (k === '새벽' && calZoomOn(ds)),
      title: e['제목'] || '', ref: e['본문'] || '', series: e['강해'] || '', note: e['비고'] || '',
      status: e['상태'] || '', communion: !!e['성찬여부'], cm: e['성찬의미'] || '', who: e['담당'] || ''
    });
  });
  if (wdOf(ds) === 5 && ds >= '2027-01-01' && ds <= '2027-12-31') out.push({ t: 'reg', k: 'reg', cls: 'reg', name: '금요 노방 전도', short: '노방전도', time: '14:00–16:00', note: '매주 금요일 오후 2시~4시' });
  calEventsOn(ds).forEach(function (e) {
    out.push({
      t: 'ev', k: (e.hl === 'meet' ? 'meet' : 'ev'), cls: (e.hl === 'meet' ? 'meet' : 'ev'), name: e.title,
      short: e.title, time: e.time || '', loc: e.loc || '', note: e.note || '', cat: e.cat || '', nc: !!e.nc,
      id: e.id, sdate: e.date, edate: e.endDate || ''
    });
  });
  (Store.get().events || []).filter(function (e) { return e.date === ds; }).forEach(function (e) {
    out.push({ t: 'sp', k: 'sp', cls: 'sp', name: e.title, short: e.title, time: e.time || '', note: e.note || '', id: e.id });
  });
  return out;
}
function calChipOrder(it) {
  if (it.t === 'feast') return 0;
  if (it.t === 'ev') return it.k === 'meet' ? 1 : 3;
  if (it.t === 'svc') return it.k === '주일' ? 4 : it.k === '꿈이있는예배' ? 5 : it.k === '수요' ? 6 : it.k === '철야' ? 7 : 8;
  if (it.t === 'reg') return 9;
  return 10;
}
function calGridItems(ds) {
  var items = calDayItems(ds).slice();
  items.sort(function (a, b) { return calChipOrder(a) - calChipOrder(b); });
  return items;
}
function calSpanLabel(it) {
  if (!it.edate || it.edate === it.sdate) return '';
  return mdLabel(it.sdate) + '~' + mdLabel(it.edate);
}
/* 이 달의 예배 · 절기 · 일정 수 (머리 요약) */
function calMonthCounts(ym) {
  var c = { svc: 0, feast: 0, ev: 0 };
  var n = daysInMonth(ym);
  for (var d = 1; d <= n; d++) {
    var ds = ym + '-' + pad2(d);
    calFeasts(ds).forEach(function () { c.feast++; });
    calWorshipOn(ds).forEach(function () { c.svc++; });
    calEventsOn(ds).forEach(function (e) { if (e.date === ds) c.ev++; });
  }
  (Store.get().events || []).forEach(function (e) { if (String(e.date || '').slice(0, 7) === ym) c.ev++; });
  return c;
}
function calMonthEvents(ym) {
  return (calData().events || []).filter(function (e) { return String(e.date || '').slice(0, 7) === ym; })
    .sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      var ta = String(a.time || ''), tb = String(b.time || '');
      if (ta !== tb) return ta < tb ? -1 : 1;
      return 0;
    });
}
function calendarBody() {
  var ym = state.month; var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  var is27 = (y === 2027);
  var main = '';
  main += mobar(is27 ? '절기 · 예배 · 설교 본문 · 교회 일정' : '특별 일정 달력 · 일~토');
  if (isAdmin()) main += '<button type="button" class="btn teal block" data-act="add-event">+ 특별 일정 추가</button>';
  else if (!is27) main += '<p class="note">달력에는 <b>특별 일정</b>만 보입니다 — 특별 일정은 <b>관리자(목사님)만</b> 넣고 고칩니다. 지금은 보기만 됩니다.</p>';
  main += '<div class="cal-legend" aria-label="달력 색 안내">'
    + '<span class="cl feast"><i></i>절기·기념일</span>'
    + '<span class="cl sun"><i></i>주일·꿈이있는</span>'
    + '<span class="cl wed"><i></i>수요·철야</span>'
    + '<span class="cl dawn"><i></i>새벽</span>'
    + '<span class="cl ev"><i></i>일정</span>'
    + '<span class="cl meet"><i></i>사역자 회의</span>'
    + '</div>';
  main += '<div class="cal-head" aria-hidden="true">' + ['일', '월', '화', '수', '목', '금', '토'].map(function (w, i) { return '<span' + (i === 0 ? ' class="sun"' : '') + '>' + w + '</span>'; }).join('') + '</div>';
  main += '<div class="cal-grid" role="grid" aria-label="' + y + '년 ' + m + '월 교회 일정 달력">';
  var startDow = wdOf(ym + '-01');
  var n = daysInMonth(ym);
  for (var i = 0; i < startDow; i++) main += '<div class="cal-cell blank" aria-hidden="true"></div>';
  for (var d = 1; d <= n; d++) {
    var ds = ym + '-' + pad2(d); var wd = wdOf(ds);
    var items = calGridItems(ds);
    var hasMeet = items.some(function (x) { return x.k === 'meet'; });
    var hasFeast = items.some(function (x) { return x.k === 'feast'; });
    var inner = '<span class="cal-d">' + d + '</span>';
    if (items.length) {
      var show = items.slice(0, 5);
      inner += '<span class="cal-evs">' + show.map(function (it) {
        return '<span class="cal-ev ' + it.cls + '">' + esc(it.short + (it.zoom ? ' ZOOM' : '')) + '</span>';
      }).join('') + (items.length > 5 ? '<span class="cal-more">+' + (items.length - 5) + '</span>' : '') + '</span>';
    }
    main += '<button type="button" class="cal-cell' + (wd === 0 ? ' sun' : '') + (items.length ? ' has' : '')
      + (hasFeast ? ' feasty' : '') + (hasMeet ? ' meet' : '') + '" role="gridcell" data-act="cal-day" data-date="' + ds + '" aria-label="'
      + esc(mdLabel(ds) + ' ' + (items.length ? items.map(function (x) { return x.name; }).join(', ') : (is27 ? '일정 없음' : '특별 일정 없음'))) + '">' + inner + '</button>';
  }
  var tail = (7 - ((startDow + n) % 7)) % 7;
  for (var t = 0; t < tail; t++) main += '<div class="cal-cell blank" aria-hidden="true"></div>';
  main += '</div>';
  main += '<p class="note">날짜 칸을 누르면 그날의 절기·예배(시간·제목·본문)·일정을 봅니다. <b>특별 일정</b>은 관리자(목사님)가 그 자리에서 더하고 고치고 지웁니다.'
    + (is27 ? '' : ' 2027년 1월부터는 2027 설교 계획의 예배·본문과 2027 목회 스케줄이 달력에 자동으로 채워집니다.') + '</p>';

  /* 옆에 — 담임 목사 스케줄 (같은 달) */
  var mev = calMonthEvents(ym);
  var side = '<div class="card cal-side-card"><div class="cal-side-h"><div class="pray-cat">담임 목사 스케줄 <span>' + m + '월</span></div>'
    + '<button type="button" class="cal-side-go" data-go="schedule">월별 전체 보기 →</button></div>';
  if (!mev.length) side += '<p class="note">이 달 담임 목사 스케줄이 없습니다.</p>';
  mev.forEach(function (e) {
    side += '<div class="cal-side-row' + (e.hl === 'meet' ? ' meet' : '') + '"><span class="csr-date">' + mdLabel(e.date) + ' <i>' + WD_S[wdOf(e.date)] + '</i></span>'
      + '<span class="csr-time">' + esc(calTimeLabel(e.time || '')) + '</span>'
      + '<span class="csr-t">' + esc(e.title) + (e.nc ? ' <span class="chip line csr-nc">확인 필요</span>' : '') + '</span></div>';
  });
  side += '<p class="note">2027-목회스케줄.json (2027 목회 스케줄)에서 그 달 몫을 옮겼습니다.</p></div>';

  var html = '<div class="cal-layout"><div class="cal-main">' + main + '</div><aside class="cal-side">' + side + '</aside></div>';

  /* 이 달의 예배와 설교 본문 — 날짜별로 시간·제목·본문 */
  if (is27) {
    var cnt = calMonthCounts(ym);
    html += '<div class="card cal-agenda-card"><div class="pray-cat">' + m + '월의 예배와 설교 본문 <span class="ca-sum">예배 ' + cnt.svc + ' · 절기 ' + cnt.feast + ' · 일정 ' + cnt.ev + '</span></div>';
    for (var a = 1; a <= n; a++) html += calAgendaDay(ym + '-' + pad2(a));
    if (!cnt.svc) html += '<p class="note">이 달 설교 계획이 아직 없습니다.</p>';
    html += '</div>';
  }

  html += '<div class="card"><div class="pray-cat">정기 일정</div>'
    + kvRow('매주 화 · 목 00:00', '웹툰 『빛을 삼킨 소년』')
    + kvRow('2027-01-04부터 매일 05:00', 'BTL 바이블 타임라인')
    + kvRow('매주 월요일 07:30', '청소년 나라')
    + kvRow('매주 토요일', '웨스트민스터 107문 영상 업로드')
    + '</div>';
  html += '<button type="button" class="btn line block" data-go="search">지난 일정 · 기록 찾기 →</button>';
  return html;
}
/* 「이 달의 예배와 설교 본문」 한 날 */
function calAgendaDay(ds) {
  var svcs = calWorshipOn(ds);
  if (!svcs.length) return '';
  var feasts = calFeasts(ds);
  var wd = wdOf(ds);
  var html = '<div class="ca-day">';
  html += '<div class="ca-date' + (wd === 0 ? ' sun' : '') + '"><b>' + (+ds.slice(5, 7)) + '.' + (+ds.slice(8, 10)) + '</b><span>' + WD_S[wd] + '</span></div>';
  html += '<div class="ca-items">';
  if (feasts.length) html += '<div class="ca-feasts">' + feasts.map(function (f) { return '<span class="chip gold">' + esc(f) + '</span>'; }).join('') + '</div>';
  svcs.forEach(function (e) {
    var k = e['예배종류']; var meta = CAL_SVC[k];
    var zoom = (k === '새벽' && calZoomOn(ds));
    html += '<div class="ca-item svc-' + meta.c + '">'
      + '<span class="ca-time">' + esc(calTimeLabel(meta.t)) + '</span>'
      + '<div class="ca-main">'
      + '<div class="ca-top"><span class="ca-svc ' + meta.c + '">' + esc(meta.n) + '</span>'
      + (zoom ? '<span class="ca-zoom">ZOOM</span>' : '')
      + (e['제목'] ? '<b class="ca-title">「' + esc(e['제목']) + '」</b>' : '')
      + (e['성찬여부'] ? '<span class="chip gold">성찬' + (e['성찬의미'] ? ' · ' + esc(e['성찬의미']) : '') + '</span>' : '')
      + '</div>'
      + (e['본문'] ? '<div class="ca-ref">' + esc(e['본문']) + '</div>' : '')
      + ((e['강해'] || e['담당'] || e['상태'] === '휴무' || e['상태'] === '미정') ? '<div class="ca-meta">'
        + [e['강해'], e['담당'], (e['상태'] === '휴무' ? '휴무' : (e['상태'] === '미정' ? '미정' : ''))].filter(Boolean).map(esc).join(' · ') + '</div>' : '')
      + '</div></div>';
  });
  html += '</div></div>';
  return html;
}
/* 날짜 칸을 누르면 그날의 절기·예배·설교 본문·일정 시트 — 관리자는 특별 일정 추가·고치기·삭제 */
function openCalDaySheet(ds) {
  var items = calDayItems(ds);
  var can = isAdmin();
  var html = '';
  if (!items.length) html += '<p class="note">이 날은 절기·예배·일정이 없습니다.</p>';
  items.forEach(function (it) {
    if (it.t === 'feast') {
      html += '<div class="cal-sheet-feast"><span class="chip gold">' + esc(it.name) + '</span></div>'; return;
    }
    if (it.t === 'svc') {
      html += '<div class="cal-sheet-ev svc"><div class="cse-top"><b>' + esc(it.name) + '</b><span>' + esc(calTimeLabel(it.time)) + '</span></div>'
        + (it.title ? '<div class="cse-title">「' + esc(it.title) + '」</div>' : '')
        + (it.ref ? '<div class="cse-ref">' + esc(it.ref) + '</div>' : '')
        + ((it.series || it.who || it.status === '휴무' || it.status === '미정') ? '<div class="cse-note">' + [it.series, it.who, (it.status === '휴무' ? '휴무' : (it.status === '미정' ? '미정' : ''))].filter(Boolean).map(esc).join(' · ') + '</div>' : '')
        + (it.communion ? '<div class="cse-note">성찬 예배' + (it.cm ? ' · ' + esc(it.cm) : '') + '</div>' : '')
        + (it.note ? '<div class="cse-note">' + esc(it.note) + '</div>' : '')
        + (it.zoom ? '<div class="cse-note">매월 첫째 주 ZOOM 새벽예배 (오전 5:30)</div>' : '')
        + '</div>';
      return;
    }
    if (it.t === 'sp') {
      html += '<div class="cal-sheet-ev special"><div class="cse-top"><b>' + esc(it.name) + '</b>' + (it.time ? '<span>' + esc(time12(it.time)) + '</span>' : '') + '</div>'
        + (it.note ? '<div class="cse-note">' + esc(it.note) + '</div>' : '')
        + (can ? '<div class="di-act"><button type="button" data-act="edit-event" data-id="' + it.id + '">고치기</button><button type="button" data-act="del-event" data-id="' + it.id + '">삭제</button></div>' : '')
        + '</div>';
      return;
    }
    /* 2027 목회 스케줄 일정 · 정기 */
    html += '<div class="cal-sheet-ev ' + it.cls + '"><div class="cse-top"><b>' + esc(it.name) + '</b>' + (it.time ? '<span>' + esc(calTimeLabel(it.time)) + '</span>' : '') + '</div>'
      + ((it.cat || calSpanLabel(it)) ? '<div class="cse-note">' + [it.cat, calSpanLabel(it)].filter(Boolean).map(esc).join(' · ') + '</div>' : '')
      + (it.loc ? '<div class="cse-note">' + esc(it.loc) + '</div>' : '')
      + (it.note ? '<div class="cse-note">' + esc(it.note) + '</div>' : '')
      + '</div>';
  });
  if (can) html += '<button type="button" class="btn teal block" style="margin-top:10px" data-act="add-event" data-date="' + ds + '">+ 이 날 특별 일정 추가</button>';
  openSheet((+ds.slice(5, 7)) + '월 ' + (+ds.slice(8, 10)) + '일 (' + WD_KO[wdOf(ds)] + ')', html);
}

/* =====================================================================
   방문 카드 (옛 새신자 · 전도 기록 — 2026-12-27 08:24 지시로 메뉴 이름 변경)
   ===================================================================== */
/* 방문 경로 선택 칩 — 가안 (2026-12-27 08:29 지시 · 목사님이 이어 조정하실 수 있게 한 곳에 모음) */
var VISIT_ROUTES = ['지인 초청', '전도', '인터넷/온라인', '지나가다', '기타'];
function visitorCounterCard(can, kindAttr, cls, lbl, n, unit, sub) {
  var inner = '<span class="cc-lbl">' + esc(lbl) + '</span><div class="cc-val"><b>' + n + '</b><span>' + esc(unit) + '</span></div>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
  return can
    ? '<button type="button" class="counter-card ' + cls + '" data-act="add-newcomer" data-kind="' + esc(kindAttr) + '">' + inner + '</button>'
    : '<div class="counter-card ' + cls + ' ro">' + inner + '</div>';
}
/* 방문 카드(mode 'visit') · 새신자 등록(mode 'new') — 맨 위 큰 카운터를 누르면 기록 시트가 열립니다 */
function visitorBody(mode) {
  var db = Store.get();
  var can = canNewcomer();
  var isNew = mode === 'new';
  var items = (db.newcomers || []).filter(function (n) { return (n.kind === '새신자') === isNew; })
    .sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
  var ym = thisMonth();
  var monthN = items.filter(function (n) { return String(n.date || '').slice(0, 7) === ym; }).length;
  var lbl = isNew ? '새신자' : '방문 카드';
  var unit = isNew ? '명' : '건';
  var kindAttr = isNew ? '새신자' : '방문';
  var subClick = can ? '눌러서 기록하기' : '';
  var html = '';
  html += '<div class="counter-row">'
    + visitorCounterCard(can, kindAttr, 'gold big', '이번 달 ' + lbl, monthN, unit, subClick)
    + visitorCounterCard(can, kindAttr, 'plain', '전체 ' + lbl, items.length, unit, isNew ? '지금까지 등록된 새신자' : '지금까지 쌓인 방문 카드')
    + '</div>';
  if (!items.length) {
    html += '<div class="empty"><b>아직 기록이 없습니다</b>' + (can ? (isNew ? '「이번 달 새신자」 카운터를 눌러 새신자를 등록해 주세요.' : '「이번 달 방문 카드」 카운터를 눌러 누가 어떻게 오셨는지 적어 주세요.') : '') + '</div>';
  } else {
    items.forEach(function (n) {
      var routeChip = n.route ? '<span class="chip line">' + esc(n.route) + '</span>' : '';
      var kindChip = isNew ? '<span class="chip gold">새신자</span>' : (routeChip ? '' : '<span class="chip teal">' + esc(n.kind || '방문') + '</span>');
      var metaBits = [];
      if (n.service) metaBits.push('예배 · ' + n.service);
      if (n.time) metaBits.push('시간 · ' + time12(n.time));
      if (n.phone) metaBits.push('전화 · ' + n.phone);
      html += '<div class="visit-rec"><div class="vr-top">' + kindChip + routeChip + '<span class="vr-name">' + esc(n.name || '(이름 없음)') + '</span><span class="vr-date">' + esc(mdLabel(n.date)) + ' (' + WD_S[wdOf(n.date)] + ')</span></div>'
        + (metaBits.length ? '<div class="vr-content vr-meta">' + esc(metaBits.join('  ·  ')) + '</div>' : '')
        + ((n.by || n.at) ? '<div class="vr-by">등록한 사람 · <b>' + esc(n.by || '') + '</b>' + (n.at ? ' · ' + esc(fmtWhen(n.at)) : '') + '</div>' : '')
        + (n.routeNote ? '<div class="vr-content">방문 경로 메모 · ' + esc(n.routeNote) + '</div>' : '')
        + (n.leader ? '<div class="vr-content">인도자 · ' + esc(n.leader) + '</div>' : '')
        + (n.note ? '<div class="vr-content">' + esc(n.note) + '</div>' : '')
        + (can ? '<div class="vr-act"><button type="button" data-act="edit-newcomer" data-id="' + n.id + '">고치기</button><button type="button" data-act="del-newcomer" data-id="' + n.id + '">삭제</button></div>' : '')
        + '</div>';
    });
  }
  return html;
}
function newcomerBody() { return visitorBody('visit'); }

/* =====================================================================
   전체 메뉴
   ===================================================================== */
function vMore() {
  var s = session();
  var menu = [
    { go: 'jubo', ic: 'clip', t: '웹주보', s: '글로벌비전교회 웹주보 앱 — 테마별로 한 장씩' },
    { go: 'minutes', ic: 'people', t: '사역 미팅', s: '교육자 회의록 · 교회 기도제목' },
    { go: 'study', ic: 'book', t: '주간 바이블 스터디', s: '그 주 본문 · 빅 픽처 한 장 · 나눔 질문 · 나눔 기록' },
    { go: 'worship', ic: 'book', t: '예배', s: '예배 담당자 · 예배 준비 · 예배 설교자' },
    { go: 'report', ic: 'clip', t: 'MINISTRY REPORT', s: '사역자 주간 보고 · 성도 심방 · 방문 카드' },
    { go: 'calendar', ic: 'cal2', t: '교회 일정', s: '교회 일정 · 담임 목사 목회 스케줄' },
    { go: 'check', ic: 'check', t: '예배 준비 체크리스트', s: '예배 탭 안 · 날짜별 · 확인한 사람·시간' },
    { go: 'assign', ic: 'table', t: '예배 설교자', s: '예배 탭 안 · 월별 다이어리 · 주일 예배 순서 · 새벽 예배' },
    { go: 'visit', ic: 'heart', t: '성도 심방', s: 'MINISTRY REPORT 안 · 교역자 다섯 명 · 주간 배정' },
    { go: 'newcomer', ic: 'userplus', t: '방문 카드', s: 'MINISTRY REPORT 안 · 새로 오신 분의 방문 카드' },
    { go: 'newreg', ic: 'userplus', t: '새신자 등록', s: 'MINISTRY REPORT 안 · 새신자 등록' },
    { go: 'prayer', ic: 'pray', t: '교회 기도제목', s: '사역 미팅 안 · 이번 주 주보 · 직접 적은 것' },
    { go: 'dept', ic: 'people', t: '교육부 관리', s: '유·초등부 · 중·고등부 · 청년부 · 성인부 · 새신자부 · 전도부' },
    { go: 'uupg', ic: 'globe', t: 'UUPG 중보', s: '그 주의 미전도종족' }
  ];
  menu.push({ go: 'search', ic: 'clip', t: '지난 기록 찾기', s: '날짜 · 검색어로 과거 기록 검색' });
  if (isAdmin()) menu.push({ go: 'diary', ic: 'calendar', t: '사역 다이어리', s: '관리자 전용 · 월별 사역 · 분류별 집계' });
  if (isAdmin()) menu.push({ go: 'staff', ic: 'people', t: '사역자 소개', s: '관리자 전용 · 네 교역자' });
  if (isAdmin()) menu.push({ go: 'plan', ic: 'doc', t: '2027 설교 계획', s: '관리자 전용 · 주일 주제 · 수요·금요 강해' });
  if (isAdmin()) menu.push({ go: 'admin', ic: 'gear', t: '관리자', s: '교역자 코드·전용 링크 · 성도 배정 · 내보내기' });
  var html = '<section class="page">' + pageHead('ALL MENU · 전체', '전체 메뉴', '교육자 사역 앱의 모든 화면입니다.');
  html += '<div class="page-body">';
  html += '<div class="menu-list">' + menu.map(function (m) {
    return '<button type="button" class="menu-item" data-go="' + m.go + '"><span class="mi-ic">' + ic(m.ic) + '</span><span class="mi-txt"><b>' + esc(m.t) + '</b><small>' + esc(m.s) + '</small></span><span class="mi-arrow">›</span></button>';
  }).join('') + '</div>';
  html += '<div class="card"><div class="kv"><dt>지금 로그인</dt><dd>' + esc(s.kind === 'admin' ? '관리자 (담임 목사님)' : s.name + ' (' + s.role + ')') + '</dd></div>'
    + '<div class="kv"><dt>저장</dt><dd>이 기기 · localStorage</dd></div>'
    + '<button type="button" class="btn line block" data-act="logout" style="margin-top:10px">잠그기 (계정 바꾸기)</button></div>';
  html += '<p class="note">글로벌비전교회 교육자 사역 앱 · 1차본. 웹주보와 UUPG는 gvch-home-bg의 jubo-data.js · uupg-data.js를 열 때마다 직접 읽어 옵니다.</p>';
  html += '</div></section>';
  return html;
}

/* =====================================================================
   관리자
   ===================================================================== */
function linkFor(ed) {
  var base = location.origin + location.pathname;
  return base + '?u=' + encodeURIComponent(ed.id) + '&c=' + encodeURIComponent(ed.code);
}
function relLinkFor(ed) { return '?u=' + ed.id + '&c=' + ed.code; }

/* =====================================================================
   주간 보고 · 할 일/알림 (2026-12-27 목사님 지시)
   ===================================================================== */
function memberVisitRecord(w, memberId) {
  var vs = Store.get().visits;
  for (var i = 0; i < vs.length; i++) if (vs[i].week === w && vs[i].memberId === memberId) return vs[i];
  return null;
}
function reportRow(w, edId) {
  var db = Store.get(); var asg = db.assignments[w] || {};
  var mine = db.members.filter(function (m) { return asg[m.id] === edId; });
  var done = mine.filter(function (m) { return !!memberVisitRecord(w, m.id); }).length;
  var sub = (db.submissions[w] || {})[edId] || null;
  return { ed: eduById(edId), assigned: mine.length, done: done, pending: mine.length - done, members: mine, sub: sub };
}
function rosterEmptyCount(w) {
  /* 예배 담당자 표 — 그 주 주일의 일곱 칸(기도 · UUPG · 헌금 위원 · 강단물 · 주방 담당 · 설거지 · 청소) (2026-12-27 14:15 · 2027-01-02 청소 추가) */
  var empty = 0;
  var rk = 'W:' + w + ':sunday';
  WO_ROWS.forEach(function (row) { if (!rosterVal(rk, row.f)) empty++; });
  return empty;
}
function weekAlerts(w) {
  var db = Store.get(); var out = [];
  var asg = db.assignments[w] || {};
  var asgIds = Object.keys(asg);
  if (!db.members.length) {
    out.push({ ic: 'userplus', t: '성도 명단이 비어 있습니다', s: '관리자 › 성도 명단에서 이름 · 연락처를 등록하세요', go: 'admin' });
  } else if (!asgIds.length) {
    out.push({ ic: 'table', t: '이번 주 심방 배정이 아직 없습니다', s: '관리자 › 주간 심방 배정', go: 'admin' });
  } else {
    var pend = 0; var pendBy = {};
    db.members.forEach(function (m) {
      var who = asg[m.id];
      if (who && !memberVisitRecord(w, m.id)) { pend++; pendBy[who] = (pendBy[who] || 0) + 1; }
    });
    if (pend) out.push({ ic: 'heart', t: '이번 주 심방 미보고 ' + pend + '명', s: Object.keys(pendBy).map(function (id) { var e = eduById(id); return (e ? e.name : id) + ' ' + pendBy[id] + '명'; }).join(' · '), go: 'report' });
    var left = db.members.length - asgIds.length;
    if (left > 0) out.push({ ic: 'userplus', t: '배정 안 된 성도 ' + left + '명', s: '관리자 › 주간 심방 배정', go: 'admin' });
  }
  var noSub = db.educators.filter(function (e) {
    return asgIds.some(function (mid) { return asg[mid] === e.id; }) && !((db.submissions[w] || {})[e.id]);
  });
  if (noSub.length) out.push({ ic: 'doc', t: '사역자 주간 보고 미제출 ' + noSub.length + '명', s: noSub.map(function (e) { return e.name; }).join(' · '), go: 'report' });
  var emp = rosterEmptyCount(w);
  if (emp) out.push({ ic: 'book', t: '예배 담당 빈칸 ' + emp + '곳', s: '주일 기도 · UUPG · 헌금 위원 · 강단물 · 주방 담당 · 설거지 · 청소', go: 'worship' });
  var ck = db.checklist[todayISO()] || {};
  var done = CHECK_MAIN.filter(function (i) { return chkDone(ck[i.id]); }).length;
  if (done < CHECK_MAIN.length) out.push({ ic: 'check', t: '오늘 예배 준비 체크 ' + done + ' / ' + CHECK_MAIN.length, s: '아직 ' + (CHECK_MAIN.length - done) + '개 확인 전', go: 'check' });
  return out;
}
function alertListHTML(alerts) {
  return '<div class="alert-list">' + alerts.map(function (a) {
    return '<button type="button" class="alert-row" data-go="' + a.go + '"><span class="al-ic">' + ic(a.ic) + '</span><span class="al-tx"><b>' + esc(a.t) + '</b><small>' + esc(a.s || '') + '</small></span><span class="mi-arrow">›</span></button>';
  }).join('') + '</div>';
}
function reportMiniHTML(w) {
  var db = Store.get();
  return '<div class="rep-mini">' + db.educators.map(function (e) {
    var r = reportRow(w, e.id);
    var chip = r.sub ? '<span class="chip teal">제출 ' + esc(fmtWhen(r.sub.at)) + '</span>' : (r.assigned ? '<span class="chip orange">미제출</span>' : '<span class="chip line">배정 없음</span>');
    return '<div class="rep-row"><span class="rep-name">' + esc(e.name) + '</span><span class="rep-n">' + r.done + '/' + r.assigned + '</span>' + chip + '</div>';
  }).join('') + '</div>';
}

/* 2026-12-27 08:12~08:15 목사님 지시 — 사역자 주간 보고는 모두에게 다섯 이름 카드를 보여 주고,
   자기 이름 카드를 누르면 그 안이 열려 심방을 기록하고 보고를 제출합니다(다시 누르면 접힘).
   다른 사람 카드 · 관리자는 보기만 — 연 카드 안에 입력 버튼이 없습니다. */
function reportCardHTML(e, w, open) {
  var r = reportRow(w, e.id);
  var mine = !isAdmin() && myId() === e.id;
  var chip = r.sub ? '<span class="chip teal">제출함 · ' + esc(fmtWhen(r.sub.at)) + '</span>'
    : (r.assigned ? '<span class="chip orange">미제출</span>' : '<span class="chip line">배정 없음</span>');
  var html = '<div class="min-card rep-card' + (open ? ' open' : '') + '" data-rep-card="' + e.id + '">'
    + '<button type="button" class="rep-head" data-act="rep-toggle" data-id="' + e.id + '" aria-expanded="' + (open ? 'true' : 'false') + '">'
    + '<span class="min-date" style="font-size:17px">' + esc(e.name) + '</span><span class="chip navy">' + esc(e.role) + '</span>' + chip
    + (mine ? '<span class="chip teal">내 카드</span>' : '') + '<span class="rep-caret" aria-hidden="true">' + (open ? '▾' : '▸') + '</span></button>'
    + '<div class="rep-stats"><span>배정 <b>' + r.assigned + '</b></span><span>보고 <b>' + r.done + '</b></span><span>미보고 <b>' + r.pending + '</b></span></div>';
  if (open) {
    html += '<div class="rep-body">';
    if (!r.members.length) {
      html += '<p class="note" style="padding:6px 0 2px">이번 주 배정된 성도가 없습니다.</p>';
    } else {
      r.members.forEach(function (m) {
        var rec = memberVisitRecord(w, m.id);
        if (rec) {
          html += '<div class="assign-item done"><div class="ai-name">' + esc(m.name) + '<div class="ai-meta">' + esc(VTYPE[rec.type] || '') + ' · ' + esc(mdLabel(rec.date)) + ' · 기록한 사역자 ' + esc(visitWhoName(rec)) + ' · 보고 완료</div></div>'
            + (mine ? '<button type="button" class="ai-go" data-act="edit-visit" data-id="' + rec.id + '">보기</button>' : '<span class="chip teal">완료</span>') + '</div>';
        } else {
          html += '<div class="assign-item"><div class="ai-name">' + esc(m.name) + '<div class="ai-meta">미보고 · 아직 심방 기록이 없습니다</div></div>'
            + (mine ? '<button type="button" class="ai-go" data-act="new-visit" data-member="' + m.id + '">심방 기록</button>' : '<span class="chip orange">미완</span>') + '</div>';
        }
      });
    }
    if (mine) {
      html += '<button type="button" class="btn teal block" data-act="submit-report">' + (r.sub ? '보고 다시 제출하기' : '보고 마치기 (제출)') + '</button>';
      html += '<p class="note">제출하면 다섯 이름 카드의 ' + esc(e.name) + ' 카드에 「제출함」과 제출한 시간이 보입니다.</p>';
    } else {
      html += '<p class="note">' + (isAdmin() ? '관리자(박재용 목사)는 내용을 열어 볼 수 있습니다 — 입력은 그 교역자 본인 카드에서 합니다.' : '다른 교역자의 카드는 보기만 됩니다 — 기록은 본인 이름 카드에서 합니다.') + '</p>';
    }
    html += '</div>';
  }
  html += '</div>';
  return html;
}
function reportBody() {
  var db = Store.get(); var w = state.week;
  var html = '';
  html += wkbar('사역자 주간 보고 · 주일 ~ 토요일');
  var tot = { a: 0, d: 0, p: 0, sub: 0 };
  db.educators.forEach(function (e) { var r = reportRow(w, e.id); tot.a += r.assigned; tot.d += r.done; tot.p += r.pending; if (r.sub) tot.sub++; });
  html += '<div class="visit-sum"><div class="vstat"><b>' + tot.a + '</b><span>배정</span></div><div class="vstat"><b>' + tot.d + '</b><span>보고</span></div><div class="vstat"><b>' + tot.p + '</b><span>미보고</span></div><div class="vstat"><b>' + tot.sub + '/5</b><span>제출</span></div></div>';
  html += '<p class="note">이름 카드를 누르면 그 안이 열립니다. 내 이름 카드에서 심방을 기록하고 「보고 마치기 (제출)」을 누릅니다. 다른 교역자 카드는 보기만 됩니다.</p>';
  html += '<div class="rep-list">';
  db.educators.forEach(function (e) {
    html += reportCardHTML(e, w, state.reportOpen === e.id);
  });
  html += '</div>';
  /* 이번 주 방문 카드 · 새신자 요약 (2026-12-27 14:25 지시 — time · service · phone 함께) */
  var wkEnd = addDays(w, 6);
  var wkNews = (db.newcomers || []).filter(function (n) { return (n.date || '') >= w && (n.date || '') <= wkEnd; })
    .sort(function (a, b) { var ka = (a.date || '') + ' ' + (a.time || ''), kb = (b.date || '') + ' ' + (b.time || ''); return ka < kb ? 1 : (ka > kb ? -1 : 0); });
  html += '<div class="card rep-visits" data-rep-newcomers="' + wkNews.length + '"><div class="svc-h"><b>이번 주 방문 · 새신자</b><span class="chip teal">' + wkNews.length + '건</span></div>';
  if (!wkNews.length) html += '<p class="note">이번 주에 기록된 방문 카드 · 새신자가 없습니다.</p>';
  else wkNews.forEach(function (n) {
    var bits = [];
    if (n.service) bits.push('예배 · ' + n.service);
    if (n.time) bits.push('시간 · ' + time12(n.time));
    if (n.phone) bits.push('전화 · ' + n.phone);
    html += '<div class="rv-row"><span class="chip ' + (n.kind === '새신자' ? 'gold' : 'line') + '">' + esc(n.kind || '방문') + '</span><b>' + esc(n.name || '(이름 없음)') + '</b><span class="rv-date">' + esc(mdLabel(n.date)) + ' (' + WD_S[wdOf(n.date)] + ')</span>' + (bits.length ? '<small>' + esc(bits.join(' · ')) + '</small>' : '') + '</div>';
  });
  html += '</div>';
  if (isAdmin()) html += '<button type="button" class="btn line block" data-go="admin">관리자 › 주간 심방 배정에서 바꾸기</button>';
  return html;
}

/* =====================================================================
   교육부 관리 — 부서 여섯 (주일학교(유·초등부) · 중·고등부 · 청년부 · 성인부 · 새신자부 · 전도부)
   ===================================================================== */
function deptById(id) {
  var ds = Store.get().depts || [];
  for (var i = 0; i < ds.length; i++) if (ds[i].id === id) return ds[i];
  return null;
}
function canEditDept(d) { return !!d && (isAdmin() || (myId() && d.teacher === myId())); }

function vDept() {
  var db = Store.get();
  var depts = db.depts || [];
  var d = deptById(state.deptId) || depts[0];
  if (!d) return '<section class="page">' + pageHead('EDUCATION · 교육부 관리', '교육부 관리', '') + '<div class="page-body"><div class="empty">부서가 없습니다.</div></div></section>';
  var can = canEditDept(d);
  var w = state.week;
  var att = (d.attendance || {})[w] || { marks: {}, notes: {} };
  var marks = att.marks || {}, notes = att.notes || {};

  var html = '<section class="page">' + pageHead('EDUCATION · 교육부 관리', '교육부 관리',
    '부서별 담당 교역자 · 교사 · 학생 명단과 주일 출석을 관리합니다. 관리자는 모든 부서, 교역자는 자기 부서만 수정합니다.');
  html += '<div class="page-body">';
  html += '<div class="who-tabs wrap">' + depts.map(function (x) {
    return '<button type="button" class="who-tab' + (x.id === d.id ? ' on' : '') + '" data-act="dept-tab" data-id="' + x.id + '">' + esc(x.name) + '<small>' + (x.students || []).length + '명</small></button>';
  }).join('') + '</div>';
  if (isAdmin()) html += '<button type="button" class="btn line sm" data-act="add-dept">+ 부서 추가</button>';
  if (!can) html += '<p class="note">' + esc(d.name) + '은(는) <b>' + esc(d.teacher ? (eduById(d.teacher) || {}).name || '' : '담당 교역자 미지정') + '</b>이(가) 맡고 있습니다 — 보고 · 출석은 보기만 됩니다.</p>';

  /* 담당 교역자 */
  html += '<div class="card"><div class="svc-h"><b>' + esc(d.name) + '</b>' + (can ? '' : '<span class="chip line">보기만</span>') + '</div>';
  if (isAdmin()) {
    html += '<div class="roster-item"><span class="rl">담당 교역자</span><span class="rv"><select class="dept-teacher-sel" data-dept="' + d.id + '" aria-label="담당 교역자">'
      + '<option value="">— 지정 없음</option>'
      + db.educators.map(function (e) { return '<option value="' + e.id + '"' + (d.teacher === e.id ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('')
      + '</select></span></div>';
  } else {
    html += '<div class="roster-item"><span class="rl">담당 교역자</span><span class="rv"><div class="rtext' + (d.teacher ? '' : ' none') + '">' + esc(d.teacher ? ((eduById(d.teacher) || {}).name || '') : '—') + '</div></span></div>';
  }
  /* 교사 */
  html += '<div class="min-sec" style="margin-top:10px"><h4>교사</h4>';
  if ((d.teachers || []).length) {
    html += (d.teachers || []).map(function (t, i) {
      return '<div class="mem-row"><b>' + esc(t.name) + ' <span style="font-size:12.5px;color:var(--ink-3);font-weight:700">' + esc(t.role || '') + '</span></b>'
        + (can ? '<button type="button" class="btn line sm" data-act="dept-teacher-del" data-idx="' + i + '">삭제</button>' : '') + '</div>';
    }).join('');
  } else html += '<p class="note">아직 등록한 교사가 없습니다.</p>';
  if (can) html += '<div class="addline"><input type="text" id="deptTName" placeholder="교사 이름"><input type="text" id="deptTRole" placeholder="직분" style="flex:0 0 130px"><button type="button" class="btn sm" data-act="dept-teacher-add">추가</button></div>';
  html += '</div>';
  html += '</div>';

  /* 학생 명단 */
  html += '<div class="card"><div class="svc-h"><b>학생 명단</b><span class="svc-time">' + (d.students || []).length + '명</span></div>';
  if ((d.students || []).length) {
    html += (d.students || []).map(function (s) {
      return '<div class="mem-row"><b>' + esc(s.name) + '</b>' + (can ? '<button type="button" class="btn line sm" data-act="dept-student-del" data-id="' + s.id + '">삭제</button>' : '') + '</div>';
    }).join('');
  } else html += '<p class="note">아직 등록한 학생이 없습니다 — 명단은 비어 있습니다. 관리자(또는 담당 교역자)가 이름을 넣어 주세요.</p>';
  if (can) html += '<div class="addline"><input type="text" id="deptSName" placeholder="학생 이름"><button type="button" class="btn sm" data-act="dept-student-add">추가</button></div>';
  html += '</div>';

  /* 새신자부 · 전도부 연결 */
  if (d.linked === 'newcomers') {
    var news = (db.newcomers || []).filter(function (n) { return n.kind === '새신자'; });
    html += '<div class="card"><div class="svc-h"><b>새신자 명단</b><span class="chip teal">방문 카드와 연결</span></div>'
      + (news.length ? news.map(function (n) {
          return '<div class="mem-row"><b>' + esc(n.name) + '</b><span class="rm-meta" style="font-size:12.5px;color:var(--ink-3);font-weight:700">등록일 ' + esc(mdLabel(n.date)) + (n.leader ? ' · 전도자 ' + esc(n.leader) : '') + '</span></div>';
        }).join('') : '<p class="note">아직 등록된 새신자가 없습니다. 「방문 카드」에서 새신자를 등록하면 여기에 나옵니다.</p>')
      + '<button type="button" class="btn line sm" style="margin-top:8px" data-go="newcomer">방문 카드 보기 →</button></div>';
  }
  if (d.linked === 'evangelism') {
    var evs = (db.newcomers || []).filter(function (n) { return n.kind === '전도' || n.kind === '방문'; });
    html += '<div class="card"><div class="svc-h"><b>전도 기록</b><span class="chip teal">금요 노방 전도 · 전도 기록과 연결</span></div>'
      + '<div class="kv"><dt>금요 노방 전도</dt><dd>매주 금요일 오후 2:00–4:00</dd></div>'
      + (evs.length ? evs.map(function (n) {
          return '<div class="mem-row"><b>' + esc(n.name || '전도 대상자') + '</b><span class="rm-meta" style="font-size:12.5px;color:var(--ink-3);font-weight:700">' + esc(mdLabel(n.date)) + (n.leader ? ' · ' + esc(n.leader) : '') + '</span></div>';
        }).join('') : '<p class="note">아직 전도 기록이 없습니다. 「방문 카드」에서 전도 기록을 남기면 여기에 나옵니다.</p>')
      + '<button type="button" class="btn line sm" style="margin-top:8px" data-go="newcomer">전도 기록 보기 →</button></div>';
  }

  /* 주일 출석 체크 */
  html += '<div class="card"><div class="svc-date">' + mdnLabel(w) + ' ' + WD_KO[wdOf(w)] + ' · 주일 출석</div><div class="svc-h"><b>주일 출석 체크</b><span class="svc-time">' + mdnLabel(w) + '</span></div>';
  if (!(d.students || []).length) {
    html += '<p class="note">학생 명단을 먼저 등록하면 여기서 출석을 체크할 수 있습니다.</p>';
  } else {
    var pc = 0, ac = 0;
    (d.students || []).forEach(function (s) {
      var mk = marks[s.id] || '';
      if (mk === 'present') pc++; if (mk === 'absent') ac++;
      html += '<div class="att-row"><span class="att-name">' + esc(s.name) + '</span>';
      if (can) {
        html += '<span class="att-btns"><button type="button" class="att-btn' + (mk === 'present' ? ' on present' : '') + '" data-act="att" data-student="' + s.id + '" data-v="present">출석</button>'
          + '<button type="button" class="att-btn' + (mk === 'absent' ? ' on absent' : '') + '" data-act="att" data-student="' + s.id + '" data-v="absent">결석</button></span>';
      } else {
        html += '<span class="att-btns"><span class="chip ' + (mk === 'present' ? 'teal' : (mk === 'absent' ? 'orange' : 'line')) + '">' + (mk === 'present' ? '출석' : (mk === 'absent' ? '결석' : '미체크')) + '</span></span>';
      }
      html += '</div>';
      if (mk === 'absent') {
        if (can) html += '<div class="att-note"><input type="text" data-attnote="' + s.id + '" value="' + esc(notes[s.id] || '') + '" placeholder="결석 사유"></div>';
        else if (notes[s.id]) html += '<div class="att-note show">사유: ' + esc(notes[s.id]) + '</div>';
      }
    });
    html += '<div class="att-sum"><span>출석 <b>' + pc + '</b></span><span>결석 <b>' + ac + '</b></span><span>미체크 <b>' + ((d.students || []).length - pc - ac) + '</b></span></div>';
  }
  html += '</div>';
  html += '<p class="note">부서 여섯: 주일학교(유·초등부) · 중·고등부 · 청년부 · 성인부 · 새신자부 · 전도부 (초안 — 목사님이 고쳐 주세요). 새신자부는 「방문 카드」의 새신자, 전도부는 전도 기록과 연결됩니다.</p>';
  html += '</div></section>';
  return html;
}

/* =====================================================================
   관리자 (탭: 할 일·보고 / 성도 명단 / 주간 심방 배정 / 교역자 코드 / 자료)
   ===================================================================== */
var ADM_TABS = [['todo', '할 일 · 보고'], ['members', '성도 명단'], ['assign', '주간 심방 배정'], ['accounts', '교역자 코드'], ['data', '자료']];

function admTodo(w) {
  var db = Store.get();
  var alerts = weekAlerts(w);
  var html = '<div class="adm-sec"><h3>이번 주 할 일 · 알림</h3>' + (alerts.length ? alertListHTML(alerts) : '<p class="note">지금 할 일이 없습니다.</p>') + '</div>';
  html += '<div class="adm-sec" style="margin-top:12px"><h3>사역자 주간 보고 현황</h3><p class="adm-lead">' + weekRangeLabel(w) + ' · 다섯 교역자의 배정 · 보고 · 제출.</p>' + reportMiniHTML(w)
    + '<button type="button" class="btn teal block" style="margin-top:10px" data-go="report">MINISTRY REPORT 자세히 보기 →</button></div>';
  html += '<div class="dash-links"><button type="button" class="btn line sm" data-act="adm-tab" data-id="members">성도 명단 · 연락처</button><button type="button" class="btn line sm" data-act="adm-tab" data-id="assign">주간 심방 배정</button><button type="button" class="btn line sm" data-act="adm-tab" data-id="accounts">교역자 코드 · 링크</button></div>';
  html += '<p class="note">예배 담당자 · 체크리스트 · 사역 다이어리 · 회의록 · 교회 일정 · 기도제목 · 방문 카드 · 교육부 관리는 각 화면에서 관리자 계정으로 바로 입력합니다.</p>';
  return html;
}

function memListHTML() {
  var db = Store.get();
  var q = (state.memberQuery || '').trim().toLowerCase();
  var list = db.members.filter(function (m) {
    if (!q) return true;
    return (m.name || '').toLowerCase().indexOf(q) >= 0 || String(m.phone || '').replace(/-/g, '').indexOf(q.replace(/-/g, '')) >= 0;
  });
  if (!db.members.length) return '<div class="empty"><b>성도 명단이 비어 있습니다</b>아래에서 이름과 전화번호를 넣어 등록해 주세요. (이 기기에만 저장됩니다)</div>';
  if (!list.length) return '<div class="empty">「' + esc(state.memberQuery) + '」로 찾은 성도가 없습니다.</div>';
  return list.map(function (m) {
    return '<div class="mem-row"><b>' + esc(m.name) + '</b>'
      + '<input class="mem-phone-in" type="tel" inputmode="tel" data-memphone="' + m.id + '" value="' + esc(m.phone || '') + '" placeholder="전화번호" aria-label="' + esc(m.name) + ' 전화번호">'
      + (m.phone ? '<a class="mem-call" href="tel:' + esc(String(m.phone).replace(/[^0-9+]/g, '')) + '" aria-label="전화 걸기">☎</a>' : '')
      + '<button type="button" class="btn line sm" data-act="del-member" data-id="' + m.id + '">삭제</button></div>';
  }).join('');
}

function admMembers() {
  var html = '<div class="adm-sec"><h3>성도 명단 · 연락처 찾기</h3>'
    + '<p class="adm-lead">이름 · 전화번호로 성도를 바로 찾습니다. 사적 정보이므로 이 기기 안에만 두고, JSON 내보내기에는 전화번호를 빼고 내보냅니다(원할 때만 포함).</p>'
    + '<input class="contact-search" id="memSearch" type="search" placeholder="이름 · 전화번호로 찾기" value="' + esc(state.memberQuery || '') + '" aria-label="성도 찾기">'
    + '<div id="memList">' + memListHTML() + '</div>'
    + '<div class="addline"><input type="text" id="memName" placeholder="성도 이름" aria-label="성도 이름"><input type="tel" id="memPhone" placeholder="전화번호 (선택)" inputmode="tel" aria-label="전화번호"><button type="button" class="btn sm" data-act="add-member">추가</button></div>'
    + '<p class="note" style="margin-top:8px">명단은 빈칸으로 시작합니다 — 목사님이 직접 넣어 주세요. 성도가 배정·심방 화면에도 이 이름으로 나옵니다.</p></div>';
  return html;
}

function admAssign(w) {
  var db = Store.get();
  var asg = db.assignments[w] || {};
  var prev = db.assignments[addDays(w, -7)] || {};
  var hasPrev = Object.keys(prev).length > 0;
  var html = '<div class="adm-sec"><h3>주간 심방 배정</h3><p class="adm-lead">주일부터 다음 토요일까지 한 주 — 성도마다 다섯 교역자 중 누가 맡을지 정합니다. 바꾸면 바로 저장됩니다.</p>';
  html += wkbar('주간 심방 배정');
  if (!db.members.length) {
    html += '<div class="empty" style="margin-top:10px"><b>성도 명단을 먼저 등록해 주세요</b>「성도 명단」 탭에서 이름을 넣으면 여기에 나와 배정할 수 있습니다.</div>';
  } else {
    html += '<div style="margin-top:10px">' + db.members.map(function (m) {
      var sel = asg[m.id] || '';
      return '<div class="asg-row"><span class="asg-name">' + esc(m.name) + '</span><select class="asg-sel" data-member="' + m.id + '" aria-label="' + esc(m.name) + ' 담당 교역자">'
        + '<option value="">— 배정 없음</option>'
        + db.educators.map(function (e) { return '<option value="' + e.id + '"' + (sel === e.id ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('')
        + '</select></div>';
    }).join('') + '</div>';
    html += '<div class="btnrow" style="margin-top:9px">' + (hasPrev ? '<button type="button" class="btn line sm" data-act="fill-prev-assign">지난 주 배정 그대로 가져오기</button>' : '') + '</div>';
    html += '<p class="note" style="margin-top:8px">◀ ▶로 주를 옮겨 다음 주도 미리 배정할 수 있습니다. 배정한 성도는 각 교역자의 「성도 심방」 화면에 「이번 주 배정된 성도」로 나옵니다.</p>';
  }
  html += '</div>';
  return html;
}

function admAccounts() {
  var db = Store.get();
  var html = '<div class="adm-sec"><h3>교역자 코드 · 전용 링크</h3>'
    + '<p class="adm-lead">사람마다 코드가 들어간 전용 링크입니다. 카톡으로 링크 한 줄을 보내면 그 사람이 바로 자기 이름으로 들어옵니다. 이름을 고르고 코드를 직접 넣어도 들어옵니다. 링크로 들어와도 권한은 그 사람(자기 것만 수정) 그대로입니다.</p>';
  db.educators.forEach(function (e) {
    html += '<div class="acct-row" style="align-items:flex-start"><div class="acct-name"><b>' + esc(e.name) + ' <span style="font-size:12.5px;color:var(--ink-3);font-weight:700">' + esc(e.role) + '</span></b>'
      + '<small style="display:block;margin-top:4px;font-size:13px;color:#1d6f79;font-weight:800;letter-spacing:.2px;word-break:break-all">' + esc(relLinkFor(e)) + '</small>'
      + '<div style="display:flex;gap:6px;margin-top:7px;flex-wrap:wrap">'
      + '<button type="button" class="btn sm" data-act="copy-link" data-id="' + e.id + '">링크 복사</button>'
      + '<button type="button" class="btn line sm" data-act="change-code" data-id="' + e.id + '">코드 바꾸기</button>'
      + (e.code !== e.initCode ? '<button type="button" class="btn line sm" data-act="reset-code" data-id="' + e.id + '">처음 코드로</button>' : '')
      + '</div></div>'
      + '<span class="acct-code' + (e.code === e.initCode ? ' init' : '') + '" style="margin-top:2px">' + esc(e.code) + '</span></div>';
  });
  html += '</div>';
  return html;
}

function admData() {
  var html = '<div class="adm-sec"><h3>자료 (이 기기에 저장 · 공유 저장)</h3><p class="adm-lead">기기를 바꾸거나 설치 앱을 지우기 전에 JSON으로 내려받아 두세요. 불러오기로 되돌릴 수 있습니다.</p>'
    + syncLineHTML()
    + '<div class="btnrow" style="margin-top:10px"><button type="button" class="btn" data-act="export-json">JSON 내보내기</button><button type="button" class="btn line" data-act="import-json">JSON 불러오기</button></div>'
    + '<input type="file" id="importFile" accept="application/json,.json" hidden>'
    + '<div class="btnrow" style="margin-top:8px"><button type="button" class="btn danger" data-act="reset-db">처음 상태로 되돌리기</button></div>'
    + '<p class="note" style="margin-top:8px">저장 계층은 js/store.js 한 곳에 분리해 두었습니다 — 이 기기(localStorage)에 먼저 저장하고, 교회 공유 저장(Firebase Firestore · 문서 gd27/gvch-edu-state)으로 바뀐 항목만 올립니다. 연결이 안 되면 이 기기에만 저장합니다.'
    + '<br>※ 성도 전화번호는 내보내기 창에서 「전화번호 포함」을 고를 때만 들어갑니다 (기본은 빼고 내보냄).</p></div>';
  return html;
}

function vAdmin() {
  if (!isAdmin()) {
    return '<section class="page">' + pageHead('ADMIN · 관리자', '관리자', '') + '<div class="page-body"><div class="empty"><b>관리자만 들어올 수 있습니다</b>담임 목사님 계정(Church / 0000)으로 들어와 주세요.</div></div></section>';
  }
  var tab = state.admTab || 'todo';
  var w = state.week;
  var html = '<section class="page">' + pageHead('ADMIN · 관리자', '관리자',
    '교역자 코드와 전용 링크 → 성도 명단 · 연락처 → 주간 심방 배정 → 자료 순으로 관리합니다. 예배 담당·체크리스트·다이어리·회의록·일정·기도제목·교육부는 각 화면에서 관리자 계정으로 모두 입력합니다.');
  html += '<div class="page-body">';
  html += '<div class="who-tabs wrap">' + ADM_TABS.map(function (t) {
    return '<button type="button" class="who-tab' + (t[0] === tab ? ' on' : '') + '" data-act="adm-tab" data-id="' + t[0] + '">' + t[1] + '</button>';
  }).join('') + '</div>';
  if (tab === 'members') html += admMembers();
  else if (tab === 'assign') html += admAssign(w);
  else if (tab === 'accounts') html += admAccounts();
  else if (tab === 'data') html += admData();
  else html += admTodo(w);
  html += '</div></section>';
  return html;
}

/* =====================================================================
   시트(입력 양식)
   ===================================================================== */
function openVisitSheet(rec, opts) {
  opts = opts || {};
  var who = rec.who; var type = rec.type || 'call';
  var isEdit = !!rec.id;
  var db0 = Store.get();
  var whoName = (eduById(who) || {}).name || who || '';
  /* 2026-12-27 08:20~08:22 목사님 지시 — 기록한 사역자는 로그인한 사람으로 자동. 관리자(목사님)만 교역자를 골라 기록할 수 있음. */
  var whoRow = isAdmin()
    ? '<div class="form-row"><label for="vfWhoSel">기록한 사역자</label><select id="vfWhoSel">'
      + db0.educators.map(function (e) { return '<option value="' + e.id + '"' + (e.id === who ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('')
      + '</select><small class="note">관리자(목사님)로 들어왔습니다 — 고른 교역자 이름으로 기록됩니다.</small></div>'
    : '<div class="form-row"><label>기록한 사역자</label><div class="rtext fixed" id="vfWho">' + esc((eduById(myId()) || {}).name || displayName()) + '</div>'
      + '<small class="note">내 코드로 들어왔습니다 — 기록한 사역자는 자동으로 내 이름으로 남습니다.</small></div>';
  var html = '<form id="vform" autocomplete="off" novalidate>'
    + whoRow
    + '<div class="form-row"><label for="vfName">성도 이름</label><input type="text" id="vfName" value="' + esc(rec.name || '') + '" placeholder="성도 이름" ' + (rec.memberId ? 'readonly' : '') + '></div>'
    + '<div class="form-row"><label>심방 종류</label><div class="seg" id="vfType">'
    + VTYPE_ORDER.map(function (t) { return '<button type="button" data-v="' + t + '" class="' + (t === type ? 'on' : '') + '">' + VTYPE[t] + '</button>'; }).join('')
    + '</div></div>'
    + '<div class="form-row"><label for="vfDate">날짜</label><input type="date" id="vfDate" value="' + esc(rec.date || todayISO()) + '"></div>'
    + '<div class="form-row"><label for="vfContent">심방 내용</label><textarea id="vfContent" placeholder="나눈 이야기, 함께 기도한 것">' + esc(rec.content || '') + '</textarea></div>'
    + '<div class="form-row"><label for="vfPrayer">기도제목</label><textarea id="vfPrayer" placeholder="함께 기도할 제목">' + esc(rec.prayer || '') + '</textarea></div>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">저장</button></div>'
    + (isEdit ? '<div class="sheet-del"><button type="button" data-act="del-visit" data-id="' + rec.id + '">이 심방 기록 삭제</button></div>' : '')
    + '</form>';
  openSheet(isEdit ? '심방 보고 고치기' : '심방 보고 쓰기', html, function (body) {
    var seg = body.querySelector('#vfType');
    seg.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-v]'); if (!b) return;
      type = b.getAttribute('data-v');
      seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
    body.querySelector('#vform').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = body.querySelector('#vfName').value.trim();
      if (!name) { toast('성도 이름을 넣어 주세요'); body.querySelector('#vfName').focus(); return; }
      var db = Store.get(); var now = Store.nowISO();
      var data = {
        name: name, type: type, date: body.querySelector('#vfDate').value || todayISO(),
        content: body.querySelector('#vfContent').value.trim(), prayer: body.querySelector('#vfPrayer').value.trim()
      };
      /* 기록한 사역자 — 교역자 코드로 들어왔으면 무조건 로그인한 본인(myId)으로 고정 */
      var selWho = body.querySelector('#vfWhoSel');
      var saveWho = isAdmin() ? (selWho ? selWho.value : who) : myId();
      var saveWhoName = (eduById(saveWho) || {}).name || saveWho;
      if (isEdit) {
        var r = db.visits.filter(function (x) { return x.id === rec.id; })[0];
        if (!r) { closeSheet(); render(); return; }
        Object.keys(data).forEach(function (k) { r[k] = data[k]; });
        if (isAdmin() && selWho) { r.who = saveWho; r.byName = saveWhoName; }
        r.updatedAt = now; r.updatedBy = displayName();
      } else {
        db.visits.push({
          id: Store.uid('v'), who: saveWho, week: rec.week, date: data.date, type: data.type, name: data.name,
          memberId: rec.memberId || null, content: data.content, prayer: data.prayer,
          by: session().kind === 'admin' ? 'admin' : session().id, byName: saveWhoName,
          recordedBy: displayName(), at: now
        });
      }
      Store.save(); closeSheet(); render(); toast(isEdit ? '심방 보고를 고쳤어요' : '심방 보고를 저장했어요');
    });
  });
}

function openDiarySheet(entry) {
  var db = Store.get(); var isEdit = !!(entry && entry.id);
  var e = entry || { date: todayISO(), cat: db.diaryCats[0], title: '', note: '' };
  var cats = db.diaryCats.slice();
  if (e.cat && cats.indexOf(e.cat) < 0) cats.push(e.cat);
  var html = '<form id="dform" autocomplete="off" novalidate>'
    + '<div class="form-two"><div class="form-row"><label for="dfDate">날짜</label><input type="date" id="dfDate" value="' + esc(e.date) + '"></div>'
    + '<div class="form-row"><label for="dfCat">분류</label><select id="dfCat">' + cats.map(function (c) { return '<option value="' + esc(c) + '"' + (c === e.cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '<option value="__new">＋ 새 분류</option></select></div></div>'
    + '<div class="form-row" id="dfNewWrap" hidden><label for="dfNew">새 분류 이름</label><input type="text" id="dfNew" placeholder="예: 전화·카톡, 상담, 부흥회"></div>'
    + '<div class="form-row"><label for="dfTitle">제목</label><input type="text" id="dfTitle" value="' + esc(e.title || '') + '" placeholder="무슨 사역이었나요"></div>'
    + '<div class="form-row"><label for="dfNote">내용</label><textarea id="dfNote" placeholder="얼마큼 있었는지">' + esc(e.note || '') + '</textarea></div>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">저장</button></div>'
    + (isEdit ? '<div class="sheet-del"><button type="button" data-act="del-diary" data-id="' + e.id + '">이 기록 삭제</button></div>' : '') + '</form>';
  openSheet(isEdit ? '사역 기록 고치기' : '사역 기록 추가', html, function (body) {
    var sel = body.querySelector('#dfCat'); var newWrap = body.querySelector('#dfNewWrap');
    sel.addEventListener('change', function () { newWrap.hidden = sel.value !== '__new'; if (!newWrap.hidden) body.querySelector('#dfNew').focus(); });
    body.querySelector('#dform').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var dbx = Store.get();
      var cat = sel.value; if (cat === '__new') { cat = (body.querySelector('#dfNew').value || '').trim(); if (!cat) { toast('새 분류 이름을 넣어 주세요'); return; } if (dbx.diaryCats.indexOf(cat) < 0) dbx.diaryCats.push(cat); }
      var data = { date: body.querySelector('#dfDate').value || todayISO(), cat: cat, title: body.querySelector('#dfTitle').value.trim(), note: body.querySelector('#dfNote').value.trim() };
      if (!data.title) { toast('제목을 넣어 주세요'); return; }
      if (isEdit) { var it = dbx.diary.filter(function (x) { return x.id === e.id; })[0]; if (it) { Object.keys(data).forEach(function (k) { it[k] = data[k]; }); it.sample = false; } }
      else dbx.diary.push({ id: Store.uid('d'), date: data.date, cat: data.cat, title: data.title, note: data.note, by: displayName(), at: Store.nowISO() });
      Store.save(); closeSheet(); render(); toast('사역 다이어리에 저장했어요');
    });
  });
}

function openMinuteSheet(m) {
  var db = Store.get(); var isEdit = !!(m && m.id);
  var mm = m || { date: todayISO(), kind: '교육자 회의', place: '본당 2층 교육관', attendees: db.educators.map(function (e) { return { id: e.id, name: e.name, present: true }; }), content: '', decision: '' };
  var present = {}; (mm.attendees || []).forEach(function (a) { present[a.id] = a.present !== false; });
  var html = '<form id="mform" autocomplete="off" novalidate>'
    + '<div class="form-two"><div class="form-row"><label for="mfDate">회의 날짜</label><input type="date" id="mfDate" value="' + esc(mm.date) + '"></div>'
    + '<div class="form-row"><label for="mfKind">회의</label><input type="text" id="mfKind" value="' + esc(mm.kind || '') + '" placeholder="교육자 회의"></div></div>'
    + '<div class="form-row"><label for="mfPlace">장소</label><input type="text" id="mfPlace" value="' + esc(mm.place || '') + '" placeholder="본당 2층 교육관"></div>'
    + '<div class="form-row"><label>참석 (누르면 참석 ↔ 불참)</label><div class="seg" id="mfAtt" style="flex-wrap:wrap">'
    + db.educators.map(function (e) { return '<button type="button" data-att="' + e.id + '" class="' + (present[e.id] !== false ? 'on' : '') + '" style="flex:0 0 auto;padding:9px 10px;font-size:13.5px">' + esc(e.name) + '</button>'; }).join('')
    + '</div></div>'
    + '<div class="form-row"><label for="mfContent">내용</label><textarea id="mfContent" placeholder="회의에서 나눈 내용">' + esc(mm.content || '') + '</textarea></div>'
    + '<div class="form-row"><label for="mfDecision">의결</label><textarea id="mfDecision" placeholder="정한 것">' + esc(mm.decision || '') + '</textarea></div>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">저장</button></div>'
    + (isEdit ? '<div class="sheet-del"><button type="button" data-act="del-minute" data-id="' + mm.id + '">이 회의록 삭제</button></div>' : '') + '</form>';
  openSheet(isEdit ? '회의록 고치기' : '교육자 회의록 쓰기', html, function (body) {
    body.querySelector('#mfAtt').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-att]'); if (!b) return;
      var id = b.getAttribute('data-att'); present[id] = !(present[id] !== false);
      b.classList.toggle('on', present[id]);
    });
    body.querySelector('#mform').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var dbx = Store.get();
      var att = dbx.educators.map(function (e) { return { id: e.id, name: e.name, present: present[e.id] !== false }; });
      var data = { date: body.querySelector('#mfDate').value || todayISO(), kind: body.querySelector('#mfKind').value.trim(), place: body.querySelector('#mfPlace').value.trim(), attendees: att, content: body.querySelector('#mfContent').value.trim(), decision: body.querySelector('#mfDecision').value.trim() };
      if (isEdit) { var it = dbx.minutes.filter(function (x) { return x.id === mm.id; })[0]; if (it) { Object.keys(data).forEach(function (k) { it[k] = data[k]; }); it.sample = false; } }
      else dbx.minutes.push({ id: Store.uid('m'), date: data.date, kind: data.kind, place: data.place, attendees: att, content: data.content, decision: data.decision, by: displayName(), at: Store.nowISO() });
      Store.save(); closeSheet(); render(); toast('회의록을 저장했어요');
    });
  });
}

function openEventSheet(ev, date) {
  var isEdit = !!(ev && ev.id);
  var e0 = ev || { date: date || todayISO(), time: '', title: '', note: '' };
  var html = '<form id="eform" autocomplete="off" novalidate>'
    + '<div class="form-two"><div class="form-row"><label for="efDate">날짜</label><input type="date" id="efDate" value="' + esc(e0.date || todayISO()) + '"></div>'
    + '<div class="form-row"><label for="efTime">시간 (선택)</label><input type="time" id="efTime" value="' + esc(e0.time || '') + '"></div></div>'
    + '<div class="form-row"><label for="efTitle">특별 일정 이름</label><input type="text" id="efTitle" value="' + esc(e0.title || '') + '" placeholder="예: 송구영신예배"></div>'
    + '<div class="form-row"><label for="efNote">메모 (선택)</label><input type="text" id="efNote" value="' + esc(e0.note || '') + '" placeholder="장소 · 비고"></div>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">저장</button></div>'
    + (isEdit ? '<div class="sheet-del"><button type="button" data-act="del-event" data-id="' + e0.id + '">이 특별 일정 삭제</button></div>' : '')
    + '</form>';
  openSheet(isEdit ? '특별 일정 고치기' : '특별 일정 추가', html, function (body) {
    body.querySelector('#eform').addEventListener('submit', function (evt) {
      evt.preventDefault();
      var title = body.querySelector('#efTitle').value.trim();
      if (!title) { toast('일정 이름을 넣어 주세요'); return; }
      var db = Store.get();
      var data = { date: body.querySelector('#efDate').value || todayISO(), time: body.querySelector('#efTime').value || '', title: title, note: body.querySelector('#efNote').value.trim() };
      if (isEdit) {
        var it = db.events.filter(function (x) { return x.id === e0.id; })[0];
        if (it) Object.keys(data).forEach(function (k) { it[k] = data[k]; });
      } else {
        db.events.push({ id: Store.uid('e'), date: data.date, time: data.time, title: data.title, note: data.note, by: isAdmin() ? '박재용 목사' : displayName(), at: Store.nowISO() });
      }
      Store.save(); closeSheet(); render(); toast(isEdit ? '특별 일정을 고쳤어요' : '특별 일정을 추가했어요');
    });
  });
}

/* 방문 카드 · 새신자 등록 — 예배 선택지 (2026-12-27 14:25 목사님 지시: 방문 시간 · 예배 · 전화번호 추가) */
var VISIT_SVCS = ['주일 예배', '꿈이있는 예배', '새벽 예배', '수요 예배', '금요 심야 예배'];
function openNewcomerSheet(n, defaultKind) {
  if (!canNewcomer()) { toast('지금은 저장할 수 없습니다'); return; }
  var isEdit = !!(n && n.id);
  var nn = n || { date: todayISO(), time: '', kind: defaultKind || '방문', name: '', route: '', routeNote: '', service: '', leader: '', phone: '', note: '' };
  var kind = nn.kind || defaultKind || '방문';
  if (kind === '전도') kind = '방문';
  var route = nn.route || '';
  var svcVal = nn.service || '';
  var svcPreset = VISIT_SVCS.indexOf(svcVal) >= 0;
  var svcSel = svcPreset ? svcVal : (svcVal ? '__etc' : '');
  var svcEtc = (svcVal && !svcPreset) ? svcVal : '';
  var sheetTitle = kind === '새신자' ? '새신자 등록' : '방문 카드';
  var html = '<form id="nform" autocomplete="off" novalidate>'
    + '<p class="note" style="margin-bottom:4px">' + esc(sheetTitle) + ' — 누가 어떻게 오셨는지 적습니다.</p>'
    + '<div class="form-two"><div class="form-row"><label for="nfName">이름</label><input type="text" id="nfName" value="' + esc(nn.name || '') + '" placeholder="성도 이름"></div>'
    + '<div class="form-row"><label for="nfDate">' + (kind === '새신자' ? '등록일' : '방문일') + '</label><input type="date" id="nfDate" value="' + esc(nn.date || todayISO()) + '"></div></div>'
    + '<div class="form-two"><div class="form-row"><label for="nfTime">방문 시간 (선택)</label><input type="time" id="nfTime" value="' + esc(nn.time || '') + '"></div>'
    + '<div class="form-row"><label for="nfPhone">전화번호 (선택)</label><input type="tel" id="nfPhone" inputmode="tel" value="' + esc(nn.phone || '') + '" placeholder="010-0000-0000"></div></div>'
    + '<div class="form-row"><label for="nfService">어느 예배로 오셨나요? (예배)</label><select id="nfService">'
    + '<option value="">— 고르기</option>'
    + VISIT_SVCS.map(function (x) { return '<option value="' + esc(x) + '"' + (svcSel === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('')
    + '<option value="__etc"' + (svcSel === '__etc' ? ' selected' : '') + '>직접 적기</option>'
    + '</select></div>'
    + '<div class="form-row" id="nfServiceEtcWrap"' + (svcSel === '__etc' ? '' : ' hidden') + '><label for="nfServiceEtc">예배 이름 (직접 적기)</label><input type="text" id="nfServiceEtc" value="' + esc(svcEtc) + '" placeholder="예: 부활절 예배"></div>'
    + '<div class="form-row"><label>어떻게 오셨나요? (방문 경로)</label><div class="seg wrap" id="nfRoute">'
    + VISIT_ROUTES.map(function (r) { return '<button type="button" data-r="' + esc(r) + '" class="' + (r === route ? 'on' : '') + '">' + esc(r) + '</button>'; }).join('')
    + '</div></div>'
    + '<div class="form-row"><label for="nfRouteNote">방문 경로 메모 (직접 적기 · 선택)</label><input type="text" id="nfRouteNote" value="' + esc(nn.routeNote || '') + '" placeholder="예: 이웃 주민이 초대"></div>'
    + '<div class="form-row"><label for="nfLeader">인도자 · 초청한 사람</label><input type="text" id="nfLeader" value="' + esc(nn.leader || '') + '" placeholder="전도 · 초청한 사람"></div>'
    + '<div class="form-row"><label for="nfNote">메모 (내용)</label><textarea id="nfNote" placeholder="인도 경위 · 장소 · 비고">' + esc(nn.note || '') + '</textarea></div>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">저장</button></div>'
    + (isEdit ? '<div class="sheet-del"><button type="button" data-act="del-newcomer" data-id="' + nn.id + '">이 기록 삭제</button></div>' : '') + '</form>';
  openSheet(isEdit ? sheetTitle + ' 고치기' : sheetTitle + ' 추가', html, function (body) {
    var seg = body.querySelector('#nfRoute');
    seg.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-r]'); if (!b) return;
      route = b.getAttribute('data-r'); seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
    var svcSelEl = body.querySelector('#nfService');
    var svcEtcWrap = body.querySelector('#nfServiceEtcWrap');
    svcSelEl.addEventListener('change', function () {
      svcEtcWrap.hidden = svcSelEl.value !== '__etc';
      if (!svcEtcWrap.hidden) { var se = body.querySelector('#nfServiceEtc'); if (se) se.focus(); }
    });
    body.querySelector('#nform').addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!canNewcomer()) { toast('지금은 저장할 수 없습니다'); return; }
      var db = Store.get();
      var svcPick = svcSelEl.value === '__etc' ? (body.querySelector('#nfServiceEtc').value.trim()) : svcSelEl.value;
      var data = {
        date: body.querySelector('#nfDate').value || todayISO(), time: body.querySelector('#nfTime').value || '', kind: kind,
        name: body.querySelector('#nfName').value.trim(),
        route: route, routeNote: body.querySelector('#nfRouteNote').value.trim(),
        service: svcPick, leader: body.querySelector('#nfLeader').value.trim(),
        phone: body.querySelector('#nfPhone').value.trim(), note: body.querySelector('#nfNote').value.trim()
      };
      if (!data.name) { toast('이름을 넣어 주세요'); return; }
      if (isEdit) {
        var it = db.newcomers.filter(function (x) { return x.id === nn.id; })[0];
        if (it) { Object.keys(data).forEach(function (k) { it[k] = data[k]; }); it.updatedBy = isAdmin() ? '박재용 목사' : displayName(); it.updatedAt = Store.nowISO(); }
      } else {
        db.newcomers.push({ id: Store.uid('n'), date: data.date, time: data.time, kind: data.kind, name: data.name, route: data.route, routeNote: data.routeNote, service: data.service, leader: data.leader, phone: data.phone, note: data.note, by: isAdmin() ? '박재용 목사' : displayName(), at: Store.nowISO() });
      }
      Store.save(); closeSheet(); render(); toast(sheetTitle + '를 저장했어요');
    });
  });
}

function openPrayerSheet() {
  var html = '<form id="pform" autocomplete="off" novalidate>'
    + '<div class="form-row"><label for="pfCat">구분</label><input type="text" id="pfCat" value="교회 기도제목" placeholder="교회 기도제목"></div>'
    + '<div class="form-row"><label for="pfText">기도제목</label><textarea id="pfText" placeholder="함께 기도할 제목 (**강조** 가능)"></textarea></div>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">저장</button></div></form>';
  openSheet('기도제목 추가', html, function (body) {
    body.querySelector('#pform').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var text = body.querySelector('#pfText').value.trim();
      if (!text) { toast('기도제목을 넣어 주세요'); return; }
      var db = Store.get();
      db.prayers.push({ id: Store.uid('p'), cat: body.querySelector('#pfCat').value.trim() || '교회 기도제목', text: text, by: displayName(), at: Store.nowISO() });
      Store.save(); closeSheet(); render(); toast('기도제목을 추가했어요');
    });
  });
}

function openCodeSheet(id) {
  var ed = eduById(id); if (!ed) return;
  var html = '<form id="cform" autocomplete="off" novalidate>'
    + '<p class="note" style="margin-bottom:4px">' + esc(ed.name) + ' 님의 새 코드 — 숫자 4자리. 바꾸면 예전 전용 링크는 열리지 않습니다.</p>'
    + '<div class="form-row"><label for="cfCode">새 코드 (숫자 4자리)</label><input type="text" id="cfCode" inputmode="numeric" maxlength="4" value="" placeholder="예: 4821" style="letter-spacing:6px;text-align:center;font-size:22px;font-weight:800"></div>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">바꾸기</button></div></form>';
  openSheet('교역자 코드 바꾸기 — ' + ed.name, html, function (body) {
    body.querySelector('#cform').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = (body.querySelector('#cfCode').value || '').trim();
      if (!/^\d{4}$/.test(v)) { toast('숫자 4자리로 넣어 주세요'); return; }
      if (v === '0000') { toast('0000 말고 다른 숫자로 정해 주세요'); return; }
      var db = Store.get();
      var dup = db.educators.some(function (x) { return x.id !== ed.id && x.code === v; });
      if (dup) { toast('다른 교역자가 쓰는 코드입니다'); return; }
      db.educators.filter(function (x) { return x.id === ed.id; })[0].code = v;
      Store.save(); closeSheet(); render(); toast(ed.name + ' 님의 코드를 바꿨어요');
    });
  });
}

function copyText(text) {
  function fallback() {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta); return ok;
  }
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
  }
  return Promise.resolve(fallback());
}

/* =====================================================================
   내보내기 · 불러오기
   ===================================================================== */
function exportJSON(includePhone) {
  var data = Store.exportJSON();
  if (!includePhone) {
    /* 전화번호는 기본으로 빼고 내보냄 (사적 정보) */
    try {
      var o = JSON.parse(data);
      (o.members || []).forEach(function (m) { if (m) delete m.phone; });
      (o.newcomers || []).forEach(function (n) { if (n) delete n.phone; });
      data = JSON.stringify(o, null, 1);
    } catch (e) {}
  }
  var blob = new Blob([data], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = '글로벌비전교회-교육자사역앱-백업-' + todayISO().replace(/-/g, '') + '.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  toast(includePhone ? '전화번호를 포함해 내려받았어요' : 'JSON 파일을 내려받았어요 (전화번호 빼고)');
}
function openExportSheet() {
  var html = '<p class="note">이 기기에 적어 둔 내용을 JSON 하나로 내려받습니다.</p>'
    + '<label class="ex-check"><input type="checkbox" id="exPhone"> <span>성도 · 방문 카드 <b>전화번호 포함</b> (사적 정보 · 기본은 빼고 내보냄)</span></label>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="button" class="btn teal" data-act="export-do">JSON 내려받기</button></div>';
  openSheet('JSON 내보내기', html);
}
function pickImport() {
  var inp = document.getElementById('importFile');
  if (!inp) return;
  inp.value = '';
  inp.onchange = function () {
    var f = inp.files && inp.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var res = Store.importJSON(String(rd.result || ''));
      if (!res.ok) { toast(res.err || '불러오지 못했습니다'); return; }
      buildWhoGrid(); render(); toast('JSON을 불러왔어요');
    };
    rd.readAsText(f);
  };
  inp.click();
}

/* =====================================================================
   주간 바이블 스터디 (2026-12-27 목사님 확정안)
   — 『하나님의 빅 픽처』 한 주에 한 장(쪼개지 않음). 2027-01-03 오리엔테이션,
     2027-01-10 제1장부터 매주 한 장 → 제12장 → 브릿지(13편).
     매월 마지막 주일(성찬 예배)은 모임 없음 → 진도 한 주 건너뜀.
   — 그 주 본문은 주보 설교 본문(scripture)을 자동으로 놓는다.
   — 장은 관리자가 바꿀 수 있는 입력 칸(빈칸 아님). 소절 셋 · 그 시대의 목소리는 진도표에서 온다.
   ===================================================================== */
var BP = window.EDU_BP || { units: [], schedule: [] };
var PLAN2027 = window.EDU_PLAN2027 || { entries: [] };
function studyFor(w) { return (Store.get().studies || {})[w] || null; }

function bpEntryForWeek(w) {
  var sched = BP.schedule || [];
  for (var i = 0; i < sched.length; i++) if (sched[i].week === w) return sched[i];
  return null;
}
function bpNextEntry(w) {
  var sched = BP.schedule || [];
  for (var i = 0; i < sched.length; i++) if (sched[i].week > w) return sched[i];
  return null;
}
function bpUnit(u) { return (BP.units || [])[u] || null; }
function bpWeekLabel(w) { var d = parseISO(w); return (d.getMonth() + 1) + '/' + pad2(d.getDate()); }
function bpUnitLine(u) { return u.no + ' ' + u.title + (u.era ? ' (' + u.era + ')' : ''); }
function bpEntryLabel(e) {
  if (!e) return '';
  if (e.orient) return '오리엔테이션 — 『하나님의 빅 픽처』 소개 · 진도 안내';
  if (e.rest) return '쉼 — 성찬 주일 (모임 없음)';
  var u = bpUnit(e.u); return u ? bpUnitLine(u) : '';
}

function vStudy() {
  var db = Store.get(); var w = state.week;
  var entry = bpEntryForWeek(w);
  var st = (db.studies || {})[w] || {};
  var u = (entry && typeof entry.u === 'number') ? bpUnit(entry.u) : null;
  var notes = (db.studyNotes || []).filter(function (n) { return n.week === w; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  var qLines = (st.questions || '').split('\n').map(function (x) { return x.trim(); }).filter(function (x) { return x; });
  var present = st.present || [];
  var chapter = st.chapter || (u ? bpUnitLine(u) : '');

  var html = '<section class="page">' + pageHead('BIBLE STUDY · 주간 바이블 스터디', '주간 바이블 스터디',
    '『하나님의 빅 픽처』 한 주에 한 장 — 그 장을 함께 놓고, 소절과 그 시대의 목소리를 봅니다.');
  html += '<div class="page-body">';
  html += wkbar('한 주에 한 장 · 매월 마지막 주일(성찬)은 쉼');

  /* ---- 교재 표지 (2026-12-27 09:16 지시) ---- */
  html += '<div class="study-book"><img src="assets/빅픽처-표지.jpg" alt="교재 『하나님의 빅 픽처』 앞표지">'
    + '<div class="sb-cap"><small>교재</small><b>『하나님의 빅 픽처』</b><span>한 주에 한 장 · 소절과 그 시대의 목소리</span></div></div>';

  /* ---- 이번 주 장 — 크게 ---- */
  if (u) {
    html += '<div class="study-hero"><div class="sh-top"><span>이번 주 · ' + esc(u.no) + '</span><span>' + esc(mdnLabel(w)) + ' 주일' + (st.sample ? ' · 초안' : '') + '</span></div>'
      + '<div class="sh-title">' + esc(u.title) + '</div>'
      + (u.era ? '<div class="sh-era">' + esc(u.era) + '</div>' : '')
      + '<ol class="sh-subs">' + (u.subs || []).map(function (s) { return '<li><b>' + s.n + '</b><span>' + esc(s.title) + '</span><em>p.' + s.page + '</em></li>'; }).join('') + '</ol>'
      + ((u.voices || []).length ? '<div class="sh-voices"><b>그 시대의 목소리</b>' + u.voices.map(function (v) { return '<span>' + esc(v) + '</span>'; }).join('') + '</div>' : '')
      + '<div class="sh-page">『하나님의 빅 픽처』 p.' + u.page + ' ~</div></div>';
  } else if (entry && entry.orient) {
    html += '<div class="study-hero orient"><div class="sh-top"><span>이번 주 · 오리엔테이션</span><span>' + esc(mdnLabel(w)) + ' 주일</span></div>'
      + '<div class="sh-title">『하나님의 빅 픽처』<br>오리엔테이션</div>'
      + '<div class="sh-era">소개 · 진도 안내 · 교제</div>'
      + '<div class="sh-page">제1장부터의 날짜는 책 출간 후에 다시 잡습니다.</div></div>';
  } else if (entry && entry.rest) {
    var nx = bpNextEntry(w);
    html += '<div class="study-hero rest"><div class="sh-top"><span>이번 주 · 쉼</span><span>' + esc(mdnLabel(w)) + ' 주일</span></div>'
      + '<div class="sh-title">성찬 주일</div><div class="sh-era">매월 마지막 주일은 성찬 예배로 모이지 않습니다 — 이번 주는 쉽니다.</div>'
      + (nx && typeof nx.u === 'number' ? '<div class="sh-page">다음 주: ' + esc(bpEntryLabel(nx)) + '</div>' : '') + '</div>';
  }
  /* 「진도 시작 전」 hero는 뺐습니다 (2026-12-27 09:14 지시 — 일정 미정 주에는 hero 없음) */

  /* ---- 장 · 요약 · 질문 · 참석 ---- */
  html += '<div class="card">';
  html += '<div class="sec-h" style="padding-bottom:4px"><h2>' + esc(chapter || '주간 바이블 스터디') + '</h2><span class="sec-sub">' + mdnLabel(w) + ' 주일</span></div>';

  html += '<div class="st-block"><h4>장 요약</h4>' + (st.chapterSum ? '<p>' + esc(st.chapterSum) + '</p>' : '<p class="st-none">아직 적지 않았습니다 — 관리자가 「이 장 쓰기」에서 적어 넣습니다.</p>') + '</div>';

  html += '<div class="st-block"><h4>나눔 질문</h4>'
    + (qLines.length ? '<ol class="st-q">' + qLines.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ol>' : '<p class="st-none">아직 나눔 질문이 없습니다 — 관리자가 적어 넣습니다.</p>') + '</div>';

  if (st.catechism) html += '<div class="st-block"><h4>곁들임 · 웨스트민스터 소요리문답 한 문</h4><p>' + esc(st.catechism) + '</p></div>';

  if (st.summary) html += '<div class="st-block"><h4>나눔 내용</h4><p>' + esc(st.summary) + '</p></div>';

  html += '<div class="st-block"><h4>참석자</h4><div class="chiprow">' + db.educators.map(function (e) {
    var on = present.indexOf(e.id) >= 0;
    return '<span class="chip ' + (on ? 'teal' : 'line') + '"' + (on ? '' : ' style="opacity:.55"') + '>' + esc(e.name) + (on ? ' ✓' : '') + '</span>';
  }).join('') + '</div></div>';

  if (isAdmin()) html += '<button type="button" class="btn teal block" style="margin-top:12px" data-act="study-edit">이 장 쓰기 · 고치기</button>';
  html += '</div>';

  /* ---- 교역자 나눔 기록 ---- */
  html += '<div class="sec"><div class="sec-h"><h2>나눔 기록</h2><span class="sec-sub">' + notes.length + '개</span></div>';
  if (!notes.length) {
    html += '<div class="empty"><b>아직 올라온 나눔 기록이 없습니다</b>교역자마다 자기 이름으로 이 장에서 나눈 것을 적어 올립니다.</div>';
  } else {
    notes.forEach(function (n) {
      var canRec = isAdmin() || n.who === myId();
      html += '<div class="visit-rec"><div class="vr-top"><span class="vr-name">' + esc(n.name) + '</span><span class="vr-date">' + esc(fmtWhen(n.at)) + '</span></div>'
        + '<div class="vr-content">' + esc(n.text) + '</div>'
        + (canRec ? '<div class="vr-act"><button type="button" data-act="edit-study-note" data-id="' + n.id + '">고치기</button><button type="button" data-act="del-study-note" data-id="' + n.id + '">삭제</button></div>' : '')
        + '</div>';
    });
  }
  html += '</div>';

  if (isAdmin() || myId()) html += '<button type="button" class="btn teal block" data-act="study-note-new">+ 내 나눔 기록 더하기</button>';

  /* ---- 진도표 (오리엔테이션 2026-12-27 · 제1장부터의 날짜는 책 출간 후 다시 잡음) ---- */
  html += '<div class="sec"><div class="sec-h"><h2>『하나님의 빅 픽처』 진도표</h2><span class="sec-sub">오리엔테이션 ' + (BP.schedule && BP.schedule.length ? esc(mdLabel(BP.schedule[0].week)) : '') + ' · 제1장~제12장 · 브릿지</span></div><div class="card bp-list">';
  (BP.schedule || []).forEach(function (e) {
    var isCur = e.week === w;
    var cls = e.rest ? 'rest' : (e.orient ? 'orient' : '');
    html += '<div class="bp-row ' + cls + (isCur ? ' cur' : '') + '"><span class="bp-wk">' + esc(bpWeekLabel(e.week)) + '<small>' + WD_S[wdOf(e.week)] + '</small></span>'
      + '<span class="bp-tx">' + esc(bpEntryLabel(e)) + '</span>' + (isCur ? '<span class="chip teal">이 주</span>' : '') + '</div>';
  });
  var datedCount = (BP.schedule || []).filter(function (e) { return !e.orient && !e.rest; }).length;
  if (!datedCount) {
    (BP.units || []).forEach(function (u) {
      html += '<div class="bp-row undated"><span class="bp-wk">' + esc(u.no) + '</span><span class="bp-tx">' + esc(u.title) + (u.era ? ' <small style="font-size:11.5px;color:var(--ink-3)">(' + esc(u.era) + ')</small>' : '') + '</span></div>';
    });
    html += '<p class="note" style="padding:8px 2px 2px">일정은 책 출간 후 다시 잡습니다.</p>';
  }
  html += '</div></div>';

  html += '<p class="note">2026년 12월 27일(주일) 오리엔테이션 — 제1장부터의 일정은 책 출간 후 다시 잡습니다. 제12장 · 브릿지까지 13편.</p>';
  html += '</div></section>';
  return html;
}

function openStudySheet() {
  var db = Store.get(); var w = state.week;
  var st = studyFor(w) || {};
  var entry = bpEntryForWeek(w);
  var u = (entry && typeof entry.u === 'number') ? bpUnit(entry.u) : null;
  var defChapter = u ? bpUnitLine(u) : '';
  var present = {}; (st.present || []).forEach(function (id) { present[id] = true; });
  var optChapters = (BP.units || []).map(function (x) { return bpUnitLine(x); });
  var html = '<form id="sform" autocomplete="off" novalidate>'
    + '<p class="note">' + mdnLabel(w) + ' 주일 · 관리자가 이 주의 장과 나눔 질문·참석자를 적습니다.</p>'
    + '<div class="form-row"><label for="sfChapter">이 주의 장 (바꿀 수 있습니다)</label><input type="text" id="sfChapter" list="bpList" value="' + esc(st.chapter || defChapter) + '" placeholder="예: 제1장 우주와 인류의 오프닝 (창조와 타락 시대)">'
    + '<datalist id="bpList">' + optChapters.map(function (x) { return '<option value="' + esc(x) + '"></option>'; }).join('') + '</datalist></div>'
    + '<div class="form-row"><label for="sfSum">장 요약</label><textarea id="sfSum" placeholder="이 장을 몇 줄로">' + esc(st.chapterSum || '') + '</textarea></div>'
    + '<div class="form-row"><label for="sfQ">나눔 질문 (한 줄에 하나)</label><textarea id="sfQ" placeholder="1. 이 본문에서 하나님이 어떤 분으로 보이십니까?">' + esc(st.questions || '') + '</textarea></div>'
    + '<div class="form-row"><label for="sfCat">곁들임 · 웨스트민스터 소요리문답 한 문 (선택)</label><input type="text" id="sfCat" value="' + esc(st.catechism || '') + '" placeholder="예: 제1문 · 사람의 제일 되는 목적"></div>'
    + '<div class="form-row"><label for="sfMemo">나눔 내용 정리 (선택)</label><textarea id="sfMemo" placeholder="나눈 것 가운데 남길 것">' + esc(st.summary || '') + '</textarea></div>'
    + '<div class="form-row"><label>참석자 (누르면 참석 ↔ 불참)</label><div class="seg" id="sfAtt" style="flex-wrap:wrap">'
    + db.educators.map(function (e) { return '<button type="button" data-att="' + e.id + '" class="' + (present[e.id] ? 'on' : '') + '" style="flex:0 0 auto;padding:9px 10px;font-size:13.5px">' + esc(e.name) + '</button>'; }).join('')
    + '</div></div>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">저장</button></div></form>';
  openSheet('주간 바이블 스터디 — ' + mdnLabel(w), html, function (body) {
    body.querySelector('#sfAtt').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-att]'); if (!b) return;
      var id = b.getAttribute('data-att'); present[id] = !present[id];
      b.classList.toggle('on', !!present[id]);
    });
    body.querySelector('#sform').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var dbx = Store.get();
      dbx.studies = dbx.studies || {};
      dbx.studies[w] = {
        week: w, chapter: body.querySelector('#sfChapter').value.trim(), chapterSum: body.querySelector('#sfSum').value.trim(),
        questions: body.querySelector('#sfQ').value.trim(), catechism: body.querySelector('#sfCat').value.trim(),
        summary: body.querySelector('#sfMemo').value.trim(),
        present: dbx.educators.filter(function (e) { return present[e.id]; }).map(function (e) { return e.id; }),
        by: displayName(), at: Store.nowISO()
      };
      Store.save(); closeSheet(); render(); toast('주간 바이블 스터디를 저장했어요');
    });
  });
}

function openStudyNoteSheet(note) {
  var w = state.week; var isEdit = !!(note && note.id);
  var html = '<form id="snform" autocomplete="off" novalidate>'
    + '<p class="note">' + mdnLabel(w) + ' 주일 본문에서 나눈 것 — <b>' + esc(displayName()) + '</b> 이름으로 올라갑니다.</p>'
    + '<div class="form-row"><label for="snText">나눔 기록</label><textarea id="snText" placeholder="본문과 이 장에서 받은 것 · 나눈 것 · 기도제목">' + esc(note ? note.text : '') + '</textarea></div>'
    + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">저장</button></div>'
    + (isEdit ? '<div class="sheet-del"><button type="button" data-act="del-study-note" data-id="' + note.id + '">이 나눔 기록 삭제</button></div>' : '') + '</form>';
  openSheet(isEdit ? '나눔 기록 고치기' : '내 나눔 기록 더하기', html, function (body) {
    body.querySelector('#snform').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var text = body.querySelector('#snText').value.trim();
      if (!text) { toast('나눔을 적어 주세요'); return; }
      var dbx = Store.get(); dbx.studyNotes = dbx.studyNotes || [];
      if (isEdit) { var it = dbx.studyNotes.filter(function (x) { return x.id === note.id; })[0]; if (it) { it.text = text; it.updatedAt = Store.nowISO(); } }
      else dbx.studyNotes.push({ id: Store.uid('sn'), week: w, who: myId() || 'admin', name: displayName(), text: text, at: Store.nowISO() });
      Store.save(); closeSheet(); render(); toast('나눔 기록을 올렸어요');
    });
  });
}

/* =====================================================================
   2027 설교 계획 (관리자 전용)
   — 주일 예배: 절기 따라 주제 설교 (주제 · 제목 · 본문) / 매월 마지막 주일은 성찬 예배.
   — 수요 예배 · 금요 철야 예배: 한 책을 이어 가는 강해(강의) 설교 (본문은 한 단락 10~15절 이내).
   — 2027년 52주 골격 + 절기 날짜(2027년 기준)는 EDU_YEAR에서 옴. 내용은 전부 빈 칸 — 관리자가 채움.
   — 수요 강해 번호: 2026-12-23 = 여호수아 강해 23강, 12-30 = 24강, 2027-01-06 = 25강 → 이후 자동 증가.
   ===================================================================== */
var YEAR = window.EDU_YEAR || { sundays: [] };

function planVal(k, f) { var p = (Store.get().plan || {})[k] || {}; return p[f] || ''; }
function setPlanVal(k, f, v) {
  var db = Store.get(); db.plan = db.plan || {}; db.plan[k] = db.plan[k] || {};
  if (v) db.plan[k][f] = v; else delete db.plan[k][f];
  Store.save();
}
function planInput(k, f, ph, label) {
  return '<div class="roster-item"><span class="rl">' + esc(label) + '</span><span class="rv">'
    + '<input type="text" data-pk="' + esc(k) + '" data-pf="' + f + '" value="' + esc(planVal(k, f)) + '" placeholder="' + esc(ph) + '" aria-label="' + esc(label) + '"></span></div>';
}
function yearHolyFor(date) {
  var ss = YEAR.sundays || [];
  for (var i = 0; i < ss.length; i++) if (ss[i].date === date) return ss[i].holy || [];
  return [];
}

function vPlan() {
  if (!isAdmin()) {
    return '<section class="page">' + pageHead('PLAN · 2027 설교 계획', '2027 설교 계획', '') + '<div class="page-body"><div class="empty"><b>관리자(담임 목사님)만 보는 화면입니다</b>2027년 설교 계획은 관리자 계정(Church / 0000)에서만 보이고 고칠 수 있습니다.</div></div></section>';
  }
  var cnt = plan2027Counts();
  var filter = state.plan2027Filter || 'all';
  var scope = state.plan2027Scope || 'month';
  var pm = state.planMonth || '2027-01';
  var y = +pm.slice(0, 4), m = +pm.slice(5, 7);
  var list = plan2027Entries(filter, scope === 'month' ? pm : null);
  var html = '<section class="page">' + pageHead('PLAN · 2027 설교 계획', '2027 설교 계획',
    '관리자(담임 목사님)만 보는 한 해 설교 계획표(관리자 전용)입니다. 2026-12-27 목사님 확정 — 574건(새벽 365 · 주일 52 · 꿈이있는예배 52 · 수요 52 · 철야 53). <b>주일 예배는 절기 따라 주제 설교</b>, <b>수요 예배 · 금요 철야 예배는 한 책을 이어 가는 강해 설교</b>.');
  html += '<div class="page-body">';
  html += '<div class="card gold plan-motto"><p class="note" style="color:#6b5a3c;margin:0"><b>2027 표어</b> ' + esc(GV_MOTTO_2027) + ' (눅 19:10)<br><b>지표</b> ' + esc(GV_GOAL_2027) + ' (행 6:4)</p></div>';
  var fopts = [['all', '전체', cnt.all, '전체'], ['새벽', '새벽', cnt['새벽'], '새벽'], ['주일', '주일', cnt['주일'], '주일'], ['꿈이있는예배', '꿈이있는예배', cnt['꿈이있는예배'], '꿈이있는예배'], ['수요', '수요', cnt['수요'], '수요'], ['철야', '철야', cnt['철야'], '철야']];
  html += '<div class="who-tabs wrap plan-filter" role="tablist" aria-label="예배별 필터">';
  fopts.forEach(function (o) {
    var on = filter === o[0];
    html += '<button type="button" class="who-tab plan-fbtn' + (on ? ' on' : '') + '" data-act="plan2027-filter" data-id="' + o[0] + '" data-filter="' + o[3] + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '">' + esc(o[1]) + '<small>' + o[2] + '</small></button>';
  });
  html += '</div>';
  html += '<div class="seg plan-scope" role="tablist" aria-label="기간">'
    + '<button type="button" class="seg-btn' + (scope === 'month' ? ' on' : '') + '" data-act="plan2027-scope" data-id="month" role="tab" aria-selected="' + (scope === 'month' ? 'true' : 'false') + '">한 달씩</button>'
    + '<button type="button" class="seg-btn' + (scope === 'year' ? ' on' : '') + '" data-act="plan2027-scope" data-id="year" role="tab" aria-selected="' + (scope === 'year' ? 'true' : 'false') + '">1년 전체</button>'
    + '</div>';
  if (scope === 'month') {
    html += '<div class="wkbar"><button type="button" class="wk-btn" data-pmo="-1" aria-label="이전 달">◀</button>'
      + '<div class="wk-mid"><b>' + y + '년 ' + m + '월</b><span>' + esc(filter === 'all' ? '전체 예배' : plan2027SvcLabel(filter)) + '</span></div>'
      + '<button type="button" class="wk-btn" data-pmo="1" aria-label="다음 달">▶</button>'
      + '<button type="button" class="wk-today" data-pmo="0">1월</button></div>';
  }
  html += '<div class="plan-sum" id="planSum"><b>' + (scope === 'year' ? '2027년 1월 ~ 12월' : (y + '년 ' + m + '월')) + ' · ' + esc(filter === 'all' ? '전체' : plan2027SvcLabel(filter)) + '</b><span>' + list.length + '건</span></div>';
  html += '<div class="card plan-list" id="planList">';
  if (!list.length) html += '<p class="note">이 달의 설교 계획이 없습니다.</p>';
  var lastMo = '';
  list.forEach(function (e) {
    var mo = String(e['날짜'] || '').slice(0, 7);
    if (scope === 'year' && mo !== lastMo) {
      lastMo = mo;
      html += '<div class="plan-mohead">' + (+mo.slice(5, 7)) + '월</div>';
    }
    html += plan2027RowHTML(e, true);
  });
  html += '</div>';
  html += '<p class="note">확정 — 2026-12-27 목사님 승인 · 항목 ' + cnt.all + '건 (새벽 ' + cnt['새벽'] + ' · 주일 ' + cnt['주일'] + ' · 꿈이있는예배 ' + cnt['꿈이있는예배'] + ' · 수요 ' + cnt['수요'] + ' · 철야 ' + cnt['철야'] + '). 새벽 365일은 「새벽 05:30」 필터와 「1년 전체」로 한 해 전체를 봅니다. 설교 제목 · 설교문은 아직 비어 있는 항목이 있습니다(새벽 365일 · 꿈이있는예배).</p>';
  html += '<button type="button" class="btn line block" data-go="search">지난 설교 계획 찾기 →</button>';
  html += '</div></section>';
  return html;
}

/* =====================================================================
   지난 기록 찾기 (검색 · 2026-12-27 목사님 지시: 앞날은 한 달치만, 지난 것은 지워지지 않고 검색으로)
   ===================================================================== */
function searchAll(q, date) {
  var db = Store.get(); var out = [];
  var qq = (q || '').trim().toLowerCase();
  var dd = (date || '').trim();
  function add(type, d, title, sub, go) {
    if (dd && d !== dd) return;
    if (qq) { var hay = ((title || '') + ' ' + (sub || '') + ' ' + type).toLowerCase(); if (hay.indexOf(qq) < 0) return; }
    out.push({ type: type, date: d, title: title || '', sub: sub || '', go: go });
  }
  if (isAdmin()) (db.diary || []).forEach(function (e) { add('사역 다이어리', e.date, e.title, (e.cat || '') + ' ' + (e.note || ''), 'diary'); });
  (db.minutes || []).forEach(function (m) {
    add('교육자 회의록', m.date, (m.kind || '회의') + (m.place ? ' · ' + m.place : ''), (m.content || '') + ' ' + (m.decision || '') + ' ' + (m.attendees || []).map(function (a) { return a.name; }).join(' '), 'minutes');
  });
  (db.events || []).forEach(function (e) { add('교회 일정', e.date, e.title, (e.time || '') + ' ' + (e.note || ''), 'calendar'); });
  (db.visits || []).forEach(function (v) { add('성도 심방', v.date, v.name + ' · ' + (VTYPE[v.type] || ''), (v.content || '') + ' ' + (v.prayer || ''), 'visit'); });
  (db.studyNotes || []).forEach(function (n) { add('나눔 기록', n.week || '', n.name, n.text, 'study'); });
  (db.newcomers || []).forEach(function (n) { add('방문 카드', n.date, (n.kind || '') + ' ' + (n.name || ''), [n.service, n.time, n.phone, n.leader, n.note].join(' '), 'newcomer'); });
  Object.keys(db.studies || {}).forEach(function (k) {
    var s = db.studies[k]; add('주간 바이블 스터디', k, s.chapter || '주간 바이블 스터디', [s.chapterSum, s.questions, s.summary].join(' '), 'study');
  });
  (calData().events || []).forEach(function (e) { add('담임 목사 스케줄', e.date, e.title, (e.time || '') + ' ' + (e.loc || ''), 'schedule'); });
  (PLAN2027.entries || []).forEach(function (e) {
    if (e['예배종류'] === '새벽' || !e['제목']) return;
    add('2027 설교 계획 · ' + e['예배종류'], e['날짜'], e['제목'], [e['본문'], e['강해']].filter(Boolean).join(' '), 'calendar');
  });
  if (isAdmin()) Object.keys(db.plan || {}).forEach(function (k) {
    var p = db.plan[k] || {};
    [['sunTheme', '주일 주제'], ['sunTitle', '주일 제목'], ['sunScripture', '주일 본문'], ['wedScripture', '수요 강해 본문'], ['wedTitle', '수요 강해 제목'], ['friScripture', '금요 강해 본문'], ['friTitle', '금요 강해 제목']].forEach(function (f) {
      if (p[f[0]]) add('2027 설교 계획 · ' + f[1], k, p[f[0]], '', 'plan');
    });
  });
  out.sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
  return out;
}

function searchResHTML() {
  var q = state.q || '', d = state.qDate || '';
  if (!q && !d) return '<div class="empty"><b>검색어나 날짜를 넣어 주세요</b>지워지지 않은 지난 기록(회의록 · 교회 일정 · 심방 · 나눔 기록 · 방문 카드 · 설교 계획 · 목회 스케줄)을 여기서 찾습니다.</div>';
  var res = searchAll(q, d);
  if (!res.length) return '<div class="empty"><b>찾은 기록이 없습니다</b>다른 검색어나 날짜로 찾아보세요.</div>';
  var html = '<div class="sec-h"><h2>찾은 기록</h2><span class="sec-sub">' + res.length + '건</span></div><div class="card">';
  res.slice(0, 120).forEach(function (r) {
    html += '<button type="button" class="menu-item" data-go="' + r.go + '" style="padding:10px 2px"><span class="mi-txt"><span class="chip line" style="margin-bottom:3px">' + esc(r.type) + '</span>'
      + '<b>' + esc(r.title) + '</b><small>' + esc(mdLabel(r.date) + ' (' + WD_S[wdOf(r.date)] + ')') + (r.sub ? ' · ' + esc(r.sub.slice(0, 70)) : '') + '</small></span><span class="mi-arrow">›</span></button>';
  });
  html += '</div>';
  return html;
}

function vSearch() {
  var html = '<section class="page">' + pageHead('SEARCH · 찾기', '지난 기록 찾기', '일정과 일지는 앞으로 한 달치만 보여 드립니다. 지난 기록은 지워지지 않고 여기서 날짜 · 검색어로 찾습니다.');
  html += '<div class="page-body">';
  html += '<div class="card"><div class="form-two"><div class="form-row"><label for="qSearch">검색어</label><input type="text" id="qSearch" value="' + esc(state.q || '') + '" placeholder="설교 · 이름 · 내용"></div>'
    + '<div class="form-row"><label for="qDate">날짜</label><input type="date" id="qDate" value="' + esc(state.qDate || '') + '"></div></div>'
    + '<div class="btnrow" style="margin-top:10px"><button type="button" class="btn line" data-act="search-clear">비우기</button></div></div>';
  html += '<div id="searchRes">' + searchResHTML() + '</div>';
  html += '</div></section>';
  return html;
}

/* =====================================================================
   묶음 화면 — 세그먼트로 한 탭 안에서 오갑니다 (2026-12-27 목사님 지시)
   · 예배: 예배 담당자 | 예배 준비 | 예배 설교자
   · 사역 미팅: 교육자 회의록 | 교회 기도제목
   · MINISTRY REPORT: 사역자 주간 보고 | 성도 심방 | 방문 카드
   · 교회 일정: 교회 일정 | 담임 목사 목회 스케줄
   ===================================================================== */
function segBar(label, items) {
  return '<div class="seg" role="tablist" aria-label="' + esc(label) + '">' + items.map(function (it) {
    return '<button type="button" class="seg-btn' + (it.on ? ' on' : '') + '" role="tab" aria-selected="' + (it.on ? 'true' : 'false') + '" data-go="' + it.go + '">' + esc(it.t) + '</button>';
  }).join('') + '</div>';
}

/* =====================================================================
   주일 헌금 명단 — 홈페이지 서버(gvchurch.kr · data:offerings)와 바로 연동 (2027-01-02 목사님 지시)
   · 이 화면은 박재용 목사 · 전자옥 전도사(관리자 포함)만 본다 (canOffering)
   · 저장소는 홈페이지 서버 하나뿐 — Firestore(gd27/gvch-edu-state)에는 남기지 않는다
   · 앱 로그인 코드로 offeringAppLogin 을 불러 받은 offering_only 토큰을 sessionStorage 에만 잠시 둔다
   ===================================================================== */
var OFF = { token: '', loaded: false, loading: false, err: '', days: [], updated: '', busy: false };

function offeringTokenGet() {
  try {
    var o = JSON.parse(sessionStorage.getItem(OFFERING_TOKEN_KEY) || 'null');
    if (o && o.token && (!o.expiresAt || o.expiresAt > Date.now())) return o;
  } catch (e) {}
  return null;
}
function offeringTokenSet(o) { try { sessionStorage.setItem(OFFERING_TOKEN_KEY, JSON.stringify(o)); } catch (e) {} }
function offeringTokenClear() { try { sessionStorage.removeItem(OFFERING_TOKEN_KEY); } catch (e) {} }
function offeringApi(action, payload) {
  var body = {};
  for (var k in (payload || {})) body[k] = payload[k];
  body.action = action;
  return fetch(OFFERING_API, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  }).then(function (r) { return r.json(); });
}
/* 로그인한 코드로 제한 토큰(offering_only)을 미리 받아 둔다 — 코드는 어디에도 남기지 않는다 */
function offeringAppSignIn(who, code) {
  if (!who || !code) return;
  offeringApi('offeringAppLogin', { who: who, code: code }).then(function (r) {
    if (r && r.ok && r.token) {
      offeringTokenSet({ token: r.token, who: r.who, name: r.name, expiresAt: r.expiresAt || 0 });
      OFF.token = r.token; OFF.err = '';
      if (state.ready && state.route === 'offering' && !state.offeringEdit) offeringLoad(true);
    }
  }).catch(function () {});
}
function offeringLoad(force) {
  var tk = offeringTokenGet();
  if (!tk) { OFF.token = ''; OFF.loaded = false; OFF.loading = false; return; }
  if (OFF.loading) return;
  if (!force && OFF.loaded && OFF.token === tk.token) return;
  OFF.token = tk.token; OFF.loading = true; OFF.err = '';
  offeringApi('offering', { token: tk.token }).then(function (r) {
    OFF.loading = false;
    if (!r || !r.ok) {
      if (r && r.code === 'auth') { offeringTokenClear(); OFF.token = ''; OFF.loaded = false; OFF.err = '확인이 풀렸어요. 코드를 다시 넣어 주세요.'; }
      else if (r && r.code === 'forbidden') { offeringTokenClear(); OFF.token = ''; OFF.loaded = false; OFF.err = r.message || '이 계정으로는 헌금 명단을 열 수 없습니다.'; }
      else { OFF.err = (r && r.message) || '헌금 명단을 불러오지 못했습니다.'; }
    } else {
      OFF.days = r.days || []; OFF.updated = r.updated || ''; OFF.loaded = true; OFF.err = '';
    }
    if (state.ready && state.route === 'offering') render();
  }).catch(function () {
    OFF.loading = false;
    OFF.err = '서버에 연결하지 못했습니다. 전화가 인터넷에 연결돼 있는지 확인해 주세요.';
    if (state.ready && state.route === 'offering') render();
  });
}
function offeringDotLabel(iso) {
  var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? (m[1] + '. ' + (+m[2]) + '. ' + (+m[3])) : '';
}
function offeringTitleOf(d) {
  var lb = String((d && d.label) || '').trim() || offeringDotLabel(d && d.date);
  return /주일\s*헌금\s*$/.test(lb) ? lb : (lb + ' 주일 헌금');
}
function offeringLabelFromTitle(title, date) {
  var t = String(title || '').trim().replace(/\s*주일\s*헌금\s*$/, '').trim();
  return t || offeringDotLabel(date);
}
function offeringDefaultTitle(date) { return dateLabelKr(date) + ' 주일 헌금'; }
function offeringWhen(v) {
  if (typeof v === 'number') { try { return fmtWhen(new Date(v).toISOString()); } catch (e) { return ''; } }
  return fmtWhen(v);
}
function offeringNameTokens(names) {
  var out = [];
  (names || []).forEach(function (s) {
    var m = String(s).match(/^([^()]+)\(([^()]+)\)\s*$/);
    if (m) { out.push(m[1].trim()); out.push(m[2].trim()); }
    else out.push(String(s).trim());
  });
  return out.filter(Boolean);
}
function offeringStats(d) {
  var total = 0, uniq = {};
  (d.groups || []).forEach(function (g) { (g.names || []).forEach(function () { total++; }); offeringNameTokens(g.names).forEach(function (t) { uniq[t] = 1; }); });
  return { groups: (d.groups || []).length, total: total, uniq: Object.keys(uniq).length };
}
/* 「구분: 이름, 이름」 한 줄씩 — 홈페이지 관리자 화면과 같은 규칙 */
function parseOfferingText(txt) {
  var lines = String(txt || '').split(/\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  return lines.map(function (l) {
    var i = l.search(/[:：]/);
    var k = i >= 0 ? l.slice(0, i).trim() : l.trim();
    var rest = i >= 0 ? l.slice(i + 1) : '';
    return { k: k, names: rest.split(/[,\u00b7]/).map(function (s) { return s.trim(); }).filter(Boolean) };
  }).filter(function (g) { return g.k && g.names.length; });
}
function offeringTextOf(d) {
  return ((d && d.groups) || []).map(function (g) { return g.k + ': ' + (g.names || []).join(', '); }).join('\n');
}
/* 새 명단의 기본 날짜 — 직전 주일(오늘이 주일이면 오늘), 이미 올렸으면 다음 주일 */
function offeringDefaultDate() {
  var s = addDays(todayISO(), -wdOf(todayISO()));
  var has = (OFF.days || []).some(function (d) { return d && d.date === s; });
  return has ? addDays(s, 7) : s;
}
function offeringDayByDate(date) {
  var l = OFF.days || [];
  for (var i = 0; i < l.length; i++) if (l[i] && l[i].date === date) return l[i];
  return null;
}
function offeringFormErr(msg) { var el = document.getElementById('ofErr'); if (el) el.textContent = msg || ''; }
function offeringOpenForm(mode, date) {
  if (mode === 'new') {
    var dd = date || offeringDefaultDate();
    state.offeringEdit = 'new';
    state.offeringForm = { date: dd, title: offeringDefaultTitle(dd), band: OFFERING_BAND_DEFAULT, text: '' };
  } else {
    var d = offeringDayByDate(date);
    if (!d) return;
    state.offeringEdit = date;
    state.offeringForm = { date: d.date, title: offeringTitleOf(d), band: d.band || OFFERING_BAND_DEFAULT, text: offeringTextOf(d) };
  }
  render();
  var f = document.getElementById('ofForm');
  if (f && f.scrollIntoView) window.scrollTo(0, Math.max(0, f.getBoundingClientRect().top + window.scrollY - 70));
}

function offeringUnlockHTML() {
  var isAdm = isAdmin();
  return '<section class="card of-unlock">'
    + '<h3>헌금 명단 열기</h3>'
    + '<p>' + (isAdm ? '관리자 비밀번호를' : '내 코드를') + ' 한 번 넣어 주세요. 홈페이지 교회 자료실 「주일 헌금 내역」과 같은 명단입니다.</p>'
    + (OFF.err ? '<p class="of-err" role="alert">' + esc(OFF.err) + '</p>' : '')
    + '<div class="form-row"><label for="ofCode">' + (isAdm ? '관리자 비밀번호' : '내 코드') + '</label>'
    + '<input type="password" id="ofCode" class="of-code" inputmode="numeric" maxlength="12" placeholder="' + (isAdm ? '비밀번호' : '코드') + '" autocomplete="off"></div>'
    + '<div class="sheet-actions"><button type="button" class="btn teal" data-act="of-unlock">열기</button></div>'
    + '</section>';
}
function offeringFormHTML() {
  var f = state.offeringForm || {};
  var isNew = state.offeringEdit === 'new';
  return '<section class="card of-form" id="ofForm">'
    + '<div class="of-form-head"><h3>' + (isNew ? '새 헌금 명단 올리기' : '헌금 명단 고치기') + '</h3>'
    + '<p>저장하면 홈페이지 교회 자료실 「주일 헌금 내역」에 바로 올라갑니다. <b>금액은 적지 않고 구분과 성명만</b> 적습니다.</p></div>'
    + '<div class="form-row"><label for="ofDate">주일 날짜</label><input type="date" id="ofDate" value="' + esc(f.date || '') + '"></div>'
    + '<div class="form-row"><label for="ofTitle">제목</label><input type="text" id="ofTitle" value="' + esc(f.title || '') + '" placeholder="예: 2027년 1월 3일 주일 헌금"></div>'
    + '<div class="form-row"><label for="ofBand">띠 문구</label><input type="text" id="ofBand" value="' + esc(f.band || OFFERING_BAND_DEFAULT) + '" placeholder="' + OFFERING_BAND_DEFAULT + '"></div>'
    + '<div class="form-row"><label for="ofText">헌금 구분 · 성명 <span class="of-hint">한 줄에 「구분: 이름, 이름」</span></label>'
    + '<textarea id="ofText" rows="8" placeholder="주일헌금: 박재용, 전자옥, 김성미&#10;십일조: 박재용(전자옥)&#10;감사헌금: 박재용">' + esc(f.text || '') + '</textarea></div>'
    + '<div class="sheet-actions of-form-acts"><button type="button" class="btn line" data-act="of-cancel">취소</button><button type="button" class="btn teal" data-act="of-save">저장</button></div>'
    + '<p class="of-err" id="ofErr" role="alert"></p>'
    + '</section>';
}
function offeringBody() {
  if (!canOffering()) return '';
  var tk = offeringTokenGet();
  if (!tk) return offeringUnlockHTML();
  if (!OFF.loaded || OFF.token !== tk.token) {
    if (OFF.err && !OFF.loading) {
      return '<section class="card of-unlock"><h3>헌금 명단</h3><p class="of-err" role="alert">' + esc(OFF.err) + '</p>'
        + '<div class="sheet-actions"><button type="button" class="btn teal" data-act="of-retry">다시 불러오기</button></div></section>';
    }
    offeringLoad();
    return '<section class="card of-unlock"><p class="of-loading">헌금 명단을 불러오는 중…</p></section>';
  }
  var days = OFF.days || [];
  var years = [];
  days.forEach(function (d) { var y = String((d && d.date) || '').slice(0, 4); if (y && years.indexOf(y) < 0) years.push(y); });
  years.sort(function (a, b) { return a < b ? 1 : -1; });
  if (!state.offeringYear) state.offeringYear = years[0] || 'all';
  if (state.offeringYear !== 'all' && years.indexOf(state.offeringYear) < 0) state.offeringYear = years[0] || 'all';
  var yv = state.offeringYear;
  var list = days.filter(function (d) { return yv === 'all' || String((d && d.date) || '').slice(0, 4) === yv; });
  var curD = offeringDayByDate(state.offeringSel);
  if (!curD) curD = list[0] || days[0] || null;
  if (curD) state.offeringSel = curD.date;

  var html = '';
  if (state.offeringEdit) html += offeringFormHTML();

  html += '<div class="of-tools"><div class="chiprow of-years" role="tablist" aria-label="연도">'
    + '<button type="button" class="chip line of-chip' + (yv === 'all' ? ' on' : '') + '" data-act="of-year" data-id="all">전체</button>'
    + years.map(function (y) { return '<button type="button" class="chip line of-chip' + (yv === y ? ' on' : '') + '" data-act="of-year" data-id="' + esc(y) + '">' + esc(y) + '년</button>'; }).join('')
    + '</div><button type="button" class="btn teal sm of-new" data-act="of-new">+ 새 헌금 명단 올리기</button></div>';

  html += '<div class="card of-list" aria-label="주일 헌금 명단 목록">';
  if (!list.length) {
    html += '<p class="empty"><b>이 해에는 올린 헌금 명단이 없습니다.</b>「새 헌금 명단 올리기」를 눌러 주일 명단을 적어 주세요.</p>';
  } else {
    html += list.map(function (d) {
      var st = offeringStats(d);
      var dd = String(d.date || '').slice(5).replace('-', '/');
      return '<button type="button" class="of-row' + (curD && d.date === curD.date ? ' on' : '') + '" data-act="of-sel" data-id="' + esc(d.date) + '">'
        + '<span class="of-row-date"><b>' + esc(dd.split('/')[1] || dd) + '</b><small>' + esc((+String(d.date).slice(5, 7)) + '월') + '</small></span>'
        + '<span class="of-row-main"><b>' + esc(offeringTitleOf(d)) + '</b><small>헌금 구분 ' + st.groups + ' · 이름 ' + st.total + '명' + (d.by ? ' · ' + esc(d.by) : '') + '</small></span>'
        + '<span class="of-row-go" aria-hidden="true">›</span></button>';
    }).join('');
  }
  html += '</div>';

  if (curD) {
    var st2 = offeringStats(curD);
    html += '<section class="card of-detail" aria-live="polite">'
      + '<p class="of-band">' + esc(curD.band || OFFERING_BAND_DEFAULT) + '</p>'
      + '<h3 class="of-title">' + esc(offeringTitleOf(curD)) + '</h3>'
      + '<p class="of-sub">헌금 구분 ' + st2.groups + ' · 이름(연인원) ' + st2.total + ' · 중복 제외 ' + st2.uniq + '</p>'
      + '<div class="of-stats"><div class="of-stat"><b>' + st2.groups + '</b><span>헌금 구분</span></div><div class="of-stat"><b>' + st2.total + '</b><span>이름 수(연인원)</span></div><div class="of-stat"><b>' + st2.uniq + '</b><span>중복 제외</span></div></div>'
      + '<ul class="of-groups">' + (curD.groups || []).map(function (g) {
        return '<li class="of-g"><h4>' + esc(g.k) + '<small>' + (g.names || []).length + '명</small></h4>'
          + '<p class="of-names">' + (g.names || []).map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') + '</p></li>';
      }).join('') + '</ul>'
      + (curD.by || curD.updatedAt ? '<p class="of-meta">입력 — ' + esc(curD.by || '') + (curD.updatedAt ? ' · ' + esc(offeringWhen(curD.updatedAt)) : '') + '</p>' : '')
      + '<div class="btnrow of-acts"><button type="button" class="btn line sm" data-act="of-edit" data-id="' + esc(curD.date) + '">수정</button><button type="button" class="btn danger sm" data-act="of-del" data-id="' + esc(curD.date) + '">삭제</button></div>'
      + '<p class="note of-note">※ 주보 「향기로운 예물」에는 금액 없이 성명만 적힙니다. 합계·인원수는 적힌 이름을 세어 계산한 값입니다. 여기서 저장하면 홈페이지 교회 자료실 「주일 헌금 내역」에 바로 올라갑니다.</p>'
      + '</section>';
  }
  html += '<p class="note">최신 주일 — ' + esc(OFF.updated ? offeringDotLabel(OFF.updated) : '') + ' · 홈페이지(gvchurch.kr) 「주일 헌금 내역」과 같은 내용입니다.</p>';
  return html;
}

function vWorshipTab() {
  var r = state.route;
  var view = r === 'check' ? 'check' : (r === 'assign' ? 'assign' : (r === 'offering' ? 'offering' : 'worship'));
  if (view === 'offering' && !canOffering()) { state.route = 'cover'; return vCover(); }
  var bm = boardMonthCur();
  var wm = woMonthCur();
  var bmTitle = (+bm.slice(5, 7)) + '월 예배 설교자';
  var wmTitle = (+wm.slice(5, 7)) + '월 예배 담당';
  var kick = view === 'offering' ? 'WORSHIP · 헌금 명단' : (view === 'assign' ? 'WORSHIP · 예배 설교자' : (view === 'worship' ? 'WORSHIP · 예배 담당자' : 'WORSHIP · 예배'));
  var title = view === 'offering' ? '헌금 명단' : (view === 'assign' ? bmTitle : (view === 'worship' ? wmTitle : '예배'));
  var lead = view === 'offering' ? '주일 헌금 명단을 홈페이지 「주일 헌금 내역」과 같은 형식으로 적습니다. 저장하면 gvchurch.kr 교회 자료실에 바로 올라갑니다. 금액은 적지 않고 구분과 성명만 적습니다.'
    : view === 'check' ? '예배 전에 항목을 하나씩 확인하고 눌러 두면, 누가 언제 확인했는지 남습니다. 체크와 비고는 박재용 목사가 맡습니다.'
    : view === 'assign' ? '월별 다이어리 — 주일 예배 · 꿈이있는 예배 · 새벽 예배의 설교를 한 달 주차별로 봅니다. 주일 예배 아래에는 그 주 주보의 예배 순서를, 맨 뒤에는 새벽 예배를 보여 줍니다. 설교 제목 · 본문 · 설교자는 2027 설교 계획에서 날짜로 자동으로 채워집니다.'
    : '한 달(4주 · 5주 있는 달은 5주) 주차별 표 — 주일 예배의 기도 · UUPG · 헌금 위원 · 강단물 · 주방 담당 · 설거지 · 청소를 한눈에 봅니다.';
  var html = '<section class="page">' + pageHead(kick, title, lead);
  html += '<div class="page-body">';
  var segs = [
    { go: 'worship', t: '예배 담당자', on: view === 'worship' },
    { go: 'check', t: '예배 준비', on: view === 'check' },
    { go: 'assign', t: '예배 설교자', on: view === 'assign' }
  ];
  if (canOffering()) segs.push({ go: 'offering', t: '헌금 명단', on: view === 'offering' });
  html += segBar('예배 안 메뉴', segs);
  html += view === 'check' ? checkBody() : (view === 'assign' ? assignBody() : (view === 'offering' ? offeringBody() : worshipBody()));
  html += '</div></section>';
  return html;
}

function vMinistryTab() {
  var r = state.route;
  var view = r === 'visit' ? 'visit' : (r === 'newcomer' ? 'newcomer' : (r === 'newreg' ? 'newreg' : 'report'));
  var head = view === 'visit' ? ['MINISTRY REPORT · 성도 심방', '성도 심방', '한 주마다 성도별로 심방을 배정받고, 전화 · 대면 · 문자·카톡 심방을 보고합니다.']
    : view === 'newcomer' ? ['MINISTRY REPORT · 방문 카드', '방문 카드', '새로 오신 분의 방문 카드를 남깁니다.']
    : view === 'newreg' ? ['MINISTRY REPORT · 새신자 등록', '새신자 등록', '새신자 등록 화면입니다.']
    : ['MINISTRY REPORT · 사역자 주간 보고', '사역자 주간 보고', '한 주(주일~토요일) 동안 다섯 교역자의 성도 심방 보고입니다. 이름 카드를 눌러 열고, 내 이름 카드에서 심방을 기록하고 보고를 제출합니다.'];
  var html = '<section class="page">' + pageHead(head[0], head[1], head[2]);
  html += '<div class="page-body">';
  html += segBar('MINISTRY REPORT 안 메뉴', [
    { go: 'report', t: '사역자 주간 보고', on: view === 'report' },
    { go: 'visit', t: '성도 심방', on: view === 'visit' },
    { go: 'newcomer', t: '방문 카드', on: view === 'newcomer' },
    { go: 'newreg', t: '새신자 등록', on: view === 'newreg' }
  ]);
  html += view === 'visit' ? visitBody() : (view === 'newcomer' ? newcomerBody() : (view === 'newreg' ? newregBody() : reportBody()));
  html += '</div></section>';
  return html;
}

/* 새신자 등록 탭 (2026-12-27 08:26 · 08:29 지시 — 카운터 · 누르면 누가 어떻게 왔는지 기록) */
function newregBody() { return visitorBody('new'); }

function vMeetingTab() {
  var isPrayer = state.route === 'prayer';
  var html = '<section class="page">' + (isPrayer
    ? pageHead('MINISTRY MEETING · 교회 기도제목', '사역 미팅', '이번 주 주보의 기도제목과 우리 교회가 함께 기도할 제목입니다.')
    : pageHead('MINISTRY MEETING · 교육자 회의록', '사역 미팅', '교육자 회의의 날짜·참석·내용·의결을 다이어리처럼 남깁니다. 교회 기도제목과 함께 사역 미팅 한곳에서 봅니다.'));
  html += '<div class="page-body">';
  html += segBar('사역 미팅 안 메뉴', [
    { go: 'minutes', t: '교육자 회의록', on: !isPrayer },
    { go: 'prayer', t: '교회 기도제목', on: isPrayer }
  ]);
  html += isPrayer ? prayerBody() : minutesBody();
  html += '</div></section>';
  return html;
}

function vCalendarTab() {
  var isSch = state.route === 'schedule';
  var html = '<section class="page">' + (isSch
    ? pageHead('CHURCH CALENDAR · 담임 목사 목회 스케줄', '담임 목사 목회 스케줄', '2027년 담임 목사 목회 스케줄 — 2027-목회스케줄.json에서 달별로 봅니다. 「교회 일정」 탭과 같은 달을 보여 줍니다.')
    : pageHead('CHURCH CALENDAR · 교회 일정', '교회 일정', '교회력 절기와 주일·꿈이있는·수요·금요 철야·새벽 예배, 설교 본문, 교회 일정을 2027 설교 계획과 2027 목회 스케줄에서 달력에 채워 보여 줍니다. 옆에 담임 목사 스케줄이 함께 있습니다.'));
  html += '<div class="page-body">';
  html += segBar('교회 일정 안 메뉴', [
    { go: 'calendar', t: '교회 일정', on: !isSch },
    { go: 'schedule', t: '담임 목사 목회 스케줄', on: isSch }
  ]);
  html += isSch ? scheduleBody() : calendarBody();
  html += '</div></section>';
  return html;
}

/* =====================================================================
   라우터 · 렌더
   ===================================================================== */
var VIEWS = {
  cover: vCover,
  worship: vWorshipTab, check: vWorshipTab, assign: vWorshipTab, offering: vWorshipTab,
  report: vMinistryTab, visit: vMinistryTab, newcomer: vMinistryTab, newreg: vMinistryTab,
  minutes: vMeetingTab, prayer: vMeetingTab,
  calendar: vCalendarTab, schedule: vCalendarTab,
  diary: vDiary, staff: vStaff, jubo: vJubo, uupg: vUupg,
  more: vMore, admin: vAdmin, dept: vDept, study: vStudy, plan: vPlan, search: vSearch
};
function render() {
  if (!session()) { showLogin(); return; }
  var s = session();
  var nm = document.getElementById('tbMeName');
  if (nm) nm.textContent = s.kind === 'admin' ? '관리자' : s.name;
  /* 헌금 명단은 박재용 목사 · 전자옥 전도사(관리자 포함)만 — 해시로 바로 들어와도 열리지 않는다 */
  if (state.route === 'offering' && !canOffering()) state.route = 'cover';
  var fn = VIEWS[state.route] || vCover;
  main.innerHTML = fn();
  /* 사역 다이어리 탭은 관리자에게만 보임 (2026-12-27 09:06 지시) */
  var dTab = document.querySelector('#tabbar .tab[data-go="diary"]');
  if (dTab) dTab.hidden = !isAdmin();
  var active = state.route;
  document.body.classList.toggle('route-cover', active === 'cover');
  var tabOf = { cover: 'cover', worship: 'worship', check: 'worship', assign: 'worship', offering: 'worship',
    diary: 'diary', visit: 'visit', report: 'visit', newcomer: 'visit', newreg: 'visit' };
  var tab = tabOf[active] || 'more';
  document.querySelectorAll('#tabbar .tab').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-go') === tab); });
  document.title = (active === 'cover' ? '표지' : (document.querySelector('.page-head h1') ? document.querySelector('.page-head h1').textContent : '')) + ' · 글로벌비전교회 교육자 사역 앱';
}
function navigate(r) {
  var h = '#/' + r;
  if (location.hash !== h) location.hash = h;
  else { state.route = r; render(); window.scrollTo(0, 0); }
}

/* =====================================================================
   이벤트 (위임)
   ===================================================================== */
function onClick(ev) {
  if (!session()) return;
  var t;
  var goEl = ev.target.closest('[data-go]');
  if (goEl && main.contains(goEl)) { navigate(goEl.getAttribute('data-go')); return; }
  var wk = ev.target.closest('[data-wk]');
  if (wk) { var d = +wk.getAttribute('data-wk'); state.week = d === 0 ? weekStart(todayISO()) : addDays(state.week, d * 7); state.uupgOpen = false; render(); window.scrollTo(0, 0); return; }
  var mo = ev.target.closest('[data-mo]');
  if (mo) { var dm = +mo.getAttribute('data-mo'); state.month = dm === 0 ? thisMonth() : addMonths(state.month, dm); render(); return; }
  var pmo = ev.target.closest('[data-pmo]');
  if (pmo) { var dpm = +pmo.getAttribute('data-pmo'); var cur = state.planMonth || '2027-01'; var nxt = dpm === 0 ? '2027-01' : addMonths(cur, dpm); if (nxt >= '2027-01' && nxt <= '2027-12') state.planMonth = nxt; render(); return; }
  var dy = ev.target.closest('[data-day]');
  if (dy) { var dd = +dy.getAttribute('data-day'); state.checkDate = dd === 0 ? todayISO() : addDays(state.checkDate, dd); render(); return; }
  var act = ev.target.closest('[data-act]');
  if (!act) return;
  var a = act.getAttribute('data-act'); var id = act.getAttribute('data-id');
  var db = Store.get();
  if (a === 'close-sheet') { closeSheet(); return; }
  if (a === 'logout') { logout(); return; }
  if (a === 'who') { state.visitWho = id; render(); window.scrollTo(0, 0); return; }
  if (a === 'rep-toggle') { state.reportOpen = (state.reportOpen === id) ? '' : id; render(); return; }
  if (a === 'uupg-toggle') { state.uupgOpen = !state.uupgOpen; render(); return; }
  if (a === 'search-clear') { state.q = ''; state.qDate = ''; render(); return; }
  if (a === 'plan2027-mo') {
    var curPM = state.plan2027Month || '2027-01';
    var nxtPM = addMonths(curPM, +id);
    if (nxtPM >= '2027-01' && nxtPM <= '2027-12') {
      state.plan2027Month = nxtPM;
      state.coverPlanOpen = true;
      render();
      var cpEl = document.getElementById('coverPlan');
      if (cpEl) window.scrollTo(0, Math.max(0, cpEl.getBoundingClientRect().top + window.scrollY - 64));
    }
    return;
  }
  if (a === 'plan2027-dawn') {
    state.coverPlanDawn = !state.coverPlanDawn;
    state.coverPlanOpen = true;
    render();
    var cpElD = document.getElementById('coverPlan');
    if (cpElD) window.scrollTo(0, Math.max(0, cpElD.getBoundingClientRect().top + window.scrollY - 64));
    return;
  }
  if (a === 'plan2027-filter') {
    state.plan2027Filter = id || 'all';
    render();
    return;
  }
  if (a === 'plan2027-scope') {
    state.plan2027Scope = id === 'year' ? 'year' : 'month';
    render();
    return;
  }
  /* 예배 설교자 다이어리 — 월 선택 · 지난 주/다음 주 */
  if (a === 'board-mo') { state.boardMonth = id; render(); window.scrollTo(0, 0); return; }
  if (a === 'board-step') {
    var bi = boardMonths().indexOf(boardMonthCur());
    var ni = Math.min(boardMonths().length - 1, Math.max(0, bi + (+id)));
    state.boardMonth = boardMonths()[ni];
    render(); window.scrollTo(0, 0); return;
  }
  /* 예배 담당자 — 월 이동 (2026-12-27 14:15~14:21 지시) */
  if (a === 'wo-step') {
    var wi = WO_MONTHS.indexOf(woMonthCur());
    var wn = Math.min(WO_MONTHS.length - 1, Math.max(0, wi + (+id)));
    state.woMonth = WO_MONTHS[wn];
    render(); window.scrollTo(0, 0); return;
  }
  if (a === 'wo-today') {
    state.woMonth = (WO_MONTHS.indexOf(todayISO().slice(0, 7)) >= 0) ? todayISO().slice(0, 7) : WO_MONTHS[0];
    render(); window.scrollTo(0, 0); return;
  }
  if (a === 'board-today') {
    var tw = boardWeekDefault(); state.boardWeek = tw; state.boardMonth = tw.slice(0, 7);
    render(); window.scrollTo(0, 0); return;
  }
  if (a === 'board-wk') {
    var baseW = state.boardWeek || boardWeekDefault();
    var nw = boardWeekClamp(addDays(baseW, (+id) * 7));
    if (!state.boardWeek && (+id) < 0) nw = boardWeekClamp(baseW);
    state.boardWeek = nw; state.boardMonth = nw.slice(0, 7);
    render(); window.scrollTo(0, 0); return;
  }

  if (a === 'chk') {
    if (!canCheck()) { toast('예배 준비 체크는 박재용 목사만 할 수 있습니다'); return; }
    var d = state.checkDate;
    db.checklist[d] = db.checklist[d] || {};
    var cur = db.checklist[d][id] || {};
    var whoC = isAdmin() ? '박재용 목사' : displayName();
    if (chkDone(cur)) { cur.by = ''; cur.at = Store.nowISO(); }          /* 해제 — 비고가 있으면 남긴다 */
    else { cur.by = whoC; cur.at = Store.nowISO(); }
    db.checklist[d][id] = cur;
    Store.save(); render(); return;
  }
  if (a === 'new-visit') {
    var memberId = act.getAttribute('data-member');
    var who = isAdmin() ? (state.visitWho || 'park') : myId();
    var rec = { who: who, week: state.week, date: todayISO(), type: 'call', name: '', memberId: memberId || null };
    if (memberId) { var m = db.members.filter(function (x) { return x.id === memberId; })[0]; if (m) rec.name = m.name; }
    openVisitSheet(rec); return;
  }
  if (a === 'adm-tab') { state.admTab = id; render(); window.scrollTo(0, 0); return; }
  if (a === 'dept-tab') { state.deptId = id; render(); window.scrollTo(0, 0); return; }
  if (a === 'submit-report') {
    var meS = myId(); if (!meS) return;
    var rS = reportRow(state.week, meS);
    if (rS.pending > 0 && !window.confirm('아직 보고하지 않은 성도가 ' + rS.pending + '명 있습니다. 그래도 제출할까요?')) return;
    db.submissions[state.week] = db.submissions[state.week] || {};
    db.submissions[state.week][meS] = { at: Store.nowISO(), by: displayName() };
    Store.save(); render(); toast('이번 주 보고를 제출했어요'); return;
  }
  if (a === 'att') {
    var dept = deptById(state.deptId); if (!dept || !canEditDept(dept)) { toast('이 부서는 담당 교역자만 체크할 수 있습니다'); return; }
    var sid = act.getAttribute('data-student'); var v = act.getAttribute('data-v');
    dept.attendance = dept.attendance || {};
    var day = dept.attendance[state.week] || (dept.attendance[state.week] = { marks: {}, notes: {} });
    day.marks = day.marks || {};
    if (day.marks[sid] === v) { delete day.marks[sid]; if (day.notes) delete day.notes[sid]; }
    else day.marks[sid] = v;
    Store.save(); render(); return;
  }
  if (a === 'dept-teacher-add') {
    var dt = deptById(state.deptId); if (!dt || !canEditDept(dt)) return;
    var tn = document.getElementById('deptTName'); var tr = document.getElementById('deptTRole');
    var tnv = tn ? tn.value.trim() : ''; if (!tnv) { toast('교사 이름을 넣어 주세요'); return; }
    dt.teachers = dt.teachers || []; dt.teachers.push({ name: tnv, role: tr ? tr.value.trim() : '' });
    Store.save(); render(); toast('교사를 더했어요'); return;
  }
  if (a === 'dept-teacher-del') {
    var dt2 = deptById(state.deptId); if (!dt2 || !canEditDept(dt2)) return;
    dt2.teachers.splice(+act.getAttribute('data-idx'), 1); Store.save(); render(); toast('교사를 뺐어요'); return;
  }
  if (a === 'dept-student-add') {
    var ds = deptById(state.deptId); if (!ds || !canEditDept(ds)) return;
    var sn = document.getElementById('deptSName'); var snv = sn ? sn.value.trim() : ''; if (!snv) { toast('학생 이름을 넣어 주세요'); return; }
    ds.students = ds.students || []; ds.students.push({ id: Store.uid('st'), name: snv });
    Store.save(); render(); toast('학생을 더했어요'); return;
  }
  if (a === 'dept-student-del') {
    var ds2 = deptById(state.deptId); if (!ds2 || !canEditDept(ds2)) return;
    var st = (ds2.students || []).filter(function (x) { return x.id === id; })[0]; if (!st) return;
    if (!window.confirm('「' + st.name + '」 학생을 명단에서 뺄까요?')) return;
    ds2.students = ds2.students.filter(function (x) { return x.id !== id; });
    Object.keys(ds2.attendance || {}).forEach(function (k) { var day2 = ds2.attendance[k]; if (day2 && day2.marks) delete day2.marks[id]; if (day2 && day2.notes) delete day2.notes[id]; });
    Store.save(); render(); toast('명단에서 뺐어요'); return;
  }
  if (a === 'add-dept') {
    if (!isAdmin()) return;
    var dh = '<form id="deptForm" autocomplete="off" novalidate><div class="form-row"><label for="dpName">새 부서 이름</label><input type="text" id="dpName" placeholder="예: 유아부"></div>'
      + '<div class="sheet-actions"><button type="button" class="btn line" data-act="close-sheet">취소</button><button type="submit" class="btn teal">추가</button></div></form>';
    openSheet('부서 추가', dh, function (body) {
      body.querySelector('#deptForm').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var nm = body.querySelector('#dpName').value.trim(); if (!nm) { toast('부서 이름을 넣어 주세요'); return; }
        var dbx = Store.get(); var nid = Store.uid('dp');
        dbx.depts.push({ id: nid, name: nm, teacher: '', teachers: [], students: [], attendance: {} });
        state.deptId = nid; Store.save(); closeSheet(); render(); toast('부서를 더했어요');
      });
    });
    return;
  }
  if (a === 'export-do') {
    var chk = document.getElementById('exPhone'); var inc = !!(chk && chk.checked);
    closeSheet(); exportJSON(inc); return;
  }
  if (a === 'edit-visit') {
    var r = db.visits.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    openVisitSheet(r); return;
  }
  if (a === 'del-visit') {
    var rv = db.visits.filter(function (x) { return x.id === id; })[0];
    if (!rv) return;
    if (!(isAdmin() || rv.who === myId())) { toast('내가 쓴 보고만 지울 수 있어요'); return; }
    if (!window.confirm('이 심방 기록을 삭제할까요?')) return;
    db.visits = db.visits.filter(function (x) { return x.id !== id; });
    Store.save(); closeSheet(); render(); toast('삭제했어요'); return;
  }
  if (a === 'add-diary') { if (!isAdmin()) return; openDiarySheet(null); return; }
  if (a === 'edit-diary') { var de = db.diary.filter(function (x) { return x.id === id; })[0]; if (de) openDiarySheet(de); return; }
  if (a === 'del-diary') { if (!isAdmin()) return; if (!window.confirm('이 사역 기록을 삭제할까요?')) return; db.diary = db.diary.filter(function (x) { return x.id !== id; }); Store.save(); closeSheet(); render(); toast('삭제했어요'); return; }
  if (a === 'add-minute') { if (!isAdmin()) return; openMinuteSheet(null); return; }
  if (a === 'edit-minute') { var mn = db.minutes.filter(function (x) { return x.id === id; })[0]; if (mn) openMinuteSheet(mn); return; }
  if (a === 'del-minute') { if (!isAdmin()) return; if (!window.confirm('이 회의록을 삭제할까요?')) return; db.minutes = db.minutes.filter(function (x) { return x.id !== id; }); Store.save(); closeSheet(); render(); toast('삭제했어요'); return; }
  if (a === 'cal-day') { openCalDaySheet(act.getAttribute('data-date')); return; }
  if (a === 'add-event') { if (!isAdmin()) { toast('특별 일정은 관리자(목사님)만 넣을 수 있습니다'); return; } openEventSheet(null, act.getAttribute('data-date') || ''); return; }
  if (a === 'edit-event') { if (!isAdmin()) return; var evt = db.events.filter(function (x) { return x.id === id; })[0]; if (evt) openEventSheet(evt); return; }
  if (a === 'del-event') {
    if (!isAdmin()) return;
    if (!window.confirm('이 특별 일정을 삭제할까요?')) return;
    db.events = db.events.filter(function (x) { return x.id !== id; });
    Store.save(); closeSheet(); render(); toast('삭제했어요'); return;
  }
  if (a === 'add-newcomer') {
    if (!canNewcomer()) { toast('지금은 저장할 수 없습니다'); return; }
    openNewcomerSheet(null, act.getAttribute('data-kind') === '새신자' ? '새신자' : '방문'); return;
  }
  if (a === 'edit-newcomer') { if (!canNewcomer()) { toast('지금은 수정할 수 없습니다'); return; } var nc = db.newcomers.filter(function (x) { return x.id === id; })[0]; if (nc) openNewcomerSheet(nc); return; }
  if (a === 'del-newcomer') { if (!canNewcomer()) { toast('지금은 삭제할 수 없습니다'); return; } if (!window.confirm('이 기록을 삭제할까요?')) return; db.newcomers = db.newcomers.filter(function (x) { return x.id !== id; }); Store.save(); closeSheet(); render(); toast('삭제했어요'); return; }
  if (a === 'add-prayer') { if (!isAdmin()) return; openPrayerSheet(); return; }
  if (a === 'del-prayer') { if (!isAdmin()) return; if (!window.confirm('이 기도제목을 삭제할까요?')) return; db.prayers = db.prayers.filter(function (x) { return x.id !== id; }); Store.save(); render(); toast('삭제했어요'); return; }
  if (a === 'add-member') {
    if (!isAdmin()) return;
    var inp = document.getElementById('memName');
    var phInp = document.getElementById('memPhone');
    var nmv = inp ? inp.value.trim() : '';
    if (!nmv) { toast('성도 이름을 넣어 주세요'); if (inp) inp.focus(); return; }
    db.members.push({ id: Store.uid('mem'), name: nmv, phone: phInp ? phInp.value.trim() : '' });
    Store.save(); render(); toast('성도 명단에 더했어요'); return;
  }
  if (a === 'del-member') {
    if (!isAdmin()) return;
    var mm = db.members.filter(function (x) { return x.id === id; })[0]; if (!mm) return;
    if (!window.confirm('「' + mm.name + '」 님을 성도 명단에서 뺄까요? (배정도 함께 지워집니다)')) return;
    db.members = db.members.filter(function (x) { return x.id !== id; });
    Object.keys(db.assignments).forEach(function (k) { delete db.assignments[k][id]; });
    Store.save(); render(); toast('명단에서 뺐어요'); return;
  }
  if (a === 'fill-prev-assign') {
    if (!isAdmin()) return;
    var prev = db.assignments[addDays(state.week, -7)] || {};
    db.assignments[state.week] = JSON.parse(JSON.stringify(prev));
    Store.save(); render(); toast('지난 주 배정을 그대로 가져왔어요'); return;
  }
  if (a === 'copy-link') {
    var ed = eduById(id); if (!ed) return;
    copyText(linkFor(ed)).then(function (ok) { toast(ok ? ed.name + ' 님 전용 링크를 복사했어요' : '복사하지 못했습니다 — 링크를 길게 눌러 복사해 주세요'); });
    return;
  }
  if (a === 'change-code') { if (!isAdmin()) return; openCodeSheet(id); return; }
  if (a === 'reset-code') {
    if (!isAdmin()) return;
    var e2 = eduById(id); if (!e2) return;
    e2.code = e2.initCode || e2.code; Store.save(); render(); toast(e2.name + ' 님 코드를 처음 코드로 돌렸어요'); return;
  }
  if (a === 'study-edit') { if (!isAdmin()) return; openStudySheet(); return; }
  if (a === 'study-note-new') { openStudyNoteSheet(null); return; }
  if (a === 'edit-study-note') { var sn = (db.studyNotes || []).filter(function (x) { return x.id === id; })[0]; if (sn) openStudyNoteSheet(sn); return; }
  if (a === 'del-study-note') {
    var sn2 = (db.studyNotes || []).filter(function (x) { return x.id === id; })[0]; if (!sn2) return;
    if (!(isAdmin() || sn2.who === myId())) { toast('내가 쓴 나눔만 지울 수 있어요'); return; }
    if (!window.confirm('이 나눔 기록을 삭제할까요?')) return;
    db.studyNotes = db.studyNotes.filter(function (x) { return x.id !== id; });
    Store.save(); closeSheet(); render(); toast('삭제했어요'); return;
  }
  if (a === 'export-json') { openExportSheet(); return; }
  if (a === 'import-json') { pickImport(); return; }
  /* ---------- 주일 헌금 명단 — 홈페이지 서버(data:offerings)와 바로 연동 ---------- */
  if (a === 'of-unlock') {
    if (!canOffering()) return;
    var ofInp = document.getElementById('ofCode');
    var ofCode = ofInp ? String(ofInp.value || '').trim() : '';
    if (!ofCode) { toast('코드를 넣어 주세요'); if (ofInp) ofInp.focus(); return; }
    var ofWho = isAdmin() ? 'admin' : myId();
    offeringApi('offeringAppLogin', { who: ofWho, code: ofCode }).then(function (r) {
      if (!r || !r.ok) {
        OFF.err = (r && r.message) || '맞지 않습니다. 다시 확인해 주세요.';
        if (state.ready && state.route === 'offering') render();
        return;
      }
      offeringTokenSet({ token: r.token, who: r.who, name: r.name, expiresAt: r.expiresAt || 0 });
      OFF.token = r.token; OFF.err = ''; OFF.loaded = false;
      if (state.ready && state.route === 'offering') offeringLoad(true);
    }).catch(function () {
      OFF.err = '서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.';
      if (state.ready && state.route === 'offering') render();
    });
    return;
  }
  if (a === 'of-retry') { OFF.err = ''; offeringLoad(true); render(); return; }
  if (a === 'of-year') { state.offeringYear = id || 'all'; state.offeringSel = ''; state.offeringEdit = ''; render(); return; }
  if (a === 'of-sel') { state.offeringSel = id; state.offeringEdit = ''; state.offeringForm = null; render(); return; }
  if (a === 'of-new') { state.offeringEdit = 'new'; offeringOpenForm('new'); return; }
  if (a === 'of-edit') { offeringOpenForm('edit', id); return; }
  if (a === 'of-cancel') { state.offeringEdit = ''; state.offeringForm = null; render(); return; }
  if (a === 'of-save') {
    if (!canOffering()) return;
    var ofTk = offeringTokenGet();
    if (!ofTk) { OFF.err = '확인이 풀렸어요. 코드를 다시 넣어 주세요.'; state.offeringEdit = ''; render(); return; }
    var ofDate = (document.getElementById('ofDate') || {}).value || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ofDate)) { offeringFormErr('주일 날짜를 넣어 주세요.'); return; }
    var ofTitle = (document.getElementById('ofTitle') || {}).value || '';
    var ofBand = ((document.getElementById('ofBand') || {}).value || '').trim() || OFFERING_BAND_DEFAULT;
    var ofGroups = parseOfferingText((document.getElementById('ofText') || {}).value || '');
    if (!ofGroups.length) { offeringFormErr('「구분: 이름, 이름」 꼴로 한 줄 이상 적어 주세요.'); return; }
    if (OFF.busy) return;
    var ofOld = offeringDayByDate(ofDate);
    var ofDay = { date: ofDate, label: offeringLabelFromTitle(ofTitle, ofDate), band: ofBand, printed: (ofOld && ofOld.printed) || '', groups: ofGroups, src: 'edu-app' };
    OFF.busy = true;
    var ofBtn = act; if (ofBtn) ofBtn.disabled = true;
    offeringApi('offeringDaySave', { token: ofTk.token, day: ofDay }).then(function (r) {
      OFF.busy = false; if (ofBtn) ofBtn.disabled = false;
      if (!r || !r.ok) {
        if (r && r.code === 'auth') { offeringTokenClear(); OFF.token = ''; OFF.loaded = false; OFF.err = '확인이 풀렸어요. 코드를 다시 넣어 주세요.'; state.offeringEdit = ''; render(); return; }
        offeringFormErr((r && r.message) || '저장하지 못했습니다.'); return;
      }
      var saved = r.day || ofDay;
      var found = false;
      OFF.days = (OFF.days || []).map(function (d) { if (d && d.date === saved.date) { found = true; return Object.assign({}, d, saved); } return d; });
      if (!found) OFF.days.push(Object.assign({}, saved));
      OFF.days.sort(function (x, y) { return String(x.date) < String(y.date) ? 1 : -1; });
      OFF.updated = r.updated || OFF.updated; OFF.loaded = true;
      state.offeringSel = saved.date; state.offeringYear = saved.date.slice(0, 4);
      state.offeringEdit = ''; state.offeringForm = null;
      render(); window.scrollTo(0, 0);
      toast('헌금 명단을 홈페이지에 올렸어요');
      offeringLoad(true);
    }).catch(function () {
      OFF.busy = false; if (ofBtn) ofBtn.disabled = false;
      offeringFormErr('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    });
    return;
  }
  if (a === 'of-del') {
    if (!canOffering()) return;
    var derTk = offeringTokenGet();
    if (!derTk) { OFF.loaded = false; render(); return; }
    var delDate = id;
    if (!delDate) return;
    if (!window.confirm(dateLabelKr(delDate) + ' 주일 헌금 명단을 지울까요?\n홈페이지 교회 자료실 「주일 헌금 내역」에서도 함께 지워집니다.')) return;
    offeringApi('offeringDayDelete', { token: derTk.token, date: delDate }).then(function (r) {
      if (!r || !r.ok) {
        if (r && r.code === 'auth') { offeringTokenClear(); OFF.token = ''; OFF.loaded = false; OFF.err = '확인이 풀렸어요. 코드를 다시 넣어 주세요.'; render(); return; }
        toast((r && r.message) || '지우지 못했습니다.'); return;
      }
      OFF.days = (OFF.days || []).filter(function (d) { return d && d.date !== delDate; });
      OFF.updated = r.updated || '';
      if (state.offeringSel === delDate) state.offeringSel = '';
      state.offeringEdit = ''; state.offeringForm = null;
      render();
      toast('헌금 명단을 지웠어요');
      offeringLoad(true);
    }).catch(function () { toast('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'); });
    return;
  }
  if (a === 'export-json') { openExportSheet(); return; }
  if (a === 'reset-db') {
    if (!isAdmin()) return;
    if (!window.confirm('처음 상태로 되돌릴까요? 적어 둔 내용이 모두 지워집니다. 공유 저장에 연결되어 있으면 다른 기기에도 함께 적용됩니다. (먼저 JSON으로 내보내 두세요)')) return;
    Store.reset(function () { return makeDefaultDB(false); });
    state.visitWho = 'park'; render(); toast('처음 상태로 되돌렸어요'); return;
  }
}

function onChange(ev) {
  if (!session()) return;
  var t = ev.target;
  /* 예배 준비 비고 — change(blur) 때 저장. 입력 중 화면을 통째로 다시 그리지 않는다(포커스를 잃지 않게) */
  if (t.hasAttribute && t.hasAttribute('data-chk-note')) {
    if (!canCheck()) { toast('비고는 박재용 목사만 쓸 수 있습니다'); render(); return; }
    var cid = t.getAttribute('data-chk-note');
    var cd = state.checkDate;
    var val = String(t.value || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    var dbc = Store.get();
    dbc.checklist[cd] = dbc.checklist[cd] || {};
    var rr = dbc.checklist[cd][cid] || {};
    var whoN = isAdmin() ? '박재용 목사' : displayName();
    if (val !== (rr.note || '')) {
      rr.note = val; rr.noteBy = whoN; rr.noteAt = Store.nowISO();
      dbc.checklist[cd][cid] = rr;
      Store.save();
      toast(val ? '비고를 저장했어요' : '비고를 지웠어요');
    }
    t.value = val;
    /* 누가 언제 적었는지 — 그 자리 글자만 바꿔 입력칸 포커스를 그대로 둔다 */
    var metaEl = document.querySelector('[data-chk-note-meta="' + cid + '"]');
    if (metaEl) {
      var mt = rr.note ? chkNoteMeta(rr) : '';
      metaEl.textContent = mt;
      if (mt) metaEl.removeAttribute('hidden'); else metaEl.setAttribute('hidden', '');
    }
    return;
  }
  /* 헌금 명단 — 주일 날짜를 바꾸면 제목도 따라 바꾼다(제목을 손대지 않았거나 날짜 꼴 그대로일 때만) */
  if (t && t.id === 'ofDate') {
    var ofT = document.getElementById('ofTitle');
    if (ofT && t.value) {
      var curT = String(ofT.value || '').trim();
      if (!curT || /^\d{4}년 \d{1,2}월 \d{1,2}일 주일 헌금$/.test(curT) || /^\d{4}\. \d{1,2}\. \d{1,2} 주일 헌금$/.test(curT)) ofT.value = offeringDefaultTitle(t.value);
    }
    return;
  }
  /* 예배 담당자 — 달 선택 */
  if (t.hasAttribute && t.hasAttribute('data-wo-month') && t.tagName === 'SELECT') {
    if (WO_MONTHS.indexOf(t.value) >= 0) state.woMonth = t.value;
    render(); window.scrollTo(0, 0); return;
  }
  /* 예배 설교자 다이어리 — 칸 저장 (권한: 꿈이있는 예배는 교육자 모두, 주일 예배는 전자옥 전도사 · 박재용 목사 · 관리자) */
  if (t.hasAttribute && t.hasAttribute('data-bd-field')) {
    var bsvc = t.getAttribute('data-bd-svc');
    var bw = t.getAttribute('data-week');
    if (!boardCanEditSvc(bsvc)) { toast('이 칸은 수정할 수 없습니다'); render(); return; }
    setRosterVal(boardSvcKey(bsvc, bw), t.getAttribute('data-bd-field'), t.value.trim());
    toast('예배 설교자를 저장했어요');
    /* change(blur) 처리 중에 바로 innerHTML을 갈아 끼우면 Chromium이 오류를 내므로 다음 틱에 다시 그립니다 */
    setTimeout(function () { render(); }, 0);
    return;
  }
  if (t.matches && t.matches('[data-rk]')) {
    if (!canBoardEdit()) { toast('이 칸은 수정할 수 없습니다'); render(); return; }
    setRosterVal(t.getAttribute('data-rk'), t.getAttribute('data-rf'), t.value.trim());
    toast('저장했어요');
    return;
  }
  if (t.classList && t.classList.contains('asg-sel')) {
    if (!isAdmin()) return;
    var m = t.getAttribute('data-member'); var w = state.week;
    var db = Store.get();
    db.assignments[w] = db.assignments[w] || {};
    if (t.value) db.assignments[w][m] = t.value; else delete db.assignments[w][m];
    if (!Object.keys(db.assignments[w]).length) delete db.assignments[w];
    Store.save(); toast('배정을 저장했어요'); render(); return;
  }
  if (t.hasAttribute && t.hasAttribute('data-pk')) {
    if (!isAdmin()) return;
    setPlanVal(t.getAttribute('data-pk'), t.getAttribute('data-pf'), t.value.trim());
    toast('2027 설교 계획을 저장했어요'); return;
  }
  if (t.hasAttribute && t.hasAttribute('data-attnote')) {
    var dept2 = deptById(state.deptId); if (!dept2 || !canEditDept(dept2)) return;
    var day3 = (dept2.attendance || {})[state.week]; if (!day3) return;
    day3.notes = day3.notes || {};
    if (t.value.trim()) day3.notes[t.getAttribute('data-attnote')] = t.value.trim(); else delete day3.notes[t.getAttribute('data-attnote')];
    Store.save(); toast('결석 사유를 저장했어요'); return;
  }
  if (t.hasAttribute && t.hasAttribute('data-memphone')) {
    if (!isAdmin()) return;
    var dbm = Store.get(); var mid = t.getAttribute('data-memphone');
    var mm = dbm.members.filter(function (x) { return x.id === mid; })[0]; if (!mm) return;
    mm.phone = t.value.trim(); Store.save(); toast('전화번호를 저장했어요'); return;
  }
  if (t.classList && t.classList.contains('dept-teacher-sel')) {
    if (!isAdmin()) return;
    var dd = deptById(t.getAttribute('data-dept')); if (!dd) return;
    dd.teacher = t.value || ''; Store.save(); toast('담당 교역자를 저장했어요'); render(); return;
  }
}

function onInput(ev) {
  if (!session()) return;
  var t = ev.target;
  if (t && (t.id === 'qSearch' || t.id === 'qDate')) {
    if (t.id === 'qSearch') state.q = t.value || ''; else state.qDate = t.value || '';
    var sr = document.getElementById('searchRes');
    if (sr) sr.innerHTML = searchResHTML();
    return;
  }
  if (t && t.id === 'memSearch') {
    state.memberQuery = t.value || '';
    var box = document.getElementById('memList');
    if (box) box.innerHTML = memListHTML();
  }
}

/* 다른 기기의 변화(공유 저장 onSnapshot)가 와서 db가 바뀌면 화면을 다시 그린다.
   단, 입력칸에 커서가 있으면(타이핑 중) 미루었다가 포커스가 빠질 때 그린다. */
function updateSyncLine() {
  var st = (Store.syncState && Store.syncState()) || { state: 'local' };
  var txt = (Store.syncLineText && Store.syncLineText()) || '';
  document.querySelectorAll('[data-sync]').forEach(function (el) {
    el.setAttribute('data-state', st.state);
    el.className = 'sync-line st-' + st.state;
    var sp = el.querySelector('span');
    if (sp) sp.textContent = txt;
  });
}
function onRemoteUpdate() {
  if (!state.ready) {
    refreshWhoGridIfChanged();
    if (!session() && state.pendingLink && tryPendingLink()) enterApp();
    return;
  }
  var ae = document.activeElement;
  if (ae && main && main.contains(ae) && ae.matches && ae.matches('input, textarea, select')) { state.remotePending = true; return; }
  render();
}
function flushRemoteUpdate() {
  if (!state.remotePending) return;
  setTimeout(function () {
    var ae = document.activeElement;
    if (ae && main && main.contains(ae) && ae.matches && ae.matches('input, textarea, select')) return;
    state.remotePending = false;
    if (state.ready) render();
  }, 0);
}

/* =====================================================================
   시작
   ===================================================================== */
function boot() {
  loginView = document.getElementById('loginView');
  appView = document.getElementById('appView');
  main = document.getElementById('main');
  sheetWrap = document.getElementById('sheetWrap');
  sheetTitle = document.getElementById('sheetTitle');
  sheetBody = document.getElementById('sheetBody');
  toastEl = document.getElementById('toast');

  Store.init(makeDefaultDB);
  Store.onRemote(onRemoteUpdate);
  Store.onSync(updateSyncLine);
  buildWhoGrid();

  /* 로그인 탭 */
  document.querySelectorAll('.login-tab').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.login-tab').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
      var tab = b.getAttribute('data-ltab');
      document.getElementById('eduForm').hidden = tab !== 'edu';
      document.getElementById('admForm').hidden = tab !== 'adm';
    });
  });
  document.getElementById('eduForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var err = loginEducator(selectedWho(), document.getElementById('eduCode').value);
    document.getElementById('eduErr').textContent = err;
    if (!err) document.getElementById('eduCode').value = '';
  });
  document.getElementById('admForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var err = loginAdmin(document.getElementById('admId').value, document.getElementById('admPw').value);
    document.getElementById('admErr').textContent = err;
    if (!err) { document.getElementById('admId').value = ''; document.getElementById('admPw').value = ''; }
  });

  document.getElementById('tbBrand').addEventListener('click', function () { navigate('cover'); });
  document.getElementById('tbMe').addEventListener('click', function () { navigate('more'); });
  document.getElementById('sheetDim').addEventListener('click', closeSheet);
  document.getElementById('sheetX').addEventListener('click', closeSheet);
  document.querySelectorAll('#tabbar .tab').forEach(function (b) {
    b.addEventListener('click', function () { navigate(b.getAttribute('data-go')); });
  });

  document.addEventListener('click', onClick);
  document.addEventListener('toggle', function (ev) { if (ev.target && ev.target.id === 'coverPlan') state.coverPlanOpen = !!ev.target.open; }, true);
  document.addEventListener('change', onChange);
  document.addEventListener('input', onInput);
  document.addEventListener('focusout', flushRemoteUpdate);
  window.addEventListener('hashchange', function () {
    if (!session()) return;
    state.route = routeFromHash() || 'cover';
    render(); window.scrollTo(0, 0);
  });

  fetch('data/plan-2027.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (d && d.entries && d.entries.length) {
      PLAN2027 = d;
      if (state.ready && state.route === 'cover') render();
    }
  }).catch(function () {});
  handleLinkLogin();
  var s = session();
  if (s && (s.kind === 'admin' || (s.kind === 'edu' && eduById(s.id)))) {
    enterApp();
  } else {
    Store.clearSession();
    showLogin();
  }
  loadLive();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

})();
