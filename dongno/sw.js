/**
 * sw.js — 서울강동노회 인명부(설치형). 앱 껍데기와, 로그인 뒤 받은 사진 묶음을 기기에 담아 둔다.
 * 명단은 서버가 세션을 확인한 뒤에만 내려오므로 여기에 저장하지 않는다.
 */
const VERSION = 'gangdong-inmyeongbu-v15';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/lock.js',
  './js/app.js',
  './js/sheet.js',
  './js/admin.js',
  './js/qrcode.js',
  './js/search.js',
  './js/storage.js',
  './js/csv.js',
  './js/xlsx.js',
  './js/offline.js',
  './js/officer-board.js',
  './js/util.js',
  './data/base.json',
  './data/officer-board.json',
  './assets/leather-tile.png',
  './assets/leather-tile-chestnut.png',
  './assets/emblem-navy.png',
  './assets/emblem-white.png',
  './assets/emblem-color.png',
  './assets/qr-member.png',
  './assets/fonts/fonts.css',
  './assets/fonts/pretendard-subset.woff2',
  './assets/fonts/noto-serif-kr-600.woff2',
  './assets/fonts/noto-serif-kr-700.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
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
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 배포용 바탕 파일은 늘 새로 받는다(관리자 내보내기가 cache:'no-store' 로 부른다).
  if (url.pathname.endsWith('/dist-template.html')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
