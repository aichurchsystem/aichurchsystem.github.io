/* ============================================================
   성경 골든벨 — 참가자 휴대폰
   방 코드·QR로 들어와 이름을 넣고, 문제가 뜨면 보기를 고른다.
   ============================================================ */
(function () {
  'use strict';
  const { $, $$, esc, initial, toast } = GB;

  const P = {
    code: '', pid: '', player: null, room: null, players: [],
    chosen: null, hintUsed: {}, timer: null, offRoom: null, offPlayer: null, offPlayers: null,
    submitting: false, shownIdx: -1
  };

  const screens = ['scrEnter', 'scrLobby', 'scrQuiz', 'scrWait', 'scrFb', 'scrResult', 'scrClosed'];
  function show(id) {
    screens.forEach(s => { $('#' + s).hidden = s !== id; });
    window.scrollTo(0, 0);
  }

  function setTop() {
    $('#topRoom').innerHTML = P.code ? `방 코드 <b>${esc(P.code)}</b>` : '';
  }

  /* ---------- 입장 ---------- */
  async function doJoin() {
    const code = ($('#inCode').value || '').replace(/\D/g, '');
    const name = ($('#inName').value || '').trim();
    const msg = $('#enterMsg');
    msg.textContent = '';
    if (code.length !== 6) { msg.textContent = '방 코드 6자리를 입력해 주세요'; return; }
    if (!name) { msg.textContent = '이름을 입력해 주세요'; return; }
    $('#btnJoin').disabled = true;
    try {
      const room = await GB.Sync.getRoom(code);
      if (!room) { msg.textContent = '방을 찾을 수 없습니다. 코드를 확인해 주세요'; return; }
      if (room.state === 'closed') { msg.textContent = '이미 끝난 방입니다'; return; }
      P.code = code;
      const p = await GB.Sync.join(code, name);
      P.pid = p.id; P.player = p;
      GB.me.set(code, p.id);
      try { localStorage.setItem('gb.name', name); } catch (e) { }
      if (p.name !== name) toast(`같은 이름이 있어 '${p.name}'으로 입장했습니다`);
      const u = new URL(location.href); u.searchParams.set('c', code); history.replaceState(null, '', u);
      attach();
    } catch (e) {
      msg.textContent = '입장하지 못했습니다: ' + (e.message || e);
    } finally {
      $('#btnJoin').disabled = false;
    }
  }
  $('#btnJoin').onclick = doJoin;
  $('#inCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('#inName').focus(); });
  $('#inName').addEventListener('keydown', e => { if (e.key === 'Enter') doJoin(); });

  /* ---------- 연결 ---------- */
  function attach() {
    detach();
    GB.Sync.watchConnection();
    P.offRoom = GB.Sync.watchRoom(P.code, room => {
      P.room = room;
      if (!room) { show('scrClosed'); return; }
      if (P.room && P.room.qIndex !== P.shownIdx) { P.chosen = null; }
      render();
    });
    P.offPlayer = GB.Sync.watchPlayer(P.code, P.pid, p => {
      P.player = p;
      if (!p) { show('scrClosed'); return; }
      render();
    });
    P.offPlayers = GB.Sync.watchPlayers(P.code, list => {
      P.players = list;
      if (P.room && P.room.state === 'quiz' && P.player && P.player.answers && P.player.answers[P.room.qIndex]) {
        $('#waitAnswered').textContent = `${answered(P.room.qIndex)}/${P.players.length}`;
      }
      if (P.room && P.room.state === 'result') renderResult();
    });
  }
  function detach() {
    [P.offRoom, P.offPlayer, P.offPlayers].forEach(f => f && f());
    P.offRoom = P.offPlayer = P.offPlayers = null;
  }

  const answered = idx => P.players.filter(p => p.answers && p.answers[idx]).length;
  const myRank = () => {
    const list = P.players.slice().sort((a, b) => (b.score || 0) - (a.score || 0));
    const i = list.findIndex(x => x.id === P.pid);
    return i < 0 ? null : i + 1;
  };

  /* ---------- 화면 결정 ---------- */
  function render() {
    if (!P.room || !P.player) { show('scrEnter'); return; }
    setTop();
    const R = P.room, p = P.player;
    if (R.state === 'closed') { show('scrClosed'); stopTimer(); return; }
    if (R.state === 'lobby') { stopTimer(); renderLobby(); show('scrLobby'); return; }
    if (R.state === 'quiz') { renderQuiz(); return; }
    if (R.state === 'feedback') { stopTimer(); renderFeedback(); show('scrFb'); return; }
    if (R.state === 'result') { stopTimer(); renderResult(); show('scrResult'); return; }
  }

  function renderLobby() {
    $('#lobbyName').textContent = P.player.name;
    $('#lobbyCode').textContent = P.code;
    $('#lobbyCount').textContent = P.players.length;
  }

  /* ---------- 문제 ---------- */
  function renderQuiz() {
    const R = P.room, p = P.player, i = R.qIndex, q = (R.questions || [])[i];
    if (!q) { show('scrWait'); return; }
    P.shownIdx = i;
    const mine = p.answers && p.answers[i];
    if (mine) {
      renderWait(mine, q);
      return;
    }
    const left = Math.max(0, Math.ceil(((R.qStartedAt || 0) + R.time * 1000 - Date.now()) / 1000));
    $('#qLabel').textContent = `${i + 1}번 문제 · ${q.book || q.unit || ''}`;
    $('#qText').textContent = q.q;
    const used = !!P.hintUsed[i];
    const hintLine = $('#qHint');
    if (hintLine) hintLine.remove();
    $('#hintText').textContent = '';
    $('#btnHint').style.display = (R.hint && !used) ? 'block' : 'none';
    if (used) {
      const p2 = document.createElement('div');
      p2.id = 'qHint';
      p2.className = 'p-hintline';
      const at = q.o[q.a] || '';
      p2.innerHTML = `초성 힌트 <b>${esc(initial(at.slice(0, 12)))}${at.length > 12 ? ' …' : ''}</b> · −2점`;
      $('#qOpts').after(p2);
    }
    $('#quizMsg').textContent = '';
    $('#qOpts').innerHTML = q.o.map((o, k) =>
      `<button data-k="${k}" class="${P.chosen === k ? 'on' : ''}"><i>${k + 1}</i><span>${esc(o)}</span></button>`).join('');
    $$('#qOpts button').forEach(b => b.onclick = () => {
      if (left <= 0 || P.submitting) return;
      if (left <= 0) return;
      P.chosen = +b.dataset.k;
      $$('#qOpts button').forEach(x => x.classList.toggle('on', +x.dataset.k === P.chosen));
      $('#btnSubmit').hidden = false;
      $('#quizMsg').textContent = '';
    });
    $('#btnSubmit').hidden = P.chosen == null;
    $('#btnSubmit').onclick = submitAnswer;
    if (left <= 0) {
      $('#quizMsg').textContent = '응답 시간이 끝났습니다';
      $$('#qOpts button').forEach(b => b.disabled = true);
      $('#btnSubmit').hidden = true;
    }
    show('scrQuiz');
    startTimer();
  }

  function renderWait(mine, q) {
    stopTimer();
    $('#waitSub').textContent = mine.late ? '응답 시간이 지나 제출되었습니다' : '다른 참가자를 기다리는 중입니다 · 큰 화면을 봐 주세요';
    $('#waitAnswered').textContent = `${answered(P.room.qIndex)}/${P.players.length}`;
    $('#waitScore').textContent = P.player.score || 0;
    show('scrWait');
  }

  function startTimer() {
    stopTimer();
    const R = P.room;
    const endAt = (R.qStartedAt || 0) + R.time * 1000;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      $('#qTime').textContent = left;
      $('#qBar').style.width = `${Math.max(0, Math.min(100, (endAt - Date.now()) / (R.time * 1000) * 100))}%`;
      if (left <= 0) {
        stopTimer();
        if ($('#scrQuiz').hidden === false) {
          $('#quizMsg').textContent = '응답 시간이 끝났습니다 · 정답을 기다려 주세요';
          $$('#qOpts button').forEach(b => b.disabled = true);
          $('#btnSubmit').hidden = true;
        }
      }
    };
    tick();
    P.timer = setInterval(tick, 250);
  }
  function stopTimer() { if (P.timer) { clearInterval(P.timer); P.timer = null; } }

  async function submitAnswer() {
    if (P.submitting || P.chosen == null) return;
    const R = P.room, i = R.qIndex;
    const late = Date.now() > (R.qStartedAt || 0) + R.time * 1000 + 1200;
    if (late) { toast('응답 시간이 지났습니다'); return; }
    P.submitting = true;
    $('#btnSubmit').disabled = true;
    const prev = (P.player && P.player.answers) || {};
    const entry = { c: P.chosen, hint: !!P.hintUsed[i], t: Date.now() };
    // 바로 '제출 완료'로 넘겨 진행이 끊기지 않게 한다
    P.player = Object.assign({}, P.player, { answers: Object.assign({}, prev, { [i]: entry }) });
    renderWait(entry, R.questions[i]);
    try {
      const ok = await GB.Sync.answer(P.code, P.pid, i, P.chosen, !!P.hintUsed[i], prev);
      if (!ok) {
        toast('제출하지 못했습니다 · 전송을 다시 시도합니다', 'error');
        setTimeout(() => GB.Sync.answer(P.code, P.pid, i, P.chosen, !!P.hintUsed[i], prev), 1200);
      }
    } catch (e) {
      toast('제출하지 못했습니다 · 다시 눌러 주세요', 'error');
    } finally {
      P.submitting = false;
    }
  }

  $('#btnHint').onclick = () => {
    const R = P.room; if (!R) return;
    P.hintUsed[R.qIndex] = true;
    $('#btnHint').style.display = 'none';
    const q = R.questions[R.qIndex];
    const p2 = document.createElement('div');
    p2.id = 'qHint';
    p2.className = 'p-hintline';
    const at = q.o[q.a] || '';
    p2.innerHTML = `초성 힌트 <b>${esc(initial(at.slice(0, 12)))}${at.length > 12 ? ' …' : ''}</b> · −2점`;
    $('#qOpts').after(p2);
    toast('힌트를 사용했습니다 · 이번 문제는 −2점');
  };

  /* ---------- 정답 확인 ---------- */
  function renderFeedback() {
    const R = P.room, p = P.player, i = R.qIndex, q = (R.questions || [])[i];
    if (!q) { show('scrWait'); return; }
    const a = (p.answers && p.answers[i]) || null;
    const correct = !!(a && a.ok);
    $('#fbNo').textContent = `${i + 1}번 문제`;
    $('#fbMark').textContent = a ? (correct ? '정답입니다' : a.late ? '시간 초과' : '아쉽습니다') : '응답 없음';
    $('#fbMark').style.color = correct ? '#F0DDB0' : '#C2C7CE';
    $('#fbQ').textContent = q.q;
    $('#fbOpts').innerHTML = q.o.map((o, k) => {
      let cls = '';
      if (GB.isCorrect(q, k)) cls = 'ok';
      else if (a && a.c === k) cls = 'no';
      else cls = 'dim';
      return `<button disabled class="${cls}"><i>${k + 1}</i><span>${esc(o)}</span></button>`;
    }).join('');
    $('#fbLine').innerHTML = correct
      ? `정답 <b>+10점</b>${a && a.hint ? ' · 힌트 −2점' : ''}`
      : a ? `내가 고른 답은 ${a.c + 1}번 · 정답은 <b>${esc(GB.answerLabel(q))}</b>` : `정답에 응답하지 않았습니다`;
    $('#fbScore').textContent = p.score || 0;
    $('#fbRank').textContent = myRank() ? myRank() + '위' : '—';
    $('#fbMsg').textContent = q.e || '';
  }

  /* ---------- 결과 ---------- */
  function renderResult() {
    const R = P.room, p = P.player;
    const list = P.players.slice().sort((a, b) => (b.score || 0) - (a.score || 0) || (b.correct || 0) - (a.correct || 0));
    const rank = myRank();
    $('#resTitle').textContent = rank === 1 ? '우승을 축하합니다!' : rank && rank <= 3 ? `${rank}등입니다!` : '수고하셨습니다';
    $('#resSub').innerHTML = `${esc(p.name)}님 · ${R.count}문항 중 <b>${p.correct || 0}문항</b> 정답`;
    $('#resRank').textContent = rank ? rank + '위' : '—';
    $('#resScore').textContent = p.score || 0;
    $('#resCorrect').textContent = p.correct || 0;
    $('#resList').innerHTML = list.slice(0, 7).map((x, i) =>
      `<li class="${x.id === P.pid ? 'me' : ''}"><span class="r">${i + 1}</span><span class="nm">${esc(x.name)}</span><span class="sc">${x.score || 0}</span></li>`).join('');
  }

  /* ---------- 시작 ---------- */
  async function boot() {
    GB.Sync.init();
    const params = new URLSearchParams(location.search);
    const code = (params.get('c') || '').replace(/\D/g, '');
    let name = '';
    try { name = localStorage.getItem('gb.name') || ''; } catch (e) { }
    $('#inCode').value = code;
    $('#inName').value = name;

    if (!code) { show('scrEnter'); if (name) $('#inCode').focus(); else $('#inCode').focus(); return; }

    P.code = code;
    setTop();
    const pid = GB.me.get(code);
    if (pid) {
      const p = (await GB.Sync.getPlayers(code)).find(x => x.id === pid);
      if (p) {
        P.pid = pid; P.player = p;
        attach();
        return;
      }
    }
    // 코드만 있고 이 기기 기록이 없으면 이름만 받는다
    const room = await GB.Sync.getRoom(code);
    if (!room) { show('scrEnter'); $('#enterMsg').textContent = '방을 찾을 수 없습니다'; return; }
    if (room.state === 'closed') { show('scrClosed'); return; }
    show('scrEnter');
    $('#inName').focus();
  }
  /* 다른 앱을 다녀와도 화면을 다시 맞춘다 */
  document.addEventListener('visibilitychange', () => { if (!document.hidden && P.room && P.player) render(); });
  document.addEventListener('DOMContentLoaded', boot);
})();
