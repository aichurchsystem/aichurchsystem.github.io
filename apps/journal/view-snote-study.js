/* 설교 교재 · 묵상 — 설교 노트 한 편마다 붙는 교재 페이지 (2026-11-29 목사님 지시)
   ─ 미리보기·편집 화면의 「교재」 버튼으로 연다. 저장은 그 노트의 n.study.
   ─ 원고·본문 구절·키워드를 한 덩어리 글로 묶어 「원고 넘겨 교재 받기」로 복사·공유한다.
     (앱 안에서 AI 를 부르지 않는다 — 목사님이 에스더에게 넘기시면 채워 드리고, 받은 글을 이 칸에 붙여넣는다)
   ─ 「인쇄 · PDF로 저장」은 인쇄용 사본을 따로 만들어 A4 두 장 안쪽으로 담는다. */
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


var SNSTY = {};
function bEsc(s){ return esc(s) }
function bToPlain(html){ return String(html||'').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim() }

var STU_DAYS = ['월','화','수','목','금','토'];

function stuEmpty(){
  return {summary:'', obs:'', interp:'', apply:'', qs:[''], days:[], prayer:'', at:''};
}
/* 이 주의 월~토 — 설교 날짜(없으면 오늘)가 든 주 */
function stuWeek(dateKey){
  var base = dateKey || today();
  var mon = App.mondayOf(base);
  return STU_DAYS.map(function(nm, i){
    var k = App.addDays(mon, i);
    return {d:k, w:nm, t:''};
  });
}
SNSTY.ensure = function(n){
  if(!n) return stuEmpty();
  if(!n.study || typeof n.study !== 'object') n.study = stuEmpty();
  var s = n.study;
  if(typeof s.summary !== 'string') s.summary = '';
  ['obs','interp','apply','prayer'].forEach(function(k){ if(typeof s[k] !== 'string') s[k] = '' });
  if(!Array.isArray(s.qs) || !s.qs.length) s.qs = [''];
  if(!Array.isArray(s.days) || s.days.length !== 6){
    var week = stuWeek(n.date);
    var old = {};
    (Array.isArray(s.days) ? s.days : []).forEach(function(d){ if(d && d.d) old[d.d] = d.t });
    s.days = week.map(function(w){ return {d:w.d, w:w.w, t:old[w.d] || ''} });
  }
  return s;
};
function stuHasContent(s){
  if(!s) return false;
  if(['summary','obs','interp','apply','prayer'].some(function(k){ return String(s[k] || '').trim() })) return true;
  if((s.qs || []).some(function(q){ return String(q || '').trim() })) return true;
  if((s.days || []).some(function(d){ return String(d.t || '').trim() })) return true;
  return false;
}

/* ── 화면 ─────────────────────────────────────────────────── */
function stuEl(){
  var el = document.getElementById('snStudy');
  if(!el){
    el = document.createElement('div');
    el.id = 'snStudy'; el.className = 'sn-ov sn-prev sn-study'; el.hidden = true;
    document.body.appendChild(el);
  }
  return el;
}

