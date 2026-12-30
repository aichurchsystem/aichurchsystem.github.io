/* 목회도구 스토어 — 관리자: 주문 목록 · 입금 확인 → 라이선스 발급 · 되돌리기
   · 주문을 읽고, 입금 확인·되돌리기·발급 완료는 모두 Apps Script 웹앱이 판정합니다.
   · 관리자 키와 웹앱 주소는 이 기기(localStorage)에만 남기고 화면에 다시 그리지 않습니다.
   · 웹앱 주소는 assets/js/config.js 의 verifyEndpoint 한 줄을 그대로 씁니다. */
(function () {
  'use strict';

  var KEY_STORE = 'mj_adm_key';
  var API_STORE = 'mj_api';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function comma(n) {
    var v = String(n == null ? '' : n).replace(/[^0-9]/g, '');
    if (!v) return '0';
    return v.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return Number(n) > 0 ? comma(n) + '원' : '가격 문의'; }
  function dateText(v) {
    var m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[1] + '.' + m[2] + '.' + m[3] : (v || '—');
  }
  function timeText(v) {
    var m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
    return m ? m[2] + '.' + m[3] + ' ' + m[4] + ':' + m[5] : String(v || '—');
  }
  function maskEmail(e) {
    var s = String(e || '');
    var at = s.indexOf('@');
    if (at < 1) return s || '—';
    return s.slice(0, Math.min(2, at)) + '***' + s.slice(at);
  }
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }

  var endpoint = (window.MJ_STORE && window.MJ_STORE.verifyEndpoint) || read(API_STORE) || '';
  var key = (window.MJAdmin ? window.MJAdmin.key() : '') || read(KEY_STORE) || '';

  var ORDERS = [];
  var COUNTS = { received: 0, paid: 0, issued: 0, canceled: 0 };
  var TOTAL = 0;
  var state = { q: '', st: 'all', open: '' };

  var LABEL = { received: '접수', paid: '입금확인', issued: '발급 완료', canceled: '취소' };
  var BADGE = { received: 'st--wait', paid: 'st--paid', issued: 'st--done', canceled: 'st--void' };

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
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 3000);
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
    var list = $('#listCard'), wait = $('#waitCard');
    if (list) list.hidden = true;
    if (wait) wait.hidden = true;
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
    var list = $('#listCard');
    if (list) list.hidden = false;
  }

  /* 2026-12-23 — 비밀번호는 서버가 확인합니다(adminLogin). 32자리 서버 키는 이제 선택입니다. */
  function saveKey() {
    var input = $('#keyInput');
    var pw = input ? input.value.trim() : '';
    var errBox = $('#keyErr');
    function fail(msg, focus) {
      if (errBox) { errBox.textContent = msg; errBox.classList.add('is-on'); }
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
      load(true);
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
    ORDERS = [];
    openGate(false);
    say('관리자 키를 지웠습니다');
  });

  /* ── 목록 ── */
  function load(first) {
    api({ action: 'orderList' }).then(function (res) {
      if (!res || !res.ok) {
        if (res && res.code === 'auth') { openGate(true); return; }
        setSync(false, '시트를 읽지 못했습니다');
        say((res && res.message) || '목록을 불러오지 못했습니다');
        return;
      }
      ORDERS = res.orders || [];
      COUNTS = res.counts || COUNTS;
      TOTAL = res.total || ORDERS.length;
      closeGate();
      setSync(true, '구글 시트와 연결됨');
      render();
      if (first) {
        var paid = COUNTS.paid || 0;
        if (paid) say('발급 대기 ' + paid + '건이 있습니다');
      }
    }).catch(function () {
      openGate(false);
      setSync(false, '연결하지 못했습니다');
    });
  }

  function visible() {
    return ORDERS.filter(function (o) {
      if (state.st !== 'all' && o.code !== state.st) return false;
      if (!state.q) return true;
      var hay = [o.no, o.church, o.name, o.phone, o.deposit, o.product, o.denom, o.address, o.coupon].join(' ').toLowerCase();
      return hay.indexOf(state.q) > -1;
    });
  }

  function render() {
    var n = { all: TOTAL };
    ['received', 'paid', 'issued', 'canceled'].forEach(function (k) { n[k] = COUNTS[k] || 0; });

    var cntAll = $('#cntAll');
    if (cntAll) cntAll.textContent = TOTAL + '건';
    var navOrders = $('#navOrders');
    if (navOrders) navOrders.textContent = TOTAL;
    var miniWait = $('#miniWait'), miniIssue = $('#miniIssue');
    if (miniWait) miniWait.textContent = n.received;
    if (miniIssue) miniIssue.textContent = n.paid;

    $$('#segSt button').forEach(function (b) {
      var k = b.getAttribute('data-st');
      var el = b.querySelector('b');
      if (el) el.textContent = n[k] || 0;
      b.classList.toggle('is-on', k === state.st);
    });

    renderWait();
    renderRows();
  }

  function renderRows() {
    var tbody = $('#rows');
    if (!tbody) return;
    var list = visible();
    var cntList = $('#cntList');
    if (cntList) cntList.textContent = list.length + '건';

    var empty = $('#emptyBox');
    if (empty) empty.classList.toggle('is-on', list.length === 0);

    if (list.length === 0) {
      tbody.innerHTML = '';
      return;
    }

    tbody.innerHTML = list.map(function (o) {
      var badge = '<span class="st ' + (BADGE[o.code] || 'st--wait') + '">' + esc(LABEL[o.code] || o.state || '접수') + '</span>' +
        (o.special ? '<span class="st st--special">특별가 10,000원</span>' : '');
      var when = o.code === 'paid' && o.paidAt ? '<span class="when-mini">' + esc(timeText(o.paidAt)) + '</span>' : '';
      var act = '';
      if (o.code === 'received') {
        act = '<button type="button" class="btn btn-line-dark btn-sm" data-act="ask-special" data-no="' + esc(o.no) + '">1만원 발급</button>' +
              '<button type="button" class="btn btn-gold btn-sm" data-act="ask-deposit" data-no="' + esc(o.no) + '">입금 확인</button>';
      } else if (o.code === 'paid') {
        act = '<button type="button" class="btn btn-line-dark btn-sm" data-act="ask-undo" data-no="' + esc(o.no) + '">되돌리기</button>';
      } else if (o.code === 'issued') {
        act = '<span class="none">발급 완료</span>';
      } else {
        act = '<span class="none">—</span>';
      }
      var selfWarn = (o.selfDeclared && !o.coupon)
        ? '<span class="warn">미자립 · 쿠폰 없음</span>'
        : (o.selfDeclared ? '<span class="self-ok">미자립 · 쿠폰 확인</span>' : '');
      var row = '<tr' + (o.selfDeclared && !o.coupon ? ' class="is-selfwarn"' : '') + '>' +
        '<td class="ord-no" data-l="주문"><b>' + esc(o.no) + '</b><span>' + esc(timeText(o.ts)) + '</span></td>' +
        '<td class="ch" data-l="교회"><b>' + esc(o.church || '—') + '</b><span>' + esc([o.name, o.denom && o.denom !== '미기재' ? o.denom : ''].filter(Boolean).join(' · ') || '—') + '</span>' +
          (o.address && o.address !== '미기재' ? '<span class="addr">' + esc(o.address) + '</span>' : '') + selfWarn + '</td>' +
        '<td class="tel" data-l="연락처">' + esc(o.phone || '—') + '</td>' +
        '<td class="pr" data-l="상품"><b>' + esc(o.product || '—') + '</b></td>' +
        '<td class="amt" data-l="금액">' + esc(won(o.amount)) + '</td>' +
        '<td class="dep" data-l="입금자명">' + esc(o.deposit || '—') + '</td>' +
        '<td class="st-cell" data-l="상태">' + badge + when + '</td>' +
        '<td class="act" data-l="">' + act + '</td>' +
      '</tr>';
      if (state.open === o.no) row += confirmRow(o);
      return row;
    }).join('');
  }

  function confirmRow(o) {
    if (state.openType === 'undo') {
      return '<tr class="cf-row"><td colspan="8"><div class="cf">' +
        '<p><b>입금 확인을 되돌립니다</b> — ' + esc(o.no) + ' · ' + esc(o.church) + ' · ' + esc(won(o.amount)) + '</p>' +
        '<p class="sub">상태가 <b>접수</b>로 돌아가고, 라이선스 ' + esc(o.license || '—') + '는 취소로 남습니다. <b>안내 메일은 다시 가지 않습니다.</b></p>' +
        '<div class="acts">' +
          '<button type="button" class="btn btn-navy btn-sm" data-do="undo" data-no="' + esc(o.no) + '">되돌리기</button>' +
          '<button type="button" class="btn btn-line-dark btn-sm" data-close="1">닫기</button>' +
        '</div></div></td></tr>';
    }
    var amt = Number(o.amount) > 0
      ? ''
      : '<div class="amt-in"><label class="sronly" for="cfAmt" style="position:absolute;left:-9999px">금액</label>' +
        '<input type="text" id="cfAmt" inputmode="numeric" placeholder="금액(원) — 예: 230000" aria-label="금액">' +
        '<span style="font-size:12.5px;color:#5E6D7A">가격 문의 주문이라 금액이 비어 있습니다.</span></div>';
    var facts = [
      '교단 ' + esc(o.denom || '미기재'),
      '주소 ' + esc(o.address || '미기재'),
      '미자립 ' + (o.selfDeclared ? '예' : '아니오') + (o.selfDeclared && !o.coupon ? ' · <b style="color:#A8422F">쿠폰 없음(할인 없이 접수)</b>' : (o.coupon ? ' · 쿠폰 ' + esc(o.coupon) : ''))
    ].join(' · ');
    return '<tr class="cf-row"><td colspan="8"><div class="cf">' +
      '<p><b>입금 확인</b> — ' + esc(o.no) + ' · ' + esc(o.church) + ' · ' + esc(o.name) + '</p>' +
      '<p class="sub">' + facts + '</p>' +
      '<p class="sub">상태를 <b>입금확인</b>으로 바꾸고, 라이선스와 카카오톡에 붙일 안내 문구를 만들어 드립니다. <b>이메일은 자동으로 보내지 않습니다.</b>' + (o.product === '성경 1년 1독' ? ' 성경 1년 1독은 우리 교회 <b>방 주소와 방 코드</b>까지 함께 나옵니다.' : '') + '</p>' +
      amt +
      '<div class="acts">' +
        '<button type="button" class="btn btn-gold btn-sm" data-do="deposit" data-no="' + esc(o.no) + '">입금 확인하고 안내 보내기</button>' +
        '<button type="button" class="btn btn-line-dark btn-sm" data-close="1">닫기</button>' +
      '</div></div></td></tr>';
  }

  function renderWait() {
    var card = $('#waitCard'), box = $('#waitList');
    if (!card || !box) return;
    var list = ORDERS.filter(function (o) { return o.code === 'paid'; });
    card.hidden = list.length === 0;
    var cnt = $('#waitCnt');
    if (cnt) cnt.textContent = list.length + '건';
    if (list.length === 0) { box.innerHTML = ''; return; }
    box.innerHTML = list.map(function (o) {
      return '<div class="wait">' +
        '<div class="wait-h"><b>' + esc(o.no) + '</b><span>' + esc(o.church || '—') + ' · ' + esc(o.product) + ' · ' + esc(won(o.amount)) + '</span>' +
          (o.license ? '<span class="lic-mini">라이선스 <b>' + esc(o.license) + '</b></span>' : '') + '</div>' +
        '<div class="wait-row">' +
          '<label class="sronly" for="lk-' + esc(o.no) + '" style="position:absolute;left:-9999px">전용 주소</label>' +
          '<input type="text" id="lk-' + esc(o.no) + '" data-link="' + esc(o.no) + '" value="' + esc(o.link || '') + '" placeholder="전용 주소 (예: 목회도구.kr/c/○○)" autocomplete="off" spellcheck="false">' +
          '<button type="button" class="btn btn-navy btn-sm" data-do="issue" data-no="' + esc(o.no) + '">발급 완료</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  var q = $('#q');
  if (q) q.addEventListener('input', function () { state.q = q.value.trim().toLowerCase(); renderRows(); });
  var seg = $('#segSt');
  if (seg) seg.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    state.st = b.getAttribute('data-st');
    state.open = '';
    render();
  });
  var reloadBtn = $('#reloadBtn');
  if (reloadBtn) reloadBtn.addEventListener('click', function () { say('불러오는 중…'); load(false); });

  /* ── 줄 안의 일 ── */
  document.addEventListener('click', function (e) {
    var ask = e.target.closest('[data-act]');
    if (ask) {
      var no = ask.getAttribute('data-no');
      state.open = (state.open === no) ? '' : no;
      state.openType = ask.getAttribute('data-act') === 'ask-undo' ? 'undo' : 'deposit';
      renderRows();
      return;
    }
    var close = e.target.closest('[data-close]');
    if (close) { state.open = ''; renderRows(); return; }

    var issueBtn = e.target.closest('[data-do="issue"]');
    if (issueBtn) {
      var ino = issueBtn.getAttribute('data-no');
      var linkEl = document.querySelector('[data-link="' + ino + '"]');
      var link = linkEl ? linkEl.value.trim() : '';
      if (link.length < 3) { say('전용 주소를 먼저 넣어 주세요'); if (linkEl) linkEl.focus(); return; }
      var o = ORDERS.filter(function (x) { return x.no === ino; })[0] || {};
      issueBtn.disabled = true;
      issueBtn.textContent = '저장 중…';
      api({ action: 'status', status: '배포완료', no: ino, link: link, license: o.license || '', method: '전용 주소' })
        .then(function (res) {
          if (res && res.ok) {
            say(o.church + ' 발급 완료로 바꿨습니다 — 문자로 주소를 보내 주세요');
            load(false);
          } else if (res && res.code === 'auth') { openGate(true); }
          else { say((res && res.message) || '발급 완료로 바꾸지 못했습니다'); }
        })
        .catch(function () { say('발급 완료로 바꾸지 못했습니다. 잠시 뒤 다시 눌러 주세요.'); })
        .then(function () { issueBtn.disabled = false; issueBtn.textContent = '발급 완료'; });
      return;
    }
  });

  /* ── 입금 확인 · 되돌리기 ── */
  /* 1만원 발급 — 상품·수량과 상관없이 10,000원으로 발급합니다. */
  document.addEventListener('click', function (e) {
    var ask = e.target.closest('[data-act="ask-special"]');
    if (!ask) return;
    var no = ask.getAttribute('data-no');
    var o = ORDERS.filter(function (x) { return x.no === no; })[0] || {};
    if (!window.confirm('이 주문을 10,000원으로 발급합니다. 계속할까요?\n\n' + (o.church || '') + ' · ' + (o.product || '') + ' · ' + (o.name || ''))) return;
    ask.disabled = true;
    ask.textContent = '발급 중…';
    api({ action: 'confirmDeposit', no: no, special: true }).then(function (res) {
      if (res && res.ok) {
        state.open = '';
        showDone(o, res);
        say('10,000원으로 발급했습니다 — 아래 안내 문구를 카톡으로 보내 주세요');
        load(false);
      } else if (res && res.code === 'auth') { openGate(true); }
      else { say((res && res.message) || '발급하지 못했습니다'); }
    }).catch(function () { say('발급하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'); })
      .then(function () { ask.disabled = false; ask.textContent = '1만원 발급'; });
  });

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-do]');
    if (!btn) return;
    var doIt = btn.getAttribute('data-do');
    if (doIt !== 'deposit' && doIt !== 'undo') return;
    var no = btn.getAttribute('data-no');
    var o = ORDERS.filter(function (x) { return x.no === no; })[0];
    if (!o) return;

    var payload = { action: doIt === 'deposit' ? 'confirmDeposit' : 'undoDeposit', no: no };
    if (doIt === 'deposit') {
      var amtEl = $('#cfAmt');
      if (amtEl && amtEl.value.trim()) payload.amount = amtEl.value.trim();
    }

    btn.disabled = true;
    btn.textContent = doIt === 'deposit' ? '보내는 중…' : '되돌리는 중…';

    api(payload).then(function (res) {
      if (res && res.ok) {
        state.open = '';
        if (res.already) {
          say(res.message || '이미 처리된 주문입니다');
          load(false);
          return;
        }
        if (doIt === 'deposit') showDone(o, res);
        else say(res.message || '입금 확인을 되돌렸습니다');
        load(false);
      } else if (res && res.code === 'auth') {
        openGate(true);
      } else {
        say((res && res.message) || '처리하지 못했습니다');
        btn.disabled = false;
        btn.textContent = doIt === 'deposit' ? '입금 확인하고 안내 보내기' : '되돌리기';
      }
    }).catch(function () {
      say('처리하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
      btn.disabled = false;
      btn.textContent = doIt === 'deposit' ? '입금 확인하고 안내 보내기' : '되돌리기';
    });
  });

  /* ── 결과 — 방 주소와 카톡 안내 문구를 크게 ── */
  var LAST_SMS = '';
  function showDone(o, res) {
    var box = $('#done');
    if (!box) return;
    var license = res.license || o.license || '';
    var amount = res.amount || o.amount;
    var lead = $('#doneLead');
    if (lead) lead.innerHTML = '<b>' + esc(o.church || '') + ' ' + esc(o.name || '') + '</b> 목사님 · 입금 확인했습니다';
    var meta = $('#doneMeta');
    if (meta) {
      meta.innerHTML = esc(o.product) + ' · ' + (res.special ? '<b>특별가 10,000원</b>' : esc(won(amount))) + ' · ' +
        (res.roomUrl ? '교회 방 주소를 만들었습니다. 아래 문구를 <b>카카오톡</b>으로 보내 주세요.'
                     : '아래 문구를 <b>카카오톡</b>으로 보내 주세요. 이메일은 보내지 않았습니다.');
    }
    var lic = $('#doneLic');
    if (lic) lic.textContent = license || '—';

    var roomBox = $('#doneRoom');
    if (roomBox) {
      roomBox.hidden = !res.roomUrl;
      if (res.roomUrl) {
        var url = $('#doneRoomUrl'); if (url) url.textContent = res.roomUrl;
        var code = $('#doneRoomCode'); if (code) code.textContent = res.room || '—';
        var rl = $('#doneRoomLic'); if (rl) rl.textContent = license || '—';
      }
    }

    LAST_SMS = res.notice || ('[목회도구] ' + (o.name || '목사님') + ' 목사님, 주문 ' + o.no + ' 입금 확인되었습니다. 라이선스 ' + license);
    var pre = $('#doneSms');
    if (pre) pre.textContent = LAST_SMS;

    var digits = String(o.phone || '').replace(/[^0-9]/g, '');
    var go = $('#smsGo');
    if (go) {
      if (digits) {
        go.href = 'sms:' + digits + '?body=' + encodeURIComponent(LAST_SMS);
        go.removeAttribute('aria-disabled');
        go.style.display = '';
      } else {
        go.href = '#';
        go.setAttribute('aria-disabled', 'true');
        go.style.display = 'none';
      }
    }
    box.classList.add('is-on');
    box.scrollIntoView({ block: 'nearest' });
  }

  function copyBy(sel, getText) {
    var b = $(sel);
    if (!b) return;
    var label = b.textContent;
    b.addEventListener('click', function () {
      var text = getText();
      if (!text) return;
      copyText(text, function () {
        say('복사했습니다 — 카톡에 붙여넣으세요');
        b.textContent = '복사했습니다';
        setTimeout(function () { b.textContent = label; }, 2200);
      });
    });
  }
  copyBy('#roomCopy', function () { var el = $('#doneRoomUrl'); return el ? el.textContent : ''; });
  copyBy('#codeCopy', function () { var el = $('#doneRoomCode'); return el ? el.textContent : ''; });

  var smsCopy = $('#smsCopy');
  if (smsCopy) smsCopy.addEventListener('click', function () {
    copyText(LAST_SMS, function () {
      say('안내 문구를 복사했습니다 — 문자에 붙여넣으세요');
      smsCopy.textContent = '복사했습니다';
      setTimeout(function () { smsCopy.textContent = '안내 문구 복사'; }, 2400);
    });
  });
  var doneClose = $('#doneClose');
  if (doneClose) doneClose.addEventListener('click', function () {
    var box = $('#done');
    if (box) box.classList.remove('is-on');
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

  /* ── 시작 ── */
  if (key) load(true);
  else openGate(false);
})();
