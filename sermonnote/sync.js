/* 설교 노트 — 기기 간 동기화 (2026-12-31)
   폰·태블릿·데스크 PC 의 이 앱(localStorage, 'sn.' 로 시작하는 키)을 파이어베이스 Firestore 에
   함께 담아 어느 기기에서 바뀐 것이든 다른 기기에도 이어지게 한다.

   - 무료 요금제(Spark) 안에서만. 익명 토큰(로그인 없음).
   - 규칙상 열려 있는 자리 `history/{문서}/photos/{문서}` 를 빌려 쓴다(목회일지 journal-sync.js 와 같은 방식).
       history/_sermon_note_pwa/photos/{키}  →  키 하나가 문서 하나 (v: 값, t: 바뀐 때, del: 지움 표시)
   - 앱이 먼저(이 기기 저장). 인터넷이 없어도 그대로 열리고, 돌아오면 맞춘다.
   - 충돌은 나중에 바뀐 쪽이 이긴다(lt 시각 vs 서버 t).
*/
(function(){
'use strict';

var CFG = { apiKey:'AIzaSyCU9y3nMvRrQac-U0BF2F3m2gYlm2EcneA', projectId:'gv-church-history' };
var DOCS = 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId + '/databases/(default)/documents/';
var COL = DOCS + 'history/_sermon_note_pwa/photos';
var SIGNUP = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + CFG.apiKey;
var REFRESH = 'https://securetoken.googleapis.com/v1/token?key=' + CFG.apiKey;
var PREFIX = 'sn.';
var SK = 'sn.sync.v1';            /* 이 파일의 상태(토큰·맞춘 표시) — 동기화하지 않는다 */
var POLL_MS = 20000;
var WATCH_MS = 2500;
var MAX_VAL = 400000;

var mem = { running:false, again:false, last:'', at:0, applying:false, timer:null };

function now(){ return Date.now(); }
function hash(s){
  var h = 5381, i; s = String(s == null ? '' : s);
  for(i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36) + '.' + s.length.toString(36);
}
function state(){
  var o = {};
  try{ o = JSON.parse(localStorage.getItem(SK) || '{}') || {}; }catch(e){ o = {}; }
  if(!o.base) o.base = {};
  if(!o.lt) o.lt = {};
  if(!o.dev){ o.dev = 'd' + Math.random().toString(36).slice(2, 8) + now().toString(36).slice(-4); putState(o); }
  return o;
}
function putState(o){
  try{ var raw = JSON.stringify(o); mem.applying = true; localStorage.setItem(SK, raw); mem.applying = false; }catch(e){}
}
function docId(key){ return String(key).replace(/\//g, '%2F').slice(0, 300); }
function keyOfDoc(id){ try{ return decodeURIComponent(id); }catch(e){ return id; } }

/* ── 이 기기 저장이 바뀌면 그 시각을 적어 둔다 ────────────────── */
(function(){
  var si = localStorage.setItem, ri = localStorage.removeItem;
  localStorage.setItem = function(k, v){
    si.call(localStorage, k, v);
    if(mem.applying) return;
    if(String(k).indexOf(PREFIX) === 0 && String(k).indexOf('sn.sync.') !== 0){
      var o = state(); o.lt[k] = now(); putState(o);
    }
  };
  localStorage.removeItem = function(k){
    ri.call(localStorage, k);
    if(mem.applying) return;
    if(String(k).indexOf(PREFIX) === 0 && String(k).indexOf('sn.sync.') !== 0){
      var o = state(); o.lt[k] = now(); putState(o);
    }
  };
})();

function localMap(){
  var m = {}, i, k;
  for(i = 0; i < localStorage.length; i++){
    k = localStorage.key(i);
    if(String(k).indexOf(PREFIX) === 0 && String(k).indexOf('sn.sync.') !== 0) m[k] = localStorage.getItem(k);
  }
  return m;
}

/* ── 익명 토큰 ─────────────────────────────────────────── */
function token(){
  var s = state();
  if(s.tok && s.exp && s.exp - now() > 90000) return Promise.resolve(s.tok);
  if(s.rtok){
    return fetch(REFRESH, { method:'POST', headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ grant_type:'refresh_token', refresh_token: s.rtok }) })
      .then(function(r){ return r.ok ? r.json() : Promise.reject(new Error('refresh ' + r.status)); })
      .then(function(j){
        var o = state(); o.tok = j.id_token; o.rtok = j.refresh_token;
        o.exp = now() + Number(j.expires_in || 3600) * 1000; putState(o); return o.tok;
      })
      .catch(function(){ return signup(); });
  }
  return signup();
}
function signup(){
  return fetch(SIGNUP, { method:'POST', headers:{ 'Content-Type':'application/json' },
    body: JSON.stringify({ returnSecureToken:true }) })
    .then(function(r){ return r.ok ? r.json() : Promise.reject(new Error('signup ' + r.status)); })
    .then(function(j){
      var o = state(); o.tok = j.idToken; o.rtok = j.refreshToken;
      o.exp = now() + Number(j.expiresIn || 3600) * 1000; putState(o); return o.tok;
    });
}
function api(url, opt, again){
  return token().then(function(t){
    opt = opt || {};
    opt.headers = opt.headers || {};
    opt.headers['Authorization'] = 'Bearer ' + t;
    if(opt.body) opt.headers['Content-Type'] = 'application/json';
    return fetch(url, opt).then(function(r){
      if(r.status === 401 && !again){
        var o = state(); delete o.tok; putState(o);
        return api(url, opt, true);
      }
      if(!r.ok) return r.text().then(function(tx){
        var e = new Error('http ' + r.status + ' ' + String(tx).slice(0, 160));
        e.status = r.status; throw e;
      });
      return r.json();
    });
  });
}

/* ── 서버 읽기 ─────────────────────────────────────────── */
function pull(){
  var out = {}, seen = 0;
  function page(tok){
    var u = COL + '?pageSize=300&mask.fieldPaths=v&mask.fieldPaths=t&mask.fieldPaths=del' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '');
    return api(u).then(function(j){
      (j.documents || []).forEach(function(d){
        var id = keyOfDoc(String(d.name || '').split('/').pop());
        var f = d.fields || {};
        var v = (f.v && 'stringValue' in f.v) ? f.v.stringValue : '';
        var t = (f.t && f.t.integerValue) ? Number(f.t.integerValue) : 0;
        var del = !!(f.del && f.del.booleanValue);
        out[id] = { v: v, t: t, del: del };
        seen++;
      });
      if(j.nextPageToken) return page(j.nextPageToken);
    });
  }
  return page(null).then(function(){ return out; });
}
function push(key, val, del){
  var id = docId(key);
  var url = COL + '/' + encodeURIComponent(id) + '?updateMask.fieldPaths=v&updateMask.fieldPaths=t&updateMask.fieldPaths=del';
  var body = JSON.stringify({ fields: {
    v: { stringValue: del ? '' : String(val == null ? '' : val) },
    t: { integerValue: String(now()) },
    del: { booleanValue: !!del }
  }});
  return api(url, { method:'PATCH', body: body });
}

/* ── 한 번 맞추기 ─────────────────────────────────────── */
function syncOnce(){
  if(mem.running){ mem.again = true; return Promise.resolve(); }
  mem.running = true;
  var st = state();
  var L = localMap();
  var R = {};
  var changed = 0;
  return pull().then(function(rem){
    R = rem;
    var keys = {}, k;
    for(k in L) keys[k] = 1;
    for(k in R) keys[k] = 1;
    var jobs = [];
    Object.keys(keys).forEach(function(k){
      var lv = Object.prototype.hasOwnProperty.call(L, k) ? L[k] : null;
      var r = R[k] || null;
      var lh = hash(lv), bh = st.base[k] || null;
      var rh = r ? hash(r.del ? null : r.v) : null;
      var localDirty = lh !== bh;
      var remoteDiff = r && rh !== bh;
      if(r && r.t && (st.lt[k] || 0) > r.t) remoteDiff = false;    /* 이 기기 것이 더 새롭다 */
      if(localDirty && !remoteDiff){
        if(lv === null) jobs.push(push(k, '', true).then(function(){ st.base[k] = hash(null); st.lt[k] = 0; changed++; }));
        else if(String(lv).length > MAX_VAL) { st.base[k] = lh; }
        else jobs.push(push(k, lv, false).then(function(){ st.base[k] = hash(lv); st.lt[k] = 0; changed++; }));
      } else if(remoteDiff && !localDirty){
        applyRemote(k, r);
        st.base[k] = rh; changed++;
      } else if(localDirty && remoteDiff){
        if((st.lt[k] || 0) > (r.t || 0)){
          if(lv === null) jobs.push(push(k, '', true).then(function(){ st.base[k] = hash(null); st.lt[k] = 0; changed++; }));
          else if(String(lv).length <= MAX_VAL) jobs.push(push(k, lv, false).then(function(){ st.base[k] = hash(lv); st.lt[k] = 0; changed++; }));
        } else {
          applyRemote(k, r); st.base[k] = rh; st.lt[k] = 0; changed++;
        }
      } else {
        /* 이미 같다 — base 기록만 맞춘다 */
        if(bh !== lh) st.base[k] = lh;
      }
    });
    return Promise.all(jobs);
  }).then(function(){
    putState(st);
    mem.last = 'ok'; mem.at = now();
    if(changed) notify(changed);
    mem.running = false;
    if(mem.again){ mem.again = false; return syncOnce(); }
  }).catch(function(e){
    mem.last = 'off ' + (e && e.message ? e.message : '');
    mem.running = false;
  });
}

function applyRemote(key, r){
  mem.applying = true;
  try{
    if(r.del) localStorage.removeItem(key);
    else localStorage.setItem(key, r.v);
  }catch(e){}
  mem.applying = false;
}
function notify(n){
  try{ window.dispatchEvent(new CustomEvent('sn-sync', { detail:{ changed:n } })); }catch(e){}
}

function start(){
  syncOnce();
  setInterval(function(){ syncOnce(); }, POLL_MS);
  setInterval(function(){
    var st = state(), L = localMap(), k, dirty = false;
    /* 바뀐 것이 있으면 다음 폴링을 기다리지 않고 올린다 */
    for(k in L){ if(st.base[k] !== hash(L[k])){ dirty = true; break; } }
    if(!dirty) for(k in st.base){ if(!Object.prototype.hasOwnProperty.call(L, k) && st.base[k] !== hash(null)){ dirty = true; break; } }
    if(dirty && mem.last === 'ok') syncOnce();
  }, WATCH_MS);
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) syncOnce(); });
  window.addEventListener('pageshow', function(){ syncOnce(); });
  window.addEventListener('online', function(){ syncOnce(); });
}

window.__snSync = { sync: syncOnce, status: function(){ return { last: mem.last, at: mem.at }; } };
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
