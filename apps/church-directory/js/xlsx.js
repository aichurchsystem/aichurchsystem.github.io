/**
 * xlsx.js — 엑셀(.xlsx) 양식 만들기와 읽기. 라이브러리 없이 브라우저 기능만 쓴다.
 *
 * 쓰기: ZIP(무압축) + 최소한의 OOXML. 엑셀·한셀에서 그대로 열린다.
 * 읽기: ZIP 가운데 디렉터리를 읽고, deflate는 브라우저의 DecompressionStream으로 푼다.
 */

/* ── ZIP (무압축) 쓰기 ─────────────────────────────── */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const encoder = new TextEncoder();

function zipStored(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  files.forEach((file) => {
    const nameBytes = encoder.encode(file.name);
    const data = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0x0800, true); // 파일 이름 UTF-8
    dv.setUint16(8, 0, true); // 무압축
    dv.setUint16(10, 0, true);
    dv.setUint16(12, 0, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, data.length, true);
    dv.setUint32(22, data.length, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    chunks.push(local, data);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    central.push(cd);

    offset += local.length + data.length;
  });

  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const all = [...chunks, ...central, end];
  const total = all.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  all.forEach((c) => { out.set(c, pos); pos += c.length; });
  return out;
}

/* ── OOXML 값 다루기 ───────────────────────────────── */

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function columnName(index) {
  let n = index;
  let name = '';
  do {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return name;
}

function columnIndex(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function sheetXml(rows, widths = []) {
  const cols = widths.length
    ? `<cols>${widths
        .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
        .join('')}</cols>`
    : '';
  const body = rows
    .map((cells, r) => {
      const items = cells
        .map((value, c) => {
          if (value === '' || value == null) return '';
          return `<c r="${columnName(c)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
        })
        .join('');
      return `<row r="${r + 1}">${items}</row>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${body}</sheetData></worksheet>`;
}

/**
 * 두 시트짜리 엑셀 양식을 만든다.
 * @param {string[][]} mainRows  첫 시트(인명부등록양식)의 줄들
 * @param {string[][]} guideRows 둘째 시트(작성안내)의 줄들
 */
export function buildXlsx({ sheets }) {
  const files = [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${sheets
  .map(
    (_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  )
  .join('\n')}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`
    },
    {
      name: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${sheets
        .map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join('')}</sheets>
</workbook>`
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheets
  .map(
    (_, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
  )
  .join('\n')}
<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
    },
    {
      name: 'xl/styles.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="1"><font><sz val="11"/><name val="맑은 고딕"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`
    }
  ];
  sheets.forEach((sheet, i) => {
    files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(sheet.rows, sheet.widths) });
  });
  return zipStored(files);
}

/* ── ZIP 읽기 ──────────────────────────────────────── */

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('이 브라우저에서는 엑셀 파일을 풀 수 없습니다. CSV로 저장해 올려 주세요.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(buffer) {
  const bytes = new Uint8Array(buffer);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i -= 1) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd === -1) throw new Error('엑셀 파일 형식을 읽지 못했습니다.');
  const count = dv.getUint16(eocd + 10, true);
  let pointer = dv.getUint32(eocd + 16, true);
  const files = new Map();
  for (let n = 0; n < count; n += 1) {
    if (dv.getUint32(pointer, true) !== 0x02014b50) break;
    const method = dv.getUint16(pointer + 10, true);
    const compressedSize = dv.getUint32(pointer + 20, true);
    const nameLength = dv.getUint16(pointer + 28, true);
    const extraLength = dv.getUint16(pointer + 30, true);
    const commentLength = dv.getUint16(pointer + 32, true);
    const localOffset = dv.getUint32(pointer + 42, true);
    const name = new TextDecoder('utf-8').decode(bytes.subarray(pointer + 46, pointer + 46 + nameLength));
    const localNameLength = dv.getUint16(localOffset + 26, true);
    const localExtraLength = dv.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    let data = bytes.subarray(start, start + compressedSize);
    if (method === 8) data = await inflateRaw(data);
    else if (method !== 0) data = new Uint8Array(0);
    files.set(name, data);
    pointer += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

function decode(bytes) {
  return bytes ? new TextDecoder('utf-8').decode(bytes) : '';
}

/** XML 글자를 원래 문자로 돌린다. 엑셀이 한글을 &#51060; 처럼 적어 두기도 한다. */
function unescapeXml(text) {
  return String(text ?? '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseSharedStrings(xml) {
  const out = [];
  const items = xml.match(/<si[\s>][\s\S]*?<\/si>/g) || [];
  items.forEach((si) => {
    const texts = si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [];
    out.push(unescapeXml(texts.map((t) => t.replace(/<[^>]+>/g, '')).join('')));
  });
  return out;
}

function parseSheet(xml, shared) {
  const rows = [];
  const rowMatches = xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || [];
  rowMatches.forEach((rowXml, index) => {
    const rowNumber = Number((rowXml.match(/<row[^>]*\br="(\d+)"/) || [])[1] || index + 1);
    const cells = [];
    const cellMatches = rowXml.match(/<c[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || [];
    cellMatches.forEach((cellXml) => {
      const ref = (cellXml.match(/\br="([A-Z]+)\d+"/) || [])[1];
      if (!ref) return;
      const type = (cellXml.match(/\bt="([^"]+)"/) || [])[1] || 'n';
      const valueTag = (cellXml.match(/<v[^>]*>([\s\S]*?)<\/v>/) || [])[1];
      let value = '';
      if (type === 's') {
        value = shared[Number(valueTag)] ?? '';
      } else if (type === 'inlineStr') {
        const texts = cellXml.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [];
        value = texts.map((t) => t.replace(/<[^>]+>/g, '')).join('');
      } else {
        value = valueTag ?? '';
      }
      value = unescapeXml(String(value)).trim();
      cells[columnIndex(ref)] = value;
    });
    rows.push({ rowNumber, cells: Array.from(cells, (v) => v || '') });
  });
  return rows;
}

/**
 * 엑셀 파일(ArrayBuffer) → [{ rowNumber, cells }] (첫 시트).
 * 셀은 왼쪽부터 빈 칸도 자리를 지킨 배열이다.
 */
export async function readXlsx(buffer) {
  const files = await unzip(buffer);
  const workbook = decode(files.get('xl/workbook.xml'));
  const rels = decode(files.get('xl/_rels/workbook.xml.rels'));
  const shared = parseSharedStrings(decode(files.get('xl/sharedStrings.xml')));

  const firstId = (workbook.match(/<sheet[^>]*\br:id="([^"]+)"/) || [])[1];
  let target = 'xl/worksheets/sheet1.xml';
  if (firstId) {
    const rel = rels.match(new RegExp(`<Relationship[^>]*Id="${firstId}"[^>]*Target="([^"]+)"`));
    if (rel) target = `xl/${rel[1].replace(/^\/?xl\//, '').replace(/^\//, '')}`;
  }
  let sheetXml = decode(files.get(target));
  if (!sheetXml) sheetXml = decode(files.get('xl/worksheets/sheet1.xml'));
  if (!sheetXml) throw new Error('엑셀 파일에서 첫 번째 시트를 찾지 못했습니다.');
  return parseSheet(sheetXml, shared);
}
