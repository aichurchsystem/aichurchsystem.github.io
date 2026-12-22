/* 모자이크 플레이어 — 교회 외부 LED 스크린(3200×1920mm) 자동 모자이크 슬라이드 플레이어 */
(() => {
'use strict';

/* =========================================================
   0. USB 내보내기용 '깨끗한 초기 템플릿'
   ---------------------------------------------------------
   앱이 화면을 그리기 전, 스크립트가 막 시작한 이 순간의 마크업을 그대로 떠 둔다.
   내보낼 때 document.documentElement.outerHTML 을 그때그때 쓰면 이미 그려 둔
   슬라이드·토스트·모달·입력값·잠금 해제 상태까지 함께 찍혀 나간다.
   그래서 초기 상태 한 벌을 미리 잡아 두고, 내보낼 때 그 위에 자료만 얹는다.
   ========================================================= */
const SELF_SCRIPT = document.currentScript || null;
const PACKAGED = (typeof window !== 'undefined' && window.MOSAIC_PACKAGED &&
  typeof window.MOSAIC_PACKAGED === 'object') ? window.MOSAIC_PACKAGED : null;

function captureTemplate() {
  try {
    const root = document.documentElement.cloneNode(true);
    // 스타일·아이콘은 내보낼 때 다시 인라인한다(외부 경로·중복 방지)
    root.querySelectorAll('link[rel="stylesheet"], link[rel="icon"], style').forEach(n => n.remove());
    // 스크립트는 앱 본체·내장 자료를 걷어낸다(구형 브라우저 안내 같은 짧은 스크립트는 남긴다)
    root.querySelectorAll('script').forEach(n => {
      const t = n.textContent || '';
      if (n.src || /MOSAIC_PACKAGED|MOSAIC_EMBEDDED/.test(t) || t.length > 1200) n.remove();
    });
    return '<!DOCTYPE html>\n' + root.outerHTML;
  } catch (e) {
    return null;
  }
}
const TEMPLATE_HTML = captureTemplate();

/* =========================================================
   1. 상수
   ========================================================= */
const RATIOS = {
  '5:3':  { w: 5, h: 3, spec: '3200 × 1920 mm' },
  '16:9': { w: 16, h: 9, spec: '1920 × 1080 px' },
  '4:3':  { w: 4, h: 3, spec: '1600 × 1200 px' }
};

const DEFAULT_SETTINGS = {
  ratio: '5:3',
  mode: 'mosaic',
  perSlide: 'auto',
  duration: 6,
  effect: 'fade',
  fit: 'cover',
  gap: 8,
  bg: '#04060A',
  caption: true,
  kicker: '제46차 바이블컨퍼런스 · 2일차',
  title: '말씀 앞에 다시 선 청소년의 밤',
  captionScale: 1,      // 자막 글씨 크기 배율 (작게 .78 / 보통 1 / 크게 1.28 / 아주 크게 1.62)
  logoOn: true,         // 로고 표시
  logoPos: 'tr',        // tl · tr · bl · br
  logoScale: 10,        // 로고 가로 크기(% of 화면 가로)
  brightness: true,
  loop: true,
  shape: 'off',         // off(일반 모자이크) · jesus · shepherd · cross · custom
  shapeCut: 0,          // '내 이미지' 경계 보정 (-25 ~ 25, 0 = 자동)
  shapeInvert: false    // '내 이미지' 배경 반전
};

/* 자막 글씨 크기 프리셋 — h2 기준 2.55cqw × 배율 */
const CAP_SCALES = [
  { v: 0.78, name: '작게' },
  { v: 1,    name: '보통' },
  { v: 1.28, name: '크게' },
  { v: 1.62, name: '아주 크게' }
];
const CAP_BASE_CQW = 2.55;
const LOGO_POS = ['tl', 'tr', 'bl', 'br'];
const RATIO_BASE = { '5:3': [3200, 'mm'], '16:9': [1920, 'px'], '4:3': [1600, 'px'] };
const LOGO_MAX = 400;   // 로고 긴 변 최대(px) — 이 크기로 줄여 저장한다

const SAMPLE_FILES = [
  'ev-01.jpg', 'pt-01.jpg', 'ev-02.jpg', 'ev-03.jpg', 'pt-02.jpg',
  'ev-04.jpg', 'ev-05.jpg', 'pt-03.jpg', 'ev-06.jpg', 'ev-07.jpg',
  'pt-04.jpg', 'ev-08.jpg', 'ev-09.jpg', 'pt-05.jpg', 'ev-10.jpg'
];

/* 모자이크 패턴 — 5:3 캔버스 기준 */
const PATTERNS = {
  p1:  { id:'p1',  name:'한 장 가득',     count:1, cols:[1],                 rows:[1],       areas:[['a']] },
  p2:  { id:'p2',  name:'2장 대형',       count:2, cols:[1,1],               rows:[1],       areas:[['a','b']] },
  p3w: { id:'p3w', name:'3장 와이드',     count:3, cols:[1,1,1],             rows:[1],       areas:[['a','b','c']] },
  p3h: { id:'p3h', name:'3장 히어로',     count:3, cols:[1.42,1],            rows:[1,1],     areas:[['a','b'],['a','c']] },
  p4c: { id:'p4c', name:'4장 클래식',     count:4, cols:[1,1],               rows:[1,1],     areas:[['a','b'],['c','d']] },
  p4t: { id:'p4t', name:'4장 상단 히어로', count:4, cols:[1,1,1],             rows:[1.25,1],  areas:[['a','a','a'],['b','c','d']] },
  p4r: { id:'p4r', name:'4장 세로 강조',  count:4, cols:[1,1,1,1],           rows:[1],       areas:[['a','b','c','d']] },
  p5h: { id:'p5h', name:'5장 히어로',     count:5, cols:[1.45,1,1,.74],      rows:[1,1],     areas:[['a','b','b','e'],['a','c','d','e']] },
  p5c: { id:'p5c', name:'5장 중앙 대형',  count:5, cols:[1,1.65,1],          rows:[1,1],     areas:[['a','b','d'],['c','b','e']] },
  p6g: { id:'p6g', name:'6장 그리드',     count:6, cols:[1,1,1],             rows:[1,1],     areas:[['a','b','c'],['d','e','f']] },
  p6t: { id:'p6t', name:'6장 히어로',     count:6, cols:[1,1,1,1.6],         rows:[1,1],     areas:[['a','b','c','f'],['d','e','e','f']] }
};
const PRESET_IDS = ['p2','p3w','p4c','p4t','p5h','p5c','p6g'];

/* =========================================================
   2. 유틸
   ========================================================= */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => 'ph' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const fmtSec = (s) => {
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
};

let toastTimer = 0;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

/* 브라우저에 숨 돌릴 틈을 준다 — 무거운 사진을 이어서 처리할 때 메모리가 쌓이지 않게 */
function breathe() {
  return new Promise(resolve => {
    const t = setTimeout(resolve, 24);
    requestAnimationFrame(() => { clearTimeout(t); resolve(); });
  });
}

/* 업로드 진행 표시 — 멈춘 것처럼 보이지 않게 장 수를 계속 새긴다 */
let progressTimer = 0;
function progressShow(label, i, total) {
  const box = $('#uprog');
  if (!box) return;
  clearTimeout(progressTimer);
  const pct = total ? Math.round((i / total) * 100) : 0;
  box.hidden = false;
  box.classList.add('show');
  box.classList.remove('done');
  progressLabel(label);
  $('#uprogN').textContent = i + ' / ' + total;
  $('#uprogPct').textContent = pct + '%';
  $('#uprogBar').style.width = pct + '%';
}
function progressLabel(label) {
  const t = $('#uprogT');
  if (t && label) t.textContent = label;
}
function progressHide(delay = 0) {
  const box = $('#uprog');
  if (!box) return;
  clearTimeout(progressTimer);
  const hide = () => { box.classList.remove('show'); setTimeout(() => { box.hidden = true; }, 260); };
  if (delay) progressTimer = setTimeout(hide, delay);
  else hide();
}

/* =========================================================
   3. IndexedDB
   ========================================================= */
const DB_NAME = 'mosaic-player';
const DB_VER = 1;
let db = null;
/** IndexedDB를 쓰지 못하는 환경(일부 브라우저의 file:// 등)에서 쓰는 메모리 저장소.
 *  저장에 실패한 항목도 여기에 남겨 이번 실행 동안은 그대로 보입니다. */
const memStore = { photos: new Map(), meta: new Map() };
const keyOf = (name) => (name === 'meta' ? 'key' : 'id');

function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB 미지원')); return; }
    let req;
    try { req = indexedDB.open(DB_NAME, DB_VER); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB 열기 실패'));
    req.onblocked = () => reject(new Error('IndexedDB 차단됨'));
  });
}
const store = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);
const memRows = (name) => Array.from(memStore[name].values());

function dbGetAll(name) {
  if (!db) return Promise.resolve(memRows(name));
  return new Promise((res) => {
    let r;
    try { r = store(name).getAll(); } catch (e) { res(memRows(name)); return; }
    r.onsuccess = () => {
      const rows = r.result || [];
      const k = keyOf(name);
      const extra = memRows(name).filter(m => !rows.some(x => x[k] === m[k]));
      res(rows.concat(extra));
    };
    r.onerror = () => res(memRows(name));
  });
}
function dbGet(name, key) {
  if (!db) return Promise.resolve(memStore[name].get(key));
  return new Promise((res) => {
    let r;
    try { r = store(name).get(key); } catch (e) { res(memStore[name].get(key)); return; }
    r.onsuccess = () => res(r.result !== undefined ? r.result : memStore[name].get(key));
    r.onerror = () => res(memStore[name].get(key));
  });
}
/** 저장에 실패해도 메모리 사본으로 화면은 유지한다 */
function dbPut(name, val) {
  const keep = () => { memStore[name].set(val[keyOf(name)], val); };
  if (!db) { keep(); return Promise.resolve(val); }
  return new Promise((res) => {
    let r;
    try { r = store(name, 'readwrite').put(val); } catch (e) { keep(); res(val); return; }
    r.onsuccess = () => { memStore[name].delete(val[keyOf(name)]); res(val); };
    r.onerror = () => { keep(); res(val); };
  });
}
function dbDel(name, key) {
  memStore[name].delete(key);
  if (!db) return Promise.resolve();
  return new Promise((res) => {
    let r;
    try { r = store(name, 'readwrite').delete(key); } catch (e) { res(); return; }
    r.onsuccess = () => res();
    r.onerror = () => res();
  });
}
/** 보관함 전체를 비울 때 저장소도 함께 비운다 */
function dbClear(name) {
  memStore[name].clear();
  if (!db) return Promise.resolve();
  return new Promise((res) => {
    let r;
    try { r = store(name, 'readwrite').clear(); } catch (e) { res(); return; }
    r.onsuccess = () => res();
    r.onerror = () => res();
  });
}

/* =========================================================
   4. 상태
   ========================================================= */
const state = {
  photos: [],          // {id,name,w,h,orient,sample,order,original,thumb,url,thumbUrl}
  photoMap: new Map(),
  slides: [],          // {id, pattern, photos:[photoId]}
  order: [],           // 현재 사진 순환 순서(사진 id)
  seq: [],             // 자동 묶음 장수 순서
  settings: { ...DEFAULT_SETTINGS },
  fixedPattern: null,
  view: 'studio',
  filter: 'all',
  selection: new Set(),
  target: 'new',
  busy: false,
  usbBusy: false,
  ready: false,
  unlocked: false,
  lockHash: null,
  logo: null,           // {data,w,h,mime,bytes,name,at} — IndexedDB meta 'logo'
  customShape: null     // {name,w,h,data,at} — '내 이미지' 모양의 원본(IndexedDB meta 'customShape')
};

const SEQ_BASE = [5, 4, 6, 3, 4, 5, 6, 3];

function saveSettings() {
  try { localStorage.setItem('mosaic.settings.v1', JSON.stringify(state.settings)); } catch (e) {}
  try { localStorage.setItem('mosaic.ui.v1', JSON.stringify({ fixedPattern: state.fixedPattern })); } catch (e) {}
}
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem('mosaic.settings.v1') || 'null');
    if (s && typeof s === 'object') state.settings = { ...DEFAULT_SETTINGS, ...s };
    const u = JSON.parse(localStorage.getItem('mosaic.ui.v1') || 'null');
    if (u && u.fixedPattern && PATTERNS[u.fixedPattern]) state.fixedPattern = u.fixedPattern;
  } catch (e) { /* 기본값 사용 */ }
  normalizeSettings();
}

/** 저장된 값이 오염돼 있어도 화면이 깨지지 않게 범위·허용값을 다시 맞춘다
 *  (내보낸 USB 파일의 설정을 되살릴 때도 이 검사를 그대로 쓴다) */
function normalizeSettings() {
  const s = state.settings;
  if (!RATIOS[s.ratio]) s.ratio = '5:3';
  if (!['mosaic', 'single'].includes(s.mode)) s.mode = 'mosaic';
  if (!['auto', '3', '4', '5', '6'].includes(String(s.perSlide))) s.perSlide = 'auto';
  if (!['fade', 'slide', 'zoom', 'kenburns'].includes(s.effect)) s.effect = 'fade';
  if (!['cover', 'contain'].includes(s.fit)) s.fit = 'cover';
  s.duration = clamp(Number(s.duration) || 6, 2, 15);
  s.gap = clamp(Number(s.gap), 0, 24) || 0;
  s.captionScale = clamp(Number(s.captionScale) || 1, 0.5, 2.2);
  if (!LOGO_POS.includes(s.logoPos)) s.logoPos = 'tr';
  s.logoScale = clamp(Number(s.logoScale) || 10, 4, 26);
  s.logoOn = s.logoOn !== false;
  s.caption = s.caption !== false;
  s.brightness = s.brightness !== false;
  s.loop = s.loop !== false;
  s.kicker = typeof s.kicker === 'string' ? s.kicker : DEFAULT_SETTINGS.kicker;
  s.title = typeof s.title === 'string' ? s.title : DEFAULT_SETTINGS.title;
  if (!SHAPE_IDS.includes(s.shape)) s.shape = 'off';
  s.shapeCut = clamp(Number(s.shapeCut) || 0, -25, 25);
  s.shapeInvert = s.shapeInvert === true;
}

function capScaleName(v) {
  const hit = CAP_SCALES.find(c => Math.abs(c.v - v) < 0.001);
  return hit ? hit.name : '보통';
}
function capPx(v) {
  const base = state.settings.ratio === '4:3' ? 1600 : 1920;
  return Math.round(base * (CAP_BASE_CQW / 100) * v);
}
function capScaleLabel(v) {
  return capScaleName(v) + ' · ' + capPx(v) + 'px (×' + String(Number(v.toFixed(2))) + ')';
}
function logoRealSize(pct) {
  const b = RATIO_BASE[state.settings.ratio] || RATIO_BASE['5:3'];
  return Math.round((b[0] * pct) / 100) + ' ' + b[1];
}

/* =========================================================
   4b. 시작 암호 잠금 — 앱을 열 때마다 묻는다(기본 1004)
       암호는 localStorage 에 해시로만 둔다(화면 잠금용).
   ========================================================= */
const LOCK_KEY = 'mosaic.lock.v1';
const DEFAULT_PW = '0000';   /* 2026-12-22 초기값 0000 */
const MASTER_KEY = 'Church0515';   /* 마스터키 — 대소문자·공백 무시, 늘 통한다(2026-12-22) */

function pwHash(pw) {
  const s = String(pw == null ? '' : pw);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 'v1-' + ('0000000' + h.toString(16)).slice(-8);
}

function loadLock() {
  let rec = null;
  try { rec = JSON.parse(localStorage.getItem(LOCK_KEY) || 'null'); } catch (e) { rec = null; }
  state.lockHash = (rec && typeof rec.hash === 'string' && rec.hash) ? rec.hash : pwHash(DEFAULT_PW);
}

function saveLock(pw) {
  state.lockHash = pwHash(pw);
  try { localStorage.setItem(LOCK_KEY, JSON.stringify({ hash: state.lockHash, at: Date.now() })); } catch (e) { /* 저장 못 하면 이번 실행에만 적용 */ }
}

function initLockGate() {
  const gate = $('#lockGate');
  if (!gate) { document.addEventListener('DOMContentLoaded', initLockGate); return; }
  if (gate.dataset.ready) return;
  gate.dataset.ready = '1';
  const form = $('#lockForm'), input = $('#lockInput'), err = $('#lockErr');
  loadLock();

  const fail = (msg) => {
    err.textContent = msg;
    gate.classList.remove('shake');
    void gate.offsetWidth;                 // 애니메이션을 다시 시작
    gate.classList.add('shake');
    input.value = '';
    try { input.focus(); } catch (e) {}
  };

  form.addEventListener('submit', e => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) { fail('암호를 입력해 주세요'); return; }
    if (String(v).trim().toLowerCase() === MASTER_KEY.toLowerCase() || pwHash(v) === state.lockHash) unlockGate();
    else fail('암호가 맞지 않습니다 · 다시 입력해 주세요');
  });
  input.addEventListener('input', () => { if (err.textContent) err.textContent = ''; });
  try { input.focus(); } catch (e) {}
  setTimeout(() => { try { if (!state.unlocked) input.focus(); } catch (e) {} }, 80);
}

function unlockGate() {  const gate = $('#lockGate');
  state.unlocked = true;
  const app = $('#app');
  if (app) { app.removeAttribute('inert'); app.removeAttribute('aria-hidden'); }
  if (gate) {
    const err = $('#lockErr');
    if (err) err.textContent = '';
    gate.classList.remove('shake');
    gate.classList.add('done');
    setTimeout(() => { gate.hidden = true; gate.classList.remove('done'); }, 360);
  }
  if (previewMount && previewMount.paused) previewMount.resume();
}

/** 편집 스튜디오 → 시작 암호 변경 */
function savePassword() {
  const cur = el.pwCur.value.trim();
  const np = el.pwNew.value.trim();
  const np2 = el.pwNew2.value.trim();
  const say = (t, kind) => { el.pwMsg.textContent = t; el.pwMsg.className = 'pwmsg ' + (kind || ''); };
  if (!cur) { say('현재 암호를 입력해 주세요', 'err'); el.pwCur.focus(); return false; }
  if (String(cur).trim().toLowerCase() !== MASTER_KEY.toLowerCase() && pwHash(cur) !== state.lockHash) { say('현재 암호가 맞지 않습니다', 'err'); el.pwCur.select(); return false; }
  if (!np) { say('새 암호를 입력해 주세요 (1자 이상)', 'err'); el.pwNew.focus(); return false; }
  if (np !== np2) { say('새 암호 확인이 일치하지 않습니다', 'err'); el.pwNew2.focus(); return false; }
  saveLock(np);
  el.pwForm.hidden = true;
  if (el.btnEditPw.lastChild) el.btnEditPw.lastChild.textContent = '변경';
  say('');
  toast('시작 암호를 바꿨습니다 · 다음에 열 때 새 암호를 넣어 주세요');
  return true;
}

/* =========================================================
   5. 패턴 유틸
   ========================================================= */
