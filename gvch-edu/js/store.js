/* =====================================================================
   글로벌비전교회 교육자 사역 앱 — 저장 계층 (store.js)
   ---------------------------------------------------------------------
   ■ 1차본: 이 기기의 localStorage (LocalAdapter) — 지금도 늘 먼저 여기에 저장합니다.
   ■ 2차(2026-12-27): 교회 공유 저장 — Firebase Firestore (gd27-checkin · 무료 Spark · 익명 로그인)
       문서 하나:  gd27/gvch-edu-state
       · 바로 갈 수 있는 이유: 지금 쓰는 규칙(gd27-firestore · firestore-rules-20261226)의
         `match /gd27/{docId} { allow read, write: if request.auth != null; }` 로 통과합니다(규칙 고침 없음).
         gd27 앱은 gd27 컬렉션에서 `ev_` 로 시작하는 문서와 `app` 문서만 읽으므로 이 문서는 무시합니다.
       · bible2027 · goldenbell · gd27/ev_* 경로는 건드리지 않습니다.
   ■ 동작
       ① localStorage에 먼저 저장(오프라인 유지) ② 열릴 때 Firestore 문서를 읽어 합치고(3-way 병합)
       ③ 바뀐 키만 Firestore로 올리고 ④ onSnapshot 으로 다른 기기의 변화를 받아 화면을 다시 그립니다.
       · 충돌: 예배 준비 체크·비고는 항목(날짜+항목 id)마다 `at`(체크) / `noteAt`(비고) 이 더 늦은 쪽이 이깁니다.
       · 그 밖의 자료: 마지막으로 서버와 맞춘 상태(shadow)를 기준으로 바뀐 쪽만 반영합니다.
       · 연결이 안 되면 지금처럼 이 기기에만 조용히 저장합니다(상태 줄: 「오프라인 — 이 기기에만 저장」).
   ■ app.js 는 localStorage를 직접 만지지 않고 EduStore만 씁니다.
   ===================================================================== */
