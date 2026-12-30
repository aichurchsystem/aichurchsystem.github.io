/* 목회도구 스토어 — 관리자: AI 구독자 명부
   · 유튜브는 개인별 구독 여부를 알려 주지 않습니다. 그래서 목사님이 명부에 적어 둔
     이름 + 아이디가 함께 맞는 사람만 구독자로 봅니다.
   · 발급·조회·삭제는 모두 Apps Script 웹앱이 판정합니다. 화면에는 키가 남지 않습니다.
   · 서버 키는 이 기기(localStorage mj_adm_key)에만 있고 화면에 다시 그리지 않습니다. */
(function () {
  'use strict';

  var KEY_STORE = 'mj_adm_key';
  var API_STORE = 'mj_api';

  var $ = function (s) { return document.querySelector(s); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function read(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  var endpoint = (window.MJ_STORE && window.MJ_STORE.verifyEndpoint) || read(API_STORE) || '';
  var key = (window.MJAdmin ? window.MJAdmin.key() : '') || read(KEY_STORE) || '';
  var ROWS = [];
  var q = '';

  var toast = $('#toast'), toastTimer;
  function say(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 2600);
  }

  function api(payload) {
    if (!endpoint) return Promise.reject({ code: 'no_endpoint', message: '웹앱 주소가 아직 연결되지 않았습니다.' });
    payload.key = key || (window.MJAdmin ? window.MJAdmin.key() : '');
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  /* ── 입구 ── */
  var gateCard = $('#gateCard'), addCard = $('#addCard'), listCard = $('#listCard');

  function openPanel() {
    if (gateCard) gateCard.hidden = true;
    if (addCard) addCard.hidden = false;
    if (listCard) listCard.hidden = false;
    loadList();
  }
  function closePanel() {
    if (gateCard) gateCard.hidden = false;
    if (addCard) addCard.hidden = true;
    if (listCard) listCard.hidden = true;
  }

  /* 2026-12-23 — 비밀번호는 서버가 확인합니다(adminLogin). 32자리 서버 키는 이제 선택입니다. */
  var gateBtn = $('#gateBtn');
  if (gateBtn) gateBtn.addEventListener('click', function () {
    var pw = ($('#pwInput') || {}).value || '';
    var typed = (($('#keyInput') || {}).value || '').trim();
    if (!pw.trim()) { say('비밀번호를 넣어 주세요.'); return; }
    if (!window.MJAdmin) { say('관리자 입구를 불러오지 못했습니다. 페이지를 새로 열어 주세요.'); return; }
    gateBtn.disabled = true;
    window.MJAdmin.login(pw, endpoint).then(function () {
      gateBtn.disabled = false;
      if (typed) { key = typed; store(KEY_STORE, key); }
      else { key = window.MJAdmin.key() || key; }
      if ($('#keyInput')) $('#keyInput').value = '';
      if ($('#pwInput')) $('#pwInput').value = '';
      openPanel();
    }).catch(function (res) {
      gateBtn.disabled = false;
      say((res && res.message) || '비밀번호가 맞지 않습니다.');
    });
  });
  ['pwInput', 'keyInput'].forEach(function (id) {
    var el = $('#' + id);
    if (el) el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (gateBtn) gateBtn.click(); }
    });
  });

  /* ── 목록 ── */
  function render() {
    var box = $('#subList');
    if (!box) return;
    var rows = ROWS.filter(function (r) {
      if (!q) return true;
      var t = (r.name + ' ' + r.id + ' ' + (r.memo || '')).toLowerCase();
      return t.indexOf(q) >= 0;
    });
    if ($('#listCount')) $('#listCount').textContent = ROWS.length + '명';
    if (!rows.length) {
      box.innerHTML = '<div class="empty-box">' + (ROWS.length ? '찾는 분이 없습니다.' : '아직 적어 둔 분이 없습니다.') + '</div>';
      return;
    }
    var html = '<div class="sub-row head"><span>이름</span><span>유튜브 아이디</span><span>메모</span><span class="when">등록일</span><span></span></div>';
    rows.forEach(function (r, i) {
      html += '<div class="sub-row">'
        + '<span class="nm">' + esc(r.name) + '</span>'
        + '<span class="id">' + esc(r.id) + '</span>'
        + '<span>' + esc(r.memo || '—') + '</span>'
        + '<span class="when">' + esc(r.added || '—') + '</span>'
        + '<button class="del" type="button" data-id="' + esc(r.id) + '">지우기</button>'
        + '</div>';
    });
    box.innerHTML = html;
    Array.prototype.forEach.call(box.querySelectorAll('.del'), function (b) {
      b.addEventListener('click', function () { removeOne(b.getAttribute('data-id')); });
    });
  }

  function loadList() {
    api({ action: 'subList' }).then(function (res) {
      if (!res || !res.ok) { say((res && res.message) || '명부를 불러오지 못했습니다.'); return; }
      ROWS = res.rows || [];
      render();
    }).catch(function (e) {
      say((e && e.message) || '명부를 불러오지 못했습니다.');
      render();
    });
  }

  var reloadBtn = $('#reloadBtn');
  if (reloadBtn) reloadBtn.addEventListener('click', function () { loadList(); say('새로 불러 왔습니다.'); });

  var qInput = $('#qInput');
  if (qInput) qInput.addEventListener('input', function () {
    q = qInput.value.trim().toLowerCase();
    render();
  });

  function normId(v) {
    var s = String(v || '').trim();
    if (!s) return '';
    s = s.replace(/^https?:\/\/(www\.)?youtube\.com\//i, '').replace(/^https?:\/\/(www\.)?youtu\.be\//i, '');
    s = s.replace(/[?#].*$/, '').replace(/\/+$/, '');
    if (s.charAt(0) !== '@' && /^[A-Za-z0-9._-]{2,40}$/.test(s)) s = '@' + s;
    return s;
  }

  function addOne(name, id, memo, quiet) {
    return api({ action: 'subAdd', name: name, youtube: id, memo: memo || '' }).then(function (res) {
      if (!res || !res.ok) {
        if (!quiet) say((res && res.message) || '등록하지 못했습니다.');
        return false;
      }
      if (!quiet) say(res.dup ? '이미 명부에 있는 아이디입니다.' : '등록했습니다.');
      return !res.dup;
    }).catch(function (e) {
      if (!quiet) say((e && e.message) || '등록하지 못했습니다.');
      return false;
    });
  }

  var addBtn = $('#addBtn');
  if (addBtn) addBtn.addEventListener('click', function () {
    var name = (($('#nmInput') || {}).value || '').trim();
    var id = normId((($('#idInput') || {}).value || ''));
    var memo = (($('#memInput') || {}).value || '').trim();
    if (!name) { say('이름을 적어 주세요.'); return; }
    if (!id) { say('유튜브 아이디를 적어 주세요.'); return; }
    addBtn.disabled = true;
    addOne(name, id, memo).then(function () {
      addBtn.disabled = false;
      $('#nmInput').value = ''; $('#idInput').value = ''; $('#memInput').value = '';
      loadList();
    });
  });

  /* 여러 줄 한꺼번에 — "이름, 아이디" 또는 탭으로 나눈 줄 */
  var bulkBtn = $('#bulkBtn'), bulkInput = $('#bulkInput');
  function countBulk() {
    if (!bulkInput || !$('#bulkCount')) return;
    var n = bulkInput.value.split(/\n/).filter(function (l) { return l.trim(); }).length;
    $('#bulkCount').textContent = n ? n + '줄' : '';
  }
  if (bulkInput) bulkInput.addEventListener('input', countBulk);
  if (bulkBtn) bulkBtn.addEventListener('click', function () {
    var lines = (bulkInput.value || '').split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) { say('등록할 줄이 없습니다.'); return; }
    var items = [];
    for (var i = 0; i < lines.length; i++) {
      var parts = lines[i].split(/[,\t]/).map(function (s) { return s.trim(); });
      var name = parts[0] || '', id = normId(parts[1] || ''), memo = parts[2] || '';
      if (!name || !id) return say('"' + lines[i] + '" 줄에서 이름이나 아이디를 읽지 못했습니다.');
      items.push({ name: name, youtube: id, memo: memo });
    }
    bulkBtn.disabled = true;
    api({ action: 'subAddMany', rows: items }).then(function (res) {
      bulkBtn.disabled = false;
      if (!res || !res.ok) { say((res && res.message) || '등록하지 못했습니다.'); return; }
      say(res.added + '명을 등록했습니다' + (res.dup ? ' · 겹친 ' + res.dup + '명은 건너뛰었습니다' : '') + '.');
      bulkInput.value = ''; countBulk(); loadList();
    }).catch(function (e) {
      bulkBtn.disabled = false;
      say((e && e.message) || '등록하지 못했습니다.');
    });
  });

  function removeOne(id) {
    api({ action: 'subDel', youtube: id }).then(function (res) {
      if (!res || !res.ok) { say((res && res.message) || '지우지 못했습니다.'); return; }
      say('지웠습니다.');
      loadList();
    }).catch(function (e) { say((e && e.message) || '지우지 못했습니다.'); });
  }

  /* ── 처음 ── */
  if (key) openPanel(); else closePanel();
})();
