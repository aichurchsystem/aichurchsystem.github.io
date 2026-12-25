/**
 * sheet.js — 구글 시트(Apps Script 웹앱)와 자료를 주고받는다.
 *
 *   · 읽기: 앱을 열 때·[시트에서 새로고침]을 누를 때 GET 으로 최신 명단을 받는다.
 *   · 쓰기: 관리자가 앱에서 회원을 고치면 POST 로 시트의 그 줄에 쓴다(관리자만).
 *   · 받은 자료는 기기에 남겨 두어 인터넷이 없을 때 마지막 자료로 연다.
 *
 * 연결 정보(window.__SHEET__ = {url, token})는 배포본 index.html 에 들어 있다.
 * 값이 없으면(오프라인 단일 파일 등) 이 모듈은 아무 일도 하지 않는다.
 */

const CONFIG = (typeof window !== 'undefined' && window.__SHEET__) || null;
const CACHE_KEY = 'gd_sheet_cache_v1';

export function configured() {
  return !!(CONFIG && CONFIG.url && CONFIG.token);
}

export function sheetUrl() {
  return CONFIG ? CONFIG.url : '';
}

/* ── 받기 ─────────────────────────────────────────── */

export async function fetchSheet(timeout = 15000) {
  if (!configured()) throw new Error('시트 연결 정보가 없습니다.');
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
  try {
    const url = `${CONFIG.url}?token=${encodeURIComponent(CONFIG.token)}&t=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined });
    const data = await res.json();
    if (!data || data.ok !== true) throw new Error((data && data.error) || '시트 응답이 올바르지 않습니다.');
    /* 2026-12-26 — 서버가 열쇠를 요구하게 바뀜(ok:true, auth:'required').
       명단이 없는 응답으로 덮어쓰지 않도록 시트 자료로 보지 않는다(내장 명단을 그대로 쓴다). */
    if (data.auth === 'required' || !Array.isArray(data.members)) throw new Error('시트 응답에 명단이 없습니다.');
    return data;
  } finally {
    if (timer) clearTimeout(timer);
  }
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
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch (err) {
    /* 기기 저장이 꽉 차면 그냥 넘어간다 — 화면은 이미 받은 자료로 그린다 */
  }
}

/* ── 합치기 — 시트가 기준, 사진은 내장 자료에서 잇는다 ── */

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
      tenantId: old.tenantId || (oldMembers[0] && oldMembers[0].tenantId) || org.orgId || '',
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

/* ── 보내기 — 관리자만 ─────────────────────────────── */

const WRITABLE = ['name', 'rank', 'position', 'sachal', 'church', 'churchRole', 'mobile', 'phone',
  'email', 'address', 'birth', 'school', 'degree', 'ordinationDate', 'evangelistExamDate',
  'licentiateExamDate', 'denominationJoinDate', 'joinedDate', 'status', 'note'];

export function adminProof() {
  try {
    const id = sessionStorage.getItem('gd_admin_id') || '';
    const pw = sessionStorage.getItem('gd_admin_pw') || '';
    return id && pw ? { id: id, pw: pw } : null;
  } catch (err) {
    return null;
  }
}

export function rememberAdmin(id, pw) {
  try {
    sessionStorage.setItem('gd_admin_id', id);
    sessionStorage.setItem('gd_admin_pw', pw);
  } catch (err) {
    /* 무시 */
  }
}

export function forgetAdmin() {
  try {
    sessionStorage.removeItem('gd_admin_pw');
    sessionStorage.removeItem('gd_admin_id');
  } catch (err) {
    /* 무시 */
  }
}

export async function saveMember(member, timeout = 15000) {
  if (!configured()) throw new Error('시트 연결 정보가 없습니다.');
  const admin = adminProof();
  if (!admin) throw new Error('관리자로 다시 로그인해 주세요.');
  const payload = { id: member.id || '' };
  WRITABLE.forEach((key) => { if (member[key] != null) payload[key] = String(member[key]); });

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
  try {
    const res = await fetch(CONFIG.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: CONFIG.token, action: 'save-member', admin, member: payload }),
      signal: controller ? controller.signal : undefined
    });
    const data = await res.json();
    if (!data || data.ok !== true) {
      throw new Error(data && data.error === 'admin-unauthorized'
        ? '시트가 관리자임을 확인하지 못했습니다.'
        : (data && data.error) || '시트에 저장하지 못했습니다.');
    }
    return data;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function changeAdmin(next) {
  if (!configured()) throw new Error('시트 연결 정보가 없습니다.');
  const admin = adminProof();
  if (!admin) throw new Error('관리자로 다시 로그인해 주세요.');
  const res = await fetch(CONFIG.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: CONFIG.token, action: 'change-admin', admin, next })
  });
  const data = await res.json();
  if (!data || data.ok !== true) throw new Error((data && data.error) || '시트에 저장하지 못했습니다.');
  return data;
}