SNSTY.open = function(id){
  var n = findNote(id); if(!n) return;
  var s = SNSTY.ensure(n);
  var el = stuEl();
  document.body.appendChild(el);
  var c = SN.CAT(n.cat);
  var sids = (n.seasons || []).map(seasonName).filter(Boolean);
  var refs = noteRefs(n);
  var auds = audOfNote(n), kws = tagsOfNote(n);
  var emptyDoc = !hasBody(n);

  var dual = '';
  if(refs.length){
    dual = refs.map(function(k){ return dualHTML(k, {label:k, cls:'in-study', src:'short'}) }).join('');
  }else{
    dual = '<div class="stu-hint">본문 구절이 비어 있습니다 — 노트의 「본문 구절」이나 「성경 말씀」에 구절을 적으면 두 칸 본문이 여기에 나옵니다.</div>';
  }

  el.className = 'sn-ov sn-prev sn-study';
  el.dataset.nid = n.id;
  el.innerHTML = ''
    + '<div class="snb-h stu-h">'
      + '<button class="snb-hb" type="button" data-action="stu-close">닫기</button>'
      + '<span class="tt">교재 · 묵상</span>'
      + '<button class="snb-hb mic" type="button" data-action="stu-send" data-id="' + n.id + '">원고 넘겨 교재 받기</button>'
      + '<button class="snb-hb strong" type="button" data-action="stu-dl" data-id="' + n.id + '">교재 내려받기</button>'
    + '</div>'
    + '<div class="stu-scroll" id="stuScroll"><div class="stu-doc" id="stuDoc">'
      + '<div class="stu-head">'
        + '<span class="kick">설교 교재 · 묵상</span>'
        + '<h1>' + bEsc(n.title || '제목 없음') + '</h1>'
        + '<div class="stu-meta">'
          + '<span class="cat"><span class="dt" style="--c:' + c.color + '"></span>' + bEsc(c.name) + (sids.length ? ' · ' + bEsc(sids[0]) : '') + '</span>'
          + (n.date ? '<span>' + bEsc(App.fmtDateLong(n.date)) + (n.time ? ' ' + bEsc(n.time) : '') + '</span>' : '<span>날짜 없음</span>')
          + (n.passage ? '<span class="ps">' + bEsc(n.passage) + '</span>' : '')
          + (auds.length ? '<span class="aud">' + bEsc(auds.join(' · ')) + '</span>' : '')
          + (kws.length ? '<span class="kw">' + bEsc(kws.join(' · ')) + '</span>' : '')
        + '</div>'
        + (n.big ? '<div class="stu-big"><span class="lb">빅 아이디어</span>' + bEsc(n.big) + '</div>' : '')
      + '</div>'

      + (emptyDoc ? '<div class="stu-empty">원고를 먼저 쓰시면 교재를 만들 수 있습니다.<br>설교 노트에서 원고를 써 넣은 뒤 다시 열어 주세요.</div>' : '')

      + '<section class="stu-sec"><h2><i>1</i> 설교 요약 <em>3~5문장</em></h2>'
        + '<textarea class="stu-ta" data-stu="summary" rows="3" placeholder="이 설교를 3~5문장으로 줄여 적습니다.">' + bEsc(s.summary) + '</textarea></section>'

      + '<section class="stu-sec"><h2><i>2</i> 본문 다시 읽기</h2>'
        + '<div class="stu-dual">' + dual + '</div></section>'

      + '<section class="stu-sec"><h2><i>3</i> 본문 관찰 · 해석 · 적용</h2>'
        + '<div class="stu-three">'
          + '<label class="stu-f"><span>관찰</span><textarea class="stu-ta" data-stu="obs" rows="3" placeholder="본문에서 눈에 띄는 것">' + bEsc(s.obs) + '</textarea></label>'
          + '<label class="stu-f"><span>해석</span><textarea class="stu-ta" data-stu="interp" rows="3" placeholder="이 말씀이 뜻하는 것">' + bEsc(s.interp) + '</textarea></label>'
          + '<label class="stu-f"><span>적용</span><textarea class="stu-ta" data-stu="apply" rows="3" placeholder="오늘 내 삶에 적용할 것">' + bEsc(s.apply) + '</textarea></label>'
        + '</div></section>'

      + '<section class="stu-sec"><h2><i>4</i> 나눔 질문 <em>소그룹용</em></h2>'
        + '<div class="stu-qs" id="stuQs">'
          + s.qs.map(function(q, i){
              return '<div class="stu-q"><span class="no">' + (i + 1) + '</span>'
                + '<input class="stu-in" data-stuq="' + i + '" value="' + bEsc(q) + '" placeholder="나눔 질문을 적어 주세요">'
                + '<button class="stu-qx" type="button" data-action="stu-qdel" data-i="' + i + '" aria-label="질문 지우기">✕</button></div>';
            }).join('')
        + '</div>'
        + '<button class="stu-add" type="button" data-action="stu-qadd">＋ 질문 더하기</button></section>'

      + '<section class="stu-sec"><h2><i>5</i> 이 주의 묵상 <em>월~토</em></h2>'
        + '<div class="stu-days">'
          + s.days.map(function(d, i){
              return '<div class="stu-day"><span class="dw">' + bEsc(d.w) + '</span>'
                + '<span class="dd">' + bEsc(String(d.d || '').slice(5).replace('-', '/')) + '</span>'
                + '<textarea class="stu-ta" data-stud="' + i + '" rows="2" placeholder="그날의 묵상">' + bEsc(d.t) + '</textarea></div>';
            }).join('')
        + '</div></section>'

      + '<section class="stu-sec"><h2><i>6</i> 기도제목</h2>'
        + '<textarea class="stu-ta" data-stu="prayer" rows="3" placeholder="이 설교로 기도할 제목">' + bEsc(s.prayer) + '</textarea></section>'

      + '<div class="stu-foot">박재용 목사 · 글로벌비전교회 · 설교 노트「' + bEsc(n.title || '제목 없음') + '」</div>'
    + '</div></div>'
    + '<div class="stu-bar">'
      + '<button class="snb-bb" type="button" data-action="stu-qadd">＋ 질문</button>'
      + '<button class="snb-bb" type="button" data-action="stu-send" data-id="' + n.id + '">원고 넘겨 받기</button>'
      + '<button class="snb-bb go" type="button" data-action="stu-dl" data-id="' + n.id + '">교재 내려받기</button>'
    + '</div>';

  el.hidden = false;
  document.body.style.overflow = 'hidden';
  SNSTY.bind(n);
  var sc = document.getElementById('stuScroll');
  if(sc) sc.scrollTop = 0;
  if(!BIBLE.krv && noteRefs(n).length){
    loadKRV(function(){ var e2 = document.getElementById('snStudy'); if(e2 && !e2.hidden) SNSTY.open(n.id) });
  }
};

