/**
 * app.js — 인명부 화면.
 * 앱 진입 → 노회 코드 확인 → 표지(메인) → 검색 → 결과 → 상세 → 관리자.
 * 표지에서는 누구의 이름도 보이지 않는다. 검색어가 있을 때만 결과가 나온다.
 */

import {
  filterMembers,
  isChoseongOnly,
  matchesNameChoseong,
  sortMembers,
  groupBySachal,
  distinctValues,
  initialOf
} from './search.js';
import { storage, isValidTenantId, makeCredential, verifyCredential, newSession } from './storage.js';
import {
  $, $$, escapeHtml, debounce, toast, confirmDialog, telHref, smsHref,
  formatDate, lockScroll, onEscape
} from './util.js';
import { setupAdmin } from './admin.js';

const state = {
  tenantId: '',
  code: '',
  org: null,
  members: [],
  churches: [],
  query: '',
  sachal: '',
  rank: '',
  position: '',
  sort: 'name',
  detailId: '',
  adminSession: null,
  admin: null,
  ready: false,
  page: 'cover' // cover | results | org
};

/* ── 화면 전환 ─────────────────────────────────────── */

const views = {
  enter: $('#view-enter'),
  directory: $('#view-directory'),
  admin: $('#view-admin')
};

const pages = {
  cover: $('#page-cover'),
  results: $('#page-results'),
  org: $('#page-org')
};

function showView(name) {
  Object.entries(views).forEach(([key, node]) => { node.hidden = key !== name; });
  lockScroll(false);
  window.scrollTo(0, 0);
}

function showPage(name) {
  state.page = name;
  document.body.dataset.page = name;
  Object.entries(pages).forEach(([key, node]) => { if (node) node.hidden = key !== name; });
  window.scrollTo(0, 0);
}

function showEnter(message = '') {
  showView('enter');
  const err = $('#enter-error');
  if (message) {
    err.textContent = message;
    err.hidden = false;
  } else {
    err.hidden = true;
  }
  $('#org-code').focus();
}

/* ── 글자 크기 ─────────────────────────────────────── */

const FONT_ZOOM = { '보통': 1, '크게': 1.14, '아주 크게': 1.3 };

export function applyFontScale(scale) {
  const value = FONT_ZOOM[scale] ? scale : '보통';
  document.body.dataset.font = value;
  $$('#font-size button, .font-btns button').forEach((btn) => {
    btn.classList.toggle('is-on', btn.dataset.size === value);
  });
}

/* ── 노회 정보를 화면에 채운다 ──────────────────────── */

function applyOrg(org) {
  document.title = `${org.title || '노회 인명부'}${org.presbytery ? ' · ' + org.presbytery : ''}`;

  $('#cover-denom').textContent = org.denomination || '';
  $('#cover-title').textContent = org.title || '노회 인명부';
  $('#cover-term').textContent = [org.term, org.asOf].filter(Boolean).join(' · ');

  const subtitle = $('#cover-subtitle');
  if (subtitle) {
    subtitle.textContent = org.subtitle || '';
    subtitle.hidden = !org.subtitle;
  }

  const hint = $('#cover-hint');
  if (hint) {
    hint.textContent = org.searchHint || '이름을 검색해 주세요 · 초성(예: ㅂㅅ)과 부분 일치도 찾습니다';
  }
  const lead = $('#cover-privacy');
  if (lead) {
    lead.textContent = org.coverLead || '명단은 검색한 분만 보입니다.';
  }

  const emblem = $('#cover-emblem');
  if (emblem) {
    const src = org.logo || new URL('../assets/emblem-white.png', import.meta.url).href;
    if (emblem.getAttribute('src') !== src) emblem.src = src;
    emblem.alt = `${org.denomination || '교단'} 로고`;
  }

  const footSeal = $('#foot-seal');
  if (footSeal) {
    footSeal.src = org.logo || new URL('../assets/emblem-color.png', import.meta.url).href;
  }

  // 로고를 바꾸면 파비콘도 함께 바꾼다.
  const icon = document.querySelector('link[rel="icon"]');
  if (icon && org.logo) icon.href = org.logo;

  // 단체 사진 — 어둡게 덮지 않고 사진 그대로 크게 보여 준다(사진 위에 글자 없음).
  const photo = org.heroPhoto || org.heroImage || '';
  const photoBox = $('#cover-photo');
  const photoImg = $('#cover-photo-img');
  if (photoBox && photoImg) {
    photoBox.hidden = !photo;
    if (photo) {
      if (photoImg.getAttribute('src') !== photo) photoImg.src = photo;
      photoImg.alt = `${org.presbytery || '노회'} 단체 사진`;
    }
  }
  $('#privacy-text').textContent =
    org.notice || org.privacyNote || '본 인명부는 회원 전용 자료입니다.';
  $('#foot-contact-title').textContent = org.contactNote || '인명부 관리 및 수정 문의';
  $('#foot-admin').textContent = splitRank(org.adminLabel).rank
    ? `${String(org.adminLabel).replace(/(목사|강도사|전도사|장로|선교사)$/, ' $1')}`
    : org.adminLabel || '';
  const tel = $('#foot-tel');
  tel.textContent = org.adminPhone || '';
  tel.href = telHref(org.adminPhone) || '#';
  tel.hidden = !org.adminPhone;
  $('#foot-dev').textContent = org.developer ? `앱개발자: ${org.developer}` : '';
  $('#foot-copy').textContent = org.copyright || '';
  $('#enter-dev').textContent = org.developer || '';

  renderOrgLists(org);

  // 입력 폼에서 쓸 값 목록
  const memberChurchNames = distinctValues(state.members, 'church');
  fillDatalist('#dl-rank', mergeValues(org.ranks, distinctValues(state.members, 'rank')));
  fillDatalist('#dl-position', mergeValues(org.positions, distinctValues(state.members, 'position')));
  fillDatalist('#dl-sachal', mergeValues(org.sachals, distinctValues(state.members, 'sachal')));
  fillDatalist('#dl-church', mergeValues(memberChurchNames, (state.churches || []).map((c) => c.name)));
  fillDatalist('#dl-churchrole', mergeValues(['담임목사', '부목사', '은퇴목사', '원로목사', '교육전도사'], distinctValues(state.members, 'churchRole')));
  fillDatalist('#dl-school', distinctValues(state.members, 'school'));
  fillDatalist('#dl-degree', distinctValues(state.members, 'degree'));

  renderCoverFilters();

  $('#admin-org').textContent = [org.presbytery, org.term].filter(Boolean).join(' · ');
  $('#tenant-code').textContent = state.code || '';
  applyFontScale(org.fontScale || '보통');
}