function lettersOf(pat) {
  const set = new Set();
  pat.areas.forEach(row => row.forEach(ch => set.add(ch)));
  return Array.from(set).sort();
}
function gridCSS(pat) {
  return {
    cols: pat.cols.map(v => v + 'fr').join(' '),
    rows: pat.rows.map(v => v + 'fr').join(' '),
    areas: pat.areas.map(r => '"' + r.join(' ') + '"').join(' ')
  };
}
/** HTML 속성에 넣을 때는 홑따옴표를 쓴다 */
function areasAttr(pat) {
  return pat.areas.map(r => "'" + r.join(' ') + "'").join(' ');
}
function canvasAspect() {
  const r = RATIOS[state.settings.ratio] || RATIOS['5:3'];
  return r.w / r.h;
}
/** 패턴의 각 칸: {area, wf, hf, aspect} */
function slotList(pat, ar) {
  const totalCols = pat.cols.reduce((a, b) => a + b, 0);
  const totalRows = pat.rows.reduce((a, b) => a + b, 0);
  const box = {};
  pat.areas.forEach((row, r) => row.forEach((ch, c) => {
    const s = box[ch] || (box[ch] = { minC: c, maxC: c, minR: r, maxR: r });
    s.minC = Math.min(s.minC, c); s.maxC = Math.max(s.maxC, c);
    s.minR = Math.min(s.minR, r); s.maxR = Math.max(s.maxR, r);
  }));
  return Object.keys(box).map(area => {
    const s = box[area];
    const wf = pat.cols.slice(s.minC, s.maxC + 1).reduce((a, b) => a + b, 0) / totalCols;
    const hf = pat.rows.slice(s.minR, s.maxR + 1).reduce((a, b) => a + b, 0) / totalRows;
    return { area, wf, hf, aspect: (wf / hf) * ar };
  });
}
const patternsFor = (count) => Object.values(PATTERNS).filter(p => p.count === count);

/* =========================================================
   6. 슬라이드 생성 엔진
   ========================================================= */
function choosePattern(pats, prevId, pool) {
  if (pats.length === 1) return pats[0];
  const ar = canvasAspect();
  const portraits = pool.filter(p => p.w / p.h < 1).length;
  let best = pats[0], bestScore = Infinity;
  pats.forEach(pt => {
    const slots = slotList(pt, ar);
    const tallSlots = slots.filter(s => s.aspect < 0.98).length;
    let sc = Math.abs(tallSlots - portraits) * 0.55;
    if (pt.id === prevId) sc += 1.1;
    sc += Math.random() * 0.9;
    if (sc < bestScore) { bestScore = sc; best = pt; }
  });
  return best;
}

/** 칸 비율에 가장 잘 맞는 사진을 골라 배치 */
function pickForSlots(pat, pool) {
  const ar = canvasAspect();
  const slots = slotList(pat, ar).sort((a, b) => Math.abs(Math.log(b.aspect)) - Math.abs(Math.log(a.aspect)));
  const avail = pool.slice();
  const out = [];
  for (const slot of slots) {
    if (!avail.length) break;
    let bi = 0, bs = Infinity;
    for (let i = 0; i < avail.length; i++) {
      const p = avail[i];
      const pa = p.w / p.h;
      let sc = Math.abs(Math.log(pa / slot.aspect));
      if ((pa >= 1) !== (slot.aspect >= 1)) sc += 0.5;
      sc += Math.random() * 0.14;
      if (sc < bs) { bs = sc; bi = i; }
    }
    out.push({ slot, photo: avail[bi] });
    avail.splice(bi, 1);
  }
  return out;
}

function buildSlides() {
  const s = state.settings;
  const byId = new Map(state.photos.map(p => [p.id, p]));

  // 순환 순서 정리(없는 사진 제거 · 새 사진은 앞에)
  let order = state.order.filter(id => byId.has(id));
  state.photos.forEach(p => { if (!order.includes(p.id)) order.unshift(p.id); });
  state.order = order;

  // 모양 모자이크 — 보관함의 모든 사진을 한 화면의 격자에 섞어 채운다.
  // 모양은 화면 전체에 하나이므로 슬라이드는 한 장이고, 재생 중 칸의 사진이 조금씩 바뀐다.
  if (isShapeOn()) {
    state.slides = order.length ? [makeShapeSlide(order)] : [];
    return;
  }

  const queue = order.map(id => byId.get(id));
  const slides = [];
  let prevId = null, seqPos = 0;

  while (queue.length) {
    let count;
    if (s.mode === 'single') count = 1;
    else if (s.perSlide !== 'auto') count = clamp(parseInt(s.perSlide, 10) || 4, 2, 6);
    else count = state.seq[seqPos++ % Math.max(1, state.seq.length)] || 4;

    count = Math.min(count, queue.length);
    if (s.mode !== 'single' && count > 1) {
      const rem = queue.length - count;
      if (rem === 1) {
        if (count < 6 && patternsFor(count + 1).length) count += 1;
        else if (count > 3) count -= 1;
      }
    }

    let pat;
    if (s.mode === 'single') pat = PATTERNS.p1;
    else if (state.fixedPattern && PATTERNS[state.fixedPattern] &&
             PATTERNS[state.fixedPattern].count === count) pat = PATTERNS[state.fixedPattern];
    else pat = choosePattern(patternsFor(count), prevId, queue);

    const picks = pickForSlots(pat, queue);
    picks.forEach(pk => {
      const i = queue.indexOf(pk.photo);
      if (i >= 0) queue.splice(i, 1);
    });

    const byArea = {};
    picks.forEach(pk => { byArea[pk.slot.area] = pk.photo.id; });
    const letters = lettersOf(pat);
    const ids = letters.map(a => byArea[a]).filter(Boolean);

    slides.push({ id: uid(), pattern: pat.id, photos: ids });
    prevId = pat.id;
  }

  state.slides = slides;
}

/* =========================================================
   7. 사진 처리 — 원본은 그대로 들고 있지 않고
      화면용(긴 변 1920px)과 썸네일(긴 변 360px)만 만들어 보관한다.
      24MP(4000×6000) 사진도 디코딩·보관 메모리가 1/10 이하로 줄어든다.
   ========================================================= */
const VIEW_MAX = 1920;            // 중앙 미리보기 · 전체화면에 쓰는 긴 변(px)
const VIEW_QUALITY = 0.85;        // 화면용 JPEG 품질
const THUMB_MAX = 360;            // 보관함 · 하단 스트립에 쓰는 긴 변(px)
const THUMB_QUALITY = 0.72;       // 썸네일 JPEG 품질
const KEEP_BYTES = 1.2 * 1024 * 1024;  // 이미 1920px 이하면서 이보다 가벼운 JPEG 은 다시 압축하지 않음

function decodeImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const done = () => resolve({ img, url });
      if (img.decode) img.decode().then(done, done);  // 디코딩이 끝난 뒤 캔버스로 옮긴다
      else done();
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽을 수 없습니다')); };
    img.src = url;
  });
}

function dataURLToBlob(dataURL) {
  const parts = String(dataURL).split(',');
  const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
  const bin = atob(parts[1] || '');
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime });
}

/** 원본을 긴 변 max 이하로 줄인 캔버스 */
function scaledCanvas(src, sw, sh, max) {
  const scale = Math.min(1, max / sw, max / sh);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * scale));
  c.height = Math.max(1, Math.round(sh * scale));
  const ctx = c.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** 캔버스 → Blob (toBlob 은 비동기라 큰 사진에서도 메모리 피크가 낮다) */
function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    if (canvas.toBlob) {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('이미지를 변환할 수 없습니다'))), mime, quality);
    } else {
      try { resolve(dataURLToBlob(canvas.toDataURL(mime, quality))); }
      catch (e) { reject(e); }
    }
  });
}
function canvasBlob(canvas, quality) {
  return canvasToBlob(canvas, 'image/jpeg', quality);
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error('이미지를 저장할 수 없습니다'));
    fr.readAsDataURL(blob);
  });
}

/** 원본 Blob → { view(1920px JPEG), thumb(360px JPEG), w, h }
 *  끝나면 임시 ObjectURL 과 원본 디코딩을 바로 놓아준다. */
async function preparePhoto(blob) {
  const { img, url } = await decodeImage(blob);
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('사진 크기를 읽을 수 없습니다');

    let view, viewCanvas = null;
    if (Math.max(w, h) > VIEW_MAX) {
      viewCanvas = scaledCanvas(img, w, h, VIEW_MAX);
      view = await canvasBlob(viewCanvas, VIEW_QUALITY);
    } else if (blob.type === 'image/jpeg' && blob.size <= KEEP_BYTES) {
      view = blob;                              // 이미 작고 가벼운 JPEG 은 그대로
    } else {
      viewCanvas = scaledCanvas(img, w, h, VIEW_MAX);
      view = await canvasBlob(viewCanvas, 0.9);
    }

    const thumbCanvas = viewCanvas
      ? scaledCanvas(viewCanvas, viewCanvas.width, viewCanvas.height, THUMB_MAX)
      : scaledCanvas(img, w, h, THUMB_MAX);
    const thumb = await canvasBlob(thumbCanvas, THUMB_QUALITY);

    thumbCanvas.width = 1; thumbCanvas.height = 1;   // 캔버스 메모리 반환
    viewCanvas = null;
    return { view, thumb, w, h };
  } finally {
    img.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

/** 사진 순번은 한 번만 올라가도록 따로 센다(한 번에 여러 장을 넣을 때 순서가 겹치지 않게) */
let orderSeq = 0;

async function addPhotoBlob(blob, name, opts = {}) {
  const { view, thumb, w, h } = await preparePhoto(blob);
  const rec = {
    id: opts.id || uid(),
    name: name || 'photo.jpg',
    w, h,
    orient: w >= h ? 'landscape' : 'portrait',
    sample: !!opts.sample,
    order: ++orderSeq,
    addedAt: Date.now(),
    view,
    thumb
  };
  await dbPut('photos', rec);
  return rec;
}

/** 예전 판(원본만 저장)으로 넣어 둔 사진을 화면용·썸네일로 줄여 다시 저장한다. */
async function migratePhotos(rows) {
  const old = rows.filter(r => !r.view && r.original);
  if (!old.length) return rows;
  progressShow('사진을 가볍게 정리하는 중', 0, old.length);
  let done = 0;
  for (const r of old) {
    try {
      const p = await preparePhoto(r.original);
      const rec = { ...r, view: p.view, thumb: p.thumb, w: p.w || r.w, h: p.h || r.h };
      delete rec.original;
      await dbPut('photos', rec);
      Object.assign(r, rec);
    } catch (e) {
      /* 줄이지 못한 사진은 원본으로 계속 보여 준다 */
    }
    progressShow('사진을 가볍게 정리하는 중', ++done, old.length);
    await breathe();
  }
  progressHide();
  return rows;
}

/** 화면에서 막 뗀 사진 URL 은 잠시 뒤에 놓아준다.
 *  곧바로 revoke 하면 화면에 남아 있던 <img> 가 로드를 다시 시도해
 *  콘솔에 'Failed to load resource' 가 찍힌다. */
function releaseUrl(url) {
  if (!url) return;
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 4000);
}

async function loadPhotos() {
  const rows = await migratePhotos(await dbGetAll('photos'));
  rows.sort((a, b) => (a.order || 0) - (b.order || 0));
  const prev = new Map(state.photos.map(p => [p.id, p]));
  const next = [];
  rows.forEach(r => {
    const view = r.view || r.original || null;   // 줄이지 못한 예전 사진은 원본으로
    const thumb = r.thumb || view;
    if (!view) return;
    const old = prev.get(r.id);
    const reuse = !!(old && old.view === view && old.thumb === thumb && old.url && old.thumbUrl);
    if (reuse) prev.delete(r.id);                // 다시 쓰는 ObjectURL 은 해제하지 않는다
    next.push({
      id: r.id, name: r.name, w: r.w, h: r.h, orient: r.orient,
      sample: !!r.sample, order: r.order, addedAt: r.addedAt,
      view, thumb,
      url: reuse ? old.url : URL.createObjectURL(view),
      thumbUrl: reuse ? old.thumbUrl : URL.createObjectURL(thumb)
    });
  });
  prev.forEach(p => {
    releaseUrl(p.url);
    releaseUrl(p.thumbUrl);
  });
  state.photos = next;
  state.photoMap = new Map(next.map(p => [p.id, p]));
  orderSeq = next.reduce((m, p) => Math.max(m, p.order || 0), 0);
}

/* 오프라인 단일 파일 빌드는 샘플 사진을 window.MOSAIC_EMBEDDED 로 넣어 둔다 */
const EMBEDDED = (typeof window !== 'undefined' && window.MOSAIC_EMBEDDED) || null;

function sampleBlob(name) {
  const d = EMBEDDED && EMBEDDED.photos ? EMBEDDED.photos[name] : null;
  if (d) return Promise.resolve(dataURLToBlob(d));
  return fetch('assets/photos/' + name)
    .then(res => (res.ok ? res.blob() : null))
    .catch(() => null);
}

async function seedSamples() {
  // 내 사진을 담아 내보낸 파일 — 샘플 대신 담긴 사진으로 시작한다
  if (PACKAGED) return false;
  const flag = await dbGet('meta', 'seeded');
  if (flag) return false;
  const existing = await dbGetAll('photos');
  if (existing.length) { await dbPut('meta', { key: 'seeded', value: true }); return false; }
  for (const name of SAMPLE_FILES) {
    try {
      const blob = await sampleBlob(name);
      if (!blob) continue;
      await addPhotoBlob(blob, name, { sample: true });
    } catch (e) { /* 개별 샘플 실패는 건너뜀 */ }
  }
  await dbPut('meta', { key: 'seeded', value: true });
  return true;
}

async function addFiles(fileList) {
  if (!state.unlocked) return;   // 잠금 화면 뒤에서는 사진·파일이 들어오지 않게
  if (state.busy) { toast('사진을 준비하는 중입니다. 끝나면 다시 넣어 주세요'); return; }
  const files = Array.from(fileList || []).filter(f => /^image\//.test(f.type));
  if (!files.length) { toast('사진 파일만 넣을 수 있습니다'); return; }

  state.busy = true;
  let ok = 0, fail = 0, small = 0, firstError = '';
  progressShow('사진 불러오는 중', 0, files.length);
  try {
    // 한 번에 1장씩 처리하고, 장마다 브라우저에 숨 돌릴 틈을 준다(Out of Memory 방지)
    for (let i = 0; i < files.length; i++) {
      try {
        await addPhotoBlob(files[i], files[i].name).then(rec => { if (rec && Math.max(rec.w, rec.h) < 1000) small++; });
        ok++;
      } catch (e) {
        fail++;
        if (!firstError) firstError = (files[i].name || '') + ' — ' + (e && e.message ? e.message : '읽을 수 없음');
      }
      progressShow('사진 불러오는 중', i + 1, files.length);
      await breathe();
    }
  } finally {
    state.busy = false;
  }

  progressLabel('슬라이드를 만드는 중');
  await breathe();
  try {
    await loadPhotos();
    state.order = shuffle(state.order.concat(state.photos.filter(p => !state.order.includes(p.id)).map(p => p.id)));
    buildSlides();
    refreshAll();
  } finally {
    progressHide();
  }
  toast(ok + '장을 넣었습니다' + (fail ? ` (${fail}장 실패)` : '') + ' · 슬라이드 ' + state.slides.length + '개'
    + (small ? ` · 작은 사진 ${small}장은 크게 늘리면 흐릴 수 있습니다(권장 긴 쪽 1,920px)` : ''));
  if (fail) console.warn('넣지 못한 사진:', firstError);
}

async function removePhoto(id) {
  await dropPhotos([id]);
}

/** 사진 여러 장을 IndexedDB·상태·슬라이드에서 한꺼번에 지운다 */
async function dropPhotos(ids) {
  const gone = new Set(ids.filter(id => state.photoMap.has(id)));
  if (!gone.size) return 0;
  for (const id of gone) {
    await dbDel('photos', id);
    const p = state.photoMap.get(id);
    if (p) { releaseUrl(p.url); releaseUrl(p.thumbUrl); }
  }
  state.photos = state.photos.filter(x => !gone.has(x.id));
  state.photoMap = new Map(state.photos.map(p => [p.id, p]));
  state.order = state.order.filter(x => !gone.has(x));
  gone.forEach(id => state.selection.delete(id));
  buildSlides();
  refreshAll();
  return gone.size;
}

/** 보관함에서 고른 사진만 일괄 삭제 (샘플·업로드 구분 없음) */
async function deleteSelection() {
  const ids = Array.from(state.selection).filter(id => state.photoMap.has(id));
  if (!ids.length) { toast('지울 사진을 먼저 선택해 주세요'); return; }
  if (!confirm(`선택한 사진 ${ids.length}장을 보관함에서 지웁니다.\n계속할까요?`)) return;
  const n = await dropPhotos(ids);
  state.selection.clear();
  refreshAll();
  toast(`선택한 사진 ${n}장을 지웠습니다 · 남은 사진 ${state.photos.length}장`);
}

/** 사진 보관함 전체 비우기 — 샘플·업로드 구분 없이 모두 지우고 IndexedDB 도 비운다 */
async function clearAllPhotos() {
  const total = state.photos.length;
  if (!total) { toast('보관함이 비어 있습니다'); return; }
  if (!confirm(`보관함의 사진 ${total}장을 모두 비웁니다.\n계속할까요?`)) return;
  state.photos.forEach(p => { releaseUrl(p.url); releaseUrl(p.thumbUrl); });
  await dbClear('photos');
  state.photos = [];
  state.photoMap.clear();
  state.order = [];
  state.slides = [];
  state.selection.clear();
  state.target = 'new';
  buildSlides();
  refreshAll();
  toast(`보관함을 비웠습니다 · 사진 ${total}장 삭제`);
}

async function clearSamples() {
  const samples = state.photos.filter(p => p.sample);
  if (!samples.length) { toast('남은 샘플 사진이 없습니다'); return; }
  if (!confirm(`샘플 사진 ${samples.length}장을 지우고 내 사진만 남깁니다.\n계속할까요?`)) return;
  for (const p of samples) {
    await dbDel('photos', p.id);
    releaseUrl(p.url);
    releaseUrl(p.thumbUrl);
    state.order = state.order.filter(x => x !== p.id);
    state.selection.delete(p.id);
  }
  state.photos = state.photos.filter(p => !p.sample);
  state.photoMap = new Map(state.photos.map(p => [p.id, p]));
  buildSlides();
  refreshAll();
  toast('샘플을 비웠습니다 · 내 사진 ' + state.photos.length + '장');
}

/* =========================================================
   7b. 로고 이미지 — 긴 변 400px 로 줄여 IndexedDB(meta 'logo')에 보관
       PNG 은 알파를 그대로 살려 PNG 로, 불투명한 이미지는 JPEG 로 가볍게.
   ========================================================= */
async function prepareLogo(file) {
  const isSvg = /svg/i.test(file.type || '') || /\.svg$/i.test(file.name || '');
  const { img, url } = await decodeImage(file);
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('로고 크기를 읽을 수 없습니다');
    // SVG 는 벡터라 늘려도 선명하다 — 긴 변을 400px 로 맞추고, 사진은 줄이기만 한다
    const scale = isSvg ? LOGO_MAX / Math.max(w, h) : Math.min(1, LOGO_MAX / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, cw, ch);            // 투명 배경 보존
    ctx.drawImage(img, 0, 0, cw, ch);

    let alpha = true;
    try {
      const d = ctx.getImageData(0, 0, cw, ch).data;
      alpha = false;
      for (let i = 3; i < d.length; i += 4) { if (d[i] < 248) { alpha = true; break; } }
    } catch (e) { alpha = true; }           // 픽셀을 읽지 못하면 투명으로 보고 PNG 유지

    const blob = await canvasToBlob(c, alpha ? 'image/png' : 'image/jpeg', alpha ? undefined : 0.9);
    const data = await blobToDataURL(blob);
    c.width = 1; c.height = 1;
    return {
      data, w: cw, h: ch, name: file.name || 'logo',
      mime: blob.type || (alpha ? 'image/png' : 'image/jpeg'),
      bytes: blob.size, alpha, at: Date.now()
    };
  } finally {
    img.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

async function setLogoFile(file) {
  if (!file) return;
  const okType = /^image\//.test(file.type || '') || /\.(png|jpe?g|webp|svg)$/i.test(file.name || '');
  if (!okType) { toast('이미지 파일만 로고로 넣을 수 있습니다'); return; }
  try {
    const rec = await prepareLogo(file);
    state.logo = rec;
    await dbPut('meta', { key: 'logo', value: rec });
    refreshLogoUI();
    updateLogoOverlay();
    toast('로고를 넣었습니다 · ' + rec.w + ' × ' + rec.h + 'px');
  } catch (e) {
    toast('로고 이미지를 넣지 못했습니다' + (e && e.message ? ' — ' + e.message : ''));
  }
}

async function loadLogo() {
  try {
    const row = await dbGet('meta', 'logo');
    const v = row && row.value ? row.value : null;
    state.logo = v && v.data ? v : null;
  } catch (e) { state.logo = null; }
}

async function removeLogo() {
  state.logo = null;
  await dbDel('meta', 'logo');
  refreshLogoUI();
  updateLogoOverlay();
  toast('로고를 지웠습니다');
}

/** 로고 겹 — 미리보기·전체화면 캔버스마다 하나씩 만든다(이미지는 로고가 있을 때만 붙인다) */
function logoNode() {
  const box = document.createElement('div');
  box.className = 'logo-layer';
  return box;
}

function updateLogoOverlay() {
  const s = state.settings;
  const shown = !!(s.logoOn && state.logo && state.logo.data);
  $$('.logo-layer').forEach(box => {
    let img = box.querySelector('img');
    if (!shown) {
      box.classList.remove('show');
      box.removeAttribute('style');
      if (img) img.remove();            // 빈 <img> 는 깨진 그림으로 잡히므로 아예 빼 둔다
      return;
    }
    if (!img) {
      img = document.createElement('img');
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      box.appendChild(img);
    }
    if (img.getAttribute('src') !== state.logo.data) img.src = state.logo.data;
    box.className = 'logo-layer show pos-' + (LOGO_POS.includes(s.logoPos) ? s.logoPos : 'tr');
    box.style.width = s.logoScale + 'cqw';
  });
}

/* =========================================================
   7c. USB 파일 저장 — 내 사진·자막·로고·설정·시작 암호를 통째로 담은 HTML 한 파일
   ---------------------------------------------------------
   온라인판(assets/app.css·app.js 를 불러 쓰는 판)과 USB판(이미 한 파일로 묶인 판)
   모두에서 같은 결과가 나오도록, 화면이 쓰는 스타일·스크립트·아이콘을 읽어
   data URI 로 인라인한다. 데이터는 window.MOSAIC_PACKAGED 로 심고,
   그 파일을 다른 PC에서 열면 IndexedDB 가 비어 있어도 담긴 사진으로 시작한다.
   ========================================================= */
const USB_DATA_KEY = 'packagedApplied';
const exportCache = { css: null, js: null, icon: null, shape: null };

function bytesToBase64(u8) {
  let out = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) out += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(out);
}
function guessMime(path) {
  const p = String(path).toLowerCase().split('?')[0].split('#')[0];
  if (/\.woff2$/.test(p)) return 'font/woff2';
  if (/\.woff$/.test(p)) return 'font/woff';
  if (/\.ttf$/.test(p)) return 'font/ttf';
  if (/\.otf$/.test(p)) return 'font/otf';
  if (/\.svg$/.test(p)) return 'image/svg+xml';
  if (/\.png$/.test(p)) return 'image/png';
  if (/\.jpe?g$/.test(p)) return 'image/jpeg';
  if (/\.webp$/.test(p)) return 'image/webp';
  return 'application/octet-stream';
}
async function fetchText(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error('불러오지 못했습니다 (' + res.status + ')');
  return res.text();
}
async function fetchBytes(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error('불러오지 못했습니다 (' + res.status + ')');
  return new Uint8Array(await res.arrayBuffer());
}

/** CSS 안의 url(fonts/…) 같은 외부 참조를 전부 data URI 로 바꿔 넣는다 */
async function inlineCssAssets(css, base) {
  const refs = Array.from(css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)).map(m => m[2]);
  const done = new Map();
  for (const raw of refs) {
    if (done.has(raw) || /^data:/i.test(raw)) continue;
    let abs;
    try { abs = new URL(raw, base || document.baseURI).href; } catch (e) { continue; }
    const bytes = await fetchBytes(abs);
    done.set(raw, 'data:' + guessMime(raw) + ';base64,' + bytesToBase64(bytes));
  }
  if (!done.size) return css;
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g,
    (m, q, raw) => (done.has(raw) ? 'url(' + done.get(raw) + ')' : m));
}

