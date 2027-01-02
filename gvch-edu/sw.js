/* 글로벌비전교회 교육자 사역 앱 — 서비스워커 (앱 껍데기만 캐시, 자료는 네트워크 우선) */
var CACHE = 'gvch-edu-v19';
var SHELL = [
  './', './index.html', './css/app.css', './js/seed.js', './js/plan2027.js', './js/cal2027.js', './data/calendar-2027.json', './js/store.js', './js/app.js', './js/firebase-config.js', './data/plan-2027.json',
  './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js', './vendor/firebase-firestore-compat.js',
  './manifest.json', './assets/icon-192.png', './assets/icon-512.png', './assets/icon-maskable-512.png', './assets/apple-touch-icon.png', './assets/symbol-church-gold.png',
  './assets/pastor-official.jpg', './assets/빅픽처-표지.jpg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; /* 웹주보·UUPG 자료(gvch-home-bg) · Firestore 등 외부 요청은 그대로 네트워크로 */
  e.respondWith(
    fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () { return caches.match(req); })
  );
});
