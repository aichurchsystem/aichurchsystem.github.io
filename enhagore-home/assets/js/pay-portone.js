/* 목회 스토어 — 포트원 V2 결제창 (테스트 모드) · 2026-12-26
   ────────────────────────────────────────────────────────────────
   · 설정은 store/pg-config.js 의 window.MJ_PG.portone 한 곳에서만 읽습니다.
   · 포트원 관리자콘솔 > 결제 연동 > 연동 정보 > 채널 관리에 등록한 테스트 채널
     (KG이니시스 · 공용 MID INIpayTest · V2 결제창 일반결제)로 결제창을 엽니다.
   · 지금은 PG(KG이니시스) 입점 심사용 테스트모드입니다 —
     실제 금액은 청구되지 않고(테스트 결제는 자동 취소), 라이선스도 발급하지 않습니다.
   · V2 API Secret(비밀 값)은 이 파일·저장소 어디에도 넣지 않습니다.
     가맹 승인 뒤 실연동 채널이 생기면 pg-config.js 값만 바꾸면 그대로 붙습니다.
   · SDK: https://cdn.portone.io/v2/browser-sdk.js → 전역 window.PortOne
     PortOne.requestPayment({ storeId, channelKey, paymentId, orderName,
       totalAmount, currency:'CURRENCY_KRW', payMethod:'CARD', customer?, redirectUrl? })
   ──────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var CFG = (window.MJ_PG && window.MJ_PG.portone) || {};
  var SDK = String(CFG.sdk || 'https://cdn.portone.io/v2/browser-sdk.js');
  var MODE = String(CFG.mode || 'off').toLowerCase();

  /** 결제창을 열 수 있는 값이 다 들어왔는가 (테스트·실연동 공통) */
  function isReady() {
    return (MODE === 'test' || MODE === 'live') && !!CFG.storeId && !!CFG.channelKey;
  }
  function isTest() { return MODE === 'test'; }

  var sdkLoading = null;
  function loadSdk() {
    if (window.PortOne && window.PortOne.requestPayment) return Promise.resolve();
    if (sdkLoading) return sdkLoading;
    sdkLoading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = SDK;
      s.async = true;
      s.onload = function () {
        if (window.PortOne && window.PortOne.requestPayment) resolve();
        else reject(new Error('결제창 스크립트가 준비되지 않았습니다.'));
      };
      s.onerror = function () { reject(new Error('결제창 스크립트를 불러오지 못했습니다.')); };
      document.head.appendChild(s);
    });
    return sdkLoading;
  }

  /* KG이니시스 paymentId — 40자 이하 ASCII */
  function makePaymentId(productKey) {
    var k = String(productKey || 'item').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'item';
    var t = Date.now().toString(36);
    var r = Math.random().toString(36).slice(2, 6);
    return ('mjstore-' + k + '-' + t + '-' + r).slice(0, 40);
  }

  /* KG이니시스 orderName — 40바이트 제한 (한글 3바이트) */
  function orderName(productName) {
    var s = '목회스토어 ' + String(productName || '');
    var out = '', bytes = 0;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      var b = ch.charCodeAt(0) < 128 ? 1 : 3;
      if (bytes + b > 40) break;
      out += ch; bytes += b;
    }
    return out || '목회스토어';
  }

  /* 결제창 열기
     → Promise<{ ok, paymentId, code?, message? }>
     모바일에서 리다이렉트로 넘어가면 페이지가 새로 열리면서 paymentId·code 가 주소에 붙습니다. */
  function request(opts) {
    opts = opts || {};
    if (!isReady()) {
      return Promise.resolve({ ok: false, code: 'not_ready', message: '결제 연동이 아직 준비되지 않았습니다.' });
    }
    return loadSdk().then(function () {
      var params = {
        storeId: CFG.storeId,
        channelKey: CFG.channelKey,
        paymentId: opts.paymentId || makePaymentId(opts.productKey),
        orderName: orderName(opts.orderName || opts.productName),
        totalAmount: Number(opts.totalAmount),
        currency: 'CURRENCY_KRW',
        payMethod: 'CARD'
      };
      if (opts.customer) {
        var c = {};
        if (opts.customer.fullName) c.fullName = String(opts.customer.fullName).slice(0, 30);
        if (opts.customer.phoneNumber) c.phoneNumber = String(opts.customer.phoneNumber).replace(/[^0-9]/g, '').slice(0, 11);
        if (opts.customer.email) c.email = String(opts.customer.email).slice(0, 60);
        if (c.fullName || c.phoneNumber || c.email) params.customer = c;
      }
      if (opts.redirectUrl) params.redirectUrl = opts.redirectUrl;

      return window.PortOne.requestPayment(params).then(function (res) {
        res = res || {};
        if (res.code !== undefined) {
          return {
            ok: false,
            paymentId: params.paymentId,
            code: res.code,
            message: res.message || res.pgMessage || '결제가 취소·실패했습니다.'
          };
        }
        return { ok: true, paymentId: res.paymentId || params.paymentId };
      });
    }).catch(function (err) {
      return { ok: false, code: 'sdk', message: (err && err.message) || '결제창을 열지 못했습니다.' };
    });
  }

  window.MJPortOne = {
    cfg: CFG,
    mode: MODE,
    isReady: isReady,
    isTest: isTest,
    loadSdk: loadSdk,
    makePaymentId: makePaymentId,
    orderName: orderName,
    request: request
  };
})();
