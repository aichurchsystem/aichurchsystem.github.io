/**
 * storage.js — 저장 계층.
 *
 * 지금은 브라우저 localStorage 어댑터 하나만 쓴다. 나중에 서버(Supabase 등)를 붙일 때는
 * 같은 메서드 이름을 가진 어댑터를 하나 더 만들어 `setAdapter()`로 갈아 끼우면 되고,
 * 화면 쪽 코드는 손대지 않는다.
 *
 * ── 노회 코드와 자료 구조 ──────────────────────────────
 * 노회 코드(code)는 8자 이상 임의 문자열이다. 사람이 입력하는 값이고, 이 값으로
 * `SHA-256('directory:' + code)`의 앞 16자를 만들어 테넌트 id로 쓴다.
 * 노회별 자료는 `data/orgs/<tenantId>.json` 한 파일에 있고, 파일 이름은 코드를 모르면
 * 계산할 수 없다. 따라서 **코드가 확인되기 전에는 회원 자료를 요청조차 하지 않는다.**
 * (서버가 없는 정적 앱의 한계이므로, 실제 판매 전에는 서버 인증으로 옮겨야 한다. README 참고.)
 *
 * ── StorageAdapter가 제공해야 하는 것 ─────────────────
 *   resolveCode(code): Promise<{ orgId, org, members } | null>
 *   getOrg(orgId): Promise<Org|null>
 *   listMembers(orgId): Promise<Member[]>
 *   getMember(orgId, id): Promise<Member|null>
 *   upsertMember(orgId, member): Promise<Member>
 *   deleteMember(orgId, id): Promise<void>
 *   replaceMembers(orgId, members): Promise<Member[]>
 *   resetMembers(orgId): Promise<Member[]>
 *   getMeta(orgId): Promise<{ updatedAt, source, count }>
 *   setMeta(orgId, meta): Promise<void>
 *   getCredential(orgId): Promise<Credential|null>
 *   saveCredential(orgId, credential): Promise<void>
 *   getSession(orgId): Promise<Session|null>
 *   setSession(orgId, session): Promise<void>
 *   clearSession(orgId): Promise<void>
 * 서버로 옮길 때는 resolveCode가 서버의 인증 호출이 되고, listMembers 등이 RLS가 걸린
 * API 호출이 된다. 화면 코드는 그대로 둔다.
 */

const APP_BASE = new URL('../', import.meta.url);
/* ── 저장 이름(접수사) ──────────────────────────────
 * 이 앱은 허브(/apps/presbytery/)로 옮기면서 저장 키 앞에 `presbytery:` 를 붙인다.
 * 같은 주소(aichurchsystem.github.io) 안에 데모 인명부(/Church/directory/)와
 * 옛 배포본(/dongno/)이 같이 살아 있어 `directory:` 키를 함께 쓰면
 * ‘마지막으로 연 노회 코드’가 서로 뒤바뀌어 다른 자료가 열리는 일이 생긴다.
 *
 * 옛 키(`directory:…`)는 지우지 않는다. 새 키가 비어 있으면 옛 키를 읽어 새 키로 한 번 베껴 쓰고,
 * 옛 키는 30일 동안 그대로 남겨 둔다(그 사이 옛 주소를 다시 열어도 자료가 남아 있게).
 */
const NS = 'presbytery:';          // 이 앱의 저장 이름
const LEGACY_NS = 'directory:';    // 옛 배포본이 쓰던 이름
const MIGRATED_AT_KEY = NS + 'migratedAt';
const ORG_KEY = NS + 'org';        // 마지막으로 연 노회 코드(사람이 입력한 값)
const SESSION_HOURS = 8;

export const KEYS = {
  org: ORG_KEY,
  orgInfo: (t) => `${NS}${t}:org`,
  members: (t) => `${NS}${t}:members`,
  churches: (t) => `${NS}${t}:churches`,
  meta: (t) => `${NS}${t}:meta`,
  credential: (t) => `${NS}${t}:admin`,
  session: (t) => `${NS}${t}:session`,
  schema: (t) => `${NS}${t}:schema`
};

