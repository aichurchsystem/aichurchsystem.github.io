/* 목회 스토어 — 계좌이체 QR 부품 (2026-12-21)
   ────────────────────────────────────────────────────────────────
   지금 바로 쓸 수 있는 결제 안내는 무통장(계좌이체)이다. 그 계좌·금액·주문번호를
   휴대폰 카메라로 찍어 읽을 수 있게 QR 한 장에 담는 부품이다.

   · QR 글( buildText ) — 줄 단위의 사람이 읽는 글이다.
       목회스토어 입금 안내
       은행 카카오뱅크
       계좌 3333-39-2548341
       예금주 박재용(목회지원센터 엔학고레)
       금액 400000원
       주문번호 GV-20261221-001
       상품 교회 인명부
     ※ 국내 계좌이체 QR에는 은행 공통 규격이 없다(2026-12-21 확인). 그래서 링크나
       은행 딥링크가 아니라 글 자체를 담는다 — 어느 카메라로 찍어도 그대로 보이고,
       금액은 은행 앱에서 손님이 위 금액을 확인해 보낸다(금액 자동 입력은 안 된다).
   · verify( text, order ) — QR 글을 다시 읽어 주문(주문번호·금액·상품명, 계좌)과
     맞는지 대조한다. 화면이 받은 서버 금액이 아니거나 다른 상품이면 QR을 그리지 않는다.
   · svg( text ) — 화면에 넣는 QR 그림(SVG, 확대해도 깨지지 않음).
   · savePng( text, 파일이름 ) — 「QR 저장」 단추가 내려받는 PNG(흰 바탕, 여백 4칸).
   · QR 그림 라이브러리: assets/js/vendor/qrcode.js (Kazuhiko Arase, MIT).
     한글이 담기므로 stringToBytes 를 UTF-8 로 바꿔 쓴다.
   ──────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var QR = window.qrcode || null;
  if (QR && QR.stringToBytesFuncs && QR.stringToBytesFuncs['UTF-8']) {
    QR.stringToBytes = QR.stringToBytesFuncs['UTF-8'];
  }

  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }

  /** QR에 담을 글 — 줄마다 「이름 값」 */
  function buildText(o) {
    o = o || {};
    return [
      '목회스토어 입금 안내',
      '은행 ' + String(o.bank || ''),
      '계좌 ' + String(o.account || ''),
      '예금주 ' + String(o.holder || ''),
      '금액 ' + (Number(o.amount) || 0) + '원',
      '주문번호 ' + String(o.no || ''),
      '상품 ' + String(o.product || '')
    ].join('\n');
  }

  /** QR 글을 다시 읽는다 */
  function parseText(text) {
    var out = { bank: '', account: '', holder: '', amount: 0, no: '', product: '' };
    String(text == null ? '' : text).split(/\r?\n/).forEach(function (line) {
      var s = line.trim();
      if (s.indexOf('은행 ') === 0) out.bank = s.slice(3).trim();
      else if (s.indexOf('계좌 ') === 0) out.account = s.slice(3).trim();
      else if (s.indexOf('예금주 ') === 0) out.holder = s.slice(4).trim();
      else if (s.indexOf('금액 ') === 0) out.amount = Number(s.replace(/[^0-9]/g, '')) || 0;
      else if (s.indexOf('주문번호 ') === 0) out.no = s.slice(5).trim();
      else if (s.indexOf('상품 ') === 0) out.product = s.slice(3).trim();
    });
    return out;
  }

  /** QR 글 ↔ 주문 대조 — 주문번호·금액·상품명(·계좌)이 모두 같아야 ok */
  function verify(text, order) {
    order = order || {};
    var p = parseText(text);
    var reasons = [];
    if (!order.no || p.no !== String(order.no)) reasons.push('주문번호');
    if (!order.amount || Number(p.amount) !== Number(order.amount)) reasons.push('금액');
    if (!order.product || p.product !== String(order.product)) reasons.push('상품명');
    if (!p.account) reasons.push('계좌');
    if (order.account && p.account !== String(order.account)) reasons.push('계좌');
    return { ok: reasons.length === 0, reasons: reasons, parsed: p };
  }

  function makeQr(text) {
    if (!QR) return null;
    var q = QR(0, 'M');
    q.addData(String(text == null ? '' : text), 'Byte');
    q.make();
    return q;
  }

  /** 화면에 넣을 SVG — scalable 이라 CSS 로 크기를 정한다 */
  function svg(text, label) {
    var q = makeQr(text);
    if (!q) return '';
    return q.createSvgTag({ scalable: true, cellSize: 4, margin: 1, alt: { text: label || '입금 QR' } });
  }

  /** PNG 로 내려받기 — 흰 바탕 · 조용한 칸 4 · 칸 12px */
  function savePng(text, filename) {
    var q = makeQr(text);
    if (!q) return false;
    var n = q.getModuleCount();
    var pad = 4, cell = 12;
    var size = (n + pad * 2) * cell;
    var cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    var g = cv.getContext('2d');
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, size, size);
    g.fillStyle = '#000000';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (q.isDark(r, c)) g.fillRect((c + pad) * cell, (r + pad) * cell, cell, cell);
      }
    }
    var name = filename || '목회스토어-입금QR.png';
    function trigger(href, revoke) {
      var a = document.createElement('a');
      a.href = href; a.download = name; a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        if (a.parentNode) a.parentNode.removeChild(a);
        if (revoke) URL.revokeObjectURL(href);
      }, 10000);
    }
    if (cv.toBlob) {
      cv.toBlob(function (blob) {
        if (!blob) { trigger(cv.toDataURL('image/png'), false); return; }
        trigger(URL.createObjectURL(blob), true);
      }, 'image/png');
    } else {
      trigger(cv.toDataURL('image/png'), false);
    }
    return true;
  }

  window.MJPayQR = {
    buildText: buildText,
    parseText: parseText,
    verify: verify,
    makeQr: makeQr,
    svg: svg,
    savePng: savePng,
    won: won
  };
})();
