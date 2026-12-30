/* 목회 스토어 — 구매 창 (2026-12-22 간편 구매 개편)
   ────────────────────────────────────────────────────────────────
   목사님 지시(2026-12-22 통화)로 구매 동선을 이렇게 바꿨습니다.

     ① 상품 화면 — 가격과 「바로 구매」 버튼만. 계좌·주문번호·단계 표시 없음.
     ② 「바로 구매」 → 이 창이 열린다. 처음 보이는 것:
          결제 금액 · 결제 방법(무통장 입금 / QR 결제 / 카드 결제) · [구매하기]
        · 이름·교회·교단·연락처·주소·계정 칸은 없다. (경로 전체에서 받지 않는다)
        · 카드 결제는 포트원 V2 테스트 채널(KG이니시스)로 연다 — 고르면 결제 페이지(download/pay.html)로 넘어가
          포트원 테스트 결제창을 띄운다. 지금은 테스트 모드라 실제 금액은 청구되지 않는다(자동 취소).
     ③ 구매하기 → 고른 결제 방법의 안내만 보인다.
          무통장 입금 — 계좌번호·금액·주문번호 → 입금 뒤 [입금 확인]
          QR 결제       — 카카오뱅크 계좌이체 QR·금액 → 입금 뒤 [입금 확인]
     ④ 입금이 확인되면(또는 무료 코드가 확인되면) 완료 화면 — 3초 뒤 앱이 자동으로 열린다.
          주소 끝에 ?install=1 이 붙어, 앱이 열리자마자 설치 창을 띄운다.
        · zip 파일은 이 완료 화면 아래 「파일로 받기(오프라인·PC 설치용)」 링크로만 남는다.
     ⑤ 맨 아래(마지막 단계)
          「할인 받기」 — 눌렀을 때만 ①구독자 유튜브 아이디 확인 ②미자립·개척 교회
                        할인 코드 확인 칸이 열린다. 확인 없이 그냥 구매하면 정가.
          「무료 나눔 코드」 — 코드 한 칸. 코드가 맞으면 위 완료 화면으로 간다.

   · 상품 키 → 앱 주소(APP_URL)는 이 파일에만 있다. 상품 페이지·카드에는 적지 않는다.
   · 이용 방식(서버형/파일형)과 호스팅 기간은 호스팅이 붙는 상품에만 그대로 고른다.
   · 결제 금액 계산은 화면의 금액표로 하고, 실제 접수·금액은 서버가 다시 정한다.
   ──────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var PUB = window.MJ_STORE || {};
  var ENDPOINT = PUB.verifyEndpoint || '';
  var ACCT = PUB.account || null;

  /* 상품 키 → 앱 주소. 결제·무료 코드가 끝난 뒤에만 이 주소로 간다. */
  var APP_URL = {
    directory:  'https://aichurchsystem.github.io/Church/church-dir/',
    bible2027:  'https://aichurchsystem.github.io/bible2027/',
    goldenbell: 'https://aichurchsystem.github.io/goldenbell/',
    mosaic:     'https://aichurchsystem.github.io/mosaic-player/',
    roulette:   'https://aichurchsystem.github.io/Church/roulette/',
    snote:      'https://aichurchsystem.github.io/Church/snote/'
  };
  var REDIRECT_SEC = 3;                      /* 완료 화면에서 앱으로 넘어가기까지 */

  function readAttrs(el) {
    return {
      name: el.getAttribute('data-name') || '',
      key: el.getAttribute('data-key') || '',
      zip: el.getAttribute('data-zip') || '',
      icon: el.getAttribute('data-icon') || '',
      subtitle: el.getAttribute('data-subtitle') || '',
      base: Number(el.getAttribute('data-base')) || 0,
      ai: Number(el.getAttribute('data-ai')) || 0,
      self: Number(el.getAttribute('data-self')) || 0,
      both: Number(el.getAttribute('data-both')) || 0,
      hosting: el.getAttribute('data-hosting') === '1' || el.getAttribute('data-hosting') === 'true',
      deliveryDefault: el.getAttribute('data-delivery-default') || '',
      /* 2026-12-24 — 실물 상품(책·배너): 배송지 주문서를 받고 [실물주문] 시트로 보냅니다 */
      physical: el.getAttribute('data-physical') === '1',
      eyelet: Number(el.getAttribute('data-opt-eyelet')) || 0,
      stand: Number(el.getAttribute('data-opt-stand')) || 0
    };
  }

  function buildSheet(attrs) {
  attrs = attrs || {};
  var NAME = attrs.name || '';
  var KEY = attrs.key || '';
  var ZIP = attrs.zip || '';
  var ICON = attrs.icon || '';
  var SUBTITLE = attrs.subtitle || '';
  var PRICE = { base: attrs.base || 0, ai: attrs.ai || 0, self: attrs.self || 0, both: attrs.both || 0 };
  var HOSTING = !!attrs.hosting;
  var PHYSICAL = !!attrs.physical;
  var EYELET_PRICE = Number(attrs.eyelet) || 0;   /* 4면 타공(아일렛) 추가금 — 2026-12-24 무료(0) */
  var STAND_PRICE = Number(attrs.stand) || 0;     /* 실내용 X배너 거치대 추가금 — 15,000원 */
  var PRESBY = /노회\s*인명부/.test(NAME);
  var DELIVERY_DEFAULT = (attrs.deliveryDefault || (PRESBY ? 'file' : 'server')) === 'file' ? 'file' : 'server';
  var FILE_NOTE_PRESBY = '파일형은 홈 화면 앱 설치까지는 안 되고 브라우저로 열어 씁니다.';
  var PRESBY_LEAD = '노회 인명부는 파일형이 기본이고, 서버형도 고를 수 있습니다.';

  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }
  function man(n) {
    var v = Number(n || 0);
    if (v >= 10000 && v % 10000 === 0) return (v / 10000).toLocaleString('ko-KR') + '만 원';
    return won(v);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ── 실물 상품 주문서 (2026-12-24) — 디지털 상품에는 나오지 않습니다 ── */
  var SHIP_HTML = PHYSICAL ? (
    '<div class="pl-ship" id="shipBox">' +
      '<p class="pl-sec-k">① 주문서 — 받으실 곳</p>' +
      '<p class="pl-deliv-lead">실물 상품입니다. 입금이 확인되면 아래 주소로 보내 드립니다. <b>배송비 포함(무료배송)</b>.</p>' +
      '<div class="pl-ship-grid">' +
        '<label class="pl-fld"><span>수령인 이름 <b class="req">*</b></span><input type="text" id="shName" maxlength="40" autocomplete="name" placeholder="홍길동"></label>' +
        '<label class="pl-fld"><span>연락처(휴대폰) <b class="req">*</b></span><input type="tel" inputmode="tel" id="shPhone" maxlength="20" autocomplete="tel" placeholder="010-0000-0000"></label>' +
        '<label class="pl-fld pl-fld--zip"><span>우편번호 <b class="req">*</b></span><input type="text" inputmode="numeric" id="shZip" maxlength="10" autocomplete="postal-code" placeholder="00000"></label>' +
        '<label class="pl-fld pl-fld--wide"><span>기본주소 <b class="req">*</b></span><input type="text" id="shAddr1" maxlength="200" autocomplete="address-line1" placeholder="○○시 ○○구 ○○로 12"></label>' +
        '<label class="pl-fld pl-fld--wide"><span>상세주소 <b class="req">*</b></span><input type="text" id="shAddr2" maxlength="100" autocomplete="address-line2" placeholder="○○빌딩 2층"></label>' +
      '</div>' +
      '<div class="pl-ship-grid">' +
        '<label class="pl-fld pl-fld--qty"><span>수량</span>' +
          '<span class="pl-qty"><button type="button" id="shMinus" aria-label="수량 줄이기">−</button><input type="number" inputmode="numeric" id="shQty" min="1" max="20" step="1" value="1" aria-label="수량"><button type="button" id="shPlus" aria-label="수량 늘리기">+</button></span>' +
        '</label>' +
        '<label class="pl-fld pl-fld--wide"><span>요청 메모 <small>(선택)</small></span><input type="text" id="shMemo" maxlength="500" placeholder="예: 공동구매, 배송 요청"></label>' +
      '</div>' +
      '<div class="pl-ship-opts">' +
        '<p class="pl-sec-k">옵션 — 마감</p>' +
        '<div class="pl-opts" role="radiogroup" aria-label="마감 옵션">' +
          '<label class="pl-deliv-card"><input type="radio" name="shFinish" value="none" checked><span class="tx"><b>무타공 <em>기본 · 출력물 단품</em></b><span>타공 없이 출력 — 추가금 없음</span></span></label>' +
          '<label class="pl-deliv-card"><input type="radio" name="shFinish" value="eyelet"><span class="tx"><b>4면 타공(아일렛) <em>무료</em></b><span>네 귀퉁이 타공 — 끈이나 거치대에 걸 수 있습니다</span></span></label>' +
        '</div>' +
        '<p class="pl-sec-k">옵션 — 거치대</p>' +
        '<div class="pl-opts" role="radiogroup" aria-label="거치대 옵션">' +
          '<label class="pl-deliv-card"><input type="radio" name="shStand" value="none" checked><span class="tx"><b>선택 안 함</b><span>벽에 붙여 쓰실 때</span></span></label>' +
          '<label class="pl-deliv-card"><input type="radio" name="shStand" value="ask"><span class="tx"><b>실내용 X배너 거치대 추가 <em>+' + won(STAND_PRICE) + '</em></b><span>4면 타공(무료) 자동 적용 — 배너와 거치대는 업체 직배송으로 각각 도착할 수 있습니다</span></span></label>' +
        '</div>' +
        '<p class="pl-deliv-note" id="shOptNote" hidden></p>' +
      '</div>' +
      '<label class="pl-agree" id="shAgreeWrap"><input type="checkbox" id="shAgree"><span>주문·배송을 위해 <b>이름 · 연락처 · 주소</b>를 수집·이용하는 데 동의합니다. (배송 외에는 쓰지 않습니다.)</span></label>' +
    '</div>'
  ) : '';

  /* ── 구매 창 마크업 (한 곳) ──
     처음 보이는 것: 결제 금액 · 결제 방법 · [구매하기]. 이름·연락처 칸 없음. */
  var HTML =
    '<div class="pl-sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">' +
      '<div class="pl-veil" data-close></div>' +
      '<div class="pl-panel" id="sheetPanel">' +
        '<div class="pl-grab" aria-hidden="true"></div>' +
        '<div class="pl-panel-head">' +
          '<img src="' + esc(ICON) + '" alt="" width="42" height="42">' +
          '<div>' +
            '<p class="t" id="sheetTitle">' + esc(NAME) + ' 구매</p>' +
            '<p class="s" id="sheetSub">' + esc(SUBTITLE) + '</p>' +
          '</div>' +
          '<button class="pl-close" type="button" data-close aria-label="닫기">' +
            '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
          '</button>' +
        '</div>' +

        '<div class="pl-preview-note"><b>안내</b><span>' + (PHYSICAL ? '실물 상품 주문서입니다. 입금이 확인되면 적어 주신 주소로 보내 드립니다. (배송비 포함 · 무료배송)' : '결제가 끝나면 앱이 열리고 설치 창이 뜹니다.') + '</span></div>' +

        '<form class="pl-buy" id="buyForm" novalidate autocomplete="off">' +
          /* 지난번에 접수해 둔 주문 — 화면은 늘 처음 상태로 열고, 지난 주문은 여기서 이어 간다 */
          '<div class="pl-pending-bar" id="bsPending" hidden style="margin:0 0 12px;padding:11px 13px;border:1px solid #E3D9C6;border-radius:12px;background:#FFFCF6;display:none;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap">' +
            '<span id="bsPendingTxt" style="font-size:13px;line-height:1.5;color:#5b5346"></span>' +
            '<button class="btn btn-line btn-sm" type="button" id="bsPendingBtn">결제 안내 보기</button>' +
          '</div>' +

          /* ① 첫 화면 — 정가 / AI 구독자 할인 / 미자립·개척 교회 할인 셋 중 하나를 고른다 */
          '<div class="pl-choice" id="choiceStep">' +
            '<p class="pl-sec-k">① 구매 유형 — 어떻게 구매하시겠어요?</p>' +
            '<div class="pl-deliv-grid pl-choice-grid" role="radiogroup" aria-label="구매 유형">' +
              '<label class="pl-deliv-card pl-choice-card">' +
                '<input type="radio" name="buyType" value="base">' +
                '<span class="tx"><b>정가 구매</b><span>' + won(PRICE.base) + ' · 할인 없이 바로</span></span>' +
              '</label>' +
              '<label class="pl-deliv-card pl-choice-card">' +
                '<input type="radio" name="buyType" value="ai">' +
                '<span class="tx"><b>AI 구독자 할인</b><span>' + won(PRICE.ai) + ' · 유튜브 아이디 확인</span></span>' +
              '</label>' +
              '<label class="pl-deliv-card pl-choice-card">' +
                '<input type="radio" name="buyType" value="self">' +
                '<span class="tx"><b>미자립·개척 교회 할인</b><span>' + won(PRICE.self) + ' · 할인 코드 확인</span></span>' +
              '</label>' +
            '</div>' +
          '</div>' +

          /* ② 고른 뒤 — 할인 확인(해당되면) · 이용 방식 · 결제 금액 · 결제 방법(무통장 / QR) */
          '<div id="payStep" hidden>' +
          /* 고른 구매 유형 요약 — ② 결제 방법 위에 ① 을 한 줄로 보여 준다 (2026-12-23) */
          '<div class="pl-type-chip" id="typeChip">' +
            '<span class="k">① 구매 유형</span><b id="typeChipTxt"></b>' +
            '<button type="button" class="cp" id="typeChipChange">변경</button>' +
          '</div>' +
          /* 호스팅이 붙는 상품만 — 이용 방식(서버형/파일형)은 작은 칸 두 개, 호스팅 기간은 접어 둔다 */
          '<div class="pl-delivery" id="deliveryBox" hidden>' +
            '<p class="pl-sec-k">이용 방식</p>' +
            '<p class="pl-deliv-lead" id="delivLead" hidden>' + esc(PRESBY_LEAD) + '</p>' +
            '<div class="pl-deliv-grid" role="radiogroup" aria-label="이용 방식">' +
              '<label class="pl-deliv-card">' +
                '<input type="radio" name="delivery" value="server">' +
                '<span class="tx"><b>서버형</b><span>전용 주소 · 1년 호스팅 포함</span></span>' +
              '</label>' +
              '<label class="pl-deliv-card">' +
                '<input type="radio" name="delivery" value="file">' +
                '<span class="tx"><b>파일형</b><span>파일로 받아 두고 씀</span></span>' +
              '</label>' +
            '</div>' +
            '<p class="pl-deliv-note" id="delivNote" hidden></p>' +
            '<details class="pl-hosting" id="hostingBox">' +
              '<summary>호스팅 기간 · <b>1년</b> <span>(첫해 값에 포함)</span></summary>' +
              '<div class="pl-term-grid" role="radiogroup" aria-label="호스팅 기간">' +
                '<label class="pl-term">' +
                  '<input type="radio" name="hostingTerm" value="1y" checked>' +
                  '<span class="tx"><b>1년</b><span>30,000원 · 첫해 값에 포함</span></span>' +
                '</label>' +
                '<label class="pl-term">' +
                  '<input type="radio" name="hostingTerm" value="3y">' +
                  '<span class="tx"><b>3년 선납</b><span>60,000원 · 첫해 값에 포함, 2년분 추가</span></span>' +
                '</label>' +
              '</div>' +
              '<p class="pl-hosting-note">첫해 호스팅은 앱 값에 이미 들어 있어 <b>지금 결제 금액은 그대로</b>입니다. 이 선택은 갱신 시점과 기간을 정하는 값입니다 — 갱신: 1년 뒤 3만 원 / 3년 선납 6만 원.</p>' +
            '</details>' +
          '</div>' +

          /* ① 할인 적용 — 결제 금액·결제 방법보다 위, 늘 펼쳐 둔다(2026-12-22 목사님 지시) */
          '<div class="pl-more" id="discBox">' +
            '<p class="pl-sec-k" id="discTitle" style="margin:0 0 6px">할인 확인</p>' +
            '<p class="pl-deliv-lead" id="discLead" style="margin:0 0 10px"></p>' +
            '<div class="pl-more-body" id="discBody" style="display:block">' +
              '<div class="pl-fld" id="discYtFld">' +
                '<span>AI 목회 도구 구독자 — 유튜브 아이디</span>' +
                '<div class="pl-inline">' +
                  '<input type="text" id="discYt" placeholder="@아이디" maxlength="60" autocapitalize="off" spellcheck="false">' +
                  '<button class="btn btn-line btn-sm" type="button" id="discYtBtn">아이디 확인</button>' +
                '</div>' +
                '<p class="pl-check-msg" id="discYtMsg" role="status" aria-live="polite"></p>' +
              '</div>' +
              '<div class="pl-fld" id="discCodeFld">' +
                '<span>미자립·개척 교회 — 할인 코드</span>' +
                '<div class="pl-inline">' +
                  '<input type="text" id="discCode" placeholder="MJ-XXXX-XXXX" maxlength="16" autocapitalize="characters" spellcheck="false">' +
                  '<button class="btn btn-line btn-sm" type="button" id="discCodeBtn">코드 확인</button>' +
                '</div>' +
                '<p class="pl-check-msg" id="discCodeMsg" role="status" aria-live="polite"></p>' +
              '</div>' +
              '<p class="pl-more-note">확인되면 위 결제 금액에 바로 할인이 잡힙니다. 확인하지 않고 그냥 구매하시면 정가로 결제됩니다.</p>' +
            '</div>' +
          '</div>' +

          SHIP_HTML +
          '<div class="pl-total"><span>결제 금액</span><b id="total1"></b></div>' +
          '<p class="pl-total-note" id="totalNote"></p>' +

          '<p class="pl-sec-k pl-pay-k" id="payLabel">② 결제 방법</p>' +
          '<div class="pl-pays" role="radiogroup" aria-labelledby="payLabel">' +
            '<label class="pl-pay-item is-on">' +
              '<input type="radio" name="pay" value="bank" checked>' +
              '<span class="ico"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3.5 9.5 12 4l8.5 5.5M5.5 10v8M10 10v8M14 10v8M18.5 10v8M3.5 19.5h17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></span>' +
              '<span class="tx"><b>무통장 입금</b><span>카카오뱅크 계좌로 입금합니다</span></span>' +
              '<span class="st st--ok">지금 가능</span>' +
            '</label>' +
            '<label class="pl-pay-item">' +
              '<input type="radio" name="pay" value="qr">' +
              '<span class="ico"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2" stroke="currentColor" stroke-width="1.7"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2" stroke="currentColor" stroke-width="1.7"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2" stroke="currentColor" stroke-width="1.7"/><path d="M14 14h3v3h-3zM20.5 14v3M17 20.5h3.5M14 20.5h.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></span>' +
              '<span class="tx"><b>QR 결제</b><span>카카오뱅크 계좌이체 QR을 찍어 입금합니다</span></span>' +
              '<span class="st st--ok">지금 가능</span>' +
            '</label>' +
            '<label class="pl-pay-item is-dim is-off" aria-disabled="true" id="cardPayItem">' +
              '<input type="radio" name="pay" value="card" disabled>' +
              '<span class="ico"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.8" y="5.5" width="18.4" height="13" rx="2.6" stroke="currentColor" stroke-width="1.7"/><path d="M2.8 10h18.4M6.5 14.6h3.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></span>' +
              '<span class="tx"><b>카드 결제</b><span id="cardPayNote">카드·카카오페이 결제는 연동 준비 중입니다</span></span>' +
              '<span class="st st--soon" id="cardPaySt">준비 중</span>' +
            '</label>' +
          '</div>' +

          '<div class="pl-sheet-actions">' +
            '<button class="btn btn-gold" type="submit" id="buySubmit">구매하기</button>' +
            '<button class="btn btn-line" type="button" id="rechooseBtn">구매 유형 다시 고르기</button>' +
          '</div>' +
          '<p class="pl-buy-msg" id="buyMsg" role="alert" hidden></p>' +
          '<p class="pl-sheet-foot">' + (PHYSICAL ? '이름·연락처·주소는 배송에만 씁니다. 입금 확인 후 순서대로 발송합니다. 발급 전 취소 시 전액 환불(약관 제9조) · 문의 <a href="mailto:pjy53283683@gmail.com">pjy53283683@gmail.com</a>' : '이름·연락처·교회명은 받지 않습니다. 결제가 끝나면 앱이 바로 열립니다. 발급 전 취소 시 전액 환불 · 발급 후 7일 미사용 시 환불(약관 제9조) · 문의 <a href="mailto:pjy53283683@gmail.com">pjy53283683@gmail.com</a>') + '</p>' +

          /* 맨 아래 — 무료 자료는 무료 나눔 한 곳에서만 받습니다 (2026-12-23 유료방·무료 나눔 분리) */
          '<div class="pl-free" id="freeBox">' +
            '<p class="pl-sec-k">무료 자료를 받으시나요?</p>' +
            '<p class="pl-more-note">무료로 나눠 드리는 자료와 무료 나눔 코드는 홈페이지의 「무료 지원」에서 받으실 수 있습니다.</p>' +
            '<a class="btn btn-line btn-sm" href="share.html" style="justify-self:start">무료 나눔으로 가기 →</a>' +
          '</div>' +
          '</div>' +
        '</form>' +

        /* 2단계 — 고른 결제 방법의 안내만 보인다 */
        '<div class="pl-result" id="payStage" hidden>' +
          '<div class="pl-receipt">' +
            '<div class="r"><span>주문번호</span><span class="pl-rc-no"><b id="rcNo"></b><button class="cp" type="button" id="copyNo" aria-label="주문번호 복사">복사</button></span></div>' +
            '<div class="r"><span>상품</span><b id="rcProduct"></b></div>' +
            '<div class="r"><span>결제 금액</span><b id="rcAmount"></b></div>' +
            '<div class="r"><span>결제 방법</span><b id="rcPay"></b></div>' +
          '</div>' +
          '<div id="bankBlock" hidden>' +
            '<div class="pl-acct">' +
              '<span><b data-acct="bank"></b> <b data-acct="no"></b><br><small>예금주 <span data-acct="holder"></span></small></span>' +
              '<button class="cp" type="button" data-copy-acct>복사</button>' +
            '</div>' +
            '<p class="pl-get-msg" id="bankNote"></p>' +
          '</div>' +
          '<div class="pl-qr" id="qrBlock" hidden>' +
            '<div class="pl-qr-hd"><b>카카오뱅크 계좌이체 QR</b><span class="chk" id="qrChk">주문번호·금액·상품명 일치</span></div>' +
            '<div class="pl-qr-body">' +
              '<div class="pl-qr-code" id="qrCode" role="img" aria-label="계좌이체 입금 QR"></div>' +
              '<div class="pl-qr-info">' +
                '<p class="amt" id="qrAmt"></p>' +
                '<p class="acct"><b data-acct="bank"></b> <b data-acct="no"></b></p>' +
                '<p class="holder">예금주 <span data-acct="holder"></span></p>' +
                '<div class="pl-qr-btns">' +
                  '<button class="btn btn-gold btn-sm" type="button" id="qrSave">QR 저장</button>' +
                  '<button class="btn btn-line btn-sm" type="button" data-copy-acct>계좌 복사</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<p class="pl-qr-guide">휴대폰 <b>카메라</b>로 QR을 찍으면 계좌·금액·주문번호가 보입니다. 은행 앱에서 <b id="qrAmt2"></b>을 보내 주시고, 입금자명에 주문번호(<b id="qrNo"></b>)를 적어 주시면 확인이 빨라요.</p>' +
            '<p class="pl-qr-bad" id="qrBad" hidden>QR 내용이 주문과 맞지 않습니다. 창을 닫았다 다시 열어 주세요.</p>' +
          '</div>' +
          '<p class="pl-total-note" id="rcNote"></p>' +
          '<div class="pl-sheet-actions">' +
            '<button class="btn btn-gold" type="button" id="getBtn">입금 확인</button>' +
            '<button class="btn btn-line" type="button" data-close>닫기</button>' +
          '</div>' +
          '<p class="pl-get-msg" id="getMsg" role="status" aria-live="polite"></p>' +
          '<p class="pl-sheet-foot">입금 확인이 늦거나 문의가 있으면 <a href="mailto:pjy53283683@gmail.com">pjy53283683@gmail.com</a> · 02-429-1318 로 연락 주세요. 주문번호를 알려 주시면 빨리 찾을 수 있습니다.</p>' +
          '<button class="pl-neworder" type="button" id="newOrderBtn">다른 결제 방법으로</button>' +
        '</div>' +

        /* 3단계 — 완료: 잠시 뒤 앱이 저절로 열린다 */
        '<div class="pl-result" id="doneStage" hidden>' +
          '<div class="pl-done">' +
            '<div class="ck"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.5 12.5 9.5 17.5 19.5 6.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
            '<h3 id="doneTitle">결제가 끝났습니다</h3>' +
            '<p id="bsDoneLead"></p>' +
          '</div>' +
          '<div class="pl-sheet-actions">' +
            '<a class="btn btn-gold" id="goNow" href="#">지금 열기</a>' +
          '</div>' +
          '<p class="pl-done-foot"><a id="goZip" href="#" hidden>파일로 받기(오프라인·PC 설치용)</a></p>' +
          '<p class="pl-get-msg" id="zipMsg" role="status" aria-live="polite"></p>' +
        '</div>' +
      '</div>' +
    '</div>';

  document.body.insertAdjacentHTML('beforeend', HTML);
  var sheet = document.getElementById('sheet');
  var panel = document.getElementById('sheetPanel');
  var form = document.getElementById('buyForm');
  var payStage = document.getElementById('payStage');
  var doneStage = document.getElementById('doneStage');

  var totalEl = document.getElementById('total1');
  var totalNote = document.getElementById('totalNote');
  var buyMsg = document.getElementById('buyMsg');
  var buySubmit = document.getElementById('buySubmit');
  var getBtn = document.getElementById('getBtn');
  var getMsg = document.getElementById('getMsg');
  var payRadios = [].slice.call(sheet.querySelectorAll('input[name="pay"]'));
  var deliveryBox = document.getElementById('deliveryBox');
  var delivLead = document.getElementById('delivLead');
  var delivNote = document.getElementById('delivNote');
  var hostingBox = document.getElementById('hostingBox');
  var deliveryRadios = [].slice.call(sheet.querySelectorAll('input[name="delivery"]'));
  var termRadios = [].slice.call(sheet.querySelectorAll('input[name="hostingTerm"]'));
  /* 실물 주문서 입력칸 */
  var shQty = document.getElementById('shQty');
  var shFinishRadios = [].slice.call(sheet.querySelectorAll('input[name="shFinish"]'));
  var shStandRadios = [].slice.call(sheet.querySelectorAll('input[name="shStand"]'));

  /* 할인 확인 칸 */
  var discToggle = document.getElementById('discToggle');
  var discBody = document.getElementById('discBody');
  var discYt = document.getElementById('discYt');
  var discYtBtn = document.getElementById('discYtBtn');
  var discYtMsg = document.getElementById('discYtMsg');
  var discCode = document.getElementById('discCode');
  var discCodeBtn = document.getElementById('discCodeBtn');
  var discCodeMsg = document.getElementById('discCodeMsg');

  var lastFocus = null;
  var closeTimer = null;
  var busy = false;
  var goTimer = null;

  /* 할인 상태 — 확인된 것만 할인을 뺀다. 확인하지 않으면 정가. */
  var disc = { ai: false, yt: '', self: false, code: '', church: '' };
  /* 지금 보여 주는 주문 */
  var CURRENT = { no: '', amount: 0, pay: 'bank', opened: false, qrText: '', token: '', fileName: '' };

  /* ── 카드 결제 자리 — assets/js/pay-nicepay.js · assets/js/pay-portone.js.
        포트원 V2 테스트 채널(pg-config.js)이 설정돼 있으면 카드를 고를 수 있고,
        고르면 결제 페이지(download/pay.html)에서 포트원 테스트 결제창을 연다. ── */
  var cardPayItem = document.getElementById('cardPayItem');
  var cardPayRadio = sheet.querySelector('input[name="pay"][value="card"]');
  var cardPayNote = document.getElementById('cardPayNote');
  var cardPaySt = document.getElementById('cardPaySt');
  function niceReady() { return !!(window.MJNice && window.MJNice.isReady && window.MJNice.isReady()); }
  function portoneReady() { return !!(window.MJPortOne && window.MJPortOne.isReady && window.MJPortOne.isReady()); }
  function portoneTest() { return !!(window.MJPortOne && window.MJPortOne.isTest && window.MJPortOne.isTest()); }
  function cardReady() { return niceReady() || portoneReady(); }
  function goCardPay() {
    var url = 'download/pay.html';
    if (KEY) url += '?product=' + encodeURIComponent(KEY);
    location.href = url;
  }
  function paintNicepay() {
    if (!cardPayItem || !cardPayRadio) return;
    var ready = cardReady();
    cardPayRadio.disabled = !ready;
    cardPayItem.classList.toggle('is-off', !ready);
    cardPayItem.classList.toggle('is-dim', !ready);
    cardPayItem.setAttribute('aria-disabled', ready ? 'false' : 'true');
    if (cardPayNote) cardPayNote.textContent = ready
      ? (portoneTest() ? '카드 결제창으로 결제 (지금은 테스트 모드 — 실제 청구 없음)' : '카드·카카오페이 결제창으로 결제')
      : '카드·카카오페이 결제는 연동 준비 중입니다';
    if (cardPaySt) {
      cardPaySt.textContent = ready ? (portoneTest() ? '테스트' : '열림') : '준비 중';
      cardPaySt.className = 'st ' + (ready ? 'st--ok' : 'st--soon');
    }
    if (!ready) cardPayRadio.checked = false;
  }
  paintNicepay();

  /* ── 입금 계좌 (assets/js/config.js 한 곳) ── */
  function paintAccount() {
    if (!ACCT) return;
    [].slice.call(sheet.querySelectorAll('[data-acct]')).forEach(function (el) {
      var k = el.getAttribute('data-acct');
      el.textContent = ACCT[k] || '';
    });
  }
  paintAccount();

  function copyText(text, btn) {
    function done() {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = '복사됨';
      setTimeout(function () { btn.textContent = old; }, 1500);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, done);
    } else {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      done();
    }
  }

  /* ── 계좌이체 QR (assets/js/pay-qr.js) — 그리기 전에 주문과 대조한다 ── */
  var qrBlock = document.getElementById('qrBlock');
  var qrCode = document.getElementById('qrCode');
  var qrChk = document.getElementById('qrChk');
  var qrBad = document.getElementById('qrBad');
  var qrAmt = document.getElementById('qrAmt');
  var qrAmt2 = document.getElementById('qrAmt2');
  var qrNo = document.getElementById('qrNo');
  var qrSaveBtn = document.getElementById('qrSave');

  function renderQr(no, amount, product) {
    if (!qrBlock || !qrCode) return false;
    var QR = window.MJPayQR;
    if (!ACCT || !QR || !no || !(Number(amount) > 0)) {
      qrBlock.hidden = true; CURRENT.qrText = '';
      return false;
    }
    var text = QR.buildText({
      bank: ACCT.bank, account: ACCT.no, holder: ACCT.holder,
      amount: amount, no: no, product: product
    });
    var v = QR.verify(text, { no: no, amount: amount, product: product, account: ACCT.no });
    var ok = !!(v && v.ok);
    qrBlock.hidden = false;
    if (qrChk) { qrChk.textContent = ok ? '주문번호·금액·상품명 일치' : '확인 필요'; qrChk.classList.toggle('is-bad', !ok); }
    if (qrBad) qrBad.hidden = ok;
    if (!ok) { qrCode.innerHTML = ''; CURRENT.qrText = ''; return false; }
    qrCode.innerHTML = QR.svg(text, '입금 QR — ' + product + ' ' + won(amount));
    if (qrAmt) qrAmt.textContent = won(amount);
    if (qrAmt2) qrAmt2.textContent = won(amount);
    if (qrNo) qrNo.textContent = no;
    CURRENT.qrText = text;
    return true;
  }

  if (qrSaveBtn) qrSaveBtn.addEventListener('click', function () {
    if (!CURRENT.qrText || !window.MJPayQR) return;
    window.MJPayQR.savePng(CURRENT.qrText, '목회스토어-입금QR-' + (CURRENT.no || '') + '.png');
  });

  /* ── 금액 계산 — 확인된 할인만 뺀다 ── */
  function compute() {
    var ai = !!disc.ai, self = !!disc.self;
    var amt = (ai && self) ? PRICE.both : ai ? PRICE.ai : self ? PRICE.self : PRICE.base;
    return { amt: amt, ai: ai, self: self };
  }

  /* 고른 구매 유형 (라디오) */
  function selectedType() {
    for (var i = 0; i < typeRadios.length; i++) if (typeRadios[i].checked) return typeRadios[i].value;
    return '';
  }
  /* 할인 유형을 골랐는데 아직 확인 전이면 — 표시만 할인가, 결제는 막는다 (2026-12-23) */
  function pendingDiscount() {
    var t = selectedType();
    if (t === 'ai' && !disc.ai) return { type: 'ai', label: 'AI 구독자 할인', amt: PRICE.ai, need: '유튜브 아이디 확인' };
    if (t === 'self' && !disc.self) return { type: 'self', label: '미자립·개척 교회 할인', amt: PRICE.self, need: '할인 코드 확인' };
    return null;
  }

  /* ── 실물 상품: 수량 · 옵션(마감/거치대)에 따라 합계를 다시 계산 ── */
  function physQty() {
    var n = Math.floor(Number(shQty && shQty.value) || 1);
    if (!(n >= 1)) n = 1;
    if (n > 20) n = 20;
    return n;
  }
  function physStand() {
    var r = sheet.querySelector('input[name="shStand"]:checked');
    return (r && r.value === 'ask') ? 'ask' : 'none';
  }
  function physFinish() {
    var r = sheet.querySelector('input[name="shFinish"]:checked');
    return (r && r.value === 'eyelet') ? 'eyelet' : 'none';
  }
  function physUnit() {
    var f = physFinish(), st = physStand();
    return PRICE.base + (f === 'eyelet' ? EYELET_PRICE : 0) + (st === 'ask' ? STAND_PRICE : 0);
  }

  function update() {
    if (PHYSICAL) {
      /* 거치대를 고르면 4면 타공(무료)으로 제작해 발송 — 마감을 자동으로 4면 타공으로 맞춘다 */
      if (physStand() === 'ask') {
        var ey = sheet.querySelector('input[name="shFinish"][value="eyelet"]');
        if (ey && !ey.checked) ey.checked = true;
      }
      var q = physQty();
      var amt = physUnit() * q;
      if (totalEl) totalEl.textContent = won(amt);
      if (totalNote) {
        var parts = ['수량 ' + q + '개 × ' + won(physUnit())];
        if (physStand() === 'ask') parts.push('실내용 X배너 거치대 +' + won(STAND_PRICE) + ' · 4면 타공 무료');
        else if (physFinish() === 'eyelet') parts.push('4면 타공(아일렛) 무료');
        else parts.push('무타공(출력물 단품)');
        parts.push('배송비 포함(무료배송)');
        totalNote.textContent = parts.join(' · ');
      }
      var noteEl = document.getElementById('shOptNote');
      if (noteEl) {
        if (physStand() === 'ask') { noteEl.hidden = false; noteEl.textContent = '거치대 옵션을 고르시면 4면 타공(무료)으로 제작합니다.'; }
        else if (physFinish() === 'eyelet') { noteEl.hidden = false; noteEl.textContent = '4면 타공(아일렛) — 무료(추가금 없음).'; }
        else { noteEl.hidden = true; noteEl.textContent = ''; }
      }
      return;
    }
    var c = compute();
    var pend = pendingDiscount();
    if (totalEl) {
      if (pend) totalEl.innerHTML = '<span class="pl-total-was">정가 ' + won(PRICE.base) + '</span><span class="pl-total-now">할인 확인 후 ' + won(pend.amt) + '</span>';
      else totalEl.textContent = won(c.amt);
    }
    if (totalNote) {
      var note = '';
      if (pend) {
        note = pend.label + '을 고르셨습니다. ' + pend.need + '을 마치면 ' + won(pend.amt) + '으로 내려갑니다. 확인 전에는 결제하지 마세요(아직 입금하지 마세요).';
      } else if (c.ai && c.self) note = 'AI 목회 도구 구독자 할인과 미자립·개척 교회 할인을 함께 적용했습니다. 정가 ' + won(PRICE.base) + '.';
      else if (c.ai) note = 'AI 목회 도구 구독자 할인 −' + won(PRICE.base - PRICE.ai) + ' 적용. 정가 ' + won(PRICE.base) + '.';
      else if (c.self) note = '미자립·개척 교회 할인 −' + won(PRICE.base - PRICE.self) + ' 적용' + (disc.church ? ' · ' + disc.church : '') + '. 정가 ' + won(PRICE.base) + '.';
      totalNote.textContent = note;
    }
    /* 확인 전에는 구매하기를 잠근다 — 눌러도 주문이 만들어지지 않는다 */
    if (buySubmit) {
      buySubmit.classList.toggle('is-hold', !!pend);
      buySubmit.setAttribute('aria-disabled', pend ? 'true' : 'false');
    }
    paintTypeChip(pend);
  }

  /* ① 구매 유형 요약 칩 (② 결제 방법 위) */
  function paintTypeChip(pend) {
    var t = selectedType();
    var el = document.getElementById('typeChipTxt');
    if (!el) return;
    if (t === 'base') el.textContent = '정가 구매 · ' + won(PRICE.base);
    else if (t === 'ai') el.textContent = 'AI 구독자 할인 · ' + (disc.ai ? won(PRICE.ai) : '확인 후 ' + won(PRICE.ai));
    else if (t === 'self') el.textContent = '미자립·개척 교회 할인 · ' + (disc.self ? won(PRICE.self) : '확인 후 ' + won(PRICE.self));
    else el.textContent = '';
  }

  /* ── 할인 받기 (접힘 → 눌렀을 때만 열린다) ── */
  if (discToggle && discBody) {
    discToggle.addEventListener('click', function () {
      var open = discBody.hidden;
      discBody.hidden = !open;
      discToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      discToggle.classList.toggle('is-open', open);
      if (open && discYt) setTimeout(function () { try { discYt.focus({ preventScroll: true }); } catch (e) {} }, 60);
    });
  }

  /* ── ① 구매 유형(정가 / AI 구독자 / 미자립·개척) 고르면 ② 결제 화면이 열린다 ── */
  var choiceStep = document.getElementById('choiceStep');
  var payStep = document.getElementById('payStep');
  var typeRadios = [].slice.call(sheet.querySelectorAll('input[name="buyType"]'));
  var discTitle = document.getElementById('discTitle');
  var discLead = document.getElementById('discLead');
  var discBoxEl = document.getElementById('discBox');
  var discYtFld = document.getElementById('discYtFld');
  var discCodeFld = document.getElementById('discCodeFld');
  var rechooseBtn = document.getElementById('rechooseBtn');

  function paintType() {
    if (PHYSICAL) {
      if (choiceStep) choiceStep.hidden = true;
      if (payStep) payStep.hidden = false;
      if (discBoxEl) { discBoxEl.hidden = true; discBoxEl.style.display = 'none'; }
      var tchip = document.getElementById('typeChip');
      if (tchip) tchip.style.display = 'none';
      if (rechooseBtn) rechooseBtn.style.display = 'none';
      update();
      return;
    }
    var t = '';
    for (var i = 0; i < typeRadios.length; i++) if (typeRadios[i].checked) t = typeRadios[i].value;
    if (choiceStep) choiceStep.hidden = !!t;
    if (payStep) payStep.hidden = !t;
    if (discBoxEl) { discBoxEl.hidden = !t || t === 'base'; discBoxEl.style.display = (!t || t === 'base') ? 'none' : ''; }
    if (discYtFld) { discYtFld.hidden = t !== 'ai'; discYtFld.style.display = (t === 'ai') ? '' : 'none'; }
    if (discCodeFld) { discCodeFld.hidden = t !== 'self'; discCodeFld.style.display = (t === 'self') ? '' : 'none'; }
    if (discTitle) discTitle.textContent = t === 'ai' ? 'AI 구독자 할인 확인' : '미자립·개척 교회 할인 확인';
    if (discLead) discLead.textContent = t === 'ai'
      ? 'AI 목회 도구를 구독 중인 유튜브 아이디를 적고 「아이디 확인」을 눌러 주세요. 확인되면 아래 결제 금액이 할인가로 바뀝니다.'
      : '미자립·개척 교회 할인 코드를 적고 「코드 확인」을 눌러 주세요. 확인되면 아래 결제 금액이 할인가로 바뀝니다.';
    paintTypeChip();
  }

  function resetChoice() {
    for (var i = 0; i < typeRadios.length; i++) typeRadios[i].checked = false;
    disc.ai = false; disc.yt = ''; disc.self = false; disc.code = ''; disc.church = '';
    if (discYt) discYt.value = '';
    if (discCode) discCode.value = '';
    sayDisc(discYtMsg, '', ''); sayDisc(discCodeMsg, '', '');
    paintType();
    update();
  }

  typeRadios.forEach(function (r) {
    r.addEventListener('change', function () {
      if (!r.checked) return;
      if (r.value === 'base') { disc.ai = false; disc.yt = ''; disc.self = false; disc.code = ''; disc.church = ''; }
      if (r.value === 'ai') { disc.self = false; disc.code = ''; disc.church = ''; }
      if (r.value === 'self') { disc.ai = false; disc.yt = ''; }
      paintType();
      update();
    });
  });

  if (rechooseBtn) rechooseBtn.addEventListener('click', function (e) {
    e.preventDefault();
    if (payStage && !payStage.hidden) return;
    resetChoice();
  });
  var typeChipChange = document.getElementById('typeChipChange');
  if (typeChipChange) typeChipChange.addEventListener('click', function (e) {
    e.preventDefault();
    if (payStage && !payStage.hidden) return;
    resetChoice();
  });

  function sayDisc(el, text, kind) {
    if (!el) return;
    el.textContent = text || '';
    el.classList.remove('is-ok', 'is-none');
    if (kind === 'ok') el.classList.add('is-ok');
    if (kind === 'none') el.classList.add('is-none');
  }

  function checkYt() {
    var v = (discYt && discYt.value || '').trim();
    if (!v) { sayDisc(discYtMsg, '유튜브 아이디를 적어 주세요.', 'none'); try { discYt.focus(); } catch (e) {} return; }
    if (!ENDPOINT) { sayDisc(discYtMsg, '지금은 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.', 'none'); return; }
    discYtBtn.disabled = true; discYtBtn.textContent = '확인 중…';
    sayDisc(discYtMsg, '명부와 맞춰 보고 있습니다…', '');
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'subCheck', youtube: v })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res && res.ok && res.found) {
        disc.ai = true; disc.yt = v;
        sayDisc(discYtMsg, '확인됨 · 구독자 할인이 적용되었습니다.', 'ok');
      } else {
        disc.ai = false; disc.yt = '';
        sayDisc(discYtMsg, '명부에서 찾지 못했습니다. 아이디를 다시 확인해 주세요.', 'none');
      }
      update();
    }).catch(function () {
      sayDisc(discYtMsg, '지금은 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.', 'none');
    }).then(function () {
      discYtBtn.disabled = false; discYtBtn.textContent = '아이디 확인';
    });
  }
  if (discYtBtn) discYtBtn.addEventListener('click', checkYt);
  if (discYt) {
    discYt.addEventListener('input', function () { if (disc.ai) { disc.ai = false; disc.yt = ''; sayDisc(discYtMsg, '', ''); update(); } });
    discYt.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); checkYt(); } });
  }

  /* 할인 코드 — 소문자·빠진 하이픈을 받아 MJ-XXXX-XXXX 꼴로 */
  function canonCode(v) {
    var s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!s) return '';
    if (s.length === 10 && s.indexOf('MJ') === 0) s = s.slice(2);
    if (s.length !== 8) return String(v || '').toUpperCase().trim();
    return 'MJ-' + s.slice(0, 4) + '-' + s.slice(4);
  }

  function checkCode() {
    var typed = canonCode(discCode && discCode.value);
    if (!typed) { sayDisc(discCodeMsg, '할인 코드를 적어 주세요.', 'none'); return; }
    if (discCode) discCode.value = typed;
    if (!ENDPOINT) { sayDisc(discCodeMsg, '지금은 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.', 'none'); return; }
    discCodeBtn.disabled = true; discCodeBtn.textContent = '확인 중…';
    sayDisc(discCodeMsg, '코드를 확인하고 있습니다…', '');
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'coupon', code: typed, product: NAME })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res && res.valid) {
        disc.self = true; disc.code = res.code || typed; disc.church = res.church || '';
        sayDisc(discCodeMsg, '확인됨 · 미자립·개척 교회 할인이 적용되었습니다' + (res.church ? ' (' + res.church + ')' : ''), 'ok');
      } else {
        disc.self = false; disc.code = ''; disc.church = '';
        sayDisc(discCodeMsg, (res && res.message) || '코드를 찾지 못했습니다. 번호를 다시 확인해 주세요.', 'none');
      }
      update();
    }).catch(function () {
      sayDisc(discCodeMsg, '지금은 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.', 'none');
    }).then(function () {
      discCodeBtn.disabled = false; discCodeBtn.textContent = '코드 확인';
    });
  }
  if (discCodeBtn) discCodeBtn.addEventListener('click', checkCode);
  if (discCode) {
    discCode.addEventListener('input', function () { if (disc.self) { disc.self = false; disc.code = ''; disc.church = ''; sayDisc(discCodeMsg, '', ''); update(); } });
    discCode.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); checkCode(); } });
  }

  /* ── 이용 방식(서버형 / 파일형) · 호스팅 기간 ── */
  var hostSummary = hostingBox ? hostingBox.querySelector('summary') : null;
  function paintDelivery() {
    if (!HOSTING || !deliveryBox) return;
    var d = currentDelivery();
    if (hostingBox) hostingBox.hidden = d !== 'server';
    if (hostSummary) {
      var t3 = currentTerm() === '3y';
      hostSummary.innerHTML = '호스팅 기간 · <b>' + (t3 ? '3년 선납' : '1년') + '</b> <span>' + (t3 ? '(첫해 값에 포함 · 2년분 추가)' : '(첫해 값에 포함)') + '</span>';
    }
    if (delivLead) delivLead.hidden = !PRESBY;
    if (delivNote) {
      delivNote.hidden = !(PRESBY && d === 'file');
      delivNote.textContent = (PRESBY && d === 'file') ? FILE_NOTE_PRESBY : '';
    }
  }
  function currentDelivery() {
    if (!HOSTING) return 'file';
    var r = sheet.querySelector('input[name="delivery"]:checked');
    return (r && r.value === 'server') ? 'server' : (r && r.value === 'file') ? 'file' : DELIVERY_DEFAULT;
  }
  function currentTerm() {
    if (!HOSTING || currentDelivery() !== 'server') return '';
    var r = sheet.querySelector('input[name="hostingTerm"]:checked');
    return (r && r.value === '3y') ? '3y' : '1y';
  }
  function deliveryText(d, term) {
    if (d === 'server') return '서버형 · ' + (term === '3y' ? '3년 선납' : '1년');
    return PRESBY ? '파일형(브라우저로 열어 씀)' : '파일형';
  }
  if (HOSTING && deliveryBox) {
    deliveryBox.hidden = false;
    deliveryRadios.forEach(function (r) {
      r.checked = r.value === DELIVERY_DEFAULT;
      r.addEventListener('change', paintDelivery);
    });
    termRadios.forEach(function (r) { r.addEventListener('change', paintDelivery); });
    paintDelivery();
  }

  /* ── 실물 주문서: 수량 ± · 옵션 바꾸면 합계를 바로 다시 그린다 ── */
  if (PHYSICAL) {
    if (shQty) {
      shQty.addEventListener('input', update);
      shQty.addEventListener('change', function () { var q = physQty(); if (shQty) shQty.value = String(q); update(); });
    }
    var shMinus = document.getElementById('shMinus');
    var shPlus = document.getElementById('shPlus');
    if (shMinus) shMinus.addEventListener('click', function () { if (shQty) shQty.value = String(Math.max(1, physQty() - 1)); update(); });
    if (shPlus) shPlus.addEventListener('click', function () { if (shQty) shQty.value = String(Math.min(20, physQty() + 1)); update(); });
    shFinishRadios.forEach(function (r) { r.addEventListener('change', update); });
    shStandRadios.forEach(function (r) {
      r.addEventListener('change', function () {
        if (r.checked && r.value === 'ask') {
          var ey = sheet.querySelector('input[name="shFinish"][value="eyelet"]');
          if (ey) ey.checked = true;
        }
        update();
      });
    });
  }

  /* ── 결제 방법 — 고른 것에 따라 표시만 바꾼다(안내는 구매하기 뒤) ── */
  payRadios.forEach(function (r) {
    r.addEventListener('change', function () {
      payRadios.forEach(function (x) {
        var it = x.closest('.pl-pay-item');
        if (it) it.classList.toggle('is-on', x.checked);
      });
    });
  });

  function sayBuy(text) {
    if (!buyMsg) return;
    buyMsg.textContent = text || '';
    buyMsg.hidden = !text;
  }

  /* ── 실물 상품 주문서 제출 (2026-12-24) — 디지털 라이선스 발급과 섞이지 않는다 ── */
  function shVal(id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
  function shBad(id, on) {
    var el = document.getElementById(id);
    if (!el) return;
    var f = el.closest ? el.closest('.pl-fld, .pl-agree') : null;
    if (f) f.classList.toggle('is-bad', !!on);
  }
  function submitPhysical() {
    /* 카드 결제 — 배송지 입력을 받기 전에 결제 페이지(포트원 테스트 결제창)로 넘어갑니다 */
    var paySel0 = sheet.querySelector('input[name="pay"]:checked');
    if (paySel0 && paySel0.value === 'card') { goCardPay(); return; }
    var nm = shVal('shName'), phone = shVal('shPhone'), zip = shVal('shZip').replace(/\s/g, '');
    var a1 = shVal('shAddr1'), a2 = shVal('shAddr2'), memo = shVal('shMemo');
    var qty = physQty();
    if (shQty) shQty.value = String(qty);
    var digits = phone.replace(/[^0-9]/g, '');
    var agreeEl = document.getElementById('shAgree');
    var agWrap = document.getElementById('shAgreeWrap');
    var agreed = !!(agreeEl && agreeEl.checked);
    ['shName', 'shPhone', 'shZip', 'shAddr1', 'shAddr2'].forEach(function (id) { shBad(id, false); });
    if (agWrap) agWrap.classList.remove('is-bad');

    var badId = '', msg = '';
    if (nm.length < 2) { badId = 'shName'; msg = '받으실 분 이름을 적어 주세요.'; }
    else if (digits.length < 9 || digits.length > 11) { badId = 'shPhone'; msg = '연락처(휴대폰)를 확인해 주세요.'; }
    else if (!/^[0-9]{3,10}$/.test(zip)) { badId = 'shZip'; msg = '우편번호를 적어 주세요.'; }
    else if (a1.length < 2) { badId = 'shAddr1'; msg = '기본주소를 적어 주세요.'; }
    else if (a2.length < 1) { badId = 'shAddr2'; msg = '상세주소를 적어 주세요.'; }
    else if (!agreed) { badId = 'shAgree'; msg = '개인정보 수집·이용에 동의해 주세요.'; }
    if (msg) {
      if (badId && badId !== 'shAgree') shBad(badId, true);
      if (badId === 'shAgree' && agWrap) agWrap.classList.add('is-bad');
      sayBuy(msg);
      var be = document.getElementById(badId);
      if (be && be.focus) { try { be.focus(); } catch (err) {} }
      return;
    }
    var paySel = sheet.querySelector('input[name="pay"]:checked');
    var payVal = paySel ? paySel.value : 'bank';
    if (payVal === 'card') { goCardPay(); return; }
    if (!ENDPOINT) { sayBuy('지금은 주문 연결이 닿지 않습니다. 잠시 뒤 다시 해 주세요.'); return; }

    var payload = {
      action: 'physicalOrder', product: NAME, qty: qty,
      recipient: nm, phone: phone, postcode: zip,
      address: a1, addressDetail: a2,
      option: physFinish(), stand: physStand(), request: memo,
      pay: payVal, agree: true
    };
    var unit = physUnit();
    busy = true;
    if (buySubmit) { buySubmit.disabled = true; buySubmit.textContent = '주문하는 중…'; }
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); }).then(function (res) {
      busy = false;
      if (buySubmit) { buySubmit.disabled = false; buySubmit.textContent = '구매하기'; }
      if (res && res.ok) {
        CURRENT.no = res.no || '';
        CURRENT.amount = (typeof res.amount === 'number' && res.amount > 0) ? res.amount : unit * qty;
        CURRENT.pay = payVal;
        CURRENT.opened = false; CURRENT.qrText = ''; CURRENT.token = ''; CURRENT.fileName = '';
        CURRENT.qty = qty;
        CURRENT.productLabel = NAME + ' × ' + qty + '개';
        CURRENT.shipSummary = nm + ' · ' + phone + ' · (' + zip + ') ' + a1 + ' ' + a2;
        writeSaved({
          no: CURRENT.no, product: NAME, key: KEY, zip: '', amount: CURRENT.amount,
          pay: payVal, at: Date.now(), delivery: 'shipping', hostingTerm: '',
          physical: true, qty: qty, summary: CURRENT.shipSummary
        });
        showPay({ pay: payVal, deliveryLabel: '', productLabel: CURRENT.productLabel, summary: CURRENT.shipSummary });
      } else {
        sayBuy((res && res.message) ? res.message : '지금은 주문을 받지 못했습니다. 잠시 뒤 다시 해 주세요.');
      }
    }).catch(function () {
      busy = false;
      if (buySubmit) { buySubmit.disabled = false; buySubmit.textContent = '구매하기'; }
      sayBuy('주문 연결이 잠시 끊겼습니다. 다시 한 번 눌러 주세요.');
    });
  }

  /* ── ② 구매하기 → 주문 접수 → 고른 결제 방법의 안내(2단계) ── */
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    sayBuy('');
    if (PHYSICAL) { submitPhysical(); return; }
    var pendD = pendingDiscount();
    if (pendD) {
      sayBuy(pendD.label + '을 고르셨는데 아직 ' + pendD.need + '을 마치지 않았습니다. 아직 입금하지 마세요. 아래에서 ' + pendD.need + '을 마치시거나, 할인 없이 사시려면 「구매 유형 다시 고르기」로 정가를 골라 주세요.');
      return;
    }
    var paySel = sheet.querySelector('input[name="pay"]:checked');
    var payVal = paySel ? paySel.value : 'bank';
    if (payVal === 'card') { goCardPay(); return; }
    if (!ENDPOINT) { sayBuy('지금은 주문 연결이 닿지 않습니다. 잠시 뒤 다시 해 주세요.'); return; }

    var c = compute();
    var delivery = currentDelivery();
    var hostingTerm = currentTerm();
    var payload = {
      action: 'order',
      purchase: 'direct',
      simple: true,                 /* 이름·연락처 없이 — 구독자 아이디/할인 코드로만 할인 */
      product: NAME,
      pay: payVal,
      delivery: delivery,
      hostingTerm: hostingTerm,
      ai: c.ai, youtube: c.ai ? disc.yt : '',
      self: c.self, coupon: c.self ? disc.code : '',
      agree: true
    };

    busy = true;
    if (buySubmit) { buySubmit.disabled = true; buySubmit.textContent = '주문하는 중…'; }
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); }).then(function (res) {
      busy = false;
      if (buySubmit) { buySubmit.disabled = false; buySubmit.textContent = '구매하기'; }
      if (res && res.ok) {
        CURRENT.no = res.no || '';
        CURRENT.amount = (typeof res.amount === 'number' && res.amount > 0) ? res.amount : c.amt;
        CURRENT.pay = payVal;
        CURRENT.opened = false;
        CURRENT.qrText = '';
        CURRENT.token = '';
        CURRENT.fileName = '';
        writeSaved({
          no: CURRENT.no, product: NAME, key: KEY, zip: ZIP, amount: CURRENT.amount,
          pay: payVal, at: Date.now(), delivery: delivery, hostingTerm: hostingTerm
        });
        showPay(ctxTexts(payVal, delivery, hostingTerm));
      } else {
        sayBuy((res && res.message) ? res.message : '지금은 주문을 받지 못했습니다. 잠시 뒤 다시 해 주세요.');
      }
    }).catch(function () {
      busy = false;
      if (buySubmit) { buySubmit.disabled = false; buySubmit.textContent = '구매하기'; }
      sayBuy('주문 연결이 잠시 끊겼습니다. 다시 한 번 눌러 주세요.');
    });
  });

  function ctxTexts(payVal, delivery, hostingTerm) {
    return {
      pay: payVal,
      delivery: delivery,
      hostingTerm: hostingTerm,
      deliveryLabel: deliveryText(delivery, hostingTerm)
    };
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text || '';
  }

  /* ── 2단계: 고른 결제 방법의 안내만 보인다 ── */
  function showPay(ctx) {
    if (form) form.hidden = true;
    if (doneStage) doneStage.hidden = true;
    if (payStage) payStage.hidden = false;
    setText('rcNo', CURRENT.no || '확인 중');
    setText('rcProduct', (ctx && ctx.productLabel) ? ctx.productLabel : NAME + (ctx && ctx.deliveryLabel ? ' · ' + ctx.deliveryLabel : ''));
    setText('rcAmount', won(CURRENT.amount));
    setText('rcPay', CURRENT.pay === 'qr' ? 'QR 결제 (카카오뱅크 계좌이체)' : '무통장 입금');
    var bankBlock = document.getElementById('bankBlock');
    if (CURRENT.pay === 'qr') {
      if (bankBlock) bankBlock.hidden = true;
      renderQr(CURRENT.no, CURRENT.amount, NAME);
    } else {
      if (qrBlock) qrBlock.hidden = true;
      if (bankBlock) bankBlock.hidden = false;
      var bn = document.getElementById('bankNote');
      if (bn) bn.innerHTML = '위 계좌로 <b>' + esc(won(CURRENT.amount)) + '</b>을 입금하시고, 입금하셨으면 <b>입금 확인</b>을 눌러 주세요.';
    }
    setText('rcNote', (ctx && ctx.summary) ? ('받으실 곳: ' + ctx.summary + ' · 배송비 포함(무료배송)') : '');
    if (getBtn) { getBtn.disabled = false; getBtn.textContent = '입금 확인'; }
    if (getMsg) { getMsg.className = 'pl-get-msg'; getMsg.textContent = '위 금액을 입금하신 뒤 「입금 확인」을 눌러 주세요.'; }
    if (panel) panel.scrollTop = 0;
  }

  /* ── 접수해 둔 주문 — 상품(KEY)마다 하나씩 이 기기에 남긴다 ── */
  var LS_KEY = 'mokoe.lastOrders.v1';
  function savedKey() { return KEY || NAME; }
  function readSaved() {
    try {
      var all = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {};
      return all[savedKey()] || null;
    } catch (e) { return null; }
  }
  function writeSaved(entry) {
    try {
      var all = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {};
      all[savedKey()] = entry;
      localStorage.setItem(LS_KEY, JSON.stringify(all));
      localStorage.setItem('mokoe.lastOrder.v1', JSON.stringify(entry));
    } catch (e) {}
  }
  function clearSaved() {
    try {
      var all = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {};
      delete all[savedKey()];
      localStorage.setItem(LS_KEY, JSON.stringify(all));
    } catch (e) {}
  }

  /* 닫았다 다시 열어도 같은 주문 — 입금 확인 전이면 같은 주문의 입금 안내를 다시 보여 준다 */
  /* 화면은 늘 처음 상태(할인도 다시 고를 수 있는 상태)로 열고, 지난 주문은 안내 줄 단추로만 이어 간다 */
  var pendingSaved = null;
  function restoreSaved() {
    var saved = readSaved();
    if (!saved || !saved.no || saved.product !== NAME) return false;
    if (!saved.at || (Date.now() - saved.at) > 30 * 24 * 60 * 60 * 1000) return false;   /* 2026-12-23 — 24시간 → 30일 */
    var amount = Number(saved.amount) || 0;
    if (!amount) return false;
    pendingSaved = saved;
    var bar = document.getElementById('bsPending');
    var txt = document.getElementById('bsPendingTxt');
    if (bar) { bar.hidden = false; bar.style.display = 'flex'; }
    if (txt) txt.innerHTML = '지난번에 접수해 둔 주문 — <b>' + esc(won(amount)) + '</b>' + (saved.no ? ' · 주문번호 ' + esc(saved.no) : '');
    return false;
  }

  var pendingBtn = document.getElementById('bsPendingBtn');
  if (pendingBtn) pendingBtn.addEventListener('click', function () {
    var pv = pendingSaved;
    if (!pv) return;
    CURRENT.no = pv.no || '';
    CURRENT.amount = Number(pv.amount) || 0;
    CURRENT.pay = pv.pay === 'qr' ? 'qr' : 'bank';
    CURRENT.opened = false;
    CURRENT.qrText = '';
    var pctx = ctxTexts(CURRENT.pay, pv.delivery || currentDelivery(), pv.hostingTerm || '');
    if (PHYSICAL && pv.qty) {
      pctx.productLabel = NAME + ' × ' + pv.qty + '개';
      pctx.summary = pv.summary || '';
    }
    showPay(pctx);
  });

  var newOrderBtn = document.getElementById('newOrderBtn');
  if (newOrderBtn) newOrderBtn.addEventListener('click', function () {
    clearSaved();
    pendingSaved = null;
    var pbar = document.getElementById('bsPending');
    if (pbar) { pbar.hidden = true; pbar.style.display = 'none'; }
    CURRENT = { no: '', amount: 0, pay: 'bank', opened: false, qrText: '', token: '', fileName: '' };
    if (payStage) payStage.hidden = true;
    if (doneStage) doneStage.hidden = true;
    if (form) form.hidden = false;
    if (panel) panel.scrollTop = 0;
  });

  /* ── ④ 입금 확인 → 완료 화면 → 3초 뒤 앱 열기 ── */
  function appUrl() {
    var u = APP_URL[KEY] || '';
    if (!u) return '';
    return u + (u.indexOf('?') < 0 ? '?install=1' : '&install=1');
  }

  function showDone(opts) {
    opts = opts || {};
    if (form) form.hidden = true;
    if (payStage) payStage.hidden = true;
    if (doneStage) doneStage.hidden = false;
    var url = opts.url || appUrl();
    setText('doneTitle', opts.title || '결제가 끝났습니다');
    var lead = document.getElementById('bsDoneLead');
    var nm = opts.name || NAME;
    if (url) {
      var sec = opts.sec || REDIRECT_SEC;
      var span = '<b id="goCount">' + sec + '</b>';
      if (lead) lead.innerHTML = '잠시 뒤 <b>' + esc(nm) + '</b> 앱이 열리고 설치가 시작됩니다. ' + span + '초…';
      var goNow = document.getElementById('goNow');
      if (goNow) {
        goNow.hidden = false;
        goNow.style.display = '';
        goNow.href = url;
        goNow.textContent = '지금 열기';
      }
      if (goTimer) clearTimeout(goTimer);
      var tick = function () {
        sec -= 1;
        var c = document.getElementById('goCount');
        if (c) c.textContent = String(Math.max(0, sec));
        if (sec <= 0) { location.href = url; return; }
        goTimer = setTimeout(tick, 1000);
      };
      goTimer = setTimeout(tick, 1000);
    } else {
      if (lead) lead.innerHTML = opts.lead || '아래 링크로 파일을 받아 쓰실 수 있습니다.';
      var g2 = document.getElementById('goNow');
      if (g2) { g2.hidden = true; g2.style.display = 'none'; }
    }
    /* 2026-12-23 — 유료 파일은 공개 경로에 없다. 입금 확인 때 받은 1회용 토큰으로만 내려받는다. */
    var zipLink = document.getElementById('goZip');
    var zipMsg = document.getElementById('zipMsg');
    if (zipMsg) { zipMsg.textContent = ''; zipMsg.className = 'pl-get-msg'; }
    if (zipLink) {
      if (opts.noZip) { zipLink.hidden = true; }       /* 실물 주문 — 받을 파일이 없습니다 */
      else if (opts.zip) {                             /* 무료 나눔 자료 등 공개 파일 (있으면) */
        zipLink.hidden = false;
        zipLink.href = opts.zip;
        zipLink.setAttribute('download', (opts.zipName || String(opts.zip).split('/').pop() || ''));
        zipLink.dataset.mode = 'href';
      } else if (CURRENT.token) {
        zipLink.hidden = false;
        zipLink.href = '#';
        zipLink.removeAttribute('download');
        zipLink.dataset.mode = 'token';
        zipLink.textContent = '파일로 받기(오프라인·PC 설치용)';
      } else if (CURRENT.no) {
        zipLink.hidden = false;
        zipLink.href = 'download/?order=' + encodeURIComponent(CURRENT.no);
        zipLink.removeAttribute('download');
        zipLink.dataset.mode = 'href';
        zipLink.textContent = '유료방에서 파일 받기(주문번호)';
      } else {
        zipLink.hidden = true;
      }
    }
    if (opts.clearSaved !== false) clearSaved();
    if (panel) panel.scrollTop = 0;
  }

  function physicalDoneOpts() {
    return {
      title: '입금이 확인되었습니다',
      lead: '입금이 확인되었습니다. <b>발송 준비</b>를 시작합니다.<br>보내 드릴 곳: ' + esc(CURRENT.shipSummary || '주문서에 적어 주신 주소') + '<br>발송이 끝나면 송장번호를 문자로 알려 드립니다.',
      noZip: true
    };
  }

  if (getBtn) getBtn.addEventListener('click', function () {
    if (!CURRENT.no) return;
    if (CURRENT.opened) { showDone(PHYSICAL ? physicalDoneOpts() : undefined); return; }
    if (!ENDPOINT) {
      if (getMsg) { getMsg.className = 'pl-get-msg is-bad'; getMsg.textContent = '지금은 주문을 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; }
      return;
    }
    getBtn.disabled = true;
    if (getMsg) { getMsg.className = 'pl-get-msg'; getMsg.textContent = '입금 확인 여부를 보고 있습니다…'; }
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: PHYSICAL ? 'physicalOpen' : 'downloadOpen', no: CURRENT.no })
    }).then(function (r) { return r.json(); }).then(function (res) {
      getBtn.disabled = false;
      if (PHYSICAL) {
        if (res && res.ok && res.open) {
          CURRENT.opened = true;
          showDone(physicalDoneOpts());
          return;
        }
        if (getMsg) {
          getMsg.className = 'pl-get-msg is-bad';
          getMsg.textContent = (res && res.message) || '아직 입금 확인 전입니다. 입금을 확인한 뒤 다시 눌러 주세요.';
        }
        return;
      }
      if (res && res.ok && res.open && (!res.key || res.key === KEY)) {
        CURRENT.opened = true;
        CURRENT.token = res.token || '';
        CURRENT.fileName = res.fileName || '';
        showDone();
        return;
      }
      if (getMsg) {
        getMsg.className = 'pl-get-msg is-bad';
        getMsg.textContent = (res && res.message) || '아직 입금 확인 전입니다. 입금을 확인한 뒤 다시 눌러 주세요.';
      }
    }).catch(function () {
      getBtn.disabled = false;
      if (getMsg) { getMsg.className = 'pl-get-msg is-bad'; getMsg.textContent = '지금은 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; }
    });
  });

  /* ── ⑤ 유료 파일 받기 — 입금 확인 때 받은 1회용 토큰으로만 (2026-12-23) ── */
  function base64ToBlob(b64, mime) {
    var bin = atob(b64);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime || 'application/zip' });
  }
  function saveZipBlob(res) {
    var blob = base64ToBlob(res.base64, res.mime || 'application/zip');
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = res.fileName || CURRENT.fileName || '목회스토어-상품.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  var goZip = document.getElementById('goZip');
  if (goZip) goZip.addEventListener('click', function (e) {
    var mode = goZip.dataset.mode || '';
    if (mode !== 'token') return;                     /* href 모드(무료·유료방 이동)는 그대로 간다 */
    e.preventDefault();
    if (!CURRENT.token) return;
    var zipMsg = document.getElementById('zipMsg');
    if (zipMsg) { zipMsg.className = 'pl-get-msg'; zipMsg.textContent = '파일을 받고 있습니다… 잠시만 기다려 주세요.'; }
    if (goZip.dataset.busy === '1') return;
    goZip.dataset.busy = '1';
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'downloadFile', token: CURRENT.token })
    }).then(function (r) { return r.json(); }).then(function (res) {
      goZip.dataset.busy = '';
      if (res && res.ok && res.base64) {
        saveZipBlob(res);
        CURRENT.token = '';                            /* 1회용 — 이미 쓴 토큰 */
        goZip.textContent = '파일로 받았습니다 ✓ (다시 받으시려면 주문번호로 입금 확인)';
        if (zipMsg) { zipMsg.className = 'pl-get-msg is-ok'; zipMsg.textContent = res.fileName + ' 을(를) 내려받았습니다.'; }
      } else {
        goZip.textContent = '유료방에서 다시 받기(주문번호)';
        goZip.dataset.mode = 'href';
        goZip.href = 'download/?order=' + encodeURIComponent(CURRENT.no || '');
        if (zipMsg) { zipMsg.className = 'pl-get-msg is-bad'; zipMsg.textContent = (res && res.message) || '파일을 받지 못했습니다. 유료방에서 주문번호를 다시 넣어 주세요.'; }
      }
    }).catch(function () {
      goZip.dataset.busy = '';
      if (zipMsg) { zipMsg.className = 'pl-get-msg is-bad'; zipMsg.textContent = '지금은 파일을 받지 못했습니다. 잠시 뒤 유료방에서 주문번호를 다시 넣어 주세요.'; }
    });
  });

  /* 주문번호 복사 (2단계 안내 화면) */
  var copyNoBtn = document.getElementById('copyNo');
  if (copyNoBtn) copyNoBtn.addEventListener('click', function () { copyText(CURRENT.no || '', copyNoBtn); });

  /* ── 계좌 복사 (이 창 안에서만) ── */
  sheet.addEventListener('click', function (e) {
    var cp = e.target.closest ? e.target.closest('[data-copy-acct]') : null;
    if (!cp || !ACCT) return;
    copyText(ACCT.no || '', cp);
  });

  /* ── 열기·닫기 ── */
  function openSheet() {
    lastFocus = document.activeElement;
    if (payStage && payStage.hidden && doneStage.hidden && form && !form.hidden) { restoreSaved(); resetChoice(); }
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    sheet.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { sheet.classList.add('is-shown'); });
    });
    var btn = panel && panel.querySelector('.pl-close');
    if (btn) setTimeout(function () { btn.focus(); }, 120);
  }

  function closeSheet() {
    sheet.classList.remove('is-shown');
    document.body.style.overflow = '';
    closeTimer = setTimeout(function () {
      sheet.classList.remove('is-open');
      closeTimer = null;
    }, 420);
    if (goTimer) { clearTimeout(goTimer); goTimer = null; }
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  sheet.addEventListener('click', function (e) {
    var t = e.target;
    if (t.closest && t.closest('[data-close]')) closeSheet();
  });

  function onKey(e) {
    if (e.key === 'Escape' && sheet.classList.contains('is-open')) closeSheet();
  }
  document.addEventListener('keydown', onKey);

  function destroy() {
    document.removeEventListener('keydown', onKey);
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    if (goTimer) { clearTimeout(goTimer); goTimer = null; }
    if (document.body.style.overflow === 'hidden') document.body.style.overflow = '';
    if (sheet && sheet.parentNode) sheet.parentNode.removeChild(sheet);
  }

  update();

  return { el: sheet, open: openSheet, close: closeSheet, destroy: destroy };
  }   /* buildSheet 끝 */

  /* ── 창 하나만 살려 둔다 ── */
  var current = null;
  function rebuild(attrs) {
    if (current) { current.destroy(); current = null; }
    current = buildSheet(attrs);
    return current;
  }
  function openFrom(el) {
    if (!el) return;
    rebuild(readAttrs(el));
    if (current) current.open();
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t.closest) return;
    var quick = t.closest('.js-quickbuy');
    if (quick) {
      e.preventDefault();
      if (quick.disabled) return;
      openFrom(quick);
      return;
    }
    if (t.closest('.js-buy')) {
      e.preventDefault();
      if (!current) {
        var m = document.getElementById('buySheet');
        if (m) rebuild(readAttrs(m));
      }
      if (current) current.open();
    }
  });

  var mountEl = document.getElementById('buySheet');
  if (mountEl && mountEl.getAttribute('data-multi') !== '1') {
    current = buildSheet(readAttrs(mountEl));
  }

  window.MJ_BUY = { openFrom: openFrom, rebuild: rebuild };
})();
