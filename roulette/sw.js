/* 경품 추첨기 서비스 워커 — 이 폴더(/roulette/) 안에서만 동작한다.
   인터넷이 끊긴 상태에서도 화면·아이콘·오프라인 저장용 파일을 모두 저장본에서 즉시 돌려준다. */
/* 저장소는 이 앱이 놓인 폴더(scope)마다 따로 쓴다.
   /roulette/ 와 /Church/roulette/ 처럼 옛 주소가 함께 있어도 서로 캐시를 지우지 않는다. */
const SCOPE = new URL(self.registration.scope).pathname.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'root';
const PREFIX = 'roul-' + SCOPE + '-';
const CACHE = PREFIX + 'v5';
const FILES = [
  './',
  './index.html',
  './offline.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon.svg'
];

/* 마지막 화면 요청을 저장본에서 돌려줬는지 — 페이지가 '오프라인 실행 중' 배지를 띄우는 근거 */
let lastNavFromCache = false;
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'net-status') return;
  const reply = { type: 'cache-status', fromCache: lastNavFromCache };
  if (e.source && e.source.postMessage) e.source.postMessage(reply);
  else if (e.ports && e.ports[0]) e.ports[0].postMessage(reply);
});

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE && k.indexOf(PREFIX) === 0)
        .map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;      // 다른 곳(외부) 요청은 건드리지 않는다
  const base = new URL(self.registration.scope).pathname;   // /roulette/
  if (!url.pathname.startsWith(base)) return;               // 다른 앱·페이지도 건드리지 않는다

  // 화면(문서)은 네트워크 우선 — 새 판이 올라오면 바로 반영하고, 끊기면 저장본으로 연다
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        lastNavFromCache = false;
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      }).catch(() => {
        lastNavFromCache = true;
        return caches.match(req, { ignoreSearch: true })
          .then(hit => hit || caches.match('./index.html') || caches.match('./'));
      })
    );
    return;
  }

  // 그 밖의 파일은 저장본 우선, 뒤에서 조용히 새로 받아 둔다
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