/* ── 테넌트(노회) 코드 ────────────────────────────── */

/** 8~32자, 영문 소문자·숫자·하이픈. 추측하기 어려운 임의 문자열을 쓴다. */
export const TENANT_PATTERN = /^[a-z0-9][a-z0-9-]{7,31}$/;

export function isValidTenantId(code) {
  return typeof code === 'string' && TENANT_PATTERN.test(code);
}

const textEncoder = new TextEncoder();

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * 노회 코드 → 테넌트 id(자료 파일 이름).
 * 코드를 모르면 이 값을 계산할 수 없으므로, 코드가 곧 자료의 열쇠가 된다.
 */
export async function orgIdForCode(code) {
  if (!isValidTenantId(code)) return null;
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(`directory:${code}`));
  return toHex(digest).slice(0, 16);
}

/* ── 비밀번호 ─────────────────────────────────────── */

function toB64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function fromB64(str) {
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256
  );
}

function fnvHash(str) {
  let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export async function makeCredential(adminId, password) {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iterations = 150000;
    const hash = await pbkdf2(password, salt, iterations);
    return {
      id: adminId,
      algo: 'PBKDF2-SHA256',
      iterations,
      salt: toB64(salt),
      hash: toB64(hash),
      createdAt: new Date().toISOString()
    };
  }
  const salt = String(Date.now());
  return {
    id: adminId,
    algo: 'FNV-FALLBACK',
    salt,
    hash: fnvHash(salt + ':' + password),
    createdAt: new Date().toISOString()
  };
}

export async function verifyCredential(credential, adminId, password) {
  if (!credential || !credential.hash) return false;
  if (String(credential.id || '').trim().toLowerCase() !== String(adminId || '').trim().toLowerCase()) return false;
  if (credential.algo === 'FNV-FALLBACK') {
    return fnvHash(String(credential.salt || '') + ':' + password) === credential.hash;
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) return false;
  const salt = fromB64(credential.salt);
  const hash = await pbkdf2(password, salt, credential.iterations || 150000);
  const expected = fromB64(credential.hash);
  const actual = new Uint8Array(hash);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i += 1) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

/* ── 저장 그릇(IndexedDB + localStorage 거울) ─────────
 * 아이폰은 사파리와 홈 화면 앱의 저장 공간이 따로이고, localStorage는 5MB에서 막힌다.
 * 사진을 넣기 시작하면 금방 차므로 IndexedDB를 주 저장소로 쓰고,
 * 작은 값은 localStorage에도 같이 남겨 예전 자료·검사 도구와 호환되게 한다.
 */

const DB_NAME = 'app-presbytery-store';
const DB_VERSION = 1;
const MIRROR_LIMIT = 400 * 1024; // 이보다 큰 값은 localStorage에 복사하지 않는다

/* 옛 이름의 짝 — `presbytery:…` ↔ `directory:…` */
function legacyNameOf(key) {
  return key && key.indexOf(NS) === 0 ? LEGACY_NS + key.slice(NS.length) : null;
}

/* 옛 키를 읽어 새 키로 한 번 베껴 쓴다(옛 키는 지우지 않는다). */
function adoptLegacy(key, value) {
  try {
    if (localStorage.getItem(key) != null) return;
    localStorage.setItem(key, value);
    if (!localStorage.getItem(MIGRATED_AT_KEY)) localStorage.setItem(MIGRATED_AT_KEY, String(Date.now()));
  } catch { /* 저장을 못해도 이번에는 옛 값으로 열린다 */ }
}

export class BrowserStore {
  constructor() {
    this.cache = new Map();
    this.db = null;
    this.readyPromise = this._init();
  }

  async ready() { await this.readyPromise; }

