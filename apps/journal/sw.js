/* 목회 일지 서비스워커 — 앱 셸 캐시 + 새 버전 자동 반영
   2026-12-03 17:2x 다녀온 곳에 자양동 「찜집」 카드 1장을 더함 — 가게·간판 사진(760×760 webp, 배경 흐림),
     방문일 2026-12-03 · 아구찜·해물찜·간장게장, 매일 11:00~23:00(점심특선 11:00~15:00), 02-444-0007,
     지도(네이버 place 38008278): V=20261203d, CACHE=mj-v59
   2026-12-03 13:2x 다녀온 곳에 하남 「산마루들밥」 카드 1장을 더함 — 간판 사진(760×760 webp),
     방문일 2026-12-03 · 한 줄 평(신동환 목사님 미팅), 한정식·가마솥밥 한상, 화~일 11:00~21:00(월 휴무),
     지도(카카오 place 349251178): V=20261203b, CACHE=mj-v57
   2026-12-02 14:0x 다녀온 곳에 명함 1장(평창 봉평 「메밀꽃향기」)을 더함 — 카드 사진(760×760 webp),
     방문일 2026-12-02 · 한 줄 평, 영업시간·대표 메뉴·지도(카카오 place 20435948): V=20261202b, CACHE=mj-v55
   2026-12-01 23:4x 구글 캘린더에서 빨강으로 지정한 일정(colorId 11)을 달력 칸 빨간 띠·흰 글자,
     날짜 상세·스케줄 목록 빨간 띠로 보이게 함(calendar.json 에 color 필드): V=20261201b, CACHE=mj-v53
   2026-11-30 09:0x 달력 아래 총회 출처 줄과 11월 안내문의 총회 표기를 걷어냄(pcd-foot·pcd-src 삭제),
     생성 스크립트·시드 머리의 교단·부서 이름도 정리: V=20261130e, CACHE=mj-v51
   2026-11-30 08:5x 달력 머리의 교단 주제 띠와 그 성경 구절을 빼고(시드 meta.theme 삭제),
     메인 인사 띠에 목사님 사진(assets/pastor-photo.jpg)을 되살림: V=20261130d, CACHE=mj-v50
   2026-11-30 07:xx 목회다이어리를 메인(홈)으로, 차량 다이어리는 차량관리 안으로 옮기고
     월간 달력의 요일 밀림(getDay 앞칸 계산)을 고침: V=20261130c, CACHE=mj-v49
   2026-11-30 「목회다이어리」 다시 만듦 — 월간 교회력·의전색·매일성서정과(seed-church-calendar.js)와
     구글 캘린더 일정을 한 달 달력에: V=20261130b, CACHE=mj-v48
   2026-11-29 20:xx 설교 노트를 노션식 블록 편집기·밝은 미리보기로, 교재·묵상 페이지(PDF·글 내려받기),
     녹음(설교 노트·상담, IndexedDB)·드라이브로 보내기를 더함: V=20261129w, CACHE=mj-v46
   2026-11-29 15:xx 「설교 준비」+「설교 노트」 통합(허브 기본·D-day·상태, 대상·키워드·설교 시간 칩, 장례식·결혼식·축하 분류, 목록 필터)과 「설교」 탭 가죽 성경 아이콘(icons/sermon-book.webp): V=20261129t, CACHE=mj-v43
   2026-11-29 15:1x 성구 사전 292주제(상황 100·대상 96·절기 96)·씨앗 병합(이름 바꾼·지운 주제 보존)·개역한글/개역개정 두 칸 나란히·?go=snote 주소: V=20261129q, CACHE=mj-v41
   2026-11-29 13:2x 「예배 일지」 이름 정정 「G/FOCUS 예배」·둘째·넷째 주 토요일 오전 10:00
   2026-11-29 13:0x 「예배 일지」(설교 화면 안 다이어리 달력) — view-sermon-diary.js·seed-sermons.js(주일 163편) 추가, 포커스 이름 「주일 포커스 예배」, 목록 D-day 함수 보완: V=20261129h, CACHE=mj-v35
   2026-11-29 02:5x 메인에 차량 다이어리(한 달 달력) 추가 — view-car-diary.js: V=20261129e, CACHE=mj-v32
   2026-11-29 02:5x 홈 화면에 추가(앱 설치)를 살림 — install.js 추가(설치 버튼·앱 안 브라우저 안내): V=20261129d, CACHE=mj-v31
   2026-11-29 02:4x 맛집 명함 4장(연자방아·시루항아리·선녀풍 2호점·포천 제례식순두부) 카드 추가: V=20261129c, CACHE=mj-v30
   2026-11-29 02:15 새벽예배 본문 자동 갱신(새 날짜·묵상): V=20261129b, CACHE=mj-v29
   2026-11-29 02:0x 새벽 예배 본문(매일성경 12월분) 채우기: seed-verses.js 추가, V=20261129b, CACHE=mj-v28
   2026-11-27 13:2x 차량 정보 링크(?car=) 채우기 추가: V=20261127L, CACHE=mj-v26
   2026-11-26: 네비게이션·앱 셸은 HTTP 캐시를 건너뛰고 늘 새로 받는다.
   (옛 화면이 남거나 304가 섞여 빈 화면이 되던 문제를 막는다) */
const V='20261203d';
/* 저장 이름 앞에 허브 접두사를 붙인다.
   같은 주소(aichurchsystem.github.io) 안의 옛 주소 /Church/journal/ 과 캐시를 나눠 쓰지 않게 하고,
   아래 activate 에서 지울 때도 이 접두사가 붙은 것만 지운다(다른 앱 캐시는 건드리지 않는다). */
