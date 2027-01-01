/* 성경 1년 1독 — 오프라인에서도 열리는 앱 */
var VERSION = 'bible2027-v1.7.85-btlverse6';
var SHELL = [
  './',
  'index.html',
  'admin.html',
  'assets/app.css',
  'assets/app.js?v=20270101btlverse6',
  'assets/btl-skin.css?v=20270101btlverse6',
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
  'assets/tree/tree-bare.png',
  'assets/tree/leaf-1.png',
  'assets/tree/leaf-2.png',
  'assets/tree/leaf-3.png',
  'assets/tree/leaf-4.png',
  'assets/tree/leaf-5.png',
  /* 개역개정 66권 본문 — 오프라인에서도 모든 권이 바로 열리게 함께 담는다 */
  'assets/ktb/%EA%B0%88%EB%9D%BC%EB%94%94%EC%95%84%EC%84%9C.json',
  'assets/ktb/%EA%B3%A0%EB%A6%B0%EB%8F%84%EC%A0%84%EC%84%9C.json',
  'assets/ktb/%EA%B3%A0%EB%A6%B0%EB%8F%84%ED%9B%84%EC%84%9C.json',
  'assets/ktb/%EA%B3%A8%EB%A1%9C%EC%83%88%EC%84%9C.json',
  'assets/ktb/%EB%82%98%ED%9B%94.json',
  'assets/ktb/%EB%88%84%EA%B0%80%EB%B3%B5%EC%9D%8C.json',
  'assets/ktb/%EB%8A%90%ED%97%A4%EB%AF%B8%EC%95%BC.json',
  'assets/ktb/%EB%8B%A4%EB%8B%88%EC%97%98.json',
  'assets/ktb/%EB%8D%B0%EC%82%B4%EB%A1%9C%EB%8B%88%EA%B0%80%EC%A0%84%EC%84%9C.json',
  'assets/ktb/%EB%8D%B0%EC%82%B4%EB%A1%9C%EB%8B%88%EA%B0%80%ED%9B%84%EC%84%9C.json',
  'assets/ktb/%EB%94%94%EB%8F%84%EC%84%9C.json',
  'assets/ktb/%EB%94%94%EB%AA%A8%EB%8D%B0%EC%A0%84%EC%84%9C.json',
  'assets/ktb/%EB%94%94%EB%AA%A8%EB%8D%B0%ED%9B%84%EC%84%9C.json',
  'assets/ktb/%EB%A0%88%EC%9C%84%EA%B8%B0.json',
  'assets/ktb/%EB%A1%9C%EB%A7%88%EC%84%9C.json',
  'assets/ktb/%EB%A3%BB%EA%B8%B0.json',
  'assets/ktb/%EB%A7%88%EA%B0%80%EB%B3%B5%EC%9D%8C.json',
  'assets/ktb/%EB%A7%88%ED%83%9C%EB%B3%B5%EC%9D%8C.json',
  'assets/ktb/%EB%A7%90%EB%9D%BC%EA%B8%B0.json',
  'assets/ktb/%EB%AF%B8%EA%B0%80.json',
  'assets/ktb/%EB%AF%BC%EC%88%98%EA%B8%B0.json',
  'assets/ktb/%EB%B2%A0%EB%93%9C%EB%A1%9C%EC%A0%84%EC%84%9C.json',
  'assets/ktb/%EB%B2%A0%EB%93%9C%EB%A1%9C%ED%9B%84%EC%84%9C.json',
  'assets/ktb/%EB%B9%8C%EB%A0%88%EB%AA%AC%EC%84%9C.json',
  'assets/ktb/%EB%B9%8C%EB%A6%BD%EB%B3%B4%EC%84%9C.json',
  'assets/ktb/%EC%82%AC%EB%8F%84%ED%96%89%EC%A0%84.json',
  'assets/ktb/%EC%82%AC%EB%AC%B4%EC%97%98%EC%83%81.json',
  'assets/ktb/%EC%82%AC%EB%AC%B4%EC%97%98%ED%95%98.json',
  'assets/ktb/%EC%82%AC%EC%82%AC%EA%B8%B0.json',
  'assets/ktb/%EC%8A%A4%EA%B0%80%EB%9E%B4.json',
  'assets/ktb/%EC%8A%A4%EB%B0%94%EB%83%90.json',
  'assets/ktb/%EC%8B%9C%ED%8E%B8.json',
  'assets/ktb/%EC%8B%A0%EB%AA%85%EA%B8%B0.json',
  'assets/ktb/%EC%95%84%EA%B0%80.json',
  'assets/ktb/%EC%95%84%EB%AA%A8%EC%8A%A4.json',
  'assets/ktb/%EC%95%BC%EA%B3%A0%EB%B3%B4%EC%84%9C.json',
  'assets/ktb/%EC%97%90%EB%B2%A0%EC%86%8C%EC%84%9C.json',
  'assets/ktb/%EC%97%90%EC%8A%A4%EA%B2%94.json',
  'assets/ktb/%EC%97%90%EC%8A%A4%EB%8D%94.json',
  'assets/ktb/%EC%97%90%EC%8A%A4%EB%9D%BC.json',
  'assets/ktb/%EC%97%AC%ED%98%B8%EC%88%98%EC%95%84.json',
  'assets/ktb/%EC%97%AD%EB%8C%80%EC%83%81.json',
  'assets/ktb/%EC%97%AD%EB%8C%80%ED%95%98.json',
  'assets/ktb/%EC%97%B4%EC%99%95%EA%B8%B0%EC%83%81.json',
  'assets/ktb/%EC%97%B4%EC%99%95%EA%B8%B0%ED%95%98.json',
  'assets/ktb/%EC%98%88%EB%A0%88%EB%AF%B8%EC%95%BC.json',
  'assets/ktb/%EC%98%88%EB%A0%88%EB%AF%B8%EC%95%BC%EC%95%A0%EA%B0%80.json',
  'assets/ktb/%EC%98%A4%EB%B0%94%EB%8C%9C.json',
  'assets/ktb/%EC%9A%94%EB%82%98.json',
  'assets/ktb/%EC%9A%94%EC%97%98.json',
  'assets/ktb/%EC%9A%94%ED%95%9C2%EC%84%9C.json',
  'assets/ktb/%EC%9A%94%ED%95%9C3%EC%84%9C.json',
  'assets/ktb/%EC%9A%94%ED%95%9C%EA%B3%84%EC%8B%9C%EB%A1%9D.json',
  'assets/ktb/%EC%9A%94%ED%95%9C%EB%B3%B5%EC%9D%8C.json',
  'assets/ktb/%EC%9A%94%ED%95%9C%EC%9D%BC%EC%84%9C.json',
  'assets/ktb/%EC%9A%A5%EA%B8%B0.json',
  'assets/ktb/%EC%9C%A0%EB%8B%A4%EC%84%9C.json',
  'assets/ktb/%EC%9D%B4%EC%82%AC%EC%95%BC.json',
  'assets/ktb/%EC%9E%A0%EC%96%B8.json',
  'assets/ktb/%EC%A0%84%EB%8F%84%EC%84%9C.json',
  'assets/ktb/%EC%B0%BD%EC%84%B8%EA%B8%B0.json',
  'assets/ktb/%EC%B6%9C%EC%95%A0%EA%B5%BD%EA%B8%B0.json',
  'assets/ktb/%ED%95%98%EB%B0%95%EA%B5%AD.json',
  'assets/ktb/%ED%95%99%EA%B0%9C.json',
  'assets/ktb/%ED%98%B8%EC%84%B8%EC%95%84.json',
  'assets/ktb/%ED%9E%88%EB%B8%8C%EB%A6%AC%EC%84%9C.json',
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