  _open() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('no-idb')); return; }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
      };
      request.onerror = () => reject(request.error || new Error('idb-open'));
      request.onsuccess = () => resolve(request.result);
    });
  }

  async _init() {
    try {
      this.db = await this._open();
      const rows = await new Promise((resolve) => {
        const tx = this.db.transaction('kv', 'readonly');
        const req = tx.objectStore('kv').getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
      rows.forEach((row) => this.cache.set(row.k, row.v));
    } catch {
      this.db = null;
    }

    // 예전에 localStorage에 있던 자료를 그대로 이어받는다(이 앱 이름 · 옛 이름 모두).
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(NS)) continue;
        const value = localStorage.getItem(key);
        if (value == null) continue;
        this.cache.set(key, value);
        if (this.db) this._put(key, value);
      }
    } catch { /* 저장소를 못 읽어도 화면은 뜨게 */ }

    // 옛 이름(directory:…)으로 남아 있는 값을 새 이름으로 베껴 온다. 옛 값은 30일 동안 둔다.
    try {
      const pairs = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(LEGACY_NS)) continue;
        const next = NS + key.slice(LEGACY_NS.length);
        const value = localStorage.getItem(key);
        if (value == null) continue;
        if (localStorage.getItem(next) == null) { adoptLegacy(next, value); pairs.push([next, value]); }
      }
      pairs.forEach((pair) => {
        this.cache.set(pair[0], pair[1]);
        if (this.db) this._put(pair[0], pair[1]);
      });
    } catch { /* 무시 */ }
  }

  _put(key, value) {
    if (!this.db) return;
    try {
      const tx = this.db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put({ k: key, v: value });
    } catch { /* 무시 */ }
  }

  _del(key) {
    if (!this.db) return;
    try {
      const tx = this.db.transaction('kv', 'readwrite');
      tx.objectStore('kv').delete(key);
    } catch { /* 무시 */ }
  }

  getItem(key) {
    if (this.cache.has(key)) return this.cache.get(key);
    /* 새 이름에 없으면 옛 이름(directory:…)에서 한 번 찾아 새 이름으로 베낀다. */
    const old = legacyNameOf(key);
    if (old) {
      try {
        const v = localStorage.getItem(old);
        if (v != null) {
          adoptLegacy(key, v);
          this.cache.set(key, v);
          this._put(key, v);
          return v;
        }
      } catch { /* 무시 */ }
    }
    return null;
  }

  setItem(key, value) {
    const text = String(value);
    this.cache.set(key, text);
    this._put(key, text);
    try {
      if (text.length <= MIRROR_LIMIT) localStorage.setItem(key, text);
      else localStorage.removeItem(key);
    } catch { /* localStorage가 차도 IndexedDB에 남아 있다 */ }
  }

  removeItem(key) {
    this.cache.delete(key);
    this._del(key);
    try { localStorage.removeItem(key); } catch { /* 무시 */ }
  }

  key(index) { return Array.from(this.cache.keys())[index] || null; }
  get length() { return this.cache.size; }
}

/* ── localStorage 어댑터 ──────────────────────────── */

export class LocalStorageAdapter {
  constructor(storage = null) {
    this.storage = storage || (typeof indexedDB !== 'undefined' ? new BrowserStore() : window.localStorage);
    this._files = new Map();
  }

  /** IndexedDB 준비가 끝날 때까지 기다린다. */
  async ready() {
    if (this.storage && typeof this.storage.ready === 'function') await this.storage.ready();
  }

  /** 노회별 자료 파일 — 유효한 코드가 확인된 뒤에만 요청한다. */
  async _tenantFile(orgId) {
    if (this._files.has(orgId)) return this._files.get(orgId);
    let file = null;
    try {
      const res = await fetch(new URL(`data/orgs/${orgId}.json`, APP_BASE), { cache: 'no-cache' });
      if (res.ok) file = await res.json();
    } catch {
      file = null;
    }
    this._files.set(orgId, file);
    return file;
  }

