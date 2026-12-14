/* 바로사진 — 화면과 흐름 */
import { initEngine, analyze, renderPhoto, renderCrop, cropBox, engineState } from './engine.js';
import { SPECS, specById, applyCustomSize } from './specs.js';
import * as EX from './export.js';

const $ = (id) => document.getElementById(id);

const S = {
  photos: [],          // {id, name, bitmap, analysis, settings:{whiten,blemish,zoom,dx,dy}, specId, el}
  cur: -1,
  specId: 'id',
  custom: { wmm: 35, hmm: 45 },
  previewCache: null,  // {key, canvas, q}
  busy: false,
  engineReady: false
};

const DEFAULT_SETTINGS = { whiten: 50, blemish: 45, zoom: 1, dx: 0, dy: 0 };

/* ───────── 공통 ───────── */
function toast(msg, ms = 2200) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
function busy(on, text = '', pct = null) {
  S.busy = on;
  $('busy').hidden = !on;
  if (text) $('busyText').textContent = text;
  if (pct !== null) $('busyBar').style.width = Math.round(pct * 100) + '%';
  else if (on) $('busyBar').style.width = '0%';
}
function currentSpec() {
  const s = specById(S.specId);
  return s.id === 'custom' ? applyCustomSize(s, S.custom.wmm, S.custom.hmm) : s;
}
function photo() { return S.photos[S.cur] || null; }

/* ───────── 시작 화면 예시 비교 ───────── */
(function initExample() {
  function slider(frameId, wrapId, divId, onTap) {
    const frame = $(frameId), wrap = $(wrapId), div = $(divId);
    if (!frame) return;
    let dragging = false, moved = 0, sx = 0;
    const setPos = (clientX) => {
      const r = frame.getBoundingClientRect();
      let p = (clientX - r.left) / r.width;
      p = Math.max(0.06, Math.min(0.94, p));
      wrap.style.clipPath = `inset(0 0 0 ${(p * 100).toFixed(1)}%)`;
      div.style.left = (p * 100).toFixed(1) + '%';
    };
    frame.addEventListener('pointerdown', (e) => {
      dragging = true; moved = 0; sx = e.clientX;
      frame.setPointerCapture(e.pointerId);
    });
    frame.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      moved = Math.max(moved, Math.abs(e.clientX - sx));
      if (moved > 6) setPos(e.clientX);
    });
    frame.addEventListener('pointerup', (e) => {
      dragging = false;
      if (moved <= 6) setPos(e.clientX);
      if (moved <= 6 && onTap) onTap();
    });
    frame.addEventListener('pointercancel', () => { dragging = false; });
  }
  slider('exFrame', 'exAfterWrap', 'exDivider', () => { $('exModal').hidden = false; });
  slider('exFrameBig', 'exAfterWrapBig', 'exDividerBig', null);
  $('exClose').onclick = () => { $('exModal').hidden = true; };
  $('exModal').addEventListener('click', (e) => { if (e.target === $('exModal')) $('exModal').hidden = true; });
})();

/* ───────── 사진 넣기 ───────── */
async function ensureEngine() {
  if (S.engineReady) return;
  const t0 = performance.now();
  window.__metrics = window.__metrics || {};
  window.__metrics.engineStart = t0;
  $('firstRunNote').hidden = false;
  busy(true, '처음 한 번, 처리 도구를 준비합니다', 0.05);
  await initEngine({
    onStage: (s) => { $('busyText').textContent = s; }
  });
  S.engineReady = true;
  window.__metrics.engineInitMs = Math.round(performance.now() - t0);
  window.__metrics.engineLoadMs = engineState.loadMs;
  busy(false);
  $('firstRunNote').hidden = true;
}

