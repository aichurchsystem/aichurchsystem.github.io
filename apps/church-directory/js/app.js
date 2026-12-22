/**
 * app.js — 교회 인명부의 화면.
 *
 * 표지 → 이름 검색 → 인물 상세. 예배·교육·광고 안내 시트, 직분별 명단 시트.
 * 관리자 화면은 admin.js 에 있고, 여기서는 로그인 확인과 화면 전환만 맡는다.
 */

import {
  state, unitLabel, unitName, activeRanks, memberById, rankIndex, todayISO, reset
} from './store.js';
import {
  initAdmin, renderAdmin, openAdminLogin, isLoggedIn, resetAuth,
  checkEntryCode, isEntryOpen, markEntryOpen, clearEntrySession, changeEntryCode, resetEntryCode
} from './admin.js';

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const SIL = '<svg class="pf-sil" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'
  + '<circle cx="12" cy="8.1" r="4.2"/><path d="M3.6 22c0-4.6 3.8-7.9 8.4-7.9s8.4 3.3 8.4 7.9z"/></svg>';

/** 사진 틀 — 사진이 없거나 깨지면 실루엣만 남는다. */
function photoBox(m, cls) {
  const src = m && m.photo;
  return '<span class="pf ' + cls + '">' + SIL
    + (src ? '<img src="' + esc(src) + '" alt="" onerror="this.remove()">' : '')
    + '</span>';
}

/* ══════════ 이름 검색 ══════════
   · 이름은 글자 그대로, 그리고 초성(ㄱㄴㄷ…ㅎ)으로도 찾는다.
   · 초성은 이름에만 — 직분·셀은 글자 그대로만 맞춘다.
   · 입력에 초성이 섞여도 된다(예: 박ㅈㅇ).            */

const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ',
  'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const JAMO = /[ㄱ-ㅎ]/;

const compact = (value) => String(value == null ? '' : value).replace(/\s+/g, '').toLowerCase();

/** 한글 음절을 초성으로, 나머지 글자는 그대로. 마태 → ㅁㅌ */
function toChosung(text) {
  return Array.from(text).map((ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) return CHO[Math.floor((code - 0xac00) / 588)];
    return ch;
  }).join('');
}

function matchesName(name, query) {
  const q = compact(query);
  if (!q) return true;
  const n = compact(name);
  if (n.includes(q)) return true;               // 글자 그대로
  if (!JAMO.test(q)) return false;              // 초성이 없으면 여기서 끝
  return toChosung(n).includes(toChosung(q));    // 초성 연속 일치(앞·중간)
}

/** 검색 한 사람 — 이름(글자·초성) / 직분 / 셀 */
function matchesMember(m, query) {
  const q = compact(query);
  if (!q) return false;
  if (matchesName(m.name, q)) return true;
  if (compact(m.rank).includes(q)) return true;
  if (compact(unitName(m.unit)).includes(q)) return true;
  if (compact(m.dept).includes(q)) return true;
  return false;
}

const searchState = { q: '', rank: '', dept: '', sort: 'name' };

/* ══════════ 예배 · 교육 · 광고 ══════════ */

const DAY_JOIN = (days) => {
  const j = (days || []).join('');
  if (j === '월화수목금') return '월~금';
  if (j === '월화수목금토') return '월~토';
  if (j === '월화수목금토일') return '매일';
  return j;
};

/** 예배 안내 — 켜 둔 항목 전부 (주일 1·2부, 새벽, 수요, 금요심야, 오후, 부서) */
function worshipLines() {
  const W = state.worship || {};
  const out = [];

  if (W.sunday && W.sunday.on !== false) {
    const parts = (W.sunday.parts || []).filter((p) => p.on !== false && p.time);
    if (parts.length) {
      out.push({
        name: '주일예배',
        time: parts.map((p) => (p.part ? p.part + ' ' : '') + p.time).join(' · '),
        place: W.sunday.place
      });
    }
  }
  if (W.dawn && W.dawn.on !== false && W.dawn.time) {
    out.push({
      name: '새벽예배',
      time: W.dawn.time + (W.dawn.days && W.dawn.days.length ? ' · ' + DAY_JOIN(W.dawn.days) : ''),
      place: W.dawn.place
    });
  }
  if (W.wednesday && W.wednesday.on !== false && W.wednesday.time) {
    out.push({ name: '수요예배', time: W.wednesday.time, place: W.wednesday.place });
  }
  if (W.friday && W.friday.on !== false && W.friday.time) {
    out.push({ name: '금요심야예배', time: W.friday.time, place: W.friday.place });
  }
  if (W.sundayPm && W.sundayPm.on !== false && W.sundayPm.time) {
    out.push({ name: W.sundayPm.name || '오후예배', time: W.sundayPm.time, place: W.sundayPm.place });
  }
  (W.depts || []).forEach((d) => {
    if (d.on !== false && d.name && d.time) out.push({ name: d.name, time: d.time, place: d.place });
  });
  return out;
}

