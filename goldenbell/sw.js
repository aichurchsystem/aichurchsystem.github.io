/* ============================================================
   성경 골든벨 — 서비스워커 (설치형 앱)
   · 앱 껍데기(HTML·CSS·JS·이미지·문제)만 미리 받아 둔다
   · 네트워크 우선, 실패하면 캐시
   · Firestore 실시간 통신(googleapis.com)은 절대 가로채지도 캐시하지도 않는다
   ============================================================ */
const VER = '2026-12-06n';

const SHELL = [
  './', './index.html', './host.html', './play.html', './board.html', './guide.html',
  './manifest.webmanifest',
  './css/goldenbell.css', './css/app.css', './css/tablet.css',
  './js/common.js', './js/fit.js', './js/credit.js', './js/brand.js', './js/pwa.js', './js/sync.js', './js/bank.js',
  './js/host.js', './js/play.js', './js/board.js',
  './vendor/firebase-app-compat.js', './vendor/firebase-firestore-compat.js', './vendor/qrcode.js',
  './vendor/xlsx.full.min.js', './vendor/excel-template.js',
  './data/questions.json',
  './assets/gv-mark.png', './assets/bell.webp', './assets/bell-640.webp', './assets/fonts/Pretendard-sub.woff2', './assets/fonts/NotoSerifKR-sub.woff2',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/icon-512-maskable.png',
  './assets/icons/apple-touch-icon.png'
];
const CACHE = 'goldenbell-' + VER;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 하나가 실패해도 설치가 막히지 않게 하나씩 담는다
    await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => { })));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 다른 출처(Firestore·인증 등)는 손대지 않는다
  if (url.origin !== location.origin) return;
  if (/firestore|googleapis|gstatic|firebaseio|identitytoolkit/.test(url.hostname + url.pathname)) return;

  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: req.mode === 'navigate' ? 'no-cache' : 'default' });
      if (res && res.ok && res.type === 'basic') {
        const c = await caches.open(CACHE);
        c.put(req, res.clone());
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const idx = await caches.match('./index.html', { ignoreSearch: true });
        if (idx) return idx;
      }
      throw err;
    }
  })());
});
