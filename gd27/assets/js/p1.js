/* 01 참가자 · 현장 자동접수 — 이름 + 휴대폰 번호 두 칸으로 본인 확인 */
(function () {
  'use strict';
  var ev = Store.cur();
  var matched = null;
  var autoTimer = null;

  function $(id) { return document.getElementById(id); }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }

  // 행사 정보 반영
  Array.prototype.forEach.call(document.querySelectorAll('[data-event]'), function (el) { el.textContent = ev.name; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-org]'), function (el) { el.textContent = ev.org || '대한예수교장로회총회'; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-dept]'), function (el) { el.textContent = ev.dept || '교육부'; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-period]'), function (el) { el.textContent = ev.period || ''; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-place]'), function (el) { el.textContent = ev.place || ''; });
  document.title = '현장 자동접수 — ' + ev.name;

  UI.hyphens($('tel'));

  $('tel').addEventListener('input', check);
  $('nm').addEventListener('input', check);

  function reset(hideStatus) {
    clearTimeout(autoTimer);
    matched = null;
    $('match').style.display = 'none';
    if (hideStatus !== false) $('status').style.display = 'none';
    $('nmBox').classList.remove('err');
    $('telBox').classList.remove('err');
    $('nmMark').style.display = 'none';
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

  function markOk(which) {
    $('nmBox').classList.remove('err');
    $('telBox').classList.remove('err');
    $('nmMark').style.display = (which === 'tel' ? 'none' : '');
    $('telMark').style.display = '';
  }

  function check() {
    var name = norm($('nm').value);
    var d = Store.digits($('tel').value);
    var full = d.length >= 10;
    var last4 = d.length >= 4 ? d.slice(-4) : '';
    var wasMatched = !!matched;

    reset(false);

    if (!last4) {
      if (name) {
        $('hint').textContent = '이름이 입력되었습니다. 휴대폰 번호를 마저 입력해 주세요.';
      } else {
        $('hint').textContent = '이름과 휴대폰 번호를 두 칸 모두 입력하면 명단에서 본인을 확인합니다. 두 칸이 모두 맞아야 등록됩니다.';
      }
      return;
    }

    var pool = Store.active(ev);
    var p = null;

    if (name) {
      // 이름 + 번호 두 칸을 함께 대조한다
      var cands = pool.filter(function (x) {
        if (norm(x.name) !== name) return false;
        var xd = Store.digits(x.phone);
        return full ? xd === d : xd.slice(-4) === last4;
      });
      if (cands.length > 1) {
        $('nmBox').classList.add('err');
        show('같은 이름이 명단에 있습니다. 번호를 끝까지 입력해 주세요.', 'warn');
        $('hint').textContent = '이름은 확인되었습니다. 휴대폰 번호 전체를 입력해 주세요.';
        return;
      }
      p = cands[0] || null;
      if (!p) {
        // 어느 칸이 틀렸는지 알려 준다
        var nameHit = pool.filter(function (x) { return norm(x.name) === name; })[0] || null;
        var phoneHit = full ? Store.byPhone(d) : null;
        if (!nameHit && phoneHit) {
          $('nmBox').classList.add('err');
          show('번호는 명단에 있지만 이름이 다릅니다. 이름 표기를 확인해 주세요.', 'warn');
          $('hint').textContent = '이름 칸과 명단의 이름이 다릅니다. 신청할 때 적은 이름 그대로 입력해 주세요.';
        } else if (nameHit && !phoneHit) {
          $('telBox').classList.add('err');
          $('telMark').style.display = '';
          show('이름은 명단에 있습니다. 휴대폰 번호가 다릅니다.', 'warn');
          $('hint').textContent = '번호를 확인해 주세요. 신청할 때 적은 번호와 다릅니다.';
        } else {
          $('nmBox').classList.add('err');
          $('telBox').classList.add('err');
          $('telMark').style.display = '';
          show('명단에서 찾지 못했습니다. 현장 접수 데스크에서 등록해 드립니다.', 'warn');
          $('hint').textContent = '이름과 번호가 명단과 맞지 않습니다. 데스크에서 확인해 드립니다.';
        }
        return;
      }
    } else {
      // 이름 없이 번호만 — 기존 방식도 그대로 쓸 수 있다
      if (full) p = Store.byPhone(d);
      else if (last4.length === 4) {
        var c2 = pool.filter(function (x) { return Store.digits(x.phone).slice(-4) === last4; });
        if (c2.length === 1) p = c2[0];
        else if (c2.length > 1) {
          show('같은 번호 끝자리가 여러 명입니다. 이름과 번호 전체를 입력해 주세요.', 'warn');
          $('hint').textContent = '이름을 함께 입력하면 바로 찾을 수 있습니다.';
          return;
        }
      }
      if (!p) {
        if (full) {
          $('telBox').classList.add('err');
          $('telMark').style.display = '';
          show('명단에서 찾지 못했습니다. 현장 접수 데스크에서 등록해 드립니다.', 'warn');
        }
        return;
      }
      // 번호로 찾았으면 이름 칸을 채워 두 칸 모두 확인된 상태로 만든다
      $('nm').value = p.name;
    }

    matched = p;
    markOk(name ? 'name' : 'tel');
    $('mAv').textContent = p.name.slice(0, 1);
    $('mName').textContent = p.name;
    $('mRole').textContent = p.role || '전도사';
    $('mChurch').textContent = (p.presbytery || '') + ' · ' + (p.church || '');
    $('mReg').textContent = p.regno;
    $('mRoom').textContent = p.room
      ? Store.roomLabel(p.room, ev) + ' · ' + Store.teamName(ev, p.team)
      : Store.teamName(ev, p.team) + ' · 객실은 접수처에서 배정';
    $('match').style.display = '';
    $('hint').textContent = '이름과 휴대폰 번호가 모두 명단과 일치합니다.';

    if (!wasMatched) UI.toast('본인 확인 완료 · ' + p.name, 'ok');

    if (p.attendedAt) {
      $('step2').classList.add('on');
      show('이미 출석 등록했습니다 · ' + UI.fmtTime(p.attendedAt) + ' · ' + p.regno + ' — 등록증 화면으로 이동합니다.', 'ok');
      setGo(true, '등록증 화면 보기');
      $('note').textContent = '중복 등록되지 않습니다. 이 화면을 배부처·객실 데스크에서 보여 주세요.';
      clearTimeout(autoTimer);
      autoTimer = setTimeout(function () { location.href = 'p2.html?id=' + encodeURIComponent(p.regno); }, 2200);
    } else {
      clearTimeout(autoTimer);
      show('명단에서 확인되었습니다. 아래 버튼을 눌러 등록해 주세요.', 'ok');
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
      show('명단에서 찾지 못했습니다. 현장 접수 데스크에서 등록해 드립니다.', 'warn');
    }
  });

  $('go').addEventListener('click', function () {
    if (!matched) return;
    var res = Store.checkIn(matched.id, { source: '참가자 직접' });
    if (!res.ok) { UI.toast('등록에 실패했습니다. 데스크에 알려 주세요.', 'warn'); return; }
    var p = res.p;
    var go = function () { location.href = 'p2.html?id=' + encodeURIComponent(p.regno); };
    if (navigator.onLine === false) {
      // 인터넷이 끊긴 상태에서는 화면을 넘기지 않는다(넘기면 오류 화면). 기록은 기기에 남고 연결되면 자동 전송된다.
      setGo(true, '출석 체크 & 등록하기');
      show('등록되었습니다 · ' + p.regno + '. 연결이 되면 접수 데스크에 자동으로 전달됩니다. 등록번호를 기억해 주세요.', 'ok');
      return;
    }
    // 서버에 기록이 올라간 것을 확인한 뒤 등록증 화면으로 넘어간다(최대 3초 기다림)
    // → 시간이 넘겨도 기록은 기기에 남고, 등록증 화면에서 다시 올린다(연결이 느린 현장 대비)
    setGo(false, '등록 중…');
    if (window.Sync && Sync.settled) Sync.settled(3000).then(go, go); else go();
  });

  // 저장된 명단이 서버에서 갱신되면(다른 기기에서 등록) 다시 대조한다
  document.addEventListener('store:change', function () {
    ev = Store.cur();
    if (!matched && ($('nm').value.trim() || Store.digits($('tel').value).length >= 4)) check();
  });

  $('nm').focus();
})();
