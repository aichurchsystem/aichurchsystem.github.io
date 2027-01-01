/**
 * officer-board.js — 임원 게시판 (읽기 전용).
 *
 *   · 표지의 「노회 임원」 박스를 연속 세 번 누르면 비밀번호를 묻는다(한 번 누르기는 아무 일도 없다).
 *   · 비밀번호는 처음에 OFFICER_PW. 관리자가 바꾸면 서버(Script Properties OFFICER_PW, SHA-256 해시)가 기준이다.
 *     서버에 새 기능이 아직 없거나 연결이 안 되면 이 기본값과 해시를 견준다.
 *   · 비밀번호가 맞으면 곧바로 게시판이 열린다 — 갈래: 공지사항 / 회계 보고
 *     (회계 보고 안의 작은 칸: 주간 보고 · 월간 보고 · 1회계 (4~9월) · 2회계 (10~3월) ·
 *      전체 회계 (4월~다음 해 3월) · 노회비 납부 현황).
 *   · 글은 data/officer-board.json 에서 읽는다. 쓰기·수정 기능은 없다.
 *   · 「닫기」를 누르면 다시 잠긴다(다음에는 비밀번호를 다시 묻는다).
 */

/* 임원 게시판 기본 비밀번호 — 앱 안에서 이 글자가 있는 곳은 여기 한 곳뿐이다.
 * 영문자는 대소문자를 가리지 않는다(입력을 소문자로 낮춰 해시한다 — 2027-01-01 목사님 확정 Jesus91). */
const OFFICER_PW = 'jesus91';

/** 영문자는 대소문자를 가리지 않는다 — 해시는 늘 소문자로 낮춘 값으로 만든다(한글·숫자는 그대로). */
function normalizeOfficerPw(text) {
  return String(text == null ? '' : text).trim().toLowerCase();
}

const DATA_URL = new URL('../data/officer-board.json', import.meta.url).href;

const FINANCE_SECTIONS = ['weekly', 'monthly', 'h1', 'h2', 'all', 'dues'];

const $ = (sel) => document.querySelector(sel);

let sheetMod = null;
let itemsCache = null;
let unlocked = false;
let state = { kind: 'notice', section: 'weekly' };
let tapTimes = [];

async function api() {
  if (!sheetMod) sheetMod = await import('./sheet.js');
  return sheetMod;
}

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ── 비밀번호 해시(서버와 같은 SHA-256 hex) ───────── */