function mergeValues(preferred = [], extra = []) {
  return Array.from(new Set([...(preferred || []), ...(extra || [])].filter(Boolean)));
}

/** '홍길동목사' → { name: '홍길동', rank: '목사' } — 이름과 직분 사이를 띄어 쓴다. */
export function splitRank(value) {
  const text = String(value || '').trim();
  const match = text.match(/^(.*?)(\s*)(목사|강도사|전도사|장로|선교사|권사|집사)$/);
  if (!match || !match[1].trim()) return { name: text, rank: '' };
  return { name: match[1].trim(), rank: match[3] };
}

function fillDatalist(selector, values) {
  const node = $(selector);
  if (!node) return;
  node.innerHTML = values.map((v) => `<option value="${escapeHtml(v)}"></option>`).join('');
}

/**
 * 화면에 보일 시찰 목록 — 관리자가 [시찰 설정]에서 정한 순서를 먼저 따르고,
 * 자료에만 있는 시찰은 뒤에 붙인다. 회원이 아직 없는 시찰도 칩에 보인다.
 */
function sachalChipValues() {
  const configured = ((state.org && state.org.sachals) || []).map((v) => String(v || '').trim()).filter(Boolean);
  const extra = distinctValues(state.members, 'sachal').filter((v) => !configured.includes(v));
  return Array.from(new Set(configured.concat(extra)));
}

/* ── 임원·교육 명단 ───────────────────────────────── */

function listItems(list) {
  return (list || []).filter((o) => o && (o.name || o.role));
}

/** 임원·교육 줄 하나 — 직책 + 이름(직분은 띄어 쓴다). */
function officerRow(o) {
  const who = splitRank(o.name);
  return `<li><span class="role">${escapeHtml(o.role || '')}</span><span class="who">${escapeHtml(who.name)}${who.rank ? ` <em>${escapeHtml(who.rank)}</em>` : ''}</span></li>`;
}

function renderOrgLists(org) {
  const officers = listItems(org.officers);
  const education = listItems(org.education && org.education.members);

  // 표지 — 임원 명단이 검색창보다 먼저 보인다.
  const coverCard = $('#cover-officers-card');
  if (coverCard) {
    coverCard.hidden = officers.length === 0;
    $('#cover-officers-title').textContent = org.officersTitle || '노회 임원';
    const coverList = $('#cover-officers-list');
    if (coverList) coverList.innerHTML = officers.map(officerRow).join('');
  }

  const officersCard = $('#officers-card');
  const educationCard = $('#education-card');
  const empty = $('#org-empty');
  if (officersCard) {
    officersCard.hidden = officers.length === 0;
    $('#officers-title').textContent = org.officersTitle || '노회 임원';
    if (officers.length) {
      $('#officers').innerHTML = officers.map(officerRow).join('');
    }
  }
  if (educationCard) {
    educationCard.hidden = education.length === 0;
    $('#education-title').textContent = (org.education && org.education.title) || '교육 명단';
    if (education.length) {
      $('#education').innerHTML = education.map(officerRow).join('');
    }
  }
  if (empty) empty.hidden = officers.length > 0 || education.length > 0;
  const head = $('#org-head-title');
  if (head) head.textContent = org.officersTitle || '노회 임원';
}

/* ── 표지 통계 ────────────────────────────────────── */

function updateCoverFacts() {
  const node = $('#cover-facts');
  if (!node) return;
  const total = state.members.length;
  const sachals = sachalChipValues().length;
  const churches = (state.churches || []).length;
  const parts = [];
  if (total) parts.push(`<li><b>${total}</b><span>노회원</span></li>`);
  if (sachals) parts.push(`<li><b>${sachals}</b><span>시찰</span></li>`);
  if (churches) parts.push(`<li><b>${churches}</b><span>교회</span></li>`);
  node.innerHTML = parts.join('');
  node.hidden = parts.length === 0;
}

/* ── 칩·목록 ──────────────────────────────────────── */

function chipRow(container, values, current, onPick, allLabel = '전체', extra = null) {
  if (!container) return;
  const items = [{ value: '', label: allLabel }]
    .concat(values.map((v) => ({ value: v, label: v })))
    .concat(extra ? [extra] : []);
  container.innerHTML = items
    .map(
      (item) =>
        `<button type="button" class="chip${item.value === current ? ' is-on' : ''}" data-value="${escapeHtml(item.value)}" aria-pressed="${item.value === current}">${escapeHtml(item.label)}</button>`
    )
    .join('');
  container.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => onPick(btn.dataset.value));
  });
}

function renderChips() {
  const org = state.org || {};
  const hasUnassigned = state.members.some((m) => !m.sachal);
  // 표지에서 고른 시찰·직분은 그 권역에 사람이 없어도 결과 화면 칩에 남겨 선택 상태를 보여 준다.
  const sachalValues = sachalChipValues();
  if (state.sachal && state.sachal !== '__none__' && !sachalValues.includes(state.sachal)) {
    sachalValues.push(state.sachal);
  }
  chipRow(
    $('#chips-sachal'),
    sachalValues,
    state.sachal,
    (v) => {
      state.sachal = v;
      renderChips();
      renderList();
    },
    '전체',
    hasUnassigned ? { value: '__none__', label: '미지정' } : null
  );
  // 직분은 표지의 다섯 권역(목사·강도사·전도사·선교사·장로)을 먼저 두고, 자료에 있는 다른 직분을 뒤에 붙인다.
  const rankValues = Array.from(new Set([...COVER_RANKS, ...distinctValues(state.members, 'rank', org.ranks)]));
  chipRow($('#chips-rank'), rankValues, state.rank, (v) => {
    state.rank = v;
    renderChips();
    renderList();
  });
  const positions = distinctValues(state.members, 'position', org.positions);
  $('#position-row').hidden = positions.length === 0;
  if (positions.length) {
    chipRow($('#chips-position'), positions, state.position, (v) => {
      state.position = v;
      renderChips();
      renderList();
    });
  }
}

/* ── 표지의 시찰·직분 권역 칩 ─────────────────────
 * 표지 검색창 아래에서 시찰이나 직분 하나를 누르면, 그 권역의 명단을 바로 보여 준다.
 * (표지에는 여전히 누구의 이름도 미리 그리지 않는다 — 누른 권역만 나온다.)
 */

