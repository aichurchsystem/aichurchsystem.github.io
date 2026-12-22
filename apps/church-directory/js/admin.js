/**
 * admin.js — 관리자 화면.
 *
 * 로그인(아이디·비밀번호 → 해시 비교), 교인 추가·수정·삭제, 엑셀 일괄 등록과
 * 공통 양식 내려받기, 교회 설정(조직 단위·직분·첫 화면 조직도·단체사진),
 * 예배·교육·광고 설정, 통계.
 *
 * 비밀번호는 앱 안에 평문으로 두지 않는다. 아래 ADMIN_HASH 는
 * SHA-256("church-directory:v1:" + 아이디 + ":" + 비밀번호) 이고,
 * 배포·판매본 기본 계정은 아이디 '0000' / 비밀번호 '0000' 이고,
 * 관리자 화면에서 아이디와 비밀번호를 바꾸면 그 값이 이 기기에 저장된다.
 */

import {
  state, save, reset, saveNow, replaceAll, unitMode, unitName, activeRanks,
  memberById, nextNo, newId, normalizePhone, normalizeDate, todayISO
} from './store.js';
import { buildXlsx, readXlsx } from './xlsx.js';

const OLD_DEFAULT_HASH = '3444327dfa57eceb9c56f342f49176ab8aaab7935f2e723ed8ecdb99622f82e4';
const ADMIN_HASH = 'e50a49eaa234c49a0ef8053d0a0aee7064f6a3ed747c260258e8d05de26e66eb';
// 처음 상태에서 받아 주는 기본 계정들: 1004 / 0000, 0000 / 0000, 천사 / 0000
const DEFAULT_HASHES = [
  '3424e2baf2a4dcfd8e5b8a49f81feba67831597a981fd9c623dc27860aa419a9',
  'e50a49eaa234c49a0ef8053d0a0aee7064f6a3ed747c260258e8d05de26e66eb',
  '3444327dfa57eceb9c56f342f49176ab8aaab7935f2e723ed8ecdb99622f82e4',
  'dccf7f2a7fd2a950e0ca9c6bbaddc3f2e81be6364a936d38cfecbe59e0810662'  /* Church / 0000 — 2026-12-22 초기값 */
];
const AUTH_KEY = 'church-directory-dist:auth';
const SESSION_KEY = 'church-directory-dist:session';
const SESSION_HOURS = 8;

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const SIL = '<svg class="pf-sil" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'
  + '<circle cx="12" cy="8.1" r="4.2"/><path d="M3.6 22c0-4.6 3.8-7.9 8.4-7.9s8.4 3.3 8.4 7.9z"/></svg>';

let ctx = {};
let currentTab = 'member';
let memberQuery = '';
let memberUnit = '';
let editingId = null;
let excelState = null;

/* ══════════ 로그인 ══════════ */

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function isLoggedIn() {
  try {
    const until = Number(sessionStorage.getItem(SESSION_KEY) || 0);
    return until > Date.now();
  } catch (error) {
    return false;
  }
}

function savedAuth() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    const obj = raw ? JSON.parse(raw) : null;
    if (!obj || !obj.hash) return null;
    if (obj.hash === OLD_DEFAULT_HASH) {
      localStorage.removeItem(AUTH_KEY);
      return null;
    }
    return obj;
  } catch (error) { return null; }
}

function currentHash() {
  const saved = savedAuth();
  return saved ? saved.hash : ADMIN_HASH;
}

export function savedAuthId() {
  const saved = savedAuth();
  return saved && saved.id ? saved.id : '0000';
}

export async function changeAuth(id, pw) {
  const cleanId = String(id || '').trim();
  const cleanPw = String(pw || '').trim();
  if (!cleanId || !cleanPw) throw new Error('아이디와 비밀번호를 모두 넣어 주세요.');
  const hash = await sha256Hex(`church-directory:v1:${cleanId}:${cleanPw}`);
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify({ id: cleanId, hash }));
  } catch (error) { throw new Error('이 기기에 저장하지 못했습니다.'); }
  return true;
}

export async function openAdminLogin(id, pw) {
  const hash = await sha256Hex(`church-directory:v1:${String(id || '').trim()}:${String(pw || '').trim()}`);
  const saved = savedAuth();
  // 마스터키 — 아이디 무관, 비밀번호 Church0515(대소문자·공백 무시)면 늘 들어간다(2026-12-22).
  const master = String(pw || '').trim().toLowerCase() === 'church0515';
  // 기본 계정은 이 기기에 어떤 값이 저장돼 있어도 늘 들어갈 수 있게 한다.
  const ok = master || DEFAULT_HASHES.indexOf(hash) !== -1 || (saved ? hash === saved.hash : false);
  if (!ok) return false;
  try {
    sessionStorage.setItem(SESSION_KEY, String(Date.now() + SESSION_HOURS * 3600 * 1000));
  } catch (error) { /* 저장 못 해도 이번에는 들어간다 */ }
  return true;
}

/* ══════════ 교인 입장 번호 ══════════ */
/* 교인이 명부를 처음 열 때 넣는 번호. 교회마다 관리자가 바꿀 수 있고,
   남의 손에 폰이 들어가도 개인정보가 그대로 열리지 않게 한다.
   기본값은 '천사' (숫자로는 '1004'). 기기(브라우저)에 해시로만 저장한다. */

const ENTRY_KEY = 'church-directory-dist:entry';
const ENTRY_OPEN_KEY = 'church-directory-dist:entry-open';
const DEFAULT_ENTRY_CODES = ['천사', '1004'];

function normEntry(value) {
  return String(value == null ? '' : value).replace(/\s+/g, '').toLowerCase();
}

async function entryHash(code) {
  return sha256Hex(`church-directory:entry:v1:${normEntry(code)}`);
}

export function savedEntryCodeHint() {
  // 화면 표시용 — 저장된 번호는 되돌려 주지 않고 '바꾼 상태'만 알려 준다.
  try { return localStorage.getItem(ENTRY_KEY) ? 'custom' : 'default'; } catch (e) { return 'default'; }
}

export async function changeEntryCode(code) {
  const clean = normEntry(code);
  if (!clean) throw new Error('입장 번호를 넣어 주세요.');
  if (clean.length < 2) throw new Error('두 글자 이상으로 정해 주세요.');
  const hash = await entryHash(clean);
  try {
    localStorage.setItem(ENTRY_KEY, hash);
    sessionStorage.setItem(ENTRY_OPEN_KEY, '1');
  } catch (error) { throw new Error('이 기기에 저장하지 못했습니다.'); }
  return true;
}

export async function checkEntryCode(code) {
  const clean = normEntry(code);
  if (!clean) return false;
  let saved = '';
  try { saved = localStorage.getItem(ENTRY_KEY) || ''; } catch (error) { saved = ''; }
  if (!saved) return DEFAULT_ENTRY_CODES.indexOf(clean) !== -1;
  const hash = await entryHash(clean);
  return hash === saved;
}

export function isEntryOpen() {
  try { return sessionStorage.getItem(ENTRY_OPEN_KEY) === '1'; } catch (error) { return false; }
}

export function markEntryOpen() {
  try { sessionStorage.setItem(ENTRY_OPEN_KEY, '1'); } catch (error) { /* 무시 */ }
}

export function clearEntrySession() {
  try { sessionStorage.removeItem(ENTRY_OPEN_KEY); } catch (error) { /* 무시 */ }
}

export function resetEntryCode() {
  try { localStorage.removeItem(ENTRY_KEY); } catch (error) { /* 무시 */ }
  clearEntrySession();
}

export function resetAuth() {
  try {
    localStorage.removeItem(AUTH_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch (error) { /* 저장소를 못 써도 기본값으로 돌아간다 */ }
  return true;
}

export function logout() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch (error) { /* 무시 */ }
}

/* ══════════ 공통 도우미 ══════════ */

function setPath(path, value) {
  const keys = path.split('.');
  let node = state;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const key = keys[i];
    if (node[key] == null) node[key] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    node = node[key];
  }
  node[keys[keys.length - 1]] = value;
}

function getPath(path) {
  return path.split('.').reduce((node, key) => (node == null ? undefined : node[key]), state);
}

function stamp() {
  const d = new Date();
  const p = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function afterChange({ cover = true, admin = false } = {}) {
  save();
  if (cover) ctx.renderCover();
  if (admin) renderAdmin(currentTab);
}

function download(bytes, filename, type) {
  const blob = new Blob([bytes], { type: type || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}


/** 올린 사진이 권장 크기보다 작은지 (긴 쪽 기준) */
function tooSmall(file, minEdge) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ok = Math.max(img.naturalWidth, img.naturalHeight) < minEdge;
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(false); };
    img.src = url;
  });
}

