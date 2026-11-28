/**
 * util.js — 화면 공통 도구.
 */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

export function debounce(fn, wait = 140) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

let toastTimer = null;
export function toast(message, ms = 2200) {
  const node = $('#toast');
  if (!node) return;
  node.textContent = message;
  node.hidden = false;
  requestAnimationFrame(() => node.classList.add('is-on'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.classList.remove('is-on');
    setTimeout(() => { node.hidden = true; }, 220);
  }, ms);
}

/** 확인 창 — Promise<boolean> */
export function confirmDialog({ title = '확인', message = '', okLabel = '확인', cancelLabel = '취소', danger = true } = {}) {
  const layer = $('#confirm-layer');
  const ok = $('#confirm-ok');
  const cancel = $('#confirm-cancel');
  $('#confirm-title').textContent = title;
  $('#confirm-message').textContent = message;
  ok.textContent = okLabel;
  cancel.textContent = cancelLabel;
  ok.className = danger ? 'btn-danger' : 'btn-primary';
  layer.hidden = false;
  ok.focus();

  return new Promise((resolve) => {
    const done = (result) => {
      layer.hidden = true;
      ok.removeEventListener('click', onOk);
      cancel.removeEventListener('click', onCancel);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    };
    const onOk = () => done(true);
    const onCancel = () => done(false);
    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    ok.addEventListener('click', onOk);
    cancel.addEventListener('click', onCancel);
    document.addEventListener('keydown', onKey);
  });
}

export function telHref(number) {
  const digits = String(number || '').replace(/[^0-9+]/g, '');
  return digits ? `tel:${digits}` : '';
}

export function smsHref(number) {
  const digits = String(number || '').replace(/[^0-9+]/g, '');
  return digits ? `sms:${digits}` : '';
}

export function formatDateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function formatDate(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}.${m[2]}.${m[3]}`;
  return raw;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }
}

/** 새 회원 id — 노회 코드로 시작해 다른 노회와 겹치지 않게 한다. */
export function makeId(tenantId) {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${tenantId}-${stamp}${rand}`;
}

export function lockScroll(on) {
  document.body.style.overflow = on ? 'hidden' : '';
}

/** 열린 레이어(시트)를 Esc로 닫기 */
export function onEscape(handler) {
  const listener = (e) => { if (e.key === 'Escape') handler(); };
  document.addEventListener('keydown', listener);
  return () => document.removeEventListener('keydown', listener);
}
