/* 목회도구 스토어 — 연결 설정 한 곳
   · verifyEndpoint: 구독자 확인 Apps Script 웹앱 주소(/exec). 비워 두면 시안 모드로,
     '확인 중(접수)'까지만 남고 할인은 잡히지 않습니다.
   · 주소가 정해지면 이 한 줄만 바꾸면 verify.html과 주문서가 함께 따라옵니다.
   · account: 무통장 입금 계좌. 주문서의 입금 안내와 접수 확인이 이 값 하나만 봅니다.
     계좌를 바꾸실 때는 아래 account 세 값만 고치면 됩니다(다른 파일은 손대지 않습니다).
   · 앱스크립트 주소·시트 ID는 공개 저장소에 올리지 않습니다. (배포 뒤 주석으로만 관리) */
window.MJ_STORE = window.MJ_STORE || { verifyEndpoint: 'https://script.google.com/macros/s/AKfycbwwDuv6FR03aUWF9qBEfRSUnidnydrZHoNF0lobUxXw4JIfObZLTBjwfjWq08um0nApBQ/exec' };

/* 입금 계좌 — 2026-12-15 사업자통장으로 교체(목사님 화면 확인값) */
window.MJ_STORE.account = {
  bank: '카카오뱅크',
  no: '3333-39-2548341',
  holder: '박재용(목회지원센터 엔학고레)'
};