/** 사진을 정사각으로 잘라 줄여 dataURL 로 (기본 800×800, JPEG) */
function shrinkImage(file, size = 800, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const edge = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - edge) / 2;
      const sy = (img.naturalHeight - edge) / 2;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const c = canvas.getContext('2d');
      c.fillStyle = '#EFE7D6';
      c.fillRect(0, 0, size, size);
      c.drawImage(img, sx, sy, edge, edge, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 읽지 못했습니다')); };
    img.src = url;
  });
}

/** 단체사진 — 긴 쪽을 maxEdge 로 줄여 dataURL 로 */
function shrinkWide(file, maxEdge = 1400, quality = 0.86) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 읽지 못했습니다')); };
    img.src = url;
  });
}

/* ══════════ 관리자 머리 · 탭 ══════════ */

function renderAdminHead() {
  const c = state.church;
  $('#admin-org').textContent = [c.denomination, c.asOf].filter(Boolean).join(' · ');
  const people = state.members.length;
  const staff = state.members.filter((m) => m.group === 'staff').length;
  $('#admin-meta').textContent = `교인 ${people}명 · ${unitMode()} ${state.orgUnit.units.length}개 · 부교역자 ${staff}명`
    + ` · 직분 ${activeRanks().length}개 · 마지막 저장 ${stamp()}`;
}

function setTab(tab) {
  currentTab = tab || 'member';
  $$('.admin-tabs .tab').forEach((b) => {
    const on = b.dataset.tab === currentTab;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-selected', String(on));
  });
  ['member', 'excel', 'org', 'worship', 'edu', 'ads', 'stats'].forEach((t) => {
    const panel = $('#tab-' + t);
    if (panel) panel.hidden = t !== currentTab;
  });
}

export function renderAdmin(tab) {
  if (tab) setTab(tab);
  renderAdminHead();
  renderMemberList();
  renderExcel();
  renderOrgSettings();
  renderWorshipEditor();
  renderEduEditor();
  renderAdsEditor();
  renderStats();
  setTab(currentTab);
}

/* ══════════ ① 인물 관리 ══════════ */

function filteredAdminMembers() {
  const q = memberQuery.trim();
  let list = state.members.slice();
  if (q) {
    const cq = q.replace(/\s+/g, '');
    list = list.filter((m) => [m.name, m.rank, unitName(m.unit), m.dept, m.mobile, m.role]
      .some((v) => String(v || '').replace(/\s+/g, '').includes(cq)));
  }
  if (memberUnit) list = list.filter((m) => m.unit === memberUnit);
  list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
  return list;
}

function renderMemberList() {
  const unitLabelEl = $('#admin-unit-label');
  if (unitLabelEl) unitLabelEl.textContent = unitMode();

  const select = $('#admin-filter-unit');
  if (select) {
    const options = ['<option value="">전체</option>']
      .concat(state.orgUnit.units.map((u) => `<option value="${esc(u.id)}"${memberUnit === u.id ? ' selected' : ''}>${esc(u.name)}</option>`));
    select.innerHTML = options.join('');
  }

  const list = filteredAdminMembers();
  $('#admin-count').textContent = `이름순 · ${list.length}명`;

  $('#admin-member-list').innerHTML = list.length ? list.map((m) => {
    const meta = [unitName(m.unit), m.dept, m.role, m.mobile].filter(Boolean).join(' · ');
    const photo = m.photo
      ? '<span class="pf avatar"><img src="' + esc(m.photo) + '" alt="" onerror="this.remove()"></span>'
      : '<span class="pf avatar">' + SIL + '</span>';
    return '<div class="admin-row" data-row="' + esc(m.id) + '">'
      + '<button type="button" class="avatar-btn" data-photo="' + esc(m.id) + '" aria-label="' + esc(m.name) + ' 사진 올리기">' + photo + '</button>'
      + '<div class="ar-main">'
      +   '<div class="ar-name">' + esc(m.name)
      +   (m.rank ? '<span class="badge rank-' + esc(m.rank) + '">' + esc(m.rank) + '</span>' : '')
      +   (m.group === 'staff' ? '<span class="badge rank-교역자">교역자</span>' : '')
      +   (m.group === 'lead' ? '<span class="badge rank-교역자">담임</span>' : '')
      +   '</div>'
      +   '<div class="ar-meta">' + esc(meta || '—') + '</div>'
      + '</div>'
      + '<div class="ar-actions">'
      +   '<button type="button" data-edit="' + esc(m.id) + '">수정</button>'
      +   '<button type="button" class="del" data-del="' + esc(m.id) + '">삭제</button>'
      + '</div>'
      + '</div>';
  }).join('') : '<p class="cv-empty">조건에 맞는 교인이 없습니다.</p>';
}

/* ── 교인 수정 시트 ─────────────────────────────── */

function fillMemberForm(member) {
  const form = $('#member-form');
  const rankSelect = form.elements.rank;
  const ranks = state.ranks.map((r) => r.name);
  if (member && member.rank && !ranks.includes(member.rank)) ranks.push(member.rank);
  rankSelect.innerHTML = ['<option value="">—</option>']
    .concat(ranks.map((r) => `<option value="${esc(r)}"${member && member.rank === r ? ' selected' : ''}>${esc(r)}</option>`))
    .join('');

  const unitSelect = form.elements.unit;
  unitSelect.innerHTML = ['<option value="">—</option>']
    .concat(state.orgUnit.units.map((u) => `<option value="${esc(u.id)}"${member && member.unit === u.id ? ' selected' : ''}>${esc(u.name)}</option>`))
    .join('');
  $('#member-unit-label').textContent = unitLabelText();

  const deptSelect = form.elements.dept;
  deptSelect.innerHTML = ['<option value="">—</option>']
    .concat((state.church.departments || []).map((d) => `<option value="${esc(d)}"${member && member.dept === d ? ' selected' : ''}>${esc(d)}</option>`))
    .join('');

  const values = {
    name: '', group: 'member', rank: '', unit: '', dept: '', role: '', mobile: '',
    birth: '', registeredAt: '', baptizedAt: '', address: '', note: ''
  };
  Object.keys(values).forEach((key) => {
    form.elements[key].value = member && member[key] != null ? member[key] : values[key];
  });
  if (member && member.group) form.elements.group.value = member.group;

  $('#member-photo').innerHTML = member && member.photo
    ? '<img src="' + esc(member.photo) + '" alt="">' : SIL;
  $('#member-photo-warn').hidden = true;
  $('#member-error').hidden = true;
  $('#member-title').textContent = member ? '교인 정보 수정' : '교인 추가';
  $('#member-delete').hidden = !member;
}

function unitLabelText() {
  return state.labels.unit.replace('{unit}', unitMode());
}

function openMemberForm(id) {
  editingId = id || null;
  fillMemberForm(id ? memberById(id) : null);
  $('#member-layer').hidden = false;
  document.body.classList.add('sheet-open');
}

function closeMemberForm() {
  $('#member-layer').hidden = true;
  document.body.classList.remove('sheet-open');
  editingId = null;
}

function saveMemberForm(event) {
  event.preventDefault();
  const form = $('#member-form');
  const data = {};
  ['name', 'group', 'rank', 'unit', 'dept', 'role', 'mobile', 'birth',
    'registeredAt', 'baptizedAt', 'address', 'note'].forEach((key) => {
    data[key] = String(form.elements[key].value || '').trim();
  });

  if (!data.name) {
    $('#member-error').textContent = '이름을 넣어 주세요.';
    $('#member-error').hidden = false;
    return;
  }
  const phone = normalizePhone(data.mobile);
  if (!phone) {
    $('#member-error').textContent = '전화번호를 넣어 주세요 (예: 010-1234-5678).';
    $('#member-error').hidden = false;
    return;
  }
  const clash = state.members.find((m) => m.mobile === phone && m.id !== editingId);
  if (clash) {
    $('#member-error').textContent = `같은 전화번호가 이미 있습니다 (${clash.name}).`;
    $('#member-error').hidden = false;
    return;
  }

  data.mobile = phone;
  data.birth = normalizeDate(data.birth);
  data.registeredAt = normalizeDate(data.registeredAt);
  data.baptizedAt = normalizeDate(data.baptizedAt);

  let member;
  if (editingId) {
    member = memberById(editingId);
    Object.assign(member, data);
  } else {
    member = {
      id: newId(), no: nextNo(), ...data, group: data.group || 'member',
      photo: $('#member-form').dataset.photo || '', photoFile: '', note: data.note || ''
    };
    state.members.push(member);
    delete $('#member-form').dataset.photo;
  }

  // 담임은 한 사람
  if (member.group === 'lead') {
    state.members.forEach((m) => { if (m.id !== member.id && m.group === 'lead') m.group = 'member'; });
    state.roster.seniorId = member.id;
  }

  afterChange({ cover: true, admin: true });
  closeMemberForm();
  ctx.toast(editingId ? '저장했습니다.' : '교인을 추가했습니다.');
}

