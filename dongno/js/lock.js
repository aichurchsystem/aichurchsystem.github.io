/**
 * lock.js — 회원용 배포본(index.html)의 비밀번호 잠금.
 *
 * 명단·사진은 암호문으로만 HTML 안에 들어 있다(`<script type="application/json" id="sealed">`).
 * 비밀번호를 넣으면 WebCrypto 의 PBKDF2(SHA-256) 로 열쇠를 만들고 AES-GCM 으로 풀어
 * `window.__DIRECTORY_SEED__` 에 넣은 다음에야 앱(app.js)을 읽어 들인다.
 *
 *   · 한 번 넣은 기기에서는 다시 묻지 않는다 — 푼 열쇠(32바이트)만 기기에 둔다.
 *   · 표지 아래 [잠금] 을 누르면 그 열쇠를 지우고 다시 비밀번호를 묻는다.
 *   · 서비스 워커를 등록해 설치·오프라인에서도 열린다.
 */
(() => {
  const KEY_STORE = 'gd_lock_key';
  const SELF = (document.currentScript && document.currentScript.src) || location.href;

  const sealedNode = document.getElementById('sealed');
  const lock = document.getElementById('lock');
  const form = document.getElementById('lock-form');
  const input = document.getElementById('lock-pw');
  const errorNode = document.getElementById('lock-error');
  const submit = document.getElementById('lock-submit');
  const progress = document.getElementById('lock-progress');
  const relock = document.getElementById('lock-again');
  const installBtn = document.getElementById('install-app');

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  function fromB64(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function toB64(bytes) {
    let text = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      text += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(text);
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

  async function deriveKeyBits(password, salt, iterations) {
    const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
      material,
      256
    );
    return new Uint8Array(bits);
  }

  async function decryptSeed(bits, sealed) {
    const key = await crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['decrypt']);
    const buffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(sealed.iv) },
      key,
      fromB64(sealed.ct)
    );
    return JSON.parse(decoder.decode(buffer));
  }

  async function startApp(seed) {
    // 관리자가 '시찰원 배포용 파일'로 저장할 때 넣은 자료가 있으면 그것을 쓴다.
    seed = window.__INMYEONG_STATE__ || seed;
    window.__SEED_BASE__ = seed;
    window.__DIRECTORY_SEED__ = seed;
    window.__LOCKED_DEPLOY__ = true;
    document.documentElement.setAttribute('data-unlocked', '1');
    if (lock) {
      lock.classList.add('is-done');
      setTimeout(() => { lock.hidden = true; }, 220);
    }
    // 파일 하나로 나눔 주는 배포용은 앱 본문을 파일 안에 넣어 두고 여기서 읽어 들인다.
    const inlineId = window.__APP_MODULE_ID__;
    if (inlineId) {
      const node = document.getElementById(inlineId);
      if (!node) throw new Error('앱 본문을 찾지 못했습니다.');
      const blob = new Blob([node.textContent], { type: 'text/javascript' });
      const url = URL.createObjectURL(blob);
      await import(url);
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      return;
    }
    await import(new URL('app.js', SELF).href);
  }

  /**
   * 시트에서 최신 명단을 받아 온다(배포본에만 있다).
   *   · 성공하면 그것을 쓰고 기기에 남긴다.
   *   · 실패하면 지난번 받은 자료 → 그것도 없으면 내장 자료 순으로 쓴다.
   */
  async function withSheet(seed) {
    // 파일 하나로 열었을 때는(배포용 파일) 시트 연동이 없다.
    if (location.protocol === 'file:') return seed;
    let mod = null;
    try {
      mod = await import(new URL('sheet.js', SELF).href);
    } catch (err) {
      return seed;
    }
    if (!mod || !mod.configured()) return seed;
    const cached = mod.loadCache();
    const merged = cached ? mod.mergeSeed(seed, cached) : seed;
    try {
      const fresh = await mod.fetchSheet(6000);
      mod.saveCache(fresh);
      return mod.mergeSeed(seed, fresh);
    } catch (err) {
      return merged;
    }
  }

  async function unlockWithBits(bits, sealed, remember) {
    const seed = await decryptSeed(bits, sealed);
    forgetLinkPassword();
    if (remember) {
      try { localStorage.setItem(KEY_STORE, toB64(bits)); } catch (_) { /* 저장 못 해도 이번에는 열린다 */ }
    }
    await startApp(await withSheet(seed));
  }

  /* ── 주소에 비밀번호가 들어 있는 링크(#pw=…) ─────────
   * 관리자 화면의 '링크만 있으면 바로 열리는 주소'로 받은 경우,
   * 비밀번호를 넣지 않아도 열리고 주소창에서는 곧 지워진다.
   */

  function linkPassword() {
    const raw = (location.hash || '').replace(/^#/, '');
    if (!raw) return '';
    try { return (new URLSearchParams(raw).get('pw') || '').trim(); } catch (_) { return ''; }
  }

  function forgetLinkPassword() {
    if (!location.hash) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (_) { /* 무시 */ }
  }

  /* ── 설치 단추(beforeinstallprompt) ─────────────── */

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
      } catch (_) { /* 무시 */ }
      installEvent = null;
    });
  }

  /* ── 다시 잠그기 ─────────────────────────────────── */

  if (relock) {
    relock.addEventListener('click', () => {
      try { localStorage.removeItem(KEY_STORE); } catch (_) { /* 무시 */ }
      location.reload();
    });
  }

  /* ── 시작 ───────────────────────────────────────── */

  let sealed = null;
  try {
    sealed = JSON.parse(sealedNode.textContent);
  } catch (err) {
    console.error('암호문을 읽지 못했습니다', err);
  }

  if (!sealed || !sealed.ct) {
    showError('인명부 자료를 읽지 못했습니다. 링크를 다시 열어 주세요.');
    return;
  }

  if (input) {
    input.addEventListener('input', () => {
      showError('');
      setBusy(false, '');
    });
  }

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const password = (input.value || '').trim();
      if (!password) return;
      showError('');
      setBusy(true, '비밀번호를 확인하고 명단을 여는 중입니다…');
      try {
        const bits = await deriveKeyBits(password, fromB64(sealed.salt), sealed.iterations);
        await unlockWithBits(bits, sealed, true);
      } catch (err) {
        const box = lock;
        if (box) box.classList.remove('is-opening');
        showError('비밀번호가 올바르지 않습니다.');
        setBusy(false, '');
        input.value = '';
        input.focus();
      }
    });
  }

  // 한 번 넣은 기기 — 저장해 둔 열쇠로 바로 연다.
  (async () => {
    let saved = null;
    try { saved = localStorage.getItem(KEY_STORE); } catch (_) { /* 무시 */ }
    if (saved) {
      setBusy(true, '명단을 여는 중입니다…');
      try {
        await unlockWithBits(fromB64(saved), sealed, false);
        return;
      } catch (err) {
        try { localStorage.removeItem(KEY_STORE); } catch (_) { /* 무시 */ }
        setBusy(false, '');
        if (input) input.focus();
      }
    }

    // 받은 주소에 비밀번호가 들어 있으면(#pw=) 넣지 않아도 바로 연다.
    const linked = linkPassword();
    if (!linked) return;
    if (input) input.value = linked;
    setBusy(true, '받은 주소로 명단을 여는 중입니다…');
    try {
      const bits = await deriveKeyBits(linked, fromB64(sealed.salt), sealed.iterations);
      await unlockWithBits(bits, sealed, true);
    } catch (err) {
      setBusy(false, '');
      if (input) { input.value = ''; input.focus(); }
      showError('받은 주소의 비밀번호가 지금 인명부와 맞지 않습니다. 노회에 새 비밀번호를 문의해 주세요.');
    }
  })();

  // 설치·오프라인용 서비스 워커(웹 주소로 열었을 때만).
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker
      .register(new URL('../sw.js', SELF).href, { scope: new URL('../', SELF).href })
      .catch((err) => console.warn('서비스 워커 등록 실패', err));
  }
})();
