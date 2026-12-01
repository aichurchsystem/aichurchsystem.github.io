/* 02 참가자 · 등록 완료 패스 */
(function () {
  'use strict';
  var ev = Store.cur();
  var q = new URLSearchParams(location.search);
  var p = null;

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

  function roomNote(p) {
    var r = p.room ? Store.roomById(p.room, ev) : null;
    if (!r) return '접수 데스크에서 배정합니다';
    var mates = r.occupants.filter(function (o) { return o.id !== p.id; });
    var same = mates.filter(function (o) { return o.team === p.team; }).length;
    return r.capacity + '인 1실' + (same ? ' · 같은 조 ' + same + '명' : '');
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

    document.getElementById('regno').textContent = p.regno;
    document.getElementById('teamPill').textContent = Store.teamName(ev, p.team);
    document.getElementById('role').textContent = p.role || '전도사';
    document.getElementById('name').textContent = p.name;
    document.getElementById('church').textContent = (p.presbytery || '') + ' · ' + (p.church || '');
    var r = p.room ? Store.roomById(p.room, ev) : null;
    document.getElementById('room').textContent = r ? r.label : '미배정';
    document.getElementById('roomNote').textContent = roomNote(p);
    if (p.key && p.key.at) {
      document.getElementById('keyState').textContent = '수령 완료';
      document.getElementById('keyNote').textContent = UI.fmtTime(p.key.at) + ' · ' + (p.key.by || '숙소팀');
    } else {
      document.getElementById('keyState').textContent = '리조트 프런트';
      document.getElementById('keyNote').textContent = 'QR 보여 주고 수령';
    }

    var t = Store.teams(ev).filter(function (x) { return x.no === p.team; })[0];
    var leader = t ? (t.members.filter(function (m) { return m.leader; })[0] || null) : null;
    document.getElementById('teamName').textContent = Store.teamName(ev, p.team);
    document.getElementById('teamMeta').textContent = (leader ? '조장 ' + leader.name + ' · ' : '') + (t ? t.members.length : 0) + '명';

    var ul = document.getElementById('members');
    ul.innerHTML = '';
    (t ? t.members : []).forEach(function (m) {
      var li = document.createElement('li');
      if (m.id === p.id) li.className = 'me';
      li.innerHTML = '<span class="nm">' + UI.esc(m.name) + '</span>' +
        '<span class="ch">' + UI.esc((m.presbytery || '') + ' · ' + (m.church || '')) + '</span>' +
        (m.id === p.id ? '<span class="tag me">나</span>' : (m.leader ? '<span class="tag">조장</span>' : ''));
      ul.appendChild(li);
    });

    var box = document.getElementById('qrBox');
    box.innerHTML = '';
    var cv = UI.qrCanvas(Store.passUrl(p, ev), 300);
    box.appendChild(cv);

    document.title = p.name + ' · ' + p.regno + ' — 등록 완료 패스';
    if (p.attendedAt) {
      document.getElementById('subtitle').textContent = '출석 체크가 접수 데스크에 자동으로 등록되었습니다. (' + UI.fmtTime(p.attendedAt) + ')';
    }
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

    var r = p.room ? Store.roomById(p.room, ev) : null;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e1e8f2';
    ctx.lineWidth = 2;
    roundRect(ctx, 40, 396, W - 80, 150, 20, true, true);
    ctx.fillStyle = '#78849d'; ctx.font = '700 22px Pretendard, sans-serif';
    ctx.fillText('배정 객실', 66, 436);
    ctx.fillStyle = '#0c1428'; ctx.font = '900 38px Pretendard, sans-serif';
    ctx.fillText(r ? r.label : '미배정', 66, 484);
    ctx.fillStyle = '#78849d'; ctx.font = '600 22px Pretendard, sans-serif';
    ctx.fillText(roomNote(p), 66, 518);

    ctx.fillStyle = '#78849d'; ctx.font = '700 22px Pretendard, sans-serif';
    ctx.fillText('조 편성', 66, 606);
    ctx.fillStyle = '#0c1428'; ctx.font = '900 30px Pretendard, sans-serif';
    ctx.fillText(Store.teamName(ev, p.team), 66, 646);

    var qr = UI.qrCanvas(Store.passUrl(p, ev), 300);
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, W / 2 - 170, 690, 340, 340, 24, true, true);
    ctx.drawImage(qr, W / 2 - 150, 710, 300, 300);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0c1428'; ctx.font = '800 26px Pretendard, sans-serif';
    ctx.fillText('자료집·명찰 배부처, 객실 카드키 수령 때 보여 주세요', W / 2, 1072);
    ctx.textAlign = 'left';

    UI.downloadCanvas(p.regno + '_pass.png', cv);
    UI.toast('패스 카드 이미지를 저장했습니다', 'ok');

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
  Store.subscribe(function () {
    if (!p) return;
    p = Store.part(p.id, Store.cur());
    ev = Store.cur();
    render();
  });
})();
