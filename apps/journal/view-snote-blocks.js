/* 설교 노트 — 노션 같은 블록 편집기 · 미리보기 (2026-11-29 목사님 지시)
   ─ 쓰는 화면: 밝은 바탕에 블록으로 나눠 쓰기 (노션풍, 이 앱의 금색 포인트)
   ─ 저장하면: 밝은 미리보기(읽기) 화면 → 그 위에서 「낭독」을 누르면 지금의 어두운 낭독 화면
   ─ 데이터: n.blocks [{id,type,text,ref?}] · 옛 n.body HTML 은 n.body0 에 그대로 보관하고
     블록으로 옮긴 뒤의 본문은 n.body 에 다시 채워 둔다(찾기·옛 화면이 그대로 읽게).
   ─ 블록 종류: 본문 p · 제목 h1·h2·h3 · 글머리 ul · 번호 ol · 인용 quote · 구분선 hr · 체크 todo · 성경 구절 scr */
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
    askText = SNC.askText, scriptureHTML = SNC.scriptureHTML, renderBody = SNC.renderBody, ED = SNC.ED, RS = SNC.RS, CUR = SNC.CUR, BIBLE = SNC.BIBLE,
    CATS = SNC.CATS, SUBS = SNC.SUBS;


var SNBK = {};

var BTYPES = [
  {id:'p',    nm:'본문',      ph:'본문을 쓰세요. 빈 줄에서 ／ 를 치면 블록 종류가 나옵니다.'},
  {id:'h1',   nm:'제목 1',    ph:'제목 1'},
  {id:'h2',   nm:'제목 2',    ph:'제목 2'},
  {id:'h3',   nm:'제목 3',    ph:'제목 3'},
  {id:'ul',   nm:'글머리',    ph:'글머리 목록'},
  {id:'ol',   nm:'번호',      ph:'번호 목록'},
  {id:'quote',nm:'인용',      ph:'인용할 문장'},
  {id:'todo', nm:'체크',      ph:'할 일'},
  {id:'scr',  nm:'성경 구절', ph:''},
  {id:'hr',   nm:'구분선',    ph:''}
];
var BT = {};
BTYPES.forEach(function(t){ BT[t.id] = t });
var TEXTISH = {p:1,h1:1,h2:1,h3:1,ul:1,ol:1,quote:1,todo:1};

var BKE = {blocks:[], menuBid:'', font:'sans', lastSel:null};

function bEsc(s){ return esc(s) }
function bUid(){ return uid('b') }
function bToPlain(html){ return String(html||'').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim() }

/* ══════════════════════════════════════════════════════════
   옛 원고(body HTML) → 블록
   ══════════════════════════════════════════════════════════ */
function bkSplitBr(html){
  return String(html||'').split(/<br\s*\/?>/i).map(function(s){ return s });
}
function bkFromHTML(html){
  var out = [];
  if(!String(html||'').trim()) return out;
  var box = document.createElement('div');
  box.innerHTML = sanitize(html);

  function push(type, text){
    text = String(text == null ? '' : text);
    if(type !== 'hr' && !bToPlain(text)) return;
    out.push({id:bUid(), type:type, text:text});
  }
  function lines(html2){
    bkSplitBr(html2).forEach(function(s){ push('p', s) });
  }
  function walk(node){
    Array.prototype.slice.call(node.childNodes).forEach(function(nd){
      if(nd.nodeType === 3){
        var t = String(nd.nodeValue||'').replace(/\u200b/g,'');
        if(!t.trim()) return;
        t.split(/\n{2,}/).forEach(function(part){ if(part.trim()) push('p', bEsc(part.trim()).replace(/\n/g,'<br>')) });
        return;
      }
      if(nd.nodeType !== 1) return;
      var tag = nd.tagName;
      if(tag === 'H1'){ push('h1', nd.innerHTML); return }
      if(tag === 'H2'){ push('h2', nd.innerHTML); return }
      if(tag === 'H3' || tag === 'H4'){ push('h3', nd.innerHTML); return }
      if(tag === 'HR'){ push('hr', ''); return }
      if(tag === 'BLOCKQUOTE'){ push('quote', nd.innerHTML); return }
      if(tag === 'UL' || tag === 'OL'){
        var typ = tag === 'OL' ? 'ol' : 'ul';
        Array.prototype.forEach.call(nd.children, function(li){
          if(li.tagName === 'LI') push(typ, li.innerHTML);
        });
        return;
      }
      if(tag === 'P' || tag === 'DIV'){
        /* 안에 문단·제목이 또 들어 있으면 그 안을 따라간다 */
        var hasBlockKid = false;
        Array.prototype.forEach.call(nd.children, function(ch){
          if(/^(P|DIV|UL|OL|H1|H2|H3|H4|BLOCKQUOTE)$/.test(ch.tagName)) hasBlockKid = true;
        });
        if(hasBlockKid){ walk(nd); return }
        lines(nd.innerHTML);
        return;
      }
      if(/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED)$/.test(tag)) return;
      lines(nd.outerHTML || nd.innerHTML);
    });
  }
  walk(box);
  return out;
}
SNBK.fromHTML = bkFromHTML;

/* 노트의 블록을 준비한다 — 옛 원고면 한 번 옮기고 원본은 body0 에 남긴다 */
SNBK.ensureBlocks = function(n){
  if(!n) return [];
  if(Array.isArray(n.blocks)) return n.blocks;
  var src = String(n.body || '');
  if(!src.replace(/<[^>]*>/g,'').trim() && !/<(hr|div|p|br)\b/i.test(src)){
    n.blocks = [];
    return n.blocks;
  }
  if(n.body0 === undefined) n.body0 = src;
  n.blocks = bkFromHTML(src);
  n.blocksAt = new Date().toISOString();
  return n.blocks;
};

/* ══════════════════════════════════════════════════════════
   블록 → 문서 HTML (미리보기·낭독 공통)
   ══════════════════════════════════════════════════════════ */
function bkScrHTML(b, opt){
  opt = opt || {};
  var ref = String(b.ref || '').trim();
  var key = '';
  if(ref && typeof parseRef === 'function'){
    var p = parseRef(ref);
    if(p) key = refKey(p);
  }
  var memo = String(b.text || '').trim();
  if(opt.plain){
    return '<div class="snb-scr"><div class="snb-scr-ref">' + bEsc(key || ref || '성경 구절') + '</div>'
      + (memo ? '<div class="snb-scr-n">' + memo + '</div>' : '') + '</div>';
  }
  var body = '';
  if(key && typeof dualHTML === 'function'){
    body = dualHTML(key, {label:key, cls:'in-doc', src:false});
  }else if(ref){
    body = '<div class="snb-scr-ref">' + bEsc(ref) + '</div>';
  }
  return '<div class="snb-scr">' + body
    + (memo ? '<div class="snb-scr-n">' + memo + '</div>' : '')
    + '</div>';
}

