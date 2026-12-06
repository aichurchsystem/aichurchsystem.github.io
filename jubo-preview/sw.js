/* 웹주보 오프라인 캐시
   · 주보 내용(data/*.json)과 화면(index.html·css·js)은 항상 '네트워크 먼저'
     → 새 주보를 올리면 앱을 열 때 바로 새 내용을 받고, 지하철 등 오프라인일 때만 저장본을 씁니다.
   · 사진·글꼴은 '캐시 먼저'로 빠르게.
   새 주보를 올릴 때는 아래 CACHE 이름의 v 번호만 올리면 옛 캐시가 지워집니다. */
const CACHE = 'gv-jubo-v4';
const ASSETS = [
  './', './index.html',
  './css/style.css', './js/app.js',
  './data/index.json', './data/2026-11-29.json',
  './fonts/JuboSans.woff2', './fonts/JuboSerif.woff2',
  './img/cover.jpg', './img/logo-mark.png', './img/pastor.jpg',
  './img/worship.jpg', './img/disciple.jpg', './img/mission.jpg', './img/qr-gvch.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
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

  // 화면·주보 데이터: 네트워크 먼저, 실패하면 저장본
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

  // 사진·글꼴·아이콘: 캐시 먼저
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }))
  );
});

// 관리자 화면에서 새 주보를 저장하면 열려 있는 앱에 알린다
self.addEventListener('message', e => {
  if (e.data === 'jubo-updated') {
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))));
  }
});