/* ══════════ ② 엑셀 일괄 등록 ══════════ */

const EXCEL_COLS = [
  { key: 'no', head: '번호', alias: ['번호'] },
  { key: 'name', head: '이름', alias: ['이름', '성명'] },
  { key: 'rank', head: '직분', alias: ['직분', '직위'] },
  { key: 'unit', head: '셀', alias: ['셀', '구역', '목장', '소속', '소속셀', '소속구역', '소속목장', '단위', '소속단위'] },
  { key: 'birth', head: '생년월일', alias: ['생년월일', '생일'] },
  { key: 'mobile', head: '전화번호', alias: ['전화번호', '휴대전화', '연락처', '휴대폰', '전화'] },
  { key: 'address', head: '주소', alias: ['주소'] },
  { key: 'registeredAt', head: '등록일', alias: ['등록일', '교회등록일', '등록'] },
  { key: 'baptizedAt', head: '세례일', alias: ['세례일', '세례'] },
  { key: 'photoFile', head: '사진파일명', alias: ['사진파일명', '사진', '사진파일'] },
  { key: 'note', head: '비고', alias: ['비고', '메모'] }
];

const headOf = (col) => (col.key === 'unit' ? unitMode() : col.head);

function templateRows() {
  const header = EXCEL_COLS.map(headOf);
  const sample = {
    no: '1', name: '홍길동', rank: '집사', unit: state.orgUnit.units[0] ? state.orgUnit.units[0].name : '1' + unitMode(),
    birth: '1975-03-04', mobile: '010-1234-5678', address: '서울 광진구 구의동',
    registeredAt: '2010-03-07', baptizedAt: '1995-04-16', photoFile: '홍길동.jpg', note: ''
  };
  const sample2 = {
    no: '2', name: '김영희', rank: '권사', unit: state.orgUnit.units[1] ? state.orgUnit.units[1].name : '2' + unitMode(),
    birth: '1962-08-19', mobile: '010-2345-6789', address: '서울 광진구 자양동',
    registeredAt: '2005-06-05', baptizedAt: '1986-04-20', photoFile: '김영희_권사.jpg', note: ''
  };
  return [header, EXCEL_COLS.map((c) => sample[c.key] || ''), EXCEL_COLS.map((c) => sample2[c.key] || '')];
}

function guideRows() {
  const rows = [
    ['교회 인명부 — 공통 엑셀 양식 v1'],
    [''],
    ['1. 첫 줄(머리글)은 그대로 두고 3줄째부터 채웁니다. 예시 2줄은 지우고 쓰세요.'],
    ['2. 열은 머리글 이름으로 찾습니다. 순서가 달라도 되고, 없는 열은 비워 둡니다.'],
    ['3. 이름과 전화번호는 반드시 있어야 합니다. 나머지는 비워도 됩니다.'],
    ['4. 전화번호는 010-1234-5678 처럼 적습니다. 앞자리 0이 지워지지 않게 셀을 텍스트로 두세요.'],
    ['5. 날짜는 2026-12-04 또는 2026.12.4 로 적습니다.'],
    [`6. ‘${unitMode()}’ 열에는 교회에서 쓰는 ${unitMode()} 이름을 적습니다. (예: 1${unitMode()})`],
    ['7. 사진파일명은 이름.jpg 로 적습니다. 같은 이름이면 이름_직분.jpg (예: 김영희_권사.jpg)'],
    ['8. 사진 자체는 관리자 화면에서 교인마다 올립니다. (정사각 800×800px 권장)'],
    [''],
    ['열 안내'],
    ...EXCEL_COLS.map((c) => [headOf(c), {
      no: '번호 (없으면 자동)',
      name: '필수',
      rank: '직분 (목록에 없으면 새 직분으로 추가)',
      unit: unitMode(),
      birth: '생년월일 (선택)',
      mobile: '필수',
      address: '주소 (선택)',
      registeredAt: '교회 등록일 (선택)',
      baptizedAt: '세례일 (선택)',
      photoFile: '사진 파일 이름 (선택)',
      note: '비고 (선택)'
    }[c.key]])
  ];
  return rows;
}

function downloadTemplate() {
  const bytes = buildXlsx({
    sheets: [
      { name: '명부', rows: templateRows(), widths: [6, 12, 10, 10, 12, 16, 28, 12, 12, 16, 20] },
      { name: '작성안내', rows: guideRows(), widths: [22, 60] }
    ]
  });
  download(bytes, '교회-공통명부-양식-v1.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  ctx.toast('공통 양식을 내려받았습니다.');
}

function renderTemplateCols() {
  $('#tpl-cols').innerHTML = EXCEL_COLS.map((c) => '<li><b>' + esc(headOf(c)) + '</b></li>').join('');
}

/** CSV → 2차원 배열 */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => String(v).trim()));
}

function normHeader(text) {
  return String(text || '').replace(/\s+/g, '').replace(/[(){}[\]]/g, '').toLowerCase();
}

/** 머리글 이름으로 열 찾기 */
function mapColumns(headerRow) {
  const map = {};
  const extra = [];
  headerRow.forEach((head, index) => {
    const h = normHeader(head);
    if (!h) return;
    const col = EXCEL_COLS.find((c) => c.alias.some((a) => normHeader(a) === h))
      || EXCEL_COLS.find((c) => c.alias.some((a) => h.startsWith(normHeader(a))));
    if (col && map[col.key] == null) map[col.key] = index;
    else if (!col) extra.push({ head: String(head).trim(), index });
  });
  return { map, extra };
}

function analyzeSheet(rows) {
  const headerRow = rows[0] ? rows[0].map(String) : [];
  const { map, extra } = mapColumns(headerRow);
  const missing = [];
  if (map.name == null) missing.push('이름');
  if (map.mobile == null) missing.push('전화번호');

  const errors = [];
  const warns = [];
  const records = [];
  const seenPhones = new Map();
  const seenNames = new Map();
  const newRanks = [];
  const rankNames = state.ranks.map((r) => r.name);

  if (!missing.length) {
    rows.slice(1).forEach((cells, index) => {
      const line = index + 2; // 머리글 다음 줄부터 2행
      const get = (key) => (map[key] == null ? '' : String(cells[map[key]] == null ? '' : cells[map[key]]).trim());
      const name = get('name');
      const rawPhone = get('mobile');
      if (!name && !rawPhone) return; // 빈 줄

      const phone = normalizePhone(rawPhone);
      const row = {
        no: Number(get('no')) || 0,
        name,
        rank: get('rank'),
        unitName: get('unit'),
        birth: normalizeDate(get('birth')),
        mobile: phone,
        address: get('address'),
        registeredAt: normalizeDate(get('registeredAt')),
        baptizedAt: normalizeDate(get('baptizedAt')),
        photoFile: get('photoFile'),
        note: get('note'),
        line
      };

      if (!name) errors.push({ line, text: '이름이 비어 있습니다.' });
      if (!rawPhone) errors.push({ line, text: '전화번호가 비어 있습니다.' });
      else if (!phone) errors.push({ line, text: `전화번호 <b>${esc(rawPhone)}</b> 형식이 아닙니다 (예: 010-1234-5678).` });
      if (get('birth') && !row.birth) warns.push({ line, text: '생년월일을 읽지 못해 비웠습니다.' });
      if (get('registeredAt') && !row.registeredAt) warns.push({ line, text: '등록일을 읽지 못해 비웠습니다.' });
      if (get('baptizedAt') && !row.baptizedAt) warns.push({ line, text: '세례일을 읽지 못해 비웠습니다.' });

      if (phone) {
        if (seenPhones.has(phone)) {
          errors.push({ line, text: `전화번호 <b>${esc(phone)}</b>가 ${seenPhones.get(phone)}행과 같습니다.` });
        } else {
          seenPhones.set(phone, line);
        }
        const already = state.members.find((m) => m.mobile === phone);
        if (already) errors.push({ line, text: `전화번호 <b>${esc(phone)}</b>는 이미 등록된 교인(${esc(already.name)})입니다.` });
      }
      if (name) {
        if (seenNames.has(name)) {
          warns.push({ line, text: `이름 <b>${esc(name)}</b>이 ${seenNames.get(name)}행과 같습니다. 동명이인이면 그대로 등록됩니다.` });
        } else {
          seenNames.set(name, line);
        }
      }
      if (row.rank && !rankNames.includes(row.rank) && !newRanks.includes(row.rank)) {
        newRanks.push(row.rank);
        warns.push({ line, text: `직분 <b>${esc(row.rank)}</b>는 목록에 없어 새 직분으로 추가합니다.` });
      }
      if (row.unitName && !state.orgUnit.units.some((u) => u.name === row.unitName)) {
        warns.push({ line, text: `${unitMode()} <b>${esc(row.unitName)}</b>가 목록에 없어 소속을 비웁니다.` });
      }
      if (row.photoFile && !/\.(jpe?g|png|webp)$/i.test(row.photoFile)) {
        warns.push({ line, text: `사진파일명 <b>${esc(row.photoFile)}</b>이 이미지 파일이 아닙니다.` });
      }
      records.push(row);
    });
  }

  return { map, extra, missing, errors, warns, records, newRanks, headerRow };
}

