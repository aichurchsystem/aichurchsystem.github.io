/* ============================================================
   성경 골든벨 — 진행자 화면
   방 만들기 → 참가자 입장 → 문제 → 정답 → 결과, 그리고 문제 관리
   주제(성경 구약/신약·헌법·조직신학·교회사·일반상식)와
   성경책(창세기 … 이사야 … 요한계시록) 단위로 범위를 고른다.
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
    settings: {
      title: '수요 성경퀴즈',
      topics: ['sg_ot', 'sg_nt', 'const', 'theo', 'hist', 'gen'],
      books: [],
      units: [],
      off: false,
      picks: [],
      level: '전체',
      target: 'c',
      count: 10,
      time: 20,
      hint: true
    },
    rangeOpen: new Set(['sg_ot']),
    rangeTab: 'subject',
    editing: '',
    adminPage: 1,
    adminFilter: 'all',
    adminSearch: '',
    adminSel: new Set()
  };
  window.H = H;

  /* ---------- 화면 ---------- */
  /* 1920×1080 축소(노트북)와 반응형 배치(태블릿)를 js/fit.js 가 함께 맡는다 */
  const fit = () => { if (GB.fit) GB.fit(); };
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
    if (n === 10) renderBrand();
  };
  addEventListener('resize', fit);

  /* ---------- 설정 저장 ---------- */
  const SKEY = 'gb.settings.v2';
  const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(H.settings)); } catch (e) { } };
  const loadSettings = () => {
    try {
      const s = JSON.parse(localStorage.getItem(SKEY) || 'null');
      if (s) H.settings = Object.assign(H.settings, s, { picks: s.picks || [], books: s.books || [], units: s.units || [] });
    } catch (e) { }
    // 예전(subjects) 설정을 주제로 옮긴다
    try {
      const old = JSON.parse(localStorage.getItem('gb.settings.v1') || 'null');
      if (old && !localStorage.getItem(SKEY)) {
        H.settings = Object.assign(H.settings, old, { topics: old.subjects || H.settings.topics, books: [], units: old.units || [] });
      }
    } catch (e) { }
  };

  /* ---------- 설정 화면 ---------- */
  const poolFilter = () => ({ topics: H.settings.topics, books: H.settings.books, units: H.settings.units, off: H.settings.off, level: H.settings.level, target: H.settings.target, ids: H.settings.picks });
  const poolCount = () => GB.Bank.filter(poolFilter()).length;

  function summaryText() {
    const s = H.settings;
    if (s.picks.length) return `직접 고른 ${s.picks.length}문항`;
    if (s.off) return '선택 없음';
    const parts = [];
    s.topics.forEach(k => {
      if (GB.Bank.isBible(k)) {
        const books = GB.Bank.units(k);
        const sel = s.books.length ? books.filter(b => s.books.includes(b.name)) : books;
        const all = books.length && sel.length === books.length;
        parts.push(sel.length === 0 ? GB.Bank.topicShort(k) + ' 없음'
          : all ? GB.Bank.topicShort(k) : (sel.slice(0, 2).map(b => b.name).join(' · ') + (sel.length > 2 ? ` 외 ${sel.length - 2}권` : '')));
      } else {
        const us = GB.Bank.units(k);
        const sel = s.units.length ? us.filter(u => s.units.includes(u.name)) : us;
        const all = us.length && sel.length === us.length;
        parts.push(sel.length === 0 ? GB.Bank.topicShort(k) + ' 없음'
          : all ? GB.Bank.topicShort(k) : (sel.slice(0, 2).map(u => u.name).join(' · ') + (sel.length > 2 ? ` 외` : '')));
      }
    });
    if (s.topics.length === GB.Bank.state.topics.length && !s.books.length && !s.units.length) return '6주제 전체';
    return parts.join(' · ') || '선택 없음';
  }

  function renderSetup() {
    $('#roomName').value = H.settings.title;
    $('#todayLabel').textContent = new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });

    const counts = GB.Bank.countBy();
    $('#subjChips').innerHTML = GB.Bank.state.topics.map(t =>
      `<button class="chip ${H.settings.topics.includes(t.k) ? 'on' : ''}" data-topic="${t.k}">${esc(t.short)}<small>${counts[t.k] || 0}</small></button>`
    ).join('');
    $$('#subjChips .chip').forEach(b => b.onclick = () => {
      const k = b.dataset.topic, arr = H.settings.topics, i = arr.indexOf(k);
      if (i >= 0) { if (arr.length === 1) { toast('주제는 하나 이상 골라야 합니다'); return; } arr.splice(i, 1); }
      else arr.push(k);
      const unitsOf = GB.Bank.units(k).map(u => u.name);
      H.settings.units = H.settings.units.filter(u => unitsOf.indexOf(u) < 0 || arr.some(t => GB.Bank.units(t).some(x => x.name === u)));
      H.settings.books = H.settings.books.filter(b => arr.some(t => GB.Bank.isBible(t) && GB.Bank.units(t).some(x => x.name === b)));
      H.settings.picks = H.settings.picks.filter(id => { const q = GB.Bank.all().find(x => x.id === id); return q && arr.includes(q.topic); });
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

    const pool = poolCount();
    const take = H.settings.picks.length ? H.settings.picks.length : H.settings.count;
    $('#rangeSummary').textContent = summaryText();
    $('#rangeCount').textContent = `${pool}문항`;
    $('#condCount').textContent = pool;
    $('#condPick').textContent = take;
    $('#condList').innerHTML = [
      H.settings.target === 'c' ? '전교인 공통' : GB.TLABEL[H.settings.target] + ' + 공통',
      summaryText(),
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
  function renderRange() {
    $$('[data-range-tab]').forEach(b => b.classList.toggle('on', b.dataset.rangeTab === H.rangeTab));
    $('#tree').hidden = H.rangeTab !== 'subject';
    $('#pickPane').hidden = H.rangeTab !== 'pick';

    if (H.rangeTab === 'subject') {
      const s = H.settings;
      const html = s.topics.map(k => {
        const items = GB.Bank.units(k);
        const bible = GB.Bank.isBible(k);
        const chosen = s.off ? []
          : bible ? (s.books.length ? items.filter(x => s.books.includes(x.name)) : items)
            : (s.units.length ? items.filter(x => s.units.includes(x.name)) : items);
        const n = GB.Bank.filter({ topics: [k], books: s.books, units: s.units, off: s.off, level: s.level, target: s.target }).length;
        const totalN = GB.Bank.filter({ topics: [k], level: s.level, target: s.target }).length;
        const open = H.rangeOpen.has(k);
        const allOn = items.length && chosen.length === items.length;
        const rows = items.map(it => {
          const on = chosen.some(x => x.name === it.name);
          return `<button class="brow ${on ? 'on' : ''}" data-item="${esc(it.name)}" data-topic="${k}">
            <span class="bx"><svg><use href="#i-check"/></svg></span>${esc(it.name)}<em>· ${it.n}</em></button>`;
        }).join('');
        return `<div class="tgroup">
          <div class="trow test ${allOn ? 'on' : (chosen.length ? 'part' : '')} ${open ? 'open' : ''}" data-topic="${k}">
            <span class="tbox" data-select="1"><svg><use href="#i-check"/></svg></span>
            <b data-select="1">${esc(GB.Bank.topicLabel(k))}</b>
            <span class="tmeta">${items.length}${bible ? '권' : '단원'} · ${totalN}문항${n !== totalN ? ` (선택 ${n})` : ''}</span>
            <span class="tcount">${chosen.length}/${items.length}</span>
            <span class="ttoggle" data-open="1">${open ? '접기' : '펼치기'} <svg><use href="#i-down"/></svg></span>
          </div>
          <div class="tbooks ${open ? 'open' : ''}">${rows}</div>
        </div>`;
      }).join('');
      $('#tree').innerHTML = `<button class="trow top on"><span class="tbox"><svg><use href="#i-check"/></svg></span><b>${s.topics.length === GB.Bank.state.topics.length ? '6주제 전체' : '선택한 주제'}</b><span class="tmeta">${poolCount()}문항</span><span class="tstate">선택됨</span></button>` + html;

      const allBooks = () => s.topics.filter(k => GB.Bank.isBible(k)).reduce((a, k) => a.concat(GB.Bank.units(k).map(u => u.name)), []);
      const allUnits = () => s.topics.filter(k => !GB.Bank.isBible(k)).reduce((a, k) => a.concat(GB.Bank.units(k).map(u => u.name)), []);
      $$('#tree [data-item]').forEach(b => b.onclick = () => {
        const name = b.dataset.item, k = b.dataset.topic, bible = GB.Bank.isBible(k);
        const wasOff = H.settings.off;
        H.settings.off = false;
        let cur = bible
          ? (H.settings.books.length ? H.settings.books.slice() : (wasOff ? [] : allBooks()))
          : (H.settings.units.length ? H.settings.units.slice() : (wasOff ? [] : allUnits()));
        if (cur.includes(name)) cur = cur.filter(x => x !== name); else cur.push(name);
        const every = bible
          ? allBooks().every(x => cur.includes(x))
          : allUnits().every(x => cur.includes(x));
        if (bible) H.settings.books = every ? [] : cur;
        else H.settings.units = every ? [] : cur;
        saveSettings(); renderRange();
      });
      $$('#tree .trow.test').forEach(row => {
        const k = row.dataset.topic, bible = GB.Bank.isBible(k);
        row.querySelectorAll('[data-select]').forEach(el => el.onclick = e => {
          e.stopPropagation();
          const names = GB.Bank.units(k).map(u => u.name);
          const kindAll = bible
            ? H.settings.topics.filter(t => GB.Bank.isBible(t)).reduce((a, t) => a.concat(GB.Bank.units(t).map(u => u.name)), [])
            : H.settings.topics.filter(t => !GB.Bank.isBible(t)).reduce((a, t) => a.concat(GB.Bank.units(t).map(u => u.name)), []);
          H.settings.off = false;
          const base = bible ? H.settings.books : H.settings.units;
          let cur = base.length ? base.slice() : kindAll.slice();
          const allOn = names.every(x => cur.includes(x));
          cur = allOn ? cur.filter(x => names.indexOf(x) < 0) : Array.from(new Set(cur.concat(names)));
          const every = kindAll.every(x => cur.includes(x));
          if (bible) H.settings.books = every ? [] : cur;
          else H.settings.units = every ? [] : cur;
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
    const n = GB.Bank.filter({ topics: sel.topics, books: sel.books, units: sel.units, off: sel.off, level: sel.level, target: sel.target, ids: sel.picks }).length;
    $('#selSummary').textContent = summaryText();
    const chips = sel.picks.length ? [`직접 선택 ${sel.picks.length}문항`]
      : (sel.books.concat(sel.units)).length ? sel.books.concat(sel.units).slice(0, 6)
        : sel.topics.map(k => GB.Bank.topicLabel(k));
    $('#selChips').innerHTML = chips.map(t => `<span class="c">${esc(t)}</span>`).join('');
    $('#selCount').textContent = n;
    const need = sel.picks.length ? sel.picks.length : sel.count;
    const short = n < need;
    $('#rangeWarn').hidden = !short;
    if (short) $('#rangeWarn').querySelector('b').textContent = `문항이 부족합니다 (${n}문항 / ${need}문항 필요)`;
    $('#selNote').textContent = sel.picks.length ? '직접 고른 문항으로 출제합니다'
      : `${GB.TLABEL[sel.target]} 기준 · ${short ? '문항이 모자랍니다' : `${sel.count}문항을 낼 수 있습니다`}`;
    $('#selTargets').innerHTML = GB.Bank.state.topics.map(t => {
      const c = GB.Bank.filter({ topics: [t.k], books: sel.books, units: sel.units, off: sel.off, level: sel.level, target: sel.target }).length;
      return `<div><span>${esc(t.short)}</span><b class="${c ? '' : 'zero'}">${c}</b></div>`;
    }).join('');
    $('#pickCount').textContent = `${sel.picks.length}문항 선택`;
  }

  function renderPick() {
    const q = ($('#pickSearch').value || '').trim();
    const list = GB.Bank.filter({ topics: H.settings.topics, books: H.settings.books, units: H.settings.units, off: H.settings.off, level: H.settings.level, target: H.settings.target })
      .filter(x => !q || (x.q + ' ' + (x.book || '') + ' ' + (x.unit || '') + ' ' + (x.r || '')).includes(q));
    $('#qpick').innerHTML = list.slice(0, 300).map(x => `
      <button class="qp ${H.settings.picks.includes(x.id) ? 'on' : ''}" data-id="${x.id}">
        <span class="bx"><svg><use href="#i-check"/></svg></span>
        <span class="t">${esc(x.book || x.unit || '')}</span>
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
  $$('[data-range-tab]').forEach(b => b.onclick = () => { H.rangeTab = b.dataset.rangeTab; renderRange(); });

  $('#selAll').onclick = () => { H.settings.books = []; H.settings.units = []; H.settings.off = false; H.settings.picks = []; saveSettings(); renderRange(); };
  $('#selNone').onclick = () => {
    H.settings.picks = [];
    H.settings.books = [];
    H.settings.units = [];
    H.settings.off = true;
    saveSettings(); renderRange();
  };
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
      const questions = GB.Bank.draw({ topics: s.topics, books: s.books, units: s.units, off: s.off, level: s.level, target: s.target, ids: s.picks, count: need });
      let code = H.code || newCode(), tries = 0, room = null;
      const brand = GB.Brand ? GB.Brand.roomBrand() : null;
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
          topics: s.topics,
          books: s.books,
          units: s.units,
          picks: s.picks,
          questions: questions,
          startedAt: 0,
          qStartedAt: 0,
          revealedAt: 0,
          stats: null,
          dist: null,
          brand: brand,
          credit: !!(GB.Credit && GB.Credit.on)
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
  $('#openBrand').onclick = () => show(10);
  $('#admToSetup').onclick = () => show(2);
  $$('[data-adm-tab]').forEach(el => el.onclick = () => {
    const k = el.dataset.admTab;
    show(k === 'brand' ? 10 : k === 'setup' ? 2 : 9);
  });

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
      // 방 문서가 잠깐 일부만 도착해도 문제 목록을 잃지 않게 한다
      if (!room.questions && prev && prev.questions) room = Object.assign({}, room, { questions: prev.questions, count: prev.count || prev.questions.length });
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
    show(4);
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
  const curQ = () => { const qs = (H.room && H.room.questions) || []; return qs[H.room.qIndex] || null; };
  const answeredOf = idx => H.players.filter(p => p.answers && p.answers[idx]);

  function renderQuiz() {
    const q = curQ(); if (!q) { $('#qText').textContent = '문제를 불러오는 중입니다…'; return; }
    const R = H.room;
    $('#quizTitle').textContent = R.title;
    $('#quizCode').textContent = H.code;
    $('#qProg').textContent = `${R.qIndex + 1} / ${R.count} 문제`;
    $('#qBadge').textContent = `${q.book || q.unit || ''} · ${GB.LVLABEL[q.lv] || '보통'}`;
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
          if (!late && GB.isCorrect(q, a.c)) { correct = 1; ok++; dist[a.c]++; } else { no++; if (a.c >= 0) dist[a.c]++; }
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
    $('#fBadge').textContent = `${q.book || q.unit || ''} · ${GB.LVLABEL[q.lv] || '보통'}`;
    $('#fbAnswerNo').textContent = GB.corrects(q).map(i => i + 1).join('·');
    $('#fbQuestion').textContent = q.q;
    $('#fbRef').textContent = q.r || '';
    $('#fbExplain').textContent = q.e || '';
    $('#fbOptions').innerHTML = q.o.map((o, i) => {
      const cls = GB.isCorrect(q, i) ? 'opt correct' : 'opt dim';
      return `<button class="${cls}"><i>${i + 1}</i><span>${esc(o)}</span><svg class="tick"><use href="#i-check"/></svg></button>`;
    }).join('');
    const d = R.dist || [0, 0, 0, 0];
    const sum = d.reduce((a, b) => a + b, 0) || 1;
    $('#fbDist').innerHTML = q.o.map((o, i) =>
      `<div class="drow ${GB.isCorrect(q, i) ? 'correct' : ''}"><span>${i + 1} ${esc(o)}</span><div class="track"><i style="width:${Math.round(d[i] / sum * 100)}%"></i></div><span class="n">${d[i]}명</span></div>`).join('');
    renderFeedbackLive();
  }
  function renderFeedbackLive() {
    const R = H.room; if (!R || H.screen !== 5) return;
    const st = R.stats || { ok: 0, no: 0, pct: 0 };
    $('#fbPct').textContent = st.pct;
    $('#fbOk').textContent = st.ok;
    $('#fbNo').textContent = st.no;
    $('#fbTitle').textContent = st.pct >= 70 ? '정답입니다' : st.pct >= 40 ? '절반이 넘게 맞혔습니다' : '어려운 문제였습니다';
    const qq = R.questions[R.qIndex];
    const multi = GB.corrects(qq).length > 1;
    $('#fbSub').innerHTML = `${multi ? '정답은' : '정답은'} <b>${esc(GB.answerLabel(qq))}</b> · 정답 <b>${st.ok}명</b>`;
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
    const players = sortedPlayers();
    const list = H.players;
    const answeredTotal = list.length * R.count;
    const correctTotal = list.reduce((a, p) => a + (p.correct || 0), 0);
    const rate = answeredTotal ? Math.round(correctTotal / answeredTotal * 100) : 0;
    const best = list.length ? Math.max.apply(null, list.map(p => p.correct || 0)) : 0;
    const avg = list.length ? (correctTotal / list.length).toFixed(1) : '0';

    const playerRows = players.map((p, i) => [
      i + 1, p.name, p.correct || 0, p.score || 0, p.hint || 0, GB.stamp(p.joinedAt)
    ]);
    const questionRows = R.questions.map((q, i) => {
      const ok = list.filter(p => p.answers && p.answers[i] && p.answers[i].ok).length;
      return [
        i + 1, q.q, q.book || q.unit || '', q.lv || '중',
        `${q.a + 1}번 ${q.o[q.a]}`, ok, list.length,
        list.length ? Math.round(ok / list.length * 100) + '%' : '-'
      ];
    });

    GB.xlsx(`성경골든벨-결과-${H.code}-${new Date().toISOString().slice(0, 10)}.xlsx`, [
      {
        name: '참가자 결과',
        title: `성경 골든벨 결과 · 방 ${H.code}`,
        header: ['순위', '이름', '정답수', '점수', '힌트', '참가시각'],
        rows: playerRows,
        numColumns: [0, 2, 3, 4], dateColumns: [5],
        widths: [7, 16, 9, 9, 8, 20]
      },
      {
        name: '문제별 정답률',
        title: `출제 문항 ${R.questions.length}개 · 정답률 ${rate}%`,
        header: ['번호', '문제', '단원', '난이도', '정답', '정답자', '풀이 인원', '정답률'],
        rows: questionRows,
        numColumns: [0, 5, 6],
        widths: [6, 52, 16, 8, 24, 8, 9, 8]
      },
      {
        name: '요약',
        title: '성경 골든벨 결과 요약',
        header: ['항목', '값'],
        rows: [
          ['방 코드', H.code],
          ['주제', R.topicLabel || R.topic || ''],
          ['출제 문항', R.questions.length],
          ['참가자', list.length],
          ['평균 정답', avg],
          ['최고 정답', best],
          ['전체 정답률', rate + '%'],
          ['저장 시각', GB.stamp()]
        ],
        widths: [16, 26]
      }
    ]);
    toast('결과를 엑셀 파일(.xlsx)로 저장했습니다');
  }
  $('#saveBtn').onclick = saveResult;
  $('#saveBtn2').onclick = saveResult;
  $('#againBtn').onclick = () => { H.room = null; H.code = newCode(); show(2); };

  /* ---------- 문제 관리 ---------- */
  const A = { editing: '' };

  function topicSelectHtml() {
    return GB.Bank.state.topics.map(t => `<option value="${t.k}">${esc(t.label)}</option>`).join('');
  }
  function currentFormTopic() { return $('#fTopic').value || GB.Bank.state.topics[0].k; }

  function syncTopicFields(keep) {
    const t = currentFormTopic();
    const bible = GB.Bank.isBible(t);
    $('#bookWrap').hidden = !bible;
    $('#unitWrap').hidden = bible;
    if (bible) {
      const books = GB.Bank.units(t).map(u => u.name);
      const cur = keep || $('#fBook').value;
      $('#fBook').innerHTML = books.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
      if (cur && books.indexOf(cur) >= 0) $('#fBook').value = cur;
    }
  }

  function renderAltPick(checked) {
    const box = $('#fAlt'); if (!box) return;
    const on = new Set(Array.isArray(checked) ? checked : []);
    box.innerHTML = [0, 1, 2, 3].map(i =>
      `<label class="altbox${on.has(i) ? ' on' : ''}" data-i="${i}"><span class="bx"></span>보기 ${i + 1}</label>`).join('');
    $$('#fAlt .altbox').forEach(el => el.onclick = () => el.classList.toggle('on'));
  }
  const altPicked = () => $$('#fAlt .altbox.on').map(el => +el.dataset.i);

  function renderAdmin() {
    if ($('#fAlt') && !$('#fAlt').children.length) renderAltPick([]);
    const ts = $('#fTopic');
    if (!ts.options.length) { ts.innerHTML = topicSelectHtml(); }
    syncTopicFields();

    const total = GB.Bank.all().length;
    $('#bankTotal').textContent = `${total}문항`;
    const counts = GB.Bank.countBy();
    $('#bankFilters').innerHTML = [['all', '전체', total]]
      .concat(GB.Bank.state.topics.map(t => [t.k, t.short, counts[t.k] || 0]))
      .concat([['custom', '직접 등록', GB.Bank.state.custom.length]])
      .map(([k, label, n]) => `<button class="bf ${H.adminFilter === k ? 'on' : ''}" data-f="${k}">${esc(label)}<b>${n}</b></button>`).join('');
    $$('#bankFilters .bf').forEach(b => b.onclick = () => { H.adminFilter = b.dataset.f; H.adminPage = 1; renderAdmin(); });

    const q = H.adminSearch.trim();
    const list = GB.Bank.all().filter(x =>
      (H.adminFilter === 'all' || (H.adminFilter === 'custom' ? x.custom : x.topic === H.adminFilter)) &&
      (!q || (x.q + ' ' + (x.book || '') + ' ' + (x.unit || '') + ' ' + (x.r || '')).includes(q)));

    /* 난이도 분포 — 지금 걸러진 목록과 전체를 함께 보여 준다 */
    const lvCount = arr => ({ 하: arr.filter(x => x.lv === '하').length, 중: arr.filter(x => x.lv === '중').length, 상: arr.filter(x => x.lv === '상').length });
    const cur = lvCount(list), allc = lvCount(GB.Bank.all());
    $('#lvSummary').innerHTML =
      `<span class="lvs-t">${H.adminFilter === 'all' && !q ? '전체' : '이 목록'}</span> ` +
      ['하', '중', '상'].map(k => `<b class="lvs-${k}">${k} ${cur[k]}</b>`).join(' · ') +
      (H.adminFilter === 'all' && !q ? '' : ` <span class="lvs-all">전체 — 하 ${allc.하} · 중 ${allc.중} · 상 ${allc.상}</span>`);

    const ids = list.map(x => x.id);
    const picked = ids.filter(id => H.adminSel.has(id));
    const allOn = ids.length && picked.length === ids.length;
    $('#lvBar').innerHTML = `
      <label class="chk"><span class="bx${allOn ? ' on' : picked.length ? ' part' : ''}"></span>${allOn ? '전체 해제' : '이 목록 전부'} <em>${list.length}문항</em></label>
      <span class="lvbar-n">선택 <b>${picked.length}</b>개</span>
      <select id="lvTarget" aria-label="바꿀 난이도">
        <option value="하">쉬움(하)</option><option value="중">보통(중)</option><option value="상">어려움(상)</option>
      </select>
      <button class="btn gold sm" id="lvApply" ${picked.length ? '' : 'disabled'}>선택 문항 난이도 바꾸기</button>`;

    const per = 20, pages = Math.max(1, Math.ceil(list.length / per));
    H.adminPage = Math.min(H.adminPage, pages);
    const page = list.slice((H.adminPage - 1) * per, H.adminPage * per);
    $('#bankTable').innerHTML = `<div class="qrow hd"><span></span><span>번호</span><span>주제</span><span>범위</span><span>난이도</span><span>문제</span><span>출처</span><span></span></div>` +
      page.map(x => `<div class="qrow ${x.custom ? 'custom' : ''}">
        <span class="pick"><span class="bx${H.adminSel.has(x.id) ? ' on' : ''}" data-pick="${x.id}"></span></span>
        <span class="no">${x.custom ? 'MY' : esc(String(x.id).replace(/^[a-z]+/, ''))}</span>
        <span><span class="tg c">${esc(GB.Bank.topicShort(x.topic))}</span></span>
        <span class="bk">${esc(x.book || x.unit || '')}</span>
        <span class="df"><select class="lvsel" data-lv-id="${x.id}" aria-label="난이도 바로 고치기"><option value="하"${x.lv === '하' ? ' selected' : ''}>하</option><option value="중"${x.lv === '중' ? ' selected' : ''}>중</option><option value="상"${x.lv === '상' ? ' selected' : ''}>상</option></select></span>
        <span class="qq" title="${esc(x.q)}">${esc(x.q)}</span>
        <span class="src">${esc((x.src || '').slice(0, 16))}</span>
        <span class="row-acts">${x.custom ? `
          <button data-edit="${x.id}" title="수정"><svg><use href="#i-edit"/></svg></button>
          <button data-del="${x.id}" class="del" title="삭제"><svg><use href="#i-trash"/></svg></button>` : ''}</span>
      </div>`).join('') || '<p class="who-empty">조건에 맞는 문항이 없습니다</p>';
    $('#bankFoot').textContent = `${list.length}문항 중 ${Math.min((H.adminPage - 1) * per + 1, list.length)}–${Math.min(H.adminPage * per, list.length)}`;
    $('#bankPage').textContent = H.adminPage;
    const pager = $('#bankPage').parentElement.querySelectorAll('i');
    pager[0].onclick = () => { if (H.adminPage > 1) { H.adminPage--; renderAdmin(); } };
    pager[1].onclick = () => { if (H.adminPage < pages) { H.adminPage++; renderAdmin(); } };

    $$('#bankTable [data-del]').forEach(b => b.onclick = () => deleteCustom(b.dataset.del));
    $$('#bankTable [data-edit]').forEach(b => b.onclick = () => startEdit(b.dataset.edit));
    $$('#bankTable [data-pick]').forEach(b => b.onclick = () => {
      const id = b.dataset.pick;
      if (H.adminSel.has(id)) H.adminSel.delete(id); else H.adminSel.add(id);
      renderAdmin();
    });
    const chk = $('#lvBar .chk');
    if (chk) chk.onclick = () => {
      if (allOn) ids.forEach(id => H.adminSel.delete(id));
      else ids.forEach(id => H.adminSel.add(id));
      renderAdmin();
    };
    const apply = $('#lvApply');
    if (apply) apply.onclick = () => setLevels(ids.filter(id => H.adminSel.has(id)), $('#lvTarget').value);
    $$('#bankTable .lvsel').forEach(sel => sel.onchange = () => setLevels([sel.dataset.lvId], sel.value, true));
  }

  /* ---------- 난이도 바꾸기 (기본 문항은 기기 저장값으로 덮어쓴다) ---------- */
  async function setLevels(ids, lv, quiet) {
    if (!ids.length) { toast('바꿀 문항을 먼저 골라 주세요'); return; }
    const custom = [], override = Object.assign({}, GB.Bank.state.lvOverride);
    GB.Bank.all().forEach(x => {
      if (ids.indexOf(x.id) < 0) return;
      if (x.custom) custom.push(x.id); else override[x.id] = lv;
    });
    // 내장 문항 — 기기 저장값만 바꾼다 (data/questions.json 은 건드리지 않음)
    GB.Bank.saveLvOverride(override);
    // 직접 등록 문항 — 기존 저장 경로를 그대로 쓴다
    if (custom.length) {
      const next = GB.Bank.state.custom.map(x => custom.indexOf(x.id) >= 0 ? Object.assign({}, x, { lv }) : x);
      GB.Bank.saveLocal(next);
      try { await GB.Sync.saveCustom(next); } catch (e) { console.warn(e); }
      GB.Bank.state.custom = next;
    }
    if (!quiet) H.adminSel.clear();
    toast(`${ids.length}개 저장됨 · 난이도 ${GB.LVLABEL[lv] || lv}`, 'ok');
    renderAdmin();
  }

  $('#fTopic').addEventListener('change', () => syncTopicFields());
  $('#newQ').onclick = () => resetForm();

  function resetForm() {
    A.editing = '';
    $('#formTitle').textContent = '새 문항 등록';
    $('#delQ').hidden = true;
    $('#fId').value = '';
    ['#fQ', '#fO1', '#fO2', '#fO3', '#fO4', '#fExplain', '#fRef', '#fSrc'].forEach(x => $(x).value = '');
    $('#fAnswer').value = '0';
    renderAltPick([]);
    $('#adminSaved').textContent = '';
  }

  function startEdit(id) {
    const q = GB.Bank.state.custom.find(x => x.id === id);
    if (!q) return;
    A.editing = id;
    $('#formTitle').textContent = '문항 수정';
    $('#delQ').hidden = false;
    $('#fId').value = id;
    $('#fTopic').value = q.topic;
    syncTopicFields(q.book);
    if (q.book) $('#fBook').value = q.book;
    $('#fUnit').value = q.unit || '';
    $('#fLevel').value = q.lv || '중';
    $('#fQ').value = q.q;
    ['#fO1', '#fO2', '#fO3', '#fO4'].forEach((sel, i) => $(sel).value = q.o[i] || '');
    $('#fAnswer').value = String(q.a || 0);
    renderAltPick(q.alt || []);
    $('#fRef').value = q.r || '';
    $('#fSrc').value = q.src || '';
    $('#fExplain').value = q.e || '';
    $('#adminSaved').textContent = '수정 중: ' + q.q.slice(0, 16) + '…';
    $('#fQ').focus();
  }

  async function persist(next, addedCount) {
    GB.Bank.saveLocal(next);
    try { await GB.Sync.saveCustom(next); } catch (e) { console.warn(e); }
    GB.Bank.state.custom = next;
    if (addedCount && H.room && H.room.state === 'lobby') {
      const extra = next.slice(-addedCount).map(GB.shuffleOptions);
      const qs = H.room.questions.concat(extra);
      try { await GB.Sync.updateRoom(H.code, { questions: qs, count: qs.length }); } catch (e) { }
      return extra.length;
    }
    return 0;
  }

  async function saveQuestion() {
    const q = $('#fQ').value.trim();
    const o = ['#fO1', '#fO2', '#fO3', '#fO4'].map(x => $(x).value.trim());
    const t = currentFormTopic();
    const bible = GB.Bank.isBible(t);
    const book = bible ? $('#fBook').value : '';
    const unit = bible ? '' : ($('#fUnit').value.trim() || '미분류');
    if (!q) { toast('문제를 입력해 주세요', 'error'); return; }
    if (o.some(x => !x)) { toast('보기 4개를 모두 입력해 주세요', 'error'); return; }
    const ans = +$('#fAnswer').value;
    const item = {
      id: A.editing || ('cus' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4)),
      topic: t, book: bible ? book : null, unit: bible ? null : unit,
      lv: $('#fLevel').value, q: q, o: o, a: ans,
      e: $('#fExplain').value.trim(), r: $('#fRef').value.trim(),
      src: $('#fSrc').value.trim() || '직접 등록', tgt: 'c'
    };
    const alt = altPicked().filter(i => i !== ans);
    if (alt.length) item.alt = alt;
    let next;
    if (A.editing) {
      next = GB.Bank.state.custom.map(x => x.id === A.editing ? item : x);
    } else {
      next = GB.Bank.state.custom.concat([item]);
    }
    const added = await persist(next, A.editing ? 0 : 1);
    toast(A.editing ? '문항을 수정했습니다' : (added ? '문항을 저장하고 지금 방에 더했습니다' : '문항을 저장했습니다'));
    $('#adminSaved').textContent = (A.editing ? '수정: ' : '저장: ') + q.slice(0, 18) + '…';
    resetForm();
    renderAdmin();
  }
  $('#saveQ').onclick = saveQuestion;

  async function deleteCustom(id) {
    if (!confirm('이 문항을 지울까요? 되돌릴 수 없습니다.')) return;
    const next = GB.Bank.state.custom.filter(x => x.id !== id);
    await persist(next, 0);
    if (A.editing === id) resetForm();
    toast('문항을 지웠습니다');
    renderAdmin();
  }
  $('#delQ').onclick = () => { if (A.editing) deleteCustom(A.editing); };

  /* ---------- 여러 문항 붙여넣기 ---------- */
  function circled(ch) { return '①②③④'.indexOf(ch); }

  function parseBulk(text) {
    const blocks = String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
    const out = [];
    let skipped = 0;
    blocks.forEach(block => {
      const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
      if (!lines.length) return;
      // 한 줄 형식: 문제 | 보기1 | 보기2 | 보기3 | 보기4 | 정답 | 해설 | 성구
      if (lines.length === 1 && lines[0].split('|').length >= 6) {
        const p = lines[0].split('|').map(x => x.trim());
        const aNum = parseInt(p[5], 10);
        if (!p[0] || !p[1] || !p[2] || !p[3] || !p[4] || !(aNum >= 1 && aNum <= 4)) { skipped++; return; }
        out.push({ q: p[0], o: [p[1], p[2], p[3], p[4]], a: aNum - 1, e: p[6] || '', r: p[7] || '' });
        return;
      }
      const item = { q: '', o: [], a: -1, e: '', r: '' };
      let field = 'q';
      lines.forEach(line => {
        let m;
        if ((m = line.match(/^[①②③④]\s*(.+)$/))) { item.o.push(m[1].trim()); field = 'o'; return; }
        if ((m = line.match(/^[1-4][).]\s*(.+)$/)) || (m = line.match(/^보기\s*[1-4]\s*[:.)]\s*(.+)$/))) { item.o.push(m[1].trim()); field = 'o'; return; }
        if ((m = line.match(/^정답\s*[:：]?\s*([1-4①-④])/))) { const c = circled(m[1]); item.a = c >= 0 ? c : (+m[1] - 1); field = 'a'; return; }
        if ((m = line.match(/^해설\s*[:：]?\s*(.*)$/))) { item.e = m[1] || ''; field = 'e'; return; }
        if ((m = line.match(/^(성구|성경구절|근거)\s*[:：]?\s*(.*)$/))) { item.r = m[2] || ''; field = 'r'; return; }
        if (!item.q) { item.q = line; field = 'q'; return; }
        // 이어지는 줄은 마지막 항목에 붙인다
        if (field === 'e') item.e += ' ' + line;
        else if (field === 'r') item.r += ' ' + line;
        else if (field === 'o' && item.o.length) item.o[item.o.length - 1] += ' ' + line;
        else item.q += ' ' + line;
      });
      // 문제 끝에 붙은 정답 표시(②) 처리
      if (item.a < 0) {
        const m = item.q.match(/([①②③④])\s*$/);
        if (m) { item.a = circled(m[1]); item.q = item.q.replace(/\s*[①②③④]\s*$/, '').trim(); }
      }
      if (!item.q || item.o.length < 2 || item.a < 0 || item.a > 3) { skipped++; return; }
      while (item.o.length < 4) item.o.push('—');
      out.push(item);
    });
    return { items: out, skipped };
  }

  async function addBulk() {
    const txt = $('#bulkText').value;
    if (!txt.trim()) { toast('붙여넣은 문항이 없습니다', 'error'); return; }
    const { items, skipped } = parseBulk(txt);
    if (!items.length) { toast('읽을 수 있는 문항이 없습니다 · 형식을 확인해 주세요', 'error'); return; }
    const t = currentFormTopic();
    const bible = GB.Bank.isBible(t);
    const book = bible ? $('#fBook').value : '';
    const unit = bible ? '' : ($('#fUnit').value.trim() || '미분류');
    const stamp = Date.now().toString(36);
    const added = items.map((x, i) => ({
      id: 'cus' + stamp + i, topic: t, book: bible ? book : null, unit: bible ? null : unit,
      lv: $('#fLevel').value, q: x.q, o: x.o, a: x.a, e: x.e, r: x.r, src: '붙여넣기 등록', tgt: 'c'
    }));
    const next = GB.Bank.state.custom.concat(added);
    const inRoom = await persist(next, added.length);
    toast(`${added.length}문항을 등록했습니다${skipped ? ` (형식이 맞지 않아 건너뜀 ${skipped}건)` : ''}${inRoom ? ' · 지금 방에 더했습니다' : ''}`);
    $('#bulkText').value = '';
    renderAdmin();
  }
  $('#bulkAdd').onclick = addBulk;
  $('#bulkClear').onclick = () => { $('#bulkText').value = ''; };

  /* ---------- CSV · 내보내기 ---------- */
  const CSV_HEAD = ['문제', '보기1', '보기2', '보기3', '보기4', '정답번호', '해설', '성경구절', '주제', '성경책', '단원', '난이도', '복수정답'];

  function csvRowsOf(list) {
    return [CSV_HEAD].concat(list.map(x => [
      x.q, x.o[0], x.o[1], x.o[2], x.o[3], (x.a || 0) + 1, x.e || '', x.r || '',
      GB.Bank.topicShort(x.topic), x.book || '', x.unit || '', x.lv || '중',
      (x.alt || []).map(i => i + 1).join(' ')
    ]));
  }

  $('#csvTemplate').onclick = () => {
    GB.xlsx('성경골든벨-문제양식.xlsx', [
      {
        name: '문제',
        header: CSV_HEAD,
        rows: [['[예시] 예수님이 태어나신 곳은 어디입니까?', '베들레헴', '나사렛', '예루살렘', '갈릴리', 1, '예수께서는 유대 베들레헴에서 나셨습니다.', '마태복음 2:1', '구약', '', '마태복음', '중', '']],
        widths: [46, 14, 14, 14, 14, 10, 40, 18, 10, 12, 14, 8, 10]
      },
      {
        name: '작성안내',
        header: ['칸 이름', '쓰는 법'],
        rows: [
          ['문제', '문제 본문. 필수.'],
          ['보기1~4', '보기 네 개. 모두 채워야 합니다.'],
          ['정답번호', '1~4 가운데 정답 번호.'],
          ['해설', '정답 공개 때 보여 줄 설명.'],
          ['성경구절', '예) 마태복음 2:1'],
          ['주제', '구약 · 신약 · 조직신학 · 교회사 · 일반상식 가운데 하나.'],
          ['성경책', '성경 문제일 때 책 이름. 예) 창세기, 이사야서, 마태복음'],
          ['단원', '성경이 아닌 문제의 단원. 비우면 미분류.'],
          ['난이도', '상 · 중 · 하'],
          ['복수정답', '정답으로 함께 인정할 보기 번호. 없으면 비웁니다. 예) 1 3']
        ],
        widths: [12, 60]
      }
    ]);
    toast('엑셀 양식을 내려받았습니다');
  };
  $('#expCsv').onclick = () => {
    if (!GB.Bank.state.custom.length) { toast('내보낼 문항이 없습니다', 'error'); return; }
    GB.xlsx(`성경골든벨-내문항-${new Date().toISOString().slice(0, 10)}.xlsx`, [{
      name: '내 문항',
      header: CSV_HEAD,
      rows: csvRowsOf(GB.Bank.state.custom).slice(1),
      widths: [46, 14, 14, 14, 14, 10, 40, 18, 10, 12, 14, 8, 10]
    }]);
    toast('내 문항을 엑셀 파일로 내보냈습니다');
  };
  $('#expJson').onclick = () => {
    if (!GB.Bank.state.custom.length) { toast('내보낼 문항이 없습니다', 'error'); return; }
    const blob = new Blob([JSON.stringify({ version: 'custom', exportedAt: new Date().toISOString(), questions: GB.Bank.state.custom }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `성경골든벨-내문항-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('내 문항을 JSON으로 내보냈습니다');
  };

  $('#csvUpload').onclick = () => $('#csvFile').click();
  $('#csvFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    let rows;
    try {
      // 엑셀(.xlsx)은 그대로 읽고, CSV는 지금까지처럼 읽는다 — 내려받은 양식을 그대로 올릴 수 있다
      rows = /\.xlsx$/i.test(f.name) && window.XlsxExport
        ? await XlsxExport.read(f)
        : parseCSV(await f.text());
    } catch (err) {
      toast(err.message || '파일을 읽지 못했습니다', 'error');
      e.target.value = '';
      return;
    }
    if (!rows.length) { toast('읽을 수 있는 줄이 없습니다', 'error'); e.target.value = ''; return; }
    const added = [];
    let exampleRows = 0;
    const stamp = Date.now().toString(36);
    rows.forEach((r, i) => {
      if (i === 0 && /문제/.test(r[0] || '')) return;
      if (/^\s*\[?예시/.test(String((r && r[0]) || ''))) { exampleRows += 1; return; }   // 내려받은 양식의 예시 줄
      if (!r || r.length < 6 || !r[0]) return;
      const o = [r[1], r[2], r[3], r[4]].map(x => (x || '').trim());
      const aNum = parseInt(r[5], 10);
      if (o.some(x => !x) || !(aNum >= 1 && aNum <= 4)) return;
      const tName = (r[8] || '').trim();
      const topic = GB.Bank.state.topics.find(t => t.label === tName || t.short === tName || t.k === tName);
      const topicKey = topic ? topic.k : currentFormTopic();
      const bible = GB.Bank.isBible(topicKey);
      added.push({
        id: 'cus' + stamp + i, topic: topicKey,
        book: bible ? ((r[9] || '').trim() || null) : null,
        unit: bible ? null : ((r[10] || '').trim() || '미분류'),
        lv: (r[11] || '중').trim() || '중', q: r[0].trim(), o: o, a: aNum - 1,
        e: (r[6] || '').trim(), r: (r[7] || '').trim(), src: 'CSV 등록', tgt: 'c'
      });
      const alt = String(r[12] || '').split(/[\s,;]+/).map(x => parseInt(x, 10) - 1).filter(i => i >= 0 && i < 4 && i !== aNum - 1);
      if (alt.length) added[added.length - 1].alt = alt;
    });
    if (!added.length) {
      toast(exampleRows ? '예시 줄만 있습니다. 예시를 지우고 실제 문항을 넣어 주세요' : '형식에 맞는 줄이 없습니다', 'error');
      e.target.value = '';
      return;
    }
    const next = GB.Bank.state.custom.concat(added);
    const inRoom = await persist(next, added.length);
    toast(`${added.length}문항을 더했습니다${inRoom ? ' · 지금 방에 더했습니다' : ''}`);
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

  $('#bankSearch').addEventListener('input', e => { H.adminSearch = e.target.value; H.adminPage = 1; renderAdmin(); });
  document.addEventListener('keydown', e => {
    if (H.screen === 9 && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveQuestion(); }
  });

  /* ---------- 교회 브랜드 설정 ---------- */
  const BR = { draft: null };
  const BNOTE = '저장하면 이 브라우저에 남고, 새로 여는 방에 기록되어 참가자·전광판에도 함께 표시됩니다.';

  function readBrandForm() {
    return {
      ko: $('#bKo').value, en: $('#bEn').value, tagline: $('#bTagline').value,
      event: $('#bEvent').value, linkText: $('#bLinkText').value, linkHref: $('#bLinkHref').value,
      logo: (BR.draft && BR.draft.logo) || ''
    };
  }

  function setLogoUI(logo, info) {
    const src = logo || GB.Brand.DEF_LOGO;
    $('#bLogoPrev').src = src;
    $('#bPrevLogo').src = src;
    $('#bPrevLogo2').src = src;
    $('#bLogoState').textContent = logo ? '올린 로고' : '기본 로고';
    $('#bLogoMeta').textContent = logo
      ? (info ? `${info.w}×${info.h} · ${GB.Brand.kb(info.bytes)}` : GB.Brand.kb(logo.length))
      : 'gv-mark.png';
    $('#bLogoClear').hidden = !logo;
    // 저장된 로고는 그림에서 크기를 다시 읽어 표시한다
    if (logo && !info) {
      const im = new Image();
      im.onload = () => {
        if ($('#bLogoPrev').getAttribute('src') === src) {
          $('#bLogoMeta').textContent = `${im.naturalWidth}×${im.naturalHeight} · ${GB.Brand.kb(logo.length)}`;
        }
      };
      im.src = src;
    }
  }

  function brandPreview() {
    const b = GB.Brand.normalize(readBrandForm());
    $('#bPrevName').textContent = b.ko;
    $('#bPrevTagline').textContent = b.tagline || '';
    $('#bPrevEvent').textContent = b.event;
    $('#bPrevEn').textContent = b.en || '';
    $('#bPrevLink').textContent = b.linkText ? b.linkText + ' ›' : '링크 없음';
    $('#bPrevLink').classList.toggle('off', !b.linkText);
    // 참가자 화면 미리보기
    $('#bPrevProduct').textContent = b.event;
    $('#bPrevHero').textContent = b.event;
    $('#bPrevFoot2').textContent = b.ko + ' · ' + b.event;
    const n = b.event.length;
    $('#bPrevEvent').classList.toggle('len-s', n > 12);
    $('#bPrevEvent').classList.toggle('len-m', n > 8 && n <= 12);
    if (BR.draft && BR.draft.logo !== b.logo) BR.draft.logo = b.logo;   // 상한 넘은 값은 버린다
  }

  function renderBrand() {
    if (!GB.Brand) return;
    const b = GB.Brand.current();
    BR.draft = Object.assign({}, b);
    $('#bKo').value = b.ko;
    $('#bEn').value = b.en;
    $('#bTagline').value = b.tagline;
    $('#bEvent').value = b.event;
    $('#bLinkText').value = b.linkText;
    $('#bLinkHref').value = b.linkHref;
    setLogoUI(b.logo);
    brandPreview();
    $('#bNote').textContent = BNOTE;
    $('#bNote').classList.remove('chg');
  }

  $$('#bKo, #bEn, #bTagline, #bEvent, #bLinkText, #bLinkHref').forEach(el => el.addEventListener('input', () => {
    brandPreview();
    $('#bNote').textContent = '저장하지 않은 변경이 있습니다 · ‘브랜드 저장’을 눌러 주세요';
    $('#bNote').classList.add('chg');
  }));

  $('#bLogoPick').onclick = () => $('#bLogoFile').click();
  $('#bLogoFile').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const btn = $('#bLogoPick');
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = '줄이는 중…';
    try {
      const out = await GB.Brand.imageFromFile(f);
      BR.draft.logo = out.dataUrl;
      setLogoUI(out.dataUrl, out);
      brandPreview();
      $('#bNote').textContent = '로고를 ' + out.w + '×' + out.h + ' · ' + GB.Brand.kb(out.bytes) + '로 줄였습니다 · ‘브랜드 저장’을 눌러 주세요';
      $('#bNote').classList.add('chg');
    } catch (err) {
      toast(err.message || '로고를 처리하지 못했습니다', 'error');
    } finally {
      btn.disabled = false; btn.textContent = label;
      e.target.value = '';
    }
  });

  $('#bLogoClear').onclick = () => {
    BR.draft.logo = '';
    setLogoUI('');
    brandPreview();
    $('#bNote').textContent = '기본 로고로 되돌렸습니다 · ‘브랜드 저장’을 눌러 주세요';
    $('#bNote').classList.add('chg');
  };

  async function pushBrandToRoom() {
    if (!(H.code && H.room) || H.room.state === 'closed') return false;
    try {
      await GB.Sync.updateRoom(H.code, { brand: GB.Brand.roomBrand() });
      return true;
    } catch (e) { console.warn(e); return false; }
  }

  $('#bSave').onclick = async () => {
    const d = readBrandForm();
    if (!String(d.ko).trim()) { toast('교회 이름(한글)을 넣어 주세요', 'error'); $('#bKo').focus(); return; }
    if (!String(d.event).trim()) { toast('행사명을 넣어 주세요', 'error'); $('#bEvent').focus(); return; }
    if (String(d.linkHref).trim() && !GB.Brand.normalize(d).linkHref) {
      toast('링크 주소는 https:// 로 시작하는 주소로 넣어 주세요 (주소는 비워 둘 수 있습니다)', 'error');
      $('#bLinkHref').focus();
      return;
    }
    const b = GB.Brand.save(d);
    GB.Brand.apply(b);
    const live = await pushBrandToRoom();
    renderBrand();
    toast('브랜드를 저장했습니다' + (live ? ' · 지금 방에도 적용했습니다' : ''), 'ok');
    if (H.room && H.room.state !== 'closed') H.room.brand = GB.Brand.roomBrand();
  };

  $('#bReset').onclick = async () => {
    if (!confirm('교회 이름·로고를 처음 기본값으로 되돌릴까요?')) return;
    const b = GB.Brand.reset();
    GB.Brand.apply(b);
    const live = await pushBrandToRoom();
    renderBrand();
    toast('기본값으로 되돌렸습니다' + (live ? ' · 지금 방에도 적용했습니다' : ''));
  };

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
      if (H.screen === 10) show(9);
      else if (H.screen === 9) show(2);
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
    if (GB.Brand) { GB.Brand.load(); GB.Brand.apply(); }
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
        // 브랜드 설정 전에 만든 방이면 지금 진행자 화면의 브랜드를 방에 기록해 둔다
        if (!room.brand && GB.Brand) {
          try { await GB.Sync.updateRoom(code, { brand: GB.Brand.roomBrand() }); room.brand = GB.Brand.roomBrand(); } catch (e) { }
        }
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
