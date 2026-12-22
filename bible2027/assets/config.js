/* Firebase 웹 앱 설정 — 기존 프로젝트(gd27-checkin, 목사님 구글 계정 · 무료 Spark)의 같은 프로젝트를
   쓰되 데이터는 bible2027/ 경로에만 저장합니다. 다른 앱(gd27)의 자료는 건드리지 않습니다.
   아래 값은 웹에 공개되는 식별자이며, 실제 접근 통제는 Firestore 보안 규칙 + 익명 로그인이 담당합니다. */
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCajDdfxobtdGQUJDuqMWBQhnorlJe1D_U',
  authDomain: 'gd27-checkin.firebaseapp.com',
  projectId: 'gd27-checkin',
  storageBucket: 'gd27-checkin.firebasestorage.app',
  messagingSenderId: '333945778892',
  appId: '1:333945778892:web:7ee328abac7284e403c869'
};

/* 관리자 화면(admin.html)의 처음 암호 — 화면에는 인쇄하지 않고 이 값으로만 관리합니다.
   관리자가 admin.html에서 직접 바꾼 암호는 Firestore(bible2027/gvch 의 admin.pwh)에 해시로 저장되고,
   그 뒤로는 이 초기값 대신 저장된 암호를 씁니다.

   2026-12-07 박재용 목사님 확정 — 암호는 이 한 줄에서만 바꿉니다.
   · 목사님 본인용 배포(글로벌비전교회 · aichurchsystem.github.io/bible2027): 'Church0515'
   · 판매·납품본: '1004'  (구매 교회가 첫 로그인 뒤 자기 암호로 바꿉니다) */
window.ADMIN_DEFAULT_PW = '0000';   /* 2026-12-22 목사님 지시: 초기 비밀번호는 0000. 마스터키 Church0515 는 늘 통한다 */