/** 이번 주 광고 — 기간 안에 든 것만, 대표가 맨 앞 */
function activeAds() {
  const today = todayISO();
  const list = (state.ads || []).filter((a) => {
    if (a.on === false) return false;
    if (!a.period) return true;
    const m = String(a.period).split('~').map((x) => x.trim());
    if (m.length !== 2 || !m[0] || !m[1]) return true;
    return today >= m[0] && today <= m[1];
  });
  const featured = list.find((a) => a.featured);
  return featured ? [featured].concat(list.filter((a) => a !== featured)) : list;
}

/* ══════════ 표지 ══════════ */

function applyPhotoShape(w, h) {
  const page = $('#page-cover');
  const img = $('#cover-photo-img');
  if (!page) return;
  if (!w || !h) {
    page.style.setProperty('--ar', '1.67');
    page.style.removeProperty('--photo-url');
    if (img) img.style.objectPosition = '50% 45%';
    return;
  }
  const ar = w / h;
  page.style.setProperty('--ar', String(Math.round(ar * 1000) / 1000));
  if (img) img.style.objectPosition = ar >= 1.15 ? '50% 45%' : '50% 30%';
}

/** 첫 화면 왼쪽 칸 — 담임 + 사람이 있는 직분만(빈 칸 없음) */
function coverLeftCells() {
  const cells = [];
  const roster = state.roster;
  const senior = memberById(roster.seniorId)
    || state.members.find((m) => m.group === 'lead')
    || null;

  if (senior) {
    cells.push({
      kind: 'lead',
      label: roster.seniorLabel || '담임 목사',
      members: [senior],
      rank: senior.rank
    });
  }

  (roster.coverRanks || []).forEach((rank) => {
    if (senior && rank === senior.rank) {
      /* 담임이 이미 그 직분의 첫 칸 — 같은 직분의 다른 사람만 따로 */
      const rest = state.members.filter((m) => m.rank === rank
        && m.group !== 'staff' && m.id !== senior.id);
      if (!rest.length) return;
      cells.push({ kind: 'rank', label: rank, members: rest, rank });
      return;
    }
    const list = state.members.filter((m) => m.rank === rank && m.group !== 'staff');
    if (!list.length) return;              // 사람이 없으면 빈 칸을 두지 않는다
    cells.push({ kind: 'rank', label: rank, members: list, rank });
  });

  return cells;
}

