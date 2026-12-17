/* =========================================================================
   「당나귀 귀 · THE REEDS」 설정 — 여기 한 곳만 고치면 됩니다.

   1) appsScriptUrl
      · 비워 두면(지금 기본값): 이 브라우저(localStorage)에만 임시 저장 — 테스트·검수용.
      · 구글 시트로 받으려면 apps-script/Code.gs 를 배포하고 나온 웹 앱 주소(.../exec)를 넣으세요.
        (배포 방법은 apps-script/README.md)
   2) showSamples
      · true  : 실제 상담 제목을 받기 전까지 예시 12건을 목록 아래에 보여 줍니다.
      · false : 예시를 감춥니다. 실제 목록(2026년 상담 제목)을 넣거나 시트와 연결되면 false 로.
   3) links — 하단 연결 버튼 3개 주소
   ========================================================================= */
window.REEDS_CONFIG = {
  appsScriptUrl: '',          // 예: 'https://script.google.com/macros/s/AKfy.../exec'
  showSamples: true,
  links: {
    // 릴스 — GV청소년선교회 인스타그램(@gv_youthmission) 릴스 탭
    reels: 'https://www.instagram.com/gv_youthmission/reels/',
    // 유튜브 「청소년 고민 시리즈」 — 청소년 사역 유튜브 채널의 '청소년 고민' 검색 결과. 재생목록이 생기면 그 주소로 바꿔 주세요.
    youtube: 'https://www.youtube.com/@%EB%B0%95%EC%9E%AC%EC%9A%A9%EB%AA%A9%EC%82%AC%EC%B2%AD%EC%86%8C%EB%85%84%EC%82%AC%EC%97%AD/search?query=%EC%B2%AD%EC%86%8C%EB%85%84%20%EA%B3%A0%EB%AF%BC',
    // 웹툰 『빛을 삼킨 소년』 1화
    webtoon: 'https://aichurchsystem.github.io/Church/webtoon/app/'
  }
};

/* 예시 사연 12건 — 모두 가상의 닉네임·제목(실제 상담 기록 아님).
   실제 2026년 상담 제목 목록을 받으면 이 배열을 교체하거나, 구글 시트 연결로 대신합니다.
   body 는 목록에 쓰이지 않습니다(예시에는 아예 없습니다). */
window.REEDS_SAMPLES = [
  { id: 's01', title: '친구랑 싸웠는데 먼저 말 못 걸겠어요', nickname: '연필심',      gender: '여', school: '중', createdAt: '2026-12-16T20:00:00+09:00' },
  { id: 's02', title: '오늘은 이유 없이 좀 싱숭생숭해요',     nickname: '새벽3시',    gender: '여', school: '고', createdAt: '2026-12-16T18:00:00+09:00' },
  { id: 's03', title: '엄마한테 숨긴 비밀이 하나 있어요',     nickname: '갈대잎',      gender: '여', school: '중', createdAt: '2026-12-16T16:00:00+09:00' },
  { id: 's04', title: '하고 싶은 게 없어요',                  nickname: '무명',        gender: '남', school: '고', createdAt: '2026-12-16T14:00:00+09:00' },
  { id: 's05', title: '야구부에서 벤치만 앉아 있어요',        nickname: '99번',        gender: '남', school: '중', createdAt: '2026-12-16T12:00:00+09:00' },
  { id: 's06', title: '좋아하는 애가 생겼어요',               nickname: '꿈꾸는감자',  gender: '여', school: '고', createdAt: '2026-12-16T10:00:00+09:00' },
  { id: 's07', title: '시험 결과 보기가 무서워요',            nickname: '떠는중',      gender: '남', school: '고', createdAt: '2026-12-16T08:00:00+09:00' },
  { id: 's08', title: '내일 발표인데 잠이 안 와요',           nickname: '눈감은개구리', gender: '여', school: '중', createdAt: '2026-12-16T06:00:00+09:00' },
  { id: 's09', title: '친구가 나를 피하는 것 같아요',         nickname: '귤껍질',      gender: '여', school: '중', createdAt: '2026-12-15T20:00:00+09:00' },
  { id: 's10', title: '게임만 하고 싶은 나, 괜찮을까요',      nickname: '레벨7',       gender: '남', school: '중', createdAt: '2026-12-15T18:00:00+09:00' },
  { id: 's11', title: '좋아하는 가수 콘서트 가고 싶어요',     nickname: '노래방1번',   gender: '여', school: '고', createdAt: '2026-12-15T16:00:00+09:00' },
  { id: 's12', title: '꿈이 자꾸 바뀌어요',                   nickname: '멈추지않는파도', gender: '남', school: '고', createdAt: '2026-12-15T14:00:00+09:00' }
];