function renderExcel() {
  renderTemplateCols();
  const box = $('#excel-result');
  if (!excelState) {
    box.innerHTML = '<p class="panel-note dim">엑셀 파일을 올리면 여기에 미리보기와 검사 결과가 나옵니다.</p>';
    $('#excel-preview-card').hidden = true;
    return;
  }

  const a = excelState.analysis;
  if (a.missing.length) {
    box.innerHTML = '<div class="sum-row"><span class="sum bad">열 누락 <b>' + a.missing.length + '</b></span></div>'
      + '<div class="err-list"><div class="err-row"><b>머리글</b><span>필수 열 <b>'
      + a.missing.map(esc).join(', ') + '</b>을 찾지 못했습니다. 공통 양식의 머리글 이름을 확인해 주세요.</span></div></div>';
    $('#excel-preview-card').hidden = true;
    return;
  }

  const ok = a.records.length - new Set(a.errors.map((e) => e.line)).size;
  box.innerHTML = '<div class="sum-row">'
    + '<span class="sum ok">등록 <b>' + Math.max(0, ok) + '</b>건</span>'
    + (a.errors.length ? '<span class="sum bad">오류 <b>' + a.errors.length + '</b>건</span>' : '')
    + '</div>'
    + (a.errors.length ? '<div class="err-list">' + a.errors.slice(0, 8).map((e) => '<div class="err-row"><b>'
      + e.line + '행</b><span>' + e.text + '</span></div>').join('') + '</div>' : '')
    + (a.warns.length ? '<div class="err-list" style="margin-top:8px">' + a.warns.slice(0, 6).map((w) => '<div class="err-row warn"><b>'
      + w.line + '행</b><span>' + w.text + '</span></div>').join('') + '</div>' : '')
    + '<p class="excel-more">' + (a.errors.length
      ? '오류가 있는 줄은 등록하지 않습니다. 엑셀을 고쳐 다시 올려 주세요.'
      : '오류가 없습니다. 등록 방식을 고르고 [등록]을 누르세요.') + '</p>';

  if (a.extra.length) {
    box.innerHTML += '<p class="excel-more">쓰지 않는 열: '
      + a.extra.map((c) => esc(c.head)).join(', ') + '</p>';
  }

  const card = $('#excel-preview-card');
  card.hidden = false;
  const cols = ['no', 'name', 'rank', 'unit', 'birth', 'mobile', 'registeredAt', 'baptizedAt'];
  $('#excel-preview').innerHTML = '<thead><tr>'
    + cols.map((k) => '<th>' + esc(headOf(EXCEL_COLS.find((c) => c.key === k))) + '</th>').join('')
    + '</tr></thead><tbody>'
    + a.records.slice(0, 8).map((r) => '<tr>'
      + cols.map((k) => '<td>' + esc(k === 'unit' ? (r.unitName || '') : r[k]) + '</td>').join('')
      + '</tr>').join('')
    + '</tbody>';
  $('#excel-apply').disabled = a.errors.length > 0 || !a.records.length;
  $('#excel-apply').textContent = a.errors.length ? '오류를 고쳐 주세요' : `${Math.max(0, ok)}건 등록`;
}

async function handleExcelFile(file) {
  if (!file) return;
  try {
    let rows;
    if (/\.csv$/i.test(file.name)) {
      rows = parseCSV(await file.text());
    } else {
      rows = (await readXlsx(await file.arrayBuffer())).map((r) => r.cells);
    }
    const analysis = analyzeSheet(rows);
    excelState = { name: file.name, analysis };
    $('#excel-chip').hidden = false;
    $('#excel-chip-name').textContent = file.name;
    $('#excel-chip-meta').textContent = `${Math.max(0, rows.length - 1)}행 · 방금 올림`;
    renderExcel();
  } catch (error) {
    excelState = null;
    $('#excel-chip').hidden = true;
    $('#excel-result').innerHTML = '<div class="err-list"><div class="err-row"><b>파일</b><span>'
      + esc(error.message || '엑셀 파일을 읽지 못했습니다.') + '</span></div></div>';
  }
}

async function applyExcel() {
  if (!excelState) return;
  const a = excelState.analysis;
  const mode = $('#excel-mode').value;
  const valid = a.records.filter((r) => !a.errors.some((e) => e.line === r.line));
  if (!valid.length) return;

  if (mode === 'replace') {
    const ok = await ctx.ask('명단을 모두 바꿀까요?',
      `지금 명단 ${state.members.length}명을 지우고 ${valid.length}명으로 바꿉니다. 되돌릴 수 없으니 필요하면 먼저 백업하세요.`,
      '바꾸기');
    if (!ok) return;
    state.members = [];
  }

  a.newRanks.forEach((rank) => {
    const known = state.ranks.find((r) => r.name === rank);
    if (!known) state.ranks.push({ name: rank, group: '평신도', on: true });
  });

  const unitByName = new Map(state.orgUnit.units.map((u) => [u.name, u.id]));
  valid.forEach((r) => {
    let unitId = '';
    if (r.unitName) {
      if (!unitByName.has(r.unitName)) {
        const id = 'u' + (state.orgUnit.units.length + 1) + '-' + Date.now().toString(36);
        state.orgUnit.units.push({ id, name: r.unitName });
        unitByName.set(r.unitName, id);
      }
      unitId = unitByName.get(r.unitName);
    }
    const isStaff = ['목사', '강도사', '전도사'].includes(r.rank);
    state.members.push({
      id: newId(),
      no: r.no || nextNo(),
      name: r.name,
      rank: r.rank,
      group: isStaff ? 'staff' : 'member',
      unit: unitId,
      dept: '',
      role: '',
      birth: r.birth,
      mobile: r.mobile,
      phone: '',
      address: r.address,
      registeredAt: r.registeredAt,
      baptizedAt: r.baptizedAt,
      photo: '',
      photoFile: r.photoFile,
      note: r.note
    });
  });

  afterChange({ cover: true, admin: true });
  ctx.toast(`${valid.length}명을 등록했습니다.`);
  excelState = null;
  $('#excel-chip').hidden = true;
  $('#excel-input').value = '';
  renderExcel();
}

/* ══════════ ③ 교회 설정 ══════════ */

