/* 바로사진 — 사진 처리 엔진 (브라우저 안에서만 동작, 서버 전송 없음)
 * MediaPipe Tasks Vision: 인물 분할(자기 촬영 분할) + 얼굴 랜드마크
 * 처리 순서: 사진 축소 → 인물 분할 → 배경 흰색 합성 → 얼굴 피부 마스크
 *            → 잡티·붉은기 정리 → 미백 → 규격 크롭
 */
const BASE = new URL('./', import.meta.url).href;   // 앱 폴더 절대 주소
const LIB_PATH = BASE + 'libs';
const SEG_MODEL = BASE + 'models/selfie_segmenter.tflite';
const LM_MODEL = BASE + 'models/face_landmarker.task';

let V = null, seg = null, lm = null;
export const engineState = { ready: false, delegate: '', loadMs: 0, error: null };

/* ───────── 초기화 ───────── */
export async function initEngine({ onStage = () => {} } = {}) {
  if (engineState.ready) return engineState;
  const t0 = performance.now();
  try {
    onStage('처리 도구를 불러오는 중');
    V = await import(LIB_PATH + '/vision_bundle.mjs');
    const fileset = await V.FilesetResolver.forVisionTasks(LIB_PATH);
    onStage('인물 인식 모델을 준비하는 중');
    let delegate = 'GPU';
    try {
      seg = await makeSeg(fileset, 'GPU');
      lm = await makeLm(fileset, 'GPU');
    } catch (e) {
      console.warn('GPU delegate 실패, CPU로 다시 시도', e);
      delegate = 'CPU';
      if (seg) { try { seg.close(); } catch (_) {} seg = null; }
      if (lm) { try { lm.close(); } catch (_) {} lm = null; }
      seg = await makeSeg(fileset, 'CPU');
      lm = await makeLm(fileset, 'CPU');
    }
    engineState.ready = true;
    engineState.delegate = delegate;
    engineState.loadMs = Math.round(performance.now() - t0);
    onStage('준비 완료');
    return engineState;
  } catch (e) {
    engineState.error = e;
    throw e;
  }
}

async function makeSeg(fileset, delegate) {
  return await V.ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: SEG_MODEL, delegate },
    runningMode: 'IMAGE',
    outputCategoryMask: true,
    outputConfidenceMasks: true
  });
}
async function makeLm(fileset, delegate) {
  return await V.FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: LM_MODEL, delegate },
    runningMode: 'IMAGE',
    numFaces: 1,
    minFaceDetectionConfidence: 0.35,
    minFacePresenceConfidence: 0.35
  });
}

/* ───────── 작은 도구들 ───────── */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function ctxOf(c) { return c.getContext('2d', { willReadFrequently: true }); }

/* 박스 블러 (분리형, 가장자리 복제) */
function boxBlur(src, w, h, r) {
  r = Math.max(1, Math.round(r));
  if (r < 1) return Float32Array.from(src);
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  const win = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += src[row + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / win;
      sum += src[row + clamp(x + r + 1, 0, w - 1)] - src[row + clamp(x - r, 0, w - 1)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / win;
      sum += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x];
    }
  }
  return out;
}
function blur(a, w, h, r, passes = 2) {
  let cur = a;
  for (let i = 0; i < passes; i++) cur = boxBlur(cur, w, h, r);
  return cur;
}

/* 자기 유도 필터 (엣지 보존 스무딩) */
function guidedFilter(guide, src, w, h, r, eps) {
  const mI = blur(guide, w, h, r, 1);
  const mP = blur(src, w, h, r, 1);
  const n = w * h;
  const II = new Float32Array(n), IP = new Float32Array(n);
  for (let i = 0; i < n; i++) { II[i] = guide[i] * guide[i]; IP[i] = guide[i] * src[i]; }
  const mII = blur(II, w, h, r, 1), mIP = blur(IP, w, h, r, 1);
  const a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = mII[i] - mI[i] * mI[i];
    a[i] = (mIP[i] - mI[i] * mP[i]) / (v + eps);
    b[i] = mP[i] - a[i] * mI[i];
  }
  const ma = blur(a, w, h, r, 1), mb = blur(b, w, h, r, 1);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = ma[i] * guide[i] + mb[i];
  return out;
}