const CACHE_PREFIX='app-journal-';
const CACHE=CACHE_PREFIX+'v59';
/* 성경 본문(개역한글 4.4MB)은 따로 담는다 — 이 덩어리가 실패해도 앱 화면 캐시는 그대로 남는다 */
const BIBLE_CACHE=CACHE_PREFIX+'bible-v1';
const BIBLE_FILES=['./assets/bible/krv.json'];
const FILES=['./','./index.html','./styles.css?v='+V,'./core.js?v='+V,
  './install.js?v='+V,
  './text.js?v='+V,
  './icons.js?v='+V,'./gcal.js?v='+V,'./seed.js?v='+V,'./seed-restaurants.js?v='+V,'./seed-verses.js?v='+V,'./seed-church-calendar.js?v='+V,'./seed-sermons.js?v='+V,
  './view-cover.js?v='+V,'./view-home.js?v='+V,'./view-journal.js?v='+V,'./view-schedule.js?v='+V,
  './view-counsel.js?v='+V,'./view-calendar.js?v='+V,'./view-notes.js?v='+V,
  './view-sermons.js?v='+V,'./view-sermon-diary.js?v='+V,
  './sermon-notes.css?v='+V,'./seed-topics.js?v='+V,'./view-sermon-notes.js?v='+V,
  './view-snote-blocks.js?v='+V,'./view-snote-study.js?v='+V,'./view-recorder.js?v='+V,
  './view-vehicle.js?v='+V,'./view-car-diary.js?v='+V,'./view-food.js?v='+V,'./view-report.js?v='+V,
  './view-workout.js?v='+V,'./workout.css?v='+V,'./mjauto.js?v='+V,
  './view-admin.js?v='+V,
  './manifest.json','./calendar.json',
  './assets/carnival.jpg','./assets/cover-stand.jpg','./assets/cover-desk.jpg','./assets/journal-mark.png','./assets/pastor-photo.jpg',
  './assets/sermon-notes-cover.webp',
  './icons/icon-192.png','./icons/icon-512.png','./icons/maskable-192.png','./icons/maskable-512.png',
  './icons/apple-180.png','./icons/favicon-32.png','./icons/sermon-book.webp',
  './assets/workout/barbell.png','./assets/workout/dumbbell.png','./assets/workout/bench.png',
  './assets/workout/incline.png','./assets/workout/rack.png','./assets/workout/cable.png',
  './assets/workout/latpull.png','./assets/workout/row.png','./assets/workout/legpress.png',
  './assets/workout/legcurl.png','./assets/workout/dip.png','./assets/workout/pullup.png',
  './assets/workout/machine.png','./assets/workout/treadmill.png','./assets/workout/bike.png',
  './assets/workout/rower.png','./assets/workout/bodyweight.png'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES).catch(()=>{})).then(()=>self.skipWaiting()));
  /* 성경 본문은 한 번 더 담아 둔다(오프라인 조회). 실패해도 설치는 계속된다. */
  e.waitUntil((async()=>{
    try{
      const c=await caches.open(BIBLE_CACHE);
      await c.addAll(BIBLE_FILES.map(u=>new Request(u,{cache:'reload'})));
    }catch(err){console.warn('[sw] 성경 본문 캐시',err)}
  })());
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    const ks=await caches.keys();
    /* 이 앱 접두사가 붙은 옛 캐시만 지운다. 다른 앱(성경·주보·인명부)의 캐시는 그대로 둔다. */
    const old=ks.filter(k=>k.indexOf(CACHE_PREFIX)===0&&k!==CACHE&&k!==BIBLE_CACHE);
    await Promise.all(old.map(k=>caches.delete(k)));
    await self.clients.claim();
    const cs=await self.clients.matchAll({type:'window'});
    cs.forEach(c=>{try{c.postMessage({type:'mj-updated',cache:CACHE})}catch(err){}});
    /* 업그레이드로 새 버전이 자리 잡았을 때: 옛 화면이 떠 있는 창을 새 화면으로 한 번 바꾼다 */
    if(old.length){
      cs.forEach(c=>{try{c.navigate(c.url)}catch(err){}});
    }
  })());
});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  if(url.origin!==self.location.origin)return;
  const base=new URL(self.registration.scope).pathname;
  if(!url.pathname.startsWith(base))return;
  const isNav=e.request.mode==='navigate';
  const isData=url.pathname.endsWith('/calendar.json');
  const isBible=url.pathname.indexOf('/assets/bible/')>=0;   /* 따로 담는 성경 본문은 CACHE에 겹쳐 넣지 않는다 */
  e.respondWith((async()=>{
    try{
      /* 늘 네트워크가 먼저. 브라우저 HTTP 캐시(옛 파일)는 쓰지 않는다. */
      const res=await fetch(e.request,{cache:'no-store'});
      if(res&&res.ok){
        const copy=res.clone();
        if(!isBible) caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});
        return res;
      }
      /* 304 등이 오면 캐시본으로 대신한다 (빈 응답을 화면에 넘기지 않는다) */
      const hit=await caches.match(e.request,{ignoreSearch:true});
      if(hit)return hit;
      if(isData)return new Response('{"events":[]}',{headers:{'Content-Type':'application/json'}});
      if(isNav)return caches.match('./index.html',{ignoreSearch:true})||res;
      return res;
    }catch(err){
      if(isNav)return (await caches.match('./index.html',{ignoreSearch:true}))||(await caches.match('./',{ignoreSearch:true}));
      const hit=await caches.match(e.request,{ignoreSearch:true});
      if(hit)return hit;
      if(isData)return new Response('{"events":[]}',{headers:{'Content-Type':'application/json'}});
      return new Response('',{status:504,statusText:'offline'});
    }
  })());
});
self.addEventListener('message',e=>{
  if(e.data==='skip-waiting')self.skipWaiting();
});
