/* 목회다이어리 — 한 달을 한눈에: 교회력 절기·의전색·매일성서정과 + 구글 캘린더 일정
   ────────────────────────────────────────────────────────────────────────────
   2026-11-30 목사님 지시로 「목회다이어리」를 다시 만든다.
   · 2026-11-30 두 번째 지시 — 이 달력을 메인(홈) 인사 띠 아래로 옮기고, 차량 다이어리는 차량관리 안으로.
     같은 부품을 홈(#hmCal)·탭(#sc-calendar) 두 자리에서 그린다(PCD_HOSTS).
   · 같은 날 고침 — 달력 격자가 1일을 늘 첫 칸(일요일)에 놓아 요일 열이 밀렸다.
     1일의 요일만큼 앞달 칸을 비우고 채우도록 고쳤다.
   · 의전색·절기·매일성서정과는 교회력·매일성서정과 자료(2026년 12월 ~ 2027년 12월)에서
     그대로 뽑아 seed-church-calendar.js 에 담았다. (교단 이름은 화면에도 파일에도 남기지 않는다)
   · 구글 캘린더 일정은 App.D.events(calendar.json 자동 동기화)를 그대로 읽어 날짜 칸에 올린다.
     기간이 있는 일정(예: 11/30~12/2 영성대회)은 기간 안의 모든 날에 표시한다.
   · 읽기 전용 — 구글 캘린더 자체는 건드리지 않는다. */

let calOpen=null;

