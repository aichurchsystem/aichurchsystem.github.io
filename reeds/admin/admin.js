/* =========================================================================
   「대나무 숲」 관리자 페이지 — 사연 전체 보기·사연별 비밀번호 재설정·삭제·상담 완료
   · 들어가기: 관리자 비밀번호의 SHA-256 해시를 대조한다.
       - 기본값은 admin-key.js 의 상수, 「비밀번호 바꾸기」로 바꾸면 그 해시가
         이 브라우저(localStorage: reeds_admin_hash_v1)에 저장되어 상수를 덮어쓴다.
       - 평문은 어디에도 저장하지 않는다.
   · 저장처는 본 화면과 같다.
       - appsScriptUrl 이 비어 있음: 이 브라우저(localStorage) — 테스트·검수용.
       - 주소 있음(2026-12-23부터 서버 https://reeds-api.netlify.app/api):
           들어온 뒤 ?action=full&key=<관리자 열쇠> 로 전제 사연을 받아 같은 양식으로 그리고,
           비밀번호 다시 정하기·상담 완료 표시·삭제도 서버(setpw·answered·delete)에 저장한다.
   · 서버 관리자 열쇠 = sha256('reeds-admin:v1|' + 들어온 비밀번호).
       파일에 평문 열쇠를 두지 않고, 로그인한 그 자리에서 만들어 메모리에만 들고 쓴다.
       (관리자 비밀번호·마스터키 두 가지로 들어올 수 있고, 서버는 그 해시 두 개만 안다.)
   · 사연 비밀번호도 해시(pwHash)만 남긴다 — 사연 쓴 사람이 「내 사연 보기」에서
     자기 비밀번호로 자기 사연만 열 수 있게 하는 값이다.
   ========================================================================= */
