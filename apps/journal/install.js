/* ── 목회일지 — 홈 화면에 추가(앱 설치) ─────────────────────────────────
   2026-11-29 박재용 목사님: "QR로 찍었으니까 앱이 깔리게 안 돼 있는데"
   · 크롬이 주는 설치 신호(beforeinstallprompt)를 잡아 상단 설치 버튼을 살린다
   · 카톡·네이버 같은 앱 안 브라우저에서는 설치 자체가 안 되므로 한 줄 띠로 크롬 안내
   · 신호가 없으면 크롬 메뉴(⋮ → 홈 화면에 추가)를 짧게 안내한다
   ※ 저장된 기록(localStorage: 일지·스케줄·상담·차량·맛집 등)은 건드리지 않는다. */
(function(){
  'use strict';
  var HOME='https://aichurchsystem.github.io/Church/journal/';
  var HOST='aichurchsystem.github.io/Church/journal';
  var INTENT='intent://aichurchsystem.github.io/Church/journal/#Intent;scheme=https;'
    +'package=com.android.chrome;'
    +'S.browser_fallback_url=https%3A%2F%2Faichurchsystem.github.io%2FChurch%2Fjournal%2F;end';
  var STYLE_ID='ibStyle';

  /* ── 환경 판별 ── */
  function ua(){return navigator.userAgent||'';}
  function isIOS(){return /iphone|ipad|ipod/i.test(ua())||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
  function isAndroid(){return /android/i.test(ua());}
  function standalone(){
    try{if(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)return true;}catch(e){}
    if(window.navigator.standalone===true)return true;
    return false;
  }
  /* 앱 창으로 열렸을 때, 그것이 '목회일지' 앱인지 가린다.
     목회일지는 start_url 에 ?src=pwa2 를 달고 열리므로 그 표식으로 알아본다.
     (같은 사이트의 운동일지 앱 창에 이 화면이 열리면 표식이 없어 '다른 앱'으로 구분된다) */
  var LAUNCH_KEY='mj.launchedOwnApp';
  function isOwnApp(){
    if(!standalone())return false;
    try{
      if(/[?&]src=pwa2\b/.test(location.search)){sessionStorage.setItem(LAUNCH_KEY,'1');return true;}
      return sessionStorage.getItem(LAUNCH_KEY)==='1';
    }catch(e){return true;}
  }
  function inAppName(){
    var s=ua(),n='';
    if(/KAKAOTALK/i.test(s))n='카톡';
    else if(/NAVER\(inapp|DaumApps/i.test(s))n='네이버';
    else if(/Instagram/i.test(s))n='인스타그램';
    else if(/FBAN|FBAV|FB_IAB/i.test(s))n='페이스북';
    else if(/Line\//i.test(s))n='라인';
    else if(/TikTok|musical_ly/i.test(s))n='틱톡';
    else if(/Snapchat|Pinterest|Discord|MicroMessenger/i.test(s))n='앱';
    else if(/;\s?wv\)|Version\/4\.0 Chrome\/[\d.]+ Mobile Safari/i.test(s))n='앱';
    return n;
  }

  /* ── 작은 도구 ── */
  function $(id){return document.getElementById(id);}
  function toast(msg){
    if(window.App&&App.toast){try{App.toast(msg);return}catch(e){}}
    var t=$('toast');if(!t)return;
    t.textContent=msg;t.classList.add('on');
    clearTimeout(window.__ibT);window.__ibT=setTimeout(function(){t.classList.remove('on')},2600);
  }
  function copyText(text){
    if(navigator.clipboard&&navigator.clipboard.writeText){
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function(res,rej){
      try{
        var t=document.createElement('textarea');
        t.value=text;t.style.position='fixed';t.style.top='-1000px';t.style.opacity='0';
        document.body.appendChild(t);t.select();
        var ok=document.execCommand('copy');t.remove();
        ok?res():rej(new Error('copy'));
      }catch(e){rej(e);}
    });
  }
  function copyHome(btn){
    copyText(HOME).then(function(){
      toast('주소를 복사했습니다. 크롬 주소창에 붙여 넣어 주세요.');
      if(btn){var old=btn.textContent;btn.textContent='복사됨 ✓';
        setTimeout(function(){btn.textContent=old},2400);}
    }).catch(function(){
      toast('복사가 막혔습니다. 주소를 손가락으로 길게 눌러 복사해 주세요.');
    });
  }

  /* ── 스타일(이 파일 하나로 끝나게 여기서 넣는다) ── */
  function css(){
    if($(STYLE_ID))return;
    var s=document.createElement('style');s.id=STYLE_ID;
    s.textContent=[
      /* 앱 안 브라우저 안내 띠 — 한 줄, 큰 글씨 */
      '#ibBar{position:fixed;top:0;left:0;right:0;z-index:80;display:flex;align-items:center;gap:10px;',
      'padding:calc(env(safe-area-inset-top) + 9px) 11px 9px;',
      'background:linear-gradient(180deg,#f7d68e,#e3b05a);color:#1a1206;',
      'box-shadow:0 8px 22px rgba(0,0,0,.34);font-family:inherit}',
      '#ibBar .ib-t{flex:1;min-width:0;font-size:15.5px;font-weight:900;line-height:1.22;letter-spacing:-.02em}',
      '#ibBar .ib-t b{display:block}',
      '#ibBar .ib-t small{display:block;margin-top:4px;font-size:11.5px;font-weight:800;color:#5d4416;',
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:underline;text-underline-offset:2px}',
      '#ibBar .ib-o{flex:0 0 auto;min-width:86px;height:48px;padding:0 12px;border-radius:13px;',
      'background:#161f2b;color:#f8dca2;font-size:15px;font-weight:900;line-height:1.1;letter-spacing:-.02em;',
      'box-shadow:0 4px 12px rgba(0,0,0,.25)}',
      '#ibBar .ib-o:active{transform:translateY(1px)}',
      'body.ib-on{padding-top:var(--ib-h,0px)}',
      'body.ib-on .topbar{top:var(--ib-h,0px)}',
      /* 안내 시트·토스트 공통 */
      '.ib-steps{display:flex;flex-direction:column;gap:9px}',
      '.ib-step{display:flex;gap:10px;align-items:flex-start;padding:11px 12px;border-radius:12px;',
      'border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04)}',
      '.ib-step .n{flex:0 0 24px;height:24px;border-radius:50%;background:#f3c976;color:#20180a;',
      'font-size:13px;font-weight:900;display:flex;align-items:center;justify-content:center}',
      '.ib-step .t{font-size:14.5px;font-weight:700;line-height:1.42;color:#e7eef7}',
      '.ib-step .t b{color:#f3c976}',
      '.ib-lead{font-size:15px;font-weight:800;line-height:1.45;color:#fff;margin:0 0 11px}',
      '.ib-lead b{color:#f3c976}',
      '.ib-addr{margin-top:11px;padding:10px 12px;border-radius:11px;background:rgba(0,0,0,.28);',
      'border:1px solid rgba(255,255,255,.1);font-size:12.5px;font-weight:800;color:#a9b7ca;word-break:break-all}',
      /* 표지 화면에는 상단 줄이 없으므로 오른쪽 아래에 작은 설치 단추를 띄운다 */
      '#ibFab{position:fixed;right:13px;top:calc(env(safe-area-inset-top) + 54px);z-index:45;',
      'display:none;align-items:center;gap:7px;height:40px;padding:0 14px 0 11px;border-radius:20px;',
      'background:rgba(12,19,27,.9);border:1px solid rgba(243,201,118,.55);color:#f8dca2;',
      'font-size:13px;font-weight:900;letter-spacing:-.02em;',
      'box-shadow:0 8px 22px rgba(0,0,0,.45);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}',
      'body.is-cover #ibFab{display:flex}',
      'body.ib-on #ibFab,body.ib-standalone #ibFab{display:none}',
      '#ibFab svg{width:17px;height:17px}'
    ].join('');
    (document.head||document.documentElement).appendChild(s);
  }

  /* ── 상단 설치 버튼 ── */
  function setBtn(show){
    var b=$('btnInstall');
    if(!b)return;
    if(isOwnApp()){b.hidden=true;return;}
    b.hidden=!show;
  }
  function deferred(){return window.__mjBIP||null;}
  /* 설치가 끝났을 때: 단추를 모두 감춘다(기록은 그대로 둔다) */
  function hideAll(){
    setBtn(false);
    document.body.classList.add('ib-standalone');
    var f=$('ibFab');if(f)f.remove();
    var bar=$('ibBar');if(bar){bar.remove();document.body.classList.remove('ib-on');
      document.documentElement.style.setProperty('--ib-h','0px');}
  }

  /* ── 안내 시트 ── */
  function openSheet(title,bodyHtml,footerHtml,after){
    if(window.App&&App.sheet){
      var sheet=App.sheet({title:title,body:bodyHtml,footer:footerHtml});
      if(after)after(sheet||$('scrim'));
      return;
    }
    /* core.js 가 아직 안 떴을 때를 위한 최소 시트 */
    var sc=$('scrim');
    if(!sc)return;
    sc.innerHTML='<div class="sheet" style="background:#0f1722;color:#e7eef7;border-radius:20px;'
      +'width:min(560px,100%);max-height:86vh;overflow:auto;padding:16px">'
      +'<h3 style="margin:0 0 12px;font-size:16px">'+title+'</h3>'
      +'<div>'+bodyHtml+'</div><div style="margin-top:14px;display:flex;gap:8px">'+footerHtml+'</div></div>';
    sc.classList.add('on');
    sc.onclick=function(e){if(e.target===sc)sc.classList.remove('on');};
    if(after)after(sc);
  }
  function wireCopy(root){
    var b=root&&root.querySelector?root.querySelector('[data-ib-copy]'):null;
    if(b)b.addEventListener('click',function(){copyHome(b)});
  }

  /* 크롬 메뉴 안내(설치 신호가 없을 때) */
  function menuGuide(){
    var ios=isIOS();
    var other=standalone();     /* 다른 앱 창에 열린 경우에는 주소부터 크롬으로 옮겨야 한다 */
    var body='<p class="ib-lead">'+(other
        ? '지금 창은 <b>목회일지 앱이 아닙니다</b>. 주소를 크롬에서 열어 설치해 주세요.'
        : '설치 버튼이 안 뜨면 <b>크롬 메뉴</b>에서 직접 깔 수 있습니다.')+'</p>'
      +'<div class="ib-steps">'
      +'<div class="ib-step"><span class="n">1</span><span class="t">'+(other
        ? '아래 <b>주소 복사</b>를 누른 뒤 크롬 주소창에 붙여 넣습니다.'
        : (ios ? '아래쪽 <b>공유</b> 단추를 누릅니다.' : '크롬 <b>오른쪽 위 점 세 개</b>를 누릅니다.'))+'</span></div>'
      +'<div class="ib-step"><span class="n">2</span><span class="t">'+(ios
        ? '<b>홈 화면에 추가</b>를 고릅니다.'
        : '<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 고릅니다.')+'</span></div>'
      +'<div class="ib-step"><span class="n">3</span><span class="t">생긴 <b>목회일지</b> 아이콘을 누르면 앱으로 열립니다.</span></div>'
      +'</div>'
      +'<div class="ib-addr">'+HOST+'</div>';
    var foot='<button class="btn" data-ib-copy>주소 복사</button>'
      +'<button class="btn primary" data-action="sheet-close">확인</button>';
    openSheet('홈 화면에 추가',body,foot,wireCopy);
  }

  /* 앱 안 브라우저 안내(설치 버튼을 눌렀을 때) */
  function appGuide(name){
    var body='<p class="ib-lead">지금은 <b>'+name+'</b> 안에서 열려 있어 <b>앱으로 깔 수 없습니다</b>.<br>크롬으로 열어 주세요.</p>'
      +'<div class="ib-steps">'
      +'<div class="ib-step"><span class="n">1</span><span class="t">아래 <b>크롬으로 열기</b>를 누릅니다.</span></div>'
      +'<div class="ib-step"><span class="n">2</span><span class="t">'+(isAndroid()
        ? '크롬이 열리면 <b>설치</b> 단추를 누릅니다. 없으면 오른쪽 위 <b>점 세 개 → 앱 설치</b>를 고릅니다.'
        : '크롬 주소창에 붙여 넣고 열면 설치할 수 있습니다.')+'</span></div>'
      +'<div class="ib-step"><span class="n">3</span><span class="t">생긴 <b>목회일지</b> 아이콘을 누르면 앱으로 열립니다.</span></div>'
      +'</div>'
      +'<div class="ib-addr">'+HOST+'</div>';
    var foot='<button class="btn" data-ib-copy>주소 복사</button>'
      +'<button class="btn primary" data-ib-open>크롬으로 열기</button>';
    openSheet('크롬에서 열어 주세요',body,foot,function(root){
      wireCopy(root);
      var o=root&&root.querySelector?root.querySelector('[data-ib-open]'):null;
      if(o)o.addEventListener('click',function(){openChrome();});
    });
  }

  /* 크롬으로 열기 — 안드로이드는 크롬 앱을 직접 부른다 */
  function openChrome(){
    if(isAndroid()){
      var done=false;
      try{location.href=INTENT;done=true;}catch(e){}
      if(!done){try{window.open(HOME,'_blank');}catch(e){}}
      /* 크롬이 안 열리면(카톡이 막는 경우) 주소 복사 안내로 넘어간다 */
      setTimeout(function(){
        if(document.hidden||document.visibilityState==='hidden')return;
        toast('크롬이 안 열리면 ⋮ → 다른 브라우저로 열기를 눌러 주세요');
      },1500);
      return;
    }
    if(isIOS()){
      try{location.href='googlechrome://aichurchsystem.github.io/Church/journal/';}catch(e){}
      setTimeout(function(){
        if(document.hidden)return;
        copyHome(null);
      },1200);
      return;
    }
    try{window.open(HOME,'_blank');}catch(e){copyHome(null);}
  }

  /* ── 앱 안 브라우저 띠 ── */
  function drawBar(name){
    if($('ibBar'))return;
    var bar=document.createElement('div');
    bar.id='ibBar';
    bar.setAttribute('role','status');
    bar.innerHTML='<div class="ib-t"><b>'+name+' 안에선 앱을 못 깝니다</b>'
      +'<small id="ibAddr">'+HOST+' — 눌러서 복사</small></div>'
      +'<button type="button" class="ib-o" id="ibOpen">크롬으로<br>열기</button>';
    document.body.appendChild(bar);
    document.body.classList.add('ib-on');
    var measure=function(){
      var h=Math.round(bar.getBoundingClientRect().height);
      if(h>0)document.documentElement.style.setProperty('--ib-h',h+'px');
    };
    measure();setTimeout(measure,80);setTimeout(measure,400);
    window.addEventListener('resize',measure);
    window.addEventListener('orientationchange',function(){setTimeout(measure,220)});
    $('ibOpen').addEventListener('click',openChrome);
    $('ibAddr').addEventListener('click',function(){copyHome(null)});
  }

  /* ── 표지 화면용 설치 단추 ── */
  function drawFab(){
    if($('ibFab')||isOwnApp())return;
    var f=document.createElement('button');
    f.type='button';f.id='ibFab';
    f.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
      +'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      +'<path d="M12 3.5v9M8.5 9l3.5 3.5L15.5 9"/><path d="M4.5 14.5v4a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/></svg>'
      +'<span>앱으로 깔기</span>';
    f.setAttribute('aria-label','홈 화면에 추가');
    document.body.appendChild(f);
    f.addEventListener('click',function(e){e.stopPropagation();installClick();});
  }

  /* ── 설치 버튼 동작 ── */
  function installClick(){
    if(isOwnApp()){toast('이미 앱으로 열려 있습니다.');return;}
    var name=inAppName();
    if(name){appGuide(name);return;}
    var e=deferred();
    if(e&&typeof e.prompt==='function'){
      try{e.prompt();}catch(err){menuGuide();return;}
      var ch=e.userChoice;
      window.__mjBIP=null;
      if(ch&&typeof ch.then==='function'){
        ch.then(function(r){
          var ok=r&&(r.outcome==='accepted');
          if(ok){hideAll();toast('설치했습니다. 바탕화면의 목회일지 아이콘으로 열 수 있습니다.');}
          else{setBtn(true);toast('설치를 취소했습니다. 나중에 다시 누르면 됩니다.');}
        }).catch(function(){setBtn(true)});
      }
      return;
    }
    menuGuide();
  }

  function boot(){
    css();
    var name=inAppName();
    if(isOwnApp())document.body.classList.add('ib-standalone');
    if(name&&!isOwnApp())drawBar(name);
    drawFab();
    setBtn(true);
    var b=$('btnInstall');
    if(b)b.addEventListener('click',installClick);
    if(window.__mjBIP)setBtn(true);
    /* 설치가 끝나면 버튼을 감춘다 */
    window.addEventListener('appinstalled',function(){
      hideAll();
      toast('설치했습니다. 바탕화면의 목회일지 아이콘으로 열 수 있습니다.');
    });
    /* 앱으로 열린 상태로 바뀌면 단추를 감춘다 */
    try{
      var mq=matchMedia('(display-mode: standalone)');
      var onchg=function(){ if(mq.matches)hideAll(); else setBtn(true); };
      if(mq.addEventListener)mq.addEventListener('change',onchg);
      else if(mq.addListener)mq.addListener(onchg);
    }catch(e){}
  }

  window.mjInstall={
    standalone:standalone,isOwnApp:isOwnApp,inAppName:inAppName,menuGuide:menuGuide,
    appGuide:appGuide,openChrome:openChrome,hideAll:hideAll
  };

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);
  else boot();
})();