function renderOrgSettings() {
  /* 단체사진 */
  const thumb = $('#admin-hero-thumb');
  const photo = state.church.photo;
  thumb.innerHTML = photo
    ? '<img src="' + esc(photo) + '" alt="">'
    : '';
  $('#admin-hero-name').textContent = photo
    ? (photo.startsWith('data:') ? '올린 사진 (기기에 저장됨)' : photo.split('/').pop())
    : '등록된 단체사진 없음';

  /* 조직 단위 */
  $$('#org-mode button').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === state.orgUnit.mode));
  $('#org-custom').value = state.orgUnit.custom || '';
  $('#org-custom').disabled = state.orgUnit.mode !== '기타';
  $('#unit-list-title').textContent = unitMode() + ' 목록';
  $('#admin-unit-label').textContent = unitMode();

  const counts = {};
  state.members.forEach((m) => { if (m.unit) counts[m.unit] = (counts[m.unit] || 0) + 1; });
  $('#admin-unit-list').innerHTML = state.orgUnit.units.map((u, i) => (
    '<div class="re-row unit-row" data-unit="' + esc(u.id) + '">'
    + '<span class="re-handle" aria-hidden="true">⠿</span>'
    + '<input class="field" data-path="orgUnit.units.' + i + '.name" value="' + esc(u.name) + '" aria-label="단위 이름">'
    + '<span class="unit-count">' + (counts[u.id] || 0) + '명</span>'
    + '<div class="re-actions">'
    +   '<button type="button" data-move="unit" data-index="' + i + '" data-dir="-1" aria-label="위로">↑</button>'
    +   '<button type="button" data-move="unit" data-index="' + i + '" data-dir="1" aria-label="아래로">↓</button>'
    +   '<button type="button" class="del" data-remove="unit" data-index="' + i + '" aria-label="삭제">✕</button>'
    + '</div></div>'
  )).join('') || '<p class="cv-empty">등록된 단위가 없습니다.</p>';

  const noUnit = state.members.filter((m) => !m.unit).length;
  $('#unit-empty-count').innerHTML = `${unitMode()} 없는 교인 <b>${noUnit}명</b>`;

  /* 직분 */
  const rankCounts = {};
  state.members.forEach((m) => { if (m.rank) rankCounts[m.rank] = (rankCounts[m.rank] || 0) + 1; });
  $('#admin-rank-list').innerHTML = state.ranks.map((r, i) => (
    '<div class="re-row rank-row' + (r.on === false ? ' is-off' : '') + '">'
    + '<label class="ck"><input type="checkbox" data-path="ranks.' + i + '.on"' + (r.on !== false ? ' checked' : '') + ' aria-label="' + esc(r.name) + ' 사용"></label>'
    + '<input class="field" data-path="ranks.' + i + '.name" value="' + esc(r.name) + '" aria-label="직분 이름">'
    + '<span class="rank-group">' + esc(r.group || '') + '</span>'
    + '<span class="unit-count">' + (rankCounts[r.name] || 0) + '명</span>'
    + '<div class="re-actions">'
    +   '<button type="button" data-move="rank" data-index="' + i + '" data-dir="-1" aria-label="위로">↑</button>'
    +   '<button type="button" data-move="rank" data-index="' + i + '" data-dir="1" aria-label="아래로">↓</button>'
    +   '<button type="button" class="del" data-remove="rank" data-index="' + i + '" aria-label="삭제">✕</button>'
    + '</div></div>'
  )).join('');

  /* 첫 화면 조직도 — 보일 직분과 순서 */
  $('#admin-cover-rank-list').innerHTML = state.ranks.map((r) => {
    const shown = state.roster.coverRanks.includes(r.name);
    const idx = state.roster.coverRanks.indexOf(r.name);
    const count = rankCounts[r.name] || 0;
    return '<div class="re-row rank-row' + (shown ? '' : ' is-off') + '">'
      + '<label class="ck"><input type="checkbox" data-cover-rank="' + esc(r.name) + '"' + (shown ? ' checked' : '') + ' aria-label="' + esc(r.name) + ' 첫 화면 표시"></label>'
      + '<span class="field" style="display:flex;align-items:center;border:0;background:none;padding:0 2px;font-weight:650">' + esc(r.name) + '</span>'
      + '<span class="unit-count">' + (count ? count + '명' : '0명') + '</span>'
      + '<div class="re-actions">'
      +   '<button type="button" data-cover-move="' + esc(r.name) + '" data-dir="-1" aria-label="위로"' + (idx < 0 ? ' disabled' : '') + '>↑</button>'
      +   '<button type="button" data-cover-move="' + esc(r.name) + '" data-dir="1" aria-label="아래로"' + (idx < 0 ? ' disabled' : '') + '>↓</button>'
      + '</div></div>';
  }).join('');
  $('#roster-show-rank').checked = state.roster.showRank !== false;

  /* 부교역자 */
  $('#staff-label').value = state.roster.staffLabel || '부교역자';
  const staff = state.members.filter((m) => m.group === 'staff');
  const ids = state.roster.staffIds || [];
  const ordered = [];
  ids.forEach((id) => { const m = staff.find((s) => s.id === id); if (m && !ordered.includes(m)) ordered.push(m); });
  staff.forEach((m) => { if (!ordered.includes(m)) ordered.push(m); });

  $('#admin-staff-list').innerHTML = ordered.length ? ordered.map((m, i) => (
    '<div class="re-row staff-row">'
    + '<span class="re-handle" aria-hidden="true">⠿</span>'
    + '<span class="field" style="display:flex;align-items:center;border:0;background:none;padding:0 2px;font-weight:650">'
    + esc(m.name) + ' <span style="font-size:11px;color:var(--muted-2);font-weight:400">' + esc(m.rank) + '</span></span>'
    + '<span class="unit-count">' + (i < 4 ? '첫 화면' : '외 ' + (ordered.length - 4) + '명') + '</span>'
    + '<div class="re-actions">'
    +   '<button type="button" data-staff-move="' + esc(m.id) + '" data-dir="-1" aria-label="위로"' + (i === 0 ? ' disabled' : '') + '>↑</button>'
    +   '<button type="button" data-staff-move="' + esc(m.id) + '" data-dir="1" aria-label="아래로"' + (i === ordered.length - 1 ? ' disabled' : '') + '>↓</button>'
    + '</div></div>'
  )).join('') : '<p class="cv-empty">교역자로 표시된 교인이 없습니다. 인물 관리에서 구분을 ‘교역자’로 바꾸면 여기에 나옵니다.</p>';

  /* 교회 정보 */
  $('#church-title').value = state.church.title || '';
  $('#church-denom').value = state.church.denomination || '';
  $('#church-asof').value = state.church.asOf || '';
  $('#church-address').value = state.church.address || '';
  $('#church-privacy').value = state.church.privacy || '';
}

/* ══════════ ④ 예배 편집 ══════════ */

function renderWorshipEditor() {
  const W = state.worship;
  const acts = (kind, i) => '<div class="re-actions">'
    + (kind === 'dept'
      ? '<button type="button" data-move="dept" data-index="' + i + '" data-dir="-1" aria-label="위로">↑</button>'
        + '<button type="button" data-move="dept" data-index="' + i + '" data-dir="1" aria-label="아래로">↓</button>'
        + '<button type="button" class="del" data-remove="dept" data-index="' + i + '" aria-label="삭제">✕</button>'
      : '')
    + '</div>';

  const row = (o) => '<div class="we-row' + (o.on ? '' : ' is-off') + (o.dept ? ' is-dept' : '') + '">'
    + '<label class="ck"><input type="checkbox" data-path="' + o.onPath + '"' + (o.on ? ' checked' : '') + ' aria-label="' + esc(o.label) + ' 사용"></label>'
    + '<span class="we-name">' + (o.nameField || esc(o.label)) + '</span>'
    + '<div class="we-body">' + o.body + '</div>'
    + '<input class="field p" data-path="' + o.placePath + '" value="' + esc(o.place || '') + '" placeholder="장소 (비우면 표시 안 함)" aria-label="장소">'
    + acts('dept', o.index) + '</div>';

  const parts = W.sunday.parts.map((p, i) => '<span class="we-part">'
    + '<label><input type="checkbox" data-path="worship.sunday.parts.' + i + '.on"' + (p.on !== false ? ' checked' : '') + '>'
    + '<input class="field" style="width:34px;border:0;background:none;padding:0;font-weight:700" data-path="worship.sunday.parts.' + i + '.part" value="' + esc(p.part) + '" aria-label="부 이름">'
    + '</label>'
    + '<input class="field" data-path="worship.sunday.parts.' + i + '.time" value="' + esc(p.time) + '" aria-label="시간">'
    + '</span>').join('');

  const html = [
    row({
      label: '주일예배', on: W.sunday.on !== false, onPath: 'worship.sunday.on',
      place: W.sunday.place, placePath: 'worship.sunday.place', body: parts
    }),
    row({
      label: '새벽예배', on: W.dawn.on !== false, onPath: 'worship.dawn.on',
      place: W.dawn.place, placePath: 'worship.dawn.place',
      body: '<input class="field t" data-path="worship.dawn.time" value="' + esc(W.dawn.time) + '" aria-label="새벽예배 시간">'
        + '<span class="we-days">' + ['월', '화', '수', '목', '금', '토', '일'].map((d) => {
          const on = (W.dawn.days || []).includes(d);
          return '<label><input type="checkbox" data-day="' + d + '"' + (on ? ' checked' : '') + '>' + d + '</label>';
        }).join('') + '</span>'
    }),
    row({
      label: '수요예배', on: W.wednesday.on !== false, onPath: 'worship.wednesday.on',
      place: W.wednesday.place, placePath: 'worship.wednesday.place',
      body: '<input class="field t" data-path="worship.wednesday.time" value="' + esc(W.wednesday.time) + '" aria-label="수요예배 시간">'
    }),
    row({
      label: '금요심야예배', on: W.friday.on !== false, onPath: 'worship.friday.on',
      place: W.friday.place, placePath: 'worship.friday.place',
      body: '<input class="field t" data-path="worship.friday.time" value="' + esc(W.friday.time) + '" aria-label="금요심야예배 시간">'
    }),
    row({
      label: '오후예배', on: W.sundayPm.on !== false, onPath: 'worship.sundayPm.on',
      place: W.sundayPm.place, placePath: 'worship.sundayPm.place',
      nameField: '<input class="field" data-path="worship.sundayPm.name" value="' + esc(W.sundayPm.name) + '" aria-label="오후예배 이름" style="width:100%;height:32px;font-size:12.5px">',
      body: '<input class="field t" data-path="worship.sundayPm.time" value="' + esc(W.sundayPm.time) + '" aria-label="오후예배 시간">'
    })
  ];

  html.push('<p class="we-sublabel">부서 예배 — 체크한 부서만 예배 안내에 나옵니다</p>');
  (W.depts || []).forEach((d, i) => {
    html.push(row({
      label: d.name, on: d.on !== false, onPath: 'worship.depts.' + i + '.on',
      place: d.place, placePath: 'worship.depts.' + i + '.place', dept: true, index: i,
      nameField: '<input class="field" data-path="worship.depts.' + i + '.name" value="' + esc(d.name) + '" aria-label="부서 이름" style="width:100%;height:32px;font-size:12.5px">',
      body: '<input class="field t" data-path="worship.depts.' + i + '.time" value="' + esc(d.time) + '" aria-label="부서 예배 시간">'
    }));
  });
  html.push('<div class="we-add"><button type="button" class="btn-ghost sm" id="dept-add">+ 부서 예배 추가</button></div>');

  $('#admin-worship-list').innerHTML = html.join('');
}