async function onFiles(fileList) {
  const files = Array.from(fileList || []).filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  try {
    await ensureEngine();
  } catch (e) {
    console.error(e);
    busy(false);
    toast('처리 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    return;
  }

  busy(true, '사진을 불러오는 중', 0);
  const added = [];
  let small = 0;
  for (const f of files) {
    try {
      const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(f));
      if (Math.max(bmp.width, bmp.height) < 600) small++;
      added.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: f.name || '사진', blob: f, bitmap: bmp,
        analysis: null, settings: { ...DEFAULT_SETTINGS }, specId: S.specId });
    } catch (e) { console.warn('이미지 열기 실패', f.name, e); }
  }
  if (!added.length) { busy(false); toast('사진을 열지 못했습니다.'); return; }
  S.photos.push(...added);

  for (let i = 0; i < added.length; i++) {
    const p = added[i];
    busy(true, `사진을 처리하는 중 (${i + 1}/${added.length})`, i / added.length);
    try {
      const ta = performance.now();
      p.analysis = await analyze(p.bitmap, { maxSide: 1600 });
      (window.__metrics.analyses = window.__metrics.analyses || []).push({ name: p.name, ms: Math.round(performance.now() - ta), timings: p.analysis.timings });
      if (!p.analysis.face) console.warn('얼굴을 찾지 못했습니다', p.name);
    } catch (e) {
      console.error('분석 실패', e);
    }
  }
  busy(false);
  syncSavedUI();
  showEdit();
  selectPhoto(S.photos.length - added.length);   // 방금 넣은 첫 사진
  saveStore();
  if (small) toast('사진이 작아 얼굴이 흐릴 수 있습니다 · 긴 쪽 1,600px 이상 원본을 권합니다', 3200);
}

/* ───────── 화면 전환 ───────── */
/* 사진이 하나도 없을 때: 특정 인물 사진을 미리 채우지 않고 빈 증명사진 틀만 보여 준다 */
function renderEmpty() {
  const empty = S.photos.length === 0;
  const view = $('viewEdit');
  if (view) view.classList.toggle('is-empty', empty);
  const box = $('stageEmpty');
  if (box) box.hidden = !empty;
  const sp = currentSpec();
  const size = $('esSize');
  if (size) size.textContent = `${(sp.wmm / 10).toFixed(1)} × ${(sp.hmm / 10).toFixed(1)} cm`;
  if (empty) {
    $('stageBad').hidden = true;
    $('stageHint').style.opacity = '0';
    const cv = $('preview');
    cv.width = 1; cv.height = 1;
    cv.getContext('2d').clearRect(0, 0, 1, 1);
  }
}
function showEdit() {
  $('viewStart').hidden = true;
  $('viewEdit').hidden = false;
  renderEmpty();
}
function showStart() {
  $('viewEdit').hidden = true;
  $('viewStart').hidden = false;
  syncSavedUI();
  saveStore();
}
/* 저장된 사진이 있을 때만 첫 화면에 «이전 사진 이어서 편집 · 모두 지우기» 한 줄을 보여 준다 */
function syncSavedUI() {
  const has = S.photos.length > 0;
  $('btnClear').hidden = !has;
  const resume = $('btnResume');
  if (resume) {
    resume.hidden = !has;
    if (has) resume.textContent = `이전 사진 ${S.photos.length}장 이어서 편집`;
  }
  $('viewStart').classList.toggle('has-saved', has);
}