SNSTY.bind = function(n){
  var doc = document.getElementById('stuDoc');
  if(!doc || !n) return;
  var s = SNSTY.ensure(n);
  var save = debounceStu(n);
  doc.addEventListener('input', function(e){
    var t = e.target;
    if(t.hasAttribute && t.hasAttribute('data-stu')){
      s[t.getAttribute('data-stu')] = t.value;
    }else if(t.hasAttribute && t.hasAttribute('data-stuq')){
      var i = +t.getAttribute('data-stuq');
      s.qs[i] = t.value;
    }else if(t.hasAttribute && t.hasAttribute('data-stud')){
      var j = +t.getAttribute('data-stud');
      if(s.days[j]) s.days[j].t = t.value;
    }else return;
    s.at = new Date().toISOString();
    save();
  });
};
var stuTimer = 0;
function debounceStu(n){
  return function(){
    clearTimeout(stuTimer);
    stuTimer = setTimeout(function(){
      try{ App.save() }catch(e){}
      var st = document.getElementById('stuSaved');
      if(st) st.textContent = '저장됨';
    }, 500);
  };
}

SNSTY.close = function(){
  var el = document.getElementById('snStudy');
  if(!el) return;
  el.hidden = true; el.innerHTML = '';
  document.body.style.overflow = '';
  try{ SN.renderSafe() }catch(e){}
};

/* 질문 더하기·지우기 */
SNSTY.qadd = function(){
  var n = ED.rec || CUR.note;
  var id = (document.getElementById('snStudy').dataset.nid || '') || (n && n.id) || '';
  var note = findNote(id) || n;
  if(!note) return;
  var s = SNSTY.ensure(note);
  s.qs.push('');
  App.save();
  SNSTY.open(note.id);
};
SNSTY.qdel = function(i){
  var note = findNote(document.getElementById('snStudy').dataset.nid) || ED.rec || CUR.note;
  if(!note) return;
  var s = SNSTY.ensure(note);
  s.qs.splice(i, 1);
  if(!s.qs.length) s.qs = [''];
  App.save();
  SNSTY.open(note.id);
};