/* 가중 블러(마스크 있는 영역만 색을 번지게) */
function weightedBlur(vals, weights, w, h, r, passes = 6) {
  const n = w * h;
  let v = Float32Array.from(vals), wt = Float32Array.from(weights);
  for (let p = 0; p < passes; p++) {
    const nv = new Float32Array(n), nw = new Float32Array(n);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, sw = 0;
        for (let dy = -r; dy <= r; dy += r) {
          const yy = clamp(y + dy, 0, h - 1) * w;
          for (let dx = -r; dx <= r; dx += r) {
            const xx = clamp(x + dx, 0, w - 1);
            s += v[yy + xx] * wt[yy + xx];
            sw += wt[yy + xx];
          }
        }
        nv[y * w + x] = sw > 1e-5 ? s / sw : 0;
        nw[y * w + x] = sw > 1e-5 ? 1 : 0;
      }
    }
    v = nv; wt = nw;
  }
  return v;
}

/* ───────── 사진 준비 ───────── */
export function prepareWork(src, maxSide = 1600) {
  const sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight;
  const q = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * q)), h = Math.max(1, Math.round(sh * q));
  const c = makeCanvas(w, h);
  const x = ctxOf(c);
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, w, h);
  return { canvas: c, w, h, q };
}

/* ───────── 인물 분할 ───────── */
function segmentPerson(work) {
  const { canvas, w, h } = work;
  const res = seg.segment(canvas);
  let maskArr = null, mw = 0, mh = 0;
  try {
    const cm = res.confidenceMasks;
    const m = (cm && cm.length) ? cm[cm.length - 1] : null;
    if (m) {
      mw = m.width; mh = m.height;
      maskArr = Float32Array.from(m.getAsFloat32Array());
    } else if (res.categoryMask) {
      const c = res.categoryMask;
      mw = c.width; mh = c.height;
      const raw = c.getAsUint8Array();
      maskArr = new Float32Array(raw.length);
      for (let i = 0; i < raw.length; i++) maskArr[i] = raw[i] ? 1 : 0;
    }
  } finally {
    try { res.close(); } catch (_) {}
  }
  if (!maskArr) throw new Error('인물 분할 결과가 없습니다');

  // 극성 자동 판별: 테두리(배경) 평균과 가운데(사람) 평균 비교
  let border = 0, bn = 0, center = 0, cn = 0;
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const v = maskArr[y * mw + x];
      const isBorder = x < mw * 0.12 || x > mw * 0.88 || y < mh * 0.12 || y > mh * 0.92;
      if (isBorder) { border += v; bn++; }
      if (x > mw * 0.35 && x < mw * 0.65 && y > mh * 0.35 && y < mh * 0.75) { center += v; cn++; }
    }
  }
  border /= Math.max(1, bn); center /= Math.max(1, cn);
  const invert = border > center;

  // 작업 해상도로 업샘플 (캔버스 양선형)
  const mc = makeCanvas(mw, mh);
  const mx = ctxOf(mc);
  const id = mx.createImageData(mw, mh);
  for (let i = 0; i < mw * mh; i++) {
    let v = maskArr[i];
    if (invert) v = 1 - v;
    const b = Math.round(clamp(v, 0, 1) * 255);
    id.data[i * 4] = b; id.data[i * 4 + 1] = b; id.data[i * 4 + 2] = b; id.data[i * 4 + 3] = 255;
  }
  mx.putImageData(id, 0, 0);
  const up = makeCanvas(w, h);
  const ux = ctxOf(up);
  ux.imageSmoothingEnabled = true;
  ux.imageSmoothingQuality = 'high';
  ux.drawImage(mc, 0, 0, w, h);
  const upId = ux.getImageData(0, 0, w, h).data;
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = upId[i * 4] / 255;
  return { alpha, raw: maskArr, mw, mh, invert };
}

/* 가장자리 다듬기: 밝기 안내 유도 필터 + 부드러운 문턱 + 약한 번짐 */
function refineAlpha(work, alpha) {
  const { canvas, w, h } = work;
  const d = ctxOf(canvas).getImageData(0, 0, w, h).data;
  const luma = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    luma[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
  }
  const refined = guidedFilter(luma, alpha, w, h, 6, 5e-5);
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = smoothstep(0.38, 0.80, refined[i]);
  return blur(out, w, h, 2, 1);
}