/** 화면이 쓰는 스타일 — 온라인판은 app.css 를 받아 폰트까지 인라인, USB판은 이미 인라인된 <style> */
async function exportCssText() {
  if (exportCache.css) return exportCache.css;
  const link = document.querySelector('link[rel="stylesheet"]');
  const style = document.querySelector('style');
  let css = null, base = document.baseURI;
  if (link && link.href) { base = link.href; css = await fetchText(link.href); }
  else if (style && style.textContent) css = style.textContent;
  else {
    css = Array.from(document.styleSheets).map(ss => {
      try { return Array.from(ss.cssRules).map(r => r.cssText).join('\n'); } catch (e) { return ''; }
    }).join('\n') || null;
  }
  if (!css) throw new Error('화면 스타일을 찾지 못했습니다');
  exportCache.css = await inlineCssAssets(css, base);
  return exportCache.css;
}

/** 화면이 쓰는 앱 스크립트 — 외부 파일이면 받아오고, USB판이면 지금 도는 인라인 스크립트 본문 */
async function exportJsText() {
  if (exportCache.js) return exportCache.js;
  let js = null;
  if (SELF_SCRIPT && SELF_SCRIPT.src) js = await fetchText(SELF_SCRIPT.src);
  else if (SELF_SCRIPT && SELF_SCRIPT.textContent && SELF_SCRIPT.textContent.length > 800) js = SELF_SCRIPT.textContent;
  if (!js) {
    const sc = Array.from(document.scripts).find(s => s.src && /app(\.min)?\.js/i.test(s.src));
    if (sc) js = await fetchText(sc.src);
  }
  if (!js) throw new Error('앱 스크립트를 찾지 못했습니다');
  exportCache.js = js;
  return js;
}

async function exportIconUri() {
  if (exportCache.icon !== null) return exportCache.icon;
  const link = document.querySelector('link[rel="icon"]');
  exportCache.icon = '';
  if (!link || !link.href) return '';
  if (/^data:/i.test(link.href)) return (exportCache.icon = link.href);
  try {
    const bytes = await fetchBytes(link.href);
    exportCache.icon = 'data:' + guessMime(link.href) + ';base64,' + bytesToBase64(bytes);
  } catch (e) { exportCache.icon = ''; }
  return exportCache.icon;
}

/** 모양 자산(마스크·명암·카드 썸네일) — USB 파일에도 함께 담아 오프라인에서 그대로 그린다 */
async function exportShapeText() {
  if (exportCache.shape !== null) return exportCache.shape;
  let js = '';
  if (typeof window !== 'undefined' && window.MOSAIC_SHAPES) {
    js = 'window.MOSAIC_SHAPES=' + JSON.stringify(window.MOSAIC_SHAPES) + ';\n' +
         'window.MOSAIC_SHAPE_EXTRA=' + JSON.stringify(window.MOSAIC_SHAPE_EXTRA || {}) + ';';
  }
  exportCache.shape = js;
  return js;
}

/** 화면 상태 → 내보낼 자료 한 벌 (사진은 화면용·썸네일 모두 data URL 로) */
async function collectPackagedData(onProgress) {
  const list = state.photos;
  const photos = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    let view = '', thumb = '';
    try {
      if (p.view) view = await blobToDataURL(p.view);
      if (p.thumb) thumb = await blobToDataURL(p.thumb);
    } catch (e) { /* 읽지 못한 사진은 담지 않는다 */ }
    if (view || thumb) {
      photos.push({
        id: p.id, name: p.name || 'photo.jpg', w: p.w || 1, h: p.h || 1,
        orient: p.orient || ((p.w || 1) >= (p.h || 1) ? 'landscape' : 'portrait'),
        sample: !!p.sample, order: p.order || i + 1, addedAt: p.addedAt || Date.now(),
        view: view || thumb, thumb: thumb || view
      });
    }
    if (onProgress) onProgress(i + 1, list.length);
    await breathe();
  }
  const keep = new Set(photos.map(p => p.id));
  const slides = state.slides
    .map(s => isShapeSlide(s)
      ? { pattern: 'shape', shape: s.shape || state.settings.shape, photos: [] }
      : { pattern: s.pattern, photos: (s.photos || []).filter(id => keep.has(id)) })
    .filter(s => s.pattern === 'shape' || (s.photos.length && PATTERNS[s.pattern]));
  const order = state.order.filter(id => keep.has(id));
  photos.forEach(p => { if (!order.includes(p.id)) order.push(p.id); });
  return {
    app: 'mosaic-player',
    version: 1,
    // 이 내보내기 한 벌을 알아보는 고유 표시 — 다른 PC 에 이 파일을 처음 열었는지,
    // 같은 파일을 다시 연 것인지 가르는 데 쓴다(예전 판이 남긴 표시와 헷갈리지 않게).
    exportId: uid() + '-' + Date.now(),
    exportedAt: new Date().toISOString(),
    lockHash: state.lockHash || pwHash(DEFAULT_PW),
    settings: { ...state.settings },
    fixedPattern: state.fixedPattern || null,
    seq: (state.seq || []).slice(),
    logo: (state.logo && state.logo.data) ? { ...state.logo } : null,
    customShape: (state.customShape && state.customShape.data) ? { ...state.customShape } : null,
    photos,
    slides,
    order
  };
}

/** <\/script> 처럼 스크립트를 일찍 끝내는 글자가 자료 안에 있어도 안전하게 */
const escapeTagEnd = (s) => String(s).replace(/<\/(script|style)/gi, '<\\/$1');
const escapeJsonLess = (s) => String(s).replace(/</g, '\\u003c');

/** 초기 템플릿 + 인라인 스타일/아이콘/자료/스크립트 → 단일 HTML Blob
 *  사진 수십 장이어도 한 덩어리 문자열을 만들지 않고 조각으로 이어 붙인다. */
async function buildUsbBlob(data) {
  if (!TEMPLATE_HTML) throw new Error('이 브라우저에서는 템플릿을 만들지 못했습니다');
  const [css, js, icon, shapeJs] = await Promise.all([exportCssText(), exportJsText(), exportIconUri(), exportShapeText()]);

  const head = '<style>\n' + escapeTagEnd(css) + '\n</style>' +
               (icon ? '\n<link rel="icon" href="' + icon + '">' : '');
  let html = TEMPLATE_HTML.replace(/<\/head>/i, () => head + '\n</head>');
  const at = html.lastIndexOf('</body>');
  if (at < 0) throw new Error('템플릿 구조를 읽지 못했습니다');
  const prefix = html.slice(0, at);
  const suffix = html.slice(at);

  const meta = { ...data };
  delete meta.photos;
  const parts = [prefix, '<script>window.MOSAIC_PACKAGED=',
    escapeJsonLess(JSON.stringify(meta).slice(0, -1) + ',"photos":[')];
  data.photos.forEach((p, i) => {
    parts.push((i ? ',' : '') + escapeJsonLess(JSON.stringify(p)));
  });
  parts.push(']};<\/script>\n',
    shapeJs ? ('<script>\n' + escapeTagEnd(shapeJs) + '\n<\/script>\n') : '',
    '<script>\n', escapeTagEnd(js), '\n<\/script>\n', suffix);
  return new Blob(parts, { type: 'text/html;charset=utf-8' });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 60000);
}

function exportStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return String(d.getFullYear()) + p(d.getMonth() + 1) + p(d.getDate());
}

async function exportUsbFile() {
  if (state.usbBusy) return;
  if (!state.photos.length) { toast('사진을 먼저 넣어 주세요'); return; }
  if (!TEMPLATE_HTML) { toast('이 브라우저에서는 USB 파일을 만들지 못합니다 — Edge나 Chrome으로 열어 주세요'); return; }

  state.usbBusy = true;
  const btn = el.btnUsb, label = el.btnUsbT;
  const label0 = label ? label.textContent : '';
  if (btn) btn.disabled = true;
  if (label) label.textContent = '만드는 중...';
  toast('USB 파일 만드는 중...');
  progressShow('USB 파일 만드는 중', 0, state.photos.length);
  try {
    const data = await collectPackagedData((i, n) => progressShow('USB 파일 만드는 중', i, n));
    progressLabel('파일 하나로 묶는 중');
    await breathe();
    const blob = await buildUsbBlob(data);
    downloadBlob(blob, '모자이크-플레이어-내사진-' + exportStamp() + '.html');
    const mb = (blob.size / 1048576).toFixed(1);
    toast('내보내기 완료 · 이 파일을 USB에 담아 다른 PC에서 여시면 됩니다 (' + mb + 'MB)');
  } catch (e) {
    console.warn('USB 파일 내보내기 실패:', e);
    toast('USB 파일을 만들지 못했습니다' + (e && e.message ? ' — ' + e.message : ''));
  } finally {
    state.usbBusy = false;
    if (btn) btn.disabled = false;
    if (label) label.textContent = label0 || 'USB 파일 저장';
    progressHide(400);
  }
}

/* -------- 내보낸 파일을 처음 여는 PC: 담긴 사진·설정·암호를 그대로 되살린다 -------- */
/** 내보낸 파일 한 벌의 고유 표시 — 새 파일은 exportId, 예전 판은 exportedAt + 사진 수 */
function packagedStamp() {
  if (!PACKAGED) return '';
  const id = String(PACKAGED.exportId || '');
  if (id) return id;
  const at = String(PACKAGED.exportedAt || '');
  const n = Array.isArray(PACKAGED.photos) ? PACKAGED.photos.length : 0;
  return at + ':' + n;
}

/** 시작 암호 — 이 파일을 처음 여는 PC 면 내보낸 시점의 암호를 따르고,
 *  사용자가 그 PC에서 직접 바꾼 암호가 있으면(그 파일에서 바꾼 경우가 아니라) 그대로 둔다. */
function adoptPackagedLock() {
  if (!PACKAGED || !PACKAGED.lockHash) return;
  let rec = null;
  try { rec = JSON.parse(localStorage.getItem(LOCK_KEY) || 'null'); } catch (e) { rec = null; }
  const hash = String(PACKAGED.lockHash);
  const stamp = packagedStamp();
  const local = !!(rec && typeof rec.hash === 'string' && rec.hash);
  const fromPackaged = local && rec.from === 'packaged';
  if (local && !fromPackaged) return;                 // 사용자가 직접 정한 암호 — 덮어쓰지 않는다
  if (fromPackaged && rec.hash === hash && rec.stamp === stamp) return;   // 같은 파일을 다시 열었다
  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify({ hash, at: Date.now(), from: 'packaged', stamp }));
  } catch (e) { /* 저장하지 못하면 이번 실행에만 적용 */ }
}

let packagedImported = false;

async function importPackaged() {
  if (!PACKAGED) return false;
  const stamp = packagedStamp();
  let applied = null;
  try { applied = await dbGet('meta', USB_DATA_KEY); } catch (e) { applied = null; }
  const mark = (applied && applied.value && typeof applied.value === 'object') ? applied.value : applied;
  // **이 바로 그 파일**을 이 PC 에서 이미 불러온 뒤 새로고침한 경우만 건너뛴다.
  // 예전 판이 남긴 표시(stamp 없음)나 다른 내보내기 파일이 남긴 표시는 새 파일을 막지 못한다.
  if (mark && stamp && mark.stamp && mark.stamp === stamp) return false;

  const list = (Array.isArray(PACKAGED.photos) ? PACKAGED.photos : [])
    .filter(p => p && p.id && (p.view || p.thumb));

  // 이 파일이 기준이다 — 이 PC 에 남아 있던 예전 데모 사진·이전 행사 사진·로고·모양·슬라이드
  // 기록을 먼저 비우고, 담긴 자료로 통째로 바꿔 끼운다(남은 것 때문에 내 사진이 가려지지 않게).
  progressShow('담긴 사진·설정 불러오는 중', 0, Math.max(1, list.length));
  try { await dbClear('photos'); } catch (e) { /* 비우지 못해도 아래에서 이 파일 자료로 채운다 */ }
  for (const key of ['logo', 'customShape']) {
    try { await dbDel('meta', key); } catch (e) { /* 없으면 그만 */ }
  }
  state.photos = [];
  state.photoMap = new Map();
  state.order = [];
  state.slides = [];
  state.selection.clear();
  state.target = 'new';
  state.logo = null;
  state.customShape = null;

  let n = 0;
  for (const p of list) {
    try {
      const w = Number(p.w) || 1, h = Number(p.h) || 1;
      await dbPut('photos', {
        id: p.id, name: p.name || 'photo.jpg', w, h,
        orient: p.orient || (w >= h ? 'landscape' : 'portrait'),
        sample: !!p.sample, order: Number(p.order) || n + 1,
        addedAt: Number(p.addedAt) || Date.now(),
        view: dataURLToBlob(p.view || p.thumb),
        thumb: dataURLToBlob(p.thumb || p.view)
      });
      n++;
    } catch (e) { /* 한 장을 못 살리면 건너뛴다 */ }
    progressShow('담긴 사진·설정 불러오는 중', n, Math.max(1, list.length));
    await breathe();
  }

  if (PACKAGED.settings && typeof PACKAGED.settings === 'object') {
    state.settings = { ...DEFAULT_SETTINGS, ...PACKAGED.settings };
    normalizeSettings();
  }
  if (PACKAGED.fixedPattern && PATTERNS[PACKAGED.fixedPattern]) state.fixedPattern = PACKAGED.fixedPattern;
  if (Array.isArray(PACKAGED.seq) && PACKAGED.seq.length) {
    const seq = PACKAGED.seq.map(v => parseInt(v, 10)).filter(v => v >= 2 && v <= 6);
    if (seq.length) state.seq = seq;
  }
  if (PACKAGED.logo && PACKAGED.logo.data) {
    state.logo = PACKAGED.logo;
    await dbPut('meta', { key: 'logo', value: PACKAGED.logo });
  }
  if (PACKAGED.customShape && PACKAGED.customShape.data) {
    state.customShape = { ...PACKAGED.customShape };
    await dbPut('meta', { key: 'customShape', value: state.customShape });
  } else if (state.settings.shape === 'custom') {
    state.settings.shape = 'off';                       // 그림 없이 '내 이미지' 모양만 담긴 파일
  }
  saveSettings();
  await dbPut('meta', { key: USB_DATA_KEY, value: { at: Date.now(), count: n, stamp } });
  progressHide(200);
  // 사진이 0장인 파일이라도 '이 파일의 상태로 정리했다'를 알린다 — 예전 데모 사진이 남지 않게
  return n >= 0;
}

