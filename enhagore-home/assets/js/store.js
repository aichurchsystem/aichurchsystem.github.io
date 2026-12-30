/* 목회도구 스토어 — 메뉴와 신청서 검증 (서버 없음) */
(function () {
  'use strict';

  /* ── 모바일 메뉴 ── */
  var btn = document.getElementById('menuBtn');
  var panel = document.getElementById('mobileNav');
  if (btn && panel) {
    btn.addEventListener('click', function () {
      var open = panel.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    });
  }

  /* ── 신청서 ── */
  var form = document.getElementById('applyForm');
  if (!form) return;

  var receipt = document.getElementById('receipt');
  var receiptBody = document.getElementById('receiptBody');
  var agreeErr = document.getElementById('agreeErr');
  var summaryText = '';

  function field(name) { return form.querySelector('[data-field="' + name + '"]'); }
  function bad(name, on) {
    var el = field(name);
    if (el) el.classList.toggle('is-bad', !!on);
  }
  function val(name) {
    var el = form.querySelector('[name="' + name + '"]');
    return el ? el.value.trim() : '';
  }
  function digits(s) { return (s || '').replace(/[^0-9]/g, ''); }

  var rules = {
    name: function () { return val('name').length >= 2; },
    church: function () { return val('church').length >= 2; },
    phone: function () { return digits(val('phone')).length >= 9 && digits(val('phone')).length <= 11; },
    email: function () { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val('email')); },
    programs: function () { return form.querySelectorAll('input[name="program"]:checked').length > 0; }
  };

  ['name', 'church', 'phone', 'email'].forEach(function (n) {
    var el = form.querySelector('[name="' + n + '"]');
    if (el) el.addEventListener('input', function () { bad(n, false); });
  });
  form.querySelectorAll('input[name="program"]').forEach(function (el) {
    el.addEventListener('change', function () { bad('programs', false); });
  });

  function programs() {
    return Array.prototype.map.call(
      form.querySelectorAll('input[name="program"]:checked'),
      function (el) { return el.value; }
    ).join(', ');
  }
  function discounts() {
    var list = Array.prototype.map.call(
      form.querySelectorAll('input[name="discount"]:checked'),
      function (el) { return el.value; }
    );
    return list.length ? list.join(', ') : '없음';
  }

  function esc(s) {
    return String(s || '').replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var ok = true;
    Object.keys(rules).forEach(function (n) {
      var pass = rules[n]();
      bad(n, !pass);
      if (!pass) ok = false;
    });
    var agree = document.getElementById('f-agree');
    var agreed = agree && agree.checked;
    if (agreeErr) agreeErr.style.display = agreed ? 'none' : 'block';
    if (!ok || !agreed) {
      var first = form.querySelector('.field.is-bad') || form.querySelector('#f-agree');
      if (first && first.scrollIntoView) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    var rows = [
      ['이름', val('name')],
      ['교회명', val('church')],
      ['직분', val('role') || '—'],
      ['교인 수', val('size') || '—'],
      ['연락처', val('phone')],
      ['이메일', val('email')],
      ['희망 프로그램', programs()],
      ['할인 해당', discounts()],
      ['문의', val('memo') || '—']
    ];

    receiptBody.innerHTML = '<div class="table-wrap"><table class="tbl"><tbody>' +
      rows.map(function (r) {
        return '<tr><td data-l="' + esc(r[0]) + '" style="width:130px;color:var(--muted)">' + esc(r[0]) +
          '</td><td data-l="' + esc(r[0]) + '"><b style="color:var(--t-card-title)">' + esc(r[1]) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>';

    summaryText = '【목회도구 도입 문의】\n' + rows.map(function (r) {
      return r[0] + ': ' + r[1];
    }).join('\n') + '\n\n보낸 곳: 목회도구 스토어 신청서';

    receipt.classList.add('is-on');
    receipt.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  var copyBtn = document.getElementById('copyBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var done = function () {
        copyBtn.textContent = '복사했습니다';
        setTimeout(function () { copyBtn.textContent = '내용 복사'; }, 2200);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(summaryText).then(done, fallback);
      } else { fallback(); }

      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = summaryText;
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (err) { /* 무시 */ }
        document.body.removeChild(ta);
      }
    });
  }

  var againBtn = document.getElementById('againBtn');
  if (againBtn) {
    againBtn.addEventListener('click', function () {
      receipt.classList.remove('is-on');
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
})();
