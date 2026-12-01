/* 04 스태프 · 배부 코너 — QR 확인·수령 기록 */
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

  function renderResult(p, opts) {
    opts = opts || {};
    current = p;
    var w = $('resultWrap');
    if (!p) { w.innerHTML = ''; $('dupBand').classList.add('hide'); return; }
    var done = received(p);
    var t = done ? Object.values(p.gifts)[0].at : null;
    var names = (ev.gifts || []).map(function (g) { return g.name; });
    var items = p.gifts ? Object.keys(p.gifts).length : 0;

    w.innerHTML =
      '<div class="result' + (done ? ' locked' : '') + '">' +
      '<div class="hd"><span class="av lime">' + UI.esc(p.name.slice(0, 1)) + '</span>' +
      '<div class="nm"><b>' + UI.esc(p.name) + '<em class="role">' + UI.esc(p.role || '전도사') + '</em></b>' +
      '<span>' + UI.esc((p.presbytery || '') + ' · ' + (p.church || '') + ' · ' + p.regno + ' · ' + Store.teamName(ev, p.team)) + '</span></div>' +
      '<span class="pill ' + (done ? 'miss' : 'lime') + '">' + (done ? '수령 완료' : '미수령') + '</span></div>' +
      '<div class="info">' +
      '<div><span class="lbl">배부 품목</span><b>' + (names.length > 1 ? names[0] + ' 외 ' + (names.length - 1) + '종' : (names[0] || '품목 없음')) + '</b></div>' +
      '<div><span class="lbl">구성</span><b>' + items + '종 세트</b></div>' +
      '<div><span class="lbl">출석 시각</span><b>' + (p.attendedAt ? UI.fmtTime(p.attendedAt) + ' · 출석' : '미출석') + '</b></div>' +
      '<div><span class="lbl">객실</span><b>' + (p.room ? UI.esc(Store.roomLabel(p.room, ev)) : '미배정') + '</b></div>' +
      '</div>' +
      '<div class="act"><div class="txt"><b>' + (done ? '이미 배부 완료 · ' + UI.fmtTime(t) : '배부 완료 처리') + '</b>' +
      '<span>' + (done ? '중복 수령은 기본적으로 막힙니다. 필요하면 기록 보기에서 강제 지급하세요.' :
        '버튼을 누르면 이 참가자에게 ' + UI.esc(names.join('·')) + ' 지급 완료로 기록됩니다.') + '</span></div>' +
      '<button class="bigbtn' + (done ? ' done' : '') + '" id="giveBtn"' + (done ? ' disabled' : '') + '>' +
      '<svg class="ic"><use href="#i-' + (done ? 'check' : 'gift') + '"/></svg>' + (done ? '수령 완료 ' + UI.fmtTime(t) : '수령 완료') + '</button></div>' +
      '</div>';

    var gb = document.getElementById('giveBtn');
    if (gb && !done) gb.onclick = function () { give(p); };

    if (done) {
      showDup(p);
    } else {
      $('dupBand').classList.add('hide');
    }
  }

  function showDup(p) {
    var band = $('dupBand');
    var t = Object.values(p.gifts)[0];
    band.classList.remove('hide');
    band.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.6 2.8 20h18.4z"/><path d="M12 9.4v4.6M12 17.2v.01"/></svg>' +
      '<div><b>이미 배부받은 참가자입니다</b>' +
      '<span>' + UI.esc(p.name) + ' · ' + p.regno + ' · ' + UI.fmtTime(t.at) + ' 수령 (' + UI.esc(t.by || 'Church') + ')' + '</span>' +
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
    var logs = (ev.logs || []).filter(function (l) { return l.pid === p.id && l.action.indexOf('배부') === 0; });
    var body = '<div class="m-list">' + (logs.length ? logs.map(function (l) {
      return '<div class="li"><div><b>' + UI.esc(l.action) + '</b><div class="sub">' + (l.at || '').replace('T', ' ').slice(0, 16) + ' · ' + UI.esc(l.by || '') + '</div></div></div>';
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
    resetTimer = setTimeout(function () {
      current = null;
      $('resultWrap').innerHTML = '<div class="empty" style="background:#fff;border:1px solid var(--line-2);border-radius:12px;margin-top:16px"><b>다음 참가자를 기다립니다</b>QR을 스캔하거나 등록번호로 찾아 주세요.</div>';
      $('dupBand').classList.add('hide');
    }, 2200);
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
    if (!p.attendedAt) UI.toast('아직 출석 전 참가자입니다. 접수팀에서 확인해 주세요.', 'warn');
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
          if (!p.attendedAt) UI.toast(p.name + ' 님은 아직 출석 전입니다', 'warn');
          renderResult(p);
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
    if (keep) current = Store.part(keep.id, ev);
  });
})();