SNBK.bodyHTML = function(blocks, opt){
  opt = opt || {};
  var out = [], num = 0;
  (blocks || []).forEach(function(b){
    if(!b || !b.type) return;
    var t = String(b.text || '');
    var plain = bToPlain(t);
    if(b.type !== 'hr' && b.type !== 'scr' && !plain) return;
    if(b.type === 'ol'){ num++ } else if(b.type !== 'p' || plain){ num = 0 }
    switch(b.type){
      case 'h1': out.push('<div class="snb-h1">' + t + '</div>'); break;
      case 'h2': out.push('<div class="snb-h2">' + t + '</div>'); break;
      case 'h3': out.push('<div class="snb-h3">' + t + '</div>'); break;
      case 'ul': out.push('<div class="snb-li">' + t + '</div>'); break;
      case 'ol': out.push('<div class="snb-oli"><i class="n">' + num + '</i><span>' + t + '</span></div>'); break;
      case 'quote': out.push('<div class="snb-q">' + t + '</div>'); break;
      case 'hr': out.push('<div class="snb-hr"><span></span></div>'); break;
      case 'todo': out.push('<div class="snb-td' + (b.checked ? ' on' : '') + '"><span class="cb">' + (b.checked ? '✓' : '') + '</span><span class="tx">' + t + '</span></div>'); break;
      case 'scr': out.push(bkScrHTML(b, opt)); break;
      default: out.push('<div class="snb-p">' + t + '</div>');
    }
  });
  return out.join('');
};

/* 낭독 화면용 — 첫 문단·첫 절부터 번갈아 옅게 */
SNBK.readBody = function(n, lines){
  var html = SNBK.bodyHTML(SNBK.ensureBlocks(n), {});
  var box = document.createElement('div');
  box.innerHTML = html;
  var idx = 0;
  Array.prototype.slice.call(box.children).forEach(function(node){
    node.classList.remove('sn-dim');
    if(lines && idx % 2 === 0) node.classList.add('sn-dim');
    idx++;
  });
  return box.innerHTML;
};

/* ══════════════════════════════════════════════════════════
   편집 화면 (밝은 바탕)
   ══════════════════════════════════════════════════════════ */
function bkFontPref(){
  try{ return localStorage.getItem('mj.snbFont') === 'serif' ? 'serif' : 'sans' }catch(e){ return 'sans' }
}
function bkInfoOpen(n){
  try{
    var v = localStorage.getItem('mj.snbInfo');
    if(v === '1') return true;
    if(v === '0') return false;
  }catch(e){}
  /* 처음 여는 새 노트는 정보 칸을 펴 두고, 이미 쓴 노트는 원고 자리부터 보여 준다 */
  return !(n && n.title);
}

function bkPropsHTML(n){
  var c = SN.CAT(n.cat || 'sun');
  var sk = n.status || 'prep';
  var st = App.SSTATUS[sk] || {label:'준비중'};
  var auds = audOfNote(n), kws = tagsOfNote(n), mins = minOf(n);
  var chips = [];
  chips.push('<button class="snb-pc cat" type="button" data-action="snb-info" style="--c:' + c.color + '"><span class="dt"></span>' + bEsc(c.name) + '</button>');
  chips.push('<button class="snb-pc" type="button" data-action="snb-info">' + (n.date ? bEsc(App.fmtDate(n.date)) : '날짜 없음') + (n.time ? ' ' + bEsc(n.time) : '') + '</button>');
  if(n.place) chips.push('<button class="snb-pc" type="button" data-action="snb-info">' + bEsc(n.place) + '</button>');
  if(n.passage) chips.push('<button class="snb-pc ps" type="button" data-action="snb-info">' + bEsc(n.passage) + '</button>');
  auds.slice(0,2).forEach(function(v){ chips.push('<button class="snb-pc aud" type="button" data-action="snb-info">' + bEsc(v) + '</button>') });
  kws.slice(0,2).forEach(function(v){ chips.push('<button class="snb-pc kw" type="button" data-action="snb-info">' + bEsc(v) + '</button>') });
  if(mins) chips.push('<button class="snb-pc min" type="button" data-action="snb-info">' + mins + '분</button>');
  chips.push('<button class="snb-pc st st-' + (sk === 'prep' ? 'plan' : sk) + '" type="button" data-action="snb-cycle">' + bEsc(st.label) + '</button>');
  return chips.join('');
}

