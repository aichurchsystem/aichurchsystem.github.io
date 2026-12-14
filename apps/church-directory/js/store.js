/**
 * store.js — 앱의 자료 한 벌과 저장.
 *
 * 처음 열 때는 js/data.js 의 값을 복사해 쓰고, 그 뒤로는 관리자 화면에서
 * 고친 값을 브라우저(localStorage)에 담아 둔다. 서버는 쓰지 않는다.
 * (정적 PWA이므로 자료는 이 기기에만 있다. 기기를 바꾸면 JSON 백업으로 옮긴다.)
 */

const KEY = 'church-directory-dist:v2';
/* 이전 판이 브라우저에 남긴 자료(실제 이름이 들어 있던 것)는 지운다. */
try { localStorage.removeItem('church-directory-dist:v1'); localStorage.removeItem('church-directory:v1'); } catch (e) {}
const clone = (value) => JSON.parse(JSON.stringify(value));

/** 처음 자료 — data.js 의 복사본 */
export function defaults() {
  return clone(window.CHURCH_DATA);
}

/** 빠진 항목을 처음 값으로 채운다(앱을 고쳐 새 항목이 생겼을 때). */
function fill(target, base) {
  Object.keys(base).forEach((key) => {
    if (target[key] === undefined) {
      target[key] = clone(base[key]);
    } else if (
      base[key] && typeof base[key] === 'object' && !Array.isArray(base[key])
      && target[key] && typeof target[key] === 'object' && !Array.isArray(target[key])
    ) {
      fill(target[key], base[key]);
    }
  });
  return target;
}

function normalize(saved) {
  const base = defaults();
  const next = fill(saved && typeof saved === 'object' ? saved : base, base);
  if (!Array.isArray(next.members)) next.members = [];
  if (!Array.isArray(next.ranks) || !next.ranks.length) next.ranks = base.ranks;
  if (!next.church) next.church = base.church;
  if (!next.labels) next.labels = base.labels;
  if (!next.roster) next.roster = base.roster;
  next.roster.coverRanks = Array.isArray(next.roster.coverRanks) && next.roster.coverRanks.length
    ? next.roster.coverRanks.slice()
    : base.roster.coverRanks.slice();
  next.roster.staffIds = Array.isArray(next.roster.staffIds) ? next.roster.staffIds.slice() : [];
  next.roster.maxNames = Number(next.roster.maxNames) || 3;
  next.roster.foldAt = Number(next.roster.foldAt) || 8;
  return next;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return normalize(defaults());
    return normalize(JSON.parse(raw));
  } catch (error) {
    return normalize(defaults());
  }
}

/** 앱이 쓰는 자료 — 화면들은 이 하나를 함께 본다. */
export const state = load();

let timer = 0;
export function save({ silent = true } = {}) {
  clearTimeout(timer);
  return new Promise((resolve) => {
    timer = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
        state.meta = { ...(state.meta || {}), updatedAt: new Date().toISOString() };
        resolve(true);
      } catch (error) {
        if (!silent) console.warn('저장하지 못했습니다', error);
        resolve(false);
      }
    }, 120);
  });
}

export function saveNow() {
  clearTimeout(timer);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    return false;
  }
}

export function reset() {
  const base = defaults();
  Object.keys(state).forEach((key) => { delete state[key]; });
  Object.assign(state, base);
  saveNow();
  return state;
}

export function replaceAll(next) {
  const merged = normalize(next);
  Object.keys(state).forEach((key) => { delete state[key]; });
  Object.assign(state, merged);
  saveNow();
  return state;
}

/* ── 자료 도우미 ──────────────────────────────────── */

export const unitMode = () => (state.orgUnit.mode === '기타'
  ? (state.orgUnit.custom || '단위')
  : state.orgUnit.mode);

export const unitLabel = () => state.labels.unit.replace('{unit}', unitMode());

export const unitName = (id) => (state.orgUnit.units.find((u) => u.id === id) || {}).name || '';

export const activeRanks = () => state.ranks.filter((r) => r.on !== false).map((r) => r.name);

export const memberById = (id) => state.members.find((m) => m.id === id) || null;

/** 직분 순서(관리자 목록 순서) — 정렬에 쓴다. */
export function rankIndex(rank) {
  const i = state.ranks.findIndex((r) => r.name === rank);
  return i < 0 ? 999 : i;
}

/** 다음 교인 번호 */
export function nextNo() {
  return state.members.reduce((max, m) => Math.max(max, Number(m.no) || 0), 0) + 1;
}

/** 새 id */
export function newId() {
  let n = 1;
  const used = new Set(state.members.map((m) => m.id));
  while (used.has('m' + String(n).padStart(2, '0'))) n += 1;
  return 'm' + String(n).padStart(2, '0');
}

/* ── 날짜 ─────────────────────────────────────────── */

export const todayISO = () => {
  const d = new Date();
  const p = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** 여러 모양의 날짜를 YYYY-MM-DD 로. 못 읽으면 빈 글자. */
export function normalizeDate(value) {
  if (value == null) return '';
  const text = String(value).trim();
  if (!text) return '';
  // 엑셀 날짜 일련번호 (1899-12-30 기준)
  if (/^\d{5}$/.test(text)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(text) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const m = text.match(/^(\d{4})[-./년\s]*(\d{1,2})[-./월\s]*(\d{1,2})/);
  if (m) {
    return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
  }
  return '';
}

/** 010-0000-0000 으로. 형식이 아니면 빈 글자. */
export function normalizePhone(value) {
  const digits = String(value == null ? '' : value).replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('02')) {
    if (digits.length === 9) return `02-${digits.slice(2, 5)}-${digits.slice(5)}`;
    if (digits.length === 10) return `02-${digits.slice(2, 6)}-${digits.slice(6)}`;
    return '';
  }
  if (digits.length === 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  if (digits.length === 11) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  return '';
}
