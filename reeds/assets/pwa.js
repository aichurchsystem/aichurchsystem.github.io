/* 「대나무 숲」 — 홈 화면에 앱으로 설치
   - 안드로이드 크롬: beforeinstallprompt 를 잡아 두었다가 「앱으로 설치」 버튼으로 띄웁니다.
   - 아이폰 사파리·이미 설치된 경우: 버튼 대신 짧은 안내 한 줄.
   - 주소 끝에 ?app=1 을 붙이면 안내를 바로 보여 줍니다(설치 권유용 링크).
*/
(function () {
  'use strict';

  var btn = document.getElementById('installBtn');
  var hint = document.getElementById('installHint');
  var deferred = null;
  var standalone = false;
  try {
    standalone = window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
  } catch (e) {}

  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
  }

  function isAndroid() {
    return /Android/.test(navigator.userAgent || '');
  }

  function show(el) { if (el) el.hidden = false; }
  function hide(el) { if (el) el.hidden = true; }

  function showHint(html) {
    if (!hint) return;
    hint.innerHTML = html;
    show(hint);
  }

  function hintText() {
    if (standalone) return '';
    if (isIOS()) {
      return '아이폰은 사파리 아래쪽 <b>공유</b> 버튼을 누르고 <b>홈 화면에 추가</b>를 고르면 앱처럼 쓸 수 있어요.';
    }
    if (isAndroid()) {
      return '안드로이드는 크롬 오른쪽 위 <b>메뉴</b>를 열고 <b>앱 설치</b>(또는 <b>홈 화면에 추가</b>)를 고르면 앱처럼 쓸 수 있어요.';
    }
    return '브라우저 주소창 오른쪽의 <b>설치</b> 아이콘을 누르면 앱처럼 쓸 수 있어요.';
  }

  if (standalone) {
    hide(btn);
    hide(hint);
    return;
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    show(btn);
  });

  window.addEventListener('appinstalled', function () {
    deferred = null;
    hide(btn);
    showHint('설치했어요. 홈 화면의 <b>대나무 숲</b>을 눌러 주세요.');
  });

  if (btn) {
    btn.addEventListener('click', function () {
      if (!deferred) {
        showHint(hintText());
        return;
      }
      var p = deferred;
      deferred = null;
      hide(btn);
      p.prompt();
      if (p.userChoice) {
        p.userChoice.then(function (res) {
          if (res && res.outcome !== 'accepted') show(btn);
        }).catch(function () {});
      }
    });
  }

  // ?app=1 — 설치 권유 링크. 프롬프트가 없으면 안내 문구를 바로 보여 준다.
  var want = false;
  try { want = new URLSearchParams(location.search).get('app') === '1'; } catch (e) {}
  if (want) {
    if (deferred) show(btn);
    else showHint(hintText());
  }

  // 서비스 워커 등록(설치 요건 + 오프라인 첫 화면)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function (reg) {
        /* 새 판이 올라오면 한 번만 저절로 새로 고침 */
        try { reg.update(); } catch (e) {}
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') { try { reg.update(); } catch (e) {} }
        });
      }).catch(function () {});
      var reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (reloaded) return;
        try { if (sessionStorage.getItem('reeds-sw-reloaded') === '1') return; sessionStorage.setItem('reeds-sw-reloaded', '1'); } catch (e) {}
        reloaded = true;
        location.reload();
      });
    });
  }
})();