const COVER_RANKS = ['목사', '강도사', '전도사', '선교사', '장로'];

function coverChips(container, values, current) {
  if (!container) return;
  const row = container.closest('.cover-filter-row');
  if (row) row.hidden = values.length === 0;
  container.innerHTML = values
    .map(
      (v) =>
        `<button type="button" class="chip cover-chip${v === current ? ' is-on' : ''}" data-value="${escapeHtml(v)}" aria-pressed="${v === current}">${escapeHtml(v)}</button>`
    )
    .join('');
}

function renderCoverFilters() {
  const sachals = sachalChipValues();
  coverChips($('#cover-chips-sachal'), sachals, state.sachal);
  coverChips($('#cover-chips-rank'), COVER_RANKS, state.rank);
}

/** 표지에서 권역 칩을 눌렀을 때 — 그 권역만 골라 결과 화면으로 간다. */
function goCoverFilter(key, value) {
  if (key === 'sachal') state.sachal = value;
  else if (key === 'rank') state.rank = value;
  else state.position = value;

  // 표지 검색창에 이름이 적혀 있으면 그 이름과 권역을 함께 건다.
  const cover = $('#q');
  const typed = cover ? cover.value.trim() : '';
  if (typed) {
    state.query = typed;
    syncQueryInputs(typed);
  }

  showPage('results');
  renderChips();
  renderList();
}

function badgeClass(rank) {
  const known = ['목사', '강도사', '전도사', '장로', '선교사'];
  return `badge rank-${known.includes(rank) ? rank : '기타'}`;
}

function memberCard(member) {
  const initial = escapeHtml(initialOf(member.name));
  const photo = member.photo
    ? `<img src="${escapeHtml(member.photo)}" alt="" loading="lazy" onerror="this.remove()">`
    : initial;
  const metaParts = [member.church, member.sachal].filter(Boolean);
  if (!metaParts.length && member.position) metaParts.push(member.position);
  const meta = metaParts.length
    ? metaParts.map(escapeHtml).join('<span class="dot">·</span>')
    : '<span class="member-none">소속 미기재</span>';
  return `
    <button type="button" class="member-card" data-id="${escapeHtml(member.id)}" aria-label="${escapeHtml(member.name)} 상세 보기">
      <span class="avatar">${photo}</span>
      <span class="member-main">
        <span class="member-name-line">
          <span class="member-name">${escapeHtml(member.name)}</span>
          ${member.rank ? `<span class="${badgeClass(member.rank)}">${escapeHtml(member.rank)}</span>` : ''}
        </span>
        <span class="member-meta">${meta}</span>
      </span>
      <span class="member-tail">
        <span class="member-phone">${escapeHtml(member.mobile || '')}</span>
        <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>
      </span>
    </button>`;
}

function hasQuery() {
  return !!String(state.query || '').trim() || !!(state.sachal || state.rank || state.position);
}

function renderList() {
  const list = $('#member-list');
  const empty = $('#member-empty');
  const summary = $('#result-summary');
  if (!list) return;

  // 검색어가 비면 아무도 그리지 않는다 (전체 명단 노출 금지).
  if (!hasQuery()) {
    list.innerHTML = '';
    list.hidden = true;
    if (empty) empty.hidden = true;
    if (summary) summary.innerHTML = '검색 결과 <b>0</b>명';
    return;
  }

  const filtered = filterMembers(state.members, {
    query: state.query,
    sachal: state.sachal,
    rank: state.rank,
    position: state.position
  });
  const order = (state.org && state.org.sachals) || [];
  const sorted = sortMembers(filtered, state.sort, order);

  let html = '';
  if (state.sort === 'sachal') {
    groupBySachal(sorted).forEach((group) => {
      html += `<div class="sachal-head">${escapeHtml(group.sachal)}<span class="count">${group.members.length}명</span></div>`;
      html += group.members.map(memberCard).join('');
    });
  } else {
    html = sorted.map(memberCard).join('');
  }

  list.innerHTML = html;
  list.hidden = sorted.length === 0;
  if (empty) empty.hidden = sorted.length !== 0;
  if (summary) summary.innerHTML = `검색 결과 <b>${sorted.length}</b>명`;

  // 아무도 없을 때의 안내 — 이름을 친 것이 아니라 권역만 골라 빈 경우에는 그에 맞게 말한다.
  const emptyTitle = $('#member-empty .empty-title');
  const emptySub = $('#member-empty .empty-sub');
  const emptyBtn = $('#empty-reset');
  if (emptyTitle && emptySub && emptyBtn) {
    const filterOnly = !String(state.query || '').trim() && !!(state.sachal || state.rank || state.position);
    if (sorted.length === 0 && filterOnly) {
      emptyTitle.textContent = '이 권역에 해당하는 분이 없습니다.';
      emptySub.textContent = '시찰이나 직분을 다른 값으로 골라 보세요.';
      emptyBtn.textContent = '표지로 돌아가기';
    } else {
      emptyTitle.textContent = '일치하는 사람이 없습니다.';
      emptySub.textContent = '이름의 일부나 초성(예: ㄱㅅㅁ)으로 다시 검색해 보세요.';
      emptyBtn.textContent = '검색어 지우기';
    }
  }
}

/* ── 검색 ─────────────────────────────────────────── */

function syncQueryInputs(value) {
  const cover = $('#q');
  const result = $('#q-result');
  if (cover && cover.value !== value) cover.value = value;
  if (result && result.value !== value) result.value = value;
  const clearCover = $('#q-clear');
  const clearResult = $('#q-result-clear');
  if (clearCover) clearCover.hidden = value.length === 0;
  if (clearResult) clearResult.hidden = value.length === 0;
}

function goResults(rawQuery) {
  const value = String(rawQuery ?? '').trim();
  if (!value) {
    toast('찾으실 분의 이름을 넣어 주세요.');
    return;
  }
  state.query = value;
  syncQueryInputs(value);
  showPage('results');
  renderChips();
  renderList();
  const input = $('#q-result');
  if (input) {
    input.focus();
    const end = input.value.length;
    try { input.setSelectionRange(end, end); } catch { /* 무시 */ }
  }
}

function backToCover(keepQuery = false) {
  if (!keepQuery) {
    state.query = '';
    state.sachal = '';
    state.rank = '';
    state.position = '';
    syncQueryInputs('');
    renderList();
    renderCoverFilters();
  }
  showPage('cover');
  const input = $('#q');
  if (input) input.focus();
}