SNBK.editorHTML = function(n, o){
  o = o || {};
  /* 같은 노트를 다시 그리는 경우 — 쓰던 글을 먼저 담아 둔다 */
  if(ED.rec && ED.rec.id === n.id && document.getElementById('snbBlocks')) SNBK.commit();
  SNBK.ensureBlocks(n);
  ED.blocks = n.blocks;
  BKE.font = bkFontPref();
  var cat = n.cat || 'sun';
  var el = document.getElementById('snEdit');
  var auds = [];
  ensure().snotes.forEach(function(x){ if(x.audience && auds.indexOf(x.audience) < 0) auds.push(x.audience) });
  auds = auds.slice(-8);
  var open = bkInfoOpen(n);

  return ''
    + '<div class="snb-h">'
      + '<button class="snb-hb" type="button" data-action="snb-close">닫기</button>'
      + '<span class="tt">설교 노트</span>'
      + '<button class="snb-hb mic" type="button" data-action="snb-rec" data-id="' + n.id + '">' + App.icon('mic') + '<b>녹음</b></button>'
      + '<button class="snb-hb" type="button" data-action="stu-open" data-id="' + n.id + '">교재</button>'
      + '<button class="snb-hb" type="button" data-action="snb-prev">미리보기</button>'
      + '<button class="snb-hb strong" type="button" data-action="snb-done">저장</button>'
    + '</div>'
    + '<div class="snb-scroll" id="snbScroll"><div class="snb-doc">'
      + '<input class="snb-title" id="snETitle" value="' + bEsc(n.title || '') + '" placeholder="설교 제목" autocomplete="off">'
      + '<div class="snb-props" id="snbProps">' + bkPropsHTML(n)
        + '<button class="snb-more" type="button" data-action="snb-info">정보 고치기</button>'
      + '</div>'
      + '<div class="snb-info' + (open ? ' open' : '') + '" id="snbInfo">'
        + '<div class="snb-row"><div class="fld"><label class="sn-lb" for="snEDate">설교 날짜</label>'
            + '<input class="sn-in" id="snEDate" type="date" value="' + bEsc(n.date || '') + '"></div>'
          + '<div class="fld"><label class="sn-lb" for="snETime">예배 시간</label>'
            + '<input class="sn-in" id="snETime" type="time" value="' + bEsc(n.time || '') + '"></div></div>'
        + '<div class="snb-row"><div class="fld"><label class="sn-lb" for="snEPlace">장소</label>'
            + '<input class="sn-in" id="snEPlace" value="' + bEsc(n.place || '') + '" placeholder="예: 글로벌비전교회" list="snPlaceList"></div>'
          + '<div class="fld"><label class="sn-lb" for="snEPass">본문 구절</label>'
            + '<input class="sn-in" id="snEPass" value="' + bEsc(n.passage || '') + '" placeholder="창 1:1-5"></div></div>'
        + '<datalist id="snPlaceList">' + placeOptions() + '</datalist>'
        + '<div class="snb-lb">분류</div>'
        + '<div class="sn-catpick">' + CATS.map(function(c){
            return '<button class="sn-cat' + (c.id === cat ? ' sel' : '') + '" type="button" style="--c:' + c.color + '" data-action="sn-ed-cat" data-cat="' + c.id + '"><span class="dt"></span>' + bEsc(c.name) + '</button>';
          }).join('') + '</div>'
        + (cat === 'season' ? seasonPickHTML(n) : '')
        + (SUBS[cat] ? '<div class="fld" style="margin-top:8px"><div class="sn-lb">' + bEsc(SN.CAT(cat).name) + ' — 하위 항목</div>'
            + '<div class="sn-subs" style="margin:0">'
              + '<button class="sn-sub' + ((n.sub || '') ? '' : ' sel') + '" type="button" data-action="sn-ed-sub" data-v="">전체</button>'
              + SUBS[cat].map(function(v){
                  return '<button class="sn-sub' + ((n.sub || '') === v ? ' sel' : '') + '" type="button" data-action="sn-ed-sub" data-v="' + bEsc(v) + '">' + bEsc(v) + '</button>';
                }).join('')
            + '</div></div>' : '')
        + '<div class="snb-lb">상태</div>'
        + '<div class="sn-statpick" id="snEStat">'
          + ['prep','done','hold'].map(function(k){
              var v = App.SSTATUS[k] || {label:k, color:'#82a9e6'};
              var on = (n.status || 'prep') === k;
              var kls = k === 'prep' ? 'st-plan' : 'st-' + k;
              return '<button class="chip' + (on ? ' ' + kls : '') + '" type="button" data-action="sn-ed-status" data-st="' + k + '"'
                + (on ? '' : ' style="color:' + v.color + '"') + '><span class="pt"></span>' + bEsc(v.label) + '</button>';
            }).join('')
        + '</div>'
        + '<div class="snb-lb">대상 · 핵심 키워드 · 설교 시간</div>'
        + '<div class="snb-cg">'
          + chipPickHTML('aud', n, '대상', '여러 개 고를 수 있습니다')
          + chipPickHTML('tag', n, '핵심 키워드', '설교·강의를 키워드로 찾기')
          + chipPickHTML('min', n, '설교 시간', '10분~120분')
        + '</div>'
        + '<div class="snb-row"><div class="fld"><label class="sn-lb" for="snEAud">대상 직접 적기</label>'
            + '<input class="sn-in" id="snEAud" value="' + bEsc(n.audience || '') + '" placeholder="청소년 · 성도" list="snAudList"></div></div>'
        + '<datalist id="snAudList">' + auds.map(function(a){ return '<option value="' + bEsc(a) + '">' }).join('') + '</datalist>'
        + '<div class="snb-row"><div class="fld"><label class="sn-lb" for="snEBig">빅 아이디어</label>'
            + '<input class="sn-in" id="snEBig" value="' + bEsc(n.big || '') + '" placeholder="이 설교를 한 문장으로"></div></div>'
        + '<div class="snb-row"><div class="fld"><label class="sn-lb" for="snEKey">핵심 문장</label>'
            + '<input class="sn-in" id="snEKey" value="' + bEsc(n.key || '') + '" placeholder="가장 세게 남길 한 문장"></div></div>'
        + '<div class="fld"><label class="sn-lb" for="snEScr">성경 말씀 <i>인용할 본문</i></label>'
          + '<textarea class="sn-ta" id="snEScr" rows="2" placeholder="붙여넣거나 「본문 검색」으로 넣으세요">' + bEsc(n.scripture || '') + '</textarea>'
          + '<div id="snEScrDual" class="sn-escdual"></div>'
          + '<div class="sn-bib-actions"><button class="btn sm" type="button" data-action="sn-bible">본문 검색</button>'
          + '<button class="btn sm" type="button" data-action="sn-topic">성구 사전</button></div></div>'
      + '</div>'
      + '<div class="snb-blocks' + (BKE.font === 'serif' ? ' serif' : ' sans') + '" id="snbBlocks"></div>'
      + '<div class="snb-tail"><button class="snb-addp" type="button" data-action="snb-addp">＋ 본문 이어 쓰기</button></div>'
      + '<div class="snb-state"><b id="snSaveState">자동 저장</b>'
        + '<span>입력하는 대로 이 기기에 저장됩니다 · 자동 저장 ' + (n.updatedAt ? App.fmtDate(String(n.updatedAt).slice(0,10)) : '새 노트') + '</span>'
        + '<button class="snb-del" type="button" data-action="sn-ed-del" data-id="' + n.id + '">삭제</button></div>'
    + '</div></div>'
    + '<div class="snb-bar">'
      + '<button class="snb-bb" type="button" data-action="snb-add">＋ 블록</button>'
      + '<button class="snb-bb" type="button" data-action="snb-type">종류</button>'
      + '<span class="snb-bh">빈 줄에서 ／ 를 쳐도 됩니다</span>'
      + '<button class="snb-bb font" type="button" data-action="snb-font">' + (BKE.font === 'serif' ? '명조' : '고딕') + '</button>'
    + '</div>'
    + '<div class="snb-menu" id="snbMenu" hidden></div>'
    + '<div class="snb-bub" id="snbBub" hidden></div>';
};

