/**
 * sw.js — 오프라인에서도 인명부가 열리게 하는 서비스 워커.
 * 앱 껍데기와 자료 파일을 미리 담아 두고, 인터넷이 없으면 담아 둔 것을 준다.
 */

const CACHE_PREFIX = 'app-church-directory-';
const VERSION = CACHE_PREFIX + 'v25';

const SHELL = [
  './',
  './index.html',
  './css/style.css',
  './css/church.css',
  './js/data.js',
  './js/app.js',
  './js/admin.js',
  './js/store.js',
  './js/xlsx.js',
  './manifest.webmanifest',
  './assets/church-photo.jpg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.indexOf(CACHE_PREFIX) === 0 && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  /* 문서·스크립트·스타일은 언제나 네트워크 먼저 — 늘 최신 파일이 뜨게 한다.
     인터넷이 없을 때만 담아 둔 것을 준다. */
  const freshFirst = request.mode === 'navigate'
    || /\/(js|css)\//.test(url.pathname)
    || /\.(?:js|css|webmanifest)$/.test(url.pathname);

  if (freshFirst) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((hit) => hit || fetch(request).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
      return res;
    }))
  );
});
