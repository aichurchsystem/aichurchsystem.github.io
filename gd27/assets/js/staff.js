/* 스태프 로그인 */
(function () {
  'use strict';
  var ev = Store.cur();
  var q = new URLSearchParams(location.search);
  var next = q.get('next') || 'p3.html';

  UI.shell(null);

  document.getElementById('evName').textContent = ev.name;
  document.getElementById('evPlace').textContent = ev.place;
  document.title = '스태프 로그인 — ' + ev.name;

  if (Store.session()) {
    // 이미 로그인되어 있으면 바로 이동
    location.replace(next);
    return;
  }

  var form = document.getElementById('loginForm');
  var err = document.getElementById('err');

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var id = document.getElementById('uid').value.trim();
    var pw = document.getElementById('upw').value;
    // 마스터키(Church0515)는 아이디 없이 비밀번호만으로도 들어간다(2026-12-22).
    var master = String(pw || '').trim().toLowerCase() === 'church0515';
    if (!pw || (!id && !master)) {
      err.className = 'err on';
      err.textContent = '아이디와 비밀번호를 모두 입력해 주세요.';
      return;
    }
    var res = Store.login(id, pw);
    if (!res.ok) {
      err.className = 'err on';
      err.textContent = res.reason === 'id' ? '등록되지 않은 아이디입니다.' : '비밀번호가 맞지 않습니다.';
      document.getElementById('upw').value = '';
      document.getElementById('upw').focus();
      return;
    }
    err.className = 'err';
    var btn = document.getElementById('btnLabel');
    btn.textContent = '로그인 중…';
    location.replace(next);
  });
})();