SNBK.bindEditor = function(){
  var el = document.getElementById('snEdit');
  var n = ED.rec;
  if(!el || !n) return;
  /* 위쪽 칸 — 지금 있던 것 그대로, 밝은 바탕에 맞춰 색만 */
  ['snETitle','snEAud','snEPass','snEBig','snEKey','snEScr','snEDate','snETime','snEPlace'].forEach(function(id){
    var f = document.getElementById(id);
    if(!f) return;
    f.addEventListener('input', function(){
      ED.dirty = true;
      if(id === 'snETitle') f.value = f.value.replace(/\n/g,'');
      queueSave();
      if(id === 'snETitle' || id === 'snEDate' || id === 'snETime' || id === 'snEPlace' || id === 'snEPass'){
        var p = document.getElementById('snbProps');
        try{ n.title = document.getElementById('snETitle').value; n.date = document.getElementById('snEDate').value;
          n.time = document.getElementById('snETime').value; n.place = document.getElementById('snEPlace').value;
          n.passage = document.getElementById('snEPass').value }catch(e){}
        if(p) p.innerHTML = bkPropsHTML(n) + '<button class="snb-more" type="button" data-action="snb-info">정보 고치기</button>';
      }
    });
  });
  var blocks = document.getElementById('snbBlocks');
  if(blocks){
    blocks.addEventListener('input', bkOnInput);
    blocks.addEventListener('keydown', bkOnKey);
    blocks.addEventListener('paste', bkOnPaste);
    blocks.addEventListener('focusin', function(e){
      var t = e.target.closest && e.target.closest('.bk');
      if(!t) return;
      BKE.bid = t.getAttribute('data-bid');
      Array.prototype.forEach.call(blocks.querySelectorAll('.bk.on'), function(x){ if(x !== t) x.classList.remove('on') });
      t.classList.add('on');
    });
  }
  document.addEventListener('selectionchange', bkBubble);
  SNBK.render();
};

/* ── 블록 그리기 ─────────────────────────────────────────── */
function bkBlockHTML(b, i){
  var type = TEXTISH[b.type] ? b.type : (b.type || 'p');
  var t = String(b.text || '');
  var ph = (BT[type] && BT[type].ph) || '';
  var inner;
  if(type === 'hr'){
    inner = '<div class="bk-line"><span></span></div>';
  }else if(type === 'scr'){
    var key = '';
    try{ if(b.ref){ var p = parseRef(b.ref); if(p) key = refKey(p) } }catch(e){}
    var body = '';
    if(key && typeof dualHTML === 'function') body = dualHTML(key, {cls:'in-doc', src:false});
    else if(b.ref) body = '<div class="bk-scr-none">「' + bEsc(b.ref) + '」 — 본문을 찾지 못했습니다. 눌러서 다시 적어 주세요.</div>';
    else body = '<div class="bk-scr-none">성경 구절을 골라 주세요.</div>';
    inner = '<div class="bk-scr">'
      + '<div class="bk-scr-head"><button class="bk-scr-ref" type="button" data-action="snb-scrset" data-bid="' + b.id + '">'
        + (key ? bEsc(key) : '구절 고르기') + '</button>'
        + '<button class="bk-scr-pick" type="button" data-action="snb-scrpick" data-bid="' + b.id + '">본문 검색</button></div>'
      + body
      + '<div class="bk-t bk-memo" contenteditable="true" data-bid="' + b.id + '" data-memo="1" data-ph="이 구절에 덧붙일 설명">' + t + '</div>'
      + '</div>';
  }else if(type === 'todo'){
    inner = '<div class="bk-todo"><button class="bk-cb' + (b.checked ? ' on' : '') + '" type="button" data-action="snb-check" data-bid="' + b.id + '" aria-label="체크">' + (b.checked ? '✓' : '') + '</button>'
      + '<div class="bk-t' + (b.checked ? ' done' : '') + '" contenteditable="true" data-bid="' + b.id + '" data-ph="' + bEsc(ph) + '">' + t + '</div></div>';
  }else{
    inner = '<div class="bk-t" contenteditable="true" data-bid="' + b.id + '" data-ph="' + bEsc(ph) + '">' + t + '</div>';
  }
  return '<div class="bk t-' + type + (type === 'todo' && b.checked ? ' done' : '') + '" data-bid="' + b.id + '" data-type="' + type + '" data-i="' + i + '">'
    + '<div class="bk-g"><button class="bk-h" type="button" data-action="snb-menu" data-bid="' + b.id + '" aria-label="블록 설정">⋮</button></div>'
    + '<div class="bk-c">' + inner + '</div>'
  + '</div>';
}

SNBK.render = function(focusId, where){
  var box = document.getElementById('snbBlocks');
  if(!box) return;
  var blocks = ED.blocks || (ED.blocks = []);
  if(!blocks.length) blocks.push({id:bUid(), type:'p', text:''});
  box.className = 'snb-blocks ' + (BKE.font === 'serif' ? 'serif' : 'sans');
  box.innerHTML = blocks.map(bkBlockHTML).join('');
  SNBK.renumber();
  if(focusId) SNBK.focus(focusId, where || 'end');
};

SNBK.rerender = function(){ SNBK.render(BKE.bid, 'end') };

SNBK.renumber = function(){
  var box = document.getElementById('snbBlocks'); if(!box) return;
  var n = 0;
  Array.prototype.slice.call(box.children).forEach(function(el){
    if(el.getAttribute('data-type') === 'ol'){ n++; el.style.setProperty('--n', '"' + n + '"') }
    else n = 0;
  });
};

function bkFocusNow(el, where){
  try{ el.focus() }catch(e){}
  try{
    var r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(where !== 'start');
    var s = window.getSelection();
    s.removeAllRanges(); s.addRange(r);
  }catch(e){}
}
SNBK.focus = function(bid, where){
  var el = document.querySelector('#snbBlocks .bk[data-bid="' + bid + '"] .bk-t');
  if(!el){ return }
  /* 곧바로 자리를 잡는다 — 다음 글자가 새 블록으로 들어가야 한다 */
  bkFocusNow(el, where);
  setTimeout(function(){
    var el2 = document.querySelector('#snbBlocks .bk[data-bid="' + bid + '"] .bk-t');
    if(el2 && document.activeElement !== el2) bkFocusNow(el2, where);
  }, 40);
};

function bkById(bid){
  for(var i = 0; i < (ED.blocks || []).length; i++){ if(ED.blocks[i].id === bid) return ED.blocks[i] }
  return null;
}
function bkIndex(bid){
  for(var i = 0; i < (ED.blocks || []).length; i++){ if(ED.blocks[i].id === bid) return i }
  return -1;
}
function bkCaretAtStart(el){
  var s = window.getSelection();
  if(!s || !s.rangeCount) return false;
  var r = s.getRangeAt(0);
  if(!r.collapsed) return false;
  if(!el.contains(r.startContainer) && r.startContainer !== el) return false;
  var pre = r.cloneRange();
  pre.selectNodeContents(el);
  try{ pre.setEnd(r.startContainer, r.startOffset) }catch(e){ return false }
  return pre.toString().length === 0;
}