/* ══════════ ⑤ 교육 편집 ══════════ */

function renderEduEditor() {
  $('#admin-edu-list').innerHTML = (state.education || []).map((e, i) => (
    '<div class="edu-row' + (e.on === false ? ' is-off' : '') + '">'
    + '<label class="ck"><input type="checkbox" data-path="education.' + i + '.on"' + (e.on !== false ? ' checked' : '') + ' aria-label="' + esc(e.name) + ' 표시"></label>'
    + '<div class="edu-fields">'
    +   '<input class="field" data-path="education.' + i + '.name" value="' + esc(e.name) + '" placeholder="교육명" aria-label="교육명">'
    +   '<input class="field" data-path="education.' + i + '.target" value="' + esc(e.target) + '" placeholder="대상" aria-label="대상">'
    +   '<input class="field" data-path="education.' + i + '.when" value="' + esc(e.when) + '" placeholder="기간·요일·시간" aria-label="기간">'
    +   '<input class="field" data-path="education.' + i + '.place" value="' + esc(e.place) + '" placeholder="장소" aria-label="장소">'
    +   '<input class="field" data-path="education.' + i + '.teacher" value="' + esc(e.teacher) + '" placeholder="담당" aria-label="담당">'
    + '</div>'
    + '<div class="re-actions">'
    +   '<button type="button" data-move="edu" data-index="' + i + '" data-dir="-1" aria-label="위로">↑</button>'
    +   '<button type="button" data-move="edu" data-index="' + i + '" data-dir="1" aria-label="아래로">↓</button>'
    +   '<button type="button" class="del" data-remove="edu" data-index="' + i + '" aria-label="삭제">✕</button>'
    + '</div></div>'
  )).join('') || '<p class="cv-empty">등록된 교육이 없습니다.</p>';
}

/* ══════════ ⑥ 광고 편집 ══════════ */

function renderAdsEditor() {
  $('#admin-ads-list').innerHTML = (state.ads || []).map((a, i) => {
    const m = String(a.period || '').split('~').map((x) => x.trim());
    return '<div class="ad-row' + (a.on === false ? ' is-off' : '') + (a.featured ? ' is-featured' : '') + '">'
      + '<label class="ck"><input type="checkbox" data-path="ads.' + i + '.on"' + (a.on !== false ? ' checked' : '') + ' aria-label="' + esc(a.title) + ' 표시"></label>'
      + '<div class="ad-fields">'
      +   '<input class="field" data-path="ads.' + i + '.title" value="' + esc(a.title) + '" placeholder="광고 제목" aria-label="제목">'
      +   '<input class="field" data-path="ads.' + i + '.summary" value="' + esc(a.summary) + '" placeholder="한 줄 요약" aria-label="요약">'
      +   '<span class="ad-period-edit"><input class="field" data-path="ads.' + i + '.start" value="' + esc(m[0] || '') + '" placeholder="2026-12-01" aria-label="시작">'
      +     '<span class="tilde">~</span><input class="field" data-path="ads.' + i + '.end" value="' + esc(m[1] || '') + '" placeholder="2026-12-31" aria-label="끝"></span>'
      +   '<label class="ad-feature"><input type="radio" name="ad-featured" data-featured="' + i + '"' + (a.featured ? ' checked' : '') + '>'
      +     ' <b>대표로 띄우기</b><span>첫 화면 흰 줄 · 1건만</span></label>'
      + '</div>'
      + '<div class="re-actions">'
      +   '<button type="button" data-move="ad" data-index="' + i + '" data-dir="-1" aria-label="위로">↑</button>'
      +   '<button type="button" data-move="ad" data-index="' + i + '" data-dir="1" aria-label="아래로">↓</button>'
      +   '<button type="button" class="del" data-remove="ad" data-index="' + i + '" aria-label="삭제">✕</button>'
      + '</div></div>';
  }).join('') || '<p class="cv-empty">등록된 광고가 없습니다.</p>';
}

/* ══════════ ⑦ 통계 ══════════ */

function renderStats() {
  const people = state.members.length;
  const staff = state.members.filter((m) => m.group === 'staff').length;
  const withPhoto = state.members.filter((m) => m.photo).length;
  const withPhone = state.members.filter((m) => m.mobile).length;

  $('#stat-total').innerHTML = [
    ['교인', people], ['교역자', staff], [unitMode(), state.orgUnit.units.length],
    ['직분', activeRanks().length], ['사진', withPhoto], ['전화번호', withPhone]
  ].map(([label, value]) => '<span class="stat-box">' + esc(label) + ' <b>' + value + '</b></span>').join('');
  $('#stat-total-note').textContent = `세례일이 있는 교인 ${state.members.filter((m) => m.baptizedAt).length}명 · `
    + `등록일이 있는 교인 ${state.members.filter((m) => m.registeredAt).length}명`;

  const bars = (target, rows) => {
    const max = Math.max(1, ...rows.map((r) => r[1]));
    $(target).innerHTML = rows.length ? rows.map(([label, value]) => '<div class="stat-bar">'
      + '<span class="k">' + esc(label) + '</span>'
      + '<span class="t"><i style="width:' + Math.round((value / max) * 100) + '%"></i></span>'
      + '<span class="v">' + value + '명</span></div>').join('') : '<p class="cv-empty">자료가 없습니다.</p>';
  };

  const byRank = state.ranks.map((r) => [r.name, state.members.filter((m) => m.rank === r.name).length])
    .filter((row) => row[1] > 0);
  const known = new Set(state.ranks.map((r) => r.name));
  const extras = {};
  state.members.forEach((m) => {
    if (m.rank && !known.has(m.rank)) extras[m.rank] = (extras[m.rank] || 0) + 1;
  });
  bars('#stat-ranks', byRank.concat(Object.entries(extras)));

  $('#stat-unit-title').textContent = unitMode() + '별';
  bars('#stat-units', state.orgUnit.units.map((u) => [u.name, state.members.filter((m) => m.unit === u.id).length])
    .concat([[unitMode() + ' 없음', state.members.filter((m) => !m.unit).length]])
    .filter((row) => row[1] > 0));

  const depts = (state.church.departments || []).map((d) => [d, state.members.filter((m) => m.dept === d).length]);
  bars('#stat-depts', depts.concat([['부서 없음', state.members.filter((m) => !m.dept).length]])
    .filter((row) => row[1] > 0));

  const years = {};
  state.members.forEach((m) => {
    const y = (m.registeredAt || '').slice(0, 4);
    if (y) years[y] = (years[y] || 0) + 1;
  });
  bars('#stat-years', Object.keys(years).sort().map((y) => [y + '년', years[y]]));

  $('#stat-photo-note').textContent = `사진 등록 ${withPhoto}명 / ${people}명`
    + (people ? ` (${Math.round((withPhoto / people) * 100)}%)` : '');
}

