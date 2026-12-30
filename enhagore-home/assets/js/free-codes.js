/* 목회도구 스토어 — 관리자: 무료 나눔 코드 (2026-12-14)
   ────────────────────────────────────────────────────────────────
   · 발급·목록·사용취소는 모두 Apps Script 웹앱이 판정합니다. 화면에는 코드가 담기지 않습니다.
   · 관리자 비밀번호(마스터키)와 서버 키(32자리)는 미자립 할인 코드 화면과 같은 자리에
     이 기기(localStorage)에만 남깁니다 — 한 번 넣으면 두 화면이 함께 씁니다.
   · 신청 정보(목사 이름·교단·교회 주소·전화번호)는 목록에서 보고 CSV로 내려받습니다.
   ──────────────────────────────────────────────────────────────── */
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
  function whenText(v) {
    var s = String(v || '');
    if (!s) return '';
    var m = s.match(/(\d{4})[-.]\s*(\d{1,2})[-.]\s*(\d{1,2})[ T](\d{1,2}):(\d{2})/);
    if (m) return ('0' + m[2]).slice(-2) + '.' + ('0' + m[3]).slice(-2) + ' ' + ('0' + m[4]).slice(-2) + ':' + m[5];
    var d = new Date(s);
    if (!isNaN(d.getTime())) {
      var p = function (n) { return ('0' + n).slice(-2); };
      return p(d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }
    return s.slice(5, 16);
  }
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }

  var endpoint = (window.MJ_STORE && window.MJ_STORE.verifyEndpoint) || read(API_STORE) || '';
  var key = (window.MJAdmin ? window.MJAdmin.key() : '') || read(KEY_STORE) || '';
  var CODES = [];
  var JUST_ISSUED = [];
  var ISSUED_TITLE = '';
  var state = { q: '', st: 'all' };

  /* ── 모바일 메뉴 ── */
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
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 2800);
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
      if (errBox) { errBox.textContent = msg; errBox.classList.add('is-on'); }
      if (focus) focus.focus();
    }
    if (!pw) { fail('비밀번호를 넣어 주세요.', input); return; }

    var ep = endpoint;
    if (!ep) {
      var apiInput = $('#apiInput');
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
    api({ action: 'freeList' }).then(function (res) {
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
        var c = $('#iCount');
        if (c) c.focus();
      }
    }).catch(function (err) {
      if (err && err.code === 'auth') { openGate(true); return; }
      openGate(false);
      setSync(false, '연결하지 못했습니다');
    });
  }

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
      return (c.code + ' ' + (c.pastor || '') + ' ' + (c.denomination || '') + ' ' + (c.address || '') + ' ' + (c.phone || '') + ' ' + (c.title || ''))
        .toLowerCase().indexOf(state.q) > -1;
    });

    var empty = $('#emptyBox');
    if (empty) empty.classList.toggle('is-on', total === 0);
    var wrap = document.querySelector('.ct-wrap');
    if (wrap) wrap.hidden = total === 0;

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="none" style="padding:26px 16px;text-align:center">조건에 맞는 코드가 없습니다.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (c) {
      var badge = c.used
        ? '<span class="st st--done">사용</span>' + (c.at ? '<span class="when-mini">' + esc(whenText(c.at)) + '</span>' : '')
        : '<span class="st st--wait">미사용</span>';
      var who = c.used && (c.pastor || c.denomination)
        ? '<b>' + esc(c.pastor || '—') + '</b>' + (c.denomination ? '<span>' + esc(c.denomination) + '</span>' : '')
        : '<span class="none">—</span>';
      return '<tr>' +
        '<td class="code-cell" data-l="코드">' + esc(c.code) + '</td>' +
        '<td class="ch" data-l="받은 분">' + who + '</td>' +
        '<td class="addr" data-l="교회 주소">' + (c.address ? esc(c.address) : '<span class="none">—</span>') + '</td>' +
        '<td class="tel" data-l="전화번호">' + (c.phone ? esc(c.phone) : '<span class="none">—</span>') + '</td>' +
        '<td class="pr" data-l="자료">' + esc(c.title || '—') + '</td>' +
        '<td class="st-cell" data-l="사용">' + badge + '</td>' +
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

  var rows = $('#rows');
  if (rows) rows.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-cancel]');
    if (!btn) return;
    var code = btn.getAttribute('data-cancel');
    if (!confirm(code + ' 코드를 미사용으로 되돌릴까요?\n되돌리면 그 코드로 다시 받을 수 있습니다.')) return;
    btn.disabled = true;
    btn.textContent = '취소 중…';
    api({ action: 'freeCancel', code: code }).then(function (res) {
      if (res && res.ok) {
        say('코드를 미사용으로 되돌렸습니다');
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
  function showIssued(res) {
    JUST_ISSUED = (res.codes || []).slice();
    var box = $('#issued');
    var lead = $('#issuedLead');
    var codesBox = $('#issuedCodes');
    ISSUED_TITLE = res.title || '';
    if (lead) {
      lead.innerHTML = '<b>' + esc(res.title || '') + '</b> 코드 ' + JUST_ISSUED.length + '개를 만들었습니다. 한 사람에 하나씩, <b>코드를 누르면</b> 보낼 안내 문구까지 복사됩니다.';
    }
    if (codesBox) {
      codesBox.innerHTML = JUST_ISSUED.map(function (c) {
        return '<button type="button" class="code-chip" data-code="' + esc(c.code) + '">' + esc(c.code) + '</button>';
      }).join('');
    }
    if (box) {
      box.classList.add('is-on');
      box.scrollIntoView({ block: 'nearest' });
    }
  }

  function failIssue(msg) {
    var e = $('#issErr');
    if (e) { e.textContent = msg; e.classList.add('is-on'); }
  }

  var form = $('#issueForm');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var errBox = $('#issErr');
    if (errBox) errBox.classList.remove('is-on');

    var material = $('#iMaterial') ? $('#iMaterial').value : '';
    var count = Number(($('#iCount') || {}).value) || 0;
    if (count < 1 || count > 50) {
      failIssue('개수를 1~50 사이로 넣어 주세요.');
      if ($('#iCount')) $('#iCount').focus();
      return;
    }

    var btn = $('#issueBtn');
    if (btn) { btn.disabled = true; btn.textContent = '발급 중…'; }
    api({ action: 'freeIssue', material: material, count: count }).then(function (res) {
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

  /* ── 코드 칩을 누르면 그 코드로 보낼 안내 문구까지 복사 ── */
  function guideText(code) {
    return '목사님, 무료 나눔 코드입니다: ' + code + (ISSUED_TITLE ? ' (' + ISSUED_TITLE + ')' : '') + '\n' +
      '① 스토어 무료 나눔 맨 아래 칸에 이 코드를 넣습니다.\n' +
      '② 목사 이름·교단·교회 주소·전화번호를 적습니다.\n' +
      '③ 「AI 목회 도구」 유튜브 구독·좋아요를 누른 뒤 자료를 엽니다.\n' +
      '코드는 한 번만 쓸 수 있고, 받은 날 하루 안에 쓰셔야 합니다.';
  }

  /* ── 복사·내려받기 ── */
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

  var copyAll = $('#copyAll');
  if (copyAll) copyAll.addEventListener('click', function () {
    if (!JUST_ISSUED.length) return;
    copyText(JUST_ISSUED.map(function (c) { return c.code; }).join('\n'), function () {
      say('코드 ' + JUST_ISSUED.length + '개를 복사했습니다');
      copyAll.textContent = '복사했습니다';
      setTimeout(function () { copyAll.textContent = '목록 복사'; }, 2200);
    });
  });

  /* CSV — 엑셀에서 바로 열리게 BOM 을 붙입니다 */
  function csvOf(list) {
    var head = ['번호', '코드', '사용여부', '신청시각', '목사 이름', '교단', '교회 주소', '전화번호', '자료명', '발급일', '메모'];
    function cell(v) {
      var s = String(v == null ? '' : v);
      if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
      return s;
    }
    var lines = [head.join(',')];
    list.forEach(function (c, i) {
      lines.push([i + 1, c.code, c.used ? '사용' : '미사용', c.at || '', c.pastor || '', c.denomination || '',
        c.address || '', c.phone || '', c.title || '', c.issued ? dateText(c.issued) : '', c.memo || ''].map(cell).join(','));
    });
    return '\ufeff' + lines.join('\r\n');
  }

  function download(name, text) {
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function stamp() {
    var d = new Date(), p = function (n) { return ('0' + n).slice(-2); };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }

  var csvNew = $('#csvNew');
  if (csvNew) csvNew.addEventListener('click', function () {
    if (!JUST_ISSUED.length) return;
    var lines = ['번호,코드,자료,발급일'];
    JUST_ISSUED.forEach(function (c, i) {
      lines.push([i + 1, c.code, c.title || '', '2026-12-14'].join(','));
    });
    download('무료나눔-코드-' + JUST_ISSUED.length + '개-' + stamp() + '.csv', '\ufeff' + lines.join('\r\n'));
    say('CSV 파일을 내려받았습니다');
  });

  var csvAll = $('#csvAll');
  if (csvAll) csvAll.addEventListener('click', function () {
    if (!CODES.length) return;
    download('무료나눔-신청-전체-' + stamp() + '.csv', csvOf(CODES));
    say('신청 목록 CSV를 내려받았습니다');
  });

  /* ── 시작 ── */
  if (key) loadList(true);
  else openGate(false);
})();