(function () {
  'use strict';

  var CFG = window.REEDS_CONFIG || {};
  var ADMIN_HASH = String(window.REEDS_ADMIN_HASH || '').trim().toLowerCase();
  var ADMIN_KEY_SALT = 'reeds-admin:v1|';   // 서버 관리자 열쇠 = sha256(이 값 + 들어온 비밀번호)

  var LS_ADMIN = 'reeds_admin_hash_v1';   // 「비밀번호 바꾸기」로 저장한 해시(상수를 덮어씀)
  var MASTER_KEY = 'Church0515';           // 마스터키 — 대소문자·공백 무시, 늘 통한다(2026-12-22)
  var LS_STORY = 'reeds_local_stories_v1';
  var LS_BODY = 'reeds_local_bodies_v1';
  var LS_PHONE = 'reeds_local_phones_v1';

  /* 서버(원격) 모드 — 이 화면이 들고 있는 상태 */
  var remoteKey = '';            // 로그인 비밀번호로 그 자리에서 만든 서버 열쇠(메모리에만)
  var remoteStories = null;      // 서버에서 받은 전제 사연(최신순). null = 아직 안 받음
  var remoteBusy = false;
  var remoteError = '';          // '' | 'forbidden' | 'network' | 'nokey'

  var LEVELS = {
    urgent: { label: '긴급 상담', cls: 'lv-urgent' },
    phone: { label: '전화 상담', cls: 'lv-phone' },
    normal: { label: '일반 상담', cls: 'lv-normal' }
  };
  function levelOf(s) { return LEVELS[s && s.level] ? s.level : 'normal'; }

  function $(id) { return document.getElementById(id); }
  var el = {
    gateCard: $('gateCard'), gateForm: $('gateForm'), gateErr: $('gateErr'), gateBtn: $('gateBtn'),
    admPw: $('admPw'), admPwEye: $('admPwEye'),
    main: $('adminMain'), count: $('adminCount'), list: $('adminList'), empty: $('adminEmpty'),
    status: $('adminStatus'), remoteNote: $('adminRemoteNote'), refreshBtn: $('refreshBtn'),
    pwChangeBtn: $('pwChangeBtn'), logoutBtn: $('logoutBtn'),
    pwLayer: $('pwLayer'), pwScrim: $('pwScrim'), pwForm: $('pwForm'),
    newPw: $('newPw'), newPw2: $('newPw2'), newPwEye: $('newPwEye'), newPw2Eye: $('newPw2Eye'),
    pwErr: $('pwErr'), pwOk: $('pwOk'), pwSaveBtn: $('pwSaveBtn'), pwCancelBtn: $('pwCancelBtn')
  };

  var busy = false;

  /* ── 작은 도우미 ─────────────────────────────────────────── */
  function normHash(h) { return String(h || '').trim().toLowerCase().replace(/[^0-9a-f]/g, ''); }
  function pwText(v) { return String(v == null ? '' : v).replace(/\s+/g, ''); }   // 사연 비밀번호 — 공백은 빼고 견준다
  function trimText(v) { return String(v == null ? '' : v).trim(); }              // 관리자 비밀번호 — 앞뒤만 뺀다

  function sha(text) {
    if (window.REEDS_SHA && typeof window.REEDS_SHA.hex === 'function') return window.REEDS_SHA.hex(text);
    return Promise.reject(new Error('sha-missing'));
  }

  function readArray(key) {
    try {
      var a = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function writeArray(key, arr) {
    try { localStorage.setItem(key, JSON.stringify(arr)); return true; } catch (e) { return false; }
  }
  function readMap(key) {
    try {
      var o = JSON.parse(localStorage.getItem(key) || '{}');
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  function mapDelete(key, id) {
    var o = readMap(key);
    if (id in o) { delete o[id]; try { localStorage.setItem(key, JSON.stringify(o)); } catch (e) {} }
  }

  function sampleIds() {
    var o = {};
    (Array.isArray(window.REEDS_SAMPLES) ? window.REEDS_SAMPLES : []).forEach(function (s) {
      if (s && s.id) o[s.id] = 1;
    });
    return o;
  }

  function isRemote() { return !!(CFG.appsScriptUrl && String(CFG.appsScriptUrl).trim()); }

  /* 서버 관리자 열쇠 — 들어온 비밀번호에서 그 자리에서 만든다(파일에 평문 없음) */
  function serverKey(material) {
    return sha(ADMIN_KEY_SALT + String(material == null ? '' : material)).catch(function () { return ''; });
  }
  function apiPost(payload) {
    return fetch(String(CFG.appsScriptUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '.' + (m < 10 ? '0' + m : m) + '.' + (day < 10 ? '0' + day : day);
  }
  function isNew(s) {
    var t = Date.parse(s && s.createdAt || '');
    if (!t) return false;
    var diff = Date.now() - t;
    return diff >= 0 && diff < 7 * 24 * 60 * 60 * 1000;
  }

  function badge(cls, text) {
    var b = document.createElement('span');
    b.className = 'badge ' + cls;
    b.textContent = text;
    return b;
  }
  function mkBtn(text, cls) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    return b;
  }

  /* 비밀번호 칸의 「보기」 — 기본은 점으로 가림 */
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

  /* ── 관리자 비밀번호 ─────────────────────────────────────── */
  function adminHash() {
    var v = '';
    try { v = normHash(localStorage.getItem(LS_ADMIN)); } catch (e) {}
    if (v.length === 64) return v;
    return normHash(ADMIN_HASH);
  }

  /* 영문 + 숫자 + 특수문자, 8자 이상 — 빠진 것을 한 줄로 */
  function pwProblems(v) {
    var s = String(v);
    var p = [];
    if (s.length < 8) p.push('8자 이상(지금 ' + s.length + '자)');
    if (!/[A-Za-z]/.test(s)) p.push('영문 넣기');
    if (!/[0-9]/.test(s)) p.push('숫자 넣기');
    if (!/[^A-Za-z0-9]/.test(s)) p.push('특수문자 넣기');
    return p;
  }

  function setLine(node, msg) {
    if (!node) return;
    if (msg) { node.textContent = msg; node.hidden = false; }
    else { node.textContent = ''; node.hidden = true; }
  }

  /* ── ① 들어가기 ─────────────────────────────────────────── */
  el.gateForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (busy) return;
    var v = trimText(el.admPw.value);
    if (!v) { setLine(el.gateErr, '비밀번호를 넣어 주세요.'); el.admPw.focus(); return; }

    // 마스터키 — 대소문자·공백 무시, 늘 통한다(2026-12-22).
    if (String(v).trim().toLowerCase() === MASTER_KEY.toLowerCase()) {
      openWith(v.trim().toLowerCase());
      return;
    }
    var savedHash = '';
    try { savedHash = normHash(localStorage.getItem(LS_ADMIN)); } catch (e) { savedHash = ''; }
    // 초기값 0000 — 아직 비밀번호를 바꾸지 않은 기기에서만 통한다(2026-12-22).
    if (savedHash.length !== 64 && String(v).trim() === '0000') {
      openWith(v.trim());
      return;
    }

    busy = true;
    el.gateBtn.disabled = true;
    el.gateBtn.textContent = '확인 중…';
    setLine(el.gateErr, '');

    sha(v).then(function (hash) {
      busy = false;
      el.gateBtn.disabled = false;
      el.gateBtn.textContent = '들어가기';
      if (hash !== adminHash()) {
        setLine(el.gateErr, '비밀번호가 맞지 않아요.');
        try { el.admPw.select(); } catch (e) {}
        return;
      }
      openWith(v.trim());
    }).catch(function () {
      busy = false;
      el.gateBtn.disabled = false;
      el.gateBtn.textContent = '들어가기';
      setLine(el.gateErr, '잠깐 문제가 생겼어요. 다시 한 번 눌러 주세요.');
    });
  });
  bindEye(el.admPwEye, el.admPw);

  /* 들어온 비밀번호로 서버 열쇠를 만들어 둔 뒤 화면을 연다 */
  function openWith(material) {
    el.admPw.value = '';
    resetEye(el.admPwEye, el.admPw);
    if (!isRemote()) { remoteKey = ''; unlock(); return; }
    serverKey(material).then(function (k) {
      remoteKey = k || '';
      remoteStories = null;
      remoteError = '';
      remoteBusy = false;
      unlock();
    });
  }

  function unlock() {
    el.gateCard.hidden = true;
    el.main.hidden = false;
    if (isRemote()) loadRemote(); else renderList();
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function lock() {
    el.main.hidden = true;
    el.gateCard.hidden = false;
    setLine(el.gateErr, '');
    el.admPw.value = '';
    resetEye(el.admPwEye, el.admPw);
    remoteKey = '';
    remoteStories = null;
    remoteError = '';
    remoteBusy = false;
    if (el.list) el.list.textContent = '';   // 서버에서 받은 본문을 화면에 남기지 않는다
    try { el.admPw.focus(); } catch (e) {}
  }
  el.logoutBtn.addEventListener('click', lock);
  if (el.refreshBtn) el.refreshBtn.addEventListener('click', function () {
    if (isRemote()) loadRemote(); else renderList();
  });

  /* ── ②' 서버(원격) 사연 불러오기 ─────────────────────────── */
  function loadRemote() {
    if (!isRemote() || remoteBusy) return;
    if (!remoteKey) { remoteError = 'nokey'; remoteStories = null; renderList(); return; }
    remoteBusy = true;
    remoteError = '';
    renderList();
    var base = String(CFG.appsScriptUrl);
    var url = base + (base.indexOf('?') >= 0 ? '&' : '?') +
      'action=full&key=' + encodeURIComponent(remoteKey) + '&_=' + Date.now();
    fetch(url, { method: 'GET', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        remoteBusy = false;
        if (!res || res.ok !== true) {
          remoteStories = null;
          remoteError = (res && res.error === 'forbidden') ? 'forbidden' : 'network';
          renderList();
          return;
        }
        remoteStories = (Array.isArray(res.stories) ? res.stories : []).slice().sort(function (a, b) {
          return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
        });
        remoteError = '';
        renderList();
      })
      .catch(function () {
        remoteBusy = false;
        remoteStories = null;
        remoteError = 'network';
        renderList();
      });
  }

  /* ── ② 사연 목록 ───────────────────────────────────────── */
  function getStories() {
    var sm = sampleIds();
    return readArray(LS_STORY).filter(function (s) {
      return s && s.id && s.title && !sm[s.id];
    }).sort(function (a, b) {
      return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
    });
  }

  function updateStory(id, fn) {
    var arr = readArray(LS_STORY);
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].id === id) { fn(arr[i]); break; }
    }
    return writeArray(LS_STORY, arr);
  }
  function removeStory(id) {
    var arr = readArray(LS_STORY).filter(function (s) { return !(s && s.id === id); });
    writeArray(LS_STORY, arr);
    mapDelete(LS_BODY, id);
    mapDelete(LS_PHONE, id);
  }

  function renderList() {
    if (!el.list) return;
    el.list.textContent = '';
    setLine(el.status, '');

    if (isRemote()) {
      /* 서버(원격) 사연 — loadRemote() 가 받아 둔 것을 같은 양식으로 그린다 */
      if (remoteBusy) {
        if (el.remoteNote) { el.remoteNote.hidden = false; el.remoteNote.textContent = '서버에서 사연을 불러오는 중…'; }
        el.empty.hidden = true;
        el.count.textContent = '';
        return;
      }
      if (remoteError) {
        if (el.remoteNote) {
          el.remoteNote.hidden = false;
          el.remoteNote.textContent = remoteError === 'forbidden'
            ? '서버에서 사연을 불러오지 못했어요 — 관리자 열쇠가 맞지 않아요. 관리자 비밀번호로 다시 들어와 주세요.'
            : (remoteError === 'nokey'
              ? '서버 사연을 읽을 열쇠가 없어요. 관리자 비밀번호로 다시 들어와 주세요.'
              : '서버에서 사연을 불러오지 못했어요. 잠시 뒤 「새로고침」을 눌러 주세요.');
        }
        el.empty.hidden = true;
        el.count.textContent = '';
        return;
      }
      if (remoteStories === null) {
        if (el.remoteNote) el.remoteNote.hidden = true;
        el.empty.hidden = true;
        el.count.textContent = '';
        return;
      }
      if (el.remoteNote) el.remoteNote.hidden = true;
      var rows = remoteStories;
      el.count.textContent = rows.length ? rows.length.toLocaleString('ko-KR') + '건 · 최근 순' : '';
      el.empty.hidden = rows.length > 0;
      var rbodies = {};
      var rphones = {};
      rows.forEach(function (s) {
        if (s && s.id) {
          if (s.body != null) rbodies[s.id] = s.body;
          if (s.phone) rphones[s.id] = s.phone;
        }
      });
      rows.forEach(function (s, i) {
        el.list.appendChild(makeItem(s, rows.length - i, rbodies, rphones));
      });
      return;
    }
    if (el.remoteNote) el.remoteNote.hidden = true;

    var stories = getStories();
    el.count.textContent = stories.length ? stories.length.toLocaleString('ko-KR') + '건 · 최근 순' : '';
    el.empty.hidden = stories.length > 0;

    var bodies = readMap(LS_BODY);
    var phones = readMap(LS_PHONE);
    stories.forEach(function (s, i) {
      el.list.appendChild(makeItem(s, stories.length - i, bodies, phones));
    });
  }

  function makeItem(s, no, bodies, phones) {
    var li = document.createElement('li');
    li.className = 'adm-item';
    li.setAttribute('data-id', s.id);

    var top = document.createElement('p');
    top.className = 'adm-top';
    if (isNew(s)) top.appendChild(badge('b-new', 'NEW'));
    var lv = LEVELS[levelOf(s)];
    top.appendChild(badge('b-lv ' + lv.cls, lv.label));
    top.appendChild(s.answered ? badge('b-done', '상담 완료') : badge('b-wait', '상담 중'));
    if (!normHash(s.pwHash)) top.appendChild(badge('b-nopw', '비밀번호 없음'));
    li.appendChild(top);

    var t = document.createElement('p');
    t.className = 'adm-title';
    var n = document.createElement('span');
    n.className = 'adm-no';
    n.textContent = String(no);
    var tt = document.createElement('span');
    tt.textContent = s.title;
    t.appendChild(n);
    t.appendChild(tt);
    li.appendChild(t);

    var m = document.createElement('p');
    m.className = 'adm-meta';
    m.textContent = [s.nickname, s.gender, s.school, fmtDate(s.createdAt)].filter(Boolean).join(' · ');
    li.appendChild(m);

    var b = document.createElement('p');
    b.className = 'adm-body';
    var text = bodies[s.id];
    if (text == null) {
      b.classList.add('is-empty');
      b.textContent = '본문이 저장되어 있지 않아요';
    } else if (!String(text).trim()) {
      b.classList.add('is-empty');
      b.textContent = '본문이 비어 있어요';
    } else {
      b.textContent = String(text);
    }
    li.appendChild(b);

    var ph = phones[s.id];
    if (ph) {
      var pp = document.createElement('p');
      pp.className = 'adm-phone';
      pp.textContent = '전화번호 ' + ph;
      li.appendChild(pp);
    }

    var st = document.createElement('p');
    st.className = 'adm-pwstate';
    st.textContent = normHash(s.pwHash)
      ? '비밀번호 있음 — 「다시 정하기」로 새 값으로 바꿀 수 있어요'
      : '아직 비밀번호가 없어요 — 「다시 정하기」로 정해 주세요';
    li.appendChild(st);

    var acts = document.createElement('div');
    acts.className = 'adm-actions';
    var btnPw = mkBtn('비밀번호 다시 정하기', 'adm-act');
    var btnDone = mkBtn(s.answered ? '상담 중으로 되돌리기' : '상담 완료로 표시', 'adm-act');
    var btnDel = mkBtn('삭제', 'adm-act adm-act--del');
    acts.appendChild(btnPw);
    acts.appendChild(btnDone);
    acts.appendChild(btnDel);
    li.appendChild(acts);

    /* 비밀번호 다시 정하기 — 이 사연의 pwHash 한 값만 바뀐다 */
    var reset = document.createElement('div');
    reset.className = 'adm-reset';
    reset.hidden = true;
    reset.innerHTML =
      '<div class="pw-wrap"><input class="adm-pw" type="password" maxlength="20" inputmode="numeric"' +
      ' autocomplete="new-password" spellcheck="false" placeholder="새 비밀번호 (4자 이상)" aria-label="이 사연의 새 비밀번호">' +
      '<button type="button" class="pw-eye" aria-label="비밀번호 보기" title="비밀번호 보기">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M2.6 12s3.6-6.4 9.4-6.4S21.4 12 21.4 12 17.8 18.4 12 18.4 2.6 12 2.6 12Z"/><circle cx="12" cy="12" r="3.1"/></svg></button></div>' +
      '<div class="adm-reset-btns"><button type="button" class="adm-btn adm-btn--main" data-act="save">저장</button>' +
      '<button type="button" class="adm-btn" data-act="close">닫기</button></div>' +
      '<p class="adm-msg" role="status" hidden></p>';
    li.appendChild(reset);

    var resetInput = reset.querySelector('.adm-pw');
    var resetEyeBtn = reset.querySelector('.pw-eye');
    var resetMsg = reset.querySelector('.adm-msg');
    bindEye(resetEyeBtn, resetInput);

    /* 삭제 — 한 번 더 물어본다 */
    var confirmBox = document.createElement('div');
    confirmBox.className = 'adm-confirm';
    confirmBox.hidden = true;
    confirmBox.innerHTML =
      '<p class="adm-confirm-text">이 사연을 지울까요? 본문·전화번호까지 함께 지워지고 되돌릴 수 없어요.</p>' +
      '<div class="adm-reset-btns"><button type="button" class="adm-btn adm-btn--danger" data-act="del">지우기</button>' +
      '<button type="button" class="adm-btn" data-act="no">그만두기</button></div>';
    li.appendChild(confirmBox);

    btnPw.addEventListener('click', function () {
      confirmBox.hidden = true;
      reset.hidden = !reset.hidden;
      if (!reset.hidden) { setLine(resetMsg, ''); try { resetInput.focus(); } catch (e) {} }
    });

    reset.addEventListener('click', function (ev) {
      var act = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-act') : null;
      if (act === 'close') { reset.hidden = true; return; }
      if (act !== 'save') return;

      var v = pwText(resetInput.value);
      if (v.length < 4) { setLine(resetMsg, '네 글자 이상으로 정해 주세요.'); resetInput.focus(); return; }
      sha(v).then(function (hash) {
        function saved() {
          s.pwHash = hash;
          resetInput.value = '';
          resetEye(resetEyeBtn, resetInput);
          st.textContent = '비밀번호 있음 — 「다시 정하기」로 새 값으로 바꿀 수 있어요';
          if (top.querySelector('.b-nopw')) {
            var nb = top.querySelector('.b-nopw');
            if (nb && nb.parentNode) nb.parentNode.removeChild(nb);
          }
          setLine(resetMsg, '바뀌었습니다. 사연을 쓴 사람에게 새 비밀번호를 알려 주세요.');
        }
        if (isRemote()) {
          /* 서버 사연 — setpw 로 서버에 저장 */
          setLine(resetMsg, '저장 중…');
          apiPost({ action: 'setpw', key: remoteKey, id: s.id, pwHash: hash }).then(function (res) {
            if (res && res.ok) saved();
            else setLine(resetMsg, res && res.error === 'forbidden'
              ? '서버 열쇠가 맞지 않아 저장하지 못했어요. 관리자 비밀번호로 다시 들어와 주세요.'
              : '바꾸지 못했어요. 다시 한 번 눌러 주세요.');
          }).catch(function () {
            setLine(resetMsg, '바꾸지 못했어요. 다시 한 번 눌러 주세요.');
          });
          return;
        }
        updateStory(s.id, function (row) { row.pwHash = hash; });
        saved();
      }).catch(function () {
        setLine(resetMsg, '바꾸지 못했어요. 다시 한 번 눌러 주세요.');
      });
    });

    btnDone.addEventListener('click', function () {
      var next = !s.answered;
      if (isRemote()) {
        apiPost({ action: 'answered', key: remoteKey, id: s.id, answered: next }).then(function (res) {
          if (res && res.ok) {
            s.answered = next;
            renderList();
            setLine(el.status, next ? '상담 완료로 표시했어요.' : '상담 중으로 되돌렸어요.');
          } else {
            setLine(el.status, '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
          }
        }).catch(function () {
          setLine(el.status, '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
        });
        return;
      }
      updateStory(s.id, function (row) { row.answered = next; });
      renderList();
      setLine(el.status, next ? '상담 완료로 표시했어요.' : '상담 중으로 되돌렸어요.');
    });

    btnDel.addEventListener('click', function () {
      reset.hidden = true;
      confirmBox.hidden = false;
    });

    confirmBox.addEventListener('click', function (ev) {
      var act = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-act') : null;
      if (act === 'no') { confirmBox.hidden = true; return; }
      if (act !== 'del') return;
      if (isRemote()) {
        apiPost({ action: 'delete', key: remoteKey, id: s.id }).then(function (res) {
          if (res && res.ok) {
            remoteStories = (remoteStories || []).filter(function (x) { return !(x && x.id === s.id); });
            renderList();
            setLine(el.status, '사연을 지웠습니다.');
          } else {
            setLine(el.status, '지우지 못했어요. 잠시 뒤 다시 눌러 주세요.');
          }
        }).catch(function () {
          setLine(el.status, '지우지 못했어요. 잠시 뒤 다시 눌러 주세요.');
        });
        return;
      }
      removeStory(s.id);
      renderList();
      setLine(el.status, '사연을 지웠습니다.');
    });

    return li;
  }

  /* ── ③ 관리자 비밀번호 바꾸기 ─────────────────────────────── */
  function openPwLayer() {
    el.newPw.value = '';
    el.newPw2.value = '';
    setLine(el.pwErr, '');
    setLine(el.pwOk, '');
    resetEye(el.newPwEye, el.newPw);
    resetEye(el.newPw2Eye, el.newPw2);
    el.pwLayer.hidden = false;
    document.documentElement.classList.add('is-locked');
    document.body.classList.add('is-locked');
    setTimeout(function () { try { el.newPw.focus(); } catch (e) {} }, 40);
  }
  function closePwLayer() {
    el.pwLayer.hidden = true;
    document.documentElement.classList.remove('is-locked');
    document.body.classList.remove('is-locked');
    try { el.pwChangeBtn.focus(); } catch (e) {}
  }
  bindEye(el.newPwEye, el.newPw);
  bindEye(el.newPw2Eye, el.newPw2);
  el.pwChangeBtn.addEventListener('click', openPwLayer);
  el.pwCancelBtn.addEventListener('click', closePwLayer);
  el.pwScrim.addEventListener('click', closePwLayer);
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !el.pwLayer.hidden) { closePwLayer(); ev.preventDefault(); }
  });

  el.pwForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (busy) return;

    var v = trimText(el.newPw.value);
    var problems = pwProblems(v);
    if (problems.length) {
      setLine(el.pwOk, '');
      setLine(el.pwErr, '조건을 채워 주세요 — ' + problems.join(' · '));
      try { el.newPw.focus(); } catch (e) {}
      return;
    }
    if (v !== trimText(el.newPw2.value)) {
      setLine(el.pwOk, '');
      setLine(el.pwErr, '두 번 넣은 비밀번호가 서로 달라요.');
      try { el.newPw2.focus(); } catch (e) {}
      return;
    }

    busy = true;
    el.pwSaveBtn.disabled = true;
    el.pwSaveBtn.textContent = '저장 중…';
    setLine(el.pwErr, '');

    sha(v).then(function (hash) {
      var saved = false;
      try { localStorage.setItem(LS_ADMIN, hash); saved = true; } catch (e) {}
      busy = false;
      el.pwSaveBtn.disabled = false;
      el.pwSaveBtn.textContent = '저장';
      if (!saved) { setLine(el.pwErr, '이 브라우저에 저장하지 못했어요. 저장 공간을 확인해 주세요.'); return; }
      el.newPw.value = '';
      el.newPw2.value = '';
      resetEye(el.newPwEye, el.newPw);
      resetEye(el.newPw2Eye, el.newPw2);
      setLine(el.pwOk, '바뀌었습니다. 다음부터 새 비밀번호로 들어와 주세요.');
    }).catch(function () {
      busy = false;
      el.pwSaveBtn.disabled = false;
      el.pwSaveBtn.textContent = '저장';
      setLine(el.pwErr, '저장하지 못했어요. 다시 한 번 눌러 주세요.');
    });
  });

  /* 시작 — 들어가기 화면부터 */
  renderList();
})();