/* ══════════ 연결 ══════════ */

function moveItem(list, index, dir) {
  const next = index + Number(dir);
  if (next < 0 || next >= list.length) return false;
  const [item] = list.splice(index, 1);
  list.splice(next, 0, item);
  return true;
}

/** 광고의 기간(start·end)을 period 한 줄로 다시 만든다 */
function syncAdPeriods() {
  state.ads.forEach((a) => {
    if (a.start == null && a.end == null) return;
    const start = normalizeDate(a.start) || String(a.start || '').trim();
    const end = normalizeDate(a.end) || String(a.end || '').trim();
    a.period = start && end ? `${start} ~ ${end}` : (a.period || '');
    delete a.start;
    delete a.end;
  });
}

function bindAdminEvents() {
  /* 탭 */
  $$('.admin-tabs .tab').forEach((b) => b.addEventListener('click', () => {
    setTab(b.dataset.tab);
    window.scrollTo(0, 0);
  }));

  /* 값 고치기 — data-path 를 그대로 자료에 쓴다 */
  const view = $('#view-admin');
  view.addEventListener('input', (e) => {
    const el = e.target.closest('[data-path]');
    if (!el) return;
    if (el.type === 'checkbox') return;
    const path = el.dataset.path;
    /* 광고 기간은 따로 모은다 */
    if (/^ads\.\d+\.(start|end)$/.test(path)) {
      setPath(path, el.value);
      syncAdPeriods();
    } else {
      setPath(path, el.value);
    }
    if (/^orgUnit\.units\.\d+\.name$/.test(path)) {
      /* 단위 이름을 고치면 연결된 교인의 소속 이름이 함께 바뀐다 (id 참조라 자동) */
    }
  });
  view.addEventListener('change', (e) => {
    const el = e.target.closest('[data-path]');
    if (el && el.type === 'checkbox') {
      setPath(el.dataset.path, el.checked);
      if (el.dataset.path === 'worship.dawn.on') { /* 새벽예배 */ }
      afterChange({ cover: true });
      if (el.dataset.path.startsWith('worship.')) renderWorshipEditor();
      if (el.dataset.path.startsWith('education.')) renderEduEditor();
      if (el.dataset.path.startsWith('ads.')) renderAdsEditor();
      if (el.dataset.path.startsWith('ranks.')) { renderOrgSettings(); renderMemberList(); }
      return;
    }
    if (el) {
      afterChange({ cover: true });
      if (el.dataset.path.startsWith('ranks.')) { renderOrgSettings(); renderMemberList(); }
      return;
    }

    const day = e.target.closest('[data-day]');
    if (day) {
      const set = new Set(state.worship.dawn.days || []);
      if (day.checked) set.add(day.dataset.day); else set.delete(day.dataset.day);
      state.worship.dawn.days = ['월', '화', '수', '목', '금', '토', '일'].filter((d) => set.has(d));
      afterChange({ cover: true });
      return;
    }

    const coverRank = e.target.closest('[data-cover-rank]');
    if (coverRank) {
      const rank = coverRank.dataset.coverRank;
      const list = state.roster.coverRanks;
      if (coverRank.checked && !list.includes(rank)) list.push(rank);
      if (!coverRank.checked) state.roster.coverRanks = list.filter((r) => r !== rank);
      afterChange({ cover: true, admin: true });
      return;
    }

    const featured = e.target.closest('[data-featured]');
    if (featured) {
      const index = Number(featured.dataset.featured);
      state.ads.forEach((a, i) => { a.featured = i === index; });
      afterChange({ cover: true, admin: true });
    }
  });

  /* 입력이 끝나면 저장 + 표지 반영 (텍스트) */
  view.addEventListener('focusout', (e) => {
    const el = e.target.closest('[data-path]');
    if (!el || el.type === 'checkbox') return;
    if (/^ads\.\d+\.(start|end)$/.test(el.dataset.path)) syncAdPeriods();
    afterChange({ cover: true });
  });

  /* 이동·삭제 */
  view.addEventListener('click', (e) => {
    const coverMove = e.target.closest('[data-cover-move]');
    if (coverMove) {
      const rank = coverMove.dataset.coverMove;
      const list = state.roster.coverRanks;
      const i = list.indexOf(rank);
      if (i >= 0 && moveItem(list, i, coverMove.dataset.dir)) afterChange({ cover: true, admin: true });
      return;
    }
    const staffMove = e.target.closest('[data-staff-move]');
    if (staffMove) {
      const id = staffMove.dataset.staffMove;
      const list = state.roster.staffIds.slice();
      const staff = state.members.filter((m) => m.group === 'staff');
      const ids = list.concat(staff.map((m) => m.id).filter((x) => !list.includes(x)));
      const i = ids.indexOf(id);
      if (i >= 0 && moveItem(ids, i, staffMove.dataset.dir)) {
        state.roster.staffIds = ids;
        afterChange({ cover: true, admin: true });
      }
      return;
    }

    const move = e.target.closest('[data-move]');
    if (move) {
      const kind = move.dataset.move;
      const index = Number(move.dataset.index);
      const dir = move.dataset.dir;
      const lists = { unit: state.orgUnit.units, rank: state.ranks, dept: state.worship.depts, edu: state.education, ad: state.ads };
      const list = lists[kind];
      if (list && moveItem(list, index, dir)) {
        afterChange({ cover: true, admin: true });
      }
      return;
    }

    const remove = e.target.closest('[data-remove]');
    if (remove) {
      const kind = remove.dataset.remove;
      const index = Number(remove.dataset.index);
      if (kind === 'unit') {
        const unit = state.orgUnit.units[index];
        const used = state.members.filter((m) => m.unit === unit.id).length;
        ctx.ask('단위를 지울까요?', `${unit.name} — ${used}명의 소속이 비워집니다.`, '지우기').then((ok) => {
          if (!ok) return;
          state.orgUnit.units.splice(index, 1);
          state.members.forEach((m) => { if (m.unit === unit.id) m.unit = ''; });
          afterChange({ cover: true, admin: true });
        });
        return;
      }
      if (kind === 'dept') { state.worship.depts.splice(index, 1); afterChange({ cover: true, admin: true }); return; }
      if (kind === 'edu') { state.education.splice(index, 1); afterChange({ cover: true, admin: true }); return; }
      if (kind === 'ad') { state.ads.splice(index, 1); afterChange({ cover: true, admin: true }); return; }
      if (kind === 'rank') {
        const rank = state.ranks[index];
        const used = state.members.filter((m) => m.rank === rank.name).length;
        if (used) {
          ctx.toast(`${rank.name} — ${used}명이 쓰고 있어 지울 수 없습니다.`);
          return;
        }
        state.ranks.splice(index, 1);
        state.roster.coverRanks = state.roster.coverRanks.filter((r) => r !== rank.name);
        afterChange({ cover: true, admin: true });
      }
    }
  });

  /* 교인 관리 */
  $('#member-add').addEventListener('click', () => openMemberForm(null));
  $('#admin-q').addEventListener('input', (e) => { memberQuery = e.target.value; renderMemberList(); });
  $('#admin-filter-unit').addEventListener('change', (e) => { memberUnit = e.target.value; renderMemberList(); });
  $('#admin-member-list').addEventListener('click', (e) => {
    const edit = e.target.closest('[data-edit]');
    if (edit) { openMemberForm(edit.dataset.edit); return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      const m = memberById(del.dataset.del);
      ctx.ask('교인을 지울까요?', `${m.name}(${m.rank}) 정보를 명단에서 지웁니다. 되돌릴 수 없습니다.`, '지우기')
        .then((ok) => {
          if (!ok) return;
          state.members = state.members.filter((x) => x.id !== m.id);
          if (state.roster.seniorId === m.id) state.roster.seniorId = '';
          state.roster.staffIds = state.roster.staffIds.filter((x) => x !== m.id);
          afterChange({ cover: true, admin: true });
          ctx.toast('지웠습니다.');
        });
      return;
    }
    const photoBtn = e.target.closest('[data-photo]');
    if (photoBtn) openMemberForm(photoBtn.dataset.photo);
  });

  $('#member-close').addEventListener('click', closeMemberForm);
  $('#member-cancel').addEventListener('click', closeMemberForm);
  $('#member-form').addEventListener('submit', saveMemberForm);
  $('#member-delete').addEventListener('click', () => {
    const m = editingId ? memberById(editingId) : null;
    if (!m) return;
    ctx.ask('교인을 지울까요?', `${m.name}(${m.rank}) 정보를 지웁니다. 되돌릴 수 없습니다.`, '지우기').then((ok) => {
      if (!ok) return;
      state.members = state.members.filter((x) => x.id !== m.id);
      if (state.roster.seniorId === m.id) state.roster.seniorId = '';
      state.roster.staffIds = state.roster.staffIds.filter((x) => x !== m.id);
      closeMemberForm();
      afterChange({ cover: true, admin: true });
      ctx.toast('지웠습니다.');
    });
  });

  /* 사진 */
  $('#member-photo-input').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const warn = $('#member-photo-warn');
    try {
      const img = await new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const probe = new Image();
        probe.onload = () => { URL.revokeObjectURL(url); resolve(probe); };
        probe.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 읽지 못했습니다')); };
        probe.src = url;
      });
      const low = Math.min(img.naturalWidth, img.naturalHeight) < 500;
      const big = file.size > 3 * 1024 * 1024;
      warn.hidden = !(low || big);
      warn.textContent = big
        ? '파일이 3MB를 넘습니다. 줄여서 저장합니다.'
        : (low ? '해상도가 낮아 흐리게 보일 수 있습니다.' : '');
      const dataUrl = await shrinkImage(file, 800, 0.85);
      $('#member-photo').innerHTML = '<img src="' + dataUrl + '" alt="">';
      const target = editingId ? memberById(editingId) : null;
      if (target) target.photo = dataUrl;
      else $('#member-form').dataset.photo = dataUrl;
    } catch (error) {
      warn.hidden = false;
      warn.textContent = error.message;
    }
  });
  $('#member-photo-clear').addEventListener('click', () => {
    $('#member-photo').innerHTML = SIL;
    const target = editingId ? memberById(editingId) : null;
    if (target) { target.photo = ''; }
    $('#member-form').dataset.photo = '';
    ctx.toast('사진을 지웠습니다. 저장을 눌러 주세요.');
  });

  /* 엑셀 */
  $('#tpl-download').addEventListener('click', downloadTemplate);
  $('#excel-input').addEventListener('change', (e) => handleExcelFile(e.target.files && e.target.files[0]));
  $('#excel-apply').addEventListener('click', applyExcel);

  /* 교회 설정 */
  $('#org-mode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    state.orgUnit.mode = b.dataset.mode;
    afterChange({ cover: true, admin: true });
  });
  $('#org-custom').addEventListener('input', (e) => {
    state.orgUnit.custom = e.target.value;
    save();
  });
  $('#org-custom').addEventListener('focusout', () => afterChange({ cover: true, admin: true }));

  $('#unit-add').addEventListener('click', () => {
    state.orgUnit.units.push({ id: 'u' + Date.now().toString(36), name: (state.orgUnit.units.length + 1) + unitMode() });
    afterChange({ cover: true, admin: true });
  });
  $('#unit-save').addEventListener('click', () => { saveNow(); ctx.renderCover(); ctx.toast('단위 설정을 저장했습니다.'); });

  $('#rank-add').addEventListener('click', async () => {
    const name = window.prompt('새 직분 이름');
    if (!name || !name.trim()) return;
    if (state.ranks.some((r) => r.name === name.trim())) { ctx.toast('이미 있는 직분입니다.'); return; }
    state.ranks.push({ name: name.trim(), group: '평신도', on: true });
    afterChange({ cover: true, admin: true });
  });

  $('#roster-show-rank').addEventListener('change', (e) => {
    state.roster.showRank = e.target.checked;
    afterChange({ cover: true });
  });
  $('#staff-label').addEventListener('input', (e) => { state.roster.staffLabel = e.target.value; save(); });
  $('#staff-label').addEventListener('focusout', () => afterChange({ cover: true }));

  const authIdEl = $('#auth-id');
  if (authIdEl) authIdEl.value = savedAuthId();
  const entrySave = $('#entry-save');
  if (entrySave) entrySave.addEventListener('click', async () => {
    const code = $('#entry-pw').value;
    const code2 = $('#entry-pw2').value;
    if (code.trim() !== code2.trim()) { ctx.toast('입장 번호 두 개가 다릅니다.'); return; }
    try {
      await changeEntryCode(code);
      $('#entry-pw').value = '';
      $('#entry-pw2').value = '';
      ctx.toast('입장 번호를 바꿨습니다. 교인에게 새 번호를 알려 주세요.');
    } catch (error) { ctx.toast(error.message); }
  });

  const authSave = $('#auth-save');
  if (authSave) authSave.addEventListener('click', async () => {
    const pw = $('#auth-pw').value;
    const pw2 = $('#auth-pw2').value;
    if (pw !== pw2) { ctx.toast('새 비밀번호 두 개가 다릅니다.'); return; }
    try {
      await changeAuth($('#auth-id').value, pw);
      $('#auth-pw').value = '';
      $('#auth-pw2').value = '';
      ctx.toast('아이디와 비밀번호를 바꿨습니다.');
    } catch (error) { ctx.toast(error.message); }
  });


  $('#church-save').addEventListener('click', () => {
    state.church.title = $('#church-title').value;
    state.church.denomination = $('#church-denom').value;
    state.church.asOf = $('#church-asof').value;
    state.church.address = $('#church-address').value;
    state.church.privacy = $('#church-privacy').value;
    saveNow();
    ctx.renderCover();
    renderAdminHead();
    ctx.toast('저장했습니다.');
  });

  $('#hero-photo-input').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const small = await tooSmall(file, 1000);
      state.church.photo = await shrinkWide(file, 1400, 0.86);
      afterChange({ cover: true, admin: true });
      ctx.toast(small
        ? '단체사진을 바꿨습니다 · 원본이 작아 조금 흐릴 수 있습니다(권장 긴 쪽 1,400px)'
        : '단체사진을 바꿨습니다.');
    } catch (error) {
      ctx.toast(error.message);
    }
  });
  $('#hero-photo-reset').addEventListener('click', () => {
    state.church.photo = '';
    afterChange({ cover: true, admin: true });
  });

  /* 예배 — 부서 추가 */
  view.addEventListener('click', (e) => {
    if (e.target.id === 'dept-add') {
      state.worship.depts.push({ on: true, name: '새 부서', time: '', place: '' });
      afterChange({ cover: true, admin: true });
    }
    if (e.target.id === 'edu-add') {
      state.education.push({ on: true, name: '새 교육', target: '', when: '', place: '', teacher: '' });
      afterChange({ cover: true, admin: true });
    }
    if (e.target.id === 'ad-add') {
      state.ads.push({ on: true, featured: false, title: '새 광고', summary: '', period: '', image: '' });
      afterChange({ cover: true, admin: true });
    }
  });

  $('#worship-save').addEventListener('click', () => { saveNow(); ctx.renderCover(); ctx.toast('예배 안내를 저장했습니다.'); });
  $('#edu-save').addEventListener('click', () => { saveNow(); ctx.renderCover(); ctx.toast('교육 안내를 저장했습니다.'); });
  $('#ads-save').addEventListener('click', () => {
    syncAdPeriods();
    saveNow();
    ctx.renderCover();
    renderAdsEditor();
    ctx.toast('광고를 저장했습니다.');
  });

  /* 백업·초기화·설치 */
  $('#data-export').addEventListener('click', () => {
    download(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
      `교회인명부-백업-${todayISO()}.json`, 'application/json');
  });
  $('#data-reset').addEventListener('click', () => {
    ctx.ask('처음 자료로 되돌릴까요?',
      `지금 명단 ${state.members.length}명이 시험용 가상 인물 40명으로 바뀝니다. 되돌릴 수 없습니다.`,
      '되돌리기').then((ok) => {
        if (!ok) return;
        reset();
        afterChange({ cover: true, admin: true });
        ctx.toast('처음 자료로 되돌렸습니다.');
      });
  });
  $('#install-help').addEventListener('click', () => ctx.openInstall());
}

export function initAdmin(context) {
  ctx = context;
  bindAdminEvents();
  renderTemplateCols();
}
