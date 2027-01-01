/**
 * admin.js — 관리자 화면(로그인·인명·엑셀 등록·교회·자료·설정).
 * 노회(tenant)마다 자기 계정·세션·명단만 다룬다.
 */

import { filterMembers, sortMembers, initialOf, distinctValues } from './search.js';
import {
  COLUMNS, TEMPLATE_GUIDE_ROWS, templateCsv, templateSheetRows,
  parseTable, tableToCandidates, membersToCsv, downloadText, downloadBytes
} from './csv.js';
import { buildXlsx, readXlsx } from './xlsx.js';
import { buildOfflineHtml } from './offline.js';
import {
  $, $$, escapeHtml, debounce, toast, confirmDialog, formatDateTime, copyText, lockScroll
} from './util.js';

const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const OFFICER_ROLES = ['노회장', '부노회장', '서기', '부서기', '회의록서기', '부회의록서기', '회계', '부회계'];
const TABS = ['members', 'excel', 'churches', 'sachal', 'texts', 'data', 'settings', 'manual'];
const DEFAULT_ADMIN_ID = 'Church';
const DEFAULT_ADMIN_PW = '0000';
/* 마스터 열쇠는 서버(admin-login)만 확인한다 — 앱 소스에는 그 값을 두지 않는다.
   아이디가 무엇이든(비어 있어도) 서버가 마스터 열쇠로 통과시키면 그 세션이 master 가 된다(2027-01-01). */
function isLocalDefaultLogin(id, pw) {
  const clean = String(id || '').trim().toLowerCase();
  return (clean === '' || clean === DEFAULT_ADMIN_ID.toLowerCase())
    && String(pw || '').trim() === DEFAULT_ADMIN_PW;
}
/* 관리자 아이디 규칙(2026-12-22) — 서버 adminIdProblem_ 과 같은 규칙. 빈 값이면 '바꾸지 않음'. */
function adminIdProblem(id) {
  const next = String(id || '').trim();
  if (!next) return '';
  if (next.length < 2 || next.length > 30) return '아이디는 영문·숫자 2~30자로 정해 주세요.';
  if (!/^[A-Za-z0-9]+$/.test(next)) return '아이디는 영문과 숫자만 쓸 수 있습니다(공백·기호 불가).';
  if (next.toLowerCase() === 'master') return '이 아이디는 쓸 수 없습니다. 다른 아이디로 정해 주세요.';
  return '';
}

