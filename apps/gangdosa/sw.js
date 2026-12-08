/* 강도사 고시 암기장 서비스 워커 — /apps/gangdosa/ 안에서만 동작
   인터넷이 끊겨도 화면·문항·글꼴을 저장본에서 돌려준다. */
const SCOPE = new URL(self.registration.scope).pathname.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'root';
const PREFIX = 'gd-' + SCOPE + '-';
const VERSION = 'v1';
const CACHE = PREFIX + VERSION;

const SHELL = [
  './',
  './index.html',
  './css/app.css',
  './js/store.js',
  './js/ui.js',
  './js/import.js',
  './js/admin.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon.svg',
  '../assets/fonts/Pretendard.woff2',
  '../assets/fonts/NotoSerifKR.woff2',
  './data/questions.json'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 하나가 실패해도 나머지는 저장한다
    await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // 화면 이동: 네트워크 우선, 실패하면 저장본
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        const c = await caches.open(CACHE);
        c.put('./index.html', res.clone());
        return res;
      } catch (err) {
        const c = await caches.open(CACHE);
        return (await c.match('./index.html')) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }

  // 문항 데이터: 저장본 먼저 주고 뒤에서 새 것으로 갱신
  if (url.pathname.endsWith('/data/questions.json')) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const cached = await c.match(req);
      const fresh = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
      return cached || (await fresh) || Response.error();
    })());
    return;
  }

  // 나머지: 저장본 우선, 없으면 받아서 저장
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') c.put(req, res.clone());
      return res;
    } catch (err) {
      return Response.error();
    }
  })());
});
