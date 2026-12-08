/* 강도사 고시 암기장 — 화면 렌더 (홈·학습·오답·통계·내 문제집·검색) */
(function (w) {
  'use strict';
  const GD = w.GD;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const nl2br = s => esc(s).replace(/\n/g, '<br>');

  /* 자주 인용되는 말씀 — 참조가 맞을 때만 세리프 본문으로 보여 준다 */
  const VERSES = {
    '창세기 1:27': '하나님이 자기 형상 곧 하나님의 형상대로 사람을 창조하시되 남자와 여자를 창조하시고',
    '창세기 1:28': '하나님이 그들에게 복을 주시며 이르시되 생육하고 번성하여 땅에 충만하라, 땅을 정복하라, 바다의 물고기와 하늘의 새와 땅에 움직이는 모든 생물을 다스리라 하시니라',
    '창세기 9:3': '모든 산 동물은 너희의 먹을 것이 될지라 채소 같이 내가 이것을 다 너희에게 주노라',
    '출애굽기 20:3': '너는 나 외에는 다른 신들을 네게 두지 말라',
    '시편 23:1': '여호와는 나의 목자시니 내게 부족함이 없으리로다',
    '시편 119:105': '주의 말씀은 내 발에 등이요 내 길에 빛이니이다',
    '잠언 3:5': '너는 마음을 다하여 여호와를 신뢰하고 네 명철을 의지하지 말라',
    '이사야 40:31': '오직 여호와를 앙망하는 자는 새 힘을 얻으리니 독수리가 날개치며 올라감 같을 것이요',
    '예레미야 29:11': '여호와의 말씀이니라 너희를 향한 나의 생각을 내가 알지니 평안이요 재앙이 아니니라 너희에게 미래와 희망을 주는 것이니라',
    '마태복음 28:19': '그러므로 너희는 가서 모든 민족을 제자로 삼아 아버지와 아들과 성령의 이름으로 세례를 베풀고',
    '요한복음 3:16': '하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니 이는 그를 믿는 자마다 멸망하지 않고 영생을 얻게 하려 하심이라',
    '요한복음 14:6': '예수께서 이르시되 내가 곧 길이요 진리요 생명이니 나로 말미암지 않고는 아버지께로 올 자가 없느니라',
    '로마서 5:8': '우리가 아직 죄인 되었을 때에 그리스도께서 우리를 위하여 죽으심으로 하나님께서 우리에 대한 자기의 사랑을 확증하셨느니라',
    '로마서 8:28': '우리가 알거니와 하나님을 사랑하는 자 곧 그의 뜻대로 부르심을 입은 자들에게는 모든 것이 합력하여 선을 이루느니라',
    '디모데후서 3:16': '모든 성경은 하나님의 감동으로 된 것으로 교훈과 책망과 바르게 함과 의로 교육하기에 유익하니',
    '히브리서 11:1': '믿음은 바라는 것들의 실상이요 보이지 않는 것들의 증거니',
    '요한계시록 3:20': '볼지어다 내가 문 밖에 서서 두드리노니 누구든지 내 음성을 듣고 문을 열면 내가 그에게로 들어가 그와 더불어 먹고 그는 나와 더불어 먹으리라'
  };

  const ICON = {
    home: '<path d="M3 8.4 10 2.8l7 5.6v8.1c0 .8-.6 1.4-1.4 1.4H4.4c-.8 0-1.4-.6-1.4-1.4V8.4Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 17.9v-5.3h4v5.3" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    book: '<path d="M5.4 2.8h9.2c.6 0 1 .4 1 1v13.4l-5.6-3.3-5.6 3.3V3.8c0-.6.4-1 1-1Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 7.4h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    chart: '<path d="M3.2 15.6V9.4M8 15.6V4.4M12.8 15.6v-4.2M17.6 15.6V7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    study: '<rect x="2.6" y="3.4" width="14.8" height="13.2" rx="2.6" stroke="currentColor" stroke-width="1.7"/><path d="M2.6 7.6h14.8" stroke="currentColor" stroke-width="1.7"/><path d="M6.4 12.2h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    up: '<path d="M8 10.5V2.8M8 2.8 5 5.8M8 2.8l3 3" stroke="#14243D" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.8 10.2v1.9c0 .6.5 1.1 1.1 1.1h8.2c.6 0 1.1-.5 1.1-1.1v-1.9" stroke="#14243D" stroke-width="1.5" stroke-linecap="round"/>',
    upSm: '<path d="M10 12.8V3.4M10 3.4 6.4 7M10 3.4l3.6 3.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M3.4 12.4v2.2c0 .8.6 1.4 1.4 1.4h10.4c.8 0 1.4-.6 1.4-1.4v-2.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    search: '<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    gear: '<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.5 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3 14.2H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 7.5a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z" stroke="currentColor" stroke-width="1.4"/>',
    back: '<path d="M6.5 1.2 1.5 6.5l5 5.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    chev: '<path d="M1 1l5 5-5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    tick: '<svg width="15" height="15" viewBox="0 0 15 15" fill="none"><circle cx="7.5" cy="7.5" r="7" fill="#4E7A62"/><path d="M4.3 7.7 6.4 9.8l4.3-4.6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    flame: '<path d="M6.1.9c.5 2 1.5 2.7 2.5 4.1.7 1 1.1 2.1 1.1 3.3A3.7 3.7 0 0 1 2.5 8.3c0-1.3.6-2.4 1.4-3.4.3.7.7 1 1.1.9.5-.2.7-1.3.6-2.9.3-.5.4-1.1.5-2Z" fill="#E7C990"/><path d="M6 7.2c1.2.9 1.9 1.7 1.9 2.7 0 1.1-.9 1.9-1.9 1.9s-1.9-.8-1.9-1.9c0-1 .7-1.8 1.9-2.7Z" fill="#FBF3E2" opacity=".55"/>',
    check: '<svg width="16" height="16" viewBox="0 0 15 15" fill="none" style="margin-top:2px"><circle cx="7.5" cy="7.5" r="7" fill="#4E7A62"/><path d="M4.3 7.7 6.4 9.8l4.3-4.6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<rect x="3.5" y="8" width="13" height="9" rx="2.4" stroke="currentColor" stroke-width="1.7"/><path d="M6.8 8V5.8a3.2 3.2 0 0 1 6.4 0V8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    file: '<path d="M4.5 2.5h7.2l3.3 3.3v9.7c0 .7-.6 1.3-1.3 1.3H4.5c-.7 0-1.3-.6-1.3-1.3V3.8c0-.7.6-1.3 1.3-1.3Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M11.5 2.7v3.4h3.3" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>'
  };

  const isMobile = () => w.matchMedia('(max-width:1023px)').matches;
  const FALLBACK_SUB = { name: '기타', short: '?', color: '#5C6A80', bg: '#F1EEE7', bar: '#8D97A8', cls: 'c-gen', badge: 'b-muted' };
  const SUB = k => GD.SUB[k] || FALLBACK_SUB;

  /* ---------------- 공용 UI ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }
  function openModal(html, opts) {
    const m = $('#modal');
    m.innerHTML = html;
    m.hidden = false;
    document.body.style.overflow = 'hidden';
    if (opts && opts.after) setTimeout(() => opts.after(m), 0);
    return m;
  }
  function closeModal() {
    const m = $('#modal');
    m.hidden = true;
    m.innerHTML = '';
    document.body.style.overflow = '';
  }

  /* ---------------- 상태 ---------------- */
  const S = {
    session: null,
    revealed: false,
    picked: null,
    correct: null,
    lastScroll: 0,
    scrollTo: null
  };

  function buildQueue(mode, subject) {
    const now = Date.now();
    let ids = [];
    if (mode === 'wrong') {
      ids = GD.wrongIds();
    } else if (mode === 'single') {
      return ids;
    } else {
      const due = GD.dueList(subject, now).map(x => x.q.id);
      const quota = GD.newQuota();
      const news = GD.newList(subject).slice(0, mode === 'subject' ? Math.max(quota, 20) : Math.max(quota, 20)).map(q => q.id);
      ids = due.concat(news);
      if (mode === 'subject') ids = due.concat(news);
    }
    return ids;
  }

  function startSession(mode, subject, singleId) {
    let ids;
    if (mode === 'single') ids = singleId ? [singleId] : [];
    else if (mode === 'wrong') ids = GD.wrongIds().slice();
    else {
      const due = GD.dueList(subject).map(x => x.q.id);
      const quota = Math.max(20, GD.newQuota());
      const news = GD.newList(subject).slice(0, quota).map(q => q.id);
      ids = due.concat(news);
    }
    S.session = { mode, subject: subject || (ids[0] ? (GD.byId.get(ids[0]) || {}).s : null), ids, i: 0, startedAt: Date.now(), log: [] };
    S.revealed = false; S.picked = null; S.correct = null;
    S.scrollTo = 0;
  }

  function curQ() {
    if (!S.session) return null;
    const id = S.session.ids[S.session.i];
    return id ? GD.byId.get(id) : null;
  }

  function advance() {
    if (!S.session) return;
    S.session.i++;
    S.revealed = false; S.picked = null; S.correct = null;
    S.scrollTo = 0;
  }

  /* ---------------- 사이드바 ---------------- */
  function renderSide(active) {
    const side = $('#side');
    if (!GD.ready) return;
    const deck = GD.deck || { name: '강도사고시_전체.apkg', date: GD.meta ? GD.meta.updated : '' };
    const st = GD.todayStats();
    const all = GD.allSubjectStats();
    const overall = GD.overall();
    const wrongN = GD.wrongIds().length;
    const adm = GD.admin && GD.admin.isOn();
    const subj = S.session && S.session.mode !== 'wrong' ? S.session.subject : null;
    side.innerHTML = `
      <button class="brand" data-act="brand-admin" title="관리자">
        <div class="logo serif">암</div>
        <div class="bt"><b>강도사 고시 암기장</b><span>${esc(GD.examTitle())} · ${GD.total().toLocaleString()}문제</span></div>
      </button>
      <nav class="nav">
        <a class="${active === 'home' ? 'on' : ''}" data-go="#/home"><svg width="15" height="15" viewBox="0 0 20 20" fill="none">${ICON.home}</svg>학습 홈</a>
        <a class="${active === 'wrong' ? 'on' : ''}" data-go="#/wrong"><svg width="15" height="15" viewBox="0 0 20 20" fill="none">${ICON.book}</svg>오답 노트${wrongN ? `<span class="bdg">${wrongN}</span>` : ''}</a>
        <a class="${active === 'deck' ? 'on' : ''}" data-go="#/deck"><svg width="15" height="15" viewBox="0 0 20 20" fill="none">${ICON.upSm}</svg>내 문제집</a>
        <a class="${active === 'stats' ? 'on' : ''}" data-go="#/stats"><svg width="15" height="15" viewBox="0 0 20 20" fill="none">${ICON.chart}</svg>학습 통계</a>
      </nav>
      <div class="slabel"><span>과목</span><span class="all" data-act="new-all">전체 학습 ›</span></div>
      <div class="subj">
        ${all.map(s => `
          <button class="sj ${subj === s.key && active === 'home' ? 'on' : ''}" data-subject="${s.key}">
            <div class="ch" style="background:${SUB(s.key).bg};color:${SUB(s.key).color}">${SUB(s.key).short}</div>
            <div class="bd">
              <div class="r1"><span class="nm">${SUB(s.key).name}</span><span class="ct">${s.total.toLocaleString()}</span></div>
              <div class="pb"><i style="width:${s.pct}%;background:${SUB(s.key).bar}"></i></div>
            </div>
          </button>`).join('')}
      </div>
      <div class="recent">
        <div class="rl2">최근 올린 문제집</div>
        <div class="fn"><svg width="11" height="11" viewBox="0 0 16 16" fill="none" style="flex:0 0 11px"><path d="M8 2.6v6.6M8 2.6 5.4 5.2M8 2.6l2.6 2.6" stroke="#8B8371" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 10.2v1.6c0 .6.4 1 1 1h8c.6 0 1-.4 1-1v-1.6" stroke="#8B8371" stroke-width="1.4" stroke-linecap="round"/></svg><span>${esc(deck.name)}</span></div>
        <div class="fm">${GD.total().toLocaleString()}문제 · ${esc(deck.date || '')} 불러옴</div>
      </div>
      <div class="side-foot">
        <div class="who"><div class="av">${adm ? '관' : '박'}</div><b>${adm ? '관리자' : '박재용 목사'}</b><span class="${adm ? 'adm-on' : ''}" ${adm ? 'data-act="admin-open"' : ''}>${adm ? '관리자 모드' : '개인 학습'}</span></div>
        <button class="streak" data-go="#/stats">
          <div class="sl">연속 학습</div>
          <div class="sv"><b>${GD.streak()}일</b><span>오늘 ${st.done}문제 · 남은 ${st.remaining}</span></div>
          <div class="bar"><i style="width:${st.total ? Math.min(100, Math.round(st.done / st.total * 100)) : 0}%"></i></div>
        </button>
      </div>`;
  }

  /* ---------------- 상단바 ---------------- */
  const PAGE_NAME = { wrong: '오답 노트', stats: '학습 통계', deck: '내 문제집', admin: '관리자', search: '문제 검색' };

  function renderTop(routeName) {
    const top = $('#top');
    if (isMobile()) { top.innerHTML = ''; return; }
    if (routeName && routeName !== 'study' && routeName !== 'home') {
      top.innerHTML = `
        <div class="crumb">
          <span class="tv" data-act="admin-open" title="시험 연도">${GD.settings.examYear || ''}</span>
          <span class="chip"><span class="dot"></span>${PAGE_NAME[routeName] || ''}</span>
          <span class="path">${esc(GD.examTitle())}</span>
        </div>
        <div class="top-r">
          <button class="ghost" data-act="search"><svg width="12" height="12" viewBox="0 0 24 24" fill="none">${ICON.search}</svg>문제 검색</button>
          <button class="iconb" data-go="#/admin" title="관리자 설정"><svg width="14" height="14" viewBox="0 0 24 24" fill="none">${ICON.gear}</svg></button>
          <div class="av2" data-act="brand-admin">${GD.admin && GD.admin.isOn() ? '관' : '박'}</div>
        </div>`;
      return;
    }
    const q = curQ();
    const s = S.session;
    const total = s ? s.ids.length : 0;
    const idx = s ? Math.min(s.i + 1, total) : 0;
    const subject = s && s.subject ? SUB(s.subject) : null;
    top.innerHTML = `
      <div class="crumb">
        <span class="tv" data-act="admin-open" title="시험 연도">${GD.settings.examYear || ''}</span>
        ${subject ? `<span class="chip"><span class="dot" style="background:${subject.color}"></span>${subject.name}</span>` : '<span class="chip"><span class="dot"></span>학습 홈</span>'}
        <span class="path">${q ? esc(q.t || subject && subject.name || '') : (s && s.mode === 'wrong' ? '오답 노트' : '')}</span>
        <span class="idx">${q && !GD.isNew(q.id) ? '복습 카드' : (q ? '새 카드' : '')}</span>
      </div>
      <div class="top-r">
        <div class="pwrap"><span class="pv">${idx}<i> / ${total}</i></span><span class="pl"><i style="width:${total ? Math.round(idx / total * 100) : 0}%"></i></span></div>
        <button class="ghost" data-act="search"><svg width="12" height="12" viewBox="0 0 24 24" fill="none">${ICON.search}</svg>문제 검색</button>
        <button class="iconb" data-go="#/admin" title="관리자 설정"><svg width="14" height="14" viewBox="0 0 24 24" fill="none">${ICON.gear}</svg></button>
        <div class="av2" data-act="brand-admin">${GD.admin && GD.admin.isOn() ? '관' : '박'}</div>
      </div>`;
  }

  /* ---------------- 하단 탭 ---------------- */
  function renderTabs(active) {
    const t = $('#tabs');
    if (!isMobile()) { t.innerHTML = ''; return; }
    const w = GD.wrongIds().length;
    const tab = (k, label, icon, href) => `<a class="tab ${active === k ? 'on' : ''}" data-go="${href}"><svg width="19" height="19" viewBox="0 0 20 20" fill="none">${icon}</svg><span>${label}</span></a>`;
    t.innerHTML = tab('home', '홈', ICON.home, '#/home') + tab('study', '학습', ICON.study, '#/study')
      + `<a class="tab ${active === 'wrong' ? 'on' : ''}" data-go="#/wrong" style="position:relative"><svg width="19" height="19" viewBox="0 0 20 20" fill="none">${ICON.book}</svg><span>오답 노트</span>${w ? '<i class="dotb"></i>' : ''}</a>`
      + tab('stats', '통계', ICON.chart, '#/stats');
  }

  /* ---------------- 홈 (모바일) ---------------- */
  function renderHome() {
    const st = GD.todayStats();
    const all = GD.allSubjectStats();
    const wrongN = GD.wrongIds().length;
    const overall = GD.overall();
    const next = nextCard();
    const pct = st.total ? Math.min(100, Math.round(st.done / st.total * 100)) : 0;
    const adm = GD.admin && GD.admin.isOn();
    return `
    <div class="home">
      <div class="hd">
        <div>
          <div class="eyebrow">${esc(GD.settings.org)} · ${esc(GD.examTitle())}</div>
          <h1>강도사 고시 암기장</h1>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <button class="avatar" data-act="search" aria-label="문제 검색" style="width:34px;height:34px">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">${ICON.search}</svg>
          </button>
          <button class="avatar ${adm ? 'adm' : ''}" data-act="brand-admin" aria-label="관리자">${adm ? '관' : '박'}</button>
        </div>
      </div>

      <button class="goal" data-go="#/study">
        <div class="g-top">
          <span class="g-label">오늘의 복습</span>
          <span class="streak-pill"><svg width="11" height="13" viewBox="0 0 12 14" fill="none">${ICON.flame}</svg>연속 ${GD.streak()}일</span>
        </div>
        <div class="g-mid"><span class="big">${st.done}</span><span class="of">/ ${st.total}장</span>
          <span class="rest">남은 ${Math.max(0, st.total - st.done)}장</span></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <div class="g-bot"><span>오답 ${wrongN}장 · 새 카드 ${st.newLeft}장</span><span class="go">${st.total ? '이어서 하기 ›' : '학습 시작 ›'}</span></div>
      </button>

      <div class="sec"><span class="t">과목별 진도</span><span class="d">전체 ${overall.pct}%</span></div>
      <div class="subjects">
        ${all.map(s => `
          <button class="sub" data-subject="${s.key}">
            <div class="chipface ${SUB(s.key).cls}">${SUB(s.key).short}</div>
            <div class="body">
              <div class="l1"><span class="nm">${SUB(s.key).name}</span><span class="cnt">${s.total.toLocaleString()}문제</span><span class="pc" style="color:${SUB(s.key).color}">${s.pct}%</span></div>
              <div class="l2"><div class="sbar"><i style="width:${s.pct}%;background:${SUB(s.key).bar}"></i></div><span class="due">복습 ${s.due}</span></div>
            </div>
          </button>`).join('')}
      </div>

      ${next ? `
      <button class="nextcard" data-act="continue">
        <div class="nc-top"><span class="nc-tag">${next.ty === 'mc' ? '4지선다' : '단답형'}</span><span class="nc-ref">${esc(next.ref || SUB(next.s).name)}</span><span class="nc-go">이어서 풀기 ›</span></div>
        <div class="nc-q">${esc(next.q.length > 62 ? next.q.slice(0, 62) + '…' : next.q)}</div>
      </button>` : ''}

      <div class="cta">
        <button class="btn-main" data-act="wrong-study" ${wrongN ? '' : 'disabled'}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M13.5 8A5.5 5.5 0 1 1 9.7 2.6" stroke="#FFF7F2" stroke-width="1.6" stroke-linecap="round"/><path d="M10 1.2 13.4 2.9 11.7 6.3" stroke="#FFF7F2" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          오답만 풀기 ${wrongN ? `<span class="pill">${wrongN}장</span>` : ''}
        </button>
        <button class="btn-ghost" data-go="#/deck">
          <span class="up"><svg width="16" height="16" viewBox="0 0 16 16" fill="none">${ICON.up}</svg></span>
          <span class="tx"><b>내 문제집 올리기</b><span>PDF · Anki .apkg · 엑셀 파일</span></span>
          <span class="chev"><svg width="7" height="12" viewBox="0 0 7 12" fill="none">${ICON.chev}</svg></span>
        </button>
      </div>
    </div>`;
  }

  function nextCard() {
    const due = GD.dueList();
    if (due.length) return due[0].q;
    const nw = GD.newList();
    return nw.length ? nw[0] : null;
  }

  /* ---------------- 학습 카드 ---------------- */
  function ensureSession() {
    if (S.session) return;
    startSession('continue');
  }

  function gradeButtons(variant) {
    const q = curQ();
    const rec = q ? GD.progress[q.id] : null;
    const l = g => GD.fmtDue(GD.newInterval(rec, g));
    const c = variant === 'd' ? 'g' : 'gbtn';
    return `
      <button class="${c} g1" data-grade="1"><b>다시</b><span>${l(1)}</span></button>
      <button class="${c} g2" data-grade="2"><b>어려움</b><span>${l(2)}</span></button>
      <button class="${c} g3" data-grade="3"><b>알맞음</b><span>${l(3)}</span></button>
      <button class="${c} g4" data-grade="4"><b>쉬움</b><span>${l(4)}</span></button>`;
  }

  function optionHTML(q, i, mode) {
    const answered = S.revealed;
    const isCorrect = (q.a || []).includes(i);
    const picked = S.picked === i;
    let cls = mode === 'm' ? 'opt' : 'o';
    if (answered) {
      if (isCorrect) cls += ' correct';
      else if (picked) cls += ' wrong';
      else cls += ' dim';
    }
    return `<button class="${cls}" data-pick="${i}">
      <span class="${mode === 'm' ? 'num' : 'n'}">${i + 1}</span>
      <span class="${mode === 'm' ? 'txt' : 'tx'}">${nl2br(q.o[i])}</span>
      ${answered && isCorrect ? '<span class="tick">' + ICON.tick + '</span>' : ''}
    </button>`;
  }

  function explanationHTML(q, variant) {
    const rec = GD.progress[q.id];
    const acc = rec && rec.n ? Math.round((rec.o || 0) / rec.n * 100) + '%' : '—';
    const verse = q.ref && VERSES[q.ref];
    const railClass = variant === 'rail' ? 'rail' : 'explain';
    if (!S.revealed) {
      if (variant === 'rail') {
        return `<aside class="rail">
          <div class="rl">해설</div>
          <div class="empty-rail" style="margin-top:10px">${q.ty === 'mc' ? '보기를 고르면' : '정답 확인을 누르면'} 정답과 해설이 여기에 나타납니다.${q.ref ? `<br><br>관련 구절 · ${esc(q.ref)}` : ''}</div>
        </aside>`;
      }
      return '';
    }
    const ansLabel = q.ty === 'mc' ? (q.a && q.a.length ? '정답 ' + q.a.map(i => GD.CIRCLED[i]).join(' ') : '정답 없음') : '정답';
    const ansBody = q.ty === 'mc'
      ? (q.a && q.a.length ? (q.ans || q.a.map(i => q.o[i]).join(' / ')) : (q.ans || '정답 없음 (보기 모두 해당)'))
      : (q.ans || '');
    const inner = `
      <div class="rl">해설</div>
      <div class="rans ${q.ty === 'mc' && (!q.a || !q.a.length) ? 'is-none' : ''}">
        ${ICON.check}
        <b>${nl2br(ansBody)}</b>
      </div>
      ${q.ex ? `<div class="rtx">${nl2br(q.ex)}</div>` : ''}
      ${q.src ? `<div class="rtx" style="color:#8A8069;font-size:11.5px">${esc(q.src)}</div>` : ''}
      ${q.ref ? `<div class="divider"></div>
        <div class="vl">관련 ${q.src ? '근거' : '구절'} · ${esc(q.ref)}</div>
        ${verse ? `<div class="vt">${esc(verse)}</div>` : `<div class="rtx" style="margin-top:6px;font-size:11.5px;color:#7C7460">${esc(q.ref)} 본문을 함께 찾아 읽어 보세요.</div>`}` : ''}
      <div class="meta">
        <span>복습 <b>${rec && rec.r ? rec.r : 0}회</b></span><span>정답률 <b>${acc}</b></span>
        <span>마지막 학습 <b>${rec && rec.t ? GD.fmtDate(rec.t) : '—'}</b></span>
      </div>`;
    if (variant === 'rail') {
      return `<aside class="rail">
        ${inner}
        <div class="cardid">카드 ${esc(q.id)} · ${SUB(q.s).name}${q.t ? ' / ' + esc(q.t) : ''}${q.y ? ' · ' + q.y : ''}</div>
      </aside>`;
    }
    return `<div class="explain">
      <div class="ex-top"><span class="lb">해설</span>${q.y ? `<span class="tag-t" style="border-color:#E9DCC0;color:#A0803F">${q.y}년</span>` : ''}</div>
      <div class="ex-ans">${ansBody && ansBody.trim().startsWith(GD.CIRCLED[q.a && q.a.length ? q.a[0] : 0]) ? '정답 — ' : ansLabel + ' — '}${nl2br(ansBody)}</div>
      ${q.ex ? `<div class="ex-txt">${nl2br(q.ex)}</div>` : ''}
      ${q.src ? `<div class="ex-txt" style="font-size:11px;color:#8A8069">${esc(q.src)}</div>` : ''}
      ${q.ref ? `<div class="ex-ref"><svg width="9" height="9" viewBox="0 0 10 10" fill="none"><path d="M2 1h6v8L5 7 2 9V1Z" stroke="#8A6428" stroke-width="1.1" stroke-linejoin="round"/></svg>${esc(q.ref)}</div>` : ''}
      ${verse ? `<div class="vref"><div class="vl">관련 말씀 · ${esc(q.ref)}</div><div class="vt">${esc(verse)}</div></div>` : ''}
      <div class="meta"><span>복습 <b>${rec && rec.r ? rec.r : 0}회</b></span><span class="sep">·</span><span>정답률 <b>${acc}</b></span><span class="sep">·</span><span>마지막 <b>${rec && rec.t ? GD.fmtDate(rec.t) : '—'}</b></span></div>
    </div>`;
  }

  function studyCard(q) {
    const sub = SUB(q.s);
    const tags = `
      <div class="tags">
        <span class="tv">${esc(q.ref || (q.t || sub.name))}</span>
        <span class="tt">${q.ty === 'mc' ? '4지선다' : '단답형'}</span>
        ${q.y ? `<span class="ty">${q.y}년</span>` : ''}
      </div>`;
    const question = `<div class="q">${nl2br(q.q)}</div>`;
    const opts = q.ty === 'mc' && q.o && q.o.length
      ? `<div class="opts">${q.o.map((_, i) => optionHTML(q, i, 'd')).join('')}</div>` : '';
    const reveal = !S.revealed
      ? `<div class="reveal-wrap desktop-only"><button class="btn-reveal" data-act="reveal">${q.ty === 'mc' ? '정답 보기' : '정답 확인'} <span style="opacity:.6;font-size:11px">Space</span></button></div>`
      : '';
    const mobileReveal = q.ty === 'short' && !S.revealed
      ? `<div class="reveal-wrap card-reveal"><button class="btn-reveal" data-act="reveal" style="height:44px;padding:0 24px">정답 확인</button></div>` : '';

    return `<div class="cardwrap">
      <div class="card">
        <div class="card-body">
          <div class="left">
            ${tags}${question}${opts}${reveal}${mobileReveal}
          </div>
          ${explanationHTML(q, 'rail')}
        </div>
        <div class="foot">
          <div class="hint"><span class="kbd">1</span><span class="kbd">2</span><span class="kbd">3</span><span class="kbd">4</span>숫자 키로도 평가할 수 있습니다</div>
          <div class="gb ${S.revealed ? '' : 'disabled'}">${gradeButtons('d')}</div>
        </div>
      </div>
    </div>`;
  }

  function studyMobile(q) {
    const sub = SUB(q.s);
    const s = S.session;
    const total = s.ids.length, idx = Math.min(s.i + 1, total);
    const tags = `<div class="tags">
        <span class="tv">${esc(q.ref || (q.t || sub.name))}</span>
        <span class="tt">${q.ty === 'mc' ? '4지선다' : '단답형'}</span>
        ${q.y ? `<span class="ty">${q.y}년</span>` : ''}
      </div>`;
    const opts = q.ty === 'mc' && q.o && q.o.length
      ? `<div class="opts">${q.o.map((_, i) => optionHTML(q, i, 'm')).join('')}</div>` : '';
    return `<div class="study">
      <div class="snav">
        <button class="back" data-act="back"><svg width="8" height="13" viewBox="0 0 8 13" fill="none">${ICON.back}</svg></button>
        <span class="sub-chip"><span class="dot" style="background:${sub.color}"></span>${sub.name}</span>
        <span class="count"><b>${idx}</b> / ${total}</span>
        <button class="back" data-act="search" style="margin-left:6px"><svg width="14" height="14" viewBox="0 0 24 24" fill="none">${ICON.search}</svg></button>
      </div>
      <div class="pbar"><i style="width:${total ? Math.round(idx / total * 100) : 0}%"></i></div>
      <div class="qcard">
        ${tags}
        <div class="qtext">${nl2br(q.q)}</div>
        ${opts}
        ${q.ty === 'short' && !S.revealed ? `<div class="reveal-wrap card-reveal"><button class="btn-reveal" data-act="reveal" style="height:44px;padding:0 24px">정답 확인</button></div>` : ''}
        ${explanationHTML(q, 'm')}
      </div>
      <div class="grade">
        <div class="hint">${S.revealed ? '다음 복습 간격을 골라 주세요' : (q.ty === 'mc' ? '보기를 고르면 바로 채점됩니다' : '정답을 떠올린 뒤 확인해 보세요')}</div>
        <div class="gbtns" style="${S.revealed ? '' : 'opacity:.4;pointer-events:none'}">${gradeButtons('m')}</div>
      </div>
      <div class="study-foot"></div>
    </div>`;
  }

  function completion() {
    const s = S.session;
    const log = s ? s.log : [];
    const ok = log.filter(x => x.correct).length;
    const mins = s ? Math.max(1, Math.round((Date.now() - s.startedAt) / 60000)) : 0;
    const wrongN = GD.wrongIds().length;
    setSessionDone();
    return `<div class="study" style="min-height:calc(100vh - var(--tabbar-h));">
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:40px 10px;">
        <div style="width:64px;height:64px;border-radius:50%;background:var(--green-soft);display:flex;align-items:center;justify-content:center;margin-bottom:18px">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none"><path d="M4.5 12.5 9.5 17.5 19.5 6.5" stroke="#4E7A62" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <div style="font-family:SerifKR,serif;font-size:22px;letter-spacing:-.02em">오늘 학습을 마쳤습니다</div>
        <div style="font-size:12.5px;color:var(--ink-40);margin-top:8px;line-height:1.8">
          ${log.length}문제 · 정답 ${ok}문제${log.length ? ` (${Math.round(ok / log.length * 100)}%)` : ''} · ${mins}분
        </div>
        <div style="display:flex;gap:8px;margin-top:22px;flex-wrap:wrap;justify-content:center">
          <button class="btn" data-go="#/home">홈으로</button>
          ${wrongN ? `<button class="btn verm" data-act="wrong-study">오답만 풀기 ${wrongN}</button>` : ''}
          <button class="btn sec" data-go="#/stats">통계 보기</button>
        </div>
      </div>
    </div>`;
  }

  function setSessionDone() { if (S.session) S.session.done = true; }

  function renderStudy() {
    ensureSession();
    const s = S.session;

    // 오답 세션 중 남은 오답이 없어졌으면 완료
    if (s.mode === 'wrong' && s.i < s.ids.length && !GD.byId.has(s.ids[s.i])) advance();

    if (!s || s.i >= s.ids.length) return completion();
    const q = curQ();
    if (!q) { advance(); return renderStudy(); }
    return isMobile() ? studyMobile(q) : studyCard(q);
  }

  /* ---------------- 오답 노트 ---------------- */
  function renderWrong() {
    const ids = GD.wrongIds();
    const qs = ids.map(id => GD.byId.get(id)).filter(Boolean);
    const subject = S.wrongFilter || 'all';
    const shown = subject === 'all' ? qs : qs.filter(q => q.s === subject);
    return `<div class="page">
      <div class="ph">
        <div><h2>오답 노트</h2><div class="psub">틀렸거나 '다시'를 누른 문제 ${qs.length}장이 모여 있습니다</div></div>
        <div class="act">
          ${qs.length ? `<button class="btn verm" data-act="wrong-study">오답만 풀기</button>` : ''}
        </div>
      </div>
      <div class="filters">
        <select data-wrong-filter>
          <option value="all"${subject === 'all' ? ' selected' : ''}>전체 과목</option>
          ${GD.SUB_ORDER.map(k => `<option value="${k}"${subject === k ? ' selected' : ''}>${SUB(k).name}</option>`).join('')}
        </select>
        <span style="font-size:11px;color:var(--ink-40)">${shown.length}장</span>
      </div>
      ${shown.length ? `<div class="rows">
        ${shown.map(q => `<div class="row" data-single="${q.id}">
          <div class="b">
            <div class="k"><span class="badge ${SUB(q.s).badge}">${SUB(q.s).name}</span>${q.ref ? `<span>${esc(q.ref)}</span>` : ''}${q.y ? `<span>${q.y}</span>` : ''}</div>
            <div class="q">${esc(q.q)}</div>
            <div class="a">정답 — ${esc((q.ans || '').replace(/\\n/g, ' '))}</div>
          </div>
          <button class="btn sm sec" data-clear="${q.id}" title="오답에서 빼기">해제</button>
          <span class="go"><svg width="7" height="12" viewBox="0 0 7 12" fill="none">${ICON.chev}</svg></span>
        </div>`).join('')}
      </div>` : `<div class="panel empty"><b>오답이 없습니다</b>학습 중 틀린 문제나 '다시'를 누른 문제가 여기에 자동으로 모입니다.</div>`}
    </div>`;
  }

  /* ---------------- 통계 ---------------- */
  function renderStats() {
    const o = GD.overall();
    const today = GD.todayStats();
    const h14 = GD.history14();
    const max = Math.max(1, ...h14.map(d => d.n));
    const all = GD.allSubjectStats();
    return `<div class="page">
      <div class="ph"><div><h2>학습 통계</h2><div class="psub">${esc(GD.examTitle())} · 전체 ${GD.total().toLocaleString()}문제</div></div></div>
      <div class="statgrid">
        <div class="stat"><div class="lb">오늘 학습</div><div class="v">${today.done}<i>문제</i></div><div class="s">정답 ${today.ok}문제</div></div>
        <div class="stat"><div class="lb">전체 진도</div><div class="v">${o.pct}<i>%</i></div><div class="s">${o.seen.toLocaleString()} / ${o.total.toLocaleString()}</div></div>
        <div class="stat"><div class="lb">정답률</div><div class="v">${o.acc}<i>%</i></div><div class="s">누적 ${o.reviews.toLocaleString()}회</div></div>
        <div class="stat"><div class="lb">연속 학습</div><div class="v">${GD.streak()}<i>일</i></div><div class="s">오답 ${GD.wrongIds().length}장</div></div>
      </div>
      <div class="panel" style="margin-top:12px">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <div style="font-size:12.5px;font-weight:700">최근 14일 학습량</div>
          <div style="font-size:10.5px;color:var(--ink-40)">하루 최대 ${max}문제</div>
        </div>
        <div class="chart">
          ${h14.map(d => `<div class="c ${d.today ? 'today' : ''}"><b>${d.n || ''}</b><i style="height:${Math.round(d.n / max * 82) + 3}px"></i><u>${d.label}</u></div>`).join('')}
        </div>
      </div>
      <div class="panel" style="margin-top:12px">
        <div style="font-size:12.5px;font-weight:700;margin-bottom:6px">과목별 현황</div>
        ${all.map(s => `<div class="subline">
          <span class="nm" style="color:${SUB(s.key).color}">${SUB(s.key).name}</span>
          <div class="full"><div class="sbar" style="height:5px"><i style="width:${s.pct}%;background:${SUB(s.key).bar}"></i></div></div>
          <span class="pg">${s.pct}%</span>
          <span class="dt">복습 ${s.due}</span>
        </div>`).join('')}
      </div>
      <div class="panel" style="margin-top:12px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div><div style="font-size:12.5px;font-weight:700">학습 기록 백업</div><div style="font-size:11px;color:var(--ink-40);margin-top:4px">진도·오답 노트를 파일로 내려받거나 되살릴 수 있습니다.</div></div>
          <div class="pillrow">
            <button class="btn sm sec" data-act="backup">내보내기</button>
            <button class="btn sm sec" data-act="restore">복원</button>
          </div>
        </div>
      </div>
    </div>`;
  }

  /* ---------------- 내 문제집 ---------------- */
  function renderDeck() {
    const customN = GD.custom.length;
    return `<div class="page">
      <div class="ph"><div><h2>내 문제집</h2><div class="psub">PDF · Anki(.apkg) · 엑셀(.xlsx/.csv) · JSON 문제집을 더할 수 있습니다</div></div></div>
      <div class="panel">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <div class="chipface c-bible" style="width:40px;height:40px;border-radius:12px;font-size:14px">암</div>
          <div style="flex:1;min-width:160px">
            <div style="font-size:13.5px;font-weight:700">${esc(GD.deck.name)}</div>
            <div style="font-size:11px;color:var(--ink-40);margin-top:3px">${GD.total().toLocaleString()}문제 · 5과목${customN ? ` · 직접 더한 문항 ${customN}개` : ''}</div>
          </div>
          <button class="btn sm sec" data-act="export-xlsx">엑셀로 내려받기</button>
        </div>
      </div>

      <div class="panel" style="margin-top:12px">
        <div class="drop" id="drop">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" style="color:#A0803F">${ICON.upSm}</svg>
          <b>문제집 파일 올리기</b>
          <span>파일을 끌어 놓거나 눌러서 고르세요<br>PDF · .apkg · .xlsx · .csv · .json</span>
          <div class="pillrow" style="margin-top:6px">
            <button class="btn sm" data-act="pick-file">파일 고르기</button>
            <button class="btn sm sec" data-act="template">엑셀 양식 받기</button>
          </div>
          <input type="file" id="fileInput" accept=".pdf,.apkg,.xlsx,.xls,.csv,.json" class="hidden">
        </div>
        <div class="note" style="margin-top:12px">
          엑셀·CSV는 첫 줄에 머리글을 두고 <b>문제 / 보기1 / 보기2 / 보기3 / 보기4 / 정답 / 해설 / 과목 / 연도</b> 순으로 적으면 됩니다.
          PDF는 글자를 읽어 문제·보기·정답을 자동으로 나눠 보여 주고, 미리보기에서 고친 뒤 등록합니다.
        </div>
      </div>

      <div class="panel" style="margin-top:12px">
        <div style="font-size:12.5px;font-weight:700;margin-bottom:8px">내보내기</div>
        <div class="pillrow">
          <button class="btn sm sec" data-act="export-xlsx">현재 문제집 (.xlsx)</button>
          <button class="btn sm sec" data-act="export-wrong-xlsx">오답 노트 (.xlsx)</button>
          <button class="btn sm sec" data-act="export-json">questions.json</button>
          ${GD.admin && GD.admin.isOn() ? `<button class="btn sm sec" data-go="#/admin">관리자 · PDF 내보내기</button>` : ''}
        </div>
      </div>

      ${customN ? `<div class="panel" style="margin-top:12px">
        <div style="font-size:12.5px;font-weight:700;margin-bottom:8px">직접 더한 문항 ${customN}개</div>
        <div class="pillrow">
          <button class="btn sm sec" data-go="#/admin">문항 관리에서 보기</button>
        </div>
      </div>` : ''}
    </div>`;
  }

  /* ---------------- 검색 ---------------- */
  function searchSheet(initial) {
    const html = `<div class="sheet wide" role="dialog" aria-label="문제 검색">
      <div class="sh-h">
        <div><h3>문제 검색</h3><p>${GD.total().toLocaleString()}문제 전체에서 낱말로 찾습니다</p></div>
        <button class="x" data-act="close-modal"><svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M1 1l10 10M11 1 1 11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
      </div>
      <div class="sh-b">
        <div class="searchbox"><svg width="15" height="15" viewBox="0 0 24 24" fill="none">${ICON.search}</svg>
          <input id="qSearch" type="search" placeholder="예) 창세기 1:28, 할례, 노회" value="${esc(initial || '')}" autocomplete="off">
        </div>
        <div id="searchOut" style="margin-top:12px"></div>
      </div>
    </div>`;
    openModal(html, {
      after: () => {
        const inp = $('#qSearch');
        const out = $('#searchOut');
        const run = () => {
          const kw = inp.value.trim();
          if (!kw) { out.innerHTML = `<div class="empty" style="padding:26px 4px">찾고 싶은 낱말을 입력해 주세요.<br>문제·보기·정답·해설에서 함께 찾습니다.</div>`; return; }
          const res = searchQuestions(kw);
          out.innerHTML = res.length
            ? `<div style="font-size:11px;color:var(--ink-40);margin-bottom:8px">${res.length}건${res.length >= 100 ? ' (상위 100건)' : ''}</div>
               <div class="rows">${res.slice(0, 100).map(q => `<div class="row" data-single="${q.id}">
                <div class="b"><div class="k"><span class="badge ${SUB(q.s).badge}">${SUB(q.s).name}</span>${q.ref ? `<span>${esc(q.ref)}</span>` : ''}</div>
                <div class="q">${hilite(q.q, kw)}</div>
                <div class="a">${hilite(q.ans || '', kw)}</div></div>
                <span class="go"><svg width="7" height="12" viewBox="0 0 7 12" fill="none">${ICON.chev}</svg></span></div>`).join('')}</div>`
            : `<div class="empty" style="padding:26px 4px">'${esc(kw)}'에 해당하는 문제가 없습니다.</div>`;
        };
        inp.addEventListener('input', run);
        run();
        setTimeout(() => inp.focus(), 60);
      }
    });
  }

  function hilite(text, kw) {
    const s = esc(text);
    try {
      const re = new RegExp('(' + kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      return s.replace(re, '<mark style="background:#F6E3B8;color:#14243D;padding:0 1px;border-radius:2px">$1</mark>');
    } catch (e) { return s; }
  }

  function searchQuestions(kw) {
    const k = kw.toLowerCase();
    const res = [];
    for (const q of GD.qs) {
      const hay = (q.q + ' ' + (q.o || []).join(' ') + ' ' + (q.ans || '') + ' ' + (q.ex || '') + ' ' + (q.ref || '') + ' ' + (q.t || ''));
      if (hay.toLowerCase().includes(k)) res.push(q);
    }
    // 질문에서 먼저 맞은 것을 위로
    res.sort((a, b) => {
      const ai = a.q.toLowerCase().indexOf(k), bi = b.q.toLowerCase().indexOf(k);
      return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
    });
    return res;
  }

  /* ---------------- 렌더 진입 ---------------- */
  function render(route) {
    if (!GD.ready) return;
    const active = route.name === 'study' ? (S.session && S.session.mode === 'wrong' ? 'wrong' : (isMobile() ? 'study' : 'home')) : route.name;
    renderSide(active);
    renderTabs(active === 'study' && !isMobile() ? 'home' : active);
    const view = $('#view');
    const y = S.scrollTo != null ? S.scrollTo : w.scrollY;
    let html = '';
    switch (route.name) {
      case 'home':
        html = isMobile() ? renderHome() : renderStudy();
        break;
      case 'study':
        html = renderStudy();
        break;
      case 'wrong':
        html = renderWrong();
        break;
      case 'stats':
        html = renderStats();
        break;
      case 'deck':
        html = renderDeck();
        break;
      case 'admin':
        html = w.GD.admin ? w.GD.admin.render() : '<div class="page"><div class="panel empty">관리자 화면을 불러오지 못했습니다.</div></div>';
        break;
      default:
        html = isMobile() ? renderHome() : renderStudy();
    }
    view.innerHTML = html;
    renderTop(route.name);
    if (S.scrollTo != null) {
      requestAnimationFrame(() => w.scrollTo(0, S.scrollTo));
      S.scrollTo = null;
    }
  }

  function renderAll() {
    if (w.GD && w.GD.renderAll) w.GD.renderAll();
    else render({ name: 'home' });
  }

  w.UI = {
    esc, nl2br, toast, openModal, closeModal, render, renderAll, renderTop, renderSide, renderTabs,
    startSession, ensureSession, curQ, advance, S, isMobile, searchSheet, searchQuestions, VERSES, ICON,
    get revealed() { return S.revealed; },
    set revealed(v) { S.revealed = v; },
    pick(i) { S.picked = i; },
    answer(ok) { S.correct = ok; }
  };
})(window);
