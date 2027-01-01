/* 성경 1년 1독 — 오프라인에서도 열리는 앱 */
var VERSION = 'bible2027-v1.7.82-btlverse3';
var SHELL = [
  './',
  'index.html',
  'admin.html',
  'assets/app.css',
  'assets/app.js?v=20270101btlverse3',
  'assets/btl-skin.css?v=20270101btlverse3',
  'assets/bg/btl-badge.png',
  'assets/bg/btl-vine-h.png',
  'assets/bg/btl-vine-v.png',
  'assets/bg/btl-corner.png',
  'assets/bg/btl-title-ko.png',
  'assets/bg/btl-lettering-btl.png',
  'assets/bg/btl-lettering-timeline.png',
  'assets/bg/btl-scroll-cover.jpg',
  'assets/bg/btl-scroll-cover-wide.jpg',
  'assets/bg/btl-parchment-hero.jpg',
  'assets/quiz.js?v=20261228scoretxt',
  'assets/quiz/bank.json',
  'assets/admin.css',
  'assets/admin.js?v=20261227sameperson2',
  'assets/vendor/qrcode.js',
  'assets/config.js',
  'assets/plan.json',
  'assets/plan-btl.json',
  'assets/btl-audio/index.json',
  'assets/bg/bible-greek.jpg',
  'assets/bg/bible-greek-sm.jpg',
  'assets/bg/bible-greek-portrait.jpg',
  'assets/bg/greek-watermark.svg',
  'assets/fonts/NotoSerifKR-sub.woff2',
  'assets/fonts/Pretendard-sub.woff2',
  'assets/vendor/firebase-app-compat.js',
  'assets/vendor/firebase-auth-compat.js',
  'assets/vendor/firebase-firestore-compat.js',
  'manifest.webmanifest?v=20261225icon',
  'assets/av9/f01.png',
  'assets/av9/f02.png',
  'assets/av9/f03.png',
  'assets/av9/f04.png',
  'assets/av9/f05.png',
  'assets/av9/f06.png',
  'assets/av9/f07.png',
  'assets/av9/f08.png',
  'assets/av9/f09.png',
  'icons/icon-192.png?v=20261225icon',
  'icons/icon-512.png?v=20261225icon',
  'icons/apple-touch-icon.png?v=20261225icon',
  'icons/favicon-64.png?v=20261225icon'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }).catch(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;           // Firebase 등 외부 요청은 그대로
  if (req.mode === 'navigate') {
    // 페이지 이동은 늘 새로 받고, 끊겼을 때만 그 주소 → index.html 순서로 연다.
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(VERSION).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        var name = url.pathname.split('/').pop() || 'index.html';
        return caches.match(name).then(function (h2) { return h2 || caches.match('index.html'); });
      });
    }));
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