function applyQuery(value) {
  state.query = value;
  $('#q-clear').hidden = value.length === 0;
  $('#q-result-clear').hidden = value.length === 0;
  if (!value.trim()) {
    backToCover();
    return;
  }
  renderList();
}

/* ── 상세 ─────────────────────────────────────────── */

const detailLayer = $('#detail-layer');
const photoLayer = $('#photo-layer');
let releaseDetailEsc = null;

function churchOf(member) {
  return (state.churches || []).find((c) => c.name === member.church) || null;
}

function yearsSince(value) {
  const raw = String(value || '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  const start = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(start.getTime())) return '';
  const now = new Date();
  let years = now.getFullYear() - start.getFullYear();
  const before = now.getMonth() < start.getMonth() ||
    (now.getMonth() === start.getMonth() && now.getDate() < start.getDate());
  if (before) years -= 1;
  return years >= 0 ? `${years}년 차` : '';
}

/* 상세에 보여 줄 항목 — 화면과 저장 이미지가 같은 목록을 쓴다. */
function detailRows(member, church) {
  const rows = [];
  const push = (label, value, kind = '') => {
    if (!value) return;
    rows.push({ label, value: String(value), kind });
  };

  const sachal = member.sachal || (church && church.sachal) || '';
  push('이름', member.name);
  if (member.nickname) push('별칭', member.nickname);
  push('시찰', sachal);
  push('직분', member.rank);
  push('교회직책', member.churchRole);
  push('소속교회', member.church);
  push('휴대전화', member.mobile, 'tel');
  push('유선전화', member.phone, 'tel');
  push('생년월일', formatDate(member.birth));
  push('전도사고시', formatDate(member.evangelistExamDate));
  push('강도사인허', formatDate(member.licentiateExamDate));
  push('목사안수일', formatDate(member.ordinationDate));
  if (member.ordinationDate) push('목사안수년수', yearsSince(member.ordinationDate));
  push('교단가입일', formatDate(member.denominationJoinDate));
  push('노회전입일', formatDate(member.joinedDate));
  push('학교', member.school);
  push('학위', member.degree);
  push('주소', member.address);
  push('노회직책', member.position);
  push('회원 구분', member.status);
  push('공개 범위', member.visibility);
  push('기타', member.note);
  return rows;
}

/* ── 상세를 한 장의 이미지로 (1080×1920) ─────────── */

const IMG_W = 1080;
const IMG_H = 1920;
const FONT_SERIF = '"Noto Serif KR", "Nanum Myeongjo", "Apple SD Gothic Neo", serif';
const FONT_SANS = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

function appIsIOSDevice() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function loadImageFile(src) {
  return new Promise((resolve, reject) => {
    if (!src) { reject(new Error('no-src')); return; }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('load-fail'));
    img.src = src;
  });
}

function drawCoverPhoto(ctx, img, x, y, w, h, focus = 0.2) {
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x - (dw - w) / 2, y - (dh - h) * focus, dw, dh);
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapLines(ctx, text, maxWidth, maxLines = 6) {
  const out = [];
  const NO_START = ')]},.!?:;·%';
  String(text).split('\n').forEach((para) => {
    let line = '';
    for (const ch of para) {
      const test = line + ch;
      const limit = NO_START.includes(ch) ? maxWidth * 1.08 : maxWidth;
      if (line && ctx.measureText(test).width > limit) { out.push(line); line = ch; }
      else line = test;
    }
    out.push(line);
  });
  return out.slice(0, maxLines);
}