/* ───────── 규격 칩 ───────── */
function buildSpecRow() {
  const row = $('specRow');
  row.innerHTML = '';
  for (const s of SPECS) {
    const b = document.createElement('button');
    b.className = 'chip' + (s.id === S.specId ? ' on' : '');
    b.textContent = s.name;
    b.dataset.spec = s.id;
    b.onclick = () => {
      if (s.id === 'custom') { askCustom(); }
      S.specId = s.id;
      if (photo()) photo().specId = s.id;
      buildSpecRow();
      updateSpecTitle();
      drawPreview(true);
      saveStore();
    };
    row.appendChild(b);
  }
}
function askCustom() {
  const w = prompt('가로 길이(mm)', String(S.custom.wmm));
  if (w === null) return;
  const h = prompt('세로 길이(mm)', String(S.custom.hmm));
  if (h === null) return;
  const ww = parseFloat(w), hh = parseFloat(h);
  if (!(ww > 5 && ww < 300 && hh > 5 && hh < 300)) { toast('5~300mm 사이로 입력해 주세요.'); return; }
  S.custom = { wmm: ww, hmm: hh };
  S.specId = 'custom';
  if (photo()) photo().specId = 'custom';
  buildSpecRow();
  updateSpecTitle();
  drawPreview(true);
}
function updateSpecTitle() {
  const sp = currentSpec();
  $('specTitle').textContent = sp.name;
  $('specMeta').textContent = `${sp.wmm}×${sp.hmm}cm · ${sp.pw}×${sp.ph}px · 얼굴 ${Math.round(sp.headRatio * 100)}%`;
}

/* ───────── 사진 선택 ───────── */
function buildFilmstrip() {
  const strip = $('filmstrip');
  strip.innerHTML = '';
  S.photos.forEach((p, i) => {
    const d = document.createElement('button');
    d.className = 'thumb' + (i === S.cur ? ' on' : '');
    d.setAttribute('aria-label', `사진 ${i + 1}`);
    const img = document.createElement('img');
    const src = thumbURL(p);
    if (src) img.src = src;
    d.appendChild(img);
    if (p.analysis && p.analysis.face) { const dot = document.createElement('i'); dot.className = 'dot'; d.appendChild(dot); }
    d.onclick = () => selectPhoto(i);
    strip.appendChild(d);
  });
  if (S.photos.length > 1) strip.hidden = false; else strip.hidden = true;
}
const thumbCache = new WeakMap();
function thumbURL(p) {
  if (thumbCache.has(p)) return thumbCache.get(p);
  if (!p.analysis) return null;
  const c = document.createElement('canvas');
  const s = p.analysis.flat;
  const k = 120 / Math.max(s.width, s.height);
  c.width = Math.round(s.width * k); c.height = Math.round(s.height * k);
  c.getContext('2d').drawImage(s, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.7);
  thumbCache.set(p, url);
  return url;
}

function selectPhoto(i) {
  if (!S.photos[i]) { S.cur = -1; renderEmpty(); return; }
  S.cur = i;
  S.previewCache = null;
  const p = S.photos[i];
  S.specId = p.specId || S.specId;
  buildSpecRow();
  buildFilmstrip();
  updateSpecTitle();
  syncSliders();
  renderEmpty();
  drawPreview(true);
}

function syncSliders() {
  const p = photo(); if (!p) return;
  $('sWhiten').value = p.settings.whiten;
  $('oWhiten').textContent = p.settings.whiten;
  $('sBlemish').value = p.settings.blemish;
  $('oBlemish').textContent = p.settings.blemish;
  $('sZoom').value = Math.round(p.settings.zoom * 100);
}

/* ───────── 미리보기 ───────── */
let rafId = 0;

function baseFor(p, sp, hiRes) {
  const box = cropBox(p.analysis, sp, p.settings);
  const workW = p.analysis.work.w;
  // 규격으로 잘라 낸 부분이 화면에서 충분히 커 보이도록 사진을 그만큼 크게 그린다
  const need = Math.round(900 * (workW / Math.max(1, box.w)));
  const maxSide = hiRes ? Math.min(workW, Math.max(need, 1100)) : Math.min(workW, Math.max(700, need * 0.55));
  const key = `${p.id}|${p.settings.whiten}|${p.settings.blemish}|${maxSide}`;
  if (S.previewCache && S.previewCache.key === key) return S.previewCache;
  const r = renderPhoto(p.analysis, { whiten: p.settings.whiten, blemish: p.settings.blemish }, maxSide);
  S.previewCache = { key, canvas: r.canvas, q: r.q };
  return S.previewCache;
}