/* 배경색 추정(테두리에서 안쪽으로 번지게) — 머리카락 경계의 배경 빛 번짐 제거용 */
function estimateBackdrop(work, alpha) {
  const { canvas, w, h } = work;
  const d = ctxOf(canvas).getImageData(0, 0, w, h).data;
  const S = Math.min(320, Math.max(96, Math.round(w / 8))); // 배경색은 조금 촘촘히 본다
  const sw = S, sh = Math.max(1, Math.round(S * h / w));
  const rv = new Float32Array(sw * sh), gv = new Float32Array(sw * sh), bv = new Float32Array(sw * sh);
  const wt = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const sx = Math.min(w - 1, Math.round(x * w / sw)), sy = Math.min(h - 1, Math.round(y * h / sh));
      const i = sy * w + sx, o = y * sw + x;
      const a = alpha[i];
      if (a < 0.25) {
        rv[o] = d[i * 4]; gv[o] = d[i * 4 + 1]; bv[o] = d[i * 4 + 2]; wt[o] = 1 - a;
      } else { wt[o] = 0; }
    }
  }
  const R = weightedBlur(rv, wt, sw, sh, 4, 8);
  const G = weightedBlur(gv, wt, sw, sh, 4, 8);
  const B = weightedBlur(bv, wt, sw, sh, 4, 8);
  // 캔버스로 업샘플
  const c = makeCanvas(sw, sh), x2 = ctxOf(c);
  const id = x2.createImageData(sw, sh);
  for (let i = 0; i < sw * sh; i++) {
    id.data[i * 4] = R[i]; id.data[i * 4 + 1] = G[i]; id.data[i * 4 + 2] = B[i]; id.data[i * 4 + 3] = 255;
  }
  x2.putImageData(id, 0, 0);
  const up = makeCanvas(w, h), ux = ctxOf(up);
  ux.imageSmoothingQuality = 'high';
  ux.drawImage(c, 0, 0, w, h);
  const ud = ux.getImageData(0, 0, w, h).data;
  return { data: ud, w, h };
}

/* 배경을 흰색으로 합성 (경계의 배경색 번짐을 빼고 흰색을 채움) */
function compositeWhite(work, alpha, backdrop, decon = true) {
  const { canvas, w, h } = work;
  const src = ctxOf(canvas).getImageData(0, 0, w, h);
  const d = src.data, bd = backdrop.data;
  const out = new ImageData(w, h);
  const o = out.data;
  for (let i = 0; i < w * h; i++) {
    const a = alpha[i];
    const p = i * 4;
    if (a >= 0.999) {
      o[p] = d[p]; o[p + 1] = d[p + 1]; o[p + 2] = d[p + 2]; o[p + 3] = 255;
    } else if (a <= 0.001) {
      o[p] = 255; o[p + 1] = 255; o[p + 2] = 255; o[p + 3] = 255;
    } else if (!decon) {
      const ia = 1 - a;
      o[p] = d[p] * a + 255 * ia;
      o[p + 1] = d[p + 1] * a + 255 * ia;
      o[p + 2] = d[p + 2] * a + 255 * ia;
      o[p + 3] = 255;
    } else {
      // 관측값 = a*F + (1-a)*B  →  F = (관측 - (1-a)*B)/a,  결과 = a*F + (1-a)*255
      const ia = 1 - a;
      const fR = (d[p] - ia * bd[p]) / a;
      const fG = (d[p + 1] - ia * bd[p + 1]) / a;
      const fB = (d[p + 2] - ia * bd[p + 2]) / a;
      const lift = 0.16 * ia;   // 흰 배경 위에서 경계의 어두운 테를 흰색 쪽으로 눌러 준다
      o[p] = clamp((fR * a + 255 * ia) * (1 - lift) + 255 * lift, 0, 255);
      o[p + 1] = clamp((fG * a + 255 * ia) * (1 - lift) + 255 * lift, 0, 255);
      o[p + 2] = clamp((fB * a + 255 * ia) * (1 - lift) + 255 * lift, 0, 255);
      o[p + 3] = 255;
    }
  }
  const c = makeCanvas(w, h);
  ctxOf(c).putImageData(out, 0, 0);
  return c;
}

/* ───────── 얼굴 랜드마크 ───────── */
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYE_L = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const EYE_R = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const BROW_L = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const BROW_R = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
const LIPS_OUT = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const NOSE = [1, 2, 98, 327, 168, 6, 197, 195, 5, 4, 45, 220, 115, 48, 64, 294, 278, 344, 440, 275, 274, 96, 97, 326];

function alphaBBox(alpha, w, h) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (alpha[y * w + x] > 0.5) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 <= x0 || y1 <= y0) return null;
  return { x0, y0, x1, y1 };
}