async function buildDetailImage(member) {
  const org = state.org || {};
  const rows = detailRows(member, churchOf(member));
  const canvas = document.createElement('canvas');
  canvas.width = IMG_W;
  canvas.height = IMG_H;
  const ctx = canvas.getContext('2d');

  // 바탕 — 남색 그라데이션
  const base = ctx.createLinearGradient(0, 0, IMG_W * 0.5, IMG_H);
  base.addColorStop(0, '#284867');
  base.addColorStop(0.5, '#1A3352');
  base.addColorStop(1, '#0F1D2C');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, IMG_W, IMG_H);

  // 배경 사진(어둡게 덮은 상태 그대로)
  const scene = member.background || member.photo || '';
  if (scene) {
    try {
      const img = await loadImageFile(scene);
      ctx.save();
      ctx.globalAlpha = 0.5;
      drawCoverPhoto(ctx, img, 0, 0, IMG_W, IMG_H, 0.28);
      ctx.restore();
    } catch { /* 사진 없이 글자만으로 저장한다 */ }
  }
  const veil = ctx.createLinearGradient(0, 0, 0, IMG_H * 0.6);
  veil.addColorStop(0, 'rgba(16, 32, 52, .66)');
  veil.addColorStop(0.55, 'rgba(15, 30, 50, .84)');
  veil.addColorStop(1, 'rgba(13, 26, 44, .94)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, IMG_W, IMG_H * 0.6);

  // 사각 인물 사진(금테)
  const size = 400;
  const px = (IMG_W - size) / 2;
  const py = 78;
  ctx.save();
  roundRectPath(ctx, px, py, size, size, 14);
  ctx.clip();
  let drewPhoto = false;
  if (member.photo) {
    try {
      const img = await loadImageFile(member.photo);
      drawCoverPhoto(ctx, img, px, py, size, size, 0.16);
      drewPhoto = true;
    } catch { drewPhoto = false; }
  }
  if (!drewPhoto) {
    const fill = ctx.createLinearGradient(px, py, px + size, py + size);
    fill.addColorStop(0, '#35597F');
    fill.addColorStop(1, '#1E3A5F');
    ctx.fillStyle = fill;
    ctx.fillRect(px, py, size, size);
    ctx.fillStyle = '#F2E3C4';
    ctx.font = `700 150px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initialOf(member.name) || '·', IMG_W / 2, py + size / 2);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(201, 169, 109, .9)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, px + 1.5, py + 1.5, size - 3, size - 3, 13);
  ctx.stroke();

  // 이름
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  let nameSize = 74;
  ctx.font = `700 ${nameSize}px ${FONT_SERIF}`;
  while (nameSize > 40 && ctx.measureText(String(member.name || '')).width > 840) {
    nameSize -= 4;
    ctx.font = `700 ${nameSize}px ${FONT_SERIF}`;
  }
  ctx.fillStyle = '#FFFDF7';
  ctx.fillText(String(member.name || ''), IMG_W / 2, py + size + 88);

  // 금색 가름선
  const ruleY = py + size + 120;
  const rule = ctx.createLinearGradient(IMG_W / 2 - 110, 0, IMG_W / 2 + 110, 0);
  rule.addColorStop(0, 'rgba(201, 169, 109, 0)');
  rule.addColorStop(0.5, 'rgba(201, 169, 109, .85)');
  rule.addColorStop(1, 'rgba(201, 169, 109, 0)');
  ctx.fillStyle = rule;
  ctx.fillRect(IMG_W / 2 - 110, ruleY, 220, 2);

  // 직분 · 교회
  const sub = [member.churchRole || member.rank, member.church || member.sachal].filter(Boolean).join(' · ');
  let subSize = 34;
  ctx.font = `500 ${subSize}px ${FONT_SANS}`;
  while (subSize > 22 && ctx.measureText(sub).width > 860) {
    subSize -= 2;
    ctx.font = `500 ${subSize}px ${FONT_SANS}`;
  }
  ctx.fillStyle = '#DCC08A';
  ctx.fillText(sub, IMG_W / 2, ruleY + 58);

  // 항목 목록 — 남은 높이에 맞춰 글자 크기를 고른다.
  const listTop = 760;
  const footerH = 150;
  const padX = 96;
  const labelW = 250;
  const valueX = padX + labelW + 24;
  const valueW = IMG_W - valueX - padX;
  const available = IMG_H - listTop - footerH - 36;

  let fs = 31;
  let laid = [];
  for (; fs >= 18; fs -= 1) {
    const lh = Math.round(fs * 1.32);
    laid = rows.map((row) => {
      ctx.font = `600 ${fs}px ${FONT_SANS}`;
      const lines = wrapLines(ctx, row.value, valueW, 4);
      return { ...row, lines, h: Math.max(fs + 18, lines.length * lh + 14) };
    });
    if (laid.reduce((sum, row) => sum + row.h, 0) <= available) break;
  }

  // 크림 바탕
  ctx.fillStyle = '#FBF7EE';
  ctx.fillRect(0, listTop, IMG_W, IMG_H - listTop);
  ctx.fillStyle = 'rgba(201, 169, 109, .55)';
  ctx.fillRect(0, listTop, IMG_W, 3);

  let y = listTop + 30;
  const used = laid.reduce((sum, row) => sum + row.h, 0);
  const leftover = Math.max(0, available - used);
  const extra = laid.length ? Math.min(26, leftover / laid.length) : 0;
  y += Math.max(0, (leftover - extra * laid.length) / 2);
  const labelFs = Math.max(18, Math.round(fs * 0.86));
  laid.forEach((row) => {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `400 ${labelFs}px ${FONT_SANS}`;
    ctx.fillStyle = '#8B929D';
    ctx.fillText(row.label, padX, y + 6);
    ctx.font = `600 ${fs}px ${FONT_SANS}`;
    ctx.fillStyle = '#1D2836';
    row.lines.forEach((line, i) => ctx.fillText(line, valueX, y + (fs >= 26 ? 2 : 4) + i * Math.round(fs * 1.32)));
    y += row.h + extra;
    ctx.strokeStyle = 'rgba(230, 220, 199, .95)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, y - 0.5);
    ctx.lineTo(IMG_W - padX, y - 0.5);
    ctx.stroke();
  });

  // 하단 표시
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const footY = IMG_H - footerH + 58;
  ctx.font = `700 27px ${FONT_SERIF}`;
  ctx.fillStyle = '#234268';
  ctx.fillText(`${org.presbytery || '노회'} 인명부`, IMG_W / 2, footY);
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = '#8B929D';
  const notice = `본 인명부는 ${org.presbytery || '노회'} 회원 전용 자료입니다`;
  wrapLines(ctx, notice, 900, 2).forEach((line, i) => ctx.fillText(line, IMG_W / 2, footY + 38 + i * 30));

  return canvas;
}

let savedImageUrl = '';

function closeSavedImage() {
  const layer = $('#save-layer');
  if (layer) layer.hidden = true;
  const img = $('#save-preview-img');
  if (img) img.removeAttribute('src');
  if (savedImageUrl) { URL.revokeObjectURL(savedImageUrl); savedImageUrl = ''; }
  lockScroll(false);
}

async function saveDetailImage() {
  const member = currentDetailMember();
  if (!member) return;
  const fileName = `${String(member.name || '인명부').replace(/[\\/:*?"<>|]/g, '')}_인명부.png`;
  let canvas;
  try {
    canvas = await buildDetailImage(member);
  } catch {
    toast('이미지를 만들지 못했습니다.');
    return;
  }
  canvas.toBlob((blob) => {
    if (!blob) { toast('이미지를 만들지 못했습니다.'); return; }
    if (savedImageUrl) URL.revokeObjectURL(savedImageUrl);
    savedImageUrl = URL.createObjectURL(blob);
    const img = $('#save-preview-img');
    img.src = savedImageUrl;
    img.alt = `${member.name} 인명부 이미지`;
    const link = $('#save-download');
    link.href = savedImageUrl;
    link.download = fileName;
    const kb = Math.max(1, Math.round(blob.size / 1024));
    const ios = appIsIOSDevice();
    $('#save-guide').innerHTML = ios
      ? '아래 이미지를 <b>길게 눌러</b> [사진에 저장]을 고르면 사진첩에 저장됩니다.<br>'
        + `<span class="save-meta">${kb}KB · 1080×1920</span>`
      : `파일 이름 <b>${escapeHtml(fileName)}</b>으로 내려받았습니다. 저장되지 않았으면 [내려받기]를 누르세요.<br>`
        + `<span class="save-meta">${kb}KB · 1080×1920</span>`;
    $('#save-layer').hidden = false;
    lockScroll(true);
    if (!ios) { try { link.click(); } catch { /* 내려받기가 막혀도 미리보기는 보인다 */ } }
  }, 'image/png');
}

function openDetail(member) {
  state.detailId = member.id;
  const church = churchOf(member);

  const photo = member.photo
    ? `<img src="${escapeHtml(member.photo)}" alt="${escapeHtml(member.name)} 사진">`
    : `<span class="medallion-initial">${escapeHtml(initialOf(member.name))}</span>`;
  const avatar = $('#detail-avatar');
  avatar.innerHTML = photo;
  avatar.classList.toggle('has-photo', !!member.photo);
  avatar.setAttribute('aria-label', member.photo ? `${member.name} 사진 크게 보기` : `${member.name} 사진 없음`);
  $('#detail-name').textContent = member.name;
  $('#detail-sub').textContent = [member.churchRole || member.rank, member.church || member.sachal]
    .filter(Boolean)
    .join(' · ');

  const bg = $('#detail-bg');
  if (bg) {
    const scene = member.background || member.photo || '';
    bg.style.backgroundImage = scene ? `url("${scene}")` : '';
    bg.classList.toggle('is-photo', !member.background && !!member.photo);
  }

  const phone = member.mobile || '';
  const call = $('#detail-call');
  const sms = $('#detail-sms');
  call.href = telHref(phone) || '#';
  sms.href = smsHref(phone) || '#';
  call.setAttribute('aria-label', `${member.name}에게 전화하기`);
  call.hidden = !phone;
  sms.hidden = !phone;
  if (!phone) {
    call.href = '#';
    sms.href = '#';
  }

  const rows = detailRows(member, church);

  $('#detail-info').innerHTML = rows
    .map((row) => {
      let value = escapeHtml(row.value);
      if (row.kind === 'tel') value = `<a href="${telHref(row.value)}">${value}</a>`;
      return `<div class="row"><dt>${escapeHtml(row.label)}</dt><dd>${value}</dd></div>`;
    })
    .join('');

  // 소속교회 사진 — 있으면 상세 아래에 테두리 없이 넓게 보여 준다.
  const churchPhoto = $('#detail-church-photo');
  if (churchPhoto) {
    const src = (church && church.photo) || '';
    churchPhoto.hidden = !src;
    if (src) {
      $('#detail-church-img').src = src;
      $('#detail-church-cap').textContent = [church.name, church.seniorPastor && `담임 ${church.seniorPastor}`]
        .filter(Boolean)
        .join(' · ');
    }
  }

  $$('.font-btns button').forEach((btn) => btn.classList.toggle('is-on', btn.dataset.size === (document.body.dataset.font || '보통')));

  $('#detail-admin-actions').hidden = !state.adminSession;
  detailLayer.hidden = false;
  lockScroll(true);
  $('#detail-close').focus();
  if (!releaseDetailEsc) releaseDetailEsc = onEscape(closeDetail);
}

function closeDetail() {
  detailLayer.hidden = true;
  state.detailId = '';
  lockScroll(false);
  if (releaseDetailEsc) { releaseDetailEsc(); releaseDetailEsc = null; }
}

function openPhoto(src, alt = '') {
  if (!src) {
    toast('등록된 사진이 없습니다.');
    return;
  }
  const img = $('#photo-zoom-img');
  img.src = src;
  img.alt = alt;
  photoLayer.hidden = false;
  lockScroll(true);
}

function closePhoto() {
  photoLayer.hidden = true;
  $('#photo-zoom-img').removeAttribute('src');
  lockScroll(false);
}

function currentDetailMember() {
  return state.members.find((m) => m.id === state.detailId) || null;
}

/* ── 설치·브라우저 안내 ───────────────────────────── */

function installHints() {
  const ua = navigator.userAgent;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER\(inapp/i.test(ua);
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const install = $('#cover-install');
  const installText = $('#cover-install-text');
  const appNote = $('#cover-appnote');

  if (appNote) {
    appNote.hidden = !inApp;
    if (inApp) {
      appNote.innerHTML = '<b>지금은 카카오톡 같은 앱 안에서 열려 있습니다.</b><br>오른쪽 위 ⋯ 를 누르고 [다른 브라우저로 열기]를 골라 크롬이나 사파리에서 열어 주세요. 그래야 설치와 저장이 됩니다.';
    }
  }

  if (!install) return;
  if (standalone) {
    // 이미 설치된 앱으로 열렸다 — 주소창이 없으니 설치 안내는 숨긴다.
    install.hidden = true;
    return;
  }
  install.hidden = false;
  if (installText) {
    installText.innerHTML = isIOS
      ? '<b>아이폰·아이패드</b> — 사파리 아래 <b>공유</b> 단추를 누르고 <b>[홈 화면에 추가]</b>를 고르면 앱처럼 열립니다.'
      : '<b>안드로이드</b> — 오른쪽 위 <b>⋮</b> 를 누르고 <b>[앱 설치]</b> 또는 <b>[홈 화면에 추가]</b>를 고르면 앱처럼 열립니다.';
  }
}

/* ── 노회 코드 정하기 ─────────────────────────────── */

async function resolveTenant() {
  const url = new URL(window.location.href);
  const fromUrl = (url.searchParams.get('org') || '').trim().toLowerCase();

  if (fromUrl) {
    // 주소창에서는 코드를 지운다(공유용 링크로만 쓰고, 화면·기록에는 남기지 않는다).
    url.searchParams.delete('org');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    if (!isValidTenantId(fromUrl)) {
      showEnter('노회 코드는 8자 이상이어야 합니다. 다시 확인해 주세요.');
      return;
    }
    const resolved = await storage().resolveCode(fromUrl);
    if (!resolved) {
      showEnter('노회 코드를 확인해 주세요. 등록되지 않은 코드입니다.');
      return;
    }
    await enterDirectory(fromUrl, resolved);
    return;
  }

  const saved = storage().savedOrgCode();
  if (saved) {
    const resolved = await storage().resolveCode(saved);
    if (resolved) {
      await enterDirectory(saved, resolved);
      return;
    }
    storage().forgetOrg();
  }
  showEnter();
}

async function enterDirectory(code, resolved) {
  state.tenantId = resolved.orgId;
  state.code = code;
  state.org = resolved.org;
  // 관리자 기기가 아니면, 앱을 열 때 자료 파일이 바뀌었는지 보고 최신 명단으로 맞춘다.
  const credential = await storage().getCredential(resolved.orgId);
  if (!credential) await storage().refreshFromFile(resolved.orgId);
  state.members = await storage().listMembers(resolved.orgId);
  state.churches = await storage().listChurches(resolved.orgId);
  state.adminSession = await storage().getSession(resolved.orgId);
  storage().rememberOrg(code);
  applyOrg(resolved.org);
  updateCoverFacts();
  renderChips();
  renderList();
  showPage('cover');
  showView('directory');
  state.ready = true;
}

/* ── 관리자 연결 ─────────────────────────────────── */

const ctx = {
  state,
  storage,
  toast,
  confirmDialog,
  makeCredential,
  verifyCredential,
  newSession,
  openDetail,
  closeDetail,
  getMember: currentDetailMember,
  applyFontScale,
  async reloadMembers() {
    state.members = await storage().listMembers(state.tenantId);
    state.churches = await storage().listChurches(state.tenantId);
  },
  afterMembersChanged() {
    state.org = state.org || {};
    applyOrg(state.org);
    updateCoverFacts();
    renderList();
  },
  showDirectory() {
    showPage('cover');
    showView('directory');
  },
  applyOrg(org) {
    state.org = org;
    applyOrg(org);
    updateCoverFacts();
    renderList();
  },
  logoutToEntry() {
    showEnter('로그아웃되었습니다. 노회 코드를 입력해 주세요.');
    $('#org-code').value = '';
  },
  async pushToSheet(member) {
    return pushMemberToSheet(member);
  },
  async changeSheetAdmin(nextId, nextPw) {
    const mod = await sheetModule();
    if (!mod || !mod.configured()) return;
    try {
      await mod.changeAdmin({ id: nextId, pw: nextPw });
      mod.rememberAdmin(nextId, nextPw);
      toast('시트의 관리자 비밀번호도 함께 바뀌었습니다.');
    } catch (err) {
      toast(`시트의 관리자 비밀번호는 바뀌지 않았습니다. (${err && err.message ? err.message : '연결 오류'})`, 7000);
    }
  }
};

/* ── 구글 시트 ────────────────────────────────────── */

let sheetApi = null;

/** sheet.js 는 배포본에만 있다. 없으면(오프라인 단일 파일) 조용히 넘어간다. */
async function sheetModule() {
  if (sheetApi !== null) return sheetApi;
  if (location.protocol === 'file:') {
    sheetApi = false;
    return false;
  }
  try {
    sheetApi = await import(new URL('sheet.js', import.meta.url).href);
  } catch (err) {
    sheetApi = false;
  }
  return sheetApi;
}

function sheetNote(text, isError) {
  const node = $('#sheet-state');
  if (!node) return;
  node.textContent = text;
  node.classList.toggle('is-error', !!isError);
}

/** 시트에서 받은 자료로 화면·기기 저장을 맞춘다. */
async function applySheetData(data) {
  const mod = await sheetModule();
  if (!mod || !data || !data.members) return false;
  const base = window.__SEED_BASE__ || window.__DIRECTORY_SEED__;
  const merged = mod.mergeSeed(base, data);
  state.org = merged.org;
  state.members = merged.members;
  state.churches = merged.churches;
  try {
    if (storage().replaceMembers) await storage().replaceMembers(state.tenantId, state.members);
    if (storage().replaceChurches) await storage().replaceChurches(state.tenantId, state.churches);
  } catch (err) {
    /* 기기 저장이 안 되어도 화면은 최신 자료로 그린다 */
  }
  applyOrg(state.org);
  updateCoverFacts();
  renderList();
  return true;
}

async function pushMemberToSheet(member) {
  const mod = await sheetModule();
  if (!mod || !mod.configured() || !member) return;
  try {
    await mod.saveMember(member);
    toast('시트에 저장했습니다. 다른 기기에도 반영됩니다.', 3200);
    sheetNote(`마지막 반영 ${new Date().toISOString().slice(0, 10)} (앱에서 저장)`);
  } catch (err) {
    toast(`시트에 저장하지 못했습니다. 이 기기에만 저장되었습니다. (${err && err.message ? err.message : '연결 오류'})`, 7000);
    sheetNote('시트에 저장하지 못했습니다. 이 기기에만 저장된 상태입니다.', true);
  }
}

/* ── 이벤트 ───────────────────────────────────────── */

function bindDirectory() {
  const coverInput = $('#q');
  const resultInput = $('#q-result');

  $('#cover-search').addEventListener('submit', (e) => {
    e.preventDefault();
    goResults(coverInput.value);
  });

  /* 입력할 때마다(초성 포함) 바로 아래에 후보를 띄운다 */
  const suggestBox = $('#cover-suggest');
  const runSuggest = debounce(() => {
    if (!suggestBox) return;
    const q = coverInput.value.trim();
    if (!q) { suggestBox.hidden = true; suggestBox.innerHTML = ''; return; }
    const hits = filterMembers(state.members, { query: q });
    if (!hits.length) {
      suggestBox.innerHTML = '<div class="sg-none">그런 이름이 없습니다. 다른 초성이나 글자로 찾아보세요.</div>';
      suggestBox.hidden = false;
      return;
    }
    // 이름이 맞는 사람을 앞으로 (소속 교회만 걸린 사람은 뒤로)
    const ranked = q.split('').some(Boolean) && hits.slice().sort((a, b) => {
      const as = matchesNameChoseong(a, q) ? 0 : 1;
      const bs = matchesNameChoseong(b, q) ? 0 : 1;
      return as - bs;
    });
    const shown = (ranked || hits).slice(0, 8);
    // 후보에는 이름만 보여 준다(직함·교회·시찰은 붙이지 않는다).
    suggestBox.innerHTML = shown.map((m) => {
      const face = m.photo
        ? `<span class="sg-photo"><img src="${escapeHtml(m.photo)}" alt=""></span>`
        : `<span class="sg-photo sg-photo-empty">${escapeHtml(initialOf(m.name))}</span>`;
      return `<button type="button" data-id="${escapeHtml(m.id)}">` + face +
        `<span class="sg-name">${escapeHtml(m.name)}</span>` +
        `</button>`;
    }).join('') + (hits.length > shown.length
      ? `<div class="sg-more">${hits.length}명 중 ${shown.length}명 표시 · 찾기를 누르면 전체</div>` : '');
    suggestBox.hidden = false;
  }, 120);

  if (suggestBox) {
    suggestBox.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-id]');
      if (!btn) return;
      const m = state.members.find((x) => x.id === btn.dataset.id);
      suggestBox.hidden = true;
      if (m) openDetail(m);
    });
  }

  coverInput.addEventListener('input', () => {
    $('#q-clear').hidden = coverInput.value.length === 0;
    runSuggest();
  });

  $('#q-clear').addEventListener('click', () => {
    coverInput.value = '';
    $('#q-clear').hidden = true;
    if (suggestBox) { suggestBox.hidden = true; suggestBox.innerHTML = ''; }
    coverInput.focus();
  });

  const onResultSearch = debounce(() => {
    applyQuery(resultInput.value);
  }, 120);
  resultInput.addEventListener('input', onResultSearch);
  resultInput.addEventListener('search', onResultSearch);

  $('#q-result-clear').addEventListener('click', () => {
    resultInput.value = '';
    backToCover();
  });

  $('#results-back').addEventListener('click', () => backToCover());
  [['#cover-chips-sachal', 'sachal'], ['#cover-chips-rank', 'rank']].forEach(([selector, key]) => {
    const box = $(selector);
    if (!box) return;
    box.addEventListener('click', (event) => {
      const btn = event.target.closest('.cover-chip');
      if (!btn || !btn.dataset.value) return;
      goCoverFilter(key, btn.dataset.value);
    });
  });
  $('#org-back').addEventListener('click', () => showPage('cover'));
  $('#cover-officers').addEventListener('click', () => showPage('org'));

  $('#sort').addEventListener('change', (e) => {
    state.sort = e.target.value;
    renderList();
  });

  $('#empty-reset').addEventListener('click', () => {
    resultInput.value = '';
    backToCover();
  });

  $('#member-list').addEventListener('click', (e) => {
    const card = e.target.closest('.member-card');
    if (!card) return;
    const member = state.members.find((m) => m.id === card.dataset.id);
    if (member) openDetail(member);
  });

  $('#detail-close').addEventListener('click', closeDetail);
  detailLayer.addEventListener('click', (e) => { if (e.target === detailLayer) closeDetail(); });

  $('#detail-avatar').addEventListener('click', () => {
    const member = currentDetailMember();
    if (member && member.photo) openPhoto(member.photo, `${member.name} 사진`);
  });
  photoLayer.addEventListener('click', closePhoto);
  $('#photo-zoom-img').addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !photoLayer.hidden) closePhoto();
  });

  $$('.font-btns button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.org = { ...state.org, fontScale: btn.dataset.size };
      applyFontScale(btn.dataset.size);
      $$('.font-btns button').forEach((b) => b.classList.toggle('is-on', b === btn));
    });
  });

  const imageBtn = $('#detail-image');
  if (imageBtn) imageBtn.addEventListener('click', saveDetailImage);
  ['#save-close', '#save-close2'].forEach((sel) => {
    const btn = $(sel);
    if (btn) btn.addEventListener('click', closeSavedImage);
  });
  const saveLayer = $('#save-layer');
  if (saveLayer) {
    saveLayer.addEventListener('click', (event) => {
      if (event.target === saveLayer) closeSavedImage();
    });
  }

  $('#detail-edit').addEventListener('click', () => {
    const member = currentDetailMember();
    if (member) state.admin.openForm(member);
  });

  $('#detail-del').addEventListener('click', () => {
    const member = currentDetailMember();
    if (member) state.admin.remove(member);
  });

  $('#open-admin').addEventListener('click', () => {
    showView('admin');
    state.admin.open();
  });

  // 구글 시트 — 마지막 반영 시각과 [시트에서 새로고침]
  (async () => {
    const mod = await sheetModule();
    const row = $('#sheet-row');
    if (!mod || !mod.configured()) {
      if (row) row.hidden = true;
      return;
    }
    if (row) row.hidden = false;
    const cached = mod.loadCache();
    sheetNote(cached && cached.updatedAt ? `마지막 반영 ${cached.updatedAt}` : '시트와 연결되어 있습니다.');

    const btn = $('#sheet-refresh');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      sheetNote('시트에서 받는 중입니다…');
      try {
        const data = await mod.fetchSheet();
        mod.saveCache(data);
        await applySheetData(data);
        sheetNote(`마지막 반영 ${data.updatedAt || ''}`);
        toast('시트에서 최신 명단을 받았습니다.');
      } catch (err) {
        sheetNote('시트에서 받지 못했습니다. 기기에 있는 자료로 보여 드립니다.', true);
        toast('시트에서 받지 못했습니다. 인터넷 연결을 확인해 주세요.', 4200);
      } finally {
        btn.disabled = false;
      }
    });
  })();

  window.addEventListener('online', () => { $('#offline-note').hidden = true; });
  window.addEventListener('offline', () => { $('#offline-note').hidden = false; });
  $('#offline-note').hidden = navigator.onLine !== false;

  $('#enter-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('#org-code').value.trim().toLowerCase();
    if (!isValidTenantId(code)) {
      showEnter('노회 코드는 8자 이상이어야 합니다. 다시 확인해 주세요.');
      return;
    }
    const resolved = await storage().resolveCode(code);
    if (!resolved) {
      showEnter('노회 코드를 확인해 주세요. 등록되지 않은 코드입니다.');
      return;
    }
    await enterDirectory(code, resolved);
  });

  $('#org-code').addEventListener('input', (e) => {
    $('#enter-submit').disabled = e.target.value.trim().length === 0;
    $('#enter-error').hidden = true;
  });
}

