/* 지난 주보 보기 — 글로벌비전교회 주보 자료실 전체(2016~ )
   · archive/archive.json : 주차 목록 (연도·주차·설교·본문·UUPG·원문 주소)
   · 상세는 그 주 주보(data/<주>.json)를 먼저 읽고, 없으면 archive/<주>.json 을 읽습니다.
   · 주보 한 장은 이번 주 주보와 같은 공통 코드(js/sections.js)로 그립니다.
   · 원문 본문을 아직 옮기지 않은 주(full=false)는 목록에 있는 말씀·원문 링크만으로
     같은 머리 디자인으로 보여 주고, 없는 내용은 만들지 않습니다.
   · 연도 탭은 그 해 주보만, 찾기(#q)는 해를 넘겨 전체에서 찾습니다. */
(function () {
  'use strict';

  var SEC = window.JuboSections || {};

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var S = { list: [], sort: 'desc', q: '', cur: null, data: null, dataWeeks: [], year: 'all' };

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

  /* ── 연도 ── */
  function yearOf(r) { return Number(r.year || String(r.week).slice(0, 4)); }

  function yearCounts() {
    var c = {};
    S.list.forEach(function (r) { var y = yearOf(r); c[y] = (c[y] || 0) + 1; });
    return c;
  }

  function renderYears() {
    var box = $('#arYears');
    if (!box) return;
    var c = yearCounts();
    var years = Object.keys(c).map(Number).sort(function (a, b) { return b - a; });
    var html = '<button type="button" data-year="all" role="tab" aria-selected="' + (S.year === 'all') + '"' +
      (S.year === 'all' ? ' class="on"' : '') + '>전체<span class="n">' + S.list.length + '</span></button>';
    html += years.map(function (y) {
      var on = String(S.year) === String(y);
      return '<button type="button" data-year="' + y + '" role="tab" aria-selected="' + on + '"' +
        (on ? ' class="on"' : '') + '>' + y + '<span class="n">' + c[y] + '</span></button>';
    }).join('');
    box.innerHTML = html;
  }

  function setYear(y, push) {
    S.year = y;
    renderYears();
    renderList();
    if (push !== false) writeUrl();
  }

  /* ── 목록 ── */
  function renderHero() {
    if (!S.list.length) return;
    var first = S.list[S.list.length - 1], last = S.list[0];
    var y1 = yearOf(first), y2 = yearOf(last);
    var box = $('#arSub');
    if (box) box.innerHTML = (y1 === y2 ? y1 + '년 ' : y1 + '~' + y2 + ' · ') +
      '<b>' + S.list.length + '주</b> 주보 · ' +
      String(first.label).replace(/\s/g, '') + ' ~ ' + String(last.label).replace(/\s/g, '');
    var kick = $('.ar-hero .kicker span');
    if (kick) kick.textContent = (y1 === y2 ? y1 : y1 + '–' + y2) + ' Archive';
    var h1 = $('.ar-hero h1');
    if (h1) h1.textContent = '주보 전체 보기';
    document.title = '지난 주보 · ' + (y1 === y2 ? y1 : y1 + '–' + y2) + ' · 글로벌비전교회';
  }

  function searchText(r) {
    return [r.label, r.day, r.year, r.issue, r.season, r.sermon, r.scripture, r.uupg]
      .join(' ').toLowerCase();
  }

  function filtered() {
    var q = S.q.trim().toLowerCase();
    var rows = S.list;
    if (q) {
      rows = rows.filter(function (r) { return searchText(r).indexOf(q) >= 0; });
    } else if (S.year !== 'all') {
      rows = rows.filter(function (r) { return yearOf(r) === Number(S.year); });
    }
    rows = rows.slice().sort(function (a, b) {
      return S.sort === 'asc' ? a.week.localeCompare(b.week) : b.week.localeCompare(a.week);
    });
    return rows;
  }

  /* 지금 목록이 여러 해에 걸쳐 있는가 (카드에 연도 표시) */
  function spansYears(rows) {
    var ys = {};
    rows.forEach(function (r) { ys[yearOf(r)] = 1; });
    return Object.keys(ys).length > 1;
  }

  function card(r, multi) {
    var d = r.week.split('-');
    var y = yearOf(r);
    return '<button type="button" class="ar-card" data-week="' + esc(r.week) + '">' +
      '<span class="dd"><b>' + d[1] + '.' + d[2] + '</b><span>' + esc(r.issue || '') + '</span></span>' +
      '<span class="bd">' +
        (multi ? '<span class="tag yr">' + y + '</span>' : '') +
        (r.season ? '<span class="tag season">' + esc(r.season) + '</span>' : '') +
        '<span class="tt' + (r.sermon ? '' : ' mute') + '">' + esc(r.sermon || '본문 준비 중') + '</span>' +
        '<span class="sc">' + esc(r.scripture || '') + '</span>' +
        (r.uupg ? '<span class="uu">UUPG ' + esc(String(r.uupg).replace(/^UUPG\s*/, '')) + '</span>' : '') +
      '</span>' +
      '<span class="go">열기 →</span>' +
      '</button>';
  }

  function renderList() {
    var rows = filtered();
    var box = $('#arList');
    var cnt = $('#arCount');
    var q = S.q.trim();

    if (cnt) {
      if (q) cnt.innerHTML = '‘<b>' + esc(q) + '</b>’ 검색 <b>' + rows.length + '</b>주 · 전체 연도';
      else if (S.year === 'all') cnt.innerHTML = '전체 <b>' + rows.length + '</b>주';
      else cnt.innerHTML = '<b>' + S.year + '년</b> <b>' + rows.length + '</b>주';
    }

    if (!rows.length) {
      box.innerHTML = '<div class="ar-empty"><b>찾는 주보가 없습니다</b>' +
        (q ? '다른 날짜·주차·설교 제목·본문으로 찾아보시거나, 검색어를 지우고 연도를 골라 보세요.'
           : '아직 등록된 지난 주보가 없습니다.') + '</div>';
      return;
    }

    var multi = spansYears(rows);
    var html = '', curKey = '';
    rows.forEach(function (r) {
      var y = yearOf(r);
      var key = y + '-' + Number(r.week.split('-')[1]);
      if (key !== curKey) {
        if (curKey !== '') html += '</div>';
        curKey = key;
        var n = rows.filter(function (x) {
          return yearOf(x) === y && Number(x.week.split('-')[1]) === Number(r.week.split('-')[1]);
        }).length;
        var title = (multi || S.year === 'all' || q) ? y + '년 ' + Number(r.week.split('-')[1]) + '월'
                                                    : Number(r.week.split('-')[1]) + '월';
        html += '<section class="ar-month"><h2>' + title + '<span>주보 ' + n + '건</span></h2><div class="ar-grid">';
      }
      html += card(r, multi);
    });
    html += '</div>';
    box.innerHTML = html;
  }

  function bindList() {
    $('#arList').addEventListener('click', function (e) {
      var b = e.target.closest('.ar-card');
      if (b) open(b.getAttribute('data-week'));
    });
    $('#arYears').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-year]');
      if (!b) return;
      var v = b.getAttribute('data-year');
      setYear(v === 'all' ? 'all' : Number(v));
    });
    var q = $('#q');
    q.addEventListener('input', function (e) {
      S.q = e.target.value;
      renderList();
    });
    q.addEventListener('search', function (e) {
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

  /* ── 주소(#날짜 · ?y=연도) ── */
  function writeUrl(week) {
    var parts = [];
    if (S.year !== 'all') parts.push('y=' + S.year);
    var qs = parts.length ? '?' + parts.join('&') : '';
    var hash = week ? '#' + week : (S.cur ? '#' + S.cur : '');
    try { history.replaceState(null, '', location.pathname + qs + hash); } catch (e) {}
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

  /* ② 원문 본문을 아직 옮기지 않은 주 — 목록에 있는 값만, 같은 머리 디자인으로 */
  function renderInfo(r) {
    var worship = { en: 'Order of Worship', sermon: r.sermon || '', scripture: r.scripture || '', preacher: r.sermon ? '박재용 목사' : '' };
    var uupg = r.uupg ? { band: 'UUPG를 위한 기도', title: r.uupg } : null;
    $('#vBody').innerHTML =
      '<div class="v-top">' + viewHead(r) + '</div>' +
      '<div class="v-in">' +
        (r.sermon || r.scripture ? SEC.order({ dateLong: dateLong(r.week), worship: worship, order: {} }) : '') +
        (uupg ? SEC.uupg({ uupg: uupg }) : '') +
        '<section class="sec"><div class="v-info">' +
          '<b>이 주 주보의 본문은 아직 웹으로 옮기지 않았습니다</b>' +
          '<p>예배순서·알립니다·섬김기 청지기는 교회 주보 자료실의 원문 게시글에서 보실 수 있습니다. 원문을 옮겨 오는 대로 이 화면에도 이번 주 주보와 같은 구성으로 나타납니다.</p>' +
        '</div></section>' +
        viewFoot(r) +
      '</div>';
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
    var y = yearOf(r);
    if (S.year !== 'all' && Number(S.year) !== y) { S.year = y; renderYears(); }
    var v = $('#view');
    v.hidden = false;
    document.body.style.overflow = 'hidden';
    $('#vBody').innerHTML = '<div class="v-load">주보를 펼치는 중…</div>';
    v.scrollTop = 0;
    updateStep();
    if (push !== false) writeUrl(week);
    if (r.full === false) { renderInfo(r); document.title = r.label + ' 주보 · 글로벌비전교회'; return; }
    loadWeek(week).then(function (d) {
      if (!d) { renderInfo(r); document.title = r.label + ' 주보 · 글로벌비전교회'; return; }
      if (S.cur !== week) return;
      S.data = d;
      if (hasFull(d)) renderFull(r, d); else renderInfo(r);
      document.title = r.label + ' 주보 · 글로벌비전교회';
    });
  }

  function close() {
    $('#view').hidden = true;
    document.body.style.overflow = '';
    S.cur = null;
    writeUrl('');
    document.title = '지난 주보 · 글로벌비전교회';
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
    if (!list || !list.length) {
      $('#arList').innerHTML = '<div class="ar-empty"><b>주보 목록을 불러오지 못했습니다</b>연결을 확인한 뒤 다시 열어 주세요.</div>';
      return;
    }
    S.list = list;

    /* 연도: ?y=연도 → 없으면 가장 최근 연도 */
    var qy = null;
    try { qy = new URLSearchParams(location.search).get('y'); } catch (e) {}
    S.year = (qy && /^\d{4}$/.test(qy)) ? Number(qy) : yearOf(list[0]);

    renderHero();
    renderYears();
    renderList();

    var wk = (location.hash || '').replace('#', '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(wk)) open(wk, false);
    else if (/^\d{4}$/.test(wk)) setYear(Number(wk), false);

    /* 주소의 #날짜 가 바뀌면(링크·주소 직접 입력) 그 주 주보를 엽니다 */
    window.addEventListener('hashchange', function () {
      var w = (location.hash || '').replace('#', '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(w)) { if (S.cur !== w) open(w, false); }
      else if (S.cur) close();
    });
  }

  boot();
})();
