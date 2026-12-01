/* 04 스태프 · 배부(선물) 코너 — QR 확인 · 룸메이트 전원 확인 · 수령 기록 */
(function () {
  'use strict';
  var ev = Store.cur();
  var current = null;
  var scanner = null;
  var resetTimer = null;

  function $(id) { return document.getElementById(id); }

  UI.shell('p4');
  if (!Store.session()) return;

  /* ---------------------------------------------------------- panel */
  function renderPanel() {
    var c = Store.counts(ev);
    var gifts = Store.giftCounts(ev);
    $('giftItemCount').textContent = '전체 ' + gifts.length + '종';
    var rate = c.giftRate;
    $('ringBox').style.background = 'conic-gradient(var(--lime-d) calc(' + rate + '% ), #e8eef8 0)';
    $('ringBox').innerHTML = '<div style="width:80px;height:80px;border-radius:50%;background:#fff;display:grid;place-items:center;text-align:center">' +
      '<div><b style="display:block;font-size:21px;font-weight:900;letter-spacing:-.03em;line-height:1">' + rate + '%</b>' +
      '<span style="font-size:13.5px;color:var(--ink-3);font-weight:700">배부율</span></div></div>';
    $('giftNum').innerHTML = c.gifted + ' <small style="font-size:15px;color:var(--ink-3);font-weight:700">명</small>';
    $('giftSub').textContent = '전체 ' + c.total + '명 중 · 남은 ' + (c.total - c.gifted) + '명';

    var rows = '';
    gifts.forEach(function (g, i) {
      rows += '<div style="display:flex;align-items:center;gap:8px;padding:7px 0;' + (i ? 'border-top:1px solid var(--line-2)' : '') + '">' +
        '<span style="flex:1;font-size:13.5px;font-weight:700;color:var(--ink-2)">' + UI.esc(g.name) + '</span>' +
        '<b style="font-size:13.5px;font-weight:800">' + g.count + ' / ' + (g.qty || c.total) + '</b></div>';
    });
    $('itemRows').innerHTML = rows || '<p class="cap">배부 품목이 없습니다. 행사 관리에서 추가하세요.</p>';

    var done = Store.active(ev).filter(function (p) { return p.gifts && Object.keys(p.gifts).length; }).map(function (p) {
      var first = p.gifts[Object.keys(p.gifts)[0]];
      return { p: p, at: (first && first.at) || '' };
    }).sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 8);
    $('recent').innerHTML = done.length ? done.map(function (r) {
      var p = r.p;
      return '<li><span class="av pale" style="width:30px;height:30px;font-size:13.5px">' + UI.esc(p.name.slice(0, 1)) + '</span>' +
        '<span class="nm">' + UI.esc(p.name) + '<span class="meta">' + UI.esc(Store.teamName(ev, p.team)) +
        (p.room ? ' · ' + UI.esc(Store.roomLabel(p.room, ev)) : '') + '</span></span>' +
        '<span class="tm">' + (r.at || '').slice(11, 16) + '</span></li>';
    }).join('') : '<li><div class="empty" style="padding:20px">아직 배부 기록이 없습니다</div></li>';
  }

  /* ---------------------------------------------------------- result */
  function received(p) { return p.gifts && Object.keys(p.gifts).length > 0; }

  function mateRowHTML(m) {
    var x = m.p;
    var eligible = m.attended && !m.gifted;
    var box = '<input type="checkbox" class="rm-chk" data-pid="' + x.id + '"' +
      (eligible ? ' checked' : ' disabled') + '>';
    var tags = (m.attended ? '<span class="tag ok">등록</span>' : '<span class="tag warn">미등록</span>') +
      (m.gifted ? '<span class="tag ok">선물 완료</span>' : '<span class="tag no">선물 전</span>');
    return '<label class="rm' + (m.me ? ' me' : '') + (m.attended ? '' : ' off') + (m.gifted ? ' got' : '') + '">' +
      box +
      '<span class="nm">' + UI.esc(x.name) + (m.me ? '<em>나</em>' : '') + '</span>' +
      '<span class="mt">' + UI.esc(x.presbytery || '') + '<br>' + UI.esc(UI.fmtPhone(x.phone) || '연락처 없음') + '</span>' +
      '<span class="tags">' + tags + '</span></label>';
  }

  function renderResult(p, opts) {
    opts = opts || {};
    current = p;
    var w = $('resultWrap');
    if (!p) { w.innerHTML = ''; $('dupBand').classList.add('hide'); return; }
    var done = received(p);
    var t = done ? Object.values(p.gifts)[0].at : null;
    var names = (ev.gifts || []).map(function (g) { return g.name; });
    var items = p.gifts ? Object.keys(p.gifts).length : 0;
    var rm = Store.roommatesOf(p.id, ev);
    var mates = rm.list.filter(function (m) { return !m.me; });
    var regMates = mates.filter(function (m) { return m.attended; });
    var offMates = mates.filter(function (m) { return !m.attended; });
    var leftMates = mates.filter(function (m) { return m.attended && !m.gifted; });
    var leftAll = rm.list.filter(function (m) { return (m.attended || m.me) && !m.gifted; }).length;
    var room = rm.room;

    var mateBox = '';
    if (room) {
      mateBox =
        '<div class="rmates">' +
        '<div class="rm-hd"><b>같은 방 룸메이트</b>' +
        '<span>' + UI.esc(room.label) + ' · ' + rm.list.length + '명 · 등록 ' + (rm.list.length - offMates.length) + '명</span></div>' +
        '<div class="rm-list">' + rm.list.map(mateRowHTML).join('') + '</div>' +
        (leftMates.length
          ? '<div class="rm-act"><button class="btn sm" id="selBtn">선택 인원 함께 수령</button>' +
            '<span class="rm-cap">' + (offMates.length ? '미등록 ' + offMates.length + '명은 제외됩니다' : '체크된 룸메이트를 한 번에 처리') + '</span></div>'
          : '<p class="rm-cap" style="padding:2px 0 0">룸메이트 전원이 이미 선물을 받았습니다.</p>') +
        '</div>';
    } else {
      mateBox = '<div class="rmates"><div class="rm-hd"><b>같은 방 룸메이트</b><span>객실 미배정</span></div>' +
        '<p class="rm-cap" style="padding:4px 0 0">접수팀에서 객실을 배정하면 룸메이트가 여기에 표시됩니다.</p></div>';
    }

    var bulkBtn = '';
    if (room && (leftMates.length || offMates.length)) {
      var allBlocked = !regMates.length;
      bulkBtn = '<div class="act bulk"><div class="txt"><b>룸메이트 전원 선물 수령 완료</b>' +
        '<span>' + (offMates.length
          ? '등록완료 룸메이트 ' + regMates.length + '명 처리 · 미등록 ' + offMates.length + '명(' + UI.esc(offMates.map(function (m) { return m.p.name; }).join(', ')) + ') 제외'
          : '같은 방 ' + rm.list.length + '명 전원을 한 번에 처리합니다') + '</span></div>' +
        '<button class="bigbtn bulkbtn" id="allBtn"' + (allBlocked ? ' disabled' : '') + '>' +
        '<svg class="ic"><use href="#i-users"/></svg>' +
        (allBlocked ? '등록완료 룸메이트 없음' : '룸메이트 전원 수령 (' + leftAll + '명)') +
        '</button></div>';
    }

    w.innerHTML =
      '<div class="result' + (done ? ' locked' : '') + '">' +
      '<div class="hd"><span class="av lime">' + UI.esc(p.name.slice(0, 1)) + '</span>' +
      '<div class="nm"><b>' + UI.esc(p.name) + '<em class="role">' + UI.esc(p.role || '전도사') + '</em></b>' +
      '<span>' + UI.esc((p.presbytery || '') + ' · ' + (p.church || '') + ' · ' + p.regno + ' · ' + Store.teamName(ev, p.team)) + '</span></div>' +
      '<span class="pill ' + (done ? 'miss' : 'lime') + '">' + (done ? '수령 완료' : '미수령') + '</span></div>' +
      '<div class="info">' +
      '<div><span class="lbl">배부 품목</span><b>' + (names.length > 1 ? names[0] + ' 외 ' + (names.length - 1) + '종' : (names[0] || '품목 없음')) + '</b></div>' +
      '<div><span class="lbl">구성</span><b>' + names.length + '종 세트</b></div>' +
      '<div><span class="lbl">출석 시각</span><b>' + (p.attendedAt ? UI.fmtTime(p.attendedAt) + ' · 출석' : '미출석') + '</b></div>' +
      '<div><span class="lbl">객실</span><b>' + (room ? UI.esc(room.label) : '미배정') + '</b></div>' +
      '</div>' +
      mateBox +
      '<div class="act"><div class="txt"><b>' + (done ? '본인 배부 완료 · ' + UI.fmtTime(t) : '본인 배부 완료 처리') + '</b>' +
      '<span>' + (done ? '중복 수령은 기본적으로 막힙니다. 필요하면 기록 보기에서 강제 지급하세요.' :
        '이 참가자에게 ' + UI.esc(names.join('·')) + ' 지급 완료로 기록됩니다.') + '</span></div>' +
      '<button class="bigbtn' + (done ? ' done' : '') + '" id="giveBtn"' + (done ? ' disabled' : '') + '>' +
      '<svg class="ic"><use href="#' + (done ? 'i-check' : 'i-gift') + '"/></svg>' + (done ? '수령 완료 ' + UI.fmtTime(t) : '본인 수령 완료') + '</button></div>' +
      bulkBtn +
      '</div>';

    var gb = document.getElementById('giveBtn');
    if (gb && !done) gb.onclick = function () { give(p); };

    var chks = w.querySelectorAll('.rm-chk');
    Array.prototype.forEach.call(chks, function (c) {
      c.addEventListener('change', updateSel);
    });
    var sel = document.getElementById('selBtn');
    if (sel) sel.onclick = function () { giveSelected(p); };
    var all = document.getElementById('allBtn');
    if (all && !all.disabled) all.onclick = function () { giveAll(p); };
    updateSel();

    if (done) {
      showDup(p);
    } else {
      $('dupBand').classList.add('hide');
    }

    function updateSel() {
      var btn = document.getElementById('selBtn');
      if (!btn) return;
      var picked = Array.prototype.filter.call(w.querySelectorAll('.rm-chk'), function (c) { return c.checked && !c.disabled; });
      btn.disabled = !picked.length;
      btn.textContent = picked.length ? '선택 ' + picked.length + '명 함께 수령' : '선택 인원 함께 수령';
    }
  }

  function showDup(p) {
    var band = $('dupBand');
    var t = Object.values(p.gifts)[0];
    band.classList.remove('hide');
    band.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.6 2.8 20h18.4z"/><path d="M12 9.4v4.6M12 17.2v.01"/></svg>' +
      '<div><b>이미 배부받은 참가자입니다</b>' +
      '<span>' + UI.esc(p.name) + ' · ' + p.regno + ' · ' + UI.fmtTime(t.at) + ' 수령 (' + UI.esc(t.by || 'Church') + ')</span>' +
      '<div class="two"><button class="btn sm" id="dupLog">기록 보기</button>' +
      '<button class="btn sm danger" id="forceBtn">강제 지급 (2단계 확인)</button></div></div>';
    document.getElementById('dupLog').onclick = function () { showLog(p); };
    document.getElementById('forceBtn').onclick = function () {
      UI.confirm('<b>' + UI.esc(p.name) + '</b> 님은 이미 배부받았습니다.<br>그래도 강제로 지급 처리하시겠습니까?<br><span style="color:#a32328">강제 지급은 대장에 따로 기록됩니다.</span>',
        { ok: '강제 지급', danger: true, title: '중복 배부 확인' }).then(function (ok) {
          if (!ok) return;
          UI.confirm('마지막 확인입니다. <b>' + UI.esc(p.name) + '</b> 님에게 다시 지급 처리할까요?', { ok: '지급 기록', danger: true, title: '2단계 확인' })
            .then(function (ok2) {
              if (!ok2) return;
              Store.receiveGift(p.id, { force: true });
              UI.toast(p.name + ' 강제 지급 기록', 'warn');
              renderResult(Store.part(p.id, ev));
            });
        });
    };
  }

  function showLog(p) {
    var logs = (ev.logs || []).filter(function (l) {
      if (l.action.indexOf('배부') !== 0) return false;
      return l.pid === p.id || (l.pids && l.pids.indexOf(p.id) >= 0);
    });
    var body = '<div class="m-list">' + (logs.length ? logs.map(function (l) {
      return '<div class="li"><div><b>' + UI.esc(l.action) + (l.to ? ' · ' + UI.esc(l.to) : '') + '</b><div class="sub">' + (l.at || '').replace('T', ' ').slice(0, 16) + ' · ' + UI.esc(l.by || '') + '</div></div></div>';
    }).join('') : '<div class="empty">기록이 없습니다</div>') + '</div>';
    var m = UI.modal({ title: '배부 기록 · ' + p.name, body: body, footer: '<button class="btn" data-close>닫기</button>' });
    m.footer.querySelector('[data-close]').onclick = m.close;
  }

  function give(p) {
    var res = Store.receiveGift(p.id);
    if (!res.ok) {
      if (res.reason === 'duplicate') { UI.toast('이미 배부받은 참가자입니다', 'warn'); renderResult(res.p); }
      return;
    }
    UI.toast(p.name + ' · 수령 완료 ' + UI.fmtTime(res.at), 'ok');
    renderResult(Store.part(p.id, ev));
    clearTimeout(resetTimer);
    resetTimer = setTimeout(waitNext, 2200);
  }

  /* 체크된 룸메이트(본인 포함) 일괄 수령 */
  function giveSelected(p) {
    var box = $('resultWrap');
    var ids = Array.prototype.filter.call(box.querySelectorAll('.rm-chk'), function (c) { return c.checked && !c.disabled; })
      .map(function (c) { return c.dataset.pid; });
    if (!ids.length) { UI.toast('수령 처리할 룸메이트를 체크해 주세요', 'warn'); return; }
    bulk(p, ids, '선택한 룸메이트');
  }

  /* 등록완료 룸메이트 전원(본인 포함) 수령 */
  function giveAll(p) {
    var rm = Store.roommatesOf(p.id, ev);
    var ids = rm.list.filter(function (m) { return m.attended || m.me; })
      .filter(function (m) { return !m.gifted; })
      .map(function (m) { return m.p.id; });
    var off = rm.list.filter(function (m) { return !m.attended; });
    if (!ids.length) { UI.toast('처리할 룸메이트가 없습니다', 'warn'); return; }
    var names = rm.list.filter(function (m) { return ids.indexOf(m.p.id) >= 0; }).map(function (m) { return m.p.name; });
    var msg = '<b>' + UI.esc(rm.room ? rm.room.label : '') + '</b> 룸메이트 <b>' + ids.length + '명</b>에게 선물을 지급 처리합니다.<br>' +
      UI.esc(names.join(', ')) +
      (off.length ? '<br><span style="color:#a15c00">미등록 ' + off.length + '명(' + UI.esc(off.map(function (m) { return m.p.name; }).join(', ')) + ')은 제외됩니다.</span>' : '');
    UI.confirm(msg, { ok: '전원 수령 처리', title: '룸메이트 전원 배부' }).then(function (ok) {
      if (!ok) return;
      bulk(p, ids, '룸메이트 전원', off);
    });
  }

  function bulk(p, ids, label, off) {
    var res = Store.receiveGiftMany(ids, {});
    if (!res.ok) { UI.toast('수령 처리하지 못했습니다. 다시 확인해 주세요.', 'warn'); return; }
    renderResult(Store.part(p.id, ev));
    clearTimeout(resetTimer);
    resetTimer = setTimeout(waitNext, 4000);
    var names = res.done.map(function (x) { return x.name; });
    UI.toast(label + ' ' + res.done.length + '명 수령 완료 · ' + (names.length > 2 ? names[0] + ' 외 ' + (names.length - 1) + '명' : names.join(', ')), 'ok');
    if (off && off.length) UI.toast('미등록 ' + off.length + '명은 선물을 받지 못했습니다', 'warn');
    if (res.skipped.length) {
      var dup = res.skipped.filter(function (s) { return s.reason === 'duplicate'; });
      if (dup.length) UI.toast('이미 받은 ' + dup.length + '명은 그대로 두었습니다', 'warn');
    }
  }

  function waitNext() {
    current = null;
    $('resultWrap').innerHTML = '<div class="empty" style="background:#fff;border:1px solid var(--line-2);border-radius:12px;margin-top:16px"><b>다음 참가자를 기다립니다</b>QR을 스캔하거나 등록번호로 찾아 주세요.</div>';
    $('dupBand').classList.add('hide');
  }

  /* ---------------------------------------------------------- lookup */
  function lookup(text) {
    var raw = String(text || '').trim();
    if (!raw) return null;
    var key = Store.parseScan(raw);
    var p = Store.part(key, ev);
    if (p) return p;
    var d = Store.digits(raw);
    if (d.length >= 4) {
      p = Store.active(ev).filter(function (x) {
        return (d.length >= 10 && Store.digits(x.phone) === d) || (d.length === 4 && Store.digits(x.phone).slice(-4) === d);
      })[0] || null;
      if (p) return p;
    }
    var list = Store.search(ev, raw);
    return list[0] || null;
  }

  function find(raw) {
    var p = lookup(raw);
    if (!p) { UI.toast('명단에서 찾지 못했습니다: ' + raw, 'warn'); return; }
    if (!p.attendedAt) UI.toast(p.name + ' 님은 아직 등록 전입니다. 접수팀에서 확인해 주세요.', 'warn');
    clearTimeout(resetTimer);
    renderResult(p);
  }

  $('findBtn').addEventListener('click', function () { find($('findInput').value); });
  $('findInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') find(this.value); });
  $('q').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { find(this.value); this.value = ''; }
  });

  /* ---------------------------------------------------------- camera */
  function startCam() {
    if (scanner) scanner.stop();
    scanner = new UI.Scanner({
      video: $('cam'),
      status: $('camStatus'),
      onResult: function (text) {
        var p = lookup(text);
        if (p) {
          if (!p.attendedAt) UI.toast(p.name + ' 님은 아직 등록 전입니다', 'warn');
          clearTimeout(resetTimer);
          renderResult(p);
        } else {
          UI.toast('명단에서 찾지 못했습니다: ' + text, 'warn');
        }
      },
      onError: function (msg) {
        $('camStatus').className = 'cam off';
        $('camEmpty').innerHTML = '<div><b>카메라를 쓸 수 없습니다</b>' + UI.esc(msg) + '<br>등록번호를 입력하거나 빠른 테스트 스캔을 눌러 주세요.</div>';
      }
    });
    scanner.start();
  }
  $('camRetry').addEventListener('click', startCam);

  $('testScan').addEventListener('click', function () {
    var pool = Store.active(ev).filter(function (p) { return p.attendedAt && !received(p); });
    if (!pool.length) pool = Store.active(ev);
    var p = pool[Math.floor(Math.random() * pool.length)];
    $('camEmpty').innerHTML = '<div><b>' + UI.esc(p.regno) + ' 스캔됨 (테스트)</b>' + UI.esc(p.name) + ' · ' + UI.esc(Store.teamName(ev, p.team)) + '</div>';
    clearTimeout(resetTimer);
    renderResult(p);
    UI.toast('테스트 스캔: ' + p.name, 'ok');
  });

  /* ---------------------------------------------------------- boot */
  $('resultWrap').innerHTML = '<div class="empty" style="background:#fff;border:1px solid var(--line-2);border-radius:12px;margin-top:16px"><b>스캔 대기 중</b>참가자 QR을 카메라에 비추거나 등록번호를 입력해 주세요.</div>';
  renderPanel();
  startCam();
  setInterval(function () {
    var d = new Date();
    $('nowLabel').textContent = UI.pad(d.getHours()) + ':' + UI.pad(d.getMinutes()) + ' 현재';
  }, 30000);
  var d0 = new Date();
  $('nowLabel').textContent = UI.pad(d0.getHours()) + ':' + UI.pad(d0.getMinutes()) + ' 현재';

  document.addEventListener('store:change', function () {
    ev = Store.cur();
    var keep = current;
    renderPanel();
    if (keep) {
      var p = Store.part(keep.id, ev);
      if (p) renderResult(p, { silent: true });
    }
  });
})();
