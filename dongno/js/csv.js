/**
 * csv.js — CSV·붙여넣기 표 읽기/쓰기와 등록 양식 만들기.
 * 엑셀에서 '다른 이름으로 저장 → CSV UTF-8'로 내보낸 파일과, 엑셀에서 그대로 복사한
 * 탭 구분 표를 모두 받는다. 항목 이름과 순서는 원본 인명부 앱과 같다.
 */

/** 회원 한 명이 가진 항목. 화면 폼과 CSV 내보내기가 이 순서를 함께 쓴다. */
export const COLUMNS = [
  { key: 'name', label: '이름', required: true },
  { key: 'nickname', label: '닉네임' },
  { key: 'sachal', label: '시찰' },
  { key: 'rank', label: '직분' },
  { key: 'churchRole', label: '교회직책' },
  { key: 'church', label: '소속교회' },
  { key: 'mobile', label: '휴대전화' },
  { key: 'phone', label: '유선전화' },
  { key: 'birth', label: '생년월일' },
  { key: 'status', label: '회원 구분' },
  { key: 'evangelistExamDate', label: '전도사합격일' },
  { key: 'licentiateExamDate', label: '강도사합격일' },
  { key: 'ordinationDate', label: '목사임직일' },
  { key: 'denominationJoinDate', label: '교단가입일' },
  { key: 'joinedDate', label: '노회전입일' },
  { key: 'school', label: '학교' },
  { key: 'degree', label: '학위' },
  { key: 'address', label: '주소' },
  { key: 'position', label: '노회직책' },
  { key: 'note', label: '기타' },
  { key: 'consent', label: '정보동의' }
];

/** 등록 양식(엑셀·CSV)에 들어가는 19항목 — 원본 양식과 같은 순서. */
export const TEMPLATE_KEYS = [
  'name', 'sachal', 'rank', 'churchRole', 'church', 'mobile', 'phone', 'birth', 'status',
  'evangelistExamDate', 'licentiateExamDate', 'ordinationDate', 'joinedDate',
  'school', 'degree', 'address', 'position', 'note', 'consent'
];

export const TEMPLATE_LABELS = TEMPLATE_KEYS.map(
  (key) => (COLUMNS.find((c) => c.key === key) || {}).label || key
);

const HEADER_ALIASES = {
  이름: 'name', 성명: 'name', name: 'name',
  닉네임: 'nickname', 별칭: 'nickname', nickname: 'nickname',
  시찰: 'sachal', sachal: 'sachal',
  직분: 'rank', 현재직분: 'rank', rank: 'rank',
  교회직책: 'churchRole', 교회내직책: 'churchRole', churchrole: 'churchRole',
  소속교회: 'church', 교회: 'church', church: 'church',
  휴대전화: 'mobile', 휴대전화번호: 'mobile', 휴대폰: 'mobile', 핸드폰: 'mobile',
  연락처: 'mobile', mobile: 'mobile', phone: 'mobile',
  전도사합격일: 'evangelistExamDate', 전도사고시일: 'evangelistExamDate',
  evangelistexamdate: 'evangelistExamDate',
  강도사합격일: 'licentiateExamDate', 강도사고시일: 'licentiateExamDate',
  강도사인허일: 'licentiateExamDate', licentiateexamdate: 'licentiateExamDate',
  목사임직일: 'ordinationDate', 목사안수일: 'ordinationDate', 안수일: 'ordinationDate',
  ordinationdate: 'ordinationDate',
  교단가입일: 'denominationJoinDate', 교단가입: 'denominationJoinDate',
  denominationjoindate: 'denominationJoinDate',
  노회전입일: 'joinedDate', 전입일: 'joinedDate', joineddate: 'joinedDate',
  학교: 'school', 출신학교: 'school', school: 'school',
  학위: 'degree', degree: 'degree',
  주소: 'address', address: 'address',
  노회직책: 'position', 노회직분: 'position', 직책: 'position', position: 'position',
  기타: 'note', 비고: 'note', 메모: 'note', note: 'note',
  정보동의: 'consent', 동의: 'consent', 개인정보동의: 'consent', consent: 'consent'
};

function normalizeHeader(h) {
  return String(h || '').replace(/\s+/g, '').replace(/["']/g, '').toLowerCase();
}

/** 한 줄을 구분자에 맞춰 자른다(따옴표 안의 구분자 처리). */
function splitLine(line, delimiter) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { cells.push(cell); cell = ''; }
    else cell += ch;
  }
  cells.push(cell);
  return cells.map((c) => c.trim());
}