/** 담긴 슬라이드 배치를 그대로 되살린다(사진이 없어진 칸은 건너뛴다) */
function restorePackagedSlides() {
  if (!PACKAGED || !packagedImported) return false;
  const ids = new Set(state.photos.map(p => p.id));
  const slides = [];
  (Array.isArray(PACKAGED.slides) ? PACKAGED.slides : []).forEach(s => {
    if (!s || !Array.isArray(s.photos)) return;
    if (s.pattern === 'shape') {
      const ids = state.photos.map(p => p.id);
      if (ids.length) slides.push(makeShapeSlide(ids));
      return;
    }
    if (!PATTERNS[s.pattern]) return;
    const photos = s.photos.filter(id => ids.has(id));
    if (!photos.length) return;
    slides.push({ id: uid(), pattern: s.pattern, photos });
  });
  if (!slides.length) return false;
  state.slides = slides;
  const order = (Array.isArray(PACKAGED.order) ? PACKAGED.order : []).filter(id => ids.has(id));
  state.photos.forEach(p => { if (!order.includes(p.id)) order.push(p.id); });
  state.order = order;
  return true;
}

/* =========================================================
   8. 슬라이드 렌더링
   ========================================================= */
/** 슬라이드 한 장이 쓰는 해상도를 바꾼다.
 *  지금 보이는 슬라이드(와 방금 넘어온 슬라이드)만 1920px, 나머지는 360px 썸네일.
 *  사진 100장을 넣어도 동시에 디코딩되는 원본 크기 이미지는 한 슬라이드(3~6장)뿐이다. */
const pendingLoads = new Map();   // url → Promise (받는 중인 것만 둔다 — 다 받으면 바로 놓는다)

function preloadImage(url) {
  if (!url) return Promise.reject(new Error('사진 주소가 없습니다'));
  const busy = pendingLoads.get(url);
  if (busy) return busy;
  const job = new Promise((resolve, reject) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      const done = () => resolve(im);
      if (im.decode) im.decode().then(done, done);   // 화면에 바로 그릴 수 있는 상태까지
      else done();
    };
    im.onerror = () => reject(new Error('사진을 불러오지 못했습니다'));
    im.src = url;
  });
  job.catch(() => {}).then(() => pendingLoads.delete(url));
  pendingLoads.set(url, job);
  return job;
}

/** 원본급으로 올릴 때는 받아서 디코딩이 끝난 뒤에 바꿈다 — 바로 바꾸면 디코딩이 끝날 때까지
 *  칸이 잠깐 비거나, 디코딩이 실패(메모리 부족 등)하면 영영 빈 칸으로 남는다. */
function setSlideQuality(node, hot) {
  if (!node) return;
  node.querySelectorAll('.cell img').forEach(img => {
    const want = hot ? '1' : '0';
    if (img.dataset.hot === want) return;
    const src = hot ? (img.dataset.full || img.dataset.thumb) : (img.dataset.thumb || img.dataset.full);
    if (!src) return;
    const seq = String((Number(img.dataset.seq) || 0) + 1);
    img.dataset.seq = seq;
    img.dataset.hot = want;
    if (!hot) { img.src = src; return; }
    preloadImage(src).then(() => {
      if (img.dataset.seq !== seq || img.dataset.hot !== '1') return;   // 그새 다음 장으로 넘어갔다
      img.src = src;
    }).catch(() => {
      if (img.dataset.seq !== seq) return;
      img.dataset.hot = '0';                       // 썸네일이라도 계속 보이게 둔다
      if (img.dataset.thumb && img.src !== img.dataset.thumb) img.src = img.dataset.thumb;
    });
  });
}

/** 사진을 읽지 못했을 때 — 원본급이 실패하면 썸네일로, 썸네일까지 실패하면 잠시 뒤 한 번씩 다시 시도 */
function recoverImage(img) {
  if (!img) return;
  const tries = Number(img.dataset.retry || 0);
  const thumb = img.dataset.thumb || '';
  if (thumb && img.dataset.hot === '1' && img.dataset.full && img.dataset.full !== thumb) {
    img.dataset.hot = '0';
    img.dataset.retry = String(tries + 1);
    img.src = thumb;
    return;
  }
  if (tries >= 3) return;
  img.dataset.retry = String(tries + 1);
  const again = img.dataset.hot === '1' ? (img.dataset.full || thumb) : (thumb || img.dataset.full);
  if (!again) return;
  setTimeout(() => { if (again && img.src !== again) img.src = again; }, 700 * (tries + 1));
}

function slideNode(slide, index, big) {
  const s = state.settings;
  const el = document.createElement('div');
  el.className = 'slide';
  el.dataset.index = String(index);

  if (isShapeSlide(slide)) {
    // 모양 모자이크는 칸(DOM) 대신 캔버스 한 장에 사진 타일과 모양을 함께 그린다
    const box = document.createElement('div');
    box.className = 'mosaic';
    box.style.background = '#04060A';
    const res = shapeResFor(s.ratio, !!big);
    const cv = document.createElement('canvas');
    cv.className = 'shape-canvas';
    cv.width = res.w;
    cv.height = res.h;
    box.appendChild(cv);
    el.appendChild(box);
    try { el._shapeView = new ShapeView(cv, slide); } catch (e) { console.warn('모양 화면을 그리지 못했습니다:', e); }
  } else {
    const pat = PATTERNS[slide.pattern] || PATTERNS.p2;
    const mosaic = document.createElement('div');
    mosaic.className = 'mosaic';
    const g = gridCSS(pat);
    mosaic.style.gridTemplateColumns = g.cols;
    mosaic.style.gridTemplateRows = g.rows;
    mosaic.style.gridTemplateAreas = g.areas;

    const letters = lettersOf(pat);
    slide.photos.forEach((pid, k) => {
      const p = state.photoMap.get(pid);
      if (!p) return;
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.style.gridArea = letters[k] || 'auto';
      const img = document.createElement('img');
      img.dataset.full = p.url || p.thumbUrl || '';
      img.dataset.thumb = p.thumbUrl || p.url || '';
      img.src = img.dataset.thumb;   // 처음에는 가벼운 썸네일로 두고, 보이는 슬라이드만 원본급으로 올린다
      img.dataset.hot = '0';
      img.alt = '';
      img.decoding = 'async';
      img.draggable = false;
      img.addEventListener('error', () => recoverImage(img));
      cell.appendChild(img);
      mosaic.appendChild(cell);
    });
    el.appendChild(mosaic);
  }

  if (s.caption) {
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    el.appendChild(scrim);
    el.appendChild(captionNode());
  }
  return el;
}

function captionNode() {
  const s = state.settings;
  const wrap = document.createElement('div');
  wrap.className = 'caption';
  if (s.kicker) {
    const k = document.createElement('div');
    k.className = 'kicker';
    k.innerHTML = '<em></em><span></span>';
    k.querySelector('span').textContent = s.kicker;
    wrap.appendChild(k);
  }
  if (s.title) {
    const h = document.createElement('h2');
    h.textContent = s.title;
    wrap.appendChild(h);
  }
  return wrap;
}

function updateCaptions() {
  $$('.caption').forEach(cap => {
    const s = state.settings;
    const kick = cap.querySelector('.kicker span');
    const h = cap.querySelector('h2');
    if (kick) kick.textContent = s.kicker;
    if (h) h.textContent = s.title;
  });
}

/* ---------- 슬라이드쇼 ---------- */
class Slideshow {
  constructor(host, { onIndex, onProgress, window: win = 0 } = {}) {
    this.host = host;
    this.onIndex = onIndex;
    this.onProgress = onProgress;
    this.win = win || 0;      // 0 = 전부 붙여 둠(편집 화면) / n = 지금·앞 장 + 다음 n장만 붙인다(전체화면 재생)
    this.nodeMap = new Map(); // 슬라이드 번호 → DOM (창 모드)
    this.logoEl = null;
    this.warmTimer = 0;
    this.idx = 0;
    this.paused = false;
    this.timer = 0;
    this.raf = 0;
    this.watch = 0;
    this.total = 6000;
    this.remain = 6000;
    this.t0 = performance.now();
    this.nodes = [];
    this.hotIdx = null;
    this.coolTimer = 0;
    this.shapeTimer = 0;
    this.advances = 0;
    this.lastAdvanceAt = 0;
  }
  render(keepIndex = true) {
    const slides = state.slides;
    this.host.innerHTML = '';
    this.nodes = [];
    this.nodeMap.clear();
    this.logoEl = null;
    clearTimeout(this.coolTimer);
    if (!keepIndex) this.idx = 0;
    this.hotIdx = null;
    if (slides.length) {
      this.idx = clamp(this.idx, 0, slides.length - 1);
      if (this.win) this.syncWindow();                 // 전체화면: 지금·앞 장 + 다음 몇 장만 붙인다
      else slides.forEach((s, i) => { this.mount(i); });
    }
    this.host.appendChild(this.mountLogo());           // 자막·사진과 함께 로고 겹도 다시 붙인다
    updateLogoOverlay();
    if (!slides.length) { this.stopTimers(); this.onIndex && this.onIndex(0, 0); return; }
    this.apply();
    this.restart(true);
  }
  /** 슬라이드 한 장을 화면에 붙인다(창 모드) */
  mount(i) {
    if (this.nodeMap.has(i)) return this.nodeMap.get(i);
    const n = slideNode(state.slides[i], i, !!this.win);
    n.dataset.index = String(i);
    const logo = this.host.querySelector('.logo-layer');
    this.host.insertBefore(n, logo);                 // 로고는 항상 맨 위에 남긴다
    this.nodeMap.set(i, n);
    if (!this.win) this.nodes[i] = n;
    return n;
  }
  mountLogo() {
    if (!this.logoEl || !this.logoEl.isConnected) this.logoEl = logoNode();
    return this.logoEl;
  }
  /** 지금 장 앞뒤로 필요한 만큼만 DOM 을 남긴다 — 사진이 많아도 메모리가 쌓이지 않는다 */
  syncWindow() {
    const n = state.slides.length;
    if (!n) return;
    const keep = new Set();
    for (let k = this.idx - 1; k <= this.idx + this.win; k++) keep.add(((k % n) + n) % n);
    this.nodeMap.forEach((node, i) => {
      if (!keep.has(i)) { node.remove(); this.nodeMap.delete(i); }
    });
    keep.forEach(i => this.mount(i));
  }
  /** 슬라이드 번호로 DOM 찾기 */
  nodeAt(i) { return this.win ? this.nodeMap.get(i) : this.nodes[i]; }
  /** 모양 슬라이드의 캔버스를 지금 자산으로 다시 그린다 */
  repaintShapes() {
    this.each((n) => {
      const v = n && n._shapeView;
      if (v) v.paint();
    });
  }
  /** 모양 모자이크 — 몇 초마다 지금 장의 일부 칸 사진을 바꾼다 */
  armShapeBeat() {
    clearInterval(this.shapeTimer);
    this.shapeTimer = 0;
    if (!state.slides.some(sl => isShapeSlide(sl))) return;
    this.shapeTimer = setInterval(() => {
      if (this.paused) return;
      const n = this.nodeAt(this.idx);
      const v = n && n._shapeView;
      if (v) v.beat();
    }, SHAPE_BEAT_MS);
  }
  /** 붙어 있는 슬라이드만 돌며 처리 */
  each(fn) {
    if (this.win) this.nodeMap.forEach((n, i) => fn(n, i));
    else this.nodes.forEach((n, i) => fn(n, i));
  }
  apply() {
    const prev = this.hotIdx;
    if (this.win) this.syncWindow();
    this.each((n, i) => {
      n.classList.toggle('is-active', i === this.idx);
      n.classList.toggle('is-prev', i < this.idx);
      // 바로 앞 장은 새 장이 다 덮을 때까지 꽉 찬 채로 아래에 둔다 — 전환 중 화면이 검게 꺼지지 않게
      n.classList.toggle('is-out', prev != null && i === prev && i !== this.idx);
      // 방금 넘어온 슬라이드는 전환 효과가 끝날 때까지 원본급으로 둔다
      setSlideQuality(n, i === this.idx || i === prev);
    });
    this.hotIdx = this.idx;
    clearTimeout(this.coolTimer);
    if (prev != null && prev !== this.idx) {
      this.coolTimer = setTimeout(() => {
        const n = this.nodeAt(prev);
        if (n && !n.classList.contains('is-active')) setSlideQuality(n, false);
      }, 1000);
    }
    try {
      this.onIndex && this.onIndex(this.idx, state.slides.length);
    } catch (e) {
      console.warn('슬라이드 번호 표시 중 오류:', e);
    }
  }
  go(i) {
    const n = state.slides.length;
    if (!n) return;
    this.idx = ((i % n) + n) % n;
    this.apply();
    this.restart(true);
  }
  next() { this.go(this.idx + 1); }
  prev() { this.go(this.idx - 1); }
  /** 지금 장이 시작된 뒤 흐른 시간(ms) */
  elapsed() { return Math.max(0, performance.now() - this.t0); }
  /** 예약된 타이머·감시·진행률 그리기를 모두 내린다 */
  clearTimers() {
    clearTimeout(this.timer);
    clearTimeout(this.warmTimer);
    clearInterval(this.watch);
    clearInterval(this.shapeTimer);
    cancelAnimationFrame(this.raf);
    this.timer = 0; this.warmTimer = 0; this.watch = 0; this.raf = 0; this.shapeTimer = 0;
  }
  stopTimers() { this.clearTimers(); }
  emit(p) { this.onProgress && this.onProgress(clamp(p, 0, 1), this.idx); }
  /** 다음 장을 예약한다.
   *  창이 가려지거나 다른 창이 위로 오르면 브라우저가 타이머를 아주 늦추거나 놓친다.
   *  그때 재생이 그 자리에 멈춰 서지 않도록, 1초마다 흐른 시간을 다시 재서 넘길 때가 됐으면 넘긴다. */
  arm() {
    this.clearTimers();
    if (!state.slides.length) { this.emit(0); return; }
    if (this.paused) { this.emit(clamp(1 - this.remain / this.total, 0, 1)); return; }
    const left = Math.max(0, this.total - this.elapsed());
    this.timer = setTimeout(() => this.tick(), left + 8);
    this.watch = setInterval(() => this.tick(), 1000);
    this.armShapeBeat();
    // 지금 장이 한창 보일 때 다음 장 사진을 미리 받아·디코딩해 둔다 —
    // 넘어가는 순간에 받으면 ”버퍼링”처럼 멈춰 보인다.
    this.warmTimer = setTimeout(() => this.warmNext(), Math.min(1200, left * 0.45));
    if (this.onProgress) {
      const loop = () => {
        if (this.paused) return;
        this.emit((performance.now() - this.t0) / this.total);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }
  }
  /** 다음 장(과 그다음 장)의 원본급 사진을 미리 받아 두고, 지금 장에 가려져 있는 동안 미리 바꿔 둔다.
   *  넘어가는 순간에 바꾸면 사진이 한순간 비어 보인다 — 보이지 않을 때 바꿔 두면 전환이 매끄럽다. */
  warmNext() {
    const n = state.slides.length;
    if (!n || this.paused) return;
    const warm = (step, swap) => {
      const node = this.nodeAt((this.idx + step) % n);
      if (!node) return;
      node.querySelectorAll('.cell img').forEach(img => {
        const url = img.dataset.full;
        if (!url || img.dataset.hot === '1') return;
        preloadImage(url).then(() => {
          if (img.dataset.hot === '1') return;
          if (!swap) return;
          if (node.classList.contains('is-active') || node.classList.contains('is-out')) return;   // 보이는 중이면 건드리지 않는다
          img.dataset.hot = '1';
          img.src = url;
        }).catch(() => {});
      });
    };
    warm(1, true);    // 다음 장 — 미리 원본급으로 바꿔 둔다
    warm(2, false);   // 그다음 장 — 받아·디코딩만 해 둔다
  }
  /** 예약된 시각이 됐는지 보고, 아직이면 그대로 기다린다(1초 뒤 감시가 다시 본다) */
  tick() {
    if (this.paused || !state.slides.length) return;
    if (this.total - this.elapsed() > 16) { this.checkPaint(); return; }
    this.advance();
  }
  /** 지금 장의 사진이 하나도 그려지지 않았으면(검은 화면) 다시 불러오게 한다 */
  checkPaint() {
    const node = this.nodeAt(this.idx);
    if (!node) return;
    const imgs = Array.from(node.querySelectorAll('.cell img'));
    if (!imgs.length) return;
    if (imgs.some(i => i.complete && i.naturalWidth > 0)) return;
    imgs.forEach(i => {
      i.dataset.retry = '0';
      i.dataset.hot = '0';
      if (i.dataset.thumb && i.src !== i.dataset.thumb) i.src = i.dataset.thumb;
    });
    setSlideQuality(node, true);
  }
  /** 창이 다시 보일 때 — 가려져 있던 동안 밀린 시간을 지금 시각으로 다시 맞춘다 */
  resync() {
    if (this.paused || !state.slides.length) return;
    if (this.total - this.elapsed() <= 16) this.advance();
    else this.arm();
  }
  restart(fresh = true) {
    this.clearTimers();
    const dur = Math.max(400, (Number(state.settings.duration) || 6) * 1000);
    this.total = dur;
    if (fresh) this.remain = dur;
    if (!state.slides.length) { this.emit(0); return; }
    if (this.paused) { this.emit(clamp(1 - this.remain / this.total, 0, 1)); return; }
    this.remain = clamp(this.remain, 0, this.total);
    this.t0 = performance.now() - (this.total - this.remain);
    this.arm();
  }
  advance() {
    if (this.paused || !state.slides.length) return;
    this.clearTimers();
    try {
      const last = this.idx >= state.slides.length - 1;
      if (last && !state.settings.loop) {
        this.paused = true; this.remain = 0; this.emit(1);
        return;
      }
      this.idx = (this.idx + 1) % state.slides.length;
      this.remain = this.total;
      this.apply();
      this.advances++;
      this.lastAdvanceAt = performance.now();
    } catch (e) {
      // 한 장에서 오류가 나도 재생이 거기서 멈추지 않게 — 다음 장은 그대로 예약한다
      console.warn('슬라이드 전환 중 오류:', e);
    }
    this.restart(true);
  }
  pause() {
    if (this.paused || !state.slides.length) return;
    this.remain = Math.max(0, this.total - this.elapsed());
    this.paused = true;
    this.clearTimers();
    this.emit(1 - this.remain / this.total);
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.restart(false);
  }
  toggle() { this.paused ? this.resume() : this.pause(); }
}

/* =========================================================
   8b. 모양 모자이크 — 사진 타일을 실루엣 안에 채운다
   ---------------------------------------------------------
   편집 스튜디오의 [사진 모양]에서 고른 모양(예수 인자 · 선한 목자 · 십자가 ·
   내 이미지) 안에 사진 타일을 채워 한 화면을 만든다. 화면은 칸(DOM)이 아니라
   캔버스 한 장에 그린다 — 디자인 시안(shots/shape-*.png)과 같은 결을 내기 위해서다.

   그리는 순서는 시안과 같다.
     field   : 사진 타일 20×12 격자(칸 간격 = 가로의 0.375%)
     바깥    : 같은 격자를 흐리고 어둡게 깔아 배경이 비지 않게
     alpha   : 모양이 차지하는 정도 → destination-in 으로 잘라 낸다
     mul     : 안쪽 밝기 배율(가장자리 그늘·위쪽 빛·십자가 홈) → multiply
     add     : 안쪽에 더하는 빛(후광·얼굴 빛) → lighter
     rim     : 테두리 금선·잔광 → lighter
     vignette: 네 귀퉁이를 살짝 죽임

   재생 중에는 몇 초마다 일부 칸의 사진만 바꾸고, 바뀐 화면을 아래에 달아 둔
   버퍼에 다 그린 뒤 두 장을 겹쳐 바꾼다(더블 버퍼). 바뀌지 않은 칸은 두 장의
   픽셀이 같으므로 가만히 있는 것처럼 보이고, 바뀐 칸만 부드럽게 녹아든다.
   ========================================================= */
const SHAPE_IDS = ['off', 'jesus', 'shepherd', 'cross', 'custom'];
const SHAPE_BUILTIN = ['jesus', 'shepherd', 'cross'];
const SHAPE_LABEL = { off: '일반 모자이크', jesus: '예수 인자', shepherd: '선한 목자', cross: '십자가', custom: '내 이미지' };
const SHAPE_COLS = 20;         // 시안과 같은 가로 칸 수(세로는 화면 비율에 따라)
const SHAPE_GAP = 0.00375;     // 칸 간격 — 시안 3200px 에서 12px
const SHAPE_TARGET = 0.46;     // 칸 평균 밝기 목표(시안과 같음)
const SHAPE_TILE_PX = 224;     // 사진 한 장을 이 크기로 줄여 칸마다 잘라 쓴다
const SHAPE_BEAT_MS = 2600;    // 이 간격마다 일부 칸의 사진을 바꾼다
const SHAPE_BEAT_RATIO = 0.3;  // 한 번에 바꾸는 칸 비율
const SHAPE_FADE_MS = 900;     // 겹쳐 바꾸는 시간
const SHAPE_CUSTOM_MAX = 12 * 1024 * 1024;

const shapeAssets = { vignette: null, builtin: {}, custom: null, ready: false, loading: null };
const tileCache = new Map();       // 사진 주소 → {canvas, ready}
const shapeScratchCache = new Map();
let shapeBeatBusy = false;
let shapeRepaintTimer = 0;
let shapeCutTimer = 0;

function shapeData() {
  return (typeof window !== 'undefined' && window.MOSAIC_SHAPES) || {};
}
function shapeExtra() {
  return (typeof window !== 'undefined' && window.MOSAIC_SHAPE_EXTRA) || {};
}
function isShapeOn() { return !!state.settings.shape && state.settings.shape !== 'off'; }
function isShapeSlide(sl) { return !!sl && sl.pattern === 'shape'; }
function shapeLabel(id) { return SHAPE_LABEL[id] || SHAPE_LABEL.off; }
function shapeRatio() { return RATIOS[state.settings.ratio] || RATIOS['5:3']; }

/** 화면 비율에 맞는 격자 — 가로 20칸 고정, 세로는 비율에 맞춰(5:3 → 12칸) */
function shapeGridFor(ratio) {
  const r = RATIOS[ratio] || RATIOS['5:3'];
  return { cols: SHAPE_COLS, rows: Math.max(6, Math.round(SHAPE_COLS * r.h / r.w)) };
}

/** 캔버스 해상도 — 미리보기는 작게, 전체화면은 크게(LED 화면 원본급) */
function shapeResFor(ratio, big) {
  const r = RATIOS[ratio] || RATIOS['5:3'];
  const w = big ? 1920 : 1152;
  return { w, h: Math.max(240, Math.round(w * r.h / r.w)) };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function shapeLoadImg(src) {
  return new Promise((resolve, reject) => {
    if (!src) { reject(new Error('이미지가 없습니다')); return; }
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('이미지를 읽지 못했습니다'));
    im.src = src;
  });
}

/** 기본 모양 3종의 마스크·명암 자산을 미리 받아 둔다(처음 한 번만) */
function ensureShapeAssets() {
  if (shapeAssets.loading) return shapeAssets.loading;
  const jobs = [];
  const data = shapeData();
  const ex = shapeExtra();
  SHAPE_BUILTIN.forEach(id => {
    const d = data[id];
    if (!d) return;
    const slot = shapeAssets.builtin[id] = shapeAssets.builtin[id] || {};
    ['alpha', 'mul', 'add', 'rim'].forEach(k => {
      if (!d[k]) return;
      jobs.push(shapeLoadImg(d[k]).then(im => { slot[k] = im; }).catch(() => {}));
    });
  });
  if (ex._vignette) jobs.push(shapeLoadImg(ex._vignette).then(im => { shapeAssets.vignette = im; }).catch(() => {}));
  shapeAssets.loading = Promise.all(jobs).then(() => {
    shapeAssets.ready = true;
    fillShapeThumbs();
    shapeRepaintSoon(30);
  });
  return shapeAssets.loading;
}

/** 사진 한 장 → 칸에 바로 넣을 수 있는 작은 캔버스(밝기를 시안처럼 맞춰 둠) */
function tileFor(url) {
  if (!url) return null;
  let rec = tileCache.get(url);
  if (rec) return rec.ready ? rec : null;
  rec = { ready: false, canvas: null };
  tileCache.set(url, rec);
  shapeLoadImg(url).then(im => {
    const sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height;
    if (!sw || !sh) return;
    const s = Math.min(1, SHAPE_TILE_PX / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * s)), h = Math.max(1, Math.round(sh * s));
    let mean = 0.5;
    try {
      const probe = makeCanvas(8, 8);
      const pctx = probe.getContext('2d', { willReadFrequently: true });
      pctx.drawImage(im, 0, 0, 8, 8);
      const d = pctx.getImageData(0, 0, 8, 8).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      mean = sum / 64;
    } catch (e) { /* 밝기를 못 재면 그대로 쓴다 */ }
    const k = clamp(SHAPE_TARGET / Math.max(0.05, mean), 0.55, 1.9);
    const c = makeCanvas(w, h);
    const cx = c.getContext('2d');
    try { cx.filter = 'brightness(' + k.toFixed(3) + ') saturate(1.06)'; } catch (e) {}
    cx.drawImage(im, 0, 0, w, h);
    rec.canvas = c;
    rec.ready = true;
    shapeRepaintSoon(140);
  }).catch(() => { rec.error = true; });
  return null;
}

