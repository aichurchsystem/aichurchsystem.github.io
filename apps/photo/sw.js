/* 바로사진 서비스 워커 — 앱 껍데기는 미리 받아 두고, 처리 모델은 처음 쓸 때 받아 캐시에 둔다 */
const APP_CACHE = 'photo-app-v2';
const MODEL_CACHE = 'photo-models-v1';
const SHELL = [
  './', './index.html', './styles.css', './app.js', './engine.js', './export.js', './specs.js',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './examples/before.jpg', './examples/after.jpg'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(APP_CACHE);
    await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => {
      if ((k.startsWith('photo-app-') || k.startsWith('photo-models-')) && k !== APP_CACHE && k !== MODEL_CACHE) {
        return caches.delete(k);
      }
      return null;
    }));
    await self.clients.claim();
  })());
});

function isModel(url) {
  return /\/models\/|\/libs\//.test(url.pathname) || /\.(wasm|tflite|task|mjs)$/.test(url.pathname);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isModel(url)) {
    e.respondWith((async () => {
      const c = await caches.open(MODEL_CACHE);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) c.put(req, res.clone());
      return res;
    })());
    return;
  }

  e.respondWith((async () => {
    const c = await caches.open(APP_CACHE);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) {
      fetch(req).then(res => { if (res && res.ok) c.put(req, res.clone()); }).catch(() => {});
      return hit;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok && url.pathname.includes('/photo/')) c.put(req, res.clone());
      return res;
    } catch (err) {
      const fallback = await c.match('./index.html');
      if (fallback) return fallback;
      throw err;
    }
  })());
});
