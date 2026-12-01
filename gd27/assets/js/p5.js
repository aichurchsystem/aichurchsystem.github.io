/* 05 스태프 · 객실 카드키 */
(function () {
  'use strict';
  var ev = Store.cur();
  var filter = 'all';
  var query = '';
  var rpage = 0;
  var RPAGE = window.innerWidth < 720 ? 6 : 12;

  function $(id) { return document.getElementById(id); }

  UI.shell('p5');
  if (!Store.session()) return;

  function keyed() {
    return Store.active(ev).filter(function (p) { return p.key && p.key.at; });
  }

  function renderStats() {
    var c = Store.counts(ev);
    var recent = keyed().sort(function (a, b) { return a.key.at < b.key.at ? 1 : -1; })[0];
    $('stats').innerHTML =
      stat('bed', '객실', c.rooms, '실 · ' + (Store.rooms(ev)[0] ? Store.rooms(ev)[0].capacity : 4) + '인 1실',
        (ev.floors || []).map(function (f) { return f.name.replace('파로스 ', '') + ' ' + (f.to - f.from + 1); }).join(' · ')) +
      stat('users', '배정 완료', c.roomed, '명', '미배정 <b>' + c.unassigned + '</b>명 · 정원 ' + c.capacity + '석') +
      stat('key', '카드키 수령', c.keyed, '명', '미수령 <b>' + Math.max(0, c.roomed - c.keyed) + '</b>명 · ' + c.roomsNoKey + '실') +
      stat('clock', '최근 수령', recent ? UI.fmtTime(recent.key.at) : '—', recent ? recent.name : '',
        recent ? Store.roomLabel(recent.room, ev) + ' · ' + (recent.key.by || '') : '기록 없음');

    function stat(icon, label, val, unit, foot) {
      return '<div class="stat"><p class="k"><svg class="ic"><use href="#i-' + icon + '"/></svg>' + label + '</p>' +
        '<p class="v"><b>' + val + '</b><span>' + unit + '</span></p><p class="f">' + foot + '</p></div>';
    }
  }

  function renderFilters() {
    var c = Store.counts(ev);
    var floors = Store.rooms(ev);
    var map = {
      all: c.rooms + '실',
      nokey: c.roomsNoKey + '실',
      short: c.roomsShort + '실',
      floor0: floors.filter(function (r) { return r.id.indexOf('f8') === 0 || r.floorId === (ev.floors[0] && ev.floors[0].id); }).length,
      floor1: floors.filter(function (r) { return r.floorId === (ev.floors[1] && ev.floors[1].id); }).length
    };
    Array.prototype.forEach.call($('filters').children, function (b) {
      b.classList.toggle('on', b.dataset.f === filter);
      var em = b.querySelector('em');
      if (em) em.textContent = map[b.dataset.f];
    });
    if ($('filters').children[3] && ev.floors[0]) {
      $('filters').children[3].innerHTML = '8층 <em>' + map.floor0 + '</em>';
      $('filters').children[4].innerHTML = '9층 <em>' + map.floor1 + '</em>';
    }
  }

  function visibleRooms() {
    var list = Store.rooms(ev);
    var q = query.toLowerCase();
    var dq = Store.digits(query);
    list = list.filter(function (r) {
      if (filter === 'nokey') return r.occupants.length && r.keyCount < r.occupants.length;
      if (filter === 'short') return r.occupants.length && r.occupants.length < r.capacity;
      if (filter === 'floor0') return ev.floors[0] && r.floorId === ev.floors[0].id;
      if (filter === 'floor1') return ev.floors[1] && r.floorId === ev.floors[1].id;
      return true;
    });
    if (q) {
      list = list.filter(function (r) {
        return String(r.number).indexOf(q) >= 0 || r.label.toLowerCase().indexOf(q) >= 0 ||
          r.occupants.some(function (p) { return p.name.toLowerCase().indexOf(q) >= 0 || (dq && Store.digits(p.phone).slice(-4) === dq); });
      });
    }
    return list;
  }

  function renderRooms() {
    var all = visibleRooms();
    var c = Store.counts(ev);
    var full = Store.rooms(ev).filter(function (r) { return r.occupants.length && r.keyCount >= r.occupants.length; }).length;
    $('roomMeta').textContent = '카드키 완료 ' + full + '실 · ' + c.roomsUsed + '실 사용 · ' + all.length + '실';
    var pages = Math.max(1, Math.ceil(all.length / RPAGE));
    if (rpage >= pages) rpage = pages - 1;
    var list = all.slice(rpage * RPAGE, rpage * RPAGE + RPAGE);
    var el = $('rooms');
    var pag = $('pag');
    pag.innerHTML = pages > 1
      ? '<button data-p="prev"' + (rpage === 0 ? ' disabled' : '') + '>이전</button><span class="info">' + (rpage + 1) + ' / ' + pages + '</span><button data-p="next"' + (rpage === pages - 1 ? ' disabled' : '') + '>다음</button>'
      : '';
    if (pages > 1) {
      pag.querySelector('[data-p="prev"]').onclick = function () { rpage--; renderRooms(); };
      pag.querySelector('[data-p="next"]').onclick = function () { rpage++; renderRooms(); };
    }

    if (!list.length) {
      el.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>조건에 맞는 객실이 없습니다</b>필터나 검색어를 바꿔 보세요.</div>';
    } else {
      el.innerHTML = list.map(function (r) {
        var full = r.occupants.length >= r.capacity;
        var part = r.occupants.length > 0 && !full;
        var cls = r.occupants.length === 0 ? 'unassigned' : full ? 'full' : 'part';
        var occ = r.occupants.length ? r.occupants.map(function (p) {
          var got = p.key && p.key.at;
          var gift = p.gifts && Object.keys(p.gifts).length;
          return '<span data-pid="' + p.id + '" class="' + (got ? 'got' : '') + (gift ? ' gift-ok' : '') + '" title="' +
            (got ? UI.fmtTime(p.key.at) + ' 카드키 수령' : '눌러서 카드키 수령 기록') + ' · ' +
            (gift ? UI.fmtTime(Object.values(p.gifts)[0].at) + ' 선물 수령' : '선물 미수령') + '">' + UI.esc(p.name) + '</span>';
        }).join('') : '<span class="empty" style="background:none;padding:0">배정 없음</span>';
        var first = r.occupants.filter(function (p) { return p.key && p.key.at; })
          .sort(function (a, b) { return a.key.at < b.key.at ? 1 : -1; })[0];
        var keyline = r.keyCount
          ? '<div class="keyline"><svg class="ic"><use href="#i-key"/></svg>카드키 ' + r.keyCount + '/' + r.occupants.length + ' · ' + UI.esc(first.name) +
            '<span class="t">' + UI.fmtTime(first.key.at) + '</span></div>'
          : '<div class="keyline none"><svg class="ic"><use href="#i-key"/></svg>' + (r.occupants.length ? '카드키 미수령' : '배정 후 수령') + '</div>';
        var btn = r.occupants.length && r.keyCount < r.occupants.length && filter !== 'short'
          ? '<button class="keybtn" data-room="' + r.id + '">' + (r.keyCount ? '남은 카드키 수령 체크' : '카드키 수령 체크') + '</button>'
          : (r.occupants.length ? '' : '<button class="keybtn ghost" data-pick="' + r.id + '">이 객실에 배정</button>');
        return '<div class="room ' + cls + '">' +
          '<div class="r-hd"><b>' + UI.esc(r.label) + '</b><span class="cap">' + r.occupants.length + ' / ' + r.capacity + '</span></div>' +
          '<div class="r-b"><div class="occ">' + occ + '</div>' + keyline + btn + '</div></div>';
      }).join('');
    }

    // 미배정 카드
    var un = Store.active(ev).filter(function (p) { return !p.room; });
    if (un.length && filter === 'all' && !query && rpage === Math.max(1, Math.ceil(all.length / RPAGE)) - 1) {
      el.insertAdjacentHTML('beforeend',
        '<div class="room" style="border-style:dashed;background:#f7faf0">' +
        '<div class="r-hd" style="background:#eef7dd;border-bottom-color:#dff0c4"><b>미배정 ' + un.length + '명</b><span class="cap">자동 배정</span></div>' +
        '<div class="r-b" style="justify-content:center">' +
        '<p style="font-size:13.5px;color:var(--ink-2);font-weight:600;line-height:1.45">같은 조끼리 묶어 남은 자리에 배정합니다.</p>' +
        '<button class="keybtn" id="autoInCard" style="background:var(--lime);color:var(--navy-950);margin-top:10px"><svg class="ic"><use href="#i-bed"/></svg>객실 자동 배정</button>' +
        '</div></div>');
      var b = document.getElementById('autoInCard');
      if (b) b.onclick = autoAssign;
    }

    el.onclick = function (e) {
      var chip = e.target.closest('[data-pid]');
      if (chip) { toggleKey(chip.dataset.pid); return; }
      var rb = e.target.closest('[data-room]');
      if (rb) { openRoomKey(rb.dataset.room); return; }
      var pk = e.target.closest('[data-pick]');
      if (pk) { openPick(pk.dataset.pick); }
    };
  }

  function toggleKey(pid) {
    var p = Store.part(pid, ev);
    if (!p) return;
    if (p.key && p.key.at) {
      UI.confirm('<b>' + UI.esc(p.name) + '</b> 님의 카드키 수령 기록(' + UI.fmtTime(p.key.at) + ')을 취소하시겠습니까?', { ok: '기록 취소', danger: true }).then(function (ok) {
        if (ok) { Store.cancelKey(p.id); UI.toast('카드키 기록을 취소했습니다'); }
      });
    } else {
      Store.receiveKey(p.id);
      UI.toast(p.name + ' · ' + Store.roomLabel(p.room, ev) + ' 카드키 수령 기록', 'ok');
    }
  }

  function openRoomKey(roomId) {
    var r = Store.roomById(roomId, ev);
    if (!r) return;
    var body = '<p class="m-p"><b>' + UI.esc(r.label) + '</b> · ' + r.occupants.length + ' / ' + r.capacity + '명<br>카드키를 건넨 참가자를 눌러 주세요. 이름과 시각이 기록됩니다.</p>' +
      '<div class="m-list">' + r.occupants.map(function (p) {
        var got = p.key && p.key.at;
        return '<div class="li' + (got ? ' sel' : '') + '"><div><b>' + UI.esc(p.name) + '</b>' +
          '<div class="sub">' + Store.teamName(ev, p.team) + (got ? ' · ' + UI.fmtTime(p.key.at) + ' 카드키' : ' · 카드키 미수령') +
          (p.gifts && Object.keys(p.gifts).length ? ' · 선물 수령' : ' · 선물 미수령') + '</div></div>' +
          '<button class="btn sm" data-k="' + p.id + '">' + (got ? '취소' : '수령 기록') + '</button></div>';
      }).join('') + '</div>';
    var m = UI.modal({
      title: '카드키 수령 · ' + r.label, body: body, wide: true,
      footer: '<button class="btn" data-close>닫기</button><button class="btn lime2" id="allKey"><svg class="ic"><use href="#i-check"/></svg>전원 수령 처리</button>'
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.footer.querySelector('#allKey').onclick = function () {
      var n = 0;
      r.occupants.forEach(function (p) { if (!(p.key && p.key.at)) { Store.receiveKey(p.id); n++; } });
      m.close();
      if (n) UI.toast(r.label + ' 카드키 ' + n + '명 수령 처리', 'ok');
    };
    m.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]');
      if (!b) return;
      toggleKey(b.dataset.k);
      m.close();
      setTimeout(function () { if (Store.roomById(roomId, ev)) openRoomKey(roomId); }, 120);
    });
  }

  function openPick(roomId) {
    var r = Store.roomById(roomId, ev);
    var free = Store.active(ev).filter(function (p) { return !p.room; });
    var body = '<p class="m-p"><b>' + UI.esc(r.label) + '</b>에 배정할 참가자를 고르세요. (빈자리 ' + (r.capacity - r.occupants.length) + ')</p>' +
      '<div class="m-list">' + (free.length ? free.map(function (p) {
        return '<div class="li"><div><b>' + UI.esc(p.name) + '</b><div class="sub">' + UI.esc(Store.teamName(ev, p.team) + ' · ' + p.regno) + '</div></div>' +
          '<button class="btn sm" data-p="' + p.id + '">배정</button></div>';
      }).join('') : '<div class="empty">미배정 참가자가 없습니다</div>') + '</div>';
    var m = UI.modal({ title: '객실 배정', body: body, wide: true, footer: '<button class="btn" data-close>닫기</button>' });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-p]');
      if (!b) return;
      var res = Store.setRoom(b.dataset.p, roomId);
      if (res.ok) { UI.toast('객실을 배정했습니다', 'ok'); m.close(); }
      else UI.toast(res.reason === 'full' ? '정원이 찼습니다' : '배정할 수 없습니다', 'warn');
    });
  }

  function autoAssign() {
    var n = Store.active(ev).filter(function (p) { return !p.room; }).length;
    if (!n) { UI.toast('미배정 참가자가 없습니다', 'ok'); return; }
    UI.confirm('미배정 <b>' + n + '명</b>을 같은 조끼리 남은 자리에 자동 배정합니다.<br>진행할까요?', { ok: '자동 배정' }).then(function (ok) {
      if (!ok) return;
      var done = Store.autoAssignRooms();
      UI.toast(done + '명 객실 자동 배정 완료', 'ok');
    });
  }

  function renderLedger() {
    var rows = keyed().sort(function (a, b) { return a.key.at < b.key.at ? 1 : -1; }).slice(0, 10);
    $('ledger').innerHTML = rows.length ? rows.map(function (p) {
      return '<tr><td><b>' + UI.esc(p.name) + '</b></td><td>' + UI.esc(Store.roomLabel(p.room, ev) || '—') + '</td><td class="t">' + UI.fmtTime(p.key.at) + '</td></tr>';
    }).join('') : '<tr><td colspan="3"><div class="empty" style="padding:22px">기록이 없습니다</div></td></tr>';
    var c = Store.counts(ev);
    var miss = Math.max(0, c.roomed - c.keyed);
    $('warnText').textContent = '카드키 미수령 ' + miss + '명';
    $('warnBox').style.display = miss ? '' : 'none';
    $('noKeyBtn').style.display = miss ? '' : 'none';
  }

  function renderAll() {
    ev = Store.cur();
    renderStats();
    renderFilters();
    renderRooms();
    renderLedger();
  }

  $('filters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]');
    if (!b) return;
    filter = filter === b.dataset.f && b.dataset.f !== 'all' ? 'all' : b.dataset.f;
    renderFilters(); renderRooms();
  });
  $('shortBtn').addEventListener('click', function () { filter = 'short'; renderFilters(); renderRooms(); });
  $('autoBtn').addEventListener('click', autoAssign);
  $('noKeyBtn').addEventListener('click', function () { filter = 'nokey'; renderFilters(); renderRooms(); });
  $('q').addEventListener('input', UI.debounce(function () { query = this.value.trim(); renderRooms(); }, 150));

  $('ledgerBtn').addEventListener('click', function () {
    var rows = keyed().sort(function (a, b) { return a.key.at < b.key.at ? 1 : -1; });
    var body = '<table class="mini"><thead><tr><th>이름</th><th>객실</th><th>시각</th><th>담당</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (p) {
        return '<tr><td><b>' + UI.esc(p.name) + '</b></td><td>' + UI.esc(Store.roomLabel(p.room, ev) || '—') + '</td><td class="t">' + UI.fmtTime(p.key.at) + '</td><td class="t">' + UI.esc(p.key.by || '') + '</td></tr>';
      }).join('') : '<tr><td colspan="4"><div class="empty">기록이 없습니다</div></td></tr>') +
      '</tbody></table>';
    var m = UI.modal({ title: '카드키 수령 대장 · ' + rows.length + '명', body: body, wide: true, footer: '<button class="btn" data-close>닫기</button>' });
    m.footer.querySelector('[data-close]').onclick = m.close;
  });

  document.addEventListener('store:change', renderAll);
  renderAll();
  var d = new Date();
  $('nowLabel').textContent = UI.pad(d.getHours()) + ':' + UI.pad(d.getMinutes()) + ' 현재';
  setInterval(function () {
    var x = new Date();
    $('nowLabel').textContent = UI.pad(x.getHours()) + ':' + UI.pad(x.getMinutes()) + ' 현재';
  }, 30000);
})();