function shapeRepaintSoon(ms) {
  clearTimeout(shapeRepaintTimer);
  shapeRepaintTimer = setTimeout(() => {
    if (previewMount) previewMount.repaintShapes();
    if (playerMount && el.player && !el.player.hidden) playerMount.repaintShapes();
  }, clamp(ms || 120, 16, 2000));
}

/** 슬라이드 한 장의 격자를 새로 채운다 — 이웃한 칸에 같은 사진이 붙지 않게 */
function fillShapeTiles(tiles, grid, ids) {
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      tiles[r * grid.cols + c] = shapeRandomTile(tiles, grid, r, c, ids);
    }
  }
  return tiles;
}

/** 한 칸에 넣을 사진을 고른다 — 바로 옆 칸과 같은 사진은 피한다 */
function shapeRandomTile(tiles, grid, r, c, ids) {
  const ban = new Set();
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= grid.rows || cc >= grid.cols) continue;
      const t = tiles[rr * grid.cols + cc];
      if (t) ban.add(t.id);
    }
  }
  let pool = ids.filter(id => !ban.has(id));
  if (!pool.length) pool = ids.slice();
  return {
    id: pool[Math.floor(Math.random() * pool.length)],
    zoom: 0.62 + Math.random() * 0.38,
    ox: Math.random() * 2 - 1,
    oy: Math.random() * 2 - 1
  };
}

/** 모양 모드의 슬라이드 한 장 — 보관함의 모든 사진을 격자에 섞어 채운다 */
function makeShapeSlide(ids) {
  const grid = shapeGridFor(state.settings.ratio);
  const tiles = new Array(grid.cols * grid.rows).fill(null);
  fillShapeTiles(tiles, grid, ids);
  return {
    id: uid(), pattern: 'shape', shape: state.settings.shape,
    cols: grid.cols, rows: grid.rows, tiles, photos: ids.slice()
  };
}

function shapeScratch(W, H) {
  const key = W + 'x' + H;
  let s = shapeScratchCache.get(key);
  if (!s) {
    if (shapeScratchCache.size >= 3) shapeScratchCache.clear();   // 미리보기·전체화면 두 벌까지만
    s = { field: makeCanvas(W, H), inside: makeCanvas(W, H), a: makeCanvas(W, H), b: makeCanvas(W, H) };
    shapeScratchCache.set(key, s);
  }
  return s;
}

/** 지금 슬라이드가 쓸 명암 자산 — 기본 3종은 미리 만든 것, 내 이미지는 그때 만든 것 */
function shapeLayersFor(slide) {
  const id = slide.shape || state.settings.shape;
  if (id === 'custom') {
    const c = shapeAssets.custom;
    return c && c.alpha ? c : null;
  }
  return shapeAssets.builtin[id] || null;
}

/** 사진 타일 격자 한 장을 ctx 에 그린다 */
function paintShapeField(ctx, W, H, slide, grid) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#07090D';
  ctx.fillRect(0, 0, W, H);
  const gap = Math.max(1, W * SHAPE_GAP);
  const tw = (W - (grid.cols + 1) * gap) / grid.cols;
  const th = (H - (grid.rows + 1) * gap) / grid.rows;
  const tiles = slide.tiles || [];
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const t = tiles[r * grid.cols + c];
      if (!t) continue;
      const p = state.photoMap.get(t.id);
      const rec = p && tileFor(p.thumbUrl || p.url);
      if (!rec || !rec.canvas) continue;
      const img = rec.canvas;
      const ta = tw / th, sa = img.width / img.height;
      const z = t.zoom || 1;
      let cw, ch;
      if (sa > ta) { ch = img.height * z; cw = ch * ta; } else { cw = img.width * z; ch = cw / ta; }
      const slackX = (img.width - cw) / 2, slackY = (img.height - ch) / 2;
      const sx = slackX + (t.ox || 0) * slackX;
      const sy = slackY + (t.oy || 0) * slackY;
      ctx.drawImage(img, sx, sy, cw, ch,
        gap + c * (tw + gap), gap + r * (th + gap), tw, th);
    }
  }
}

/** 모양 자산을 화면 안에 놓을 자리 — 기본 3종은 5:3 으로 만들어져 비율이 다르면 찌그러지지 않게 가운데 맞춤 */
function shapeLayerRect(slide, W, H) {
  const id = slide.shape || state.settings.shape;
  if (id === 'custom') return { x: 0, y: 0, w: W, h: H };
  const ar = 5 / 3;
  const target = W / H;
  if (target > ar) { const w = H * ar; return { x: (W - w) / 2, y: 0, w, h: H }; }
  const h = W / ar;
  return { x: 0, y: (H - h) / 2, w: W, h };
}

/** 슬라이드 한 장을 모양 모자이크로 ctx 에 그린다 */
function composeShapeFrame(ctx, W, H, slide) {
  const grid = { cols: slide.cols || SHAPE_COLS, rows: slide.rows || shapeGridFor(state.settings.ratio).rows };
  const scr = shapeScratch(W, H);
  const fctx = scr.field.getContext('2d');
  paintShapeField(fctx, W, H, slide, grid);

  const layers = shapeLayersFor(slide);
  const box = shapeLayerRect(slide, W, H);
  const ictx = scr.inside.getContext('2d');
  ictx.setTransform(1, 0, 0, 1, 0, 0);
  ictx.globalAlpha = 1;
  ictx.globalCompositeOperation = 'source-over';
  ictx.clearRect(0, 0, W, H);
  ictx.fillStyle = '#07090D';
  ictx.fillRect(0, 0, W, H);
  ictx.drawImage(scr.field, 0, 0);
  if (layers && layers.mul) { ictx.globalCompositeOperation = 'multiply'; ictx.drawImage(layers.mul, box.x, box.y, box.w, box.h); }
  if (layers && layers.add) { ictx.globalCompositeOperation = 'lighter'; ictx.drawImage(layers.add, box.x, box.y, box.w, box.h); }
  if (layers && layers.alpha) { ictx.globalCompositeOperation = 'destination-in'; ictx.drawImage(layers.alpha, box.x, box.y, box.w, box.h); }
  ictx.globalCompositeOperation = 'source-over';

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#040609';
  ctx.fillRect(0, 0, W, H);
  // 모양 뒤의 따뜻한 빛 — 시안의 배경 글로우와 같은 결
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, W * 0.42);
  glow.addColorStop(0, 'rgba(66,46,27,0.55)');
  glow.addColorStop(0.55, 'rgba(30,22,14,0.26)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 모양 밖 — 같은 격자를 흐리고 어둡게 더해 바탕이 비지 않게(시안과 같은 처리)
  ctx.save();
  try {
    ctx.filter = 'blur(' + Math.max(3, Math.round(W * 0.003)) + 'px) saturate(0.42) brightness(0.40)';
  } catch (e) { /* 필터를 못 쓰면 그냥 어둡게만 */ }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.32;
  ctx.drawImage(scr.field, 0, 0, W, H);
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  ctx.drawImage(scr.inside, 0, 0);
  if (layers && layers.rim) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(layers.rim, box.x, box.y, box.w, box.h);
  }
  if (shapeAssets.vignette) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(shapeAssets.vignette, 0, 0, W, H);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/** 모양 슬라이드 한 장의 화면 — 칸(사진 파일)이 아니라 캔버스에 그린다 */
class ShapeView {
  constructor(canvas, slide) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.slide = slide;
    this.W = canvas.width;
    this.H = canvas.height;
    this.anim = 0;
    this.paint();
  }
  grid() {
    return { cols: this.slide.cols || SHAPE_COLS, rows: this.slide.rows || shapeGridFor(state.settings.ratio).rows };
  }
  paint() {
    try { composeShapeFrame(this.ctx, this.W, this.H, this.slide); } catch (e) { console.warn('모양 모자이크를 그리지 못했습니다:', e); }
  }
  /** 일부 칸의 사진을 바꾸고, 두 화면을 겹쳐 부드럽게 바꾼다 */
  beat() {
    if (shapeBeatBusy || !isShapeSlide(this.slide) || !this.slide.tiles) return;
    const grid = this.grid();
    const ids = state.photos.map(p => p.id);
    if (ids.length < 2) return;
    const n = grid.cols * grid.rows;
    const tiles = this.slide.tiles.slice();
    const change = Math.max(6, Math.round(n * SHAPE_BEAT_RATIO));
    const picked = new Set();
    let guard = 0;
    while (picked.size < change && guard++ < change * 30) picked.add(Math.floor(Math.random() * n));
    picked.forEach(i => {
      const r = Math.floor(i / grid.cols), c = i % grid.cols;
      tiles[i] = shapeRandomTile(tiles, grid, r, c, ids);
    });
    const scr = shapeScratch(this.W, this.H);
    const actx = scr.a.getContext('2d'), bctx = scr.b.getContext('2d');
    actx.setTransform(1, 0, 0, 1, 0, 0);
    actx.globalAlpha = 1;
    actx.globalCompositeOperation = 'source-over';
    actx.clearRect(0, 0, this.W, this.H);
    actx.drawImage(this.canvas, 0, 0);
    const next = { ...this.slide, tiles };
    composeShapeFrame(bctx, this.W, this.H, next);
    this.slide.tiles = tiles;         // 다시 그릴 때도 새 배치를 쓴다
    shapeBeatBusy = true;
    const t0 = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - t0) / SHAPE_FADE_MS);
      const g = this.ctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.drawImage(scr.a, 0, 0);
      g.globalAlpha = t;
      g.drawImage(scr.b, 0, 0);
      g.globalAlpha = 1;
      if (t < 1) this.anim = requestAnimationFrame(step);
      else { this.anim = 0; shapeBeatBusy = false; }
    };
    step();
  }
  stop() {
    if (this.anim) { cancelAnimationFrame(this.anim); this.anim = 0; shapeBeatBusy = false; }
  }
}

/* ---------- 내 이미지 — 넣은 그림에서 모양(마스크)을 뽑아 낸다 ---------- */

/** Otsu 자동 임계값(흑백 그림의 밝기 경계) */
function otsuThreshold(hist, total) {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, bestVar = -1;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const v = wB * wF * (mB - mF) * (mB - mF);
    if (v > bestVar) { bestVar = v; best = t; }
  }
  return best / 255;
}

/** 테두리에 붙은 덩어리(배경)를 빼고 가장 큰 덩어리만 남긴다 */
function keepMainBlob(mask, w, h) {
  const seen = new Uint8Array(w * h);
  const stack = [];
  let total = 0;
  for (let i = 0; i < w * h; i++) if (mask[i] > 0.5) total++;
  if (!total) return mask;
  let best = null, bestSize = 0;
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || mask[start] <= 0.5) continue;
    let touches = false, size = 0;
    const cells = [];
    stack.length = 0;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      cells.push(i);
      size++;
      const x = i % w, y = (i / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touches = true;
      if (x > 0 && !seen[i - 1] && mask[i - 1] > 0.5) { seen[i - 1] = 1; stack.push(i - 1); }
      if (x < w - 1 && !seen[i + 1] && mask[i + 1] > 0.5) { seen[i + 1] = 1; stack.push(i + 1); }
      if (y > 0 && !seen[i - w] && mask[i - w] > 0.5) { seen[i - w] = 1; stack.push(i - w); }
      if (y < h - 1 && !seen[i + w] && mask[i + w] > 0.5) { seen[i + w] = 1; stack.push(i + w); }
    }
    if (!touches && size > bestSize) { bestSize = size; best = cells; }
  }
  if (!best || bestSize < total * 0.12) return mask;   // 깔끔히 못 가르면 그대로 둔다
  const out = new Float32Array(w * h);
  best.forEach(i => { out[i] = mask[i]; });
  return out;
}

/** 안쪽까지의 거리(px) — 모양 가장자리 그늘을 만들 때 쓴다 */
function distanceInside(mask, w, h) {
  const INF = 1e6, a = 1, b = Math.SQRT2;
  const d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = mask[i] > 0.5 ? INF : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (d[i] === 0) continue;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + a);
      if (y > 0) {
        v = Math.min(v, d[i - w] + a);
        if (x > 0) v = Math.min(v, d[i - w - 1] + b);
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + b);
      }
      d[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (d[i] === 0) continue;
      let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + a);
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + a);
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + b);
        if (x > 0) v = Math.min(v, d[i + w - 1] + b);
      }
      d[i] = v;
    }
  }
  return d;
}

