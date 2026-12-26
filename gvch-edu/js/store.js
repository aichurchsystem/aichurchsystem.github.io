/* =====================================================================
   글로벌비전교회 교육자 사역 앱 — 저장 계층 (store.js)
   ---------------------------------------------------------------------
   ■ 이 파일 하나만 갈아 끼우면 저장소를 바꿀 수 있습니다.
     1차본: LocalAdapter (localStorage · 이 기기 전용)
     2차  : SharedAdapter (예: Firebase Firestore Spark 무료 — 익명 로그인)
            같은 메서드(load/save/list…)를 async로 구현해 adapter만 바꿉니다.
   ■ 앱 코드(app.js)는 localStorage를 직접 만지지 않고 EduStore만 씁니다.
   ===================================================================== */
window.EduStore = (function () {
  'use strict';

  var KEY = 'gvch-edu-v1';            // 앱 자료 (JSON 한 덩어리)
  var SESSION_KEY = 'gvch-edu-session-v1';
  var LIVE_KEY = 'gvch-edu-live-v1';  // 웹주보·UUPG 마지막 사본 (오프라인용)

  var db = null;
  var adapter = null;

  function nowISO() { return new Date().toISOString(); }
  function uid(prefix) { return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- 1차본 어댑터: 이 기기의 localStorage ---------- */
  var LocalAdapter = {
    name: 'local',
    kind: 'localStorage',
    load: function () {
      try { return JSON.parse(localStorage.getItem(KEY) || 'null'); }
      catch (e) { return null; }
    },
    save: function (next) {
      localStorage.setItem(KEY, JSON.stringify(next));
    },
    clear: function () { localStorage.removeItem(KEY); }
  };

  /* ---------- 2차 어댑터 자리 (지금은 꺼 둠) ----------
     예) FirestoreAdapter = {
       name: 'firestore', kind: 'shared',
       async load() { ... collection('gvch_edu').doc('state').get() ... },
       async save(next) { ... set(..., {merge:true}) ... }
     }
     — 교환 시 EduStore.use(adapter) 로 끼우고, 앱의 저장 호출을 await로 바꿉니다. */

  function use(a) { adapter = a || LocalAdapter; return adapter; }

  function init(makeDefault) {
    adapter = LocalAdapter;
    var loaded = adapter.load();
    if (!loaded || typeof loaded !== 'object' || loaded.v !== 1) {
      loaded = makeDefault();
      adapter.save(loaded);
    } else {
      // 빠진 항목을 기본값으로 메움 (버전 올릴 때 대비)
      var base = makeDefault(true);
      Object.keys(base).forEach(function (k) {
        if (typeof loaded[k] === 'undefined' || loaded[k] === null) loaded[k] = base[k];
      });
    }
    db = loaded;
    return db;
  }

  function get() { return db; }
  function save() { if (db) adapter.save(db); return db; }
  function replace(next) { db = next; adapter.save(db); return db; }
  function reset(makeDefault) { db = makeDefault(); adapter.save(db); return db; }

  /* ---------- 세션 (로그인한 사람) ---------- */
  function session() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; } }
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
    db = parsed; adapter.save(db);
    return { ok: true };
  }

  return {
    init: init, use: use, get: get, save: save, replace: replace, reset: reset,
    session: session, setSession: setSession, clearSession: clearSession,
    liveSnapshot: liveSnapshot, setLiveSnapshot: setLiveSnapshot,
    exportJSON: exportJSON, importJSON: importJSON,
    uid: uid, nowISO: nowISO, clone: clone,
    adapterName: function () { return adapter ? adapter.name : 'local'; }
  };
})();
