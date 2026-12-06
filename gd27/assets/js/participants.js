/* 참가자 명단 — 전체 조회·수정·취소 */
(function () {
  'use strict';
  var ev = Store.cur();
  var filter = 'all', query = '', page = 0, PAGE = 14;

  function $(id) { return document.getElementById(id); }

  UI.shell('participants');
  if (!Store.session()) return;

  function list() {
    var ps;
    if (filter === 'canceled') ps = (ev.participants || []).filter(function (p) { return p.canceled; });
    else ps = Store.active(ev);
    if (query) {
      var t = query.toLowerCase(), d = Store.digits(query);
      ps = ps.filter(function (p) {
        return p.name.toLowerCase().indexOf(t) >= 0 || p.regno.toLowerCase().indexOf(t) >= 0 ||
          (p.presbytery || '').toLowerCase().indexOf(t) >= 0 || (p.church || '').toLowerCase().indexOf(t) >= 0 ||
          (d && Store.digits(p.phone).indexOf(d) >= 0);
      });
    }
    if (filter === 'in') ps = ps.filter(function (p) { return !!p.attendedAt; });
    if (filter === 'out') ps = ps.filter(function (p) { return !p.attendedAt; });
    if (filter === 'noroom') ps = ps.filter(function (p) { return !p.room; });
    if (filter === 'nogift') ps = ps.filter(function (p) { return !p.gifts || !Object.keys(p.gifts).length; });
    ps.sort(function (a, b) { return a.regno < b.regno ? -1 : 1; });
    return ps;
  }

  function renderKpis() {
    var c = Store.counts(ev);
    $('kpis').innerHTML =
      card('users', '전체 신청', c.total, '명', '취소 ' + c.canceled + '명') +
      card('check', '출석', c.attended, '명', c.rate + '%') +
      card('gift', '배부 완료', c.gifted, '명', '미배부 ' + (c.total - c.gifted) + '명') +
      card('bed', '객실 배정', c.roomed, '명', '미배정 ' + c.unassigned + '명');
    function card(icon, label, val, unit, foot) {
      return '<div class="kpi"><p class="k"><svg class="ic"><use href="#i-' + icon + '"/></svg>' + label + '</p>' +
        '<p class="v"><b>' + val + '</b><span>' + unit + '</span></p><p class="f">' + foot + '</p></div>';
    }
  }

  function renderFilters() {
    var c = Store.counts(ev);
    var map = { all: c.total, in: c.attended, out: c.notAttended, noroom: c.unassigned, nogift: c.total - c.gifted, canceled: c.canceled };
    Array.prototype.forEach.call($('filters').children, function (b) {
      b.classList.toggle('on', b.dataset.f === filter);
      b.querySelector('em').textContent = map[b.dataset.f];
    });
  }

  function renderRows() {
    var ps = list();
    var pages = Math.max(1, Math.ceil(ps.length / PAGE));
    if (page >= pages) page = pages - 1;
    var slice = ps.slice(page * PAGE, page * PAGE + PAGE);
    var tb = $('rows');
    tb.innerHTML = slice.length ? '' : '<tr><td colspan="7"><div class="empty"><b>해당하는 참가자가 없습니다</b>검색어나 필터를 바꿔 보세요.</div></td></tr>';
    slice.forEach(function (p) {
      var tr = document.createElement('tr');
      if (p.canceled) tr.style.opacity = '.55';
      var marks = (p.attendedAt ? '<span class="tag ok">출석 ' + UI.fmtTime(p.attendedAt) + '</span>' : '<span class="tag no">미출석</span>') +
        (p.gifts && Object.keys(p.gifts).length ? '<span class="tag ok">배부</span>' : '<span class="tag no">배부 전</span>') +
        (p.key && p.key.at ? '<span class="tag key">카드키</span>' : '');
      tr.innerHTML =
        '<td><span class="nm">' + UI.esc(p.name) + (p.canceled ? ' (취소)' : '') + '</span><span class="ch">' + UI.esc((p.presbytery || '') + ' · ' + (p.church || '')) + '</span></td>' +
        '<td class="mono">' + UI.esc(UI.fmtPhone(p.phone)) + '</td>' +
        '<td class="mono">' + UI.esc(p.regno) + '</td>' +
        '<td>' + UI.esc(Store.teamName(ev, p.team)) + '</td>' +
        '<td>' + (p.room ? '<span class="tag room">' + UI.esc(Store.roomLabel(p.room, ev)) + '</span>' : '<span class="tag no">미배정</span>') + '</td>' +
        '<td><div style="display:flex;gap:3px;flex-wrap:wrap;max-width:190px">' + marks + '</div></td>' +
        '<td style="white-space:nowrap">' +
        '<button class="btn sm" data-edit="' + p.id + '">수정</button> ' +
        (p.canceled ? '' : '<button class="btn sm" data-cancel="' + p.id + '">취소</button>') + '</td>';
      tb.appendChild(tr);
    });
    $('range').textContent = ps.length ? (page * PAGE + 1) + '–' + Math.min(ps.length, (page + 1) * PAGE) + ' / ' + ps.length + '명' : '0명';
    var pag = $('pag');
    if (pages <= 1) { pag.innerHTML = ''; return; }
    pag.innerHTML = '<button data-p="prev"' + (page === 0 ? ' disabled' : '') + '>이전</button>' +
      '<span class="info">' + (page + 1) + ' / ' + pages + '</span>' +
      '<button data-p="next"' + (page === pages - 1 ? ' disabled' : '') + '>다음</button>';
    pag.querySelector('[data-p="prev"]').onclick = function () { page--; renderRows(); };
    pag.querySelector('[data-p="next"]').onclick = function () { page++; renderRows(); };
  }

  $('rows').addEventListener('click', function (e) {
    var ed = e.target.closest('[data-edit]');
    var cc = e.target.closest('[data-cancel]');
    if (ed) openEdit(ed.dataset.edit);
    if (cc) {
      var p = Store.part(cc.dataset.cancel, ev);
      UI.confirm('<b>' + UI.esc(p.name) + '</b>(' + p.regno + ') 등록을 취소하시겠습니까?<br>명단에서 빠지고 개인정보는 파기 대상이 됩니다.',
        { ok: '등록 취소', danger: true }).then(function (ok) {
        if (!ok) return;
        Store.cancelParticipant(p.id);
        UI.toast('등록을 취소했습니다');
        render();
      });
    }
  });

  function openEdit(pid) {
    var p = Store.part(pid, ev);
    var body = '<div class="fgrid three" style="padding:0">' +
      inp('이름', 'edName', p.name) +
      '<div class="f"><label>직분</label><select class="fin" id="edRole">' +
      ['전도사', '강도사', '목사'].map(function (r) { return '<option' + (p.role === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') +
      '</select></div>' +
      inp('연락처', 'edPhone', UI.fmtPhone(p.phone)) + '</div>' +
      '<div class="fgrid two" style="padding:12px 0 0">' + inp('노회', 'edPres', p.presbytery || '') + inp('교회', 'edChurch', p.church || '') + '</div>' +
      '<div class="fgrid three" style="padding:12px 0 0">' +
      '<div class="f"><label>성별</label><select class="fin" id="edGender">' +
      ['', '남', '여'].map(function (g) { return '<option value="' + g + '"' + (p.gender === g ? ' selected' : '') + '>' + (g || '선택 안 함') + '</option>'; }).join('') +
      '</select></div>' +
      inp('생년', 'edBirth', p.birth || '') +
      '<div class="f"><label>조</label><input class="fin" id="edTeam" inputmode="numeric" value="' + p.team + '"></div></div>' +
      '<div class="f" style="margin-top:12px"><label>비고 (현장 메모)</label><textarea class="fin" id="edMemo">' + UI.esc(p.memo || '') + '</textarea></div>' +
      '<p class="m-note">등록번호는 바꿀 수 없습니다 · ' + p.regno + '</p>';
    var m = UI.modal({
      title: '신청 정보 수정', body: body, wide: true,
      footer: '<button class="btn" data-close>취소</button><button class="btn lime2" id="edSave">저장</button>'
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    UI.hyphens($('edPhone'));
    m.footer.querySelector('#edSave').onclick = function () {
      var name = $('edName').value.trim();
      if (!name) { UI.toast('이름을 입력해 주세요', 'warn'); return; }
      Store.updateParticipant(p.id, {
        name: name, role: $('edRole').value, phone: $('edPhone').value.trim(),
        presbytery: $('edPres').value.trim(), church: $('edChurch').value.trim(),
        gender: $('edGender').value, birth: $('edBirth').value.trim(),
        team: parseInt($('edTeam').value, 10) || p.team,
        memo: $('edMemo').value.trim()
      });
      m.close();
      UI.toast('저장했습니다', 'ok');
      render();
    };
  }
  function inp(label, id, value) {
    return '<div class="f"><label for="' + id + '">' + label + '</label><input class="fin" id="' + id + '" value="' + UI.esc(value) + '"></div>';
  }

  $('addBtn').onclick = function () {
    var body = '<div class="fgrid three" style="padding:0">' +
      '<div class="f"><label>이름</label><input class="fin" id="nName"></div>' +
      '<div class="f"><label>직분</label><select class="fin" id="nRole"><option>전도사</option><option>강도사</option><option>목사</option></select></div>' +
      '<div class="f"><label>연락처</label><input class="fin" id="nPhone" inputmode="numeric"></div></div>' +
      '<div class="fgrid two" style="padding:12px 0 0"><div class="f"><label>노회</label><input class="fin" id="nPres"></div>' +
      '<div class="f"><label>교회</label><input class="fin" id="nChurch"></div></div>' +
      '<p class="m-note">출석 처리는 접수팀 화면에서 합니다.</p>';
    var m = UI.modal({
      title: '명단 추가', body: body, wide: true,
      footer: '<button class="btn" data-close>취소</button><button class="btn lime2" id="nSave">추가</button>'
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    UI.hyphens($('nPhone'));
    m.footer.querySelector('#nSave').onclick = function () {
      var res = Store.addParticipant({
        name: $('nName').value.trim(), role: $('nRole').value,
        phone: $('nPhone').value.trim(), presbytery: $('nPres').value.trim(), church: $('nChurch').value.trim()
      });
      if (!res.ok) { UI.toast(res.reason === 'dupphone' ? '이미 등록된 번호입니다' : '이름을 입력해 주세요', 'warn'); return; }
      m.close();
      UI.toast(res.p.name + ' · ' + res.p.regno + ' 추가', 'ok');
      render();
    };
  };

  $('dlBtn').onclick = function () {
    var rows = Store.rows('all', ev);
    if (!rows.length) { UI.toast('내려받을 데이터가 없습니다', 'warn'); return; }
    var title = (ev.name || ev.code) + (ev.place ? ' · ' + ev.place : '');
    var sheet = UI.sheetOf(rows, '참가자 명단');
    sheet.title = title + ' · 참가자 ' + rows.length + '명';
    sheet.dateColumns = sheet.header.map(function (h, i) { return /일시|시각|일자/.test(h) ? i : -1; }).filter(function (i) { return i >= 0; });
    UI.xlsx(ev.code + '_참가자명단_' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '.xlsx', [sheet]);
    UI.toast('참가자 명단을 엑셀 파일로 내려받았습니다', 'ok');
  };

  $('q').addEventListener('input', UI.debounce(function () { query = this.value.trim(); page = 0; renderRows(); }, 150));
  $('filters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]');
    if (!b) return;
    filter = b.dataset.f; page = 0; renderFilters(); renderRows();
  });

  function render() {
    ev = Store.cur();
    $('evLabel').textContent = ev.name;
    renderKpis(); renderFilters(); renderRows();
  }
  document.addEventListener('store:change', render);
  render();
})();