/** 넣은 그림에서 마스크(alpha)와 명암(mul)·빛(add)·테두리(rim)·카드 썸네일을 만든다 */
async function buildCustomShape() {
  const src = state && state.customShape && state.customShape.data;
  if (!src) { shapeAssets.custom = null; return null; }
  const r = shapeRatio();
  const MW = 640;
  const MH = Math.max(200, Math.round(MW * r.h / r.w));
  const im = await shapeLoadImg(src);
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
  if (!iw || !ih) throw new Error('이미지를 읽지 못했습니다');

  const work = makeCanvas(MW, MH);
  const wx = work.getContext('2d', { willReadFrequently: true });
  const s = Math.min(MW / iw, MH / ih);
  const dw = Math.max(1, Math.round(iw * s)), dh = Math.max(1, Math.round(ih * s));
  wx.drawImage(im, Math.round((MW - dw) / 2), Math.round((MH - dh) / 2), dw, dh);
  const px = wx.getImageData(0, 0, MW, MH).data;
  const n = MW * MH;

  // 투명 배경이면 그 알파를 그대로 모양으로 쓴다
  let clear = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 240) clear++;
  const useAlpha = clear > n * 0.01;
  const mask = new Float32Array(n);
  if (useAlpha) {
    for (let i = 0; i < n; i++) mask[i] = px[i * 4 + 3] / 255;
  } else {
    const lum = new Float32Array(n);
    const hist = new Uint32Array(256);
    for (let i = 0; i < n; i++) {
      const v = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
      lum[i] = v;
      hist[Math.min(255, Math.max(0, Math.round(v * 255)))]++;
    }
    const cut = (Number(state.settings.shapeCut) || 0) / 100;
    const t = clamp(otsuThreshold(hist, n) + cut, 0.03, 0.97);
    let bright = 0;
    for (let i = 0; i < n; i++) if (lum[i] > t) bright++;
    const brightIsShape = bright <= n * 0.5;         // 적은 쪽이 모양(그림)이다
    for (let i = 0; i < n; i++) {
      const on = brightIsShape ? lum[i] > t : lum[i] <= t;
      mask[i] = on ? 1 : 0;
    }
  }
  if (state.settings.shapeInvert) for (let i = 0; i < n; i++) mask[i] = 1 - mask[i];
  const mask2 = (useAlpha && !state.settings.shapeInvert) ? mask : keepMainBlob(mask, MW, MH);

  // 내용 경계 상자 → 화면 안에 90% 높이로 가운데 맞춤
  let x0 = MW, y0 = MH, x1 = -1, y1 = -1;
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      if (mask2[y * MW + x] > 0.08) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0 || y1 < y0) throw new Error('모양을 찾지 못했습니다');
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;

  const mimg = wx.createImageData(MW, MH);
  for (let i = 0; i < n; i++) {
    const a = Math.round(clamp(mask2[i], 0, 1) * 255);
    mimg.data[i * 4] = 255;
    mimg.data[i * 4 + 1] = 255;
    mimg.data[i * 4 + 2] = 255;
    mimg.data[i * 4 + 3] = a;
  }
  const msrc = makeCanvas(MW, MH);
  msrc.getContext('2d').putImageData(mimg, 0, 0);

  const fit = (ctx, W, H) => {
    const k = Math.min((W * 0.94) / bw, (H * 0.9) / bh);
    const w = bw * k, h = bh * k;
    ctx.drawImage(msrc, x0, y0, bw, bh, (W - w) / 2, (H - h) / 2, w, h);
  };

  // alpha — 칸을 잘라 낼 마스크(가로 960)
  const AW = 960, AH = Math.round(AW * MH / MW);
  const alphaC = makeCanvas(AW, AH);
  const actx = alphaC.getContext('2d');
  fit(actx, AW, AH);

  // 명암 계산용 작은 판
  const shadeC = makeCanvas(MW, MH);
  const shx = shadeC.getContext('2d', { willReadFrequently: true });
  fit(shx, MW, MH);
  const sdata = shx.getImageData(0, 0, MW, MH).data;
  const bin = new Float32Array(n);
  for (let i = 0; i < n; i++) bin[i] = sdata[i * 4 + 3] > 120 ? 1 : 0;
  const inside = distanceInside(bin, MW, MH);
  const inverted = new Float32Array(n);
  for (let i = 0; i < n; i++) inverted[i] = bin[i] > 0.5 ? 0 : 1;
  const outside = distanceInside(inverted, MW, MH);
  const innerSoft = Math.max(10, Math.round(MH * 0.07));

  const mulC = makeCanvas(MW, MH), addC = makeCanvas(MW, MH), rimC = makeCanvas(MW, MH);
  const mulD = mulC.getContext('2d').createImageData(MW, MH);
  const addD = addC.getContext('2d').createImageData(MW, MH);
  const rimD = rimC.getContext('2d').createImageData(MW, MH);
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      const i = y * MW + x, o = i * 4;
      const dep = inside[i];
      const tl = 1 + 0.10 * clamp(1 - (y - MH * 0.04) / (MH * 0.9), 0, 1);
      const base = (0.68 + 0.32 * Math.pow(clamp(dep / innerSoft, 0, 1), 0.7)) * tl;
      const b = Math.round(clamp(base, 0, 1) * 255);
      mulD.data[o] = b; mulD.data[o + 1] = b; mulD.data[o + 2] = b; mulD.data[o + 3] = 255;
      addD.data[o] = 0; addD.data[o + 1] = 0; addD.data[o + 2] = 0; addD.data[o + 3] = 255;
      // 테두리 금선(안쪽 2px) + 바깥쪽 잔광
      const dOut = outside[i];
      const edgeIn = bin[i] > 0.5 ? clamp(1 - dep / 2.2, 0, 1) : 0;
      const gl = clamp(1 - dOut / (MH * 0.05), 0, 1) * (bin[i] > 0.5 ? 0 : 1);
      const e = clamp(edgeIn, 0, 1) * 0.42 + gl * 0.10;
      rimD.data[o] = Math.round(clamp(0.97 * e, 0, 1) * 255);
      rimD.data[o + 1] = Math.round(clamp(0.86 * e, 0, 1) * 255);
      rimD.data[o + 2] = Math.round(clamp(0.69 * e, 0, 1) * 255);
      rimD.data[o + 3] = 255;
    }
  }
  mulC.getContext('2d').putImageData(mulD, 0, 0);
  addC.getContext('2d').putImageData(addD, 0, 0);
  rimC.getContext('2d').putImageData(rimD, 0, 0);

  // 카드 썸네일 — 금빛 실루엣
  const thumbC = makeCanvas(320, 192);
  const tx = thumbC.getContext('2d');
  tx.fillStyle = '#0A0E15';
  tx.fillRect(0, 0, 320, 192);
  const gold = tx.createLinearGradient(0, 0, 0, 192);
  gold.addColorStop(0, '#E7B36A');
  gold.addColorStop(1, '#8C6A38');
  tx.fillStyle = gold;
  fit(tx, 320, 192);
  let thumb = '';
  try { thumb = thumbC.toDataURL('image/jpeg', 0.86); } catch (e) {}

  shapeAssets.custom = { alpha: alphaC, mul: mulC, add: addC, rim: rimC, thumb };
  state.customShape.thumb = thumb;
  return shapeAssets.custom;
}

/** 화면을 새로 그린다 — 이미지 자산이 늦게 와도 이어서 채운다 */
function refreshShapeViews() {
  if (previewMount) previewMount.repaintShapes();
  if (playerMount && el.player && !el.player.hidden) playerMount.repaintShapes();
}

/** 설정 패널의 [사진 모양] 을 화면에 맞춘다 */
function refreshShapeUI() {
  const s = state.settings;
  if (el.shapeV) el.shapeV.textContent = shapeLabel(s.shape);
  $$('.scard').forEach(b => {
    const on = b.dataset.val === s.shape;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  if (el.customBox) el.customBox.hidden = s.shape !== 'custom';
  const cs = state.customShape;
  if (el.customName) el.customName.textContent = cs ? (cs.name || '내 이미지') : '이미지 없음';
  if (el.customDim) {
    el.customDim.textContent = cs
      ? (cs.w + ' × ' + cs.h + 'px · ' + Math.max(1, Math.round(String(cs.data || '').length * 0.75 / 1024)) + 'KB')
      : 'PNG · JPG · WebP · 12MB까지';
  }
  if (el.customPrev) {
    el.customPrev.innerHTML = (cs && cs.data)
      ? '<img src="' + cs.data + '" alt="내 이미지 미리보기">'
      : '<svg width="15" height="15"><use href="#i-image"/></svg>';
  }
  if (el.shapeCustomThumb) {
    el.shapeCustomThumb.innerHTML = (cs && cs.thumb)
      ? '<img src="' + cs.thumb + '" alt="">'
      : '<svg width="15" height="15"><use href="#i-image"/></svg>';
    el.shapeCustomThumb.classList.toggle('ph', !(cs && cs.thumb));
  }
  if (el.btnShapeDel) el.btnShapeDel.disabled = !(cs && cs.data);
  if (el.btnShapeAddT) el.btnShapeAddT.textContent = (cs && cs.data) ? '이미지 바꾸기' : '이미지 넣기';
  if (el.shapeCut) setRange(el.shapeCut, Number(s.shapeCut) || 0, -25, 25);
  if (el.shapeCutV) {
    const v = Number(s.shapeCut) || 0;
    el.shapeCutV.textContent = v === 0 ? '자동 (권장)' : (v > 0 ? '어둡게 ' : '밝게 ') + Math.abs(v) + '%';
  }
  $$('.tg[data-tg="shapeInvert"]').forEach(t => t.classList.toggle('on', !!s.shapeInvert));
  if (el.shapeHint) {
    const shapeOn = isShapeOn();
    if (!shapeOn) el.shapeHint.textContent = '넣은 사진을 칸으로 나눠 그대로 이어 붙입니다';
    else if (s.shape === 'custom' && !(cs && cs.data)) el.shapeHint.textContent = '이미지를 넣으면 그 모양대로 사진이 채워집니다';
    else el.shapeHint.innerHTML = '사진을 <b>' + shapeLabel(s.shape) + '</b> 모양 안에 채웁니다 · 몇 초마다 칸의 사진이 바뀝니다';
  }
  const shapeOn = isShapeOn();
  ['modeField', 'perSlideField'].forEach(k => el[k] && el[k].classList.toggle('dimmed', shapeOn));
  $$('[data-seg="mode"] button, [data-seg="perSlide"] button').forEach(b => { b.disabled = shapeOn; });
}

/** 카드 썸네일 채우기 — 자산에 들어 있는 그림을 그대로 쓴다 */
function fillShapeThumbs() {
  const data = shapeData();
  const ex = shapeExtra();
  $$('.scard').forEach(b => {
    const id = b.dataset.val;
    const img = b.querySelector('.sthumb img');
    if (!img) return;
    const src = id === 'off' ? ex._mosaicThumb : (id === 'custom' ? null : (data[id] && data[id].thumb));
    if (src) { img.src = src; img.parentNode.classList.remove('ph'); }
  });
}

/** 모양을 고른다 — '내 이미지'인데 그림이 없으면 바로 파일을 묻는다 */
async function pickShape(id) {
  if (SHAPE_IDS.indexOf(id) < 0) return;
  state.settings.shape = id;
  state.settings.shapeCut = Number(state.settings.shapeCut) || 0;
  saveSettings();
  if (id !== 'off') await ensureShapeAssets();
  if (id === 'custom') {
    if (!(state.customShape && state.customShape.data)) el.shapeInput.click();
    else { try { await buildCustomShape(); } catch (e) { toast('이미지에서 모양을 찾지 못했습니다'); } }
  }
  buildSlides();
  refreshAll();
  fillShapeThumbs();
  refreshShapeUI();
  if (id !== 'off') toast('사진 모양 · ' + shapeLabel(id) + ' 으로 바꿨습니다');
  else toast('일반 모자이크로 되돌렸습니다');
}

/** 내 이미지 파일 넣기 */
async function setCustomShapeFile(file) {
  if (!file) return;
  const okType = /^image\//.test(file.type || '') || /\.(png|jpe?g|webp)$/i.test(file.name || '');
  if (!okType) { toast('PNG · JPG · WebP 이미지를 넣어 주세요'); return; }
  if (file.size > SHAPE_CUSTOM_MAX) { toast('이미지가 너무 큽니다 (12MB까지)'); return; }
  try {
    const { img } = await decodeImage(file);
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const k = Math.min(1, 900 / Math.max(1, iw, ih));
    const w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
    const c = makeCanvas(w, h);
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const keepAlpha = /\.(png|webp|gif|svg)$/i.test(file.name || '') || /png|webp|gif|svg/i.test(file.type || '');
    let data = '';
    try { data = c.toDataURL(keepAlpha ? 'image/png' : 'image/jpeg', 0.92); } catch (e) { data = ''; }
    if (!data) data = c.toDataURL('image/jpeg', 0.9);
    state.customShape = { name: file.name || '내 이미지', w, h, data, at: Date.now() };
    try { await dbPut('meta', { key: 'customShape', value: { name: state.customShape.name, w, h, data, at: state.customShape.at } }); } catch (e) {}
    state.settings.shape = 'custom';
    saveSettings();
    await ensureShapeAssets();
    await buildCustomShape();
    buildSlides();
    refreshAll();
    fillShapeThumbs();
    refreshShapeUI();
    toast('내 이미지 모양으로 채웠습니다 · 사진을 넣으면 그 모양대로 채워집니다');
  } catch (e) {
    console.warn('내 이미지를 처리하지 못했습니다:', e);
    toast('이미지를 처리하지 못했습니다 — 다른 그림으로 해 보세요');
  }
}

async function loadCustomShape() {
  let rec = null;
  try { rec = await dbGet('meta', 'customShape'); } catch (e) { rec = null; }
  if (rec && rec.value && rec.value.data) state.customShape = { ...rec.value };
  else if (rec && rec.data) state.customShape = { ...rec };
  return state.customShape;
}

function clearCustomShape() {
  state.customShape = null;
  shapeAssets.custom = null;
  try { dbDel('meta', 'customShape'); } catch (e) {}
  if (state.settings.shape === 'custom') { state.settings.shape = 'off'; saveSettings(); }
  buildSlides();
  refreshAll();
  fillShapeThumbs();
  refreshShapeUI();
  toast('내 이미지를 지웠습니다');
}

/* =========================================================
   9. UI 참조 & 렌더
   ========================================================= */
const el = {};
let previewMount = null;
let playerMount = null;

const ui = { stripProg: null, stripTime: null, lastTime: 0 };

function applyHostStyles() {
  const s = state.settings;
  const r = RATIOS[s.ratio] || RATIOS['5:3'];
  const ar = r.w / r.h;
  document.documentElement.style.setProperty('--ar', `${r.w}/${r.h}`);
  document.documentElement.style.setProperty('--arNum', ar.toFixed(4));

  const cls = 'canvas-host fx-' + s.effect +
    (s.fit === 'contain' ? ' fit-contain' : '') +
    (s.brightness ? ' hi-bright' : '');
  const gap = (s.gap / 12).toFixed(3) + 'cqw';
  const dur = ((Number(s.duration) || 6) + 0.9).toFixed(1) + 's';
  [el.previewHost, el.playerHost].forEach(h => {
    if (!h) return;
    h.className = cls;
    h.style.setProperty('--gap', gap);
    h.style.setProperty('--cellbg', s.bg);
    h.style.setProperty('--dur', dur);
    h.style.setProperty('--capScale', String(Number(s.captionScale) || 1));
  });

  el.specVal.textContent = r.spec;
  el.specRatio.textContent = s.ratio.replace(':', ':');
  updateZoom();
}

function updateZoom() {
  if (!el.screenFrame) return;
  const w = el.screenFrame.getBoundingClientRect().width;
  const real = state.settings.ratio === '5:3' ? 3200 : (state.settings.ratio === '16:9' ? 1920 : 1600);
  el.zoomPct.textContent = Math.round((w / real) * 100) + '%';
}

function renderMounts(keep = true) {
  if (!previewMount) return;
  previewMount.render(keep);
  if (el.player && !el.player.hidden && playerMount) {
    playerMount.idx = previewMount.idx;
    playerMount.render(true);
  }
  renderStrip();
  updateChips();
  updateEmpty();
}

function renderStrip() {
  const slides = state.slides;
  const s = state.settings;
  if (!slides.length) {
    el.strip.innerHTML =
      `<div class="strip-label"><div class="t">자동 생성<br>슬라이드</div><div class="n tnum">0개</div></div>` +
      `<div class="strip-empty">사진을 추가하면 사진 비율을 보고 모자이크 슬라이드가 자동으로 만들어집니다.</div>`;
    ui.stripProg = null; ui.stripTime = null;
    return;
  }
  let html = `<div class="strip-label">
      <div class="t">자동 생성<br>슬라이드</div>
      <div class="n tnum">${slides.length}개 / 사진 ${state.photos.length}장</div>
      <div class="loop"><svg width="10" height="10"><use href="#i-loop"/></svg>무한 반복</div>
    </div>`;

  slides.forEach((sl, i) => {
    if (isShapeSlide(sl)) {
      const data = shapeData();
      const thumb = sl.shape === 'custom'
        ? (state.customShape && state.customShape.thumb)
        : (data[sl.shape] && data[sl.shape].thumb);
      html += `<button class="thumb" data-slide="${i}" title="${i + 1}번 슬라이드 · 사진 모양">
      <div class="mini shape">
        ${thumb ? `<img src="${thumb}" alt="">` : ''}
        <span class="num">${i + 1}</span>
        <span class="prog"><i></i></span>
      </div>
      <div class="cap"><b>${sl.photos.length}장</b><span>${esc(shapeLabel(sl.shape))}</span></div>
    </button>`;
      return;
    }
    const pat = PATTERNS[sl.pattern] || PATTERNS.p2;
    const g = gridCSS(pat);
    const letters = lettersOf(pat);
    const cells = sl.photos.map((pid, k) => {
      const p = state.photoMap.get(pid);
      return `<i style="grid-area:${letters[k]}">${p ? `<img src="${p.thumbUrl}" alt="" loading="lazy" decoding="async">` : ''}</i>`;
    }).join('');
    html += `<button class="thumb" data-slide="${i}" title="${i + 1}번 슬라이드">
      <div class="mini" style="grid-template-columns:${g.cols};grid-template-rows:${g.rows};grid-template-areas:${areasAttr(pat)}">
        ${cells}
        <span class="num">${i + 1}</span>
        <span class="prog"><i></i></span>
      </div>
      <div class="cap"><b>${sl.photos.length}장</b><span>${pat.name.replace(/^\d+장\s*/, '')}</span></div>
    </button>`;
  });

  html += `<button class="thumb add" id="stripAdd"><svg width="16" height="16"><use href="#i-plus"/></svg>새 모자이크</button>`;
  el.strip.innerHTML = html;

  $$('.thumb[data-slide]', el.strip).forEach(btn => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.slide);
      previewMount.go(i);
      markStripActive(i);
    });
  });
  const addBtn = $('#stripAdd', el.strip);
  if (addBtn) addBtn.addEventListener('click', () => el.fileInput.click());
  markStripActive(previewMount ? previewMount.idx : 0);
}

function markStripActive(i) {
  $$('.thumb[data-slide]', el.strip).forEach(btn => {
    const on = Number(btn.dataset.slide) === i;
    btn.classList.toggle('active', on);
    if (on) {
      const cap = btn.querySelector('.cap span');
      if (cap) cap.textContent = '재생 중';
      ui.stripProg = btn.querySelector('.prog i');
      ui.stripTime = cap;
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      const prog = btn.querySelector('.prog i');
      if (prog) prog.style.width = '0%';
    }
  });
}