function landmarksToFace(res, ox, oy, sx, sy) {
  const list = res.faceLandmarks || [];
  if (!list.length) return null;
  const pts = list[0].map(p => ({ x: p.x * sx + ox, y: p.y * sy + oy }));
  const pick = idx => idx.map(i => pts[i]).filter(Boolean);
  const oval = pick(FACE_OVAL);
  const xs = oval.map(p => p.x), ys = oval.map(p => p.y);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const left = Math.min(...xs), right = Math.max(...xs);
  const hasIris = pts.length >= 478;
  const eyeLX = hasIris ? (pts[468].x + pts[469].x + pts[470].x + pts[471].x + pts[472].x) / 5
    : pick(EYE_L).reduce((s, p) => s + p.x, 0) / EYE_L.length;
  const eyeRX = hasIris ? (pts[473].x + pts[474].x + pts[475].x + pts[476].x + pts[477].x) / 5
    : pick(EYE_R).reduce((s, p) => s + p.x, 0) / EYE_R.length;
  const eyeY = hasIris ? (pts[468].y + pts[473].y) / 2
    : (pick(EYE_L).reduce((s, p) => s + p.y, 0) / EYE_L.length + pick(EYE_R).reduce((s, p) => s + p.y, 0) / EYE_R.length) / 2;
  return {
    pts, oval,
    top, bottom, left, right,
    chinY: pts[152] ? pts[152].y : bottom,
    noseX: pts[1] ? pts[1].x : (left + right) / 2,
    faceW: right - left, faceH: bottom - top,
    eyeX: (eyeLX + eyeRX) / 2, eyeY,
    eyeLX, eyeRX
  };
}

function detectFace(work, alpha) {
  let res = lm.detect(work.canvas);
  let face = landmarksToFace(res, 0, 0, work.w, work.h);
  try { res.close && res.close(); } catch (_) {}

  // 얼굴이 작게 잡히면(전신·넓은 배경) 사람 영역만 잘라 다시 본다
  const tooSmall = !face || face.faceW < work.w * 0.12;
  if (tooSmall && alpha) {
    const bb = alphaBBox(alpha, work.w, work.h);
    if (bb) {
      const mw = (bb.x1 - bb.x0) * 0.12, mh = (bb.y1 - bb.y0) * 0.12;
      const cx0 = Math.max(0, Math.floor(bb.x0 - mw)), cy0 = Math.max(0, Math.floor(bb.y0 - mh));
      const cx1 = Math.min(work.w, Math.ceil(bb.x1 + mw)), cy1 = Math.min(work.h, Math.ceil(bb.y1 + mh));
      const cw = cx1 - cx0, chh = cy1 - cy0;
      // 위쪽 60%만 (얼굴은 사람 영역 위쪽에 있음)
      const fh = Math.round(chh * 0.62);
      const up = Math.min(2.2, Math.max(1, 900 / Math.max(1, cw)));
      const cc = makeCanvas(Math.round(cw * up), Math.round(fh * up));
      const cctx = ctxOf(cc);
      cctx.imageSmoothingQuality = 'high';
      cctx.drawImage(work.canvas, cx0, cy0, cw, fh, 0, 0, cc.width, cc.height);
      const res2 = lm.detect(cc);
      const f2 = landmarksToFace(res2, cx0, cy0, cw, fh);
      try { res2.close && res2.close(); } catch (_) {}
      if (f2 && (!face || f2.faceW > face.faceW)) face = f2;
    }
  }
  return face;
}

/* 정수리 높이: 사람 마스크에서 얼굴 폭 안쪽의 가장 위 */
function findCrown(work, alpha, face) {
  const { w, h } = work;
  const x0 = Math.max(0, Math.floor(face.eyeX - face.faceW * 0.55));
  const x1 = Math.min(w - 1, Math.ceil(face.eyeX + face.faceW * 0.55));
  const y1 = Math.floor(face.eyeY);
  let crown = null;
  for (let y = 0; y < y1; y++) {
    let hits = 0;
    for (let x = x0; x <= x1; x++) if (alpha[y * w + x] > 0.6) hits++;
    if (hits > (x1 - x0) * 0.10) { crown = y; break; }
  }
  return crown === null ? face.top : crown;
}