/* ── 입력·키 ─────────────────────────────────────────────── */
function bkOnInput(e){
  var el = e.target.closest && e.target.closest('.bk-t');
  if(!el) return;
  /* 화면에서 이미 걷어 낸 블록의 늦은 입력은 버린다(새 화면의 글을 덮어쓰지 않게) */
  if(!document.body.contains(el)) return;
  if(!document.getElementById('snbBlocks').contains(el)) return;
  if(el.innerHTML === '<br>' || el.innerHTML === '<div><br></div>') el.innerHTML = '';
  var b = bkById(el.getAttribute('data-bid'));
  if(!b) return;
  b.text = el.innerHTML;
  ED.dirty = true; queueSave();
  /* 구분선 —  ---  */
  if(b.type !== 'hr' && bToPlain(el.textContent) === '---'){
    b.type = 'hr'; b.text = '';
    /* 구분선을 그으면 그 아래에 바로 이어 쓸 빈 줄을 만든다 */
    var i0 = bkIndex(b.id);
    var nb0 = {id:bUid(), type:'p', text:''};
    if(i0 >= 0){ ED.blocks.splice(i0 + 1, 0, nb0); ED.dirty = true }
    SNBK.render(nb0.id, 'start');
    return;
  }
  SNBK.renumber();
  bkUpdateProps();
}
function bkUpdateProps(){
  var n = ED.rec, p = document.getElementById('snbProps');
  if(!n || !p) return;
  try{
    n.title = document.getElementById('snETitle').value;
    n.date = document.getElementById('snEDate').value;
    n.time = document.getElementById('snETime').value;
    n.place = document.getElementById('snEPlace').value;
    n.passage = document.getElementById('snEPass').value;
  }catch(e){}
  p.innerHTML = bkPropsHTML(n) + '<button class="snb-more" type="button" data-action="snb-info">정보 고치기</button>';
}

function bkOnKey(e){
  var el = e.target.closest && e.target.closest('.bk-t');
  if(!el) return;
  var b = bkById(el.getAttribute('data-bid'));
  if(!b) return;
  b.text = el.innerHTML;

  if(e.key === 'Enter' && !e.shiftKey){
    e.preventDefault();
    if(!bToPlain(b.text) && (b.type === 'ul' || b.type === 'ol' || b.type === 'todo' || b.type === 'quote')){
      b.type = 'p'; SNBK.render(b.id, 'end');
      return;
    }
    var nt = (b.type === 'ul' || b.type === 'ol' || b.type === 'todo') ? b.type : 'p';
    var i = bkIndex(b.id);
    /* 커서 뒤의 글은 새 블록으로 넘긴다 */
    var sel = window.getSelection(), tail = '';
    try{
      if(sel && sel.rangeCount && sel.getRangeAt(0).collapsed === false){
        var r = sel.getRangeAt(0);
        var after = r.cloneRange(); after.selectNodeContents(el); after.setStart(r.endContainer, r.endOffset);
        tail = after.toString();
        after.deleteContents();
        b.text = el.innerHTML;
      }
    }catch(err){}
    var nb = {id:bUid(), type:nt, text:tail ? bEsc(tail) : ''};
    ED.blocks.splice(i + 1, 0, nb);
    ED.dirty = true; queueSave();
    SNBK.render(nb.id, 'start');
    return;
  }

  if(e.key === 'Backspace'){
    var atStart = bkCaretAtStart(el);
    if(!atStart && bToPlain(el.textContent)) return;   /* 보통 지우기 */
    if(!atStart) return;
    var i = bkIndex(b.id);
    if(!bToPlain(b.text)){
      e.preventDefault();
      if(b.type !== 'p'){ b.type = 'p'; b.text = ''; SNBK.render(b.id, 'start'); return }
      if(ED.blocks.length > 1){
        ED.blocks.splice(i, 1);
        var prev = ED.blocks[Math.max(0, i - 1)];
        ED.dirty = true; queueSave();
        SNBK.render(prev && prev.id, 'end');
      }
      return;
    }
    var pv = i > 0 ? ED.blocks[i - 1] : null;
    if(pv && (TEXTISH[pv.type] || pv.type === 'scr')){
      e.preventDefault();
      var tailLen = String(b.text || '').length;
      pv.text = String(pv.text || '') + String(b.text || '');
      ED.blocks.splice(i, 1);
      ED.dirty = true; queueSave();
      SNBK.render(pv.id, 'end');
      if(tailLen) bkCaretBack(pv.id, tailLen);
      return;
    }
  }

  if(e.key === ' '){
    var raw = bToPlain(el.textContent || '');
    var map = {'#':'h1','##':'h2','###':'h3','-':'ul','*':'ul','1.':'ol','>':'quote','[]':'todo','[ ]':'todo'};
    if(b.type === 'p' && map[raw]){
      e.preventDefault();
      b.type = map[raw]; b.text = '';
      ED.dirty = true; queueSave();
      SNBK.render(b.id, 'end');
      return;
    }
  }

  if(e.key === '/' && !bToPlain(el.textContent || '')){
    e.preventDefault();
    SNBK.menu(b.id, true);
    return;
  }

  if(e.key === 'ArrowUp' || e.key === 'ArrowDown'){
    var s2 = window.getSelection();
    if(!s2 || !s2.rangeCount) return;
    var r2 = s2.getRangeAt(0);
    var atEdge = false;
    try{ atEdge = r2.collapsed && r2.getBoundingClientRect().height < 2 }catch(err){}
    var i2 = bkIndex(b.id);
    var delta = e.key === 'ArrowUp' ? -1 : 1;
    if(atEdge && ED.blocks[i2 + delta]){
      e.preventDefault();
      SNBK.focus(ED.blocks[i2 + delta].id, delta < 0 ? 'end' : 'start');
    }
  }
}

function bkCaretBack(bid, backLen){
  setTimeout(function(){
    var el = document.querySelector('#snbBlocks .bk[data-bid="' + bid + '"] .bk-t');
    if(!el) return;
    var txt = el.textContent || '';
    var pos = Math.max(0, txt.length - backLen);
    el.focus();
    try{
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      var node, count = 0, target = null, off = 0;
      while((node = walker.nextNode())){
        var len = node.nodeValue.length;
        if(count + len >= pos){ target = node; off = pos - count; break }
        count += len;
      }
      var r = document.createRange();
      if(target){ r.setStart(target, off) } else { r.selectNodeContents(el) }
      r.collapse(true);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    }catch(e){}
  }, 40);
}

