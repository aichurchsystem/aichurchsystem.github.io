/* ============================================================
   성경 골든벨 — 설치형 앱(PWA)
   · 홈 화면에 추가: 안드로이드 크롬은 설치창, 아이패드 사파리는 안내
   · 서비스워커 등록(https·localhost 에서만)
   ============================================================ */
window.GB = window.GB || {};

(function (G) {
  'use strict';
  const standalone = () => {
    try {
      return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    } catch (e) { return false; }
  };
  const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);

  let deferred = null;
  const btn = () => document.getElementById('pwaInstall');

  function refresh() {
    const b = btn(); if (!b) return;
    if (standalone()) { b.hidden = true; return; }
    b.hidden = !(deferred || isIOS());
  }

  function iosGuide() {
    document.getElementById('pwaGuide')?.remove();
    const back = document.createElement('div');
    back.id = 'pwaGuide';
    back.innerHTML = `
      <div class="pwa-card" role="dialog" aria-modal="true" aria-label="홈 화면에 추가하는 방법">
        <b>아이패드·아이폰에서 홈 화면에 추가</b>
        <ol>
          <li>사파리 아래쪽 <span class="pwa-key">공유</span> 단추(□에 ↑)를 누릅니다.</li>
          <li>목록을 내려 <span class="pwa-key">홈 화면에 추가</span>를 고릅니다.</li>
          <li>오른쪽 위 <span class="pwa-key">추가</span>를 누르면 끝입니다.</li>
        </ol>
        <p>한 번 추가하면 주소창 없이 전체 화면으로 열립니다.</p>
        <button class="btn gold" type="button">알겠습니다</button>
      </div>`;
    document.body.appendChild(back);
    const close = () => back.remove();
    back.addEventListener('click', e => { if (e.target === back || e.target.tagName === 'BUTTON') close(); });
  }

  function boot() {
    const b = btn();
    if (b) {
      b.onclick = async () => {
        if (deferred) {
          try {
            deferred.prompt();
            const res = await deferred.userChoice;
            if (res && res.outcome === 'accepted') { if (G.toast) G.toast('홈 화면에 추가했습니다'); }
            deferred = null;
          } catch (e) { iosGuide(); }
          refresh();
        } else if (isIOS()) {
          iosGuide();
        } else if (G.toast) {
          G.toast('브라우저 메뉴의 “앱 설치 / 홈 화면에 추가”를 눌러 주세요');
        }
      };
      refresh();
    }
    if ('serviceWorker' in navigator) {
      const okProto = location.protocol === 'https:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
      if (okProto) {
        addEventListener('load', () => {
          navigator.serviceWorker.register('./sw.js').catch(() => { });
        });
      }
    }
    addEventListener('appinstalled', () => { deferred = null; refresh(); });
  }

  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e;
    refresh();
  });
  document.addEventListener('DOMContentLoaded', boot);
  G.PWA = { refresh, get canInstall() { return !!deferred; }, isIOS };
})(window.GB);
