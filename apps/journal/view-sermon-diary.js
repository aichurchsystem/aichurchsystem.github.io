/* 예배 일지 — 「설교」 화면 안의 다이어리형 월 달력 (2026-11-29 목사님 지시)
   "한 달, 설교 스케줄을 넣어 줘. 새벽예배, 그리고 주일예배 … 다이어리처럼 날짜 표현해 가지고 …
    설교 페이지를 하나 만들어서 … 예배 일지 안에."
   "위에 다이어리를 검색해서 내가 다음 달이나 전 달이나 달을 조사할 수 있도록도 해 줘."
   "청소년 포커스 예배가 둘째 주, 넷째 주 있으니까 거기도 설교 관련된 것들 만들어 줘."
   2026-11-29 이름 정정 — 「주일 포커스 예배」가 아니라 「G/FOCUS 예배」(알파벳 G). 매월 둘째·넷째 주 토요일 오전 10:00.

   원칙
   · 예배 규칙은 App.SLOTS 한 곳에만 둔다 — 한 줄 더하면 그 예배가 모든 달에 그대로 붙는다.
   · 기록은 D.sermons 를 그대로 읽고 쓴다(설교 화면과 같은 자료). 새로 두는 상태는
     '보고 있는 달·고른 날'뿐이다(D.ui.sermonMonth·sermonDay).
   · 자동으로 채우는 본문은 이미 정해진 자료만 쓴다:
       새벽 = 매일성경(seed-verses.js → D.verses) / 주일 = 163편(seed-sermons.js → D.sermons).
     자료가 없는 달·날짜는 빈 칸으로 둔다. 없는 본문을 지어내지 않는다. */