function bkOnPaste(e){
  var el = e.target.closest && e.target.closest('.bk-t');
  if(!el) return;
  try{
    e.preventDefault();
    var txt = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
    txt = txt.replace(/\r/g, '');
    var b = bkById(el.getAttribute('data-bid'));
    if(!b) return;
    var lines = txt.split(/\n/);
    if(lines.length <= 1){
      document.execCommand('insertText', false, txt);
      return;
    }
    b.text = (String(b.text || '') + ' ' + bEsc(lines[0])).trim();
    var i = bkIndex(b.id);
    var add = lines.slice(1).map(function(l){ return {id:bUid(), type:'p', text:l.trim() ? bEsc(l) : ''} })
      .filter(function(x){ return bToPlain(x.text) });
    ED.blocks.splice.apply(ED.blocks, [i + 1, 0].concat(add));
    ED.dirty = true; queueSave();
    SNBK.render(add.length ? add[add.length - 1].id : b.id, 'end');
  }catch(err){}
}

/* ── 블록 메뉴 (종류 고르기 · 위아래 · 복제 · 삭제) ───────── */
SNBK.menu = function(bid, typesOnly){
  var m = document.getElementById('snbMenu');
  if(!m) return;
  BKE.menuBid = bid || BKE.bid || (ED.blocks[0] && ED.blocks[0].id) || '';
  var b = bkById(BKE.menuBid);
  if(!b) return;
  m.innerHTML = '<div class="snb-mh"><b>블록</b><span class="cur">' + bEsc((BT[b.type] || BT.p).nm) + '</span>'
      + '<button class="x" type="button" data-action="snb-menu-close" aria-label="닫기">✕</button></div>'
    + '<div class="snb-mt">' + BTYPES.map(function(t){
        return '<button class="snb-mb' + (t.id === b.type ? ' on' : '') + '" type="button" data-action="snb-set" data-type="' + t.id + '">' + bEsc(t.nm) + '</button>';
      }).join('') + '</div>'
    + (typesOnly ? '' :
      '<div class="snb-mr">'
        + '<button type="button" data-action="snb-up">↑ 위로</button>'
        + '<button type="button" data-action="snb-down">↓ 아래로</button>'
        + '<button type="button" data-action="snb-dup">복제</button>'
        + '<button type="button" class="danger" data-action="snb-del">삭제</button>'
      + '</div>');
  m.hidden = false;
};
SNBK.menuClose = function(){
  var m = document.getElementById('snbMenu');
  if(m){ m.hidden = true; m.innerHTML = '' }
  if(BKE.menuBid) SNBK.focus(BKE.menuBid, 'end');
};

/* ── 서식 — 글자를 고르면 뜨는 작은 막대 ─────────────────── */
function bkBubble(){
  var bub = document.getElementById('snbBub');
  if(!bub) return;
  var ed = document.getElementById('snbBlocks');
  if(!ed || document.getElementById('snEdit').hidden){ bub.hidden = true; return }
  var s = window.getSelection();
  if(!s || !s.rangeCount || s.isCollapsed || !s.anchorNode || !ed.contains(s.anchorNode)){ bub.hidden = true; return }
  var txt = s.toString();
  if(!txt.trim()){ bub.hidden = true; return }
  if(!bub.innerHTML){
    bub.innerHTML = '<button type="button" data-action="snb-fmt" data-fmt="bold" class="b">가</button>'
      + '<button type="button" data-action="snb-fmt" data-fmt="italic" class="i">가</button>'
      + '<button type="button" data-action="snb-fmt" data-fmt="underline" class="u">가</button>'
      + '<span class="sp"></span>'
      + '<button type="button" data-action="snb-fmt" data-fmt="color" data-v="#c4442f" class="sw" style="--sw:#c4442f"></button>'
      + '<button type="button" data-action="snb-fmt" data-fmt="color" data-v="#b57212" class="sw" style="--sw:#b57212"></button>'
      + '<button type="button" data-action="snb-fmt" data-fmt="color" data-v="#1f5ea8" class="sw" style="--sw:#1f5ea8"></button>'
      + '<button type="button" data-action="snb-fmt" data-fmt="color" data-v="#1c7d5e" class="sw" style="--sw:#1c7d5e"></button>'
      + '<button type="button" data-action="snb-fmt" data-fmt="clear" class="cl">지움</button>';
    bub.addEventListener('mousedown', function(e){ if(e.target.closest('[data-action]')) e.preventDefault() });
  }
  var r = s.getRangeAt(0).getBoundingClientRect();
  var top = Math.max(8, r.top - 44);
  bub.hidden = false;
  bub.style.top = top + 'px';
  bub.style.left = Math.max(8, Math.min(window.innerWidth - 286, r.left)) + 'px';
}

SNBK.format = function(btn){
  var ed = document.querySelector('#snbBlocks .bk-t');
  var sel = window.getSelection();
  if(!sel || !sel.rangeCount) return;
  var kind = btn.getAttribute('data-fmt'), v = btn.getAttribute('data-v');
  try{ document.execCommand('styleWithCSS', false, false) }catch(e){}
  if(kind === 'bold') document.execCommand('bold', false, null);
  else if(kind === 'italic') document.execCommand('italic', false, null);
  else if(kind === 'underline') document.execCommand('underline', false, null);
  else if(kind === 'color') document.execCommand('foreColor', false, v);
  else if(kind === 'clear') document.execCommand('removeFormat', false, null);
  /* 고른 블록의 글을 모델에 담는다 */
  var node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentNode);
  var t = node && node.closest && node.closest('.bk-t');
  if(t){
    var b = bkById(t.getAttribute('data-bid'));
    if(b) b.text = t.innerHTML;
  }
  ED.dirty = true; queueSave();
  var bub = document.getElementById('snbBub'); if(bub) bub.hidden = true;
};

/* ── 화면의 블록 → 데이터 ─────────────────────────────────── */
SNBK.commit = function(){
  var box = document.getElementById('snbBlocks');
  var n = ED.rec;
  if(!box || !n) return;
  Array.prototype.forEach.call(box.querySelectorAll('.bk'), function(el){
    var bid = el.getAttribute('data-bid');
    var b = bkById(bid);
    if(!b) return;
    var t = el.querySelector('.bk-t');
    if(t) b.text = sanitize(t.innerHTML);
    else if(b.type === 'hr') b.text = '';
  });
  n.blocks = (ED.blocks || []).filter(function(b){ return b && b.type });
  n.body = SNBK.bodyHTML(n.blocks, {plain:true});
};

/* ══════════════════════════════════════════════════════════
   미리보기 (밝은 읽기 화면)
   ══════════════════════════════════════════════════════════ */
function prevEl(){
  var el = document.getElementById('snPrev');
  if(!el){
    el = document.createElement('div');
    el.id = 'snPrev'; el.className = 'sn-ov sn-prev'; el.hidden = true;
    document.body.appendChild(el);
  }
  return el;
}

