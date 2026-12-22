/**
 * offline.js — 회원용 오프라인 배포 파일(단일 HTML)을 만든다.
 *
 * 손으로 쓴 별도 화면을 두지 않는다. 앱의 실제 소스(index.html + css/style.css +
 * js/*.js)를 그대로 읽어 한 파일에 넣으므로, 앱을 고치면 배포 파일도 같은 화면이 된다.
 *
 *   ① 외부 글꼴·스타일 링크를 걷어내고 css/style.css 를 <style> 로 넣는다.
 *   ② assets/fonts 의 서브셋 woff2(tools/make_font_subsets.py 가 만든 것)를 data URL 로 넣어
 *      인터넷이 없어도 앱과 같은 글꼴이 나오게 한다.
 *   ③ js/util.js · search.js · storage.js · app.js 를 의존 순서로 이어 붙이고
 *      import/export 를 걷어내 하나의 모듈 스크립트로 넣는다(관리자 화면은 넣지 않는다).
 *   ④ 명단·교회·표지 문구를 `window.__DIRECTORY_SEED__` 로 넣는다.
 *      관리자 자격증명·세션·설정 코드는 넣지 않는다.
 *   ⑤ 사진은 파일 안에 data URL 로 넣되, 화면에 쓰이는 크기에 맞춰 줄여 담는다.
 */

const APP_ROOT = new URL('../', import.meta.url);
const SOURCES = {
  html: 'index.html',
  css: 'css/style.css',
  fonts: 'assets/fonts/fonts.css',
  scripts: ['js/util.js', 'js/search.js', 'js/storage.js', 'js/csv.js', 'js/xlsx.js', 'js/admin.js', 'js/app.js']
};

/* ── 파일 읽기 · data URL ─────────────────────────── */

async function fetchText(relative) {
  const res = await fetch(new URL(relative, APP_ROOT), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${relative} 를 읽지 못했습니다.`);
  return await res.text();
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    reader.readAsDataURL(blob);
  });
}

async function fetchBlob(relative) {
  const res = await fetch(new URL(relative, APP_ROOT), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${relative} 를 읽지 못했습니다.`);
  return await res.blob();
}

/** 그림을 긴 변 max 픽셀로 줄여 data URL 로 만든다. webp 를 못 쓰는 브라우저는 jpeg 로. */
async function imageDataUrl(relative, { max = 640, type = 'image/webp', quality = 0.82 } = {}) {
  const url = new URL(relative, APP_ROOT).href;
  const blob = await fetchBlob(relative);
  let source = null;
  try {
    source = await createImageBitmap(blob);
  } catch {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`${relative} 그림을 읽지 못했습니다.`));
      img.src = url;
    });
  }
  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  const scale = Math.min(1, max / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, w, h);
  if (source.close) source.close();

  for (const candidate of [type, 'image/jpeg', 'image/png']) {
    const out = await new Promise((resolve) => {
      canvas.toBlob((value) => resolve(value), candidate, quality);
    });
    if (out && out.type === candidate) return await blobToDataUrl(out);
  }
  return canvas.toDataURL('image/png');
}

/* ── CSS ──────────────────────────────────────────── */

const CSS_MIME = {
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml'
};

/** CSS 안의 url(...) 를 파일 안에 넣는다(글꼴은 그대로, 그림은 화면 크기에 맞춰 줄인다). */
async function inlineCssUrls(cssText, cssRelative) {
  const cssUrl = new URL(cssRelative, APP_ROOT);
  const found = new Set();
  cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (whole, quote, target) => {
    if (!target.startsWith('data:') && !target.startsWith('http')) found.add(target);
    return whole;
  });

  const resolved = new Map();
  for (const target of found) {
    const absolute = new URL(target, cssUrl);
    const relative = absolute.href.slice(APP_ROOT.href.length);
    const ext = (relative.split('.').pop() || '').toLowerCase();
    try {
      if (ext === 'woff2' || ext === 'woff' || ext === 'ttf' || ext === 'otf') {
        const blob = await fetchBlob(relative);
        const typed = new Blob([blob], { type: CSS_MIME[ext] || blob.type });
        resolved.set(target, await blobToDataUrl(typed));
      } else {
        const big = ext === 'svg';
        resolved.set(target, big
          ? await blobToDataUrl(await fetchBlob(relative))
          : await imageDataUrl(relative, { max: 320, type: 'image/webp', quality: 0.9 }));
      }
    } catch {
      resolved.set(target, '');
    }
  }

  return cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (whole, quote, target) => {
    const value = resolved.get(target);
    return value ? `url("${value}")` : whole;
  });
}

/* ── 스크립트 묶음 ────────────────────────────────── */

/** import 문(여러 줄 포함)을 걷어낸다. */
function stripImports(code) {
  const lines = code.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*import\b/.test(line)) {
      if (/from\s*['"][^'"]+['"]/.test(line) || /^\s*import\s*['"][^'"]+['"]/.test(line)) continue;
      let j = i;
      while (j + 1 < lines.length && !/from\s*['"][^'"]+['"]/.test(lines[j])) j += 1;
      i = j;
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
}