/* ───────── 분석 (한 장에 한 번) ───────── */
export async function analyze(source, { maxSide = 1600, decon = true } = {}) {
  const T = {};
  let t = performance.now();
  const work = prepareWork(source, maxSide);
  T.prepare = Math.round(performance.now() - t);

  t = performance.now();
  const segRes = segmentPerson(work);
  T.segment = Math.round(performance.now() - t);

  t = performance.now();
  const alpha = refineAlpha(work, segRes.alpha);
  T.refine = Math.round(performance.now() - t);

  t = performance.now();
  const face = detectFace(work, alpha);
  T.landmark = Math.round(performance.now() - t);

  let geo = null;
  if (face) {
    const crownY = findCrown(work, alpha, face);
    geo = {
      crownY, chinY: face.chinY,
      headH: face.chinY - crownY,
      eyeY: face.eyeY, eyeX: face.eyeX,
      faceW: face.faceW, faceH: face.faceH
    };
  }

  const alphaCanvas = makeCanvas(work.w, work.h);
  {
    const ax = ctxOf(alphaCanvas);
    const aid = ax.createImageData(work.w, work.h);
    for (let i = 0; i < work.w * work.h; i++) {
      const v = Math.round(clamp(alpha[i], 0, 1) * 255);
      aid.data[i * 4] = v; aid.data[i * 4 + 1] = v; aid.data[i * 4 + 2] = v; aid.data[i * 4 + 3] = v;
    }
    ax.putImageData(aid, 0, 0);
  }

  t = performance.now();
  const backdrop = estimateBackdrop(work, alpha);
  T.backdrop = Math.round(performance.now() - t);

  t = performance.now();
  const flat = compositeWhite(work, alpha, backdrop, decon);
  T.composite = Math.round(performance.now() - t);

  T.total = Object.values(T).reduce((a, b) => a + b, 0);
  return { work, alpha, alphaCanvas, alphaRaw: segRes, face, geo, flat, timings: T };
}

/* ───────── 피부 마스크 + 보정 ───────── */
const CONF = {
  feather: 2.2,        // 마스크 번짐(px, 작업 해상도 기준)
  protectGrow: 0.022,  // 눈·눈썹·입술 보호 영역 확장(얼굴 폭 대비)
  spotRadius: 0.030,   // 잡티 제거 유도 필터 반경(얼굴 폭 대비)
  chromaRadius: 0.05,  // 붉은기 평탄화 반경(얼굴 폭 대비)
  eps: 90,             // 유도 필터 eps (0~255 밝기 단위)
  spotThresh0: 0.9,
  spotThresh1: 5.5
};

function polyToMask(polys, w, h, blurPx = 0) {
  const c = makeCanvas(w, h);
  const x = ctxOf(c);
  x.fillStyle = '#fff';
  x.strokeStyle = '#fff';
  x.lineJoin = 'round';
  for (const poly of polys) {
    const pts = poly.pts;
    if (pts.length < 3) continue;
    x.beginPath();
    x.moveTo(pts[0].x - poly.ox, pts[0].y - poly.oy);
    for (let i = 1; i < pts.length; i++) x.lineTo(pts[i].x - poly.ox, pts[i].y - poly.oy);
    x.closePath();
    if (poly.grow) { x.lineWidth = poly.grow * 2; x.stroke(); }
    x.fill();
  }
  const d = x.getImageData(0, 0, w, h).data;
  const m = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = d[i * 4 + 3] / 255;
  return blurPx > 0 ? blur(m, w, h, blurPx, 1) : m;
}

function skinSoftness(r, g, b) {
  // 피부색 확률(0~1) — YCbCr 기반 부드러운 판정
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const pCb = smoothstep(68, 82, cb) * (1 - smoothstep(126, 140, cb));
  const pCr = smoothstep(126, 136, cr) * (1 - smoothstep(176, 188, cr));
  const pY = smoothstep(24, 46, y) * (1 - smoothstep(246, 254, y));
  const rg = r - g, gb = g - b;
  const pR = smoothstep(2, 14, rg) * (1 - smoothstep(90, 130, rg));
  return clamp(pCb * pCr * pY * (0.35 + 0.65 * pR), 0, 1);
}

