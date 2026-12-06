/* ============================================================
   성경 골든벨 — 진행자 화면
   방 만들기 → 참가자 입장 → 문제 → 정답 → 결과, 그리고 관리자
   ============================================================ */
(function () {
  'use strict';
  const { $, $$, esc, initial, newCode, toast } = GB;

  const H = {
    screen: 2,
    code: '',
    room: null,
    players: [],
    offRoom: null,
    offPlayers: null,
    timer: null,
    remaining: 0,
    revealing: false,
    prevRank: {},
    lastDist: null,
    settings: {
      title: '수요 성경퀴즈',
      subjects: ['sg_ot', 'sg_nt', 'const', 'theo', 'hist', 'gen'],
      units: [],
      picks: [],
      level: '전체',
      target: 'c',
      count: 10,
      time: 20,
      hint: true
    },
    rangeOpen: new Set(['sg_ot']),
    adminPage: 1,
    adminFilter: 'all',
    adminSearch: ''
  };
  window.H = H;

  /* ---------- 화면 ---------- */
  const fit = () => {
    const st = $('.stage.on');
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    document.documentElement.style.setProperty('--s', s);
    if (st) st.style.setProperty('--s', s);
  };
  const show = n => {
    H.screen = n;
    $$('.stage').forEach(el => el.classList.toggle('on', +el.dataset.screen === n));
    fit();
    if (n === 2) renderSetup();
    if (n === 8) renderRange();
    if (n === 3) renderLobby();
    if (n === 4) renderQuiz();
    if (n === 5) renderFeedback();
    if (n === 6) renderResult();
    if (n === 9) renderAdmin();
  };
  addEventListener('resize', fit);

  /* ---------- 설정 저장 ---------- */
  const SKEY = 'gb.settings.v1';
  const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(H.settings)); } catch (e) { } };
  const loadSettings = () => {
    try {
      const s = JSON.parse(localStorage.getItem(SKEY) || 'null');
      if (s && s.subjects) H.settings = Object.assign(H.settings, s, { picks: s.picks || [], units: s.units || [] });
    } catch (e) { }
  };

  /* ---------- 설정 화면 ---------- */
  function poolCount() {
    const s = H.settings;
    return GB.Bank.filter({ subjects: s.subjects, units: s.units, level: s.level, target: s.target, ids: s.picks }).length;
  }

  function renderSetup() {
    $('#roomName').value = H.settings.title;
    $('#todayLabel').textContent = new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });

    const counts = GB.Bank.countBy();
    $('#subjChips').innerHTML = GB.Bank.state.subjects.map(s =>
      `<button class="chip ${H.settings.subjects.includes(s.k) ? 'on' : ''}" data-subj="${s.k}">${esc(s.short)}<small>${counts[s.k] || 0}문항</small></button>`
    ).join('');
    $$('#subjChips .chip').forEach(b => b.onclick = () => {
      const k = b.dataset.subj;
      const arr = H.settings.subjects;
      const i = arr.indexOf(k);
      if (i >= 0) { if (arr.length === 1) { toast('과목은 하나 이상 골라야 합니다'); return; } arr.splice(i, 1); }
      else arr.push(k);
      // 지운 과목의 단원은 함께 정리
      H.settings.units = H.settings.units.filter(u => GB.Bank.all().some(q => q.s === k ? false : q.u === u && arr.includes(q.s)));
      H.settings.picks = H.settings.picks.filter(id => { const q = GB.Bank.all().find(x => x.id === id); return q && arr.includes(q.s); });
      saveSettings(); renderSetup();
    });

    $('#targetChips').innerHTML = GB.TKEY.map(k =>
      `<button class="chip ${H.settings.target === k ? 'on' : ''}" data-tgt="${k}">${GB.TLABEL[k]}<small>${k === 'c' ? '공통' : k === 'y' ? '청년' : k === 't' ? '청소년' : '어린이'} 문제</small></button>`
    ).join('');
    $$('#targetChips .chip').forEach(b => b.onclick = () => { H.settings.target = b.dataset.tgt; saveSettings(); renderSetup(); });

    $('#diffChips').innerHTML = ['전체', '상', '중', '하'].map(d =>
      `<button class="chip ${H.settings.level === d ? 'on' : ''}" data-lv="${d}">${d === '전체' ? '전체' : GB.LVLABEL[d]}<small>${d === '전체' ? '모든 난이도' : d}</small></button>`
    ).join('');
    $$('#diffChips .chip').forEach(b => b.onclick = () => { H.settings.level = b.dataset.lv; saveSettings(); renderSetup(); });

    $('#countChips').innerHTML = [10, 20, 30, 50].map(n =>
      `<button class="chip num ${H.settings.count === n ? 'on' : ''}" data-n="${n}">${n}문항</button>`).join('');
    $$('#countChips .chip').forEach(b => b.onclick = () => { H.settings.count = +b.dataset.n; saveSettings(); renderSetup(); });

    $('#timeChips').innerHTML = [10, 20, 30, 60].map(n =>
      `<button class="chip num ${H.settings.time === n ? 'on' : ''}" data-n="${n}">${n}초</button>`).join('');
    $$('#timeChips .chip').forEach(b => b.onclick = () => { H.settings.time = +b.dataset.n; saveSettings(); renderSetup(); });

    $('#hintToggle .sw').setAttribute('aria-checked', String(H.settings.hint));

    // 범위 요약
    const subjNames = H.settings.subjects.map(k => GB.Bank.subjectShort(k));
    const sum = $('#rangeSummary');
    if (H.settings.picks.length) sum.textContent = `직접 고른 ${H.settings.picks.length}문항`;
    else if (H.settings.units.length) sum.textContent = H.settings.units.slice(0, 3).join(' · ') + (H.settings.units.length > 3 ? ` 외 ${H.settings.units.length - 3}` : '');
    else if (H.settings.subjects.length === GB.Bank.state.subjects.length) sum.textContent = '6과목 전체';
    else sum.textContent = subjNames.join(' · ');
    const pool = poolCount();
    const take = H.settings.picks.length ? Math.min(H.settings.picks.length, H.settings.picks.length) : H.settings.count;
    $('#rangeCount').textContent = `${pool}문항`;
    $('#condCount').textContent = pool;
    $('#condPick').textContent = take;
    $('#condList').innerHTML = [
      H.settings.target === 'c' ? '전교인 공통' : GB.TLABEL[H.settings.target] + ' + 공통',
      H.settings.subjects.length === GB.Bank.state.subjects.length ? '6과목 전체' : subjNames.join(' · '),
      `난이도 ${H.settings.level === '전체' ? '전체' : GB.LVLABEL[H.settings.level]}`,
      `힌트 ${H.settings.hint ? '허용 (−2점)' : '없음'}`
    ].map(x => `<li>${esc(x)}</li>`).join('');

    if (!H.code) H.code = newCode();
    $('#codePreview').textContent = H.code;
    GB.qr($('#qrPreview'), GB.playURL(H.code), 140);
    $('#setupJoin').textContent = `${H.players.length}명 접속`;
    $('#loading').hidden = true;
  }

  /* ---------- 범위 화면 ---------- */
  let rangeTab = 'subject';
  const allUnits = () => H.settings.subjects.reduce((a, sk) => a.concat(GB.Bank.units(sk).map(u => u.name)), []);
  function renderRange() {
    $$('[data-range-tab]').forEach(b => b.classList.toggle('on', b.dataset.rangeTab === rangeTab));
    $('#tree').hidden = rangeTab !== 'subject';
    $('#pickPane').hidden = rangeTab !== 'pick';

    if (rangeTab === 'subject') {
      const s = H.settings;
      const html = s.subjects.map(k => {
        const units = GB.Bank.units(k);
        const sel = units.filter(u => !s.units.length || s.units.includes(u.name));
        const n = GB.Bank.filter({ subjects: [k], units: s.units, level: s.level, target: s.target }).length;
        const open = H.rangeOpen.has(k);
        const allOn = sel.length === units.length;
        const rows = units.map(u => {
          const on = !s.units.length || s.units.includes(u.name);
          return `<button class="brow ${on ? 'on' : ''}" data-unit="${esc(u.name)}" data-s="${k}">
            <span class="bx"><svg><use href="#i-check"/></svg></span>${esc(u.name)}<em>· ${u.n}</em></button>`;
        }).join('');
        return `<div class="tgroup">
          <div class="trow test ${allOn ? 'on' : (sel.length ? 'part' : '')} ${open ? 'open' : ''}" data-s="${k}">
            <span class="tbox" data-select="1"><svg><use href="#i-check"/></svg></span>
            <b data-select="1">${esc(GB.Bank.subjectLabel(k))}</b>
            <span class="tmeta">${units.length}단원 · ${n}문항</span>
            <span class="tcount">${sel.length}/${units.length}</span>
            <span class="ttoggle" data-open="1">${open ? '접기' : '펼치기'} <svg><use href="#i-down"/></svg></span>
          </div>
          <div class="tbooks ${open ? 'open' : ''}">${rows}</div>
        </div>`;
      }).join('');
      $('#tree').innerHTML = `<button class="trow top on"><span class="tbox"><svg><use href="#i-check"/></svg></span><b>${s.subjects.length === GB.Bank.state.subjects.length ? '6과목 전체' : '선택한 과목'}</b><span class="tmeta">${poolCount()}문항</span><span class="tstate">선택됨</span></button>` + html;

      $$('#tree [data-unit]').forEach(b => b.onclick = () => {
        const name = b.dataset.unit;
        const allUnitsOf = () => H.settings.subjects.reduce((a, sk) => a.concat(GB.Bank.units(sk).map(u => u.name)), []);
        let cur = H.settings.units.length ? H.settings.units.slice() : allUnitsOf();
        if (cur.includes(name)) cur = cur.filter(u => u !== name); else cur.push(name);
        // 전체 단원이 선택되면 '전체'로 되돌린다
        const allSelected = H.settings.subjects.every(sk => GB.Bank.units(sk).every(u => cur.includes(u.name)));
        H.settings.units = allSelected ? [] : cur;
        saveSettings(); renderRange();
      });
      $$('#tree .trow.test').forEach(row => {
        const k = row.dataset.s;
        row.querySelectorAll('[data-select]').forEach(el => el.onclick = e => {
          e.stopPropagation();
          const units = GB.Bank.units(k).map(u => u.name);
          let cur = H.settings.units.length ? H.settings.units.slice() : allUnits();
          const allOn = units.every(u => cur.includes(u));
          cur = allOn ? cur.filter(u => !units.includes(u)) : Array.from(new Set(cur.concat(units)));
          const allSelected = H.settings.subjects.every(sk => GB.Bank.units(sk).every(u => cur.includes(u.name)));
          H.settings.units = allSelected ? [] : cur;
          saveSettings(); renderRange();
        });
        row.querySelectorAll('[data-open]').forEach(el => el.onclick = e => {
          e.stopPropagation();
          if (H.rangeOpen.has(k)) H.rangeOpen.delete(k); else H.rangeOpen.add(k);
          renderRange();
        });
      });
    } else {
      renderPick();
    }

    const sel = H.settings;
    const n = GB.Bank.filter({ subjects: sel.subjects, units: sel.units, level: sel.level, target: sel.target, ids: sel.picks }).length;
    $('#selSummary').textContent = sel.picks.length ? `직접 고른 ${sel.picks.length}문항`
      : sel.units.length ? sel.units.slice(0, 2).join(' · ') + (sel.units.length > 2 ? ` 외 ${sel.units.length - 2}단원` : '')
        : sel.subjects.length === GB.Bank.state.subjects.length ? '6과목 전체' : sel.subjects.map(k => GB.Bank.subjectShort(k)).join(' · ');
    $('#selChips').innerHTML = (sel.picks.length
      ? [`직접 선택 ${sel.picks.length}문항`]
      : sel.units.length ? sel.units.slice(0, 6) : sel.subjects.map(k => GB.Bank.subjectLabel(k))
    ).map(t => `<span class="c">${esc(t)}</span>`).join('');
    $('#selCount').textContent = n;
    const need = sel.picks.length ? sel.picks.length : sel.count;
    const short = n < need;
    $('#rangeWarn').hidden = !short;
    if (short) $('#rangeWarn').querySelector('b').textContent = `문항이 부족합니다 (${n}문항 / ${need}문항 필요)`;
    $('#selNote').textContent = sel.picks.length ? '직접 고른 문항으로 출제합니다'
      : `${GB.TLABEL[sel.target]} 기준 · ${short ? '문항이 모자랍니다' : `${sel.count}문항을 낼 수 있습니다`}`;
    $('#selTargets').innerHTML = GB.Bank.state.subjects.map(s => {
      const c = GB.Bank.filter({ subjects: [s.k], units: sel.units, level: sel.level, target: sel.target }).length;
      return `<div><span>${esc(s.short)}</span><b class="${c ? '' : 'zero'}">${c}</b></div>`;
    }).join('');
    $('#pickCount').textContent = `${sel.picks.length}문항 선택`;
  }

  function renderPick() {
    const q = ($('#pickSearch').value || '').trim();
    const list = GB.Bank.filter({ subjects: H.settings.subjects, units: H.settings.units, level: H.settings.level, target: H.settings.target })
      .filter(x => !q || (x.q + ' ' + x.u + ' ' + (x.r || '')).includes(q));
    $('#qpick').innerHTML = list.slice(0, 300).map(x => `
      <button class="qp ${H.settings.picks.includes(x.id) ? 'on' : ''}" data-id="${x.id}">
        <span class="bx"><svg><use href="#i-check"/></svg></span>
        <span class="t">${esc(x.u)}</span>
        <span class="t">${esc(x.q)}</span>
        <span class="lv">${x.lv}</span>
      </button>`).join('') || '<p class="who-empty">조건에 맞는 문항이 없습니다</p>';
    $$('#qpick .qp').forEach(b => b.onclick = () => {
      const id = b.dataset.id;
      const i = H.settings.picks.indexOf(id);
      if (i >= 0) H.settings.picks.splice(i, 1); else H.settings.picks.push(id);
      saveSettings(); renderRange();
    });
  }
  $('#pickSearch').addEventListener('input', () => renderPick());
  $('#pickClear').onclick = () => { H.settings.picks = []; saveSettings(); renderRange(); };
  $$('[data-range-tab]').forEach(b => b.onclick = () => { rangeTab = b.dataset.rangeTab; renderRange(); });

  $('#selAll').onclick = () => { H.settings.units = []; H.settings.picks = []; saveSettings(); renderRange(); };
  $('#selNone').onclick = () => { H.settings.picks = []; H.settings.units = GB.Bank.all().map(q => q.u); saveSettings(); renderRange(); };
  $('#rangeBack').onclick = () => show(2);
  $('#rangeBtn').onclick = () => show(8);
  $('#applyRange').onclick = () => { show(2); toast('출제 범위를 적용했습니다'); };
  $('#hintToggle').onclick = () => {
    H.settings.hint = !H.settings.hint;
    $('#hintToggle .sw').setAttribute('aria-checked', String(H.settings.hint));
    saveSettings(); renderSetup();
  };
  $('#roomName').addEventListener('input', e => { H.settings.title = e.target.value.slice(0, 24) || '성경 골든벨'; saveSettings(); });

  /* ---------- 방 열기 ---------- */
  async function makeRoom() {
    if (poolCount() < 1) { toast('출제할 문항이 없습니다. 과목·범위를 넓혀 주세요', 'error'); show(8); return; }
    const s = H.settings;
    const need = s.picks.length ? s.picks.length : s.count;
    if (poolCount() < need) { toast(`문항이 ${poolCount()}개뿐입니다. ${need}문항을 낼 수 없습니다`, 'error'); return; }

    $('#loading').hidden = false;
    try {
      const questions = GB.Bank.draw({ subjects: s.subjects, units: s.units, level: s.level, target: s.target, ids: s.picks, count: need });
      let code = H.code || newCode(), tries = 0, room = null;
      while (!room && tries < 8) {
        const candidate = {
          code: code,
          title: s.title,
          createdAt: Date.now(),
          state: 'lobby',
          qIndex: 0,
          count: questions.length,
          time: s.time,
          hint: s.hint,
          target: s.target,
          level: s.level,
          subjects: s.subjects,
          units: s.units,
          picks: s.picks,
          questions: questions,
          startedAt: 0,
          qStartedAt: 0,
          revealedAt: 0,
          stats: null,
          dist: null
        };
        try { await GB.Sync.createRoom(code, candidate); room = candidate; }
        catch (e) {
          if (String(e.message || e).indexOf('room-exists') < 0) throw e;
          code = newCode(); tries++;
        }
      }
      if (!room) throw new Error('빈 방 코드를 찾지 못했습니다. 다시 시도해 주세요');
      H.code = code; H.room = room;
      try { const u = new URL(location.href); u.searchParams.set('c', code); history.replaceState(null, '', u); } catch (e) { }
      GB.recent.add({ code, title: room.title, when: Date.now(), n: questions.length, t: s.target });
      attach();
      show(3);
      toast(`방 ${code} 을 열었습니다`);
    } catch (e) {
      console.error(e);
      toast('방을 열지 못했습니다: ' + (e.message || e), 'error');
    } finally {
      $('#loading').hidden = true;
    }
  }
  $('#makeRoom').onclick = makeRoom;
  $('#openAdmin').onclick = () => show(9);
  $('#admToSetup').onclick = () => show(2);

  /* ---------- 구독 ---------- */
  function attach() {
    if (H.offRoom) { H.offRoom(); H.offRoom = null; }
    if (H.offPlayers) { H.offPlayers(); H.offPlayers = null; }
    if (!H.code) return;
    H.offRoom = GB.Sync.watchRoom(H.code, room => {
      if (!room) {
        if (H.screen !== 2 && H.screen !== 9) { toast('방이 닫혔습니다'); show(2); }
        return;
      }
      const prev = H.room;
      H.room = room;
      // 다른 창/새로고침에서 상태가 바뀐 경우 따라간다
      if (!prev || prev.state !== room.state || prev.qIndex !== room.qIndex) followState(prev, room);
      else if (H.screen === 5) renderFeedbackLive();
    }, () => toast('실시간 연결이 끊겼습니다. 새로고침하면 이어집니다', 'error'));

    H.offPlayers = GB.Sync.watchPlayers(H.code, players => {
      H.players = players;
      if (H.screen === 3) renderLobby();
      if (H.screen === 4) renderQuizLive();
      if (H.screen === 5) renderFeedbackLive();
      if (H.screen === 6) renderResult();
      if (H.screen === 2) $('#setupJoin').textContent = `${players.length}명 접속`;
    });
  }

  function followState(prev, room) {
    if (room.state === 'quiz') { show(4); return; }
    if (room.state === 'feedback') { show(5); return; }
    if (room.state === 'result') { show(6); return; }
    if (room.state === 'lobby') { show(3); return; }
    if (room.state === 'closed') { show(2); return; }
  }

  /* ---------- 대기 화면 ---------- */
  const digits = code => String(code).split('').map(d => `<span>${d}</span>`).join('');
  function renderLobby() {
    if (!H.room) return;
    $('#lobbyTitle').textContent = H.room.title;
    $('#lobbyCode').textContent = H.code;
    $('#lobbyCode2').textContent = H.code;
    $('#bigCode').innerHTML = digits(H.code);
    $('#lobbyLink').textContent = 'aichurchsystem.github.io/goldenbell';
    GB.qr($('#lobbyQR'), GB.playURL(H.code), 200);
    $('#joinCount').textContent = H.players.length;
    $('#whoGrid').innerHTML = H.players.length
      ? H.players.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)).map(p =>
        `<span class="w joined"><i>${esc((p.name || '?')[0])}</i>${esc(p.name)}</span>`).join('')
      : '<p class="who-empty">아직 접속한 참가자가 없습니다 · QR을 찍게 해 주세요</p>';
  }

  async function startGame() {
    if (!H.room) return;
    await GB.Sync.updateRoom(H.code, { state: 'quiz', qIndex: 0, qStartedAt: Date.now(), startedAt: Date.now(), stats: null, dist: null });
    toast(`게임을 시작합니다 · ${H.players.length}명 참가`);
  }
  $('#startGame').onclick = startGame;
  $('#openBoard').onclick = openBoard;
  $('#openBoard2').onclick = openBoard;
  function openBoard() {
    if (!H.code) return;
    const w = screen.availWidth, h = screen.availHeight;
    window.open('board.html?c=' + H.code, 'gbBoard', `width=${Math.round(w * .8)},height=${Math.round(w * .8 * 9 / 16)},left=40,top=40`);
    toast('전광판 창을 띄웠습니다 · 교회 스크린으로 옮기세요');
  }
  $('#closeRoom').onclick = async () => {
    if (!confirm('방을 닫을까요? 참가자 화면이 종료됩니다. 다시 열 수 있습니다.')) return;
    await GB.Sync.updateRoom(H.code, { state: 'closed', prevState: H.room.state || 'lobby' });
    toast('방을 닫았습니다 · 최근 방에서 다시 열 수 있습니다');
    show(2);
  };

  /* ---------- 문제 화면 ---------- */
  const curQ = () => (H.room && H.room.questions[H.room.qIndex]) || null;
  const answeredOf = idx => H.players.filter(p => p.answers && p.answers[idx]);

  function renderQuiz() {
    const q = curQ(); if (!q) return;
    const R = H.room;
    $('#quizTitle').textContent = R.title;
    $('#quizCode').textContent = H.code;
    $('#qProg').textContent = `${R.qIndex + 1} / ${R.count} 문제`;
    $('#qBadge').textContent = `${q.u} · ${GB.LVLABEL[q.lv] || '보통'}`;
    $('#qNo').textContent = `${R.qIndex + 1}번 문제`;
    $('#qText').textContent = q.q;
    $('#qBar').style.width = `${(R.qIndex + 1) / R.count * 100}%`;
    $('#qLeft').textContent = `${R.count - R.qIndex - 1}문제 남음`;
    $('#qOptions').innerHTML = q.o.map((o, i) =>
      `<button class="opt" data-i="${i}"><i>${i + 1}</i><span>${esc(o)}</span><span class="cnt" data-cnt="${i}"></span></button>`).join('');
    const hintEl = $('#hintChip');
    hintEl.style.display = (R.hint ? 'inline-flex' : 'none');
    const ansText = q.o[q.a] || '';
    $('#hintText').textContent = R.hint ? initial(ansText.slice(0, 12)) + (ansText.length > 12 ? ' …' : '') : '';
    $('#timeLimitLabel').textContent = `제한 시간 ${R.time}초`;
    startTimer();
    renderQuizLive();
  }

  function renderQuizLive() {
    const R = H.room, q = curQ(); if (!R || !q || H.screen !== 4) return;
    const ans = answeredOf(R.qIndex);
    $('#answerCount').innerHTML = `${ans.length}<small>/${H.players.length}</small>`;
    $('#quizAnswered').textContent = `${ans.length}/${H.players.length}`;
    $('#aliveCount').innerHTML = `${H.players.length}<small>명</small>`;
    // 보기별 응답 수
    const counts = [0, 0, 0, 0];
    ans.forEach(p => { const a = p.answers[R.qIndex]; if (a && a.c >= 0) counts[a.c]++; });
    $$('#qOptions [data-cnt]').forEach(el => { el.textContent = counts[+el.dataset.cnt] ? `${counts[+el.dataset.cnt]}명` : ''; });
    renderRank('#rankLive', 6);
  }

  function renderRank(sel, n) {
    const list = H.players.slice().sort((a, b) => (b.score || 0) - (a.score || 0) || (b.correct || 0) - (a.correct || 0)).slice(0, n || 8);
    const el = $(sel); if (!el) return;
    el.innerHTML = list.length ? list.map((p, i) =>
      `<li class="${p.id === GB.me.get(H.code) ? 'me' : ''}"><span class="r">${i + 1}</span><span class="nm">${esc(p.name)}</span><span class="sc">${p.score || 0}</span></li>`
    ).join('') : '<li style="border:0;color:var(--muted-2);height:auto;padding:14px 0">참가자를 기다리는 중입니다</li>';
  }

  function startTimer() {
    stopTimer();
    const R = H.room;
    const endAt = (R.qStartedAt || Date.now()) + R.time * 1000;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      H.remaining = left;
      const t = $('#timeNum'), ring = $('#ringFg');
      if (t) t.textContent = left;
      if (ring) ring.style.strokeDashoffset = 553 * (1 - left / R.time);
      $('#ring').classList.toggle('warn', left <= 5);
      if (left <= 0) {
        stopTimer();
        if (H.screen === 4 && !H.revealing) reveal(true);
      }
    };
    tick();
    H.timer = setInterval(tick, 250);
  }
  function stopTimer() { if (H.timer) { clearInterval(H.timer); H.timer = null; } }

  /* ---------- 정답 공개 ---------- */
  async function reveal(auto) {
    const R = H.room, q = curQ();
    if (!R || !q || H.revealing || R.state !== 'quiz') return;
    H.revealing = true;
    stopTimer();
    try {
      await new Promise(r => setTimeout(r, 700)); // 방금 누른 응답이 도착할 여유
      const players = await GB.Sync.getPlayers(H.code);
      const deadline = (R.qStartedAt || 0) + R.time * 1000 + 1500;
      const dist = [0, 0, 0, 0];
      let ok = 0, no = 0;
      const updates = [];
      players.forEach(p => {
        const a = p.answers && p.answers[R.qIndex];
        let correct = 0, late = false;
        if (a) {
          late = a.t > deadline;
          if (!late && a.c === q.a) { correct = 1; ok++; dist[a.c]++; } else { no++; if (a.c >= 0) dist[a.c]++; }
        } else {
          no++;
        }
        updates.push({
          id: p.id,
          data: {
            score: (p.score || 0) + (correct ? 10 - (a && a.hint ? 2 : 0) : 0),
            correct: (p.correct || 0) + correct,
            hint: (p.hint || 0) + (a && a.hint ? 1 : 0),
            answers: Object.assign({}, p.answers, { [R.qIndex]: Object.assign({}, a, { ok: correct ? true : false, late }) })
          }
        });
      });
      await GB.Sync.writePlayers(H.code, updates);
      const total = players.length || 0;
      const stats = { ok, no, pct: total ? Math.round(ok / total * 100) : 0, total };
      await GB.Sync.updateRoom(H.code, { state: 'feedback', revealedAt: Date.now(), dist, stats });
      H.players = await GB.Sync.getPlayers(H.code);
      show(5);
    } catch (e) {
      console.error(e);
      toast('정답 처리를 저장하지 못했습니다: ' + (e.message || e), 'error');
    } finally {
      H.revealing = false;
    }
  }
  $('#revealBtn').onclick = () => reveal(false);
  $('#skipBtn').onclick = () => nextQuestion(true);

  async function nextQuestion(skip) {
    const R = H.room; if (!R) return;
    const next = R.qIndex + 1;
    if (next >= R.count) {
      await GB.Sync.updateRoom(H.code, { state: 'result' });
      show(6);
      return;
    }
    await GB.Sync.updateRoom(H.code, { state: 'quiz', qIndex: next, qStartedAt: Date.now(), stats: null, dist: null });
    show(4);
  }
  $('#nextBtn').onclick = () => {
    if (!H.room) return;
    if (H.room.qIndex + 1 >= H.room.count) { GB.Sync.updateRoom(H.code, { state: 'result' }); show(6); }
    else nextQuestion(false);
  };
  $('#resultBtn').onclick = () => { GB.Sync.updateRoom(H.code, { state: 'result' }); show(6); };

  /* ---------- 정답 화면 ---------- */
  function renderFeedback() {
    const R = H.room, q = curQ(); if (!R || !q) return;
    $('#fbTitleBrand').textContent = R.title;
    $('#fbCode').textContent = H.code;
    $('#fProg').textContent = `${R.qIndex + 1} / ${R.count} 문제`;
    $('#fBadge').textContent = `${q.u} · ${GB.LVLABEL[q.lv] || '보통'}`;
    $('#fbAnswerNo').textContent = q.a + 1;
    $('#fbQuestion').textContent = q.q;
    $('#fbRef').textContent = q.r || '';
    $('#fbExplain').textContent = q.e || '';
    $('#fbOptions').innerHTML = q.o.map((o, i) => {
      const cls = i === q.a ? 'opt correct' : 'opt dim';
      return `<button class="${cls}"><i>${i + 1}</i><span>${esc(o)}</span><svg class="tick"><use href="#i-check"/></svg></button>`;
    }).join('');
    const d = R.dist || [0, 0, 0, 0];
    const sum = d.reduce((a, b) => a + b, 0) || 1;
    $('#fbDist').innerHTML = q.o.map((o, i) =>
      `<div class="drow ${i === q.a ? 'correct' : ''}"><span>${i + 1} ${esc(o)}</span><div class="track"><i style="width:${Math.round(d[i] / sum * 100)}%"></i></div><span class="n">${d[i]}명</span></div>`).join('');
    renderFeedbackLive();
  }
  function renderFeedbackLive() {
    const R = H.room; if (!R || H.screen !== 5) return;
    const st = R.stats || { ok: 0, no: 0, pct: 0 };
    $('#fbPct').textContent = st.pct;
    $('#fbOk').textContent = st.ok;
    $('#fbNo').textContent = st.no;
    $('#fbTitle').textContent = st.pct >= 70 ? '정답입니다' : st.pct >= 40 ? '절반이 넘게 맞혔습니다' : '어려운 문제였습니다';
    $('#fbSub').innerHTML = `정답은 <b>${(R.questions[R.qIndex].a + 1)}번 ${esc(R.questions[R.qIndex].o[R.questions[R.qIndex].a])}</b> · 정답 <b>${st.ok}명</b>`;
    renderRank('#rankFb', 7);
    $('#nextBtn').innerHTML = (R.qIndex + 1 >= R.count) ? '결과 보기 <kbd>Space</kbd>' : '다음 문제 <kbd>Space</kbd>';
  }

  /* ---------- 결과 ---------- */
  function sortedPlayers() {
    return H.players.slice().sort((a, b) => (b.score || 0) - (a.score || 0) || (b.correct || 0) - (a.correct || 0) || (a.joinedAt || 0) - (b.joinedAt || 0));
  }
  function renderResult() {
    const R = H.room; if (!R) return;
    const list = sortedPlayers();
    $('#resTitle').textContent = R.title;
    $('#resJoin').textContent = `${list.length}명 참가`;
    $('#resMeta').textContent = `${new Date(R.createdAt).toLocaleDateString('ko-KR')} · ${GB.TLABEL[R.target]} · ${R.count}문항`;
    const top = list.slice(0, 3);
    const order = [top[1], top[0], top[2]];
    const cls = ['p2', 'p1', 'p3'], medal = ['2', '1', '3'];
    $('#podium').innerHTML = order.map((p, i) => p ? `
      <div class="pod ${cls[i]}"><span class="medal">${medal[i]}</span><span class="rk">${medal[i]}위</span>
      <span class="nm">${esc(p.name)}</span><span class="sc">${p.score || 0}점</span>
      <span class="sub">${p.correct || 0} / ${R.count} 정답</span></div>` : `
      <div class="pod ${cls[i]} blank"><span class="rk">${medal[i]}위</span><span class="nm">—</span></div>`).join('');

    $('#resTable').innerHTML = `<div class="trow2 hd"><span>순위</span><span>이름</span><span>정답</span><span>점수</span><span>힌트</span></div>` +
      list.map((p, i) => `<div class="trow2"><span class="r">${i + 1}</span><span class="nm">${esc(p.name)}</span>
        <span class="ok">${p.correct || 0} / ${R.count}</span><span class="sc">${p.score || 0}</span>
        <span class="hint">${p.hint ? p.hint + '회' : '—'}</span></div>`).join('') ||
      '<p class="who-empty">참가자가 없습니다</p>';

    const answeredTotal = list.length * R.count;
    const correctTotal = list.reduce((a, p) => a + (p.correct || 0), 0);
    const rate = answeredTotal ? Math.round(correctTotal / answeredTotal * 100) : 0;
    $('#ratePct').textContent = rate;
    const best = list.length ? Math.max.apply(null, list.map(p => p.correct || 0)) : 0;
    $('#rateStats').innerHTML = `
      <div><span>참가</span><b>${list.length}<small>명</small></b></div>
      <div><span>최고</span><b>${best}<small>/${R.count}</small></b></div>
      <div><span>평균 정답</span><b>${list.length ? (correctTotal / list.length).toFixed(1) : 0}<small>/${R.count}</small></b></div>`;
    $('#resTableMeta').textContent = `${list.length}명 · 정답률 ${rate}%`;

    // 많이 틀린 문제
    const wrong = R.questions.map((q, i) => {
      const wrongN = list.filter(p => { const a = p.answers && p.answers[i]; return !a || a.c !== q.a; }).length;
      return { q: q.q, n: wrongN };
    }).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
    const maxN = wrong.length ? wrong[0].n : 1;
    $('#wrongList').innerHTML = wrong.length ? wrong.map(x =>
      `<div class="wr"><div style="flex:1"><div style="display:flex;gap:10px"><span class="q">${esc(x.q)}</span><span class="n">${x.n}명 오답</span></div>
      <div class="bar"><i style="width:${Math.round(x.n / maxN * 100)}%"></i></div></div></div>`).join('')
      : '<p class="who-empty">모두 맞혔습니다</p>';
    $('#wrongMeta').textContent = `${list.length}명 기준`;
  }

  function saveResult() {
    const R = H.room; if (!R) return;
    const rows = [['순위', '이름', '정답수', '점수', '힌트', '참가시각']];
    sortedPlayers().forEach((p, i) => rows.push([i + 1, p.name, p.correct || 0, p.score || 0, p.hint || 0, new Date(p.joinedAt || 0).toLocaleString('ko-KR')]));
    rows.push([]);
    rows.push(['문제', '단원', '난이도', '정답', '정답률']);
    R.questions.forEach((q, i) => {
      const ok = H.players.filter(p => p.answers && p.answers[i] && p.answers[i].ok).length;
      rows.push([q.q, q.u, q.lv, `${q.a + 1}번 ${q.o[q.a]}`, H.players.length ? Math.round(ok / H.players.length * 100) + '%' : '-']);
    });
    GB.downloadCSV(`성경골든벨-결과-${H.code}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    toast('결과를 엑셀(CSV)로 저장했습니다');
  }
  $('#saveBtn').onclick = saveResult;
  $('#saveBtn2').onclick = saveResult;
  $('#againBtn').onclick = () => { H.room = null; H.code = newCode(); show(2); };

  /* ---------- 관리자 ---------- */
  function renderAdmin() {
    const sel = $('#fSubject');
    if (!sel.options.length) sel.innerHTML = GB.Bank.state.subjects.map(s => `<option value="${s.k}">${esc(s.label)}</option>`).join('');
    const total = GB.Bank.all().length;
    $('#bankTotal').textContent = `${total}문항`;
    $('#bankFilters').innerHTML = [['all', '전체', total]].concat(
      GB.Bank.state.subjects.map(s => [s.k, s.short, GB.Bank.all().filter(q => q.s === s.k).length])
    ).concat([['custom', '직접 등록', GB.Bank.state.custom.length]]).map(([k, label, n]) =>
      `<button class="bf ${H.adminFilter === k ? 'on' : ''}" data-f="${k}">${esc(label)}<b>${n}</b></button>`).join('');
    $$('#bankFilters .bf').forEach(b => b.onclick = () => { H.adminFilter = b.dataset.f; H.adminPage = 1; renderAdmin(); });

    const q = H.adminSearch.trim();
    let list = GB.Bank.all().filter(x =>
      (H.adminFilter === 'all' || (H.adminFilter === 'custom' ? x.custom : x.s === H.adminFilter)) &&
      (!q || (x.q + ' ' + x.u + ' ' + (x.r || '')).includes(q)));
    const per = 20, pages = Math.max(1, Math.ceil(list.length / per));
    H.adminPage = Math.min(H.adminPage, pages);
    const page = list.slice((H.adminPage - 1) * per, H.adminPage * per);
    $('#bankTable').innerHTML = `<div class="qrow hd"><span>번호</span><span>과목</span><span>범위</span><span>난이도</span><span>문제</span><span>출처</span><span></span></div>` +
      page.map(x => `<div class="qrow ${x.custom ? 'custom' : ''}">
        <span class="no">${x.custom ? 'NEW' : esc(x.id.replace(/^[a-z]+/, ''))}</span>
        <span><span class="tg c">${esc(GB.Bank.subjectShort(x.s))}</span></span>
        <span class="bk">${esc(x.u)}</span>
        <span class="df">${esc(x.lv)}</span>
        <span class="qq" title="${esc(x.q)}">${esc(x.q)}</span>
        <span class="src">${esc((x.src || '').slice(0, 14))}</span>
        <span class="row-acts">${x.custom ? `<button data-del="${x.id}" class="del"><svg><use href="#i-trash"/></svg></button>` : ''}</span>
      </div>`).join('') || '<p class="who-empty">조건에 맞는 문항이 없습니다</p>';
    $('#bankFoot').textContent = `${list.length}문항 중 ${Math.min((H.adminPage - 1) * per + 1, list.length)}–${Math.min(H.adminPage * per, list.length)}`;
    $('#bankPage').textContent = H.adminPage;
    $$('#bankTable [data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('이 문항을 지울까요?')) return;
      const id = b.dataset.del;
      const next = GB.Bank.state.custom.filter(x => x.id !== id);
      GB.Bank.saveLocal(next);
      try { await GB.Sync.saveCustom(next); } catch (e) { }
      GB.Bank.state.custom = next;
      toast('문항을 지웠습니다'); renderAdmin();
    });
    $('#bankPage').parentElement.querySelectorAll('i')[0].onclick = () => { if (H.adminPage > 1) { H.adminPage--; renderAdmin(); } };
    $('#bankPage').parentElement.querySelectorAll('i')[1].onclick = () => { if (H.adminPage < pages) { H.adminPage++; renderAdmin(); } };
  }
  $('#bankSearch').addEventListener('input', e => { H.adminSearch = e.target.value; H.adminPage = 1; renderAdmin(); });

  async function addQuestion() {
    const s = $('#fSubject').value;
    const q = $('#fQ').value.trim();
    const o = ['#fO1', '#fO2', '#fO3', '#fO4'].map(x => $(x).value.trim());
    const a = +$('#fAnswer').value;
    const u = $('#fUnit').value.trim() || '직접 등록';
    if (!q) { toast('문제를 입력해 주세요', 'error'); return; }
    if (o.some(x => !x)) { toast('보기 4개를 모두 입력해 주세요', 'error'); return; }
    const item = {
      id: 'cus' + Date.now().toString(36), s, u, lv: $('#fLevel').value, q, o, a,
      e: $('#fExplain').value.trim(), r: $('#fRef').value.trim(), src: '직접 등록', tgt: 'c'
    };
    const next = GB.Bank.state.custom.concat([item]);
    try {
      GB.Bank.saveLocal(next);
      try { await GB.Sync.saveCustom(next); } catch (e) { console.warn(e); }
      GB.Bank.state.custom = next;
      let inRoom = false;
      if (H.room && H.room.state === 'lobby') {
        const qs = H.room.questions.concat([GB.shuffleOptions(item)]);
        await GB.Sync.updateRoom(H.code, { questions: qs, count: qs.length });
        inRoom = true;
      }
      toast(inRoom ? '문항을 저장했습니다 · 지금 방에 바로 더했습니다' : '문항을 저장했습니다 · 다음 방부터 출제 대상입니다');
      $('#adminSaved').textContent = `방금 저장: ${q.slice(0, 18)}…`;
      ['#fQ', '#fO1', '#fO2', '#fO3', '#fO4', '#fExplain', '#fRef'].forEach(x => $(x).value = '');
      renderAdmin();
    } catch (e) {
      toast('저장하지 못했습니다: ' + (e.message || e), 'error');
    }
  }
  $('#addQ').onclick = addQuestion;
  $('#clearForm').onclick = () => ['#fQ', '#fO1', '#fO2', '#fO3', '#fO4', '#fExplain', '#fRef', '#fUnit'].forEach(x => $(x).value = '');
  document.addEventListener('keydown', e => {
    if (H.screen === 9 && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addQuestion(); }
  });

  /* CSV 업로드 */
  $('#csvUpload').onclick = () => $('#csvFile').click();
  $('#csvFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    const text = await f.text();
    const rows = parseCSV(text);
    if (!rows.length) { toast('읽을 수 있는 줄이 없습니다', 'error'); return; }
    let added = 0;
    const next = GB.Bank.state.custom.slice();
    rows.forEach(r => {
      if (!r || r.length < 10) return;
      if (/번호|문제/.test(r[0]) && /대상|과목/.test(r[1])) return; // 머리글
      const subj = GB.Bank.state.subjects.find(s => s.label === r[1] || s.short === r[1] || s.k === r[1]);
      const o = [r[5], r[6], r[7], r[8]].map(x => (x || '').trim());
      const aNum = parseInt(r[9], 10);
      if (!subj || !r[4] || o.some(x => !x) || !(aNum >= 1 && aNum <= 4)) return;
      next.push({ id: 'cus' + Date.now().toString(36) + added, s: subj.k, u: r[2] || 'CSV', lv: r[3] || '중', q: r[4], o, a: aNum - 1, e: r[10] || '', r: r[11] || '', src: 'CSV 등록', tgt: 'c' });
      added++;
    });
    if (!added) { toast('형식에 맞는 줄이 없습니다', 'error'); return; }
    await GB.Sync.saveCustom(next);
    GB.Bank.state.custom = next;
    toast(`${added}문항을 더했습니다`);
    renderAdmin();
    e.target.value = '';
  });
  function parseCSV(text) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else {
        if (c === '"') q = true;
        else if (c === ',') { row.push(cur); cur = ''; }
        else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
        else if (c === '\r') { }
        else cur += c;
      }
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim()));
  }

  /* ---------- 키보드 ---------- */
  document.addEventListener('keydown', e => {
    const k = e.key;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
      if (k === 'Enter' && H.screen === 2 && e.target.id === 'roomName') { e.preventDefault(); makeRoom(); }
      return;
    }
    if (k === 'F5') { if (H.screen === 3) { e.preventDefault(); startGame(); } return; }
    if (k === 'Enter') {
      e.preventDefault();
      if (H.screen === 2) makeRoom();
      else if (H.screen === 3) startGame();
      else if (H.screen === 4) reveal(false);
      else if (H.screen === 5) $('#nextBtn').click();
      else if (H.screen === 8) { show(2); }
      return;
    }
    if (k === ' ' || k === 'Spacebar') {
      e.preventDefault();
      if (H.screen === 4) nextQuestion(true);
      else if (H.screen === 5) $('#nextBtn').click();
      return;
    }
    if (k === 'f' || k === 'F') { openBoard(); return; }
    if (k === 's' || k === 'S') { if (H.screen === 6) saveResult(); return; }
    if (k === 'r' || k === 'R') { if (H.screen === 6) { H.room = null; H.code = newCode(); show(2); } return; }
    if (k === 'Escape') {
      if (H.screen === 9) show(2);
      else if (H.screen === 8) show(2);
      else if (H.screen === 3) show(2);
      else if (H.screen === 4 || H.screen === 5) {
        if (confirm('진행을 멈추고 방을 닫을까요? 참가자 화면이 종료됩니다.')) {
          if (H.code) GB.Sync.updateRoom(H.code, { state: 'closed', prevState: H.room ? H.room.state : 'lobby' });
          show(2);
        }
      }
      else if (H.screen === 6) location.href = 'index.html';
      return;
    }
  });

  /* 오래된 방 정리 — 이 기기에서 만든 지 7일이 지난 방은 지운다 */
  async function cleanupOld() {
    try {
      const week = 7 * 24 * 3600 * 1000, now = Date.now();
      const list = GB.recent.list();
      const keep = [];
      for (const r of list) {
        if (now - (r.when || 0) > week) {
          try { if (await GB.Sync.getRoom(r.code)) await GB.Sync.deleteRoom(r.code); } catch (e) { }
        } else keep.push(r);
      }
      if (keep.length !== list.length) localStorage.setItem('gb.recent.v1', JSON.stringify(keep));
    } catch (e) { }
  }

  /* ---------- 시작 ---------- */
  async function boot() {
    loadSettings();
    GB.Sync.init();
    GB.Sync.watchConnection();
    const params = new URLSearchParams(location.search);
    cleanupOld();
    await GB.Bank.load();
    $('#loading').hidden = true;
    if (GB.Bank.state.error) toast('문제 은행을 불러오지 못했습니다: ' + GB.Bank.state.error, 'error');

    const code = params.get('c');
    if (code) {
      const room = await GB.Sync.getRoom(code);
      if (room) {
        if (room.state === 'closed') {
          if (!confirm('닫힌 방(' + code + ')입니다. 다시 열까요?')) { show(2); return; }
          await GB.Sync.updateRoom(code, { state: room.prevState || 'lobby' });
          room.state = room.prevState || 'lobby';
        }
        H.code = code; H.room = room;
        H.settings.title = room.title;
        attach();
        followState(null, room);
        if (room.state === 'lobby') show(3);
      } else {
        toast('방 ' + code + ' 을 찾을 수 없습니다');
        show(2);
      }
    } else {
      show(params.get('admin') === '1' ? 9 : 2);
    }
  }
  document.addEventListener('DOMContentLoaded', boot);
})();
