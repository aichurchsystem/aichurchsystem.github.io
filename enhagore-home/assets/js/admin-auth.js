/* 목회 스토어 — 관리자 입구 공용 (2026-12-23)
   ────────────────────────────────────────────────────────────────
   · 관리자 비밀번호(마스터키, 대소문자 무시 · 초기 0000)는 이제 **서버**가 확인합니다.
     공개 JS 에는 비밀번호 문자열을 두지 않습니다.
   · 서버(adminLogin)가 12시간짜리 세션 토큰을 주고, 그 토큰을 localStorage
     `mj_adm_session` 에만 남겨 admin API 호출의 key 로 씁니다.
   · 기존 32자리 서버 키(`mj_adm_key`)가 이 기기에 있으면 그대로 함께 받아 줍니다.
   ──────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var SESSION_STORE = 'mj_adm_session';
  var KEY_STORE = 'mj_adm_key';
  var API_STORE = 'mj_api';

  function read(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function write(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function erase(k) { try { localStorage.removeItem(k); } catch (e) {} }

  function endpoint() {
    return (window.MJ_STORE && window.MJ_STORE.verifyEndpoint) || read(API_STORE) || '';
  }
  function session() { return read(SESSION_STORE) || ''; }
  function key() { return read(KEY_STORE) || session() || ''; }
  function clear() { erase(SESSION_STORE); }

  function login(pw, ep) {
    var url = ep || endpoint();
    if (!url) return Promise.reject({ code: 'no_endpoint', message: '웹앱 주소가 아직 연결되지 않았습니다.' });
    var pass = String(pw == null ? '' : pw).trim();
    if (!pass) return Promise.reject({ code: 'pw', message: '비밀번호를 넣어 주세요.' });
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'adminLogin', pw: pass })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (res && res.ok && res.session) {
        write(SESSION_STORE, res.session);
        return res;
      }
      throw (res && res.message) ? res : { code: 'pw', message: '비밀번호가 맞지 않습니다.' };
    });
  }

  window.MJAdmin = {
    login: login, key: key, session: session, clear: clear,
    read: read, write: write, erase: erase, endpoint: endpoint
  };
})();
