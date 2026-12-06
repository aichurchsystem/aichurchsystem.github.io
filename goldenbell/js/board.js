/* ============================================================
   성경 골든벨 — 전광판(교회 스크린)
   진행자 화면과 같은 방을 구독해 문제·정답·순위를 그대로 보여준다.
   ============================================================ */
(function () {
  'use strict';
  const { $, esc } = GB;
  const B = { code: '', room: null, players: [], timer: null };

  const fit = () => {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    document.querySelector('.stage').style.setProperty('--s', s);
  };
  addEventListener('resize', fit);

  function showBlock(id) {
    ['bLobby', 'bQuiz', 'bFb', 'bResult'].forEach(x => { $('#' + x).hidden = x !== id; });
    $('#bHead').style.visibility = id === 'bLobby' || id === 'bResult' ? 'hidden' : 'visible';
  }

  function render() {
    const R = B.room;
    if (!R) { $('#bStatus').textContent = '방을 찾을 수 없습니다'; return; }
    $('#bCode').textContent = B.code;
    $('#bJoin').innerHTML = `${B.players.length}<small>명</small>`;
    const i = R.qIndex || 0;
    const answered = B.players.filter(p => p.answers && p.answers[i]).length;
    $('#bAnswered').innerHTML = `${answered}<small>명</small>`;
    $('#bStatus').textContent = R.state === 'quiz' ? '답을 고르세요' : R.state === 'feedback' ? '정답 공개' : '성경 골든벨';

    if (R.state === 'lobby') {
      showBlock('bLobby');
      $('#bLobbyTitle').textContent = R.title;
      $('#bBigCode').textContent = B.code;
      $('#bLobbySub').textContent = `${B.players.length}명 접속 · 곧 시작합니다`;
      $('#bLink').textContent = 'aichurchsystem.github.io/goldenbell';
      GB.qr($('#bQR'), GB.playURL(B.code), 300);
      return;
    }
    if (R.state === 'result') {
      showBlock('bResult');
      const list = B.players.slice().sort((a, b) => (b.score || 0) - (a.score || 0));
      $('#bResultJoin').textContent = list.length;
      const tot = list.length * R.count, ok = list.reduce((a, p) => a + (p.correct || 0), 0);
      $('#bResultRate').textContent = (tot ? Math.round(ok / tot * 100) : 0) + '%';
      $('#bResultList').innerHTML = list.slice(0, 8).map((p, k) =>
        `<li><span class="r">${k + 1}</span><span>${esc(p.name)}</span><span class="sc">${p.score || 0}</span></li>`).join('');
      return;
    }

    const q = R.questions[i];
    if (!q) return;
    $('#bNo').textContent = `${i + 1}번 문제`;
    $('#bRange').textContent = `${q.book || q.unit || ''} · ${GB.LVLABEL[q.lv] || '보통'}`;
    $('#bProg').style.width = `${(i + 1) / R.count * 100}%`;
    $('#bCount').textContent = `${i + 1} / ${R.count}`;

    if (R.state === 'quiz') {
      showBlock('bQuiz');
      $('#bQ').innerHTML = esc(q.q).replace(/\n/g, '<br>');
      $('#bOpts').innerHTML = q.o.map((o, k) => `<div class="b-opt"><i>${k + 1}</i>${esc(o)}</div>`).join('');
      $('#bOk').textContent = answered;
      $('#bLink').textContent = 'aichurchsystem.github.io/goldenbell';
      GB.qr($('#bQR2'), GB.playURL(B.code), 96);
      startTimer();
      return;
    }

    if (R.state === 'feedback') {
      stopTimer();
      showBlock('bFb');
      $('#bFbQ').textContent = q.q;
      $('#bFbOpts').innerHTML = q.o.map((o, k) =>
        `<div class="b-opt ${k === q.a ? 'correct' : 'dim'}"><i>${k + 1}</i>${esc(o)}</div>`).join('');
      $('#bExplain').innerHTML = `<b>${esc(q.r || '')}</b> · ${esc(q.e || '')}`;
      const st = R.stats || { pct: 0 };
      $('#bFbPct').innerHTML = `${st.pct}<span style="font-size:40px">%</span>`;
      GB.qr($('#bQR3'), GB.playURL(B.code), 96);
      $('#bLink2').textContent = 'aichurchsystem.github.io/goldenbell';
      $('#bRank').innerHTML = B.players.slice().sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 5)
        .map((p, k) => `<li><span class="r">${k + 1}</span><span>${esc(p.name)}</span><span class="sc">${p.score || 0}</span></li>`).join('');
    }
  }

  function startTimer() {
    stopTimer();
    const R = B.room;
    const endAt = (R.qStartedAt || 0) + R.time * 1000;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      $('#bTime').textContent = left;
      $('#bRing').style.strokeDashoffset = 666 * (1 - left / R.time);
      if (left <= 0) stopTimer();
    };
    tick();
    B.timer = setInterval(tick, 250);
  }
  function stopTimer() { if (B.timer) { clearInterval(B.timer); B.timer = null; } }

  async function boot() {
    GB.Sync.init();
    GB.Sync.watchConnection();
    const code = (new URLSearchParams(location.search).get('c') || '').replace(/\D/g, '');
    B.code = code;
    fit();
    if (!code) { $('#bStatus').textContent = '방 코드가 없습니다'; return; }
    GB.Sync.watchRoom(code, r => {
      B.room = r;
      if (!r) { showBlock('bLobby'); $('#bBigCode').textContent = '----'; $('#bStatus').textContent = '방이 닫혔습니다'; return; }
      render();
    });
    GB.Sync.watchPlayers(code, list => { B.players = list; render(); });
  }
  document.addEventListener('DOMContentLoaded', boot);
})();
