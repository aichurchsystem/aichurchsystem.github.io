/* 목회 스토어 — 나이스페이(포스타트·베이직) 결제 연결 설정 (2026-12-18)
   ────────────────────────────────────────────────────────────────
   결제창을 부르는 데 필요한 값은 **이 파일 한 곳**에서만 읽습니다.
   지금은 가맹 심사 중이라 값이 비어 있고, 비어 있으면 결제 단추가 열리지 않습니다.

   · mode       off      결제 닫힘 (지금 이 상태 — 무통장 입금만)
                mock     승인 서버의 모의 결제로 흐름만 시험 (실제 청구 없음)
                live     실제 결제 (나이스페이 심사·키 발급 뒤)
   · apiBase    결제 승인 서버 주소 — Cloudflare Worker (work/나이스페이-결제서버/)
                배포하면 예) https://mj-store-payments.<계정>.workers.dev
                이 서버가 주문 생성(/pay/ready)·승인(/pay/return)·1회용 다운로드(/download/:token)를 맡습니다.
   · clientId   나이스페이 클라이언트 키 (결제창 v1). 보통 승인 서버가 /pay/ready 응답으로
                내려 주므로 여기 비워 둬도 됩니다. 서버 없이 직접 시험할 때만 채웁니다.
   · returnUrl  나이스페이가 인증 결과를 POST 할 주소 = 승인 서버의 /pay/return.
                (정적 GitHub Pages 는 POST 를 받지 못하므로 반드시 서버 주소)
   · jsSdk      나이스페이 결제창 JS — https://pay.nicepay.co.kr/v1/js/
                샌드박스도 같은 주소를 씁니다(클라이언트 키 앞자리 S1_/S2_ 가 샌드박스,
                R1_/R2_ 가 운영). 키에 따라 결제창이 알아서 갈립니다.

   ⚠ 비밀키(SecretKey)는 절대 이 파일에 넣지 않습니다. 서버 환경변수로만 넣습니다.
     · wrangler secret put NICEPAY_CLIENT_ID
     · wrangler secret put NICEPAY_MERCHANT_SECRET
     · wrangler secret put DOWNLOAD_TOKEN_SECRET
   ──────────────────────────────────────────────────────────────── */
window.MJ_PG = window.MJ_PG || {
  provider: 'nicepay',
  mode: 'off',
  apiBase: '',
  clientId: '',
  returnUrl: '',
  jsSdk: 'https://pay.nicepay.co.kr/v1/js/',
  /* 결제창에 넘길 상품명 접두어 (나이스페이 goodsName 40바이트 제한 대비 짧게) */
  goodsPrefix: '목회 스토어 '
};

/* ── 포트원 V2 — 테스트 모드 (2026-12-26) ─────────────────────────────
   포트원 콘솔 > 결제 연동 > 연동 정보 > 채널 관리에 등록한 테스트 채널입니다.
     · 환경: 테스트 · 결제대행사: KG이니시스 · 결제모듈: V2 결제창 일반결제
     · 공용 MID INIpayTest(웹결제 signkey·INIAPI Key 는 포트원 공용 테스트 값)
     · 채널 이름: KG이니시스 테스트 일반결제
   storeId · channelKey 는 결제창을 부르는 공개 값입니다.
   V2 API Secret(비밀 값)은 절대 이 파일·저장소에 넣지 않습니다.
   · mode 'test'  테스트 채널 결제창 (PG 입점 심사용 — 실제 금액 청구 없음, 테스트 결제는 자동 취소)
   · 가맹 승인 뒤 실연동 채널이 생기면 storeId · channelKey · mode 만 바꿉니다. */
window.MJ_PG.portone = {
  mode: 'test',
  storeId: 'store-379d58e2-0b36-429e-9978-5a15b87d3117',
  channelKey: 'channel-key-6461b50d-6462-4eb2-8d25-f6f71eaf7542',
  channelName: 'KG이니시스 테스트 일반결제',
  sdk: 'https://cdn.portone.io/v2/browser-sdk.js'
};