function updateChips() {
  const s = state.settings;
  el.chipBright.classList.toggle('off', !s.brightness);
  if (isShapeOn()) {
    el.chipCount.innerHTML = `<svg width="12" height="12"><use href="#i-layers"/></svg>사진 모양 · ${esc(shapeLabel(s.shape))}`;
    return;
  }
  if (s.mode === 'single') el.chipCount.innerHTML = `<svg width="12" height="12"><use href="#i-image"/></svg>한 장씩`;
  else if (state.fixedPattern) el.chipCount.innerHTML = `<svg width="12" height="12"><use href="#i-layers"/></svg>${PATTERNS[state.fixedPattern].name}`;
  else if (s.perSlide !== 'auto') el.chipCount.innerHTML = `<svg width="12" height="12"><use href="#i-layers"/></svg>${s.perSlide}장 고정`;
  else el.chipCount.innerHTML = `<svg width="12" height="12"><use href="#i-layers"/></svg>자동 묶음 (3~6장)`;
}

function updateEmpty() {
  const has = state.slides.length > 0;
  el.empty.hidden = has;
  el.screenFrame.style.visibility = has ? 'visible' : 'visible';
}

function renderSummary() {
  const n = state.slides.length;
  const total = (n * (Number(state.settings.duration) || 6));
  el.sumLine.innerHTML =
    `<span>슬라이드 <b class="tnum">${n}</b>개 · 사진 <b class="tnum">${state.photos.length}</b>장</span>` +
    `<span>1회 순환 <b class="tnum gold">${Math.round(total)}초</b></span>`;
  el.poolSum.innerHTML =
    `사진 <b>${state.photos.length}</b>장 <i>·</i> 슬라이드 <b>${n}</b>개 <i>·</i> 1회 순환 <b>${Math.round(total)}초</b>`;
  el.cycleMeta.textContent = `${n}개 슬라이드 · 무한 반복`;
  // 순환 순서 체인
  const chain = state.slides.slice(0, 8).map((sl, i) =>
    `<span class="${i === (previewMount ? previewMount.idx : 0) ? 'g' : ''}">${sl.photos.length}장</span>` +
    (i < Math.min(8, state.slides.length) - 1 ? '<i>›</i>' : '')
  ).join('');
  el.chain.innerHTML = chain + (state.slides.length > 8 ? '<i>…</i>' : (state.slides.length ? '<i>↺</i>' : ''));
}

/* =========================================================
   10. 사진 보관함
   ========================================================= */
function renderPool() {
  const list = state.photos.filter(p => state.filter === 'all' || p.orient === state.filter);
  const land = state.photos.filter(p => p.orient === 'landscape').length;
  const port = state.photos.length - land;
  el.poolCount.textContent = state.photos.length + '장';
  el.fAll.textContent = state.photos.length;
  el.fLand.textContent = land;
  el.fPort.textContent = port;
  Object.entries({ all: el.fAll, landscape: el.fLand, portrait: el.fPort }).forEach(([k, node]) => {
    const btn = node.closest('button');
    if (btn) btn.classList.toggle('on', state.filter === k);
  });

  if (!list.length) {
    el.poolGrid.innerHTML =
      `<div class="pool-empty">${state.photos.length ? '이 비율의 사진이 없습니다' : '사진이 없습니다. 아래 <b>사진 추가</b>로 넣어 주세요.'}</div>` +
      `<button class="padd" data-act="add"><span class="pc"><svg width="16" height="16"><use href="#i-plus"/></svg></span>사진 추가</button>`;
    updatePoolFooter();
    return;
  }

  let html = '';
  list.forEach(p => {
    const gi = state.photos.indexOf(p);
    const on = state.selection.has(p.id);
    html += `<div class="pitem ${on ? 'on' : ''}" data-id="${p.id}" role="button" tabindex="0" aria-pressed="${on}">
      <img src="${p.thumbUrl}" alt="${esc(p.name)}" loading="lazy" decoding="async">
      <span class="badge ${p.orient === 'portrait' ? 'p' : ''}">${p.orient === 'portrait' ? '세로' : '가로'}</span>
      <span class="idx tnum">${String(gi + 1).padStart(2, '0')}</span>
      ${p.sample ? '<span class="smp">샘플</span>' : ''}
      <span class="pick"><svg width="11" height="11"><use href="#i-check"/></svg></span>
      <button class="del" data-del="${p.id}" title="이 사진 삭제"><svg width="11" height="11"><use href="#i-close"/></svg></button>
    </div>`;
  });
  html += `<button class="padd" data-act="add"><span class="pc"><svg width="16" height="16"><use href="#i-plus"/></svg></span>사진 추가</button>`;
  el.poolGrid.innerHTML = html;
  updatePoolFooter();
}

function updatePoolFooter() {
  const n = state.selection.size;
  el.poolSelInfo.innerHTML = n
    ? `선택 <b class="tnum">${n}장</b> · 반영할 슬라이드를 고르세요`
    : '사진을 눌러 선택하면 슬라이드에 바로 반영할 수 있습니다';
  // 대상 슬라이드 목록
  let opts = `<option value="new">새 슬라이드로 추가</option>`;
  state.slides.forEach((sl, i) => {
    opts += `<option value="${i}">${i + 1}번 슬라이드 · ${sl.photos.length}장</option>`;
  });
  if (state.target !== 'new' && Number(state.target) >= state.slides.length) state.target = 'new';
  el.targetSlide.innerHTML = opts;
  el.targetSlide.value = String(state.target);
  el.btnApplySel.disabled = n === 0;
  el.btnDeleteSel.disabled = n === 0;
  el.btnDeleteSel.title = n
    ? `선택한 사진 ${n}장을 보관함에서 지웁니다`
    : '사진을 먼저 선택해 주세요';
}

function applySelection() {
  const ids = Array.from(state.selection).filter(id => state.photoMap.has(id));
  if (!ids.length) { toast('반영할 사진을 먼저 선택해 주세요'); return; }
  if (isShapeOn()) {
    toast('모양 모자이크에서는 보관함의 사진이 모양 안에 저절로 섞입니다');
    return;
  }
  let pat;
  if (ids.length === 1) pat = PATTERNS.p1;
  else {
    const pats = patternsFor(Math.min(6, ids.length));
    pat = choosePattern(pats, null, ids.map(id => state.photoMap.get(id)));
  }
  const use = ids.slice(0, pat.count);
  const byArea = {};
  const pool = ids.map(id => state.photoMap.get(id));
  const picks = pickForSlots(pat, pool);
  picks.forEach(pk => { byArea[pk.slot.area] = pk.photo.id; });
  const letters = lettersOf(pat);
  let photos = letters.map(a => byArea[a]).filter(Boolean);
  if (!photos.length) photos = use;

  const slide = { id: uid(), pattern: pat.id, photos };
  if (state.target === 'new' || !state.slides.length) {
    state.slides.push(slide);
    toast(`새 슬라이드를 추가했습니다 (${photos.length}장 · ${pat.name})`);
  } else {
    const i = Number(state.target);
    state.slides[i] = slide;
    toast(`${i + 1}번 슬라이드에 ${photos.length}장을 반영했습니다 (${pat.name})`);
  }
  state.selection.clear();
  refreshViews({ mounts: true, strip: true, pool: true, presets: true, summary: true });
}

/* =========================================================
   11. 프리셋 패널
   ========================================================= */
function renderPresets() {
  // 자동 카드
  const autoOn = !state.fixedPattern;
  el.presetAuto.classList.toggle('off', !autoOn);
  const tgs = $$('.tg[data-tg="patternAuto"]');
  tgs.forEach(t => t.classList.toggle('on', autoOn));

  // 자동 카드 다이어그램(현재 첫 슬라이드 패턴)
  const first = state.slides[0];
  const diaPat = (first && PATTERNS[first.pattern]) ? PATTERNS[first.pattern] : PATTERNS.p5h;
  applyDia(el.autoDia, diaPat, false);

  // 프리셋 목록
  el.presetList.innerHTML = PRESET_IDS.map(id => {
    const p = PATTERNS[id];
    const on = state.fixedPattern === id;
    const g = gridCSS(p);
    return `<button class="preset ${on ? 'on' : ''}" data-pattern="${id}">
      <div class="dia" style="grid-template-columns:${g.cols};grid-template-rows:${g.rows};grid-template-areas:${areasAttr(p)}">${diaItemsHTML(p, true)}</div>
      <div class="nm"><span>${p.name}</span><em>${p.count}</em></div>
    </button>`;
  }).join('');
  $$('.preset', el.presetList).forEach(b => {
    b.addEventListener('click', () => {
      const id = b.dataset.pattern;
      if (state.fixedPattern === id) { state.fixedPattern = null; }
      else {
        state.fixedPattern = id;
        state.settings.perSlide = String(PATTERNS[id].count);
      }
      if (!state.fixedPattern) state.settings.perSlide = 'auto';
      saveSettings();
      buildSlides();
      refreshViews({ mounts: true, strip: true, settings: true, presets: true, summary: true });
    });
  });

  el.btnGoPreview.disabled = !state.slides.length;
  el.btnRegenerate.disabled = !state.photos.length;
}

function diaItemsHTML(pat, plain) {
  const letters = lettersOf(pat);
  return letters.map((a, i) =>
    `<i style="grid-area:${a}" class="${!plain && (i === 0 || i === letters.length - 1) ? 'hl' : ''}"></i>`
  ).join('');
}
function applyDia(container, pat, plain) {
  const g = gridCSS(pat);
  container.style.gridTemplateColumns = g.cols;
  container.style.gridTemplateRows = g.rows;
  container.style.gridTemplateAreas = areasAttr(pat);
  container.innerHTML = diaItemsHTML(pat, plain);
}

/* =========================================================
   12. 설정 UI 동기화
   ========================================================= */
function renderSettingsUI() {
  const s = state.settings;

  $$('[data-seg="mode"] button').forEach(b => b.classList.toggle('on', b.dataset.val === s.mode));
  $$('[data-seg="perSlide"] button').forEach(b => b.classList.toggle('on', b.dataset.val === String(s.perSlide)));
  $$('[data-seg="ratio"] button').forEach(b => b.classList.toggle('on', b.dataset.val === s.ratio));
  $$('[data-seg="effect"] button').forEach(b => b.classList.toggle('on', b.dataset.val === s.effect));
  $$('[data-seg="fit"] button').forEach(b => b.classList.toggle('on', b.dataset.val === s.fit));
  $$('[data-seg="bg"] .sw').forEach(b => b.classList.toggle('on', b.dataset.val === s.bg));

  el.durVal.textContent = (Number(s.duration)).toFixed(1) + '초';
  el.gapVal.textContent = s.gap + ' px';
  setRange(el.durRange, s.duration, 2, 15);
  setRange(el.gapRange, s.gap, 0, 24);

  el.perSlideV.textContent = s.mode === 'single' ? '한 장씩' :
    (s.perSlide === 'auto' ? '자동 (3~6장)' : s.perSlide + '장 고정');
  el.ratioV.textContent = s.ratio.replace(':', ' : ');
  el.modeHint.innerHTML = s.mode === 'single'
    ? '사진 <b>한 장</b>을 화면 가득 크게 보여 줍니다'
    : '사진 3~6장을 <b>자동으로 묶어</b> 슬라이드 구성';
  el.fitHint.innerHTML = s.fit === 'contain'
    ? '<b>원본 비율 그대로</b> · 빈 곳은 배경색으로 채웁니다'
    : '잘라서 채우되 <b>늘리거나 찌그러지지 않습니다</b>';

  $$('.tg[data-tg="caption"]').forEach(t => t.classList.toggle('on', s.caption));
  $$('.tg[data-tg="logo"]').forEach(t => t.classList.toggle('on', s.logoOn));
  $$('.tg[data-tg="brightness"]').forEach(t => t.classList.toggle('on', s.brightness));
  $$('.tg[data-tg="loop"]').forEach(t => t.classList.toggle('on', s.loop));
  $$('.tg[data-tg="coverFill"]').forEach(t => t.classList.toggle('on', s.fit === 'cover'));
  $$('.tg[data-tg="autoCount"]').forEach(t => t.classList.toggle('on', s.perSlide === 'auto'));
  el.captionInputs.hidden = !s.caption;
  if (document.activeElement !== el.capKicker) el.capKicker.value = s.kicker;
  if (document.activeElement !== el.capTitle) el.capTitle.value = s.title;

  // 자막 글씨 크기
  const cs = Number(s.captionScale) || 1;
  $$('[data-seg="captionScale"] button').forEach(b => b.classList.toggle('on', Math.abs(Number(b.dataset.val) - cs) < 0.001));
  if (el.capScaleV) el.capScaleV.textContent = capScaleLabel(cs);

  refreshLogoUI();
  refreshShapeUI();

  el.loopRow.classList.toggle('off', !s.loop);
  updateChips();
}

/** 로고 설정(미리보기·이름·버튼 상태)을 화면에 맞춘다 */
function refreshLogoUI() {
  const s = state.settings, L = state.logo;
  if (el.logoPrev) {
    el.logoPrev.innerHTML = '';
    if (L && L.data) {
      const im = document.createElement('img');
      im.src = L.data;
      im.alt = '로고 미리보기';
      el.logoPrev.appendChild(im);
    } else {
      el.logoPrev.innerHTML = '<svg width="16" height="16"><use href="#i-image"/></svg>';
    }
  }
  if (el.logoName) el.logoName.textContent = (L && L.data) ? (L.name || '로고') : '로고 없음';
  if (el.logoDim) {
    el.logoDim.textContent = (L && L.data)
      ? L.w + ' × ' + L.h + 'px · ' + Math.max(1, Math.round((L.bytes || 0) / 1024)) + 'KB · ' + (L.alpha === false ? 'JPG' : 'PNG')
      : 'PNG 투명 배경 권장 · 긴 쪽 400px 이상(최소 200px) · 400px로 줄여 저장';
  }
  if (el.btnLogoDel) el.btnLogoDel.disabled = !(L && L.data);
  if (el.logoAdv) el.logoAdv.hidden = !(L && L.data);
  if (el.logoBox) el.logoBox.classList.toggle('off', !s.logoOn);
  $$('[data-seg="logoPos"] button').forEach(b => b.classList.toggle('on', b.dataset.val === s.logoPos));
  if (el.logoScaleRange) {
    setRange(el.logoScaleRange, s.logoScale, 4, 26);
    el.logoScaleV.textContent = s.logoScale + '% · ' + logoRealSize(s.logoScale);
  }
}

function setRange(input, val, min, max) {
  input.value = String(val);
  const p = ((val - min) / (max - min)) * 100;
  input.style.setProperty('--p', p.toFixed(1) + '%');
}

/* =========================================================
   13. 새로고침 오케스트레이션
   ========================================================= */
function refreshViews(opts = {}) {
  const o = { mounts: true, strip: true, pool: true, presets: true, settings: true, summary: true, ...opts };
  applyHostStyles();
  if (o.mounts) renderMounts(true);
  else if (o.strip) renderStrip();
  if (o.pool) renderPool();
  if (o.presets) renderPresets();
  if (o.settings) renderSettingsUI();
  if (o.summary) renderSummary();
  updateEmpty();
}

function refreshAll() {
  state.selection.forEach(id => { if (!state.photoMap.has(id)) state.selection.delete(id); });
  refreshViews({});
}

/* =========================================================
   14. 전체화면 플레이어
   ========================================================= */
let ctrlTimer = 0;
let closingByUs = false;

function openPlayer() {
  if (!state.slides.length) { toast('사진을 먼저 추가해 주세요'); return; }
  el.player.hidden = false;
  document.body.style.overflow = 'hidden';
  playerMount.idx = previewMount ? previewMount.idx : 0;
  playerMount.paused = false;
  playerMount.render(true);
  el.pPlay.innerHTML = '<svg width="16" height="16"><use href="#i-pause"/></svg>';
  el.pPlay.title = '일시정지 (Space)';
  updatePlayerHud();
  showCtrl(true);
  // 브라우저 전체화면 (차단되면 오버레이 전체화면으로 동작)
  try {
    const p = el.player.requestFullscreen && el.player.requestFullscreen();
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* 전체화면 미지원 시 오버레이 유지 */ }
  previewMount && previewMount.pause();
}

function closePlayer() {
  if (el.player.hidden) return;
  playerMount.pause();
  el.player.hidden = true;
  document.body.style.overflow = '';
  clearTimeout(ctrlTimer);
  if (document.fullscreenElement) {
    closingByUs = true;
    document.exitFullscreen().catch(() => { closingByUs = false; });
  }
  if (previewMount) {
    previewMount.paused = false;
    previewMount.restart(true);
  }
}

function updatePlayerHud() {
  const n = state.slides.length;
  el.pCur.textContent = String(playerMount.idx + 1);
  el.pTotal.textContent = String(n);
  el.pDots.innerHTML = state.slides.map((_, i) => `<i class="${i === playerMount.idx ? 'on' : ''}"></i>`).join('');
}

function showCtrl(reset = false) {
  el.player.classList.remove('cursor-hidden');
  el.playerCtrl.classList.add('show');
  clearTimeout(ctrlTimer);
  if (reset) {
    // 마우스를 움직이지 않아도 3.5초 뒤 숨김
  }
  ctrlTimer = setTimeout(() => {
    el.playerCtrl.classList.remove('show');
    el.player.classList.add('cursor-hidden');
  }, 2500);
}

function togglePlay() {
  playerMount.toggle();
  const paused = playerMount.paused;
  el.pPlay.innerHTML = paused
    ? '<svg width="16" height="16"><use href="#i-play"/></svg>'
    : '<svg width="16" height="16"><use href="#i-pause"/></svg>';
  el.pPlay.title = paused ? '재생 (Space)' : '일시정지 (Space)';
}

/* =========================================================
   15. 이벤트 연결
   ========================================================= */
function switchView(view) {
  state.view = view;
  el.viewStudio.hidden = view !== 'studio';
  el.viewPool.hidden = view !== 'pool';
  $$('.vtab').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  if (view === 'pool') { renderPool(); renderPresets(); }
  else { updateZoom(); requestAnimationFrame(updateZoom); }
}

async function reshuffleAll() {
  if (!state.photos.length) { toast('사진을 먼저 추가해 주세요'); return; }
  state.order = shuffle(state.photos.map(p => p.id));
  state.seq = shuffle(SEQ_BASE.slice());
  buildSlides();
  refreshAll();
  toast('모자이크를 다시 배치했습니다 · 슬라이드 ' + state.slides.length + '개');
}