SN.openPreview = function(id){
  var n = findNote(id); if(!n) return;
  var el = prevEl();
  document.body.appendChild(el);
  var c = SN.CAT(n.cat);
  var sids = (n.seasons || []).map(seasonName).filter(Boolean);
  var blocks = SNBK.ensureBlocks(n);
  var bodyHTML = SNBK.bodyHTML(blocks, {});
  var auds = audOfNote(n), kws = tagsOfNote(n), mins = minOf(n);
  var st = App.SSTATUS[n.status || 'prep'] || {label:'준비중'};
  var recCount = ((App.D.recs || []).filter(function(r){ return r && r.kind === 'snote' && r.ownerId === n.id })).length;

  el.className = 'sn-ov sn-prev';
  el.innerHTML = ''
    + '<div class="snb-h">'
      + '<button class="snb-hb" type="button" data-action="sn-prev-close">닫기</button>'
      + '<span class="tt">미리보기</span>'
      + '<button class="snb-hb mic" type="button" data-action="snb-rec" data-id="' + n.id + '">' + App.icon('mic') + '<b>녹음' + (recCount ? ' ' + recCount : '') + '</b></button>'
      + '<button class="snb-hb" type="button" data-action="stu-open" data-id="' + n.id + '">교재</button>'
      + '<button class="snb-hb" type="button" data-action="sn-prev-edit" data-id="' + n.id + '">편집</button>'
    + '</div>'
    + '<div class="sn-prev-scroll"><div class="sn-prev-doc">'
      + '<div class="sn-prev-top"><span class="cat" style="--c:' + c.color + '"><span class="dt"></span>' + bEsc(c.name) + (sids.length ? ' · ' + bEsc(sids[0]) : '') + '</span>'
        + '<span class="st st-' + ((n.status || 'prep') === 'prep' ? 'plan' : n.status) + '">' + bEsc(st.label) + '</span></div>'
      + '<h1>' + bEsc(n.title || '제목 없음') + '</h1>'
      + '<div class="sn-prev-meta">'
        + (n.date ? '<span>' + bEsc(App.fmtDateLong(n.date)) + '</span>' : '<span>날짜 없음</span>')
        + (n.time ? '<span>' + bEsc(n.time) + '</span>' : '')
        + (n.place ? '<span>' + bEsc(n.place) + '</span>' : '')
      + '</div>'
      + ((auds.length || kws.length || mins || n.passage)
          ? '<div class="sn-prev-chips">'
            + (n.passage ? '<span class="ps">' + bEsc(n.passage) + '</span>' : '')
            + auds.map(function(v){ return '<span class="aud">' + bEsc(v) + '</span>' }).join('')
            + kws.map(function(v){ return '<span class="kw">' + bEsc(v) + '</span>' }).join('')
            + (mins ? '<span class="min">' + mins + '분</span>' : '')
          + '</div>' : '')
      + (n.big ? '<div class="sn-prev-big"><span class="lb">빅 아이디어</span>' + bEsc(n.big) + '</div>' : '')
      + (n.key ? '<div class="sn-prev-key"><span class="lb">핵심 문장</span>' + bEsc(n.key) + '</div>' : '')
      + (String(n.scripture || '').trim() ? '<div class="sn-prev-scr">' + scriptureHTML(n) + '</div>' : '')
      + '<div class="sn-prev-body sn-doc">'
        + (bodyHTML || '<div class="sn-prev-empty">아직 원고가 없습니다.<br>위의 <b>편집</b>을 눌러 써 넣으세요.</div>')
      + '</div>'
      + '<div class="sn-prev-foot"><span>박재용 목사 · 설교 노트</span>'
        + (recCount ? '<span>녹음 ' + recCount + '개</span>' : '') + '</div>'
    + '</div></div>'
    + '<div class="sn-prev-bar">'
      + '<button class="snb-bb" type="button" data-action="sn-prev-edit" data-id="' + n.id + '">편집</button>'
      + '<button class="snb-bb" type="button" data-action="stu-open" data-id="' + n.id + '">교재</button>'
      + '<button class="snb-bb go" type="button" data-action="sn-prev-read" data-id="' + n.id + '">낭독 시작</button>'
    + '</div>';
  el.hidden = false;
  document.body.style.overflow = 'hidden';
  var sc = el.querySelector('.sn-prev-scroll');
  if(sc) sc.scrollTop = 0;
  /* 성경 본문이 아직 없으면 받아 놓고 다시 그린다 */
  if(!BIBLE.krv && noteRefs(n).length){
    loadKRV(function(){ var e2 = document.getElementById('snPrev'); if(e2 && !e2.hidden) SN.openPreview(n.id) });
  }
};

SN.closePreview = function(){
  var el = document.getElementById('snPrev');
  if(!el) return;
  el.hidden = true; el.innerHTML = '';
  document.body.style.overflow = '';
};

/* 성경 개역개정을 붙여 넣은 뒤 미리보기도 다시 그린다 */
SNBK.refreshScripture = function(){
  var el = document.getElementById('snPrev');
  if(el && !el.hidden && CUR.note == null && ED.rec) SN.openPreview(ED.rec.id);
};

/* ══════════════════════════════════════════════════════════
   동작 등록 (App.ACT)
   ══════════════════════════════════════════════════════════ */
var BA = App.ACT = App.ACT || {};

BA['snb-close'] = function(){ SN.closeEditor() };
BA['snb-done'] = function(){
  SN.saveEditorNow();
  var n = ED.rec, id = n && n.id;
  SN.closeEditor();
  App.toast('저장했습니다');
  if(id) SN.openPreview(id);
};
BA['snb-prev'] = function(){
  SN.saveEditorNow();
  var n = ED.rec, id = n && n.id;
  SN.closeEditor();
  if(id) SN.openPreview(id);
};
BA['snb-rec'] = function(el){
  var id = el.getAttribute('data-id') || (ED.rec && ED.rec.id) || (CUR.note && CUR.note.id) || '';
  if(!id){ App.toast('먼저 노트를 저장해 주세요'); return }
  var n = findNote(id);
  var prevOpen = !document.getElementById('snPrev').hidden;
  REC.open('snote', id, {
    theme:'light',
    label: n && n.title ? n.title : '',
    onClose: function(){
      /* 녹음 개수가 바뀌었을 수 있으니 화면을 다시 */
      if(prevOpen && id) SN.openPreview(id);
    }
  });
};

BA['sn-prev-close'] = function(){ SN.closePreview() };
BA['sn-prev-edit'] = function(el){
  var id = el.getAttribute('data-id');
  SN.closePreview();
  SN.openEditor(id, {focusBody:true});
};
BA['sn-prev-read'] = function(el){
  var id = el.getAttribute('data-id');
  SN.closePreview();
  SN.openRead(id);
};

