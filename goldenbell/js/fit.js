/* ============================================================
   성경 골든벨 — 화면 맞춤
   · 노트북·전광판: 1920×1080 무대를 화면에 맞게 줄인다(--s)
   · 태블릿·휴대폰: 줄이지 않고 화면을 채우는 반응형 배치(tablet.css)
   · 아이패드 사파리의 회전·주소창 높이 변화에도 다시 맞춘다
   ============================================================ */
window.GB = window.GB || {};

(function (G) {
  'use strict';
  const R = document.documentElement;

  const coarse = () => {
    try { return matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0; }
    catch (e) { return false; }
  };
  const vw = () => Math.min(innerWidth, window.visualViewport ? visualViewport.width : Infinity);
  const vh = () => Math.min(innerHeight, window.visualViewport ? visualViewport.height : Infinity);
  const here = () => R.dataset.page || 'host';

  /* 진행자·전광판은 1280 이하이거나 손가락 기기면 반응형, 참가자(play)는 늘 반응형 */
  function mode() {
    if (here() === 'play') return 'responsive';
    if (here() === 'board') return 'fixed';   // 전광판은 16:9 그대로 줄인다(스크린·미리보기)
    return (coarse() || innerWidth <= 1280) ? 'responsive' : 'fixed';
  }

  let queued = false;
  function apply() {
    queued = false;
    const m = mode();
    R.dataset.layout = m;
    R.dataset.orient = innerHeight >= innerWidth ? 'portrait' : 'landscape';
    R.dataset.touch = coarse() ? 'coarse' : 'fine';
    if (m === 'fixed') {
      const s = Math.min(vw() / 1920, vh() / 1080);
      R.style.setProperty('--s', s);
      document.querySelectorAll('.stage').forEach(el => el.style.setProperty('--s', s));
    } else {
      R.style.removeProperty('--s');
    }
    document.dispatchEvent(new CustomEvent('gb:layout', { detail: { mode: m } }));
  }
  function fit() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(apply);
  }

  G.fit = fit;
  G.layoutMode = mode;

  /* 처음 그리기 전에 한 번, 그리고 화면이 바뀔 때마다 */
  apply();
  addEventListener('resize', fit);
  addEventListener('orientationchange', () => { fit(); setTimeout(fit, 250); });
  addEventListener('pageshow', fit);
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', fit);
    visualViewport.addEventListener('scroll', fit);
  }
  document.addEventListener('DOMContentLoaded', fit);
})(window.GB);
