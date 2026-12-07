/* 지난 주보 보기 — 주보 아카이브
   · archive/archive.json : 주차 목록
   · 상세는 그 주 주보(data/<주>.json)를 먼저 읽고, 없으면 archive/<주>.json 을 읽습니다.
   · 주보 한 장은 이번 주 주보와 같은 공통 코드(js/sections.js)로 그립니다.
     그래서 주일예배·알립니다·헌금·교회안내·청소년·UUPG·성경공부·교회비전·오시는 길이
     이번 주 주보와 같은 순서·같은 디자인으로 나오고, 그 주 내용만 달라집니다.
   · 옛 형식(예배순서·알립니다·섬김기만 있던 archive 파일)도 그대로 열립니다. */
(function () {
  'use strict';

  var CFG = window.CHURCH_CONFIG || {};
  var CHURCH = CFG.name || '우리 교회';
  var SEC = window.JuboSections || {};

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var S = { list: [], sort: 'desc', q: '', cur: null, data: null };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function getJSON(p) {
    return fetch(p, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  function toast(msg, ms) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, ms || 2200);
  }

  /* ── 목록 ── */
  function renderHero() {
    if (!S.list.length) return;
    var first = S.list[S.list.length - 1], last = S.list[0];
    $('#arSub').innerHTML = String(first.label).replace(/^\d{4}\.\s*/, '') + ' ~ ' + String(last.label).replace(/^\d{4}\.\s*/, '') +
      ' · <b>' + S.list.length + '주</b> 주보';
  }

  function filtered() {
    var q = S.q.trim();
    var rows = S.list.filter(function (r) {
      if (!q) return true;
      var hay = [r.label, r.day, r.issue, r.season, r.sermon, r.scripture].join(' ').toLowerCase();
      return hay.indexOf(q.toLowerCase()) >= 0;
    });
    rows.sort(function (a, b) { return S.sort === 'asc' ? a.week.localeCompare(b.week) : b.week.localeCompare(a.week); });
    return rows;
  }

  function card(r) {
    var d = r.week.split('-');
    return '<button type="button" class="ar-card" data-week="' + esc(r.week) + '">' +
      '<span class="dd"><b>' + d[1] + '.' + d[2] + '</b><span>' + esc(r.issue) + '</span></span>' +
      '<span class="bd">' +
        (r.season ? '<span class="tag season">' + esc(r.season) + '</span>' : '') +
        '<span class="tt">' + esc(r.sermon || '설교 제목 없음') + '</span>' +
        '<span class="sc">' + esc(r.scripture || '') + '</span>' +
        (r.uupg ? '<span class="uu">UUPG ' + esc(r.uupg) + '</span>' : '') +
      '</span>' +
      '<span class="go">열기 →</span>' +
      '</button>';
  }

  function renderList() {
    var rows = filtered();
    var box = $('#arList');
    if (!rows.length) {
      box.innerHTML = '<div class="ar-empty"><b>찾는 주보가 없습니다</b>' +
        (S.q ? '검색어를 지우거나 다른 날짜·주차로 찾아보세요.' : '아직 등록된 지난 주보가 없습니다.') + '</div>';
      return;
    }
    var html = '', curMonth = '';
    rows.forEach(function (r) {
      var m = Number(r.week.split('-')[1]);
      if (m !== curMonth) {
        if (curMonth !== '') html += '</div>';
        curMonth = m;
        var n = rows.filter(function (x) { return Number(x.week.split('-')[1]) === m; }).length;
        html += '<section class="ar-month"><h2>' + m + '월<span>' + n + '주 주보</span></h2><div class="ar-grid">';
      }
      html += card(r);
    });
    html += '</div>';
    box.innerHTML = html;
  }

  function bindList() {
    $('#arList').addEventListener('click', function (e) {
      var b = e.target.closest('.ar-card');
      if (b) open(b.getAttribute('data-week'));
    });
    $('#q').addEventListener('input', function (e) {
      S.q = e.target.value; renderList();
    });
    $$('.ar-sort button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.ar-sort button').forEach(function (x) { x.classList.toggle('on', x === b); });
        S.sort = b.getAttribute('data-sort');
        renderList();
      });
    });
  }

  /* ── 주보 한 장 ── */
  function dateLong(week) {
    var d = week.split('-');
    return d[0] + '년 ' + Number(d[1]) + '월 ' + Number(d[2]) + '일 주일';
  }

  /* 전체 스키마(이번 주 주보와 같은 구성)를 갖춘 주보인지 */
  function hasFull(d) {
    return !!(d && d.worship && d.order && d.order.groups && d.guide && d.guide.pastor &&
      d.notices && d.uupg && d.catechism && d.vision);
  }

  /* 그 주 주보: data/<주>.json → (없으면) archive/<주>.json */
  function loadWeek(week) {
    return getJSON('data/' + week + '.json').then(function (d) {
      if (hasFull(d)) return d;
      return getJSON('archive/' + week + '.json').then(function (a) {
        if (hasFull(a)) return a;
        return a || d || null;
      });
    });
  }

  function viewHead(r, d, withSermon) {
    var w = (d && d.worship) || {};
    var issue = (d && d.issue) || r.issue;
    var season = (d && d.season) || r.season;
    var pre = w.preacher || r.preacher || (CFG.pastor ? CFG.pastor + ' 목사' : '');
    var sermon = w.sermon || r.sermon || '';
    var scripture = w.scripture || r.scripture || '';
    return '<div class="v-head">' +
      '<p class="kicker"><b>주보</b><span>Web Bulletin</span></p>' +
      '<div class="v-date"><h2 id="vTitle">' + esc((d && d.dateLong) || dateLong(r.week)) + '</h2>' +
        '<span class="v-issue">' + esc(issue) + '</span>' +
        (season ? '<span class="v-season">' + esc(season) + '</span>' : '') +
      '</div>' +
      (withSermon ? '<div class="v-sermon"><span class="lb">오늘의 말씀</span>' +
        '<span class="s">' + esc(sermon) + '</span>' +
        '<span class="by">' + esc(scripture) + ' · ' + esc(pre) + '</span>' +
      '</div>' : '') +
    '</div>';
  }

  function viewFoot(r) {
    return '<div class="v-src">' +
      (r.post ? '<a class="pri" href="' + esc(r.post) + '" target="_blank" rel="noopener">원문 게시글 열기 ↗</a>' : '') +
      '<a href="./">이번 주 주보 보기</a>' +
      '<span>출처 · ' + esc(CHURCH) + ' 주보</span>' +
    '</div>';
  }

  /* ── ① 이번 주 주보와 같은 구성으로 그리기 ── */
  function renderFull(r, d) {
    if (SEC.applyConfig) SEC.applyConfig(d);
    if (!SEC.order) { renderLegacy(r, d); return; }
    var mo = SEC.mapOpts(d.guide.place, 'juboMap');
    $('#vBody').innerHTML =
      '<div class="v-top">' + viewHead(r, d, false) + '</div>' +
      '<div class="v-in">' +
        SEC.order(d) + SEC.notice(d) + SEC.guide(d) + SEC.uupg(d) + SEC.study(d) + SEC.vision(d) +
        SEC.location(mo) +
        viewFoot(r) +
      '</div>';
    SEC.initMap(mo);
  }

  /* ── ② 옛 형식(축소 스키마) 파일 — 그대로 열리게 남겨 둡니다 ── */
  function viewOrderOld(d) {
    if (!d.order || !d.order.length) return '';
    var rows = d.order.map(function (o) {
      var hi = /말씀|성경봉독/.test(o.t) ? ' class="hi"' : '';
      return '<tr' + hi + '><td class="k">' + esc(o.t) + '</td><td class="v">' + esc(o.v || '') + '</td></tr>';
    }).join('');
    return '<div class="v-sec"><h3>예배 순서<span>Order of Worship</span></h3>' +
      '<table class="v-ord"><tbody>' + rows + '</tbody></table></div>';
  }

  function viewNoticesOld(d) {
    if (!d.notices || !d.notices.length) return '';
    var marks = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
    var blocks = d.notices.map(function (b) {
      return '<div class="nblock"><h4>' + esc(b.h) + '</h4><ul class="nlist">' +
        b.items.map(function (t, i) {
          return '<li><span class="n">' + (marks[i] || (i + 1) + '.') + '</span><span class="tx">' + esc(t) + '</span></li>';
        }).join('') + '</ul></div>';
    }).join('');
    return '<div class="v-sec"><h3>알립니다<span>News &amp; Notices</span></h3><div class="v-notices">' + blocks + '</div></div>';
  }

  function viewDutyOld(d) {
    if (!d.duty) return '';
    var t = d.duty;
    var head = '<tr><th>날짜</th><th>대표기도</th><th>UUPG</th><th>중식</th><th>섬김이</th></tr>';
    var rows = (t.rows || []).map(function (r) {
      return '<tr><td class="dt">' + esc(r.d) + '일</td><td>' + esc(r.pg) + '</td><td>' + esc(r.uu) +
        '</td><td>' + esc(r.ml) + '</td><td>' + esc(r.sv) + '</td></tr>';
    }).join('');
    var rest = (t.rest || []).map(function (r) {
      return '<div class="kv"><span class="k">' + esc(r.k) + '</span><span class="v">' + esc(r.v) + '</span></div>';
    }).join('');
    if (!rows && !rest) return '';
    return '<div class="v-sec"><h3>' + esc(t.title || '섬김기 청지기') + '</h3>' +
      (rows ? '<table class="v-duty"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table>' : '') +
      (rest ? '<div class="v-rest">' + rest + '</div>' : '') + '</div>';
  }

  function viewScheduleOld(d) {
    if (!d.schedule || !d.schedule.length) return '';
    return '<div class="v-sec"><h3>담임목사 사역 스케줄</h3><ul class="v-sched">' +
      d.schedule.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></div>';
  }

  function viewServicesOld(d) {
    var cards = '';
    [['꿈이있는예배', d.dream], ['수요예배', d.wed]].forEach(function (pair) {
      var s = pair[1];
      if (!s || (!s.ref && !s.title && !s.song)) return;
      cards += '<div class="v-card2"><div class="bh">' + pair[0] + '</div><div class="bb">' +
        '<div class="kv"><span class="k">성경구절</span><span class="v">' + esc(s.ref || '-') + '</span></div>' +
        '<div class="kv"><span class="k">설교제목</span><span class="v">' + esc(s.title || '-') + '</span></div>' +
        '<div class="kv"><span class="k">결단찬양</span><span class="v">' + esc(s.song || '-') + '</span></div>' +
        '</div></div>';
    });
    if (!cards) return '';
    return '<div class="v-sec"><h3>주중 예배<span>Midweek</span></h3><div class="v-two">' + cards + '</div></div>';
  }

  function renderLegacy(r, d) {
    var extra = (d.extra && d.extra.length) ? '<p class="v-extra">' + esc(d.extra.join(' · ')) + '</p>' : '';
    $('#vBody').innerHTML =
      '<div class="v-top">' + viewHead(r, d, true) + '</div>' +
      '<div class="v-in">' + extra + viewOrderOld(d) + viewNoticesOld(d) + viewDutyOld(d) +
        viewScheduleOld(d) + viewServicesOld(d) + viewFoot(r) + '</div>';
  }

  function indexOf(week) {
    for (var i = 0; i < S.list.length; i++) if (S.list[i].week === week) return i;
    return -1;
  }

  function updateStep() {
    var i = indexOf(S.cur);
    $('#vPrev').disabled = i < 0 || i >= S.list.length - 1;   /* 더 오래된 주(목록 뒤) */
    $('#vNext').disabled = i <= 0;                              /* 더 최근 주(목록 앞) */
  }

  function open(week, push) {
    var r = null;
    for (var i = 0; i < S.list.length; i++) if (S.list[i].week === week) r = S.list[i];
    if (!r) { toast('그 주 주보를 찾지 못했습니다'); return; }
    S.cur = week;
    var v = $('#view');
    v.hidden = false;
    document.body.style.overflow = 'hidden';
    $('#vBody').innerHTML = '<div class="v-load">주보를 펼치는 중…</div>';
    v.scrollTop = 0;
    updateStep();
    if (push !== false) {
      try { history.replaceState(null, '', '#' + week); } catch (e) {}
    }
    loadWeek(week).then(function (d) {
      if (!d) { $('#vBody').innerHTML = '<div class="v-load">이 주 주보를 불러오지 못했습니다. 전화가 끊겼거나 처음 여는 주보이면 연결이 필요합니다.</div>'; return; }
      if (S.cur !== week) return;
      S.data = d;
      if (hasFull(d)) renderFull(r, d); else renderLegacy(r, d);
      document.title = r.label + ' 주보 · ' + CHURCH;
    });
  }

  function close() {
    $('#view').hidden = true;
    document.body.style.overflow = '';
    S.cur = null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    document.title = '지난 주보 · ' + CHURCH;
  }

  function step(dir) {
    var i = indexOf(S.cur);
    if (i < 0) return;
    var j = i + dir;
    if (j < 0 || j >= S.list.length) return;
    open(S.list[j].week);
  }

  function bindView() {
    $('#vBack').addEventListener('click', close);
    $('#vPrev').addEventListener('click', function () { step(1); });
    $('#vNext').addEventListener('click', function () { step(-1); });
    document.addEventListener('keydown', function (e) {
      if ($('#view').hidden) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    });
    /* 폰에서 좌우로 밀어 이전/다음 주 */
    var x0 = null, y0 = null;
    var body = $('#vBody');
    body.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      /* 지도를 끌어 옮기는 손짓은 주 이동으로 잡지 않습니다 */
      if (e.target && e.target.closest && e.target.closest('.map-wrap')) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    body.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) {
        if (dx < 0) step(-1); else step(1);   /* 왼쪽으로 밀면 다음(최신) 주 */
      }
      x0 = null; y0 = null;
    }, { passive: true });
  }

  /* ── 앱 설치 ── */
  var deferredPrompt = null;
  function bindInstall() {
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault(); deferredPrompt = e;
    });
    $('#installBtn').addEventListener('click', async function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        var r = await deferredPrompt.userChoice;
        deferredPrompt = null;
        toast(r.outcome === 'accepted' ? '설치를 시작합니다' : '설치를 취소했습니다');
        return;
      }
      var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      $('#installBody').innerHTML =
        '<p class="sheetx-hint" style="margin-top:0">홈 화면에 두고 주보 앱처럼 여시면, 지난 주보도 오프라인에서 열립니다.</p>' +
        (ios
          ? '<div class="install-step"><span class="n">1</span><span>Safari에서 이 화면을 연 뒤 아래 <b>공유</b> 버튼을 누릅니다.</span></div>' +
            '<div class="install-step"><span class="n">2</span><span><b>홈 화면에 추가</b>를 고릅니다.</span></div>' +
            '<div class="install-step"><span class="n">3</span><span>이름을 <b>웹주보</b>로 두고 <b>추가</b>를 누릅니다.</span></div>'
          : '<div class="install-step"><span class="n">1</span><span>Chrome에서 이 화면을 연 뒤 오른쪽 위 <b>⋮</b> 메뉴를 누릅니다.</span></div>' +
            '<div class="install-step"><span class="n">2</span><span><b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 고릅니다.</span></div>' +
            '<div class="install-step"><span class="n">3</span><span><b>설치</b>를 누르면 홈 화면에 <b>웹주보</b>가 생깁니다.</span></div>');
      $('#installSheet').classList.add('open');
    });
    $$('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { b.closest('.sheet-bd').classList.remove('open'); });
    });
    $$('.sheet-bd').forEach(function (b) {
      b.addEventListener('click', function (e) { if (e.target === b) b.classList.remove('open'); });
    });
  }

  async function boot() {
    bindInstall();
    bindList();
    bindView();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    var list = await getJSON('archive/archive.json');
    if (!list) {
      $('#arList').innerHTML = '<div class="ar-empty"><b>주보 목록을 불러오지 못했습니다</b>연결을 확인한 뒤 다시 열어 주세요.</div>';
      return;
    }
    S.list = list;
    renderHero();
    renderList();
    var wk = (location.hash || '').replace('#', '');
    if (wk && /^\d{4}-\d{2}-\d{2}$/.test(wk)) open(wk, false);
    /* 주소의 #날짜 가 바뀌면(링크·주소 직접 입력) 그 주 주보를 엽니다 */
    window.addEventListener('hashchange', function () {
      var w = (location.hash || '').replace('#', '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(w)) { if (S.cur !== w) open(w, false); }
      else if (S.cur) close();
    });
  }

  boot();
})();