function stripExports(code) {
  return code.replace(/^[ \t]*export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');
}

const OFFLINE_STUB = `
/* ── 오프라인 파일: buildOfflineHtml 안내 ── */
async function buildOfflineHtml() {
  throw new Error('이미 오프라인 단일 파일로 실행 중입니다.');
}
`;

async function buildScript() {
  const parts = [OFFLINE_STUB];
  for (const file of SOURCES.scripts) {
    const code = stripExports(stripImports(await fetchText(file)));
    parts.push(`\n/* ══════════ ${file} ══════════ */\n${code}`);
  }
  let bundle = parts.join('\n');
  // 앱이 인터넷 주소로 찾던 교단 로고는 파일 안의 그림으로 바꾼다.
  bundle = bundle
    .replace(/new URL\('\.\.\/assets\/emblem-white\.png', import\.meta\.url\)\.href/g,
      'window.__OFFLINE_ASSETS__.emblemWhite')
    .replace(/new URL\('\.\.\/assets\/emblem-color\.png', import\.meta\.url\)\.href/g,
      'window.__OFFLINE_ASSETS__.emblemColor');
  // 오프라인 배포본은 읽기 전용이다 — 마스터키 상수는 파일 안에 넣지 않는다(2026-12-22).
  bundle = bundle.replace(/const MASTER_KEY = 'Church0515';/g, "const MASTER_KEY = '';");
  return bundle.replace(/<\/script/gi, '<\\/script');
}

/* ── 자료(시드) ───────────────────────────────────── */

/** 파일에 넣으면 안 되는 관리자 값. */
const OMIT_ORG_KEYS = ['adminSetupCode', 'adminPassword', 'adminHash', 'adminId', 'session', 'sample'];

async function buildSeed({ org, members, churches, onProgress }) {
  const orgCopy = {};
  Object.keys(org || {}).forEach((key) => {
    if (OMIT_ORG_KEYS.includes(key)) return;
    const value = org[key];
    if (value == null) return;
    orgCopy[key] = value;
  });

  const paths = [];
  const seen = new Set();
  const add = (path) => {
    if (!path || typeof path !== 'string' || path.startsWith('data:') || seen.has(path)) return;
    seen.add(path);
    paths.push(path);
  };
  members.forEach((m) => { add(m.photo); add(m.background); });
  churches.forEach((c) => { add(c.photo); });
  add(orgCopy.heroPhoto || orgCopy.heroImage);
  add(orgCopy.logo);

  // 인물 사진은 명단·상세용(720px), 배경·단체 사진은 크게(1000px) 담는다.
  const scenePaths = new Set();
  members.forEach((m) => { if (m.background) scenePaths.add(m.background); });
  churches.forEach((c) => { if (c.photo) scenePaths.add(c.photo); });
  if (orgCopy.heroPhoto || orgCopy.heroImage) scenePaths.add(orgCopy.heroPhoto || orgCopy.heroImage);

  const images = new Map();
  let done = 0;
  const work = paths.slice();
  const worker = async () => {
    while (work.length) {
      const path = work.shift();
      const options = scenePaths.has(path)
        ? { max: 1000, type: 'image/webp', quality: 0.72 }
        : { max: 720, type: 'image/webp', quality: 0.84 };
      images.set(path, await imageDataUrl(path, options));
      done += 1;
      if (onProgress && done % 5 === 0) onProgress(done, paths.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (onProgress) onProgress(paths.length, paths.length);

  const people = members.map((m) => ({
    ...m,
    photo: images.get(m.photo) || '',
    background: images.get(m.background) || ''
  }));
  const churchList = churches.map((c) => ({
    ...c,
    photo: c.photo ? (images.get(c.photo) || '') : ''
  }));

  const hero = orgCopy.heroPhoto || orgCopy.heroImage || '';
  if (hero) {
    orgCopy.heroPhoto = images.get(hero) || '';
    delete orgCopy.heroImage;
  }
  // 관리자가 올린 로고가 있으면 그것을, 없으면 앱과 같이 흰 로고를 표지에 쓴다.
  if (orgCopy.logo && typeof orgCopy.logo === 'string' && !orgCopy.logo.startsWith('data:')) {
    orgCopy.logo = images.get(orgCopy.logo) || '';
  }
  if (!orgCopy.logo) delete orgCopy.logo;

  return {
    orgId: (org && org.tenantId) || 'offline-directory',
    updatedAt: new Date().toISOString(),
    org: orgCopy,
    members: people,
    churches: churchList
  };
}

/* ── HTML ─────────────────────────────────────────── */

function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

/** 파일 하나로 열리므로 설치 안내만 감춘다. 관리자 단추는 비밀번호로 지켜지므로 그대로 둔다. */
const OFFLINE_CSS = `
/* ── 회원용 단일 파일에서만 쓰는 규칙 ── */
html[data-offline] #install-note,
html[data-offline] .install-note { display: none !important; }
html[data-offline] .privacy-bar { justify-content: center; }
`;

export async function buildOfflineHtml({ org, members, churches, onProgress }) {
  const [html, cssText, fontsText] = await Promise.all([
    fetchText(SOURCES.html),
    fetchText(SOURCES.css),
    fetchText(SOURCES.fonts)
  ]);

  const [emblemWhite, emblemColor, emblemNavy] = await Promise.all([
    imageDataUrl('assets/emblem-white.png', { max: 320, type: 'image/webp', quality: 0.92 }),
    imageDataUrl('assets/emblem-color.png', { max: 160, type: 'image/webp', quality: 0.92 }),
    imageDataUrl('assets/emblem-navy.png', { max: 160, type: 'image/webp', quality: 0.92 })
  ]);
  const iconUrl = await imageDataUrl('assets/emblem-color.png', { max: 192, type: 'image/png' });

  const [fontsCss, appCss, script] = await Promise.all([
    inlineCssUrls(fontsText, SOURCES.fonts),
    inlineCssUrls(cssText, SOURCES.css),
    buildScript()
  ]);

  const seed = await buildSeed({ org, members, churches, onProgress });
  const title = seed.org.title || '노회 인명부';
  const stamp = new Date();
  const stampText = `${stamp.getFullYear()}-${String(stamp.getMonth() + 1).padStart(2, '0')}-${String(stamp.getDate()).padStart(2, '0')} ${String(stamp.getHours()).padStart(2, '0')}:${String(stamp.getMinutes()).padStart(2, '0')}`;

  const assets = safeJson({ emblemWhite, emblemColor, emblemNavy });

  let page = html;
  // 아래 치환은 모두 함수형으로 한다 — 넣는 글 안의 `$` 가 바꿔치기 기호로 해석되면
  // 스크립트(`$$`)나 data URL 이 깨지기 때문이다.
  const swap = (pattern, replacement) => { page = page.replace(pattern, () => replacement); };
  // ① 바깥에서 받아 오던 연결·글꼴·스타일·아이콘 링크를 모두 걷어낸다.
  swap(/[ \t]*<link\b[^>]*>\s*\n?/gi, '');
  swap('<title>노회 인명부</title>', `<title>${escapeText(title)}</title>`);
  swap('<meta name="description" content="노회 인명부 — 노회 회원 전용 자료">',
    `<meta name="description" content="${escapeText(title)} — 회원 전용 자료">\n`
    + '<meta name="offline-single-file" content="1">');
  swap('<html lang="ko">', '<html lang="ko" data-offline="1">');
  // ② 표지·안내에 쓰는 교단 로고는 파일 안 그림으로 바꾼다.
  swap(/src="assets\/emblem-white\.png"/g, 'src="" data-offline-emblem="white"');
  swap(/src="assets\/emblem-navy\.png"/g, 'src="" data-offline-emblem="navy"');
  swap(/src="assets\/emblem-color\.png"/g, 'src="" data-offline-emblem="color"');
  // ③ 스타일·글꼴을 그 자리에 넣는다.
  const headStyles = `<link rel="icon" href="${iconUrl}">\n<style id="offline-fonts">\n${fontsCss}\n</style>\n<style id="app-css">\n${appCss}\n</style>\n<style id="offline-css">${OFFLINE_CSS}</style>\n`;
  swap('</head>', `${headStyles}</head>`);
  // ④ 앱 스크립트를 파일 안의 묶음으로 바꾼다.
  swap(/<script type="module" src="js\/app\.js"><\/script>/,
    `<script>window.__OFFLINE_ASSETS__ = ${assets};</script>\n`
    + `<script>window.__DIRECTORY_SEED__ = ${safeJson(seed)};</script>\n`
    + `<script type="module">\n${script}\n</script>`);
  // ⑤ 로고 그림을 실제 값으로 채운다.
  swap(/src="" data-offline-emblem="white"/g, `src="${emblemWhite}"`);
  swap(/src="" data-offline-emblem="navy"/g, `src="${emblemNavy}"`);
  swap(/src="" data-offline-emblem="color"/g, `src="${emblemColor}"`);
  swap('<html lang="ko" data-offline="1">',
    `<!-- ${escapeText(title)} · 회원용 단일 파일 · 만든 때 ${stampText} -->\n<html lang="ko" data-offline="1">`);

  if (!page.includes('__DIRECTORY_SEED__')) {
    throw new Error('앱 화면(index.html)을 그대로 넣지 못했습니다. index.html 의 스크립트 줄을 확인해 주세요.');
  }

  return {
    bytes: new TextEncoder().encode(page),
    memberCount: seed.members.length,
    builtAt: stamp.toISOString()
  };
}
