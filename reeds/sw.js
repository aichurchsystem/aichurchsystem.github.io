/* 「대나무 숲」 서비스 워커
   - 앱(홈 화면)으로 설치해도 첫 화면이 뜨도록 껍데기 파일을 미리 저장합니다.
   - 배포 뒤 새 판이 올라오면 캐시 이름(VERSION)을 올려 주세요. 2026-12-17 v4
*/
const VERSION = 'reeds-v5-20261217';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/reeds.css?v=20261217f',
  './assets/config.js?v=20261217f',
  './assets/reeds.js?v=20261217f',
  './assets/pwa.js?v=20261217f',
  './assets/favicon.svg',
  './assets/hero-bamboo.svg',
  './assets/hero-soonsun.svg',
  './assets/footer-bamboo.svg',
  './assets/paper-grain.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/fonts/PretendardVariable.woff2',
  './assets/fonts/Jua-sub.woff2',
  './assets/fonts/GowunDodum-sub.woff2',
  './assets/fonts/NanumPenScript-sub.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(CORE).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith('/reeds/')) return;

  // 페이지 이동 — 새 판을 먼저 받고, 인터넷이 없으면 저장해 둔 첫 화면
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // 설정·스크립트는 새 판을 먼저(설정이 묵으면 안 되니까), 나머지는 저장본 먼저 + 뒤에서 갱신
  const freshFirst = /\/(config|pwa|reeds)\.js/.test(url.pathname);
  event.respondWith(
    (freshFirst ? fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }))
      : caches.match(req, { ignoreSearch: true }).then((hit) => {
        const net = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => hit);
        return hit || net;
      }))
  );
});
