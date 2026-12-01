/* 실시간 다중 기기 연동 (Firebase Firestore)
   ------------------------------------------------------------------
   · localStorage 캐시는 그대로 둔다 → 첫 화면이 즉시 뜨고, 인터넷이 끊겨도 읽고 쓸 수 있다.
   · 저장(save)될 때마다 '바뀐 필드'만 서버로 보낸다 → 참가자 단위·필드 단위 병합이라
     접수팀이 출석을, 배부 코너가 배부를, 객실 데스크가 카드키를 동시에 찍어도 서로 덮어쓰지 않는다.
   · 다른 기기의 변경은 onSnapshot 실시간 구독으로 받아 화면을 새로 고친다(새로고침 없음).
   · 연결 상태(연결 중 / 실시간 연결됨 / 저장 중 / 오프라인 대기)를 [data-live] 표시에 반영한다.
*/
(function (global) {
  'use strict';

  var S = global.Store;
  if (!S) return;

  var CFG = global.FIREBASE_CONFIG || null;
  var ROOT = 'gd27';                 // Firestore 컬렉션: gd27/ev_<행사ID>, gd27/ev_<행사ID>/parts|logs
  var BOOT_KEY = 'gd27.sync.v1';     // 이 기기에서 이미 명단을 서버에 올린 행사 표시

  // 행사 문서로 올릴 설정 항목 (참가자·기록은 따로 저장)
  var SETTING_KEYS = ['id', 'code', 'name', 'period', 'periodInput', 'place', 'placeNote', 'org', 'dept',
    'status', 'statusKey', 'floors', 'teamRule', 'teamNames', 'giftEnabled', 'gifts', 'passSecret', 'createdAt'];
  // 참가자 문서의 필드 (출석·배부·카드키가 각각 따로 갱신됨)
  var PART_KEYS = ['regno', 'name', 'role', 'presbytery', 'church', 'phone', 'birth', 'gender', 'team',
    'room', 'attendedAt', 'touchedAt', 'attendSource', 'canceled', 'gifts', 'key', 'memo', 'leader'];

  var app = null, db = null, auth = null;
  var rootReady = false, listening = false, signTries = 0;
  var shadow = {};        // eventId → { hasDoc, sig, parts:{pid:{...}}, logs:{id:true} }
  var ready = {};         // eventId → 이 기기가 서버 상태를 확정했는지(참가자·기록 전송 허용)
  var firstParts = {};    // eventId → 첫 명단 스냅샷 처리 여부
  var pendingPids = {};   // 아직 서버에 반영되지 않은 참가자(첫 스냅샷에서 보존)
  var baseline = {};      // eventId → { pid: {필드...} }  이 기기가 처음 본 값(로컬 변경 판별)
  var bound = null, partUnsub = null, logUnsub = null;
  var deleted = {};       // 이 기기에서 지운 행사(서버 스냅샷이 늦게 와도 되살리지 않는다)
  var writing = 0;
  var status = { state: 'connecting', text: '연결 중…', detail: '' };

  /* ---------------------------------------------------------------- tools */
  function stable(v) {
    if (v === null || v === undefined) return 'null';
    if (typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }
  function copy(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function projSettings(ev) {
    var o = {};
    SETTING_KEYS.forEach(function (k) { if (ev[k] !== undefined) o[k] = copy(ev[k]); });
    return o;
  }
  function projPart(p) {
    var o = {};
    PART_KEYS.forEach(function (k) { if (p[k] !== undefined) o[k] = copy(p[k]); });
    return o;
  }
  function uid() { return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  /* 이 기기가 처음 본 참가자 값을 기억해 둔다 → 서버 첫 스냅샷과 만날 때
     "이 기기에서 방금 바꾼 필드"를 서버 값에 덮어 보존하기 위해서. */
  function captureBaseline() {
    var st = S.data();
    (st.events || []).forEach(function (ev) {
      var m = baseline[ev.id] || (baseline[ev.id] = {});
      (ev.participants || []).forEach(function (p) {
        if (p.id && !(p.id in m)) m[p.id] = projPart(p);
      });
    });
  }
  function changedFields(eid, p) {
    var m = baseline[eid] || {}, b = m[p.id];
    if (!b) return null;            // 이 기기에서 새로 생긴 참가자
    var now = projPart(p), out = [];
    Object.keys(now).forEach(function (k) { if (stable(now[k]) !== stable(b[k])) out.push(k); });
    return out;
  }
  function loadBoot() {
    try { return JSON.parse(global.localStorage.getItem(BOOT_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function saveBoot(o) { try { global.localStorage.setItem(BOOT_KEY, JSON.stringify(o)); } catch (e) {} }

  /* ---------------------------------------------------------------- status */
  function setStatus(state, text, detail) {
    if (status.state === state && status.text === text && (detail || '') === status.detail) return;
    status = { state: state, text: text, detail: detail || '' };
    paint();
  }
  function paint() {
    var els = document.querySelectorAll('[data-live]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      el.setAttribute('data-state', status.state);
      if (status.detail) el.setAttribute('data-detail', status.detail); else el.removeAttribute('data-detail');
      var t = el.querySelector('[data-live-text]');
      if (t) t.textContent = status.text;
    }
  }

  function settle() {
    if (!global.navigator || global.navigator.onLine === false) { setStatus('offline', '오프라인 대기'); return; }
    var ev = null;
    try { ev = S.cur(); } catch (e) {}
    if (ev && !ready[ev.id]) { setStatus('connecting', '명단 받는 중…'); return; }
    if (writing > 0) { setStatus('live', '저장 중…'); return; }
    setStatus('live', '실시간 연결됨');
  }

  function onErr(where, err) {
    var code = (err && (err.code || err.message)) || '';
    try { console.warn('[sync] ' + where, err); } catch (e) {}
    if (/offline|unavailable|failed-precondition|deadline/i.test(code)) setStatus('offline', '오프라인 대기', code);
    else setStatus('error', '연결 안 됨', code);
  }

  /* ---------------------------------------------------------------- boot */
  function init() {
    if (!CFG || !global.firebase) { setStatus('offline', '기기 저장 모드', 'firebase 미설정'); return; }
    captureBaseline();
    try {
      app = (global.firebase.apps && global.firebase.apps.length) ? global.firebase.app() : global.firebase.initializeApp(CFG);
    } catch (e) {
      try { app = global.firebase.app(); } catch (e2) { setStatus('error', '연결 안 됨', 'init'); return; }
    }
    try {
      db = global.firebase.firestore();
      if (db.enablePersistence) {
        db.enablePersistence({ synchronizeTabs: true }).catch(function () { /* 다른 탭이 이미 쓰는 중이면 그냥 진행 */ });
      }
    } catch (e) { try { db = global.firebase.firestore(); } catch (e2) { setStatus('error', '연결 안 됨', 'firestore'); return; } }
    try {
      auth = global.firebase.auth();
      auth.onAuthStateChanged(function (u) {
        if (u) attach();
        else signIn();
      });
    } catch (e) { setStatus('error', '연결 안 됨', 'auth'); }
  }

  function signIn() {
    if (!auth) return;
    setStatus('connecting', '연결 중…');
    auth.signInAnonymously().then(function () { signTries = 0; }).catch(function (err) {
      var code = (err && err.code) || '';
      signTries++;
      /* 익명 로그인은 IP당 시간당 가입 수 제한(Firebase 100건/시간)이 있다.
         행사장 와이파이 하나로 여러 대가 몰리면 이 한도에 걸릴 수 있으므로,
         한도 오류 때는 짧은 간격으로 다시 두드리지 않고 1분 간격으로 친천히 재시도한다
         (여러 기기가 동시에 재시도해 한도를 더 악화시키는 것을 막는다). */
      if (/too-many-requests/.test(code)) {
        setStatus('error', '연결 대기 · 잠시 후 다시', code);
        if (signTries <= 10) global.setTimeout(function () { if (!(auth && auth.currentUser)) signIn(); }, 60000);
        return;
      }
      setStatus('error', '연결 안 됨', code);
      if (signTries <= 6) global.setTimeout(function () { if (!(auth && auth.currentUser)) signIn(); }, Math.min(30000, 3000 * signTries));
    });
  }

  function attach() {
    if (listening || !db) return;
    listening = true;
    setStatus('connecting', '연결 중…');
    db.collection(ROOT).onSnapshot(function (snap) { onRoot(snap); }, function (err) { onErr('root', err); });
  }

  /* ---------------------------------------------------------------- 행사 목록 */
  function onRoot(snap) {
    var server = {}, appDoc = null;
    snap.forEach(function (d) {
      if (d.id === 'app') { appDoc = d.data(); return; }
      if (d.id.indexOf('ev_') === 0) server[d.id.slice(3)] = d.data();
    });
    var ids = Object.keys(server);
    var bootstrap = false, boot = loadBoot();

    S.remote(function (state) {
      state.events = state.events || [];
      if (!rootReady && !ids.length && state.events.length) bootstrap = true;
      ids.forEach(function (eid) {
        if (deleted[eid]) return;
        var data = server[eid];
        var ev = S.eventById(eid);
        if (!ev) {
          ev = { id: eid, code: data.code || eid.toUpperCase(), name: data.name || '행사', participants: [], logs: [] };
          state.events.push(ev);
        }
        var proj = projSettings(data);
        Object.keys(proj).forEach(function (k) { ev[k] = proj[k]; });
        var sh = shadow[eid] || (shadow[eid] = { parts: {}, logs: {} });
        sh.hasDoc = true; sh.sig = stable(proj);
      });
      // 서버에서 지워진 행사는 이 기기에서도 정리 (마지막 하나는 남긴다)
      if (!bootstrap && rootReady && ids.length) {
        var left = state.events.filter(function (ev) {
          if (ids.indexOf(ev.id) >= 0) return true;
          var sh = shadow[ev.id];
          return !(sh && sh.hasDoc);   // 서버에서 지워진 행사만 정리(아직 못 올린 새 행사는 남긴다)
        });
        if (left.length) state.events = left;
        else return;
        if (!S.eventById(state.currentEventId)) state.currentEventId = state.events[0].id;
      }
    });

    if (bootstrap) {
      var cur = S.cur();
      if (cur) { ready[cur.id] = true; boot[cur.id] = true; saveBoot(boot); }
    }
    if (appDoc && appDoc.currentEventId && !rootReady && !S.eventById(S.data().currentEventId)) {
      /* 지금 쓰는 행사가 이 기기에 없으면 서버가 쓰는 행사로 맞춘다 */
      if (S.eventById(appDoc.currentEventId)) S.switchEvent(appDoc.currentEventId);
    }

    rootReady = true;
    syncCurrent();
    release();
    settle();
  }

  /* ---------------------------------------------------------------- 참가자 */
  function onParts(eid, snap) {
    var first = !firstParts[eid];
    var docs = [];
    snap.forEach(function (d) { docs.push(d.id); });
    var boot = loadBoot();
    var hasDoc = !!(shadow[eid] && shadow[eid].hasDoc);

    /* 처음 여는 기기(캐시가 빈 기기)에서 서버 응답 전에 빈 캐시 결과가 먼저 올 수 있다.
       그것을 "서버에 명단이 없다"로 오해해 이 기기의 옛 명단을 올리면 다른 기기의 출석·배부를 덮어쓴다.
       → 캐시에서 온 빈 결과는 무시하고 서버 응답을 기다린다. */
    if (first && !ready[eid] && !docs.length && snap.metadata && snap.metadata.fromCache) return;
    firstParts[eid] = true;

    if (first && !ready[eid]) {
      if (!docs.length && !boot[eid] && !hasDoc) {
        // 서버에 이 행사 명단이 아직 없다 → 이 기기의 명단을 올린다(최초 1회)
        ready[eid] = true; boot[eid] = true; saveBoot(boot);
        release();
        return;
      }
      if (!docs.length && boot[eid]) {
        // 이 기기가 올린 명단이 아직 도착하지 않음 — 지금은 손대지 않는다
        return;
      }
    }

    S.remote(function (state) {
      var ev = S.eventById(eid); if (!ev) return;
      var sh = shadow[eid] || (shadow[eid] = { parts: {}, logs: {} });
      var byId = {};
      var list = ev.participants || [];
      list.forEach(function (p) { if (p.id) byId[p.id] = p; });

      if (first) {
        // 첫 스냅샷 = 기준선. 서버 값을 따르되, 이 기기에서 방금 바꾼 필드는 로컬 값을 남긴다.
        var server = {};
        snap.forEach(function (d) { var v = d.data(); v.id = d.id; server[d.id] = v; });
        var merged = [];
        var lastCheckin = state.lastCheckin;   // 이 기기에서 방금 누른 출석(아직 서버에 안 올라갔을 수 있음)
        Object.keys(server).forEach(function (id) {
          var s = server[id], loc = byId[id];
          var pristine = projPart(s);          // 서버 원본(전송 비교 기준)
          if (loc) {
            var ch = changedFields(eid, loc);
            if (ch && ch.length) ch.forEach(function (k) { s[k] = loc[k]; });
            /* 이 기기에서 한 출석이 아직 서버에 반영되지 않은 경우(전송 중에 화면을 옮긴 경우 등)
               서버의 빈 값에 덮어 잃어버리지 않도록 이 기기 값을 남겨 다시 올린다. */
            if (lastCheckin && lastCheckin.pid === id && loc.attendedAt && !s.attendedAt) {
              s.attendedAt = loc.attendedAt;
              if (loc.touchedAt) s.touchedAt = loc.touchedAt;
              if (loc.attendSource) s.attendSource = loc.attendSource;
              pendingPids[id] = true;
            }
          }
          merged.push(s);
          sh.parts[id] = pristine;   // 비교 기준은 서버 값 → 바뀐 필드만 다음에 전송됨
        });
        list.forEach(function (p) {
          if (server[p.id]) return;
          if (pendingPids[p.id] || changedFields(eid, p) === null) merged.push(p);
        });
        ev.participants = merged;
        ready[eid] = true;
        return;
      }

      snap.docChanges().forEach(function (ch) {
        var id = ch.doc.id;
        if (ch.type === 'removed') {
          ev.participants = ev.participants.filter(function (p) { return p.id !== id; });
          delete sh.parts[id];
          delete byId[id];
          return;
        }
        var data = ch.doc.data();
        data.id = id;
        var p = byId[id];
        if (p) { Object.keys(data).forEach(function (k) { p[k] = data[k]; }); }
        else { ev.participants.push(data); byId[id] = data; }
        sh.parts[id] = projPart(data);
      });
      ready[eid] = true;
    });

    release();
    settle();
  }

  /* ---------------------------------------------------------------- 기록 */
  function onLogs(eid, snap) {
    if (!snap.docChanges().length) return;
    S.remote(function (state) {
      var ev = S.eventById(eid); if (!ev) return;
      var sh = shadow[eid] || (shadow[eid] = { parts: {}, logs: {} });
      var known = {};
      (ev.logs || []).forEach(function (l) { if (l.id) known[l.id] = true; });
      var changed = false;
      snap.docChanges().forEach(function (ch) {
        var id = ch.doc.id;
        sh.logs[id] = true;
        if (ch.type === 'removed') {
          ev.logs = (ev.logs || []).filter(function (l) { return l.id !== id; });
          changed = true; return;
        }
        if (known[id]) return;
        var d = ch.doc.data(); d.id = id;
        ev.logs = ev.logs || []; ev.logs.push(d); known[id] = true; changed = true;
      });
      if (changed) {
        ev.logs.sort(function (a, b) { return (a.at || '') < (b.at || '') ? 1 : (a.at || '') > (b.at || '') ? -1 : 0; });
        if (ev.logs.length > 600) ev.logs.length = 600;
      }
    });
  }

  /* ---------------------------------------------------------------- 현재 행사 구독 */
  function syncCurrent() {
    if (!rootReady || !db) return;
    var ev = null;
    try { ev = S.cur(); } catch (e) { return; }
    if (!ev || bound === ev.id) return;
    if (partUnsub) { try { partUnsub(); } catch (e) {} partUnsub = null; }
    if (logUnsub) { try { logUnsub(); } catch (e) {} logUnsub = null; }
    bound = ev.id;
    var eid = ev.id;
    partUnsub = db.collection(ROOT + '/ev_' + eid + '/parts').onSnapshot(
      function (s) { onParts(eid, s); }, function (err) { onErr('parts', err); });
    logUnsub = db.collection(ROOT + '/ev_' + eid + '/logs').orderBy('at', 'desc').limit(150).onSnapshot(
      function (s) { onLogs(eid, s); }, function (err) { onErr('logs', err); });
  }

  /* ---------------------------------------------------------------- 보내기 */
  function release() {
    if (!rootReady || !db) return;
    var st = S.data();
    var alive = {};
    (st.events || []).forEach(function (ev) { alive[ev.id] = true; pushEvent(ev); });
    // 이 기기에서 지운 행사는 서버에서도 지운다(참가자·기록 포함)
    Object.keys(shadow).forEach(function (eid) {
      var sh = shadow[eid];
      if (alive[eid] || !sh || !sh.hasDoc) return;
      var ops = [{ path: ROOT + '/ev_' + eid, type: 'delete' }];
      Object.keys(sh.parts || {}).forEach(function (pid) { ops.push({ path: ROOT + '/ev_' + eid + '/parts/' + pid, type: 'delete' }); });
      Object.keys(sh.logs || {}).forEach(function (lid) { ops.push({ path: ROOT + '/ev_' + eid + '/logs/' + lid, type: 'delete' }); });
      delete shadow[eid];
      delete ready[eid];
      deleted[eid] = true;
      send(ops);
    });
  }

  function pushEvent(ev) {
    var sh = shadow[ev.id] || (shadow[ev.id] = { parts: {}, logs: {} });
    var ops = [];

    var proj = projSettings(ev), sig = stable(proj);
    if (sh.sig !== sig) { sh.sig = sig; sh.hasDoc = true; ops.push({ path: ROOT + '/ev_' + ev.id, data: proj, merge: true }); }

    if (ready[ev.id]) {
      var seen = {};
      (ev.participants || []).forEach(function (p) {
        if (!p.id) p.id = uid();
        var id = p.id; seen[id] = true;
        var want = projPart(p), have = sh.parts[id];
        if (!have) {
          sh.parts[id] = want; pendingPids[id] = true;
          ops.push({ path: ROOT + '/ev_' + ev.id + '/parts/' + id, data: want, merge: true });
          return;
        }
        var patch = null;
        Object.keys(want).forEach(function (k) {
          if (stable(want[k]) !== stable(have[k])) { if (!patch) patch = {}; patch[k] = want[k]; }
        });
        if (patch) {
          sh.parts[id] = want; pendingPids[id] = true;
          ops.push({ path: ROOT + '/ev_' + ev.id + '/parts/' + id, data: patch, merge: true });
        }
      });
      Object.keys(sh.parts).forEach(function (id) {
        if (seen[id]) return;
        delete sh.parts[id];
        ops.push({ path: ROOT + '/ev_' + ev.id + '/parts/' + id, type: 'delete' });
      });
      (ev.logs || []).forEach(function (l) {
        if (!l.id) l.id = uid();
        if (sh.logs[l.id]) return;
        sh.logs[l.id] = true;
        ops.push({ path: ROOT + '/ev_' + ev.id + '/logs/' + l.id, data: l, merge: true });
      });
    }
    send(ops);
  }

  function send(ops) {
    if (!ops.length || !db) return;
    for (var i = 0; i < ops.length; i += 400) {
      (function (list) {
        var b = db.batch();
        list.forEach(function (op) {
          var ref = db.doc(op.path);
          if (op.type === 'delete') b.delete(ref);
          else b.set(ref, op.data, { merge: !!op.merge });
        });
        writing++;
        setStatus(status.state === 'live' ? 'live' : status.state, '저장 중…');
        b.commit().then(function () {
          writing = Math.max(0, writing - 1);
          settle();
        }).catch(function (err) {
          writing = Math.max(0, writing - 1);
          onErr('write', err);
          // 다음 저장에서 다시 시도할 수 있게 이 행사의 비교 기준을 비운다
          try { shadow = {}; ready = {}; firstParts = {}; } catch (e) {}
          release();
        });
      })(ops.slice(i, i + 400));
    }
  }

  /* ---------------------------------------------------------------- 연결 */
  global.addEventListener('online', function () {
    setStatus('connecting', '다시 연결 중…');
    try { if (db && db.enableNetwork) db.enableNetwork(); } catch (e) {}
    if (auth && !auth.currentUser) signIn();
    else if (rootReady) { syncCurrent(); release(); settle(); }
  });
  global.addEventListener('offline', function () { setStatus('offline', '오프라인 대기'); });

  /* ---------------------------------------------------------------- 연결점 */
  S.setAdapter({
    local: function () {
      if (!rootReady) return;
      syncCurrent();
      release();
    }
  });

  global.Sync = {
    status: function () {
      var ev = null;
      try { ev = S.cur(); } catch (e) {}
      return {
        state: status.state, text: status.text, detail: status.detail,
        writing: writing, ready: rootReady,
        synced: !!(rootReady && ev && ready[ev.id]),
        events: Object.keys(shadow)
      };
    },
    paint: paint,
    ready: function () { return rootReady; },
    // 아직 서버에 못 올라간 쓰기가 모두 반영될 때까지(최대 ms) 기다린다 — 화면 전환 직전에 쓴다
    settled: function (ms) {
      return new Promise(function (resolve) {
        if (!db) { resolve(); return; }
        var done = false;
        var fin = function () { if (!done) { done = true; resolve(); } };
        var t = global.setTimeout(fin, ms || 2000);
        try { db.waitForPendingWrites().then(function () { global.clearTimeout(t); fin(); }, function () { global.clearTimeout(t); fin(); }); }
        catch (e) { global.clearTimeout(t); fin(); }
      });
    },
    release: release
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { paint(); });
  else paint();

  init();
})(window);
