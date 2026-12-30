/* 목회도구 스토어 — 주문 임시 잠금 (2026-12-07)
   ────────────────────────────────────────────────────────────────
   왜 있나:
     화면(이 저장소)은 새 가격표(2026-12-06 확정)로 배포됐지만, 주문을 받는
     서버(Google Apps Script)는 아직 2026-12-04 옛 버전입니다. 지금 주문이
     들어오면 서버가 옛 금액(인명부 33만 원)으로 기록하고, 교단·주소 칸과
     상품별 쿠폰, 1만 원 발급, 성경 1년 1독 방 주소도 모릅니다.
     그래서 서버를 새 버전으로 다시 배포하기 전까지 주문 접수만 잠급니다.

   푸는 방법 (한 줄):
     아래 ORDER_LOCKED 를 false 로 바꾸고 저장·커밋·push 하면 원래대로 돌아옵니다.
     잠금이 풀리면 이 파일은 아무 일도 하지 않습니다(안내 띠·차단 모두 사라짐).

   이 파일이 하는 일 (잠금 중일 때만):
     1) 주문서(order.html)  — 맨 위 안내 띠, [주문서 보내기] 비활성,
                              쿠폰 확인·접수의 서버 호출 차단
     2) 주문서로 가는 버튼 — 누르면 같은 안내만 띄우고 이동하지 않음
   막지 않는 것: 무료 나눔 내려받기, 서재 둘러보기, 상품·요금 구경, 구매 문의(apply.html).
   ──────────────────────────────────────────────────────────────── */
const ORDER_LOCKED = false;   /* 2026-12-07 00:33 서버(Apps Script) 버전 3 배포 완료 → 잠금 해제 */

