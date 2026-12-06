/* ============================================================
   성경 골든벨 — 제작자 표기
   · 기본은 숨김. 화면 위 교회 로고(없으면 교회 이름)를 3초 안에
     세 번 이어 누르면 '제작 · 박재용 목사' 표기가 나타나고, 다시
     세 번 누르면 사라진다.
   · 켜고 끈 상태는 이 기기(localStorage)와 방 문서(credit)에 남겨
     참가자 휴대폰·전광판에도 같은 상태가 적용된다.
   · ⚠ 이 파일과 [data-credit] 요소는 교회별 브랜드 설정과 별개다.
     브랜드 이름·로고를 바꾸는 작업에서 이 요소는 건드리지 않는다.
   ============================================================ */
window.GB = window.GB || {};

(function (G) {
  'use strict';
  const KEY = 'gb.credit.v1';
  const GAP = 1200;        // 탭 사이 간격
  const SPAN = 3000;       // 세 번이 이 안에 들어오면 인정
  const C = { on: false };

  const stored = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };

  function apply(on, persist) {
    C.on = !!on;
    document.documentElement.dataset.creditState = C.on ? 'on' : 'off';
    document.querySelectorAll('[data-credit]').forEach(el => { el.hidden = !C.on; });
    if (persist) { try { localStorage.setItem(KEY, C.on ? '1' : '0'); } catch (e) { } }
  }

  function toggle() {
    apply(!C.on, true);
    if (G.toast) G.toast(C.on ? '제작자 표기를 표시합니다' : '제작자 표기를 숨겼습니다');
    // 진행자 화면이면 방에도 남겨 참가자 폰·전광판에 함께 적용한다
    try {
      if (window.H && H.code && G.Sync) G.Sync.updateRoom(H.code, { credit: C.on });
    } catch (e) { }
  }

  /* 방 문서의 값을 따른다 (진행자가 켜고 끈 상태) */
  function fromRoom(room) {
    if (room && typeof room.credit === 'boolean' && room.credit !== C.on) apply(room.credit, false);
  }

  function bind(el) {
    if (!el || el.dataset.creditBound) return;
    el.dataset.creditBound = '1';
    el.style.touchAction = 'manipulation';
    el.style.webkitUserSelect = 'none';
    el.style.cursor = 'pointer';
    let taps = [];
    const link = el.closest('a');
    let navTimer = null;
    el.addEventListener('click', e => {
      const now = Date.now();
      taps = taps.filter(t => now - t <= GAP);
      taps.push(now);
      if (taps.length >= 3 && taps[taps.length - 1] - taps[0] <= SPAN) {
        taps = [];
        clearTimeout(navTimer);
        e.preventDefault();
        e.stopPropagation();
        toggle();
        return;
      }
      // 로고가 링크로 감싸여 있으면 첫 탭에서는 바로 넘어가지 않고 잠시 기다린다
      if (link) {
        e.preventDefault();
        clearTimeout(navTimer);
        navTimer = setTimeout(() => { location.href = link.href; }, 320);
      }
    });
  }

  function init() {
    apply(stored(), false);
    const targets = new Set();
    document.querySelectorAll('[data-brand="logo"]').forEach(el => targets.add(el));
    // 로고 그림이 없는 화면은 교회 이름을 누른다
    document.querySelectorAll('.brand, .b-brand, .p-top').forEach(el => {
      if (!el.querySelector('img')) targets.add(el.querySelector('b') || el);
    });
    targets.forEach(bind);
  }

  G.Credit = { init, apply, toggle, fromRoom, get on() { return C.on; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.GB);
