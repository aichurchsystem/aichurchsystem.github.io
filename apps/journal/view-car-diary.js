/* 차량 다이어리 — 차량관리 화면 안의 한 달 치 차량 달력
   2026-11-29 목사님 지시로 메인(홈)에 두었던 것을, 2026-11-30 "차량다이어리는 차량관리 안에 넣고"
   지시에 따라 「차량」 탭(view-vehicle.js) 안으로 옮겼다. 홈 자리에는 목회다이어리 달력이 들어갔다.
   "목회일지에 차량을 다이어리식으로 해가지고, 메인 화면에 한 달 치 다이어리를 넣어서
    그 다이어리를 누를 때마다 내 차량 상태나 차량 일지에 관련된 정보를 알아보게"

   원칙
   · 기록(D.carExpenses)은 읽기만 한다. 새로 쓰는 것은 '보고 있는 달·펼친 날짜'(D.ui) 뿐.
   · 차량 화면(view-vehicle.js)의 카드·수정 화면은 그대로 쓰고, 여기서는 달력만 그린다.
   · 홈이 다른 이유로 다시 그려져도 이 블록 하나가 실패해 홈 전체가 비지 않게 try로 감싼다. */
(function(){
  var DW=['일','월','화','수','목','금','토'];
  var GLYPH={fuel:'⛽',repair:'🛠',wash:'🧼',park:'🅿',tax:'🛡',insp:'🔍',etc:'⋯'};
  var ORDER={fuel:0,repair:1,wash:2,park:3,tax:4,insp:5,etc:6};

  function pad(n){return String(n).padStart(2,'0')}
  function today(){return App.todayKey()}
  function vehicle(){
    try{var v=App.car&&App.car();if(v)return v}catch(e){}
    return (App.D.vehicles||[])[0]||{id:'v1',name:'내 차'};
  }
  /* 그 차의 기록 전부 — 차량이 여러 대여도 지금 차 것만 */
  function allExp(){
    var v=vehicle();
    return (App.D.carExpenses||[]).filter(function(e){
      return e&&e.date&&(e.vehicleId||'v1')===v.id;
    });
  }
  /* 날짜별로 묶는다 { '2026-11-29': [기록…] } */
  function byDate(){
    var map={};
    allExp().forEach(function(e){
      var k=String(e.date).slice(0,10);
      (map[k]=map[k]||[]).push(e);
    });
    Object.keys(map).forEach(function(k){
      map[k].sort(function(a,b){
        var d=(ORDER[a.type]!=null?ORDER[a.type]:9)-(ORDER[b.type]!=null?ORDER[b.type]:9);
        return d||String(a.id||'').localeCompare(String(b.id||''));
      });
    });
    return map;
  }
  /* 보고 있는 달 · 펼친 날짜 (앱을 다시 열어도 그대로) */
  function st(){
    var D=App.D;D.ui=D.ui||{};
    if(!/^\d{4}-\d{2}$/.test(D.ui.carMonth||''))D.ui.carMonth=today().slice(0,7);
    if(D.ui.carDate==null)D.ui.carDate=today();
    return {month:D.ui.carMonth,date:D.ui.carDate};
  }
  /* 금액을 달력 칸에 들어가는 짧은 꼴로 — 118,000 → 11.8만 */
  function short(n){
    n=Number(n)||0;
    if(!n)return '';
    if(n>=10000){
      var v=n/10000;
      return (v>=100||v%1===0?Math.round(v):v.toFixed(1))+'만';
    }
    return App.money(n);
  }
  function sumOf(list){return list.reduce(function(a,e){return a+(+e.amount||0)},0)}

  /* ── 그 달 요약 ── */
  function monthLine(list){
    if(!list.length)return '이 달 차량 기록이 없습니다';
    var fuel=list.filter(function(e){return e.type==='fuel'});
    var repair=list.filter(function(e){return e.type==='repair'});
    var liters=fuel.reduce(function(a,e){return a+(+e.liters||0)},0);
    var miles=list.map(function(e){return +String(e.mileage||'').replace(/[^\d]/g,'')||0}).filter(Boolean);
    var run=miles.length>1?Math.max.apply(null,miles)-Math.min.apply(null,miles):0;
    var total=sumOf(list);
    var out=['<span>'+list.length+'건</span>'];
    if(total)out.push('<span><b>'+App.money(total)+'원</b></span>');
    if(fuel.length)out.push('<span>주유'+(liters?' '+liters.toFixed(1)+'L':' '+fuel.length+'회')+'</span>');
    if(run)out.push('<span>주행 '+App.money(run)+'km</span>');
    if(repair.length)out.push('<span>정비 '+repair.length+'건</span>');
    return out.join('<i>·</i>');
  }

  /* ── 달력 ── */
  function calHTML(m,map){
    var y=+m.slice(0,4), mo=+m.slice(5,7);
    var offset=new Date(y,mo-1,1).getDay();          /* 일요일 시작 */
    var days=new Date(y,mo,0).getDate();
    var t=today(), sel=st().date;
    var out=['<div class="cd-wd">'+DW.map(function(d){return '<i>'+d+'</i>'}).join('')+'</div>',
             '<div class="cd-grid">'];
    var i;
    for(i=0;i<offset;i++)out.push('<span class="cd-d blank"></span>');
    for(i=1;i<=days;i++){
      var k=m+'-'+pad(i), recs=map[k]||[], dow=new Date(y,mo-1,i).getDay();
      var amt=sumOf(recs);
      var dots='',seen={};
      recs.forEach(function(e){
        var ty=App.CTYPE?App.CTYPE(e.type).id:'etc';
        if(seen[ty]||dots.split('<i').length>3)return;
        seen[ty]=1;
        dots+='<i style="background:'+(App.CTYPE?App.CTYPE(ty).color:'#9aa8bd')+'"></i>';
      });
      var cls='cd-d'+(dow===0?' sun':'')+(dow===6?' sat':'')
        +(recs.length?' has':'')+(k===t?' today':'')+(k===sel?' sel':'');
      var label=(mo)+'월 '+i+'일 '+DW[dow]+'요일'
        +(recs.length?' · '+recs.length+'건 '+App.money(amt)+'원':' · 기록 없음');
      out.push('<button class="'+cls+'" type="button" data-action="cd-day" data-date="'+k+'"'
        +' aria-label="'+App.esc(label)+'" aria-pressed="'+(k===sel?'true':'false')+'">'
        +'<i class="dn">'+i+'</i>'
        +(dots?'<span class="cd-dots">'+dots+'</span>':'<span class="cd-dots"></span>')
        +(amt>=10000?'<i class="cd-amt">'+short(amt)+'</i>':'')
        +'</button>');
    }
    while((offset+days)%7){out.push('<span class="cd-d blank"></span>');offset++}
    out.push('</div>');
    return out.join('');
  }

  /* ── 펼친 날의 기록 ── */
  function dayHTML(date,map){
    if(!date)return '<div class="cd-quiet">날짜를 누르면 그날 차량 기록이 보입니다.</div>';
    var recs=map[date]||[];
    var head='<div class="cd-ph"><b>'+App.fmtDate(date)+' '+DW[App.dow(date)]+'요일</b>'
      +'<span class="n">'+(recs.length?recs.length+'건'+(sumOf(recs)?' · '+App.money(sumOf(recs))+'원':''):'기록 없음')+'</span>'
      +'<button class="cd-add" type="button" data-action="cd-add" data-date="'+date+'">＋ 기록</button></div>';
    if(!recs.length)return '<div class="cd-panel">'+head+'<p class="cd-quiet">이 날은 차량 기록이 없습니다.</p></div>';
    var rows=recs.map(function(e){
      var t=App.CTYPE?App.CTYPE(e.type):{name:'기타',color:'#9aa8bd'};
      /* 장소가 비어 있으면 메모의 첫 마디를 제목으로 — '기타 기타'처럼 겹쳐 보이지 않게 */
      var note=String(e.note||'').trim(), bits=note.split('·').map(function(s){return s.trim()}).filter(Boolean);
      var title=e.place||bits[0]||t.name;
      var rest=(e.place?bits:bits.slice(1)).join(' · ');
      var sub=[t.name,e.liters?e.liters+'L':'',e.unit?App.money(e.unit)+'원/L':'',
        e.mileage&&!e.liters?App.money(e.mileage)+'km':'',rest].filter(Boolean).join(' · ');
      var val=(+e.amount||0)?App.money(e.amount)+'<small>원</small>'
        :(e.mileage?App.money(e.mileage)+'<small>km</small>':'—');
      return '<button class="cd-row" type="button" data-action="cd-open" data-ce="'+App.esc(e.id||'')+'"'
        +' style="--c:'+t.color+'">'
        +'<i class="gi">'+(GLYPH[t.id]||'•')+'</i>'
        +'<span class="m"><b>'+App.esc(title)+'</b>'
        +'<i>'+App.esc(sub)+'</i></span>'
        +'<span class="v">'+val+'</span></button>';
    }).join('');
    return '<div class="cd-panel">'+head+'<div class="cd-rows">'+rows+'</div></div>';
  }

  /* ── 한 덩어리 ── */
  function html(){
    var s=st(), map=byDate(), v=vehicle();
    var list=allExp().filter(function(e){return String(e.date).slice(0,7)===s.month});
    var y=+s.month.slice(0,4), mo=+s.month.slice(5,7);
    var km=String(v.mileage||'').replace(/[^\d]/g,'');
    return '<div class="cd-h">'
        +'<span class="cd-k">'+(App.icon?App.icon('car'):'')+'<span>차량 다이어리</span></span>'
        +'<div class="cd-nav">'
          +'<button class="cd-nb" type="button" data-action="cd-move" data-step="-1" aria-label="지난 달">‹</button>'
          +'<b class="cd-m">'+y+'년 '+mo+'월</b>'
          +'<button class="cd-nb" type="button" data-action="cd-move" data-step="1" aria-label="다음 달">›</button>'
          +'<button class="cd-td" type="button" data-action="cd-today">오늘</button>'
        +'</div>'
      +'</div>'
      +'<div class="cd-sum"><span class="sm">'+monthLine(list)+'</span>'
        +(km?'<span class="km">'+App.esc(v.name||'내 차')+' '+App.money(km)+'km</span>':'')
      +'</div>'
      +'<div class="cd-body">'
        +'<div class="cd-cal">'+calHTML(s.month,map)+'</div>'
        +dayHTML(s.date,map)
      +'</div>';
  }

  /* 홈 골격에 넣을 때·기록을 고친 뒤 다시 그릴 때 함께 쓴다 */
  App.carDiaryHTML=function(){
    return '<section class="cd" id="carDiary" aria-label="차량 다이어리">'+html()+'</section>';
  };
  App.carDiaryRefresh=function(){
    try{
      var el=document.getElementById('carDiary');
      if(el)el.innerHTML=html();          /* 홈이 떠 있을 때만 — 다른 화면이면 조용히 넘어간다 */
    }catch(e){console.warn('[car diary] 다시 그리기',e)}
  };

  /* 버튼 — core.js의 문서 단위 위임 리스너가 부른다 */
  App.ACT['cd-move']=function(el){
    var s=st(), y=+s.month.slice(0,4), mo=+s.month.slice(5,7);
    var d=new Date(y,mo-1+(+el.dataset.step||0),1);
    App.D.ui.carMonth=d.getFullYear()+'-'+pad(d.getMonth()+1);
    App.D.ui.carDate='';                   /* 달을 넘기면 날짜는 다시 고르게 둔다 */
    App.save();App.carDiaryRefresh();
  };
  App.ACT['cd-today']=function(){
    App.D.ui.carMonth=today().slice(0,7);
    App.D.ui.carDate=today();
    App.save();App.carDiaryRefresh();
  };
  App.ACT['cd-day']=function(el){
    var k=el.dataset.date;
    if(!k)return;
    App.D.ui.carDate=k;
    App.save();App.carDiaryRefresh();
  };
  App.ACT['cd-open']=function(el){carExpenseEdit(el.dataset.ce)};
  App.ACT['cd-add']=function(el){carExpenseEdit(null,'',el.dataset.date||today())};

  /* 앱을 새로 열면 이번 달·오늘로 돌려 둔다 — 지난달을 보던 상태로 열리면
     '기록이 사라졌다'고 보일 수 있어서 (일지·스케줄 날짜 초기화와 같은 뜻) */
  document.addEventListener('DOMContentLoaded',function(){
    try{
      var D=App.D;if(!D||!D.ui)return;
      var m=today().slice(0,7);
      if(D.ui.carMonth!==m){
        D.ui.carMonth=m;D.ui.carDate=today();App.save();
        if(App.carDiaryRefresh)setTimeout(App.carDiaryRefresh,0);
      }
    }catch(e){console.warn('[car diary] 날짜 초기화',e)}
  });
})();