/* ── 날짜·일정 도우미 (다른 화면도 같이 쓴다) ───────────────────────── */
function calView(){return App.D.ui.calTab||'month'}
function calSelected(){return App.D.ui.calDate||App.todayKey()}
function eventsOn(dk){
  return App.D.events.filter(e=>App.evDate(e)===dk)
    .sort((a,b)=>(a.start||'').localeCompare(b.start||''));
}
function timed(e){return (e.start||'').length>10}
function mins(t){const s=t.slice(11,16).split(':').map(Number);return s[0]*60+s[1]}
function hhmm(m){const h=Math.floor(m/60),mm=Math.round(m%60);return `${String(h).padStart(2,'0')}:${String(mm).padStart(2,'0')}`}
function durMin(e){
  if(!timed(e))return 60;
  const a=mins(e.start);
  const b=(e.end&&e.end.length>10)?mins(e.end):a+60;
  return Math.max(30,Math.min(24*60,(b>a?b:a+60)-a));
}
function eventEnd(e){
  if(!timed(e))return '';
  const a=mins(e.start), d=durMin(e);
  return hhmm(a+d);
}
function catBadge(e){const c=App.calCat(e);return `<span class="kbadge" style="--c:${c.color}">${c.name}</span>`}
function syncLine(){
  const s=window.GCal&&window.GCal.state;
  if(!s||(!s.last&&!s.err))return `<span class="sync-chip">구글 캘린더 연결 중…</span>`;
  if(s.err)return `<span class="sync-chip err" title="${App.esc(s.err)}">연동 오류 · 다시 시도</span>`;
  const d=new Date(s.last);
  const t=`${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  return `<span class="sync-chip ok" title="구글 캘린더에서 ${s.count}건을 받았습니다">자동 연동 ${t}</span>`;
}

/* ── 교회력 데이터 ─────────────────────────────────────────────── */
/* 자료 범위 글자 — meta.range(2026-11-29 ~ 2027-12-31)를 「2026년 11월 ~ 2027년 12월」로 */
function pcRangeText(){
  const r=(window.CHURCH_CAL&&window.CHURCH_CAL.meta&&window.CHURCH_CAL.meta.range)||[];
  if(r.length<2)return '';
  const f=s=>`${s.slice(0,4)}년 ${+s.slice(5,7)}월`;
  return `${f(r[0])} ~ ${f(r[1])}`;
}
const PC_COLOR={
  purple :{bar:'#6A1493', soft:'#b98ae0', name:'보라',      note:'대림절·사순절 — 준비와 참회'},
  white  :{bar:'#EFEAD9', soft:'#e8ddc2', name:'흰색',      note:'성탄절·부활절·주현절 — 순결·거룩·기쁨'},
  green  :{bar:'#166833', soft:'#63c48d', name:'녹색',      note:'성령강림절 후 — 생명과 성장'},
  red    :{bar:'#A11912', soft:'#f0837a', name:'붉은색',    note:'성령강림절 — 성령의 역동성'},
  crimson:{bar:'#9C1C29', soft:'#e88a99', name:'검붉은색',  note:'종려주일·고난주간 — 그리스도의 고난'},
  black  :{bar:'#151515', soft:'#98a2b3', name:'검은색',    note:'성금요일 — 애도 (교회력 색상은 아닙니다)'}
};
const PC_ORDER=['purple','white','green','red','crimson','black'];

/* 절기 이름으로 그 뜻을 찾는다 (PDF 2~3쪽 설명을 줄인 것) */
const PC_SEASON_INFO=[
  ['대림절','그리스도의 오심을 기다리며 준비하는 절기입니다. 사순절의 어두운 보라와 달리 기다림의 설레임을 담은 밝은 보라색을 씁니다.'],
  ['성탄절 후','성탄절기입니다. 예수 그리스도의 탄생을 이어서 기념하며 흰색을 씁니다.'],
  ['성탄절','하나님의 아들이며 세상의 구세주이신 예수 그리스도의 탄생을 축하하는 날입니다. 흰색은 탄생의 기쁨을 뜻합니다.'],
  ['주현절','1월 6일. 예수님의 신적인 능력과 정체성이 드러난 것을 기념합니다. 흰색은 그리스도의 신적 권위와 기쁨을 나타냅니다.'],
  ['주님수세','예수님의 세례를 주일에 기념하며 세례의 중요성을 다시 강조하는 날입니다. 흰색은 순결을 뜻합니다.'],
  ['재의수요일','사순절의 시작입니다. 참회로 시작되는 수요일이며, 이때부터 짙고 어두운 보라색을 씁니다.'],
  ['종려','사순절 여섯째 주일로 고난주일이라고도 부릅니다. 이날부터 고난주간이 시작됩니다. 보라색을 권장하며 교회의 결정에 따라 붉은색을 쓸 수 있습니다.'],
  ['사순절','예수 그리스도의 고난과 죽음을 생각하는 주일을 제외한 40일의 절기입니다. 주된 정서는 참회이며 짙고 어두운 보라색을 씁니다.'],
  ['성금요일','사순절의 절정입니다. 주님의 죽음을 애도하는 뜻으로 달력에는 검은색으로 표시하며, 교회력의 색상은 아닙니다.'],
  ['부활절','부활하신 그리스도의 승리를 50일 동안 경축하는 절기입니다. 흰색은 부활 승리의 기쁨을 뜻합니다.'],
  ['부활주일','죽음을 이기신 그리스도의 부활을 기념하는 교회력의 가장 중요한 경축일입니다. 흰색을 씁니다.'],
  ['주님승천','부활절에서 40일째 되는 날입니다. 예수 그리스도께서 하늘로 승천하신 날로 승리와 즐거움의 날입니다.'],
  ['성령강림','부활절 후 50일째 되는 날입니다. 약속하신 성령이 임하신 날이며, 성령의 역동성을 표현하는 밝고 기운찬 붉은색을 씁니다.'],
  ['삼위일체','성령강림주일 다음에 오는 주일입니다. 삼위일체 신학에 근거한 경축일이며 흰색을 씁니다.'],
  ['산상변모','예수님의 산상 변모를 기념하는 주일입니다. 흰색을 씁니다.'],
  ['왕이신그리스도','교회력의 가장 마지막 주일입니다. 다시 오실 예수 그리스도에 대한 기독론을 담은 날이며 흰색을 씁니다.'],
  ['성령강림절후','성령강림절 후 비절기기간입니다. 교육과 목회와 선교로 교회가 성장하는 시기이며, 성장을 상징하는 녹색을 씁니다.']
];
function pcInfo(s){
  if(!s)return null;
  for(const [k,v] of PC_SEASON_INFO){ if(s.indexOf(k)>=0) return {key:k,text:v} }
  return null;
}
function pcDay(dk){
  try{ return (window.CHURCH_CAL&&window.CHURCH_CAL.days&&window.CHURCH_CAL.days[dk])||null }catch(e){ return null }
}
function pcColors(d){
  const c=(d&&d.c)||[];
  return c.filter(k=>PC_COLOR[k]);
}
function pcColorNames(d){
  return pcColors(d).map(k=>PC_COLOR[k].name).join(' + ');
}
/* 같은 보라라도 대림절은 밝은 보라, 사순절은 짙은 보라 — 절기에 맞춰 뜻을 적는다 */
function pcColorNote(title,k){
  const s=title||'';
  if(k==='purple'){
    if(/사순절|재의수요일|종려|고난/.test(s))return '사순절 — 참회 (짙고 어두운 보라)';
    if(/대림절/.test(s))return '대림절 — 기다림과 준비 (밝은 보라)';
    return '보라 — 준비와 참회';
  }
  return PC_COLOR[k].note;
}

/* 기간이 있는 일정 — 구글 종일 일정의 끝(end)은 '다음 날'이라 하루 뺀다 */
function evRange(e){
  const s=e.start||''; if(!s) return null;
  const from=s.slice(0,10);
  const endStr=e.end||s;
  let to=endStr.slice(0,10)||from;
  const allDay=(s.length<=10)||!!e.allDay;
  if(allDay){
    if(to>from)to=App.addDays(to,-1);
  }else{
    const t=endStr.slice(11,16);
    if(to>from&&(!t||t==='00:00'))to=App.addDays(to,-1);
  }
  if(to<from)to=from;
  return {from,to};
}
function evOnDay(e,dk){
  const r=evRange(e);
  return !!r&&dk>=r.from&&dk<=r.to;
}
function pcdEventsMap(from,to){
  const map={};
  (App.D.events||[]).forEach(e=>{
    const r=evRange(e); if(!r)return;
    if(r.to<from||r.from>to)return;
    let a=r.from<from?from:r.from, b=r.to>to?to:r.to, guard=0;
    while(a<=b&&guard++<400){ (map[a]=map[a]||[]).push(e); a=App.addDays(a,1); }
  });
  Object.keys(map).forEach(k=>{
    map[k].sort((x,y)=>{
      const ax=timed(x)?1:0, ay=timed(y)?1:0;
      if(ax!==ay)return ax-ay;
      return (x.start||'').localeCompare(y.start||'')||String(x.summary).localeCompare(String(y.summary));
    });
  });
  return map;
}

/* 좁은 칸에서는 '05:30' 대신 '5:30' */
function pcdShortTime(t){const s=(t||'').slice(11,16);return s.replace(/^0/,'')}
/* 그 주의 주일 절기 — 평일 칸에는 절기 이름이 없으니 앞 주일을 찾아 '… 주간'으로 쓴다 */
function pcdWeekSeason(dk){
  for(let i=0;i<7;i++){
    const k=App.addDays(dk,-i);
    const d=pcDay(k);
    if(d&&d.s)return d.s;
  }
  return '';
}

/* ── 화면 ─────────────────────────────────────────────────────── */
/* 같은 달력 부품을 두 곳에서 쓴다 — 「홈」의 목회다이어리와 「목회다이어리」 탭.
   보는 달·고른 날은 화면마다 따로 둔다(홈에서 넘겨본 달이 탭의 달을 바꾸지 않게). */
const PCD_HOSTS=[
  {id:'sc-calendar',panel:'pcdPanel',  month:'calMonth',  date:'calDate',  scope:'tab'},
  {id:'hmCal',      panel:'hmPcdPanel',month:'hmCalMonth',date:'hmCalDate',scope:'home'}
];
function pcdHost(id){ return PCD_HOSTS.filter(h=>h.id===id)[0]||PCD_HOSTS[0] }
function pcdHostOf(el){ const w=(el&&el.closest)?el.closest('.pcd'):null; return pcdHost(w?w.dataset.host:'') }
function pcdState(h){
  const D=App.D,today=App.todayKey();D.ui=D.ui||{};
  if(!/^\d{4}-\d{2}$/.test(D.ui[h.month]||''))D.ui[h.month]=today.slice(0,7);
  if(typeof D.ui[h.date]!=='string')D.ui[h.date]=(h.scope==='tab'?today:'');
  return {m:D.ui[h.month],sel:D.ui[h.date]||''};
}
function pcdMonthName(m){ return `${+m.slice(0,4)}년 ${+m.slice(5,7)}월` }
/* 교단 주제 띠는 두지 않는다 — 2026-11-30 목사님 지시("우리 교단 것이 아니니 다이어리에서 다 빼줘").
   달력 머리는 달 이동·일정/절기/기념일 수·의전색 범례만 남긴다. */
/* 홈은 좁으니 이 달에 실제로 쓰인 색만 (onlyUsed) 한 줄로 */
function pcdLegend(monthCols,onlyUsed,nRed){
  const used={};
  (monthCols||[]).forEach(k=>{used[k]=1});
  const list=(onlyUsed&&monthCols&&monthCols.length)?PC_ORDER.filter(k=>used[k]):PC_ORDER;
  const redChip=nRed
    ? `<span class="lg red on" title="구글 캘린더에서 빨간색으로 지정한 일정"><i></i>빨강 지정 ${nRed}</span>`
    : '';
  return `<div class="pcd-legend">${list.map(k=>{
    const c=PC_COLOR[k];
    return `<span class="lg ${used[k]?'on':''}" title="${App.esc(c.note)}"><i style="background:${c.bar}"></i>${c.name}</span>`;
  }).join('')}${redChip}</div>`;
}

/* 달력 한 벌의 HTML — host(h)가 「어느 화면인지」를 정한다 */
function pcdHTML(h){
  const D=App.D;
  const today=App.todayKey();
  const st=pcdState(h), m=st.m, sel=st.sel;
  const y=+m.slice(0,4), mo=+m.slice(5,7);
  /* 그 달 1일의 요일만큼 앞달 칸을 비우고 격자를 1일 앞에서부터 채운다.
     1일을 첫 칸(일요일)에 그대로 넣던 탓에 요일 열이 밀렸다 — 2026-11-30 고침 */
  const lead=new Date(y,mo-1,1).getDay();          /* 일=0 */
  const daysIn=new Date(y,mo,0).getDate();
  const weeks=Math.ceil((lead+daysIn)/7);
  const mFirst=`${m}-01`;
  const start=App.addDays(mFirst,-lead);
  const gridEnd=App.addDays(start,weeks*7-1);
  const evMap=pcdEventsMap(start,gridEnd);

  /* 이 달에 쓰인 의전색 · 절기 · 기념일 수 */
  const monthCols=[];let nSeason=0,nMark=0,nEv=0,nDays=0,firstData='';
  for(let i=0;i<daysIn;i++){
    const k=App.addDays(mFirst,i);
    const d=pcDay(k);
    if(d){ nDays++; if(!firstData)firstData=k;
      (d.c||[]).forEach(c=>{if(monthCols.indexOf(c)<0)monthCols.push(c)});
      if(d.s)nSeason++; nMark+=(d.m||[]).length }
    nEv+=(evMap[k]||[]).length;
  }
  /* 자료는 2026년 12월 ~ 2027년 12월 — 그 밖의 달은 그렇다고 밝힌다 */
  const rng=pcRangeText();
  const note=nDays===0
    ? `<div class="pcd-note">이 달은 교회력·성서정과 자료${rng?`(${rng})`:''} 범위 밖입니다. 교회력 색과 성서정과 없이 <b>구글 캘린더 일정만</b> 보입니다.</div>`
    : (nDays<daysIn?`<div class="pcd-note">교회력·성서정과 자료는 <b>${+firstData.slice(5,7)}월 ${+firstData.slice(8,10)}일</b>부터 실려 있습니다. 그 앞 날짜는 구글 일정만 보입니다.</div>`:'');
  const monthEv=(D.events||[]).filter(e=>{const r=evRange(e);return r&&r.to>=mFirst&&r.from<=App.addDays(mFirst,daysIn-1)}).length;
  /* 구글 캘린더에서 빨강으로 지정한 일정 수 (이 달) */
  const nRed=(D.events||[]).filter(e=>{const r=evRange(e);return r&&App.evRed(e)&&r.to>=mFirst&&r.from<=App.addDays(mFirst,daysIn-1)}).length;

  let cells='';
  for(let i=0;i<weeks*7;i++){
    const k=App.addDays(start,i);
    cells+=pcdCell(k,m,sel,today,evMap[k]||[]);
  }

  return `
  <div class="pcd ${h.scope==='home'?'pcd--home':''}" data-host="${h.id}">
    <div class="pcd-top">
      <div class="pcd-nav">
        <button class="pcd-ar" type="button" data-action="cal-move" data-step="-1" aria-label="이전 달">‹</button>
        <button class="pcd-mt" type="button" data-action="pcd-months" aria-label="달 고르기">${pcdMonthName(m)}<span>${m.slice(5,7)==='12'&&m.slice(0,4)==='2026'?'대림절 시작':''}</span></button>
        <button class="pcd-ar" type="button" data-action="cal-move" data-step="1" aria-label="다음 달">›</button>
        <button class="btn sm ghost pcd-today" type="button" data-action="cal-today">오늘</button>
        <span class="pcd-sync">${syncLine()}</span>
      </div>
      <div class="pcd-sub">
        <span>일정 <b>${monthEv}</b>건</span><span>절기 <b>${nSeason}</b></span><span>기념일 <b>${nMark}</b></span>
      </div>
      ${pcdLegend(monthCols,h.scope==='home',nRed)}
      ${note}
    </div>
    <div class="pcd-body">
      <div class="pcd-cal">
        <div class="pcd-wd">${['일','월','화','수','목','금','토'].map((d,i)=>`<span class="${i===0?'sun':i===6?'sat':''}">${d}</span>`).join('')}</div>
        <div class="pcd-grid">${cells}</div>
      </div>
      ${sel?pcdPanel(sel,h):pcdPrompt(h)}
    </div>
  </div>`;
}

/* 홈은 날짜를 누르기 전까지 상세를 접어 둔다 — 첫 화면이 길어지지 않게 */
function pcdPrompt(h){
  return `<div class="pcd-panel pcd-prompt" id="${h.panel}">
    <div class="pcd-hint">날짜를 누르면 그날의 절기·의전색·매일성서정과·일정이 여기 펼쳐집니다.</div>
  </div>`;
}

/* 화면에 그린다 — 호스트(홈·탭)마다 자기 자리에 */
function pcdRender(h){
  const el=document.getElementById(h.id);
  if(!el)return;
  el.innerHTML=pcdHTML(h);
}
/* 「목회다이어리」 탭 — core.js 등이 이 이름으로 부른다 */
function renderCalendar(){ pcdRender(PCD_HOSTS[0]) }
/* 「홈」의 목회다이어리 — view-home.js 가 골격을 그린 뒤 부른다 */
window.pcdHomeRender=function(){ pcdRender(PCD_HOSTS[1]) };

function pcdCell(k,m,sel,today,evs){
  const d=pcDay(k);
  const inM=k.slice(0,7)===m;
  const dow=App.dow(k);
  const cols=pcColors(d);
  const bars=cols.length
    ? `<span class="pcd-bars">${cols.map(c=>`<i style="background:${PC_COLOR[c].bar}"></i>`).join('')}</span>`
    : `<span class="pcd-bars bare"></span>`;
  const cn=cols.length?PC_COLOR[cols[0]].soft:'#3a4657';
  const season=(d&&d.s)?`<span class="pcd-s" style="color:${cn}">${App.esc(d.s)}</span>`:'';
  const marks=(d&&d.m&&d.m.length)?`<span class="pcd-m">${App.esc(d.m.join(' · '))}</span>`:'';
  const shown=evs.slice(0,2);
  const evHTML=shown.map(e=>{
    const red=App.evRed(e);
    return `<span class="pcd-ev${red?' red':''}"><i style="background:${red?'#ffffff':App.calCat(e).color}"></i><b>${timed(e)?pcdShortTime(e.start):'종일'}</b><em>${App.esc(e.summary)}</em></span>`;
  }).join('');
  const more=evs.length>shown.length?`<span class="pcd-more">＋${evs.length-shown.length}</span>`:'';
  return `<button class="pcd-cell ${inM?'':'out'} ${dow===0?'sun':''} ${dow===6?'sat':''} ${k===today?'today':''} ${k===sel?'sel':''}" type="button"
    data-action="pcd-day" data-date="${k}" aria-label="${App.fmtDate(k)}${d&&d.s?' '+App.esc(d.s):''} 일정 ${evs.length}건">
    ${bars}
    <span class="pcd-in">
      <span class="pcd-dn">${+k.slice(8,10)}</span>
      ${season}${marks}
      <span class="pcd-evs">${evHTML}${more}</span>
    </span>
  </button>`;
}

/* 날짜 하나의 상세 — 절기·의전색 뜻, 매일성서정과, 구글 일정 */
function pcdPanel(dk,h){
  h=h||PCD_HOSTS[0];
  const d=pcDay(dk);
  const evs=eventsOn(dk).concat((App.D.events||[]).filter(e=>{
    const r=evRange(e); return r&&App.evDate(e)!==dk&&dk>=r.from&&dk<=r.to;
  })).sort((a,b)=>{
    const ax=timed(a)?1:0, ay=timed(b)?1:0;
    if(ax!==ay)return ax-ay;
    return (a.start||'').localeCompare(b.start||'');
  });
  const dt=App.dateObj(dk);
  const isToday=dk===App.todayKey();
  const cols=pcColors(d);
  const wk=d&&d.s?'':pcdWeekSeason(dk);
  const title=d&&d.s?d.s:(wk?wk+' 주간':'');
  const info=pcInfo(d&&d.s?d.s:wk);
  const seasonBox=(title||cols.length)
    ? `<div class="pcd-sbox" style="--pc:${cols.length?PC_COLOR[cols[0]].bar:'#3a4657'};--pcs:${cols.length?PC_COLOR[cols[0]].soft:'#8b98ab'}">
         <span class="sb"></span>
         <div class="sbt">
           <b>${App.esc(title||PC_COLOR[cols[0]].name+' 예전색')}</b>
           <span>${cols.length?pcColorNames(d)+' · '+(cols.length>1?'고난주간 — 보라·붉은색 가운데 하나를 골라 씁니다':pcColorNote(title,cols[0])):'의전색 표기 없음'}</span>
         </div>
       </div>`:'';
  const marks=(d&&d.m&&d.m.length)
    ? `<div class="pcd-marks">${d.m.map(x=>`<span>${App.esc(x)}</span>`).join('')}</div>`:'';
  const readRows=(d&&d.r&&d.r.length)
    ? d.r.map(x=>`<li><i>${pcdBookTag(x)}</i><b>${App.esc(x)}</b></li>`).join('')
    : `<li class="none">이 날은 달력에 본문이 실려 있지 않습니다</li>`;
  const altRows=(d&&d.a&&d.a.length)
    ? `<div class="pcd-alt"><h5>준연속 읽기 <i>달력 오른쪽 이탤릭 본문</i></h5><ul>${d.a.map(x=>`<li><b>${App.esc(x)}</b></li>`).join('')}</ul></div>`:'';
  const evRows=evs.length
    ? evs.map(e=>{
        const multi=evRange(e), span=multi&&multi.to>multi.from;
        return `<button class="pcd-evrow${App.evRed(e)?' red':''}" type="button" data-action="ev-edit" data-ev="${e.id}">
          <span class="t">${timed(e)?mnTime(e.start)+(span?'…':''):'종일'}</span>
          <span class="b">
            <b>${App.esc(e.summary)}</b>
            <i>${[span?`${+multi.from.slice(5,7)}/${+multi.from.slice(8,10)}~${+multi.to.slice(5,7)}/${+multi.to.slice(8,10)}`:'',
                  e.location?App.esc(e.location):''].filter(Boolean).join(' · ')}</i>
          </span>
          <span class="ar">›</span>
        </button>`}).join('')
    : `<div class="pcd-noev">이 날은 일정이 없습니다</div>`;
  return `<div class="pcd-panel" id="${h.panel}">
    <div class="pcd-ph">
      <span class="d">${dt.getMonth()+1}월 ${dt.getDate()}일</span>
      <span class="w">${App.DW[dt.getDay()]}요일</span>
      ${isToday?'<span class="tg">오늘</span>':''}
      <span class="n">일정 ${evs.length}건</span>
    </div>
    ${seasonBox}
    ${info?`<div class="pcd-mean">${info.text}</div>`:''}
    ${marks}
    <div class="pcd-sec">
      <h4>매일성서정과</h4>
      <ul class="pcd-read">${readRows}</ul>
      ${altRows}
    </div>
    <div class="pcd-sec">
      <h4>구글 캘린더 일정</h4>
      ${evRows}
    </div>
    <div class="pcd-acts">
      <button class="btn sm primary" type="button" data-action="ev-add" data-date="${dk}">＋ 일정</button>
      <button class="btn sm" type="button" data-action="pcd-journal" data-date="${dk}">오늘의 일지</button>
      <button class="btn sm ghost" type="button" data-action="go-cal-day" data-date="${dk}">스케줄에서 보기</button>
    </div>
  </div>`;
}
function pcdBookTag(t){
  const b=(t||'').replace(/^또는\s*/,'').split(/\s/)[0];
  if(b==='시')return '시편';
  if(['마','막','눅','요'].indexOf(b)>=0)return '복음서';
  if(['창','출','레','민','신','수','삿','룻','삼상','삼하','왕상','왕하','대상','대하','스','느','에','욥','잠','전','아','사','렘','애','겔','단','호','욜','암','옵','욘','미','나','합','습','학','슥','말'].indexOf(b)>=0)return '구약';
  return '신약';
}

/* 날짜를 누르면 그날 상세가 화면에 들어오게 — 위임 처리(ACT) 한 곳에서만 그린다 */
function pcdScrollPanel(hostId){
  if(window.innerWidth>=900)return;
  const host=document.getElementById(hostId||'sc-calendar');
  if(!host)return;
  const p=host.querySelector('.pcd-panel');
  if(!p)return;
  const r=p.getBoundingClientRect();
  if(r.top>window.innerHeight*0.52||r.top<0){
    setTimeout(()=>{const q=host.querySelector('.pcd-panel');if(q)q.scrollIntoView({behavior:'smooth',block:'start'})},60);
  }
}

/* ── 달 고르기 ── */
let pcdSheetHost='sc-calendar';
function pcdMonthSheet(){
  const cur=pcdState(pcdHost(pcdSheetHost)).m;
  const years=[2026,2027];
  const block=(y)=>`<div class="pcd-my"><b>${y}년</b><div class="pcd-mgrid">${
    Array.from({length:12},(_,i)=>{
      const mm=`${y}-${String(i+1).padStart(2,'0')}`;
      const has=(window.CHURCH_CAL&&window.CHURCH_CAL.days&&window.CHURCH_CAL.days[mm+'-15'])||(window.CHURCH_CAL&&window.CHURCH_CAL.days&&window.CHURCH_CAL.days[mm+'-01']);
      return `<button class="${mm===cur?'on':''} ${has?'':'off'}" type="button" data-action="pcd-goto" data-month="${mm}">${i+1}월</button>`;
    }).join('')}</div></div>`;
  App.sheet({title:'달 고르기',body:years.map(block).join('')});
}

/* ── ACT ─────────────────────────────────────────────────────── */
/* core.js의 달력 버튼을 이 화면 것으로 바꾼다 — 홈·탭 두 자리를 모두 안다 */
App.ACT['cal-move']=el=>{
  const h=pcdHostOf(el),D=App.D;
  const [y,mm]=pcdState(h).m.split('-').map(Number);
  const d=new Date(y,mm-1+(+el.dataset.step||0),1);
  D.ui[h.month]=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  if(h.scope==='home')D.ui[h.date]='';      /* 달을 넘기면 상세는 접는다 */
  App.save();pcdRender(h);
};
App.ACT['cal-today']=el=>{
  const h=pcdHostOf(el),D=App.D,t=App.todayKey();
  D.ui[h.month]=t.slice(0,7);D.ui[h.date]=t;
  App.save();pcdRender(h);pcdScrollPanel(h.id);
};
App.ACT['cal-day']=el=>{
  const h=pcdHostOf(el);App.D.ui[h.date]=el.dataset.date;App.save();pcdRender(h);pcdScrollPanel(h.id);
};
App.ACT['pcd-day']=el=>{
  const h=pcdHostOf(el),D=App.D,k=el.dataset.date;
  if(!k)return;
  D.ui[h.date]=k;D.ui[h.month]=k.slice(0,7);App.save();
  pcdRender(h);pcdScrollPanel(h.id);
};
App.ACT['pcd-months']=el=>{pcdSheetHost=pcdHostOf(el).id;pcdMonthSheet()};
App.ACT['pcd-goto']=el=>{
  const h=pcdHost(pcdSheetHost),D=App.D;
  D.ui[h.month]=el.dataset.month;
  if(h.scope==='home')D.ui[h.date]='';
  App.closeSheet();App.save();pcdRender(h);
};
App.ACT['pcd-journal']=el=>{
  const h=pcdHostOf(el);
  const dk=el.dataset.date||pcdState(h).sel||App.todayKey();
  App.D.ui.journalDate=dk;App.D.ui.jMonth=dk.slice(0,7);App.D.ui.jCal=false;App.save();
  App.go('journal');
};

/* ── 일정 → 일지 ── */
function eventToJournal(id){
  const ev=App.D.events.find(x=>x.id===id);if(!ev)return;
  const dk=App.evDate(ev);
  const cat=/강의|특강|교육|세미나|강연|포럼/.test(ev.summary)?'lecture':/선교/.test(ev.summary)?'mission':'church';
  App.D.journal.push({id:App.uid('j'),date:dk,time:timed(ev)?mnTime(ev.start):'',
    title:ev.summary,place:ev.location||'',amount:0,cat,status:'done',note:ev.note||'',by:''});
  ev.status='done';
  App.save();renderCalendar();
  App.toast('오늘 일지에 기록했습니다');
}

/* ── 일정 편집 (그대로 살려 둔 기능) ───────────────────────────── */
function eventEdit(id,date){
  const D=App.D;
  const e=id?D.events.find(x=>x.id===id):{id:'',uid:'',start:(date||App.todayKey())+'T09:00:00',end:'',summary:'',location:'',desc:'',status:'plan',note:'',lecture:false,org:'',audience:'',fee:''};
  if(!e)return;
  const dk=App.evDate(e), tm=timed(e)?e.start.slice(11,16):'';
  App.sheet({
    title:id?'일정 수정':'일정 추가',
    body:`<label class="fld"><span>일정 이름</span><input id="eSum" value="${App.esc(e.summary)}" placeholder="예: 노회 월례회"></label>
      <div class="row2">
        <label class="fld"><span>날짜</span><input id="eDate" type="date" value="${dk}"></label>
        <label class="fld"><span>시간 (비우면 종일)</span><input id="eTime" type="time" value="${tm}"></label>
      </div>
      <label class="fld"><span>장소</span><input id="eLoc" value="${App.esc(e.location)}"></label>
      <label class="fld"><span>설명</span><textarea id="eDesc">${App.esc(e.desc)}</textarea></label>`,
    footer:`${id?'<button class="btn danger" data-del>삭제</button>':''}<button class="btn" data-x2>취소</button><button class="btn primary" data-save>저장</button>`
  });
  const sc=document.getElementById('scrim');
  sc.querySelector('[data-x2]').onclick=App.closeSheet;
  sc.querySelector('[data-save]').onclick=()=>{
    const sum=sc.querySelector('#eSum').value.trim();
    if(!sum){App.toast('일정 이름을 적어 주세요');return}
    const dt=sc.querySelector('#eDate').value||dk;
    const tm2=sc.querySelector('#eTime').value;
    const start=tm2?`${dt}T${tm2}:00`:dt;
    const obj={summary:sum,start,end:start,location:sc.querySelector('#eLoc').value.trim(),
      desc:sc.querySelector('#eDesc').value.trim()};
    if(id){
      Object.assign(e,obj);
    }else{
      D.events.push(Object.assign({id:App.uid('ev'),uid:'',src:'me',status:'plan',note:'',allDay:!tm2},obj));
    }
    App.save();App.closeSheet();
    if(D.ui.tab==='calendar')renderCalendar();else App.render();
    App.toast('저장했습니다');
  };
  if(id){
    sc.querySelector('[data-del]').onclick=()=>{
      D.events=D.events.filter(x=>x.id!==id);App.D.events=D.events;
      App.save();App.closeSheet();
      if(App.D.ui.tab==='calendar')renderCalendar();else App.render();
      App.toast('일정을 지웠습니다');
    };
  }
}
