/* 목회 스토어 — 나이스페이(신용카드·QR) 결제 자리 (2026-12-21)
   ────────────────────────────────────────────────────────────────
   ⚠ 지금 상태 — 가맹 심사 중. MID·상점키가 아직 없다.
     · mode 'off' 이고 MID·clientId·apiBase·returnUrl 이 비어 있으면 isReady() 는 늘 false.
     · 그동안 결제 시트의 「신용카드 · QR 결제」는 「준비 중」으로 잠겨 있고,
       start() 는 결제창을 열지 않고 { ok:false, code:'not_ready' } 만 돌려준다.
     · 가짜 성공(모의 승인)은 절대 만들지 않는다 — 승인은 나이스페이 결제창 → 승인 서버가 한다.

   ■ 가맹 승인 뒤 채울 자리 (이 객체 값만 채우면 붙는다 — 비밀키는 여기 넣지 않는다)
     · MID        상점아이디 (예: 'nicompany00')
     · clientId   결제창 v1 가맹점 식별코드 (보통 S1_/S2_ = 샌드박스, R1_/R2_ = 운영)
     · apiBase    승인 서버 주소 — work/나이스페이-결제서버 (Cloudflare Worker)
     · returnUrl  나이스페이가 인증 결과를 form POST 하는 주소 = 승인 서버 /pay/return
                  (정적 GitHub Pages 는 POST 를 받지 못하므로 반드시 승인 서버 주소)
     · mode       'sandbox' | 'live' (둘 다 isReady 조건은 같다 — 결제창이 키 앞자리로 갈린다)

   ■ 승인이 난 뒤의 흐름 (결제 시트와 승인 서버를 잇는 순서)
     1) 구매 시트가 주문을 먼저 만든다 → 주문번호 no(GV-…), 서버 계산 금액 amount
     2) MJNice.start({ orderNo, amount, goodsName, buyerName, buyerTel, buyerEmail })
        → AUTHNICE.requestPay({ clientId, method:'card', orderId:no, amount, goodsName, returnUrl })
     3) 나이스페이가 returnUrl(승인 서버 /pay/return)로 인증 결과를 POST → 승인 서버가
        주문번호·금액을 대조하고 나이스페이 승인 API 호출
     4) 승인 결과를 승인 서버가 이 스토어 화면으로 되돌린다 → 주문 상태를 입금확인(paid)으로
        바꾸고 다운로드/라이선스 안내 (지금의 admin-orders 입금확인과 같은 자리)
     ※ 승인 서버는 work/나이스페이-결제서버/ 에 뼈대가 있다. 지금 주문 시트는 GAS 주문(GV-…)을
       쓰므로, 붙일 때 결제서버의 주문표를 GAS 주문번호·금액과 맞추는 작업(또는 GAS 쪽 승인 처리)이
       한 번 필요하다 — 승인 뒤 할 일의 첫 번째다.
   ──────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var CFG = window.MJ_NICE = window.MJ_NICE || {
    provider: 'nicepay',
    mode: 'off',            /* off → sandbox → live */
    MID: '',                /* 상점아이디 — 가맹 승인 뒤 */
    clientId: '',           /* 결제창 v1 가맹점 식별코드 — 가맹 승인 뒤 */
    merchantKey: '',        /* (구) MerchantKey — v1 키면 비워 둔다 */
    apiBase: '',            /* 승인 서버 주소 */
    returnUrl: '',          /* 승인 서버 /pay/return */
    jsSdk: 'https://pay.nicepay.co.kr/v1/js/',
    methods: ['card'],      /* 'card' 신용카드 먼저 · QR 결제는 나이스페이 QR 계약 확인 뒤 */
    goodsPrefix: '목회 스토어 ',
    goodsMaxBytes: 40
  };

  /** 결제창을 열 수 있는 값이 다 들어왔는가 */
  function isReady() {
    return CFG.mode !== 'off' && !!CFG.MID && !!CFG.clientId && !!CFG.apiBase && !!CFG.returnUrl;
  }

  /** 나이스페이 goodsName 은 40바이트 제한 — 한국어는 3바이트라 넉넉히 자른다 */
  function goodsName(product) {
    var s = String(CFG.goodsPrefix || '') + String(product || '');
    var out = '', bytes = 0;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      var b = ch.charCodeAt(0) < 128 ? 1 : 3;
      if (bytes + b > (CFG.goodsMaxBytes || 40)) break;
      out += ch; bytes += b;
    }
    return out || '목회 스토어';
  }

  var sdkLoading = null;
  function loadSdk() {
    if (window.AUTHNICE) return Promise.resolve();
    if (sdkLoading) return sdkLoading;
    sdkLoading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = CFG.jsSdk || 'https://pay.nicepay.co.kr/v1/js/';
      s.async = true;
      s.onload = function () {
        if (window.AUTHNICE) resolve();
        else reject(new Error('결제창 스크립트가 준비되지 않았습니다.'));
      };
      s.onerror = function () { reject(new Error('결제창 스크립트를 불러오지 못했습니다.')); };
      document.head.appendChild(s);
    });
    return sdkLoading;
  }

  /** 결제창 열기 — 준비 전에는 아무것도 하지 않고 not_ready 만 돌려준다 */
  function start(order) {
    if (!isReady()) {
      return Promise.resolve({
        ok: false, code: 'not_ready',
        message: '카드·카카오페이 결제는 아직 연동 준비 중입니다. 지금은 계좌이체(무통장)로 진행해 주세요.'
      });
    }
    order = order || {};
    if (!order.orderNo || !(Number(order.amount) > 0)) {
      return Promise.resolve({ ok: false, code: 'bad_order', message: '주문번호와 금액이 있어야 결제창을 열 수 있습니다.' });
    }
    return loadSdk().then(function () {
      var params = {
        clientId: CFG.clientId,
        method: (order.method === 'qr' && CFG.methods.indexOf && CFG.methods.indexOf('qr') > -1) ? 'qr' : 'card',
        orderId: order.orderNo,
        amount: Number(order.amount),
        goodsName: order.goodsName || goodsName(order.product),
        returnUrl: CFG.returnUrl
      };
      ['buyerName', 'buyerTel', 'buyerEmail'].forEach(function (k) {
        if (order[k]) params[k] = order[k];
      });
      params.fnError = function (res) {
        if (order.onError) order.onError(res);
      };
      window.AUTHNICE.requestPay(params);
      return { ok: true, code: 'opened', orderNo: order.orderNo, amount: Number(order.amount) };
    }).catch(function (err) {
      return { ok: false, code: 'sdk', message: (err && err.message) || '결제창을 열지 못했습니다.' };
    });
  }

  window.MJNice = {
    cfg: CFG,
    isReady: isReady,
    goodsName: goodsName,
    start: start
  };
})();