/* ── 원고를 한 덩어리 글로 — 복사·공유 ────────────────────── */
SNSTY.bundle = function(n){
  var blocks = SNBK.ensureBlocks(n);
  var lines = [];
  var c = SN.CAT(n.cat);
  lines.push('[설교 교재 요청]');
  lines.push('제목: ' + (n.title || '제목 없음'));
  lines.push('분류: ' + c.name + ((n.seasons || []).length ? ' · ' + seasonName((n.seasons || [])[0]) : ''));
  if(n.date) lines.push('날짜: ' + App.fmtDateLong(n.date) + (n.time ? ' ' + n.time : ''));
  if(n.passage) lines.push('본문: ' + n.passage);
  var auds = audOfNote(n), kws = tagsOfNote(n), mins = minOf(n);
  if(auds.length) lines.push('대상: ' + auds.join(', '));
  if(kws.length) lines.push('핵심 키워드: ' + kws.join(', '));
  if(mins) lines.push('설교 시간: ' + mins + '분');
  if(n.big) lines.push('빅 아이디어: ' + n.big);
  if(n.key) lines.push('핵심 문장: ' + n.key);
  lines.push('');
  lines.push('— 설교 원고 —');
  blocks.forEach(function(b){
    var t = bToPlain(b.text);
    if(b.type === 'hr'){ lines.push(''); return }
    if(b.type === 'scr'){ lines.push('(성경 구절: ' + (b.ref || '') + (t ? ' — ' + t : '') + ')'); return }
    if(!t) return;
    if(b.type === 'h1') lines.push('# ' + t);
    else if(b.type === 'h2') lines.push('## ' + t);
    else if(b.type === 'h3') lines.push('### ' + t);
    else if(b.type === 'ul') lines.push('- ' + t);
    else if(b.type === 'ol') lines.push('1. ' + t);
    else if(b.type === 'quote') lines.push('> ' + t);
    else if(b.type === 'todo') lines.push('□ ' + t);
    else lines.push(t);
  });
  lines.push('');
  lines.push('— 부탁 —');
  lines.push('위 원고로 ① 설교 요약(3~5문장) ② 본문 관찰·해석·적용 ③ 나눔 질문 4~6개 ④ 월~토 묵상 ⑤ 기도제목을 만들어 주세요.');
  return lines.join('\n');
};

SNSTY.send = function(id){
  var n = findNote(id); if(!n) return;
  if(!hasBody(n)){ App.toast('원고를 먼저 쓰시면 교재를 만들 수 있습니다'); return }
  var txt = SNSTY.bundle(n);
  var done = function(){ App.toast('교재 요청 글을 복사했습니다') };
  var fallback = function(){
    try{
      var ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
      done();
    }catch(e){ App.toast('복사하지 못했습니다 — 아래 글을 직접 골라 복사해 주세요') }
  };
  try{
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback);
    else fallback();
  }catch(e){ fallback() }
  /* 공유 시트(드라이브·채팅)로도 넘길 수 있게 */
  try{
    if(navigator.share) navigator.share({title:'설교 교재 요청 · ' + (n.title || ''), text:txt}).catch(function(){});
  }catch(e){}
};

