/* 교회 웹주보 — 화면 조립 (남색 판)
   주보 내용은 모두 data/날짜.json 하나에서 읽습니다.
   주차 파일을 갈아 끼우면 예배순서·교우소식·교회안내·UUPG·성경공부·교회비전·오시는 길이 함께 갱신됩니다. */
(function () {
  'use strict';

  /* ── 교회 정보 설정 (js/config.js) ── */
  var CFG = window.CHURCH_CONFIG || {};
  var CHURCH = CFG.name || '우리 교회';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { week: null, data: null, index: { weeks: [], latest: null } };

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

  /* ── 주보 칸 — 이번 주 주보와 지난 주보가 함께 쓰는 공통 코드(js/sections.js) ── */
  var SEC = window.JuboSections;
  var d_place = null;
  function secOrder(d) { return SEC.order(d); }
  function secNotice(d) { return SEC.notice(d); }
  function secGuide(d) { return SEC.guide(d); }
  function secUupg(d) { return SEC.uupg(d); }
  function secStudy(d) { return SEC.study(d); }
  function secVision(d) { return SEC.vision(d); }
  function secLocation() { return SEC.location(SEC.mapOpts(d_place, 'juboMap')); }
  function initMap() { SEC.initMap(SEC.mapOpts(d_place, 'juboMap')); }

  /* ── 화면 전체 ── */
  function applyConfig(d) { return SEC.applyConfig(d); }

  function render(d) {
    applyConfig(d);
    d_place = d.guide.place;
    $('#hDenom').textContent = d.cover.denomination;
    $('#hName').textContent = d.cover.name;
    $('#hEn').textContent = d.cover.en;
    $('#hVerse').innerHTML = esc(d.motto.verse) + '<span class="ref">(' + esc(d.motto.ref) + ')</span>';
    $('#hMotto').textContent = d.cover.banner || '';
    $('#hMottoRef').textContent = '표어 · ' + (d.motto.text || '');
    document.title = CHURCH + ' 웹주보 · ' + d.dateLabel;

    $('#hMeta').innerHTML =
      '<span class="key">' + esc(d.dateLabel) + '</span>' +
      '<span>' + esc(d.volume) + '</span>' +
      '<span>' + esc(d.season) + '</span>' +
      '<span>설립 ' + esc(d.founded) + '</span>' +
      '<span class="key">' + esc(d.issueShort) + '</span>';

    $('#sheet').innerHTML =
      secOrder(d) + secNotice(d) + secGuide(d) + secUupg(d) + secStudy(d) + secVision(d) + secLocation();

    $('#fName').textContent = d.footer.name;
    $('#fLine').textContent = '담임목사 ' + d.footer.pastor + (d.footer.elder ? ' · ' + d.footer.elder + ' 장로' : '');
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

  /* ── 설치 권유 띠 ── */
  function bindInstallTip() {
    var tip = $('#installTip');
    if (!tip) return;
    var standalone = false;
    try {
      standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    } catch (e) {}
    var off = false;
    try { off = localStorage.getItem('jubo:installTip') === '1'; } catch (e) {}
    if (!standalone && !off) tip.hidden = false;
    $('#installTipBtn').onclick = function () { tip.hidden = true; $('#installBtn').click(); };
    $('#installTipClose').onclick = function () {
      tip.hidden = true;
      try { localStorage.setItem('jubo:installTip', '1'); } catch (e) {}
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

  /* ── 교회 정보 반영(색·로고·미리보기 표시) ── */
  function applyBrand() {
    var c = CFG.colors || {};
    if (c.primary) document.documentElement.style.setProperty('--primary', c.primary);
    if (c.navy) {
      document.documentElement.style.setProperty('--navy', c.navy);
      document.documentElement.style.setProperty('--navy-deep', c.navy);
    }
    if (CFG.logo) {
      var img = document.querySelector('.hero .mark');
      if (img) img.src = CFG.logo;
    }
    if (CFG.demo) {
      var bar = document.createElement('div');
      bar.className = 'demo-ribbon';
      bar.textContent = '판매용 미리보기 — 예시 교회 정보입니다';
      document.body.insertBefore(bar, document.body.firstChild);
    }
  }

  /* ── 시작 ── */
  async function boot() {
    if (!SEC || !SEC.order) {
      $('#sheet').innerHTML = '<div class="empty"><b>화면을 불러오지 못했습니다</b>' +
        '<p>js/sections.js 파일이 함께 올라갔는지 확인해 주세요.</p></div>';
      return;
    }
    applyBrand();
    bindSheets();
    bindInstall();
    bindInstallTip();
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
  }

  boot();
})();
