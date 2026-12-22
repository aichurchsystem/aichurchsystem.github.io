/* 자동접수 앱 공유 상태 저장소 (localStorage · 행사별 분리)
   모든 화면(p1~p6, 명단·조 편성·통계·설정)이 이 파일 하나를 통해 같은 데이터를 읽고 쓴다.
   같은 탭 안에서는 store:change 이벤트로, 다른 탭에서는 storage 이벤트로 즉시 반영된다. */
(function (global) {
  'use strict';

  var KEY = 'gd27.state.v2';
  var AUTH_KEY = 'gd27.auth.v2';
  /* 스태프 로그인 기본값 — 2026-12-07 박재용 목사님 확정
     · 아이디 칸이 있는 앱은 아이디 'Church'
     · 이 배포(강도사고시 접수 · 목사님 운영)는 목사님 본인용 → 'Church0515'
     · 납품본은 OWNER_DEPLOY=false → '1004' (첫 로그인 뒤 바꿉니다) */
  var OWNER_DEPLOY = true;
  var DEFAULT_USER = 'Church';
  var DEFAULT_PW = OWNER_DEPLOY ? '0000' : '1004';   /* 2026-12-22 초기값 0000(납품본 1004 는 그대로) */
  var MASTER_KEY = 'Church0515';                     /* 마스터키 — 아이디 무관, 대소문자 무시(2026-12-22) */
  var state = null;
  var listeners = [];
  var memoryOnly = false;
  var adapter = null;   // 실시간 동기화 어댑터(sync.js) — 저장 때마다 변경분을 서버로 보낸다
  var applying = false; // 서버에서 받은 변경을 적용하는 중이면 되돌려 보내지 않는다

  /* ---------------------------------------------------------------- utils */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hash(s) {
    var h = 5381, i;
    s = String(s);
    for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function iso(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function digits(s) { return String(s || '').replace(/[^0-9]/g, ''); }
  function num(v) { var n = parseInt(v, 10); return isNaN(n) ? 0 : n; }

  /* ---------------------------------------------------------------- load / save */
  function seed() { return clone(global.SEED_STATE); }

  function read() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.events && s.events.length) { state = s; return; }
      }
    } catch (e) { memoryOnly = true; }
    state = seed();
    write();
  }

  function write() {
    if (memoryOnly) return;
    try {
      global.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      memoryOnly = true;
      try { console.warn('저장 공간을 쓸 수 없어 이 탭에서만 유지합니다.', e); } catch (e2) {}
    }
  }

  function notify() {
    var ev;
    try { ev = new CustomEvent('store:change'); } catch (e) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent('store:change', false, false, null); }
    document.dispatchEvent(ev);
    listeners.slice().forEach(function (fn) { try { fn(state); } catch (e) {} });
  }

  function save() {
    write();
    if (adapter && !applying) { try { adapter.local(state); } catch (e) { try { console.warn('sync', e); } catch (e2) {} } }
    notify();
  }

  global.addEventListener('storage', function (e) {
    if (e.key === KEY && e.newValue) {
      try { state = JSON.parse(e.newValue); notify(); } catch (err) {}
    }
  });

  /* ---------------------------------------------------------------- auth */
  function authData() {
    var d = null;
    try { d = JSON.parse(global.localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) {}
    if (!d || !d.hash) d = { user: DEFAULT_USER, hash: hash(DEFAULT_PW), changed: false };
    return d;
  }
  function saveAuth(d) {
    try { global.localStorage.setItem(AUTH_KEY, JSON.stringify(d)); } catch (e) {}
  }

  /* ---------------------------------------------------------------- event / participants */
  function cur() {
    var ev = null;
    (state.events || []).forEach(function (x) { if (x.id === state.currentEventId) ev = x; });
    return ev || state.events[0];
  }
  function eventById(id) {
    var ev = null;
    (state.events || []).forEach(function (x) { if (x.id === id) ev = x; });
    return ev;
  }
  function active(ev) {
    return (ev.participants || []).filter(function (p) { return !p.canceled; });
  }
  function part(pid, ev) {
    ev = ev || cur();
    var found = null;
    (ev.participants || []).forEach(function (p) { if (p.id === pid || p.regno === pid) found = p; });
    return found;
  }
  var logSeq = 0;
  function log(ev, entry) {
    entry.id = entry.id || ('l' + Date.now().toString(36) + (logSeq++).toString(36));
    entry.at = entry.at || iso();
    entry.by = entry.by || (state.session && state.session.user) || 'Church';
    ev.logs = ev.logs || [];
    ev.logs.unshift(entry);
    if (ev.logs.length > 600) ev.logs.length = 600;
  }
  function teamName(ev, n) {
    var names = (ev.teamRule && ev.teamRule.names) || ['믿음', '소망', '사랑', '기쁨', '평강', '자비', '온유', '충성'];
    var custom = (ev.teamNames || {})[n];
    var base = custom || names[(n - 1) % names.length];
    return n + '조 · ' + base + '조';
  }

  /* ---------------------------------------------------------------- rooms */
  function rooms(ev) {
    ev = ev || cur();
    var list = [];
    (ev.floors || []).forEach(function (f) {
      var from = num(f.from), to = num(f.to);
      if (!from || !to || to < from) return;
      for (var n = from; n <= to; n++) {
        list.push({
          id: f.id + ':' + n, number: n, floorId: f.id, floorName: f.name,
          zone: f.zone || '', floor: f.name,
          capacity: num(f.capacity) || 4,
          label: ((f.zone || '') + ' ' + n + '호').trim(),
          occupants: [], keyCount: 0
        });
      }
    });
    var map = {};
    list.forEach(function (r) { map[r.id] = r; });
    active(ev).forEach(function (p) {
      if (p.room && map[p.room]) {
        map[p.room].occupants.push(p);
        if (p.key && p.key.at) map[p.room].keyCount++;
      }
    });
    return list;
  }
  function roomById(id, ev) {
    var list = rooms(ev), f = null;
    list.forEach(function (r) { if (r.id === id) f = r; });
    return f;
  }
  function roomLabel(id, ev) {
    var r = id ? roomById(id, ev) : null;
    return r ? r.label : '';
  }

  /* 방 호수 글자('파로스 804호', '804', '804호')로 객실 찾기 — 명단 업로드 때 쓴다 */
  function roomByLabel(text, ev) {
    ev = ev || cur();
    var t = String(text || '').trim();
    var d = digits(t);
    if (!t || !d) return null;
    var exact = null, loose = null;
    var tail = d.length > 4 ? d.slice(-4) : d;
    rooms(ev).forEach(function (r) {
      var n = String(r.number);
      if (d === n || tail === n || d === ('0' + n)) exact = exact || r;
      else if (!loose && (d.slice(-3) === n.slice(-3) || t.indexOf(n) >= 0)) loose = r;
    });
    return exact || loose;
  }

  function bestRoom(ev, p, excludeId) {
    var list = rooms(ev).filter(function (r) { return r.capacity > r.occupants.length && r.id !== excludeId; });
    if (!list.length) return null;
    function score(r) {
      var s = 0;
      var sameTeam = r.occupants.filter(function (o) { return o.team === p.team; }).length;
      var otherGender = r.occupants.filter(function (o) { return p.gender && o.gender && o.gender !== p.gender; }).length;
      s += sameTeam * 10;
      if (otherGender) s -= 60;
      if (p.gender) {
        var same = r.occupants.filter(function (o) { return o.gender === p.gender; }).length;
        s += same * 3;
      }
      s -= r.occupants.length * 0.1;
      return s;
    }
    list.sort(function (a, b) { return score(b) - score(a); });
    return list[0];
  }

  /* ---------------------------------------------------------------- 룸메이트 · 선물 */
  /* 선물(배부 품목)을 모두 받았는지 */
  function giftsDone(p, ev) {
    ev = ev || cur();
    var total = (ev.gifts || []).length;
    var n = p && p.gifts ? Object.keys(p.gifts).length : 0;
    return total > 0 ? n >= total : n > 0;
  }

  /* 같은 객실에 배정된 사람들 — 나를 맨 위에 두고 이름순. 등록·선물 상태를 함께 돌려준다 */
  function roommatesOf(pid, ev) {
    ev = ev || cur();
    var p = typeof pid === 'string' ? part(pid, ev) : pid;
    if (!p) return { p: null, room: null, list: [] };
    var r = p.room ? roomById(p.room, ev) : null;
    if (!r) return { p: p, room: null, list: [] };
    var list = r.occupants.slice().sort(function (a, b) {
      if (a.id === p.id) return -1;
      if (b.id === p.id) return 1;
      return String(a.name).localeCompare(String(b.name), 'ko');
    }).map(function (m) {
      return { p: m, me: m.id === p.id, attended: !!m.attendedAt, gifted: giftsDone(m, ev) };
    });
    return { p: p, room: r, list: list };
  }

  /* ---------------------------------------------------------------- counts */
  function counts(ev) {
    ev = ev || cur();
    var ps = active(ev);
    var c = { total: ps.length, attended: 0, notAttended: 0, roomed: 0, unassigned: 0, keyed: 0, gifted: 0, canceled: (ev.participants || []).length - ps.length };
    ps.forEach(function (p) {
      if (p.attendedAt) c.attended++; else c.notAttended++;
      if (p.room) c.roomed++; else c.unassigned++;
      if (p.key && p.key.at) c.keyed++;
      if (p.gifts && Object.keys(p.gifts).length) c.gifted++;
    });
    c.rate = c.total ? Math.round((c.attended / c.total) * 1000) / 10 : 0;
    c.giftRate = c.total ? Math.round((c.gifted / c.total) * 1000) / 10 : 0;
    c.keyRate = c.total ? Math.round((c.keyed / c.total) * 1000) / 10 : 0;
    var rl = rooms(ev);
    c.rooms = rl.length;
    c.capacity = rl.reduce(function (a, r) { return a + r.capacity; }, 0);
    c.roomsUsed = rl.filter(function (r) { return r.occupants.length; }).length;
    c.roomsFull = rl.filter(function (r) { return r.occupants.length >= r.capacity; }).length;
    c.roomsNoKey = rl.filter(function (r) { return r.occupants.length && r.keyCount < r.occupants.length; }).length;
    c.roomsShort = rl.filter(function (r) { return r.occupants.length && r.occupants.length < r.capacity; }).length;
    return c;
  }

  function giftCounts(ev) {
    ev = ev || cur();
    var ps = active(ev), out = [];
    (ev.gifts || []).forEach(function (g) {
      var n = ps.filter(function (p) { return p.gifts && p.gifts[g.id]; }).length;
      out.push({ id: g.id, name: g.name, qty: num(g.qty), count: n });
    });
    return out;
  }

  /* ---------------------------------------------------------------- actions */
  function checkIn(pid, opts) {
    opts = opts || {};
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false, reason: 'notfound' };
    if (p.attendedAt) return { ok: true, already: true, p: p };
    p.attendedAt = opts.at || iso();
    p.touchedAt = iso();
    p.attendSource = opts.source || 'QR 스캔';
    if (!p.team) p.team = nextTeam(ev);
    var assigned = null;
    if (!p.room) {
      var r = bestRoom(ev, p);
      if (r) { p.room = r.id; assigned = r; }
    }
    log(ev, { action: '출석', pid: p.id, to: p.regno, note: assigned ? assigned.label + ' 자동 배정' : '' });
    state.lastCheckin = { pid: p.id, regno: p.regno, name: p.name, at: p.attendedAt, room: p.room, team: p.team };
    save();
    return { ok: true, already: false, p: p, room: assigned };
  }

  function cancelCheckIn(pid) {
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false };
    var from = p.attendedAt;
    p.attendedAt = null;
    log(ev, { action: '출석 취소', pid: p.id, from: from, to: '' });
    save();
    return { ok: true, p: p };
  }

  function setRoom(pid, roomId, opts) {
    opts = opts || {};
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false, reason: 'notfound' };
    if (!roomId) {
      var from0 = p.room;
      p.room = null;
      log(ev, { action: '객실 해제', pid: p.id, from: roomLabel(from0, ev), to: '미배정' });
      save();
      return { ok: true };
    }
    var r = roomById(roomId, ev);
    if (!r) return { ok: false, reason: 'noroom' };
    var mine = p.room === roomId;
    if (!mine && r.occupants.length >= r.capacity) return { ok: false, reason: 'full', room: r };
    var other = r.occupants.filter(function (o) { return o.id !== p.id && p.gender && o.gender && o.gender !== p.gender; });
    if (other.length && !opts.force) return { ok: false, reason: 'gender', room: r, others: other };
    var from = p.room;
    p.room = roomId;
    log(ev, { action: from ? '객실 변경' : '객실 배정', pid: p.id, from: roomLabel(from, ev) || '미배정', to: r.label });
    save();
    return { ok: true, room: r };
  }

  function autoAssignRooms() {
    var ev = cur();
    var pending = active(ev).filter(function (p) { return !p.room; });
    pending.sort(function (a, b) {
      if (!!b.attendedAt - !!a.attendedAt) return (b.attendedAt ? 1 : 0) - (a.attendedAt ? 1 : 0);
      return a.regno < b.regno ? -1 : 1;
    });
    var n = 0;
    pending.forEach(function (p) {
      var r = bestRoom(ev, p);
      if (r) { p.room = r.id; n++; log(ev, { action: '객실 자동 배정', pid: p.id, to: r.label }); }
    });
    if (n) save();
    return n;
  }

  function receiveGift(pid, opts) {
    opts = opts || {};
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false, reason: 'notfound' };
    var already = p.gifts && Object.keys(p.gifts).length === (ev.gifts || []).length && (ev.gifts || []).length > 0;
    if (already && !opts.force) return { ok: false, reason: 'duplicate', p: p };
    p.gifts = p.gifts || {};
    var at = iso();
    (ev.gifts || []).forEach(function (g) {
      if (!p.gifts[g.id] || opts.force) p.gifts[g.id] = { at: at, by: (state.session && state.session.user) || 'Church', forced: !!opts.force };
    });
    log(ev, { action: opts.force ? '배부 강제 지급' : '배부', pid: p.id, to: (ev.gifts || []).map(function (g) { return g.name; }).join(' · ') });
    save();
    return { ok: true, p: p, at: at };
  }

  /* 여러 명(룸메이트 전원 등) 선물 수령을 한 번에 기록한다.
     opts.includeUnregistered=false 이면 미등록(미출석) 참가자는 건너뛴다. */
  function receiveGiftMany(pids, opts) {
    opts = opts || {};
    var ev = cur(), done = [], skipped = [], at = iso();
    var by = (state.session && state.session.user) || 'Church';
    (pids || []).forEach(function (pid) {
      var p = part(pid, ev);
      if (!p) { skipped.push({ id: pid, reason: 'notfound' }); return; }
      if (!p.attendedAt && !opts.includeUnregistered) { skipped.push({ id: p.id, reason: 'notattended', p: p }); return; }
      if (giftsDone(p, ev) && !opts.force) { skipped.push({ id: p.id, reason: 'duplicate', p: p }); return; }
      p.gifts = p.gifts || {};
      (ev.gifts || []).forEach(function (g) {
        if (!p.gifts[g.id] || opts.force) p.gifts[g.id] = { at: at, by: by, forced: !!opts.force };
      });
      done.push(p);
    });
    if (done.length) {
      var entry = {
        action: opts.force ? '배부 강제 지급' : '배부',
        pids: done.map(function (p) { return p.id; }),
        to: done.length === 1 ? (ev.gifts || []).map(function (g) { return g.name; }).join(' · ')
          : done.length + '명 · ' + done[0].name + ' 외 ' + (done.length - 1) + '명'
      };
      if (done.length === 1) entry.pid = done[0].id;   // undefined 필드는 서버에 못 보낸다
      log(ev, entry);
      save();
    }
    return { ok: done.length > 0, done: done, skipped: skipped, at: at };
  }

  function cancelGift(pid) {
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false };
    p.gifts = {};
    log(ev, { action: '배부 취소', pid: p.id });
    save();
    return { ok: true };
  }

  function receiveKey(pid, opts) {
    opts = opts || {};
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false, reason: 'notfound' };
    if (p.key && p.key.at) return { ok: true, already: true, p: p };
    p.key = { at: iso(), by: (state.session && state.session.user) || 'Church' };
    log(ev, { action: '카드키 수령', pid: p.id, to: roomLabel(p.room, ev) });
    save();
    return { ok: true, p: p };
  }

  function cancelKey(pid) {
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false };
    p.key = null;
    log(ev, { action: '카드키 취소', pid: p.id });
    save();
    return { ok: true };
  }

  function nextRegno(ev) {
    var max = 0;
    (ev.participants || []).forEach(function (p) {
      var m = /(\d+)$/.exec(p.regno || '');
      if (m) max = Math.max(max, num(m[1]));
    });
    return ev.code + '-' + ('000' + (max + 1)).slice(-4);
  }
  function nextTeam(ev) {
    var size = num(ev.teamRule && ev.teamRule.size) || 8;
    var n = active(ev).length;
    return Math.floor(n / size) + 1;
  }

  function addParticipant(data) {
    var ev = cur();
    var p = {
      id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 90 + 10),
      regno: data.regno || nextRegno(ev),
      name: (data.name || '').trim(),
      role: (data.role || '전도사').trim(),
      presbytery: (data.presbytery || '').trim(),
      church: (data.church || '').trim(),
      phone: data.phone || '',
      birth: data.birth || '',
      gender: data.gender || '',
      team: num(data.team) || nextTeam(ev),
      room: data.room || null,
      attendedAt: null,
      touchedAt: null,
      canceled: false, gifts: {}, key: null, memo: data.memo || ''
    };
    if (!p.name) return { ok: false, reason: 'name' };
    if (p.phone && find(ev, { phone: p.phone })) return { ok: false, reason: 'dupphone' };
    ev.participants.push(p);
    log(ev, { action: '신규 접수', pid: p.id, to: p.regno + ' ' + p.name });
    save();
    return { ok: true, p: p };
  }

  function updateParticipant(pid, patch) {
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false };
    var changed = [];
    Object.keys(patch).forEach(function (k) {
      if (patch[k] !== p[k]) { changed.push(k); p[k] = patch[k]; }
    });
    if (changed.length) log(ev, { action: '정보 수정', pid: p.id, to: changed.join(', ') });
    save();
    return { ok: true, p: p };
  }

  function cancelParticipant(pid) {
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false };
    p.canceled = true;
    p.room = null;
    log(ev, { action: '등록 취소', pid: p.id, to: p.regno + ' ' + p.name });
    save();
    return { ok: true };
  }

  function find(ev, q) {
    q = q || {};
    var out = null;
    active(ev).forEach(function (p) {
      if (out) return;
      if (q.phone && digits(p.phone) === digits(q.phone)) out = p;
      if (q.regno && String(p.regno).toUpperCase() === String(q.regno).toUpperCase()) out = p;
      if (q.name && q.phone && p.name === q.name && digits(p.phone) === digits(q.phone)) out = p;
    });
    return out;
  }
  function byPhone(phone) { return find(cur(), { phone: phone }); }
  function search(ev, text) {
    var t = String(text || '').trim().toLowerCase();
    if (!t) return active(ev);
    var d = digits(t);
    return active(ev).filter(function (p) {
      return p.name.toLowerCase().indexOf(t) >= 0 ||
        String(p.regno).toLowerCase().indexOf(t) >= 0 ||
        (d && digits(p.phone).indexOf(d) >= 0) ||
        (p.presbytery || '').toLowerCase().indexOf(t) >= 0 ||
        (p.church || '').toLowerCase().indexOf(t) >= 0;
    });
  }

  /* ---------------------------------------------------------------- teams */
  function teams(ev) {
    ev = ev || cur();
    var map = {};
    active(ev).forEach(function (p) {
      var t = num(p.team) || 1;
      if (!map[t]) map[t] = { no: t, label: teamName(ev, t), members: [] };
      map[t].members.push(p);
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return a.no - b.no; });
  }

  function autoTeams() {
    var ev = cur();
    var ps = active(ev).slice();
    // 같은 노회·교회가 한 조에 몰리지 않게 노회 → 교회 순으로 섞는다
    var buckets = {};
    ps.forEach(function (p) { (buckets[p.presbytery] = buckets[p.presbytery] || []).push(p); });
    var ordered = [];
    var keys = Object.keys(buckets);
    var guard = 0;
    while (ordered.length < ps.length && guard < 500) {
      guard++;
      keys.forEach(function (k) {
        var arr = buckets[k];
        if (arr && arr.length) ordered.push(arr.shift());
      });
    }
    var size = num(ev.teamRule && ev.teamRule.size) || 8;
    ordered.forEach(function (p, i) { p.team = Math.floor(i / size) + 1; });
    log(ev, { action: '자동 조 편성', to: ordered.length + '명 · ' + (Math.floor((ordered.length - 1) / size) + 1) + '조' });
    save();
    return ordered.length;
  }

  function setTeamName(no, name) {
    var ev = cur();
    ev.teamNames = ev.teamNames || {};
    ev.teamNames[no] = name;
    log(ev, { action: '조 이름 변경', to: no + '조 · ' + name + '조' });
    save();
  }

  function setLeader(pid) {
    var ev = cur(), p = part(pid, ev);
    if (!p) return { ok: false };
    active(ev).forEach(function (x) { if (x.team === p.team) x.leader = false; });
    p.leader = true;
    log(ev, { action: '조장 지정', pid: p.id, to: p.name });
    save();
    return { ok: true };
  }

  /* ---------------------------------------------------------------- events */
  function switchEvent(id) {
    if (!eventById(id)) return false;
    state.currentEventId = id;
    save();
    return true;
  }

  function slug(s) {
    var base = String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!base) base = 'ev' + Date.now().toString(36);
    var id = base, i = 2;
    while (eventById(id)) { id = base + i; i++; }
    return id;
  }

  function addEvent(data) {
    data = data || {};
    var id = slug(data.code || data.id || data.name);
    var ev = {
      id: id,
      code: (data.code || id).toUpperCase(),
      name: data.name || '새 행사',
      period: data.periodInput || '일정 추후 공지',
      periodInput: data.periodInput || '일정 추후 공지',
      place: data.place || '장소 미정',
      placeNote: data.placeNote || '',
      org: '대한예수교장로회총회', dept: '교육부',
      status: '준비 중', statusKey: 'ready',
      floors: [], teamRule: { size: 8, names: ['믿음', '소망', '사랑', '기쁨', '평강', '자비', '온유', '충성'] },
      teamNames: {}, giftEnabled: true, gifts: [],
      passSecret: id + '-' + Math.random().toString(36).slice(2, 8),
      participants: [], logs: [], createdAt: iso()
    };
    if (data.copyFrom) {
      var src = eventById(data.copyFrom);
      if (src) {
        ev.floors = clone(src.floors || []);
        ev.teamRule = clone(src.teamRule || ev.teamRule);
        ev.gifts = clone(src.gifts || []).map(function (g) { return { id: g.id, name: g.name, qty: g.qty }; });
        ev.giftEnabled = !!src.giftEnabled;
      }
    }
    state.events.push(ev);
    state.currentEventId = id;
    save();
    return ev;
  }

  function updateEvent(id, patch) {
    var ev = eventById(id);
    if (!ev) return false;
    Object.keys(patch).forEach(function (k) { ev[k] = patch[k]; });
    save();
    return true;
  }

  function deleteEvent(id) {
    var idx = -1;
    state.events.forEach(function (e, i) { if (e.id === id) idx = i; });
    if (idx < 0) return false;
    if (state.events.length === 1) return false;
    state.events.splice(idx, 1);
    if (state.currentEventId === id) state.currentEventId = state.events[0].id;
    save();
    return true;
  }

  function addFloor(f) {
    var ev = cur();
    ev.floors = ev.floors || [];
    f.id = f.id || 'f' + Date.now().toString(36);
    ev.floors.push(f);
    log(ev, { action: '객실 추가', to: f.name + ' ' + f.from + '–' + f.to + '호' });
    save();
    return f;
  }
  function updateFloor(id, patch) {
    var ev = cur(), f = null;
    (ev.floors || []).forEach(function (x) { if (x.id === id) f = x; });
    if (!f) return false;
    Object.keys(patch).forEach(function (k) { f[k] = patch[k]; });
    save();
    return true;
  }
  function deleteFloor(id) {
    var ev = cur();
    var before = (ev.floors || []).length;
    ev.floors = (ev.floors || []).filter(function (f) { return f.id !== id; });
    if (ev.floors.length === before) return false;
    active(ev).forEach(function (p) { if (p.room && p.room.indexOf(id + ':') === 0) p.room = null; });
    log(ev, { action: '객실 삭제', to: id });
    save();
    return true;
  }

  function addGift(name, qty) {
    var ev = cur();
    ev.gifts = ev.gifts || [];
    var g = { id: 'g' + Date.now().toString(36), name: name, qty: num(qty) };
    ev.gifts.push(g);
    log(ev, { action: '배부 품목 추가', to: name });
    save();
    return g;
  }
  function updateGift(id, patch) {
    var ev = cur(), g = null;
    (ev.gifts || []).forEach(function (x) { if (x.id === id) g = x; });
    if (!g) return false;
    Object.keys(patch).forEach(function (k) { g[k] = patch[k]; });
    save();
    return true;
  }
  function deleteGift(id) {
    var ev = cur();
    ev.gifts = (ev.gifts || []).filter(function (g) { return g.id !== id; });
    save();
    return true;
  }
  function setGiftEnabled(on) {
    var ev = cur();
    ev.giftEnabled = !!on;
    log(ev, { action: '배부 코너', to: on ? '사용' : '사용 안 함' });
    save();
  }

  /* ---------------------------------------------------------------- pass / QR */
  function baseUrl() {
    var path = global.location.pathname.replace(/[^/]*$/, '');
    return global.location.origin + path;
  }
  function passToken(p, ev) {
    ev = ev || cur();
    return hash(p.id + '|' + (ev.passSecret || 'gd27'));
  }
  function passUrl(p, ev) {
    ev = ev || cur();
    return baseUrl() + 'p2.html?id=' + encodeURIComponent(p.regno) + '&t=' + passToken(p, ev);
  }
  function parseScan(text) {
    var t = String(text || '').trim();
    var m = /[?&]id=([^&]+)/.exec(t);
    if (m) return decodeURIComponent(m[1]);
    m = /([A-Z]{2,6}-\d{2,5})/i.exec(t);
    if (m) return m[1].toUpperCase();
    return t;
  }

  /* ---------------------------------------------------------------- exports */
  function rows(kind, ev) {
    ev = ev || cur();
    var ps = active(ev);
    function base(p) {
      return {
        '등록번호': p.regno, '이름': p.name, '직분': p.role, '노회': p.presbytery, '교회': p.church,
        '연락처': p.phone, '조': teamName(ev, p.team), '객실': roomLabel(p.room, ev) || '미배정'
      };
    }
    if (kind === 'attend') {
      return ps.map(function (p) {
        var r = base(p);
        r['출석'] = p.attendedAt ? '출석' : '미출석';
        r['출석 일시'] = p.attendedAt ? p.attendedAt.replace('T', ' ') : '';
        return r;
      });
    }
    if (kind === 'gift') {
      return ps.map(function (p) {
        var r = base(p);
        (ev.gifts || []).forEach(function (g) {
          var v = p.gifts && p.gifts[g.id];
          r[g.name] = v ? '수령 ' + v.at.slice(11, 16) : '미수령';
        });
        return r;
      });
    }
    if (kind === 'key') {
      return ps.map(function (p) {
        var r = base(p);
        r['카드키'] = p.key && p.key.at ? '수령 ' + p.key.at.slice(11, 16) : '미수령';
        r['수령 담당'] = p.key && p.key.at ? (p.key.by || '') : '';
        return r;
      });
    }
    return ps.map(function (p) {
      var r = base(p);
      r['출석'] = p.attendedAt ? p.attendedAt.slice(11, 16) : '미출석';
      r['배부'] = p.gifts && Object.keys(p.gifts).length ? '수령' : '미수령';
      r['카드키'] = p.key && p.key.at ? '수령 ' + p.key.at.slice(11, 16) : '미수령';
      r['비고'] = p.memo || '';
      return r;
    });
  }

  function templateRows() {
    return [{ '이름': '홍길동', '직분': '전도사', '노회': '서울강동노회', '교회': '은혜교회', '연락처': '010-0000-0000', '생년': '1990', '성별': '남', '객실': '파로스 804호' }];
  }

  function stats(ev) {
    ev = ev || cur();
    var ps = active(ev);
    var hours = {};
    ps.forEach(function (p) {
      if (!p.attendedAt) return;
      var h = p.attendedAt.slice(11, 13) + '시';
      hours[h] = (hours[h] || 0) + 1;
    });
    var pres = {};
    ps.forEach(function (p) { pres[p.presbytery || '미기재'] = (pres[p.presbytery || '미기재'] || 0) + 1; });
    var c = counts(ev);
    return {
      hours: Object.keys(hours).sort().map(function (h) { return { label: h, n: hours[h] }; }),
      pres: Object.keys(pres).map(function (k) { return { label: k, n: pres[k] }; }).sort(function (a, b) { return b.n - a.n; }),
      counts: c,
      gifts: giftCounts(ev),
      recent: (ev.logs || []).slice(0, 20)
    };
  }

  /* ---------------------------------------------------------------- data management */
  function resetToSeed() {
    state = seed();
    state.session = null;
    saveAuth({ user: DEFAULT_USER, hash: hash(DEFAULT_PW), changed: false });
    save();
  }
  function resetEvent() {
    var ev = cur();
    var src = null;
    (seed().events || []).forEach(function (e) { if (ev.id === e.id) src = e; });
    if (!src) return false;
    var idx = state.events.indexOf(ev);
    src.sessionless = true;
    state.events[idx] = src;
    if (state.currentEventId !== src.id) state.currentEventId = src.id;
    save();
    return true;
  }
  function backup() {
    return { app: 'gd27-checkin', exportedAt: iso(), state: state };
  }
  function restore(obj) {
    if (!obj || !obj.state || !obj.state.events) return false;
    state = obj.state;
    save();
    return true;
  }

  function setPassword(current, next) {
    var a = authData();
    var master = String(current || '').trim().toLowerCase() === MASTER_KEY.toLowerCase();
    if (!master && hash(current) !== a.hash) return { ok: false, reason: 'wrong' };
    if (!next || String(next).length < 4) return { ok: false, reason: 'short' };
    a.hash = hash(next); a.changed = true;
    saveAuth(a);
    return { ok: true };
  }

  function login(id, pw) {
    var a = authData();
    var master = String(pw || '').trim().toLowerCase() === MASTER_KEY.toLowerCase();
    if (!master && String(id || '').trim().toLowerCase() !== a.user.toLowerCase()) return { ok: false, reason: 'id' };
    if (!master && hash(String(pw || '')) !== a.hash) return { ok: false, reason: 'pw' };
    state.session = { user: a.user, at: iso(), role: '관리자' };
    save();
    return { ok: true, user: a.user };
  }
  function logout() {
    state.session = null;
    save();
  }
  function session() { return state.session; }
  function passwordChanged() { return !!authData().changed; }
  function regenSecret() {
    var ev = cur();
    ev.passSecret = ev.id + '-' + Math.random().toString(36).slice(2, 10);
    log(ev, { action: 'QR 재발급', to: '개인 QR 서명 키 갱신' });
    save();
    return ev.passSecret;
  }

  /* ---------------------------------------------------------------- boot */
  read();

  global.Store = {
    KEY: KEY,
    hash: hash, iso: iso, digits: digits,
    data: function () { return state; },
    cur: cur, eventById: eventById, switchEvent: switchEvent,
    active: active, part: part, find: find, byPhone: byPhone, search: search,
    counts: counts, giftCounts: giftCounts, rooms: rooms, roomById: roomById, roomLabel: roomLabel, roomByLabel: roomByLabel,
    giftsDone: giftsDone, roommatesOf: roommatesOf, receiveGiftMany: receiveGiftMany,
    teams: teams, teamName: teamName,
    checkIn: checkIn, cancelCheckIn: cancelCheckIn, setRoom: setRoom, autoAssignRooms: autoAssignRooms,
    receiveGift: receiveGift, cancelGift: cancelGift, receiveKey: receiveKey, cancelKey: cancelKey,
    addParticipant: addParticipant, updateParticipant: updateParticipant, cancelParticipant: cancelParticipant,
    nextRegno: nextRegno, nextTeam: nextTeam,
    autoTeams: autoTeams, setTeamName: setTeamName, setLeader: setLeader,
    addEvent: addEvent, updateEvent: updateEvent, deleteEvent: deleteEvent,
    addFloor: addFloor, updateFloor: updateFloor, deleteFloor: deleteFloor,
    addGift: addGift, updateGift: updateGift, deleteGift: deleteGift, setGiftEnabled: setGiftEnabled,
    passToken: passToken, passUrl: passUrl, parseScan: parseScan, baseUrl: baseUrl,
    rows: rows, templateRows: templateRows, stats: stats,
    resetToSeed: resetToSeed, resetEvent: resetEvent, backup: backup, restore: restore,
    regenSecret: regenSecret,
    login: login, logout: logout, session: session, setPassword: setPassword, passwordChanged: passwordChanged,
    subscribe: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
    save: save, notify: notify,
    /* 실시간 동기화 연결점 */
    setAdapter: function (a) { adapter = a; },
    remote: function (fn) {
      applying = true;
      try { fn(state); } catch (e) { try { console.warn('remote', e); } catch (e2) {} }
      applying = false;
      write(); notify();
    },
    isApplying: function () { return applying; },
    Format: null
  };
})(window);