/* ── 내려받기 — PDF(직접 그린 A4) · 글 파일 ───────────────── */
function stuFileName(n, ext){
  var d = (n && n.date) || today();
  var t = String((n && n.title) || '제목없음').replace(/[\\\/:*?"<>|\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return '설교교재_' + d + '_' + t + '.' + ext;
}

/* 캔버스에 A4(150dpi) 로 직접 그린다 — 한글은 기기 글꼴로 그려지므로 글꼴 파일을 담지 않아도 된다 */
SNSTY.renderPages = function(n){
  var s = SNSTY.ensure(n);
  var refs = noteRefs(n);
  var auds = audOfNote(n), kws = tagsOfNote(n);
  var c = SN.CAT(n.cat);
  var W = 1240, H = 1754, M = 92, CW = W - M * 2;
  var pages = [], ctx = null, y = 0, pageNo = 0;

  function newPage(){
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
    if(pageNo > 0){
      g.strokeStyle = 'rgba(32,30,26,.1)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(M, M - 26); g.lineTo(W - M, M - 26); g.stroke();
    }
    pages.push(cv);
    pageNo++;
    ctx = g; y = M;
  }
  function font(bold, size, serif){
    ctx.font = (bold ? '700 ' : '400 ') + size + 'px ' + (serif
      ? '"Noto Serif CJK KR","Noto Serif KR","Nanum Myeongjo",serif'
      : '"Noto Sans CJK KR","Noto Sans KR","Malgun Gothic",sans-serif');
  }
  function wrap(text, maxW){
    var out = [], line = '';
    String(text || '').split(/\n/).forEach(function(para){
      if(!para){ out.push(''); return }
      var buf = '';
      for(var i = 0; i < para.length; i++){
        var ch = para[i];
        if(ctx.measureText(buf + ch).width > maxW && buf){
          out.push(buf); buf = '';
          if(ch === ' ') continue;
        }
        buf += ch;
      }
      if(buf) out.push(buf);
    });
    return out;
  }
  function ensure(h){
    if(y + h > H - M - 20){ newPage() }
  }
  function text(str, o){
    o = o || {};
    font(!!o.bold, o.size || 26, !!o.serif);
    ctx.fillStyle = o.color || '#22252b';
    var lines = wrap(str, o.w || CW - (o.indent || 0));
    var lh = (o.lh || 1.62) * (o.size || 26);
    lines.forEach(function(L){
      ensure(lh);
      ctx.fillText(L, M + (o.indent || 0), y + (o.size || 26) * 0.82);
      y += lh;
    });
    y += (o.after === undefined ? 8 : o.after);
  }
  function heading(no, title, sub){
    ensure(80);
    y += 12;
    ctx.fillStyle = '#b07d22';
    ctx.beginPath(); ctx.arc(M + 13, y + 12, 13, 0, Math.PI * 2); ctx.fill();
    font(true, 15);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(String(no), M + 13, y + 18);
    ctx.textAlign = 'left';
    font(true, 26);
    ctx.fillStyle = '#14171c';
    ctx.fillText(title, M + 38, y + 21);
    var tw = ctx.measureText(title).width;
    if(sub){
      font(false, 17);
      ctx.fillStyle = '#a09a8e';
      ctx.fillText(sub, M + 46 + tw, y + 20);
    }
    y += 34;
    ctx.strokeStyle = 'rgba(176,125,34,.28)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke();
    y += 16;
  }
  function blankLines(count){
    for(var i = 0; i < (count || 3); i++){
      ensure(34);
      ctx.strokeStyle = 'rgba(32,30,26,.13)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(M, y + 26); ctx.lineTo(W - M, y + 26); ctx.stroke();
      y += 34;
    }
    y += 4;
  }
  function field(str, lines){
    var t = String(str || '').trim();
    if(t) text(t, {size:24, lh:1.66, after:10});
    else blankLines(lines || 2);
  }

  /* ── 머리 ── */
  newPage();
  font(true, 15);
  ctx.fillStyle = '#b07d22';
  ctx.fillText('설교 교재 · 묵상', M, y + 14);
  y += 30;
  text(n.title || '제목 없음', {size:44, bold:true, serif:true, lh:1.3, color:'#14171c', after:10});
  var meta = [];
  meta.push(c.name + ((n.seasons || []).length ? ' · ' + seasonName((n.seasons || [])[0]) : ''));
  if(n.date) meta.push(App.fmtDateLong(n.date) + (n.time ? ' ' + n.time : ''));
  if(n.passage) meta.push('본문 ' + n.passage);
  if(auds.length) meta.push('대상 ' + auds.join(' · '));
  if(kws.length) meta.push('키워드 ' + kws.join(' · '));
  text(meta.join('    ·    '), {size:18, color:'#7a746a', after:6});
  y += 4;
  ctx.fillStyle = '#c9922f';
  ctx.fillRect(M, y, 62, 3);
  y += 22;
  if(n.big){
    font(false, 21);
    ctx.fillStyle = '#8a6518';
    ctx.fillText('빅 아이디어', M, y + 16);
    y += 26;
    text(n.big, {size:22, color:'#4a3f2a', lh:1.6, after:12, indent:0});
  }

  /* 1. 설교 요약 */
  heading(1, '설교 요약', '3~5문장');
  field(s.summary, 4);

  /* 2. 본문 다시 읽기 */
  heading(2, '본문 다시 읽기');
  if(!refs.length){
    text('본문 구절이 비어 있습니다. 설교 노트의 「본문 구절」에 구절을 적으면 여기에 실립니다.', {size:21, color:'#8b8d92', after:10});
  }else{
    refs.forEach(function(k){
      var vs = versesOfRef(k) || [];
      var rec = kr2Of(k);
      ensure(150);
      ctx.fillStyle = 'rgba(176,125,34,.08)';
      var boxTop = y;
      var savedY = y;
      y += 14;
      font(true, 19);
      ctx.fillStyle = '#8a6518';
      ctx.fillText('개역한글 · ' + k, M + 16, y + 14);
      y += 30;
      if(vs.length){
        vs.forEach(function(o){
          font(false, 20, true);
          var lines = wrap(o.t, CW - 46);
          lines.forEach(function(L, i){
            ensure(30);
            if(i === 0){
              font(true, 15);
              ctx.fillStyle = '#b07d22';
              ctx.fillText(String(o.v), M + 18, y + 15);
              font(false, 20, true);
            }
            ctx.fillStyle = '#2a2d33';
            ctx.fillText(L, M + 46, y + 15);
            y += 30;
          });
        });
      }else{
        text('본문을 불러오지 못했습니다.', {size:20, color:'#8b8d92'});
      }
      if(rec){
        var lines2 = kr2LineList(rec).map(kr2LineInfo);
        y += 6;
        ensure(40);
        font(true, 19);
        ctx.fillStyle = '#41639c';
        ctx.fillText('개역개정', M + 16, y + 14);
        y += 30;
        lines2.forEach(function(o){
          font(false, 20, true);
          var ls = wrap(o.t, CW - 46);
          ls.forEach(function(L, i){
            ensure(30);
            if(i === 0){
              font(true, 15);
              ctx.fillStyle = '#5d86c4';
              ctx.fillText(String(o.v || ''), M + 18, y + 15);
              font(false, 20, true);
            }
            ctx.fillStyle = '#2a2d33';
            ctx.fillText(L, M + 46, y + 15);
            y += 30;
          });
        });
      }
      y += 12;
      ctx.fillStyle = 'rgba(176,125,34,.07)';
      ctx.fillRect(M, boxTop, CW, y - boxTop - 6);
      y += 6;
    });
  }

  /* 3. 관찰·해석·적용 */
  heading(3, '본문 관찰 · 해석 · 적용');
  [['관찰', s.obs], ['해석', s.interp], ['적용', s.apply]].forEach(function(pair){
    ensure(60);
    font(true, 20);
    ctx.fillStyle = '#b07d22';
    ctx.fillText(pair[0], M, y + 14);
    y += 26;
    field(pair[1], 2);
  });

  /* 4. 나눔 질문 */
  heading(4, '나눔 질문', '소그룹용');
  var qs = (s.qs || []).filter(function(q){ return String(q || '').trim() });
  if(!qs.length){ blankLines(3) }
  qs.forEach(function(q, i){
    ensure(40);
    font(true, 18);
    ctx.fillStyle = '#b07d22';
    ctx.fillText((i + 1) + '.', M, y + 15);
    font(false, 22);
    ctx.fillStyle = '#22252b';
    var lines = wrap(q, CW - 34);
    lines.forEach(function(L, k){
      ensure(34);
      ctx.fillText(L, M + 34, y + 16);
      y += 34;
    });
    y += 4;
  });

  /* 5. 이 주의 묵상 */
  heading(5, '이 주의 묵상', '월~토');
  (s.days || []).forEach(function(d){
    ensure(70);
    font(true, 16);
    ctx.fillStyle = '#8a6518';
    ctx.fillText(d.w || '', M, y + 15);
    font(false, 16);
    ctx.fillStyle = '#a09a8e';
    ctx.fillText(String(d.d || '').slice(5).replace('-', '/'), M + 30, y + 15);
    y += 24;
    field(d.t, d.t ? 0 : 1);
  });

  /* 6. 기도제목 */
  heading(6, '기도제목');
  field(s.prayer, 3);

  /* 바닥 — 쪽 번호 */
  pages.forEach(function(cv, i){
    var g = cv.getContext('2d');
    g.font = '400 15px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
    g.fillStyle = '#b3ada1';
    g.fillText('박재용 목사 · 글로벌비전교회', M, H - 48);
    var t = (i + 1) + ' / ' + pages.length;
    g.fillText(t, W - M - g.measureText(t).width, H - 48);
  });
  return pages;
};

/* 아주 작은 PDF 만들기 — 쪽마다 JPEG 한 장 */
function jpegBytes(dataUrl){
  var b64 = String(dataUrl).split(',')[1] || '';
  var bin = atob(b64);
  var out = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function pdfFromJpegs(jpegs){
  var enc = new TextEncoder();
  var PTW = 595.28, PTH = 841.89;
  var chunks = [], len = 0, offsets = {};
  function push(bytes){
    chunks.push(bytes); len += bytes.length;
  }
  function pushText(t){ push(enc.encode(t)) }
  function obj(id, body, stream){
    offsets[id] = len;
    pushText(id + ' 0 obj\n' + body + '\n');
    if(stream){ push(stream) }
    pushText('\nendobj\n');
  }
  pushText('%PDF-1.4\n');
  var n = jpegs.length;
  var kids = [];
  for(var i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>');
  jpegs.forEach(function(du, i){
    var pageId = 3 + i * 3, contId = pageId + 1, imgId = pageId + 2;
    var content = 'q ' + PTW + ' 0 0 ' + PTH + ' 0 0 cm /Im0 Do Q';
    var cb = enc.encode(content);
    obj(pageId, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PTW + ' ' + PTH + ']'
      + ' /Resources << /XObject << /Im0 ' + imgId + ' 0 R >> >> /Contents ' + contId + ' 0 R >>');
    offsets[contId] = len;
    pushText(contId + ' 0 obj\n<< /Length ' + cb.length + ' >>\nstream\n');
    push(cb);
    pushText('\nendstream\nendobj\n');
    var img = jpegBytes(du);
    offsets[imgId] = len;
    pushText(imgId + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 '
      + '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>\nstream\n');
    push(img);
    pushText('\nendstream\nendobj\n');
  });
  var xref = len;
  var total = 2 + n * 3;
  var x = 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
  for(var k = 1; k <= total; k++){
    x += String(offsets[k] || 0).padStart(10, '0') + ' 00000 n \n';
  }
  x += 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  pushText(x);
  var all = new Uint8Array(len);
  var pos = 0;
  chunks.forEach(function(c){ all.set(c, pos); pos += c.length });
  return new Blob([all], {type: 'application/pdf'});
}

SNSTY.makePDF = function(id){
  var n = findNote(id);
  if(!n) return null;
  if(!hasBody(n)){ App.toast('원고를 먼저 쓰시면 교재를 만들 수 있습니다'); return null }
  var pages = SNSTY.renderPages(n);
  var jpegs = pages.map(function(cv){ return cv.toDataURL('image/jpeg', 0.86) });
  return {blob: pdfFromJpegs(jpegs), name: stuFileName(n, 'pdf'), pages: pages.length};
};

SNSTY.makeText = function(id){
  var n = findNote(id);
  if(!n) return null;
  var s = SNSTY.ensure(n);
  var c = SN.CAT(n.cat);
  var auds = audOfNote(n), kws = tagsOfNote(n);
  var L = [];
  L.push('설교 교재 · 묵상');
  L.push('');
  L.push('제목: ' + (n.title || '제목 없음'));
  L.push('분류: ' + c.name + ((n.seasons || []).length ? ' · ' + seasonName((n.seasons || [])[0]) : ''));
  if(n.date) L.push('날짜: ' + App.fmtDateLong(n.date) + (n.time ? ' ' + n.time : ''));
  if(n.passage) L.push('본문: ' + n.passage);
  if(auds.length) L.push('대상: ' + auds.join(' · '));
  if(kws.length) L.push('키워드: ' + kws.join(' · '));
  L.push('');
  L.push('1. 설교 요약');
  L.push(s.summary || '(여기에 적습니다)');
  L.push('');
  L.push('2. 본문 다시 읽기');
  var refs = noteRefs(n);
  if(!refs.length) L.push('(본문 구절이 비어 있습니다)');
  refs.forEach(function(k){
    var vs = versesOfRef(k) || [];
    L.push('');
    L.push('[개역한글] ' + k);
    vs.forEach(function(o){ L.push(o.v + ' ' + o.t) });
    var rec = kr2Of(k);
    if(rec){
      L.push('');
      L.push('[개역개정] ' + k);
      kr2LineList(rec).map(kr2LineInfo).forEach(function(o){ L.push((o.v ? o.v + ' ' : '') + o.t) });
    }
  });
  L.push('');
  L.push('3. 본문 관찰 · 해석 · 적용');
  L.push('[관찰]'); L.push(s.obs || '(여기에 적습니다)');
  L.push('[해석]'); L.push(s.interp || '(여기에 적습니다)');
  L.push('[적용]'); L.push(s.apply || '(여기에 적습니다)');
  L.push('');
  L.push('4. 나눔 질문');
  var qs = (s.qs || []).filter(function(q){ return String(q || '').trim() });
  if(!qs.length) L.push('(여기에 적습니다)');
  qs.forEach(function(q, i){ L.push((i + 1) + '. ' + q) });
  L.push('');
  L.push('5. 이 주의 묵상');
  (s.days || []).forEach(function(d){
    L.push('[' + d.w + ' ' + String(d.d || '').slice(5).replace('-', '/') + '] ' + (String(d.t || '').trim() || '(여기에 적습니다)'));
  });
  L.push('');
  L.push('6. 기도제목');
  L.push(s.prayer || '(여기에 적습니다)');
  L.push('');
  L.push('박재용 목사 · 글로벌비전교회');
  return {blob: new Blob(['\uFEFF' + L.join('\r\n')], {type: 'text/plain;charset=utf-8'}), name: stuFileName(n, 'txt')};
};

/* 내려받기 / 공유 시트(드라이브) */
SNSTY.save = function(id, kind, how){
  var out = null;
  try{
    out = kind === 'pdf' ? SNSTY.makePDF(id) : SNSTY.makeText(id);
  }catch(e){ console.warn('[교재]', e) }
  if(!out){ App.toast('교재 파일을 만들지 못했습니다'); return }
  App.closeSheet();
  if(how === 'share' && window.REC && REC.shareFile){
    App.toast('보내는 중입니다…');
    REC.shareFile(out.blob, out.name, {title: out.name}).then(function(r){
      App.toast(r === 'shared' ? '공유 시트로 보냈습니다'
        : (r === 'cancel' ? '보내기를 취소했습니다' : '파일로 내려받았습니다'));
    });
    return;
  }
  if(window.REC && REC.downloadBlob){
    REC.downloadBlob(out.blob, out.name).then(function(){ App.toast('내려받았습니다 · ' + out.name) });
  }else{
    App.download(out.name, 'x');
  }
};

SNSTY.dlSheet = function(id){
  var n = findNote(id); if(!n) return;
  if(!hasBody(n)){ App.toast('원고를 먼저 쓰시면 교재를 만들 수 있습니다'); return }
  App.sheet({
    title:'교재 내려받기',
    body:'<div class="stu-dl">'
      + '<button class="stu-dlb" data-action="stu-save" data-id="' + id + '" data-kind="pdf" data-how="down">'
        + '<b>PDF 파일로 내려받기</b><i>인쇄하거나 그대로 나눠 줄 수 있는 A4 교재</i></button>'
      + '<button class="stu-dlb" data-action="stu-save" data-id="' + id + '" data-kind="txt" data-how="down">'
        + '<b>글 파일로 내려받기</b><i>붙여넣어 고칠 수 있는 글 파일</i></button>'
      + '<div class="stu-dlh">드라이브로 보내기</div>'
      + '<button class="stu-dlb" data-action="stu-save" data-id="' + id + '" data-kind="pdf" data-how="share">'
        + '<b>PDF를 드라이브로 보내기</b><i>공유 시트에서 드라이브를 고르시면 됩니다</i></button>'
      + '<button class="stu-dlb" data-action="stu-save" data-id="' + id + '" data-kind="txt" data-how="share">'
        + '<b>글을 드라이브로 보내기</b><i>공유 시트에서 드라이브를 고르시면 됩니다</i></button>'
      + '</div>',
    footer:'<button class="btn" data-action="sheet-close">닫기</button>'
  });
};

/* ── 동작 등록 ────────────────────────────────────────────── */
var SA = App.ACT = App.ACT || {};
SA['stu-open'] = function(el){
  var id = el.getAttribute('data-id') || (ED.rec && ED.rec.id) || (CUR.note && CUR.note.id) || '';
  if(!id) return;
  var st = document.getElementById('snStudy');
  if(st) st.dataset.nid = id;
  SNSTY.open(id);
  if(st) st.dataset.nid = id;
};
SA['stu-close'] = function(){ SNSTY.close() };
SA['stu-send'] = function(el){ SNSTY.send(el.getAttribute('data-id')) };
SA['stu-dl'] = function(el){ SNSTY.dlSheet(el.getAttribute('data-id')) };
SA['stu-save'] = function(el){
  SNSTY.save(el.getAttribute('data-id'), el.getAttribute('data-kind'), el.getAttribute('data-how'));
};
SA['stu-qadd'] = function(){ SNSTY.qadd() };
SA['stu-qdel'] = function(el){ SNSTY.qdel(+el.getAttribute('data-i')) };

window.SNSTY = SNSTY;
})();