function paint(cv, base, box, sp) {
  const ctx = cv.getContext('2d');
  const longSide = Math.min(1000, Math.max(620, base.canvas.width * 0.55));
  const k = longSide / Math.max(sp.pw, sp.ph);
  const W = Math.round(sp.pw * k), H = Math.round(sp.ph * k);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = 'high';
  const q = base.q;
  ctx.drawImage(base.canvas, box.x * q, box.y * q, box.w * q, box.h * q, 0, 0, W, H);
}

function drawPreview(hiRes = false) {
  const p = photo();
  if (!p || !p.analysis) { renderEmpty(); return; }
  const sp = currentSpec();
  const box = cropBox(p.analysis, sp, p.settings);
  const base = baseFor(p, sp, hiRes);
  paint($('preview'), base, box, sp);

  // 너무 작은 얼굴 경고
  const headPx = (p.analysis.geo ? p.analysis.geo.headH : 0);
  const need = sp.headRatio * sp.ph;
  const bad = $('stageBad');
  if (!p.analysis.face) {
    bad.hidden = false; bad.textContent = '얼굴을 찾지 못했습니다. 얼굴이 크게 나온 정면 사진으로 다시 시도해 주세요.';
  } else if (headPx > 5 && need / headPx > 1.35) {
    bad.hidden = false;
    bad.textContent = '원본에서 얼굴이 작아 인쇄하면 조금 부드러워질 수 있습니다. 얼굴이 더 크게 나온 사진을 권합니다.';
  } else { bad.hidden = true; }

  $('stageHint').style.opacity = '1';
  clearTimeout(drawPreview._t);
  drawPreview._t = setTimeout(() => { $('stageHint').style.opacity = '0'; }, 2600);
}

function drawCompare(showOriginal) {
  const p = photo(); if (!p || !p.analysis) return;
  const sp = currentSpec();
  const box = cropBox(p.analysis, sp, p.settings);
  let base = S.previewCache;
  if (showOriginal) {
    const key = `${p.id}|orig|${Math.round(base ? base.canvas.width : 900)}`;
    if (!drawCompare._orig || drawCompare._origKey !== key) {
      const o = renderPhoto(p.analysis, { whiten: 0, blemish: 0 }, base ? base.canvas.width : 900);
      drawCompare._orig = { canvas: o.canvas, q: o.q };
      drawCompare._origKey = key;
    }
    base = drawCompare._orig;
  }
  if (!base) return;
  paint($('preview'), base, box, sp);
}

/* ───────── 조작 ───────── */
function bindStage() {
  const stage = $('stage');
  let pointers = new Map();
  let start = null;

  stage.addEventListener('pointerdown', (e) => {
    if (!$('saveSheet').hidden) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.setPointerCapture(e.pointerId);
    const p = photo(); if (!p) return;
    start = { dx: p.settings.dx, dy: p.settings.dy, zoom: p.settings.zoom, x: e.clientX, y: e.clientY, pinch: pointers.size === 2 ? pinchDist() : 0 };
  });
  function pinchDist() {
    const a = [...pointers.values()];
    if (a.length < 2) return 0;
    return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
  }
  stage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !start) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = photo(); if (!p) return;
    const rect = stage.getBoundingClientRect();
    if (pointers.size >= 2) {
      const d = pinchDist();
      if (start.pinch > 0) {
        const z = Math.min(1.4, Math.max(0.8, start.zoom * (d / start.pinch)));
        p.settings.zoom = z;
        $('sZoom').value = Math.round(z * 100);
        scheduleDraw();
      }
    } else {
      const dx = (e.clientX - start.x) / Math.max(1, rect.width);
      const dy = (e.clientY - start.y) / Math.max(1, rect.height);
      p.settings.dx = Math.max(-0.6, Math.min(0.6, start.dx + dx));
      p.settings.dy = Math.max(-0.6, Math.min(0.6, start.dy + dy));
      scheduleDraw();
    }
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) { start = null; saveStore(); }
    else if (pointers.size === 1) {
      const a = [...pointers.values()][0];
      const p = photo();
      start = p ? { dx: p.settings.dx, dy: p.settings.dy, zoom: p.settings.zoom, x: a.x, y: a.y, pinch: 0 } : null;
    }
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
}

