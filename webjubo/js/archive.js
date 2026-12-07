/* 지난 주보 보기 — 2026년 주보 아카이브
   · archive/archive.json : 주차 목록
   · 상세는 그 주 주보(data/<주>.json)를 먼저 읽고, 없으면 archive/<주>.json 을 읽습니다.
   · 주보 한 장은 이번 주 주보와 같은 공통 코드(js/sections.js)로 그립니다.
     그래서 주일예배·알립니다·교회안내·UUPG·성경공부·교회비전·오시는 길이
     이번 주 주보와 같은 순서·같은 디자인으로 나오고, 그 주 내용만 달라집니다.
   · 옛 형식(예배순서·알립니다·섬김기만 있던 archive 파일)도 파일에 든 값만으로
     같은 디자인으로 열립니다. 없는 칸은 만들지 않고 감춥니다. */
(function () {
  'use strict';

  var SEC = window.JuboSections || {};

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var S = { list: [], sort: 'desc', q: '', cur: null, data: null, dataWeeks: [] };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) {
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
    $('#arSub').innerHTML = String(first.label).replace(/^2026\. /, '') + ' ~ ' + String(last.label).replace(/^2026\. /, '') +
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

  /* 이번 주 주보와 같은 21칸 구성(예배·알립니다·교회안내·UUPG·성경공부·교회비전)을 갖췄는지 */
  function hasFull(d) {
    return !!(d && d.worship && d.order && d.order.groups && d.order.groups.length &&
      d.guide && d.notices && d.notices.length);
  }

  /* 그 주 주보: data/<주>.json → (없으면) archive/<주>.json
     · data/index.json 에 있는 주만 data 폴더를 먼저 조회해, 없는 파일을 404로 찌르지 않습니다. */
  function loadWeek(week) {
    if (S.dataWeeks.indexOf(week) >= 0) {
      return getJSON('data/' + week + '.json').then(function (d) {
        if (hasFull(d)) return d;
        return getJSON('archive/' + week + '.json').then(function (a) {
          if (hasFull(a)) return a;
          return a || d || null;
        });
      });
    }
    return getJSON('archive/' + week + '.json').then(function (a) {
      if (a) return a;
      return getJSON('data/' + week + '.json');
    });
  }

  function viewHead(r, d) {
    var issue = (d && d.issue) || r.issue;
    var season = (d && d.season) || r.season;
    return '<div class="v-head">' +
      '<p class="kicker"><b>주보</b><span>Web Bulletin</span></p>' +
      '<div class="v-date"><h2 id="vTitle">' + esc((d && d.dateLong) || dateLong(r.week)) + '</h2>' +
        '<span class="v-issue">' + esc(issue) + '</span>' +
        (season ? '<span class="v-season">' + esc(season) + '</span>' : '') +
      '</div>' +
    '</div>';
  }

  function viewFoot(r) {
    return '<div class="v-src">' +
      (r.post ? '<a class="pri" href="' + esc(r.post) + '" target="_blank" rel="noopener">원문 게시글 열기 ↗</a>' : '') +
      '<a href="./">이번 주 주보 보기</a>' +
      '<span>출처 · 글로벌비전교회 주보 자료실</span>' +
    '</div>';
  }

  /* ① 이번 주 주보와 같은 구성 */
  function renderFull(r, d) {
    var mo = SEC.mapOpts(d.guide.place, 'juboMap');
    $('#vBody').innerHTML =
      '<div class="v-top">' + viewHead(r, d) + '</div>' +
      '<div class="v-in">' +
        SEC.order(d) + SEC.notice(d) + SEC.guide(d) + SEC.uupg(d) + SEC.study(d) + SEC.vision(d) +
        SEC.location(mo) +
        viewFoot(r) +
      '</div>';
    SEC.initMap(mo);
  }

  /* ② 옛 형식(축소 스키마) — 같은 디자인 부품으로, 파일에 든 값만 */
  function renderLegacy(r, d) {
    $('#vBody').innerHTML =
      '<div class="v-top">' + viewHead(r, d) + '</div>' +
      '<div class="v-in">' + SEC.legacy(d) + viewFoot(r) + '</div>';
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
      document.title = r.label + ' 주보 · 글로벌비전교회';
    });
  }

  function close() {
    $('#view').hidden = true;
    document.body.style.overflow = '';
    S.cur = null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    document.title = '지난 주보 · 2026 · 글로벌비전교회';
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
    var idx = await getJSON('data/index.json');
    S.dataWeeks = (idx && idx.weeks) || [];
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
