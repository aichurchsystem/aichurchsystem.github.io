/* 조 편성 */
(function () {
  'use strict';
  var ev = Store.cur();
  var query = '';

  function $(id) { return document.getElementById(id); }

  UI.shell('teams');
  if (!Store.session()) return;

  function renderStats() {
    var c = Store.counts(ev);
    var ts = Store.teams(ev);
    var size = (ev.teamRule && ev.teamRule.size) || 8;
    $('teamSummary').textContent = ts.length + '조 · ' + c.total + '명';
    $('ruleTag').textContent = '조당 ' + size + '명 기준';
    $('stats').innerHTML =
      '<div class="stat"><p class="k"><svg class="ic"><use href="#i-layers"/></svg>조</p><p class="v"><b>' + ts.length + '</b><span>조</span></p><p class="f">조당 ' + size + '명 기준</p></div>' +
      '<div class="stat"><p class="k"><svg class="ic"><use href="#i-users"/></svg>참가자</p><p class="v"><b>' + c.total + '</b><span>명</span></p><p class="f">출석 ' + c.attended + '명</p></div>' +
      '<div class="stat"><p class="k"><svg class="ic"><use href="#i-star"/></svg>조장</p><p class="v"><b>' + Store.active(ev).filter(function (p) { return p.leader; }).length + '</b><span>명</span></p><p class="f">이름을 눌러 지정</p></div>' +
      '<div class="stat"><p class="k"><svg class="ic"><use href="#i-building"/></svg>노회</p><p class="v"><b>' + new Set(Store.active(ev).map(function (p) { return p.presbytery; })).size + '</b><span>개</span></p><p class="f">같은 노회가 몰리지 않게 섞기</p></div>';
  }

  function renderGrid() {
    var ts = Store.teams(ev);
    var q = query.trim();
    var shown = q ? ts.map(function (t) {
      return { no: t.no, label: t.label, members: t.members.filter(function (m) { return m.name.indexOf(q) >= 0; }) };
    }).filter(function (t) { return t.members.length; }) : ts;

    $('listMeta').textContent = shown.length + '조 표시 · ' + Store.active(ev).length + '명';
    var grid = $('grid');
    if (!shown.length) {
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>조 편성 정보가 없습니다</b>명단을 올린 뒤 자동 조 편성을 실행하세요.</div>';
      return;
    }
    grid.innerHTML = shown.map(function (t) {
      var lead = t.members.filter(function (m) { return m.leader; })[0];
      return '<div class="tcard"><div class="th"><b>' + UI.esc(t.label) + '</b>' +
        '<span class="n">' + t.members.length + '명</span></div>' +
        '<div class="tb">' + t.members.map(function (m) {
          return '<span class="mem' + (m.leader ? ' lead' : '') + '" data-p="' + m.id + '" title="눌러서 조장 지정">' +
            (m.leader ? '<svg><use href="#i-star"/></svg>' : '') + UI.esc(m.name) + '</span>';
        }).join('') + '</div></div>';
    }).join('');

    grid.onclick = function (e) {
      var mem = e.target.closest('[data-p]');
      if (!mem) return;
      var p = Store.part(mem.dataset.p, ev);
      UI.confirm('<b>' + UI.esc(p.name) + '</b> 님을 ' + Store.teamName(ev, p.team) + ' 조장으로 지정할까요?', { ok: '조장 지정' }).then(function (ok) {
        if (!ok) return;
        Store.setLeader(p.id);
        UI.toast(p.name + ' 조장 지정', 'ok');
      });
    };
  }

  $('autoBtn').onclick = function () {
    var n = Store.active(ev).length;
    if (!n) { UI.toast('명단이 없습니다', 'warn'); return; }
    UI.confirm('참가자 <b>' + n + '명</b>을 같은 노회·교회가 몰리지 않게 다시 조 편성합니다.<br>기존 조 편성이 바뀝니다.', { ok: '자동 조 편성' }).then(function (ok) {
      if (!ok) return;
      Store.autoTeams();
      UI.toast('자동 조 편성을 마쳤습니다', 'ok');
    });
  };

  $('namesBtn').onclick = function () {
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
      render();
    };
  };

  $('q').addEventListener('input', UI.debounce(function () { query = this.value; renderGrid(); }, 150));

  function render() {
    ev = Store.cur();
    renderStats(); renderGrid();
  }
  document.addEventListener('store:change', render);
  render();
})();
