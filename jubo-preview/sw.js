/* 웹주보 오프라인 캐시
   · 주보 내용(data/*.json)과 화면(index.html·css·js)은 '네트워크 먼저'
   · 사진은 '캐시 먼저'
   · 관리자 화면(manage-*.html, admin.*)은 캐시하지 않습니다(항상 새 파일). */
const CACHE = 'gv-jubo-navy-v31';
const ASSETS = [
  './', './index.html', './archive.html',
  './css/style.css?v=28', './js/app.js?v=20', './js/archive.js?v=1', './js/firebase-config.js',
  './vendor/leaflet/leaflet.css', './vendor/leaflet/leaflet.js',
  './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js', './vendor/firebase-firestore-compat.js',
  './data/index.json', './data/2026-12-27.json', './data/2026-12-20.json', './data/2026-12-13.json', './data/2026-12-06.json',
  './archive/archive.json',
  './archive/2026-12-06.json', './archive/2026-11-29.json',
  './archive/2026-11-22.json', './archive/2026-11-15.json',
  './img/logo-icon.png', './img/logo-mark.png', './img/yt-logo.svg',
  './img/pastor.jpg', './img/youth.jpg', './img/uupg.jpg', './img/uupg-2026-12-27.jpg', './img/uupg-2026-12-20.jpg', './img/uupg-2026-12-13.jpg', './img/uupg-2026-12-06.png',
  './img/vision-worship.jpg', './img/vision-disciple.jpg', './img/vision-mission.jpg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png',
  './manifest.webmanifest'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // 관리자 화면은 서비스워커가 가로채지 않는다
  if (/manage-|admin\.(js|css)/.test(url.pathname)) return;

  if (/\.(html|js|css|json)$/.test(url.pathname) || url.pathname.endsWith('/')) {
    e.respondWith(
      fetch(e.request, { cache: 'no-store' })
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(e.request).then(hit => hit || caches.match('./index.html')))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }))
  );
});
