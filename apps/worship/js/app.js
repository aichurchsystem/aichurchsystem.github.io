/* 글로벌비전교회 웹주보 — 앱 로직
   정적 HTML/CSS/JS. 서버 없이 동작하며, data/<주차>.json 을 읽어 종이 주보 조판으로 그립니다. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var FACES = [
    { n: 1, label: '예배순서', title: '예배순서' },
    { n: 2, label: '알립니다', title: '알립니다 / 교우소식' },
    { n: 3, label: '교회안내', title: '교회안내 / 상담사역' },
    { n: 4, label: '말씀·선교', title: '말씀과 선교' }
  ];

  var state = {
    week: null,
    face: 1,
    data: null,
    index: { weeks: [], latest: null },
    fs: 1,
    theme: 'paper',
    loading: true
  };

  /* ───────────── 도우미 ───────────── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function rich(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function weekLabel(w) { return w ? w.replace(/-/g, '. ') : ''; }
  function addDays(w, n) {
    var p = w.split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function toast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, ms || 2200);
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  /* ───────────── 자료 읽기 ───────────── */
  function seedIndex() {
    return (window.JUBO_SEED && window.JUBO_SEED.index) || { weeks: [], latest: null };
  }
  function seedWeek(w) {
    return (window.JUBO_SEED && window.JUBO_SEED.weeks && window.JUBO_SEED.weeks[w]) || null;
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

  async function getJSON(path) {
    try {
      var r = await fetch(path, { cache: 'no-store' });
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { return null; }
  }

  /* ───────────── 면 그리기 ───────────── */

  function brand() {
    return '<span class="brand"><img src="img/logo-mark.png" alt="">' +
      '<b>글로벌비전교회</b></span>';
  }

  function band(o) {
    return '' +
      '<div class="band' + (o.deep ? ' deep' : '') + (o.slim ? ' slim' : '') + '">' +
      '<span class="ghost">' + esc(o.ghost) + '</span>' +
      brand() +
      '<h2>' + esc(o.title) + '</h2>' +
      (o.page ? '<span class="page">제' + o.page + '면</span>' : '<span class="page"></span>') +
      '</div>' +
      (o.note ? '<div class="band-note">' + esc(o.note) + '</div>' : '');
  }

  function face1(d) {
    var c = d.cover, w = d.worship;
    return '' +
    '<div class="face-inner">' +
      '<figure class="cover-sheet">' +
        '<picture>' +
          '<source srcset="img/cover.webp" type="image/webp">' +
          '<img src="img/cover.jpg" width="861" height="1331" decoding="async" ' +
            'alt="' + esc(c.name) + ' 주보 표지 — 로고, ' + esc(c.en) + ', 영문 인용구 ' + esc(c.verseRef) +
            ', 세로쓰기 Sola Scriptura, 사람 형상, 표어 ' + esc(c.banner) + '">' +
        '</picture>' +
      '</figure>' +

      '<div class="issue-line">' +
        '<span class="f">[설립: ' + esc(d.founded) + ']</span>' +
        '<span class="d">' + esc(d.dateLabel) + '</span>' +
        '<span class="i">[' + esc(d.issueShort) + ']</span>' +
        '<span class="s">' + esc(d.season) + '</span>' +
      '</div>' +
      '<div class="motto-line">' +
        '<span class="lb">' + esc(d.motto.label) + '</span>' +
        '<span class="tx">' + esc(d.motto.text) + '</span>' +
        '<span class="rf">(' + esc(d.motto.ref) + ')</span>' +
      '</div>' +

      '<div class="sect">' +
        '<div class="ord-head">' +
          '<div class="t">' + esc(w.title) + ' <span>' + esc(w.en) + '</span></div>' +
          '<div class="time">' + esc(w.time) + ' · ' + esc(w.place) + '</div>' +
        '</div>' +
        '<table class="ord">' +
          '<colgroup><col><col style="width:6.2rem"></colgroup>' +
          '<tbody>' +
          d.order.groups.map(function (g) {
            return '<tr class="grp"><td colspan="2"><span>' + esc(g.title) + '</span></td></tr>' +
              g.items.map(function (it) {
                if (it.raw) {
                  return '<tr class="raw"><td>※ ' + esc(it.title) +
                    (it.en ? ' <span class="en">' + esc(it.en) + '</span>' : '') + '</td>' +
                    '<td class="by">' + esc(it.by) + '</td></tr>';
                }
                return '<tr' + (it.hi ? ' class="hi"' : '') + '>' +
                  '<td class="ti">' + esc(it.title) +
                    (it.en ? '<span class="en">' + esc(it.en) + '</span>' : '') +
                    (it.sub ? '<span class="sub">' + esc(it.sub) + '</span>' : '') +
                    (it.note ? '<span class="sub">' + esc(it.note) + '</span>' : '') +
                  '</td>' +
                  '<td class="by">' + esc(it.by) + '</td></tr>';
              }).join('');
          }).join('') +
          '</tbody></table>' +

        '<div class="mini">' +
          '<span class="cap">예배 시간</span>' +
          '<table><tbody>' + d.order.times.map(function (t) {
            return '<tr><td>' + esc(t.k) + '</td><td>' + esc(t.v) + '</td></tr>';
          }).join('') + '</tbody></table>' +
        '</div>' +

        '<div class="mini">' +
          '<span class="cap">평일 예배</span>' +
          d.order.weekday.map(function (t) {
            return '<div class="wkrow"><div class="wk-k">' + esc(t.k) + ' <b>' + esc(t.v) + '</b></div>' +
              '<div class="wk-d">' + esc(t.d) + '</div></div>';
          }).join('') +
        '</div>' +

        (d.order.note ? '<div class="ord-pill">' + esc(d.order.note) + '</div>' : '') +
      '</div>' +

      '<div class="paper-foot">' +
        '<div class="qr"><img src="img/qr-gvch.png" alt="교회 홈페이지 QR"></div>' +
        '<div class="ft-t"><b>담임목사 ' + esc(d.footer.pastor) + ' · ' + esc(d.footer.elder) + ' 장로</b>' +
          '<span>' + esc(d.footer.address) + ' · Tel ' + esc(d.footer.tel) + '</span>' +
          '<span>' + esc(d.footer.home) + '</span></div>' +
      '</div>' +
    '</div>';
  }

  function face2(d) {
    var out = '<div class="face-inner">' +
      band({ title: FACES[1].title, ghost: 'INFORMATION', page: 2 }) +
      '<div class="welcome">' +
        '<span class="wb">' + esc(d.welcome.band) + '</span>' +
        d.welcome.lines.map(function (l) { return '<p>※ ' + esc(l) + '</p>'; }).join('') +
      '</div>';

    d.notices.forEach(function (b) {
      out += '<div class="nblock"><h3>' + esc(b.title) + '</h3><ul class="nlist">' +
        b.items.map(function (t, i) {
          return '<li><span class="n">' + ['①', '②', '③', '④', '⑤', '⑥'][i] + '</span><span>' + rich(t) + '</span></li>';
        }).join('') + '</ul>';
      if (b.mottoBlock) {
        var m = b.mottoBlock;
        out += '<div class="motto-box">' +
          '<div class="q">' + esc(m.text) + '</div>' +
          '<div class="v">' + esc(m.verse) + '</div>' +
          '<div class="r">' + esc(m.ref) + '</div>' +
          '<div class="lab">' + esc(m.label) + '</div>' +
          '<ol>' + m.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
          '</div>';
      }
      out += '</div>';
    });

    var g = d.offering;
    out += '<div class="band deep slim"><h2>' + esc(g.band) + '</h2>' +
      '<span class="page">' + esc(g.date) + '</span></div>' +
      '<div class="gift">' + g.groups.map(function (row) {
        return '<div class="gift-row"><b>' + esc(row.k) + '</b><span>' + row.names.map(esc).join(', ') + '</span></div>';
      }).join('') + '</div>' +
      mottoFoot(d);

    return out + '</div>';
  }

  function mottoFoot(d) {
    return '<div class="motto-foot">' +
      '<svg width="24" height="32" viewBox="0 0 52 68" aria-hidden="true">' +
        '<circle cx="26" cy="14" r="7" fill="#FBF8F0" opacity=".9"/>' +
        '<rect x="22" y="19" width="8" height="16" fill="#FBF8F0" opacity=".9"/>' +
        '<path d="M8 62c0-13 7-20 12-22h12c5 2 12 9 12 22z" fill="#FBF8F0" opacity=".9"/>' +
      '</svg>' +
      '<span>' + esc(d.cover.banner) + '</span>' +
    '</div>';
  }

  function face3(d) {
    var g = d.guide, p = g.place;
    var out = '<div class="face-inner">' +
      band({ title: FACES[2].title, ghost: 'MINISTRY', page: 3 }) +
      '<div class="intro">' +
        (g.pastor.photo ? '<img class="pimg" src="' + esc(g.pastor.photo) + '" alt="담임목사 ' + esc(g.pastor.name) + '">' : '') +
        '<div class="itext">' + rich(g.intro) + '</div>' +
      '</div>' +

      '<div class="nblock"><div class="tbl-h" style="margin-top:0">담임목사 소개</div>' +
        '<div class="two-col">' +
          '<ul class="bullets">' + g.pastor.col1.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
          '<ul class="bullets">' + g.pastor.col2.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
        '</div>' +
      '</div>' +

      '<div class="nblock"><div class="tbl-h">담임목사 스케줄</div>' +
        '<table class="kv"><tbody>' + g.schedule.map(function (r) {
          return '<tr><td>' + esc(r.k) + '</td><td>' + esc(r.v) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +

      '<div class="nblock"><div class="tbl-h">대표기도 &amp; 헌금위원</div>' +
        '<table class="kv"><tbody>' + g.prayer.map(function (r) {
          return '<tr><td>' + esc(r.k) + '</td><td>' + esc(r.v) + ' / ' + esc(r.w) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +

      '<div class="nblock"><div class="tbl-h">중식담당 &amp; 섬김이</div>' +
        '<table class="kv"><tbody>' + g.meal.map(function (r) {
          return '<tr><td>' + esc(r.k) + '</td><td>' + esc(r.v) + (r.w ? ' / ' + esc(r.w) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +

      '<div class="nblock"><div class="tbl-h">예배 시간</div>' +
        '<table class="kv"><tbody>' + d.order.times.map(function (r) {
          return '<tr><td>' + esc(r.k) + '</td><td>' + esc(r.v) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +

      '<div class="nblock"><div class="tbl-h">섬기는 사람들</div>' +
        '<table class="kv"><tbody>' + g.servants.map(function (r) {
          var v = String(r.v).split(' · ').map(function (n) { return '<span class="nm">' + esc(n) + '</span>'; }).join('');
          return '<tr><td>' + esc(r.k) + '</td><td>' + v + '</td></tr>';
        }).join('') + '</tbody></table>' +
        '<div class="duty">' + g.duty.map(function (r) {
          return '<div><span class="k">' + esc(r.k) + '</span><span>' + esc(r.v) + '</span></div>';
        }).join('') + '</div>' +
      '</div>' +

      '<div class="nblock"><h3>오시는 길</h3>' +
        '<div class="map"><div class="pin"><span class="dot"></span><span>글로벌비전교회</span></div>' +
          '<span class="tag">지도 자리</span></div>' +
        '<div class="where"><b>' + esc(p.address) + '</b></div>' +
        '<div class="near">' + esc(p.near) + '</div>' +
        '<div class="near">Tel ' + esc(p.tel) + ' · Fax ' + esc(p.fax) + '</div>' +
        '<div class="links">' +
          '<a href="https://map.naver.com/p/search/' + encodeURIComponent('글로벌비전교회') + '" target="_blank" rel="noopener">네이버 지도</a>' +
          '<a href="https://map.kakao.com/link/search/' + encodeURIComponent('글로벌비전교회') + '" target="_blank" rel="noopener">카카오맵</a>' +
          '<a class="pri" href="https://map.naver.com/p/directions/-/-/' + encodeURIComponent('글로벌비전교회') + '/-/car" target="_blank" rel="noopener">길찾기</a>' +
        '</div>' +
      '</div>' +

      '<div class="nblock"><h3>주일예배 생중계</h3>' +
        '<div class="live"><div class="in"><span class="pl"></span>' +
          '<div class="t">주일 오전 10:45 생중계</div>' +
          '<div class="s">유튜브 생중계 화면이 들어갈 자리입니다.</div></div>' +
          '<span class="tag">임베드 자리</span></div>' +
        '<div class="links"><a href="https://www.youtube.com/results?search_query=' + encodeURIComponent('글로벌비전교회 예배실황') + '" target="_blank" rel="noopener">유튜브에서 예배 보기</a></div>' +
      '</div>' +

      '<div class="nblock"><h3>글로벌비전교회 유튜브 채널 안내</h3>' +
        g.youtube.map(function (y) {
          return '<div class="yt"><span class="play"></span><span class="k">' + esc(y.k) + '</span><span class="v">' + esc(y.v) + '</span></div>';
        }).join('') +
        '<div class="links" style="margin-top:.5rem">' +
          '<a href="https://www.youtube.com/results?search_query=' + encodeURIComponent('글로벌비전교회') + '" target="_blank" rel="noopener">예배실황 보기</a>' +
          '<a href="https://www.youtube.com/results?search_query=' + encodeURIComponent('박재용목사 설교') + '" target="_blank" rel="noopener">설교·강의 보기</a>' +
        '</div>' +
      '</div>' +

      mottoFoot(d) +
    '</div>';
    return out;
  }

  function face4(d) {
    var u = d.uupg, k = d.catechism, v = d.vision;
    return '' +
    '<div class="face-inner">' +
      '<div class="uupg-band"><span class="ghost">558</span>' +
        brand() +
        '<span class="page">제4면</span>' +
        '<h2>' + esc(u.band) + '</h2>' +
        '<p>' + esc(u.bandNote) + '</p>' +
      '</div>' +
      '<div class="uupg">' +
        '<div class="lead">' + esc(u.lead) + '</div>' +
        '<h3>' + esc(u.title) + '</h3>' +
        '<div class="en">' + esc(u.en) + '</div>' +
        u.body.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
        '<div class="src">(' + esc(u.source) + ')</div>' +
        u.declare.map(function (b) {
          return '<div class="declare"><h4>' + esc(b.h) + '</h4><p>' + esc(b.b) + '</p></div>';
        }).join('') +
      '</div>' +

      band({ title: k.band, ghost: 'CATECHISM', page: 4, deep: true, note: k.bandNote }) +
      '<div class="cat">' +
        '<h3>' + esc(k.title) + '</h3>' +
        '<div class="wk">' + esc(k.week) + '</div>' +
        '<div class="q">' + esc(k.q) + '</div>' +
        '<div class="a">' + esc(k.a) + '</div>' +
        '<div class="refs">' + k.refs.map(esc).join('<br>') + '</div>' +
      '</div>' +

      band({ title: v.band, ghost: 'VISION', slim: true }) +
      '<div class="vision">' + v.items.map(function (it) {
        return '<div class="vis">' +
          '<img src="' + esc(it.img) + '" alt="' + esc(it.s) + '">' +
          '<div><div class="k">' + esc(it.en) + '</div>' +
            '<div class="s">' + esc(it.s) + '</div>' +
            '<p>' + esc(it.p) + '</p></div>' +
        '</div>';
      }).join('') + '</div>' +
    '</div>';
  }

  function emptyFace() {
    return '<div class="face-inner">' +
      band({ title: '주보', ghost: 'BULLETIN', page: 1, slim: true }) +
      '<div class="empty"><div class="t">이 주 주보는 아직 등록되지 않았습니다</div>' +
      '<div class="s">' + esc(weekLabel(state.week)) + ' 주일 주보는 관리자 화면에서 등록하면 이 자리에 나타납니다.</div>' +
      '<div class="links" style="margin-top:1rem"><a href="?w=' + esc(state.index.latest || '') + '">최근 주보 보기</a></div></div></div>';
  }

  /* ───────────── 화면 조립 ───────────── */
  function render() {
    var track = $('#track');
    var d = state.data;

    if (!d) {
      track.innerHTML = '<section class="face on" data-face="1">' + emptyFace() + '</section>';
      $('#facesNav').classList.add('off');
      $$('#facesNav button').forEach(function (b) { b.classList.toggle('on', b.dataset.face === '1'); });
      $('#wkDate').textContent = weekLabel(state.week);
      $('#wkSub').textContent = '등록된 주보 없음';
      return;
    }

    track.innerHTML =
      '<section class="face" data-face="1">' + face1(d) + '</section>' +
      '<section class="face" data-face="2">' + face2(d) + '</section>' +
      '<section class="face" data-face="3">' + face3(d) + '</section>' +
      '<section class="face" data-face="4">' + face4(d) + '</section>';

    $('#facesNav').classList.remove('off');
    $('#wkDate').textContent = d.dateLabel + ' (' + d.issue + ')';
    $('#wkSub').textContent = d.volume + ' · ' + d.season + ' · ' + d.worship.title;
    setFace(state.face, true, true);
  }

  function setFace(n, silent, instant) {
    n = Math.max(1, Math.min(4, n));
    var prev = state.face;
    state.face = n;
    $$('#track .face').forEach(function (f) {
      var on = +f.dataset.face === n;
      f.classList.remove('slide-r', 'slide-l');
      f.classList.toggle('on', on);
      if (on && !instant && prev !== n) {
        void f.offsetWidth;
        f.classList.add(n > prev ? 'slide-r' : 'slide-l');
        f.scrollTop = 0;
      }
    });
    $$('#facesNav button').forEach(function (b) {
      b.classList.toggle('on', +b.dataset.face === n);
      b.setAttribute('aria-current', +b.dataset.face === n ? 'page' : 'false');
    });
    if (!silent) {
      try { history.replaceState(null, '', '#' + n); } catch (e) {}
    }
  }

  function renderArch() {
    var list = $('#archList');
    var weeks = (state.index.weeks || []).slice().sort().reverse();
    if (state.week && weeks.indexOf(state.week) < 0 && state.data) weeks.unshift(state.week);
    if (!weeks.length) { list.innerHTML = '<p class="hint">아직 등록된 주보가 없습니다.</p>'; return; }
    list.innerHTML = weeks.map(function (w) {
      var cur = w === state.week;
      return '<button class="wk-item' + (cur ? ' cur' : '') + '" data-week="' + w + '">' +
        '<span class="dd">' + weekLabel(w) + '</span>' +
        '<span class="ii">' + (w === state.index.latest ? '최근 주보' : '주일 주보') + '</span>' +
        '<span class="go">' + (cur ? '보는 중' : '열기 →') + '</span></button>';
    }).join('');
  }

  /* ───────────── 주차 이동 ───────────── */
  async function gotoWeek(w, face) {
    state.week = w;
    state.loading = true;
    var known = !state.index.weeks.length || state.index.weeks.indexOf(w) >= 0;
    var d = draft(w) || (known ? await getJSON('data/' + w + '.json') : null) || seedWeek(w);
    state.data = d;
    state.loading = false;
    if (!d && !state.index.weeks.length) { state.index.weeks = Object.keys((window.JUBO_SEED && window.JUBO_SEED.weeks) || {}); }
    try {
      var q = '?w=' + w + (draft(w) ? '&preview=1' : '') + (face ? '#' + face : '');
      history.replaceState(null, '', q);
    } catch (e) {}
    render();
    renderArch();
  }

  function shiftWeek(delta) {
    if (!state.week) return;
    gotoWeek(addDays(state.week, delta * 7), state.face);
  }

  /* ───────────── 주보 카드 (PNG) ───────────── */
  function drawCard() {
    var d = state.data;
    if (!d) { toast('주보가 없습니다'); return; }
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var x = cv.getContext('2d');
    var SERIF = '"주보명조","Noto Serif CJK KR",serif';
    var SANS = '"주보고딕","Noto Sans CJK KR",sans-serif';

    x.fillStyle = '#FBFAF4'; x.fillRect(0, 0, W, H);
    /* 표지 청색 띠 */
    x.fillStyle = '#5B7FB4'; x.fillRect(0, 0, W, 500);
    x.fillStyle = 'rgba(255,255,255,.09)'; x.fillRect(W - 130, 0, 130, 500);
    x.textAlign = 'left';
    x.fillStyle = 'rgba(255,255,255,.92)'; x.font = '400 30px ' + SANS;
    x.fillText(d.cover.denomination, 70, 92);
    x.fillStyle = '#fff'; x.font = '900 84px ' + SANS;
    x.fillText(d.cover.name, 68, 190);
    x.fillStyle = 'rgba(255,255,255,.88)'; x.font = '400 24px ' + SANS;
    x.fillText(d.cover.en.toUpperCase(), 70, 232);
    x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '600 26px ' + SANS;
    x.fillText('[설립: ' + d.founded + ']   ' + d.volume + '   ' + d.issue, 70, 296);
    x.font = '800 46px ' + SANS;
    x.fillText(d.dateLabel + '   ' + d.season, 70, 362);
    x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '600 25px ' + SANS;
    x.fillText('표어  ' + d.motto.text + '  (' + d.motto.ref + ')', 70, 420);

    /* 설교 */
    var y = 570;
    x.fillStyle = '#2B4368'; x.fillRect(70, y - 34, 6, 42);
    x.fillStyle = '#181A1D'; x.font = '800 34px ' + SANS;
    x.fillText('주일예배 설교', 96, y);
    y += 74;
    x.fillStyle = '#181A1D'; x.font = '700 52px ' + SERIF;
    y = wrapText(x, '“' + d.worship.sermon + '”', 70, y, W - 150, 68);
    y += 44;
    x.fillStyle = '#5B626D'; x.font = '500 28px ' + SANS;
    x.fillText(d.worship.scripture + '  ·  ' + d.worship.preacher, 70, y);
    y += 56;

    /* 요약 줄 */
    var rows = [
      ['예배', d.worship.time + ' · ' + d.worship.place],
      ['예배기도', '신창욱 전도사'],
      ['봉헌', '권윤진 자매']
    ];
    rows.forEach(function (r) {
      x.strokeStyle = 'rgba(43,67,104,.22)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(70, y + 26); x.lineTo(W - 70, y + 26); x.stroke();
      x.fillStyle = '#5B626D'; x.font = '600 27px ' + SANS; x.fillText(r[0], 70, y);
      x.fillStyle = '#181A1D'; x.font = '700 29px ' + SANS;
      x.textAlign = 'right'; x.fillText(r[1], W - 70, y); x.textAlign = 'left';
      y += 46;
    });

    /* 예배 시간 요약 */
    y += 24;
    x.strokeStyle = 'rgba(43,67,104,.22)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(70, y); x.lineTo(W - 70, y); x.stroke();
    y += 44;
    x.fillStyle = '#2B4368'; x.font = '800 28px ' + SANS;
    x.fillText('예배 시간', 70, y);
    var times = (d.order.times || []).slice(0, 4);
    times.forEach(function (t, i) {
      var col = i % 2, row = Math.floor(i / 2);
      var tx = 70 + col * ((W - 140) / 2);
      var ty = y + 44 + row * 42;
      x.fillStyle = '#5B626D'; x.font = '600 24px ' + SANS;
      x.fillText(t.k, tx, ty);
      x.fillStyle = '#181A1D'; x.font = '700 25px ' + SANS;
      x.textAlign = 'right'; x.fillText(t.v, tx + (W - 140) / 2 - 30, ty); x.textAlign = 'left';
    });

    /* 표어 띠 */
    var by = H - 300;
    x.fillStyle = '#F3F0E6'; x.fillRect(62, by, W - 124, 148);
    x.fillStyle = '#35527F'; x.fillRect(62, by, 8, 148);
    x.fillStyle = '#181A1D'; x.font = '800 33px ' + SANS;
    x.fillText(d.cover.banner, 98, by + 62);
    x.fillStyle = '#5B626D'; x.font = '500 24px ' + SANS;
    x.fillText(d.motto.verse + ' · ' + d.motto.ref, 98, by + 106);

    /* 바닥 띠 */
    x.fillStyle = '#35527F'; x.fillRect(0, H - 132, W, 132);
    x.fillStyle = '#fff'; x.font = '700 30px ' + SANS;
    x.fillText(d.footer.name, 70, H - 76);
    x.fillStyle = 'rgba(255,255,255,.82)'; x.font = '400 23px ' + SANS;
    x.fillText(d.footer.address + ' · Tel ' + d.footer.tel, 70, H - 38);
    x.textAlign = 'right'; x.fillStyle = 'rgba(255,255,255,.9)';
    x.fillText(d.footer.home, W - 70, H - 38); x.textAlign = 'left';

    cv.toBlob(function (blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '글로벌비전교회-주보-' + state.week + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      toast('주보 카드를 저장했습니다');
    }, 'image/png');
    closeSheets();
  }

  function wrapText(ctx, text, x, y, maxW, lh) {
    var words = text.split(''), line = '', lines = [];
    for (var i = 0; i < words.length; i++) {
      var test = line + words[i];
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = words[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    lines.forEach(function (l, i) { ctx.fillText(l, x, y + i * lh); });
    return y + (lines.length - 1) * lh;
  }

  /* ───────────── 공유 ───────────── */
  function shareUrl() {
    var base = location.href.split('?')[0].split('#')[0];
    return base + '?w=' + state.week + '#' + state.face;
  }
  function copyText(txt, ok) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(txt).then(ok).catch(fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('복사가 되지 않았습니다. 주소창의 주소를 길게 눌러 복사해 주세요.'); }
      ta.remove();
    }
  }
  async function shareNative() {
    var d = state.data;
    var data = {
      title: d ? d.cover.name + ' 주보 ' + d.dateLabel : '글로벌비전교회 주보',
      text: d ? d.dateLabel + ' ' + d.season + ' · ' + d.motto.text + ' · 설교 ' + d.worship.sermon : '',
      url: shareUrl()
    };
    if (navigator.share) {
      try { await navigator.share(data); } catch (e) { /* 사용자가 취소 */ }
    } else {
      copyText(data.text + '\n' + data.url, function () { toast('링크를 복사했습니다. 카카오톡에 붙여넣어 보내세요.'); });
    }
    closeSheets();
  }

  /* ───────────── 이벤트 ───────────── */
  function closeSheets() {
    $('#archSheet').classList.remove('open');
    $('#shareSheet').classList.remove('open');
  }

  function bind() {
    $$('#facesNav button').forEach(function (b) {
      b.addEventListener('click', function () { setFace(+b.dataset.face); });
    });
    $('#prevWeek').addEventListener('click', function () { shiftWeek(-1); });
    $('#nextWeek').addEventListener('click', function () { shiftWeek(1); });
    $('#archBtn').addEventListener('click', function () { renderArch(); $('#archSheet').classList.add('open'); });
    $('#archList').addEventListener('click', function (e) {
      var b = e.target.closest('.wk-item');
      if (!b) return;
      closeSheets();
      gotoWeek(b.dataset.week);
    });
    $$('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { $('#' + b.dataset.close).classList.remove('open'); });
    });
    $$('.backdrop').forEach(function (b) {
      b.addEventListener('click', function (e) { if (e.target === b) b.classList.remove('open'); });
    });

    $('#fsUp').addEventListener('click', function () { setFS(state.fs + 1); });
    $('#fsDown').addEventListener('click', function () { setFS(state.fs - 1); });
    $('#themeBtn').addEventListener('click', function () { setTheme(state.theme === 'night' ? 'paper' : 'night'); });

    $('#shareBtn').addEventListener('click', function () { $('#shareSheet').classList.add('open'); });
    $('#shareLink').addEventListener('click', function () {
      copyText(shareUrl(), function () { toast('링크를 복사했습니다'); });
      closeSheets();
    });
    $('#shareKakao').addEventListener('click', shareNative);
    $('#shareCard').addEventListener('click', drawCard);
    $('#cardBtn').addEventListener('click', drawCard);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') setFace(state.face + 1);
      if (e.key === 'ArrowLeft') setFace(state.face - 1);
    });
    window.addEventListener('hashchange', function () {
      var n = +location.hash.replace('#', '');
      if (n >= 1 && n <= 4) setFace(n);
    });

    /* 좌우 스와이프로 면 넘기기 */
    var sx = 0, sy = 0, dragging = false;
    $('#track').addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; dragging = true;
    }, { passive: true });
    $('#track').addEventListener('touchend', function (e) {
      if (!dragging) return;
      dragging = false;
      var dx = e.changedTouches[0].clientX - sx;
      var dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        setFace(state.face + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
  }

  var FS_STEPS = [1, 1.08, 1.16, 1.24];
  function setFS(i, quiet) {
    i = Math.max(0, Math.min(FS_STEPS.length - 1, i));
    state.fs = i;
    document.documentElement.style.setProperty('--fs', FS_STEPS[i]);
    store('jubo:fs', String(i));
    if (quiet) return;
    toast(i === 0 ? '기본 글자 크기' : '글자 크기 ' + (i + 1) + '단계');
  }
  function setTheme(t) {
    state.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    store('jubo:theme', t);
    var b = $('#themeBtn');
    b.classList.toggle('on', t === 'night');
    b.setAttribute('aria-pressed', t === 'night' ? 'true' : 'false');
    b.innerHTML = '<span class="a">' + (t === 'night' ? '☀' : '◐') + '</span>' + (t === 'night' ? '밝게' : '다크');
  }

  /* ───────────── 시작 ───────────── */
  async function boot() {
    var qs = new URLSearchParams(location.search);
    state.index = (await getJSON('data/index.json')) || seedIndex();
    state.week = qs.get('w') || state.index.latest || (state.index.weeks || []).slice(-1)[0] || '2026-11-29';
    setTheme(store('jubo:theme') || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'paper'));
    setFS(store('jubo:fs') ? +store('jubo:fs') : 0, true);
    bind();
    var n = +location.hash.replace('#', '');
    state.face = n >= 1 && n <= 4 ? n : 1;
    await gotoWeek(state.week, state.face);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  boot();
})();
