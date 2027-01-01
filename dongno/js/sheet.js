/**
 * sheet.js — 인명부 서버(구글 Apps Script 웹앱)와 이야기한다.
 *
 *   · 명단은 서버에서만 나온다. 공개 파일에는 명단도 암호문도 없다.
 *   · 회원은 로그인(비밀번호)으로 세션을 받고, 그 세션으로만 명단을 받는다.
 *   · 관리자는 따로 로그인해 관리자 세션을 받는다(회원 세션으로는 관리자 요청이 안 된다).
 *
 * 주소는 앱이 찾아가야 해서 코드에 있다. 다만 그 주소만으로는 아무 자료도 나오지 않는다
 * (비밀번호·세션을 서버가 확인한 뒤에만 응답한다). 접근 토큰은 쓰지 않는다.
 */

const ENDPOINT = [
  'https://script.google.com/macros/s/',
  'AKfycbym6y3V9YEfJb-J5jKAfqvTmF8jChqq5WeDZ_oVZwEQo9XwoA3rBkzf-WZ5ZyePZOSp',
  '/exec'
].join('');

const CACHE_KEY = 'gd_sheet_cache_v2';
const SESSION_KEY = 'gd_member_session_v2';

export function endpoint() {
  return ENDPOINT;
}

export function configured() {
  return !!ENDPOINT;
}

/* ── 서버 호출 ───────────────────────────────────── */

async function call(body, timeout = 25000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: controller ? controller.signal : undefined
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (err) {
      throw new Error('서버 응답을 읽지 못했습니다.');
    }
    return data || {};
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ── 회원 ─────────────────────────────────────────── */

export async function memberLogin(password) {
  return call({ action: 'login', pw: String(password || '') });
}

export async function memberChange(password, next) {
  return call({ action: 'member-change', pw: String(password || ''), next: String(next || '') });
}

export async function memberSet(sid, current, next) {
  return call({ action: 'member-set', sid: sid || '', current: String(current || ''), next: String(next || '') });
}

/** 앱의 [시트에서 새로고침] — 지금 세션으로 최신 명단을 다시 받는다. */
export async function fetchSheet() {
  const session = loadSession();
  if (!session || !session.sid) throw new Error('로그인이 필요합니다.');
  const res = await fetchData(session.sid);
  if (res.ok !== true) {
    throw new Error(res.error === 'session-expired' ? '다시 로그인해 주세요.' : (res.error || '명단을 받지 못했습니다.'));
  }
  if (res.data) saveCache(res.data);
  return res.data;
}

export async function fetchData(sid) {
  return call({ action: 'data', sid: sid || '' });
}

export async function logout(sid) {
  try { return await call({ action: 'logout', sid: sid || '' }, 8000); } catch (err) { return { ok: false }; }
}

/* ── 관리자 ───────────────────────────────────────── */

export async function adminLogin(id, password) {
  return call({ action: 'admin-login', id: String(id || ''), pw: String(password || '') });
}

export async function adminChange(aid, current, next, newId, currentId) {
  const body = { action: 'admin-change', aid: aid || '', current: String(current || ''), next: String(next || '') };
  if (newId != null && String(newId).trim() !== '') body.newId = String(newId).trim();
  if (currentId != null && String(currentId).trim() !== '') body.currentId = String(currentId).trim();
  return call(body);
}

/** 관리자 비밀번호만 초기값(0000)으로 되돌린다(아이디 유지 · 관리자/마스터 세션 필요). */
export async function adminResetPassword(aid) {
  return call({ action: 'admin-reset-password', aid: aid || '' });
}

/** 관리자 세션으로 회원 모두가 쓰는 비밀번호를 새로 정한다(지금 비밀번호를 몰라도 된다). */
export async function adminMemberPassword(aid, next) {
  return call({ action: 'admin-member-pw', aid: aid || '', next: String(next || '') });
}

/* 관리자 자격(aid)은 탭을 닫으면 사라지는 sessionStorage 말고 localStorage에도 둔다 —
   앱을 껐다 켜도 관리자 화면이 다시 묻지 않고 열리도록. 쿠키에도 한 벌 적어 둔다. */
const ADMIN_AID_KEY = 'gd_admin_aid';
const ADMIN_ID_KEY = 'gd_admin_id';
const ADMIN_AID_COOKIE = 'gd_dn_admin_aid';

function readAidCookie() {
  try {
    const parts = (document.cookie || '').split(';');
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i].trim();
      if (part.indexOf(ADMIN_AID_COOKIE + '=') === 0) return decodeURIComponent(part.slice(ADMIN_AID_COOKIE.length + 1));
    }
  } catch (err) { /* 무시 */ }
  return '';
}