export function setupAdmin(ctx) {
  const state = ctx.state;
  const appStorage = ctx.storage;

  let adminQuery = '';
  let adminFilters = { rank: '', church: '', position: '' };
  let churchQuery = '';
  let editingId = '';
  let editingChurchId = '';
  let pendingPhoto = null; // null = 그대로, '' = 지움, 문자열 = 새 사진
  let pendingBackground = null;
  let pendingChurchPhoto = null;
  let pendingLogo = null;
  let pendingHero = null;
  let officersDraft = [];
  let educationDraft = [];
  let sachalDraft = [];
  let sachalConfirmedDelete = new Set();
  let excelPreview = null;
  let selectedFont = '보통';

  /* ── 공통 ───────────────────────────────────────── */

  function tenant() { return state.tenantId; }
  function org() { return state.org || {}; }

  function stamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  }

  function fileBase() {
    return `${org().presbytery || '노회'}_인명부_`;
  }

  function monthOf(asOf) {
    const m = String(asOf || '').match(/(\d{4})\D+(\d{1,2})/);
    if (!m) return `2026.10`;
    return `${m[1]}.${String(m[2]).padStart(2, '0')}`;
  }

  async function refreshSession() {
    state.adminSession = await appStorage().getSession(tenant());
    return state.adminSession;
  }

  /* ── 화면 전환 ──────────────────────────────────── */

  function hideAuthScreens() {
    ['#admin-login', '#admin-setup', '#admin-reset', '#admin-newpw', '#admin-cred-gate'].forEach((sel) => { const n = $(sel); if (n) n.hidden = true; });
  }

  function showLogin(message = '') {
    hideAuthScreens();
    $('#admin-panel').hidden = true;
    $('#admin-login').hidden = false;
    $('#login-pw').value = '';
    const err = $('#login-error');
    if (message) { err.textContent = message; err.hidden = false; } else { err.hidden = true; }
    updateLoginButton();
    ($('#login-id').value ? $('#login-pw') : $('#login-id')).focus();
  }

  async function showSetup(message = '') {
    hideAuthScreens();
    $('#admin-panel').hidden = true;
    $('#admin-setup').hidden = false;
    const err = $('#setup-error');
    if (message) { err.textContent = message; err.hidden = false; } else { err.hidden = true; }
    $('#setup-code').focus();
  }

  /* ── 서버 인증 ───────────────────────────────────
   * 관리자 화면은 서버(Apps Script)가 관리자임을 확인해 준 경우에만 열린다.
   * 회원 비밀번호로는 관리자 로그인이 되지 않는다(서버가 따로 확인한다).
   */

  let pendingAdmin = null; // 첫 로그인에서 새 비밀번호를 정하기 전까지

  async function adminApi() {
    try {
      return await import(new URL('sheet.js', import.meta.url).href);
    } catch (err) {
      return null;
    }
  }

  async function open() {
    hideAuthScreens();
    await refreshSession();
    if (state.adminSession && (state.adminSession.mode === 'server' || state.adminSession.mode === 'local')) {
      await showPanel();
      return;
    }
    $('#login-id').value = DEFAULT_ADMIN_ID;
    showLogin();
  }

  function closeToDirectory() {
    ctx.showDirectory();
  }

  async function finishAdminLogin(id, pw, aid, extra = null) {
    const session = ctx.newSession(id);
    session.mode = 'server';
    session.aid = aid;
    if (extra && extra.master) {
      session.master = true;
      session.adminAccount = extra.adminAccount || DEFAULT_ADMIN_ID;
    }
    await appStorage().setSession(tenant(), session);
    state.adminSession = session;
    const mod = await adminApi();
    if (mod) mod.rememberAdmin(aid, id);
    $('#login-pw').value = '';
    await showPanel();
    toast('관리자로 로그인했습니다.');
  }

  /* 서버가 없거나 막혀도 — 0000(초기값, Church 계정)은 이 기기에서 관리자 화면을 연다.
     (명단은 서버에서 오므로 이 기기에 있는 자료만 보이고, 시트 저장은 서버가 붙어야 된다) */
  async function finishLocalAdminLogin(id) {
    const session = ctx.newSession(id || DEFAULT_ADMIN_ID);
    session.mode = 'local';
    await appStorage().setSession(tenant(), session);
    state.adminSession = session;
    $('#login-pw').value = '';
    await showPanel();
    toast('관리자로 로그인했습니다.');
    toast('서버 연결 실패 — 0000으로 관리자 화면은 열었습니다. 수정 내용은 이 기기에만 저장됩니다.', 5600);
  }

  function updateLoginButton() {
    const id = $('#login-id').value.trim();
    const pw = $('#login-pw').value;
    // 아이디가 비어 있어도 비밀번호만 있으면 누를 수 있다(확인은 서버가 한다).
    $('#login-submit').disabled = !pw;
  }

  async function submitLogin(event) {
    event.preventDefault();
    const id = $('#login-id').value.trim();
    const pw = $('#login-pw').value;
    if (!pw) return;
    const localDefault = isLocalDefaultLogin(id, pw);
    const allowLocal = !isSingleFile() && localDefault;
    const mod = await adminApi();
    if (mod) {
      $('#login-submit').disabled = true;
      let reached = true;
      try {
        let res = await mod.adminLogin(id || 'master', pw);
        if (res.ok !== true && id) res = await mod.adminLogin('master', pw);
        if (res.ok === true) {
          if (res.mustChange) {
            pendingAdmin = { id: res.adminId || id || 'master', currentPw: pw, aid: res.aid };
            showNewPassword();
            return;
          }
          pendingAdmin = null;
          const extra = res.master ? { master: true, adminAccount: res.adminAccount } : null;
          await finishAdminLogin(res.adminId || id, pw, res.aid, extra);
          return;
        }
      } catch (err) {
        reached = false;
      } finally {
        $('#login-submit').disabled = false;
      }
      /* 서버가 거절했거나 닿지 못했을 때 — 0000(초기값)은 이 기기에서 연다(2026-12-22). */
      if (allowLocal) {
        await finishLocalAdminLogin(id);
        return;
      }
      if (!reached) {
        showLogin('서버 연결 실패 — 인터넷 연결을 확인해 주세요. (0000으로 관리자 화면은 열립니다.)');
      } else {
        showLogin('아이디 또는 비밀번호가 올바르지 않습니다.');
      }
      $('#login-pw').value = '';
      $('#login-pw').focus();
      return;
    }
    /* 시트 서버 모듈이 없는 빌드(오프라인 단일 파일이 아닌 곳) */
    if (allowLocal) {
      await finishLocalAdminLogin(id);
      return;
    }
    showLogin('서버 연결 실패 — 인터넷 연결을 확인해 주세요. (0000으로 관리자 화면은 열립니다.)');
  }

  function showNewPassword(message = '') {
    hideAuthScreens();
    $('#admin-panel').hidden = true;
    $('#admin-newpw').hidden = false;
    ['#newpw-new', '#newpw-new2'].forEach((sel) => { const n = $(sel); if (n) n.value = ''; });
    const idEl = $('#newpw-id');
    if (idEl) idEl.value = pendingAdmin ? (pendingAdmin.id || '') : '';
    const err = $('#newpw-error');
    if (message) { err.textContent = message; err.hidden = false; } else { err.hidden = true; }
    $('#newpw-new').focus();
  }

  async function submitNewPassword(event) {
    event.preventDefault();
    const err = $('#newpw-error');
    const showErr = (msg) => { err.textContent = msg; err.hidden = false; };
    err.hidden = true;
    if (!pendingAdmin) { showLogin(''); return; }
    const next = $('#newpw-new').value.trim();
    const again = $('#newpw-new2').value.trim();
    const nextId = (($('#newpw-id') && $('#newpw-id').value) || '').trim() || pendingAdmin.id;
    const idProblem = adminIdProblem(nextId);
    if (idProblem) return showErr(idProblem);
    if (next.length < 8) return showErr('새 비밀번호는 8자 이상으로 정해 주세요.');
    if (next !== again) return showErr('두 번 넣은 값이 같지 않습니다.');
    if (next === '1004' || next === '0000') return showErr('처음 받은 값은 쓸 수 없습니다.');
    const mod = await adminApi();
    if (!mod) return showErr('서버에 연결하지 못했습니다.');
    $('#newpw-submit').disabled = true;
    try {
      const res = await mod.adminChange(pendingAdmin.aid, pendingAdmin.currentPw, next, nextId);
      if (res.ok !== true) {
        throw new Error(res.error === 'wrong-password' ? '지금 쓰는 비밀번호가 맞지 않습니다.' : (res.error || '바꾸지 못했습니다.'));
      }
      const id = res.adminId || pendingAdmin.id;
      pendingAdmin = null;
      await finishAdminLogin(id, next, res.aid);
      toast('관리자 아이디·비밀번호를 정했습니다.');
    } catch (e) {
      showErr(e && e.message ? e.message : '바꾸지 못했습니다.');
    } finally {
      $('#newpw-submit').disabled = false;
    }
  }

  async function logout() {    const ok = await confirmDialog({
      title: '로그아웃',
      message: '로그아웃하면 이 기기에 저장된 노회 코드도 함께 지워집니다. 다시 들어오려면 노회 코드를 입력해야 합니다.',
      okLabel: '로그아웃'
    });
    if (!ok) return;
    await appStorage().clearSession(tenant());
    try {
      const mod = await adminApi();
      if (mod) mod.forgetAdmin();
    } catch (e) { /* 무시 */ }
    appStorage().forgetOrg();
    state.adminSession = null;
    state.tenantId = '';
    state.code = '';
    state.org = null;
    state.members = [];
    state.churches = [];
    state.detailId = '';
    $('#detail-layer').hidden = true;
    $('#admin-panel').hidden = true;
    lockScroll(false);
    ctx.logoutToEntry();
  }

  /* ── 패널 ───────────────────────────────────────── */

  async function showPanel() {
    hideAuthScreens();
    $('#admin-panel').hidden = false;
    state.metaInfo = await appStorage().getMeta(tenant());
    $('#admin-sample-note').hidden = !(state.org && state.org.sample);
    const credId = $('#cred-id');
    if (credId) credId.value = adminAccountId();
    const warn = $('#admin-default-pw');
    if (warn) warn.hidden = true;
    const storeNote = $('#admin-store-note');
    if (storeNote) {
      const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
      storeNote.hidden = !installed;
      storeNote.textContent = installed
        ? '이 화면의 수정은 이 앱 안에만 저장됩니다. 사파리나 다른 기기에서 연 인명부와는 저장 공간이 따로이므로, 옮기려면 [자료 관리]에서 백업 파일을 만들어 불러오세요.'
        : '';
    }
    fillSettings();
    fillTexts();
    fillSachal();
    renderMembers();
    renderChurches();
    updateAdminMeta();
    updateMetaNote();
  }

  /** 로그인한 관리자 표시 이름 — 관리자 계정 아이디(마스터로 들어왔으면 그 계정). */
  function adminAccountId() {
    const s = state.adminSession;
    if (!s) return DEFAULT_ADMIN_ID;
    if (s.master) return s.adminAccount || DEFAULT_ADMIN_ID;   // 비밀번호를 바꿀 때는 실제 관리자 계정
    return s.id || DEFAULT_ADMIN_ID;
  }

  function updateAdminMeta() {
    const who = state.adminSession ? adminAccountId() : '-';
    $('#admin-meta').textContent =
      `회원 ${state.members.length}명 · 교회 ${state.churches.length}곳 · 관리자 ${who}`;
  }

  function updateMetaNote() {
    const info = state.metaInfo || null;
    $('#meta-note').textContent = info
      ? `최근 저장: ${formatDateTime(info.updatedAt)} · ${state.members.length}명 · 저장 위치: ${
        info.source === 'local' ? '이 브라우저' : info.source === 'restore' ? '복원한 백업' : '노회 자료 파일'
      }`
      : '';
  }

  function afterDataChange() {
    updateAdminMeta();
    updateMetaNote();
    renderMembers();
    renderChurches();
  }

  /* ── 인명 관리 ──────────────────────────────────── */

  function shortChurch(name) {
    return String(name || '').replace(/(교회)$/, '');
  }

  function dupNames() {
    const count = new Map();
    state.members.forEach((m) => count.set(m.name, (count.get(m.name) || 0) + 1));
    return new Set([...count.entries()].filter(([, n]) => n > 1).map(([name]) => name));
  }

  function fillAdminFilters() {
    const rankSelect = $('#filter-rank');
    const churchSelect = $('#filter-church');
    const positionSelect = $('#filter-position');
    const ranks = distinctValues(state.members, 'rank', org().ranks);
    const churches = distinctValues(state.members, 'church');
    const positions = distinctValues(state.members, 'position', org().positions);

    const fill = (node, values, allLabel, current) => {
      node.innerHTML = `<option value="">${allLabel}</option>` +
        values.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
      node.value = values.includes(current) ? current : '';
    };
    fill(rankSelect, ranks, '직분 전체', adminFilters.rank);
    fill(churchSelect, churches, '교회 전체', adminFilters.church);
    fill(positionSelect, positions, '노회직책 전체', adminFilters.position);
  }

  function updateQuality() {
    const node = $('#admin-quality');
    const noSachal = state.members.filter((m) => !m.sachal).length;
    const noChurch = state.members.filter((m) => !m.church).length;
    const noContact = state.members.filter((m) => !m.mobile).length;
    const parts = [];
    if (noSachal) parts.push(`시찰 미지정 ${noSachal}명`);
    if (noChurch) parts.push(`교회 미기재 ${noChurch}명`);
    if (noContact) parts.push(`연락처 없음 ${noContact}명`);
    node.hidden = parts.length === 0;
    node.textContent = parts.length ? `확인이 필요한 항목: ${parts.join(' · ')} · 자료 관리에서 전체 검사` : '';
  }

  function renderMembers() {
    fillAdminFilters();
    updateQuality();
    const duplicates = dupNames();
    const list = $('#admin-list');
    const items = sortMembers(
      filterMembers(state.members, {
        query: adminQuery,
        rank: adminFilters.rank,
        sachal: '',
        position: adminFilters.position
      }).filter((m) => !adminFilters.church || m.church === adminFilters.church),
      state.sort || 'name',
      (state.org && state.org.sachals) || []
    );

    $('#admin-count').textContent = `이름순 · ${items.length}명${items.length !== state.members.length ? ` (전체 ${state.members.length}명)` : ''}`;
    $('#admin-empty').hidden = items.length !== 0;
    $('#admin-empty').textContent = adminQuery || adminFilters.rank || adminFilters.church || adminFilters.position
      ? '조건에 맞는 회원이 없습니다.'
      : '등록된 회원이 없습니다. [신규 인명 등록]으로 한 명씩 넣거나 [엑셀 등록]에서 양식을 올리세요.';

    list.innerHTML = items
      .map((m) => {
        const meta = [m.rank, shortChurch(m.church), m.position].filter(Boolean).join(' · ');
        const badges = [];
        if (!m.church) badges.push('<span class="mini-badge warn">소속교회 없음</span>');
        if (duplicates.has(m.name)) badges.push('<span class="mini-badge">동명이인</span>');
        if (!m.consent) badges.push('<span class="mini-badge">정보동의 없음</span>');
        const looksPastor = /목사/.test(m.rank || '') || /증경노회장/.test(m.position || '');
        if (looksPastor && !m.ordinationDate) badges.push('<span class="mini-badge warn">안수일 미입력</span>');
        return `
          <div class="admin-row" data-id="${escapeHtml(m.id)}">
            <span class="avatar">${m.photo ? `<img src="${escapeHtml(m.photo)}" alt="" loading="lazy" onerror="this.remove()">` : escapeHtml(initialOf(m.name))}</span>
            <span class="ar-main">
              <span class="ar-name">${escapeHtml(m.name || '이름 없음')}${badges.join('')}</span>
              <span class="ar-meta">${escapeHtml(meta || '직분·교회 미기재')}</span>
            </span>
            <span class="ar-actions">
              <button type="button" data-act="edit">수정</button>
              <button type="button" class="del" data-act="del" aria-label="${escapeHtml(m.name)} 삭제">삭제</button>
            </span>
          </div>`;
      })
      .join('');
  }

  /* ── 사진·배경 읽기 ─────────────────────────────── */

  function readImageScaled(file, { maxW, maxH, quality = 0.82, type = 'image/jpeg' } = {}) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('사진을 읽지 못했습니다.'));
      reader.onload = () => {
        const raw = String(reader.result || '');
        const img = new Image();
        img.onerror = () => reject(new Error('사진을 열지 못했습니다. 다른 사진으로 해 보세요.'));
        img.onload = () => {
          const scale = Math.min(1, (maxW || 9999) / img.width, (maxH || 9999) / img.height);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const c = canvas.getContext('2d');
          c.fillStyle = '#ffffff';
          c.fillRect(0, 0, w, h);
          c.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL(type, quality));
        };
        img.src = raw;
      };
      reader.readAsDataURL(file);
    });
  }

  /** 사진 파일인지·너무 크지 않은지 보고, 줄여서 읽는다. 작은 원본이면 알려 준다. */
  async function pickImage(file, { maxW, maxH, quality = 0.82, minLongSide = 0, label = '사진' } = {}) {
    if (!file) return '';
    if (file.type && !/^image\//.test(file.type)) {
      throw new Error(`${label} 파일은 JPG·PNG·WEBP 같은 사진 파일만 넣을 수 있습니다.`);
    }
    if (file.size > 25 * 1024 * 1024) {
      throw new Error(`${label}이 너무 큽니다(25MB 초과). 더 작은 사진으로 해 주세요.`);
    }
    const dataUrl = await readImageScaled(file, { maxW, maxH, quality });
    const size = await new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => resolve({ w: probe.naturalWidth, h: probe.naturalHeight });
      probe.onerror = () => resolve({ w: 0, h: 0 });
      probe.src = dataUrl;
    });
    if (minLongSide && Math.max(size.w, size.h) < minLongSide) {
      toast(`${label} 원본이 작아 흐릴 수 있습니다 (${size.w}×${size.h}). 더 큰 사진이 있으면 그것으로 바꿔 주세요.`, 3800);
    }
    return dataUrl;
  }

  function readLogoFile(file) {    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
      reader.onload = () => {
        const raw = String(reader.result || '');
        if (raw.startsWith('data:image/svg')) { resolve(raw); return; }
        const img = new Image();
        img.onerror = () => reject(new Error('이미지를 열지 못했습니다.'));
        img.onload = () => {
          const max = 512;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/png'));
        };
        img.src = raw;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ── 인명 등록·수정 ─────────────────────────────── */

  function normalizeMember(member) {
    const sachalMap = { 대담시찰: '서부시찰', 대립시찰: '서부시찰' };
    if (sachalMap[member.sachal]) member.sachal = sachalMap[member.sachal];
    if (member.rank === '약사') member.rank = '강도사';
    if (member.churchRole === '관리목사') member.churchRole = '담임목사';
    return member;
  }

  function setFormPhoto(kind) {
    const isPhoto = kind === 'photo';
    const img = isPhoto ? $('#form-photo-img') : $('#form-bg-img');
    const initial = isPhoto ? $('#form-photo-initial') : $('#form-bg-none');
    const value = isPhoto ? pendingPhoto : pendingBackground;
    const src = value === null
      ? (editingId ? (state.members.find((m) => m.id === editingId) || {})[isPhoto ? 'photo' : 'background'] : '')
      : value;
    if (src) {
      img.src = src;
      img.hidden = false;
      if (initial) initial.hidden = true;
    } else {
      img.removeAttribute('src');
      img.hidden = true;
      if (initial) initial.hidden = false;
    }
  }

  function openForm(member = null) {
    editingId = member ? member.id : '';
    pendingPhoto = null;
    pendingBackground = null;
    $('#form-title').textContent = member ? '인명 수정' : '신규 인명 등록';
    $('#form-save').textContent = member ? '저장하기' : '등록하기';
    const form = $('#member-form');
    form.reset();
    $('#form-error').hidden = true;
    $('#form-photo-file').value = '';
    $('#form-bg-file').value = '';

    if (member) {
      COLUMNS.forEach((col) => {
        const field = form.elements[col.key];
        if (!field) return;
        if (col.key === 'consent') return;
        field.value = member[col.key] || '';
      });
      // 자료에만 있는 직분(선교사 등)도 선택칸에 나타나게 한다.
      const rankSelect = form.elements.rank;
      if (rankSelect && member.rank && ![...rankSelect.options].some((o) => o.value === member.rank)) {
        const option = document.createElement('option');
        option.textContent = member.rank;
        rankSelect.appendChild(option);
      }
      if (rankSelect) rankSelect.value = member.rank || '';
      form.elements.consent.checked = member.consent !== false;
    } else {
      form.elements.consent.checked = true;
    }
    setFormPhoto('photo');
    setFormPhoto('background');
    $('#form-photo-initial').textContent = member ? initialOf(member.name) : '·';
    $('#form-layer').hidden = false;
    lockScroll(true);
    setTimeout(() => form.elements.name && form.elements.name.focus(), 60);
  }

  function closeForm() {
    $('#form-layer').hidden = true;
    lockScroll(false);
    editingId = '';
    pendingPhoto = null;
    pendingBackground = null;
  }

  async function submitForm(event) {
    event.preventDefault();
    const form = $('#member-form');
    const error = $('#form-error');
    error.hidden = true;
    const data = {};
    COLUMNS.forEach((col) => {
      const field = form.elements[col.key];
      if (!field || col.key === 'consent') return;
      data[col.key] = String(field.value || '').trim();
    });
    data.consent = !!(form.elements.consent && form.elements.consent.checked);
    normalizeMember(data);

    if (!data.name) {
      error.textContent = '이름은 필수 항목입니다.';
      error.hidden = false;
      form.elements.name.focus();
      return;
    }
    if (data.mobile && !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(data.mobile.replace(/\s+/g, '-'))) {
      error.textContent = '휴대전화번호 형식이 올바르지 않습니다. (예: 010-0000-0000) 그래도 저장할 수 있습니다.';
      error.hidden = false;
    }

    const existing = editingId ? state.members.find((m) => m.id === editingId) : null;
    const member = {
      ...(existing || {}),
      ...data,
      id: editingId || `${tenant()}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      tenantId: tenant(),
      photo: pendingPhoto === null ? ((existing && existing.photo) || '') : pendingPhoto,
      background: pendingBackground === null ? ((existing && existing.background) || '') : pendingBackground,
      updatedAt: new Date().toISOString()
    };

    try {
      await appStorage().upsertMember(tenant(), member);
      await ensureChurch(member.church, member.sachal);
    } catch (err) {
      error.textContent = err.message || '저장하지 못했습니다.';
      error.hidden = false;
      return;
    }
    await ctx.reloadMembers();
    ctx.afterMembersChanged();
    afterDataChange();

    const duplicate = state.members.some((m) => m.id !== member.id && m.name === member.name);
    closeForm();
    toast(editingId ? '저장되었습니다.' : '등록되었습니다.');

    // 관리자 기기에서 고친 내용은 구글 시트에도 쓴다(관리자만). 실패하면 화면에 분명히 알린다.
    if (ctx.pushToSheet) ctx.pushToSheet(member);
    if (duplicate) toast(`같은 이름(${member.name})이 이미 등록되어 있습니다. 저장은 되었습니다.`, 3200);

    if (state.detailId === member.id) {
      const fresh = state.members.find((m) => m.id === member.id);
      if (fresh) ctx.openDetail(fresh);
    }
  }

  async function removeMember(member) {
    const ok = await confirmDialog({
      title: '인명 삭제',
      message: `${member.name} 님의 정보를 삭제할까요? 이 작업은 되돌릴 수 없습니다.`,
      okLabel: '삭제'
    });
    if (!ok) return;
    await appStorage().deleteMember(tenant(), member.id);
    await ctx.reloadMembers();
    ctx.afterMembersChanged();
    afterDataChange();
    if (state.detailId === member.id) ctx.closeDetail();
    toast('삭제했습니다.');
  }

  /* ── 교회 ───────────────────────────────────────── */

  async function ensureChurch(name, sachal) {
    const value = String(name || '').trim();
    if (!value) return;
    const all = await appStorage().listChurches(tenant());
    if (all.some((c) => c.name === value)) return;
    await appStorage().upsertChurch(tenant(), {
      id: `${tenant()}-church-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`,
      name: value,
      sachal: sachal || '',
      address: '',
      phone: '',
      seniorPastor: '',
      homepage: '',
      status: '정상',
      note: '',
      createdAt: new Date().toISOString()
    });
  }

  function churchMemberCount(name) {
    return state.members.filter((m) => m.church === name).length;
  }

  function renderChurches() {
    const list = $('#church-list');
    const query = churchQuery.trim();
    const items = (state.churches || [])
      .filter((c) => !query || [c.name, c.seniorPastor, c.sachal, c.address].filter(Boolean).join(' ').includes(query))
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
    $('#church-count').textContent = query
      ? `검색 ${items.length}곳 (전체 ${state.churches.length}곳)`
      : `교회 ${state.churches.length}곳`;
    $('#church-empty').hidden = items.length !== 0;
    list.innerHTML = items
      .map((c) => {
        const count = churchMemberCount(c.name);
        const meta = [c.sachal, c.seniorPastor && `담임: ${c.seniorPastor}`, c.status, count ? `${count}명` : '소속 0명']
          .filter(Boolean)
          .join(' · ');
        return `
          <div class="admin-row church-row" data-id="${escapeHtml(c.id)}">
            <span class="church-mark${c.photo ? ' has-photo' : ''}" aria-hidden="true">${c.photo ? `<img src="${escapeHtml(c.photo)}" alt="" loading="lazy">` : escapeHtml(initialOf(c.name))}</span>
            <span class="ar-main">
              <span class="ar-name">${escapeHtml(c.name)}</span>
              <span class="ar-meta">${escapeHtml(meta)}</span>
            </span>
            <span class="ar-actions">
              <button type="button" data-act="edit-church">수정</button>
              <button type="button" class="del" data-act="del-church" aria-label="${escapeHtml(c.name)} 삭제">삭제</button>
            </span>
          </div>`;
      })
      .join('');
  }

  function setChurchPhoto() {
    const img = $('#church-photo-img');
    const none = $('#church-photo-none');
    if (!img) return;
    const editing = editingChurchId ? state.churches.find((c) => c.id === editingChurchId) : null;
    const src = pendingChurchPhoto === null ? ((editing && editing.photo) || '') : pendingChurchPhoto;
    if (src) {
      img.src = src;
      img.hidden = false;
      if (none) none.hidden = true;
    } else {
      img.removeAttribute('src');
      img.hidden = true;
      if (none) none.hidden = false;
    }
  }

  function openChurch(church = null) {
    editingChurchId = church ? church.id : '';
    pendingChurchPhoto = null;
    $('#church-title').textContent = church ? '교회 수정' : '교회 등록';
    const form = $('#church-form');
    form.reset();
    $('#church-error').hidden = true;
    if (church) {
      ['name', 'sachal', 'address', 'phone', 'seniorPastor', 'homepage', 'status', 'note'].forEach((key) => {
        if (form.elements[key]) form.elements[key].value = church[key] || '';
      });
      if (!form.elements.status.value) form.elements.status.value = '정상';
    }
    setChurchPhoto();
    $('#church-layer').hidden = false;
    lockScroll(true);
    setTimeout(() => form.elements.name.focus(), 60);
  }

  function closeChurch() {
    $('#church-layer').hidden = true;
    lockScroll(false);
    editingChurchId = '';
    pendingChurchPhoto = null;
  }

  async function submitChurch(event) {
    event.preventDefault();
    const form = $('#church-form');
    const error = $('#church-error');
    error.hidden = true;
    const data = {};
    ['name', 'sachal', 'address', 'phone', 'seniorPastor', 'homepage', 'status', 'note'].forEach((key) => {
      data[key] = String(form.elements[key].value || '').trim();
    });
    if (!data.name) {
      error.textContent = '교회명은 필수 항목입니다.';
      error.hidden = false;
      form.elements.name.focus();
      return;
    }
    const existing = editingChurchId ? state.churches.find((c) => c.id === editingChurchId) : null;
    if (!existing && state.churches.some((c) => c.name === data.name)) {
      error.textContent = '같은 이름의 교회가 이미 있습니다.';
      error.hidden = false;
      return;
    }
    const church = {
      ...(existing || {}),
      ...data,
      photo: pendingChurchPhoto === null ? ((existing && existing.photo) || '') : pendingChurchPhoto,
      id: editingChurchId || `${tenant()}-church-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`,
      updatedAt: new Date().toISOString()
    };
    try {
      await appStorage().upsertChurch(tenant(), church);
    } catch (err) {
      error.textContent = err.message || '저장하지 못했습니다.';
      error.hidden = false;
      return;
    }
    // 교회 이름을 바꾸면 소속 인명의 교회 이름도 함께 바꾼다.
    if (existing && existing.name !== data.name) {
      const affected = state.members.filter((m) => m.church === existing.name);
      for (const m of affected) {
        await appStorage().upsertMember(tenant(), { ...m, church: data.name, updatedAt: new Date().toISOString() });
      }
    }
    await ctx.reloadMembers();
    ctx.afterMembersChanged();
    afterDataChange();
    closeChurch();
    toast(existing ? '교회 정보를 저장했습니다.' : '교회를 등록했습니다.');
  }

  async function removeChurch(church) {
    const count = churchMemberCount(church.name);
    if (count > 0) {
      toast(`이 교회에 소속된 인명이 ${count}명 있습니다. 먼저 소속을 변경해 주세요.`, 3200);
      return;
    }
    const ok = await confirmDialog({
      title: '교회 삭제',
      message: `${church.name}을(를) 교회 목록에서 지웁니다. 되돌릴 수 없습니다.`,
      okLabel: '삭제'
    });
    if (!ok) return;
    await appStorage().deleteChurch(tenant(), church.id);
    await ctx.reloadMembers();
    afterDataChange();
    toast('교회를 삭제했습니다.');
  }

  /* ── 엑셀 일괄 등록 ─────────────────────────────── */

  function downloadTemplateXlsx() {
    try {
      const bytes = buildXlsx({
        sheets: [
          {
            name: '인명부등록양식',
            rows: templateSheetRows(org().presbytery || '노회'),
            widths: [9, 11, 8, 13, 17, 15, 14, 14, 13, 13, 22, 14, 32, 16, 26, 9]
          },
          { name: '작성안내', rows: TEMPLATE_GUIDE_ROWS, widths: [30, 78] }
        ]
      });
      downloadBytes(`${fileBase()}등록양식.xlsx`, bytes, MIME_XLSX);
      toast('엑셀 양식을 내려받았습니다.');
    } catch (err) {
      toast(err.message || '양식을 만들지 못했습니다.');
    }
  }

  function downloadTemplateCsv() {
    downloadText(`${fileBase()}등록양식.csv`, templateCsv());
    toast('CSV 양식을 내려받았습니다.');
  }

  function currentMemberIndex() {
    const map = new Map();
    state.members.forEach((m) => {
      map.set(`${m.name}|${String(m.mobile || '').replace(/[^0-9]/g, '')}`, m);
      if (!map.has(`${m.name}|`)) map.set(`${m.name}|`, m);
    });
    return map;
  }

  function buildExcelPreview(rows) {
    const { rows: candidates, hasHeader, skipped } = tableToCandidates(rows, tenant());
    const index = currentMemberIndex();
    const knownChurches = new Set(state.churches.map((c) => c.name));
    const newChurches = new Set();
    const items = candidates.map((c) => {
      const key = `${c.member.name}|${String(c.member.mobile || '').replace(/[^0-9]/g, '')}`;
      const existing = index.get(key) || index.get(`${c.member.name}|`);
      if (c.member.church && !knownChurches.has(c.member.church)) newChurches.add(c.member.church);
      const issues = [...c.issues];
      if (!c.member.name) issues.push('이름이 없습니다.');
      return {
        ...c,
        action: existing ? 'update' : 'new',
        existingId: existing ? existing.id : '',
        issues
      };
    });
    const problem = items.filter((i) => i.issues.length);
    const usable = items.filter((i) => !i.issues.length);
    return {
      items,
      usable,
      problem,
      newCount: usable.filter((i) => i.action === 'new').length,
      updateCount: usable.filter((i) => i.action === 'update').length,
      newChurches: [...newChurches],
      hasHeader,
      skipped
    };
  }

  function renderExcelPreview() {
    const preview = excelPreview;
    if (!preview) return;
    const box = $('#excel-result');
    box.hidden = false;
    $('#excel-summary').textContent =
      `${preview.items.length}줄을 읽었습니다. ` +
      `추가 ${preview.newCount}명 · 갱신 ${preview.updateCount}명` +
      (preview.newChurches.length ? ` · 새 교회 ${preview.newChurches.length}곳` : '') +
      (preview.problem.length ? ` · 문제 ${preview.problem.length}줄은 등록하지 않습니다.` : '') +
      (preview.hasHeader ? '' : ' (머리글이 없어 양식 순서로 읽었습니다.)') +
      (preview.skipped ? ` 빈 줄 ${preview.skipped}줄은 건너뜁니다.` : '');

    const issues = $('#excel-issues');
    if (preview.problem.length) {
      issues.hidden = false;
      issues.innerHTML = `
        <p class="issue-title">등록하지 않는 줄</p>
        <ul class="issue-list">${preview.problem
          .slice(0, 12)
          .map((p) => `<li><b>${p.line}줄</b> ${escapeHtml(p.member.name || '이름 없음')} — ${escapeHtml(p.issues.join(' '))}</li>`)
          .join('')}</ul>
        ${preview.problem.length > 12 ? `<p class="panel-note dim">그 밖에 ${preview.problem.length - 12}줄이 더 있습니다.</p>` : ''}`;
    } else {
      issues.hidden = true;
      issues.innerHTML = '';
    }

    const cols = ['line', 'name', 'sachal', 'rank', 'church', 'mobile', 'state'];
    const labels = ['줄', '이름', '시찰', '직분', '소속교회', '휴대전화', '상태'];
    const head = `<thead><tr>${labels.map((l) => `<th>${l}</th>`).join('')}</tr></thead>`;
    const rows = preview.items
      .slice(0, 40)
      .map((item) => {
        const stateText = item.issues.length ? '확인 필요' : item.action === 'update' ? '갱신' : '추가';
        const cells = {
          line: item.line,
          name: item.member.name || '',
          sachal: item.member.sachal || '',
          rank: item.member.rank || '',
          church: item.member.church || '',
          mobile: item.member.mobile || '',
          state: stateText
        };
        return `<tr class="${item.issues.length ? 'bad-row' : ''}">${cols
          .map((key) => `<td>${escapeHtml(cells[key])}</td>`)
          .join('')}</tr>`;
      })
      .join('');
    const more = preview.items.length > 40
      ? `<tr><td colspan="7">… 그 밖에 ${preview.items.length - 40}줄</td></tr>`
      : '';
    $('#excel-table').innerHTML = head + `<tbody>${rows}${more}</tbody>`;
    $('#excel-apply').disabled = preview.usable.length === 0;
  }

  async function handleExcelFile(file) {
    $('#excel-error').hidden = true;
    $('#excel-result').hidden = true;
    const name = file.name || '';
    try {
      let rows;
      if (/\.xlsx$/i.test(name)) {
        const buffer = await file.arrayBuffer();
        rows = await readXlsx(buffer);
      } else {
        const text = await file.text();
        rows = parseTable(text).map((cells, i) => ({ cells, line: i + 1 }));
      }
      if (!rows.length) throw new Error('읽을 수 있는 줄이 없습니다.');
      excelPreview = buildExcelPreview(rows);
      if (!excelPreview.items.length) throw new Error('등록할 이름이 있는 줄이 없습니다. 양식의 머리글과 이름 칸을 확인해 주세요.');
      renderExcelPreview();
      $('#excel-result').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (err) {
      $('#excel-error').textContent = err.message || '파일을 읽지 못했습니다.';
      $('#excel-error').hidden = false;
    }
  }

  async function applyExcel() {
    const preview = excelPreview;
    if (!preview || !preview.usable.length) return;
    const ok = await confirmDialog({
      title: '일괄 등록',
      message:
        `${preview.newCount}명을 추가하고 ${preview.updateCount}명을 갱신합니다` +
        (preview.newChurches.length ? ` (새 교회 ${preview.newChurches.length}곳)` : '') +
        '. 계속할까요?',
      okLabel: '등록'
    });
    if (!ok) return;

    try {
      for (const item of preview.usable) {
        const existing = item.existingId
          ? state.members.find((m) => m.id === item.existingId)
          : null;
        if (existing) {
          const merged = { ...existing };
          COLUMNS.forEach((col) => {
            if (col.key === 'consent') return;
            const value = String(item.member[col.key] || '').trim();
            if (value) merged[col.key] = value;
          });
          if (item.member.consent === false) merged.consent = false;
          merged.updatedAt = new Date().toISOString();
          await appStorage().upsertMember(tenant(), merged);
        } else {
          await appStorage().upsertMember(tenant(), {
            ...item.member,
            normalized: undefined,
            ...normalizeMember({ ...item.member })
          });
        }
        if (item.member.church) await ensureChurch(item.member.church, item.member.sachal);
      }
    } catch (err) {
      toast(err.message || '등록하지 못했습니다.');
      return;
    }

    await ctx.reloadMembers();
    ctx.afterMembersChanged();
    afterDataChange();
    excelPreview = null;
    $('#excel-result').hidden = true;
    $('#excel-file').value = '';
    $('#excel-file-label').textContent = '엑셀(.xlsx) 또는 CSV 파일 고르기';
    toast(`등록했습니다. 지금 ${state.members.length}명입니다.`);
  }

  /* ── 오류 검사 ──────────────────────────────────── */

  const PHONE_PATTERN = /^0\d{1,2}-?\d{3,4}-?\d{4}$/;

  function runCheck() {
    const groups = [
      { key: 'sachal', label: '시찰 미지정', people: state.members.filter((m) => !m.sachal) },
      { key: 'church', label: '소속교회 미기재', people: state.members.filter((m) => !m.church) },
      { key: 'mobile', label: '연락처 없음', people: state.members.filter((m) => !m.mobile) },
      {
        key: 'phone',
        label: '전화번호 형식',
        people: state.members.filter((m) => m.mobile && !PHONE_PATTERN.test(String(m.mobile).trim()))
      },
      { key: 'consent', label: '정보동의 없음', people: state.members.filter((m) => !m.consent) },
      {
        key: 'churchMissing',
        label: '교회 목록에 없는 교회',
        people: state.members.filter((m) => m.church && !state.churches.some((c) => c.name === m.church))
      }
    ];
    const duplicates = dupNames();
    groups.push({ key: 'duplicate', label: '동명이인', people: state.members.filter((m) => duplicates.has(m.name)) });
    groups.push({ key: 'rank', label: '직분 미입력', people: state.members.filter((m) => !m.rank) });

    const total = groups.reduce((n, g) => n + g.people.length, 0);
    const result = $('#check-result');
    result.hidden = false;
    $('#check-summary').textContent = total
      ? `문제 ${total}건을 찾았습니다.` + (total === 0 ? '' : '')
      : '문제가 발견되지 않았습니다.';
    $('#check-summary').className = `check-summary ${total ? 'has-issue' : 'is-clean'}`;
    $('#check-groups').innerHTML = groups
      .filter((g) => g.people.length)
      .map(
        (g) => `
        <details class="check-group" ${g.people.length <= 8 ? 'open' : ''}>
          <summary><span>${escapeHtml(g.label)}</span><b>${g.people.length}명</b></summary>
          <p class="check-names">${g.people
            .slice(0, 60)
            .map((m) => escapeHtml(m.name || '이름 없음'))
            .join(' · ')}${g.people.length > 60 ? ` … 외 ${g.people.length - 60}명` : ''}</p>
          ${g.key === 'phone' ? `<p class="check-note">${g.people.slice(0, 10).map((m) => `${escapeHtml(m.name)} ${escapeHtml(m.mobile)}`).join(' / ')}</p>` : ''}
        </details>`
      )
      .join('');
    toast(total ? `문제 ${total}건을 찾았습니다.` : '문제가 발견되지 않았습니다.');
    return groups;
  }

  /* ── 배포 링크 ──────────────────────────────────── */

  const PUBLISH_BASE_DEFAULT = 'https://aichurchsystem.github.io/dongno/';

  /** 배포 주소의 기준 — 설정에 넣어 두면 그 값을, 없으면 기본 주소를 쓴다. */
  function publishBase() {
    const custom = String(org().publishBase || '').trim();
    const base = custom || PUBLISH_BASE_DEFAULT;
    return base.endsWith('/') ? base : `${base}/`;
  }

  /** 회원이 눌러 바로 여는 주소. 잠금 배포본은 주소만, 열린 배포본은 노회 코드를 붙인다. */
  function memberAddress() {
    const base = publishBase();
    if (window.__LOCKED_DEPLOY__) return base;
    const code = state.code || '';
    return code ? new URL(`index.html?org=${encodeURIComponent(code)}`, base).href : base;
  }

  /** 링크만 있으면 바로 열리는 주소 — 비밀번호를 주소 뒤(#pw=)에 붙인다. */
  function openAddress(password) {
    return `${memberAddress()}#pw=${encodeURIComponent(password)}`;
  }

  function renderPublishCard() {
    const link = memberAddress();
    const locked = $('#pub-locked-url');
    if (locked) locked.textContent = link;
    const open = $('#pub-open-url');
    if (open) open.textContent = `${link}#pw=••••`;
    const qr = $('#pub-qr-url');
    if (qr) qr.textContent = link;
  }

  async function copyAddress(link, message) {
    const ok = await copyText(link);
    toast(
      ok ? (message || '주소를 복사했습니다. 문자나 카카오톡에 붙여넣어 보내세요.')
        : '복사하지 못했습니다. 주소를 길게 눌러 직접 복사해 주세요.',
      ok ? 2800 : 4200
    );
  }

  async function shareAddress(link) {
    if (navigator.share) {
      try {
        await navigator.share({ title: `${org().presbytery || '노회'} 인명부`, url: link });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyAddress(link);
  }

  /** 비밀번호 칸의 값을 읽어 '바로 열리는 주소'를 만든다. 화면에는 값을 남기지 않는다. */
  function openLinkFromField() {
    const input = $('#pub-open-pw');
    const password = (input && input.value ? input.value : '').trim();
    if (!password) {
      toast('회원 비밀번호를 먼저 넣어 주세요. 그 비밀번호가 들어간 주소를 만들어 드립니다.');
      if (input) input.focus();
      return '';
    }
    return openAddress(password);
  }

  function openPublishQr() {
    renderPublishCard();
    const layer = $('#pub-qr-layer');
    if (layer) layer.hidden = false;
  }

  function closePublishQr() {
    const layer = $('#pub-qr-layer');
    if (layer) layer.hidden = true;
  }

  function printPublishQr() {
    document.body.classList.add('is-printing');
    const done = () => {
      document.body.classList.remove('is-printing');
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    try { window.print(); } catch (err) { done(); }
  }

  async function makePublishLink() {
    const input = $('#publish-code');
    const value = input.value.trim();
    if (!value) { toast('배포 암호를 입력해 주세요.'); return; }
    const stored = org().publishHash;
    const digest = await sha256(value);
    if (stored && stored !== digest) {
      toast('배포 암호가 맞지 않습니다.');
      input.focus();
      return;
    }
    if (!stored) {
      state.org = await appStorage().saveOrg(tenant(), { publishHash: digest });
    }
    const consented = state.members.filter((m) => m.consent !== false).length;
    const link = memberAddress();
    $('#publish-text').innerHTML = `<b>${consented}명</b> 배포 링크를 만들었습니다. 아래 링크를 회원에게 보내 주세요.`;
    $('#publish-link').textContent = link;
    $('#publish-link').dataset.href = link;
    $('#publish-result').hidden = false;
    toast('배포 링크를 만들었습니다.');
  }

  async function sha256(text) {
    const data = new TextEncoder().encode(`publish:${tenant()}:${text}`);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /* ── 백업·복원 ──────────────────────────────────── */

  async function buildBackup() {
    const password = $('#backup-password').value;
    const payload = {
      format: 'gangdong-directory',
      schema: 2,
      exportedAt: new Date().toISOString(),
      orgId: tenant(),
      org: state.org,
      members: state.members,
      churches: state.churches
    };
    if (!password) {
      const ok = await confirmDialog({
        title: '암호 없이 백업',
        message: '암호 없이 백업하면 누구나 파일 내용을 볼 수 있습니다. 계속할까요?',
        okLabel: '계속'
      });
      if (!ok) return;
      downloadText(
        `${fileBase()}백업_${stamp()}.json`,
        JSON.stringify({ ...payload, settings: settingsPayload(state.org) }, null, 2),
        'application/json;charset=utf-8'
      );
      toast('백업 파일을 저장했습니다.');
      return;
    }
    try {
      const encrypted = await encryptPayload(payload, password);
      downloadText(`${fileBase()}백업_${stamp()}.gdbak`, JSON.stringify(encrypted), 'application/json;charset=utf-8');
      toast('암호로 잠근 백업 파일을 저장했습니다.');
    } catch (err) {
      toast(err.message || '백업 파일을 만들지 못했습니다.');
    }
  }

  function settingsPayload(orgValue) {
    return {
      presbyteryName: orgValue.presbytery,
      denominationName: orgValue.denomination,
      term: orgValue.term,
      publishLabel: orgValue.asOf,
      notice: orgValue.notice || orgValue.privacyNote,
      logo: orgValue.logo,
      heroPhoto: orgValue.heroPhoto || orgValue.heroImage,
      adminName: orgValue.adminLabel,
      adminPhone: orgValue.adminPhone,
      fontScale: orgValue.fontScale || '보통',
      officers: orgValue.officers || []
    };
  }

  async function encryptPayload(payload, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const keyMaterial = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150000 },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(JSON.stringify(payload))
    );
    return {
      format: 'gangdong-directory',
      schema: 2,
      encrypted: true,
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: 150000, salt: b64(salt) },
      cipher: { name: 'AES-GCM', iv: b64(iv) },
      data: b64(new Uint8Array(cipher))
    };
  }

  async function decryptPayload(file, password) {
    const salt = fromB64(file.kdf.salt);
    const iv = fromB64(file.cipher.iv);
    const keyMaterial = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: file.kdf.iterations || 150000 },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, fromB64(file.data));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function b64(bytes) {
    let s = '';
    new Uint8Array(bytes).forEach((b) => { s += String.fromCharCode(b); });
    return btoa(s);
  }

  function fromB64(text) {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  }

  function askPassword() {
    return new Promise((resolve) => {
      const layer = $('#pass-layer');
      const input = $('#pass-input');
      const error = $('#pass-error');
      input.value = '';
      error.hidden = true;
      layer.hidden = false;
      input.focus();
      const done = (value) => {
        layer.hidden = true;
        $('#pass-ok').removeEventListener('click', onOk);
        $('#pass-cancel').removeEventListener('click', onCancel);
        resolve(value);
      };
      function onOk() {
        if (!input.value) { error.textContent = '암호를 입력해 주세요.'; error.hidden = false; return; }
        done(input.value);
      }
      function onCancel() { done(null); }
      $('#pass-ok').addEventListener('click', onOk);
      $('#pass-cancel').addEventListener('click', onCancel);
      input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); onOk(); } };
    });
  }

  async function restoreFromFile(file) {
    try {
      const text = await file.text();
      let data = JSON.parse(text);
      if (data.encrypted) {
        const password = await askPassword();
        if (!password) return;
        try {
          data = await decryptPayload(data, password);
        } catch {
          toast('암호가 맞지 않거나 파일이 손상되었습니다.');
          return;
        }
      }
      const members = data.members || data.people || [];
      const churches = data.churches || [];
      if (!Array.isArray(members)) throw new Error('백업 파일에 인명 자료가 없습니다.');
      const ok = await confirmDialog({
        title: '백업으로 복원',
        message: `현재 자료를 모두 지우고 백업(${members.length}명, ${churches.length}개 교회)으로 복원할까요?`,
        okLabel: '복원'
      });
      if (!ok) return;
      await appStorage().restore(tenant(), { members, churches });
      if (data.settings || data.org) {
        const s = data.settings || {};
        const patch = {
          presbytery: s.presbyteryName || (data.org && data.org.presbytery),
          denomination: s.denominationName || (data.org && data.org.denomination),
          term: s.term || (data.org && data.org.term),
          asOf: s.publishLabel || (data.org && data.org.asOf),
          notice: s.notice || (data.org && (data.org.notice || data.org.privacyNote)),
          logo: s.logo || (data.org && data.org.logo),
          heroPhoto: s.heroPhoto || (data.org && (data.org.heroPhoto || data.org.heroImage)),
          adminLabel: s.adminName || (data.org && data.org.adminLabel),
          adminPhone: s.adminPhone || (data.org && data.org.adminPhone),
          officers: s.officers || (data.org && data.org.officers)
        };
        Object.keys(patch).forEach((k) => { if (!patch[k]) delete patch[k]; });
        if (Object.keys(patch).length) state.org = await appStorage().saveOrg(tenant(), patch);
      }
      await ctx.reloadMembers();
      ctx.applyOrg(state.org);
      afterDataChange();
      fillSettings();
      toast('복원이 완료되었습니다.');
    } catch (err) {
      toast(err.message || '백업 파일을 읽지 못했습니다.');
    } finally {
      $('#backup-file').value = '';
      $('#backup-file-label').textContent = '백업 파일로 복원';
    }
  }

  /* ── 내보내기 ──────────────────────────────────── */

  function exportCsv() {
    const members = sortMembers(state.members, 'name');
    downloadText(`${fileBase()}${stamp()}.csv`, membersToCsv(members));
    toast('CSV를 내려받았습니다.');
  }

  function exportReleaseJson() {
    const members = state.members
      .filter((m) => m.consent !== false)
      .map((m) => {
        const copy = { ...m };
        delete copy.adminPassword;
        return copy;
      });
    const payload = {
      format: 'gangdong-directory',
      schema: 2,
      exportedAt: new Date().toISOString(),
      orgId: tenant(),
      settings: settingsPayload(state.org),
      people: members,
      churches: state.churches
    };
    downloadText(
      `${org().presbytery || '노회'}_인명부_${monthOf(org().asOf)}_배포본.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    toast(`배포본을 만들었습니다. (동의한 ${members.length}명)`);
  }

  async function buildOffline() {
    const button = $('#offline-build');
    const note = $('#offline-note-text');
    button.disabled = true;
    const original = button.textContent;
    button.textContent = '만드는 중…';
    note.textContent = '사진을 파일에 담는 중입니다. 잠시만 기다려 주세요.';
    try {
      const result = await buildOfflineHtml({
        org: state.org,
        members: state.members.filter((m) => m.consent !== false),
        churches: state.churches,
        onProgress: (done, total) => { note.textContent = `사진 ${done}/${total}장 담는 중…`; }
      });
      downloadBytes(`${org().presbytery || '노회'}_인명부_회원배포용.html`, result.bytes, 'text/html;charset=utf-8');
      note.textContent = `파일을 저장했습니다 (${result.memberCount}명 · ${(result.bytes.length / 1024 / 1024).toFixed(1)}MB). 노트북의 크롬 또는 엣지에서 열어 주세요.`;
      toast('오프라인 파일을 만들었습니다.');
    } catch (err) {
      note.textContent = err.message || '오프라인 파일을 만들지 못했습니다.';
      toast(err.message || '오프라인 파일을 만들지 못했습니다.');
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  }

  async function resetLocal() {
    const ok = await confirmDialog({
      title: '자료 파일의 명단으로 되돌리기',
      message: '이 브라우저에서 고친 인명·교회를 모두 지우고 노회 자료 파일의 명단으로 돌아갑니다.',
      okLabel: '되돌리기'
    });
    if (!ok) return;
    await appStorage().resetMembers(tenant());
    await appStorage().replaceChurches(tenant(), (await appStorage().fileOrg(tenant()))?.churches || []);
    await ctx.reloadMembers();
    ctx.afterMembersChanged();
    afterDataChange();
    toast('자료 파일의 명단으로 되돌렸습니다.');
  }

  async function deleteAll() {
    const word = $('#danger-word').value.trim();
    if (word !== '삭제') return;
    const ok = await confirmDialog({
      title: '전체 자료 삭제',
      message: `인명 ${state.members.length}명과 교회 ${state.churches.length}곳을 모두 삭제합니다. 이 작업은 되돌릴 수 없습니다. 정말 삭제할까요?`,
      okLabel: '삭제'
    });
    if (!ok) return;
    await appStorage().clearAll(tenant());
    await ctx.reloadMembers();
    ctx.afterMembersChanged();
    afterDataChange();
    $('#danger-word').value = '';
    $('#delete-all').disabled = true;
    toast('전체 자료를 삭제했습니다.');
  }

  /* ── 문구·임원·교육 ──────────────────────────────── */

  function renderListEditor(selector, arr) {
    const node = $(selector);
    if (!node) return;
    node.innerHTML = arr
      .map((o, i) => `
        <div class="list-row" data-i="${i}">
          <input class="role" type="text" value="${escapeHtml(o.role || '')}" placeholder="직책·구분" aria-label="직책">
          <input class="name" type="text" value="${escapeHtml(o.name || '')}" placeholder="이름" aria-label="이름">
          <span class="moves">
            <button type="button" data-move="up" aria-label="위로 올리기">↑</button>
            <button type="button" data-move="down" aria-label="아래로 내리기">↓</button>
            <button type="button" class="del" data-move="del" aria-label="이 줄 지우기">✕</button>
          </span>
        </div>`)
      .join('');

    Array.from(node.querySelectorAll('.list-row')).forEach((row, i) => {
      row.querySelectorAll('input').forEach((input) => {
        input.addEventListener('input', () => {
          if (!arr[i]) return;
          if (input.classList.contains('role')) arr[i].role = input.value;
          else arr[i].name = input.value;
        });
      });
      row.querySelectorAll('button[data-move]').forEach((button) => {
        button.addEventListener('click', () => {
          const action = button.dataset.move;
          if (action === 'del') arr.splice(i, 1);
          else if (action === 'up' && i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
          else if (action === 'down' && i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
          renderListEditor(selector, arr);
        });
      });
    });
  }

  function fillTexts() {
    const value = org();
    const set = (id, v) => { const el = $(id); if (el) el.value = v || ''; };
    set('#txt-denomination', value.denomination);
    set('#txt-presbytery', value.presbytery);
    set('#txt-title', value.title);
    set('#txt-subtitle', value.subtitle);
    set('#txt-term', value.term);
    set('#txt-asof', value.asOf);
    set('#txt-searchhint', value.searchHint);
    set('#txt-coverlead', value.coverLead);
    set('#txt-notice', value.notice || value.privacyNote);
    set('#txt-contactnote', value.contactNote);
    set('#txt-adminlabel', value.adminLabel);
    set('#txt-adminphone', value.adminPhone);
    set('#txt-copyright', value.copyright);
    set('#txt-developer', value.developer);
    set('#txt-edutitle', (value.education && value.education.title) || '');

    const officers = (value.officers && value.officers.length)
      ? value.officers
      : OFFICER_ROLES.map((role) => ({ role, name: '' }));
    officersDraft = officers.map((o) => ({ role: o.role || '', name: o.name || '' }));
    educationDraft = ((value.education && value.education.members) || [])
      .map((o) => ({ role: o.role || '', name: o.name || '' }));

    renderListEditor('#officers-editor', officersDraft);
    renderListEditor('#education-editor', educationDraft);
  }

  async function submitTexts(event) {
    event.preventDefault();
    const error = $('#texts-error');
    error.hidden = true;
    const value = (id) => ($(id).value || '').trim();
    const presbytery = value('#txt-presbytery');
    const title = value('#txt-title');
    if (!presbytery) { error.textContent = '노회·단체 명칭을 넣어 주세요.'; error.hidden = false; return; }
    if (!title) { error.textContent = '표지 제목을 넣어 주세요.'; error.hidden = false; return; }

    const officers = officersDraft
      .map((o) => ({ role: String(o.role || '').trim(), name: String(o.name || '').trim() }))
      .filter((o) => o.name || o.role);
    const educationMembers = educationDraft
      .map((o) => ({ role: String(o.role || '').trim(), name: String(o.name || '').trim() }))
      .filter((o) => o.name || o.role);

    const patch = {
      presbytery,
      denomination: value('#txt-denomination'),
      title,
      subtitle: value('#txt-subtitle'),
      term: value('#txt-term'),
      asOf: value('#txt-asof'),
      searchHint: value('#txt-searchhint'),
      coverLead: value('#txt-coverlead'),
      notice: value('#txt-notice'),
      contactNote: value('#txt-contactnote'),
      adminLabel: value('#txt-adminlabel'),
      adminPhone: value('#txt-adminphone'),
      copyright: value('#txt-copyright'),
      developer: value('#txt-developer'),
      officers,
      education: { title: value('#txt-edutitle') || '교육 명단', members: educationMembers }
    };

    try {
      state.org = await appStorage().saveOrg(tenant(), patch);
    } catch (err) {
      error.textContent = err.message || '저장하지 못했습니다.';
      error.hidden = false;
      return;
    }
    ctx.applyOrg(state.org);
    fillSettings();
    fillTexts();
    toast('문구와 임원·교육 명단을 저장했습니다.');
  }

  /* ── 설정 ──────────────────────────────────────── */

  /* ── 임원 게시판 — 비밀번호 변경 · 노회 임원 명단 ──── */

  let officerIdsDraft = null; // null = 아직 불러오지 않음

  async function sha256Hex(text) {
    try {
      if (window.crypto && crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (err) { /* 무시 */ }
    return '';
  }

  /** 서버에 임원 명단(OFFICER_IDS)이 없을 때의 기본값.
   *  1) 시트 「임원」 명단(org.officers)의 이름과 같은 회원 — 실제 노회 임원 8명.
   *  2) 이름이 맞지 않으면 노회 직책이 있는 회원. 단 회원 구분(정회원·언권회원 등)은 직책이 아니므로 뺀다. */
  function defaultOfficerIds() {
    const members = state.members || [];
    const names = ((org().officers) || []).map((o) => String(o.name || '').replace(/\s*(목사|강도사|전도사|장로|선교사)\s*$/, '').trim()).filter(Boolean);
    if (names.length) {
      const matched = members.filter((m) => names.includes(String(m.name || '').trim())).map((m) => m.id);
      if (matched.length) return matched;
    }
    const statuses = ['정회원', '준회원', '협동회원', '언권회원'];
    return members.filter((m) => {
      const p = String(m.position || '').trim();
      return p && !statuses.includes(p);
    }).map((m) => m.id);
  }

  async function submitOfficerPass(event) {
    event.preventDefault();
    const err = $('#officer-pw-error');
    const note = $('#officer-pw-note');
    if (err) err.hidden = true;
    if (note) note.hidden = true;
    const bad = (msg) => { if (err) { err.textContent = msg; err.hidden = false; } };
    const nextRaw = ($('#officer-pw-new').value || '').trim();
    // 임원 게시판 비밀번호는 영문 대소문자를 가리지 않는다 — 늘 소문자로 낮춘 값으로 해시한다(officer-board.js 와 같은 규칙).
    const next = nextRaw.toLowerCase();
    const again = ($('#officer-pw-new2').value || '').trim().toLowerCase();
    if (next.length < 4) return bad('새 비밀번호는 4자 이상으로 정해 주세요.');
    if (next !== again) return bad('두 번 넣은 값이 같지 않습니다.');
    const aid = state.adminSession && state.adminSession.aid;
    if (!aid) return bad('관리자로 다시 로그인해 주세요.');
    const mod = await adminApi();
    if (!mod || typeof mod.officerPassSet !== 'function') return bad('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
    const hash = await sha256Hex(next);
    if (!hash) return bad('이 브라우저에서는 해시를 만들지 못했습니다.');
    const btn = $('#officer-pw-submit');
    if (btn) btn.disabled = true;
    try {
      const res = await mod.officerPassSet(aid, hash);
      if (res && res.ok === true) {
        $('#officer-pw-new').value = '';
        $('#officer-pw-new2').value = '';
        if (note) {
          note.textContent = '임원 게시판 비밀번호를 바꿨습니다. 이제 모든 기기에서 새 비밀번호로 열립니다.';
          note.hidden = false;
        }
        toast('임원 게시판 비밀번호를 바꿨습니다.');
        return;
      }
      if (mod.isUnknownAction && mod.isUnknownAction(res)) {
        if (note) {
          note.textContent = '서버 반영 필요 — 서버(Apps Script)에 임원 게시판 기능이 아직 올라가지 않아 저장하지 못했습니다. 서버를 배포한 뒤 다시 시도해 주세요.';
          note.hidden = false;
        }
        return;
      }
      bad(res && res.error === 'admin-unauthorized' ? '관리자 인증이 풀렸습니다. 다시 로그인해 주세요.' : ((res && res.error) || '바꾸지 못했습니다.'));
    } catch (e) {
      bad('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function renderOfficerAdmin() {
    const list = $('#officer-admin-list');
    if (!list || officerIdsDraft == null) return;
    const q = String(($('#officer-search') && $('#officer-search').value) || '').trim().toLowerCase();
    const members = (state.members || []).filter((m) => {
      if (!q) return true;
      const hay = `${m.name || ''} ${m.church || ''} ${m.sachal || ''} ${m.rank || ''}`.toLowerCase();
      return hay.includes(q);
    });
    if (!members.length) {
      list.innerHTML = '<li><p class="panel-note dim" style="padding:10px 6px">찾는 이름이 없습니다.</p></li>';
      return;
    }
    list.innerHTML = members.slice(0, 80).map((m) => {
      const on = officerIdsDraft.has(m.id);
      const meta = [m.position, m.rank, m.church].filter(Boolean).join(' · ');
      return `<li><button type="button" class="ob-admin-item${on ? ' is-on' : ''}" data-id="${escapeHtml(m.id)}">` +
        `<span class="ob-ad-name">${escapeHtml(m.name || '')}</span>` +
        `<span class="ob-ad-meta">${escapeHtml(meta)}</span>` +
        `<span class="ob-ad-mark">${on ? '임원' : '표시'}</span></button></li>`;
    }).join('') + (members.length > 80 ? `<li><p class="panel-note dim" style="padding:10px 6px">${members.length}명 중 앞 80명만 보입니다. 이름을 찾아 주세요.</p></li>` : '');
  }

  async function loadOfficerAdmin() {
    if (officerIdsDraft != null) { renderOfficerAdmin(); return; }
    const note = $('#officer-list-note');
    if (note) note.hidden = true;
    let ids = null;
    let serverReady = false;
    try {
      const mod = await adminApi();
      if (mod && typeof mod.officerIds === 'function') {
        const res = await mod.officerIds();
        if (res && res.ok === true && Array.isArray(res.ids)) {
          serverReady = true;
          if (res.set !== false) ids = res.ids;
        }
      }
    } catch (e) { /* 연결 실패 → 기본값 */ }
    if (!ids) ids = defaultOfficerIds();
    officerIdsDraft = new Set(ids);
    if (!serverReady && note) {
      note.textContent = '서버 반영 필요 — 서버(Apps Script)에 임원 명단 기능이 아직 올라가지 않아, 지금은 인명부의 노회 직책으로 기본 명단을 채웠습니다. 서버 배포 뒤 [임원 명단 저장]을 누르면 서버에 저장됩니다.';
      note.hidden = false;
    }
    renderOfficerAdmin();
  }

  async function saveOfficerList() {
    const note = $('#officer-list-note');
    if (note) note.hidden = true;
    const aid = state.adminSession && state.adminSession.aid;
    if (!aid) { toast('관리자로 다시 로그인해 주세요.'); return; }
    if (officerIdsDraft == null) return;
    const mod = await adminApi();
    if (!mod || typeof mod.officerIdsSet !== 'function') { toast('서버에 연결하지 못했습니다.'); return; }
    const ids = Array.from(officerIdsDraft);
    const btn = $('#officer-list-save');
    if (btn) btn.disabled = true;
    try {
      const res = await mod.officerIdsSet(aid, ids);
      if (res && res.ok === true) {
        if (note) { note.textContent = `노회 임원 명단을 저장했습니다. (${ids.length}명)`; note.hidden = false; }
        toast('노회 임원 명단을 저장했습니다.');
        return;
      }
      if (mod.isUnknownAction && mod.isUnknownAction(res)) {
        if (note) {
          note.textContent = '서버 반영 필요 — 서버(Apps Script)에 임원 명단 기능이 아직 올라가지 않아 저장하지 못했습니다. 서버를 배포한 뒤 다시 시도해 주세요.';
          note.hidden = false;
        }
        return;
      }
      toast(res && res.error === 'admin-unauthorized' ? '관리자 인증이 풀렸습니다. 다시 로그인해 주세요.' : ((res && res.error) || '저장하지 못했습니다.'));
    } catch (e) {
      toast('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function fillSettings() {
    const value = org();
    const set = (id, v) => { const el = $(id); if (el) el.value = v || ''; };
    set('#brand-denomination', value.denomination);
    set('#brand-presbytery', value.presbytery);
    set('#brand-term', value.term);
    set('#brand-asof', value.asOf);
    set('#brand-title', value.title);
    set('#brand-notice', value.notice || value.privacyNote);
    set('#brand-adminlabel', value.adminLabel);
    set('#brand-adminphone', value.adminPhone);
    set('#brand-developer', value.developer);
    pendingLogo = null;
    pendingHero = null;
    if ($('#logo-file')) $('#logo-file').value = '';
    if ($('#hero-file')) $('#hero-file').value = '';
    renderLogoPreview(value.logo || '');
    renderHeroPreview(value.heroPhoto || value.heroImage || '');

    selectedFont = value.fontScale || '보통';
    $$('#font-size button').forEach((btn) => btn.classList.toggle('is-on', btn.dataset.size === selectedFont));

    $('#tenant-code').textContent = state.code || '';
    const credId = $('#cred-id');
    if (credId && !credId.value) credId.value = adminAccountId();

    loadOfficerAdmin();

    const rows = [
      ['노회', `${value.presbytery || ''} (${value.denomination || ''})`],
      ['회기', value.term || ''],
      ['발행 연월', value.asOf || ''],
      ['관리자', value.adminLabel || ''],
      ['관리자 연락처', value.adminPhone || ''],
      ['앱 개발', value.developer || '']
    ];
    const info = $('#org-info');
    if (info) {
      info.innerHTML = rows
        .map(([k, v]) => `<div class="row"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`)
        .join('');
    }
  }

  function renderLogoPreview(src) {
    const img = $('#logo-preview-img');
    if (!img) return;
    if (src) { img.src = src; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
  }

  function renderHeroPreview(src) {
    const img = $('#hero-preview-img');
    if (!img) return;
    if (src) { img.src = src; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
  }

  async function submitSettings(event) {
    event.preventDefault();
    const error = $('#brand-error');
    error.hidden = true;
    const value = (id) => ($(id).value || '').trim();
    const presbytery = value('#brand-presbytery');
    const denomination = value('#brand-denomination');
    if (!presbytery) { error.textContent = '노회 명칭을 넣어 주세요.'; error.hidden = false; return; }
    if (!denomination) { error.textContent = '교단 명칭을 넣어 주세요.'; error.hidden = false; return; }

    const officers = $$('#officers-form input[data-role]')
      .map((input) => ({ role: input.dataset.role, name: input.value.trim() }))
      .filter((o) => o.name);

    const patch = {
      presbytery,
      denomination,
      title: value('#brand-title') || `${presbytery} 인명부`,
      term: value('#brand-term'),
      asOf: value('#brand-asof'),
      notice: value('#brand-notice'),
      adminLabel: value('#brand-adminlabel'),
      adminPhone: value('#brand-adminphone'),
      developer: value('#brand-developer'),
      officers,
      fontScale: selectedFont
    };
    if (pendingLogo !== null) patch.logo = pendingLogo;
    if (pendingHero !== null) patch.heroPhoto = pendingHero;
    try {
      state.org = await appStorage().saveOrg(tenant(), patch);
    } catch (err) {
      error.textContent = err.message || '저장하지 못했습니다.';
      error.hidden = false;
      return;
    }
    ctx.applyOrg(state.org);
    fillSettings();
    toast('설정이 저장되었습니다.');
  }

  async function resetSettings() {
    const ok = await confirmDialog({
      title: '기본 설정으로 되돌리기',
      message: '이 기기에서 바꾼 명칭·로고·임원·안내문을 지우고 자료 파일의 값으로 돌립니다.',
      okLabel: '되돌리기'
    });
    if (!ok) return;
    state.org = await appStorage().resetOrg(tenant());
    ctx.applyOrg(state.org);
    fillSettings();
    toast('기본 설정으로 되돌렸습니다.');
  }

  async function changeCredential(event) {
    event.preventDefault();
    const err = $('#cred-error');
    const showErr = (msg) => { err.textContent = msg; err.hidden = false; };
    err.hidden = true;

    const nextId = ($('#cred-id').value || '').trim();
    const current = $('#cred-current').value;
    const next = $('#cred-new').value;
    const next2 = $('#cred-new2').value;

    if (!nextId) return showErr('아이디를 넣어 주세요.');
    const idProblem = adminIdProblem(nextId);
    if (idProblem) return showErr(idProblem);
    if (!current) return showErr('현재 비밀번호를 넣어 주세요.');
    if (next.length < 8) return showErr('새 비밀번호는 8자 이상이어야 합니다.');
    if (next !== next2) return showErr('새 비밀번호 확인이 일치하지 않습니다.');
    if (next === '1004' || next === '0000') return showErr('처음 받은 값은 쓸 수 없습니다.');

    const mod = await adminApi();
    if (!mod) return showErr('서버에 연결하지 못했습니다.');
    const aid = state.adminSession && state.adminSession.aid;
    try {
      const res = await mod.adminChange(aid, current, next, nextId);
      if (res.ok !== true) {
        return showErr(res.error === 'wrong-password' ? '현재 비밀번호가 올바르지 않습니다.' : (res.error || '바꾸지 못했습니다.'));
      }
      const finalId = res.adminId || nextId;
      const wasMaster = !!(state.adminSession && state.adminSession.master);
      const session = ctx.newSession(wasMaster ? (state.adminSession.id || 'master') : finalId);
      session.mode = 'server';
      session.aid = res.aid;
      if (wasMaster) {
        session.master = true;
        session.adminAccount = finalId;
      }
      await appStorage().setSession(tenant(), session);
      state.adminSession = session;
      mod.rememberAdmin(res.aid, wasMaster ? session.id : finalId);
      ['#cred-current', '#cred-new', '#cred-new2'].forEach((sel) => { const n = $(sel); if (n) n.value = ''; });
      const credId = $('#cred-id');
      if (credId) credId.value = finalId;
      updateAdminMeta();
      toast('관리자 아이디·비밀번호를 바꿨습니다.');
    } catch (e) {
      showErr('바꾸지 못했습니다. 인터넷 연결을 확인해 주세요.');
    }
  }

  /* 로그인 전 화면의 「아이디·비밀번호 바꾸기」 — 지금 아이디·비밀번호로 확인한 뒤 함께 바꾼다. */
  function openCredGate() {
    hideAuthScreens();
    $('#admin-panel').hidden = true;
    $('#admin-cred-gate').hidden = false;
    const curId = $('#cred-gate-curid');
    if (curId && !curId.value) curId.value = $('#login-id').value || adminAccountId() || DEFAULT_ADMIN_ID;
    const err = $('#cred-gate-error');
    if (err) err.hidden = true;
    ($('#cred-gate-curid') && $('#cred-gate-curid').value ? $('#cred-gate-curpw') : $('#cred-gate-curid')).focus();
  }

  async function submitCredGate(event) {
    event.preventDefault();
    const err = $('#cred-gate-error');
    const showErr = (msg) => { err.textContent = msg; err.hidden = false; };
    err.hidden = true;
    const curId = ($('#cred-gate-curid').value || '').trim();
    const current = $('#cred-gate-curpw').value;
    const nextId = ($('#cred-gate-newid').value || '').trim();
    const next = $('#cred-gate-newpw').value;
    const next2 = $('#cred-gate-newpw2').value.trim();
    if (!curId) return showErr('지금 쓰시는 관리자 아이디를 넣어 주세요.');
    if (!current) return showErr('지금 비밀번호를 넣어 주세요.');
    const idProblem = adminIdProblem(nextId);
    if (idProblem) return showErr(idProblem);
    if (next.length < 8) return showErr('새 비밀번호는 8자 이상으로 정해 주세요.');
    if (next !== next2) return showErr('두 번 넣은 값이 같지 않습니다.');
    if (next === '0000' || next === '1004') return showErr('처음 받은 값은 쓸 수 없습니다. 다른 비밀번호로 정해 주세요.');
    const mod = await adminApi();
    if (!mod) return showErr('서버에 연결하지 못했습니다.');
    const submit = $('#cred-gate-submit');
    submit.disabled = true;
    try {
      const res = await mod.adminChange('', current, next, nextId || '', curId);
      if (res.ok !== true) {
        return showErr(res.error === 'wrong-password' ? '지금 쓰시는 관리자 아이디·비밀번호가 올바르지 않습니다.'
          : res.error === 'admin-unauthorized' ? '관리자임을 확인하지 못했습니다.'
          : (res.error || '바꾸지 못했습니다.'));
      }
      const newId = res.adminId || nextId || curId;
      showLogin();
      $('#login-id').value = newId;
      updateLoginButton();
      toast('관리자 아이디·비밀번호를 바꿨습니다. 새 아이디와 비밀번호로 로그인해 주세요.');
    } catch (e) {
      showErr('바꾸지 못했습니다. 인터넷 연결을 확인해 주세요.');
    } finally {
      submit.disabled = false;
    }
  }

  /* 관리자 비밀번호만 0000으로 초기화(아이디 유지) — 한 번 더 확인을 받는다. */
  async function resetAdminPassword() {
    const first = await confirmDialog({
      title: '관리자 비밀번호 초기화',
      message: '관리자 아이디는 그대로 두고, 비밀번호만 처음 값(0000)으로 되돌립니다.',
      okLabel: '다음'
    });
    if (!first) return;
    const second = await confirmDialog({
      title: '한 번 더 확인',
      message: '정말 초기화할까요? 지금 쓰시는 관리자 비밀번호는 더 이상 쓸 수 없고, 다음 로그인은 비밀번호 0000으로 하셔야 합니다.',
      okLabel: '초기화'
    });
    if (!second) return;
    const mod = await adminApi();
    if (!mod) { toast('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.', 5000); return; }
    const aid = state.adminSession && state.adminSession.aid;
    try {
      const res = await mod.adminResetPassword(aid);
      if (res.ok !== true) {
        toast(res.error === 'admin-unauthorized' ? '관리자 세션이 끊겼습니다. 다시 로그인해 주세요.' : (res.error || '초기화하지 못했습니다.'), 5000);
        return;
      }
      const finalId = res.adminId || adminAccountId();
      const wasMaster = !!(state.adminSession && state.adminSession.master);
      const session = ctx.newSession(wasMaster ? (state.adminSession.id || 'master') : finalId);
      session.mode = 'server';
      session.aid = res.aid;
      if (wasMaster) { session.master = true; session.adminAccount = finalId; }
      await appStorage().setSession(tenant(), session);
      state.adminSession = session;
      mod.rememberAdmin(res.aid, wasMaster ? session.id : finalId);
      const credId = $('#cred-id');
      if (credId) credId.value = finalId;
      const note = $('#reset-admin-note');
      if (note) {
        note.textContent = '관리자 아이디는 그대로 두고 비밀번호를 0000으로 초기화했습니다. 다음 로그인은 비밀번호 0000으로 해 주세요.';
        note.hidden = false;
      }
      toast('관리자 비밀번호를 0000으로 초기화했습니다.');
    } catch (e) {
      toast('초기화하지 못했습니다. 인터넷 연결을 확인해 주세요.', 5000);
    }
  }

  /** 관리자만 — 회원 비밀번호를 처음 값(0000)으로 되돌린다. */
  async function resetMemberPassword() {
    const ok = await confirmDialog({
      title: '회원 비밀번호 되돌리기',
      message: '회원 비밀번호를 처음 값(0000)으로 되돌립니다. 회원은 다시 들어와 새 비밀번호를 정해야 하고, 다른 기기의 회원 로그인도 풀립니다.',
      okLabel: '되돌리기'
    });
    if (!ok) return;
    const mod = await adminApi();
    if (!mod) { toast('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.', 5000); return; }
    try {
      await mod.resetMemberPassword();
      const note = $('#reset-member-note');
      if (note) {
        note.textContent = '되돌렸습니다. 회원에게 0000으로 들어와 새 비밀번호를 정해 달라고 알려 주세요.';
        note.hidden = false;
      }
      toast('회원 비밀번호를 0000으로 되돌렸습니다.');
    } catch (e) {
      toast(e && e.message ? e.message : '되돌리지 못했습니다.', 5000);
    }
  }

  /* 회원 모두가 함께 쓰는 비밀번호를 관리자가 새로 정한다 — 지금 회원 비밀번호를 몰라도 된다.
     서버(admin-member-pw)가 관리자 세션인지 확인한 뒤 바꾸고, 이미 들어와 있던 회원 세션은 끊는다. */
  async function submitMemberPassword(event) {
    event.preventDefault();
    const err = $('#member-pass-error');
    const note = $('#member-pass-note');
    const showErr = (msg) => { err.textContent = msg; err.hidden = false; };
    err.hidden = true;
    if (note) note.hidden = true;

    const next = ($('#member-pass-new').value || '').trim();
    const next2 = ($('#member-pass-new2').value || '').trim();
    if (next.length < 8) return showErr('새 회원 비밀번호는 8자 이상으로 정해 주세요.');
    if (next !== next2) return showErr('두 번 넣은 값이 같지 않습니다.');
    if (next === '0000' || next === '1004') return showErr('처음 받은 값은 쓸 수 없습니다. 다른 비밀번호로 정해 주세요.');

    const ok = await confirmDialog({
      title: '회원 비밀번호 바꾸기',
      message: '회원 모두가 함께 쓰는 비밀번호를 바꿉니다. 이미 들어와 있는 기기도 다음에 새 비밀번호를 한 번 넣어야 합니다. 계속할까요?',
      okLabel: '바꾸기'
    });
    if (!ok) return;

    const mod = await adminApi();
    if (!mod) return showErr('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
    const submit = $('#member-pass-submit');
    if (submit) { submit.disabled = true; submit.textContent = '바꾸는 중입니다…'; }
    try {
      const aid = state.adminSession && state.adminSession.aid;
      const res = await mod.adminMemberPassword(aid, next);
      if (res.ok !== true) {
        return showErr(res.error === 'admin-unauthorized' ? '관리자 세션이 끊겼습니다. 다시 로그인해 주세요.'
          : (res.error || '바꾸지 못했습니다.'));
      }
      $('#member-pass-new').value = '';
      $('#member-pass-new2').value = '';
      if (note) {
        note.textContent = '회원 비밀번호를 바꿨습니다. 노회원에게 새 비밀번호를 알려 주세요. 이미 들어와 있던 기기는 다시 비밀번호를 물어봅니다.';
        note.hidden = false;
      }
      toast('회원 비밀번호를 바꿨습니다.');
    } catch (e) {
      showErr('바꾸지 못했습니다. 인터넷 연결을 확인해 주세요.');
    } finally {
      if (submit) { submit.disabled = false; submit.textContent = '회원 비밀번호 바꾸기'; }
    }
  }

  /* ── 시찰 설정 ──────────────────────────────────── */

  /** 관리자가 정한 시찰 목록 — 자료에만 있는 시찰도 뒤에 붙여 보여 준다. */
  function sachalNames() {
    const configured = ((state.org && state.org.sachals) || [])
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    const extra = distinctValues(state.members, 'sachal')
      .filter((v) => !configured.includes(v));
    return Array.from(new Set(configured.concat(extra)));
  }

  function memberCountFor(sachal) {
    const name = String(sachal || '').trim();
    if (!name) return 0;
    return (state.members || []).filter((m) => String(m.sachal || '').trim() === name).length;
  }

  function fillSachal() {
    const configured = ((state.org && state.org.sachals) || [])
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    const list = sachalNames();
    sachalDraft = list.map((name) => ({ orig: configured.includes(name) ? name : '', name }));
    sachalConfirmedDelete = new Set();
    renderSachalEditor();
    fillSachalSummary();
    fillDistScope();
  }

  function renderSachalEditor() {
    const node = $('#sachal-editor');
    if (!node) return;
    if (!sachalDraft.length) {
      node.innerHTML = '<p class="panel-note dim">등록된 시찰이 없습니다. [+ 시찰 하나 추가]로 넣어 주세요.</p>';
      return;
    }
    node.innerHTML = sachalDraft
      .map((row, i) => `
        <div class="sachal-row" data-i="${i}">
          <span class="sachal-order">${i + 1}</span>
          <input class="sachal-name" type="text" value="${escapeHtml(row.name)}" placeholder="예: 동부시찰" autocomplete="off" aria-label="${i + 1}번째 시찰 이름">
          <span class="moves">
            <button type="button" data-move="up" aria-label="위로 올리기">↑</button>
            <button type="button" data-move="down" aria-label="아래로 내리기">↓</button>
            <button type="button" class="del" data-move="del" aria-label="이 시찰 지우기">✕</button>
          </span>
        </div>`)
      .join('');

    Array.from(node.querySelectorAll('.sachal-row')).forEach((rowEl, i) => {
      const input = rowEl.querySelector('.sachal-name');
      if (input) {
        input.addEventListener('input', () => {
          if (!sachalDraft[i]) return;
          sachalDraft[i].name = input.value;
          fillSachalSummary();
        });
        input.addEventListener('change', () => {
          if (!sachalDraft[i]) return;
          sachalDraft[i].name = input.value;
          fillSachalSummary();
        });
      }
      rowEl.querySelectorAll('button[data-move]').forEach((button) => {
        button.addEventListener('click', async () => {
          const action = button.dataset.move;
          const row = sachalDraft[i];
          if (!row) return;
          if (action === 'del') {
            const count = memberCountFor(row.orig || row.name);
            if (count > 0 && !sachalConfirmedDelete.has(row.orig || row.name)) {
              const ok = await confirmDialog({
                title: '시찰 지우기',
                message: `'${row.name || row.orig}'에 속한 회원 ${count}명의 시찰이 '미지정'으로 비워집니다. 회원 정보는 지워지지 않습니다. 계속할까요?`,
                okLabel: '지우기'
              });
              if (!ok) return;
              sachalConfirmedDelete.add(row.orig || row.name);
            }
            sachalDraft.splice(i, 1);
          } else if (action === 'up' && i > 0) {
            [sachalDraft[i - 1], sachalDraft[i]] = [sachalDraft[i], sachalDraft[i - 1]];
          } else if (action === 'down' && i < sachalDraft.length - 1) {
            [sachalDraft[i + 1], sachalDraft[i]] = [sachalDraft[i], sachalDraft[i + 1]];
          } else {
            return;
          }
          renderSachalEditor();
          fillSachalSummary();
        });
      });
    });
  }

  function fillSachalSummary() {
    const node = $('#sachal-summary');
    if (!node) return;
    const rows = sachalDraft
      .map((row) => ({ name: String(row.name || '').trim(), count: memberCountFor(row.orig || row.name) }))
      .filter((row) => row.name);
    if (!rows.length) {
      node.textContent = '';
      return;
    }
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    const unassigned = (state.members || []).filter((m) => !String(m.sachal || '').trim()).length;
    node.textContent = `시찰 ${rows.length}개 · ${rows.map((row) => `${row.name} ${row.count}명`).join(' · ')}`
      + (unassigned ? ` · 시찰 미지정 ${unassigned}명` : '')
      + ` (합계 ${total}명)`;
  }

  function fillDistScope() {
    const select = $('#dist-scope');
    if (!select) return;
    const current = select.value;
    const names = sachalNames();
    select.innerHTML = '<option value="">전체 시찰</option>'
      + names.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    select.value = names.includes(current) ? current : '';
  }

  async function submitSachal(event) {
    event.preventDefault();
    const error = $('#sachal-error');
    error.hidden = true;

    const rows = sachalDraft.map((row) => ({
      orig: String(row.orig || '').trim(),
      name: String(row.name || '').trim()
    }));
    const names = [];
    const seen = new Set();
    for (const row of rows) {
      if (!row.name) continue;
      if (seen.has(row.name)) {
        error.textContent = `'${row.name}'이 두 번 있습니다. 이름을 다르게 해 주세요.`;
        error.hidden = false;
        return;
      }
      seen.add(row.name);
      names.push(row.name);
    }
    if (!names.length) {
      error.textContent = '시찰을 하나 이상 넣어 주세요.';
      error.hidden = false;
      return;
    }

    const before = ((state.org && state.org.sachals) || [])
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    const renames = rows.filter((row) => row.orig && row.name && row.orig !== row.name);
    const kept = new Set(rows.map((row) => row.orig).filter(Boolean));
    const removed = before.filter((name) => !kept.has(name) && !names.includes(name));

    // 지운 시찰에 회원이 남아 있으면 한 번 더 확인한다.
    for (const name of removed) {
      const count = memberCountFor(name);
      if (!count || sachalConfirmedDelete.has(name)) continue;
      const ok = await confirmDialog({
        title: '시찰 지우기',
        message: `'${name}'에 속한 회원 ${count}명의 시찰이 '미지정'으로 비워집니다. 회원 정보는 지워지지 않습니다. 계속할까요?`,
        okLabel: '지우기'
      });
      if (!ok) return;
      sachalConfirmedDelete.add(name);
    }

    try {
      // 이름을 바꾼 시찰은 회원·교회의 시찰 값도 함께 바꾼다.
      for (const rename of renames) {
        const affected = state.members.filter((m) => String(m.sachal || '').trim() === rename.orig);
        for (const member of affected) {
          await appStorage().upsertMember(tenant(), { ...member, sachal: rename.name, updatedAt: new Date().toISOString() });
        }
        const churches = state.churches.filter((c) => String(c.sachal || '').trim() === rename.orig);
        for (const church of churches) {
          await appStorage().upsertChurch(tenant(), { ...church, sachal: rename.name });
        }
      }
      // 지운 시찰의 회원·교회는 '미지정'으로 비운다.
      for (const name of removed) {
        const affected = state.members.filter((m) => String(m.sachal || '').trim() === name);
        for (const member of affected) {
          await appStorage().upsertMember(tenant(), { ...member, sachal: '', updatedAt: new Date().toISOString() });
        }
        const churches = state.churches.filter((c) => String(c.sachal || '').trim() === name);
        for (const church of churches) {
          await appStorage().upsertChurch(tenant(), { ...church, sachal: '' });
        }
      }
      state.org = await appStorage().saveOrg(tenant(), { sachals: names });
    } catch (err) {
      error.textContent = err.message || '시찰 설정을 저장하지 못했습니다.';
      error.hidden = false;
      return;
    }

    await ctx.reloadMembers();
    ctx.applyOrg(state.org);
    afterDataChange();
    fillSachal();
    toast(`시찰 설정을 저장했습니다. (시찰 ${names.length}개)`);
  }

  /* ── 시찰원 배포용 파일 ─────────────────────────── */

  const STATE_ID = 'inyeong-state-init';
  /* 표식은 반드시 두 조각으로 나눠 쓴다 — 코드 안에 통짜로 적으면
     이 코드 자신이 indexOf 에 먼저 걸려 스크립트 속에 스크립트가 박힌다. */
  const STATE_MARK = '<!--' + 'INYEONG_STATE-->';
  const EXPORT_OMIT_ORG = ['adminSetupCode', 'adminPassword', 'adminHash', 'adminId', 'session', 'sample'];

  function isSingleFile() {
    const root = document.documentElement;
    return location.protocol === 'file:'
      || root.hasAttribute('data-offline')
      || root.hasAttribute('data-dist')
      || !!document.getElementById('app-module');
  }

  /** 배포용 파일에 넣을 자료 — 관리자 설정 코드·비밀번호는 뺀다. */
  function exportSeed(scope) {
    const allNames = ((state.org && state.org.sachals) || [])
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    const members = (state.members || []).filter((m) => !scope || String(m.sachal || '').trim() === scope);
    const churchNames = new Set(members.map((m) => m.church).filter(Boolean));
    const churches = (state.churches || []).filter((c) => !scope
      || String(c.sachal || '').trim() === scope
      || churchNames.has(c.name));

    const orgCopy = {};
    Object.keys(org() || {}).forEach((key) => {
      if (EXPORT_OMIT_ORG.includes(key)) return;
      const value = org()[key];
      if (value == null) return;
      orgCopy[key] = value;
    });
    if (scope) {
      orgCopy.sachals = [scope];
    } else {
      const extra = distinctValues(members, 'sachal').filter((v) => !allNames.includes(v));
      const list = allNames.concat(extra);
      if (list.length) orgCopy.sachals = list;
      else delete orgCopy.sachals;
    }
    return {
      // 파일마다 다른 열쇠 — 같은 기기에서 예전 파일을 열어 둔 자료와 섞이지 않게 한다.
      orgId: `export${Date.now().toString(36)}`,
      updatedAt: new Date().toISOString(),
      org: orgCopy,
      members: members.map((m) => ({ ...m })),
      churches: churches.map((c) => ({ ...c }))
    };
  }

  function stateScript(seed) {
    const json = JSON.stringify(seed)
      .replace(/</g, '\\u003c')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
    return `<script id="${STATE_ID}">window.__INMYEONG_STATE__=${json};</script>`;
  }

  /** 표식 자리에 지금 자료를 넣는다. 표식은 지우지 않고 그 뒤에 넣어 다시 저장해도 자리를 찾는다. */
  function injectState(html, seed) {
    const script = stateScript(seed);
    let out = String(html).replace(new RegExp(`<script id="${STATE_ID}">[\\s\\S]*?<\\/script>`, 'g'), '');
    const i = out.indexOf(STATE_MARK);
    if (i >= 0) {
      const at = i + STATE_MARK.length;
      return out.slice(0, at) + '\n' + script + out.slice(at);
    }
    // 표식이 없는 옛 파일 — <head> 끝에 넣는다(replace 대신 slice 로 자른다).
    const head = out.search(/<\/head>/i);
    if (head >= 0) return out.slice(0, head) + script + out.slice(head);
    const body = /<body[^>]*>/i.exec(out);
    if (body) {
      const at = body.index + body[0].length;
      return out.slice(0, at) + script + out.slice(at);
    }
    return out;
  }

  /** 지금 화면(파일 하나로 열린 배포본)을 그대로 복사해 처음 상태로 되돌린다. */
  function selfHtml() {
    const root = document.documentElement.cloneNode(true);
    root.removeAttribute('data-unlocked');
    const oldState = root.querySelector(`#${STATE_ID}`);
    if (oldState) oldState.remove();
    const oldSealed = root.querySelector('#inyeong-' + 'sealed');
    if (oldSealed) oldSealed.remove();

    // 지금 화면에 그려 둔 명단·칩은 파일에 남기지 않는다 — 열 때 다시 그린다.
    ['#member-list', '#cover-suggest', '#admin-list', '#church-list', '#check-groups', '#excel-table',
      '#sachal-editor', '#officers-editor', '#education-editor', '#detail-info', '#officers', '#education',
      '#cover-officers-list', '#cover-facts'].forEach((selector) => {
      const node = root.querySelector(selector);
      if (node) node.innerHTML = '';
    });
    root.querySelectorAll('.layer').forEach((node) => node.setAttribute('hidden', ''));
    root.querySelectorAll('.tab-panel').forEach((node) => { node.hidden = node.id !== 'tab-members'; });
    root.querySelectorAll('.tab').forEach((tab, i) => {
      tab.classList.toggle('is-on', i === 0);
      tab.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
    });

    // 내보내는 도중에 찍힌 단추 글자·잠금/진행 상태는 되돌린다.
    const distButton = root.querySelector('#dist-build');
    if (distButton) { distButton.removeAttribute('disabled'); distButton.textContent = '시찰원 배포용 파일 저장'; }
    const distNote = root.querySelector('#dist-note-text');
    if (distNote) distNote.textContent = '파일에는 지금 명단이 그대로 담깁니다. 시찰원에게만 나눠 주세요.';
    const offlineButton = root.querySelector('#offline-build');
    if (offlineButton) { offlineButton.removeAttribute('disabled'); offlineButton.textContent = '회원용 오프라인 파일 만들기'; }
    const offlineNote = root.querySelector('#offline-note-text');
    if (offlineNote) offlineNote.textContent = '만들기 시작하면 파일 크기와 진행 상태가 여기에 나옵니다.';
    ['#check-result', '#publish-result', '#excel-result'].forEach((selector) => {
      const node = root.querySelector(selector);
      if (node) node.setAttribute('hidden', '');
    });

    // 잠금 화면은 다시 처음처럼 보이게 한다.
    const lock = root.querySelector('#lock');
    if (lock) {
      lock.removeAttribute('hidden');
      lock.classList.remove('is-done', 'is-opening');
      lock.style.removeProperty('opacity');
    }
    const progress = root.querySelector('#lock-progress');
    if (progress) progress.setAttribute('hidden', '');
    const pw = root.querySelector('#lock-pw');
    if (pw) { pw.setAttribute('value', ''); pw.removeAttribute('value'); }
    const lockError = root.querySelector('#lock-error');
    if (lockError) { lockError.setAttribute('hidden', ''); lockError.textContent = ''; }
    const lockSubmit = root.querySelector('#lock-submit');
    if (lockSubmit) lockSubmit.setAttribute('disabled', '');
    const toastNode = root.querySelector('#toast');
    if (toastNode) { toastNode.setAttribute('hidden', ''); toastNode.textContent = ''; }
    const install = root.querySelector('#install-app');
    if (install) install.setAttribute('hidden', '');
    const body = root.querySelector('body');
    if (body) {
      body.removeAttribute('style');
      body.removeAttribute('data-page');
      body.classList.remove('no-scroll', 'is-locked');
    }

    return `<!DOCTYPE html>\n${root.outerHTML}`;
  }

  /* ── 여는 비밀번호(오프라인 잠금) ─────────────────
   * 비밀번호를 정하면 명단·사진을 AES-GCM 으로 잠근다(PBKDF2-SHA-256).
   * 바탕 파일(dist-template.html)은 잠긴 자료를 만나면 비밀번호를 먼저 묻는다.
   */
  function bytesToB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  async function sealSeed(seed, password) {
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const iterations = 150000;
    const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, 256);
    const key = await crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt']);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(seed)));
    return { v: 1, iter: iterations, salt: bytesToB64(salt), iv: bytesToB64(iv), ct: bytesToB64(new Uint8Array(ct)) };
  }

  /* 잠근 자료를 표식 자리에 넣는다. 되돌려 받은 화면(selfHtml)은 #inyeong-sealed 를 이미 지웠고,
     바탕 파일에는 잠근 자리가 없다 — 그래서 여기서는 걷어내지 않고 그냥 새로 넣는다.
     (코드 안에 잠근 표식을 통째로 적지 않는다 — 바탕에 들어간 코드 글을 정규식이 먼저 물지 않게.) */
  const SEALED_ID = 'inyeong-' + 'sealed';
  function injectSealed(html, sealed) {
    const script = `<script id="${SEALED_ID}">window.__INYEONG_SEALED__=${JSON.stringify(sealed)};</script>`;
    const out = String(html);
    const i = out.indexOf(STATE_MARK);
    if (i >= 0) {
      const at = i + STATE_MARK.length;
      return out.slice(0, at) + '\n' + script + out.slice(at);
    }
    const body = /<body[^>]*>/i.exec(out);
    if (body) return out.slice(0, body.index + body[0].length) + script + out.slice(body.index + body[0].length);
    return out;
  }

  /* ── 나눔 주소 · QR ───────────────────────────────
   * 내보낸 파일을 받는 주소는 깃허브 페이지의 dongno/s/<긴 임의 토큰>/ 이다.
   * 주소만으로는 찾을 수 없을 만큼 긴 토큰(32자 16진 = 128비트)을 쓴다.
   * 주소에 파일을 올리는 일은 승인 뒤에 하며, 여기서는 주소·QR을 만들고 살아 있는지만 확인한다.
   */
  const SHARE_BASE = 'https://aichurchsystem.github.io/dongno/s/';
  const SHARE_KEY = 'gd_dn_shares_v1';

  function newShareToken() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function loadShares() {
    try { const v = JSON.parse(localStorage.getItem(SHARE_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function saveShares(list) {
    try { localStorage.setItem(SHARE_KEY, JSON.stringify(list.slice(0, 12))); } catch (e) { /* 무시 */ }
  }

  function shareQrDataUrl(url) {
    try {
      if (typeof qrcode === 'function') {
        const q = qrcode(0, 'M');
        q.addData(url, 'Byte');
        q.make();
        return q.createDataURL(6, 12);
      }
    } catch (e) { /* QR 을 못 그려도 주소는 보여 준다 */ }
    return '';
  }

  function shareStateText(record, live) {
    if (live === true) return '주소가 열려 있습니다. QR을 찍으면 이 인명부를 내려받는 화면이 열립니다.';
    if (live === false) return '아직 이 주소에 파일이 올라가 있지 않습니다. 올리는 것은 에스더가 합니다 — 말씀해 주세요.';
    return record.locked
      ? '여는 비밀번호를 건 파일입니다. 받은 사람은 파일을 처음 열 때 그 비밀번호를 한 번 넣습니다.'
      : '여는 비밀번호가 없는 파일입니다. 주소를 아는 사람이면 누구나 받을 수 있으니 시찰원에게만 주세요.';
  }

  async function checkShareLive(record) {
    const stateNode = $('#share-state');
    let live = null;
    try {
      const res = await fetch(record.url + '?t=' + Date.now(), { cache: 'no-store' });
      live = !!res.ok;
    } catch (e) { live = null; }
    if (stateNode && stateNode.dataset.token === record.token) {
      stateNode.textContent = shareStateText(record, live);
    }
  }

  function paintShareList() {
    const list = $('#share-list');
    if (!list) return;
    const items = loadShares();
    if (!items.length) { list.hidden = true; list.innerHTML = ''; return; }
    list.hidden = false;
    list.innerHTML = items.map((r) => {
      const when = String(r.createdAt || '').slice(0, 16).replace('T', ' ');
      const label = r.scope ? r.scope : '전체 시찰';
      return `<li data-token="${escapeHtml(r.token)}"><span class="sl-url">${escapeHtml(r.url)}</span>`
        + `<span class="sl-meta">${escapeHtml(label)} · ${Number(r.count) || 0}명${r.locked ? ' · 잠금' : ''} · ${escapeHtml(when)}</span>`
        + `<button type="button" class="btn-ghost sm" data-share-act="show">보기</button>`
        + `<button type="button" class="btn-ghost sm" data-share-act="del">지우기</button></li>`;
    }).join('');
  }

  function paintShare(record) {
    const panel = $('#share-panel');
    if (!panel) return;
    if (!record) { panel.hidden = true; return; }
    panel.hidden = false;
    const urlNode = $('#share-url');
    if (urlNode) urlNode.textContent = record.url;
    const qr = $('#share-qr');
    if (qr) {
      const data = shareQrDataUrl(record.url);
      if (data) { qr.src = data; qr.hidden = false; } else { qr.removeAttribute('src'); qr.hidden = true; }
    }
    const stateNode = $('#share-state');
    if (stateNode) {
      stateNode.dataset.token = record.token;
      stateNode.dataset.locked = record.locked ? '1' : '';
      stateNode.textContent = shareStateText(record, null);
    }
    paintShareList();
    checkShareLive(record);
  }

  function removeShare(token) {
    const list = loadShares().filter((r) => r.token !== token);
    saveShares(list);
    const stateNode = $('#share-state');
    if (stateNode && stateNode.dataset.token === token) {
      const panel = $('#share-panel');
      if (panel) panel.hidden = true;
    }
    paintShareList();
  }

  function showShareByToken(token) {
    const record = loadShares().find((r) => r.token === token);
    if (record) paintShare(record);
  }

  function currentShare() {
    const stateNode = $('#share-state');
    const token = stateNode && stateNode.dataset.token;
    return token ? loadShares().find((r) => r.token === token) || null : null;
  }

  async function copyShareUrl() {
    const record = currentShare();
    if (!record) return;
    const ok = await copyText(record.url);
    toast(ok ? '나눔 주소를 복사했습니다.' : '복사하지 못했습니다. 주소를 길게 눌러 복사해 주세요.');
  }

  function saveShareQr() {
    const record = currentShare();
    const qr = $('#share-qr');
    if (!record || !qr || !qr.src) { toast('QR 그림이 없습니다.'); return; }
    const mime = (String(qr.src).match(/^data:([^;]+);/) || [])[1] || 'image/png';
    const ext = mime === 'image/jpeg' ? 'jpg' : (mime === 'image/gif' ? 'gif' : (mime === 'image/webp' ? 'webp' : 'png'));
    const bin = atob(String(qr.src).split(',')[1] || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const label = record.scope ? '인명부_나눔_' + record.scope : '인명부_나눔_전체';
    downloadBytes(label.replace(/[\\/:*?"<>|]/g, '') + '_QR.' + ext, bytes, mime);
    toast('QR 그림을 저장했습니다.');
  }

  async function deleteShare() {
    const record = currentShare();
    if (!record) return;
    const ok = await confirmDialog({
      title: '나눔 주소 지우기',
      message: '이 나눔 주소를 목록에서 지웁니다. 이미 주소에 파일이 올라가 있으면 그 파일은 에스더가 내려 드립니다.',
      okLabel: '지우기'
    });
    if (!ok) return;
    removeShare(record.token);
    toast('나눔 주소를 지웠습니다.');
  }

  async function buildDistributionHtml(seed, sealed) {
    if (isSingleFile()) {
      const base = selfHtml();
      return sealed ? injectSealed(base, sealed) : injectState(base, seed);
    }
    let html = '';
    try {
      const res = await fetch(new URL('dist-template.html', window.location.href).href, { cache: 'no-store' });
      if (res.ok) html = await res.text();
    } catch (_) { html = ''; }
    if (!html) {
      throw new Error('배포용 바탕 파일을 받지 못했습니다. 인터넷 연결을 확인한 뒤 다시 눌러 주세요.');
    }
    return sealed ? injectSealed(html, sealed) : injectState(html, seed);
  }

  async function exportDistribution() {
    const button = $('#dist-build');
    const note = $('#dist-note-text');
    if (!button) return;
    const scope = ($('#dist-scope') && $('#dist-scope').value) || '';
    const pwInput = $('#dist-pw');
    const openPw = (pwInput && pwInput.value ? pwInput.value : '').trim();
    const original = button.textContent;
    button.disabled = true;
    button.textContent = '만드는 중…';
    if (note) note.textContent = '지금 명단과 사진을 파일에 담는 중입니다. 잠시만 기다려 주세요.';
    try {
      if (openPw && openPw.length < 4) {
        throw new Error('여는 비밀번호는 4자 이상으로 정해 주세요. 비워 두면 잠금이 없습니다.');
      }
      const seed = exportSeed(scope);
      if (!seed.members.length) throw new Error('내보낼 회원이 없습니다.');
      const sealed = openPw ? await sealSeed(seed, openPw) : null;
      const html = await buildDistributionHtml(seed, sealed);
      const safePresbytery = String(org().presbytery || '노회').replace(/[\\/:*?"<>|]/g, '');
      const safeSachal = String(scope || '').replace(/[\\/:*?"<>|]/g, '');
      const fileName = `${safePresbytery}_인명부${safeSachal ? '_' + safeSachal : ''}_배포용.html`;
      downloadText(fileName, html, 'text/html;charset=utf-8');
      const mb = (new TextEncoder().encode(html).length / 1048576).toFixed(1);
      if (note) {
        note.textContent = `파일을 저장했습니다 (${seed.members.length}명 · 교회 ${seed.churches.length}곳 · ${mb}MB). `
          + (sealed ? '여는 비밀번호를 걸었습니다 — 받은 사람은 파일을 처음 열 때 그 비밀번호를 한 번 넣습니다. '
            : '이 파일은 잠금 없이 명단이 들어 있으니 시찰원에게만 주세요. ')
          + '받은 사람은 크롬·엣지·사파리로 열면 됩니다.';
      }

      const record = {
        token: newShareToken(),
        scope,
        count: seed.members.length,
        locked: !!sealed,
        createdAt: new Date().toISOString()
      };
      record.url = SHARE_BASE + record.token + '/';
      const list = loadShares().filter((r) => (r.scope || '') !== scope);
      list.unshift(record);
      saveShares(list);
      if (pwInput) pwInput.value = '';
      paintShare(record);
      toast('배포용 파일과 나눔 주소를 만들었습니다.');
    } catch (err) {
      if (note) note.textContent = err.message || '배포용 파일을 만들지 못했습니다.';
      toast(err.message || '배포용 파일을 만들지 못했습니다.', 4200);
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  }

  /* ── 탭 ────────────────────────────────────────── */

  function selectTab(name) {
    $$('.tab').forEach((tab) => {
      const on = tab.dataset.tab === name;
      tab.classList.toggle('is-on', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    TABS.forEach((key) => { $(`#tab-${key}`).hidden = key !== name; });
    if (name === 'data') { updateMetaNote(); renderPublishCard(); paintShareList(); }
    if (name !== 'data') { const pw = $('#pub-open-pw'); if (pw) pw.value = ''; }
    if (name === 'settings') fillSettings();
    if (name === 'texts') fillTexts();
    if (name === 'churches') renderChurches();
    if (name === 'sachal') fillSachal();
  }

  /* ── 붙이기 ─────────────────────────────────────── */

  function bind() {
    $('#login-form').addEventListener('submit', submitLogin);
    $('#login-id').addEventListener('input', updateLoginButton);
    $('#login-pw').addEventListener('input', updateLoginButton);
    $('#login-back').addEventListener('click', closeToDirectory);
    $('#login-forgot')?.addEventListener('click', openCredGate);
    $('#cred-gate-back')?.addEventListener('click', () => showLogin());
    $('#cred-gate-form')?.addEventListener('submit', submitCredGate);
    $('#reset-admin-pw')?.addEventListener('click', resetAdminPassword);
    $('#texts-form')?.addEventListener('submit', submitTexts);
    $('#sachal-form')?.addEventListener('submit', submitSachal);
    $('#sachal-add')?.addEventListener('click', () => {
      if (sachalDraft.length >= 40) { toast('시찰은 40개까지 넣을 수 있습니다.'); return; }
      sachalDraft.push({ orig: '', name: '' });
      renderSachalEditor();
      fillSachalSummary();
      const rows = $$('#sachal-editor .sachal-row');
      const last = rows[rows.length - 1];
      const input = last && last.querySelector('.sachal-name');
      if (input) input.focus();
    });
    $('#dist-build')?.addEventListener('click', exportDistribution);
    $('#share-copy')?.addEventListener('click', copyShareUrl);
    $('#share-qr-save')?.addEventListener('click', saveShareQr);
    $('#share-delete')?.addEventListener('click', deleteShare);
    $('#share-list')?.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-share-act]');
      if (!btn) return;
      const li = btn.closest('li[data-token]');
      const token = li && li.dataset.token;
      if (!token) return;
      if (btn.dataset.shareAct === 'show') showShareByToken(token);
      if (btn.dataset.shareAct === 'del') {
        confirmDialog({
          title: '나눔 주소 지우기',
          message: '이 나눔 주소를 목록에서 지웁니다. 이미 주소에 파일이 올라가 있으면 그 파일은 에스더가 내려 드립니다.',
          okLabel: '지우기'
        }).then((ok) => { if (ok) { removeShare(token); toast('나눔 주소를 지웠습니다.'); } });
      }
    });
    $('#member-pass-form')?.addEventListener('submit', submitMemberPassword);
    $('#officers-add')?.addEventListener('click', () => {
      officersDraft.push({ role: '', name: '' });
      renderListEditor('#officers-editor', officersDraft);
    });
    $('#education-add')?.addEventListener('click', () => {
      educationDraft.push({ role: '', name: '' });
      renderListEditor('#education-editor', educationDraft);
    });
    $('#newpw-form').addEventListener('submit', submitNewPassword);
    $('#newpw-back').addEventListener('click', () => { pendingAdmin = null; showLogin(); });
    $('#reset-member-pw')?.addEventListener('click', resetMemberPassword);

    $('#admin-logout').addEventListener('click', logout);
    $('#admin-to-directory').addEventListener('click', () => ctx.showDirectory());

    $$('.tab').forEach((tab) => {
      tab.addEventListener('click', () => selectTab(tab.dataset.tab));
    });

    const adminSearch = debounce(() => { adminQuery = $('#admin-q').value; renderMembers(); }, 120);
    $('#admin-q').addEventListener('input', adminSearch);
    $('#filter-rank').addEventListener('change', (e) => { adminFilters.rank = e.target.value; renderMembers(); });
    $('#filter-church').addEventListener('change', (e) => { adminFilters.church = e.target.value; renderMembers(); });
    $('#filter-position').addEventListener('change', (e) => { adminFilters.position = e.target.value; renderMembers(); });
    $('#filter-reset').addEventListener('click', () => {
      adminQuery = '';
      adminFilters = { rank: '', church: '', position: '' };
      $('#admin-q').value = '';
      renderMembers();
    });

    $('#admin-add').addEventListener('click', () => openForm(null));

    $('#admin-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const row = btn.closest('.admin-row');
      const member = state.members.find((m) => m.id === row.dataset.id);
      if (!member) return;
      if (btn.dataset.act === 'edit') openForm(member);
      if (btn.dataset.act === 'del') removeMember(member);
    });

    // 인명 폼
    $('#form-close').addEventListener('click', closeForm);
    $('#form-cancel').addEventListener('click', closeForm);
    $('#form-layer').addEventListener('click', (e) => { if (e.target === $('#form-layer')) closeForm(); });
    $('#member-form').addEventListener('submit', submitForm);
    $('#form-photo-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        pendingPhoto = await pickImage(file, { maxW: 720, maxH: 720, quality: 0.82, minLongSide: 480, label: '회원 사진' });
        setFormPhoto('photo');
      } catch (err) { toast(err.message || '사진을 읽지 못했습니다.'); }
      e.target.value = '';
    });
    $('#form-photo-clear').addEventListener('click', () => { pendingPhoto = ''; setFormPhoto('photo'); });
    $('#form-bg-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        pendingBackground = await pickImage(file, { maxW: 1600, maxH: 1600, quality: 0.8, minLongSide: 900, label: '배경 사진' });
        setFormPhoto('background');
      } catch (err) { toast(err.message || '배경 사진을 읽지 못했습니다.'); }
      e.target.value = '';
    });
    $('#form-bg-clear').addEventListener('click', () => { pendingBackground = ''; setFormPhoto('background'); });

    // 엑셀 등록
    $('#template-xlsx').addEventListener('click', downloadTemplateXlsx);
    $('#template-csv').addEventListener('click', downloadTemplateCsv);
    $('#excel-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      $('#excel-file-label').textContent = file.name;
      handleExcelFile(file);
    });
    $('#excel-apply').addEventListener('click', applyExcel);
    $('#excel-cancel').addEventListener('click', () => {
      excelPreview = null;
      $('#excel-result').hidden = true;
    });
    const pasteArea = $('#paste-area');
    if (pasteArea) {
      $('#paste-preview')?.addEventListener('click', () => {
        const text = pasteArea.value;
        if (!text.trim()) { toast('붙여넣은 내용이 없습니다.'); return; }
        const rows = parseTable(text).map((cells, i) => ({ cells, line: i + 1 }));
        excelPreview = buildExcelPreview(rows);
        renderExcelPreview();
      });
      $('#paste-clear')?.addEventListener('click', () => { pasteArea.value = ''; });
    }

    // 교회
    $('#church-add').addEventListener('click', () => openChurch(null));
    $('#church-q').addEventListener('input', debounce((e) => { churchQuery = e.target.value; renderChurches(); }, 120));
    $('#church-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const row = btn.closest('.admin-row');
      const church = state.churches.find((c) => c.id === row.dataset.id);
      if (!church) return;
      if (btn.dataset.act === 'edit-church') openChurch(church);
      if (btn.dataset.act === 'del-church') removeChurch(church);
    });
    $('#church-form').addEventListener('submit', submitChurch);
    $('#church-photo-file')?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        pendingChurchPhoto = await pickImage(file, { maxW: 1600, maxH: 1600, quality: 0.82, minLongSide: 900, label: '교회 사진' });
        setChurchPhoto();
      } catch (err) { toast(err.message || '교회 사진을 읽지 못했습니다.'); }
      e.target.value = '';
    });
    $('#church-photo-clear')?.addEventListener('click', () => { pendingChurchPhoto = ''; setChurchPhoto(); });
    $('#church-close').addEventListener('click', closeChurch);
    $('#church-cancel').addEventListener('click', closeChurch);
    $('#church-layer').addEventListener('click', (e) => { if (e.target === $('#church-layer')) closeChurch(); });

    // 자료 관리
    $('#check-run').addEventListener('click', runCheck);
    $('#publish-build').addEventListener('click', makePublishLink);
    $('#pub-locked-copy')?.addEventListener('click', () => copyAddress(memberAddress()));
    $('#pub-locked-share')?.addEventListener('click', () => shareAddress(memberAddress()));
    $('#pub-locked-qr')?.addEventListener('click', openPublishQr);
    $('#pub-open-copy')?.addEventListener('click', async () => {
      const link = openLinkFromField();
      if (link) await copyAddress(link, '비밀번호가 들어간 주소를 복사했습니다. 받은 사람이 다시 넘기면 그 사람도 열 수 있습니다.');
    });
    $('#pub-open-share')?.addEventListener('click', async () => {
      const link = openLinkFromField();
      if (link) await shareAddress(link);
    });
    $('#pub-qr-close')?.addEventListener('click', closePublishQr);
    $('#pub-qr-print')?.addEventListener('click', printPublishQr);
    $('#pub-qr-layer')?.addEventListener('click', (e) => { if (e.target === $('#pub-qr-layer')) closePublishQr(); });
    $('#publish-copy').addEventListener('click', async () => {
      const link = $('#publish-link').dataset.href || $('#publish-link').textContent;
      const ok = await copyText(link);
      toast(ok ? '링크를 복사했습니다. 문자나 카카오톡에 붙여넣어 보내세요.' : '복사하지 못했습니다.');
    });
    $('#publish-share').addEventListener('click', async () => {
      const link = $('#publish-link').dataset.href || $('#publish-link').textContent;
      if (navigator.share) {
        try { await navigator.share({ title: `${org().presbytery || '노회'} 인명부`, url: link }); return; } catch { /* 취소 */ }
      }
      const ok = await copyText(link);
      toast(ok ? '링크를 복사했습니다. 문자나 카카오톡에 붙여넣어 보내세요.' : '복사하지 못했습니다.');
    });
    $('#offline-build').addEventListener('click', buildOffline);
    $('#release-json').addEventListener('click', exportReleaseJson);
    $('#backup-build').addEventListener('click', buildBackup);
    $('#backup-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      $('#backup-file-label').textContent = file.name;
      restoreFromFile(file);
    });
    $('#export-csv').addEventListener('click', exportCsv);
    $('#reset-local')?.addEventListener('click', resetLocal);
    $('#danger-word').addEventListener('input', (e) => {
      $('#delete-all').disabled = e.target.value.trim() !== '삭제';
    });
    $('#delete-all').addEventListener('click', deleteAll);

    // 설정
    $('#brand-form').addEventListener('submit', submitSettings);
    $('#officer-pw-form')?.addEventListener('submit', submitOfficerPass);
    $('#officer-list-save')?.addEventListener('click', saveOfficerList);
    $('#officer-search')?.addEventListener('input', renderOfficerAdmin);
    $('#officer-admin-list')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-id]');
      if (!btn || officerIdsDraft == null) return;
      const id = btn.dataset.id;
      if (officerIdsDraft.has(id)) officerIdsDraft.delete(id); else officerIdsDraft.add(id);
      renderOfficerAdmin();
    });
    $('#brand-reset').addEventListener('click', resetSettings);
    $('#cred-form').addEventListener('submit', changeCredential);
    $$('#font-size button').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedFont = btn.dataset.size;
        $$('#font-size button').forEach((b) => b.classList.toggle('is-on', b === btn));
        ctx.applyFontScale(selectedFont);
      });
    });
    $('#logo-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        if (file.type && !/^image\//.test(file.type)) throw new Error('로고는 PNG·JPG·SVG 같은 그림 파일만 넣을 수 있습니다.');
        if (file.size > 10 * 1024 * 1024) throw new Error('로고 파일이 너무 큽니다(10MB 초과).');
        pendingLogo = await readLogoFile(file);
        renderLogoPreview(pendingLogo);
      } catch (err) { toast(err.message || '로고를 읽지 못했습니다.'); }
      e.target.value = '';
    });
    $('#logo-reset').addEventListener('click', () => { pendingLogo = ''; renderLogoPreview(''); toast('저장을 누르면 기본 로고로 돌아갑니다.'); });
    $('#hero-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        pendingHero = await pickImage(file, { maxW: 1600, maxH: 1600, quality: 0.82, minLongSide: 900, label: '단체 사진' });
        renderHeroPreview(pendingHero);
      } catch (err) { toast(err.message || '사진을 읽지 못했습니다.'); }
      e.target.value = '';
    });
    $('#hero-reset').addEventListener('click', () => { pendingHero = ''; renderHeroPreview(''); toast('저장을 누르면 단체 사진이 빠집니다.'); });
    $('#copy-code').addEventListener('click', async () => {
      const ok = await copyText(tenant() ? state.code : '');
      toast(ok ? '노회 코드를 복사했습니다.' : '복사하지 못했습니다.');
    });
  }

  return {
    bind,
    open,
    showPanel,
    openForm,
    remove: removeMember,
    refreshMeta(meta) { state.metaInfo = meta; updateMetaNote(); }
  };
}
