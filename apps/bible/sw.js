/* 성경 1년 1독 — 오프라인에서도 열리는 앱 */
/* 캐시 이름 앞에 허브 접두사를 붙인다 — 옛 주소 /bible2027/ 과 캐시를 나눠 쓰지 않고,
   activate 에서 지울 때도 이 접두사가 붙은 것만 지운다(다른 앱 캐시는 그대로). */
var PREFIX = 'app-bible-';
var VERSION = PREFIX + 'v1.0.5';
var SHELL = [
  './',
  'index.html',
  'assets/app.css',
  'assets/app.js',
  'assets/config.js',
  'assets/plan.json',
  'assets/fonts/NotoSerifKR-sub.woff2',
  'assets/fonts/Pretendard-sub.woff2',
  'assets/vendor/firebase-app-compat.js',
  'assets/vendor/firebase-auth-compat.js',
  'assets/vendor/firebase-firestore-compat.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-64.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }).catch(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;           // Firebase 등 외부 요청은 그대로
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(VERSION).then(function (c) { c.put('index.html', copy); });
      return res;
    }).catch(function () { return caches.match('index.html'); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) {
      // 뒤에서 조용히 새 버전으로 갱신
      fetch(req).then(function (res) {
        if (res && res.status === 200) caches.open(VERSION).then(function (c) { c.put(req, res); });
      }).catch(function () {});
      return hit;
    }
    return fetch(req).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put(req, copy); });
      }
      return res;
    });
  }));
});
