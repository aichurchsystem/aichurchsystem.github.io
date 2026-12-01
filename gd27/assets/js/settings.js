/* 설정 — 계정·QR·데이터 관리 */
(function () {
  'use strict';
  var ev = Store.cur();
  function $(id) { return document.getElementById(id); }

  UI.shell('settings');
  if (!Store.session()) return;

  function render() {
    ev = Store.cur();
    var c = Store.counts(ev);
    $('evLabel').textContent = ev.name;
    $('acctId').textContent = Store.session() ? Store.session().user : '—';
    $('siteUrl').textContent = Store.baseUrl().replace(/^https?:\/\//, '');
    $('staffUrl').textContent = (Store.baseUrl() + 'staff.html').replace(/^https?:\/\//, '');
    $('secretState').textContent = '발급됨 · ' + (ev.passSecret || '').slice(-4);

    var floors = ev.floors || [];
    $('settingSummary').innerHTML =
      '<div class="arow"><span class="k">객실</span><span class="v">' + floors.length + '개 층 · ' + c.rooms + '실 · ' + c.capacity + '석</span>' +
      '<a class="btn sm" href="p6.html" style="margin-left:auto;text-decoration:none">수정</a></div>' +
      '<div class="arow"><span class="k">조 편성</span><span class="v">' + Store.teams(ev).length + '조 · 조당 ' + ((ev.teamRule && ev.teamRule.size) || 8) + '명</span>' +
      '<a class="btn sm" href="teams.html" style="margin-left:auto;text-decoration:none">보기</a></div>' +
      '<div class="arow"><span class="k">배부 품목</span><span class="v">' + (ev.gifts || []).length + '종 · ' + (ev.giftEnabled ? '사용' : '사용 안 함') + '</span>' +
      '<a class="btn sm" href="p6.html" style="margin-left:auto;text-decoration:none">수정</a></div>' +
      '<p class="fnote" style="line-height:1.5">' + (ev.gifts || []).map(function (g) { return UI.esc(g.name) + ' ' + (g.qty || ''); }).join(' · ') + '</p>';

    $('sumMeta').textContent = ev.status;
    $('summary').innerHTML =
      '<div class="r"><b>신청</b><span class="n">' + c.total + '명</span></div>' +
      '<div class="r"><b>출석</b><span class="n">' + c.attended + '명 (' + c.rate + '%)</span></div>' +
      '<div class="r"><b>객실 배정</b><span class="n">' + c.roomed + '명 · 미배정 ' + c.unassigned + '</span></div>' +
      '<div class="r"><b>배부</b><span class="n">' + c.gifted + '명</span></div>' +
      '<div class="r"><b>카드키</b><span class="n">' + c.keyed + '명</span></div>' +
      '<div class="r"><b>기간·장소</b><span class="n">' + UI.esc(ev.period || '') + ' · ' + UI.esc(ev.place || '') + '</span></div>' +
      '<div class="r"><b>파기 예약</b><span class="n">' + (ev.disposeAt || '없음') + '</span></div>';
  }

  $('copyUrl').onclick = function () {
    copy(Store.baseUrl());
  };
  $('copyStaff').onclick = function () {
    copy(Store.baseUrl() + 'staff.html');
  };
  function copy(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { UI.toast('주소를 복사했습니다', 'ok'); });
    else UI.toast(text, 'ok');
  }

  $('pwBtn').onclick = function () {
    var body = '<div class="fgrid two" style="padding:0">' +
      '<div class="f"><label>현재 비밀번호</label><input class="fin" type="password" id="pwCur"></div>' +
      '<div class="f"><label>새 비밀번호 (4자 이상)</label><input class="fin" type="password" id="pwNew"></div></div>' +
      '<div class="fgrid two" style="padding:12px 0 0"><div class="f"><label>새 비밀번호 확인</label><input class="fin" type="password" id="pwNew2"></div></div>' +
      '<div class="statusline" id="pwMsg" style="display:none"></div>';
    var m = UI.modal({
      title: '비밀번호 변경', body: body,
      footer: '<button class="btn" data-close>취소</button><button class="btn lime2" id="pwSave">변경</button>'
    });
    m.footer.querySelector('[data-close]').onclick = m.close;
    m.footer.querySelector('#pwSave').onclick = function () {
      var msg = $('pwMsg');
      if ($('pwNew').value !== $('pwNew2').value) {
        msg.style.display = ''; msg.className = 'statusline'; msg.textContent = '새 비밀번호가 서로 다릅니다.'; return;
      }
      var res = Store.setPassword($('pwCur').value, $('pwNew').value);
      if (!res.ok) {
        msg.style.display = ''; msg.className = 'statusline';
        msg.textContent = res.reason === 'wrong' ? '현재 비밀번호가 맞지 않습니다.' : '새 비밀번호는 4자 이상으로 정해 주세요.';
        return;
      }
      m.close();
      UI.toast('비밀번호를 변경했습니다', 'ok');
    };
  };

  $('regenBtn').onclick = function () {
    UI.confirm('개인 QR 패스의 서명 키를 새로 발급합니다.<br>이미 저장된 QR 패스는 다시 발급해야 인식됩니다.', { ok: '재발급', danger: true }).then(function (ok) {
      if (!ok) return;
      Store.regenSecret();
      render();
      UI.toast('개인 QR 서명을 재발급했습니다', 'ok');
    });
  };

  $('logoutBtn').onclick = function () {
    UI.confirm('로그아웃하시겠습니까?', { ok: '로그아웃' }).then(function (ok) {
      if (!ok) return;
      Store.logout();
      location.href = 'staff.html';
    });
  };

  $('backupBtn').onclick = function () {
    var data = Store.backup();
    UI.download('자동접수_백업_' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '.json',
      JSON.stringify(data, null, 1), 'application/json');
    UI.toast('백업 파일을 내려받았습니다', 'ok');
  };

  $('restoreBtn').onclick = function () { $('restoreFile').click(); };
  $('restoreFile').onchange = function () {
    var f = this.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var obj = JSON.parse(String(r.result));
        UI.confirm('백업 파일의 데이터로 복원합니다.<br>지금 이 브라우저의 내용은 덮어써집니다.', { ok: '복원', danger: true }).then(function (ok) {
          if (!ok) return;
          if (Store.restore(obj)) { UI.toast('복원했습니다', 'ok'); location.reload(); }
          else UI.toast('백업 파일 형식이 아닙니다', 'warn');
        });
      } catch (e) { UI.toast('백업 파일을 읽지 못했습니다', 'warn'); }
    };
    r.readAsText(f, 'utf-8');
    this.value = '';
  };

  $('resetEventBtn').onclick = function () {
    UI.confirm('<b>' + UI.esc(ev.name) + '</b>의 입력 내용을 샘플 데이터로 되돌립니다.<br>출석·배부·카드키 기록이 모두 사라집니다.', { ok: '이 행사 초기화', danger: true }).then(function (ok) {
      if (!ok) return;
      Store.resetEvent();
      render();
      UI.toast('행사를 초기화했습니다', 'ok');
    });
  };

  $('resetAllBtn').onclick = function () {
    UI.confirm('모든 행사와 기록을 처음 샘플 상태로 되돌립니다.<br><b>이 브라우저의 입력 내용이 모두 사라지고 로그아웃됩니다.</b><br>진행할까요?', { ok: '전체 초기화', danger: true, title: '전체 초기화' }).then(function (ok) {
      if (!ok) return;
      Store.resetToSeed();
      location.href = 'staff.html';
    });
  };

  document.addEventListener('store:change', render);
  render();
})();
