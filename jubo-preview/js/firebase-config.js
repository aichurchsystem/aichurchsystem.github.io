/* Firebase 웹 앱 설정 — 교회가 함께 쓰는 프로젝트(gd27-checkin · 무료 Spark · 목사님 구글 계정)의
   같은 프로젝트를 쓰되, 자료는 `gd27/gvch-edu-state` 문서 하나에만 저장합니다.
   · bible2027/ · goldenbell/ · gd27/ev_* 경로는 건드리지 않습니다.
   · gd27 앱은 gd27 컬렉션에서 `ev_` 로 시작하는 문서와 `app` 문서만 읽으므로 이 문서는 무시합니다.
   · 아래 값은 웹에 공개되는 식별자이며, 실제 접근 통제는 Firestore 보안 규칙 + 익명 로그인이 맡습니다.
   (work/hub-deploy/bible2027/assets/config.js · gd27/assets/js/firebase-config.js 와 같은 값) */
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCajDdfxobtdGQUJDuqMWBQhnorlJe1D_U',
  authDomain: 'gd27-checkin.firebaseapp.com',
  projectId: 'gd27-checkin',
  storageBucket: 'gd27-checkin.firebasestorage.app',
  messagingSenderId: '333945778892',
  appId: '1:333945778892:web:7ee328abac7284e403c869'
};

/* 공유 저장에 쓰는 Firestore 문서 (js/store.js 와 같은 값) */
window.EDU_SYNC_DOC = 'gd27/gvch-edu-state';