async function sha256Hex(text) {
  try {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (err) { /* 무시 */ }
  return '';
}

let defaultHashPromise = null;
function defaultHash() {
  if (!defaultHashPromise) defaultHashPromise = sha256Hex(OFFICER_PW);
  return defaultHashPromise;
}

async function matchesDefault(text, hash) {
  const expected = await defaultHash();
  if (hash && expected) return hash === expected;
  return String(text) === OFFICER_PW;
}

/** 비밀번호가 맞는가 — 서버가 기준, 서버가 아직 모르면 기본값. */
async function verifyPassword(text) {
  const norm = normalizeOfficerPw(text);
  const hash = await sha256Hex(norm);
  try {
    const mod = await api();
    if (hash && mod && typeof mod.officerPassCheck === 'function') {
      const res = await mod.officerPassCheck(hash);
      if (res && res.ok === true) return true;
      // 서버에 비밀번호가 아직 정해지지 않았거나(officer-pass-not-set) 새 기능이 없으면 기본값으로 견준다.
      const useDefault = (res && res.error === 'officer-pass-not-set') || (mod.isUnknownAction && mod.isUnknownAction(res));
      if (!useDefault) return false; // 서버가 분명히 거절
    }
  } catch (err) { /* 서버 연결 실패 — 기본값으로 견준다 */ }
  return matchesDefault(norm, hash);
}

/* ── 비밀번호 입력 창 ─────────────────────────────── */

function setGateError(message) {
  const node = $('#officer-gate-error');
  if (!node) return;
  node.textContent = message || '';
  node.hidden = !message;
}

function openGate() {
  const gate = $('#officer-gate');
  const input = $('#officer-pw');
  if (!gate) return;
  setGateError('');
  if (input) input.value = '';
  gate.hidden = false;
  setTimeout(() => { if (input) input.focus(); }, 30);
}

function closeGate() {
  const gate = $('#officer-gate');
  if (gate) gate.hidden = true;
  setGateError('');
  const input = $('#officer-pw');
  if (input) input.value = '';
}

/* ── 게시판 ───────────────────────────────────────── */

async function loadItems() {
  if (itemsCache) return itemsCache;
  const res = await fetch(DATA_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error('게시판 자료를 읽지 못했습니다.');
  const json = await res.json();
  const list = Array.isArray(json) ? json : (json && Array.isArray(json.items) ? json.items : []);
  itemsCache = list.filter((it) => it && it.title);
  return itemsCache;
}

function splitRank(value) {
  const text = String(value || '').trim();
  const match = text.match(/^(.*?)\s*(목사|강도사|전도사|장로|선교사|권사|집사)$/);
  if (!match || !match[1].trim()) return { name: text, rank: '' };
  return { name: match[1].trim(), rank: match[2] };
}

/** 서버에 임원 명단(OFFICER_IDS)이 없을 때의 기본값.
 *  1) 시트 「임원」 명단(org.officers)의 이름과 같은 회원 — 실제 노회 임원 8명.
 *  2) 이름이 맞지 않으면 노회 직책이 있는 회원. 단 회원 구분(정회원·언권회원 등)은 직책이 아니므로 뺀다. */
const MEMBER_STATUS = ['정회원', '준회원', '협동회원', '언권회원'];

function defaultOfficerIds(seed) {
  const members = (seed && seed.members) || [];
  const officers = ((seed && seed.org && seed.org.officers) || []).map((o) => splitRank(o.name).name).filter(Boolean);
  if (officers.length) {
    const matched = members.filter((m) => officers.includes(String(m.name || '').trim())).map((m) => m.id);
    if (matched.length) return matched;
  }
  return members.filter((m) => {
    const p = String(m.position || '').trim();
    return p && !MEMBER_STATUS.includes(p);
  }).map((m) => m.id);
}

async function officerList() {
  const seed = window.__DIRECTORY_SEED__ || {};
  const members = seed.members || [];
  const byId = new Map(members.map((m) => [m.id, m]));
  let ids = null;
  try {
    const mod = await api();
    if (mod && typeof mod.officerIds === 'function') {
      const res = await mod.officerIds();
      if (res && res.ok === true && Array.isArray(res.ids) && res.set !== false) ids = res.ids;
    }
  } catch (err) { /* 서버 연결 실패 → 기본값 */ }
  if (!ids) ids = defaultOfficerIds(seed);
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

function formatDate(value) {
  const text = String(value || '').trim();
  const m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return text;
  return `${m[1]}.${String(m[2]).padStart(2, '0')}.${String(m[3]).padStart(2, '0')}`;
}

function visibleItems(all) {
  const list = all.filter((it) => {
    if (state.kind === 'notice') return it.kind === 'notice';
    if (it.kind !== 'finance') return false;
    return it.section === state.section;
  });
  return list.slice().sort((a, b) => {
    if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
    return String(b.date || '').localeCompare(String(a.date || ''));
  });
}

function renderBody(all, officers) {
  const box = $('#ob-body');
  if (!box) return;
  const list = visibleItems(all);
  const empty = state.kind === 'notice'
    ? '아직 올라온 공지가 없습니다.'
    : '이 칸에 올라온 회계 보고가 아직 없습니다.';
  const articles = list.length
    ? list.map((it) => `
      <article class="ob-item${it.pinned ? ' is-pinned' : ''}">
        <div class="ob-item-head">
          ${it.pinned ? '<span class="ob-pin">고정</span>' : ''}
          <h3 class="ob-item-title">${esc(it.title)}</h3>
          <span class="ob-item-date">${esc(formatDate(it.date))}</span>
        </div>
        ${it.body ? `<p class="ob-item-body">${esc(it.body)}</p>` : ''}
      </article>`).join('')
    : `<p class="ob-empty">${empty}</p>`;

  const officerRows = officers.length
    ? officers.map((m) => {
      const who = splitRank(m.name);
      const bits = [who.rank, m.church].filter(Boolean).join(' · ');
      return `<li><span class="ob-of-role">${esc(m.position || '')}</span>` +
        `<span class="ob-of-name">${esc(who.name)}</span>` +
        `<span class="ob-of-meta">${esc(bits)}</span></li>`;
    }).join('')
    : '<li class="ob-of-none">노회 임원으로 표시된 분이 아직 없습니다.</li>';

  box.innerHTML = articles + `
    <section class="ob-officers" aria-label="노회 임원">
      <h3 class="ob-officers-title">노회 임원</h3>
      <ul class="ob-officers-list">${officerRows}</ul>
    </section>`;
}

function paintTabs() {
  document.querySelectorAll('.ob-tab').forEach((tab) => {
    const on = tab.dataset.kind === state.kind;
    tab.classList.toggle('is-on', on);
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const subtabs = $('#ob-subtabs');
  if (subtabs) subtabs.hidden = state.kind !== 'finance';
  document.querySelectorAll('.ob-subtab').forEach((tab) => {
    const on = tab.dataset.section === state.section;
    tab.classList.toggle('is-on', on);
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

async function openBoard() {
  const layer = $('#officer-board-layer');
  if (!layer) return;
  unlocked = true;
  state = { kind: 'notice', section: 'weekly' };
  paintTabs();
  const box = $('#ob-body');
  if (box) box.innerHTML = '<p class="ob-empty">불러오는 중입니다…</p>';
  layer.hidden = false;
  layer.scrollTop = 0;
  try {
    const [all, officers] = await Promise.all([loadItems(), officerList()]);
    renderBody(all, officers);
  } catch (err) {
    if (box) box.innerHTML = '<p class="ob-empty">게시판 자료를 읽지 못했습니다. 인터넷 연결을 확인해 주세요.</p>';
  }
}

function closeBoard() {
  const layer = $('#officer-board-layer');
  if (layer) layer.hidden = true;
  unlocked = false;
  state = { kind: 'notice', section: 'weekly' };
  const box = $('#ob-body');
  if (box) box.innerHTML = '';
}

/* ── 붙이기 ───────────────────────────────────────── */

function bind() {
  const card = document.getElementById('cover-officers-card');
  if (card) {
    card.addEventListener('click', () => {
      const now = Date.now();
      tapTimes = tapTimes.filter((t) => now - t < 1400);
      tapTimes.push(now);
      if (tapTimes.length >= 3) {
        tapTimes = [];
        if (unlocked) return;
        openGate();
      }
    });
  }

  const gate = $('#officer-gate');
  const gateForm = $('#officer-gate-form');
  const pwInput = $('#officer-pw');
  const gateSubmit = $('#officer-gate-submit');
  const gateClose = $('#officer-gate-close');
  const gateCancel = $('#officer-gate-cancel');

  if (gateClose) gateClose.addEventListener('click', closeGate);
  if (gateCancel) gateCancel.addEventListener('click', closeGate);
  if (gate) gate.addEventListener('click', (e) => { if (e.target === gate) closeGate(); });

  if (gateForm) {
    gateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pw = (pwInput.value || '').trim();
      if (!pw) { setGateError('비밀번호를 넣어 주세요.'); return; }
      setGateError('');
      if (gateSubmit) { gateSubmit.disabled = true; gateSubmit.textContent = '확인하는 중…'; }
      try {
        const ok = await verifyPassword(pw);
        if (ok) {
          closeGate();
          await openBoard();
        } else {
          setGateError('비밀번호가 맞지 않습니다.');
          if (pwInput) { pwInput.value = ''; pwInput.focus(); }
        }
      } finally {
        if (gateSubmit) { gateSubmit.disabled = false; gateSubmit.textContent = '열기'; }
      }
    });
  }
  if (pwInput) pwInput.addEventListener('input', () => setGateError(''));

  document.querySelectorAll('.ob-tab').forEach((tab) => {
    tab.addEventListener('click', async () => {
      state.kind = tab.dataset.kind === 'finance' ? 'finance' : 'notice';
      paintTabs();
      try { renderBody(await loadItems(), await officerList()); } catch (err) { /* 그대로 */ }
    });
  });
  document.querySelectorAll('.ob-subtab').forEach((tab) => {
    tab.addEventListener('click', async () => {
      state.section = FINANCE_SECTIONS.includes(tab.dataset.section) ? tab.dataset.section : 'weekly';
      state.kind = 'finance';
      paintTabs();
      try { renderBody(await loadItems(), await officerList()); } catch (err) { /* 그대로 */ }
    });
  });

  const boardClose = $('#officer-board-close');
  const boardLayer = $('#officer-board-layer');
  if (boardClose) boardClose.addEventListener('click', closeBoard);
  if (boardLayer) boardLayer.addEventListener('click', (e) => { if (e.target === boardLayer) closeBoard(); });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (boardLayer && !boardLayer.hidden) closeBoard();
    else if (gate && !gate.hidden) closeGate();
  });

  // 관리자 화면 안내문의 기본 비밀번호 글자도 이 상수 한 곳에서 가져온다.
  const def = document.getElementById('officer-pw-default');
  if (def) def.textContent = OFFICER_PW;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
else bind();
