/* ============================================================
   성경 골든벨 — 교회별 브랜드 설정
   · 다른 교회가 자기 교회 이름·로고·행사명으로 바꿔 쓸 수 있다.
   · 저장: 진행자 브라우저(localStorage) + 방 문서(room.brand).
     참가자(play)·전광판(board)은 입장한 방의 브랜드를 읽으므로
     다른 교회 방과 섞이지 않는다(방 단위 고정).
   · ⚠ 제작자 표기([data-credit] · js/credit.js)는 여기서 건드리지 않는다.
     브랜드 이름·로고만 바꾸고, 로고 요소는 src 만 바꿔
     로고 3연속 탭 이벤트가 그대로 살아 있게 한다.
   ============================================================ */
window.GB = window.GB || {};

(function (G) {
  'use strict';

  const KEY = 'gb.brand.v1';
  const MAX_PX = 512;              // 로고 가로·세로 최대
  const MAX_LOGO = 150 * 1024;     // 로고 data URL 길이 상한(약 150KB)
  const DEF_LOGO = 'assets/gv-mark.png';

  /* 기본값 — 이 앱을 처음 만든 교회(글로벌비전교회)의 값 */
  const DEFAULTS = {
    ko: '글로벌비전교회',
    en: 'GLOBAL VISION CHURCH',
    tagline: '성경 골든벨',
    event: '성경 골든벨',
    logo: '',
    linkText: '글로벌비전교회 메인',
    linkHref: '',
    updatedAt: 0
  };

  let cur = Object.assign({}, DEFAULTS);

  /* ---------- 값 다듬기 ---------- */
  const clean = (s, n) => String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, n);
  const safeHref = s => {
    const v = clean(s, 160);
    if (!v) return '';
    if (/^https?:\/\//i.test(v)) return v;
    if (/^www\./i.test(v)) return 'https://' + v;
    if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(v)) return 'https://' + v;
    return '';
  };
  const logoOK = s => typeof s === 'string' && /^data:image\/(png|webp|jpeg|jpg);base64,/i.test(s) && s.length <= MAX_LOGO;

  function normalize(x) {
    x = x || {};
    return {
      ko: clean(x.ko, 24) || DEFAULTS.ko,
      en: clean(x.en, 40),
      tagline: clean(x.tagline, 40),
      event: clean(x.event, 30) || DEFAULTS.event,
      logo: logoOK(x.logo) ? x.logo : '',
      linkText: clean(x.linkText, 30),
      linkHref: safeHref(x.linkHref),
      updatedAt: +x.updatedAt || 0
    };
  }

  /* ---------- 저장 ---------- */
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) cur = normalize(JSON.parse(raw));
    } catch (e) { }
    return cur;
  }
  function save(patch) {
    cur = normalize(Object.assign({}, cur, patch || {}, { updatedAt: Date.now() }));
    try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) { }
    return cur;
  }
  function reset() {
    cur = Object.assign({}, DEFAULTS);
    try { localStorage.removeItem(KEY); } catch (e) { }
    return cur;
  }
  function current() { return cur; }
  function isDefault() { return !cur.logo && cur.ko === DEFAULTS.ko && cur.event === DEFAULTS.event; }

  /* ---------- 방에 실을 값 (진행자 설정 기준) ---------- */
  function roomBrand() {
    const b = normalize(cur);
    return { ko: b.ko, en: b.en, tagline: b.tagline, event: b.event, logo: b.logo, linkText: b.linkText, linkHref: b.linkHref, v: 1 };
  }

  /* ---------- 화면에 반영 ---------- */
  const TEXT = {
    'name': b => b.ko,
    'name-en': b => b.en,
    'tagline': b => b.tagline,
    'event': b => b.event,
    'product': b => b.event,
    'footer': b => b.ko + ' · ' + b.event,
    'footer2': b => b.ko + ' · 말씀으로 겨루는 시간',
    'name-inline': b => b.ko + ' · ' + b.event,
    'name-phone': b => b.ko,
    'homelink': b => b.linkText
  };

  /* 마지막 낱말만 금색으로 (표지 제목) */
  function twoTone(el, text) {
    const parts = String(text).split(' ');
    if (parts.length < 2) { el.textContent = text; return; }
    const last = parts.pop();
    el.innerHTML = G.esc(parts.join(' ')) + ' <em>' + G.esc(last) + '</em>';
  }

  const TITLES = {
    index: b => b.event + ' | ' + b.ko,
    host: b => b.event + ' — 진행자',
    play: b => b.event + ' — 참가자',
    board: b => b.event + ' — 전광판',
    guide: b => b.event + ' — 진행자 안내 (1장)'
  };

  /* 긴 이름이 레이아웃을 밀지 않게 제목 크기를 단계로 줄인다 */
  function fitTitle(el, text, steps) {
    el.classList.remove('len-m', 'len-s', 'len-xs');
    const n = String(text).length;
    if (!steps) return;
    if (n > steps[2]) el.classList.add('len-xs');
    else if (n > steps[1]) el.classList.add('len-s');
    else if (n > steps[0]) el.classList.add('len-m');
  }

  function apply(brand) {
    const b = normalize(brand || cur);

    G.$$('[data-brand]').forEach(el => {
      const k = el.dataset.brand;

      if (k === 'logo' || k === 'logo-phone') {
        // 로고는 src 만 바꾼다 — 3연속 탭(제작자 표기) 이벤트를 건드리지 않는다
        const src = b.logo || DEF_LOGO;
        if (el.getAttribute('src') !== src) el.src = src;
        return;
      }

      if (k === 'homelink') {
        const a = el.closest('[data-link]');
        el.textContent = b.linkText;
        el.title = b.linkText;
        if (!b.linkText) { if (a) a.hidden = true; return; }
        if (a) {
          a.hidden = false;
          if (b.linkHref) { a.setAttribute('href', b.linkHref); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
          else { a.removeAttribute('href'); a.removeAttribute('target'); a.removeAttribute('rel'); }
        }
        return;
      }

      const fn = TEXT[k];
      if (!fn) return;                       // room-title 등 다른 코드가 채우는 자리는 그대로
      const t = fn(b);
      if (el.dataset.brandEm === 'last') twoTone(el, t);
      else el.textContent = t;
      el.title = t;
    });

    // 표지·참가자 큰 제목 — 길면 크기 단계를 낮춘다
    G.$$('[data-brand="event"][data-brand-size]').forEach(el => {
      fitTitle(el, TEXT.event(b), [8, 12, 16]);
    });

    const page = document.documentElement.dataset.page || '';
    if (TITLES[page]) document.title = TITLES[page](b);
    const apple = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (apple) apple.setAttribute('content', b.event.slice(0, 12));
  }

  /* ---------- 방 문서의 브랜드 따르기 ---------- */
  function fromRoom(room) {
    if (room && room.brand && typeof room.brand === 'object') apply(room.brand);
  }

  /* ---------- 로고 이미지 줄이기 (Canvas) ---------- */
  function shrink(img) {
    let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('이미지 크기를 읽지 못했습니다');
    const scale = Math.min(1, MAX_PX / Math.max(w, h));

    const draw = (mul, type, quality) => {
      const cw = Math.max(1, Math.round(w * scale * mul)), ch = Math.max(1, Math.round(h * scale * mul));
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      const cx = cv.getContext('2d');
      cx.imageSmoothingEnabled = true;
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(img, 0, 0, cw, ch);
      return { url: cv.toDataURL(type, quality), w: cw, h: ch };
    };

    const webp = (() => {
      try { return draw(1, 'image/webp', 0.9).url.indexOf('data:image/webp') === 0; } catch (e) { return false; }
    })();

    // 512 → 410 → 328 → 262 → 210 → 168 단계로 줄이며 150KB 아래로
    const steps = [1, 0.8, 0.64, 0.51, 0.41, 0.33];
    for (const mul of steps) {
      const qlist = webp ? [0.92, 0.85, 0.78, 0.7, 0.62, 0.55] : [0.95, 0.85];
      for (const q of qlist) {
        const out = draw(mul, webp ? 'image/webp' : 'image/png', q);
        if (out.url.length <= MAX_LOGO) return { dataUrl: out.url, w: out.w, h: out.h, bytes: out.url.length };
      }
    }
    throw new Error('로고가 너무 큽니다 · 더 단순한 그림으로 바꿔 주세요');
  }

  function imageFromFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('파일이 없습니다'));
      if (!/^image\//.test(file.type || '')) return reject(new Error('이미지 파일(PNG·JPG·WebP)을 골라 주세요'));
      if (file.size > 12 * 1024 * 1024) return reject(new Error('12MB 이하 이미지를 골라 주세요'));
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('파일을 읽지 못했습니다'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('이미지를 읽지 못했습니다'));
        img.onload = () => { try { resolve(shrink(img)); } catch (e) { reject(e); } };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  function logoURL(b) { return (b && b.logo) || DEF_LOGO; }
  function kb(bytes) { return Math.max(1, Math.round(bytes / 1024)) + 'KB'; }

  G.Brand = {
    KEY, DEFAULTS, MAX_PX, MAX_LOGO, DEF_LOGO,
    load, save, reset, current, isDefault, normalize, roomBrand, apply, fromRoom,
    imageFromFile, logoURL, kb
  };

  load();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => apply());
  else apply();
})(window.GB);