  /**
   * 노회 코드를 확인하고 그 노회의 자료를 읽는다.
   * 코드가 틀리면 파일 이름이 달라져 404가 나므로, 회원 자료가 내려가지 않는다.
   */
  async resolveCode(code) {
    const orgId = await orgIdForCode(code);
    if (!orgId) return null;
    const file = await this._tenantFile(orgId);
    if (!file || !file.org) return null;
    if (file.orgId && file.orgId !== orgId) return null; // 다른 노회 파일이면 거부
    const members = (file.members || []).filter((m) => m && m.tenantId === orgId);
    return { orgId, org: { ...file.org, ...this._orgOverrides(orgId) }, members };
  }

  async getOrg(orgId) {
    if (!isValidTenantId(orgId)) return null;
    const file = await this._tenantFile(orgId);
    if (!file || !file.org) return null;
    return { ...file.org, ...this._orgOverrides(orgId) };
  }

  /** 관리자가 화면에서 바꾼 명칭·로고 등 — 자료 파일은 두고 이 기기에만 덧씌운다. */
  _orgOverrides(orgId) {
    return this._readJSON(KEYS.orgInfo(orgId), {}) || {};
  }

  async saveOrg(orgId, patch) {
    this._assertTenant(orgId);
    const next = { ...this._orgOverrides(orgId), ...(patch || {}) };
    Object.keys(next).forEach((k) => {
      if (next[k] === '' || next[k] == null) delete next[k];
    });
    if (Object.keys(next).length) this._writeJSON(KEYS.orgInfo(orgId), next);
    else this.storage.removeItem(KEYS.orgInfo(orgId));
    return this.getOrg(orgId);
  }

  async resetOrg(orgId) {
    this._assertTenant(orgId);
    this.storage.removeItem(KEYS.orgInfo(orgId));
    return this.getOrg(orgId);
  }

