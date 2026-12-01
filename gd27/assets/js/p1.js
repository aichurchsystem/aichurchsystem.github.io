/* 01 참가자 · 현장 자동접수 */
(function () {
  'use strict';
  var ev = Store.cur();
  var mode = 'phone';
  var matched = null;
  var autoTimer = null;

  function $(id) { return document.getElementById(id); }

  // 행사 정보 반영
  Array.prototype.forEach.call(document.querySelectorAll('[data-event]'), function (el) { el.textContent = ev.name; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-org]'), function (el) { el.textContent = ev.org || '대한예수교장로회총회'; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-dept]'), function (el) { el.textContent = ev.dept || '교육부'; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-period]'), function (el) { el.textContent = ev.period || ''; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-place]'), function (el) { el.textContent = ev.place || ''; });
  document.title = '현장 자동접수 — ' + ev.name;

  UI.hyphens($('tel'));

  $('seg').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    Array.prototype.forEach.call($('seg').children, function (x) { x.classList.remove('on'); });
    b.classList.add('on');
    mode = b.dataset.mode;
    $('fieldName').style.display = mode === 'name' ? '' : 'none';
    $('telLabel').textContent = mode === 'name' ? '휴대폰 번호 (뒤 4자리도 가능)' : '휴대폰 번호';
    $('telHint').textContent = mode === 'name' ? '이름과 함께 확인합니다' : '숫자만 입력해도 됩니다';
    reset();
    check();
  });

  $('tel').addEventListener('input', check);
  $('nm').addEventListener('input', check);

  function reset() {
    clearTimeout(autoTimer);
    matched = null;
    $('match').style.display = 'none';
    $('status').style.display = 'none';
    $('telBox').classList.remove('err');
    $('telMark').style.display = 'none';
    setGo(false, '출석 체크 & 등록하기');
    $('note').textContent = '등록하면 조 편성과 객실이 배정되어 바로 안내됩니다.';
    $('step2').classList.remove('on');
  }

  function setGo(on, label) {
    var b = $('go');
    b.disabled = !on;
    $('goLabel').textContent = label || '출석 체크 & 등록하기';
  }

  function check() {
    var d = Store.digits($('tel').value);
    if (d.length < 4) { reset(); return; }
    var p = null;
    if (mode === 'name') {
      var n = $('nm').value.trim();
      if (!n) { reset(); return; }
      var cands = Store.active(ev).filter(function (x) {
        return x.name === n && Store.digits(x.phone).slice(-4) === d.slice(-4);
      });
      p = cands[0] || null;
      if (cands.length > 1) show('명단에 같은 이름이 있습니다. 번호 전체를 입력해 주세요.', 'warn');
    } else {
      if (d.length >= 10) p = Store.byPhone(d);
      else if (d.length === 4) {
        var c2 = Store.active(ev).filter(function (x) { return Store.digits(x.phone).slice(-4) === d; });
        if (c2.length === 1) p = c2[0];
      }
    }

    if (!p) {
      reset();
      if (d.length >= 10 || (mode === 'name' && $('nm').value.trim() && d.length >= 4)) {
        $('telBox').classList.add('err');
        $('telMark').style.display = '';
        show('명단에서 찾지 못했습니다. 현장 접수 데스크에서 등록해 드립니다.', 'warn');
      }
      return;
    }
    matched = p;
    $('telBox').classList.remove('err');
    $('telMark').style.display = '';
    $('mAv').textContent = p.name.slice(0, 1);
    $('mName').textContent = p.name;
    $('mRole').textContent = p.role || '전도사';
    $('mChurch').textContent = (p.presbytery || '') + ' · ' + (p.church || '');
    $('mReg').textContent = p.regno;
    $('match').style.display = '';

    if (p.attendedAt) {
      $('step2').classList.add('on');
      show('이미 출석했습니다 · ' + UI.fmtTime(p.attendedAt) + ' · ' + p.regno + ' — 등록 완료 화면으로 이동합니다.', 'ok');
      setGo(true, '등록 완료 화면 보기');
      $('note').textContent = '중복 출석되지 않습니다. 이 화면을 배부처·객실 데스크에서 보여 주세요.';
      clearTimeout(autoTimer);
      autoTimer = setTimeout(function () { location.href = 'p2.html?id=' + encodeURIComponent(p.regno); }, 2200);
    } else {
      clearTimeout(autoTimer);
      show('명단에서 확인되었습니다. 아래 버튼을 눌러 출석을 등록해 주세요.', 'ok');
      setGo(true, '출석 체크 & 등록하기');
      $('note').textContent = '등록하면 조 편성과 객실이 배정되어 바로 안내됩니다.';
    }
  }

  function show(msg, kind) {
    var s = $('status');
    s.style.display = '';
    s.className = 'statusline ' + (kind === 'ok' ? 'ok' : '');
    s.innerHTML = (kind === 'ok'
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 3.6 2.8 20h18.4z"/><path d="M12 9.4v4.6M12 17.2v.01"/></svg>') +
      '<span>' + UI.esc(msg) + '</span>';
  }

  // 명단에 없을 때 안내
  $('tel').addEventListener('blur', function () {
    var d = Store.digits($('tel').value);
    if (d.length >= 10 && !matched) {
      $('telBox').classList.add('err');
      $('telMark').style.display = '';
      $('status').style.display = '';
      $('status').className = 'statusline';
      $('status').innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 3.6 2.8 20h18.4z"/><path d="M12 9.4v4.6M12 17.2v.01"/></svg>' +
        '<span>명단에서 찾지 못했습니다. 현장 접수 데스크에서 등록해 드립니다.</span>';
    }
  });

  $('go').addEventListener('click', function () {
    if (!matched) return;
    var res = Store.checkIn(matched.id, { source: '참가자 직접' });
    if (!res.ok) { UI.toast('출석 등록에 실패했습니다. 데스크에 알려 주세요.', 'warn'); return; }
    var p = res.p;
    var go = function () { location.href = 'p2.html?id=' + encodeURIComponent(p.regno); };
    if (navigator.onLine === false) {
      // 인터넷이 끊긴 상태에서는 화면을 넘기지 않는다(넘기면 오류 화면). 기록은 기기에 남고 연결되면 자동 전송된다.
      setGo(true, '출석 체크 & 등록하기');
      show('등록되었습니다 · ' + p.regno + '. 연결이 되면 접수 데스크에 자동으로 전달됩니다. 등록번호를 기억해 주세요.', 'ok');
      return;
    }
    // 서버에 기록이 올라간 것을 확인한 뒤 패스 화면으로 넘어간다(최대 2초 기다림)
    setGo(false, '등록 중…');
    if (window.Sync && Sync.settled) Sync.settled(2000).then(go, go); else go();
  });
})();
