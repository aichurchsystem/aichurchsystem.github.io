/* 목회도구 스토어 — 관리자: 미자립·개척 교회 할인 코드
   · 발급·목록·사용취소는 모두 Apps Script 웹앱이 판정합니다. 화면에는 코드 규칙이 없습니다.
   · 관리자 키와 웹앱 주소는 이 기기(localStorage)에만 남기고 화면에 다시 그리지 않습니다.
   · 웹앱 주소는 assets/js/config.js 의 verifyEndpoint 한 줄을 그대로 씁니다. */
(function () {
  'use strict';

  var KEY_STORE = 'mj_adm_key';
  var API_STORE = 'mj_api';

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function dateText(v) {
    var m = String(v || '').match(/(\d{4})[-.]\s*(\d{1,2})[-.]\s*(\d{1,2})/);
    if (!m) return v || '—';
    return m[1] + '.' + ('0' + m[2]).slice(-2) + '.' + ('0' + m[3]).slice(-2);
  }
  /* 사용 시각 — 서버가 '2026-12-04 12:28' 로 주기도 하고, 시트가 날짜로 읽어
     'Fri Dec 04 2026 12:28:00 GMT+0900' 처럼 오기도 합니다. 둘 다 받습니다. */
  function usedText(v) {
    var s = String(v || '');
    if (!s) return '';
    var m = s.match(/(\d{4})[-.]\s*(\d{1,2})[-.]\s*(\d{1,2})[ T](\d{1,2}):(\d{2})/);
    if (m) return ('0' + m[2]).slice(-2) + '.' + ('0' + m[3]).slice(-2) + ' ' + ('2' + m[4]).slice(-2) + ':' + m[5];
    var d = new Date(s);
    if (!isNaN(d.getTime())) {
      var p = function (n) { return ('0' + n).slice(-2); };
      return p(d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }
    return s.slice(5, 16);
  }
  function todayYmd() {
    var d = new Date(), p = function (n) { return ('0' + n).slice(-2); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }

  var endpoint = (window.MJ_STORE && window.MJ_STORE.verifyEndpoint) || read(API_STORE) || '';
  var key = (window.MJAdmin ? window.MJAdmin.key() : '') || read(KEY_STORE) || '';
  var CODES = [];
  var state = { q: '', st: 'all' };

  /* ── 모바일 레일 ── */
  var menuBtn = $('#admMenu'), rail = $('#admRail');
  if (menuBtn && rail) {
    menuBtn.addEventListener('click', function () {
      var open = rail.classList.toggle('is-on');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    rail.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') rail.classList.remove('is-on');
    });
  }

  /* ── 알림 ── */
  var toast = $('#toast'), toastTimer;
  function say(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 2600);
  }

  /* ── 서버 ── */
  function api(payload) {
    if (!endpoint) return Promise.reject({ code: 'no_endpoint', message: '웹앱 주소가 아직 연결되지 않았습니다.' });
    payload.key = key || (window.MJAdmin ? window.MJAdmin.key() : '');
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  function setSync(ok, text) {
    var chip = $('#syncChip');
    if (!chip) return;
    chip.lastChild.nodeValue = text;
    chip.style.borderColor = ok ? 'rgba(47,122,91,.45)' : 'var(--line-gold)';
    chip.style.background = ok ? '#EAF4EE' : '#FAF3E1';
    chip.style.color = ok ? '#1F6B4A' : '#6E6151';
    var dot = chip.querySelector('i');
    if (dot) dot.style.background = ok ? '#2F7A5B' : '#C08A3E';
  }

  /* ── 관리자 키 ── */
  function openGate(err) {
    var gate = $('#gate');
    if (gate) gate.classList.add('is-on');
    var errBox = $('#keyErr');
    if (errBox) errBox.classList.toggle('is-on', !!err);
    var issue = $('#issueCard'), list = $('#listCard');
    if (issue) issue.hidden = true;
    if (list) list.hidden = true;
    if (!endpoint) {
      var f = $('#apiField');
      if (f) f.hidden = false;
      setSync(false, '웹앱 주소가 아직 없습니다');
    }
    var skRow = $('#serverKeyRow');
    if (skRow) skRow.hidden = !!read(KEY_STORE);
    var skInput = $('#serverKeyInput');
    if (skInput) skInput.value = '';
    var input = $('#keyInput');
    if (input) { input.value = ''; input.focus(); }
  }

  function closeGate() {
    var gate = $('#gate');
    if (gate) gate.classList.remove('is-on');
    var issue = $('#issueCard'), list = $('#listCard');
    if (issue) issue.hidden = false;
    if (list) list.hidden = false;
  }

  /* 2026-12-23 — 비밀번호는 서버가 확인합니다(adminLogin). 32자리 서버 키는 이제 선택입니다. */
  function saveKey() {
    var input = $('#keyInput');
    var pw = input ? input.value.trim() : '';
    var errBox = $('#keyErr');
    function fail(msg, focus) {
      if (errBox) {
        errBox.textContent = msg; errBox.classList.add('is-on');
        clearTimeout(errBox._t);
        errBox._t = setTimeout(function () { errBox.classList.remove('is-on'); }, 3000);
      }
      if (focus) focus.focus();
    }
    if (!pw) { fail('비밀번호를 넣어 주세요.', input); return; }

    var apiInput = $('#apiInput');
    var ep = endpoint;
    if (!ep) {
      var addr = apiInput ? apiInput.value.trim() : '';
      if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(addr)) {
        fail('웹앱 주소(/exec)를 확인해 주세요.', apiInput);
        return;
      }
      ep = addr;
    }

    if (!window.MJAdmin) { fail('관리자 입구를 불러오지 못했습니다. 페이지를 새로 열어 주세요.', input); return; }
    var saveBtn = $('#keySave');
    if (saveBtn) saveBtn.disabled = true;
    window.MJAdmin.login(pw, ep).then(function () {
      if (saveBtn) saveBtn.disabled = false;
      endpoint = ep;
      store(API_STORE, endpoint);
      var skEl = $('#serverKeyInput');
      var typed = skEl ? skEl.value.trim() : '';
      if (typed) { key = typed; store(KEY_STORE, key); }
      else { key = window.MJAdmin.key() || key || read(KEY_STORE); }
      var row2 = $('#serverKeyRow');
      if (row2) row2.hidden = true;
      loadList(true);
    }).catch(function (res) {
      if (saveBtn) saveBtn.disabled = false;
      fail((res && res.message) || '비밀번호가 맞지 않습니다.', input);
    });
  }


  var keySave = $('#keySave');
  if (keySave) keySave.addEventListener('click', saveKey);
  var keyInput = $('#keyInput');
  if (keyInput) keyInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveKey(); } });
  var keyReset = $('#keyReset');
  if (keyReset) keyReset.addEventListener('click', function (e) {
    e.preventDefault();
    key = '';
    store(KEY_STORE, null);
    if (window.MJAdmin) window.MJAdmin.clear();
    CODES = [];
    openGate(false);
    say('관리자 키를 지웠습니다');
  });

  /* ── 목록 ── */
  function loadList(first) {
    api({ action: 'couponList' }).then(function (res) {
      if (!res || !res.ok) {
        if (res && res.code === 'auth') { openGate(true); return; }
        setSync(false, '시트를 읽지 못했습니다');
        say((res && res.message) || '목록을 불러오지 못했습니다');
        return;
      }
      CODES = res.codes || [];
      closeGate();
      setSync(true, '구글 시트와 연결됨');
      render();
      if (first) {
        var church = $('#iChurch');
        if (church) church.focus();
      }
    }).catch(function (err) {
      if (err && err.code === 'auth') { openGate(true); return; }
      openGate(false);
      setSync(false, '연결하지 못했습니다');
    });
  }

  function d(v) { return String(v || ''); }
  function won(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원'; }

  function render() {
    var tbody = $('#rows');
    if (!tbody) return;

    var used = CODES.filter(function (c) { return c.used; }).length;
    var total = CODES.length;
    var unused = total - used;

    var cntAll = $('#cntAll'), cntList = $('#cntList'), navCodes = $('#navCodes');
    if (cntAll) cntAll.textContent = total + '개';
    if (cntList) cntList.textContent = total + '개';
    if (navCodes) navCodes.textContent = total;

    $$('#segSt button').forEach(function (b) {
      var k = b.getAttribute('data-st');
      var n = k === 'all' ? total : k === 'used' ? used : unused;
      var el = b.querySelector('b');
      if (el) el.textContent = n;
      b.classList.toggle('is-on', k === state.st);
    });

    var list = CODES.filter(function (c) {
      if (state.st === 'used' && !c.used) return false;
      if (state.st === 'unused' && c.used) return false;
      if (!state.q) return true;
      return (c.church + ' ' + c.code + ' ' + (c.pastor || '') + ' ' + (c.product || '')).toLowerCase().indexOf(state.q) > -1;
    });

    var empty = $('#emptyBox');
    if (empty) empty.classList.toggle('is-on', list.length === 0 && total === 0);

    if (list.length === 0 && total > 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="none" style="padding:26px 16px;text-align:center">조건에 맞는 코드가 없습니다.</td></tr>';
      return;
    }

    var today = todayYmd();
    tbody.innerHTML = list.map(function (c) {
      var expired = !c.used && c.expires && c.expires < today;
      var badge = c.used
        ? '<span class="st st--done">사용</span>'
        : (expired ? '<span class="st st--void">기간 지남</span>' : '<span class="st st--wait">미사용</span>');
      var when = c.used && c.usedAt ? '<span class="when-mini">' + esc(usedText(c.usedAt)) + '</span>' : '';
      return '<tr>' +
        '<td class="code-cell" data-l="코드">' + esc(c.code) + '</td>' +
        '<td class="ch" data-l="교회명"><b>' + esc(c.church || '—') + '</b>' +
          (c.pastor || c.presbytery ? '<span>' + esc([c.pastor, c.presbytery].filter(Boolean).join(' · ')) + '</span>' : '') + '</td>' +
        '<td class="pr" data-l="상품">' + esc(c.product || '—') + '</td>' +
        '<td class="amt" data-l="할인 금액">' + (c.discount ? esc(won(c.discount)) : '—') + '</td>' +
        '<td class="date" data-l="발급일">' + esc(dateText(c.issued)) +
          (c.expires ? '<span>' + esc(dateText(c.expires)) + '까지</span>' : '') + '</td>' +
        '<td class="st-cell" data-l="사용">' + badge + when + '</td>' +
        '<td class="act' + (c.used ? '' : ' is-empty') + '" data-l="">' +
          (c.used ? '<button type="button" data-cancel="' + esc(c.code) + '">사용취소</button>' : '<span class="none">—</span>') +
        '</td>' +
      '</tr>';
    }).join('');
  }

  var q = $('#q');
  if (q) q.addEventListener('input', function () { state.q = q.value.trim().toLowerCase(); render(); });
  var seg = $('#segSt');
  if (seg) seg.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    state.st = b.getAttribute('data-st');
    render();
  });

  $('#rows') && $('#rows').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-cancel]');
    if (!btn) return;
    var code = btn.getAttribute('data-cancel');
    var row = CODES.filter(function (c) { return c.code === code; })[0];
    btn.disabled = true;
    btn.textContent = '취소 중…';
    api({ action: 'couponCancel', code: code }).then(function (res) {
      if (res && res.ok) {
        say((row ? row.church + ' 코드를 미사용으로 되돌렸습니다' : '사용취소했습니다'));
        loadList(false);
      } else {
        btn.disabled = false;
        btn.textContent = '사용취소';
        say((res && res.message) || '취소하지 못했습니다');
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = '사용취소';
      say('취소하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
    });
  });

  /* ── 발급 ── */
  var form = $('#issueForm');
  var issued = null;

  function showIssued(res) {
    issued = res;
    var box = $('#issued');
    var code = $('#codeOut');
    var lead = $('#issuedLead');
    var when = $('#issuedWhen');
    if (code) code.textContent = res.code;
    var what = (res.product || '') + ' · ' + (res.discount ? won(res.discount) + ' 할인' : '할인');
    if (lead) lead.innerHTML = '<b>' + esc(res.church) + '</b> 담임 목사님께 이 번호를 알려 주세요. <span style="color:rgba(246,238,220,.8);font-size:12.5px">(' + esc(what) + ')</span>';
    if (when) when.textContent = '발급 ' + dateText(res.issued) + ' · ' + dateText(res.expires) + '까지';
    if (box) {
      box.classList.add('is-on');
      box.scrollIntoView({ block: 'nearest' });
    }
    var copy = $('#copyBtn');
    if (copy) copy.textContent = '복사';
  }

  function failIssue(msg) {
    var e = $('#issErr');
    if (e) {
      e.textContent = msg; e.classList.add('is-on');
      clearTimeout(e._t);
      e._t = setTimeout(function () { e.classList.remove('is-on'); }, 3000);
    }
  }

  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var church = $('#iChurch').value.trim();
    var pastor = $('#iPastor').value.trim();
    var presbytery = $('#iPresbytery').value.trim();
    var errBox = $('#issErr'), fld = $('#fldChurch');
    if (errBox) errBox.classList.remove('is-on');
    if (fld) fld.classList.remove('is-bad');
    if (church.length < 2) {
      if (fld) fld.classList.add('is-bad');
      failIssue('교회명을 적어 주세요.');
      $('#iChurch').focus();
      return;
    }

    var btn = $('#issueBtn');
    if (btn) { btn.disabled = true; btn.textContent = '발급 중…'; }

    var productEl = $('#iProduct');
    var product = productEl ? productEl.value : '';
    api({ action: 'couponIssue', church: church, pastor: pastor, presbytery: presbytery, product: product }).then(function (res) {
      if (res && res.ok) {
        showIssued(res);
        loadList(false);
      } else if (res && res.code === 'auth') {
        openGate(true);
      } else {
        failIssue((res && res.message) || '발급하지 못했습니다.');
      }
    }).catch(function () {
      failIssue('지금은 발급하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = '코드 발급'; }
    });
  });

  var iChurch = $('#iChurch');
  if (iChurch) iChurch.addEventListener('input', function () {
    var fld = $('#fldChurch');
    if (fld) fld.classList.remove('is-bad');
    var e = $('#issErr');
    if (e) e.classList.remove('is-on');
  });

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacy(text, done); });
    } else legacy(text, done);
  }
  function legacy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (err) {}
    document.body.removeChild(ta);
    done();
  }

  var copyBtn = $('#copyBtn');
  if (copyBtn) copyBtn.addEventListener('click', function () {
    if (!issued) return;
    copyText(issued.code, function () {
      say('코드를 복사했습니다 — 문자에 붙여넣으세요');
      copyBtn.textContent = '복사했습니다';
      setTimeout(function () { copyBtn.textContent = '복사'; }, 2200);
    });
  });

  var msgBtn = $('#msgBtn');
  if (msgBtn) msgBtn.addEventListener('click', function () {
    if (!issued) return;
    var amount = issued.discount ? won(issued.discount) : '';
    var text = issued.church + ' 담임 목사님, 미자립 교회 할인 코드입니다: ' + issued.code +
      '\n목회도구 주문서의 [미자립 교회 할인 코드]에 넣으시면 ' + amount + '이(가) 빠집니다. 한 교회에 한 번 쓸 수 있습니다.';
    copyText(text, function () {
      say('안내 문구까지 복사했습니다');
      msgBtn.textContent = '복사했습니다';
      setTimeout(function () { msgBtn.textContent = '문구까지 복사'; }, 2200);
    });
  });

  var nextBtn = $('#nextBtn');
  if (nextBtn) nextBtn.addEventListener('click', function () {
    var box = $('#issued');
    if (box) box.classList.remove('is-on');
    issued = null;
    ['#iChurch', '#iPastor', '#iPresbytery'].forEach(function (s) { var el = $(s); if (el) el.value = ''; });
    var e = $('#issErr');
    if (e) e.classList.remove('is-on');
    var church = $('#iChurch');
    if (church) { church.focus(); church.scrollIntoView({ block: 'center' }); }
  });

  /* ── 시작 ── */
  if (key) loadList(true);
  else openGate(false);
})();