function sortedByName(list) {
  return list.slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

function coverStaff() {
  const ids = state.roster.staffIds || [];
  const all = state.members.filter((m) => m.group === 'staff');
  const ordered = [];
  ids.forEach((id) => {
    const m = all.find((x) => x.id === id);
    if (m && !ordered.includes(m)) ordered.push(m);
  });
  all.forEach((m) => { if (!ordered.includes(m)) ordered.push(m); });
  return ordered;
}

function renderCoverRoll() {
  const showRank = state.roster.showRank !== false;
  const cells = coverLeftCells();
  const staff = coverStaff();
  const roll = $('#cover-roll');
  if (!roll) return;

  const cellHtml = (cell, i) => {
    /* 직분 표시를 끄면 이름만 — 다만 인원수로 접은 줄은 직분 이름이 있어야 뜻이 산다 */
    const hideRank = cell.kind !== 'lead' && !showRank;
    return '<button type="button" class="scene-cell' + (cell.kind === 'lead' ? ' is-lead' : '')
      + (i >= 2 ? ' is-wide' : '') + '" data-cell="' + i + '" data-hide-rank="' + (hideRank ? '1' : '0') + '">'
      + '<span class="rk">' + esc(cell.label) + '</span>'
      + '<span class="nm"></span>'
      + '</button>';
  };

  const staffItems = staff.slice(0, 4).map((m) => ({ member: m, more: 0 }));
  if (staff.length > 4) {
    staffItems[3] = { member: null, more: staff.length - 3 };
  }

  const staffHtml = staffItems.map((item) => {
    if (!item.member) {
      return '<li><button type="button" class="scene-staff-more" data-staff-more="1">'
        + '외 ' + item.more + '명</button></li>';
    }
    return '<li data-staff="' + esc(item.member.id) + '">'
      + '<span class="nm">' + esc(item.member.name) + '</span>'
      + (showRank && item.member.rank ? '<span class="rk">' + esc(item.member.rank) + '</span>' : '')
      + '</li>';
  }).join('');

  roll.classList.toggle('no-staff', staff.length === 0);
  roll.innerHTML =
    '<div class="scene-org-left">' + cells.map(cellHtml).join('') + '</div>'
    + '<div class="scene-org-div" aria-hidden="true"></div>'
    + '<div class="scene-org-right">'
    +   (staff.length
      ? '<p class="scene-org-cap">' + esc(state.roster.staffLabel || '부교역자') + '</p>'
        + '<ul class="scene-org-staff">' + staffHtml + '</ul>'
      : '')
    + '</div>';

  roll.dataset.cells = JSON.stringify(cells.map((c) => ({
    kind: c.kind,
    rank: c.rank || '',
    ids: c.members.map((m) => m.id),
    names: c.members.map((m) => m.name)
  })));

  fitCells();
}

/** 넘치면 이름을 줄이고 ‘외 N명’으로 접는다. 그래도 넘치면 ‘12명’. */
const measureCanvas = document.createElement('canvas');
const measureCtx = measureCanvas.getContext('2d');

function textWidth(text, el) {
  const cs = getComputedStyle(el);
  measureCtx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} / ${cs.lineHeight} ${cs.fontFamily}`;
  const spacing = parseFloat(cs.letterSpacing) || 0;
  return measureCtx.measureText(text).width + spacing * String(text).length;
}

function fitCells() {
  const roll = $('#cover-roll');
  if (!roll) return;
  const specs = JSON.parse(roll.dataset.cells || '[]');
  const maxNames = Math.max(1, Number(state.roster.maxNames) || 3);
  const foldAt = Math.max(2, Number(state.roster.foldAt) || 15);

  $$('.scene-cell', roll).forEach((el, index) => {
    const spec = specs[index];
    if (!spec) return;
    const nm = el.querySelector('.nm');
    const label = el.querySelector('.rk');
    if (!nm) return;
    if (label && el.dataset.hideRank === '1') label.style.display = 'none';
    let labelWidth = label && label.style.display !== 'none' ? label.getBoundingClientRect().width + 5 : 0;
    let room = el.clientWidth - labelWidth - 1;
    const names = spec.names;
    const total = names.length;

    const setText = (shown) => {
      const rest = total - shown.length;
      if (!shown.length) {
        /* 이름 없이 인원수만 — 직분 이름을 함께 보여 준다 */
        if (label && label.style.display === 'none') {
          label.style.display = '';
          labelWidth = label.getBoundingClientRect().width + 5;
          room = el.clientWidth - labelWidth - 1;
        }
        nm.textContent = `${total}명`;
        return;
      }
      nm.textContent = shown.join(' · ') + (rest > 0 ? ` 외 ${rest}명` : '');
    };

    /* 아주 많은 직분은 처음부터 인원수로 */
    if (total > foldAt) {
      setText([]);
      return;
    }

    const limit = Math.min(maxNames, total);
    for (let count = limit; count >= 1; count -= 1) {
      setText(names.slice(0, count));
      if (textWidth(nm.textContent, nm) <= room) return;
    }
    /* 이름 하나 + ‘외 N명’도 안 들어가면 인원수만 */
    if (total > 1) setText([]);
    else setText(names);
  });

  /* 오른쪽 부교역자 — 아주 긴 이름만 두 줄 폭을 넘지 않게 자른다 */
  $$('.scene-org-staff .nm', roll).forEach((nm) => {
    nm.style.maxWidth = '82px';
    nm.style.overflow = 'hidden';
    nm.style.textOverflow = 'ellipsis';
  });
}

function renderCoverInfo() {
  const c = state.church;
  $('#cover-title').textContent = c.title || '교회 인명부';
  $('#cover-denom').textContent = c.denomination || '';
  $('#cover-term').textContent = c.asOf || '';
  $('#cover-addr').textContent = c.address || '';
  $('#privacy-text').textContent = c.privacyShort || c.privacy || '';
  $('#login-org').textContent = c.name || '';

  const img = $('#cover-photo-img');
  const blank = $('#cover-photo-blank');
  const box = $('#cover-photo');
  const page = $('#page-cover');
  /* 기본 사진 — 저장된 값이 비어 있어도 표지 위에 사진이 보이게 한다. */
  const coverPhoto = c.photo || 'assets/church-photo.jpg';
  if (coverPhoto) {
    img.hidden = false;
    blank.hidden = true;
    box.classList.add('has-img');
    img.onload = function onload() { applyPhotoShape(this.naturalWidth, this.naturalHeight); };
    img.onerror = function onerror() {
      this.hidden = true;
      blank.hidden = false;
      box.classList.remove('has-img');
      applyPhotoShape(0, 0);
    };
    img.src = coverPhoto;
    if (img.complete && img.naturalWidth) applyPhotoShape(img.naturalWidth, img.naturalHeight);
    /* 사진 주소는 css 파일 기준이 아니라 앱 기준으로 (css/ 안에서 풀리지 않게) */
    page.style.setProperty('--photo-url', 'url("' + new URL(coverPhoto, document.baseURI).href + '")');
  } else {
    img.hidden = true;
    img.removeAttribute('src');
    blank.hidden = false;
    box.classList.remove('has-img');
    applyPhotoShape(0, 0);
  }
}

function renderCoverAds() {
  const ads = activeAds();
  const featured = ads[0] || null;
  const banner = $('#cover-banner');
  banner.hidden = !featured;
  if (featured) {
    $('#cover-banner-title').textContent = featured.title;
    banner.dataset.ad = featured.title;
  }
  const rest = ads.slice(1, 3);
  $('#cover-ad-more').innerHTML = rest.map((a) => {
    const t = a.title.length > 16 ? a.title.slice(0, 16).replace(/\s+\S*$/, '') : a.title;
    return '<button type="button" class="scene-ad-mini" data-ad="' + esc(a.title) + '">'
      + '<span class="scene-ad-mini-dot" aria-hidden="true"></span>' + esc(t) + '</button>';
  }).join('');
  const dot = $('#ads-dot');
  dot.textContent = ads.length ? String(ads.length) : '';
  dot.hidden = !ads.length;
}

export function renderCover() {
  renderCoverInfo();
  renderCoverRoll();
  renderCoverAds();
}

/* ══════════ 표지 안내 시트 ══════════ */

const SHEET_TITLE = { worship: '예배 안내', education: '교육 안내', ads: '이번 주 광고', ad: '이번 주 광고' };

function worshipHTML() {
  const lines = worshipLines();
  if (!lines.length) return '<p class="cv-empty">등록된 예배 안내가 없습니다.</p>';
  return '<ul class="cv-list">' + lines.map((w) => '<li>'
    + '<span class="cv-li-name">' + esc(w.name) + '</span>'
    + '<span class="cv-li-val">' + esc(w.time)
    + (w.place ? ' <span class="cv-li-sub">' + esc(w.place) + '</span>' : '') + '</span>'
    + '</li>').join('') + '</ul>';
}

function educationHTML() {
  const list = (state.education || []).filter((e) => e.on !== false && e.name);
  if (!list.length) return '<p class="cv-empty">등록된 교육 안내가 없습니다.</p>';
  return '<ul class="cv-edu-list">' + list.map((e) => {
    const meta = [e.target, e.when, e.place, e.teacher].filter(Boolean)
      .map((v) => '<span>' + esc(v) + '</span>').join('');
    return '<li><span class="cv-edu-name">' + esc(e.name) + '</span>'
      + (meta ? '<span class="cv-edu-meta">' + meta + '</span>' : '') + '</li>';
  }).join('') + '</ul>';
}

function adsHTML(list) {
  if (!list.length) return '<p class="cv-empty">이번 주 광고가 없습니다.</p>';
  return '<ul class="cv-ad-list">' + list.map((a) => '<li class="cv-ad">'
    + (a.image ? '<span class="cv-ad-thumb"><img src="' + esc(a.image) + '" alt=""></span>' : '')
    + '<p class="cv-ad-title">' + esc(a.title) + '</p>'
    + (a.summary ? '<p class="cv-ad-sum">' + esc(a.summary) + '</p>' : '')
    + (a.period ? '<p class="cv-ad-period">' + esc(String(a.period).replace(/-/g, '.')) + '</p>' : '')
    + '</li>').join('') + '</ul>';
}

function openCoverSheet(kind, adTitle) {
  const ads = activeAds();
  let body = '';
  if (kind === 'worship') body = worshipHTML();
  else if (kind === 'education') body = educationHTML();
  else if (kind === 'ads') body = adsHTML(ads);
  else if (kind === 'ad') {
    const one = ads.filter((a) => a.title === adTitle);
    body = adsHTML(one.length ? one : ads.slice(0, 1));
  }
  $('#cv-sheet-title').textContent = SHEET_TITLE[kind] || '안내';
  $('#cv-sheet-body').innerHTML = body;
  $('#cover-sheet-layer').hidden = false;
  document.body.classList.add('sheet-open');
  $$('.scene-link').forEach((b) => {
    const on = b.dataset.sheet === kind;
    b.classList.toggle('is-open', on);
    b.setAttribute('aria-expanded', String(on));
  });
  $('#cv-sheet-body').scrollTop = 0;
}

function closeCoverSheet() {
  $('#cover-sheet-layer').hidden = true;
  document.body.classList.remove('sheet-open');
  $$('.scene-link').forEach((b) => {
    b.classList.remove('is-open');
    b.setAttribute('aria-expanded', 'false');
  });
}

/* ══════════ 직분별 명단 시트 ══════════ */

function memberCountByRank(rank) {
  return state.members.filter((m) => m.rank === rank).length;
}

function rankSheetHTML(focusRank) {
  const ranks = state.ranks.map((r) => r.name);
  state.members.forEach((m) => { if (m.rank && !ranks.includes(m.rank)) ranks.push(m.rank); });
  const groups = ranks
    .map((rank) => ({ rank, list: sortedByName(state.members.filter((m) => m.rank === rank)) }))
    .filter((g) => g.list.length);

  if (!groups.length) return '<p class="cv-empty">등록된 교인이 없습니다.</p>';

  return groups.map((g) => '<section class="rank-group" data-rank="' + esc(g.rank) + '"'
    + (focusRank === g.rank ? ' id="rank-focus"' : '') + '>'
    + '<div class="rank-group-head"><span class="rank-group-name">' + esc(g.rank) + '</span>'
    + '<span class="rank-group-count">' + g.list.length + '명</span></div>'
    + '<div class="rank-names">' + g.list.map((m) => {
      const u = unitName(m.unit);
      return '<button type="button" class="rank-name" data-id="' + esc(m.id) + '">'
        + esc(m.name) + (u ? '<span class="u">' + esc(u) + '</span>' : '') + '</button>';
    }).join('') + '</div></section>').join('');
}

function openRankSheet(rank) {
  $('#rank-sheet-title').textContent = '교회 직분별 명단';
  $('#rank-sheet-body').innerHTML = rankSheetHTML(rank);
  $('#rank-layer').hidden = false;
  document.body.classList.add('sheet-open');
  const focus = $('#rank-focus');
  const bodyEl = $('#rank-sheet-body');
  if (focus) bodyEl.scrollTop = Math.max(0, focus.offsetTop - bodyEl.offsetTop - 6);
}

/* ══════════ 검색 결과 ══════════ */

function filteredMembers() {
  let list = state.members.slice();
  if (searchState.q) list = list.filter((m) => matchesMember(m, searchState.q));
  else return { list: [], hasQuery: false };
  if (searchState.rank) list = list.filter((m) => m.rank === searchState.rank);
  if (searchState.dept) list = list.filter((m) => m.dept === searchState.dept);
  if (searchState.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  if (searchState.sort === 'rank') {
    list.sort((a, b) => rankIndex(a.rank) - rankIndex(b.rank) || a.name.localeCompare(b.name, 'ko'));
  }
  return { list, hasQuery: true };
}

function memberCard(m) {
  const sub = [m.rank, unitName(m.unit)].filter(Boolean).join(' · ');
  return '<button type="button" class="member-card" role="listitem" data-id="' + esc(m.id) + '"'
    + ' aria-label="' + esc(m.name) + ' 정보 보기">'
    + photoBox(m, 'avatar')
    + '<span class="member-main">'
    +   '<span class="member-name">' + esc(m.name) + '</span>'
    +   '<span class="member-sub">' + esc(sub) + '</span>'
    + '</span>'
    + '<span class="member-tail"><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg></span>'
    + '</button>';
}

function renderResults() {
  const chip = (val, label, on, attr) => '<button type="button" class="chip' + (on ? ' is-on' : '')
    + '" ' + attr + '="' + esc(val) + '">' + esc(label) + '</button>';

  $('#chips-rank').innerHTML = chip('', '전체', !searchState.rank, 'data-rank')
    + activeRanks().map((r) => chip(r, r, searchState.rank === r, 'data-rank')).join('');
  $('#chips-dept').innerHTML = chip('', '전체', !searchState.dept, 'data-dept')
    + (state.church.departments || []).map((d) => chip(d, d, searchState.dept === d, 'data-dept')).join('');

  const { list, hasQuery } = filteredMembers();
  $('#result-summary').innerHTML = hasQuery
    ? '검색 결과 <b>' + list.length + '</b>명'
    : '이름으로 검색해 주세요';

  $('#member-list').innerHTML = hasQuery ? list.map(memberCard).join('') : '';

  const empty = $('#member-empty');
  if (!hasQuery) {
    empty.hidden = true;
  } else if (!list.length) {
    empty.hidden = false;
    empty.querySelector('.empty-title').textContent = '찾는 이름이 없습니다';
    empty.querySelector('.empty-sub').textContent = '';
  } else {
    empty.hidden = true;
  }
}

/* ══════════ 인물 상세 ══════════ */

const fmtDate = (value) => {
  if (!value) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : value;
};

export function openDetail(id) {
  const m = memberById(id);
  if (!m) return;
  const card = $('#detail-layer .cv-card');
  const box = $('#detail-avatar');

  if (m.photo) {
    card.classList.remove('no-photo');
    box.innerHTML = '<img src="' + esc(m.photo) + '" alt="' + esc(m.name) + '">';
  } else {
    card.classList.add('no-photo');
    box.innerHTML = '';
  }

  $('#detail-name').textContent = m.name;

  const rows = [];
  const push = (label, value, kind) => { if (value) rows.push({ label, value, kind }); };
  push('직분', m.rank);
  push(state.labels.baptizedAt || '세례일', fmtDate(m.baptizedAt));
  push(state.labels.registeredAt || '교회 등록일', fmtDate(m.registeredAt));
  push('전화번호', m.mobile || m.phone, 'tel');
  push(state.labels.address || '주소', m.address);

  $('#detail-info').innerHTML = rows.map((r) => {
    const value = r.kind === 'tel'
      ? '<a href="tel:' + String(r.value).replace(/[^0-9+]/g, '') + '">' + esc(r.value) + '</a>'
      : esc(r.value);
    return '<div class="row"><dt>' + esc(r.label) + '</dt><dd>' + value + '</dd></div>';
  }).join('');

  $('#detail-layer').hidden = false;
  document.body.classList.add('sheet-open');
}

function closeDetail() {
  $('#detail-layer').hidden = true;
  document.body.classList.remove('sheet-open');
}

/* ══════════ 화면 전환 ══════════ */

export function showView(name) {
  const isAdmin = name === 'admin';
  $('#view-directory').hidden = isAdmin;
  $('#view-admin').hidden = !isAdmin;
  $('#page-cover').hidden = name !== 'cover';
  $('#page-results').hidden = name !== 'results';
  document.body.dataset.page = isAdmin ? 'admin' : name;
  const c = state.church;
  $('#privacy-text').textContent = name === 'cover'
    ? (c.privacyShort || c.privacy || '')
    : (c.privacy || '');
  if (name !== 'cover') $('#cover-q').value = '';
  document.body.classList.remove('sheet-open');
  window.scrollTo(0, 0);
}

function goResults(query) {
  searchState.q = query || '';
  $('#q-result').value = searchState.q;
  renderResults();
  showView('results');
  /* 표지에서 치던 글자를 결과 화면 검색창이 이어받는다 */
  const box = $('#q-result');
  try {
    box.focus();
    const end = box.value.length;
    box.setSelectionRange(end, end);
  } catch (error) { /* 무시 */ }
}

function openSearch() {
  searchState.q = '';
  searchState.rank = '';
  searchState.dept = '';
  $('#q-result').value = '';
  $('#filter-body').hidden = true;
  $('#filter-toggle').setAttribute('aria-expanded', 'false');
  $('#filter-toggle').classList.remove('is-open');
  renderResults();
  showView('results');
  setTimeout(() => { try { $('#q-result').focus(); } catch (e) { /* 무시 */ } }, 60);
}

/* ══════════ 관리자 문 ══════════ */

let pendingAdminTab = 'member';

function openAdmin(tab) {
  pendingAdminTab = tab || 'member';
  if (isLoggedIn()) {
    showView('admin');
    renderAdmin(pendingAdminTab);
    return;
  }
  $('#login-layer').hidden = false;
  $('#login-error').hidden = true;
  $('#login-id').value = '';
  $('#login-pw').value = '';
  document.body.classList.add('sheet-open');
  setTimeout(() => { try { $('#login-id').focus(); } catch (e) { /* 무시 */ } }, 80);
}

function closeLogin() {
  $('#login-layer').hidden = true;
  document.body.classList.remove('sheet-open');
}

/* ══════════ 표지 화면 연결 ══════════ */

function bindCover() {
  const cq = $('#cover-q');
  cq.addEventListener('input', () => {
    if (cq.value.trim()) { const value = cq.value; cq.value = ''; goResults(value); }
  });
  cq.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); goResults(cq.value.trim()); }
  });

  $('#cover-banner').addEventListener('click', (e) => {
    openCoverSheet('ad', e.currentTarget.dataset.ad || '');
  });
  $('#cover-ad-more').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ad]');
    if (b) openCoverSheet('ad', b.dataset.ad);
  });

  $$('.scene-link').forEach((b) => b.addEventListener('click', () => openCoverSheet(b.dataset.sheet)));
  $('#cv-sheet-close').addEventListener('click', closeCoverSheet);
  $('#cover-sheet-layer').addEventListener('click', (e) => {
    if (e.target.id === 'cover-sheet-layer') closeCoverSheet();
  });

  $('#cover-roll').addEventListener('click', (e) => {
    const more = e.target.closest('[data-staff-more]');
    if (more) { openRankSheet(''); return; }
    const staff = e.target.closest('[data-staff]');
    if (staff) { openDetail(staff.dataset.staff); return; }
    const cell = e.target.closest('[data-cell]');
    if (!cell) return;
    const specs = JSON.parse($('#cover-roll').dataset.cells || '[]');
    const spec = specs[Number(cell.dataset.cell)];
    if (!spec) return;
    if (spec.kind === 'lead' || spec.ids.length === 1) openDetail(spec.ids[0]);
    else openRankSheet(spec.rank);
  });

  $('#rank-sheet-close').addEventListener('click', () => {
    $('#rank-layer').hidden = true;
    document.body.classList.remove('sheet-open');
  });
  $('#rank-layer').addEventListener('click', (e) => {
    if (e.target.id === 'rank-layer') {
      $('#rank-layer').hidden = true;
      document.body.classList.remove('sheet-open');
    }
  });
  $('#rank-sheet-body').addEventListener('click', (e) => {
    const b = e.target.closest('.rank-name');
    if (!b) return;
    $('#rank-layer').hidden = true;
    openDetail(b.dataset.id);
  });
}

function bindResults() {
  $('#results-back').addEventListener('click', () => showView('cover'));
  $('#q-result').addEventListener('input', (e) => {
    searchState.q = e.target.value.trim();
    renderResults();
  });
  $('#q-result').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  $('#sort').addEventListener('change', (e) => { searchState.sort = e.target.value; renderResults(); });

  $('#filter-toggle').addEventListener('click', () => {
    const body = $('#filter-body');
    const open = body.hidden;
    body.hidden = !open;
    $('#filter-toggle').setAttribute('aria-expanded', String(open));
    $('#filter-toggle').classList.toggle('is-open', open);
  });
  $('#chips-rank').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rank]');
    if (b) { searchState.rank = b.dataset.rank; renderResults(); }
  });
  $('#chips-dept').addEventListener('click', (e) => {
    const b = e.target.closest('[data-dept]');
    if (b) { searchState.dept = b.dataset.dept; renderResults(); }
  });
  $('#member-list').addEventListener('click', (e) => {
    const card = e.target.closest('.member-card');
    if (card) openDetail(card.dataset.id);
  });
  $('#detail-close').addEventListener('click', closeDetail);
  $('#detail-layer').addEventListener('click', (e) => {
    if (e.target.id === 'detail-layer') closeDetail();
  });
}

function bindAdminGate() {
  $('#login-cancel').addEventListener('click', closeLogin);
  $('#login-layer').addEventListener('click', (e) => {
    if (e.target.id === 'login-layer') closeLogin();
  });
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = await openAdminLogin($('#login-id').value, $('#login-pw').value);
    if (!ok) {
      $('#login-error').textContent = '아이디 또는 비밀번호가 맞지 않습니다.';
      $('#login-error').hidden = false;
      return;
    }
    closeLogin();
    showView('admin');
    renderAdmin(pendingAdminTab);
  });
  /* 잠깐 떴다 사라지는 안내 */
  let toastTimer = 0;
  const toast = (msg) => {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    requestAnimationFrame(() => el.classList.add('show'));
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => { el.hidden = true; }, 260);
    }, 1800);
  };

  /* 전체 초기화 — 이 기기에 저장된 인명부와 관리자 계정을 처음 상태로 */
  const hardReset = () => {
    resetAuth();
    resetEntryCode();
    reset();
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k.indexOf('church-directory') === 0) localStorage.removeItem(k);
      });
      sessionStorage.clear();
    } catch (e) { /* 무시 */ }
    $('#login-layer').hidden = true;
    document.body.classList.remove('sheet-open');
    renderCover();
    showView('cover');
    toast('초기화되었습니다 · 입장 번호 천사, 관리자 Church / 0000');
  };

  $('#open-admin').addEventListener('click', () => openAdmin('member'));

  /* 「교회 인명부」 제목을 2초 안에 세 번 터치하면 초기화 */
  let coverTaps = 0;
  let coverTimer = 0;
  const titleEl = $('#cover-title');
  if (titleEl) {
    titleEl.style.cursor = 'default';
    titleEl.addEventListener('click', (e) => {
      e.stopPropagation();
      coverTaps += 1;
      clearTimeout(coverTimer);
      if (coverTaps >= 3) {
        coverTaps = 0;
        hardReset();
        return;
      }
      coverTimer = setTimeout(() => { coverTaps = 0; }, 2000);
    });
  }

  const resetBtn = $('#login-reset');
  if (resetBtn) resetBtn.addEventListener('click', hardReset);
  $('#admin-to-cover').addEventListener('click', () => { renderCover(); showView('cover'); });
  $('#admin-logout').addEventListener('click', () => {
    import('./admin.js').then((mod) => mod.logout());
    showView('cover');
    renderCover();
  });
}

/* ══════════ 설치 · 공통 창 ══════════ */

let installPrompt = null;

function bindInstall() {
  const layer = $('#install-layer');
  const close = () => { layer.hidden = true; document.body.classList.remove('sheet-open'); };
  $('#install-close').addEventListener('click', close);
  layer.addEventListener('click', (e) => { if (e.target.id === 'install-layer') close(); });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    const now = $('#install-now');
    if (now) now.hidden = false;
  });
  $('#install-now').addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    $('#install-now').hidden = true;
    close();
  });
}

export function openInstall() {
  $('#install-layer').hidden = false;
  document.body.classList.add('sheet-open');
  $('#install-now').hidden = !installPrompt;
}

/* 확인 창 — 되돌리기 어려운 일 앞에서 한 번 묻는다 */
export function askConfirm(title, text, yesLabel) {
  return new Promise((resolve) => {
    $('#confirm-title').textContent = title;
    $('#confirm-text').textContent = text;
    $('#confirm-yes').textContent = yesLabel || '확인';
    $('#confirm-layer').hidden = false;
    document.body.classList.add('sheet-open');

    const done = (value) => {
      $('#confirm-layer').hidden = true;
      document.body.classList.remove('sheet-open');
      $('#confirm-yes').removeEventListener('click', onYes);
      $('#confirm-no').removeEventListener('click', onNo);
      resolve(value);
    };
    const onYes = () => done(true);
    const onNo = () => done(false);
    $('#confirm-yes').addEventListener('click', onYes);
    $('#confirm-no').addEventListener('click', onNo);
  });
}

export function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  box.hidden = false;
  clearTimeout(box._t);
  box._t = setTimeout(() => { box.hidden = true; }, 2300);
}

/* ══════════ 시작 ══════════ */

function bindGlobalKeys() {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#login-layer').hidden) { closeLogin(); return; }
    if (!$('#confirm-layer').hidden) { $('#confirm-no').click(); return; }
    if (!$('#photo-help-layer').hidden) { $('#photo-help-layer').hidden = true; document.body.classList.remove('sheet-open'); return; }
    if (!$('#install-layer').hidden) { $('#install-layer').hidden = true; document.body.classList.remove('sheet-open'); return; }
    if (!$('#member-layer').hidden) { $('#member-cancel').click(); return; }
    if (!$('#rank-layer').hidden) { $('#rank-sheet-close').click(); return; }
    if (!$('#cover-sheet-layer').hidden) { closeCoverSheet(); return; }
    if (!$('#detail-layer').hidden) closeDetail();
  });

  $$('[data-photo-help]').forEach((b) => b.addEventListener('click', () => {
    $('#photo-help-layer').hidden = false;
    document.body.classList.add('sheet-open');
  }));
  $('#photo-help-close').addEventListener('click', () => {
    $('#photo-help-layer').hidden = true;
    document.body.classList.remove('sheet-open');
  });
  $('#photo-help-layer').addEventListener('click', (e) => {
    if (e.target.id === 'photo-help-layer') {
      $('#photo-help-layer').hidden = true;
      document.body.classList.remove('sheet-open');
    }
  });
}

/* ══════════ 교인 입장 번호 문 ══════════ */

function bindEntryGate() {
  const gate = $('#gate');
  if (!gate) return;

  const openGate = () => {
    gate.hidden = false;
    document.body.classList.add('sheet-open');
    setTimeout(() => { try { $('#gate-code').focus(); } catch (e) { /* 무시 */ } }, 120);
  };
  const closeGate = () => {
    gate.hidden = true;
    document.body.classList.remove('sheet-open');
  };

  if (isEntryOpen()) closeGate();
  else openGate();

  const fail = () => {
    $('#gate-err').hidden = false;
    gate.classList.remove('shake');
    void gate.offsetWidth;
    gate.classList.add('shake');
    $('#gate-code').value = '';
    $('#gate-code').focus();
  };

  $('#gate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('#gate-code').value;
    $('#gate-err').hidden = true;
    if (await checkEntryCode(code)) {
      markEntryOpen();
      closeGate();
      renderCover();
      fitCells();
    } else {
      fail();
    }
  });

  $('#gate-code').addEventListener('input', () => { $('#gate-err').hidden = true; });
}

function boot() {
  bindEntryGate();
  renderCover();
  renderResults();
  bindCover();
  bindResults();
  bindAdminGate();
  bindInstall();
  bindGlobalKeys();
  initAdmin({ renderCover, openDetail, showView, openInstall, openSearch, toast, ask: askConfirm });

  const p = new URLSearchParams(location.search);
  if (p.get('view') === 'admin') openAdmin(p.get('tab') || 'member');
  else if (p.get('view') === 'results') goResults(p.get('q') || '');
  else if (p.get('view') === 'detail') {
    goResults(p.get('q') || '');
    openDetail(p.get('id') || 'm01');
  } else if (p.get('view') === 'sheet') {
    showView('cover');
    openCoverSheet(p.get('sheet') || 'worship');
  }
  window.addEventListener('resize', () => { if (!$('#page-cover').hidden) fitCells(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitCells());

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

document.body.classList.add('frame-b');
boot();
