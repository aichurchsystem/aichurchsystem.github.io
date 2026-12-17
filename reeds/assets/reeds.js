/* =========================================================================
   「당나귀 귀 · THE REEDS」 — 이야기 목록·사연 폼 동작
   · 목록에 보이는 것은 제목·닉네임·성별·학교급뿐. 본문(body)은 목록에 절대 올리지 않는다.
   · 저장처는 config.js 의 appsScriptUrl 하나로 갈린다.
       - 비어 있음  : localStorage (임시·검수용)
       - 주소 있음  : Google Apps Script → Google 시트
         GET  (JSONP)  action=list  → 공개 항목만(본문 없음)
         POST (no-cors, text/plain) action=add → 사연 저장
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.REEDS_CONFIG || {};
  var SAMPLES = Array.isArray(window.REEDS_SAMPLES) ? window.REEDS_SAMPLES : [];
  var LS_USER = 'reeds_local_stories_v1';
  var LS_CACHE = 'reeds_remote_cache_v1';
  var SHOW_N = 8;

  var state = {
    local: [],      // 로컬 모드에서 이 브라우저에 남긴 사연 (최신이 앞)
    remote: [],     // 구글 시트에서 받아 온 사연 (최신이 앞)
    pending: [],    // 시트로 보냈지만 아직 목록 응답에 안 들어온 사연
    open: false,
    sending: false,
    highlight: null
  };

  function $(id) { return document.getElementById(id); }
  var el = {
    count: $('storyCount'), list: $('stories'), empty: $('storiesEmpty'), more: $('moreBtn'),
    form: $('storyForm'), done: $('done'), err: $('formErr'), submit: $('submitBtn'), again: $('againBtn'),
    bodyCount: $('bodyCount'), fNick: $('fNick'), fTitle: $('fTitle'), fBody: $('fBody')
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
      createdAt: raw.createdAt || raw.time || ''
    };
    if (!s.title) return null;
    return s;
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

  function makeLi(s) {
    var li = document.createElement('li');
    var t = document.createElement('span');
    t.className = 't';
    t.textContent = s.title;
    li.appendChild(t);

    var m = document.createElement('span');
    m.className = 'm';
    m.appendChild(document.createTextNode(s.nickname));
    ['gender', 'school'].forEach(function (k) {
      if (!s[k]) return;
      var dot = document.createElement('i');
      dot.textContent = '·';
      m.appendChild(dot);
      m.appendChild(document.createTextNode(s[k]));
    });
    li.appendChild(m);
    if (state.highlight && s.id === state.highlight) li.classList.add('is-new');
    return li;
  }

  function render() {
    var list = buildList();
    el.count.textContent = list.length.toLocaleString('ko-KR');

    var first = list.slice(0, SHOW_N);
    var rest = list.slice(SHOW_N);

    el.list.textContent = '';
    first.forEach(function (s) { el.list.appendChild(makeLi(s)); });
    rest.forEach(function (s) {
      var li = makeLi(s);
      li.classList.add('more-item');
      el.list.appendChild(li);
    });
    el.list.classList.toggle('open', state.open);

    el.empty.hidden = list.length > 0;
    el.more.hidden = rest.length === 0;
    el.more.textContent = state.open ? '접기' : '이야기 더 보기 +' + rest.length;
    el.more.setAttribute('aria-expanded', state.open ? 'true' : 'false');

    var dev = $('devbar');
    if (dev) dev.textContent = 'mode: ' + (isRemote() ? 'sheet' : 'local') + ' · stories: ' + list.length;
  }

  el.more.addEventListener('click', function () {
    state.open = !state.open;
    render();
  });

  /* ── 폼 읽기·검사 ───────────────────────────────────── */
  function checked(name) {
    var n = document.querySelector('input[name="' + name + '"]:checked');
    return n ? n.value : '';
  }
  function readForm() {
    var hpEl = document.querySelector('input[name="website"]');
    return {
      nickname: el.fNick.value.replace(/\s+/g, ' ').trim(),
      gender: checked('gender'),
      school: checked('school'),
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

  /* ── 바깥으로 보내기 (Apps Script) ─────────────────────── */
  function sendRemote(d) {
    var payload = JSON.stringify({
      action: 'add',
      nickname: d.nickname,
      gender: d.gender,
      school: d.school,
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
    el.submit.textContent = on ? '보내는 중…' : '갈대밭에 털어놓기';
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
          createdAt: new Date().toISOString()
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
          createdAt: new Date().toISOString()
        };
        state.local.unshift(s);
        saveLocal();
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
  });

  el.again.addEventListener('click', function () {
    el.done.hidden = true;
    el.form.hidden = false;
    clearFormErr();
    el.fNick.focus();
  });

  /* ── 시작 ───────────────────────────────────────────── */
  function init() {
    var L = CFG.links || {};
    if (L.reels && $('linkReels')) $('linkReels').href = L.reels;
    if (L.youtube && $('linkYouTube')) $('linkYouTube').href = L.youtube;
    if (L.webtoon && $('linkWebtoon')) $('linkWebtoon').href = L.webtoon;

    try {
      var qs = new URLSearchParams(location.search);
      if (qs.get('reset') === '1') {
        localStorage.removeItem(LS_USER);
        localStorage.removeItem(LS_CACHE);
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
    if (isRemote()) refreshRemote();

    /* 확인용 (콘솔·검수 스크립트에서만) */
    window.__reeds = {
      state: state,
      buildList: buildList,
      refresh: refreshRemote,
      isRemote: isRemote
    };
  }

  init();
})();
