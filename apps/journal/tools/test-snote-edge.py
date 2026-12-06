"""가장자리 확인 — 자유 글 노트·구절 여러 개·360px·큰 글씨"""
import sys, json
sys.path.insert(0, '/workspace/work/Church/journal/tools')
import testserver
from playwright.sync_api import sync_playwright

base = testserver.serve()
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 360, 'height': 800}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: errs.append('c:' + m.text[:120]) if m.type == 'error' else None)
    pg.goto(base + '/journal/?go=snote', wait_until='load')
    pg.wait_for_function('window.__mjBooted===true', timeout=25000)
    pg.wait_for_timeout(1500)

    pg.evaluate("""() => { const r=SNOTE.newNote('sun',{title:'자유글', passage:'시 23:1-4', scripture:'오늘은 시 23을 함께 읽습니다.'}); window.__a=r.id; }""")
    pg.wait_for_timeout(800)
    pg.evaluate("() => { SNOTE.closeEditor(); SNOTE.openRead(window.__a) }")
    pg.wait_for_timeout(800)
    print('① 자유글+본문:', json.dumps(pg.evaluate("""() => { const s=document.querySelector('#snRDoc .sn-r-scr');
      return {dual: !!(s&&s.classList.contains('sn-r-scr-dual')), cols:s?s.querySelectorAll('.sn-dual-col').length:0,
        extra:(document.querySelector('.sn-r-extra')||{}).textContent||'',
        w:[...(s?s.querySelectorAll('.sn-dual-col'):[])].map(c=>Math.round(c.getBoundingClientRect().width))} }"""), ensure_ascii=False))
    pg.screenshot(path='/workspace/work/snote-shots/edge-1-free-text.png')

    pg.evaluate("() => { SNOTE.closeRead(); SNOTE.newNote('sun',{title:'여러 구절', scripture:'[개역한글] 시 23:1-4\\n1 여호와는 나의 목자시니\\n\\n[개역한글] 요 3:16\\n16 하나님이 세상을'}) }")
    pg.wait_for_timeout(800)
    pg.evaluate("() => { const n=App.D.snotes[App.D.snotes.length-1]; SNOTE.closeEditor(); SNOTE.openRead(n.id) }")
    pg.wait_for_timeout(900)
    print('② 여러 구절:', json.dumps(pg.evaluate("""() => { const s=document.querySelector('#snRDoc .sn-r-scr');
      return {duals:s?s.querySelectorAll('.sn-dual').length:0, cols:s?s.querySelectorAll('.sn-dual-col').length:0,
        h:[...(s?s.querySelectorAll('.sn-dual-col'):[])].map(c=>Math.round(c.getBoundingClientRect().height)),
        scroll:[...(s?s.querySelectorAll('.sn-dual-col .sn-verses'):[])].map(v=>v.scrollHeight>v.clientHeight+1)} }"""), ensure_ascii=False))
    pg.screenshot(path='/workspace/work/snote-shots/edge-2-multi-360.png')

    pg.evaluate("() => { for(let i=0;i<5;i++){ const b=document.querySelector('[data-action=\"sn-size\"][data-d=\"1\"]'); if(b) b.click() } }")
    pg.wait_for_timeout(700)
    print('③ 큰 글씨:', json.dumps(pg.evaluate("""() => { const v=document.querySelector('#snRDoc .sn-dual-col .sn-verses');
      if(!v) return {none:true};
      return {fs:getComputedStyle(v).fontSize, colW:Math.round(v.closest('.sn-dual-col').getBoundingClientRect().width)} }"""), ensure_ascii=False))
    pg.screenshot(path='/workspace/work/snote-shots/edge-3-big-font.png')
    print('errs', json.dumps(errs[:5], ensure_ascii=False))
    b.close()
