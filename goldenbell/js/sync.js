/* ============================================================
   성경 골든벨 — 방 동기화
   · Firebase Firestore(gd27-checkin 프로젝트)의 goldenbell 전용 경로만 씁니다.
     gd27/·bible2027/ 자료는 읽지도 쓰지도 않습니다.
   · 로그인 없이 방 코드로 붙습니다(익명 로그인 한도 회피).
   · Firestore를 못 쓰는 환경(오프라인·차단)이면 같은 기기 안의
     localStorage 모드로 자동 전환합니다(?local=1 로 강제 가능).
   ============================================================ */
window.GB = window.GB || {};

(function (G) {
  'use strict';

  const CFG = {
    apiKey: 'AIzaSyCajDdfxobtdGQUJDuqMWBQhnorlJe1D_U',
    authDomain: 'gd27-checkin.firebaseapp.com',
    projectId: 'gd27-checkin',
    storageBucket: 'gd27-checkin.firebasestorage.app',
    messagingSenderId: '333945778892',
    appId: '1:333945778892:web:7ee328abac7284e403c869'
  };
  const ROOT = 'goldenbell';

  let db = null;
  let mode = 'cloud';
  let booted = false;
  let lastError = '';
  const forced = new URLSearchParams(location.search).get('local') === '1';

  /* ---------- local(한 기기) 모드 ---------- */
  const L = {
    chan: (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel('gb-room') : null,
    key: (code, what) => 'gb.local.' + code + '.' + what,
    read(code, what, dflt) {
      try { const v = localStorage.getItem(this.key(code, what)); return v ? JSON.parse(v) : dflt; } catch (e) { return dflt; }
    },
    write(code, what, v) {
      try { localStorage.setItem(this.key(code, what), JSON.stringify(v)); } catch (e) { }
      if (this.chan) this.chan.postMessage({ code, what });
      this.fire(code, what);      // 같은 창의 구독자에게도 알린다
    },
    subs: [],
    on(code, cb) { this.subs.push({ code, cb }); return () => { this.subs = this.subs.filter(s => s.cb !== cb); }; },
    fire(code, what) { this.subs.filter(s => s.code === code && (!what || s.what === what || !s.what)).forEach(s => { try { s.cb(); } catch (e) { } }); }
  };
  if (L.chan) L.chan.onmessage = e => { if (e.data && e.data.code) L.fire(e.data.code, e.data.what); };
  if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key && e.key.indexOf('gb.local.') === 0) { const p = e.key.split('.'); L.fire(p[2]); } });

  /* ---------- 초기화 ---------- */
  function init() {
    if (booted) return mode;
    booted = true;
    if (forced) { mode = 'local'; G.setLive('local', '한 기기 모드'); return mode; }
    try {
      if (!window.firebase) throw new Error('firebase sdk 없음');
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      db = firebase.firestore();
      mode = 'cloud';
    } catch (e) {
      mode = 'local';
      lastError = e.message;
      G.setLive('error', '한 기기 모드');
    }
    return mode;
  }

  const col = () => db.collection(ROOT);
  const roomDoc = code => col().doc(String(code));
  const playerCol = code => roomDoc(code).collection('players');

  function cloudFail(e, where) {
    lastError = (e && (e.code || e.message)) || 'error';
    console.warn('[goldenbell] ' + where, e);
    if (/permission|insufficient/i.test(lastError)) G.setLive('error', '권한 없음');
    else G.setLive('offline', '연결 끊김');
  }

  /* ---------- 방 ---------- */
  async function createRoom(code, room) {
    if (mode === 'local') {
      if (L.read(code, 'room', null)) throw new Error('room-exists');
      L.write(code, 'room', room);
      L.write(code, 'players', {});
      return room;
    }
    /* 같은 방 코드가 이미 쓰이고 있으면 만들지 않는다(다른 모임과 섞이지 않게) */
    await db.runTransaction(async tx => {
      const d = await tx.get(roomDoc(code));
      if (d.exists && (d.data() || {}).state !== 'closed') throw new Error('room-exists');
      tx.set(roomDoc(code), room);
    });
    return room;
  }

  async function getRoom(code) {
    if (mode === 'local') return L.read(code, 'room', null);
    const s = await roomDoc(code).get();
    return s.exists ? s.data() : null;
  }

  function watchRoom(code, cb, onErr) {
    if (mode === 'local') {
      const emit = () => { const r = L.read(code, 'room', null); if (G.Credit) G.Credit.fromRoom(r); if (G.Brand) G.Brand.fromRoom(r); cb(r); };
      const off1 = L.on(code, emit); emit();
      return off1;
    }
    return roomDoc(code).onSnapshot(s => {
      const room = s.exists ? s.data() : null;
      if (G.Credit) G.Credit.fromRoom(room);   // 진행자가 켜고 끈 제작자 표기 상태를 함께 따른다
      if (G.Brand) G.Brand.fromRoom(room);     // 방을 만든 교회의 이름·로고를 따른다(방 단위 고정)
      cb(room);
    }, e => { cloudFail(e, 'watchRoom'); if (onErr) onErr(e); });
  }

  async function updateRoom(code, patch) {
    if (mode === 'local') {
      const cur = L.read(code, 'room', {}) || {};
      const next = Object.assign({}, cur, patch);
      L.write(code, 'room', next);
      return next;
    }
    await roomDoc(code).set(patch, { merge: true });
    return patch;
  }

  async function deleteRoom(code) {
    if (mode === 'local') { L.write(code, 'room', null); L.write(code, 'players', {}); return; }
    const ps = await playerCol(code).get();
    const b = db.batch();
    ps.forEach(d => b.delete(d.ref));
    await b.commit();
    await roomDoc(code).delete();
  }

  /* ---------- 참가자 ---------- */
  function toArr(snap) {
    const out = [];
    snap.forEach(d => out.push(Object.assign({ id: d.id }, d.data())));
    return out;
  }

  async function getPlayers(code) {
    if (mode === 'local') {
      const m = L.read(code, 'players', {}) || {};
      return Object.keys(m).map(id => Object.assign({ id }, m[id]));
    }
    return toArr(await playerCol(code).get());
  }

  function watchPlayers(code, cb) {
    if (mode === 'local') {
      const emit = () => cb(getLocalPlayersSync(code));
      const off = L.on(code, emit); emit();
      return off;
    }
    return playerCol(code).onSnapshot(s => cb(toArr(s)), e => cloudFail(e, 'watchPlayers'));
  }

  function watchPlayer(code, pid, cb) {
    if (mode === 'local') {
      const emit = () => cb((getLocalPlayersSync(code).find(p => p.id === pid)) || null);
      const off = L.on(code, emit); emit();
      return off;
    }
    return playerCol(code).doc(pid).onSnapshot(s => cb(s.exists ? Object.assign({ id: s.id }, s.data()) : null), e => cloudFail(e, 'watchPlayer'));
  }
  function getLocalPlayersSync(code) {
    const m = L.read(code, 'players', {}) || {};
    return Object.keys(m).map(id => Object.assign({ id }, m[id]));
  }

  function normalizeName(name, taken) {
    const base = String(name || '').trim().slice(0, 12);
    if (!base) return '';
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(base + ' ' + n)) n++;
    return base + ' ' + n;
  }

  async function join(code, name) {
    const clean = String(name || '').trim().slice(0, 12);
    const pid = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if (mode === 'local') {
      const players = await getPlayers(code);
      const finalName = normalizeName(clean, new Set(players.map(p => p.name)));
      const data = { name: finalName, joinedAt: Date.now(), score: 0, correct: 0, hint: 0, answers: {}, lastSeen: Date.now() };
      const m = L.read(code, 'players', {}) || {};
      m[pid] = data; L.write(code, 'players', m);
      return Object.assign({ id: pid }, data);
    }
    /* 동시에 여러 명이 같은 이름으로 들어와도 겹치지 않게 트랜잭션으로 이름을 정한다 */
    const data = { joinedAt: Date.now(), score: 0, correct: 0, hint: 0, answers: {}, lastSeen: Date.now() };
    try {
      return await db.runTransaction(async tx => {
        const snap = await tx.get(playerCol(code));
        const taken = new Set(snap.docs.map(d => (d.data() || {}).name));
        const finalName = normalizeName(clean, taken);
        const doc = Object.assign({ name: finalName }, data);
        tx.set(playerCol(code).doc(pid), doc);
        return Object.assign({ id: pid }, doc);
      });
    } catch (e) {
      cloudFail(e, 'join');
      const players = await getPlayers(code);
      const finalName = normalizeName(clean, new Set(players.map(p => p.name)));
      const doc = Object.assign({ name: finalName }, data);
      await playerCol(code).doc(pid).set(doc);
      return Object.assign({ id: pid }, doc);
    }
  }

  async function setPlayer(code, pid, patch) {
    if (mode === 'local') {
      const m = L.read(code, 'players', {}) || {};
      m[pid] = Object.assign({}, m[pid], patch);
      L.write(code, 'players', m);
    } else {
      await playerCol(code).doc(pid).set(patch, { merge: true });
    }
  }

  /* 답 제출 — 현장 속도가 중요하므로 읽기 없이 한 번에 쓴다(중복은 화면에서 막는다) */
  async function answer(code, pid, qIndex, choice, hint, prevAnswers) {
    const entry = { c: choice, hint: !!hint, t: Date.now() };
    if (mode === 'local') {
      const m = L.read(code, 'players', {}) || {};
      const p = m[pid] || {};
      p.answers = p.answers || {};
      if (p.answers[qIndex]) return false;         // 두 번 제출 금지
      p.answers[qIndex] = entry;
      m[pid] = p; L.write(code, 'players', m);
      return true;
    }
    const ref = playerCol(code).doc(pid);
    const next = Object.assign({}, prevAnswers || {});
    next[qIndex] = entry;
    try {
      await ref.set({ answers: next, lastSeen: Date.now() }, { merge: true });
      return true;
    } catch (e) {
      cloudFail(e, 'answer');
      return false;
    }
  }

  async function writePlayers(code, list) {
    if (!list || !list.length) return;   // 참가자가 없으면 쓸 것도 없다
    if (mode === 'local') {
      const m = L.read(code, 'players', {}) || {};
      list.forEach(x => { m[x.id] = Object.assign({}, m[x.id], x.data); });
      L.write(code, 'players', m);
      return;
    }
    const b = db.batch();
    list.forEach(x => b.set(playerCol(code).doc(x.id), x.data, { merge: true }));
    await b.commit();
  }

  async function removePlayer(code, pid) {
    if (mode === 'local') {
      const m = L.read(code, 'players', {}) || {};
      delete m[pid]; L.write(code, 'players', m);
      return;
    }
    await playerCol(code).doc(pid).delete();
  }

  /* ---------- 관리자 문제(클라우드 공용) ---------- */
  async function loadCustom() {
    if (mode === 'local') return L.read('_bank', 'custom', []) || [];
    try {
      const s = await col().doc('_bank').get();
      return s.exists && Array.isArray(s.data().items) ? s.data().items : [];
    } catch (e) { cloudFail(e, 'loadCustom'); return []; }
  }

  async function saveCustom(items) {
    if (mode === 'local') { L.write('_bank', 'custom', items); return; }
    await col().doc('_bank').set({ items: items, updatedAt: Date.now() }, { merge: true });
  }

  /* ---------- 연결 상태 ---------- */
  function watchConnection() {
    if (mode !== 'cloud' || !db) { G.setLive('local', '한 기기 모드'); return; }
    G.setLive('live', '실시간 연결됨');
    if (typeof db.enableNetwork === 'function') { /* no-op */ }
    db.collection(ROOT).doc('_ping').onSnapshot(
      () => G.setLive('live', '실시간 연결됨'),
      e => {
        if (/permission/i.test(e.code || '')) G.setLive('error', '권한 없음');
        else G.setLive('offline', '연결 끊김');
      }
    );
    window.addEventListener('online', () => G.setLive('live', '실시간 연결됨'));
    window.addEventListener('offline', () => G.setLive('offline', '인터넷 끊김'));
  }

  G.Sync = {
    init, watchConnection,
    get mode() { return mode; },
    get error() { return lastError; },
    createRoom, getRoom, watchRoom, updateRoom, deleteRoom,
    getPlayers, watchPlayers, watchPlayer, join, setPlayer, answer, writePlayers, removePlayer,
    loadCustom, saveCustom
  };
})(window.GB);