/* 한 장의 사진에 보정 적용. canvas를 직접 고친다. */
export function applyRetouch(canvas, face, geo, opt, q = 1, alphaCanvas = null) {
  const whiten = clamp((opt.whiten ?? 0) / 100, 0, 1);
  const blemish = clamp((opt.blemish ?? 0) / 100, 0, 1);
  if (whiten <= 0 && blemish <= 0) return;
  if (!face) return;

  const W = canvas.width, H = canvas.height;
  const ctx = ctxOf(canvas);
  const scale = q;   // 작업 해상도 → 이 캔버스 배율

  const fw = face.faceW * scale;
  const pad = Math.max(8, Math.round(fw * 0.22));
  const x0 = clamp(Math.floor((face.left) * scale - pad), 0, W - 1);
  const y0 = clamp(Math.floor((face.top) * scale - pad), 0, H - 1);
  const x1 = clamp(Math.ceil((face.right) * scale + pad), 1, W);
  const y1v = clamp(Math.ceil((face.chinY + face.faceH * 0.55) * scale + pad), 1, H);
  const rw = x1 - x0, rh = y1v - y0;
  if (rw < 8 || rh < 8) return;

  const img = ctx.getImageData(x0, y0, rw, rh);
  const d = img.data;
  const n = rw * rh;
  const R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { R[i] = d[i * 4]; G[i] = d[i * 4 + 1]; B[i] = d[i * 4 + 2]; }

  // 좌표 변환 (작업 좌표 → ROI 좌표)
  const sc = (p) => ({ x: p.x * scale - x0, y: p.y * scale - y0 });
  const ovalPts = face.oval.map(sc);
  const lipPts = LIPS_OUT.filter(i => face.pts[i]).map(i => sc(face.pts[i]));
  const eyeL = EYE_L.filter(i => face.pts[i]).map(i => sc(face.pts[i]));
  const eyeR = EYE_R.filter(i => face.pts[i]).map(i => sc(face.pts[i]));
  const browL = BROW_L.filter(i => face.pts[i]).map(i => sc(face.pts[i]));
  const browR = BROW_R.filter(i => face.pts[i]).map(i => sc(face.pts[i]));
  const nosePts = NOSE.filter(i => face.pts[i]).map(i => sc(face.pts[i]));

  const faceMask = polyToMask([{ pts: ovalPts, ox: 0, oy: 0, grow: fw * 0.015 }], rw, rh, 0);
  const protect = polyToMask([
    { pts: eyeL, ox: 0, oy: 0, grow: fw * CONF.protectGrow },
    { pts: eyeR, ox: 0, oy: 0, grow: fw * CONF.protectGrow },
    { pts: browL, ox: 0, oy: 0, grow: fw * CONF.protectGrow },
    { pts: browR, ox: 0, oy: 0, grow: fw * CONF.protectGrow },
    { pts: lipPts, ox: 0, oy: 0, grow: fw * CONF.protectGrow * 0.8 }
  ], rw, rh, Math.max(1, fw * 0.012));

  // 목 영역(얼굴 아래, 피부색일 때만)
  const chinY = face.chinY * scale - y0;
  const cx = face.eyeX * scale - x0;
  const neckHalf = fw * 0.30;
  const neckPts = [
    { x: cx - neckHalf, y: chinY - fw * 0.06 },
    { x: cx + neckHalf, y: chinY - fw * 0.06 },
    { x: cx + neckHalf * 1.10, y: chinY + fw * 0.52 },
    { x: cx - neckHalf * 1.10, y: chinY + fw * 0.52 }
  ];
  const neckMask = polyToMask([{ pts: neckPts, ox: 0, oy: 0 }], rw, rh, 0);

  // 최종 피부 마스크
  const skin = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = R[i], g = G[i], b = B[i];
    const s = skinSoftness(r, g, b);
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const gate = smoothstep(30, 52, y) * (1 - smoothstep(243, 252, y)); // 그림자·반사 제외
    const fm = faceMask[i];
    const nm = neckMask[i] * 0.85;
    skin[i] = clamp(Math.max(fm * (0.35 + 0.65 * s), nm * s * s) * gate, 0, 1) * (1 - protect[i]);
  }
  let soft = blur(skin, rw, rh, Math.max(1, Math.round(fw * 0.008)), 2);
  if (alphaCanvas) {
    // 사람 실루엣 가장자리에서는 보정을 줄인다(경계 흰 테 방지)
    const ad = ctxOf(alphaCanvas).getImageData(x0, y0, rw, rh).data;
    for (let i = 0; i < n; i++) soft[i] *= smoothstep(0.55, 0.9, ad[i * 4 + 3] / 255);
  }

  if (opt.debug) {
    const msum = (arr) => { let t = 0; for (let i = 0; i < arr.length; i++) t += arr[i]; return +(t / arr.length).toFixed(3); };
    console.log('DEBUG roi', JSON.stringify({ rw, rh, x0, y0, fw, x1, y1v, scale }),
      'faceMask', msum(faceMask), 'neck', msum(neckMask), 'protect', msum(protect), 'skin', msum(skin), 'soft', msum(soft),
      'oval0', JSON.stringify(ovalPts[0]), 'faceLeft', face.left, face.right, face.top, face.chinY);
    const mc = makeCanvas(rw, rh), mx = ctxOf(mc);
    const idm = mx.createImageData(rw, rh);
    for (let i = 0; i < n; i++) {
      const v = Math.round(clamp(soft[i], 0, 1) * 255);
      idm.data[i * 4] = v; idm.data[i * 4 + 1] = v; idm.data[i * 4 + 2] = v; idm.data[i * 4 + 3] = 255;
    }
    mx.putImageData(idm, 0, 0);
    window.__skinMask = { canvas: mc, x0, y0 };
  }

  // 작업용 Lab
  const L = new Float32Array(n), A = new Float32Array(n), Bc = new Float32Array(n);
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lut[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const Xn = 0.95047, Yn = 1.0, Zn = 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : (7.787 * t + 16 / 116);
  for (let i = 0; i < n; i++) {
    const r = lut[Math.round(clamp(R[i], 0, 255))], g = lut[Math.round(clamp(G[i], 0, 255))], b = lut[Math.round(clamp(B[i], 0, 255))];
    const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / Xn;
    const Y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / Yn;
    const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / Zn;
    const fx = f(X), fy = f(Y), fz = f(Z);
    L[i] = 116 * fy - 16;
    A[i] = 500 * (fx - fy);
    Bc[i] = 200 * (fy - fz);
  }

  const rSpot = Math.max(2, Math.round(fw * CONF.spotRadius));
  const rChroma = Math.max(3, Math.round(fw * CONF.chromaRadius));

  // 잡티: 두 스케일(작은 점 / 큰 얼룩)에서 주변보다 어두운 부분을 눌러 준다
  let Lout = L;
  if (blemish > 0) {
    const base1 = guidedFilter(L, L, rw, rh, rSpot, CONF.eps);
    const base2 = guidedFilter(L, L, rw, rh, rSpot * 2.6, CONF.eps * 2.2);
    const tex = blur(L, rw, rh, Math.max(1, Math.round(fw * 0.006)), 1);
    const outL = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const m = soft[i];
      const d1 = L[i] - base1[i];
      const d2 = L[i] - base2[i];
      // 주변보다 어두운 정도에 비례해 눌러 준다(밝은 반사·윤곽은 건드리지 않음)
      const w1 = smoothstep(CONF.spotThresh0, CONF.spotThresh1, d1);
      const w2 = smoothstep(CONF.spotThresh0 * 1.6, CONF.spotThresh1 * 1.5, d2);
      const k = Math.pow(blemish, 0.72);
      let v = L[i] - (d1 * 0.50 + d2 * 0.40) * k * m;
      v = v - (d1 * w1 * 0.55 + d2 * w2 * 0.45) * k * m;
      // 피부결(미세 질감)은 조금만 남겨 플라스틱 느낌 방지
      const fine = L[i] - tex[i];
      if (Math.abs(fine) < 6) v += fine * 0.30 * blemish * m;
      outL[i] = v;
    }
    Lout = outL;
  }

  // 붉은기·잡티 색: 색도 성분 평탄화
  let Aout = A, Bout = Bc;
  if (blemish > 0) {
    const aF = blur(A, rw, rh, rChroma, 2);
    const bF = blur(Bc, rw, rh, rChroma, 2);
    Aout = new Float32Array(n); Bout = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const m = soft[i] * blemish;
      const kk = Math.pow(blemish, 0.72) * m;
      Aout[i] = A[i] - (A[i] - aF[i]) * 0.85 * kk;
      Bout[i] = Bc[i] - (Bc[i] - bF[i]) * 0.50 * kk;
    }
  }

  // 미백: 밝기 들어올리고 살짝 중성화
  let Lfin = Lout, Afin = Aout, Bfin = Bout;
  if (whiten > 0) {
    Lfin = new Float32Array(n); Afin = new Float32Array(n); Bfin = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const m = soft[i] * whiten;
      const t = clamp(Lout[i] / 100, 0, 1);
      const head = 1 - smoothstep(0.82, 0.99, t);         // 하이라이트 보호
      const lift = (100 - Lout[i]) * 0.26 * head;
      let v = Lout[i] + lift * m;
      v += (t - 0.55) * 2.6 * m;                            // 중간톤 또렷하게
      Lfin[i] = v;
      Afin[i] = Aout[i] * (1 - 0.13 * m);
      Bfin[i] = Bout[i] * (1 - 0.10 * m);
    }
  }

  // Lab → RGB
  const lab2rgb = (l, a, bb) => {
    const fy = (l + 16) / 116, fx = a / 500 + fy, fz = fy - bb / 200;
    const finv = t => { const t3 = t * t * t; return t3 > 0.008856 ? t3 : (t - 16 / 116) / 7.787; };
    const X = finv(fx) * Xn, Y = finv(fy) * Yn, Z = finv(fz) * Zn;
    let r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
    let g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
    let b = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
    const g2 = v => { v = clamp(v, 0, 1); return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
    return [g2(r) * 255, g2(g) * 255, g2(b) * 255];
  };

  for (let i = 0; i < n; i++) {
    const m = soft[i];
    if (m < 0.004) continue;
    const [nr, ng, nb] = lab2rgb(Lfin[i], Afin[i], Bfin[i]);
    const p = i * 4;
    d[p] = d[p] + (nr - d[p]) * m;
    d[p + 1] = d[p + 1] + (ng - d[p + 1]) * m;
    d[p + 2] = d[p + 2] + (nb - d[p + 2]) * m;
  }
  ctx.putImageData(img, x0, y0);
}