(function(){
  var DW=['일','월','화','수','목','금','토'];
  function pad(n){return String(n).padStart(2,'0')}
  function today(){return App.todayKey()}
  function mkey(k){return String(k||'').slice(0,7)}
  function esc(s){return App.esc(s)}

  /* ── 예배 슬롯 ────────────────────────────────────────────────
     on(dateObj) 이 참인 날에 그 예배 칸이 생긴다. */
  App.SLOTS=[
    {id:'dawn', name:'새벽 예배', short:'새벽', theme:'dawn', color:'#e8b04b',
      note:'매일 · 토요일은 없음', verse:true,
      on:function(d){return d.getDay()!==6}},
    {id:'sun', name:'주일 예배', short:'주일', theme:'sun', color:'#57ce93',
      note:'일요일',
      on:function(d){return d.getDay()===0}},
    {id:'wed', name:'수요 예배', short:'수요', theme:'wed', color:'#82a9e6',
      note:'수요일',
      on:function(d){return d.getDay()===3}},
    {id:'night', name:'철야 예배', short:'철야', theme:'night', color:'#b79cff',
      note:'금요일',
      on:function(d){return d.getDay()===5}},
    {id:'staff', name:'GV청소년선교회 간사 예배', short:'간사', theme:'staff', color:'#6fd2d2',
      note:'매주 화요일',
      on:function(d){return d.getDay()===2}},
    {id:'focus', name:'G/FOCUS 예배', short:'G/FOCUS', theme:'focus', color:'#bcd35f',
      note:'둘째·넷째 주 토요일 오전 10:00',
      on:function(d){return d.getDay()===6&&[2,4].indexOf(Math.ceil(d.getDate()/7))>=0}}
  ];
  var SLOT={};
  App.SLOTS.forEach(function(s){SLOT[s.id]=s});
  /* 옛 기록은 slot 이 없으니 테마로 되짚는다(새벽·수요·철야·주일) */
  var THEME_SLOT={dawn:'dawn',sun:'sun',wed:'wed',night:'night',staff:'staff',focus:'focus'};

  /* ── 상태 ── */
  function defaultMonth(){
    var t=today();
    /* 2026년 11월에 처음 열면 12월부터 — 새벽 본문(매일성경)이 채워져 있는 달을 먼저 보여 준다 */
    if(mkey(t)==='2026-11')return '2026-12';
    return mkey(t);
  }
  function st(){
    var D=App.D;D.ui=D.ui||{};
    if(!/^\d{4}-\d{2}$/.test(D.ui.sermonMonth||''))D.ui.sermonMonth=defaultMonth();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(D.ui.sermonDay||''))D.ui.sermonDay='';
    return {month:D.ui.sermonMonth,day:D.ui.sermonDay};
  }
  function moveMonth(step){
    var s=st(),y=+s.month.slice(0,4),mo=+s.month.slice(5,7);
    var d=new Date(y,mo-1+step,1);
    App.D.ui.sermonMonth=d.getFullYear()+'-'+pad(d.getMonth()+1);
    App.D.ui.sermonDay='';              /* 달을 넘기면 날짜는 다시 고르게 둔다 */
    App.save();
  }

  /* ── 자료 ── */
  var _verseMap=null;
  function verseOf(k){
    if(!_verseMap){
      _verseMap={};
      var put=function(v){if(v&&v.date&&!(_verseMap[v.date]||{}).passage)_verseMap[v.date]=v};
      (window.SEED_VERSES||[]).forEach(put);
      (App.D.verses||[]).forEach(put);   /* 기기에 있는 본문(목사님이 고친 것)이 먼저 */
    }
    return _verseMap[k]||null;
  }
  function sermonsOf(k){
    return (App.D.sermons||[]).filter(function(s){return s&&s.date===k});
  }
  function slotOfRecord(s){
    if(!s)return '';
    if(s.slot&&SLOT[s.slot])return s.slot;
    return THEME_SLOT[s.theme]||'';
  }
  function findRecord(recs,slotId){
    for(var i=0;i<recs.length;i++){if(slotOfRecord(recs[i])===slotId)return recs[i]}
    return null;
  }
  function extraRecords(recs){
    return recs.filter(function(s){
      var id=slotOfRecord(s);
      if(!id)return true;                              /* 외부 강의 같은 다른 테마 */
      return findRecord(recs,id)!==s;                   /* 같은 칸에 이미 붙은 것 말고 */
    });
  }

  /* 그 날의 칸 전부 — {slot, date, rec, passage, extra:[]} */
  function daySlots(k){
    var d=App.dateObj(k),recs=sermonsOf(k),out=[];
    App.SLOTS.forEach(function(sl){
      if(!sl.on(d))return;
      var rec=findRecord(recs,sl.id);
      var ps=rec&&rec.passage?rec.passage:(sl.verse?(verseOf(k)||{}).passage||'':'');
      out.push({slot:sl,date:k,rec:rec,passage:ps});
    });
    return out;
  }
  function filled(v){return !!(v.rec||v.passage)}

  /* ── 달력 ── */
  function cellHTML(k,dow,list){
    var t=today(),s=st();
    var n=+k.slice(8,10);
    var marks=list.map(function(x){
      var on=filled(x);
      return '<i class="m'+(on?' on':'')+(x.rec?' rec':'')+'" style="--c:'+x.slot.color+'">'+x.slot.short+'</i>';
    }).join('');
    var cls='sj-d'+(dow===0?' sun':'')+(dow===6?' sat':'')+(k<t?' past':'')+(k===t?' today':'')+(k===s.day?' sel':'');
    var label=App.fmtDate(k)+' '+DW[dow]+'요일 · '+(list.length?list.filter(filled).length+'/'+list.length+'칸 채움':'예배 없음');
    return '<button class="'+cls+'" type="button" data-action="sj-day" data-date="'+k+'"'
      +' aria-label="'+esc(label)+'" aria-pressed="'+(k===s.day?'true':'false')+'">'
      +'<i class="dn">'+n+'</i><span class="ms">'+marks+'</span></button>';
  }
  function calHTML(m){
    var y=+m.slice(0,4),mo=+m.slice(5,7);
    var offset=new Date(y,mo-1,1).getDay(),days=new Date(y,mo,0).getDate();
    var out=['<div class="sj-wd">'+DW.map(function(d){return '<i>'+d+'</i>'}).join('')+'</div>',
             '<div class="sj-grid">'];
    var i;
    for(i=0;i<offset;i++)out.push('<span class="sj-d blank"></span>');
    for(i=1;i<=days;i++){
      var k=m+'-'+pad(i);
      out.push(cellHTML(k,new Date(y,mo-1,i).getDay(),daySlots(k)));
    }
    var tail=(offset+days)%7;
    if(tail)for(i=tail;i<7;i++)out.push('<span class="sj-d blank"></span>');
    out.push('</div>');
    return out.join('');
  }

  /* ── 고른 날의 칸 ── */
  function statusText(v){
    var t=today();
    if(v.rec){
      var s=App.SSTATUS[v.rec.status];
      return s?s.label:'기록';
    }
    if(v.passage)return '본문';
    return v.date<t?'빈칸':'준비';
  }
  function playLink(rec){
    if(!rec)return '';
    var url=rec.youtube||(rec.youtubeId?'https://youtu.be/'+rec.youtubeId:'');
    if(!url)return '';
    return '<a class="sj-play" href="'+esc(url)+'" target="_blank" rel="noopener" '
      +'aria-label="'+esc((rec.title||'설교')+' 영상 열기')+'">▶</a>';
  }
  function rowHTML(v){
    var sl=v.slot,t=today(),f=filled(v),rec=v.rec;
    var title=rec?(rec.title||'제목 없음'):'';
    var sub=v.passage?('<i class="ps">'+esc(v.passage)+'</i>'):'';
    var line='';
    if(f){
      line=(title?'<em class="tt">'+esc(title)+'</em>':'')+sub;
    }else{
      line='<span class="ph">'+(v.date<t?'기록이 없습니다':'눌러서 제목·본문 넣기')+'</span>';
    }
    return '<div class="sj-row'+(f?' has':'')+(v.date<t?' past':'')+(v.date===t?' now':'')+'" style="--c:'+sl.color+'">'
      +'<button class="sj-b" type="button" data-action="sj-open" data-date="'+v.date+'" data-slot="'+sl.id+'"'
      +(rec?' data-s="'+esc(rec.id||'')+'"':'')
      +' aria-label="'+esc(App.fmtDate(v.date)+' '+sl.name+(v.rec?' 수정':' 추가'))+'">'
      +'<i class="bar"></i>'
      +'<span class="m"><b>'+esc(sl.name)+'</b>'+line+'</span>'
      +'<span class="st">'+statusText(v)+'</span>'
      +'</button>'+playLink(rec)+'</div>';
  }
  function extraRow(rec){
    var th=App.THEME(rec.theme),t=today();
    return '<div class="sj-row has etc" style="--c:'+th.color+'">'
      +'<button class="sj-b" type="button" data-action="sj-open" data-s="'+esc(rec.id||'')+'"'
      +' aria-label="'+esc(App.fmtDate(rec.date)+' '+th.name+' 수정')+'">'
      +'<i class="bar"></i>'
      +'<span class="m"><b>'+esc(th.name)+'</b>'
      +'<em class="tt">'+esc(rec.title||'제목 없음')+'</em>'
      +(rec.passage?'<i class="ps">'+esc(rec.passage)+'</i>':'')+'</span>'
      +'<span class="st">'+statusText({rec:rec,date:rec.date})+'</span>'
      +'</button>'+playLink(rec)+'</div>';
  }
  function panelHTML(m){
    var s=st(),k=s.day;
    if(!k||mkey(k)!==m){
      return '<div class="sj-panel"><p class="sj-quiet">날짜를 누르면 그날 예배와 설교가 여기 펼쳐집니다.</p></div>';
    }
    var list=daySlots(k),recs=sermonsOf(k),extras=extraRecords(recs);
    var filledN=list.filter(filled).length;
    var head='<div class="sj-ph"><b>'+esc(App.fmtDate(k))+' '+DW[App.dow(k)]+'요일</b>'
      +'<span class="n">예배 '+list.length+(filledN?' · 채움 '+filledN:' · 아직 빈칸')+'</span></div>';
    var rows=list.map(rowHTML).join('')+(extras.length?extras.map(extraRow).join(''):'');
    if(!list.length&&!extras.length)rows='<p class="sj-quiet">이 날은 정해진 예배가 없습니다.</p>';
    return '<div class="sj-panel">'+head+'<div class="sj-rows">'+rows+'</div></div>';
  }

  /* ── 이 달 요약 ── */
  function monthStat(m){
    var y=+m.slice(0,4),mo=+m.slice(5,7),days=new Date(y,mo,0).getDate(),n=0,f=0,rec=0;
    for(var i=1;i<=days;i++){
      var k=m+'-'+pad(i);
      daySlots(k).forEach(function(v){n++;if(filled(v))f++;if(v.rec)rec++});
    }
    return {all:n,fill:f,rec:rec};
  }

  /* ── 화면 ── */
  function html(){
    var s=st(),m=s.month,y=+m.slice(0,4),mo=+m.slice(5,7);
    var stt=monthStat(m);
    return '<div class="sj-head">'
        +'<button class="sj-back" type="button" data-action="sj-list">‹ 설교 노트</button>'
        +'<span class="sj-k">'+sermonIcon()+'<span>예배 일지</span></span>'
      +'</div>'
      +'<div class="sj-nav">'
        +'<button class="sj-nb" type="button" data-action="sj-move" data-step="-1" aria-label="지난 달">‹</button>'
        +'<b class="sj-m">'+y+'년 '+mo+'월</b>'
        +'<button class="sj-nb" type="button" data-action="sj-move" data-step="1" aria-label="다음 달">›</button>'
        +'<button class="sj-td" type="button" data-action="sj-today">오늘</button>'
      +'</div>'
      +'<div class="sj-sum"><span class="sm">예배 <b>'+stt.all+'</b>칸 · 채움 <b>'+stt.fill+'</b>'
        +(stt.rec?' · 설교 기록 <b>'+stt.rec+'</b>':'')+'</span></div>'
      +'<div class="sj-body"><div class="sj-cal">'+calHTML(m)+'</div>'+panelHTML(m)+'</div>'
      +'<div class="sj-foot">'+App.SLOTS.map(function(sl){
          return '<i style="--c:'+sl.color+'"><b></b>'+esc(sl.name)+' <em>'+esc(sl.note)+'</em></i>';
        }).join('')+'</div>';
  }
  function sermonIcon(){
    return '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" '
      +'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      +'<path d="M4.5 5.2h6.2a2.3 2.3 0 0 1 2.3 2.3v11.3a1.8 1.8 0 0 0-1.8-1.8H4.5z"/>'
      +'<path d="M19.5 5.2h-6.2a2.3 2.3 0 0 0-2.3 2.3v11.3a1.8 1.8 0 0 1 1.8-1.8h6.7z"/></svg>';
  }

  /* 「설교」 화면이 부른다 */
  window.renderSermonDiary=function(){
    var el=document.getElementById('sc-sermons');
    if(!el)return;
    el.innerHTML=html();
  };
  App.sermonDiaryHTML=html;

  /* ── 버튼 ── */
  App.ACT['sj-page']=function(){
    App.D.ui.sermonPage='diary';
    /* 처음 들어가면 이번 달(11월이면 12월)로 맞춘다 */
    if(!/^\d{4}-\d{2}$/.test(App.D.ui.sermonMonth||''))App.D.ui.sermonMonth=defaultMonth();
    App.save();
    /* 메인 타일 등 다른 화면에서 불러도 설교 화면으로 넘어간다 */
    if((App.D.ui.tab||'')!=='sermons')App.go('sermons');
    else renderSermons();
    window.scrollTo({top:0,behavior:'instant'});
  };
  App.ACT['sj-list']=function(){
    App.D.ui.sermonPage='hub';
    App.save();renderSermons();window.scrollTo({top:0,behavior:'instant'});
  };
  App.ACT['sj-move']=function(el){
    moveMonth(+el.dataset.step||0);
    var el2=document.getElementById('sc-sermons');
    if(el2)el2.innerHTML=html();
  };
  App.ACT['sj-today']=function(){
    var t=today();
    App.D.ui.sermonMonth=mkey(t);App.D.ui.sermonDay=t;App.save();
    var el=document.getElementById('sc-sermons');
    if(el)el.innerHTML=html();
  };
  App.ACT['sj-day']=function(el){
    var k=el.dataset.date;if(!k)return;
    App.D.ui.sermonDay=(App.D.ui.sermonDay===k?'':k);
    App.save();
    var sc=document.getElementById('sc-sermons');
    if(sc)sc.innerHTML=html();
  };
  /* 칸을 누르면 — 기록이 있으면 그 설교를, 없으면 그 예배·날짜로 새로 쓴다 */
  App.ACT['sj-open']=function(el){
    var id=el.dataset.s,date=el.dataset.date,slotId=el.dataset.slot;
    if(id&&(App.D.sermons||[]).some(function(s){return s.id===id})){sermonEdit(id);return}
    var sl=SLOT[slotId]||null;
    if(!sl)return;
    var verse=sl.verse?(verseOf(date)||{}):{};
    sermonEdit(null,sl.theme,{
      date:date,slot:sl.id,theme:sl.theme,
      place:'글로벌비전교회',
      passage:verse.passage||''
    });
  };

  /* 앱을 다시 열어도 보던 달을 그대로 둔다 — 위의 st()가 처음 한 번만
     이번 달(2026년 11월이면 12월)로 맞춘다. */
})();