(function () {
  'use strict';
  if (!ORDER_LOCKED) return;

  var PHONE = 'pjy53283683@gmail.com';
  var MSG = '지금 주문 시스템을 새 가격으로 정비 중입니다. 잠시 후 다시 열립니다.';

  /* ── 스타일 (한 번만 넣습니다) ── */
  function injectStyle() {
    if (document.getElementById('orderLockStyle')) return;
    var st = document.createElement('style');
    st.id = 'orderLockStyle';
    st.textContent = [
      '.olk-bar{background:linear-gradient(90deg,#12263C,#1B3555 55%,#12263C);border-bottom:1px solid rgba(201,169,109,.45);color:#F0E3C4;font-family:var(--sans,"Pretendard",system-ui,sans-serif);font-size:13px;line-height:1.6;letter-spacing:.01em}',
      '.olk-in{max-width:1180px;margin:0 auto;padding:10px 24px;text-align:center}',
      '.olk-tag{display:inline-block;vertical-align:1px;margin-right:7px;white-space:nowrap;flex:0 0 auto;font-size:11px;font-weight:800;letter-spacing:.06em;color:#1A1408;background:linear-gradient(180deg,#F0E3C4,#C9A96D);border-radius:999px;padding:2px 8px}',
      '.olk-msg{margin:0;color:#E8DFCB}',
      '.olk-msg b{color:#F6E7C2;font-weight:700}',
      '.olk-sms{color:#E2CB97;font-weight:700;text-decoration:underline;text-underline-offset:2px;white-space:nowrap}',
      '.olk-note{margin:9px 0 0;font-size:12px;line-height:1.65;color:#D8C49A;font-weight:600;text-align:center}',
      '.olk-note a{color:#F0E3C4;text-decoration:underline;text-underline-offset:2px}',
      '.osubmit-col #orderSubmit[disabled]{filter:saturate(.8);opacity:.6;box-shadow:none;cursor:not-allowed}',
      '.olk-toast{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom,0px));top:auto;transform:translateX(-50%) translateY(12px);z-index:9999;width:max-content;max-width:min(92vw,540px);background:rgba(14,31,51,.97);color:#F0E3C4;border:1px solid rgba(201,169,109,.5);border-radius:13px;box-shadow:0 20px 48px -20px rgba(0,0,0,.65);padding:12px 13px 12px 15px;display:flex;align-items:flex-start;gap:10px;font-family:var(--sans,"Pretendard",system-ui,sans-serif);font-size:13px;line-height:1.65;opacity:0;pointer-events:none;transition:opacity .18s ease,transform .18s ease}',
      '.olk-toast.on{opacity:1;transform:translateX(-50%) translateY(0);pointer-events:auto}',
      '.olk-toast .olk-msg{color:#E8DFCB}',
      '.olk-toast .olk-close{flex:0 0 auto;width:26px;height:26px;margin:-2px -3px 0 0;border:0;border-radius:50%;background:rgba(240,227,196,.12);color:#F0E3C4;font-size:15px;line-height:1;cursor:pointer}',
      '@media (max-width:560px){.olk-in{padding:9px 16px}.olk-msg{font-size:12.5px}.olk-bar .olk-tag{display:block;width:max-content;margin:0 auto 4px}.olk-toast{font-size:12.5px;gap:8px;padding:11px 11px 11px 13px}}'
    ].join('');
    document.head.appendChild(st);
  }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* ── 1. 주문서 위쪽 안내 띠 ── */
  function showBar() {
    if (document.getElementById('orderLockBar')) return;
    var bar = document.createElement('div');
    bar.id = 'orderLockBar';
    bar.className = 'olk-bar';
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-live', 'polite');
    bar.innerHTML =
      '<div class="olk-in">' +
        '<p class="olk-msg"><span class="olk-tag">정비 중</span><b>' + esc(MSG) + '</b> ' +
        '<a class="olk-sms" href="mailto:' + esc(PHONE) + '">급하시면 ' + esc(PHONE) + '으로 메일</a></p>' +
      '</div>';
    document.body.insertBefore(bar, document.body.firstChild);
  }

  /* ── 2. 다른 화면에서 주문 버튼을 누를 때 — 안내만 띄웁니다 ── */
  var toast = null, toastTimer = 0;
  function showToast() {
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'orderLockToast';
      toast.className = 'olk-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      toast.innerHTML =
        '<span class="olk-tag">정비 중</span>' +
        '<p class="olk-msg"><b>' + esc(MSG) + '</b><br>급하시면 <a class="olk-sms" href="mailto:' + esc(PHONE) + '">' + esc(PHONE) + '으로 메일</a>을 주세요.</p>' +
        '<button type="button" class="olk-close" aria-label="안내 닫기">×</button>';
      toast.querySelector('.olk-close').addEventListener('click', hideToast);
      document.body.appendChild(toast);
    }
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 6000);
  }
  function hideToast() {
    clearTimeout(toastTimer);
    if (toast) toast.classList.remove('on');
  }

  function isOrderHref(href) {
    if (!href) return false;
    var h = String(href).trim();
    if (/^(mailto:|tel:|sms:|javascript:)/i.test(h)) return false;
    var path = h.split('#')[0].split('?')[0].replace(/^\.\//, '');
    return /(^|\/)order\.html$/i.test(path);
  }

  injectStyle();

  /* 주문서로 가는 링크 — 화면 어디에 있든(머리·본문·발치) 이동 대신 안내 */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || !isOrderHref(a.getAttribute('href'))) return;
    e.preventDefault();
    e.stopPropagation();
    showToast();
  }, true);

  /* ── 3. 주문서 자체: 접수·쿠폰 확인 잠금 (서버 호출 없음) ── */
  var form = document.getElementById('orderForm');
  if (!form) return;                       /* 주문서가 아니면 여기까지 (버튼 안내만) */

  showBar();

  var submitBtn = document.getElementById('orderSubmit');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.setAttribute('aria-disabled', 'true');
    submitBtn.textContent = '지금은 주문을 받지 않습니다';
  }
  var hint = document.querySelector('.osubmit-col .hint');
  if (hint) {
    var note = document.createElement('p');
    note.className = 'olk-note';
    note.innerHTML = '새 가격표로 정비하는 동안 주문 접수를 잠시 멈췄습니다.<br>급하시면 <a href="mailto:' + esc(PHONE) + '">' + esc(PHONE) + '으로 메일</a>을 주세요.';
    hint.parentNode.insertBefore(note, hint);
    hint.hidden = true;
  }

  /* 쿠폰 [코드 확인] — disabled 로 막으면 눌러도 아무 말이 없어서, 단추는 두고
     클릭을 여기서 잡아 안내만 띄웁니다(서버로 보내지 않음). */

  /* 버튼이 비활성이어도 Enter·다시 보내기 같은 길로 접수되지 않게 막습니다.
     order.js 가 먼저 붙어 있어도 잡히도록 document 캡처 단계에서 막습니다. */
  document.addEventListener('submit', function (e) {
    if (e.target !== form) return;
    e.preventDefault();
    e.stopPropagation();
    showToast();
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'f-coupon') {
      e.preventDefault();
      e.stopPropagation();
      showToast();
    }
  }, true);

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('#cpnBtn, #failRetry') : null;
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    showToast();
  }, true);
})();