/* 정보 칸 펴기·접기 */
BA['snb-info'] = function(){
  var box = document.getElementById('snbInfo'); if(!box) return;
  var open = !box.classList.contains('open');
  box.classList.toggle('open', open);
  try{ localStorage.setItem('mj.snbInfo', open ? '1' : '0') }catch(e){}
  if(open) setTimeout(function(){ var s = document.getElementById('snbScroll'); if(s) s.scrollTop = 0 }, 20);
};
/* 상태 칩을 눌러 바로 바꾸기 — 준비중 → 완성 → 보류 */
BA['snb-cycle'] = function(){
  var n = ED.rec; if(!n) return;
  var order = ['prep','done','hold'];
  var i = order.indexOf(n.status || 'prep');
  n.status = order[(i + 1) % order.length];
  ED.dirty = true;
  SN.saveEditorNow();
  var p = document.getElementById('snbProps');
  if(p) p.innerHTML = bkPropsHTML(n) + '<button class="snb-more" type="button" data-action="snb-info">정보 고치기</button>';
  var st = document.getElementById('snEStat');
  if(st){
    Array.prototype.forEach.call(st.querySelectorAll('[data-st]'), function(b){
      var key = b.getAttribute('data-st'), v = App.SSTATUS[key] || {};
      var on = key === n.status;
      b.className = 'chip' + (on ? ' ' + (key === 'prep' ? 'st-plan' : 'st-' + key) : '');
      b.style.color = on ? '' : (v.color || '#82a9e6');
    });
  }
};

/* 블록 더하기 */
BA['snb-add'] = function(){
  var i = bkIndex(BKE.bid);
  var nb = {id:bUid(), type:'p', text:''};
  if(i < 0){ ED.blocks.push(nb) } else { ED.blocks.splice(i + 1, 0, nb) }
  ED.dirty = true; queueSave();
  SNBK.render(nb.id, 'start');
};
BA['snb-addp'] = function(){
  var last = ED.blocks[ED.blocks.length - 1];
  if(last && last.type === 'p' && !bToPlain(last.text)){ SNBK.focus(last.id, 'end'); return }
  var nb = {id:bUid(), type:'p', text:''};
  ED.blocks.push(nb);
  ED.dirty = true; queueSave();
  SNBK.render(nb.id, 'start');
  var s = document.getElementById('snbScroll');
  if(s) setTimeout(function(){ s.scrollTop = s.scrollHeight }, 60);
};
BA['snb-type'] = function(){ SNBK.menu(BKE.bid) };
BA['snb-menu'] = function(el){ SNBK.menu(el.getAttribute('data-bid')) };
BA['snb-menu-close'] = function(){ SNBK.menuClose() };
BA['snb-set'] = function(el){
  var type = el.getAttribute('data-type') || 'p';
  var b = bkById(BKE.menuBid); if(!b) return;
  if(type === 'scr' && !b.ref){
    SNBK.menuClose();
    BA['snb-scrpick']({ getAttribute:function(){ return b.id } });
    return;
  }
  b.type = type;
  if(type === 'hr') b.text = '';
  ED.dirty = true; queueSave();
  SNBK.menuClose();
  SNBK.render(b.id, 'end');
  if(type !== 'hr' && type !== 'scr') bkUpdateProps();
};
BA['snb-up'] = function(){
  var i = bkIndex(BKE.menuBid); if(i <= 0){ SNBK.menuClose(); return }
  var b = ED.blocks.splice(i, 1)[0];
  ED.blocks.splice(i - 1, 0, b);
  ED.dirty = true; queueSave();
  SNBK.menuClose(); SNBK.render(b.id, 'end');
};
BA['snb-down'] = function(){
  var i = bkIndex(BKE.menuBid); if(i < 0 || i >= ED.blocks.length - 1){ SNBK.menuClose(); return }
  var b = ED.blocks.splice(i, 1)[0];
  ED.blocks.splice(i + 1, 0, b);
  ED.dirty = true; queueSave();
  SNBK.menuClose(); SNBK.render(b.id, 'end');
};
BA['snb-dup'] = function(){
  var b = bkById(BKE.menuBid); if(!b){ SNBK.menuClose(); return }
  var i = bkIndex(b.id);
  var copy = {id:bUid(), type:b.type, text:b.text, ref:b.ref, checked:b.checked};
  ED.blocks.splice(i + 1, 0, copy);
  ED.dirty = true; queueSave();
  SNBK.menuClose(); SNBK.render(copy.id, 'end');
};
BA['snb-del'] = function(){
  var b = bkById(BKE.menuBid); if(!b){ SNBK.menuClose(); return }
  if(ED.blocks.length <= 1){ ED.blocks[0].text = ''; ED.blocks[0].type = 'p'; SNBK.menuClose(); SNBK.render(ED.blocks[0].id, 'start'); return }
  var i = bkIndex(b.id);
  ED.blocks.splice(i, 1);
  ED.dirty = true; queueSave();
  SNBK.menuClose();
  var prev = ED.blocks[Math.max(0, i - 1)];
  SNBK.render(prev && prev.id, 'end');
};
BA['snb-check'] = function(el){
  var b = bkById(el.getAttribute('data-bid')); if(!b) return;
  b.checked = !b.checked;
  ED.dirty = true; queueSave();
  SNBK.render(b.id);
};
BA['snb-font'] = function(el){
  BKE.font = BKE.font === 'serif' ? 'sans' : 'serif';
  try{ localStorage.setItem('mj.snbFont', BKE.font) }catch(e){}
  var box = document.getElementById('snbBlocks');
  if(box) box.className = 'snb-blocks ' + BKE.font;
  el.textContent = BKE.font === 'serif' ? '명조' : '고딕';
};
BA['snb-fmt'] = function(el){ SNBK.format(el) };
BA['snb-scrset'] = function(el){
  var b = bkById(el.getAttribute('data-bid')); if(!b) return;
  askText('성경 구절', b.ref || '', '넣기', '예: 창 1:1-5 · 롬 8:28').then(function(v){
    if(!v) return;
    var p = parseRef(v);
    if(!p){ App.toast('구절 표기를 확인해 주세요 (예: 창 1:1-5)'); return }
    b.ref = refKey(p); b.type = 'scr';
    ED.dirty = true; queueSave();
    SNBK.render(b.id, 'end');
  });
};
BA['snb-scrpick'] = function(el){
  var bid = el.getAttribute('data-bid');
  var n = ED.rec;
  if(!n) return;
  SN.saveEditorNow();
  SN.openBible({noteId:n.id, blockId:bid});
};

window.SNBK = SNBK;
})();
