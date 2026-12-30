/* 글로벌비전교회 웹주보 — 화면 조립 (남색 판)
   주보 내용은 모두 data/날짜.json 하나에서 읽습니다.
   주차 파일을 갈아 끼우면 예배순서·교우소식·교회안내·UUPG·성경공부·교회비전·오시는 길이 함께 갱신됩니다. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { week: null, data: null, index: { weeks: [], latest: null }, roster: null };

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
    return fetch(path, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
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

  /* ── 주일 예배 담당 · 설교자 (교육자 사역 앱과 같은 교회 공유 저장소를 읽습니다) ──
     · Firestore 문서 gd27/gvch-edu-state 의 roster 맵에서 그 주 주일 키 `W:YYYY-MM-DD:sunday` 를 읽습니다.
     · 값이 있으면 예배순서의 담당 칸과 「오늘의 말씀」에 반영하고, 없으면 지금처럼 정적 주보 그대로 보여 줍니다.
     · 항목: lead · prayer · uupg · offering · title · scripture · preach · water · kitchen · dishes
             (+ 마지막 주일 communion · cup · bread) */
  var ROSTER_FIELDS = ['lead', 'prayer', 'uupg', 'offering', 'title', 'scripture', 'preach', 'water', 'kitchen', 'dishes', 'communion', 'cup', 'bread'];

  function trimv(v) { return String(v == null ? '' : v).trim(); }
  function rosterForWeek(week) {
    var all = state.roster || {};
    var raw = week ? all['W:' + week + ':sunday'] : null;
    if (!raw || typeof raw !== 'object') return null;
    var out = {}, any = false;
    ROSTER_FIELDS.forEach(function (k) {
      var v = trimv(raw[k]);
      if (v) { out[k] = v; any = true; }
    });
    return any ? out : null;
  }
  /* 순서 항목 제목의 대괄호 설명을 뺀 낱말 (예: '설교 [제목]' → '설교', '예배기도' → '예배기도') */
  function plainOrdTitle(t) {
    return String(t == null ? '' : t).replace(/\[[^\]]*\]/g, '').replace(/\s+/g, '');
  }
  /* 공유 저장소 값이 있으면 그 순서 항목의 담당·제목을 바꿔 돌려줍니다 (없으면 그대로). */
  function ordItemWithRoster(it, r) {
    if (!r || !it || it.raw) return it;
    var key = plainOrdTitle(it.title);
    var o = null;
    if (/^(예배기도|대표기도|기도)$/.test(key)) {
      if (r.prayer) o = { by: r.prayer };
    } else if (key === '성경봉독') {
      if (r.scripture) o = { by: r.scripture };
    } else if (key.indexOf('설교') === 0) {
      if (r.title || r.preach) o = { title: r.title ? '설교 [' + r.title + ']' : it.title, by: r.preach || it.by };
    } else if (key === '봉헌') {
      if (r.offering) o = { by: r.offering };
    } else if (key === '성찬') {
      var bits = [];
      if (r.communion) bits.push('성찬 담당 ' + r.communion);
      if (r.cup) bits.push('분잔 담당 ' + r.cup);
      if (r.bread) bits.push('분병 담당 ' + r.bread);
      if (bits.length) o = { sub: bits.join(' · ') };
    } else if (key.indexOf('UUPG') >= 0) {
      if (r.uupg) o = { by: r.uupg };
    }
    if (!o) return it;
    var m = {};
    Object.keys(it).forEach(function (k) { m[k] = it[k]; });
    Object.keys(o).forEach(function (k) { m[k] = o[k]; });
    return m;
  }
  /* 주보 순서 안에 이미 담당 자리가 있는 항목 — 같은 값을 두 번 보이지 않도록 */
  function ordMappedFields(d) {
    var m = {};
    ((d.order && d.order.groups) || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        if (it.raw) return;
        var key = plainOrdTitle(it.title);
        if (/^(예배기도|대표기도|기도)$/.test(key)) m.prayer = true;
        else if (key === '성경봉독') m.scripture = true;
        else if (key.indexOf('설교') === 0) { m.title = true; m.preach = true; }
        else if (key === '봉헌') m.offering = true;
        else if (key === '성찬') { m.communion = true; m.cup = true; m.bread = true; }
        else if (key.indexOf('UUPG') >= 0) m.uupg = true;
      });
    });
    return m;
  }

  /* ── 01 주일예배 · 예배순서 ── */
  function secOrder(d) {
    var w = d.worship;
    var r = rosterForWeek(d.week);
    function tbl(gs) {
      var rows = gs.map(function (g) {
      return '<tr class="grp"><td colspan="2">' + esc(g.title) + '</td></tr>' +
        g.items.map(function (it0) {
          var it = ordItemWithRoster(it0, r);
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

    var ordHtml = tbl(d.order.groups || []);

    /* 순서 표에 자리가 없는 담당(UUPG · 강단 물 · 주방 · 설거지 · 성찬 담당 등)은 값이 있을 때만 작은 표로 보여 줍니다 */
    var dutyHtml = '';
    if (r) {
      var mapped = ordMappedFields(d);
      var dutyItems = [];
      [['lead', '예배 인도'], ['prayer', '기도'], ['uupg', 'UUPG'], ['offering', '헌금 위원'],
       ['water', '강단 물'], ['kitchen', '주방 담당'], ['dishes', '설거지 담당'],
       ['communion', '성찬 담당'], ['cup', '분잔 담당'], ['bread', '분병 담당']].forEach(function (p) {
        if (r[p[0]] && !mapped[p[0]]) {
          dutyItems.push('<div class="oduty-i"><span class="k">' + esc(p[1]) + '</span><span class="v">' + esc(r[p[0]]) + '</span></div>');
        }
      });
      if (dutyItems.length) {
        dutyHtml = '<div class="oduty" aria-label="예배 담당">' +
          '<div class="oduty-h">예배 담당</div>' +
          '<div class="oduty-grid">' + dutyItems.join('') + '</div></div>';
      }
    }
    var sTitle = (r && r.title) || w.sermon;
    var sScr = (r && r.scripture) || w.scripture;
    var sPre = (r && r.preach) || w.preacher;

    var times = d.order.times.map(function (t) {
      return '<div class="row"><span class="k">' + esc(t.k) + '</span><span class="v">' + esc(t.v) + '</span></div>';
    }).join('');

    var weekday = d.order.weekday.map(function (t) {
      return '<div class="wk"><b>' + esc(t.k) + ' <span>' + esc(t.v) + '</span></b>' +
        (t.d ? '<p>' + esc(t.d) + '</p>' : '') + '</div>';
    }).join('');

    return '' +
      '<section class="sec" id="order">' +
        '<div class="sec-head">' +
          '<h2>주일 예배</h2><span class="en">' + esc(w.en || 'Order of Worship') + '</span>' +
          '<span class="at">' + esc(d.dateLong || '') + '</span>' +
        '</div>' +
        '<div class="worship-grid">' +
          '<div>' +
            '<div class="today">' +
              '<span class="lb">오늘의 말씀</span>' +
              '<span class="s">' + esc(sTitle) + '</span>' +
              '<span class="by">' + esc(sScr) + ' · ' + esc(sPre) + '</span>' +
            '</div>' +
            ordHtml +
            dutyHtml +
            (d.order.note ? '<p class="ord-note">' + esc(d.order.note) + '</p>' : '') +
          '</div>' +
          '<aside class="wcard">' +
            '<h3>' + esc(w.title || '주일예배') + '<span>' + esc(w.time) + ' · ' + esc(w.place) + '</span></h3>' +
            '<div class="wcard-cols">' +
              '<div><h4>예배 시간</h4>' + times + '</div>' +
              '<div><h4>평일 예배 · 집회</h4>' + weekday + '</div>' +
            '</div>' +
          '</aside>' +
        '</div>' +
      '</section>';
  }

  /* ── 02 알립니다 · 교우소식 ── */
  function secNotice(d) {
    var marks = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
    var blocks = d.notices.map(function (b) {
      var out = '<div class="nblock"><h3>' + esc(b.title) + '</h3>';
      if (b.items && b.items.length) {
        out += '<ul class="nlist">' + b.items.map(function (t, i) {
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
      '<div class="band-h">' + esc(d.offering.band) + '<span class="d">' + esc(d.offering.date) + ' 주일</span></div>' +
      '<div class="gift-body">' + d.offering.groups.map(function (g) {
        return '<div class="gift-row"><b>' + esc(g.k) + '</b><span>' + g.names.map(esc).join(', ') + '</span></div>';
      }).join('') + '</div></div>';

    return '' +
      '<section class="sec" id="notice">' +
        '<div class="sec-head"><h2>알립니다</h2><span class="en">News &amp; Notices</span><span class="at">교우소식</span></div>' +
        '<div class="welcome">' +
          '<span class="wb">' + esc(d.welcome.band) + '</span>' +
          d.welcome.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') +
        '</div>' +
        '<div class="nblocks">' + blocks + '</div>' +
        gift +
      '</section>';
  }

  /* ── 03 교회안내 · 섬김 ── */
  function kvRows(rows, fmt) {
    return rows.map(function (r) {
      var v = fmt ? fmt(r) : esc(r.v);
      return '<div class="kv"><span class="k">' + esc(r.k) + '</span><span class="v">' + v + '</span></div>';
    }).join('');
  }
  function secGuide(d) {
    var g = d.guide, p = g.pastor;

    var schedule = kvRows(g.schedule);
    var mealBy = {};
    (g.meal || []).forEach(function (r) { mealBy[r.k] = r; });
    var dutyRows = (g.prayer || []).map(function (r) {
      var m = mealBy[r.k] || {};
      return '<tr><td class="dt">' + esc(r.k) + '</td>' +
        '<td class="pg">' + esc(r.v || '') + '</td>' +
        '<td>' + esc(r.w || '') + '</td>' +
        '<td>' + esc(m.v || '') + '</td>' +
        '<td>' + esc(m.w || '') + '</td></tr>';
    }).join('');
    var dutyTbl = '<div class="duty-wrap"><table class="duty">' +
      '<thead><tr><th>날짜</th><th>대표기도</th><th>헌금</th><th>중식</th><th>섬김이</th></tr></thead>' +
      '<tbody>' + dutyRows + '</tbody></table></div>';
    var servants = kvRows(g.servants);
    var duty = kvRows(g.duty);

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

    return '' +
      '<section class="sec" id="guide">' +
        '<div class="sec-head"><h2>교회안내</h2><span class="en">Church &amp; Ministry</span><span class="at">섬김</span></div>' +
        '<div class="intro">' +
          (p.photo ? '<figure><img src="' + esc(p.photo) + '" alt="담임목사 ' + esc(p.name) + '"><figcaption>' + esc(p.name) + ' ' + esc(p.title) + ' · 말씀 선포</figcaption></figure>' : '') +
          '<div class="itext"><p>' + rich(g.intro) + '</p>' +
            '<div class="chips">' +
              '<span><b>주일예배</b>' + esc(d.worship.time) + '</span>' +
              '<span><b>예배 장소</b>' + esc(d.guide.place.address) + '</span>' +
              '<span><b>문의</b>' + esc(d.guide.place.tel) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="blocks">' +
          '<div class="blk">' +
            '<div class="band-h">' + esc(p.name) + ' ' + esc(p.title) + '</div>' +
            '<div class="body">' +
              '<div class="kv"><span class="k">학력</span></div>' +
              '<ul class="pastor-edu">' + edu + '</ul>' +
              '<div class="kv"><span class="k">소속</span></div>' +
              '<ul class="pastor-edu">' + belong + '</ul>' +
            '</div>' +
          '</div>' +
          '<div class="blk">' +
            '<div class="band-h">섬기는 사람들</div>' +
            '<div class="body servants">' + servants + duty + '</div>' +
          '</div>' +
          '<div class="blk">' +
            '<div class="band-h">대표기도 · 헌금 · 중식 · 섬김이</div>' +
            '<div class="body duty-body">' + dutyTbl + '</div>' +
          '</div>' +
          '<div class="blk">' +
            '<div class="band-h">담임목사 스케줄</div>' +
            '<div class="body schedule">' + schedule + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="gift" style="margin-top:26px">' +
          '<div class="band-h">유튜브 채널<span class="d">누르면 새 창에서 열립니다</span></div>' +
          '<div class="body" style="border:1px solid var(--line);border-top:0;border-radius:0 0 9px 9px;padding:12px 14px">' +
            '<div class="yt-list">' + yt + '</div>' +
          '</div>' +
        '</div>' +
        (d.youth ? '<div class="youth"><figure><img src="' + esc(d.youth.img) + '" alt="' + esc(d.youth.caption || d.youth.title) + '"></figure>' +
          '<div class="cap"><b>' + esc(d.youth.title) + '</b><span>' + esc(d.youth.caption || '') + '</span></div></div>' : '') +
      '</section>';
  }

  /* ── 04 UUPG ── */
  function secUupg(d) {
    var u = d.uupg;
    var no = (String(u.title).match(/제\s*(\d+)\s*번째/) || [])[1] || '';
    var name = String(u.title).replace(/^UUPG\s*제?\s*\d+\s*번째\s*:?\s*/, '');
    return '' +
      '<section class="sec" id="uupg">' +
        '<div class="sec-head"><h2>' + esc(u.band) + '</h2><span class="en">Unreached People Group</span></div>' +
        '<p class="sec-note">' + esc(u.bandNote) + '</p>' +
        '<div class="uupg-title"><h3>' + (no ? '제' + esc(no) + '번째 · ' : '') + esc(name) + '</h3>' +
          '<span class="en">' + esc(u.en) + '</span></div>' +
        '<p class="lead">' + esc(u.lead) + '</p>' +
        (u.img ? '<figure class="uupg-fig"><img src="' + esc(u.img) + '" alt="' + esc(u.imgAlt || name) + '">' +
          (u.imgCredit ? '<figcaption>' + esc(u.imgCredit) + '</figcaption>' : '') + '</figure>' : '') +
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
    if (!k) return '';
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
  function secLocation() {
    var p = d_place;
    return '' +
      '<section class="sec" id="location">' +
        '<div class="sec-head"><h2>오시는 길</h2><span class="en">Location</span></div>' +
        '<div class="loc-grid">' +
          '<div class="map-wrap">' +
            '<div class="map" id="juboMap" role="application" aria-label="글로벌비전교회 위치 지도"></div>' +
            '<p class="map-hint">지도를 손가락으로 끌어 옮기고, 두 손가락으로 확대·축소할 수 있습니다. 오른쪽 위에서 일반·위성·지형 지도를 바꿔 볼 수 있습니다.</p>' +
          '</div>' +
          '<div class="info">' +
            '<p class="addr">' + esc(p.address) + '</p>' +
            (p.near ? '<p class="near">' + esc(p.near) + '</p>' : '') +
            '<p class="tel">Tel. ' + esc(p.tel) + ' · Fax. ' + esc(p.fax) + '</p>' +
            '<p class="near">' + esc(p.home) + '</p>' +
            '<div class="links">' +
              '<a href="https://www.google.com/maps/search/?api=1&amp;query=37.5369018,127.0913471" target="_blank" rel="noopener">구글 지도로 보기</a>' +
              '<a href="https://map.naver.com/p/search/' + encodeURIComponent('글로벌비전교회') + '" target="_blank" rel="noopener">네이버지도로 보기</a>' +
              '<a href="https://map.kakao.com/link/to/' + encodeURIComponent('글로벌비전교회') + ',37.5369018,127.0913471" target="_blank" rel="noopener">카카오맵으로 보기</a>' +
              '<a class="pri" href="https://www.google.com/maps/dir/?api=1&amp;destination=37.5369018,127.0913471" target="_blank" rel="noopener">길찾기</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>';
  }

  /* ── 지도 (Leaflet · OpenStreetMap / Esri) ── */
  var juboMap = null;
  var d_place = null;
  var MAP_LAT = 37.5369018, MAP_LNG = 127.0913471;
  function initMap() {
    var el = document.getElementById('juboMap');
    if (!el) return;
    if (juboMap) { try { juboMap.remove(); } catch (e) {} juboMap = null; }
    if (!window.L) {
      el.innerHTML = '<div class="map-fail">지도를 불러오지 못했습니다. 아래 <b>구글·네이버·카카오 지도</b>로 확인해 주세요.</div>';
      return;
    }
    try {
      var map = L.map(el, {
        center: [MAP_LAT, MAP_LNG], zoom: 17, minZoom: 11, maxZoom: 19,
        scrollWheelZoom: false, dragging: true, touchZoom: true, tap: false,
        zoomControl: true, attributionControl: true
      });
      juboMap = map;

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

      var marker = L.marker([MAP_LAT, MAP_LNG]).addTo(map)
        .bindPopup('<b>글로벌비전교회</b><br>' + (d_place ? d_place.address : '서울 광진구 구의강변로3가길 33 (2층)'));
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

      setTimeout(function () { if (juboMap) juboMap.invalidateSize(); }, 250);
    } catch (e) {
      el.innerHTML = '<div class="map-fail">지도를 띄우지 못했습니다. 아래 지도 링크를 눌러 주세요.</div>';
    }
  }

  /* ── 화면 전체 ── */
  function render(d) {
    d_place = d.guide.place;
    $('#hDenom').textContent = d.cover.denomination;
    $('#hName').textContent = d.cover.name;
    $('#hEn').textContent = d.cover.en;
    $('#hVerse').innerHTML = esc(d.motto.verse) + '<span class="ref">(' + esc(d.motto.ref) + ')</span>';
    $('#hMotto').innerHTML = esc(d.cover.banner || '').replace(/(말씀|무릎)/g, '<b class="hl">$1</b>');
    $('#hMottoRef').textContent = '표어 · ' + (d.motto.text || '');
    document.title = '웹주보 · ' + d.cover.name + ' · ' + d.dateLabel;

    $('#hMeta').innerHTML =
      '<span class="key">' + esc(d.dateLabel) + '</span>' +
      '<span>' + esc(d.volume) + '</span>' +
      '<span>' + esc(d.season) + '</span>' +
      '<span>설립 ' + esc(d.founded) + '</span>' +
      '<span class="key">' + esc(d.issueShort) + '</span>';

    $('#sheet').innerHTML =
      secOrder(d) + secNotice(d) + secGuide(d) + secUupg(d) + secStudy(d) + secVision(d) + secLocation();

    $('#fName').textContent = d.footer.name;
    $('#fLine').textContent = '담임목사 ' + d.footer.pastor;
    $('#fElder').textContent = d.footer.elder + ' 장로';
    var staff = (d.guide && d.guide.servants) ? d.guide.servants.filter(function (s) {
      return ['부목사', '파트사역자', '전임사역자'].indexOf(s.k) >= 0;
    }).map(function (s) { return s.v; }) : [];
    $('#fStaff').textContent = staff.length ? ('교역자 ' + staff.join(' · ')) : '';
    $('#fAddr').textContent = d.footer.address;
    $('#fTel').textContent = 'Tel. ' + d.footer.tel + ' · Fax. ' + d.footer.fax;
    $('#fHome').textContent = d.footer.home;
    $('#fMotto').textContent = d.cover.banner;

    bindSectionNav();
    initMap();
  }

  function renderEmpty() {
    $('#sheet').innerHTML =
      '<div class="empty"><b>이 주 주보는 아직 등록되지 않았습니다</b>' +
      '<p>' + weekLabel(state.week) + ' 주일 주보는 관리자 화면에서 저장한 뒤 data 폴더에 넣으면 이 자리에 나타납니다.</p></div>';
    $$('#tabs a').forEach(function (a) { a.style.display = 'none'; });
  }

  /* ── 탭 이동 + 현재 위치 표시 ── */
  var onScrollHandler = null;
  function bindSectionNav() {
    if (onScrollHandler) {
      window.removeEventListener('scroll', onScrollHandler);
      window.removeEventListener('resize', onScrollHandler);
      onScrollHandler = null;
    }
    var links = $$('#tabs a');
    links.forEach(function (a) {
      a.style.display = document.querySelector(a.getAttribute('href')) ? '' : 'none';
    });
    var secs = links.map(function (a) { return document.querySelector(a.getAttribute('href')); }).filter(Boolean);

    function setActive(a, scrollTab) {
      links.forEach(function (x) { x.classList.toggle('on', x === a); });
      if (scrollTab && a) {
        var box = $('#tabsIn');
        var target = a.offsetLeft - box.clientWidth / 2 + a.offsetWidth / 2;
        box.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
      }
    }

    links.forEach(function (a) {
      a.onclick = function (e) {
        var el = document.querySelector(a.getAttribute('href'));
        if (!el) return;
        e.preventDefault();
        var top = el.getBoundingClientRect().top + window.pageYOffset - ($('#tabs').offsetHeight + 8);
        window.scrollTo({ top: top, behavior: 'smooth' });
        try { history.replaceState(null, '', a.getAttribute('href')); } catch (err) {}
        setActive(a, true);
      };
    });

    if (!secs.length) return;
    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var y = window.scrollY + $('#tabs').offsetHeight + 110;
        var cur = secs[0];
        for (var i = 0; i < secs.length; i++) {
          if (secs[i].getBoundingClientRect().top + window.scrollY <= y) cur = secs[i];
        }
        setActive(links[secs.indexOf(cur)], false);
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
    if (!list) return;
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
        '<p class="sheetx-hint" style="margin-top:0">홈 화면에 두고 주보 앱처럼 여시면, 새 주보가 올라올 때 앱을 열 때 자동으로 최신 주보를 받아옵니다.</p>' +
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
    var archList = $('#archList');
    if (archList) {
      archList.onclick = function (e) {
        var b = e.target.closest('.wk-item');
        if (!b) return;
        var sheet = b.closest('.sheet-bd');
        if (sheet) sheet.classList.remove('open');
        gotoWeek(b.dataset.week);
      };
    }
  }

  /* ── 예배 담당 · 설교자 공유 저장소(교육자 사역 앱과 같은 Firestore 문서) 읽기 ──
     · 익명 로그인(규칙 auth != null)으로 gd27/gvch-edu-state 문서를 읽고 onSnapshot 으로 바로 반영합니다.
     · 이 앱은 읽기만 합니다(쓰기는 교육자 사역 앱 · 홈페이지 관리자 페이지가 합니다).
     · 연결이 안 되면 아무 것도 바꾸지 않고 정적 주보 그대로 보여 줍니다. */
  var LIVE_ROSTER = { started: false, unsub: null };

  function loadScriptSeq(list, done) {
    var i = 0, failed = false;
    (function next() {
      if (failed) return;
      if (i >= list.length) { done(false); return; }
      var s = document.createElement('script');
      s.src = list[i++];
      s.async = false;
      s.onload = next;
      s.onerror = function () { failed = true; done(true); };
      document.head.appendChild(s);
    })();
  }

  function startLiveRoster() {
    if (LIVE_ROSTER.started || navigator.onLine === false) return;
    LIVE_ROSTER.started = true;
    loadScriptSeq([
      'js/firebase-config.js',
      'vendor/firebase-app-compat.js',
      'vendor/firebase-auth-compat.js',
      'vendor/firebase-firestore-compat.js'
    ], function (err) {
      if (err) { LIVE_ROSTER.started = false; return; }
      try {
        var CFG = window.FIREBASE_CONFIG;
        if (!CFG || !window.firebase) return;
        if (!(window.firebase.apps && window.firebase.apps.length)) window.firebase.initializeApp(CFG);
        var db = window.firebase.firestore();
        var auth = window.firebase.auth();
        auth.onAuthStateChanged(function (u) {
          if (u) { subscribeRoster(db); return; }
          auth.signInAnonymously().catch(function () { LIVE_ROSTER.started = false; });
        });
      } catch (e) { /* 정적 주보 그대로 */ }
    });
  }

  function subscribeRoster(db) {
    if (LIVE_ROSTER.unsub) return;
    try {
      LIVE_ROSTER.unsub = db.doc('gd27/gvch-edu-state').onSnapshot(function (snap) {
        var raw = snap && snap.exists ? (snap.data() || {}) : {};
        var map = (raw && raw.roster && typeof raw.roster === 'object') ? raw.roster : {};
        applyRoster(map);
      }, function () { /* 연결이 끊어지면 지금 화면을 그대로 둡니다 */ });
    } catch (e) {}
  }

  function applyRoster(map) {
    var before = JSON.stringify(state.roster || {});
    state.roster = map || {};
    if (before === JSON.stringify(state.roster)) return;
    var sec = document.getElementById('order');
    if (!sec || !state.data) return;
    var box = document.createElement('div');
    box.innerHTML = secOrder(state.data);
    var next = box.firstElementChild;
    if (next && sec.parentNode) { sec.parentNode.replaceChild(next, sec); bindSectionNav(); }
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
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - ($('#tabs').offsetHeight + 8), behavior: 'auto' });
      }, 60);
    }
    /* 첫 화면을 그린 뒤에 공유 저장소(예배 담당 · 설교자)를 읽습니다 — 느리거나 끊겨도 주보는 그대로 보입니다 */
    setTimeout(startLiveRoster, 350);
    window.addEventListener('online', function () { if (!LIVE_ROSTER.started) startLiveRoster(); });
  }

  boot();
})();