function alphaCanvasFor(analysis, q) {
  if (!analysis.alphaCanvas) return null;
  if (q >= 0.999) return analysis.alphaCanvas;
  const w = Math.max(1, Math.round(analysis.alphaCanvas.width * q));
  const h = Math.max(1, Math.round(analysis.alphaCanvas.height * q));
  const c = makeCanvas(w, h);
  const x = ctxOf(c);
  x.imageSmoothingQuality = 'high';
  x.drawImage(analysis.alphaCanvas, 0, 0, w, h);
  return c;
}

/* ───────── 화면용/저장용 렌더 ───────── */
export function renderPhoto(analysis, opt, maxSide = 0) {
  if (!analysis || !analysis.flat) return null;
  const src = analysis.flat;
  const q = maxSide > 0 ? Math.min(1, maxSide / Math.max(src.width, src.height)) : 1;
  const w = Math.max(1, Math.round(src.width * q)), h = Math.max(1, Math.round(src.height * q));
  const c = makeCanvas(w, h);
  const x = ctxOf(c);
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, w, h);
  if (analysis.face && (opt.whiten > 0 || opt.blemish > 0)) {
    applyRetouch(c, analysis.face, analysis.geo, opt, q, alphaCanvasFor(analysis, q));
  }
  return { canvas: c, q };
}