function wire() {
  // 파일 선택
  el.fileInput.addEventListener('change', e => {
    const files = e.target.files;
    if (files && files.length) addFiles(files);
    e.target.value = '';
  });
  [el.btnAdd, el.btnAdd2, el.btnAddEmpty].forEach(b => b && b.addEventListener('click', () => el.fileInput.click()));

  el.btnReshuffle.addEventListener('click', reshuffleAll);
  el.btnPlay.addEventListener('click', openPlayer);
  if (el.btnUsb) el.btnUsb.addEventListener('click', exportUsbFile);

  el.btnClearSamples.addEventListener('click', clearSamples);
  el.btnClearAll.addEventListener('click', clearAllPhotos);
  el.btnDeleteSel.addEventListener('click', deleteSelection);
  el.btnUnselect.addEventListener('click', () => {
    state.selection.clear();
    renderPool();
  });
  el.btnApplySel.addEventListener('click', applySelection);
  el.targetSlide.addEventListener('change', () => { state.target = el.targetSlide.value; });

  el.poolGrid.addEventListener('click', e => {
    const del = e.target.closest('.del');
    if (del) {
      e.stopPropagation();
      const id = del.dataset.del;
      const p = state.photoMap.get(id);
      if (p && confirm(`이 사진을 목록에서 지웁니다.\n${p.name}`)) removePhoto(id);
      return;
    }
    if (e.target.closest('[data-act="add"]')) { el.fileInput.click(); return; }
    const item = e.target.closest('.pitem');
    if (item) toggleSelect(item.dataset.id);
  });
  el.poolGrid.addEventListener('keydown', e => {
    const item = e.target.closest && e.target.closest('.pitem');
    if (item && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      toggleSelect(item.dataset.id);
    }
  });

  // 보기 전환
  $$('.vtab').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));

  // 설정 세그먼트
  $$('[data-seg]').forEach(box => {
    if (box.dataset.seg === 'filter') return;
    box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !box.contains(b)) return;
      const key = box.dataset.seg;
      const val = b.dataset.val;
      if (val == null) return;
      const numeric = key === 'gap' || key === 'duration' || key === 'captionScale' || key === 'logoScale';
      state.settings[key] = numeric ? Number(val) : val;
      saveSettings();
      const needsRebuild = (key === 'mode' || key === 'perSlide' || key === 'ratio');
      if (key === 'perSlide' && val !== 'auto') state.fixedPattern = null;
      if (needsRebuild) buildSlides();
      refreshViews({ mounts: true, strip: true, pool: key === 'ratio', presets: true, settings: true, summary: true });
    });
  });

  // 필터
  const filterBox = $('[data-seg="filter"]');
  filterBox.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    state.filter = b.dataset.val;
    renderPool();
  });

  // 토글
  $$('.tg').forEach(t => {
    t.addEventListener('click', () => {
      const k = t.dataset.tg;
      const s = state.settings;
      if (k === 'caption') { s.caption = !s.caption; }
      else if (k === 'logo') { s.logoOn = !s.logoOn; }
      else if (k === 'brightness') { s.brightness = !s.brightness; }
      else if (k === 'loop') { s.loop = !s.loop; }
      else if (k === 'coverFill') { s.fit = s.fit === 'cover' ? 'contain' : 'cover'; }
      else if (k === 'autoCount') {
        s.perSlide = s.perSlide === 'auto' ? '4' : 'auto';
        if (s.perSlide !== 'auto') state.fixedPattern = null;
        saveSettings(); buildSlides();
        refreshViews({ mounts: true, strip: true, presets: true, settings: true, summary: true });
        return;
      }
      else if (k === 'patternAuto') {
        state.fixedPattern = null;
        s.perSlide = 'auto';
        saveSettings(); buildSlides();
        refreshViews({ mounts: true, strip: true, presets: true, settings: true, summary: true });
        return;
      }
      else if (k === 'shapeInvert') {
        s.shapeInvert = !s.shapeInvert;
        saveSettings();
        refreshShapeUI();
        if (s.shape === 'custom' && state.customShape && state.customShape.data) {
          buildCustomShape().then(refreshShapeViews).catch(() => {});
        }
        return;
      }
      saveSettings();
      refreshViews({ mounts: true, strip: true, presets: true, settings: true, summary: true });
    });
  });

  // 전환 시간
  let rafDur = 0;
  el.durRange.addEventListener('input', () => {
    state.settings.duration = Number(el.durRange.value);
    el.durVal.textContent = state.settings.duration.toFixed(1) + '초';
    setRange(el.durRange, state.settings.duration, 2, 15);
    cancelAnimationFrame(rafDur);
    rafDur = requestAnimationFrame(() => {
      saveSettings();
      el.previewHost.style.setProperty('--dur', (state.settings.duration + 0.9).toFixed(1) + 's');
      if (previewMount) previewMount.restart(false);
      if (playerMount && !el.player.hidden) playerMount.restart(false);
      renderSummary();
    });
  });

  // 간격
  let rafGap = 0;
  el.gapRange.addEventListener('input', () => {
    state.settings.gap = Number(el.gapRange.value);
    el.gapVal.textContent = state.settings.gap + ' px';
    setRange(el.gapRange, state.settings.gap, 0, 24);
    cancelAnimationFrame(rafGap);
    rafGap = requestAnimationFrame(() => {
      const gap = (state.settings.gap / 12).toFixed(3) + 'cqw';
      [el.previewHost, el.playerHost].forEach(h => h && h.style.setProperty('--gap', gap));
      saveSettings();
    });
  });

  // 자막 입력
  const onCap = () => {
    state.settings.kicker = el.capKicker.value;
    state.settings.title = el.capTitle.value;
    saveSettings();
    updateCaptions();
  };
  el.capKicker.addEventListener('input', onCap);
  el.capTitle.addEventListener('input', onCap);

  // 로고 이미지
  el.logoInput.addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) setLogoFile(f);
  });
  el.btnLogoAdd.addEventListener('click', () => el.logoInput.click());
  el.btnLogoDel.addEventListener('click', () => {
    if (!state.logo) { toast('넣어 둔 로고가 없습니다'); return; }
    removeLogo();
  });

  let rafLogo = 0;
  el.logoScaleRange.addEventListener('input', () => {
    state.settings.logoScale = clamp(Number(el.logoScaleRange.value) || 10, 4, 26);
    setRange(el.logoScaleRange, state.settings.logoScale, 4, 26);
    el.logoScaleV.textContent = state.settings.logoScale + '% · ' + logoRealSize(state.settings.logoScale);
    cancelAnimationFrame(rafLogo);
    rafLogo = requestAnimationFrame(() => { saveSettings(); updateLogoOverlay(); });
  });

  // 사진 모양 (예수 인자 · 선한 목자 · 십자가 · 내 이미지)
  if (el.shapeGrid) {
    $$('.scard', el.shapeGrid).forEach(b => b.addEventListener('click', () => pickShape(b.dataset.val)));
  }
  if (el.shapeInput) {
    el.shapeInput.addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) setCustomShapeFile(f);
    });
  }
  if (el.btnShapeAdd) el.btnShapeAdd.addEventListener('click', () => el.shapeInput && el.shapeInput.click());
  if (el.btnShapeDel) el.btnShapeDel.addEventListener('click', () => {
    if (!(state.customShape && state.customShape.data)) { toast('넣어 둔 이미지가 없습니다'); return; }
    clearCustomShape();
  });
  if (el.shapeCut) {
    el.shapeCut.addEventListener('input', () => {
      state.settings.shapeCut = clamp(Number(el.shapeCut.value) || 0, -25, 25);
      setRange(el.shapeCut, state.settings.shapeCut, -25, 25);
      if (el.shapeCutV) {
        const v = state.settings.shapeCut;
        el.shapeCutV.textContent = v === 0 ? '자동 (권장)' : (v > 0 ? '어둡게 ' : '밝게 ') + Math.abs(v) + '%';
      }
      saveSettings();
      clearTimeout(shapeCutTimer);
      shapeCutTimer = setTimeout(async () => {
        if (state.settings.shape !== 'custom' || !(state.customShape && state.customShape.data)) return;
        try { await buildCustomShape(); refreshShapeViews(); } catch (e) { /* 그림에서 모양을 못 찾으면 그대로 둔다 */ }
      }, 180);
    });
  }

  // 시작 암호 변경
  el.btnEditPw.addEventListener('click', () => {
    const open = el.pwForm.hidden;
    el.pwForm.hidden = !open;
    el.btnEditPw.lastChild.textContent = open ? '닫기' : '변경';
    if (open) {
      el.pwMsg.textContent = '';
      el.pwMsg.className = 'pwmsg';
      el.pwCur.value = '';
      el.pwNew.value = '';
      el.pwNew2.value = '';
      el.pwCur.focus();
    }
  });
  el.btnPwCancel.addEventListener('click', () => {
    el.pwForm.hidden = true;
    el.btnEditPw.lastChild.textContent = '변경';
  });
  [el.pwCur, el.pwNew, el.pwNew2].forEach(inp => {
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); savePassword(); } });
  });
  el.btnPwSave.addEventListener('click', savePassword);

  // 설정 초기화
  el.btnResetSettings.addEventListener('click', () => {
    state.settings = { ...DEFAULT_SETTINGS };
    state.fixedPattern = null;
    saveSettings();
    buildSlides();
    refreshAll();
    fillShapeThumbs();
    toast('재생 설정을 기본값으로 되돌렸습니다');
  });

  // 프리셋 패널 버튼
  el.btnGoPreview.addEventListener('click', () => switchView('studio'));
  el.btnRegenerate.addEventListener('click', reshuffleAll);

  // 플레이어 컨트롤
  el.pPrev.addEventListener('click', e => { e.stopPropagation(); playerMount.prev(); updatePlayerHud(); showCtrl(); });
  el.pNext.addEventListener('click', e => { e.stopPropagation(); playerMount.next(); updatePlayerHud(); showCtrl(); });
  el.pPlay.addEventListener('click', e => { e.stopPropagation(); togglePlay(); showCtrl(); });
  el.pExit.addEventListener('click', e => { e.stopPropagation(); closePlayer(); });
  el.player.addEventListener('mousemove', () => showCtrl());
  el.player.addEventListener('touchstart', () => showCtrl(), { passive: true });
  el.player.addEventListener('click', e => {
    if (e.target.closest('.ctrl')) return;
    showCtrl();
  });

  document.addEventListener('keydown', e => {
    if (el.player.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closePlayer(); }
    else if (e.code === 'Space') { e.preventDefault(); togglePlay(); showCtrl(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); playerMount.next(); updatePlayerHud(); showCtrl(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); playerMount.prev(); updatePlayerHud(); showCtrl(); }
  });

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && !el.player.hidden) {
      if (closingByUs) { closingByUs = false; return; }
      closePlayer();
    }
  });

  // 창이 가려졌다가 다시 보일 때 — 가려진 동안 밀린 시간을 지금 시각으로 다시 맞춘다.
  // (브라우저는 가려진 창의 타이머를 아주 늦추므로, 그대로 두면 그 장에서 멈춰 선 것처럼 보인다)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (previewMount) previewMount.resync();
    if (playerMount && !el.player.hidden) playerMount.resync();
  });
  window.addEventListener('focus', () => {
    if (playerMount && !el.player.hidden) playerMount.resync();
  });

  // 드래그 앤 드롭
  let dragDepth = 0;
  window.addEventListener('dragenter', e => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    dragDepth++;
    el.dropzone.classList.add('show');
  });
  window.addEventListener('dragover', e => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault();
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) el.dropzone.classList.remove('show');
  });
  window.addEventListener('drop', e => {
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    e.preventDefault();
    dragDepth = 0;
    el.dropzone.classList.remove('show');
    addFiles(e.dataTransfer.files);
  });

  window.addEventListener('resize', () => { updateZoom(); });
  // 창을 닫거나 새로고침할 때는 브라우저가 알아서 정리한다(여기서 revoke 하면 콘솔에 로드 실패가 찍힌다)
}

function toggleSelect(id) {
  if (state.selection.has(id)) state.selection.delete(id);
  else state.selection.add(id);
  const el2 = el.poolGrid.querySelector(`.pitem[data-id="${id}"]`);
  if (el2) {
    el2.classList.toggle('on', state.selection.has(id));
    el2.setAttribute('aria-pressed', String(state.selection.has(id)));
  }
  updatePoolFooter();
}

/* =========================================================
   16. 초기화
   ========================================================= */
function cacheEls() {
  el.fileInput = $('#fileInput');
  el.app = $('#app');
  el.viewStudio = $('#viewStudio');
  el.viewPool = $('#viewPool');
  el.screenFrame = $('#screenFrame');
  el.previewHost = $('#previewHost');
  el.playerHost = $('#playerHost');
  el.empty = $('#emptyState');
  el.strip = $('#strip');
  el.specVal = $('#specVal');
  el.specRatio = $('#specRatio');
  el.zoomPct = $('#zoomPct');
  el.chipBright = $('#chipBright');
  el.chipCount = $('#chipCount');
  el.previewIdx = $('#previewIdx');
  el.sumLine = $('#sumLine');
  el.poolSum = $('#poolSum');
  el.cycleMeta = $('#cycleMeta');
  el.chain = $('#chain');
  el.durVal = $('#durV');
  el.gapVal = $('#gapV');
  el.durRange = $('#durRange');
  el.gapRange = $('#gapRange');
  el.perSlideV = $('#perSlideV');
  el.ratioV = $('#ratioV');
  el.modeHint = $('#modeHint');
  el.fitHint = $('#fitHint');
  el.captionInputs = $('#captionInputs');
  el.capKicker = $('#capKicker');
  el.capTitle = $('#capTitle');
  el.capScaleV = $('#capScaleV');
  el.logoInput = $('#logoInput');
  el.logoBox = $('#logoBox');
  el.logoPrev = $('#logoPrev');
  el.logoName = $('#logoName');
  el.logoDim = $('#logoDim');
  el.logoAdv = $('#logoAdv');
  el.btnLogoAdd = $('#btnLogoAdd');
  el.btnLogoDel = $('#btnLogoDel');
  el.logoScaleRange = $('#logoScaleRange');
  el.logoScaleV = $('#logoScaleV');
  el.shapeGrid = $('#shapeGrid');
  el.shapeV = $('#shapeV');
  el.shapeHint = $('#shapeHint');
  el.shapeInput = $('#shapeInput');
  el.customBox = $('#customBox');
  el.customPrev = $('#customPrev');
  el.customName = $('#customName');
  el.customDim = $('#customDim');
  el.btnShapeAdd = $('#btnShapeAdd');
  el.btnShapeAddT = $('#btnShapeAddT');
  el.btnShapeDel = $('#btnShapeDel');
  el.shapeCustomThumb = $('#shapeCustomThumb');
  el.shapeCut = $('#shapeCut');
  el.shapeCutV = $('#shapeCutV');
  el.btnEditPw = $('#btnEditPw');
  el.pwForm = $('#pwForm');
  el.pwCur = $('#pwCur');
  el.pwNew = $('#pwNew');
  el.pwNew2 = $('#pwNew2');
  el.pwMsg = $('#pwMsg');
  el.btnPwSave = $('#btnPwSave');
  el.btnPwCancel = $('#btnPwCancel');
  el.loopRow = $('.looprow');
  el.btnAdd = $('#btnAdd');
  el.btnAdd2 = $('#btnAdd2');
  el.btnAddEmpty = $('#btnAddEmpty');
  el.btnReshuffle = $('#btnReshuffle');
  el.btnPlay = $('#btnPlay');
  el.btnUsb = $('#btnUsb');
  el.btnUsbT = $('#btnUsbT');
  el.btnClearSamples = $('#btnClearSamples');
  el.btnClearAll = $('#btnClearAll');
  el.btnDeleteSel = $('#btnDeleteSel');
  el.btnUnselect = $('#btnUnselect');
  el.btnApplySel = $('#btnApplySel');
  el.targetSlide = $('#targetSlide');
  el.poolGrid = $('#poolGrid');
  el.poolCount = $('#poolCount');
  el.poolSelInfo = $('#poolSelInfo');
  el.fAll = $('#fAll');
  el.fLand = $('#fLand');
  el.fPort = $('#fPort');
  el.presetList = $('#presetList');
  el.presetAuto = $('#presetAuto');
  el.autoDia = $('#autoDia');
  el.btnGoPreview = $('#btnGoPreview');
  el.btnRegenerate = $('#btnRegenerate');
  el.btnResetSettings = $('#btnResetSettings');
  el.dropzone = $('#dropzone');
  el.player = $('#player');
  el.playerHost = $('#playerHost');
  el.playerFrame = $('#playerFrame');
  el.playerCtrl = $('#playerCtrl');
  el.pPrev = $('#pPrev');
  el.pNext = $('#pNext');
  el.pPlay = $('#pPlay');
  el.pExit = $('#pExit');
  el.pCur = $('#pCur');
  el.pTotal = $('#pTotal');
  el.pDots = $('#pDots');
}

async function init() {
  cacheEls();
  loadSettings();
  state.seq = shuffle(SEQ_BASE.slice());

  previewMount = new Slideshow(el.previewHost, {
    onIndex: (i, n) => {
      el.previewIdx.textContent = n ? `· 슬라이드 ${i + 1} / ${n}` : '· 슬라이드 없음';
      if (state.slides.length) markStripActive(i);
      renderSummary();
    },
    onProgress: (p, i) => {
      if (ui.stripProg) ui.stripProg.style.width = (p * 100).toFixed(1) + '%';
      if (ui.stripTime) {
        const t = Math.round(p * (Number(state.settings.duration) || 6));
        ui.stripTime.textContent = '재생 중 ' + fmtSec(t);
      }
    }
  });
  playerMount = new Slideshow(el.playerHost, {
    // 전체화면 재생에는 하단 시간띠가 없다 — 진행률을 받지 않아 매 프레임 그리지도 않는다
    // 지금·앞 장 + 다음 2장만 붙여 둔다 — 사진이 수십 장이어도 후반에 메모리가 쌓이지 않는다
    window: 2,
    onIndex: (i) => { updatePlayerHud(); renderSummary(); }
  });

  try {
    db = await openDB();
  } catch (e) {
    db = null;
    console.warn('저장소를 열지 못해 메모리에만 보관합니다:', e);
  }
  try {
    packagedImported = await importPackaged();   // 내보낸 USB 파일이면 담긴 사진·설정을 먼저 되살린다
  } catch (e) {
    console.warn('담긴 사진·설정을 불러오지 못했습니다:', e);
  }
  try {
    await seedSamples();
    await loadPhotos();
  } catch (e) {
    console.warn('사진을 불러오지 못했습니다:', e);
  }
  try {
    await loadLogo();
  } catch (e) {
    state.logo = null;
  }
  try {
    await loadCustomShape();
    if (state.settings.shape !== 'off') await ensureShapeAssets();
    if (state.settings.shape === 'custom' && state.customShape && state.customShape.data) await buildCustomShape();
  } catch (e) {
    console.warn('모양 자산을 준비하지 못했습니다:', e);
  }

  if (!restorePackagedSlides()) {
    state.order = state.photos.map(p => p.id);
    buildSlides();
  }
  previewMount.render(true);
  wire();
  renderSettingsUI();
  applyHostStyles();
  renderStrip();
  renderPresets();
  renderPool();
  renderSummary();
  updateChips();
  updateEmpty();
  refreshLogoUI();
  fillShapeThumbs();
  if (!state.unlocked) previewMount.pause();   // 잠금 화면 뒤에서는 미리보기를 멈춰 둔다
  state.ready = true;
  requestAnimationFrame(updateZoom);
  if (!db) setTimeout(() => toast('이 브라우저에서는 사진을 저장하지 못해, 창을 닫으면 넣은 사진이 사라집니다'), 1400);
}

adoptPackagedLock();   // 내보낸 USB 파일이면 그 시점의 시작 암호를 먼저 물려받는다
initLockGate();   // 잠금은 사진을 불러오기 전에 먼저 살아 있어야 한다
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();
