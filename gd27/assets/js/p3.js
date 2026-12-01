/* 03 스태프 · 접수팀 — 출석체크 */
(function () {
  'use strict';
  var ev = Store.cur();
  var filter = 'all';
  var query = '';
  var page = 0;
  var PAGE = 10;
  var selId = null;
  var lastSeen = (Store.data().lastCheckin || {}).at || null;
  var alertTimer = null;

  function $(id) { return document.getElementById(id); }
  function maskPhone(p) {
    var d = Store.digits(p);
    return d.length >= 7 ? d.slice(0, 3) + '-' + d.slice(3, 7) + '-****' : p;
  }

  UI.shell('p3');
  if (!Store.session()) return;

  /* ------------------------------------------------------------ filters */
  function filtered() {
    var list = Store.search(ev, query);
    if (filter === 'in') list = list.filter(function (p) { return !!p.attendedAt; });
    if (filter === 'out') list = list.filter(function (p) { return !p.attendedAt; });
    if (filter === 'noroom') list = list.filter(function (p) { return !p.room; });
    list.sort(function (a, b) {
      var ka = a.touchedAt || a.attendedAt || '';
      var kb = b.touchedAt || b.attendedAt || '';
      if (ka && kb) return ka < kb ? 1 : -1;
      if (ka) return -1;
      if (kb) return 1;
      return a.regno < b.regno ? -1 : 1;
    });
    return list;
  }

  /* ------------------------------------------------------------ render */
  function renderKpis() {
    var c = Store.counts(ev);
    var el = $('kpis');
    el.innerHTML =
      kpi('users', '전체 신청', c.total, '명', 77, 'gray',
        '정원 <b>' + c.capacity + '</b>명 · 잔여 ' + Math.max(0, c.capacity - c.roomed)) +
      kpi('check', '출석 완료', c.attended, '명', c.rate, '', '신청 대비 <b>' + c.rate + '%</b>') +
      kpi('clock', '미출석', c.notAttended, '명', (100 - c.rate), 'gray', '첫 집회 전까지 확인') +
      kpiRoom(c);
    function kpi(icon, label, val, unit, bar, cls, foot) {
      return '<div class="kpi"><p class="k"><svg class="ic"><use href="#i-' + icon + '"/></svg>' + label + '</p>' +
        '<p class="v"><b>' + val + '</b><span>' + unit + '</span></p>' +
        '<div class="bar ' + cls + '"><i style="width:' + Math.min(100, bar) + '%"></i></div>' +
        '<p class="f">' + foot + '</p></div>';
    }
    function kpiRoom(c) {
      var pct = c.total ? Math.round((c.roomed / c.total) * 100) : 0;
      return '<div class="kpi"><p class="k"><svg class="ic"><use href="#i-bed"/></svg>객실 배정</p>' +
        '<p class="v"><b>' + c.roomed + '</b><span>/ ' + c.total + '명</span></p>' +
        '<div class="bar navy"><i style="width:' + pct + '%"></i></div>' +
        '<p class="f">카드키 수령 <b>' + c.keyed + '</b>명 · 미배정 ' + c.unassigned + '</p></div>';
    }
  }

  function renderFilters() {
    var c = Store.counts(ev);
    var map = { all: c.total, in: c.attended, out: c.notAttended, noroom: c.unassigned };
    Array.prototype.forEach.call($('filters').children, function (b) {
      b.classList.toggle('on', b.dataset.f === filter);
      var em = b.querySelector('em');
      if (em) em.textContent = map[b.dataset.f];
    });
    $('unassignedBtn').textContent = '객실 미배정 ' + c.unassigned;
    $('unassignedBtn').style.display = c.unassigned ? '' : 'none';
    $('searchHint').textContent = query ? '검색: ' + query + ' (' + filtered().length + '명)' : '';
  }

  function renderRows() {
    var list = filtered();
    var pages = Math.max(1, Math.ceil(list.length / PAGE));
    if (page >= pages) page = pages - 1;
    var slice = list.slice(page * PAGE, page * PAGE + PAGE);
    var tb = $('rows');
    tb.innerHTML = '';
    if (!slice.length) {
      tb.innerHTML = '<tr><td colspan="8"><div class="empty"><b>해당하는 참가자가 없습니다</b>검색어나 필터를 바꿔 보세요.</div></td></tr>';
    }
    slice.forEach(function (p) {
      var tr = document.createElement('tr');
      if (p.id === selId) tr.className = 'sel';
      var room = p.room ? Store.roomLabel(p.room, ev) : '';
      tr.innerHTML =
        '<td><span class="nm">' + UI.esc(p.name) + '</span><span class="ch">' + UI.esc((p.presbytery || '') + ' · ' + (p.church || '')) + '</span></td>' +
        '<td class="mono">' + UI.esc(maskPhone(p.phone)) + '</td>' +
        '<td class="mono">' + UI.esc(p.regno) + '</td>' +
        '<td>' + UI.esc(Store.teamName(ev, p.team)) + '</td>' +
        '<td>' + (room ? '<span class="tag room">' + UI.esc(room) + '</span>' : '<span class="tag no">미배정</span>') + '</td>' +
        '<td>' + (p.attendedAt ? '<span class="tag ok"><i class="dot"></i>' + UI.fmtTime(p.attendedAt) + ' 출석</span>' : '<span class="tag no">미출석</span>') + '</td>' +
        '<td>' + (p.key && p.key.at ? '<span class="tag key">수령 ' + UI.fmtTime(p.key.at) + '</span>' : '<span class="tag no">' + (p.room ? '미수령' : '—') + '</span>') + '</td>' +
        '<td>' + (p.gifts && Object.keys(p.gifts).length ? '<span class="tag ok">수령 ' + UI.fmtTime(Object.values(p.gifts)[0].at) + '</span>' : '<span class="tag no">미수령</span>') + '</td>';
      tr.addEventListener('click', function () { selId = p.id; renderRows(); renderDetail(); });
      tb.appendChild(tr);
    });

    $('range').textContent = list.length ? (page * PAGE + 1) + '–' + Math.min(list.length, (page + 1) * PAGE) + ' / ' + list.length + '명' : '0명';
    var pag = $('pag');
    if (pages <= 1) { pag.innerHTML = ''; }
    else {
      pag.innerHTML = '<button data-p="prev"' + (page === 0 ? ' disabled' : '') + '>이전</button>' +
        '<span class="info">' + (page + 1) + ' / ' + pages + '</span>' +
        '<button data-p="next"' + (page === pages - 1 ? ' disabled' : '') + '>다음</button>';
      pag.querySelector('[data-p="prev"]').onclick = function () { page--; renderRows(); };
      pag.querySelector('[data-p="next"]').onclick = function () { page++; renderRows(); };
    }
  }

  function renderDetail() {
    var p = selId ? Store.part(selId, ev) : null;
    var el = $('detail');
    if (!p) {
      el.innerHTML = '<div class="empty"><b>참가자를 선택하세요</b>표에서 행을 누르면 객실·카드키를 처리할 수 있습니다.</div>';
      return;
    }
    var r = p.room ? Store.roomById(p.room, ev) : null;
    var roomOpts = '<option value="">미배정</option>';
    Store.rooms(ev).forEach(function (x) {
      var full = x.occupants.length >= x.capacity && x.id !== p.room;
      roomOpts += '<option value="' + x.id + '"' + (x.id === p.room ? ' selected' : '') + (full ? ' disabled' : '') + '>' +
        UI.esc(x.label) + ' · ' + x.occupants.length + '/' + x.capacity + (full ? ' (만실)' : '') + '</option>';
    });
    el.innerHTML =
      '<div class="p-hd"><span class="av">' + UI.esc(p.name.slice(0, 1)) + '</span>' +
      '<div style="flex:1"><b>' + UI.esc(p.name) + '</b>' +
      '<span>' + UI.esc((p.presbytery || '') + ' · ' + (p.church || '') + ' · ' + (p.role || '')) + '</span></div>' +
      '<span class="pill lime">' + p.team + '조</span></div>' +
      '<div class="rows">' +
      '<div class="row"><span class="k">등록번호</span><span class="v mono">' + UI.esc(p.regno) + '</span></div>' +
      '<div class="row"><span class="k">연락처</span><span class="v mono">' + UI.esc(UI.fmtPhone(p.phone)) + '</span></div>' +
      '<div class="row"><span class="k">조</span><span class="v">' + UI.esc(Store.teamName(ev, p.team)) + '<small>' + leaderText(p) + '</small></span></div>' +
      '<div class="row"><span class="k">출석</span><span class="v" style="color:' + (p.attendedAt ? '#3f6b06' : 'var(--ink-3)') + '">' +
      (p.attendedAt ? UI.fmtTime(p.attendedAt) + ' · ' + (p.attendSource || 'QR 스캔') : '미출석') + '</span></div>' +
      '<div class="row"><span class="k">카드키</span><span class="v" style="color:' + (p.key && p.key.at ? '#3f6b06' : 'var(--ink-3)') + '">' +
      (p.key && p.key.at ? UI.fmtTime(p.key.at) + ' 수령' : '미수령') + '</span></div>' +
      '<div class="row"><span class="k">선물</span><span class="v" style="color:' + (p.gifts && Object.keys(p.gifts).length ? '#3f6b06' : 'var(--ink-3)') + '">' +
      (p.gifts && Object.keys(p.gifts).length ? UI.fmtTime(Object.values(p.gifts)[0].at) + ' 수령' + (Store.giftsDone(p, ev) ? '' : ' (일부)') : '미수령') + '</span></div>' +
      '</div>' +
      '<div class="box"><span class="lbl">객실 지정</span>' +
      '<select class="fin" id="roomSel" aria-label="객실 지정">' + roomOpts + '</select>' +
      '<p class="cap">' + (r ? '정원 ' + r.capacity + '명 · 배정 ' + r.occupants.length + '명' + (r.occupants.length >= r.capacity ? ' (만실)' : '') : '아직 배정되지 않았습니다') + '</p></div>' +
      '<button class="bigbtn' + (p.key && p.key.at ? ' done' : '') + '" id="keyBtn" style="width:100%;margin-top:10px">' +
      '<svg class="ic"><use href="#i-key"/></svg>' + (p.key && p.key.at ? '카드키 수령 완료 · ' + UI.fmtTime(p.key.at) : '카드키 수령 체크') + '</button>' +
      '<div class="acts">' +
      '<button class="btn sm" id="roomBtn" style="justify-content:center">객실 변경</button>' +
      '<button class="btn sm" id="cancelBtn" style="justify-content:center">' + (p.attendedAt ? '출석 취소' : '출석 등록') + '</button>' +
      '</div>' +
      '<p class="cap" style="text-align:center">카드키를 건네면 이름과 시각이 자동 기록됩니다.</p>';

    $('roomSel').addEventListener('change', function () {
      var res = Store.setRoom(p.id, this.value);
      if (!res.ok && res.reason === 'full') {
        UI.toast('정원이 찬 객실입니다', 'warn');
        renderDetail();
      } else if (!res.ok && res.reason === 'gender') {
        var back = this.value;
        UI.confirm('성별이 다른 참가자가 있는 객실입니다.<br>그래도 배정하시겠습니까?', { ok: '배정', danger: true }).then(function (ok) {
          if (ok) { Store.setRoom(p.id, back, { force: true }); }
          render();
        });
      } else {
        UI.toast('객실을 변경했습니다', 'ok');
      }
    });

    $('keyBtn').addEventListener('click', function () {
      if (p.key && p.key.at) {
        UI.confirm('카드키 수령 기록을 취소하시겠습니까?', { ok: '기록 취소', danger: true }).then(function (ok) {
          if (ok) { Store.cancelKey(p.id); UI.toast('카드키 수령을 취소했습니다'); }
        });
      } else {
        if (!p.room) { UI.toast('먼저 객실을 지정해 주세요', 'warn'); return; }
        Store.receiveKey(p.id);
        UI.toast(p.name + ' · ' + Store.roomLabel(p.room, ev) + ' · ' + UI.fmtTime(new Date().toISOString()) + ' 카드키 기록', 'ok');
      }
    });

    $('roomBtn').addEventListener('click', function () { openRoomPicker(p); });

    $('cancelBtn').addEventListener('click', function () {
      if (p.attendedAt) {
        UI.confirm('<b>' + UI.esc(p.name) + '</b> 님의 출석을 취소하시겠습니까?<br>취소 기록이 대장에 남습니다.', { ok: '출석 취소', danger: true }).then(function (ok) {
          if (ok) { Store.cancelCheckIn(p.id); UI.toast('출석을 취소했습니다'); }
        });
      } else {
        var res = Store.checkIn(p.id);
        if (res.ok) { UI.toast(p.name + ' 출석 등록', 'ok'); showAlert(Store.data().lastCheckin); }
      }
    });
  }

  function leaderText(p) {
    var t = Store.teams(ev).filter(function (x) { return x.no === p.team; })[0];
    var l = t ? t.members.filter(function (m) { return m.leader; })[0] : null;
    return l ? '조장 ' + UI.esc(l.name) : '';
  }

  function openRoomPicker(p) {
    var list = Store.rooms(ev);
    var body = '<p class="m-p">' + UI.esc(p.name) + ' 님의 객실을 고르세요. 정원이 찬 객실은 선택할 수 없습니다.</p>' +
      '<div class="m-list" id="roomList">';
    list.forEach(function (r) {
      var full = r.occupants.length >= r.capacity && r.id !== p.room;
      body += '<div class="li' + (r.id === p.room ? ' sel' : '') + '"><div><b>' + UI.esc(r.label) + '</b> ' +
        '<span class="sub">' + r.occupants.length + ' / ' + r.capacity + (r.occupants.length ? ' · ' + UI.esc(r.occupants.map(function (o) { return o.name; }).slice(0, 4).join(', ')) : '') + '</span></div>' +
        '<button class="btn sm" data-room="' + r.id + '"' + (full ? ' disabled' : '') + '>' + (r.id === p.room ? '현재' : full ? '만실' : '배정') + '</button></div>';
    });
    body += '</div>';
    var m = UI.modal({ title: '객실 변경 · ' + p.name, body: body, footer: '<button class="btn" data-close>닫기</button>', wide: true });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-room]');
      if (!b) return;
      var res = Store.setRoom(p.id, b.dataset.room);
      if (!res.ok && res.reason === 'gender') {
        UI.confirm('성별이 다른 참가자가 있는 객실입니다. 그래도 배정하시겠습니까?', { ok: '배정', danger: true }).then(function (ok) {
          if (ok) { Store.setRoom(p.id, b.dataset.room, { force: true }); m.close(); }
        });
        return;
      }
      if (res.ok) { UI.toast('객실을 변경했습니다', 'ok'); m.close(); }
      else UI.toast('배정할 수 없습니다', 'warn');
    });
  }

  /* ------------------------------------------------------------ alert band */
  function showAlert(lc) {
    if (!lc) return;
    $('alert').classList.remove('hide');
    $('alertName').textContent = '출석 완료 · ' + lc.name;
    var p = Store.part(lc.pid, ev);
    var meta = p ? [(p.presbytery || '') + ' · ' + (p.church || ''), p.regno, Store.teamName(ev, p.team), p.room ? Store.roomLabel(p.room, ev) + ' 배정' : '객실 미배정'].join(' · ') : lc.regno;
    $('alertMeta').textContent = meta;
    $('alertTime').textContent = lc.at ? lc.at.slice(11, 19) : '';
    clearTimeout(alertTimer);
    alertTimer = setTimeout(function () { $('alert').classList.add('hide'); }, 8000);
  }
  $('alert').addEventListener('click', function () { $('alert').classList.add('hide'); });

  /* ------------------------------------------------------------ manual */
  $('manualBtn').addEventListener('click', function () {
    var body =
      '<div class="fgrid three" style="padding:0">' +
      field('이름', 'mnName', '홍길동', 'text') +
      '<div class="f"><label>직분</label><select class="fin" id="mnRole"><option>전도사</option><option>강도사</option><option>목사</option></select></div>' +
      field('연락처', 'mnPhone', '010-0000-0000', 'tel') +
      '</div>' +
      '<div class="fgrid two" style="padding:12px 0 0">' +
      field('노회', 'mnPres', '서울강동노회', 'text') +
      field('교회', 'mnChurch', '은혜교회', 'text') +
      '</div>' +
      '<div class="fgrid three" style="padding:12px 0 0">' +
      '<div class="f"><label>성별</label><select class="fin" id="mnGender"><option value="">선택 안 함</option><option>남</option><option>여</option></select></div>' +
      field('생년', 'mnBirth', '1990', 'text') +
      '<div class="f"><label>객실</label><select class="fin" id="mnRoom"><option value="">자동 배정</option></select></div>' +
      '</div>' +
      '<div class="statusline" id="mnMsg" style="display:none"></div>' +
      '<p class="m-note">등록과 동시에 출석 처리되고, 조와 객실이 자동 배정됩니다. 등록번호는 신청 순번 다음 번호로 발급됩니다.</p>';

    var m = UI.modal({
      title: '수동 접수 · 현장 신규 참가자', body: body, wide: true,
      footer: '<button class="btn" data-close>취소</button><button class="btn lime2" id="mnSave"><svg class="ic"><use href="#i-check"/></svg>등록하고 출석 처리</button>'
    });
    UI.hyphens(document.getElementById('mnPhone'));
    Store.rooms(ev).forEach(function (r) {
      if (r.occupants.length >= r.capacity) return;
      var o = document.createElement('option');
      o.value = r.id; o.textContent = r.label + ' · ' + r.occupants.length + '/' + r.capacity;
      document.getElementById('mnRoom').appendChild(o);
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    document.getElementById('mnName').focus();

    m.footer.querySelector('#mnSave').onclick = function () {
      var name = document.getElementById('mnName').value.trim();
      var phone = document.getElementById('mnPhone').value.trim();
      var msg = document.getElementById('mnMsg');
      if (!name) { msg.style.display = ''; msg.className = 'statusline'; msg.textContent = '이름을 입력해 주세요.'; return; }
      var res = Store.addParticipant({
        name: name, role: document.getElementById('mnRole').value, phone: phone,
        presbytery: document.getElementById('mnPres').value.trim(),
        church: document.getElementById('mnChurch').value.trim(),
        gender: document.getElementById('mnGender').value,
        birth: document.getElementById('mnBirth').value.trim()
      });
      if (!res.ok) {
        msg.style.display = ''; msg.className = 'statusline';
        msg.textContent = res.reason === 'dupphone' ? '이미 등록된 번호입니다. 명단에서 찾아 출석 처리해 주세요.' : '이름을 확인해 주세요.';
        return;
      }
      var roomId = document.getElementById('mnRoom').value;
      if (roomId) Store.setRoom(res.p.id, roomId);
      var ci = Store.checkIn(res.p.id, { source: '수동 접수' });
      m.close();
      selId = res.p.id;
      filter = 'all'; query = ''; $('q').value = '';
      render();
      showAlert(Store.data().lastCheckin);
      UI.toast(res.p.regno + ' ' + res.p.name + ' 접수 완료' + (ci.room ? ' · ' + ci.room.label : ''), 'ok');
    };
  });

  function field(label, id, ph, type) {
    return '<div class="f"><label for="' + id + '">' + label + '</label>' +
      '<input class="fin" id="' + id + '" placeholder="' + ph + '"' + (type === 'tel' ? ' inputmode="numeric"' : '') + '></div>';
  }

  /* ------------------------------------------------------------ QR scan */
  $('scanBtn').addEventListener('click', function () {
    var body =
      '<div class="scanner" id="scanWrap">' +
      '<video id="scanVideo" muted playsinline></video>' +
      '<div class="s-frame"><i></i><i></i><i></i><i></i></div>' +
      '<div class="s-empty" id="scanEmpty"><div><b>카메라를 준비하고 있습니다</b>권한을 허용하면 참가자 QR을 읽습니다.<br>카메라가 없으면 아래에 등록번호를 입력하세요.</div></div>' +
      '</div>' +
      '<div class="scanhead" style="margin-top:10px"><span class="cam off" id="scanStatus">카메라 연결 중…</span>' +
      '<button class="btn sm" id="scanRetry">다시 연결</button></div>' +
      '<div class="searchbar" style="margin-top:10px"><span class="inp"><input id="scanInput" placeholder="GD27-0142 · 휴대폰 번호 · 이름"></span>' +
      '<button class="btn" id="scanGo">확인</button></div>' +
      '<div class="statusline" id="scanMsg" style="display:none"></div>' +
      '<p class="m-note">QR을 읽으면 바로 그 참가자의 출석을 처리하고 등록 완료 패스를 안내합니다.</p>';
    var m = UI.modal({ title: 'QR 스캔 · 출석 처리', body: body, wide: true, footer: '<button class="btn" data-close>닫기</button>', onClose: function () { if (scanner) scanner.stop(); } });
    m.footer.querySelector('[data-close]').onclick = m.close;

    var scanner = new UI.Scanner({
      video: document.getElementById('scanVideo'),
      status: document.getElementById('scanStatus'),
      onResult: function (text) { handleScan(text, m); },
      onError: function (msg) {
        var st = document.getElementById('scanStatus');
        if (st) { st.textContent = msg + ' — 아래 입력란을 이용하세요'; st.className = 'cam off'; }
        var em = document.getElementById('scanEmpty');
        if (em) em.innerHTML = '<div><b>카메라를 쓸 수 없습니다</b>' + UI.esc(msg) + '<br>아래에 등록번호나 이름을 입력해 주세요.</div>';
      }
    });
    scanner.start();
    document.getElementById('scanRetry').onclick = function () { scanner.stop(); scanner.start(); };
    document.getElementById('scanInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { handleScan(this.value, m); }
    });
    document.getElementById('scanGo').onclick = function () { handleScan(document.getElementById('scanInput').value, m); };

    function handleScan(text, modal) {
      var raw = String(text || '').trim();
      if (!raw) return;
      var key = Store.parseScan(raw);
      var p = Store.part(key, ev);
      if (!p) {
        var d = Store.digits(raw);
        if (d.length >= 4) {
          p = Store.active(ev).filter(function (x) {
            return (d.length >= 10 && Store.digits(x.phone) === d) || (d.length === 4 && Store.digits(x.phone).slice(-4) === d);
          })[0] || null;
        }
      }
      if (!p) {
        var msg = document.getElementById('scanMsg');
        msg.style.display = ''; msg.className = 'statusline';
        msg.innerHTML = '명단에서 찾지 못했습니다: ' + UI.esc(raw);
        return;
      }
      var res = Store.checkIn(p.id, { source: 'QR 스캔' });
      selId = p.id;
      modal.close();
      UI.toast(res.already ? p.name + ' 님은 이미 출석했습니다 (' + UI.fmtTime(p.attendedAt) + ')' : p.name + ' 출석 처리', res.already ? 'warn' : 'ok');
      showAlert(Store.data().lastCheckin);
      render();
    }
  });

  /* ------------------------------------------------------------ events */
  $('q').addEventListener('input', UI.debounce(function () { query = this.value.trim(); page = 0; renderRows(); renderFilters(); }, 150));
  $('filters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]');
    if (!b) return;
    filter = b.dataset.f; page = 0; renderFilters(); renderRows();
  });
  $('unassignedBtn').addEventListener('click', function () {
    filter = 'noroom'; page = 0; renderFilters(); renderRows();
  });

  document.addEventListener('store:change', function () {
    var lc = Store.data().lastCheckin;
    if (lc && lc.at !== lastSeen) { lastSeen = lc.at; showAlert(lc); }
    render();
  });

  function render() {
    ev = Store.cur();
    renderKpis();
    renderFilters();
    renderRows();
    renderDetail();
    var d = new Date();
    $('nowLabel').textContent = UI.pad(d.getHours()) + ':' + UI.pad(d.getMinutes()) + ' 현재';
  }

  render();
  var first = filtered()[0];
  if (first) { selId = first.id; renderDetail(); renderRows(); }
  setInterval(function () {
    var d = new Date();
    $('nowLabel').textContent = UI.pad(d.getHours()) + ':' + UI.pad(d.getMinutes()) + ' 현재';
  }, 30000);
  if (Store.data().lastCheckin && Date.now() - new Date(Store.data().lastCheckin.at).getTime() < 1000 * 60 * 10) {
    showAlert(Store.data().lastCheckin);
  }
})();
