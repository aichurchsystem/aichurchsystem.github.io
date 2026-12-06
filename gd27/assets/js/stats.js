/* 통계 */
(function () {
  'use strict';
  var ev = Store.cur();
  function $(id) { return document.getElementById(id); }

  UI.shell('stats');
  if (!Store.session()) return;

  function bars(el, rows, unit) {
    if (!rows.length) { el.innerHTML = '<p class="cap">데이터가 없습니다</p>'; return; }
    var max = Math.max.apply(null, rows.map(function (r) { return r.n; }));
    el.innerHTML = rows.map(function (r) {
      return '<div class="hbar"><span class="t">' + UI.esc(r.label) + '</span>' +
        '<span class="tr"><i style="width:' + Math.round((r.n / max) * 100) + '%"></i></span>' +
        '<span class="n">' + r.n + unit + '</span></div>';
    }).join('');
  }

  function render() {
    ev = Store.cur();
    var c = Store.counts(ev);
    var st = Store.stats(ev);
    $('evLabel').textContent = ev.name;

    $('stats').innerHTML =
      '<div class="stat"><p class="k"><svg class="ic"><use href="#i-check"/></svg>출석률</p><p class="v"><b>' + c.rate + '</b><span>%</span></p><p class="f">' + c.attended + ' / ' + c.total + '명</p></div>' +
      '<div class="stat"><p class="k"><svg class="ic"><use href="#i-bed"/></svg>객실 사용</p><p class="v"><b>' + c.roomsUsed + '</b><span>/ ' + c.rooms + '실</span></p><p class="f">만실 <b>' + c.roomsFull + '</b>실 · 정원 ' + c.capacity + '석</p></div>' +
      '<div class="stat"><p class="k"><svg class="ic"><use href="#i-gift"/></svg>배부율</p><p class="v"><b>' + c.giftRate + '</b><span>%</span></p><p class="f">' + c.gifted + ' / ' + c.total + '명</p></div>' +
      '<div class="stat"><p class="k"><svg class="ic"><use href="#i-key"/></svg>카드키 지급</p><p class="v"><b>' + c.keyed + '</b><span>명</span></p><p class="f">배정 ' + c.roomed + '명 중</p></div>';

    bars($('hours'), st.hours, '명');
    $('hourMeta').textContent = st.hours.length ? '첫 출석 ' + st.hours[0].label + ' · 최근 ' + st.hours[st.hours.length - 1].label : '기록 없음';
    bars($('pres'), st.pres, '명');
    $('presMeta').textContent = st.pres.length + '개 노회';

    var roomRate = c.rooms ? Math.round((c.roomsUsed / c.rooms) * 100) : 0;
    var seatRate = c.capacity ? Math.round((c.roomed / c.capacity) * 100) : 0;
    $('rates').innerHTML =
      rateRow('객실 사용률', roomRate, c.roomsUsed + ' / ' + c.rooms + '실') +
      rateRow('객실 정원 충족', seatRate, c.roomed + ' / ' + c.capacity + '석') +
      rateRow('배부 지급률', c.giftRate, c.gifted + ' / ' + c.total + '명') +
      rateRow('카드키 지급률', c.roomed ? Math.round((c.keyed / c.roomed) * 100) : 0, c.keyed + ' / ' + c.roomed + '명');
    function rateRow(label, pct, sub) {
      return '<div class="r"><b style="width:118px">' + label + '</b><span style="flex:1"><span class="tr" style="display:block;height:10px;background:var(--line-2);border-radius:5px;overflow:hidden"><i style="display:block;height:100%;width:' + pct + '%;background:linear-gradient(90deg,var(--lime-d),var(--lime))"></i></span></span>' +
        '<span class="n">' + pct + '% <span style="color:var(--ink-3);font-weight:600">' + sub + '</span></span></div>';
    }

    var logs = (ev.logs || []).map(function (l) {
      var p = Store.part(l.pid, ev);
      return { at: l.at, action: l.action, name: p ? p.name : '', by: l.by || '', to: l.to || '' };
    });
    var seen = {};
    logs.forEach(function (l) { if (l.name) seen[l.action + '|' + l.name] = 1; });
    var derived = [];
    Store.active(ev).forEach(function (p) {
      if (p.attendedAt && !seen['출석|' + p.name]) derived.push({ at: p.attendedAt, action: '출석', name: p.name, by: '', to: Store.teamName(ev, p.team) });
      if (p.key && p.key.at && !seen['카드키 수령|' + p.name]) derived.push({ at: p.key.at, action: '카드키 수령', name: p.name, by: p.key.by || '', to: Store.roomLabel(p.room, ev) });
      var gk = p.gifts ? Object.keys(p.gifts) : [];
      if (gk.length && !seen['배부|' + p.name]) {
        var g = p.gifts[gk[0]];
        derived.push({ at: g.at, action: '배부', name: p.name, by: g.by || '', to: '' });
      }
    });
    var feed = logs.concat(derived).sort(function (a, b) { return (a.at || '') < (b.at || '') ? 1 : -1; }).slice(0, 12);
    $('logs').innerHTML = feed.length ? feed.map(function (l) {
      return '<li><span class="nm">' + UI.esc(l.action) + (l.name ? ' · ' + UI.esc(l.name) : '') +
        '<span class="meta">' + UI.esc(l.by || '') + (l.to ? (l.by ? ' · ' : '') + UI.esc(l.to) : '') + '</span></span>' +
        '<span class="tm">' + (l.at || '').slice(11, 16) + '</span></li>';
    }).join('') : '<li><div class="empty" style="padding:22px">아직 기록이 없습니다</div></li>';
  }

  $('dlBtn').onclick = function () {
    var rows = Store.rows('all', ev);
    if (!rows.length) { UI.toast('내려받을 데이터가 없습니다', 'warn'); return; }
    var c = Store.counts(ev);
    var title = (ev.name || ev.code) + (ev.place ? ' · ' + ev.place : '');
    var sheet = UI.sheetOf(rows, '전체 결과');
    sheet.title = title + ' · 전체 결과 ' + c.total + '명';
    sheet.dateColumns = sheet.header.map(function (h, i) { return /일시|시각|일자/.test(h) ? i : -1; }).filter(function (i) { return i >= 0; });
    UI.xlsx(ev.code + '_전체결과_' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '.xlsx', [
      {
        name: '요약',
        header: ['항목', '값'],
        rows: [
          ['행사', title],
          ['행사 코드', ev.code],
          ['등록 인원', c.total],
          ['출석', c.attended],
          ['출석률', (c.rate || 0) + '%'],
          ['배부', c.gifted],
          ['카드키 수령', c.keyed],
          ['객실 사용', c.roomsUsed + ' / ' + c.rooms + '실'],
          ['저장 시각', UI.stampText()]
        ],
        widths: [16, 40]
      },
      sheet
    ]);
    UI.toast('전체 결과를 엑셀 파일로 내려받았습니다', 'ok');
  };

  document.addEventListener('store:change', render);
  render();
})();