/* ── 시작 ─────────────────────────────────────────── */

async function boot() {
  bindDirectory();
  installHints();
  state.admin = setupAdmin(ctx);
  state.admin.bind();

  try {
    await storage().ready();
    await resolveTenant();
  } catch (err) {
    console.error(err);
    showEnter('인명부 자료를 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
  }

  // 회원용 단일 파일(오프라인)이나 file:// 로 열었을 때는 서비스 워커를 등록하지 않는다.
  if ('serviceWorker' in navigator && !window.__DIRECTORY_SEED__ && location.protocol !== 'file:') {
    try {
      await navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { scope: '../' });
    } catch (err) {
      console.warn('service worker 등록 실패', err);
    }
  }
}

/* ── 사진이 도착하면 화면을 다시 그린다 ─────────────
 * 사진은 로그인 뒤에 따로 받아 붙이므로, 도착하면 지금 보이는 화면을 새 자료로 다시 그린다.
 */
async function refreshAfterPhotos() {
  try {
    if (!state.tenantId) return;
    state.members = await storage().listMembers(state.tenantId);
    state.churches = await storage().listChurches(state.tenantId);
    if (state.org) applyOrg(state.org);
    updateCoverFacts();
    renderList();
    const open = currentDetailMember();
    if (open) openDetail(open);
  } catch (err) {
    console.warn('사진을 화면에 반영하지 못했습니다', err);
  }
}

window.addEventListener('imyeongbu:photos', refreshAfterPhotos);
if (window.__PHOTOS_READY__) setTimeout(refreshAfterPhotos, 0);

boot();