window.EduStore = (function () {
  'use strict';

  var KEY = 'gvch-edu-v1';            // 앱 자료 (JSON 한 덩어리)
  var SESSION_KEY = 'gvch-edu-session-v1';
  var LIVE_KEY = 'gvch-edu-live-v1';  // 웹주보·UUPG 마지막 사본 (오프라인용)
  var SHADOW_KEY = 'gvch-edu-shadow-v1';   // 마지막으로 서버와 맞춘 상태 (병합 기준)

  var SYNC_DOC = 'gd27/gvch-edu-state';    // 공유 저장 문서 (교회 Firestore · gd27-checkin)

  /* 2027-01-02 목사님 지시 — 사임한 전도사(주보 2027-01-03 공지)의 출입을 막는다.
     · 교역자 목록 · 기기에 남은 로그인 세션 · 공유 저장(서버)에 남은 옛 이름을 모두 걸러 낸다.
       (id 'shin' · 코드 '2469' — 서버에서 되돌아와도 다시 걸러 내고, 걸러 낸 목록을 서버로 올린다) */
  var BLOCKED_EDU_ID = { shin: 1 };
  var BLOCKED_EDU_CODE = { '2469': 1 };
  function eduBlocked(e) { return !!(e && (BLOCKED_EDU_ID[e.id] || BLOCKED_EDU_CODE[String(e.code || '').trim()])); }
  /* 교역자 목록에서 막을 사람을 뺀다 — 뺀 것이 있으면 true */
  function scrubEducators(d) {
    if (!d || !Array.isArray(d.educators)) return false;
    var kept = d.educators.filter(function (e) { return !eduBlocked(e); });
    if (kept.length === d.educators.length) return false;
    d.educators = kept;
    return true;
  }

  var db = null;
  var shadow = null;                  // 서버와 맞춘 상태 (없으면 첫 연결)
  var remoteFns = [];                 // 다른 기기의 변화로 db가 바뀌었을 때 알림
  var syncFns = [];                   // 연결 상태가 바뀌었을 때 알림
  var sync = { state: 'local', text: '이 기기에만 저장' };
  var FB = { app: null, db: null, auth: null, uid: '', unsub: null, ready: false, signTries: 0 };
  var pushT = null, pushing = false, pushAgain = false;

  function nowISO() { return new Date().toISOString(); }
  function uid(prefix) { return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function isPlain(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  /* 키 순서와 관계없이 같은지 비교 */
  function stable(v) {
    if (v === null || v === undefined) return 'null';
    if (typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }
  function clean(o) { if (!isPlain(o)) return o; var out = {}; Object.keys(o).forEach(function (k) { if (k.charAt(0) !== '_') out[k] = clone(o[k]); }); return out; }

  /* ---------- 1차 어댑터: 이 기기의 localStorage ---------- */
  function localLoad() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function localSave(next) {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) {}
  }
  function loadShadow() {
    try { var s = JSON.parse(localStorage.getItem(SHADOW_KEY) || 'null'); return isPlain(s) ? s : null; } catch (e) { return null; }
  }
  function saveShadow(s) {
    try { if (s) localStorage.setItem(SHADOW_KEY, JSON.stringify(s)); else localStorage.removeItem(SHADOW_KEY); } catch (e) {}
  }

  function use(a) { return a || LocalAdapter; }   /* (1차 호환 자리) */
  var LocalAdapter = { name: 'local', kind: 'localStorage' };

  /* =====================================================================
     병합 (다른 기기의 자료와 합치기)
     ===================================================================== */
  function pickByTime(a, b) {
    /* {at, updatedAt, noteAt} 중 늦은 쪽 — 같거나 없으면 b(서버) 우선 */
    function t(x) { if (!isPlain(x)) return ''; return String(x.at || x.updatedAt || x.noteAt || ''); }
    var ta = t(a), tb = t(b);
    if (ta === tb) return b;
    return ta > tb ? a : b;
  }

  /* 예배 준비 체크 한 항목: 체크 쪽(at) · 비고 쪽(noteAt)을 따로 견줘 늦은 쪽을 남긴다 */
  function mergeChkRec(a, b) {
    if (!isPlain(a) && !isPlain(b)) return (isPlain(a) ? clone(a) : (isPlain(b) ? clone(b) : undefined));
    a = isPlain(a) ? a : {}; b = isPlain(b) ? b : {};
    var out = {};
    var aAt = String(a.at || ''), bAt = String(b.at || '');
    var chk = null;
    if (aAt || bAt) {
      if (aAt === bAt) chk = (String(a.by || '') >= String(b.by || '')) ? a : b;   /* 같으면 이름 순(양쪽 같은 결과) */
      else chk = aAt > bAt ? a : b;
    }
    if (chk) {
      if (chk.by) out.by = chk.by;
      if (chk.at) out.at = chk.at;
    }
    var aNAt = String(a.noteAt || ''), bNAt = String(b.noteAt || '');
    var nt = null;
    if (aNAt || bNAt) {
      if (aNAt === bNAt) nt = (String(a.note || '') >= String(b.note || '')) ? a : b;
      else nt = aNAt > bNAt ? a : b;
    }
    if (nt) {
      if (nt.note) out.note = nt.note;
      if (nt.noteBy) out.noteBy = nt.noteBy;
      if (nt.noteAt) out.noteAt = nt.noteAt;
    }
    return Object.keys(out).length ? out : undefined;
  }

  function mergeChecklist(L, R, S, hasS) {
    L = L || {}; R = R || {}; S = hasS && isPlain(S) ? S : {};
    var out = {}, dates = {};
    Object.keys(L).forEach(function (d) { dates[d] = 1; });
    Object.keys(R).forEach(function (d) { dates[d] = 1; });
    Object.keys(dates).forEach(function (d) {
      var l = L[d] || {}, r = R[d] || {}, s = S[d] || {};
      var day = {}, ids = {};
      Object.keys(l).forEach(function (k) { ids[k] = 1; });
      Object.keys(r).forEach(function (k) { ids[k] = 1; });
      Object.keys(ids).forEach(function (id) {
        var lv = l[id], rv = r[id], sv = s[id];
        if (stable(lv) === stable(rv)) { if (lv !== undefined) day[id] = clone(lv); return; }
        if (hasS) {
          var lc = stable(lv) !== stable(sv), rc = stable(rv) !== stable(sv);
          if (!lc) { if (rv !== undefined) day[id] = clone(rv); return; }
          if (!rc) { if (lv !== undefined) day[id] = clone(lv); return; }
        }
        if (lv === undefined) { if (rv !== undefined) day[id] = clone(rv); return; }
        if (rv === undefined) { if (lv !== undefined) day[id] = clone(lv); return; }
        var m = mergeChkRec(lv, rv);
        if (m !== undefined) day[id] = m;
      });
      if (Object.keys(day).length) out[d] = day;
    });
    return out;
  }

  /* map 한 겹(또는 두 겹) 병합 — roster · rosterMeta · assignments · submissions · studies · regular */
  function mergeMap(L, R, S, hasS) {
    L = L || {}; R = R || {}; S = hasS && isPlain(S) ? S : {};
    var out = {}, keys = {};
    Object.keys(L).forEach(function (k) { keys[k] = 1; });
    Object.keys(R).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var lv = L[k], rv = R[k], sv = S[k];
      if (stable(lv) === stable(rv)) { if (lv !== undefined) out[k] = clone(lv); return; }
      if (hasS) {
        var lc = stable(lv) !== stable(sv), rc = stable(rv) !== stable(sv);
        if (!lc) { if (rv !== undefined) out[k] = clone(rv); return; }
        if (!rc) { if (lv !== undefined) out[k] = clone(lv); return; }
      }
      if (lv === undefined) { if (rv !== undefined) out[k] = clone(rv); return; }
      if (rv === undefined) { if (lv !== undefined) out[k] = clone(lv); return; }
      if (isPlain(lv) && isPlain(rv)) { out[k] = mergeMap(lv, rv, sv, hasS && isPlain(sv)); return; }
      out[k] = clone(pickByTime(lv, rv));
    });
    return out;
  }

  /* 배열(항목마다 id) 병합 — visits · diary · minutes · events · newcomers · prayers · members · studyNotes · depts · educators */
  function mergeArr(L, R, S, hasS) {
    L = L || []; R = R || []; S = hasS && Array.isArray(S) ? S : [];
    function byId(arr) { var m = {}; (arr || []).forEach(function (x) { if (x && x.id) m[x.id] = x; }); return m; }
    var lm = byId(L), rm = byId(R), sm = byId(S);
    var out = [], seen = {};
    /* 서버 순서를 살리고, 이 기기에만 있는 것은 뒤에 붙인다 */
    (R || []).forEach(function (x) {
      if (!x || !x.id) { out.push(clone(x)); return; }
      var id = x.id; seen[id] = 1;
      var lv = lm[id], rv = x, sv = sm[id];
      if (stable(lv) === stable(rv)) { if (lv !== undefined) out.push(clone(lv)); return; }
      if (hasS) {
        var lc = stable(lv) !== stable(sv), rc = stable(rv) !== stable(sv);
        if (!lc) { out.push(clone(rv)); return; }
        if (!rc) { if (lv !== undefined) out.push(clone(lv)); return; }
      }
      if (lv === undefined) { out.push(clone(rv)); return; }
      if (lv === rv) { out.push(clone(lv)); return; }
      if (hasS && sv !== undefined && stable(rv) === stable(sv)) { out.push(clone(lv)); return; }
      if (isPlain(lv) && isPlain(rv)) { out.push(mergeMap(lv, rv, sv, hasS && isPlain(sv))); return; }
      out.push(clone(pickByTime(lv, rv)));
    });
    (L || []).forEach(function (x) {
      if (!x || !x.id) return;
      if (seen[x.id]) return;
      var rv = rm[x.id], sv = sm[x.id];
      if (hasS && sv !== undefined && rv === undefined) {
        /* 서버에서 지워진 항목 — 이 기기에서도 바꾸지 않았으면 지운다 */
        if (stable(x) === stable(sv)) return;
      }
      out.push(clone(x));
    });
    return out;
  }

  var MAP_SLICES = { roster: 1, rosterMeta: 1, assignments: 1, submissions: 1, studies: 1, regular: 1 };

  function mergeDB(L, R, S) {
    var hasS = isPlain(S);
    L = L || {}; R = R || {}; S = hasS ? S : {};
    var out = {}, keys = {};
    Object.keys(L).forEach(function (k) { if (k.charAt(0) !== '_') keys[k] = 1; });
    Object.keys(R).forEach(function (k) { if (k.charAt(0) !== '_') keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var lv = L[k], rv = R[k], sv = S[k];
      if (k === 'checklist') { out[k] = mergeChecklist(lv, rv, sv, hasS); return; }
      if (stable(lv) === stable(rv)) { if (lv !== undefined) out[k] = clone(lv); return; }
      if (hasS) {
        var lc = stable(lv) !== stable(sv), rc = stable(rv) !== stable(sv);
        if (!lc) { if (rv !== undefined) out[k] = clone(rv); return; }
        if (!rc) { if (lv !== undefined) out[k] = clone(lv); return; }
      }
      if (lv === undefined) { if (rv !== undefined) out[k] = clone(rv); return; }
      if (rv === undefined) { out[k] = clone(lv); return; }
      if (isPlain(lv) && isPlain(rv)) { out[k] = mergeMap(lv, rv, sv, hasS && isPlain(sv)); return; }
      if (Array.isArray(lv) && Array.isArray(rv)) { out[k] = mergeArr(lv, rv, sv, hasS && Array.isArray(sv)); return; }
      out[k] = clone(pickByTime(lv, rv));
    });
    return out;
  }

  /* =====================================================================
     올리기 — shadow(서버와 맞춘 상태)와 견줘 바뀐 키만
     ===================================================================== */
  function delField() {
    try { return window.firebase.firestore.FieldValue.delete(); } catch (e) { return null; }
  }
  function buildChkPayload(L, S) {
    var out = {}, any = false;
    S = S || {};
    Object.keys(L || {}).forEach(function (d) {
      var l = L[d] || {}, s = S[d] || {}, day = {}, dayAny = false;
      Object.keys(l).forEach(function (id) { if (stable(l[id]) !== stable(s[id])) { day[id] = clone(l[id]); dayAny = true; } });
      if (dayAny) { out[d] = day; any = true; }
    });
    return any ? out : null;
  }
  function buildMapPayload(L, S) {
    var out = {}, any = false;
    S = S || {};
    Object.keys(L || {}).forEach(function (k) {
      if (stable(L[k]) !== stable(S[k])) { out[k] = clone(L[k]); any = true; }
    });
    var D = delField();
    Object.keys(S || {}).forEach(function (k) {
      if (!(k in (L || {})) && D) { out[k] = D; any = true; }
    });
    return any ? out : null;
  }
  function buildPayload(L, S) {
    if (!S) return clean(L);
    var out = {}, any = false;
    Object.keys(L || {}).forEach(function (k) {
      if (k.charAt(0) === '_') return;
      var lv = L[k], sv = S[k];
      if (stable(lv) === stable(sv)) return;
      if (k === 'checklist') {
        var cp = buildChkPayload(lv, sv);
        if (cp) { out.checklist = cp; any = true; }
        return;
      }
      if (MAP_SLICES[k] && isPlain(lv)) {
        var mp = buildMapPayload(lv, sv);
        if (mp) { out[k] = mp; any = true; }
        return;
      }
      out[k] = clone(lv); any = true;
    });
    var D = delField();
    Object.keys(S || {}).forEach(function (k) {
      if (k.charAt(0) === '_') return;
      if (!(k in (L || {})) && D) { out[k] = D; any = true; }
    });
    return any ? out : null;
  }

  function setSync(state, text) {
    if (sync.state === state && sync.text === text) return;
    sync = { state: state, text: text };
    syncFns.forEach(function (fn) { try { fn(sync); } catch (e) {} });
  }
  function fireRemote() { remoteFns.forEach(function (fn) { try { fn(); } catch (e) {} }); }

  function schedulePush(wait) {
    if (!FB.ready) return;
    clearTimeout(pushT);
    pushT = setTimeout(pushNow, typeof wait === 'number' ? wait : 250);
  }

  function pushNow() {
    if (!FB.ready || !FB.db) return;
    if (pushing) { pushAgain = true; return; }
    var payload = buildPayload(db, shadow);
    if (!payload) return;
    var sent = clone(db);
    pushing = true;
    FB.db.doc(SYNC_DOC).set(payload, { merge: true }).then(function () {
      pushing = false;
      shadow = sent; saveShadow(shadow);
      setSync('live', '공유 저장 연결됨');
      if (pushAgain) { pushAgain = false; schedulePush(0); }
      else if (stable(db) !== stable(shadow)) schedulePush(50);
    }).catch(function () {
      pushing = false;
      setSync('offline', '오프라인 — 이 기기에만 저장');
    });
  }

  /* ---------- 서버 → 이 기기 ---------- */
  function handleRemote(snap, ref) {
    var raw = snap && snap.exists ? clean(snap.data() || {}) : null;
    if (!raw) {
      /* 서버에 아직 문서가 없음 → 이 기기 자료를 그대로 올린다 */
      shadow = {};
      saveShadow(shadow);
      FB.ready = true;
      setSync('live', '공유 저장 연결됨');
      schedulePush(0);
      return;
    }
    var hasS = isPlain(shadow);
    var merged = mergeDB(db, raw, hasS ? shadow : null);
    var scrubbed = scrubEducators(merged);           /* 사임한 전도사 — 서버에 남아 있어도 다시 뺀다 */
    var changed = stable(merged) !== stable(db);
    if (changed || scrubbed) { db = merged; localSave(db); }
    shadow = clone(raw); saveShadow(shadow);
    FB.ready = true;
    setSync('live', '공유 저장 연결됨');
    if (changed) fireRemote();
    /* 이 기기 쪽이 더 새로운 항목이 있으면 올린다 (걸러 낸 교역자 목록도 서버로 올려 정리) */
    if (stable(merged) !== stable(raw)) schedulePush(60);
  }

  /* ---------- Firebase 연결 (bible2027 앱과 같은 결) ---------- */
  function startShared() {
    if (window.EDU_SYNC_DISABLED) { setSync('local', '이 기기에만 저장'); return; }
    var CFG = window.FIREBASE_CONFIG;
    if (!CFG || !window.firebase) { setSync('local', '이 기기에만 저장'); return; }
    try {
      FB.app = window.firebase.apps && window.firebase.apps.length ? window.firebase.app() : window.firebase.initializeApp(CFG);
      FB.db = window.firebase.firestore();
      FB.auth = window.firebase.auth();
      setSync('connecting', '공유 저장 연결 중…');
      FB.auth.onAuthStateChanged(function (u) {
        if (u) { FB.uid = u.uid; onSignedIn(); } else signIn();
      });
    } catch (e) {
      setSync('offline', '오프라인 — 이 기기에만 저장');
    }
  }
  function signIn() {
    if (!FB.auth) return;
    try {
      FB.auth.signInAnonymously().then(function () { FB.signTries = 0; }).catch(function (err) {
        var code = (err && err.code) || '';
        FB.signTries++;
        if (/too-many-requests/.test(code)) {
          setSync('offline', '오프라인 — 이 기기에만 저장');
          if (FB.signTries <= 8) setTimeout(function () { if (FB.auth && !FB.auth.currentUser) signIn(); }, 60000);
          return;
        }
        setSync('offline', '오프라인 — 이 기기에만 저장');
        if (FB.signTries <= 5) setTimeout(function () { if (FB.auth && !FB.auth.currentUser) signIn(); }, 4000 * FB.signTries);
      });
    } catch (e) { setSync('offline', '오프라인 — 이 기기에만 저장'); }
  }
  function onSignedIn() {
    if (FB.unsub) return;
    var ref = FB.db.doc(SYNC_DOC);
    FB.unsub = ref.onSnapshot(function (snap) { handleRemote(snap, ref); },
      function () { setSync('offline', '오프라인 — 이 기기에만 저장'); });
  }

  /* =====================================================================
     공개 메서드 (app.js 가 쓰는 것)
     ===================================================================== */
  function init(makeDefault) {
    var loaded = localLoad();
    if (!loaded || typeof loaded !== 'object' || loaded.v !== 1) {
      loaded = makeDefault();
      localSave(loaded);
    } else {
      var base = makeDefault(true);
      Object.keys(base).forEach(function (k) {
        if (typeof loaded[k] === 'undefined' || loaded[k] === null) loaded[k] = base[k];
      });
    }
    db = loaded;
    if (scrubEducators(db)) localSave(db);
    shadow = loadShadow();
    startShared();
    return db;
  }

  function get() { return db; }
  function save() { if (db) { localSave(db); schedulePush(); } return db; }
  function replace(next) { db = next; localSave(db); schedulePush(); return db; }
  function reset(makeDefault) { db = makeDefault(); localSave(db); schedulePush(0); return db; }

  /* ---------- 세션 (로그인한 사람) ---------- */
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      /* 사임한 전도사로 남은 세션은 무효 — 지우고 로그인 화면으로 */
      if (s && s.kind === 'edu' && eduBlocked({ id: s.id })) { localStorage.removeItem(SESSION_KEY); return null; }
      return s;
    } catch (e) { return null; }
  }
  function setSession(s) { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); }
  function clearSession() { localStorage.removeItem(SESSION_KEY); }

  /* ---------- 웹주보·UUPG 마지막 사본 (오프라인용) ---------- */
  function liveSnapshot() { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch (e) { return null; } }
  function setLiveSnapshot(s) { try { localStorage.setItem(LIVE_KEY, JSON.stringify(s)); } catch (e) {} }

  /* ---------- 내보내기 · 불러오기 ---------- */
  function exportJSON() {
    var out = clone(db);
    out._app = 'gvch-edu'; out._exportedAt = nowISO();
    return JSON.stringify(out, null, 1);
  }
  function importJSON(text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) { return { ok: false, err: 'JSON 파일을 읽지 못했습니다.' }; }
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.educators)) {
      return { ok: false, err: '교육자 사역 앱에서 내보낸 JSON이 아닙니다.' };
    }
    delete parsed._app; delete parsed._exportedAt;
    var base = db;
    Object.keys(base).forEach(function (k) { if (typeof parsed[k] === 'undefined') parsed[k] = base[k]; });
    db = parsed; localSave(db); schedulePush(0);
    return { ok: true };
  }

  /* ---------- 연결 상태 · 알림 ---------- */
  function syncState() { return { state: sync.state, text: sync.text }; }
  function syncLineText() {
    if (sync.state === 'live') return '공유 저장 연결됨 — 다른 기기와 함께 저장됩니다';
    if (sync.state === 'connecting') return '공유 저장 연결 중…';
    if (sync.state === 'offline') return '오프라인 — 이 기기에만 저장';
    return '이 기기에만 저장';
  }
  function onRemote(fn) { if (typeof fn === 'function') remoteFns.push(fn); }
  function onSync(fn) { if (typeof fn === 'function') syncFns.push(fn); }

  return {
    init: init, use: use, get: get, save: save, replace: replace, reset: reset,
    session: session, setSession: setSession, clearSession: clearSession,
    liveSnapshot: liveSnapshot, setLiveSnapshot: setLiveSnapshot,
    exportJSON: exportJSON, importJSON: importJSON,
    syncState: syncState, syncLineText: syncLineText, onRemote: onRemote, onSync: onSync,
    /* 테스트용 — 병합·올리기 계산을 들여다볼 때 */
    _merge: mergeDB, _payload: buildPayload, _shadow: function () { return shadow; }, _setShadow: function (s) { shadow = s; saveShadow(s); },
    uid: uid, nowISO: nowISO, clone: clone,
    adapterName: function () { return FB.ready ? 'firestore' : 'local'; }
  };
})();