  /* 회원 명단 */
  _readJSON(key, fallback) {
    try {
      const raw = this.storage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  _writeJSON(key, value) {
    try {
      this.storage.setItem(key, JSON.stringify(value));
    } catch (err) {
      if (err && (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014)) {
        throw new Error('이 기기의 저장 공간이 부족합니다. 사진이 큰 항목을 줄이거나 백업 뒤 오래된 사진을 정리해 주세요.');
      }
      throw err;
    }
  }

  /**
   * 자료 파일이 바뀌었으면 이 기기의 명단을 새 파일 내용으로 바꾼다(회원 기기용).
   * 관리자 계정이 있는 기기에서는 부르지 않는다 — 관리자가 고친 내용을 덮지 않게 한다.
   */
  async refreshFromFile(orgId) {
    this._assertTenant(orgId);
    const file = await this._tenantFile(orgId);
    if (!file) return null;
    const fileMembers = (file.members || []).filter((m) => m && m.tenantId === orgId);
    const stamp = `${fileMembers.length}:${fileMembers.reduce((sum, m) => sum + (Number(m.updatedAt) || 0), 0)}`;
    const meta = this._readJSON(KEYS.meta(orgId), null);
    if (meta && meta.stamp === stamp) return null;
    this._writeJSON(KEYS.members(orgId), fileMembers.map((m) => ({ ...m })));
    this._writeJSON(KEYS.churches(orgId), (file.churches || []).map((c) => ({ ...c })));
    this._writeJSON(KEYS.meta(orgId), {
      updatedAt: new Date().toISOString(),
      source: 'file',
      count: fileMembers.length,
      stamp
    });
    return fileMembers;
  }

  async listMembers(orgId) {
    this._assertTenant(orgId);
    const key = KEYS.members(orgId);
    const local = this._readJSON(key, null);
    if (Array.isArray(local)) {
      return local.filter((m) => m && m.tenantId === orgId);
    }

    // 이 기기에 저장된 것이 없으면 그 노회 파일에서 처음 한 번만 담는다.
    const file = await this._tenantFile(orgId);
    const seed = ((file && file.members) || [])
      .filter((m) => m && m.tenantId === orgId)
      .map((m) => ({ ...m }));
    this._writeJSON(key, seed);
    if (!this.storage.getItem(KEYS.meta(orgId))) {
      this._writeJSON(KEYS.meta(orgId), {
        updatedAt: new Date().toISOString(),
        source: 'file',
        count: seed.length,
        stamp: `${seed.length}:${seed.reduce((sum, m) => sum + (Number(m.updatedAt) || 0), 0)}`
      });
    }
    return seed;
  }

  async getMember(orgId, id) {
    const all = await this.listMembers(orgId);
    return all.find((m) => m.id === id) || null;
  }

  async upsertMember(orgId, member) {
    this._assertTenant(orgId);
    const all = await this.listMembers(orgId);
    const stamped = { ...member, tenantId: orgId };
    const index = all.findIndex((m) => m.id === stamped.id);
    if (index === -1) all.push(stamped);
    else all[index] = stamped;
    this._commit(orgId, all);
    return stamped;
  }

  async deleteMember(orgId, id) {
    this._assertTenant(orgId);
    const all = (await this.listMembers(orgId)).filter((m) => m.id !== id);
    this._commit(orgId, all);
  }

  async replaceMembers(orgId, members) {
    this._assertTenant(orgId);
    const stamped = (members || []).map((m) => ({ ...m, tenantId: orgId }));
    this._commit(orgId, stamped);
    return stamped;
  }

  /* 교회 */
  async listChurches(orgId) {
    this._assertTenant(orgId);
    const local = this._readJSON(KEYS.churches(orgId), null);
    if (Array.isArray(local)) return local;
    const file = await this._tenantFile(orgId);
    const seed = ((file && file.churches) || []).map((c) => ({ ...c }));
    this._writeJSON(KEYS.churches(orgId), seed);
    return seed;
  }

  async upsertChurch(orgId, church) {
    this._assertTenant(orgId);
    const all = await this.listChurches(orgId);
    const index = all.findIndex((c) => c.id === church.id);
    if (index === -1) all.push(church);
    else all[index] = church;
    this._writeJSON(KEYS.churches(orgId), all);
    return church;
  }

  async deleteChurch(orgId, id) {
    this._assertTenant(orgId);
    const all = (await this.listChurches(orgId)).filter((c) => c.id !== id);
    this._writeJSON(KEYS.churches(orgId), all);
  }

  async replaceChurches(orgId, churches) {
    this._assertTenant(orgId);
    const list = (churches || []).map((c) => ({ ...c }));
    this._writeJSON(KEYS.churches(orgId), list);
    return list;
  }

  /** 전체 자료 삭제 — 인명과 교회를 비운다. 관리자 계정과 기본 설정은 남긴다. */
  async clearAll(orgId) {
    this._assertTenant(orgId);
    this._writeJSON(KEYS.members(orgId), []);
    this._writeJSON(KEYS.churches(orgId), []);
    this._writeJSON(KEYS.meta(orgId), {
      updatedAt: new Date().toISOString(),
      source: 'local',
      count: 0
    });
  }

  /** 백업 복원 — 인명과 교회를 통째로 바꾼다. */
  async restore(orgId, { members = [], churches = [] } = {}) {
    this._assertTenant(orgId);
    const stamped = members.map((m) => ({ ...m, tenantId: orgId }));
    this._writeJSON(KEYS.members(orgId), stamped);
    this._writeJSON(KEYS.churches(orgId), churches.map((c) => ({ ...c })));
    this._writeJSON(KEYS.meta(orgId), {
      updatedAt: new Date().toISOString(),
      source: 'restore',
      count: stamped.length
    });
    return stamped;
  }

  async resetMembers(orgId) {
    this._assertTenant(orgId);
    this.storage.removeItem(KEYS.members(orgId));
    this.storage.removeItem(KEYS.meta(orgId));
    return this.listMembers(orgId);
  }

  _commit(orgId, members) {
    this._writeJSON(KEYS.members(orgId), members);
    this._writeJSON(KEYS.meta(orgId), {
      updatedAt: new Date().toISOString(),
      source: 'local',
      count: members.length
    });
  }

  async getMeta(orgId) {
    return (
      this._readJSON(KEYS.meta(orgId), null) || { updatedAt: null, source: 'file', count: 0 }
    );
  }

  /** 이 기기에 저장된 값이 아니라 자료 파일의 원래 값을 읽는다(되돌리기·비교용). */
  async fileOrg(orgId) {
    const file = await this._tenantFile(orgId);
    return file ? { org: file.org, members: file.members || [], churches: file.churches || [] } : null;
  }

  async setMeta(orgId, meta) {
    this._writeJSON(KEYS.meta(orgId), meta);
  }

  /* 관리자 계정·세션 */
  async getCredential(orgId) {
    return this._readJSON(KEYS.credential(orgId), null);
  }

  async saveCredential(orgId, credential) {
    this._assertTenant(orgId);
    this._writeJSON(KEYS.credential(orgId), credential);
  }

  async getSession(orgId) {
    const session = this._readJSON(KEYS.session(orgId), null);
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() < Date.now()) {
      this.storage.removeItem(KEYS.session(orgId));
      return null;
    }
    return session;
  }

  async setSession(orgId, session) {
    this._writeJSON(KEYS.session(orgId), session);
  }

  async clearSession(orgId) {
    this.storage.removeItem(KEYS.session(orgId));
  }

  /* 노회 코드 기억(이 기기에서만) */
  savedOrgCode() {
    return this.storage.getItem(ORG_KEY) || '';
  }

  rememberOrg(code) {
    if (isValidTenantId(code)) this.storage.setItem(ORG_KEY, code);
  }

  forgetOrg() {
    this.storage.removeItem(ORG_KEY);
  }

  _assertTenant(orgId) {
    if (!isValidTenantId(orgId)) throw new Error('노회 id가 올바르지 않습니다.');
  }
}

/* ── 오프라인 단일 파일(시드) ───────────────────────
 * 회원에게 보내는 단일 HTML 안에는 `window.__DIRECTORY_SEED__`(조직·명단·교회)가
 * 들어 있다. 그 값이 있으면 자료 파일을 요청하지 않고 그 자료로만 화면을 그린다.
 * 관리자 자격증명·세션은 넣지 않으므로 관리자 화면은 열리지 않는다(읽기 전용).
 */

export class SeedStorage {
  constructor(seed) {
    this.seed = seed || {};
    this.orgId = this.seed.orgId || 'offline-directory';
    this.mem = new Map();
  }

