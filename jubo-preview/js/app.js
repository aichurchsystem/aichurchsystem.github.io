/* 글로벌비전교회 웹주보 — 화면 조립
   주보 내용은 모두 data/날짜.json 하나에서 읽습니다.
   주차 파일을 갈아 끼우면 화면 전체(예배순서·소식·안내·UUPG·성경공부·비전·오시는 길)가 함께 갱신됩니다. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = {
    week: null,
    data: null,
    index: { weeks: [], latest: null },
    face: 'order'
  };

  /* ── 도우미 ── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function rich(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function weekLabel(w) { return w ? w.replace(/-/g, '. ') : ''; }
  function toast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, ms || 2400);
  }
  function getJSON(path) {
    return fetch(path, { cache: 'no-store' }).then(function (r) {
      return r.ok ? r.json() : null;
    }).catch(function () { return null; });
  }
  function draft(w) {
    try {
      var raw = localStorage.getItem('jubo:draft');
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (o && o.week === w && o.data) return o.data;
    } catch (e) {}
    return null;
  }

  /* ── 01 예배순서 ── */
  function secOrder(d) {
    var w = d.worship;
    var rows = d.order.groups.map(function (g) {
      return '<tr class="grp"><td colspan="2">' + esc(g.title) + '</td></tr>' +
        g.items.map(function (it) {
          if (it.raw) {
            return '<tr class="raw"><td class="ti">※ ' + esc(it.title) +
              (it.en ? ' <span class="en">' + esc(it.en) + '</span>' : '') + '</td>' +
              '<td class="by">' + esc(it.by) + '</td></tr>';
          }
          return '<tr' + (it.hi ? ' class="hi"' : '') + '>' +
            '<td class="ti">' + esc(it.title) +
            (it.en ? '<span class="en">' + esc(it.en) + '</span>' : '') +
            (it.sub ? '<span class="sub">' + esc(it.sub) + '</span>' : '') +
            (it.note ? '<span class="sub">' + esc(it.note) + '</span>' : '') +
            '</td><td class="by">' + esc(it.by) + '</td></tr>';
        }).join('');
    }).join('');

    var times = d.order.times.map(function (t) {
      return '<div class="row"><span class="k">' + esc(t.k) + '</span><span class="v">' + esc(t.v) + '</span></div>';
    }).join('');

    var weekday = d.order.weekday.map(function (t) {
      return '<div class="block"><div class="h"><b>' + esc(t.k) + '</b><span class="time">' + esc(t.v) + '</span></div>' +
        (t.d ? '<p>' + esc(t.d) + '</p>' : '') + '</div>';
    }).join('');

    return '' +
      '<section class="sec" id="order">' +
        '<div class="sec-head">' +
          '<p class="eyebrow">' + esc(w.en || 'Order of Worship') + '</p>' +
          '<h2>' + esc(w.title || '주일 예배') + '<em>' + esc(d.dateLong || '') + '</em></h2>' +
        '</div>' +
        '<div class="ord-wrap">' +
          '<div>' +
            '<div class="ord-titlebar">' +
              '<span class="t">예배순서 <span>Order of Worship</span></span>' +
              '<span class="m">' + esc(w.time) + ' · ' + esc(w.place) + '</span>' +
            '</div>' +
            '<div class="ord-sermon">' +
              '<span class="lb">오늘의 말씀</span>' +
              '<span class="s">' + esc(w.sermon) + '</span>' +
              '<span class="by">' + esc(w.scripture) + ' · ' + esc(w.preacher) + '</span>' +
            '</div>' +
            '<table class="ord"><tbody>' + rows + '</tbody></table>' +
            (d.order.note ? '<div class="ord-note">' + esc(d.order.note) + '</div>' : '') +
          '</div>' +
          '<aside class="side">' +
            '<h3>예배 시간</h3>' + times +
            '<div style="height:10px"></div>' +
            '<h3>평일 예배 · 집회</h3>' + weekday +
            '<div class="block"><div class="h"><b>오시는 길</b></div>' +
              '<p>' + esc(d.guide.place.address) + '<br>Tel. ' + esc(d.guide.place.tel) + '</p></div>' +
          '</aside>' +
        '</div>' +
      '</section>';
  }

  /* ── 02 알립니다 / 교우소식 ── */
  function secNotice(d) {
    var blocks = d.notices.map(function (b) {
      var out = '<div class="nblock"><h3>' + esc(b.title) + '</h3>';
      if (b.items && b.items.length) {
        out += '<ul class="nlist">' + b.items.map(function (t, i) {
          var marks = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
          return '<li><span class="n">' + (marks[i] || (i + 1) + '.') + '</span><span>' + rich(t) + '</span></li>';
        }).join('') + '</ul>';
      }
      if (b.mottoBlock) {
        var m = b.mottoBlock;
        out += '<div class="motto-box">' +
          '<div class="q">' + esc(m.text) + '</div>' +
          '<div class="v">' + esc(m.verse) + '</div>' +
          '<div class="r">(' + esc(m.ref) + ')</div>' +
          '<div class="lab">' + esc(m.label) + '</div>' +
          '<ol>' + m.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
          '</div>';
      }
      return out + '</div>';
    }).join('');

    var gift = '<div class="gift">' +
      '<div class="gift-hd">' + esc(d.offering.band) + '<span class="d">' + esc(d.offering.date) + ' 주일</span></div>' +
      '<div class="gift-body">' + d.offering.groups.map(function (g) {
        return '<div class="gift-row"><b>' + esc(g.k) + '</b><span>' + g.names.map(esc).join(', ') + '</span></div>';
      }).join('') + '</div></div>';

    return '' +
      '<section class="sec" id="notice">' +
        '<div class="sec-head">' +
          '<p class="eyebrow">Information</p>' +
          '<h2>알립니다 <em>교우소식</em></h2>' +
        '</div>' +
        '<div class="welcome">' +
          '<span class="wb">' + esc(d.welcome.band) + '</span>' +
          d.welcome.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') +
        '</div>' +
        '<div class="nblocks">' + blocks + '</div>' +
        gift +
      '</section>';
  }

  /* ── 03 교회안내 / 섬김 ── */
  function secGuide(d) {
    var g = d.guide, p = g.place;

    var schedule = '<table class="tbl"><tbody>' + g.schedule.map(function (r) {
      return '<tr><td class="num">' + esc(r.k) + '</td><td>' + esc(r.v) + '</td></tr>';
    }).join('') + '</tbody></table>';

    var prayer = '<table class="tbl"><tbody>' + g.prayer.map(function (r) {
      return '<tr><td class="num">' + esc(r.k) + '</td><td>' + esc(r.v) + (r.w ? ' / ' + esc(r.w) : '') + '</td></tr>';
    }).join('') + '</tbody></table>';

    var meal = '<table class="tbl"><tbody>' + g.meal.map(function (r) {
      var w = r.w ? String(r.w).split(/[·,/]\s*/).filter(Boolean).map(function (n) { return '<span class="nm">' + esc(n) + '</span>'; }).join('') : '';
      return '<tr><td class="num">' + esc(r.k) + '</td><td>' + esc(r.v) + (w ? ' / ' + w : '') + '</td></tr>';
    }).join('') + '</tbody></table>';

    var servants = '<table class="tbl servants"><tbody>' + g.servants.map(function (r) {
      var v = String(r.v).split(' · ').map(function (n) { return '<span class="nm">' + esc(n) + '</span>'; }).join('');
      return '<tr><td class="num">' + esc(r.k) + '</td><td>' + v + '</td></tr>';
    }).join('') + '</tbody></table>';

    var yt = (g.youtube || []).map(function (y, i) {
      var href = y.url || '#';
      return '<a class="yt-card" href="' + esc(href) + '" target="_blank" rel="noopener">' +
        '<span class="yt-thumb yt-' + i + '">' + esc(y.mark || '▶') + '</span>' +
        '<span class="yt-t"><b>' + esc(y.k) + '</b><span>' + esc(y.d || '') + '</span></span>' +
        '<span class="yt-go">열기 ↗</span></a>';
    }).join('');

    return '' +
      '<section class="sec" id="guide">' +
        '<div class="sec-head">' +
          '<p class="eyebrow">Ministry</p>' +
          '<h2>교회안내 <em>섬김</em></h2>' +
        '</div>' +
        '<div class="intro">' +
          (g.pastor.photo ? '<img src="' + esc(g.pastor.photo) + '" alt="담임목사 ' + esc(g.pastor.name) + '">' : '') +
          '<div class="itext">' + rich(g.intro) + '</div>' +
        '</div>' +

        '<div class="tbls">' +
          '<div>' +
            '<div class="tbl-h">담임목사 소개 · ' + esc(g.pastor.name) + ' ' + esc(g.pastor.title) + '</div>' +
            '<ul class="bullets">' +
              g.pastor.col1.concat(g.pastor.col2).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
            '</ul>' +
          '</div>' +
          '<div>' +
            '<div class="tbl-h">섬기는 사람들</div>' + servants +
            '<div class="duty">' + g.duty.map(function (r) {
              return '<div class="row"><span class="k">' + esc(r.k) + '</span><span class="v">' + esc(r.v) + '</span></div>';
            }).join('') + '</div>' +
          '</div>' +
          '<div>' +
            '<div class="tbl-h">대표기도 &amp; 헌금위원</div>' + prayer +
          '</div>' +
          '<div>' +
            '<div class="tbl-h">중식담당 &amp; 섬김이</div>' + meal +
          '</div>' +
          '<div class="wide">' +
            '<div class="tbl-h">담임목사 스케줄</div>' + schedule +
          '</div>' +
        '</div>' +

        '<div class="yt-block">' +
          '<div class="tbl-h">유튜브 채널</div>' +
          '<div class="yt-list">' + yt + '</div>' +
        '</div>' +
      '</section>';
  }

  /* ── 04 UUPG ── */
  function secUupg(d) {
    var u = d.uupg;
    var no = (String(u.title).match(/제\s*(\d+)\s*번째/) || [])[1] || '';
    return '' +
      '<section class="sec" id="uupg">' +
        '<div class="sec-head">' +
          '<p class="eyebrow">Unreached People Group</p>' +
          '<h2>' + esc(u.band) + '</h2>' +
          '<p class="sec-note">' + esc(u.bandNote) + '</p>' +
        '</div>' +
        '<div class="uupg-head">' +
          (no ? '<span class="no">' + esc(no) + '</span>' : '') +
          '<p class="k">UUPG ' + (no ? '제' + esc(no) + '번째' : '') + '</p>' +
          '<h3>' + esc(String(u.title).replace(/^UUPG\s*제?\s*\d+\s*번째\s*:?\s*/, '')) + '</h3>' +
          '<p class="en">' + esc(u.en) + '</p>' +
        '</div>' +
        '<p class="uupg-lead">' + esc(u.lead) + '</p>' +
        '<div class="uupg-body">' + u.body.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' +
        '<p class="uupg-src">(' + esc(u.source) + ')</p>' +
        (u.declare || []).map(function (b) {
          return '<div class="declare"><h4>' + esc(b.h) + '</h4><p>' + esc(b.b) + '</p></div>';
        }).join('') +
      '</section>';
  }

  /* ── 05 성경공부 ── */
  function secStudy(d) {
    var k = d.catechism;
    return '' +
      '<section class="sec" id="study">' +
        '<div class="sec-head">' +
          '<p class="eyebrow">Catechism</p>' +
          '<h2>성경공부</h2>' +
        '</div>' +
        '<div class="study">' +
          '<div class="study-hd">' +
            '<p class="en">' + esc(k.bandNote) + '</p>' +
            '<h3>' + esc(k.title) + '</h3>' +
            '<p class="wk">' + esc(k.week) + '</p>' +
          '</div>' +
          '<div class="study-body">' +
            '<p class="q">' + esc(k.q) + '</p>' +
            '<p class="a">' + esc(k.a) + '</p>' +
            '<div class="refs">' + k.refs.map(esc).join('<br>') + '</div>' +
          '</div>' +
        '</div>' +
      '</section>';
  }

  /* ── 06 교회비전 ── */
  function secVision(d) {
    var v = d.vision;
    return '' +
      '<section class="sec" id="vision">' +
        '<div class="sec-head">' +
          '<p class="eyebrow">Vision</p>' +
          '<h2>' + esc(v.band) + '</h2>' +
          '<p class="sec-note">글로벌비전교회가 꿈꾸는 세 가지입니다.</p>' +
        '</div>' +
        '<div class="viscards">' + v.items.map(function (it) {
          return '<article class="viscard">' +
            (it.img ? '<img src="' + esc(it.img) + '" alt="' + esc(it.s) + '" loading="lazy">' : '') +
            '<div class="b"><p class="k">' + esc(it.en) + '</p>' +
            '<h3>' + esc(it.s) + '</h3>' +
            '<p>' + esc(it.p) + '</p></div></article>';
        }).join('') + '</div>' +
      '</section>';
  }

  /* ── 07 오시는 길 ── */
  function secLocation(d) {
    var p = d.guide.place;
    var q = encodeURIComponent('글로벌비전교회');
    return '' +
      '<section class="sec" id="location">' +
        '<div class="sec-head">' +
          '<p class="eyebrow">Location</p>' +
          '<h2>오시는 길</h2>' +
        '</div>' +
        '<div class="map"><div class="pin"><span class="dot"></span><b>글로벌비전교회</b></div>' +
          '<span class="tag">지도 자리 — 지도 앱으로 바로 열 수 있습니다</span></div>' +
        '<div class="loc">' +
          '<div>' +
            '<p class="addr">' + esc(p.address) + '</p>' +
            (p.near ? '<p class="near">' + esc(p.near) + '</p>' : '') +
            '<p class="tel">Tel. ' + esc(p.tel) + ' · Fax. ' + esc(p.fax) + '</p>' +
          '</div>' +
          '<div class="links">' +
            '<a href="https://map.naver.com/p/search/' + q + '" target="_blank" rel="noopener">네이버 지도</a>' +
            '<a href="https://map.kakao.com/link/search/' + q + '" target="_blank" rel="noopener">카카오맵</a>' +
            '<a class="pri" href="https://map.naver.com/p/directions/-/-/' + q + '/-/car" target="_blank" rel="noopener">길찾기</a>' +
          '</div>' +
        '</div>' +
      '</section>';
  }

  /* ── 화면 전체 ── */
  function render(d) {
    var sheet = $('#sheet');
    var old = $('#sheet').scrollTop;

    $('#hDenom').textContent = d.cover.denomination;
    $('#hName').textContent = d.cover.name;
    $('#hEn').textContent = d.cover.en;
    $('#hVerse').innerHTML = esc(d.motto.verse) + '<span class="ref">(' + esc(d.motto.ref) + ')</span>';
    $('#hMotto').textContent = d.cover.banner;
    if (d.cover.thumb) { $('#hCover').src = d.cover.thumb; $('#hCover').alt = d.dateLabel + ' 주보 표지'; }
    $('#hMeta').innerHTML =
      '<span>' + esc(d.volume) + '</span>' +
      '<span>설립 ' + esc(d.founded) + '</span>' +
      '<span>' + esc(d.dateLong) + '</span>' +
      '<span class="key">' + esc(d.issueShort) + '</span>' +
      '<span>' + esc(d.season) + '</span>';
    document.title = '웹주보 · ' + d.cover.name + ' · ' + d.dateLabel;

    sheet.innerHTML =
      secOrder(d) + secNotice(d) + secGuide(d) + secUupg(d) + secStudy(d) + secVision(d) + secLocation(d);

    $('#fName').textContent = d.footer.name;
    $('#fLine').textContent = '담임목사 ' + d.footer.pastor + ' · ' + d.footer.elder + ' 장로';
    $('#fAddr').textContent = d.footer.address;
    $('#fTel').textContent = 'Tel. ' + d.footer.tel + ' · Fax. ' + d.footer.fax;
    $('#fHome').textContent = d.footer.home;
    $('#fMotto').textContent = d.cover.banner;

    bindSectionNav();
    sheet.scrollTop = old;
  }

  function renderEmpty() {
    $('#sheet').innerHTML =
      '<div class="empty"><b>이 주 주보는 아직 등록되지 않았습니다</b>' +
      '<p>' + weekLabel(state.week) + ' 주일 주보는 관리자 화면에서 저장한 뒤 data 폴더에 넣으면 이 자리에 나타납니다.</p>' +
      '<div class="links">' + (state.index.latest ? '<a class="pri" href="?w=' + esc(state.index.latest) + '">최근 주보 보기</a>' : '') + '</div></div>';
    $$('#tabs a').forEach(function (a) { a.style.display = 'none'; });
  }

  /* ── 탭 이동 + 현재 위치 표시 ── */
  var spy = null;
  var onScrollHandler = null;
  function bindSectionNav() {
    if (onScrollHandler) {
      window.removeEventListener('scroll', onScrollHandler);
      window.removeEventListener('resize', onScrollHandler);
      onScrollHandler = null;
    }
    var links = $$('#tabs a');
    var secs = links.map(function (a) { return document.querySelector(a.getAttribute('href')); }).filter(Boolean);

    links.forEach(function (a) {
      a.onclick = function (e) {
        var el = document.querySelector(a.getAttribute('href'));
        if (!el) return;
        e.preventDefault();
        var top = el.getBoundingClientRect().top + window.pageYOffset - ($('#tabs').offsetHeight + 6);
        window.scrollTo({ top: top, behavior: 'smooth' });
        history.replaceState(null, '', a.getAttribute('href'));
        setActive(a);
      };
    });

    function setActive(a) {
      links.forEach(function (x) { x.classList.toggle('on', x === a); });
      var i = links.indexOf(a);
      if (i > -1 && a) {
        var box = $('#tabsIn');
        var target = a.offsetLeft - box.clientWidth / 2 + a.offsetWidth / 2;
        box.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
      }
    }

    if (!secs.length) return;
    var ticking = false;
    function current() {
      var y = window.scrollY + $('#tabs').offsetHeight + 90;
      var cur = secs[0];
      for (var i = 0; i < secs.length; i++) {
        var top = secs[i].getBoundingClientRect().top + window.scrollY;
        if (top <= y) cur = secs[i];
      }
      return cur;
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var s = current();
        links.forEach(function (x) {
          x.classList.toggle('on', x.getAttribute('href') === '#' + s.id);
        });
      });
    }
    onScrollHandler = onScroll;
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
  }

  /* ── 주차 이동 ── */
  async function gotoWeek(w) {
    state.week = w;
    state.data = draft(w) || await getJSON('data/' + w + '.json');
    if (state.data) {
      render(state.data);
      try { history.replaceState(null, '', '?w=' + w + (location.hash || '')); } catch (e) {}
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      renderEmpty();
    }
    renderArch();
  }

  function renderArch() {
    var list = $('#archList');
    var weeks = (state.index.weeks || []).slice().sort().reverse();
    if (state.week && weeks.indexOf(state.week) < 0 && state.data) weeks.unshift(state.week);
    if (!weeks.length) { list.innerHTML = '<p class="sheetx-hint">아직 등록된 주보가 없습니다.</p>'; return; }
    list.innerHTML = weeks.map(function (w) {
      var cur = w === state.week;
      return '<button type="button" class="wk-item' + (cur ? ' cur' : '') + '" data-week="' + esc(w) + '">' +
        '<span class="dd">' + weekLabel(w) + '</span>' +
        '<span class="ii">' + (w === state.index.latest ? '이번 주' : '주일 주보') + '</span>' +
        '<span class="go">' + (cur ? '보는 중' : '열기 →') + '</span></button>';
    }).join('');
  }

  /* ── 설치 ── */
  var deferredPrompt = null;
  function bindInstall() {
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault(); deferredPrompt = e;
    });
    $('#installBtn').onclick = async function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        var r = await deferredPrompt.userChoice;
        deferredPrompt = null;
        toast(r.outcome === 'accepted' ? '설치를 시작합니다' : '설치를 취소했습니다');
        return;
      }
      var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      $('#installBody').innerHTML =
        '<p class="sheetx-hint" style="margin-top:0">홈 화면에 두고 주보 앱처럼 여시면, 새 주보가 올라올 때마다 앱을 열 때 자동으로 최신 주보를 받아옵니다.</p>' +
        (ios
          ? '<div class="install-step"><span class="n">1</span><span>Safari에서 이 화면을 연 뒤 아래 <b>공유</b> 버튼을 누릅니다.</span></div>' +
            '<div class="install-step"><span class="n">2</span><span><b>홈 화면에 추가</b>를 고릅니다.</span></div>' +
            '<div class="install-step"><span class="n">3</span><span>이름을 <b>웹주보</b>로 두고 <b>추가</b>를 누릅니다.</span></div>'
          : '<div class="install-step"><span class="n">1</span><span>Chrome에서 이 화면을 연 뒤 오른쪽 위 <b>⋮</b> 메뉴를 누릅니다.</span></div>' +
            '<div class="install-step"><span class="n">2</span><span><b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 고릅니다.</span></div>' +
            '<div class="install-step"><span class="n">3</span><span><b>설치</b>를 누르면 홈 화면에 <b>웹주보</b>가 생깁니다.</span></div>');
      $('#installSheet').classList.add('open');
    };
  }

  /* ── 시트 열고 닫기 ── */
  function bindSheets() {
    $$('[data-close]').forEach(function (b) {
      b.onclick = function () { b.closest('.sheet-bd').classList.remove('open'); };
    });
    $$('.sheet-bd').forEach(function (b) {
      b.onclick = function (e) { if (e.target === b) b.classList.remove('open'); };
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') $$('.sheet-bd.open').forEach(function (b) { b.classList.remove('open'); });
    });
    $('#archBtn').onclick = function () { renderArch(); $('#archSheet').classList.add('open'); };
    $('#archList').onclick = function (e) {
      var b = e.target.closest('.wk-item');
      if (!b) return;
      $('#archSheet').classList.remove('open');
      gotoWeek(b.dataset.week);
    };
  }

  /* ── 시작 ── */
  async function boot() {
    bindSheets();
    bindInstall();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        reg.addEventListener('updatefound', function () {
          var sw = reg.installing;
          if (!sw) return;
          sw.addEventListener('statechange', function () {
            if (sw.state === 'installed' && navigator.serviceWorker.controller) toast('새 주보로 갱신되었습니다');
          });
        });
      }).catch(function () {});
    }
    state.index = (await getJSON('data/index.json')) || { weeks: [], latest: null };
    var qs = new URLSearchParams(location.search);
    state.week = qs.get('w') || state.index.latest || (state.index.weeks || []).slice(-1)[0];
    if (!state.week) { renderEmpty(); return; }
    var startHash = location.hash;
    await gotoWeek(state.week);
    if (startHash && document.querySelector(startHash)) {
      var el = document.querySelector(startHash);
      setTimeout(function () {
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - ($('#tabs').offsetHeight + 6), behavior: 'auto' });
      }, 60);
    }
  }

  boot();
})();