function scheduleDraw() {
  if (rafId) return;
  rafId = requestAnimationFrame(() => { rafId = 0; drawPreview(); });
}

/* ───────── 저장 ───────── */
async function buildOutput(kind) {
  const p = photo();
  const sp = currentSpec();
  const full = renderPhoto(p.analysis, { whiten: p.settings.whiten, blemish: p.settings.blemish }, 0);
  const crop = renderCrop(full, p.analysis, sp, p.settings);
  const base = `${sp.name}-${EX.sizeLabel(sp)}-${EX.stamp()}`;
  if (kind === 'pdf6') {
    const { canvas, layout } = EX.buildSheetCanvas(crop, sp);
    const blob = await EX.canvasToPdf(canvas, 100, 150);
    return { blob, name: `${base}-6장-10x15.pdf`, count: layout.count };
  }
  if (kind === 'pdf1') {
    const blob = await EX.canvasToPdf(crop, sp.wmm, sp.hmm);
    return { blob, name: `${base}-1장.pdf` };
  }
  if (kind === 'jpg6') {
    const { canvas, layout } = EX.buildSheetCanvas(crop, sp);
    const blob = await EX.canvasToJpeg(canvas, 0.95);
    return { blob, name: `${base}-6장-10x15.jpg`, count: layout.count };
  }
  if (kind === 'jpg1') {
    const blob = await EX.canvasToJpeg(crop, 0.95);
    return { blob, name: `${base}.jpg` };
  }
  if (kind === 'web') {
    const k = Math.min(1, 900 / Math.max(crop.width, crop.height));
    const c = document.createElement('canvas');
    c.width = Math.round(crop.width * k); c.height = Math.round(crop.height * k);
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(crop, 0, 0, c.width, c.height);
    const blob = await EX.canvasToJpeg(c, 0.82);
    return { blob, name: `${base}-온라인용.jpg` };
  }
  return null;
}

async function doSave(kind) {
  const p = photo(); if (!p || !p.analysis) return;
  $('saveSheet').hidden = true;
  busy(true, '저장할 파일을 만드는 중', 0.4);
  try {
    const out = await buildOutput(kind);
    if (!out) throw new Error('알 수 없는 형식');
    EX.download(out.blob, out.name);
    busy(false);
    const size = (out.blob.size / 1024).toFixed(0);
    toast(`${out.count ? out.count + '장 배치 · ' : ''}${size}KB 저장했습니다`);
    // 다음 사진으로
    if (S.cur < S.photos.length - 1) setTimeout(() => selectPhoto(S.cur + 1), 700);
  } catch (e) {
    console.error(e);
    busy(false);
    toast('저장하지 못했습니다. 다시 시도해 주세요.');
  }
}

function openSaveSheet(kindPref) {
  const sp = currentSpec();
  const L = EX.sheetLayout(sp);
  const p = photo();
  const headNote = p && p.analysis && p.analysis.face ? '' : ' · 얼굴 미검출';
  $('sheetSub').textContent = `10×15cm 한 장에 ${L.count}장 · 300dpi · ${sp.pw}×${sp.ph}px${headNote}`;
  const note = $('sheetNote');
  if (sp.id === 'passport' || sp.id === 'driver') {
    note.hidden = false;
    note.textContent = sp.id === 'passport'
      ? '여권 접수처는 "편집 프로그램으로 배경을 지우거나 보정한 사진"을 반려할 수 있습니다. 증명·교회 문서용으로 쓰시고, 여권용은 사진관 촬영을 권합니다.'
      : '운전면허 접수처는 보정한 사진을 반려할 수 있습니다. 증명·교회 문서용으로 쓰시고, 면허용은 사진관 촬영을 권합니다.';
  } else { note.hidden = true; }
  $('saveSheet').hidden = false;
  if (kindPref) {
    // 바로 실행하고 싶은 경우
  }
}

