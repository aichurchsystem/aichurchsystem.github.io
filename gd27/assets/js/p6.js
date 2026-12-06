/* 06 행사 관리 · 다중 행사 */
(function () {
  'use strict';
  var ev = Store.cur();

  function $(id) { return document.getElementById(id); }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + UI.pad(d.getMonth() + 1) + UI.pad(d.getDate());
  }

  UI.shell('p6');
  if (!Store.session()) return;

  /* ------------------------------------------------------------ top / strip */
  function renderTop() {
    var sel = $('evPick');
    sel.innerHTML = Store.data().events.map(function (e) {
      return '<option value="' + e.id + '"' + (e.id === ev.id ? ' selected' : '') + '>' + UI.esc(e.name) + '</option>';
    }).join('');
    sel.onchange = function () {
      Store.switchEvent(this.value);
      UI.toast('행사를 전환했습니다 · ' + Store.cur().name, 'ok');
    };
    $('adminLabel').textContent = '관리자 ' + (Store.session() ? Store.session().user : '') + ' · 다중 행사';
  }

  function renderStrip() {
    var html = Store.data().events.map(function (e) {
      var c = Store.counts(e);
      var tag = e.statusKey === 'live' ? 'ok' : e.statusKey === 'ready' ? 'key' : 'no';
      return '<a class="evcard' + (e.id === ev.id ? ' on' : '') + '" href="#" data-ev="' + e.id + '">' +
        '<b>' + UI.esc(e.name) + '</b>' +
        '<p class="mt">' + UI.esc(e.period || '') + ' · ' + UI.esc(e.place || '') + '</p>' +
        '<div class="r2"><span class="tag ' + tag + '">' + UI.esc(e.status) + '</span>' +
        '<span class="mt2">신청 ' + c.total + ' · 출석 ' + c.attended + '</span>' +
        (e.id === ev.id ? '<span class="cur">선택됨</span>' : '') + '</div></a>';
    }).join('');
    html += '<a class="evcard new" href="#" id="stripNew"><svg class="ic"><use href="#i-plus"/></svg>새 행사 만들기</a>';
    $('evstrip').innerHTML = html;
    $('evstrip').onclick = function (e) {
      var c = e.target.closest('[data-ev]');
      if (c) {
        e.preventDefault();
        Store.switchEvent(c.dataset.ev);
        return;
      }
      if (e.target.closest('#stripNew')) { e.preventDefault(); openNewEvent(); }
    };
  }

  /* ------------------------------------------------------------ basic */
  function renderBasic() {
    $('evCode').textContent = ev.code;
    if (document.activeElement !== $('fName')) $('fName').value = ev.name;
    if (document.activeElement !== $('fPeriod')) $('fPeriod').value = ev.periodInput || ev.period || '';
    if (document.activeElement !== $('fPlace')) $('fPlace').value = ev.place || '';
    $('fPlaceNote').textContent = ev.placeNote || '';
    $('fUrl').value = location.host + location.pathname.replace(/[^/]*$/, '');
    var mini = $('qrMini');
    mini.innerHTML = '';
    var cv = UI.qrCanvas(Store.baseUrl(), 120);
    mini.appendChild(cv);
    var sp = document.createElement('span');
    sp.textContent = '자동 생성';
    mini.appendChild(sp);
  }

  $('copyUrl').onclick = function () {
    var url = location.origin + location.pathname.replace(/[^/]*$/, '');
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { UI.toast('주소를 복사했습니다', 'ok'); });
    else { $('fUrl').select(); document.execCommand('copy'); UI.toast('주소를 복사했습니다', 'ok'); }
  };

  $('saveBasic').onclick = function () {
    var name = $('fName').value.trim();
    if (!name) { UI.toast('행사명을 입력해 주세요', 'warn'); return; }
    Store.updateEvent(ev.id, {
      name: name,
      periodInput: $('fPeriod').value.trim(),
      period: $('fPeriod').value.trim(),
      place: $('fPlace').value.trim()
    });
    UI.toast('행사 정보를 저장했습니다', 'ok');
    $('saveState').textContent = UI.fmtTime(new Date().toISOString()) + ' 저장됨';
  };

  function openNewEvent() {
    var body =
      '<div class="fgrid" style="padding:0">' +
      '<div class="f"><label>행사명</label><input class="fin" id="neName" placeholder="2028년 강도사고시 합격연수"></div>' +
      '<div class="f"><label>기간</label><input class="fin" id="nePeriod" placeholder="2028. 1. 8–10"></div>' +
      '<div class="f"><label>장소</label><input class="fin" id="nePlace" placeholder="대천한화리조트"></div></div>' +
      '<div class="fgrid two" style="padding:12px 0 0">' +
      '<div class="f"><label>코드 (등록번호 앞자리)</label><input class="fin mono" id="neCode" placeholder="GD28"></div>' +
      '<div class="f"><label>설정 복제</label><div style="display:flex;align-items:center;gap:7px;height:38px">' +
      '<input type="checkbox" id="neCopy" checked style="width:16px;height:16px"><label for="neCopy" style="font-size:13.5px;font-weight:700;color:var(--ink-2)">현재 행사의 객실·조·배부 품목 설정을 그대로</label></div></div>' +
      '</div><p class="m-note">새 행사에는 참가자 명단이 복사되지 않습니다. 명단은 업로드로 따로 받습니다.</p>';
    var m = UI.modal({
      title: '새 행사 만들기', body: body, wide: true,
      footer: '<button class="btn" data-close>취소</button><button class="btn lime2" id="neSave">행사 만들기</button>'
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    $('neName').focus();
    m.footer.querySelector('#neSave').onclick = function () {
      var name = $('neName').value.trim();
      if (!name) { UI.toast('행사명을 입력해 주세요', 'warn'); return; }
      var e2 = Store.addEvent({
        name: name,
        periodInput: $('nePeriod').value.trim() || '일정 추후 공지',
        place: $('nePlace').value.trim() || '장소 미정',
        code: $('neCode').value.trim() || name,
        copyFrom: $('neCopy').checked ? ev.id : null
      });
      m.close();
      UI.toast('새 행사를 만들었습니다 · ' + e2.name, 'ok');
      renderAll();
    };
  }
  $('newEvent').onclick = openNewEvent;

  $('cloneBtn').onclick = function () {
    var others = Store.data().events.filter(function (e) { return e.id !== ev.id; });
    if (!others.length) { UI.toast('복제할 다른 행사가 없습니다', 'warn'); return; }
    var body = '<p class="m-p">가져올 행사를 고르세요. <b>객실·조 편성 규칙·배부 품목</b>만 복사되고 참가자 명단은 복사되지 않습니다.</p><div class="m-list">' +
      others.map(function (e) {
        return '<div class="li"><div><b>' + UI.esc(e.name) + '</b><div class="sub">' + UI.esc(e.period + ' · ' + e.place) + '</div></div>' +
          '<button class="btn sm" data-src="' + e.id + '">설정 가져오기</button></div>';
      }).join('') + '</div>';
    var m = UI.modal({ title: '이전 행사 설정 복제 → ' + ev.name, body: body, wide: true, footer: '<button class="btn" data-close>닫기</button>' });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.el.addEventListener('click', function (e2) {
      var b = e2.target.closest('[data-src]');
      if (!b) return;
      var src = Store.eventById(b.dataset.src);
      Store.updateEvent(ev.id, {
        floors: JSON.parse(JSON.stringify(src.floors || [])),
        teamRule: JSON.parse(JSON.stringify(src.teamRule || ev.teamRule)),
        gifts: JSON.parse(JSON.stringify(src.gifts || [])),
        giftEnabled: !!src.giftEnabled
      });
      m.close();
      UI.toast(src.name + ' 설정을 가져왔습니다', 'ok');
      renderAll();
    });
  };

  /* ------------------------------------------------------------ floors */
  function renderFloors() {
    var floors = ev.floors || [];
    var beds = 0, rs = 0;
    floors.forEach(function (f) { var n = Math.max(0, f.to - f.from + 1); rs += n; beds += n * (f.capacity || 4); });
    $('roomCnt').textContent = rs + '실 · ' + beds + '석';
    var box = $('floorBox');
    box.innerHTML = floors.length ? floors.map(function (f) {
      return '<div class="dblk"><div class="t"><b>' + UI.esc(f.name) + '</b>' +
        '<span>' + f.from + '–' + f.to + '호 · ' + (f.to - f.from + 1) + '실 · ' + (f.capacity || 4) + '인 1실</span></div>' +
        '<span class="ico"><i class="ib" data-edit="' + f.id + '"><svg><use href="#i-edit"/></svg></i>' +
        '<i class="ib" data-del="' + f.id + '"><svg><use href="#i-trash"/></svg></i></span></div>';
    }).join('') : '<p class="fnote">등록된 객실이 없습니다. 층·구역을 추가하세요.</p>';
    box.onclick = function (e) {
      var ed = e.target.closest('[data-edit]');
      var dl = e.target.closest('[data-del]');
      if (ed) openFloor(ed.dataset.edit);
      if (dl) {
        var f = (ev.floors || []).filter(function (x) { return x.id === dl.dataset.del; })[0];
        UI.confirm('<b>' + UI.esc(f.name) + '</b>(' + f.from + '–' + f.to + '호)를 삭제하시겠습니까?<br>이 객실에 배정된 참가자는 미배정으로 바뀝니다.',
          { ok: '삭제', danger: true }).then(function (ok) {
          if (!ok) return;
          Store.deleteFloor(f.id);
          UI.toast('객실을 삭제했습니다');
          renderAll();
        });
      }
    };
  }

  function openFloor(id) {
    var f = id ? (ev.floors || []).filter(function (x) { return x.id === id; })[0] : null;
    var body = '<div class="fgrid two" style="padding:0">' +
      '<div class="f"><label>이름</label><input class="fin" id="flName" value="' + UI.esc(f ? f.name : '') + '" placeholder="파로스 10층"></div>' +
      '<div class="f"><label>구역</label><input class="fin" id="flZone" value="' + UI.esc(f ? f.zone : '파로스') + '" placeholder="파로스"></div>' +
      '</div><div class="fgrid three" style="padding:12px 0 0">' +
      '<div class="f"><label>시작 호수</label><input class="fin" id="flFrom" inputmode="numeric" value="' + (f ? f.from : '') + '" placeholder="1001"></div>' +
      '<div class="f"><label>끝 호수</label><input class="fin" id="flTo" inputmode="numeric" value="' + (f ? f.to : '') + '" placeholder="1024"></div>' +
      '<div class="f"><label>정원</label><input class="fin" id="flCap" inputmode="numeric" value="' + (f ? f.capacity : 4) + '"></div>' +
      '</div><p class="m-note">객실은 시작–끝 호수까지 자동으로 만들어집니다. (예: 801–828 → 28실)</p>';
    var m = UI.modal({
      title: f ? '객실 수정' : '층·구역 추가', body: body, wide: true,
      footer: '<button class="btn" data-close>취소</button><button class="btn lime2" id="flSave">저장</button>'
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.footer.querySelector('#flSave').onclick = function () {
      var name = $('flName').value.trim() || '객실';
      var from = parseInt($('flFrom').value, 10), to = parseInt($('flTo').value, 10);
      var cap = parseInt($('flCap').value, 10) || 4;
      if (!from || !to || to < from) { UI.toast('호수 범위를 확인해 주세요', 'warn'); return; }
      var data = { name: name, zone: $('flZone').value.trim(), from: from, to: to, capacity: cap };
      if (f) Store.updateFloor(f.id, data);
      else Store.addFloor(data);
      m.close();
      UI.toast(f ? '객실을 수정했습니다' : '객실을 추가했습니다', 'ok');
      renderAll();
    };
  }
  $('addFloor').onclick = function () { openFloor(null); };

  /* ------------------------------------------------------------ teams */
  function renderTeams() {
    var n = Store.active(ev).length;
    var size = (ev.teamRule && ev.teamRule.size) || 8;
    var count = n ? Math.ceil(n / size) : 0;
    $('teamCount').textContent = count;
    $('teamSize').textContent = size + '명';
    $('teamCnt').textContent = count + '조';
    var names = (ev.teamRule && ev.teamRule.names) || [];
    $('teamChips').innerHTML = names.map(function (x) { return '<span>' + UI.esc(x) + '</span>'; }).join('');
    $('teamNote').textContent = names.length + '개 이름을 돌려 붙임 · ' + n + '명 ÷ ' + size + '명 = ' + count + '조';

    Array.prototype.forEach.call(document.querySelectorAll('[data-step]'), function (b) {
      b.onclick = function () {
        var act = b.dataset.step;
        var s = size;
        if (act === 'size-up') s = size + 1;
        if (act === 'size-down') s = Math.max(2, size - 1);
        if (act === 'count-up') s = n ? Math.max(2, Math.ceil(n / (count + 1))) : size;
        if (act === 'count-down') s = n ? Math.max(1, Math.ceil(n / Math.max(1, count - 1))) : size;
        Store.updateEvent(ev.id, { teamRule: Object.assign({}, ev.teamRule, { size: s }) });
        renderTeams();
        UI.toast('조당 ' + s + '명 · ' + (n ? Math.ceil(n / s) : 0) + '조 (자동 조 편성을 누르면 반영)', 'ok');
      };
    });
  }

  $('editTeamNames').onclick = function () {
    var names = (ev.teamRule && ev.teamRule.names) || ['믿음', '소망', '사랑', '기쁨', '평강', '자비', '온유', '충성'];
    var body = '<p class="m-p">조 이름 8개를 정합니다. 조 번호 순서대로 붙습니다. (3조 → 세 번째 이름)</p><div class="fgrid four" style="padding:0">' +
      names.map(function (n, i) {
        return '<div class="f"><label>' + (i + 1) + '번째</label><input class="fin" data-tn="' + i + '" value="' + UI.esc(n) + '"></div>';
      }).join('') + '</div>';
    var m = UI.modal({
      title: '조 이름 편집', body: body, wide: true,
      footer: '<button class="btn" data-close>취소</button><button class="btn lime2" id="tnSave">저장</button>'
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.footer.querySelector('#tnSave').onclick = function () {
      var arr = [];
      Array.prototype.forEach.call(m.el.querySelectorAll('[data-tn]'), function (inp) {
        arr[parseInt(inp.dataset.tn, 10)] = inp.value.trim() || '조';
      });
      Store.updateEvent(ev.id, { teamRule: Object.assign({}, ev.teamRule, { names: arr }) });
      m.close();
      UI.toast('조 이름을 저장했습니다', 'ok');
      renderAll();
    };
  };

  $('autoTeams').onclick = function () {
    var n = Store.active(ev).length;
    if (!n) { UI.toast('명단이 없습니다', 'warn'); return; }
    UI.confirm('참가자 <b>' + n + '명</b>을 같은 노회·교회가 몰리지 않게 다시 조 편성합니다.<br>기존 조 편성이 바뀝니다.',
      { ok: '자동 조 편성' }).then(function (ok) {
      if (!ok) return;
      Store.autoTeams();
      UI.toast('자동 조 편성을 마쳤습니다', 'ok');
      renderAll();
    });
  };

  /* ------------------------------------------------------------ gifts */
  function renderGifts() {
    var gifts = ev.gifts || [];
    $('giftCnt').textContent = gifts.length + '품목';
    $('giftTog').className = 'tog' + (ev.giftEnabled ? '' : ' off');
    $('giftTog').onclick = function () {
      Store.setGiftEnabled(!ev.giftEnabled);
      renderGifts();
      renderGiftHost();
      UI.toast(ev.giftEnabled ? '배부 코너를 사용합니다' : '배부 코너를 사용하지 않습니다');
    };
    var rows = $('giftRows');
    rows.innerHTML = gifts.length ? gifts.map(function (g, i) {
      return '<div class="grow"><span class="nm2">' + UI.esc(g.name) + '</span><span class="q">' + (g.qty || '') + '</span>' +
        '<span class="ico"><i class="ib" data-ge="' + g.id + '"><svg><use href="#i-edit"/></svg></i>' +
        '<i class="del" data-gd="' + g.id + '"><svg><use href="#i-trash"/></svg></i></span></div>';
    }).join('') : '<p class="fnote">품목이 없습니다.</p>';
    rows.onclick = function (e) {
      var ed = e.target.closest('[data-ge]');
      var dl = e.target.closest('[data-gd]');
      if (ed) openGift(ed.dataset.ge);
      if (dl) {
        var g = gifts.filter(function (x) { return x.id === dl.dataset.gd; })[0];
        UI.confirm('<b>' + UI.esc(g.name) + '</b> 품목을 삭제하시겠습니까?', { ok: '삭제', danger: true }).then(function (ok) {
          if (!ok) return;
          Store.deleteGift(g.id);
          UI.toast('품목을 삭제했습니다');
          renderAll();
        });
      }
    };
  }
  function renderGiftHost() {
    var host = $('giftRows');
    if (host) host.style.opacity = ev.giftEnabled ? '1' : '.45';
  }

  function openGift(id) {
    var g = id ? (ev.gifts || []).filter(function (x) { return x.id === id; })[0] : null;
    var body = '<div class="fgrid two" style="padding:0">' +
      '<div class="f"><label>품목 이름</label><input class="fin" id="gfName" value="' + UI.esc(g ? g.name : '') + '" placeholder="연수 자료집"></div>' +
      '<div class="f"><label>수량</label><input class="fin" id="gfQty" inputmode="numeric" value="' + (g ? g.qty : Store.active(ev).length) + '"></div>' +
      '</div>';
    var m = UI.modal({
      title: g ? '배부 품목 수정' : '배부 품목 추가', body: body,
      footer: '<button class="btn" data-close>취소</button><button class="btn lime2" id="gfSave">저장</button>'
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.footer.querySelector('#gfSave').onclick = function () {
      var name = $('gfName').value.trim();
      if (!name) { UI.toast('품목 이름을 입력해 주세요', 'warn'); return; }
      var qty = parseInt($('gfQty').value, 10) || 0;
      if (g) Store.updateGift(g.id, { name: name, qty: qty });
      else Store.addGift(name, qty);
      m.close();
      UI.toast('저장했습니다', 'ok');
      renderAll();
    };
  }
  $('addGift').onclick = function () { openGift(null); };

  /* ------------------------------------------------------------ data */
  function renderData() {
    var c = Store.counts(ev);
    $('saveState').textContent = '자동 저장 · ' + c.total + '명';
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-dl]'), function (b) {
    b.onclick = function () {
      var kind = b.dataset.dl;
      var label = { attend: '출석결과', gift: '배부결과', key: '카드키수령', all: '전체결과' }[kind] || kind;
      var evTitle = (ev.name || ev.code) + (ev.place ? ' · ' + ev.place : '');
      if (kind === 'template') {
        UI.xlsx('명단양식_' + ev.code + '.xlsx', [{
          name: '명단',
          header: ['이름', '직분', '노회', '교회', '연락처', '생년', '성별', '객실'],
          rows: [['홍길동', '전도사', '서울강동노회', '은혜교회', '010-0000-0000', 1990, '남', '파로스 804호']],
          numColumns: [5],
          widths: [14, 10, 16, 18, 16, 8, 6, 18]
        }, {
          name: '작성안내',
          header: ['칸 이름', '쓰는 법'],
          rows: [
            ['이름', '필수. 같은 이름과 같은 연락처가 이미 있으면 중복으로 봅니다.'],
            ['직분', '목사 · 강도사 · 전도사 · 장로 · 권사 · 집사 등'],
            ['노회', '예) 서울강동노회'],
            ['교회', '목록에 없으면 자동으로 추가됩니다.'],
            ['연락처', '010-0000-0000 형식. 두 번째 줄 예시는 지우고 쓰세요.'],
            ['생년', '태어난 해 네 자리. 예) 1990'],
            ['성별', '남 또는 여'],
            ['객실', '예) 파로스 804호. 비우면 미배정으로 들어갑니다.']
          ],
          widths: [12, 62]
        }]);
        UI.toast('명단 양식을 내려받았습니다', 'ok');
        return;
      }
      var rows = Store.rows(kind, ev);
      if (!rows.length) { UI.toast('내려받을 데이터가 없습니다', 'warn'); return; }
      var sheet = UI.sheetOf(rows, label);
      sheet.title = evTitle + ' · ' + label;
      sheet.dateColumns = sheet.header.map(function (h, i) { return /일시|시각|일자/.test(h) ? i : -1; }).filter(function (i) { return i >= 0; });
      sheet.numColumns = sheet.header.map(function (h, i) { return /번호|수량|인원/.test(h) ? i : -1; }).filter(function (i) { return i >= 0; });
      UI.xlsx(ev.code + '_' + label + '_' + stamp() + '.xlsx', [sheet]);
      UI.toast(label + ' 엑셀 파일을 내려받았습니다 (' + rows.length + '명)', 'ok');
    };
  });

  $('pickFile').onclick = function () { $('file').click(); };
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); this.style.borderColor = 'var(--lime-d)'; });
  $('drop').addEventListener('dragleave', function () { this.style.borderColor = ''; });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    this.style.borderColor = '';
    if (e.dataTransfer.files && e.dataTransfer.files[0]) importFile(e.dataTransfer.files[0]);
  });
  $('file').addEventListener('change', function () { if (this.files[0]) importFile(this.files[0]); this.value = ''; });

  function pick(row, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (row[keys[i]] != null && String(row[keys[i]]).trim() !== '') return String(row[keys[i]]).trim();
    }
    return '';
  }

  function importFile(file) {
    UI.readTable(file).then(function (rows) {
      if (!rows.length) { UI.toast('행이 없습니다. 양식을 확인해 주세요', 'warn'); return; }
      var added = 0, dup = 0, skipped = 0, roomed = 0, roomMiss = [], roomFull = [];
      rows.forEach(function (r) {
        var name = pick(r, ['이름', '성명', 'name', 'Name']);
        if (!name) { skipped++; return; }
        var phone = pick(r, ['연락처', '전화', '휴대폰', 'phone', 'Phone', '휴대폰번호']);
        if (phone && Store.find(ev, { phone: phone })) { dup++; return; }
        var res = Store.addParticipant({
          name: name,
          role: pick(r, ['직분', '직책', 'role']) || '전도사',
          presbytery: pick(r, ['노회', 'presbytery']),
          church: pick(r, ['교회', 'church']),
          phone: phone, birth: pick(r, ['생년', '출생', 'birth']),
          gender: pick(r, ['성별', 'gender'])
        });
        if (!res.ok) { skipped++; return; }
        added++;
        // 명단에 적힌 배정 객실(방 호수)까지 그대로 반영한다
        var roomTxt = pick(r, ['객실', '객실명', '방', '방호수', '객실호수', '호실', 'room', 'Room']);
        if (!roomTxt) return;
        var rm = Store.roomByLabel(roomTxt);
        if (!rm) { roomMiss.push(name + ' · ' + roomTxt + ' (없는 호수)'); return; }
        var set = Store.setRoom(res.p.id, rm.id, { force: true });
        if (set.ok) roomed++;
        else if (set.reason === 'full') roomFull.push(name + ' · ' + rm.label + ' (만실)');
        else roomMiss.push(name + ' · ' + roomTxt);
      });
      var m = UI.modal({
        title: '명단 업로드 결과',
        body: '<div class="m-list">' +
          '<div class="li"><div><b>추가 ' + added + '명</b><div class="sub">등록번호는 신청 순번으로 자동 발급</div></div></div>' +
          '<div class="li"><div><b>객실 배정 ' + roomed + '명</b><div class="sub">명단의 방 호수로 바로 배정</div></div></div>' +
          (roomFull.length ? '<div class="li"><div><b>객실 만실 ' + roomFull.length + '명</b><div class="sub">' + UI.esc(roomFull.slice(0, 6).join(', ')) + (roomFull.length > 6 ? ' 외' : '') + ' · 다른 방을 지정해 주세요</div></div></div>' : '') +
          (roomMiss.length ? '<div class="li"><div><b>객실 확인 ' + roomMiss.length + '명</b><div class="sub">' + UI.esc(roomMiss.slice(0, 6).join(', ')) + (roomMiss.length > 6 ? ' 외' : '') + ' · 객실 관리에서 직접 지정해 주세요</div></div></div>' : '') +
          '<div class="li"><div><b>중복 번호 ' + dup + '명</b><div class="sub">이미 등록된 연락처는 건너뜀</div></div></div>' +
          '<div class="li"><div><b>건너뜀 ' + skipped + '명</b><div class="sub">이름이 비었거나 형식이 맞지 않음</div></div></div>' +
          '</div><p class="m-note">' + UI.esc(file.name) + '</p>',
        footer: '<button class="btn dark" data-close>확인</button>'
      });
      m.footer.querySelector('[data-close]').onclick = m.close;
      renderAll();
    }).catch(function (err) {
      UI.toast('파일을 읽지 못했습니다: ' + (err && err.message ? err.message : '형식을 확인해 주세요'), 'warn');
    });
  }

  /* ------------------------------------------------------------ QR */
  function renderQR() {
    var onsite = Store.baseUrl();
    var staff = Store.baseUrl() + 'staff.html';
    $('qrOnsiteUrl').textContent = onsite.replace(/^https?:\/\//, '') + ' · 포스터·리플렛';
    $('qrStaffUrl').textContent = staff.replace(/^https?:\/\//, '') + ' · 태블릿 로그인';
    var a = $('qrOnsite');
    var old = a.querySelector('canvas');
    if (old) old.remove();
    a.insertBefore(UI.qrCanvas(onsite, 120), a.firstChild);
    var b = $('qrStaff');
    var old2 = b.querySelector('canvas');
    if (old2) old2.remove();
    b.insertBefore(UI.qrCanvas(staff, 120), b.firstChild);
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-png]'), function (b) {
    b.onclick = function () {
      var kind = b.dataset.png;
      var text = kind === 'staff' ? Store.baseUrl() + 'staff.html' : Store.baseUrl();
      UI.downloadCanvas('QR_' + (kind === 'staff' ? '스태프' : '접수처') + '_' + ev.code + '.png', UI.qrCanvas(text, 800));
      UI.toast('QR PNG를 내려받았습니다', 'ok');
    };
  });

  $('qrAll').onclick = function () {
    var body = '<div style="display:flex;gap:18px;justify-content:center;padding:6px 0 2px">' +
      '<div style="text-align:center"><div class="qrbig" id="q1"></div><b style="display:block;margin-top:8px;font-size:14px">접수처 안내 QR</b>' +
      '<span style="font-size:13px;color:var(--ink-3)">' + UI.esc(Store.baseUrl().replace(/^https?:\/\//, '')) + '</span></div>' +
      '<div style="text-align:center"><div class="qrbig" id="q2"></div><b style="display:block;margin-top:8px;font-size:14px">스태프 접속 링크</b>' +
      '<span style="font-size:13px;color:var(--ink-3)">' + UI.esc((Store.baseUrl() + 'staff.html').replace(/^https?:\/\//, '')) + '</span></div></div>' +
      '<p class="m-note" style="text-align:center">화면을 캡처해 포스터·리플렛·태블릿에 붙이거나, 각 항목의 PNG 버튼으로 내려받으세요.</p>';
    var m = UI.modal({ title: '행사 QR 2종', body: body, wide: true, footer: '<button class="btn" data-close>닫기</button>' });
    m.footer.querySelector('[data-close]').onclick = m.close;
    $('q1').appendChild(UI.qrCanvas(Store.baseUrl(), 360));
    $('q2').appendChild(UI.qrCanvas(Store.baseUrl() + 'staff.html', 360));
  };

  $('regenBtn').onclick = function () {
    UI.confirm('개인 QR 패스의 서명 키를 새로 발급합니다.<br>이미 저장된 QR 패스는 다시 발급해야 인식됩니다.<br>진행할까요?',
      { ok: '재발급', danger: true }).then(function (ok) {
      if (!ok) return;
      Store.regenSecret();
      UI.toast('개인 QR 서명을 재발급했습니다', 'ok');
    });
  };

  /* ------------------------------------------------------------ account */
  function renderAccount() {
    var s = Store.session();
    $('acctId').textContent = s ? s.user : '—';
  }

  $('pwBtn').onclick = function () {
    var body = '<div class="fgrid two" style="padding:0">' +
      '<div class="f"><label>현재 비밀번호</label><input class="fin" type="password" id="pwCur"></div>' +
      '<div class="f"><label>새 비밀번호 (4자 이상)</label><input class="fin" type="password" id="pwNew"></div>' +
      '</div><div class="fgrid two" style="padding:12px 0 0">' +
      '<div class="f"><label>새 비밀번호 확인</label><input class="fin" type="password" id="pwNew2"></div></div>' +
      '<div class="statusline" id="pwMsg" style="display:none"></div>';
    var m = UI.modal({
      title: '비밀번호 변경', body: body,
      footer: '<button class="btn" data-close>취소</button><button class="btn lime2" id="pwSave">변경</button>'
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.footer.querySelector('#pwSave').onclick = function () {
      var msg = $('pwMsg');
      if ($('pwNew').value !== $('pwNew2').value) {
        msg.style.display = ''; msg.className = 'statusline'; msg.textContent = '새 비밀번호가 서로 다릅니다.';
        return;
      }
      var res = Store.setPassword($('pwCur').value, $('pwNew').value);
      if (!res.ok) {
        msg.style.display = ''; msg.className = 'statusline';
        msg.textContent = res.reason === 'wrong' ? '현재 비밀번호가 맞지 않습니다.' : '새 비밀번호는 4자 이상으로 정해 주세요.';
        return;
      }
      m.close();
      UI.toast('비밀번호를 변경했습니다', 'ok');
    };
  };

  $('logoutBtn').onclick = function () {
    UI.confirm('로그아웃하시겠습니까?', { ok: '로그아웃' }).then(function (ok) {
      if (!ok) return;
      Store.logout();
      location.href = 'staff.html';
    });
  };

  /* ------------------------------------------------------------ dispose */
  function renderDispose() {
    if (ev.disposeAt) $('disposeState').textContent = ev.disposeAt + ' 파기 예정';
  }
  $('disposeBtn').onclick = function () {
    var d = new Date();
    d.setDate(d.getDate() + 30);
    var at = d.getFullYear() + '-' + UI.pad(d.getMonth() + 1) + '-' + UI.pad(d.getDate());
    UI.confirm('참가자 개인정보를 <b>' + at + '</b>에 파기 예약합니다.<br>결과 엑셀 파일은 미리 내려받아 두세요.',
      { ok: '예약', danger: true }).then(function (ok) {
      if (!ok) return;
      Store.updateEvent(ev.id, { disposeAt: at });
      UI.toast(at + ' 파기 예약', 'ok');
      renderDispose();
    });
  };

  $('settingsOnly').onclick = function () {
    var e2 = Store.addEvent({
      name: ev.name + ' (다음 행사)', periodInput: '일정 추후 공지', place: ev.place,
      code: ev.code, copyFrom: ev.id
    });
    UI.toast('설정만 복제해 새 행사를 열었습니다', 'ok');
    renderAll();
    void e2;
  };

  /* ------------------------------------------------------------ mount */
  function renderAll() {
    ev = Store.cur();
    renderTop();
    renderStrip();
    renderBasic();
    renderFloors();
    renderTeams();
    renderGifts();
    renderGiftHost();
    renderData();
    renderQR();
    renderAccount();
    renderDispose();
  }

  document.addEventListener('store:change', function () {
    var before = ev.id;
    ev = Store.cur();
    if (before !== ev.id) { renderAll(); return; }
    renderTop(); renderStrip(); renderData();
  });

  renderAll();
})();
