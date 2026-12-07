/* 교회 웹주보 키트 — 오프라인 캐시
   · 주보 내용(data/*.json)·화면 파일은 '네트워크 먼저' (새 주보를 바로 받음)
   · 사진은 '캐시 먼저'
   · 관리자 화면(manage-*.html, admin.*)은 캐시하지 않습니다.
   새 주보를 올린 뒤에는 아래 CACHE 번호를 하나 올려 주세요. */
const CACHE = 'church-jubo-kit-v2';
const ASSETS = [
  './', './index.html', './archive.html',
  './css/style.css?v=28', './js/config.js?v=1', './js/sections.js?v=1', './js/app.js?v=20', './js/archive.js?v=3',
  './vendor/leaflet/leaflet.css', './vendor/leaflet/leaflet.js',
  './data/index.json', './data/2026-12-06.json', './data/2026-11-29.json', './data/2026-11-22.json',
  './archive/archive.json', './archive/2026-12-06.json', './archive/2026-11-29.json', './archive/2026-11-22.json',
  './img/logo-icon.png', './img/yt-logo.svg',
  './img/hero.jpg', './img/youth.jpg', './img/uupg.jpg',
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
  if (/manage-|admin\.(js|css)|setup\.html/.test(url.pathname)) return;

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
