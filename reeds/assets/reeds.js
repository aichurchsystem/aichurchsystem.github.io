/* =========================================================================
   「대나무 숲」 — 이야기 목록·사연 폼 동작
   · 목록에 보이는 것은 제목·닉네임·성별·학교급뿐. 본문(body)은 목록에 절대 올리지 않는다.
   · 저장처는 config.js 의 appsScriptUrl 하나로 갈린다.
       - 비어 있음  : localStorage (임시·검수용)
       - 주소 있음(2026-12-23부터 https://reeds-api.netlify.app/api — Netlify Function + Blobs)
         GET  (JSONP)  action=list  → 공개 항목만(본문 없음)
         GET  (JSONP)  action=mine&key=<해시> → 그 해시로 쓴 사연만 본문까지
         POST (no-cors, text/plain) action=add → 사연 저장
   · 2026-12-17 — 사연마다 쓰는 사람이 정한 비밀번호를 둔다(해시만 저장).
     「내 사연 보기」에 그 비밀번호를 넣으면 그 비밀번호로 쓴 사연만 열린다.
     전체 사연 열람·사연별 비밀번호 재설정은 관리자 페이지(reeds/admin/)에서만 한다.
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
    viewing: false,     // 사연 열람 화면이 열려 있는가
    viewHash: '',       // 연람 화면을 연 비밀번호의 해시 — 이 해시로 쓴 사연만 보인다
    viewRemote: []      // 서버(action=mine)가 돌려준 내 사연 — 열람 화면에서만 쓴다
  };

  /* 열람용 — 비밀번호를 통과한 뒤에만 채워진다(id → 본문). 닫으면 비운다. */
  var bodies = {};
  var phones = {};
  var sampleIds = {};

  function $(id) { return document.getElementById(id); }
  var el = {
    count: $('storyCount'), list: $('stories'), empty: $('storiesEmpty'), more: $('moreBtn'),
    form: $('storyForm'), done: $('done'), err: $('formErr'), submit: $('submitBtn'), again: $('againBtn'),
    bodyCount: $('bodyCount'), fNick: $('fNick'), fTitle: $('fTitle'), fBody: $('fBody'),
    fPw: $('fPw'), fPwEye: $('fPwEye'),
    viewAll: $('viewAllBtn'),
    keyLayer: $('keyLayer'), keyScrim: $('keyScrim'), keyForm: $('keyForm'), keyInput: $('keyInput'),
    keyEye: $('keyEye'),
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
      phone: clean(raw.phone, 24),  // 잠금을 연 화면에서만 쓴다
      pwHash: normHash(raw.pwHash)  // 사연 비밀번호의 SHA-256 — 평문은 저장하지 않는다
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

  /* 2027-01-02 픽스 시안 — 한 줄에 세 칸(시안 그대로). 처음 세 건, 「이야기 더 보기」로 여섯 건씩 더 */
  var ROW_N = 3;
  var PAGE_N = 3;
  var MORE_N = 6;

  function makeCard(s, no) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'story';
    if (isNewStory(s)) b.classList.add('is-new');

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

  /* 카드를 누르면 비밀번호 창 — 본문은 그 뒤에만 */
  el.list.addEventListener('click', function (ev) {
    var card = ev.target.closest ? ev.target.closest('.story') : null;
    if (card) openKey();
  });

  function render() {
    var list = buildList();
    el.count.textContent = list.length.toLocaleString('ko-KR');

    var shown = Math.min(Math.max(state.shown || PAGE_N, PAGE_N), list.length);
    state.shown = shown;

    el.list.textContent = '';
    for (var i = 0; i < shown; i++) {
      el.list.appendChild(makeCard(list[i], list.length - i));
    }

    el.empty.hidden = list.length > 0;
    var rest = list.length - shown;
    el.more.hidden = rest <= 0;
    el.more.textContent = rest > 0 ? '이야기 더 보기 +' + rest : '접기';
    el.more.setAttribute('aria-expanded', rest > 0 ? 'false' : 'true');

    paintTorn();

    var dev = $('devbar');
    if (dev) dev.textContent = 'mode: ' + (isRemote() ? 'sheet' : 'local') + ' · stories: ' + list.length;
  }

  el.more.addEventListener('click', function () {
    var total = buildList().length;
    if ((state.shown || PAGE_N) >= total) {
      state.shown = PAGE_N;                 // 다 보았으면 처음 세 칸으로
    } else {
      state.shown = (state.shown || PAGE_N) + MORE_N;
    }
    render();
  });

  /* ── 찢긴 종이 테두리 — 시안과 같은 고정 씨앗 난수로 매번 같은 모양 ──
     data-torn="card" : 카드의 실제 크기에 맞춰 찢긴 사각형을 그린다(종이 카드)
     data-torn="tear" : 본문 위쪽 가로 찢김(높이 10) */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s += 0x6D2B79F5;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function tornRectPath(W, H, seed) {
    var r = rng(seed), pts = [], inset = 3.5, amp = 1.9, step = 8.2;
    var x = inset, y;
    while (x < W - inset) { pts.push([x, inset + r() * 2 * amp - amp]); x += step * (0.6 + r() * 0.8); }
    y = inset;
    while (y < H - inset) { pts.push([W - inset + r() * 2 * amp - amp, y]); y += step * (0.6 + r() * 0.8); }
    x = W - inset;
    while (x > inset) { pts.push([x, H - inset + r() * 2 * amp - amp]); x -= step * (0.6 + r() * 0.8); }
    y = H - inset;
    while (y > inset) { pts.push([inset + r() * 2 * amp - amp, y]); y -= step * (0.6 + r() * 0.8); }
    return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' L') + ' Z';
  }
  function tornTearPath(W) {
    var r = rng(23), pts = [], x = 0, step = 9, amp = 1.7;
    while (x < W) { pts.push([x, 4.0 + r() * 2 * amp - amp]); x += step * (0.6 + r() * 0.8); }
    pts.push([W, 4.0 + r() * 2 * amp - amp]);
    return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' L') + ' L' + W.toFixed(1) + ',10 L0,10 Z';
  }
  function paintTorn() {
    var list = document.querySelectorAll('svg[data-torn]');
    Array.prototype.forEach.call(list, function (svg) {
      var path = svg.querySelector('path');
      if (!path) return;
      var kind = svg.getAttribute('data-torn');
      var seed = parseInt(svg.getAttribute('data-seed'), 10) || 11;
      if (kind === 'tear') {
        var w = svg.parentNode ? svg.parentNode.clientWidth : 0;
        if (!w || svg._w === w) return;
        svg.setAttribute('viewBox', '0 0 ' + w + ' 10');
        path.setAttribute('d', tornTearPath(w));
        svg._w = w;
      } else {
        var host = svg.parentNode;              // .paper-card
        var cw = host ? host.clientWidth : 0, ch = host ? host.clientHeight : 0;
        if (!cw || !ch || (svg._w === cw && svg._h === ch)) return;
        svg.setAttribute('viewBox', '0 0 ' + cw + ' ' + ch);
        path.setAttribute('d', tornRectPath(cw, ch, seed));
        svg._w = cw; svg._h = ch;
      }
    });
  }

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
      pw: el.fPw ? el.fPw.value : '',
      hp: hpEl ? hpEl.value : ''
    };
  }

  /* 비밀번호는 앞뒤·중간 공백을 빼고 견준다 — 넣을 때와 열 때 같은 규칙 */
  function pwText(v) { return String(v == null ? '' : v).replace(/\s+/g, ''); }
  function validate(d) {
    var errs = [];
    if (!d.nickname) errs.push({ field: 'nickname', msg: '닉네임을 적어 주세요.', focus: el.fNick });
    else if (d.nickname.length > 12) errs.push({ field: 'nickname', msg: '닉네임은 12자까지예요.', focus: el.fNick });
    if (!d.gender) errs.push({ field: 'gender', msg: '성별을 골라 주세요.', focus: document.querySelector('input[name="gender"]') });
    if (!d.school) errs.push({ field: 'school', msg: '학교급을 골라 주세요.', focus: document.querySelector('input[name="school"]') });
    if (!d.title) errs.push({ field: 'title', msg: '사연 제목을 적어 주세요.', focus: el.fTitle });
    else if (d.title.length < 2) errs.push({ field: 'title', msg: '제목은 두 글자 이상이면 좋아요.', focus: el.fTitle });
    if (!d.body) errs.push({ field: 'body', msg: '이야기를 적어 주세요.', focus: el.fBody });
    if (!pwText(d.pw)) errs.push({ field: 'pw', msg: '내 사연 비밀번호를 정해 주세요.', focus: el.fPw });
    else if (pwText(d.pw).length < 4) errs.push({ field: 'pw', msg: '비밀번호는 네 글자 이상으로 정해 주세요.', focus: el.fPw });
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
      pwHash: d.pwHash || '',   // 사연 비밀번호의 해시만 올린다(평문 없음)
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

    /* 비밀번호는 해시로만 만든다 — 저장·전송 모두 pwHash 하나 */
    var job = sha256Hex(pwText(d.pw)).then(function (hash) {
      d.pwHash = hash;
      if (isRemote()) {
        return sendRemote(d).then(function () {
          var s = {
            id: 'pending-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
            nickname: d.nickname, gender: d.gender, school: d.school, title: d.title,
            level: d.level, createdAt: new Date().toISOString(), pwHash: hash
          };
          state.pending.unshift(s);
          state.highlight = s.id;
          state.open = false;
          render();
          scheduleRefresh();
        });
      }
      var s = {
        id: 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        nickname: d.nickname, gender: d.gender, school: d.school, title: d.title,
        level: d.level, createdAt: new Date().toISOString(), pwHash: hash
      };
      state.local.unshift(s);
      saveLocal();
      saveLocalBody(s.id, d.body);
      if (d.level === 'phone') saveLocalPhone(s.id, d.phone);
      state.highlight = s.id;
      state.open = false;
      render();
      return null;
    });

    job.then(function () {
      state.sending = false;
      setSending(false);
      el.form.reset();
      if (el.fPw) el.fPw.type = 'password';
      resetEye(el.fPwEye, el.fPw);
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
  /* ── 사연 열람 — 사연마다 정한 비밀번호로, 내가 쓴 사연만 ────── */
  function normHash(h) {
    return String(h || '').trim().toLowerCase().replace(/[^0-9a-f]/g, '');
  }

  /* SHA-256은 assets/sha256.js 한 곳에서 — 관리자 페이지와 같은 구현을 쓴다 */
  function sha256Hex(text) {
    if (window.REEDS_SHA && typeof window.REEDS_SHA.hex === 'function') return window.REEDS_SHA.hex(text);
    return Promise.reject(new Error('sha256-missing'));
  }

  function storyKey(s) { return s.id || (s.nickname + '|' + s.title); }
  function bodyOf(s) {
    if (bodies[s.id] != null) return bodies[s.id];
    var k = storyKey(s);
    if (bodies[k] != null) return bodies[k];
    return null;
  }

  /* 서버에서 내 사연만 받기 — 이 비밀번호 해시로 쓴 사연만 돌려달라고 한다.
     서버는 모르는 해시면 본문을 주지 않는다(README 「시트로 옮길 때」).
     목록(action=list)에는 pwHash 가 없으므로, 원격 모드에서는 서버가 걸러 준 사연을 그대로 쓴다. */
  function fetchBodies(hash) {
    var base = String(CFG.appsScriptUrl);
    var url = base + (base.indexOf('?') >= 0 ? '&' : '?') +
      'action=mine&key=' + encodeURIComponent(hash) + '&_=' + Date.now();
    return jsonp(url, 12000).then(function (res) {
      if (!res) throw new Error('empty');
      if (res.ok === false) { var e = new Error('key'); e.code = res.error || 'key'; throw e; }
      if (!Array.isArray(res.stories)) throw new Error('bad');
      var map = {};
      var pmap = {};
      var rows = [];
      res.stories.forEach(function (r) {
        if (!r) return;
        var txt = r.body == null ? '' : String(r.body);
        var ph = r.phone == null ? '' : String(r.phone);
        var nk = clean(r.nickname, 20) + '|' + clean(r.title, 60);
        if (r.id) { map[String(r.id)] = txt; if (ph) pmap[String(r.id)] = ph; }
        if (!(nk in map)) map[nk] = txt;
        if (ph && !(nk in pmap)) pmap[nk] = ph;
        var ns = normalizeStory(r);
        if (ns) { ns.phone = clean(ph, 24); rows.push(ns); }
      });
      rows.sort(function (a, b) { return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0); });
      return { bodies: map, phones: pmap, stories: rows };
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

  /* 비밀번호 칸의 「보기」 — 기본은 점으로 가리고, 눌렀을 때만 글자를 보여 준다 */
  function bindEye(btn, input) {
    if (!btn || !input) return;
    btn.addEventListener('click', function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.setAttribute('aria-label', show ? '비밀번호 가리기' : '비밀번호 보기');
      btn.classList.toggle('is-on', show);
      try { input.focus(); } catch (e) {}
    });
  }
  function resetEye(btn, input) {
    if (input) input.type = 'password';
    if (btn) {
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', '비밀번호 보기');
      btn.classList.remove('is-on');
    }
  }

  function openKey() {
    if (!el.keyLayer || state.viewing) return;
    lastFocus = document.activeElement;
    if (el.keyInput) {
      el.keyInput.value = '';
      el.keyInput.disabled = false;
    }
    resetEye(el.keyEye, el.keyInput);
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
    state.viewHash = '';         // 닫으면 다시 비밀번호를 받아야 한다
    state.viewRemote = [];
    bodies = {};
    phones = {};
    if (el.viewerList) el.viewerList.textContent = '';   // 본문을 화면 어디에도 남기지 않는다
    if (el.viewerCount) el.viewerCount.textContent = '';
    el.viewerLayer.hidden = true;
    lockScroll(false);
    if (el.viewAll) { try { el.viewAll.focus(); } catch (e) {} }
  }

  /* 열람 화면에 올릴 사연 — 연 비밀번호의 해시로 쓴 사연만(예시 사연은 빼고) */
  function myStories() {
    /* 원격 모드에는 목록에 pwHash 가 없으니, 서버(action=mine)가 걸러 돌려준 사연을 그대로 보인다 */
    if (isRemote()) return state.viewRemote.slice();
    var hash = state.viewHash;
    if (!hash) return [];
    return buildList().filter(function (s) {
      return !sampleIds[s.id] && s.pwHash === hash;
    });
  }

  function renderViewer() {
    if (!el.viewerList) return;
    var list = myStories();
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
        b.textContent = '본문이 저장되어 있지 않아요';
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
        ? list.length.toLocaleString('ko-KR') + '편 · 내가 쓴 사연'
        : '';
    }
  }

  function submitKey(ev) {
    if (ev) ev.preventDefault();
    if (!el.keyInput) return;
    var v = pwText(el.keyInput.value);
    if (v.length < 4) { showKeyErr('비밀번호를 넣어 주세요.'); el.keyInput.focus(); return; }

    setKeyBusy(true);
    showKeyErr('');
    sha256Hex(v).then(function (hash) {
      if (!isRemote()) {
        var mine = buildList().filter(function (s) {
          return !sampleIds[s.id] && s.pwHash === hash;
        });
        if (!mine.length) {
          setKeyBusy(false);
          showKeyErr('비밀번호가 맞지 않아요.');
          try { el.keyInput.select(); } catch (e) {}
          return null;
        }
        state.viewHash = hash;
        /* 이 비밀번호로 쓴 사연의 본문·번호만 읽는다 — 남의 것은 메모리에 올리지 않는다 */
        var allBodies = loadLocalBodies();
        var allPhones = loadLocalPhones();
        bodies = {};
        phones = {};
        mine.forEach(function (s) {
          if (allBodies[s.id] != null) bodies[s.id] = allBodies[s.id];
          if (allPhones[s.id]) phones[s.id] = allPhones[s.id];
        });
        setKeyBusy(false);
        openViewer();
        return null;
      }

      /* 원격 모드 — 서버가 이 해시로 쓴 사연만 골라 준다(목록에는 해시가 없으니 서버가 걸러야 진짜 잠금) */
      state.viewHash = hash;
      return fetchBodies(hash).then(function (got) {
        var gotStories = (got && got.stories) || [];
        var gotBodies = (got && got.bodies) || {};
        var gotPhones = (got && got.phones) || {};
        bodies = {};
        phones = {};
        state.viewRemote = [];
        gotStories.forEach(function (s) {
          state.viewRemote.push(s);
          if (s.id && gotBodies[s.id] != null) bodies[s.id] = gotBodies[s.id];
          if (s.id && gotPhones[s.id]) phones[s.id] = gotPhones[s.id];
        });
        setKeyBusy(false);
        openViewer();
      }).catch(function (err) {
        state.viewHash = '';
        state.viewRemote = [];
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

    bindEye(el.fPwEye, el.fPw);
    bindEye(el.keyEye, el.keyInput);

    SAMPLES.forEach(function (s) { if (s && s.id) sampleIds[s.id] = 1; });

    /* 히어로는 해 질 녘 대나무 숲 사진(죽순이 B안, 2027-01-02 픽스) 그대로 — 옛 3D 연결은 꺼 둠.
       새 3D 준비되면 다시 연결 (assets/soonsun-3d.js · soonsun-14.glb · vendor/three 남아 있음). */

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
    paintTorn();
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { paintTorn(); });
      Array.prototype.forEach.call(document.querySelectorAll('.paper-card, .content'), function (n) { ro.observe(n); });
    }
    window.addEventListener('resize', paintTorn);
    window.addEventListener('load', paintTorn);
    if (document.fonts && document.fonts.ready) { try { document.fonts.ready.then(paintTorn); } catch (e) {} }
    updateBodyCount();
    syncPhoneRow();
    if (isRemote()) refreshRemote();

    /* 확인용 (콘솔·검수 스크립트에서만) */
    window.__reeds = {
      state: state,
      buildList: buildList,
      refresh: refreshRemote,
      isRemote: isRemote,
      sha256: sha256Hex,
      openKey: openKey,
      mine: myStories,
      closeViewer: closeViewer
    };
  }

  init();
})();
