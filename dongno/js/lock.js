/**
 * lock.js — 회원용 배포본의 첫 화면(로그인)과 앱 시작.
 *
 * 명단은 이 파일에도 index.html 에도 없다. 앱을 열면 서버(Apps Script 웹앱)에
 * 비밀번호를 보내 확인을 받고, 통과한 기기에만 명단이 내려온다.
 *
 *   · 처음 비밀번호는 0000 이다. 들어오면 곧바로 새 비밀번호를 정하게 하고,
 *     정하기 전에는 명단을 보여 주지 않는다(서버도 mustChange 로 막는다).
 *   · 한 번 들어온 기기는 세션을 기억해 다시 묻지 않는다. [잠금]을 누르면 지운다.
 *     (localStorage와 함께 쿠키 gd_dn_session 에도 적어, localStorage가 지워지는 기기에서도 기억한다.)
 *   · 사진은 서버가 준 열쇠로만 풀리는 묶음(photos.bin)으로 따로 받아 붙인다.
 *   · 인터넷이 없으면 지난번에 받아 둔 자료로 연다(인증을 통과했던 기기에서만).
 */
(() => {
  const SELF = (document.currentScript && document.currentScript.src) || location.href;
  const SESSION = 'gd_member_session_v2';
  // localStorage가 지워지는 폰·인앱 브라우저에서도 로그인을 기억하도록 같은 세션을 쿠키에도 적는다.
  const SESSION_COOKIE = 'gd_dn_session';
  const SESSION_COOKIE_MAX_AGE = 180 * 24 * 60 * 60; // 서버 회원 세션(MEMBER_DAYS = 180일)과 같은 기간
  const BASE_URL = new URL('../data/base.json', SELF).href;
  const PHOTO_URL = new URL('../photos.bin', SELF).href;
  const PHOTO_VERSION = '20261207a';

  const lock = document.getElementById('lock');
  const form = document.getElementById('lock-form');
  const input = document.getElementById('lock-pw');
  const errorNode = document.getElementById('lock-error');
  const submit = document.getElementById('lock-submit');
  const progress = document.getElementById('lock-progress');
  const relock = document.getElementById('lock-again');
  const installBtn = document.getElementById('install-app');

  const changeForm = document.getElementById('lock-change');
  const changeNew = document.getElementById('lock-new');
  const changeNew2 = document.getElementById('lock-new2');
  const changeError = document.getElementById('lock-change-error');
  const changeSubmit = document.getElementById('lock-change-submit');
  const changeBack = document.getElementById('lock-change-back');
  const lockSub = document.getElementById('lock-sub');

  const pwButton = document.getElementById('member-pw');
  const pwOverlay = document.getElementById('pw-overlay');
  const pwForm = document.getElementById('pw-form');
  const pwCurrent = document.getElementById('pw-current');
  const pwNew = document.getElementById('pw-new');
  const pwNew2 = document.getElementById('pw-new2');
  const pwError = document.getElementById('pw-error');
  const pwNote = document.getElementById('pw-note');
  const pwCancel = document.getElementById('pw-cancel');
  const pwSubmit = document.getElementById('pw-submit');

  let pendingPassword = '';
  let currentSession = null;
  let api = null;

  function server() {
    if (!api) api = import(new URL('sheet.js', SELF).href);
    return api;
  }

  function showError(message) {
    if (!errorNode) return;
    errorNode.textContent = message;
    errorNode.hidden = !message;
  }

  function setBusy(busy, message) {
    if (submit) submit.disabled = busy || !input || !input.value.trim();
    if (progress) {
      progress.hidden = !busy;
      if (busy && message) progress.textContent = message;
    }
    if (lock) lock.classList.toggle('is-opening', busy);
  }

  /* 기억해 둔 세션을 서버에 확인하는 동안 — 비밀번호 칸을 숨기고 로고 둘레 불빛만 보인다. */
  function setChecking(checking) {
    if (lock) lock.classList.toggle('is-checking', checking);
  }

  function setChangeBusy(busy) {
    if (!changeSubmit) return;
    changeSubmit.disabled = busy || !changeNew.value.trim() || !changeNew2.value.trim();
    changeSubmit.textContent = busy ? '정하는 중입니다…' : '이 비밀번호로 정하기';
  }

  function showChange() {
    if (!changeForm) return;
    form.hidden = true;
    if (lockSub) lockSub.hidden = true;
    changeForm.hidden = false;
    if (progress) progress.hidden = true;
    if (changeError) changeError.hidden = true;
    setChangeBusy(false);
    if (changeNew) changeNew.focus();
  }

  function showLogin(message) {
    if (!changeForm) return;
    changeForm.hidden = true;
    form.hidden = false;
    if (lockSub) lockSub.hidden = false;
    setBusy(false, '');
    showError(message || '');
    if (input) input.focus();
  }

  /* ── 앱 시작 ─────────────────────────────────────── */

  async function baseSeed() {
    const res = await fetch(BASE_URL, { cache: 'no-cache' });
    if (!res.ok) throw new Error('기본 자료를 읽지 못했습니다.');
    return res.json();
  }

  async function startApp(payload) {
    const mod = await server();
    const base = await baseSeed();
    const seed = mod.mergeSeed(base, payload.data);
    window.__SEED_BASE__ = seed;
    window.__DIRECTORY_SEED__ = seed;
    window.__LOCKED_DEPLOY__ = true;
    document.documentElement.setAttribute('data-unlocked', '1');
    if (lock) {
      lock.classList.add('is-done');
      setTimeout(() => { lock.hidden = true; }, 220);
    }

    // 사진은 앱을 띄운 뒤에 따로 받아 붙인다(첫 화면이 기다리지 않게).
    if (payload.photoKey) loadPhotos(seed, payload.photoKey);

    await import(new URL('app.js', SELF).href);
  }

  async function loadPhotos(seed, photoKey) {
    try {
      const res = await fetch(`${PHOTO_URL}?v=${PHOTO_VERSION}`, { cache: 'default' });
      if (!res.ok) return;
      const bundle = await (await server()).decryptPhotos(await res.arrayBuffer(), photoKey);
      if (!bundle) return;
      (await server()).attachPhotos(seed, bundle);
      window.dispatchEvent(new CustomEvent('imyeongbu:photos'));
    } catch (err) {
      console.warn('사진을 붙이지 못했습니다', err);
    }
  }

  /* ── 세션 ─────────────────────────────────────────── */

  function readCookieSession() {
    try {
      const parts = (document.cookie || '').split(';');
      for (let i = 0; i < parts.length; i += 1) {
        const part = parts[i].trim();
        if (part.indexOf(SESSION_COOKIE + '=') === 0) {
          const raw = part.slice(SESSION_COOKIE.length + 1);
          if (!raw) return null;
          return JSON.parse(decodeURIComponent(raw));
        }
      }
    } catch (err) { /* 무시 */ }
    return null;
  }

  function writeCookieSession(session) {
    try {
      document.cookie = SESSION_COOKIE + '=' + encodeURIComponent(JSON.stringify(session))
        + '; Path=/; Max-Age=' + SESSION_COOKIE_MAX_AGE + '; SameSite=Lax; Secure';
    } catch (err) { /* 무시 */ }
  }

  function clearCookieSession() {
    try {
      document.cookie = SESSION_COOKIE + '=; Path=/; Max-Age=0; SameSite=Lax; Secure';
    } catch (err) { /* 무시 */ }
  }

  function readSession() {
    let session = null;
    try {
      const raw = localStorage.getItem(SESSION);
      if (raw) session = JSON.parse(raw);
    } catch (err) { session = null; }
    if (session && session.sid) return session;
    // localStorage에 없으면(지워진 기기·인앱 브라우저) 쿠키에 적어 둔 세션으로 되살린다.
    const fromCookie = readCookieSession();
    if (fromCookie && fromCookie.sid) {
      try { localStorage.setItem(SESSION, JSON.stringify(fromCookie)); } catch (err) { /* 무시 */ }
      return fromCookie;
    }
    return session;
  }

  function writeSession(session) {
    try { localStorage.setItem(SESSION, JSON.stringify(session)); } catch (err) { /* 무시 */ }
    if (session && session.sid) writeCookieSession(session);
  }

  function clearSession() {
    try { localStorage.removeItem(SESSION); } catch (err) { /* 무시 */ }
    clearCookieSession();
  }

  /** 지난 배포본이 기기에 남긴 열쇠·자료를 지운다(지금은 서버가 기준).
   *  관리자 세션(gd_offline_<id>_session)만은 남긴다 — 앱을 다시 열어도 관리자 화면이 바로 열린다. */
  function cleanOldLocal() {
    try {
      localStorage.removeItem('gd_lock_key');
      Object.keys(localStorage).forEach((key) => {
        if (key.indexOf('gd_offline_') !== 0) return;
        if (/_session$/.test(key)) return;
        localStorage.removeItem(key);
      });
    } catch (err) { /* 무시 */ }
  }

  /** 마스터 열쇠로 열었을 때 — 관리자 세션을 이 기기 앱 저장소(시드 저장소)에 넣는다.
   *  서버(admin-login)로 들어온 마스터 세션과 같은 모양이라 admin.js 가 그대로 연다. */
  function writeMasterAdmin(payload) {
    const now = new Date();
    const session = {
      id: 'master',
      issuedAt: now.toISOString(),
      // 관리자 세션은 서버(Code.gs ADMIN_DAYS = 30일)와 같은 기간으로 둔다.
      expiresAt: new Date(now.getTime() + 30 * 24 * 3600 * 1000).toISOString(),
      mode: 'server',
      aid: payload.aid || '',
      master: true,
      adminAccount: payload.adminAccount || 'Church'
    };
    try { localStorage.setItem('gd_offline_gd7f3k_session', JSON.stringify(session)); } catch (err) { /* 무시 */ }
    // localStorage가 지워지는 기기에서도 남도록 쿠키에도 한 벌 적어 둔다(storage.js 와 같은 이름).
    try {
      document.cookie = 'gd_dn_admin_session=' + encodeURIComponent(JSON.stringify(session))
        + '; Path=/; Max-Age=' + (24 * 30 * 3600) + '; SameSite=Lax; Secure';
    } catch (err) { /* 무시 */ }
    // 탭을 닫아도 관리자 자격(aid)이 남도록 sessionStorage뿐 아니라 localStorage에도 둔다.
    try {
      localStorage.setItem('gd_admin_aid', payload.aid || '');
      localStorage.setItem('gd_admin_id', 'master');
    } catch (err) { /* 무시 */ }
    try {
      sessionStorage.setItem('gd_admin_aid', payload.aid || '');
      sessionStorage.setItem('gd_admin_id', 'master');
    } catch (err) { /* 무시 */ }
    window.__MASTER_UNLOCK__ = true;
  }

  async function accept(payload, password) {
    currentSession = {
      sid: payload.sid || '',
      photoKey: payload.photoKey || '',
      savedAt: Date.now(),
      orgId: 'gd7f3k'
    };
    writeSession(currentSession);
    if (payload.master && payload.aid) writeMasterAdmin(payload);
    try {
      const mod = await server();
      mod.saveCache(payload.data);
    } catch (err) { /* 무시 */ }
    pendingPassword = password || '';
    await startApp(payload);
  }

  /* 이 기기에 받아 둔 명단으로 연다 — 서버가 0000을 받아 주지 못하는 때의 길(2026-12-22). */
  async function openFromCache(password, mod) {
    let cached = null;
    try { cached = mod.loadCache(); } catch (err) { cached = null; }
    if (!cached || !cached.data) return false;
    const prev = readSession();
    currentSession = {
      sid: (prev && prev.sid) || '',
      photoKey: (prev && prev.photoKey) || '',
      savedAt: Date.now(),
      orgId: 'gd7f3k'
    };
    writeSession(currentSession);
    pendingPassword = password || '';
    await startApp({ data: cached.data, photoKey: currentSession.photoKey });
    return true;
  }

  async function login(password) {
    const mod = await server();
    let res = null;
    try { res = await mod.memberLogin(password); } catch (err) { res = null; }
    if (res && res.ok === true) {
      if (res.mustChange) {
        // 0000(회원 첫 비밀번호)은 새 비밀번호를 강제하지 않는다 — 이 기기에 받아 둔 명단으로 그대로 연다.
        if (String(password || '').trim() === '0000' && await openFromCache(password, mod)) return { ok: true, local: true };
        pendingPassword = password;
        return { mustChange: true };
      }
      await accept(res, password);
      return { ok: true };
    }
    const error = res && res.error;
    // 인터넷이 없어 서버에 닿지 못했을 때만 — 이 기기에 받아 둔 명단이 있으면 0000 으로 연다(2026-12-22).
    // 서버가 0000 을 거절하면(관리자가 새 회원 비밀번호를 정한 뒤) 열지 않는다(2027-01-01).
    if (!res && String(password || '').trim() === '0000' && await openFromCache(password, mod)) return { ok: true, local: true };
    if (error === 'wrong-password') throw new Error('비밀번호가 맞지 않습니다.');
    if (!error) throw new Error('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
    throw new Error(error);
  }

  async function change(password, next) {
    const mod = await server();
    const res = await mod.memberChange(password, next);
    if (res.ok !== true) {
      const err = new Error(res.error === 'wrong-password' ? '현재 비밀번호가 맞지 않습니다.' : (res.error || '바꾸지 못했습니다.'));
      throw err;
    }
    await accept(res, next);
    return { ok: true };
  }

  /* ── 로그인 화면 ─────────────────────────────────── */

  if (input) {
    input.addEventListener('input', () => {
      showError('');
      setBusy(false, '');
    });
    input.addEventListener('focus', () => { input.select(); });
  }

  /* 비밀번호 바꾸기 — 강제가 아니라 선택. 지금 쓰는 비밀번호를 넣고 이 링크를 누르면 바꾸는 화면이 열린다. */
  const changeOpen = document.getElementById('lock-change-open');
  if (changeOpen) {
    changeOpen.addEventListener('click', () => {
      const typed = (input && input.value ? input.value : '').trim();
      if (!typed) { showError('지금 쓰시는 비밀번호를 먼저 넣어 주세요.'); if (input) input.focus(); return; }
      pendingPassword = typed;
      showChange();
    });
  }

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const password = (input.value || '').trim();
      if (!password) return;
      showError('');
      setBusy(true, '비밀번호를 확인하는 중입니다…');
      try {
        const result = await login(password);
        if (result && result.mustChange) {
          setBusy(false, '');
          showChange();
        }
      } catch (err) {
        showError(err && err.message ? err.message : '비밀번호가 맞지 않습니다.');
        setBusy(false, '');
        input.value = '';
        input.focus();
      }
    });
  }

  if (changeForm) {
    const typed = () => {
      setChangeBusy(false);
      if (changeError) changeError.hidden = true;
    };
    changeNew.addEventListener('input', typed);
    changeNew2.addEventListener('input', typed);
    changeForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const next = (changeNew.value || '').trim();
      const again = (changeNew2.value || '').trim();
      const bad = (message) => {
        changeError.textContent = message;
        changeError.hidden = false;
      };
      if (next.length < 8) return bad('새 비밀번호는 8자 이상으로 정해 주세요.');
      if (next !== again) return bad('두 번 넣은 값이 같지 않습니다.');
      if (next === '0000' || next === '1004') return bad('처음 받은 값은 쓸 수 없습니다. 다른 비밀번호로 정해 주세요.');
      setChangeBusy(true);
      changeError.hidden = true;
      try {
        await change(pendingPassword, next);
      } catch (err) {
        changeError.textContent = err && err.message ? err.message : '바꾸지 못했습니다.';
        changeError.hidden = false;
        setChangeBusy(false);
      }
    });
  }

  if (changeBack) {
    changeBack.addEventListener('click', () => {
      pendingPassword = '';
      changeNew.value = '';
      changeNew2.value = '';
      showLogin('');
      if (input) { input.value = ''; input.focus(); }
    });
  }

  /* ── 앱 안에서 비밀번호 바꾸기 ────────────────────── */

  function openPwOverlay() {
    if (!pwOverlay) return;
    [pwCurrent, pwNew, pwNew2].forEach((node) => { if (node) node.value = ''; });
    if (pwError) pwError.hidden = true;
    if (pwNote) pwNote.hidden = true;
    pwOverlay.hidden = false;
    if (pwCurrent) pwCurrent.focus();
  }

  function closePwOverlay() {
    if (pwOverlay) pwOverlay.hidden = true;
  }

  if (pwButton) pwButton.addEventListener('click', openPwOverlay);
  if (pwCancel) pwCancel.addEventListener('click', closePwOverlay);
  if (pwOverlay) {
    pwOverlay.addEventListener('click', (event) => {
      if (event.target === pwOverlay) closePwOverlay();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !pwOverlay.hidden) closePwOverlay();
    });
  }

  if (pwForm) {
    pwForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const current = (pwCurrent.value || '').trim();
      const next = (pwNew.value || '').trim();
      const again = (pwNew2.value || '').trim();
      const bad = (message) => {
        pwError.textContent = message;
        pwError.hidden = false;
      };
      if (!current) return bad('지금 쓰는 비밀번호를 넣어 주세요.');
      if (next.length < 8) return bad('새 비밀번호는 8자 이상으로 정해 주세요.');
      if (next !== again) return bad('두 번 넣은 값이 같지 않습니다.');
      if (next === '0000' || next === '1004') return bad('처음 받은 값은 쓸 수 없습니다.');
      pwError.hidden = true;
      pwSubmit.disabled = true;
      pwSubmit.textContent = '바꾸는 중입니다…';
      try {
        const session = readSession();
        const mod = await server();
        const res = await mod.memberSet(session && session.sid, current, next);
        if (res.ok !== true) throw new Error(res.error === 'wrong-password' ? '지금 쓰는 비밀번호가 맞지 않습니다.' : (res.error || '바꾸지 못했습니다.'));
        pwNote.textContent = '비밀번호를 바꿨습니다. 다음에 들어올 때 이 비밀번호를 넣어 주세요.';
        pwNote.hidden = false;
        [pwCurrent, pwNew, pwNew2].forEach((node) => { if (node) node.value = ''; });
      } catch (err) {
        bad(err && err.message ? err.message : '바꾸지 못했습니다.');
      } finally {
        pwSubmit.disabled = false;
        pwSubmit.textContent = '바꾸기';
      }
    });
  }

  /* ── 설치 단추 ───────────────────────────────────── */

  let installEvent = null;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installEvent = event;
    if (installBtn) installBtn.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    if (installBtn) installBtn.hidden = true;
  });
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!installEvent) return;
      installEvent.prompt();
      try {
        const choice = await installEvent.userChoice;
        if (choice && choice.outcome === 'accepted') installBtn.hidden = true;
      } catch (err) { /* 무시 */ }
      installEvent = null;
    });
  }

  /* ── 다시 잠그기 ─────────────────────────────────── */

  if (relock) {
    relock.addEventListener('click', async () => {
      const session = readSession();
      try {
        const mod = await server();
        if (session && session.sid) mod.logout(session.sid);
      } catch (err) { /* 무시 */ }
      clearSession();
      location.reload();
    });
  }

  /* ── 시작 ───────────────────────────────────────── */

  (async () => {
    cleanOldLocal();

    // 받은 주소에 비밀번호가 들어 있으면(#pw=) 넣지 않아도 바로 연다.
    const hash = (location.hash || '').replace(/^#/, '');
    let linked = '';
    if (hash) {
      try { linked = (new URLSearchParams(hash).get('pw') || '').trim(); } catch (err) { linked = ''; }
      if (linked) {
        try { history.replaceState(null, '', location.pathname + location.search); } catch (err) { /* 무시 */ }
      }
    }

    currentSession = readSession();

    // 이 기기에 남은 세션으로 먼저 열어 본다.
    if (currentSession && currentSession.sid) {
      setChecking(true);
      setBusy(true, '명단을 불러오는 중입니다…');
      try {
        const mod = await server();
        const res = await mod.fetchData(currentSession.sid);
        if (res.ok === true) {
          currentSession.photoKey = res.photoKey || currentSession.photoKey;
          writeSession(currentSession);
          mod.saveCache(res.data);
          await startApp(res);
          return;
        }
        if (res.error === 'session-expired') clearSession();
        throw new Error(res.error || 'no-session');
      } catch (err) {
        // 인터넷이 없거나 서버가 응답하지 않으면 지난번 자료로 연다.
        const cached = await (await server()).loadCache();
        if (cached && cached.data) {
          try {
            await startApp({ data: cached.data, photoKey: currentSession.photoKey });
            return;
          } catch (err2) { /* 아래에서 로그인 화면 */ }
        }
        setChecking(false);
        setBusy(false, '');
      }
    }

    if (linked) {
      setChecking(false);
      if (input) input.value = linked;
      setBusy(true, '받은 주소로 들어가는 중입니다…');
      try {
        const result = await login(linked);
        if (result && result.mustChange) {
          setBusy(false, '');
          showChange();
        }
      } catch (err) {
        setBusy(false, '');
        if (input) input.value = '';
        showError(err && err.message ? err.message : '받은 주소의 비밀번호가 맞지 않습니다.');
      }
      return;
    }

    setChecking(false);
    setBusy(false, '');
  })();

  // 설치·오프라인용 서비스 워커(웹 주소로 열었을 때만).
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker
      .register(new URL('../sw.js', SELF).href, { scope: new URL('../', SELF).href, updateViaCache: 'none' })
      .catch((err) => console.warn('서비스 워커 등록 실패', err));
  }
})();