  _k(suffix) { return `gd_offline_${this.orgId}_${suffix}`; }

  _get(suffix, fallback = null) {
    const key = this._k(suffix);
    if (this.mem.has(key)) return this.mem.get(key);
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const val = JSON.parse(raw);
        this.mem.set(key, val);
        return val;
      }
    } catch (_) {}
    return fallback;
  }

  _set(suffix, val) {
    const key = this._k(suffix);
    this.mem.set(key, val);
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
    return val;
  }

  _del(suffix) {
    const key = this._k(suffix);
    this.mem.delete(key);
    try { localStorage.removeItem(key); } catch (_) {}
  }

  async ready() { /* 준비할 것이 없다 */ }

  async resolveCode() {
    return {
      orgId: this.orgId,
      org: await this.getOrg(),
      members: await this.listMembers()
    };
  }

  async getOrg() {
    return { ...(this._get('org', null) || this.seed.org || {}) };
  }

  async saveOrg(orgId, patch) {
    const cur = await this.getOrg();
    const next = { ...cur, ...patch };
    this._set('org', next);
    return next;
  }

  async resetOrg() {
    this._del('org');
    return { ...(this.seed.org || {}) };
  }

  async listMembers() {
    const saved = this._get('members', null);
    return (saved || this.seed.members || []).slice();
  }

  async getMember(orgId, id) {
    const list = await this.listMembers();
    return list.find((m) => m.id === id) || null;
  }

  async upsertMember(orgId, member) {
    const list = await this.listMembers();
    const idx = list.findIndex((m) => m.id === member.id);
    if (idx >= 0) list[idx] = member;
    else list.push(member);
    this._set('members', list);
    return member;
  }

  async deleteMember(orgId, id) {
    const list = (await this.listMembers()).filter((m) => m.id !== id);
    this._set('members', list);
  }

  async replaceMembers(orgId, members) {
    this._set('members', (members || []).slice());
  }

  async listChurches() {
    const saved = this._get('churches', null);
    return (saved || this.seed.churches || []).slice();
  }

  async upsertChurch(orgId, church) {
    const list = await this.listChurches();
    const idx = list.findIndex((c) => c.id === church.id);
    if (idx >= 0) list[idx] = church;
    else list.push(church);
    this._set('churches', list);
    return church;
  }

  async deleteChurch(orgId, id) {
    const list = (await this.listChurches()).filter((c) => c.id !== id);
    this._set('churches', list);
  }

  async replaceChurches(orgId, churches) {
    this._set('churches', (churches || []).slice());
  }

  async clearAll() {
    this._set('members', []);
    this._set('churches', []);
  }

  async restore(orgId, { members = [], churches = [] } = {}) {
    this._set('members', members.slice());
    this._set('churches', churches.slice());
  }

  async resetMembers() {
    this._del('members');
    this._del('churches');
  }

  async getMeta() {
    const members = await this.listMembers();
    const meta = this._get('meta', null);
    return {
      updatedAt: (meta && meta.updatedAt) || this.seed.updatedAt || null,
      source: 'offline',
      count: members.length,
      stamp: `${members.length}:${members.reduce((sum, m) => sum + (Number(m.updatedAt) || 0), 0)}`
    };
  }

  async setMeta(orgId, meta) {
    this._set('meta', meta);
  }

  async getCredential() {
    return this._get('cred', null);
  }

  async saveCredential(orgId, credential) {
    this._set('cred', credential);
  }

  async getSession() {
    const ses = this._get('session', null);
    if (!ses || !ses.expiresAt) return null;
    if (new Date(ses.expiresAt).getTime() <= Date.now()) {
      this._del('session');
      return null;
    }
    return ses;
  }

  async setSession(orgId, session) {
    this._set('session', session);
  }

  async clearSession() {
    this._del('session');
  }

  async refreshFromFile() { return null; }

  async fileOrg() {
    return {
      org: this.seed.org || null,
      members: this.seed.members || [],
      churches: this.seed.churches || []
    };
  }

  savedOrgCode() { return this.orgId; }
  rememberOrg() {}
  forgetOrg() {}
}

/* ── 어댑터 교체 지점 ─────────────────────────────── */

let adapter = null;

export function setAdapter(next) {
  adapter = next;
}

export function storage() {
  if (!adapter) {
    const seed = typeof window !== 'undefined' ? window.__DIRECTORY_SEED__ : null;
    adapter = seed ? new SeedStorage(seed) : new LocalStorageAdapter();
  }
  return adapter;
}

export function newSession(adminId) {
  const now = new Date();
  return {
    id: adminId,
    issuedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SESSION_HOURS * 3600 * 1000).toISOString()
  };
}

/* ── 옛 이름(directory:…) 정리 ─────────────────────────
 * 옛 주소(/dongno/, /Church/directory/)를 완전히 내린 뒤에만 부른다.
 * 그전에는 옛 키가 남아 있어야 옛 주소로 열어도 자료가 그대로 보인다.
 *  */
export function purgeLegacyKeys() {
  try {
    const drop = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(LEGACY_NS)) drop.push(key);
    }
    drop.forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem(MIGRATED_AT_KEY);
    return drop.length;
  } catch { return 0; }
}