/* ───────── 이벤트 묶기 ───────── */
function bind() {
  $('fileCamera').addEventListener('change', async (e) => { await onFiles(e.target.files); e.target.value = ''; });
  $('fileGallery').addEventListener('change', async (e) => { await onFiles(e.target.files); e.target.value = ''; });
  $('btnBack').onclick = () => showStart();
  $('btnAdd').onclick = () => $('fileGallery').click();
  $('sWhiten').oninput = (e) => {
    const p = photo(); if (!p) return;
    p.settings.whiten = +e.target.value;
    $('oWhiten').textContent = e.target.value;
    scheduleDraw();
    clearTimeout(bind._hiW); bind._hiW = setTimeout(() => drawPreview(true), 260);
  };
  $('sBlemish').oninput = (e) => {
    const p = photo(); if (!p) return;
    p.settings.blemish = +e.target.value;
    $('oBlemish').textContent = e.target.value;
    scheduleDraw();
    clearTimeout(bind._hiB); bind._hiB = setTimeout(() => drawPreview(true), 260);
  };
  const zoom = (v) => {
    const p = photo(); if (!p) return;
    p.settings.zoom = Math.max(0.8, Math.min(1.4, p.settings.zoom + v));
    $('sZoom').value = Math.round(p.settings.zoom * 100);
    scheduleDraw();
  };
  $('btnZoomIn').onclick = () => zoom(0.04);
  $('btnZoomOut').onclick = () => zoom(-0.04);
  $('sZoom').oninput = (e) => { const p = photo(); if (!p) return; p.settings.zoom = +e.target.value / 100; scheduleDraw(); };
  $('btnReset').onclick = () => {
    const p = photo(); if (!p) return;
    p.settings.dx = 0; p.settings.dy = 0; p.settings.zoom = 1;
    $('sZoom').value = 100;
    drawPreview();
  };
  $('btnHold').addEventListener('pointerdown', (e) => { e.preventDefault(); drawCompare(true); });
  $('btnHold').addEventListener('pointerup', () => drawCompare(false));
  $('btnHold').addEventListener('pointerleave', () => drawCompare(false));
  $('btnHold').addEventListener('pointercancel', () => drawCompare(false));

  $('btnClear').onclick = async () => {
    if (!confirm('이 폰에 남은 사진을 모두 지울까요? 저장한 파일은 그대로 있습니다.')) return;
    S.photos = [];
    S.cur = -1;
    S.previewCache = null;
    await clearStore();
    buildFilmstrip();
    syncSavedUI();
    renderEmpty();
    toast('이 폰의 사진을 모두 지웠습니다');
  };
  const resume = $('btnResume');
  if (resume) resume.onclick = () => { if (S.photos.length) { showEdit(); selectPhoto(0); } };
  // 편집 화면에서 지금 사진을 빼기 — 마지막 한 장을 빼면 빈 증명사진 틀로 돌아간다
  $('btnRemove').onclick = async () => {
    const p = photo(); if (!p) return;
    if (!confirm('이 사진을 뺄까요? 저장한 파일은 그대로 있습니다.')) return;
    const was = S.cur;
    S.photos.splice(was, 1);
    S.previewCache = null;
    if (p.bitmap && p.bitmap.close) try { p.bitmap.close(); } catch (_) {}
    await saveStore();
    buildFilmstrip();
    syncSavedUI();
    if (S.photos.length) selectPhoto(Math.min(was, S.photos.length - 1));
    else { S.cur = -1; renderEmpty(); toast('사진을 뺐습니다'); }
  };
  $('btnSave').onclick = () => openSaveSheet();
  $('btnSaveJpg').onclick = () => openSaveSheet();
  $('saveSheet').addEventListener('click', (e) => {
    if (e.target === $('saveSheet')) $('saveSheet').hidden = true;
  });
  document.querySelectorAll('#saveSheet .opt').forEach(b => {
    b.onclick = () => {
      const k = b.dataset.kind;
      if (k === 'cancel') { $('saveSheet').hidden = true; return; }
      doSave(k);
    };
  });

  // 슬라이더 조작이 끝나면 저장
  ['sWhiten', 'sBlemish', 'sZoom'].forEach(id => {
    $(id).addEventListener('change', () => saveStore());
  });

  window.addEventListener('beforeunload', () => {
    // 메모리 정리
    for (const p of S.photos) { if (p.bitmap && p.bitmap.close) try { p.bitmap.close(); } catch (_) {} }
  });
}