export function adminProof() {
  try {
    const saved = localStorage.getItem(ADMIN_AID_KEY);
    if (saved) return saved;
  } catch (err) { /* 무시 */ }
  try {
    const inTab = sessionStorage.getItem(ADMIN_AID_KEY);
    if (inTab) return inTab;
  } catch (err) { /* 무시 */ }
  return readAidCookie();
}

export function rememberAdmin(aid, id) {
  try {
    if (aid) localStorage.setItem(ADMIN_AID_KEY, aid);
    if (id) localStorage.setItem(ADMIN_ID_KEY, id);
  } catch (err) { /* 무시 */ }
  try {
    if (aid) sessionStorage.setItem(ADMIN_AID_KEY, aid);
    if (id) sessionStorage.setItem(ADMIN_ID_KEY, id);
  } catch (err) { /* 무시 */ }
  try {
    if (aid) {
      document.cookie = ADMIN_AID_COOKIE + '=' + encodeURIComponent(aid)
        + '; Path=/; Max-Age=' + (24 * 30 * 3600) + '; SameSite=Lax; Secure';
    }
  } catch (err) { /* 무시 */ }
}

export function forgetAdmin() {
  try {
    localStorage.removeItem(ADMIN_AID_KEY);
    localStorage.removeItem(ADMIN_ID_KEY);
  } catch (err) { /* 무시 */ }
  try {
    sessionStorage.removeItem(ADMIN_AID_KEY);
    sessionStorage.removeItem(ADMIN_ID_KEY);
  } catch (err) { /* 무시 */ }
  try {
    document.cookie = ADMIN_AID_COOKIE + '=; Path=/; Max-Age=0; SameSite=Lax; Secure';
  } catch (err) { /* 무시 */ }
}

export async function saveMember(member) {
  const aid = adminProof();
  if (!aid) throw new Error('관리자로 다시 로그인해 주세요.');
  const payload = { id: member.id || '' };
  WRITABLE.forEach((key) => { if (member[key] != null) payload[key] = String(member[key]); });
  const data = await call({ action: 'save-member', aid, member: payload });
  if (!data || data.ok !== true) {
    throw new Error(data && data.error === 'admin-unauthorized'
      ? '관리자임을 확인하지 못했습니다. 다시 로그인해 주세요.'
      : (data && data.error) || '시트에 저장하지 못했습니다.');
  }
  return data;
}

export async function resetMemberPassword() {
  const aid = adminProof();
  if (!aid) throw new Error('관리자로 다시 로그인해 주세요.');
  const data = await call({ action: 'reset-member', aid });
  if (!data || data.ok !== true) throw new Error((data && data.error) || '되돌리지 못했습니다.');
  return data;
}

/* ── 임원 게시판 (비밀번호·임원 명단) ─────────────── */

/** 서버에 아직 새 action이 올라가지 않은 상태인지 — 이때는 앱 기본값으로 연다. */
export function isUnknownAction(res) {
  const msg = String((res && res.error) || '');
  return /알 수 없는|unknown/i.test(msg);
}

/** 임원 게시판 비밀번호 확인 — 해시(hex)를 보내 서버가 맞는지 답한다. */
export async function officerPassCheck(hash) {
  return call({ action: 'officer-pass-check', hash: String(hash || '') });
}

/** 관리자만: 임원 게시판 비밀번호 해시를 바꿔 저장한다. */
export async function officerPassSet(aid, hash) {
  return call({ action: 'officer-pass-set', aid: aid || '', hash: String(hash || '') });
}

/** 임원 명단(회원 id 배열) — 게시판 안 목록 표시용. */
export async function officerIds() {
  return call({ action: 'officer-ids' });
}

/** 관리자만: 임원 명단(회원 id 배열)을 저장한다. */
export async function officerIdsSet(aid, ids) {
  return call({ action: 'officer-ids-set', aid: aid || '', ids: (ids || []) });
}

/* ── 기기에 남기는 것 ─────────────────────────────── */

export function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

export function saveSession(session) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (err) { /* 무시 */ }
}

export function clearSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch (err) { /* 무시 */ }
}

export function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

