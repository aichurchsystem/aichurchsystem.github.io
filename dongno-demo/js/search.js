/**
 * search.js — 검색·필터·정렬의 순수 함수 모음.
 * 화면과 무관하게 동작하므로 test/search.test.js에서 그대로 시험한다.
 */

export const CHOSEONG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
];

const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;
const JAMO_START = 0x3131; // ㄱ
const JAMO_END = 0x314e; // ㅎ

/** 한 글자의 초성을 돌려준다. 한글이 아니면 그대로. */
export function choseongOfChar(ch) {
  const code = ch.charCodeAt(0);
  if (code >= HANGUL_START && code <= HANGUL_END) {
    return CHOSEONG[Math.floor((code - HANGUL_START) / 588)];
  }
  // 낱자 자모(ㄱ~ㅎ)는 그대로 쓴다.
  if (code >= JAMO_START && code <= JAMO_END) {
    const jamo = ch.normalize('NFC');
    return jamo === ch ? ch : ch;
  }
  return ch;
}

/** 문자열 전체를 초성 문자열로 바꾼다. 예: '김상민' → 'ㄱㅅㅁ' */
export function toChoseong(text) {
  return Array.from(String(text ?? ''))
    .map(choseongOfChar)
    .join('');
}

/** 공백을 모두 지우고 소문자로 만든다. '띄어쓰기 무관·영문 대소문자 무관'의 기준. */
export function compact(text) {
  return String(text ?? '').replace(/\s+/g, '').toLowerCase();
}

/** 검색어가 초성(자음)만으로 되어 있는지 */
export function isChoseongOnly(query) {
  const q = compact(query);
  if (!q) return false;
  return Array.from(q).every((ch) => CHOSEONG.includes(ch));
}

/**
 * 한 값이 검색어와 맞는지 본다.
 * 1) 글자 그대로 포함  2) 초성 포함  3) (이름에만) 글자/초성을 섞은 순서 일치
 * 3)은 이름에서만 쓴다. 여러 항목을 합친 글에 적용하면 서로 다른 항목의 글자가 이어져
 * 없는 사람이 걸리기 때문이다.
 */
export function matches(text, query, { subsequence = false } = {}) {
  const q = compact(query);
  if (!q) return true;
  const t = compact(text);
  if (!t) return false;
  if (t.includes(q)) return true;

  const initials = toChoseong(t);
  if (initials.includes(q)) return true;

  if (!subsequence) return false;

  // '김ㅅ'처럼 글자와 초성을 섞어 칠 때: 검색어의 각 글자가 순서대로 나타나면 맞는다.
  let i = 0;
  for (const qc of q) {
    let found = false;
    while (i < t.length) {
      const tc = t[i];
      i += 1;
      if (tc === qc || choseongOfChar(tc) === qc) {
        found = true;
        break;
      }
    }
    if (!found) return false;
  }
  return true;
}

/** 회원 한 명에서 검색 대상이 되는 값들 */
export function searchableText(member) {
  return [
    member.name,
    member.church,
    member.sachal,
    member.rank,
    member.churchRole,
    member.position,
    member.school,
    member.degree,
    member.address,
    member.note
  ]
    .filter(Boolean)
    .join(' ');
}

/** 검색어에 낱자 자음(ㄱ~ㅎ)이 섞여 있는지 */
export function hasJamo(text) {
  return Array.from(String(text ?? '')).some((ch) => {
    const code = ch.charCodeAt(0);
    return code >= JAMO_START && code <= JAMO_END;
  });
}

/** 이름의 초성에 검색어가 그대로 들어 있는지 (초성만 칠 때의 유일한 기준) */
export function matchesNameChoseong(member, query) {
  const q = compact(query);
  if (!q) return true;
  return toChoseong(member.name || '').includes(q);
}