/* ───────── IndexedDB (오프라인 다시 열기용, 이 폰에만) ───────── */
const DB_NAME = 'app-photo-store', STORE = 'photos';
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function saveStore() {
  try {
    const db = await idb();
    const tx = db.transaction(STORE, 'readwrite');
    const st = tx.objectStore(STORE);
    st.clear();
    for (const p of S.photos) {
      st.put({ id: p.id, name: p.name, blob: p.blob, specId: p.specId, settings: p.settings });
    }
    db.close();
  } catch (e) { /* 저장 실패는 조용히 */ }
}
async function loadStore() {
  try {
    const db = await idb();
    const tx = db.transaction(STORE, 'readonly');
    const all = await new Promise((res, rej) => {
      const q = tx.objectStore(STORE).getAll();
      q.onsuccess = () => res(q.result || []);
      q.onerror = () => rej(q.error);
    });
    db.close();
    return all;
  } catch (e) { return []; }
}
async function clearStore() {
  try { const db = await idb(); const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).clear(); db.close(); } catch (_) {}
}

async function restore() {
  const saved = await loadStore();
  if (!saved.length) return;
  try {
    await ensureEngine();
    busy(true, '이전에 넣은 사진을 여는 중', 0);
    for (let i = 0; i < saved.length; i++) {
      const rec = saved[i];
      try {
        const bmp = await createImageBitmap(rec.blob, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(rec.blob));
        const p = { id: rec.id, name: rec.name, blob: rec.blob, bitmap: bmp, analysis: null,
          settings: { ...DEFAULT_SETTINGS, ...(rec.settings || {}) }, specId: rec.specId || S.specId };
        busy(true, `이전 사진을 여는 중 (${i + 1}/${saved.length})`, i / saved.length);
        p.analysis = await analyze(bmp, { maxSide: 1600 });
        S.photos.push(p);
      } catch (e) { console.warn(e); }
    }
    busy(false);
    // 앱을 열자마자 인물 사진이 편집 중이면 안 되므로, 편집 화면으로 바로 들어가지 않고
    // 첫 화면에 "이어서 편집" 버튼만 띄운다. 누를 때만 편집 화면을 연다.
    if (S.photos.length) {
      S.specId = S.photos[0].specId || S.specId;
      syncSavedUI();
    }
  } catch (e) { busy(false); console.warn(e); }
}

/* ───────── PWA ───────── */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

/* ───────── 시작 ───────── */
bind();
bindStage();
buildSpecRow();
updateSpecTitle();
restore();
$('fileCamera').addEventListener('click', () => {}, { once: true });

// 예시 이미지가 없으면 카드 숨김
const ex = new Image();
ex.onerror = () => { const c = $('exampleCard'); if (c) c.style.display = 'none'; };
ex.src = './examples/before.jpg';
