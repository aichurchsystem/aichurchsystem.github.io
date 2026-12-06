/* 웹주보 관리자 — 주간 입력 폼 (서버 없이 동작) */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var model = null;
  var base = null;

  function msg(t) {
    var m = $('#msg'); m.textContent = t; m.classList.add('show');
    clearTimeout(msg._t); msg._t = setTimeout(function () { m.classList.remove('show'); }, 2600);
  }
  function get(p) {
    return p.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, model);
  }
  function set(p, v) {
    var ks = p.split('.'), o = model;
    for (var i = 0; i < ks.length - 1; i++) o = o[ks[i]];
    o[ks[ks.length - 1]] = v;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function dateLabel(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    return p[0] + '. ' + p[1] + '. ' + p[2];
  }
  function issueShort(issue) { return String(issue || '').replace(/^제\s*/, '제 '); }

  /* ── 폼 채우기 ── */
  function fillBasic() {
    $('#f-week').value = model.week;
    $('#f-issue').value = model.issue;
    $('#f-volume').value = model.volume;
    $('#f-season').value = model.season;
    $('#f-motto').value = model.motto.text;
    $('#f-sermon').value = model.worship.sermon;
    $('#f-scripture').value = model.worship.scripture;
    $('#f-pray').value = model.order.groups[1].items[1].by;
    $('#f-offer').value = model.order.groups[2].items[1].by;
    $('#f-read').value = model.order.groups[1].items[2].by;
  }

  function fillOrder() {
    var h = '';
    model.order.groups.forEach(function (g, gi) {
      h += '<div class="ord-row grp"><span class="n"></span>' +
        '<input type="text" data-p="order.groups.' + gi + '.title" value="' + esc(g.title) + '">' +
        '<span></span></div>';
      g.items.forEach(function (it, ii) {
        h += '<div class="ord-row">' +
          '<span class="n">' + (it.raw ? '※' : esc(it.no || '')) + '</span>' +
          '<input type="text" data-p="order.groups.' + gi + '.items.' + ii + '.title" value="' + esc(it.title) + '">' +
          '<input type="text" data-p="order.groups.' + gi + '.items.' + ii + '.by" value="' + esc(it.by) + '">' +
          '</div>';
      });
    });
    $('#ordForm').innerHTML = h;
  }

  function fillNotices() {
    var h = '';
    model.notices.forEach(function (b, i) {
      h += '<div class="block"><h3>' + (i + 1) + '번 광고 묶음</h3>' +
        '<div class="row one"><div><label>제목</label>' +
        '<input type="text" data-p="notices.' + i + '.title" value="' + esc(b.title) + '"></div></div>' +
        '<label>내용 (한 줄에 하나)</label>' +
        '<textarea data-p="notices.' + i + '.items" data-lines="1">' + esc(b.items.join('\n')) + '</textarea>' +
        '</div>';
    });
    $('#noticeForm').innerHTML = h;
    $$('[data-lines]').forEach(function (el) {
      el.value = (get(el.dataset.p) || []).join('\n');
    });
  }

  function fillGift() {
    $('#giftForm').innerHTML = model.offering.groups.map(function (g, i) {
      return '<div class="gift-row">' +
        '<input type="text" data-p="offering.groups.' + i + '.k" value="' + esc(g.k) + '">' +
        '<input type="text" data-p="offering.groups.' + i + '.names" data-list="1" value="' + esc(g.names.join(', ')) + '">' +
        '</div>';
    }).join('');
  }

  function fillForms() {
    fillBasic(); fillOrder(); fillNotices(); fillGift();
    $$('[data-p]').forEach(function (el) {
      // 기본 값 다시 채우기 (동적 생성분 포함)
      var v = get(el.dataset.p);
      if (el.dataset.lines) el.value = Array.isArray(v) ? v.join('\n') : (v || '');
      else if (el.dataset.list) el.value = Array.isArray(v) ? v.join(', ') : (v || '');
      else if (!el.value && v != null) el.value = v;
    });
  }

  /* ── 입력 반영 ── */
  function bindInputs() {
    document.addEventListener('input', function (e) {
      var el = e.target;
      var p = el.dataset && el.dataset.p;
      if (!p) return;
      var v;
      if (el.dataset.lines) v = el.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      else if (el.dataset.list) v = el.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      else v = el.value;
      set(p, v);
      if (p === 'week') {
        model.dateLabel = dateLabel(v);
        model.dateLong = v.replace(/-0?/g, '년 ').replace(/ /g, ' ') + '일';
      }
      if (p === 'issue') model.issueShort = issueShort(v);
      if (p === 'worship.sermon') {
        var hi = null, hp = null;
        model.order.groups.forEach(function (g, gi) {
          g.items.forEach(function (it, ii) { if (it.hi) { hi = it; hp = 'order.groups.' + gi + '.items.' + ii + '.title'; } });
        });
        if (hi) {
          hi.title = '설교 [' + v + ']';
          var inp = document.querySelector('[data-p="' + hp + '"]');
          if (inp) inp.value = hi.title;
        }
      }
      if (p === 'worship.scripture') {
        var i0 = model.order.groups[1].items[2];
        i0.by = v || '이사야 9:2-7';
        var e0 = document.querySelector('[data-p="order.groups.1.items.2.by"]');
        if (e0) e0.value = i0.by;
      }
    });
    document.addEventListener('change', function (e) {
      if (e.target.id === 'f-week' || e.target.id === 'f-issue') {
        // 날짜·주차 표기 자동 반영
        if (e.target.id === 'f-week') {
          model.week = e.target.value;
          model.dateLabel = dateLabel(e.target.value);
        } else {
          model.issue = e.target.value;
          model.issueShort = issueShort(e.target.value);
        }
      }
    });
  }

  /* ── 동작 ── */
  function save(kind) {
    var json = JSON.stringify(model, null, 2);
    if (kind === 'download') {
      var blob = new Blob([json], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (model.week || 'jubo') + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
      msg((model.week || '주보') + '.json 을 내려받았습니다');
    } else if (kind === 'copy') {
      var done = function () { msg('JSON을 복사했습니다'); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(json).then(done, fb);
      else fb();
      function fb() {
        var ta = document.createElement('textarea');
        ta.value = json; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (err) { msg('복사가 되지 않았습니다'); }
        ta.remove();
      }
    }
  }

  function preview() {
    try {
      localStorage.setItem('jubo:draft', JSON.stringify({ week: model.week, data: model }));
      window.open('index.html?w=' + encodeURIComponent(model.week) + '&preview=1#1', '_blank');
      msg('미리보기를 새 탭에서 열었습니다');
    } catch (e) {
      msg('미리보기를 열 수 없습니다: ' + e.message);
    }
  }

  function applyLoaded(d) {
    model = clone(d);
    model.dateLabel = model.dateLabel || dateLabel(model.week);
    $('#f-paste').value = '';
    fillForms();
    msg('불러왔습니다 — ' + (model.week || ''));
  }

  async function loadList() {
    var idx = null;
    try { var r = await fetch('data/index.json'); if (r.ok) idx = await r.json(); } catch (e) {}
    if (!idx && window.JUBO_SEED) idx = window.JUBO_SEED.index;
    var weeks = ((idx && idx.weeks) || []).slice().sort().reverse();
    $('#f-load').innerHTML = weeks.map(function (w) {
      return '<option value="' + w + '">' + w + (idx && idx.latest === w ? ' (최근)' : '') + '</option>';
    }).join('') || '<option value="">저장된 주보 없음</option>';
    return weeks;
  }

  async function loadWeek(w) {
    var d = null;
    try { var r = await fetch('data/' + w + '.json'); if (r.ok) d = await r.json(); } catch (e) {}
    if (!d && window.JUBO_SEED && window.JUBO_SEED.weeks) d = window.JUBO_SEED.weeks[w];
    if (d) applyLoaded(d); else msg('해당 주보를 찾지 못했습니다: ' + w);
  }

  async function boot() {
    base = (window.JUBO_SEED && window.JUBO_SEED.weeks && window.JUBO_SEED.weeks['2026-11-29']) || null;
    var weeks = await loadList();
    var qs = new URLSearchParams(location.search);
    var w = qs.get('w') || weeks[0];
    if (w) await loadWeek(w);
    if (!model && base) applyLoaded(base);
    bindInputs();

    $('#btnPreview').addEventListener('click', preview);
    $('#btnDownload').addEventListener('click', function () { save('download'); });
    $('#btnCopy').addEventListener('click', function () { save('copy'); });
    $('#btnLoad').addEventListener('click', function () {
      var w = $('#f-load').value; if (w) loadWeek(w);
    });
    $('#btnPaste').addEventListener('click', function () {
      var t = $('#f-paste').value.trim();
      if (!t) { msg('붙여넣은 내용이 없습니다'); return; }
      try {
        var d = JSON.parse(t);
        if (!d.week || !d.order) throw new Error('주보 JSON 형식이 아닙니다');
        applyLoaded(d);
      } catch (e) { msg('JSON을 읽지 못했습니다: ' + e.message); }
    });
  }

  boot();
})();