export function saveCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }));
  } catch (err) {
    /* 기기 저장이 꽉 차면 그냥 넘어간다 — 화면은 이미 받은 자료로 그린다 */
  }
}

/* ── 합치기 — 서버가 기준, 사진은 따로 받은 묶음에서 잇는다 ── */

export function mergeSeed(seed, data) {
  const base = seed || {};
  const org = base.org || {};
  const sheetOrg = (data && data.org) || {};
  const oldMembers = base.members || [];
  const oldChurches = base.churches || [];

  const byId = new Map();
  const byNameChurch = new Map();
  oldMembers.forEach((m) => {
    if (m.id) byId.set(m.id, m);
    byNameChurch.set(`${m.name || ''}|${m.church || ''}`, m);
  });

  const members = ((data && data.members) || []).map((m, index) => {
    const old = byId.get(m.id) || byNameChurch.get(`${m.name || ''}|${m.church || ''}`) || {};
    return {
      ...old,
      ...m,
      no: Number(m.no) || index + 1,
      tenantId: old.tenantId || (oldMembers[0] && oldMembers[0].tenantId) || org.orgId || base.orgId || '',
      photo: old.photo || '',
      background: old.background || '',
      consent: old.consent,
      visibility: old.visibility || '회원전용'
    };
  });

  const oldChurchById = new Map();
  oldChurches.forEach((c) => { if (c.id) oldChurchById.set(c.id, c); });
  const churches = ((data && data.churches) || []).map((c, index) => {
    const old = oldChurchById.get(c.id) || oldChurches.find((x) => x.name === c.name) || {};
    return { ...old, ...c, id: c.id || old.id || `sheet-${index + 1}`, photo: old.photo || '' };
  });

  const sachals = (sheetOrg.sachals && sheetOrg.sachals.length)
    ? sheetOrg.sachals
    : Array.from(new Set(members.map((m) => m.sachal).filter(Boolean)));

  return {
    orgId: base.orgId || 'gd7f3k',
    updatedAt: (data && data.updatedAt) || new Date().toISOString(),
    org: {
      ...org,
      denomination: sheetOrg.denomination || org.denomination,
      presbytery: sheetOrg.presbytery || org.presbytery,
      title: sheetOrg.title || org.title,
      term: sheetOrg.term || org.term,
      asOf: sheetOrg.asOf || org.asOf,
      privacyNote: sheetOrg.privacyNote || org.privacyNote,
      contactNote: sheetOrg.contactNote || org.contactNote,
      adminLabel: sheetOrg.adminLabel || org.adminLabel,
      adminPhone: sheetOrg.adminPhone || org.adminPhone,
      sachals,
      officers: (data && data.officers && data.officers.length) ? data.officers : org.officers
    },
    members,
    churches
  };
}

/* ── 사진 묶음(photos.bin) 풀기 ───────────────────── */

function hexBytes(hex) {
  const clean = String(hex || '').trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}

export async function decryptPhotos(buffer, photoKey) {
  if (!buffer || !photoKey) return null;
  const iv = new Uint8Array(buffer.slice(0, 12));
  const body = new Uint8Array(buffer.slice(12));
  const key = await crypto.subtle.importKey('raw', hexBytes(photoKey), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, body);
  return JSON.parse(new TextDecoder().decode(plain));
}

/** 사진 묶음을 자료에 붙인다. 자료 객체를 그 자리에서 고친다(화면은 다시 그리면 된다). */
export function attachPhotos(seed, bundle) {
  if (!seed || !bundle) return seed;
  const members = bundle.members || {};
  (seed.members || []).forEach((m) => {
    const hit = members[m.id] || members[`${m.name || ''}|${m.church || ''}`];
    if (hit) {
      if (hit.photo) m.photo = hit.photo;
      if (hit.background) m.background = hit.background;
    }
  });
  (seed.churches || []).forEach((c) => {
    const hit = (bundle.churches || {})[c.id];
    if (hit && hit.photo) c.photo = hit.photo;
  });
  if (bundle.org && bundle.org.heroPhoto) seed.org.heroPhoto = bundle.org.heroPhoto;
  return seed;
}

const WRITABLE = ['name', 'rank', 'position', 'sachal', 'church', 'churchRole', 'mobile', 'phone',
  'email', 'address', 'birth', 'school', 'degree', 'ordinationDate', 'evangelistExamDate',
  'licentiateExamDate', 'denominationJoinDate', 'joinedDate', 'status', 'note'];
