/* 바로사진 — 내보내기 (JPG 300dpi · 10×15cm 6장 배치 · PDF) — 모두 브라우저 안에서 */

const DPI = 300;
const MM2PT = 72 / 25.4;

export function mmToPx(mm) { return Math.round(mm / 25.4 * DPI); }

/* JPEG 헤더에 300dpi 표시 넣기 (인쇄할 때 실제 크기로 나오게) */
function setJpegDpi(buf, dpi = DPI) {
  const u8 = new Uint8Array(buf);
  if (u8[0] !== 0xFF || u8[1] !== 0xD8) return new Uint8Array(buf);
  let i = 2;
  while (i < u8.length - 1) {
    if (u8[i] !== 0xFF) { i++; continue; }
    const m = u8[i + 1];
    if (m === 0xE0 && u8[i + 4] === 0x4A && u8[i + 5] === 0x46 && u8[i + 6] === 0x49 && u8[i + 7] === 0x46) {
      u8[i + 11] = 1;                       // units: dots per inch
      u8[i + 12] = (dpi >> 8) & 0xFF; u8[i + 13] = dpi & 0xFF;
      u8[i + 14] = (dpi >> 8) & 0xFF; u8[i + 15] = dpi & 0xFF;
      return u8;
    }
    if (m === 0xD8 || (m >= 0xD0 && m <= 0xD9)) { i += 2; continue; }
    const len = (u8[i + 2] << 8) | u8[i + 3];
    if (len < 2) break;
    i += 2 + len;
  }
  return u8;
}

export async function canvasToJpeg(canvas, quality = 0.94) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));
  const buf = await blob.arrayBuffer();
  return new Blob([setJpegDpi(buf)], { type: 'image/jpeg' });
}

/* 10×15cm(4×6in) 인쇄 한 장 배치 계산 */
export function sheetLayout(spec) {
  const W = mmToPx(100), H = mmToPx(150);   // 10×15cm 세로 한 장
  const gap = Math.round(3.0 * DPI / 25.4);      // 3mm
  const margin = Math.round(4.0 * DPI / 25.4);   // 4mm
  const pw = spec.pw, ph = spec.ph;
  let cols = Math.max(1, Math.floor((W - 2 * margin + gap) / (pw + gap)));
  let rows = Math.max(1, Math.floor((H - 2 * margin + gap) / (ph + gap)));
  while (cols * rows > 6) {
    if (cols * rows > 6 && rows > 1) rows--;
    else if (cols > 1) cols--;
    else break;
  }
  const count = Math.min(6, cols * rows);
  const usedW = cols * pw + (cols - 1) * gap;
  const usedH = rows * ph + (rows - 1) * gap;
  const x0 = Math.round((W - usedW) / 2);
  const y0 = Math.round((H - usedH) / 2);
  return { pageW: W, pageH: H, pw, ph, cols, rows, count, gap, x0, y0, margin };
}

/* 10×15cm 한 장에 사진 여러 장 + 재단 표시 */
export function buildSheetCanvas(photoCanvas, spec) {
  const L = sheetLayout(spec);
  const c = document.createElement('canvas');
  c.width = L.pageW; c.height = L.pageH;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high';

  const mark = Math.round(2.0 * DPI / 25.4);
  let n = 0;
  for (let r = 0; r < L.rows && n < L.count; r++) {
    for (let col = 0; col < L.cols && n < L.count; col++) {
      const px = L.x0 + col * (L.pw + L.gap);
      const py = L.y0 + r * (L.ph + L.gap);
      x.drawImage(photoCanvas, px, py, L.pw, L.ph);
      n++;
    }
  }
  // 재단 위치 표시(사진 바깥 2mm 회색 선)
  x.strokeStyle = '#c9c9c9'; x.lineWidth = 1;
  n = 0;
  for (let r = 0; r < L.rows && n < L.count; r++) {
    for (let col = 0; col < L.cols && n < L.count; col++) {
      const px = L.x0 + col * (L.pw + L.gap);
      const py = L.y0 + r * (L.ph + L.gap);
      const seg = (ax, ay, bx, by) => { x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); };
      // 네 모서리 바깥쪽 짧은 선
      seg(px - mark, py, px - 2, py); seg(px, py - mark, px, py - 2);
      seg(px + L.pw + 2, py, px + L.pw + mark, py); seg(px + L.pw, py - mark, px + L.pw, py - 2);
      seg(px - mark, py + L.ph, px - 2, py + L.ph); seg(px, py + L.ph + 2, px, py + L.ph + mark);
      seg(px + L.pw + 2, py + L.ph, px + L.pw + mark, py + L.ph); seg(px + L.pw, py + L.ph + 2, px + L.pw, py + L.ph + mark);
      n++;
    }
  }
  return { canvas: c, layout: L };
}

/* ── 아주 작은 PDF 작성기 (JPEG 한 장을 페이지에 꽉 채움) ── */
function jpegInfo(bytes) {
  let i = 2;
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xFF) { i++; continue; }
    const m = bytes[i + 1];
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
      const h = (bytes[i + 5] << 8) | bytes[i + 6];
      const w = (bytes[i + 7] << 8) | bytes[i + 8];
      const comps = bytes[i + 9];
      return { w, h, comps };
    }
    if (m === 0xD8 || (m >= 0xD0 && m <= 0xD9)) { i += 2; continue; }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2) break;
    i += 2 + len;
  }
  return null;
}

function asciiBytes(s) {
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 0xFF;
  return a;
}

export async function canvasToPdf(canvas, pageWmm, pageHmm, jpegQuality = 0.95) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', jpegQuality));
  const buf = new Uint8Array(await blob.arrayBuffer());
  const info = jpegInfo(buf);
  if (!info) throw new Error('JPEG 정보를 읽지 못했습니다');

  const pw = (pageWmm * MM2PT).toFixed(2);
  const ph = (pageHmm * MM2PT).toFixed(2);
  const colorSpace = info.comps === 1 ? '/DeviceGray' : '/DeviceRGB';

  const content = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = asciiBytes(content);

  const chunks = [];
  const offsets = [];
  let len = 0;
  const push = (b) => { const u = (typeof b === 'string') ? asciiBytes(b) : b; chunks.push(u); len += u.length; };
  const pushObj = (num, body, streamBytes) => {
    offsets[num] = len;
    push(`${num} 0 obj\n${body}\n`);
    if (streamBytes) { push('stream\n'); push(streamBytes); push('\nendstream\n'); }
    push('endobj\n');
  };

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  pushObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  pushObj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  pushObj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`);
  pushObj(4, `<< /Length ${contentBytes.length} >>`, contentBytes);
  pushObj(5, `<< /Type /XObject /Subtype /Image /Width ${info.w} /Height ${info.h} /ColorSpace ${colorSpace} /BitsPerComponent 8 /Filter /DCTDecode /Length ${buf.length} >>`, buf);
  const xrefAt = len;
  push(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i++) push(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  const out = new Uint8Array(len);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return new Blob([out], { type: 'application/pdf' });
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
}

export function stamp(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

export function sizeLabel(spec) {
  const w = (spec.wmm % 1 === 0) ? spec.wmm : spec.wmm.toFixed(1);
  const h = (spec.hmm % 1 === 0) ? spec.hmm : spec.hmm.toFixed(1);
  return `${w}x${h}`;
}
