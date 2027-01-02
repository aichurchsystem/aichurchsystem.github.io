/* 설교 노트 — 오프라인 캐시 (2027-01-02 · 성찬 예배 탭·레일 글씨 크게·주일 단추·전체화면 레일·편집 도구) */
var CACHE = 'sermonnote-v16';
var FILES = ['./', './index.html', './cover.jpg', './leather.jpg', './manifest.webmanifest',
             './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './sync.js', './lexicon.json'];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(FILES); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){ return k.indexOf('sermonnote-') === 0 && k !== CACHE; })
      .map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
/* 화면은 늘 새 것을 먼저(네트워크), 없으면 캐시. 나머지는 캐시 먼저. */
self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;
  var url = new URL(req.url);
  if(url.origin !== location.origin) return;
  if(req.mode === 'navigate' || url.pathname.slice(-1) === '/' || /index\.html$/.test(url.pathname)){
    e.respondWith(fetch(req).then(function(r){
      var copy = r.clone();
      caches.open(CACHE).then(function(c){ c.put('./index.html', copy); });
      return r;
    }).catch(function(){
      return caches.match('./index.html').then(function(m){ return m || caches.match('./'); });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function(m){
    return m || fetch(req).then(function(r){
      if(r && r.ok){ var copy = r.clone(); caches.open(CACHE).then(function(c){ c.put(req, copy); }); }
      return r;
    });
  }));
});
