/* 녹음 — 설교 노트 · 상담 기록 (2026-11-29 목사님 지시)
   ─ 브라우저 MediaRecorder 로 기기 안에서만 녹음한다. 서버로 보내지 않는다.
   ─ 오디오 본체는 IndexedDB(Blob)에 두고, 앱 데이터(App.D.recs)에는 제목·날짜·길이·연결 id 만 남긴다.
     그래서 백업 JSON 이 커지지 않는다.
   ─ 녹음 중에는 1초마다 조각을 IndexedDB 에 따로 쌓아 둔다 — 앱이 닫혀도 들은 데까지 남는다.
   ─ 백업·녹음 파일은 「드라이브로 보내기」로 폰의 공유 시트를 띄워 구글 드라이브 앱으로 보낼 수 있다.
     공유를 지원하지 않으면 파일 내려받기로 떨어진다. */
(function(){
'use strict';

var SN = window.SNOTE || {};
var SNC = window.SNCORE || {};
/* 설교 노트 본체(view-sermon-notes.js)가 내어 준 함수·자료 */
var esc = SNC.esc, sanitize = SNC.sanitize, uid = SNC.uid, today = SNC.today, ensure = SNC.ensure,
    findNote = SNC.findNote, hasBody = SNC.hasBody, noteSearchText = SNC.noteSearchText,
    audOfNote = SNC.audOfNote, tagsOfNote = SNC.tagsOfNote, minOf = SNC.minOf,
    chipPickHTML = SNC.chipPickHTML, seasonPickHTML = SNC.seasonPickHTML, placeOptions = SNC.placeOptions,
    seasonName = SNC.seasonName, parseRef = SNC.parseRef, refKey = SNC.refKey, versesOfRef = SNC.versesOfRef,
    kr2Of = SNC.kr2Of, kr2LineList = SNC.kr2LineList, kr2LineInfo = SNC.kr2LineInfo, dualHTML = SNC.dualHTML,
    noteRefs = SNC.noteRefs, loadKRV = SNC.loadKRV, queueSave = SNC.queueSave, saveSettings = SNC.saveSettings,
    askText = SNC.askText, ED = SNC.ED, RS = SNC.RS, CUR = SNC.CUR, BIBLE = SNC.BIBLE,
    CATS = SNC.CATS, SUBS = SNC.SUBS;


var REC = {};

var RDBNAME = 'mjRec', RDBVER = 1;
var _rdb = null;
function rdb(){
  return new Promise(function(res, rej){
    if(_rdb) return res(_rdb);
    if(!window.indexedDB) return rej(new Error('nodb'));
    var rq = indexedDB.open(RDBNAME, RDBVER);
    rq.onupgradeneeded = function(){
      var db = rq.result;
      if(!db.objectStoreNames.contains('recs')) db.createObjectStore('recs', {keyPath:'id'});
      if(!db.objectStoreNames.contains('chunks')) db.createObjectStore('chunks', {keyPath:'k'});
    };
    rq.onsuccess = function(){ _rdb = rq.result; res(_rdb) };
    rq.onerror = function(){ rej(rq.error || new Error('db')) };
  });
}
function tx(store, mode, fn){
  return rdb().then(function(db){
    return new Promise(function(res, rej){
      var t = db.transaction(store, mode);
      var os = t.objectStore(store);
      var out;
      try{ out = fn(os) }catch(e){ rej(e); return }
      t.oncomplete = function(){ res(out && out.result !== undefined ? out.result : out) };
      t.onerror = function(){ rej(t.error) };
      t.onabort = function(){ rej(t.error) };
    });
  });
}
function rq2p(rq){
  return new Promise(function(res, rej){ rq.onsuccess = function(){ res(rq.result) }; rq.onerror = function(){ rej(rq.error) } });
}

REC.put = function(rec){ return tx('recs', 'readwrite', function(os){ os.put(rec) }) };
REC.get = function(id){ return tx('recs', 'readonly', function(os){ return rq2p(os.get(id)) }) };
REC.all = function(){ return tx('recs', 'readonly', function(os){ return rq2p(os.getAll()) }) };
REC.remove = function(id){
  return tx('recs', 'readwrite', function(os){ os.delete(id) }).then(function(){
    return tx('chunks', 'readwrite', function(os){ os.delete(IDBKeyRange.bound(id + ':000000', id + ':999999')) });
  });
};
REC.list = function(kind, ownerId){
  return REC.all().then(function(all){
    return (all || []).filter(function(r){ return r && r.kind === kind && r.ownerId === ownerId })
      .sort(function(a, b){ return String(b.at || '').localeCompare(String(a.at || '')) });
  });
};
REC.count = function(kind, ownerId){
  return ((App.D && App.D.recs) || []).filter(function(r){ return r && r.kind === kind && r.ownerId === ownerId }).length;
};

/* App.D 쪽에는 목록만 — 백업 JSON 이 가벼워야 한다 */
function recEnsure(){
  var D = App.D;
  if(!Array.isArray(D.recs)) D.recs = [];
  return D.recs;
}
function recMeta(rec){
  var D = App.D, list = recEnsure();
  var m = {id:rec.id, kind:rec.kind, ownerId:rec.ownerId, title:rec.title, date:rec.date,
           dur:rec.dur || 0, mime:rec.mime || '', size:rec.size || 0, at:rec.at || new Date().toISOString()};
  var i = -1;
  for(var k = 0; k < list.length; k++){ if(list[k] && list[k].id === rec.id) i = k }
  if(i >= 0) list[i] = m; else list.push(m);
  try{ App.save() }catch(e){}
  return m;
}
function recMetaDrop(id){
  App.D.recs = ((App.D.recs) || []).filter(function(r){ return r && r.id !== id });
  try{ App.save() }catch(e){}
}

/* ── 시간·이름 ─────────────────────────────────────────────── */
function recClock(sec){
  sec = Math.max(0, Math.round(sec || 0));
  var m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function recNow(){
  var d = new Date();
  return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
}
function recAutoTitle(label){
  var d = new Date();
  var dt = App.fmtDate(App.todayKey(d)) + ' ' + recNow();
  return label ? dt + ' · ' + label : dt + ' · 녹음';
}
function recExt(mime){
  return /mp4|m4a|aac/i.test(mime || '') ? 'm4a' : (/ogg/i.test(mime || '') ? 'ogg' : 'webm');
}
function recSize(n){
  n = n || 0;
  if(n >= 1048576) return (n / 1048576).toFixed(1) + 'MB';
  if(n >= 1024) return Math.round(n / 1024) + 'KB';
  return n + 'B';
}
REC.clock = recClock;

/* ── 파일로 보내기 — 공유 시트(드라이브) → 안 되면 내려받기 ── */
REC.shareFile = function(blob, name, opt){
  opt = opt || {};
  return new Promise(function(res){
    var shared = false;
    try{
      if(navigator.canShare && window.File){
        var f = new File([blob], name, {type: blob.type || 'application/octet-stream'});
        if(navigator.canShare({files:[f]})){
          shared = true;
          navigator.share({files:[f], title:opt.title || name}).then(function(){ res('shared') }, function(err){
            if(err && err.name === 'AbortError'){ res('cancel') }
            else REC.downloadBlob(blob, name).then(function(){ res('downloaded') });
          });
          return;
        }
      }
    }catch(e){}
    if(!shared) REC.downloadBlob(blob, name).then(function(){ res('downloaded') });
  });
};
REC.downloadBlob = function(blob, name){
  return new Promise(function(res){
    try{
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function(){ try{ URL.revokeObjectURL(url); a.remove() }catch(e){} res(true) }, 1200);
    }catch(e){ res(false) }
  });
};
/* 목록을 그릴 때 받아 둔 녹음이 있으면 그대로 쓴다 — 공유 시트는 누른 즉시 열려야 한다 */
REC.getCached = function(id){
  if(RC.byId && RC.byId[id]) return Promise.resolve(RC.byId[id]);
  return REC.get(id);
};
REC.send = function(id){
  return REC.getCached(id).then(function(rec){
    if(!rec || !rec.blob){ App.toast('녹음 파일을 찾지 못했습니다'); return }
    var name = (rec.title || '녹음').replace(/[\\\/:*?"<>|]/g, ' ') + '.' + recExt(rec.mime);
    return REC.shareFile(rec.blob, name, {title:rec.title}).then(function(how){
      App.toast(how === 'shared' ? '공유 시트로 보냈습니다' : (how === 'cancel' ? '보내기를 취소했습니다' : '파일로 내려받았습니다'));
    });
  }).catch(function(){ App.toast('보내지 못했습니다') });
};

/* ══════════════════════════════════════════════════════════
   녹음 화면
   ══════════════════════════════════════════════════════════ */
var RC = {
  kind:'snote', ownerId:'', label:'', theme:'dark',
  onClose:null, rec:null, media:null, stream:null, chunks:[], seq:0,
  rid:'', t0:0, el:0, dur:0, timer:0, paused:false, blobs:{}, audio:null, playing:'', wake:null,
  draftId:'', byId:{}
};

function recOv(){
  var el = document.getElementById('recOv');
  if(!el){
    el = document.createElement('div');
    el.id = 'recOv'; el.className = 'sn-ov rec-ov dark'; el.hidden = true;
    document.body.appendChild(el);
  }
  return el;
}

REC.open = function(kind, ownerId, opt){
  opt = opt || {};
  RC.kind = kind; RC.ownerId = String(ownerId || ''); RC.label = opt.label || '';
  RC.theme = opt.theme === 'light' ? 'light' : 'dark';
  RC.onClose = opt.onClose || null;
  var el = recOv();
  document.body.appendChild(el);
  el.className = 'sn-ov rec-ov ' + RC.theme;
  el.hidden = false;
  document.body.style.overflow = 'hidden';
  drawRec();
  /* 마이크를 미리 확인해 두어 「시작」을 눌렀을 때 곧바로 시작하게 */
  REC.list(RC.kind, RC.ownerId).then(function(list){
    if(!el.hidden) drawList(list);
  }).catch(function(){});
};

REC.close = function(){
  var el = document.getElementById('recOv');
  if(el){ el.hidden = true; el.innerHTML = '' }
  REC.stopPlay();
  try{ if(RC.wake && RC.wake.release) RC.wake.release() }catch(e){}
  RC.wake = null;
  document.body.style.overflow = '';
  if(RC.onClose){ try{ RC.onClose() }catch(e){} }
  RC.onClose = null;
};

function drawRec(){
  var el = recOv(); if(!el) return;
  var label = RC.kind === 'counsel' ? '상담 녹음' : '설교 녹음';
  el.innerHTML = ''
    + '<div class="rec-h">'
      + '<button class="snb-hb" type="button" data-action="rec-close">닫기</button>'
      + '<span class="tt">' + label + '</span>'
      + '<span class="who">' + esc(RC.label || '') + '</span>'
    + '</div>'
    + '<div class="rec-scroll">'
      + '<div class="rec-card" id="recCard">'
        + '<div class="rec-time" id="recTime">00:00</div>'
        + '<div class="rec-stat" id="recStat"><span class="dot"></span><span id="recStatTx">녹음 준비</span></div>'
        + '<div class="rec-btns" id="recBtns">'
          + '<button class="rec-b start" type="button" data-action="rec-start"><span class="rd"></span>녹음 시작</button>'
        + '</div>'
        + '<div class="rec-hint">기기 안에만 저장됩니다 · 화면이 잠기거나 앱을 벗어나면 끊길 수 있습니다. 중요한 녹음은 끝난 뒤 <b>드라이브로 보내기</b>로 내려받아 두세요.</div>'
      + '</div>'
      + '<div class="rec-h2">이곳의 녹음 <span id="recCnt">0</span></div>'
      + '<div class="rec-list" id="recList"><div class="rec-none">불러오는 중입니다…</div></div>'
      + '<div class="rec-foot">녹음 파일은 백업 파일에 들어가지 않습니다 — <b>드라이브로 보내기</b>로 기기에 보관하세요.</div>'
    + '</div>';
  REC.list(RC.kind, RC.ownerId).then(drawList).catch(function(){
    var box = document.getElementById('recList');
    if(box) box.innerHTML = '<div class="rec-none">녹음을 담을 곳을 열지 못했습니다 — 브라우저 설정에서 저장 공간을 확인해 주세요.</div>';
  });
}

function drawList(list){
  var box = document.getElementById('recList'); if(!box) return;
  list = (list || []).filter(function(r){ return r && r.id });
  var cnt = document.getElementById('recCnt');
  if(cnt) cnt.textContent = String(list.length);
  if(!list.length){
    box.innerHTML = '<div class="rec-none">아직 이곳에 남긴 녹음이 없습니다.<br>위의 <b>녹음 시작</b>을 누르면 바로 시작합니다.</div>';
    return;
  }
  list.forEach(function(r){ RC.byId[r.id] = r });
  box.innerHTML = list.map(function(r){
    var draft = r.status === 'draft';
    var nm = r.title || (draft ? '복구된 녹음 (이름 없음)' : '녹음');
    return '<div class="rec-row' + (draft ? ' draft' : '') + '" data-rid="' + r.id + '">'
      + '<button class="rec-p" type="button" data-action="rec-play" data-rid="' + r.id + '" aria-label="재생">▶</button>'
      + '<div class="rec-mid">'
        + '<div class="rec-nm">' + esc(nm) + (draft ? ' <i>복구</i>' : '') + '</div>'
        + '<div class="rec-seekw"><input class="rec-seek" type="range" min="0" max="1" step="0.1" value="0" data-rid="' + r.id + '"></div>'
        + '<div class="rec-sub"><span data-tt="' + r.id + '">0:00</span> / ' + recClock(r.dur) + ' · ' + esc(String(r.date || '').replace(/-/g, '.')) + ' · ' + recSize(r.size) + '</div>'
      + '</div>'
      + '<button class="rec-m" type="button" data-action="rec-menu" data-rid="' + r.id + '" aria-label="더보기">⋯</button>'
    + '</div>';
  }).join('');
  Array.prototype.forEach.call(box.querySelectorAll('.rec-seek'), function(inp){
    inp.addEventListener('input', function(){
      var id = inp.getAttribute('data-rid');
      var a = REC.audioEl(id);
      if(a && a.duration){ a.currentTime = (+inp.value || 0) };
    });
  });
}

/* ── 재생 ─────────────────────────────────────────────────── */
REC.audioEl = function(id){
  if(RC.audio && RC.playing === id) return RC.audio;
  REC.stopPlay();
  var a = document.getElementById('recAudio');
  if(!a){ a = document.createElement('audio'); a.id = 'recAudio'; a.style.display = 'none'; document.body.appendChild(a) }
  RC.audio = a; RC.playing = id;
  REC.getCached(id).then(function(r){
    if(!r || !r.blob) return;
    if(!RC.blobs[id]) RC.blobs[id] = URL.createObjectURL(r.blob);
    a.src = RC.blobs[id];
    a.ontimeupdate = function(){
      var s = document.getElementById('recList');
      if(!s) return;
      var seek = s.querySelector('.rec-seek[data-rid="' + id + '"]');
      var lb = s.querySelector('[data-tt="' + id + '"]');
      if(seek && a.duration){ seek.max = a.duration; seek.value = a.currentTime }
      if(lb) lb.textContent = recClock(a.currentTime);
    };
    a.onended = function(){ var b = document.querySelector('.rec-p[data-rid="' + id + '"]'); if(b) b.textContent = '▶' };
    a.play().catch(function(){});
    var b = document.querySelector('.rec-p[data-rid="' + id + '"]'); if(b) b.textContent = '❚❚';
  });
  return a;
};
REC.stopPlay = function(){
  try{ if(RC.audio){ RC.audio.pause(); RC.audio.currentTime = 0 } }catch(e){}
  Array.prototype.forEach.call(document.querySelectorAll('.rec-p'), function(b){ if(b.textContent === '❚❚') b.textContent = '▶' });
  RC.playing = '';
};

/* ── 녹음 시작·일시정지·정지 ───────────────────────────────── */
function recSetStat(txt, on){
  var st = document.getElementById('recStatTx');
  var dd = document.getElementById('recStat');
  if(st) st.textContent = txt;
  if(dd) dd.classList.toggle('on', !!on);
}
function recTick(){
  RC.el = (Date.now() - RC.t0) - RC.pausedTotal();
  var t = document.getElementById('recTime');
  if(t) t.textContent = recClock(RC.el / 1000);
}
RC.pausedTot = 0; RC.pauseStart = 0;
RC.pausedTotal = function(){ return (RC.pausedTot || 0) + (RC.pauseStart ? (Date.now() - RC.pauseStart) : 0) };

REC.start = function(){
  if(RC.rec){ return }
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder){
    recSetStat('이 브라우저에서는 녹음할 수 없습니다', false);
    return;
  }
  recSetStat('마이크를 여는 중…', true);
  navigator.mediaDevices.getUserMedia({audio:true}).then(function(stream){
    RC.stream = stream;
    var CAND = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    var mime = '';
    for(var i = 0; i < CAND.length; i++){
      try{ if(MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(CAND[i])){ mime = CAND[i]; break } }catch(e){}
    }
    var rec;
    try{ rec = mime ? new MediaRecorder(stream, {mimeType:mime}) : new MediaRecorder(stream) }
    catch(e){ rec = new MediaRecorder(stream) }
    RC.rec = rec; RC.mime = rec.mimeType || mime || 'audio/webm';
    RC.chunks = []; RC.seq = 0; RC.dur = 0; RC.pausedTot = 0; RC.pauseStart = 0;
    RC.rid = App.uid('rec');
    RC.t0 = Date.now();

    rec.ondataavailable = function(ev){
      if(!ev.data || !ev.data.size) return;
      RC.chunks.push(ev.data);
      RC.dur = RC.el / 1000;
      var seq = RC.seq++;
      /* 들은 데까지 조각으로 남긴다 — 앱이 닫혀도 복구할 수 있게 */
      try{
        tx('chunks', 'readwrite', function(os){
          os.put({k:RC.rid + ':' + String(seq).padStart(6, '0'), rid:RC.rid, seq:seq, blob:ev.data, at:new Date().toISOString()});
        });
      }catch(e){}
    };
    rec.onstop = function(){ recOnStop() };
    try{ rec.start(1000) }catch(e){ rec.start() }
    recTick();
    RC.timer = setInterval(recTick, 250);
    try{
      if(navigator.wakeLock && navigator.wakeLock.request){
        navigator.wakeLock.request('screen').then(function(s){ RC.wake = s }).catch(function(){});
      }
    }catch(e){}
    recBtns('rec');
    recSetStat('녹음 중', true);
  }).catch(function(err){
    var msg = '마이크를 쓸 수 없습니다';
    if(err && /NotAllowed|Permission/i.test(err.name || '')) msg = '마이크 권한이 없습니다 — 브라우저 주소창의 자물쇠에서 마이크를 허용해 주세요';
    else if(err && /NotFound|Devices/i.test(err.name || '')) msg = '이 기기에서 마이크를 찾지 못했습니다';
    recSetStat(msg, false);
  });
};

function recBtns(mode){
  var box = document.getElementById('recBtns'); if(!box) return;
  if(mode === 'rec'){
    box.innerHTML = '<button class="rec-b" type="button" data-action="rec-pause">일시정지</button>'
      + '<button class="rec-b stop" type="button" data-action="rec-stop">정지하고 저장</button>';
  }else if(mode === 'pause'){
    box.innerHTML = '<button class="rec-b go" type="button" data-action="rec-resume">이어서 녹음</button>'
      + '<button class="rec-b stop" type="button" data-action="rec-stop">정지하고 저장</button>';
  }else if(mode === 'save'){
    box.innerHTML = '<button class="rec-b go" type="button" data-action="rec-save">저장</button>'
      + '<button class="rec-b" type="button" data-action="rec-discard">버리기</button>';
  }else{
    box.innerHTML = '<button class="rec-b start" type="button" data-action="rec-start"><span class="rd"></span>녹음 시작</button>';
  }
  var card = document.getElementById('recCard');
  if(card) card.classList.toggle('saving', mode === 'save');
};

REC.pause = function(){
  if(!RC.rec || RC.rec.state !== 'recording') return;
  try{ RC.rec.pause() }catch(e){ return }
  RC.pauseStart = Date.now();
  clearInterval(RC.timer);
  recBtns('pause'); recSetStat('일시정지', false);
};
REC.resume = function(){
  if(!RC.rec || RC.rec.state !== 'paused') return;
  try{ RC.rec.resume() }catch(e){ return }
  if(RC.pauseStart){ RC.pausedTot = (RC.pausedTot || 0) + (Date.now() - RC.pauseStart); RC.pauseStart = 0 }
  RC.timer = setInterval(recTick, 250);
  recBtns('rec'); recSetStat('녹음 중', true);
};
REC.stop = function(){
  if(!RC.rec) return;
  RC.dur = Math.max(0, ((Date.now() - RC.t0) - RC.pausedTotal()) / 1000);
  try{ RC.rec.stop() }catch(e){ recOnStop() }
  clearInterval(RC.timer);
};

function recOnStop(){
  try{ if(RC.stream) RC.stream.getTracks().forEach(function(t){ t.stop() }) }catch(e){}
  RC.stream = null;
  var blob = new Blob(RC.chunks, {type: RC.mime || 'audio/webm'});
  RC.draftBlob = blob;
  RC.draftTitle = recAutoTitle(RC.label);
  var inp = document.getElementById('recTitle');
  var card = document.getElementById('recCard');
  if(card){
    var add = document.createElement('div');
    add.className = 'rec-savebox';
    add.innerHTML = '<label class="rec-tl">녹음 이름</label>'
      + '<input class="rec-ti" id="recTitle" value="' + esc(RC.draftTitle) + '">'
      + '<div class="rec-saveinfo">' + recClock(RC.dur) + ' · ' + recSize(blob.size) + '</div>';
    var btns = document.getElementById('recBtns');
    card.insertBefore(add, btns);
    inp = document.getElementById('recTitle');
  }
  recBtns('save');
  recSetStat('저장할 준비가 되었습니다', false);
  if(inp){ try{ inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length) }catch(e){} }
}

REC.saveDraft = function(){
  var blob = RC.draftBlob;
  if(!blob || !blob.size){ App.toast('녹음된 소리가 없습니다'); return }
  var titleEl = document.getElementById('recTitle');
  var title = (titleEl ? titleEl.value.trim() : '') || RC.draftTitle;
  var rec = {
    id:RC.rid, kind:RC.kind, ownerId:RC.ownerId, title:title,
    date:App.todayKey(), at:new Date().toISOString(),
    dur:Math.round(RC.dur || 0), mime:RC.mime || '', size:blob.size,
    status:'done', blob:blob
  };
  REC.put(rec).then(function(){
    return tx('chunks', 'readwrite', function(os){ os.delete(IDBKeyRange.bound(RC.rid + ':000000', RC.rid + ':999999')) });
  }).catch(function(){}).then(function(){
    recMeta(rec);
    RC.rec = null; RC.chunks = []; RC.rid = '';
    drawRec();
    App.toast('녹음을 저장했습니다');
  }).catch(function(){ App.toast('녹음을 저장하지 못했습니다') });
};

REC.discard = function(){
  if(RC.rid){
    tx('chunks', 'readwrite', function(os){ os.delete(IDBKeyRange.bound(RC.rid + ':000000', RC.rid + ':999999')) }).catch(function(){});
  }
  try{ if(RC.stream) RC.stream.getTracks().forEach(function(t){ t.stop() }) }catch(e){}
  RC.rec = null; RC.chunks = []; RC.rid = ''; RC.draftBlob = null;
  drawRec();
  App.toast('녹음을 버렸습니다');
};

/* ── 녹음 하나의 더보기 ───────────────────────────────────── */
REC.menu = function(id){
  REC.get(id).then(function(r){
    if(!r){ App.toast('녹음을 찾지 못했습니다'); return }
    App.sheet({
      title:r.title || '녹음',
      body:'<div class="rec-menu">'
        + '<div class="rec-menu-i"><b>' + recClock(r.dur) + '</b><span>' + esc(String(r.date || '')) + ' · ' + recSize(r.size) + '</span></div>'
        + '<button class="btn" data-action="rec-rename" data-rid="' + id + '" style="width:100%;margin-top:8px">이름 바꾸기</button>'
        + '<button class="btn" data-action="rec-send" data-rid="' + id + '" style="width:100%;margin-top:6px">드라이브로 보내기</button>'
        + '<p class="muted" style="margin:6px 0 0;font-size:11.5px;line-height:1.5">공유 시트에서 구글 드라이브를 고르시면 됩니다.</p>'
        + '<button class="btn" data-action="rec-down" data-rid="' + id + '" style="width:100%;margin-top:10px">기기로 내려받기</button>'
        + '<button class="btn danger" data-action="rec-del" data-rid="' + id + '" style="width:100%;margin-top:6px">삭제</button>'
        + '</div>',
      footer:'<button class="btn" data-action="sheet-close">닫기</button>'
    });
  });
};

REC.rename = function(id){
  REC.get(id).then(function(r){
    if(!r) return;
    askText('녹음 이름', r.title || '', '저장', '예: 주일 11시 설교').then(function(v){
      if(!v) return;
      r.title = v;
      if(r.status === 'draft') r.status = 'done';
      REC.put(r).then(function(){
        recMeta(r);
        App.closeSheet();
        if(!document.getElementById('recOv').hidden) REC.open(RC.kind, RC.ownerId, {label:RC.label, theme:RC.theme, onClose:RC.onClose});
        else REC.list(RC.kind, RC.ownerId).then(drawList);
        App.toast('이름을 바꿨습니다');
      });
    });
  });
};

REC.del = async function(id){
  var ok = await App.ask('이 녹음을 지울까요?\n\n소리 파일이 이 기기에서 지워집니다. 되돌릴 수 없습니다.', '지우기');
  if(!ok) return;
  await REC.remove(id);
  recMetaDrop(id);
  REC.stopPlay();
  App.closeSheet();
  if(!document.getElementById('recOv').hidden) drawRec();
  App.toast('녹음을 지웠습니다');
};

REC.download = function(id){
  REC.getCached(id).then(function(r){
    if(!r || !r.blob){ App.toast('녹음 파일을 찾지 못했습니다'); return }
    var name = (r.title || '녹음').replace(/[\\\/:*?"<>|]/g, ' ') + '.' + recExt(r.mime);
    REC.downloadBlob(r.blob, name).then(function(){ App.toast('파일로 내려받았습니다') });
  });
};

/* 녹음 중 앱이 닫혔을 때 — 조각을 모아 되살린다 */
REC.recover = function(){
  return REC.all().then(function(all){
    var drafts = (all || []).filter(function(r){ return r && r.status === 'draft' });
    if(!drafts.length) return Promise.resolve(0);
    var jobs = drafts.map(function(d){
      return tx('chunks', 'readonly', function(os){
        return rq2p(os.getAll(IDBKeyRange.bound(d.id + ':000000', d.id + ':999999')));
      }).then(function(ch){
        var blobs = (ch || []).sort(function(a, b){ return a.seq - b.seq }).map(function(x){ return x.blob });
        if(!blobs.length) return REC.remove(d.id);
        var blob = new Blob(blobs, {type: d.mime || 'audio/webm'});
        var row = Object.assign({}, d, {blob:blob, size:blob.size, status:'draft'});
        return REC.put(row);
      });
    });
    return Promise.all(jobs).then(function(){ return drafts.length });
  }).catch(function(){ return 0 });
};

/* ── 동작 등록 ────────────────────────────────────────────── */
var RA = App.ACT = App.ACT || {};
RA['rec-close'] = function(){ REC.close() };
RA['rec-start'] = function(){ REC.start() };
RA['rec-pause'] = function(){ REC.pause() };
RA['rec-resume'] = function(){ REC.resume() };
RA['rec-stop'] = function(){ REC.stop() };
RA['rec-save'] = function(){ REC.saveDraft() };
RA['rec-discard'] = function(){ REC.discard() };
RA['rec-play'] = function(el){
  var id = el.getAttribute('data-rid');
  if(RC.playing === id && RC.audio && !RC.audio.paused){ REC.stopPlay(); return }
  REC.audioEl(id);
};
RA['rec-menu'] = function(el){ REC.menu(el.getAttribute('data-rid')) };
RA['rec-rename'] = function(el){ REC.rename(el.getAttribute('data-rid')) };
RA['rec-send'] = function(el){ REC.send(el.getAttribute('data-rid')) };
RA['rec-down'] = function(el){ REC.download(el.getAttribute('data-rid')) };
RA['rec-del'] = function(el){ REC.del(el.getAttribute('data-rid')) };

/* 앱이 닫히기 직전 — 녹음 중이면 들은 데까지 남긴다 */
window.addEventListener('pagehide', function(){
  if(RC.rec && RC.chunks && RC.chunks.length){
    try{
      var blob = new Blob(RC.chunks, {type: RC.mime || 'audio/webm'});
      REC.put({id:RC.rid, kind:RC.kind, ownerId:RC.ownerId, title:'복구된 녹음', date:App.todayKey(),
        at:new Date().toISOString(), dur:Math.round(RC.el / 1000), mime:RC.mime || '', size:blob.size,
        status:'draft', blob:blob});
    }catch(e){}
  }
});

/* 앱을 열 때 한 번 — 끊긴 녹음 조각 복구 */
setTimeout(function(){
  try{ REC.recover().then(function(n){ if(n) App.toast('끊긴 녹음 ' + n + '개를 되살렸습니다') }) }catch(e){}
}, 4200);

window.REC = REC;
})();
