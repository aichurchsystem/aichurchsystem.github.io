/**
 * xlsx-export.js — 내보내기를 진짜 엑셀 파일(.xlsx)로 만든다.
 *
 * 라이브러리 없이 브라우저 기능만 쓴다(ZIP 무압축 + 최소 OOXML). 인터넷·CDN 없이
 * 오프라인·설치형 앱에서도 그대로 동작한다. 엑셀·한셀에서 바로 열린다.
 *
 * 쓰는 법
 *   XlsxExport.save({
 *     filename: '성경골든벨-참가자-2026-12-06.xlsx',
 *     sheets: [{
 *       name: '참가자',
 *       title: '성경 골든벨 결과 · 방 ABC123',   // (선택) 첫 줄 제목
 *       header: ['순위', '이름', '정답수', '점수'],
 *       rows: [[1, '김하늘', 9, 900]],
 *       widths: [8, 16, 10, 10],                  // (선택) 열 너비
 *       dateColumns: [5],                         // (선택) 날짜 서식으로
 *       numColumns: [2, 3],                       // (선택) 숫자 서식으로
 *       freeze: 1                                 // (선택) 머리글 줄 고정
 *     }]
 *   });
 *
 * 값은 문자열·숫자·Date 를 그대로 넣으면 형식을 알아서 잡는다.
 * 파일 내용은 전부 브라우저 안에서 만들어진다(어디로도 보내지 않는다).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.XlsxExport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ── ZIP (무압축) 쓰기 ─────────────────────────────── */

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n += 1) {
      var c = n;
      for (var k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  var encoder = new TextEncoder();

  function zipStored(files) {
    var parts = [];
    var central = [];
    var offset = 0;

    function u16(dv, at, v) { dv.setUint16(at, v, true); }
    function u32(dv, at, v) { dv.setUint32(at, v, true); }

    files.forEach(function (file) {
      var nameBytes = encoder.encode(file.name);
      var data = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
      var crc = crc32(data);

      var local = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(local.buffer);
      u32(lv, 0, 0x04034b50);
      u16(lv, 4, 20);          // 압축 해제에 필요한 버전
      u16(lv, 6, 0x0800);      // 파일 이름 UTF-8
      u16(lv, 8, 0);           // 무압축
      u16(lv, 10, 0);          // 시각
      u16(lv, 12, 0);          // 날짜
      u32(lv, 14, crc);
      u32(lv, 18, data.length);
      u32(lv, 22, data.length);
      u16(lv, 26, nameBytes.length);
      u16(lv, 28, 0);
      local.set(nameBytes, 30);
      parts.push(local, data);

      var cd = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(cd.buffer);
      u32(cv, 0, 0x02014b50);
      u16(cv, 4, 20);
      u16(cv, 6, 20);
      u16(cv, 8, 0x0800);
      u16(cv, 10, 0);
      u16(cv, 12, 0);
      u16(cv, 14, 0);
      u32(cv, 16, crc);
      u32(cv, 20, data.length);
      u32(cv, 24, data.length);
      u16(cv, 28, nameBytes.length);
      u16(cv, 30, 0);
      u16(cv, 32, 0);
      u16(cv, 34, 0);
      u16(cv, 36, 0);
      u32(cv, 38, 0);
      u32(cv, 42, offset);
      cd.set(nameBytes, 46);
      central.push(cd);

      offset += local.length + data.length;
    });

    var centralSize = central.reduce(function (n, c) { return n + c.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    u32(ev, 0, 0x06054b50);
    u16(ev, 8, files.length);
    u16(ev, 10, files.length);
    u32(ev, 12, centralSize);
    u32(ev, 16, offset);

    var all = parts.concat(central, [end]);
    var total = all.reduce(function (n, c) { return n + c.length; }, 0);
    var out = new Uint8Array(total);
    var pos = 0;
    all.forEach(function (c) { out.set(c, pos); pos += c.length; });
    return out;
  }

  /* ── 값 다루기 ─────────────────────────────────────── */

  function xmlEscape(value) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')  // 엑셀이 거부하는 제어문자
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function columnName(index) {
    var n = index;
    var name = '';
    do {
      name = String.fromCharCode(65 + (n % 26)) + name;
      n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return name;
  }

  /** 1899-12-30 기준 엑셀 날짜 일련번호 */
  function dateSerial(date) {
    var utc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(),
      date.getHours(), date.getMinutes(), date.getSeconds());
    return (utc - Date.UTC(1899, 11, 30)) / 86400000;
  }

  var DATE_RE = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

  function parseDateValue(value) {
    if (value instanceof Date && !isNaN(value.getTime())) return value;
    if (typeof value !== 'string') return null;
    var m = DATE_RE.exec(value.trim());
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    return isNaN(d.getTime()) ? null : d;
  }

  /* ── 시트 XML ──────────────────────────────────────── */

  var STYLE = { normal: 0, header: 1, date: 2, datetime: 3, number: 4, title: 5 };

  function textWidth(value) {
    var s = String(value == null ? '' : value);
    var w = 0;
    for (var i = 0; i < s.length; i += 1) {
      var code = s.charCodeAt(i);
      w += (code > 0x2e80 && code < 0xa4d0) || (code >= 0xac00 && code <= 0xd7a3) ? 2 : 1;
    }
    return w;
  }

  /** 열 너비 자동 — 머리글과 값 중 가장 넓은 것에 여유를 둔다. */
  function autoWidths(header, rows, given) {
    var count = 0;
    count = Math.max(count, header ? header.length : 0);
    rows.forEach(function (r) { count = Math.max(count, r.length); });
    var widths = [];
    for (var c = 0; c < count; c += 1) {
      var w = header && header[c] != null ? textWidth(header[c]) : 0;
      for (var i = 0; i < rows.length && i < 400; i += 1) {
        var v = rows[i][c];
        var t = v instanceof Date ? '2026-12-06' : v;
        w = Math.max(w, textWidth(t));
      }
      widths.push(Math.min(52, Math.max(6, w + 3)));
    }
    if (given && given.length) {
      for (var j = 0; j < widths.length; j += 1) if (given[j]) widths[j] = given[j];
    }
    return widths;
  }

  function cellXml(ref, style, value, kind) {
    if (value == null || value === '') {
      return style ? '<c r="' + ref + '" s="' + style + '"/>' : '';
    }
    if (kind === 'n') {
      var num = typeof value === 'number' ? value : Number(String(value).replace(/[,\s]/g, ''));
      if (isFinite(num)) {
        return '<c r="' + ref + '" s="' + style + '"><v>' + num + '</v></c>';
      }
    }
    if (kind === 'd') {
      var d = parseDateValue(value);
      if (d) return '<c r="' + ref + '" s="' + style + '"><v>' + dateSerial(d) + '</v></c>';
    }
    return '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' +
      xmlEscape(value) + '</t></is></c>';
  }

  function sheetXml(sheet) {
    var header = sheet.header || null;
    var rows = (sheet.rows || []).filter(function (r) { return r && r.length; });
    var dateCols = sheet.dateColumns || [];
    var numCols = sheet.numColumns || [];
    var title = sheet.title || '';
    var cols = autoWidths(header, title ? rows.concat([[]]) : rows, sheet.widths);

    var r0 = 1;                              // 현재 행 번호
    var body = [];
    var headerRow = 0;

    if (title) {
      var titleRef = 'A1';
      var titleSpan = Math.max(1, cols.length);
      body.push('<row r="1" ht="26" customHeight="1">' +
        cellXml(titleRef, STYLE.title, title, 's') +
        '<c r="' + columnName(titleSpan - 1) + '1" s="' + STYLE.title + '"/>' +
        '</row>');
      r0 = 2;
    }

    if (header) {
      headerRow = r0;
      var cells = header.map(function (h, c) {
        return cellXml(columnName(c) + headerRow, STYLE.header, h, 's');
      }).join('');
      body.push('<row r="' + headerRow + '" ht="20" customHeight="1">' + cells + '</row>');
      r0 += 1;
    }

    rows.forEach(function (row) {
      var cells = row.map(function (value, c) {
        var isDate = dateCols.indexOf(c) >= 0;
        var isNum = numCols.indexOf(c) >= 0;
        var kind = 's';
        var style = STYLE.normal;
        if (isDate) {
          kind = 'd';
          var parsed = parseDateValue(value);
          style = parsed && (parsed.getHours() || parsed.getMinutes()) ? STYLE.datetime : STYLE.date;
          if (!parsed) { kind = 's'; style = STYLE.normal; }
        } else if (isNum) {
          kind = 'n';
          style = STYLE.number;
        } else if (typeof value === 'number' && isFinite(value)) {
          kind = 'n';
        } else if (value instanceof Date) {
          kind = 'd';
          style = value.getHours() || value.getMinutes() ? STYLE.datetime : STYLE.date;
        }
        return cellXml(columnName(c) + r0, style, value, kind);
      }).join('');
      body.push('<row r="' + r0 + '">' + cells + '</row>');
      r0 += 1;
    });

    var lastRow = Math.max(1, r0 - 1);
    var lastCol = Math.max(0, cols.length - 1);
    var ref = 'A1:' + columnName(lastCol) + lastRow;

    var freeze = sheet.freeze;
    if (freeze == null) freeze = header ? (title ? 2 : 1) : 0;
    var pane = '';
    if (freeze > 0) {
      var top = freeze + 1;
      pane = '<pane ySplit="' + freeze + '" topLeftCell="A' + top + '" activePane="bottomLeft" state="frozen"/>' +
        '<selection pane="bottomLeft" activeCell="A' + top + '" sqref="A' + top + '"/>';
    }

    var colsXml = cols.length
      ? '<cols>' + cols.map(function (w, i) {
        return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
      }).join('') + '</cols>'
      : '';

    var filter = '';
    if (header && sheet.autofilter !== false) {
      var hEnd = columnName(lastCol) + lastRow;
      filter = '<autoFilter ref="' + columnName(0) + headerRow + ':' + hEnd + '"/>';
    }

    var merges = '';
    if (title && cols.length > 1) {
      merges = '<mergeCells count="1"><mergeCell ref="A1:' + columnName(lastCol) + '1"/></mergeCells>';
    }

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<dimension ref="' + ref + '"/>' +
      '<sheetViews><sheetView showGridLines="1" workbookViewId="0">' + pane + '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="17"/>' +
      colsXml +
      '<sheetData>' + body.join('') + '</sheetData>' +
      filter + merges +
      '<pageMargins left="0.5" right="0.5" top="0.7" bottom="0.7" header="0.3" footer="0.3"/>' +
      '</worksheet>';
  }

  /* ── 통합 문서 ─────────────────────────────────────── */

  function sheetName(name, used) {
    var clean = String(name || '시트').replace(/[\[\]\*\?\/\\:]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) clean = '시트';
    clean = clean.slice(0, 31);
    var candidate = clean;
    var n = 2;
    while (used.indexOf(candidate) >= 0) {
      var tail = ' ' + n;
      candidate = clean.slice(0, 31 - tail.length) + tail;
      n += 1;
    }
    used.push(candidate);
    return candidate;
  }

  var STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="3">' +
    '<numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/>' +
    '<numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd\\ hh:mm"/>' +
    '<numFmt numFmtId="166" formatCode="#,##0"/>' +
    '</numFmts>' +
    '<fonts count="3">' +
    '<font><sz val="11"/><color theme="1"/><name val="맑은 고딕"/><charset val="129"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF1B3556"/><name val="맑은 고딕"/><charset val="129"/></font>' +
    '<font><b/><sz val="14"/><color rgb="FF14283D"/><name val="맑은 고딕"/><charset val="129"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEAF1F8"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FFB9C8DA"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="6">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' +
    '<alignment vertical="center"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="기본" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  /**
   * 시트 여러 장으로 .xlsx 바이트를 만든다.
   * @param {{sheets: Array<object>}} spec
   * @returns {Blob}
   */
  function blob(spec) {
    var sheets = (spec.sheets || []).filter(function (s) { return s && (s.rows || s.header); });
    if (!sheets.length) sheets = [{ name: '내보내기', header: ['내용'], rows: [['내보낼 자료가 없습니다']] }];
    var used = [];
    var named = sheets.map(function (s) { return { sheet: s, name: sheetName(s.name, used) }; });

    var files = [
      {
        name: '[Content_Types].xml',
        data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          named.map(function (x, i) {
            return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ' +
              'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
          }).join('') +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
          '</Types>'
      },
      {
        name: '_rels/.rels',
        data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
          '</Relationships>'
      },
      {
        name: 'xl/workbook.xml',
        data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
          'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="20000" windowHeight="12000"/></bookViews>' +
          '<sheets>' + named.map(function (x, i) {
            return '<sheet name="' + xmlEscape(x.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
          }).join('') + '</sheets>' +
          '</workbook>'
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          named.map(function (x, i) {
            return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" ' +
              'Target="worksheets/sheet' + (i + 1) + '.xml"/>';
          }).join('') +
          '<Relationship Id="rId' + (named.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
          '</Relationships>'
      },
      { name: 'xl/styles.xml', data: STYLES_XML }
    ];

    named.forEach(function (x, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(x.sheet) });
    });

    var bytes = zipStored(files);
    return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /** 오늘 날짜(YYYY-MM-DD) — 파일 이름에 쓴다. */
  function today() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* ── 엑셀(.xlsx) 읽기 ────────────────────────────────
     내려받은 양식을 그대로 다시 올릴 수 있게, 첫 시트를 줄 배열로 돌려준다.
     브라우저의 DecompressionStream 으로 풀어 외부 라이브러리 없이 읽는다. */

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('이 브라우저에서는 엑셀 파일을 읽을 수 없습니다.');
    }
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzip(buffer) {
    var bytes = new Uint8Array(buffer);
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var eocd = -1;
    for (var i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i -= 1) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd === -1) throw new Error('엑셀 파일 형식을 읽지 못했습니다.');
    var count = dv.getUint16(eocd + 10, true);
    var pointer = dv.getUint32(eocd + 16, true);
    var files = {};
    for (var n = 0; n < count; n += 1) {
      if (dv.getUint32(pointer, true) !== 0x02014b50) break;
      var method = dv.getUint16(pointer + 10, true);
      var size = dv.getUint32(pointer + 20, true);
      var nameLen = dv.getUint16(pointer + 28, true);
      var extraLen = dv.getUint16(pointer + 30, true);
      var commentLen = dv.getUint16(pointer + 32, true);
      var localOffset = dv.getUint32(pointer + 42, true);
      var name = new TextDecoder('utf-8').decode(bytes.subarray(pointer + 46, pointer + 46 + nameLen));
      var localNameLen = dv.getUint16(localOffset + 26, true);
      var localExtraLen = dv.getUint16(localOffset + 28, true);
      var start = localOffset + 30 + localNameLen + localExtraLen;
      var data = bytes.subarray(start, start + size);
      files[name] = { method: method, data: data };
      pointer += 46 + nameLen + extraLen + commentLen;
    }
    return files;
  }

  function decodeEntry(entry) {
    return entry ? new TextDecoder('utf-8').decode(entry.data) : '';
  }

  function unescapeXml(text) {
    return String(text == null ? '' : text)
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, hex) { return String.fromCodePoint(parseInt(hex, 16)); })
      .replace(/&#(\d+);/g, function (_, dec) { return String.fromCodePoint(Number(dec)); })
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');
  }

  function columnIndex(letters) {
    var n = 0;
    for (var i = 0; i < letters.length; i += 1) n = n * 26 + (letters.toUpperCase().charCodeAt(i) - 64);
    return n - 1;
  }

  /** 첫 시트를 줄 배열로. 빈 줄은 빼고 돌려준다. */
  async function read(file) {
    var buffer = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
    var files = await unzip(buffer);
    var workbook = decodeEntry(files['xl/workbook.xml']);
    var rels = decodeEntry(files['xl/_rels/workbook.xml.rels']);
    var sharedXml = files['xl/sharedStrings.xml'];
    if (sharedXml && sharedXml.method === 8) {
      sharedXml = { method: 0, data: await inflateRaw(sharedXml.data) };
    }
    var shared = [];
    var sharedText = decodeEntry(sharedXml);
    if (sharedText) {
      var items = sharedText.match(/<si[\s>][\s\S]*?<\/si>/g) || [];
      shared = items.map(function (si) {
        var ts = si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [];
        return unescapeXml(ts.map(function (t) { return t.replace(/<[^>]+>/g, ''); }).join(''));
      });
    }

    var firstId = (workbook.match(/<sheet[^>]*\br:id="([^"]+)"/) || [])[1];
    var target = 'xl/worksheets/sheet1.xml';
    if (firstId) {
      var rel = rels.match(new RegExp('<Relationship[^>]*Id="' + firstId + '"[^>]*Target="([^"]+)"'));
      if (rel) target = 'xl/' + rel[1].replace(/^\/?xl\//, '').replace(/^\//, '');
    }
    var sheetEntry = files[target] || files['xl/worksheets/sheet1.xml'];
    if (!sheetEntry) throw new Error('엑셀 파일에서 첫 번째 시트를 찾지 못했습니다.');
    if (sheetEntry.method === 8) sheetEntry = { method: 0, data: await inflateRaw(sheetEntry.data) };
    var xml = decodeEntry(sheetEntry);

    var rows = [];
    var rowMatches = xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || [];
    rowMatches.forEach(function (rowXml) {
      var cells = [];
      var cellMatches = rowXml.match(/<c[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || [];
      cellMatches.forEach(function (cellXml) {
        var ref = (cellXml.match(/\br="([A-Z]+)\d+"/) || [])[1];
        if (!ref) return;
        var type = (cellXml.match(/\bt="([^"]+)"/) || [])[1] || 'n';
        var valueTag = (cellXml.match(/<v[^>]*>([\s\S]*?)<\/v>/) || [])[1];
        var value = '';
        if (type === 's') value = shared[Number(valueTag)] || '';
        else if (type === 'inlineStr') {
          var ts = cellXml.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [];
          value = unescapeXml(ts.map(function (t) { return t.replace(/<[^>]+>/g, ''); }).join(''));
        } else if (valueTag != null) {
          value = String(valueTag).trim();
        }
        cells[columnIndex(ref)] = String(value).trim();
      });
      var line = [];
      for (var c = 0; c < cells.length; c += 1) line.push(cells[c] == null ? '' : cells[c]);
      if (line.some(function (v) { return v !== ''; })) rows.push(line);
    });
    return rows;
  }

  /** 브라우저에서 파일로 내려받는다. */
  function save(spec) {
    var name = spec.filename || ('내보내기-' + today() + '.xlsx');
    if (!/\.xlsx$/i.test(name)) name += '.xlsx';
    var data = blob(spec);
    var url = URL.createObjectURL(data);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return name;
  }

  return { blob: blob, save: save, read: read, today: today, columnName: columnName };
});
