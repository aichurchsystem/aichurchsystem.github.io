/* 모자이크 플레이어 — 설치형 앱(PWA) 서비스워커 (2026-12-22 추가)
   · 앱 껍데기(HTML·CSS·JS·아이콘)를 미리 받아 두어 인터넷 없이도 열린다
   · 네트워크 우선, 실패하면 캐시 (사진은 앱이 기기 안에 따로 저장한다)
   ──────────────────────────────────────────────────────────────── */
var VERSION = 'mosaic-player-pwa-v1';
var SHELL = [
  './', './index.html',
  'assets/app.css', 'assets/app.js', 'assets/shape-data.js', 'assets/icon.svg',
  'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) return;

  e.respondWith((async function () {
    try {
      var res = await fetch(req, { cache: req.mode === 'navigate' ? 'no-cache' : 'default' });
      if (res && res.ok && res.type === 'basic') {
        var c = await caches.open(VERSION);
        c.put(req, res.clone());
      }
      return res;
    } catch (err) {
      var hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        var idx = await caches.match('./index.html', { ignoreSearch: true });
        if (idx) return idx;
      }
      throw err;
    }
  })());
});
