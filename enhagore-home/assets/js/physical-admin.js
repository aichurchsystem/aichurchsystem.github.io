/* 목회 스토어 — 관리자: 실물 주문·배송 (2026-12-24)
   ────────────────────────────────────────────────────────────────
   · 구매 창의 배송지 주문서가 Apps Script `physicalOrder` 로 보낸 주문을 봅니다.
     저장처: 주문 시트의 「실물주문」 탭 하나 (공개 파일·공개 JSON 에는 남지 않음).
   · 목록 조회 `getPhysicalOrders`·수정 `updatePhysicalOrder` 는 서버가 관리자 세션
     (adminLogin · 마스터키) 또는 서버 키를 확인한 요청에만 돌려줍니다.
   · 화면: 받는 분·연락처·주소·옵션을 확인 → 결제 상태(입금대기/결제완료) ·
     배송 상태(발송준비/발송완료) · 송장번호 · 메모를 바꿉니다.
   ──────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function comma(n) {
    var v = String(n == null ? '' : n).replace(/[^0-9]/g, '');
    return v ? v.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '0';
  }
  function won(n) { return comma(n) + '원'; }
  function timeText(v) {
    var m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
    return m ? m[1] + '.' + m[2] + '.' + m[3] + ' ' + m[4] + ':' + m[5] : String(v || '—');
  }
  function read(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  var endpoint = (window.MJ_STORE && window.MJ_STORE.verifyEndpoint) || read('mj_api') || '';

  var ORDERS = [];
  var COUNTS = { wait: 0, paid: 0, ready: 0, sent: 0, canceled: 0 };
  var state = { q: '', f: 'all' };
  var busy = false;

  /* ── 알림 ── */
  var toast = $('#toast'), toastTimer;
  function say(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 2600);
  }

  /* ── 모바일 메뉴 ── */
  var menuBtn = $('#admMenu'), rail = $('#admRail');
  if (menuBtn && rail) {
    menuBtn.addEventListener('click', function () {
      var open = rail.classList.toggle('is-on');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  /* ── 서버 ── */
  function api(payload) {
    if (!endpoint) return Promise.reject({ code: 'no_endpoint', message: '웹앱 주소가 아직 연결되지 않았습니다.' });
    payload.key = (window.MJAdmin ? window.MJAdmin.key() : '') || read('mj_adm_key');
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  /* ── 관리자 확인 ── */
  var gateCard = $('#gateCard'), listCard = $('#listCard');
  function showGate(msg) {
    if (gateCard) gateCard.hidden = false;
    if (listCard) listCard.hidden = true;
    var err = $('#gateErr');
    if (err) { err.hidden = !msg; if (msg) err.textContent = msg; }
    var pw = $('#pwInput');
    if (pw) { pw.value = ''; pw.focus(); }
  }
  function hideGate() {
    if (gateCard) gateCard.hidden = true;
    if (listCard) listCard.hidden = false;
  }

  var gateForm = $('#gateForm');
  if (gateForm) gateForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var pw = ($('#pwInput') && $('#pwInput').value || '').trim();
    var err = $('#gateErr');
    if (!pw) { if (err) { err.hidden = false; err.textContent = '비밀번호를 넣어 주세요.'; } return; }
    if (!window.MJAdmin) { if (err) { err.hidden = false; err.textContent = '관리자 부품을 불러오지 못했습니다.'; } return; }
    var btn = $('#gateBtn');
    if (btn) { btn.disabled = true; btn.textContent = '확인 중…'; }
    window.MJAdmin.login(pw).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = '들어가기'; }
      hideGate();
      load();
    }).catch(function (e2) {
      if (btn) { btn.disabled = false; btn.textContent = '들어가기'; }
      if (err) { err.hidden = false; err.textContent = (e2 && e2.message) || '비밀번호가 맞지 않습니다.'; }
    });
  });

  /* ── 목록 ── */
  function load() {
    api({ action: 'getPhysicalOrders' }).then(function (res) {
      if (res && res.ok) {
        ORDERS = res.orders || [];
        COUNTS = res.counts || COUNTS;
        hideGate();
        render();
        var note = $('#syncNote');
        if (note) note.textContent = '구글 시트 「' + (res.sheet || '실물주문') + '」 탭 · ' + timeText(res.at) + ' 기준 · 실물 주문 ' + (res.total || 0) + '건';
        return;
      }
      if (res && res.code === 'auth') {
        if (window.MJAdmin && window.MJAdmin.clear) window.MJAdmin.clear();
        showGate('비밀번호를 다시 넣어 주세요.');
        return;
      }
      showGate((res && res.message) || '목록을 불러오지 못했습니다.');
    }).catch(function () {
      showGate('지금은 연결이 닿지 않습니다. 잠시 뒤 다시 해 주세요.');
    });
  }

  function filtered() {
    var t = state.q.trim().toLowerCase();
    return ORDERS.filter(function (o) {
      if (state.f === 'wait' && o.payState !== '입금대기') return false;
      if (state.f === 'paid' && o.payState !== '결제완료') return false;
      if (state.f === 'ready' && o.shipState !== '발송준비') return false;
      if (state.f === 'sent' && o.shipState !== '발송완료') return false;
      if (!t) return true;
      var hay = [o.no, o.recipient, o.phone, o.address, o.addressDetail, o.request, o.product, o.deposit].join(' ').toLowerCase();
      return hay.indexOf(t) > -1;
    });
  }

  function badgePay(v) {
    var cls = v === '결제완료' ? 'paid' : (v === '취소' ? 'cancel' : 'wait');
    return '<span class="badge badge--' + cls + '">' + esc(v || '입금대기') + '</span>';
  }
  function badgeShip(v) {
    var cls = v === '발송완료' ? 'sent' : (v === '취소' ? 'cancel' : 'ready');
    return '<span class="badge badge--' + cls + '">' + esc(v || '발송준비') + '</span>';
  }
  function payBtn(o, v) {
    return '<button type="button" class="po-btn po-btn--gold' + (o.payState === v ? ' is-on' : '') + '" data-act="pay" data-no="' + esc(o.no) + '" data-v="' + esc(v) + '">' + esc(v) + '</button>';
  }
  function shipBtn(o, v, extra) {
    return '<button type="button" class="po-btn' + (extra || '') + (o.shipState === v ? ' is-on' : '') + '" data-act="ship" data-no="' + esc(o.no) + '" data-v="' + esc(v) + '">' + esc(v) + '</button>';
  }

  function card(o) {
    var cls = 'po-card' + (o.shipState === '발송완료' ? ' is-sent' : '');
    return '<article class="' + cls + '" data-no="' + esc(o.no) + '">' +
      '<header class="po-head">' +
        '<div><b class="no">' + esc(o.no) + '</b><span class="ts">' + esc(timeText(o.ts)) + '</span></div>' +
        '<div class="po-badges">' + badgePay(o.payState) + badgeShip(o.shipState) + '</div>' +
      '</header>' +
      '<div class="po-body">' +
        '<p class="po-line"><b>상품</b>' + esc(o.product) + ' × ' + esc(o.qty) + '개 <span class="amt">' + won(o.amount) + '</span> <span style="font-size:11.5px;color:#6E6151">(단가 ' + won(o.unit) + ' · 배송비 포함)</span></p>' +
        '<p class="po-line"><b>입금자명</b>' + esc(o.deposit || '—') + ' · <b style="min-width:0">결제</b> ' + esc(o.pay || '—') + '</p>' +
        '<p class="po-line"><b>받는 분</b>' + esc(o.recipient) + ' · <a href="tel:' + esc(String(o.phone || '').replace(/[^0-9+]/g, '')) + '">' + esc(o.phone) + '</a></p>' +
        '<p class="po-line"><b>주소</b>(' + esc(o.postcode) + ') ' + esc(o.address) + ' ' + esc(o.addressDetail) + '</p>' +
        '<p class="po-line"><b>옵션</b>' + esc(o.finish || '—') + ' / ' + esc(o.stand || '—') + '</p>' +
        (o.request ? '<p class="po-line"><b>요청 메모</b>' + esc(o.request) + '</p>' : '') +
        (o.tracking ? '<p class="po-line"><b>송장</b>' + esc(o.tracking) + '</p>' : '') +
        (o.paidAt ? '<p class="po-line"><b>입금 확인</b>' + esc(timeText(o.paidAt)) + '</p>' : '') +
        (o.sentAt ? '<p class="po-line"><b>발송 완료</b>' + esc(timeText(o.sentAt)) + '</p>' : '') +
      '</div>' +
      '<div class="po-ctrl">' +
        '<div class="po-row"><span class="lb">결제 상태</span>' + payBtn(o, '입금대기') + payBtn(o, '결제완료') + '</div>' +
        '<div class="po-row"><span class="lb">배송 상태</span>' + shipBtn(o, '발송준비') + shipBtn(o, '발송완료') + shipBtn(o, '취소', ' po-btn--cancel') + '</div>' +
        '<div class="po-row"><span class="lb">송장 번호</span><input type="text" maxlength="80" class="tk" value="' + esc(o.tracking || '') + '" placeholder="택배사 · 송장번호" aria-label="송장 번호"><button type="button" class="po-btn" data-act="tracking" data-no="' + esc(o.no) + '">저장</button></div>' +
        '<div class="po-row"><span class="lb">메모</span><input type="text" maxlength="300" class="mm" value="' + esc(o.memo || '') + '" placeholder="관리 메모" aria-label="메모"><button type="button" class="po-btn" data-act="memo" data-no="' + esc(o.no) + '">저장</button></div>' +
      '</div>' +
    '</article>';
  }

  function render() {
    var list = $('#poList'), empty = $('#emptyBox');
    if (!list) return;
    var rows = filtered();
    var total = ORDERS.length;
    var cntAll = $('#cntAll');
    if (cntAll) cntAll.textContent = total + '건';
    var cs = $('#counts');
    if (cs) cs.innerHTML =
      '<span>전체 <b>' + total + '</b></span>' +
      '<span>입금대기 <b>' + (COUNTS.wait || 0) + '</b></span>' +
      '<span>결제완료 <b>' + (COUNTS.paid || 0) + '</b></span>' +
      '<span>발송준비 <b>' + (COUNTS.ready || 0) + '</b></span>' +
      '<span>발송완료 <b>' + (COUNTS.sent || 0) + '</b></span>';
    $$('#segFilter button').forEach(function (b) {
      var f = b.getAttribute('data-f'), n = total;
      if (f === 'wait') n = COUNTS.wait || 0;
      else if (f === 'paid') n = COUNTS.paid || 0;
      else if (f === 'ready') n = COUNTS.ready || 0;
      else if (f === 'sent') n = COUNTS.sent || 0;
      b.classList.toggle('is-on', f === state.f);
      b.innerHTML = b.textContent.replace(/\s*\d+$/, '') + ' <b>' + n + '</b>';
    });
    list.innerHTML = rows.map(card).join('');
    if (empty) empty.hidden = rows.length > 0;
  }

  /* ── 상태 바꾸기 · 송장·메모 저장 ── */
  function update(no, patch, okMsg) {
    if (busy) return;
    busy = true;
    var payload = { action: 'updatePhysicalOrder', no: no, by: '박재용 목사' };
    Object.keys(patch).forEach(function (k) { payload[k] = patch[k]; });
    api(payload).then(function (res) {
      busy = false;
      if (res && res.ok) {
        say(okMsg || '저장했습니다.');
        load();
      } else if (res && res.code === 'auth') {
        if (window.MJAdmin && window.MJAdmin.clear) window.MJAdmin.clear();
        showGate('비밀번호를 다시 넣어 주세요.');
      } else {
        say((res && res.message) || '저장하지 못했습니다.');
      }
    }).catch(function () {
      busy = false;
      say('지금은 연결이 닿지 않습니다. 잠시 뒤 다시 해 주세요.');
    });
  }

  var listEl = $('#poList');
  if (listEl) listEl.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('button[data-act]') : null;
    if (!btn) return;
    var act = btn.getAttribute('data-act'), no = btn.getAttribute('data-no');
    var cardEl = btn.closest('.po-card');
    if (act === 'pay') {
      var v = btn.getAttribute('data-v');
      update(no, { payState: v }, v === '결제완료' ? '입금 확인(결제완료)으로 바꿨습니다.' : '입금대기로 되돌렸습니다.');
    } else if (act === 'ship') {
      var sv = btn.getAttribute('data-v');
      if (sv === '취소' && !window.confirm(no + ' 주문을 취소 상태로 바꿀까요?')) return;
      update(no, { shipState: sv }, '배송 상태를 ' + sv + '로 바꿨습니다.');
    } else if (act === 'tracking') {
      var tk = cardEl ? cardEl.querySelector('.tk') : null;
      update(no, { tracking: tk ? tk.value.trim() : '' }, '송장 번호를 저장했습니다.');
    } else if (act === 'memo') {
      var mm = cardEl ? cardEl.querySelector('.mm') : null;
      update(no, { memo: mm ? mm.value.trim() : '' }, '메모를 저장했습니다.');
    }
  });

  var qInput = $('#qInput');
  if (qInput) qInput.addEventListener('input', function () { state.q = qInput.value || ''; render(); });
  var seg = $('#segFilter');
  if (seg) seg.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-f]') : null;
    if (!b) return;
    state.f = b.getAttribute('data-f') || 'all';
    render();
  });
  var reloadBtn = $('#reloadBtn');
  if (reloadBtn) reloadBtn.addEventListener('click', load);

  /* ── 처음 열 때: 세션이 있으면 바로, 없으면 비밀번호 칸 ── */
  if (window.MJAdmin && (window.MJAdmin.session() || window.MJAdmin.key())) {
    load();
  } else {
    showGate('');
  }
})();
