/* 웹주보 오프라인 캐시 — 주보 파일을 미리 받아 두어 지하철·지하에서도 열립니다. */
/* 캐시 이름에 허브 접두사를 붙이고, activate 에서는 이 접두사가 붙은 것만 지운다. */
const CACHE_PREFIX = 'app-worship-';
const CACHE = CACHE_PREFIX + 'v3';
const ASSETS = [
  './', './index.html',
  './css/style.css', './js/app.js', './js/seed.js',
  './data/index.json', './data/2026-11-29.json',
  './fonts/JuboSans.woff2', './fonts/JuboSerif.woff2',
  './img/cover.jpg', './img/cover.webp', './img/logo-mark.png',
  './img/worship.jpg', './img/disciple.jpg', './img/mission.jpg', './img/qr-gvch.png', './img/pastor.jpg',
  './icons/icon-192.png', './icons/icon-512.png',
  './manifest.webmanifest'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const fresh = /\.(html|js|json)$/.test(url.pathname) || url.pathname.endsWith('/');
  if (fresh) {
    // 주보 내용·화면은 항상 최신을 먼저 (지하철 등 오프라인일 때만 캐시)
    e.respondWith(
      fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(e.request).then(hit => hit || caches.match('./index.html')))
    );
  } else {
    // 글꼴·사진·아이콘은 캐시 먼저
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    })));
  }
});