/* 규격 크롭 위치 계산 (사진 좌표계) */
export function cropBox(analysis, spec, adjust = {}) {
  const geo = analysis.geo;
  if (!geo || !(geo.headH > 1)) {
    // 얼굴을 못 찾았을 때: 가운데를 규격 비율로
    const w = analysis.work.w, h = analysis.work.h;
    const ar = spec.pw / spec.ph;
    let cw = w, ch = w / ar;
    if (ch > h) { ch = h; cw = h * ar; }
    return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch, noFace: true };
  }
  const zoom = adjust.zoom || 1;
  const s = (spec.headRatio * spec.ph) / geo.headH * zoom;  // 출력 px / 원본 px
  const cw = spec.pw / s, chh = spec.ph / s;
  // 정수리 위 여백을 기준으로 앉힌다(규정은 '머리 길이'만 정하고 눈높이는 정하지 않음)
  const topMargin = (spec.topMargin != null ? spec.topMargin : 0.085) * chh;
  let y = geo.crownY - topMargin;
  let x = geo.eyeX - cw / 2;
  if (adjust.dx) x += adjust.dx * cw;
  if (adjust.dy) y += adjust.dy * chh;
  return { x, y, w: cw, h: chh, noFace: false };
}

/* 규격대로 잘라 저장용 캔버스 만들기 */
export function renderCrop(photo, analysis, spec, adjust = {}) {
  const box = cropBox(analysis, spec, adjust);
  const out = makeCanvas(spec.pw, spec.ph);
  const x = ctxOf(out);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, spec.pw, spec.ph);
  x.imageSmoothingQuality = 'high';
  const q = photo.q || 1;
  x.drawImage(photo.canvas, box.x * q, box.y * q, box.w * q, box.h * q, 0, 0, spec.pw, spec.ph);
  return out;
}
