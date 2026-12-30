/* 목회도구 스토어 — 관리자 입구
   ────────────────────────────────────────────────────────────────
   머리글의 십자가(엠블럼)를 1.5초 안에 세 번 누르면 관리자 패널이 열립니다.
   공개 메뉴에는 관리자 링크를 두지 않습니다. 화면에 안내 문구도 쓰지 않습니다.

   · 관리자 비밀번호는 하나(마스터키, 2026-12-07 확정 · 2026-12-22 대소문자 무시).
     2026-12-23 부터는 공개 JS 에 비밀번호를 두지 않고, 서버(adminLogin)가 확인해
     12시간짜리 세션 토큰을 줍니다(localStorage mj_adm_session).
   · 32자리 서버 키(Apps Script 관리자 키)는 이제 선택입니다. 이 기기에 있으면 함께 씁니다.
   ──────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var KEY_STORE = 'mj_adm_key';
  var TAP_MS = 1500;

  function readKey() { try { return localStorage.getItem(KEY_STORE) || ''; } catch (e) { return ''; } }
  function saveKey(v) { try { localStorage.setItem(KEY_STORE, v); } catch (e) {} }
  function clearKey() { try { localStorage.removeItem(KEY_STORE); } catch (e) {} }

  var CSS = ''
    + '.ag-back{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;padding:18px;'
    + 'background:rgba(8,7,5,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}'
    + '.ag-back[hidden]{display:none}'
    + '.ag-card{position:relative;width:100%;max-width:420px;border-radius:16px;padding:20px 20px 18px;'
    + 'color:#F6EEDC;background:radial-gradient(420px 180px at 88% 0%,rgba(201,169,109,.22),transparent 62%),linear-gradient(158deg,#1D1A12,#14110C 58%,#0C0A07);'
    + 'border:1px solid rgba(201,169,109,.5);box-shadow:0 30px 70px -24px #000}'
    + '.ag-card.is-shake{animation:agShake .38s ease}'
    + '@keyframes agShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-7px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}'
    + '.ag-x{position:absolute;right:10px;top:10px;width:34px;height:34px;border-radius:50%;border:0;background:rgba(255,255,255,.07);color:#E9DCC0;font-size:18px;line-height:1;cursor:pointer}'
    + '.ag-eyebrow{font-size:10.5px;font-weight:800;letter-spacing:.16em;color:#E2CB93}'
    + '.ag-card h2{font-family:var(--serif,"Noto Serif KR",serif);font-size:21px;font-weight:800;margin-top:4px;color:#FBF5E6}'
    + '.ag-lead{margin-top:5px;font-size:12.5px;line-height:1.6;color:rgba(246,238,220,.68)}'
    + '.ag-form{margin-top:14px;display:grid;gap:8px}'
    + '.ag-form[hidden]{display:none}'
    + '.ag-form label{font-size:12px;font-weight:700;color:#EADCC0}'
    + '.ag-form input{width:100%;min-height:48px;border-radius:10px;border:1px solid rgba(201,169,109,.38);background:rgba(0,0,0,.34);color:#FBF5E6;font:inherit;font-size:15px;padding:11px 13px}'
    + '.ag-form input:focus{outline:2px solid rgba(201,169,109,.6);outline-offset:1px}'
    + '.ag-form .ag-submit{min-height:48px;border-radius:10px;border:0;background:linear-gradient(172deg,#F1DDB0,#C9A96D);color:#22190A;font:inherit;font-size:14.5px;font-weight:800;cursor:pointer}'
    + '.ag-err{margin:2px 0 0;font-size:15px;font-weight:800;line-height:1.5;color:#FFF;background:rgba(168,66,47,.55);border:1px solid rgba(242,183,169,.6);border-radius:9px;padding:10px 12px}'
    + '.ag-err[hidden]{display:none}'
    + '.ag-panel{margin-top:14px;display:grid;gap:9px}'
    + '.ag-panel[hidden]{display:none}'
    + '.ag-big{display:flex;align-items:center;justify-content:space-between;gap:10px;text-decoration:none;'
    + 'border:1px solid rgba(201,169,109,.42);border-radius:12px;padding:13px 14px;background:rgba(255,255,255,.04);color:#FBF5E6}'
    + '.ag-big:hover{background:rgba(201,169,109,.12)}'
    + '.ag-big b{display:block;font-size:14.5px;font-weight:800;color:#F8E7BC}'
    + '.ag-big span{display:block;font-size:11.5px;color:rgba(246,238,220,.66);margin-top:2px}'
    + '.ag-big i{font-style:normal;color:#E2CB93;font-size:16px}'
    + '.ag-keyline{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px;font-size:11.5px;color:rgba(246,238,220,.66)}'
    + '.ag-keyline b{color:#EADCC0}'
    + '.ag-keyline button{border:1px solid rgba(201,169,109,.4);background:transparent;color:#EADCC0;border-radius:7px;padding:5px 9px;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer}'
    + '.ag-keyform{display:flex;gap:7px;margin-top:2px}'
    + '.ag-keyform[hidden]{display:none}'
    + '.ag-keyform input{flex:1 1 auto;min-width:0;min-height:42px;border-radius:9px;border:1px solid rgba(201,169,109,.38);background:rgba(0,0,0,.34);color:#FBF5E6;font:inherit;font-size:13px;padding:9px 11px}'
    + '.ag-keyform button{flex:0 0 auto;border-radius:9px;border:0;background:linear-gradient(172deg,#F1DDB0,#C9A96D);color:#22190A;font:inherit;font-size:12.5px;font-weight:800;padding:0 13px;cursor:pointer}'
    + '@media (max-width:420px){.ag-card{padding:18px 16px 16px}.ag-big b{font-size:13.5px}}';

  var style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  var back = document.createElement('div');
  back.className = 'ag-back';
  back.hidden = true;
  back.innerHTML =
    '<div class="ag-card" role="dialog" aria-modal="true" aria-labelledby="agTitle">' +
      '<button type="button" class="ag-x" data-ag-close aria-label="닫기">×</button>' +
      '<p class="ag-eyebrow">목회도구 관리자</p>' +
      '<h2 id="agTitle">관리자 입구</h2>' +
      '<p class="ag-lead">비밀번호를 넣으면 할인 코드 발급과 주문·입금 확인 화면으로 갑니다.</p>' +
      '<form class="ag-form" data-ag-form>' +
        '<label for="agPw">비밀번호</label>' +
        '<input type="password" id="agPw" autocomplete="current-password" placeholder="비밀번호" spellcheck="false">' +
        '<p class="ag-err" data-ag-err hidden>비밀번호가 맞지 않습니다.</p>' +
        '<button type="submit" class="ag-submit">열기</button>' +
      '</form>' +
      '<div class="ag-panel" data-ag-panel hidden>' +
        '<a class="ag-big" href="admin-coupons.html"><span><b>할인 코드 발급</b><span>미자립·개척 교회 쿠폰 만들기</span></span><i>→</i></a>' +
        '<a class="ag-big" href="admin-orders.html"><span><b>주문 · 입금 확인</b><span>라이선스 발급 · 방 주소 · 카톡 안내</span></span><i>→</i></a>' +
        '<a class="ag-big" href="admin-physical.html"><span><b>실물 주문 · 배송</b><span>가족용 배너 주문서 · 배송지 · 송장</span></span><i>→</i></a>' +
        '<p class="ag-keyline">서버 키 <b data-ag-keystate>—</b>' +
          '<button type="button" data-ag-keyreset>키 다시 넣기</button></p>' +
        '<div class="ag-keyform" data-ag-keyform hidden>' +
          '<input type="password" data-ag-keyinput placeholder="서버 키 32자리 (처음 한 번만)" autocomplete="off" spellcheck="false">' +
          '<button type="button" data-ag-keysave>저장</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  document.body.appendChild(back);

  var card = back.querySelector('.ag-card');
  var form = back.querySelector('[data-ag-form]');
  var pw = back.querySelector('#agPw');
  var err = back.querySelector('[data-ag-err]');
  var panel = back.querySelector('[data-ag-panel]');
  var keyState = back.querySelector('[data-ag-keystate]');
  var keyForm = back.querySelector('[data-ag-keyform]');
  var keyInput = back.querySelector('[data-ag-keyinput]');

  function paintKey() {
    var k = readKey();
    var ses = (window.MJAdmin && window.MJAdmin.session) ? window.MJAdmin.session() : '';
    keyState.textContent = k ? '이 기기에 기억됨' : (ses ? '관리자 세션으로 열림 (12시간)' : '아직 없음');
    keyForm.hidden = !!(k || ses);
    if (!k && !ses) keyInput.value = '';
  }

  function openGate() {
    back.hidden = false;
    form.hidden = false;
    panel.hidden = true;
    err.hidden = true;
    pw.value = '';
    paintKey();
    setTimeout(function () { try { pw.focus(); } catch (e) {} }, 40);
  }
  function closeGate() {
    back.hidden = true;
    card.classList.remove('is-shake');
    pw.value = '';
  }

  var shakeTimer = null, errTimer = null;
  pw.addEventListener('input', function () {
    if (!err.hidden) { clearTimeout(errTimer); err.hidden = true; }
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var entered = pw.value.trim();
    function bad() {
      err.hidden = false;
      card.classList.add('is-shake');
      clearTimeout(shakeTimer);
      clearTimeout(errTimer);
      shakeTimer = setTimeout(function () { card.classList.remove('is-shake'); }, 520);
      errTimer = setTimeout(function () { err.hidden = true; }, 3000);
    }
    if (!entered) { bad(); return; }
    if (!window.MJAdmin) { bad(); return; }
    var submitBtn = form.querySelector('.ag-submit');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '확인 중…'; }
    window.MJAdmin.login(entered).then(function () {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '열기'; }
      form.hidden = true;
      panel.hidden = false;
      paintKey();
      if (!readKey()) setTimeout(function () { try { keyInput.focus(); } catch (e) {} }, 60);
    }).catch(function () {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '열기'; }
      bad();
    });
  });

  back.addEventListener('click', function (e) {
    if (e.target === back || (e.target.closest && e.target.closest('[data-ag-close]'))) closeGate();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !back.hidden) closeGate();
  });

  back.querySelector('[data-ag-keyreset]').addEventListener('click', function () {
    clearKey();
    paintKey();
    keyInput.focus();
    keyState.textContent = '지웠습니다 — 다시 넣어 주세요';
  });
  back.querySelector('[data-ag-keysave]').addEventListener('click', function () {
    var v = keyInput.value.trim();
    if (v.length < 8) { keyInput.focus(); return; }
    saveKey(v);
    paintKey();
    keyState.textContent = '이 기기에 기억됨';
  });

  /* ── 십자가 세 번 ──
     한 번 누르면 원래대로 스토어 첫 화면으로 갑니다(0.52초 기다렸다가).
     세 번이 1.5초 안에 들어오면 첫 화면으로 가지 않고 관리자 입구가 열립니다. */
  var seals = document.querySelectorAll('.site-head .seal, .site-foot .seal, .eg-admin-tap');
  var taps = 0, tapTimer = null, navTimer = null;

  Array.prototype.forEach.call(seals, function (seal) {
    seal.addEventListener('click', function (e) {
      e.preventDefault();
      var link = seal.closest ? seal.closest('a') : null;
      var href = link ? link.getAttribute('href') : '';
      taps++;
      clearTimeout(tapTimer);
      clearTimeout(navTimer);
      tapTimer = setTimeout(function () { taps = 0; }, TAP_MS);
      if (taps >= 3) {
        taps = 0;
        clearTimeout(tapTimer);
        openGate();
        return;
      }
      if (taps === 1 && href) {
        navTimer = setTimeout(function () {
          if (taps === 1) { taps = 0; location.href = href; }
        }, 520);
      }
    });
  });
})();