/** 텍스트 전체를 표(행 배열)로 바꾼다. 구분자는 탭/쉼표를 자동으로 판단한다. */
export function parseTable(text) {
  const raw = String(text || '').replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const lines = raw.split('\n').filter((l) => l.trim() !== '');
  if (!lines.length) return [];
  const firstLine = lines[0];
  const tabs = (firstLine.match(/\t/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  const delimiter = tabs >= commas && tabs > 0 ? '\t' : ',';
  return lines.map((line) => splitLine(line, delimiter));
}

/** 머리글 줄로 열 이름을 정한다. 모르는 열은 건너뛴다. */
export function mapHeader(headerRow) {
  return headerRow.map((h) => HEADER_ALIASES[normalizeHeader(h)] || null);
}

/** 동의 칸의 여러 표기를 참/거짓으로 읽는다. */
export function parseConsent(value) {
  const v = String(value ?? '').trim().toLowerCase();
  if (!v) return true; // 빈 칸은 동의로 본다(양식 기본값과 같다)
  return ['y', 'yes', 'o', '동의', '동의함', 'true', '1', '예', '체크'].includes(v);
}

/* ── 양식 ─────────────────────────────────────────── */

export const TEMPLATE_GUIDE_ROWS = [
  ['항목', '작성법'],
  ['이름', "필수. 같은 이름+전화번호가 이미 있으면 새로 만들지 않고 정보를 갱신합니다."],
  ['시찰', '남부시찰 / 동부시찰 / 서부시찰 중 하나. 없으면 비워 두세요.'],
  ['직분', "목사, 강도사, 전도사, 장로, 선교사, 권사, 집사, 기타 ('약사'로 적으면 '강도사'로 등록)"],
  ['교회직책', '담임목사, 부목사, 은퇴목사, 원로목사처럼 적습니다.'],
  ['소속교회', '없는 교회는 교회 관리에 자동으로 등록됩니다.'],
  ['휴대전화', '010-0000-0000 형식. 하이픈이 없어도 됩니다.'],
  ['전도사합격일 / 강도사합격일 / 목사임직일', '2020-03-01 처럼 연-월-일로 적습니다.'],
  ['노회전입일', '연-월-일. 비워도 됩니다.'],
  ['학교 / 학위', '백석신학대학원, 목회학석사처럼 적습니다.'],
  ['주소', '시·도부터 적습니다.'],
  ['노회직책', '노회장, 서기, 시찰장 등. 없으면 비워 두세요.'],
  ['기타', '비고. 여러 줄은 한 칸에 이어 적습니다.'],
  ['정보동의', 'Y 또는 N. 빈 칸은 동의로 봅니다. 동의한 분만 회원 배포본에 들어갑니다.']
];

/** 양식 CSV — 1줄 안내, 2줄 머리글, 3줄 예시. */
export function templateCsv() {
  /* TEMPLATE_KEYS 19항목과 차례를 똑같이 맞춘 예시. '기타'에 '예시'가 들어가
     양식을 그대로 올려도 이 줄은 등록되지 않는다. */
  const example = ['홍길동', '서부시찰', '목사', '담임목사', '은혜교회', '010-0000-0000',
    '', '1980-01-01', '정회원', '2005-03-10', '2007-02-15', '2010-04-15', '2012-01-05',
    '백석신학대학원', '목회학석사', '서울시 광진구 예시로 1', '',
    '3번째 줄의 예시입니다. 지우고 쓰세요.', 'Y'];
  const quote = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    ['3번째 줄 \'홍길동\' 예시는 등록되지 않습니다. 4번째 줄부터 입력하세요.'],
    TEMPLATE_LABELS,
    example
  ];
  return `\uFEFF${lines.map((row) => row.map(quote).join(',')).join('\r\n')}\r\n`;
}

/** 양식 첫 시트 내용(엑셀) — 안내 1줄, 머리글 1줄, 예시 1줄. */
export function templateSheetRows(orgName = '노회') {
  /* TEMPLATE_KEYS 19항목과 차례를 똑같이 맞춘 예시. '기타'에 '예시'가 들어가
     양식을 그대로 올려도 이 줄은 등록되지 않는다. */
  const example = ['홍길동', '서부시찰', '목사', '담임목사', '은혜교회', '010-0000-0000',
    '', '1980-01-01', '정회원', '2005-03-10', '2007-02-15', '2010-04-15', '2012-01-05',
    '백석신학대학원', '목회학석사', '서울시 광진구 예시로 1', '',
    '3번째 줄의 예시입니다. 지우고 쓰세요.', 'Y'];
  return [
    [`${orgName} 인명부 등록 양식 — 3번째 줄 '홍길동' 예시는 등록되지 않습니다. 4번째 줄부터 입력하세요.`],
    TEMPLATE_LABELS,
    example
  ];
}

/* ── 읽기 ─────────────────────────────────────────── */

/** 머리글 줄을 찾는다(이름이 있는 줄). 없으면 정해진 순서로 본다. */
export function findHeaderRow(rows) {
  for (let i = 0; i < Math.min(rows.length, 6); i += 1) {
    const keys = mapHeader(rows[i].cells || rows[i] || []);
    if (keys.includes('name')) return i;
  }
  return -1;
}

/**
 * 표 → 회원 후보 배열. 각 후보에는 원래 줄 번호와 문제 목록이 붙는다.
 * @returns {{ rows: Array<{line:number, member:object, issues:string[]}>, hasHeader:boolean, skipped:number }}
 */
export function tableToCandidates(rows, tenantId, idSeed = Date.now()) {
  if (!rows.length) return { rows: [], hasHeader: false, skipped: 0 };
  const normalized = rows.map((r) => {
    if (Array.isArray(r)) return { cells: r, line: 0 };
    if (r && !r.line && r.rowNumber) return { ...r, line: r.rowNumber };
    return r || { cells: [], line: 0 };
  });
  const headerAt = findHeaderRow(normalized);
  const hasHeader = headerAt >= 0;
  const keys = hasHeader ? mapHeader(normalized[headerAt].cells) : TEMPLATE_KEYS;
  const body = hasHeader ? normalized.slice(headerAt + 1) : normalized;

  const out = [];
  let skipped = 0;
  body.forEach((row, i) => {
    const cells = row.cells || [];
    const line = row.line || i + 1;
    const member = { id: `${tenantId}-${idSeed}-${i + 1}`, tenantId, photo: '', background: '' };
    keys.forEach((key, col) => {
      if (!key) return;
      const value = String(cells[col] ?? '').trim();
      if (value) member[key] = value;
    });
    if (!member.name) { skipped += 1; return; }
    // 양식에 들어 있는 예시 줄은 등록하지 않는다.
    if (member.name === '홍길동' && /예시/.test(member.note || '')) { skipped += 1; return; }

    const issues = [];
    if (member.mobile && !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(String(member.mobile).replace(/\s+/g, '-'))) {
      issues.push('휴대전화 형식이 올바르지 않습니다.');
    }
    const consent = parseConsent(member.consent);
    COLUMNS.forEach((c) => { if (member[c.key] === undefined) member[c.key] = ''; });
    member.consent = consent;
    out.push({ line, member, issues });
  });
  return { rows: out, hasHeader, skipped };
}

/** 옛 이름 — CSV 한 번에 회원 배열로. */
export function tableToMembers(text, tenantId, idSeed = Date.now()) {
  const rows = parseTable(text).map((cells, i) => ({ cells, line: i + 1 }));
  const { rows: candidates, skipped, hasHeader } = tableToCandidates(rows, tenantId, idSeed);
  return {
    members: candidates.map((c) => c.member),
    skipped,
    hasHeader
  };
}

function quoteCell(value) {
  const v = String(value ?? '');
  if (/[",\n\t]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

/** 회원 배열 → CSV 문자열(엑셀에서 한글 안 깨지게 BOM 포함). */
export function membersToCsv(members, columns = COLUMNS) {
  const header = columns.map((c) => c.label).join(',');
  const lines = (members || []).map((m) =>
    columns
      .map((c) => {
        const value = c.key === 'consent' ? (m.consent === false ? 'N' : 'Y') : m[c.key];
        return quoteCell(value);
      })
      .join(',')
  );
  return `\uFEFF${[header, ...lines].join('\r\n')}`;
}

function isIOSDevice() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * 파일 저장 — 아이폰 사파리는 a.download가 막히는 경우가 많다.
 * 1) 아이폰이면 공유 시트(navigator.share)로 먼저 — [파일에 저장]이 뜬다.
 * 2) 안 되면 a.download.
 * 3) 그것도 막히면 새 탭에 열어 준다.
 */
export async function saveFile(filename, blob) {
  const file = (() => {
    try { return new File([blob], filename, { type: blob.type || 'application/octet-stream' }); }
    catch { return null; }
  })();

  if (isIOSDevice() && file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'share';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancel';
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    if (!isIOSDevice()) return 'download';
  } catch { /* 아래 새 탭으로 */ }

  // 마지막 방법 — 새 탭에 열어 두고 사용자가 저장하게 한다.
  try {
    const url = URL.createObjectURL(blob);
    const opened = window.open(url, '_blank');
    if (!opened) window.location.href = url;
    return 'tab';
  } catch {
    return 'fail';
  }
}

export function downloadText(filename, text, mime = 'text/csv;charset=utf-8') {
  return saveFile(filename, new Blob([text], { type: mime }));
}

export function downloadBytes(filename, bytes, mime) {
  return saveFile(filename, new Blob([bytes], { type: mime || 'application/octet-stream' }));
}
