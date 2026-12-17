/* =========================================================================
   「대나무 숲」 — 이야기 목록·사연 폼 동작
   · 목록에 보이는 것은 제목·닉네임·성별·학교급뿐. 본문(body)은 목록에 절대 올리지 않는다.
   · 저장처는 config.js 의 appsScriptUrl 하나로 갈린다.
       - 비어 있음  : localStorage (임시·검수용)
       - 주소 있음  : Google Apps Script → Google 시트
         GET  (JSONP)  action=list  → 공개 항목만(본문 없음)
         GET  (JSONP)  action=full&key=<해시> → 비밀번호 통과 뒤 본문까지
         POST (no-cors, text/plain) action=add → 사연 저장
   · 「전체 사연 보기」 — config.js 의 viewerKeys 해시와 맞을 때만 연다.
     본문은 비밀번호를 통과하기 전에는 응답에도 DOM에도 들어오지 않는다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.REEDS_CONFIG || {};
  var SAMPLES = Array.isArray(window.REEDS_SAMPLES) ? window.REEDS_SAMPLES : [];
  var LS_USER = 'reeds_local_stories_v1';
  var LS_CACHE = 'reeds_remote_cache_v1';
  var LS_BODY = 'reeds_local_bodies_v1';   // 로컬 모드에서만. 열람 화면이 열릴 때 읽는다.
  var LS_PHONE = 'reeds_local_phones_v1'; // 전화 상담 번호 — 목록과 따로, 잠금 화면에서만
  var SHOW_N = 8;

  /* 상담 등급 — 값만 늘리면 카드가 알아서 따라간다 */
  var LEVELS = {
    urgent: { label: '긴급 상담', cls: 'lv-urgent' },
    phone:  { label: '전화 상담', cls: 'lv-phone' },
    normal: { label: '일반 상담', cls: 'lv-normal' }
  };
  function levelOf(s) { return LEVELS[s && s.level] ? s.level : 'normal'; }

  var state = {
    local: [],      // 로컬 모드에서 이 브라우저에 남긴 사연 (최신이 앞)
    remote: [],     // 구글 시트에서 받아 온 사연 (최신이 앞)
    pending: [],    // 시트로 보냈지만 아직 목록 응답에 안 들어온 사연
    open: false,
    sending: false,
    highlight: null,
    viewing: false      // 전체 사연 열람 화면이 열려 있는가
  };

  /* 열람용 — 비밀번호를 통과한 뒤에만 채워진다(id → 본문). 닫으면 비운다. */
  var bodies = {};
  var phones = {};
  var KEYS = [];
  var sampleIds = {};

  function $(id) { return document.getElementById(id); }
  var el = {
    count: $('storyCount'), list: $('stories'), empty: $('storiesEmpty'), more: $('moreBtn'),
    form: $('storyForm'), done: $('done'), err: $('formErr'), submit: $('submitBtn'), again: $('againBtn'),
    bodyCount: $('bodyCount'), fNick: $('fNick'), fTitle: $('fTitle'), fBody: $('fBody'),
    viewAll: $('viewAllBtn'),
    keyLayer: $('keyLayer'), keyScrim: $('keyScrim'), keyForm: $('keyForm'), keyInput: $('keyInput'),
    keyErr: $('keyErr'), keyOpen: $('keyOpenBtn'), keyCancel: $('keyCancelBtn'),
    viewerLayer: $('viewerLayer'), viewerList: $('fullList'), viewerEmpty: $('fullEmpty'),
    viewerCount: $('viewerCount'), viewerClose: $('viewerClose'), viewerClose2: $('viewerClose2')
  };

  function isRemote() { return !!(CFG.appsScriptUrl && String(CFG.appsScriptUrl).trim()); }
  function showSamples() { return CFG.showSamples !== false; }

  function clean(v, max) {
    return String(v == null ? '' : v).replace(/\u0000/g, '').trim().slice(0, max || 200);
  }
  function normalizeStory(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var s = {
      id: String(raw.id || raw.createdAt || Math.random().toString(36).slice(2)),
      title: clean(raw.title, 60),
      nickname: clean(raw.nickname, 20),
      gender: clean(raw.gender, 4),
      school: clean(raw.school, 8),
      createdAt: raw.createdAt || raw.time || '',
      answered: raw.answered === true || raw.answered === 'true' || !!(raw.answer && String(raw.answer).trim()),
      answer: clean(raw.answer || raw.reply || '', 400),   // 저장만 한다. 목록·화면에는 내보내지 않는다.
      level: clean(raw.level, 12),
      phone: clean(raw.phone, 24)   // 잠금을 연 화면에서만 쓴다
    };
    if (!s.title) return null;
    return s;
  }

  /* 최근 7일 안에 들어온 사연인가 — 오늘이 언제든 자동 계산 */
  function isNewStory(s) {
    var t = Date.parse(s.createdAt || '');
    if (!t) return false;
    var diff = Date.now() - t;
    return diff >= 0 && diff < 7 * 24 * 60 * 60 * 1000;
  }

  /* 2026.12.16 — 같은 형식으로만 */
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '.' + (m < 10 ? '0' + m : m) + '.' + (day < 10 ? '0' + day : day);
  }

  /* ── 저장된 것 읽기/쓰기 ─────────────────────────────── */
  function loadLocal() {
    try {
      var a = JSON.parse(localStorage.getItem(LS_USER) || '[]');
      state.local = (Array.isArray(a) ? a : []).map(normalizeStory).filter(Boolean);
    } catch (e) { state.local = []; }
  }
  function saveLocal() {
    try { localStorage.setItem(LS_USER, JSON.stringify(state.local)); } catch (e) {}
  }

  /* 로컬 모드의 본문 — 목록 데이터와 따로 둔다. 열람 화면이 열릴 때만 읽는다. */
  function loadLocalBodies() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_BODY) || '{}');
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  function saveLocalBody(id, body) {
    if (!id) return;
    var o = loadLocalBodies();
    o[id] = String(body || '');
    try { localStorage.setItem(LS_BODY, JSON.stringify(o)); } catch (e) {}
  }

  /* 전화 상담 번호 — 목록 데이터와 섞지 않는다 */
  function loadLocalPhones() {
    try {
      var o = JSON.parse(localStorage.getItem(LS_PHONE) || '{}');
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  function saveLocalPhone(id, phone) {
    if (!id || !phone) return;
    var o = loadLocalPhones();
    o[id] = String(phone);
    try { localStorage.setItem(LS_PHONE, JSON.stringify(o)); } catch (e) {}
  }
  function loadCache() {
    try {
      var a = JSON.parse(localStorage.getItem(LS_CACHE) || '[]');
      state.remote = (Array.isArray(a) ? a : []).map(normalizeStory).filter(Boolean);
    } catch (e) { state.remote = []; }
  }

  /* ── 화면에 보일 목록 (최신 → 예시 순) ────────────────── */
  function buildList() {
    var out = [], seen = {};
    function add(s) {
      if (!s) return;
      var key = s.id || (s.nickname + '|' + s.title);
      if (seen[key]) return;
      seen[key] = 1;
      out.push(s);
    }
    if (isRemote()) {
      state.pending.forEach(add);
      state.remote.forEach(add);
    } else {
      state.local.forEach(add);
    }
    if (showSamples()) SAMPLES.forEach(add);
    return out;
  }

  function badge(cls, text) {
    var b = document.createElement('span');
    b.className = 'badge ' + cls;
    b.textContent = text;
    return b;
  }

  /* 줄 하나에 들어가는 카드 수·한 번에 보이는 줄 수 */
  var ROW_N = 10;
  var PAGE_ROWS = 1;
  var PAGE_N = ROW_N * PAGE_ROWS;
  /* 줄마다 속도·시작점을 다르게(교차) — 한 줄 한 바퀴 35~50초, 눈에 보이되 담담한 정도 */
  var ROW_STYLE = [
    { dur: 42, delay: 0 },
    { dur: 38, delay: -14 },
    { dur: 46, delay: -27 },
    { dur: 40, delay: -9 },
    { dur: 48, delay: -33 },
    { dur: 36, delay: -5 }
  ];

  function makeCard(s, no) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'mq-card';

    /* 1줄: NEW · 상담 등급 */
    var top = document.createElement('span');
    top.className = 'c-top';
    if (isNewStory(s)) top.appendChild(badge('b-new', 'NEW'));
    var lv = LEVELS[levelOf(s)];
    top.appendChild(badge('b-lv ' + lv.cls, lv.label));
    b.appendChild(top);

    /* 제목 */
    var t = document.createElement('span');
    t.className = 'c-t';
    t.textContent = s.title;
    b.appendChild(t);

    /* 연번(왼쪽) · 날짜(오른쪽) */
    var sub = document.createElement('span');
    sub.className = 'c-sub';
    var num = document.createElement('span');
    num.className = 'no';
    num.textContent = no ? String(no) : '';
    sub.appendChild(num);
    var dt = document.createElement('span');
    dt.className = 'c-date';
    dt.textContent = fmtDate(s.createdAt);
    sub.appendChild(dt);
    b.appendChild(sub);

    /* 닉네임 · 성별 · 구분 */
    var m = document.createElement('span');
    m.className = 'c-m';
    m.textContent = [s.nickname, s.gender, s.school].filter(Boolean).join(' · ');
    b.appendChild(m);

    /* 상담 상태 */
    var f = document.createElement('span');
    f.className = 'c-foot';
    f.appendChild(s.answered ? badge('b-done', '상담 완료') : badge('b-wait', '상담 중'));
    b.appendChild(f);

    if (state.highlight && s.id === state.highlight) b.classList.add('is-new');
    return b;
  }

  function makeRow(slice, list, rowIndex) {
    var row = document.createElement('div');
    row.className = 'marquee';
    var st = ROW_STYLE[rowIndex % ROW_STYLE.length];
    row.style.setProperty('--dur', st.dur + 's');
    row.style.setProperty('--delay', st.delay + 's');

    var track = document.createElement('div');
    track.className = 'mq-track';
    var half = document.createElement('div');
    half.className = 'mq-half';
    slice.forEach(function (s, i) {
      half.appendChild(makeCard(s, list.length - (rowIndex * ROW_N + i)));
    });
    track.appendChild(half);

    /* 끊기지 않게 같은 줄을 하나 더 붙인다(화면 읽기·키보드 탭에서는 빼고) */
    var clone = half.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    Array.prototype.forEach.call(clone.querySelectorAll('button'), function (b) { b.tabIndex = -1; });
    track.appendChild(clone);

    row.appendChild(track);

    /* 카드를 누르면 비밀번호 창 — 본문은 그 뒤에만 */
    row.addEventListener('click', function (ev) {
      var card = ev.target.closest ? ev.target.closest('.mq-card') : null;
      if (card) openKey();
    });

    /* 손을 대거나 마우스를 올리면 그 줄만 멈춤 */
    function hold() { row.classList.add('is-held'); }
    function release() { row.classList.remove('is-held'); }
    row.addEventListener('pointerdown', hold);
    row.addEventListener('pointerup', release);
    row.addEventListener('pointercancel', release);
    row.addEventListener('pointerleave', release);

    return row;
  }

  function render() {
    var list = buildList();
    el.count.textContent = list.length.toLocaleString('ko-KR');

    var shown = Math.min(Math.max(state.shown || PAGE_N, PAGE_N), list.length);
    state.shown = shown;

    el.list.textContent = '';
    var rows = Math.ceil(shown / ROW_N);
    for (var r = 0; r < rows; r++) {
      el.list.appendChild(makeRow(list.slice(r * ROW_N, r * ROW_N + ROW_N), list, r));
    }

    el.empty.hidden = list.length > 0;
    var rest = list.length - shown;
    el.more.hidden = rest <= 0;
    el.more.textContent = rest > 0 ? '이야기 더 보기 +' + rest : '접기';
    el.more.setAttribute('aria-expanded', rest > 0 ? 'false' : 'true');

    var dev = $('devbar');
    if (dev) dev.textContent = 'mode: ' + (isRemote() ? 'sheet' : 'local') + ' · stories: ' + list.length;
  }

  el.more.addEventListener('click', function () {
    var total = buildList().length;
    if ((state.shown || PAGE_N) >= total) {
      state.shown = PAGE_N;                 // 다 보았으면 처음 세 줄로
    } else {
      state.shown = (state.shown || PAGE_N) + PAGE_N;
    }
    render();
  });

  /* ── 폼 읽기·검사 ───────────────────────────────────── */
  function checked(name) {
    var n = document.querySelector('input[name="' + name + '"]:checked');
    return n ? n.value : '';
  }
  function readForm() {
    var hpEl = document.querySelector('input[name="website"]');
    var phoneEl = $('fPhone');
    return {
      nickname: el.fNick.value.replace(/\s+/g, ' ').trim(),
      gender: checked('gender'),
      school: checked('school'),
      level: checked('level') || 'normal',
      phone: phoneEl ? phoneEl.value.replace(/[^0-9+\-]/g, '').trim().slice(0, 20) : '',
      title: el.fTitle.value.replace(/\s+/g, ' ').trim(),
      body: el.fBody.value.replace(/\r\n/g, '\n').trim(),
      hp: hpEl ? hpEl.value : ''
    };
  }
  function validate(d) {
    var errs = [];
    if (!d.nickname) errs.push({ field: 'nickname', msg: '닉네임을 적어 주세요.', focus: el.fNick });
    else if (d.nickname.length > 12) errs.push({ field: 'nickname', msg: '닉네임은 12자까지예요.', focus: el.fNick });
    if (!d.gender) errs.push({ field: 'gender', msg: '성별을 골라 주세요.', focus: document.querySelector('input[name="gender"]') });
    if (!d.school) errs.push({ field: 'school', msg: '학교급을 골라 주세요.', focus: document.querySelector('input[name="school"]') });
    if (!d.title) errs.push({ field: 'title', msg: '사연 제목을 적어 주세요.', focus: el.fTitle });
    else if (d.title.length < 2) errs.push({ field: 'title', msg: '제목은 두 글자 이상이면 좋아요.', focus: el.fTitle });
    if (!d.body) errs.push({ field: 'body', msg: '이야기를 적어 주세요.', focus: el.fBody });
    return errs;
  }
  function clearFormErr() {
    el.err.hidden = true;
    el.err.textContent = '';
    Array.prototype.forEach.call(el.form.querySelectorAll('.field.is-invalid'), function (f) {
      f.classList.remove('is-invalid');
    });
    Array.prototype.forEach.call(el.form.querySelectorAll('[aria-invalid]'), function (n) {
      n.removeAttribute('aria-invalid');
    });
  }
  function showErrors(errs) {
    clearFormErr();
    errs.forEach(function (e) {
      var box = el.form.querySelector('.field[data-field="' + e.field + '"]');
      if (box) box.classList.add('is-invalid');
      if (e.focus) e.focus.setAttribute('aria-invalid', 'true');
    });
    el.err.textContent = errs.map(function (e) { return e.msg; }).join(' · ');
    el.err.hidden = false;
    if (errs[0].focus) errs[0].focus.focus();
  }

  function updateBodyCount() {
    if (el.bodyCount) el.bodyCount.textContent = el.fBody.value.length + ' / 2000';
  }

  /* 상담 등급에서 「전화 상담」을 고를 때만 번호 칸을 가로로 펼친다 */
  function syncPhoneRow() {
    var row = $('phoneRow');
    if (!row) return;
    var isPhone = checked('level') === 'phone';
    row.hidden = !isPhone;
    var hint = $('phoneHint');
    if (hint && isPhone) hint.textContent = '전화번호를 넣으시면 상담자만 볼 수 있습니다. 바로 연락드리겠습니다.';
  }

  /* ── 바깥으로 보내기 (Apps Script) ─────────────────────── */
  function sendRemote(d) {
    var payload = JSON.stringify({
      action: 'add',
      nickname: d.nickname,
      gender: d.gender,
      school: d.school,
      level: d.level,
      phone: d.phone,
      title: d.title,
      body: d.body,
      hp: d.hp,
      clientTime: new Date().toISOString()
    });
    /* text/plain + no-cors = 사전 요청(preflight) 없이 곧장 전송 — Apps Script 가 받는 가장 확실한 방법.
       응답은 읽지 않고(opaque), 아래에서 목록을 다시 받아 확인한다. */
    return fetch(CFG.appsScriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: payload
    });
  }

  function jsonp(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var cb = '__reeds_cb_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
      var s = document.createElement('script');
      var timer, done = false;
      function cleanup() {
        done = true;
        clearTimeout(timer);
        try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        if (s.parentNode) s.parentNode.removeChild(s);
      }
      window[cb] = function (data) { if (!done) { cleanup(); resolve(data); } };
      s.onerror = function () { if (!done) { cleanup(); reject(new Error('jsonp-error')); } };
      timer = setTimeout(function () { if (!done) { cleanup(); reject(new Error('jsonp-timeout')); } }, timeoutMs || 9000);
      s.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'callback=' + cb;
      document.head.appendChild(s);
    });
  }

  var refreshing = null;
  function refreshRemote() {
    if (!isRemote()) return Promise.resolve();
    if (refreshing) return refreshing;
    var base = String(CFG.appsScriptUrl);
    refreshing = jsonp(base + (base.indexOf('?') >= 0 ? '&' : '?') + 'action=list&_=' + Date.now())
      .then(function (res) {
        if (!res || !res.ok || !Array.isArray(res.stories)) return;
        var rows = res.stories.map(normalizeStory).filter(Boolean);
        rows.sort(function (a, b) { return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0); });
        state.remote = rows;
        var keys = {};
        rows.forEach(function (r) { keys[r.nickname + '|' + r.title] = 1; });
        state.pending = state.pending.filter(function (p) { return !keys[p.nickname + '|' + p.title]; });
        try { localStorage.setItem(LS_CACHE, JSON.stringify(rows.slice(0, 200))); } catch (e) {}
        render();
      })
      .catch(function () { /* 조용히 — 방금 남긴 사연은 pending 으로 이미 목록에 보인다 */ })
      .then(function () { refreshing = null; });
    return refreshing;
  }

  function scheduleRefresh() {
    [700, 2500, 6000].forEach(function (ms) { setTimeout(refreshRemote, ms); });
  }

  /* ── 남기기 ─────────────────────────────────────────── */
  function setSending(on) {
    el.submit.disabled = !!on;
    el.submit.textContent = on ? '보내는 중…' : '대나무 숲에 털어놓기';
  }
  function showDone() {
    el.form.hidden = true;
    el.done.hidden = false;
  }
  function showFormError(msg) {
    el.err.textContent = msg;
    el.err.hidden = false;
  }

  el.form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (state.sending) return;
    clearFormErr();

    var d = readForm();
    var errs = validate(d);
    if (errs.length) { showErrors(errs); return; }
    if (d.hp) { showDone(); return; } // 숨은 칸을 채운 봇 — 조용히 성공처럼

    state.sending = true;
    setSending(true);

    var job;
    if (isRemote()) {
      job = sendRemote(d).then(function () {
        var s = {
          id: 'pending-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          nickname: d.nickname, gender: d.gender, school: d.school, title: d.title,
          level: d.level, createdAt: new Date().toISOString()
        };
        state.pending.unshift(s);
        state.highlight = s.id;
        state.open = false;
        render();
        scheduleRefresh();
      });
    } else {
      job = Promise.resolve().then(function () {
        var s = {
          id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          nickname: d.nickname, gender: d.gender, school: d.school, title: d.title,
          level: d.level, createdAt: new Date().toISOString()
        };
        state.local.unshift(s);
        saveLocal();
        saveLocalBody(s.id, d.body);
        if (d.level === 'phone') saveLocalPhone(s.id, d.phone);
        state.highlight = s.id;
        state.open = false;
        render();
      });
    }

    job.then(function () {
      state.sending = false;
      setSending(false);
      el.form.reset();
      updateBodyCount();
      syncPhoneRow();
      showDone();
    }).catch(function () {
      state.sending = false;
      setSending(false);
      showFormError('보내지 못했어요. 인터넷 연결을 확인하고 다시 한 번 눌러 주세요.');
    });
  });

  el.form.addEventListener('input', function (ev) {
    var box = ev.target.closest ? ev.target.closest('.field') : null;
    if (box) box.classList.remove('is-invalid');
    if (ev.target === el.fBody) updateBodyCount();
  });
  el.form.addEventListener('change', function (ev) {
    var box = ev.target.closest ? ev.target.closest('.field') : null;
    if (box) box.classList.remove('is-invalid');
    if (ev.target && ev.target.name === 'level') syncPhoneRow();
  });

  el.again.addEventListener('click', function () {
    el.done.hidden = true;
    el.form.hidden = false;
    clearFormErr();
    el.fNick.focus();
  });

  /* ── 시작 ───────────────────────────────────────────── */
  /* ── 전체 사연 열람 — 비밀번호(해시 목록)로만 ──────────────── */
  function normHash(h) {
    return String(h || '').trim().toLowerCase().replace(/[^0-9a-f]/g, '');
  }
  function loadKeys() {
    var a = Array.isArray(CFG.viewerKeys) ? CFG.viewerKeys : [];
    KEYS = a.map(function (k) {
      if (typeof k === 'string') return { name: '', hash: normHash(k) };
      return { name: clean(k && k.name, 30), hash: normHash(k && k.hash) };
    }).filter(function (k) { return k.hash.length === 64; });
  }

  function toHex(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return s;
  }

  /* SHA-256 — crypto.subtle 이 있으면 그것으로, 없으면(HTTPS 아님) 아래 작은 구현으로. */
  var SHA_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha256Bytes(bytes) {
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var l = bytes.length;
    var buf = new Uint8Array(Math.ceil((l + 9) / 64) * 64);
    buf.set(bytes);
    buf[l] = 0x80;
    var bitsHi = Math.floor(l / 536870912), bitsLo = (l * 8) >>> 0;
    var e = buf.length;
    buf[e - 8] = (bitsHi >>> 24) & 255; buf[e - 7] = (bitsHi >>> 16) & 255;
    buf[e - 6] = (bitsHi >>> 8) & 255; buf[e - 5] = bitsHi & 255;
    buf[e - 4] = (bitsLo >>> 24) & 255; buf[e - 3] = (bitsLo >>> 16) & 255;
    buf[e - 2] = (bitsLo >>> 8) & 255; buf[e - 1] = bitsLo & 255;
    var w = new Uint32Array(64);
    for (var i = 0; i < buf.length; i += 64) {
      for (var t = 0; t < 16; t++) {
        w[t] = (buf[i + t * 4] << 24) | (buf[i + t * 4 + 1] << 16) | (buf[i + t * 4 + 2] << 8) | buf[i + t * 4 + 3];
      }
      for (t = 16; t < 64; t++) {
        var x = w[t - 15], y = w[t - 2];
        var s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
        var s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], f = H[4], g = H[5], h = H[6], k = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = rotr(f, 6) ^ rotr(f, 11) ^ rotr(f, 25);
        var ch = (f & g) ^ (~f & h);
        var t1 = (k + S1 + ch + SHA_K[t] + w[t]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        k = h; h = g; g = f; f = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + f) | 0; H[5] = (H[5] + g) | 0; H[6] = (H[6] + h) | 0; H[7] = (H[7] + k) | 0;
    }
    var out = new Uint8Array(32);
    for (var j = 0; j < 8; j++) {
      out[j * 4] = (H[j] >>> 24) & 255; out[j * 4 + 1] = (H[j] >>> 16) & 255;
      out[j * 4 + 2] = (H[j] >>> 8) & 255; out[j * 4 + 3] = H[j] & 255;
    }
    return out;
  }
  function sha256Hex(text) {
    var s = String(text);
    var subtle = window.crypto && window.crypto.subtle;
    if (subtle && typeof TextEncoder !== 'undefined') {
      return subtle.digest('SHA-256', new TextEncoder().encode(s))
        .then(function (buf) { return toHex(new Uint8Array(buf)); })
        .catch(function () { return toHex(sha256Bytes(utf8Bytes(s))); });
    }
    return Promise.resolve(toHex(sha256Bytes(utf8Bytes(s))));
  }
  function utf8Bytes(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var cp = s.charCodeAt(i);
      if (cp < 0x80) out.push(cp);
      else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
      else out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    }
    return out;
  }

  function storyKey(s) { return s.id || (s.nickname + '|' + s.title); }
  function bodyOf(s) {
    if (bodies[s.id] != null) return bodies[s.id];
    var k = storyKey(s);
    if (bodies[k] != null) return bodies[k];
    return null;
  }

  /* 시트에서 본문 받기 — 비밀번호 해시를 함께 보낸다. 서버가 모르는 해시면 본문을 주지 않는다. */
  function fetchBodies(hash) {
    var base = String(CFG.appsScriptUrl);
    var url = base + (base.indexOf('?') >= 0 ? '&' : '?') +
      'action=full&key=' + encodeURIComponent(hash) + '&_=' + Date.now();
    return jsonp(url, 12000).then(function (res) {
      if (!res) throw new Error('empty');
      if (res.ok === false) { var e = new Error('key'); e.code = res.error || 'key'; throw e; }
      if (!Array.isArray(res.stories)) throw new Error('bad');
      var map = {};
      var pmap = {};
      res.stories.forEach(function (r) {
        if (!r) return;
        var txt = r.body == null ? '' : String(r.body);
        var ph = r.phone == null ? '' : String(r.phone);
        var nk = clean(r.nickname, 20) + '|' + clean(r.title, 60);
        if (r.id) { map[String(r.id)] = txt; if (ph) pmap[String(r.id)] = ph; }
        if (!(nk in map)) map[nk] = txt;
        if (ph && !(nk in pmap)) pmap[nk] = ph;
      });
      return { bodies: map, phones: pmap };
    });
  }

  /* ── 판(비밀번호 창·열람 화면) 열기·닫기 ───────────────── */
  var lastFocus = null;
  function lockScroll(on) {
    try {
      document.documentElement.classList.toggle('is-locked', !!on);
      document.body.classList.toggle('is-locked', !!on);
    } catch (e) {}
  }
  function focusables(root) {
    if (!root) return [];
    return Array.prototype.filter.call(
      root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'),
      function (n) { return !n.hidden && n.offsetParent !== null; }
    );
  }
  function trapTab(ev, root) {
    if (ev.key !== 'Tab') return;
    var f = focusables(root);
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
  }

  function showKeyErr(msg) {
    if (!el.keyErr || !el.keyForm) return;
    if (msg) {
      el.keyErr.textContent = msg;
      el.keyErr.hidden = false;
      el.keyForm.classList.add('is-invalid');
    } else {
      el.keyErr.hidden = true;
      el.keyForm.classList.remove('is-invalid');
    }
  }
  function setKeyBusy(on) {
    if (el.keyOpen) { el.keyOpen.disabled = !!on; el.keyOpen.textContent = on ? '확인 중…' : '열기'; }
    if (el.keyInput) el.keyInput.disabled = !!on;
  }

  function openKey() {
    if (!el.keyLayer || state.viewing) return;
    lastFocus = document.activeElement;
    if (el.keyInput) el.keyInput.value = '';
    showKeyErr('');
    setKeyBusy(false);
    el.keyLayer.hidden = false;
    lockScroll(true);
    setTimeout(function () { try { el.keyInput.focus(); } catch (e) {} }, 40);
  }
  function closeKey(giveFocus) {
    if (!el.keyLayer || el.keyLayer.hidden) return;
    el.keyLayer.hidden = true;
    if (!state.viewing) lockScroll(false);
    if (giveFocus !== false && lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  function openViewer() {
    state.viewing = true;
    closeKey(false);
    el.viewerLayer.hidden = false;
    lockScroll(true);
    renderViewer();
    var sheet = el.viewerLayer.querySelector('.viewer-sheet');
    if (sheet) sheet.scrollTop = 0;
    setTimeout(function () { try { el.viewerClose.focus(); } catch (e) {} }, 40);
  }
  function closeViewer() {
    if (!state.viewing) return;
    state.viewing = false;
    bodies = {};                 // 닫으면 다시 비밀번호를 받아야 한다
    phones = {};
    if (el.viewerList) el.viewerList.textContent = '';   // 본문을 화면 어디에도 남기지 않는다
    if (el.viewerCount) el.viewerCount.textContent = '';
    el.viewerLayer.hidden = true;
    lockScroll(false);
    if (el.viewAll) { try { el.viewAll.focus(); } catch (e) {} }
  }

  function renderViewer() {
    if (!el.viewerList) return;
    var list = buildList();
    el.viewerList.textContent = '';
    list.forEach(function (s, i) {
      var li = document.createElement('li');

      var h = document.createElement('p');
      h.className = 'f-title';
      var no = document.createElement('span');
      no.className = 'f-no';
      no.textContent = String(list.length - i);
      var tt = document.createElement('span');
      tt.textContent = s.title;
      h.appendChild(no);
      h.appendChild(tt);
      li.appendChild(h);

      var m = document.createElement('p');
      m.className = 'f-meta';
      m.appendChild(document.createTextNode(s.nickname));
      ['gender', 'school'].forEach(function (k) {
        if (!s[k]) return;
        var dot = document.createElement('i');
        dot.textContent = '·';
        m.appendChild(dot);
        m.appendChild(document.createTextNode(s[k]));
      });
      var vd = fmtDate(s.createdAt);
      if (vd) {
        var d2 = document.createElement('i');
        d2.textContent = '·';
        m.appendChild(d2);
        m.appendChild(document.createTextNode(vd));
      }
      li.appendChild(m);

      var f = document.createElement('p');
      f.className = 's-foot';
      if (isNewStory(s)) f.appendChild(badge('b-new', 'NEW'));
      var lv = LEVELS[levelOf(s)];
      f.appendChild(badge('b-lv ' + lv.cls, lv.label));
      f.appendChild(s.answered ? badge('b-done', '상담 완료') : badge('b-wait', '상담 중'));
      li.appendChild(f);

      var ph = phones[s.id] || phones[s.nickname + '|' + s.title] || '';
      if (ph) {
        var pl = document.createElement('p');
        pl.className = 'f-phone';
        pl.textContent = '전화번호 ' + ph;
        li.appendChild(pl);
      }

      var b = document.createElement('p');
      b.className = 'f-body';
      var text = bodyOf(s);
      if (text === null) {
        b.classList.add('is-empty');
        b.textContent = sampleIds[s.id] ? '예시 사연이라 본문이 없어요' : '본문이 저장되어 있지 않아요';
      } else if (!String(text).trim()) {
        b.classList.add('is-empty');
        b.textContent = '본문이 비어 있어요';
      } else {
        b.textContent = text;
      }
      li.appendChild(b);
      el.viewerList.appendChild(li);
    });

    if (el.viewerEmpty) el.viewerEmpty.hidden = list.length > 0;
    if (el.viewerCount) {
      el.viewerCount.textContent = list.length
        ? list.length.toLocaleString('ko-KR') + '편 · 목록과 같은 순서'
        : '';
    }
  }

  function submitKey(ev) {
    if (ev) ev.preventDefault();
    if (!el.keyInput) return;
    var v = String(el.keyInput.value || '').replace(/\s+/g, '');
    if (v.length < 4) { showKeyErr('비밀번호를 넣어 주세요.'); el.keyInput.focus(); return; }
    if (!KEYS.length) { showKeyErr('아직 등록된 비밀번호가 없어요.'); return; }

    setKeyBusy(true);
    showKeyErr('');
    sha256Hex(v).then(function (hash) {
      var hit = null;
      for (var i = 0; i < KEYS.length; i++) {
        if (KEYS[i].hash === hash) { hit = KEYS[i]; break; }
      }
      if (!hit) {
        setKeyBusy(false);
        showKeyErr('비밀번호가 맞지 않아요.');
        try { el.keyInput.select(); } catch (e) {}
        return null;
      }
      if (!isRemote()) {
        bodies = loadLocalBodies();
        phones = loadLocalPhones();
        setKeyBusy(false);
        openViewer();
        return null;
      }
      return fetchBodies(hash).then(function (got) {
        bodies = (got && got.bodies) || {};
        phones = (got && got.phones) || {};
        setKeyBusy(false);
        openViewer();
      }).catch(function (err) {
        setKeyBusy(false);
        showKeyErr(err && err.code === 'key'
          ? '비밀번호가 맞지 않아요.'
          : '지금은 사연을 열 수 없어요. 잠시 뒤 다시 해 주세요.');
      });
    }).catch(function () {
      setKeyBusy(false);
      showKeyErr('잠깐 문제가 생겼어요. 다시 한 번 눌러 주세요.');
    });
  }

  if (el.viewAll) el.viewAll.addEventListener('click', openKey);
  if (el.keyForm) el.keyForm.addEventListener('submit', submitKey);
  if (el.keyCancel) el.keyCancel.addEventListener('click', function () { closeKey(); });
  if (el.keyScrim) el.keyScrim.addEventListener('click', function () { closeKey(); });
  if (el.keyInput) {
    el.keyInput.addEventListener('input', function () {
      if (el.keyErr && !el.keyErr.hidden) showKeyErr('');
    });
  }
  [el.viewerClose, el.viewerClose2].forEach(function (btn) {
    if (btn) btn.addEventListener('click', closeViewer);
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (state.viewing) { closeViewer(); ev.preventDefault(); }
      else if (el.keyLayer && !el.keyLayer.hidden) { closeKey(); ev.preventDefault(); }
      return;
    }
    if (state.viewing) trapTab(ev, el.viewerLayer);
    else if (el.keyLayer && !el.keyLayer.hidden) trapTab(ev, el.keyLayer);
  });

  function init() {
    var L = CFG.links || {};
    if (L.reels && $('linkReels')) $('linkReels').href = L.reels;
    if (L.youtube && $('linkYouTube')) $('linkYouTube').href = L.youtube;
    if (L.webtoon && $('linkWebtoon')) $('linkWebtoon').href = L.webtoon;

    loadKeys();
    SAMPLES.forEach(function (s) { if (s && s.id) sampleIds[s.id] = 1; });

    /* 움직임을 줄이도록 설정한 기기에서는 죽순이가 걷지 않고 서 있는 그림으로 */
    try {
      var hero = $('heroArt');
      var MQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      var heroStill = function () {
        if (!hero) return;
        hero.src = 'assets/' + (MQ && MQ.matches ? 'hero-bamboo.svg' : 'hero-soonsun.svg') + '?v=20261217e';
      };
      heroStill();
      if (MQ && MQ.addEventListener) MQ.addEventListener('change', heroStill);
    } catch (e) {}

    try {
      var qs = new URLSearchParams(location.search);
      if (qs.get('reset') === '1') {
        localStorage.removeItem(LS_USER);
        localStorage.removeItem(LS_CACHE);
        localStorage.removeItem(LS_BODY);
      }
      if (qs.get('dev') === '1') {
        var bar = document.createElement('div');
        bar.className = 'devbar';
        bar.id = 'devbar';
        document.body.appendChild(bar);
      }
    } catch (e) {}

    if (isRemote()) loadCache(); else loadLocal();
    render();
    updateBodyCount();
    syncPhoneRow();
    if (isRemote()) refreshRemote();

    /* 확인용 (콘솔·검수 스크립트에서만) */
    window.__reeds = {
      state: state,
      buildList: buildList,
      refresh: refreshRemote,
      isRemote: isRemote,
      keys: function () { return KEYS.map(function (k) { return k.name; }); },
      sha256: sha256Hex,
      openKey: openKey,
      openViewer: function () { bodies = isRemote() ? bodies : loadLocalBodies(); openViewer(); },
      closeViewer: closeViewer
    };
  }

  init();
})();
