/* 「대나무 숲」 서비스 워커
   - 앱(홈 화면)으로 설치해도 첫 화면이 뜨도록 껍데기 파일을 미리 저장합니다.
   - 새 판이 늦게 보이지 않게 **화면·스타일·스크립트는 인터넷 것을 먼저** 받습니다.
   - 배포 뒤 새 판이 올라오면 캐시 이름(VERSION)을 올려 주세요. 2026-12-23 v13 (사연 저장 서버 연결)
*/
const VERSION = 'reeds-v13-20261223';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/reeds.css?v=20261219a',
  './assets/config.js?v=20261223a',
  './assets/sha256.js?v=20261219a',
  './assets/reeds.js?v=20261223a',
  './assets/pwa.js?v=20261219a',
  './assets/soonsun-3d.js?v=20261219a',
  './assets/favicon.svg',
  './assets/hero-bamboo-bg.svg',
  './assets/hero-soonsun.svg',
  './assets/hero-soonsun-3d-still.png',
  './assets/soonsun-14.glb',
  './assets/vendor/three/build/three.module.min.js',
  './assets/vendor/three/examples/jsm/loaders/GLTFLoader.js',
  './assets/vendor/three/examples/jsm/utils/BufferGeometryUtils.js',
  './assets/footer-bamboo.svg',
  './assets/paper-grain.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/fonts/PretendardVariable.woff2',
  './assets/fonts/Jua-sub.woff2',
  './assets/fonts/GowunDodum-sub.woff2',
  './assets/fonts/NanumPenScript-sub.woff2',
  './assets/fonts/DoHyeon-sub.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => Promise.all(CORE.map((u) => cache.add(u).catch(() => {}))))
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

  function put(req, res) {
    if (!res || !res.ok) return res;
    const copy = res.clone();
    caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
    return res;
  }

  // 화면 이동 — 새 판을 받고, 인터넷이 없으면 저장해 둔 첫 화면
  if (req.mode === 'navigate' || req.destination === 'document') {
    // 「/reeds/」 첫 화면만 첫 화면으로 저장한다(관리자 페이지가 덮어쓰지 않게)
    const isMain = /\/reeds\/(index\.html)?$/.test(url.pathname);
    event.respondWith(
      fetch(req).then((res) => {
        if (isMain) put('./index.html', res.clone());
        return res;
      }).catch(() => isMain
        ? caches.match('./index.html').then((r) => r || caches.match('./'))
        : caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // 스타일·스크립트·설정 — 무조건 인터넷 것을 먼저, 실패하면 저장본
  const netFirst = /\.(css|js|webmanifest)$/.test(url.pathname);
  if (netFirst) {
    event.respondWith(
      fetch(req)
        .then((res) => put(req, res))
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // 그림·글꼴 — 저장본 먼저(빠르게), 뒤에서 갱신
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      const net = fetch(req).then((res) => put(req, res)).catch(() => hit);
      return hit || net;
    })
  );
});