export function matchesMember(member, query) {
  if (!compact(query)) return true;
  // 연번으로도 찾는다 — 관리자가 '42'처럼 번호로 그 사람을 바로 연다.
  if (/^\d{1,4}$/.test(String(query).trim()) && String(member.no || '') === String(query).trim()) return true;
  // 이름은 글자 그대로, 그리고 '김ㅅ'처럼 글자와 초성을 섞어 친 것까지 본다.
  // 섞어 치지 않았을 때(예: '박재')는 앞뒤가 떨어진 이름(예: '김동재')을 끌어오지 않는다.
  if (matches(member.name, query, { subsequence: hasJamo(query) })) return true;
  // 초성(ㅂㅈㅇ)은 이름에만 쓴다. 주소·학교·교회명 초성까지 보면
  // 'ㅂㅈㅇ'가 '상봉중앙'·'민복중앙'에 걸려 엉뚱한 사람이 나온다.
  if (isChoseongOnly(query)) return false;
  // 교회·시찰·직분·직책은 글자 그대로 포함되는지만 본다(초성 변환 없이).
  const fields = [member.church, member.sachal, member.rank, member.position, member.churchRole];
  if (matches(fields.filter(Boolean).join(' '), query, { choseong: false })) return true;
  const deep = [member.school, member.degree, member.address, member.note];
  return matches(deep.filter(Boolean).join(' '), query, { choseong: false });
}

/** 노회(tenant)별로 명단을 가른다. 다른 노회 자료가 절대 섞이지 않게 하는 첫 관문. */
export function filterByTenant(members, tenantId) {
  if (!tenantId) return [];
  return (members || []).filter((m) => m && m.tenantId === tenantId);
}

/** 검색어·시찰·직분으로 거른다. */
export function filterMembers(members, { query = '', sachal = '', rank = '', position = '' } = {}) {
  return (members || []).filter((m) => {
    if (sachal === '__none__') {
      if (m.sachal) return false;
    } else if (sachal && m.sachal !== sachal) {
      return false;
    }
    if (rank && m.rank !== rank) return false;
    if (position && m.position !== position) return false;
    return matchesMember(m, query);
  });
}

const collator = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' });

function joinedYear(member) {
  const raw = member.joinedDate || '';
  const year = parseInt(String(raw).slice(0, 4), 10);
  return Number.isFinite(year) ? year : 0;
}

/**
 * 정렬. sortKey: 'name' | 'sachal' | 'joined' | 'rank'
 * sachalOrder: 시찰 순서(설정에 적힌 순서) — 없으면 가나다순.
 */
export function sortMembers(members, sortKey = 'name', sachalOrder = []) {
  const list = (members || []).slice();
  const sachalIndex = (name) => {
    const i = sachalOrder.indexOf(name);
    return i === -1 ? 999 : i;
  };
  const byName = (a, b) => collator.compare(a.name || '', b.name || '');

  switch (sortKey) {
    case 'sachal':
      list.sort((a, b) => {
        const d = sachalIndex(a.sachal) - sachalIndex(b.sachal);
        if (d !== 0) return d;
        if (a.sachal !== b.sachal) return collator.compare(a.sachal || '', b.sachal || '');
        return byName(a, b);
      });
      break;
    case 'joined':
      list.sort((a, b) => {
        const d = joinedYear(b) - joinedYear(a);
        return d !== 0 ? d : byName(a, b);
      });
      break;
    case 'rank':
      list.sort((a, b) => {
        if (a.rank !== b.rank) return collator.compare(a.rank || '', b.rank || '');
        return byName(a, b);
      });
      break;
    case 'name':
    default:
      list.sort(byName);
      break;
  }
  return list;
}

/** 데이터에 실제로 있는 시찰·직분만 뽑는다(설정 순서를 먼저 따르고, 모르는 값은 뒤에 붙인다). */
export function distinctValues(members, field, preferredOrder = []) {
  const seen = new Set();
  (members || []).forEach((m) => {
    const v = (m[field] || '').trim();
    if (v) seen.add(v);
  });
  const ordered = preferredOrder.filter((v) => seen.has(v));
  const rest = [...seen].filter((v) => !preferredOrder.includes(v)).sort((a, b) => collator.compare(a, b));
  return ordered.concat(rest);
}

/** 시찰별로 묶어 [{ sachal, members }] 로 만든다(시찰별 보기에서 머리글을 그릴 때). */
export function groupBySachal(members) {
  const groups = [];
  let current = null;
  (members || []).forEach((m) => {
    const key = m.sachal || '미배정';
    if (!current || current.sachal !== key) {
      current = { sachal: key, members: [] };
      groups.push(current);
    }
    current.members.push(m);
  });
  return groups;
}

/** 이름에서 아바타에 쓸 한 글자(성) */
export function initialOf(name) {
  const n = String(name || '').trim();
  if (!n) return '·';
  const first = Array.from(n)[0];
  return first;
}
