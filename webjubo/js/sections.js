/* 글로벌비전교회 웹주보 — 주보 한 장의 칸(섹션)을 그리는 공통 코드
   ────────────────────────────────────────────────────────────────
   · 이번 주 주보(index.html + js/app.js)와 지난 주보(archive.html + js/archive.js)가
     이 파일 하나를 같이 씁니다. 그래서 두 화면의 구성·순서·디자인이 어긋나지 않습니다.
   · 주보 칸을 고칠 때는 이 파일만 고치면 두 화면에 함께 반영됩니다.
   · js/app.js·js/archive.js 보다 먼저 불러 주세요.
   · 주보 데이터는 data/<주>.json 의 21칸 스키마(cover·motto·worship·order·welcome·
     notices·offering·guide·youth·uupg·catechism·vision·footer …)를 기준으로 합니다.
   · 옛 주보 파일(archive/<주>.json, 예배순서·알립니다·섬김기만 있던 축소 스키마)은
     legacy() 가 같은 디자인 부품으로 그립니다. 파일에 없는 칸은 만들지 않고 감춥니다. */
(function () {
  'use strict';

  var CHURCH = '글로벌비전교회';
  var MAP_LAT = 37.5369018, MAP_LNG = 127.0913471;
  var MAP_ID = 'juboMap';

  /* ── 도우미 ── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function rich(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function nl2br(s) { return String(s).replace(/\n/g, '<br>'); }
  function dateLongOf(week) {
    var d = String(week || '').split('-');
    if (d.length !== 3) return '';
    return d[0] + '년 ' + Number(d[1]) + '월 ' + Number(d[2]) + '일 주일';
  }
  function secHead(ko, en, at) {
    return '<div class="sec-head"><h2>' + esc(ko) + '</h2>' +
      (en ? '<span class="en">' + en + '</span>' : '') +
      (at ? '<span class="at">' + esc(at) + '</span>' : '') + '</div>';
  }

  /* ── 01 주일예배 · 예배순서 ── */
  function secOrder(d) {
    var w = d.worship || {};
    var ord = d.order || {};
    var groups = ord.groups || [];
    var times = ord.times || [];
    var weekday = ord.weekday || [];

    function tbl(gs) {
      var rows = gs.map(function (g) {
      return '<tr class="grp"><td colspan="2">' + esc(g.title) + '</td></tr>' +
        (g.items || []).map(function (it) {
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
      return '<table class="ord"><tbody>' + rows + '</tbody></table>';
    }

    var today = (w.sermon || w.scripture || w.preacher)
      ? '<div class="today">' +
          '<span class="lb">오늘의 말씀</span>' +
          '<span class="s">' + esc(w.sermon) + '</span>' +
          '<span class="by">' + esc(w.scripture) + ' · ' + esc(w.preacher) + '</span>' +
        '</div>'
      : '';
    var ordHtml = groups.length ? tbl(groups) : '';

    var wcard = (times.length || weekday.length)
      ? '<aside class="wcard">' +
          '<h3>' + esc(w.title || '주일예배') + '<span>' + esc(w.time) + ' · ' + esc(w.place) + '</span></h3>' +
          '<div class="wcard-cols">' +
            '<div><h4>예배 시간</h4>' + times.map(function (t) {
              return '<div class="row"><span class="k">' + esc(t.k) + '</span><span class="v">' + esc(t.v) + '</span></div>';
            }).join('') + '</div>' +
            '<div><h4>평일 예배 · 집회</h4>' + weekday.map(function (t) {
              return '<div class="wk"><b>' + esc(t.k) + ' <span>' + esc(t.v) + '</span></b>' +
                (t.d ? '<p>' + esc(t.d) + '</p>' : '') + '</div>';
            }).join('') + '</div>' +
          '</div>' +
        '</aside>'
      : '';

    if (!today && !ordHtml && !wcard) return '';

    return '' +
      '<section class="sec" id="order">' +
        secHead('주일 예배', esc(w.en || 'Order of Worship'), d.dateLong || '') +
        '<div class="worship-grid">' +
          '<div>' +
            today +
            ordHtml +
            (ord.note ? '<p class="ord-note">' + esc(ord.note) + '</p>' : '') +
          '</div>' +
          wcard +
        '</div>' +
      '</section>';
  }

  /* ── 02 알립니다 · 교우소식 ── */
  function secNotice(d) {
    var wel = d.welcome || null;
    var notices = d.notices || [];
    var off = d.offering || null;
    var marks = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];

    var blocks = notices.map(function (b) {
      var out = '<div class="nblock"><h3>' + esc(b.title) + '</h3>';
      if (b.items && b.items.length) {
        out += '<ul class="nlist">' + b.items.map(function (t, i) {
          return '<li><span class="n">' + (marks[i] || (i + 1) + '.') + '</span><span>' + nl2br(rich(t)) + '</span></li>';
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

    var welcome = (wel && (wel.band || (wel.lines || []).length))
      ? '<div class="welcome">' +
          (wel.band ? '<span class="wb">' + esc(wel.band) + '</span>' : '') +
          (wel.lines || []).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') +
        '</div>'
      : '';

    var gift = (off && ((off.groups || []).length || off.note))
      ? '<div class="gift">' +
        '<div class="band-h">' + esc(off.band) + '<span class="d">' + esc(off.date) + ' 주일</span></div>' +
        '<div class="gift-body">' +
          (off.note ? '<p class="gift-note">' + rich(off.note) + '</p>' : '') +
          (off.groups || []).map(function (g) {
            return '<div class="gift-row"><b>' + esc(g.k) + '</b><span>' + g.names.map(esc).join(', ') + '</span></div>';
          }).join('') +
        '</div></div>'
      : '';

    if (!welcome && !blocks && !gift) return '';

    return '' +
      '<section class="sec" id="notice">' +
        '<div class="sec-head"><h2>알립니다</h2><span class="en">News &amp; Notices</span><span class="at">교우소식</span></div>' +
        welcome +
        (blocks ? '<div class="nblocks">' + blocks + '</div>' : '') +
        gift +
      '</section>';
  }

  /* ── 03 교회안내 · 섬김 ── */
  function kvRows(rows) {
    return rows.map(function (r) {
      return '<div class="kv"><span class="k">' + esc(r.k) + '</span><span class="v">' + esc(r.v) + '</span></div>';
    }).join('');
  }
  function secGuide(d) {
    var g = d.guide || {}, p = g.pastor || {};

    var schedule = kvRows(g.schedule || []);
    var mealBy = {};
    (g.meal || []).forEach(function (r) { mealBy[r.k] = r; });
    var hasGift = (g.prayer || []).some(function (r) { return String(r.w || '').trim(); });
    var spare = hasGift ? '' : ' colspan="2"';
    var dutyRows = (g.prayer || []).map(function (r) {
      var m = mealBy[r.k] || {};
      return '<tr><td class="dt">' + esc(r.k) + '</td>' +
        '<td class="pg">' + esc(r.v || '') + '</td>' +
        (hasGift ? '<td>' + esc(r.w || '') + '</td>' : '') +
        '<td>' + esc(m.v || '') + '</td>' +
        '<td>' + esc(m.w || '') + '</td></tr>';
    }).join('');
    var dutyTbl = '<div class="duty-wrap"><table class="duty">' +
      '<thead><tr><th>날짜</th><th>대표기도</th>' + (hasGift ? '<th>헌금</th>' : '') +
      '<th>중식</th><th>섬김이</th></tr></thead>' +
      '<tbody>' + dutyRows + '</tbody></table></div>';

    var yt = (g.youtube || []).map(function (y) {
      var href = y.url || '#';
      return '<a class="yt-card" href="' + esc(href) + '" target="_blank" rel="noopener">' +
        '<img src="img/yt-logo.svg" alt="YouTube" width="38" height="27">' +
        '<span class="t"><b>' + esc(y.k) + '</b><span>' + esc(y.d || '') + '</span></span>' +
        '<span class="go">열기 ↗</span></a>';
    }).join('');

    var edu = (p.edu || []).map(function (t) {
      return '<li>' + esc(t).replace(/\((Th\.[MD]\.?[^)]*)\)/, '<span class="deg">($1)</span>') + '</li>';
    }).join('');
    var belong = (p.belong || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');

    var intro = (g.intro || p.photo)
      ? '<div class="intro">' +
          (p.photo ? '<figure><img src="' + esc(p.photo) + '" alt="담임목사 ' + esc(p.name) + '"><figcaption>' + esc(p.name) + ' ' + esc(p.title) + ' · 말씀 선포</figcaption></figure>' : '') +
          '<div class="itext"><p>' + rich(g.intro || '') + '</p>' +
            '<div class="chips">' +
              '<span><b>주일예배</b>' + esc((d.worship || {}).time || '') + '</span>' +
              '<span><b>예배 장소</b>' + esc((g.place || {}).address || '') + '</span>' +
              '<span><b>문의</b>' + esc((g.place || {}).tel || '') + '</span>' +
            '</div>' +
          '</div>' +
        '</div>'
      : '';

    var blocks = '';
    if (p.name || edu || belong) {
      blocks += '<div class="blk">' +
        '<div class="band-h">' + esc(p.name) + ' ' + esc(p.title) + '</div>' +
        '<div class="body">' +
          '<div class="kv"><span class="k">학력</span></div>' +
          '<ul class="pastor-edu">' + edu + '</ul>' +
          '<div class="kv"><span class="k">소속</span></div>' +
          '<ul class="pastor-edu">' + belong + '</ul>' +
        '</div>' +
      '</div>';
    }
    if ((g.servants || []).length || (g.duty || []).length) {
      blocks += '<div class="blk">' +
        '<div class="band-h">섬기는 사람들</div>' +
        '<div class="body servants">' + kvRows(g.servants || []) + kvRows(g.duty || []) + '</div>' +
      '</div>';
    }
    var uupgTbl = (g.uupgPrayer || []).length
      ? '<div class="duty-wrap sub"><table class="duty">' +
          '<thead><tr><th>날짜</th><th colspan="' + (hasGift ? 4 : 3) + '">UUPG 중보</th></tr></thead><tbody>' +
          g.uupgPrayer.map(function (r) {
            return '<tr><td class="dt">' + esc(r.k) + '</td><td colspan="' + (hasGift ? 4 : 3) + '">' + esc(r.v) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
      : '';
    var extraRows = kvRows(g.extra || []);

    if ((g.prayer || []).length) {
      blocks += '<div class="blk">' +
        '<div class="band-h">' + esc(g.dutyTitle || '대표기도 · 헌금 · 중식 · 섬김이') + '</div>' +
        '<div class="body duty-body">' + dutyTbl + uupgTbl + extraRows + '</div>' +
      '</div>';
    } else if (extraRows) {
      blocks += '<div class="blk">' +
        '<div class="band-h">' + esc(g.dutyTitle || '교회청소 · 헌금위원') + '</div>' +
        '<div class="body duty-body">' + extraRows + '</div>' +
      '</div>';
    }
    if ((g.schedule || []).length) {
      blocks += '<div class="blk">' +
        '<div class="band-h">담임목사 스케줄</div>' +
        '<div class="body schedule">' + schedule + '</div>' +
      '</div>';
    }

    var ytBlock = yt
      ? '<div class="gift" style="margin-top:26px">' +
          '<div class="band-h">유튜브 채널<span class="d">누르면 새 창에서 열립니다</span></div>' +
          '<div class="body" style="border:1px solid var(--line);border-top:0;border-radius:0 0 9px 9px;padding:12px 14px">' +
            '<div class="yt-list">' + yt + '</div>' +
          '</div>' +
        '</div>'
      : '';

    if (!intro && !blocks && !ytBlock && !d.youth) return '';

    return '' +
      '<section class="sec" id="guide">' +
        '<div class="sec-head"><h2>교회안내</h2><span class="en">Church &amp; Ministry</span><span class="at">섬김</span></div>' +
        intro +
        (blocks ? '<div class="blocks">' + blocks + '</div>' : '') +
        ytBlock +
        (d.youth ? '<div class="youth"><figure><img src="' + esc(d.youth.img) + '" alt="' + esc(d.youth.caption || d.youth.title) + '"></figure>' +
          '<div class="cap"><b>' + esc(d.youth.title) + '</b><span>' + esc(d.youth.caption || '') + '</span></div></div>' : '') +
      '</section>';
  }

  /* ── 04 UUPG ── */
  function secUupg(d) {
    var u = d.uupg;
    if (!u || (!u.title && !(u.body || []).length)) return '';
    var no = (String(u.title).match(/제\s*(\d+)\s*번째/) || [])[1] || '';
    var name = String(u.title).replace(/^(UUPG)?\s*제?\s*\d+\s*번째\s*[:–—\-]?\s*/, '');
    return '' +
      '<section class="sec" id="uupg">' +
        '<div class="sec-head"><h2>' + esc(u.band) + '</h2><span class="en">Unreached People Group</span></div>' +
        (u.bandNote ? '<p class="sec-note">' + esc(u.bandNote) + '</p>' : '') +
        '<div class="uupg-title"><h3>' + (no ? '제' + esc(no) + '번째 · ' : '') + esc(name) + '</h3>' +
          (u.en ? '<span class="en">' + esc(u.en) + '</span>' : '') + '</div>' +
        (u.lead ? '<p class="lead">' + esc(u.lead) + '</p>' : '') +
        (u.img ? '<figure class="uupg-fig"><img src="' + esc(u.img) + '" alt="' + esc(u.imgAlt || name) + '">' +
          (u.imgCredit ? '<figcaption>' + esc(u.imgCredit) + '</figcaption>' : '') + '</figure>' : '') +
        ((u.body || []).length ? '<div class="uupg-body">' + u.body.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' : '') +
        (u.source ? '<p class="uupg-src">(' + esc(u.source) + ')</p>' : '') +
        (u.declare || []).map(function (b) {
          return '<div class="declare"><h4>' + esc(b.h) + '</h4><p>' + esc(b.b) + '</p></div>';
        }).join('') +
      '</section>';
  }

  /* ── 05 성경공부 ── */
  function secStudy(d) {
    var k = d.catechism;
    if (!k || (!k.title && !k.q)) return '';
    return '' +
      '<section class="sec" id="study">' +
        '<div class="sec-head"><h2>성경공부</h2><span class="en">Catechism</span></div>' +
        '<div class="study">' +
          '<div class="study-hd">' +
            '<p class="en">' + esc(k.bandNote) + '</p>' +
            '<h3>' + esc(k.title) + '</h3>' +
            '<p class="wk">' + esc(k.week) + '</p>' +
          '</div>' +
          '<div class="study-body">' +
            '<p class="q">' + esc(k.q) + '</p>' +
            '<p class="a">' + esc(k.a) + '</p>' +
            '<div class="refs">' + (k.refs || []).map(esc).join('<br>') + '</div>' +
          '</div>' +
        '</div>' +
      '</section>';
  }

  /* ── 06 교회비전 ── */
  function secVision(d) {
    var v = d.vision;
    if (!v || !(v.items || []).length) return '';
    return '' +
      '<section class="sec" id="vision">' +
        '<div class="sec-head"><h2>' + esc(v.band) + '</h2><span class="en">Vision</span></div>' +
        '<div class="vgrid">' + v.items.map(function (it) {
          return '<article class="vcard">' +
            (it.img ? '<figure><img src="' + esc(it.img) + '" alt="' + esc(it.imgAlt || it.s) + '"></figure>' : '') +
            '<div class="b"><p class="en">' + esc(it.en) + '</p>' +
            '<h3>' + esc(it.s) + '</h3>' +
            '<p>' + esc(it.p) + '</p></div></article>';
        }).join('') + '</div>' +
        (v.credit ? '<p class="vnote">' + esc(v.credit) + '</p>' : '') +
      '</section>';
  }

  /* ── 07 오시는 길 ── */
  function secLocation(o) {
    o = o || {};
    var p = o.place || {};
    if (!p.address) return '';
    var lat = o.lat || MAP_LAT, lng = o.lng || MAP_LNG;
    var CH = o.church || CHURCH;
    var mapId = o.mapId || MAP_ID;
    var q = encodeURIComponent(CH);
    return '' +
      '<section class="sec" id="location">' +
        '<div class="sec-head"><h2>오시는 길</h2><span class="en">Location</span></div>' +
        '<div class="loc-grid">' +
          '<div class="map-wrap">' +
            '<div class="map" id="' + esc(mapId) + '" role="application" aria-label="글로벌비전교회 위치 지도"></div>' +
            '<p class="map-hint">지도를 손가락으로 끌어 옮기고, 두 손가락으로 확대·축소할 수 있습니다. 오른쪽 위에서 일반·위성·지형 지도를 바꿔 볼 수 있습니다.</p>' +
          '</div>' +
          '<div class="info">' +
            '<p class="addr">' + esc(p.address) + '</p>' +
            (p.near ? '<p class="near">' + esc(p.near) + '</p>' : '') +
            '<p class="tel">Tel. ' + esc(p.tel) + (p.fax ? ' · Fax. ' + esc(p.fax) : '') + '</p>' +
            (p.home ? '<p class="near">' + esc(p.home) + '</p>' : '') +
            '<div class="links">' +
              '<a href="https://www.google.com/maps/search/?api=1&amp;query=' + lat + ',' + lng + '" target="_blank" rel="noopener">구글 지도로 보기</a>' +
              '<a href="https://map.naver.com/p/search/' + q + '" target="_blank" rel="noopener">네이버지도로 보기</a>' +
              '<a href="https://map.kakao.com/link/to/' + q + ',' + lat + ',' + lng + '" target="_blank" rel="noopener">카카오맵으로 보기</a>' +
              '<a class="pri" href="https://www.google.com/maps/dir/?api=1&amp;destination=' + lat + ',' + lng + '" target="_blank" rel="noopener">길찾기</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>';
  }

  /* ── 지도 (Leaflet · OpenStreetMap / Esri) ── */
  var liveMap = null;
  function initMap(o) {
    o = o || {};
    var mapId = o.mapId || MAP_ID;
    var place = o.place || {};
    var CH = o.church || CHURCH;
    var LAT = o.lat || MAP_LAT, LNG = o.lng || MAP_LNG;
    var el = document.getElementById(mapId);
    if (!el) return;
    if (liveMap) { try { liveMap.remove(); } catch (e) {} liveMap = null; }
    if (!window.L) {
      el.innerHTML = '<div class="map-fail">지도를 불러오지 못했습니다. 아래 <b>구글·네이버·카카오 지도</b>로 확인해 주세요.</div>';
      return;
    }
    try {
      var map = L.map(el, {
        center: [LAT, LNG], zoom: 17, minZoom: 11, maxZoom: 19,
        scrollWheelZoom: false, dragging: true, touchZoom: true, tap: false,
        zoomControl: true, attributionControl: true
      });
      liveMap = map;

      var layers = {
        map: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
        }),
        sat: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
          maxZoom: 19,
          attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
        }),
        topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
          maxZoom: 19, maxNativeZoom: 17,
          attribution: '지도 &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, SRTM &middot; 스타일 &copy; <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC-BY-SA)'
        })
      };
      var startLayer = 'map';
      try {
        var ql = new URLSearchParams(location.search).get('layer');
        if (ql === 'sat' || ql === 'topo') startLayer = ql;
      } catch (e) {}
      layers[startLayer].addTo(map);

      var failed = {};
      Object.keys(layers).forEach(function (k) {
        layers[k].on('tileerror', function () {
          if (failed[k] || el.querySelector('.map-fail')) return;
          failed[k] = true;
          el.insertAdjacentHTML('beforeend', '<div class="map-fail">지도 그림을 불러오지 못했습니다. 아래 지도 링크를 눌러 주세요.</div>');
        });
      });

      var marker = L.marker([LAT, LNG]).addTo(map)
        .bindPopup('<b>' + esc(CH) + '</b><br>' + esc(place.address || '서울 광진구 구의강변로3가길 33 (2층)'));
      if (el.clientWidth >= 640) marker.openPopup();

      /* 지도 종류 바꾸기 (일반·위성·지형) */
      var switchCtl = L.control({ position: 'topright' });
      switchCtl.onAdd = function () {
        var box = L.DomUtil.create('div', 'map-layers');
        box.setAttribute('role', 'group');
        box.setAttribute('aria-label', '지도 종류');
        box.innerHTML =
          '<button type="button" data-l="map"' + (startLayer === 'map' ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>일반</button>' +
          '<button type="button" data-l="sat"' + (startLayer === 'sat' ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>위성</button>' +
          '<button type="button" data-l="topo"' + (startLayer === 'topo' ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>지형</button>';
        L.DomEvent.disableClickPropagation(box);
        L.DomEvent.disableScrollPropagation(box);
        box.addEventListener('click', function (ev) {
          var b = ev.target.closest('button[data-l]');
          if (!b) return;
          var pick = b.getAttribute('data-l');
          Object.keys(layers).forEach(function (k) {
            if (k === pick) { if (!map.hasLayer(layers[k])) layers[k].addTo(map); }
            else if (map.hasLayer(layers[k])) map.removeLayer(layers[k]);
          });
          Array.prototype.forEach.call(box.querySelectorAll('button'), function (x) {
            var on = x === b;
            x.classList.toggle('on', on);
            x.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          if (marker && !map.hasLayer(marker)) marker.addTo(map);
        });
        return box;
      };
      map.addControl(switchCtl);

      setTimeout(function () { if (liveMap) liveMap.invalidateSize(); }, 250);
    } catch (e) {
      el.innerHTML = '<div class="map-fail">지도를 띄우지 못했습니다. 아래 지도 링크를 눌러 주세요.</div>';
    }
  }

  function mapOpts(place, mapId) {
    return { place: place || {}, church: CHURCH, lat: MAP_LAT, lng: MAP_LNG, mapId: mapId || MAP_ID };
  }

  /* ════════════════════════════════════════════════════════════
     옛 주보 파일(축소 스키마) → 같은 디자인으로 그리기
     · 파일에 실제로 들어 있는 값만 그립니다. 없는 칸은 만들지 않고 감춥니다.
     ════════════════════════════════════════════════════════════ */
  function legacyOrder(d) {
    var items = (d.order || []).map(function (o) {
      var it = { title: o.t || '', by: '' };
      if (o.v) it.sub = o.v;
      if (/말씀|성경봉독/.test(it.title)) it.hi = true;
      return it;
    }).filter(function (it) { return it.title || it.sub; });
    if (!items.length && !d.sermon && !d.scripture) return '';
    return secOrder({
      dateLong: dateLongOf(d.week),
      worship: {
        en: 'Order of Worship',
        sermon: d.sermon || '',
        scripture: d.scripture || '',
        preacher: d.preacher || ''
      },
      order: { groups: items.length ? [{ title: '예배 순서', items: items }] : [] }
    });
  }

  function legacyNotices(d) {
    var extra = (d.extra || []).filter(Boolean);
    var notices = (d.notices || []).map(function (b) {
      return { title: b.h || '', items: b.items || [] };
    });
    if (!extra.length && !notices.length) return '';
    return secNotice({
      welcome: extra.length ? { band: '', lines: extra } : null,
      notices: notices
    });
  }

  function legacyGuide(d) {
    var t = d.duty || {};
    var blocks = '';

    var rows = (t.rows || []).map(function (r) {
      return '<tr><td class="dt">' + esc(r.d) + '일</td>' +
        '<td class="pg">' + esc(r.pg || '') + '</td>' +
        '<td>' + esc(r.uu || '') + '</td>' +
        '<td>' + esc(r.ml || '') + '</td>' +
        '<td>' + esc(r.sv || '') + '</td></tr>';
    }).join('');
    var rest = kvRows((t.rest || []).filter(function (r) { return r && (r.k || r.v); }));
    if (rows || rest) {
      blocks += '<div class="blk">' +
        '<div class="band-h">' + esc(t.title || '섬김기 청지기') + '</div>' +
        '<div class="body">' +
          (rows ? '<div class="duty-wrap"><table class="duty">' +
            '<thead><tr><th>날짜</th><th>대표기도</th><th>UUPG</th><th>중식</th><th>섬김이</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table></div>' : '') +
          rest +
        '</div>' +
      '</div>';
    }

    var sched = (d.schedule || []).filter(Boolean);
    if (sched.length) {
      blocks += '<div class="blk">' +
        '<div class="band-h">담임목사 스케줄</div>' +
        '<div class="body"><ul class="pastor-edu">' +
          sched.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
        '</ul></div>' +
      '</div>';
    }

    [['꿈이있는예배', d.dream], ['수요예배', d.wed]].forEach(function (pair) {
      var s = pair[1];
      if (!s || (!s.ref && !s.title && !s.song)) return;
      blocks += '<div class="blk">' +
        '<div class="band-h">' + esc(pair[0]) + '</div>' +
        '<div class="body">' + kvRows([
          { k: '성경구절', v: s.ref || '-' },
          { k: '설교제목', v: s.title || '-' },
          { k: '결단찬양', v: s.song || '-' }
        ]) + '</div>' +
      '</div>';
    });

    if (!blocks) return '';
    return '<section class="sec" id="guide">' +
      '<div class="sec-head"><h2>교회안내</h2><span class="en">Church &amp; Ministry</span><span class="at">섬김</span></div>' +
      '<div class="blocks">' + blocks + '</div>' +
    '</section>';
  }

  function legacyUupg(d) {
    var s = String(d.uupg || '').trim();
    if (!s) return '';
    var m = s.match(/^(?:UUPG\s*)?제?\s*(\d+)\s*번째\s*[–—\-:：]?\s*(.*)$/);
    var no = '', name = s, en = '';
    if (m) {
      no = m[1]; name = m[2].trim();
      var e = name.match(/^(.*?)\s*(\([^()]*\))\s*$/);
      if (e) { name = e[1].trim(); en = e[2]; }
    }
    return '<section class="sec" id="uupg">' +
      '<div class="sec-head"><h2>UUPG를 위한 기도</h2><span class="en">Unreached People Group</span></div>' +
      '<div class="uupg-title"><h3>' + (no ? '제' + esc(no) + '번째 · ' : '') + esc(name) + '</h3>' +
        (en ? '<span class="en">' + esc(en) + '</span>' : '') + '</div>' +
    '</section>';
  }

  function legacy(d) {
    return legacyOrder(d) + legacyNotices(d) + legacyGuide(d) + legacyUupg(d);
  }

  window.JuboSections = {
    esc: esc,
    rich: rich,
    dateLong: dateLongOf,
    order: secOrder,
    notice: secNotice,
    guide: secGuide,
    uupg: secUupg,
    study: secStudy,
    vision: secVision,
    location: secLocation,
    initMap: initMap,
    mapOpts: mapOpts,
    legacy: legacy
  };
})();
