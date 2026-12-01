/* 02 참가자 · 등록증 — 등록완료 · 방 호수 · 룸메이트 · 선물 교환권 QR */
(function () {
  'use strict';
  var ev = Store.cur();
  var q = new URLSearchParams(location.search);
  var p = null;
  var qrCached = null;
  var qrKey = '';

  Array.prototype.forEach.call(document.querySelectorAll('[data-org]'), function (el) { el.textContent = ev.org || '대한예수교장로회총회'; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-dept]'), function (el) { el.textContent = ev.dept || '교육부'; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-event]'), function (el) { el.textContent = ev.name; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-place]'), function (el) { el.textContent = ev.place || ''; });

  function resolve() {
    var id = q.get('id');
    if (id) p = Store.part(Store.parseScan(id), ev);
    if (!p && Store.data().lastCheckin) p = Store.part(Store.data().lastCheckin.pid, ev);
    if (!p && Store.session()) {
      // 최근 출석자
      var att = Store.active(ev).filter(function (x) { return x.attendedAt; })
        .sort(function (a, b) { return a.attendedAt < b.attendedAt ? 1 : -1; });
      p = att[0] || null;
    }
    return p;
  }

  /* 선물 교환권 QR — 개인 패스와 같은 참가자로 인식되고, 선물 코너에서 v=gift 로 구분한다 */
  function giftUrl(p) { return Store.passUrl(p, ev) + '&v=gift'; }

  function roomNote(p, room, mates) {
    if (!room) return '접수 데스크에서 배정합니다';
    var others = mates.filter(function (m) { return !m.me; }).length;
    var same = mates.filter(function (m) { return !m.me && m.p.team === p.team; }).length;
    return room.capacity + '인 1실 · 룸메이트 ' + others + '명' + (same ? ' · 같은 조 ' + same + '명' : '');
  }

  function mateRow(m) {
    var x = m.p;
    var tags = m.me ? '<span class="tag me">나</span>' : '';
    tags += m.attended ? '<span class="tag ok">등록</span>' : '<span class="tag warn">미등록</span>';
    tags += m.gifted ? '<span class="tag ok">선물 완료</span>' : '<span class="tag no">선물 전</span>';
    return '<li class="' + (m.me ? 'me' : '') + '">' +
      '<span class="nm">' + UI.esc(x.name) + '</span>' +
      '<span class="ch">' + UI.esc((x.presbytery || '') + ' · ' + (x.church || '')) +
      '<em class="ph">' + UI.esc(UI.fmtPhone(x.phone) || '연락처 없음') + '</em></span>' +
      '<span class="tags">' + tags + '</span></li>';
  }

  function render() {
    if (!p) {
      document.getElementById('passBody').style.display = 'none';
      document.getElementById('empty').style.display = '';
      document.getElementById('title').textContent = '등록 정보를 찾을 수 없습니다';
      document.getElementById('subtitle').textContent = '현장 접수 데스크에서 확인해 주세요.';
      return;
    }
    document.getElementById('passBody').style.display = '';
    document.getElementById('empty').style.display = 'none';

    var registered = !!p.attendedAt;
    document.getElementById('title').textContent = registered ? '등록이 완료되었습니다!' : '등록 정보를 확인했습니다';
    document.getElementById('regno').textContent = p.regno;
    document.getElementById('teamPill').textContent = Store.teamName(ev, p.team);
    document.getElementById('donePill').textContent = registered ? '등록완료' : '등록 전';
    document.getElementById('donePill').className = 'pill ' + (registered ? 'lime' : 'ghost');
    document.getElementById('role').textContent = p.role || '전도사';
    document.getElementById('name').textContent = p.name;
    document.getElementById('church').textContent = (p.presbytery || '') + ' · ' + (p.church || '');

    /* 방 호수 · 룸메이트 */
    var rm = Store.roommatesOf(p.id, ev);
    var room = rm.room;
    document.getElementById('room').textContent = room ? room.label : '미배정';
    document.getElementById('roomNote').textContent = roomNote(p, room, rm.list);
    var ul = document.getElementById('mates');
    ul.innerHTML = rm.list.length ? rm.list.map(mateRow).join('')
      : '<li><span class="ch">같은 방에 배정된 사람이 아직 없습니다.</span></li>';
    var doneN = rm.list.filter(function (m) { return m.gifted; }).length;
    var regN = rm.list.filter(function (m) { return m.attended; }).length;
    document.getElementById('mateMeta').textContent = rm.list.length
      ? rm.list.length + '명 · 등록 ' + regN + ' · 선물 ' + doneN + '/' + rm.list.length
      : '같은 방 없음';
    var waiting = rm.list.filter(function (m) { return !m.attended; });
    document.getElementById('mateNote').textContent = waiting.length
      ? '아직 등록하지 않은 룸메이트가 ' + waiting.length + '명 있습니다. (' + waiting.map(function (m) { return m.p.name; }).join(', ') + ')'
      : '룸메이트의 등록·선물 수령 상태가 실시간으로 표시됩니다.';
    document.getElementById('mateNote').className = 'mate-note' + (waiting.length ? ' warn' : '');

    /* 카드키 · 선물 */
    if (p.key && p.key.at) {
      document.getElementById('keyState').textContent = '수령 완료';
      document.getElementById('keyNote').textContent = UI.fmtTime(p.key.at) + ' · ' + (p.key.by || '숙소팀');
    } else {
      document.getElementById('keyState').textContent = '리조트 프런트';
      document.getElementById('keyNote').textContent = 'QR 보여 주고 수령';
    }
    if (Store.giftsDone(p, ev)) {
      var first = p.gifts[Object.keys(p.gifts)[0]];
      document.getElementById('giftState').textContent = '수령 완료';
      document.getElementById('giftNote').textContent = UI.fmtTime(first && first.at) + ' · 선물 코너';
    } else {
      document.getElementById('giftState').textContent = '미수령';
      document.getElementById('giftNote').textContent = '선물 코너에서 QR 확인';
    }

    /* 조 편성 */
    var t = Store.teams(ev).filter(function (x) { return x.no === p.team; })[0];
    var leader = t ? (t.members.filter(function (m) { return m.leader; })[0] || null) : null;
    document.getElementById('teamName').textContent = Store.teamName(ev, p.team);
    document.getElementById('teamMeta').textContent = (leader ? '조장 ' + leader.name + ' · ' : '') + (t ? t.members.length : 0) + '명';
    var ml = document.getElementById('members');
    ml.innerHTML = '';
    (t ? t.members : []).forEach(function (m) {
      var li = document.createElement('li');
      if (m.id === p.id) li.className = 'me';
      li.innerHTML = '<span class="nm">' + UI.esc(m.name) + '</span>' +
        '<span class="ch">' + UI.esc((m.presbytery || '') + ' · ' + (m.church || '')) + '</span>' +
        (m.id === p.id ? '<span class="tag me">나</span>' : (m.leader ? '<span class="tag">조장</span>' : ''));
      ml.appendChild(li);
    });

    /* 선물 교환권 QR — 참가자·서명이 그대로면 다시 만들지 않는다 */
    var url = giftUrl(p);
    if (url !== qrKey) {
      qrKey = url;
      qrCached = UI.qrCanvas(url, 300);
      var box = document.getElementById('qrBox');
      box.innerHTML = '';
      box.appendChild(qrCached);
    }

    document.title = p.name + ' · ' + p.regno + ' — 등록증';
    document.getElementById('subtitle').textContent = registered
      ? '등록완료 · ' + UI.fmtTime(p.attendedAt) + ' 접수 · 접수 데스크와 실시간으로 연결되어 있습니다.'
      : '아직 등록 전입니다. 접수 데스크에서 확인해 주세요.';
  }

  function saveCard() {
    if (!p) return;
    var W = 720, H = 1080;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#fafcfe'; ctx.fillRect(0, 0, W, H);

    var g = ctx.createLinearGradient(0, 0, W, 380);
    g.addColorStop(0, '#122f9e'); g.addColorStop(1, '#010834');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 360);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px Pretendard, sans-serif';
    ctx.fillText((ev.org || '대한예수교장로회총회') + ' ' + (ev.dept || '교육부'), 44, 66);
    ctx.fillStyle = '#9ef01a';
    ctx.font = '700 22px Pretendard, sans-serif';
    ctx.fillText(ev.name, 44, 104);

    ctx.fillStyle = '#9fb0d4';
    ctx.font = '700 22px Pretendard, sans-serif';
    ctx.fillText('등록번호', 44, 176);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 66px Anton, Pretendard, sans-serif';
    ctx.fillText(p.regno, 44, 246);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 40px Pretendard, sans-serif';
    ctx.fillText(p.name, 44, 312);
    ctx.fillStyle = '#c2cee6';
    ctx.font = '600 24px Pretendard, sans-serif';
    ctx.fillText((p.presbytery || '') + ' · ' + (p.church || ''), 44 + ctx.measureText(p.name).width + 16, 312);

    var rm = Store.roommatesOf(p.id, ev);
    var r = rm.room;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e1e8f2';
    ctx.lineWidth = 2;
    roundRect(ctx, 40, 396, W - 80, 150, 20, true, true);
    ctx.fillStyle = '#78849d'; ctx.font = '700 22px Pretendard, sans-serif';
    ctx.fillText('내 방 · 배정 객실', 66, 436);
    ctx.fillStyle = '#0c1428'; ctx.font = '900 38px Pretendard, sans-serif';
    ctx.fillText(r ? r.label : '미배정', 66, 484);
    ctx.fillStyle = '#78849d'; ctx.font = '600 22px Pretendard, sans-serif';
    ctx.fillText(roomNote(p, r, rm.list), 66, 518);

    ctx.fillStyle = '#78849d'; ctx.font = '700 22px Pretendard, sans-serif';
    ctx.fillText('조 편성 · 룸메이트', 66, 606);
    ctx.fillStyle = '#0c1428'; ctx.font = '900 26px Pretendard, sans-serif';
    ctx.fillText(Store.teamName(ev, p.team) + ' · 같은 방 ' + rm.list.length + '명', 66, 644);

    var qr = UI.qrCanvas(giftUrl(p), 300);
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, W / 2 - 170, 690, 340, 340, 24, true, true);
    ctx.drawImage(qr, W / 2 - 150, 710, 300, 300);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0c1428'; ctx.font = '800 26px Pretendard, sans-serif';
    ctx.fillText('선물 코너 · 자료집 배부처 · 객실 카드키 수령 때 보여 주세요', W / 2, 1072);
    ctx.textAlign = 'left';

    UI.downloadCanvas(p.regno + '_pass.png', cv);
    UI.toast('등록증 이미지를 저장했습니다', 'ok');

    function roundRect(c, x, y, w, h, rad, fill, stroke) {
      c.beginPath();
      c.moveTo(x + rad, y);
      c.arcTo(x + w, y, x + w, y + h, rad);
      c.arcTo(x + w, y + h, x, y + h, rad);
      c.arcTo(x, y + h, x, y, rad);
      c.arcTo(x, y, x + w, y, rad);
      c.closePath();
      if (fill) c.fill();
      if (stroke) c.stroke();
    }
  }

  /* 접수 데스크로 아직 전송되지 않았으면 등록증에 그대로 알린다(연결되면 자동 전송) */
  function paintSync() {
    var el = document.getElementById('syncNote');
    if (!el) return;
    var st = window.Sync && Sync.status ? Sync.status() : null;
    if (st && !st.synced && st.state !== 'connecting') {
      el.style.display = '';
      el.textContent = st.state === 'offline'
        ? '지금은 연결이 끊겨 있습니다. 등록 기록은 이 기기에 있으며 연결되면 접수 데스크로 자동 전송됩니다.'
        : '접수 데스크로 전송 중입니다. 연결되면 자동으로 전송되니 이 화면을 닫지 마세요.';
    } else {
      el.style.display = 'none';
    }
  }

  var bright = false, wakeLock = null;
  function toggleBright(on) {
    bright = on;
    document.body.classList.toggle('bright', on);
    document.getElementById('brightbar').classList.toggle('on', on);
    document.getElementById('brightTxt').textContent = on ? '밝기 되돌리기' : '화면 밝게';
    if (on && navigator.wakeLock && navigator.wakeLock.request) {
      navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }).catch(function () {});
    } else if (!on && wakeLock) {
      wakeLock.release().catch(function () {});
      wakeLock = null;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.getElementById('saveBtn').addEventListener('click', saveCard);
  document.getElementById('brightBtn').addEventListener('click', function () { toggleBright(!bright); });
  document.getElementById('brightOff').addEventListener('click', function () { toggleBright(false); });

  resolve();
  render();
  paintSync();
  setInterval(paintSync, 4000);
  document.addEventListener('store:change', paintSync);
  Store.subscribe(function () {
    var id = p ? p.id : null;
    ev = Store.cur();
    if (id) p = Store.part(id, ev);
    render();
  });
})();
