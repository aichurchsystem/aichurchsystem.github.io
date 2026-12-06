"""배포 주소에서 확인 — https://aichurchsystem.github.io/Church/journal/
   실행: LD_LIBRARY_PATH=... python3 tools/test-live.py [URL]"""
import json, os, sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'https://aichurchsystem.github.io/Church/journal/'
SHOTS = '/workspace/shots'
os.makedirs(SHOTS, exist_ok=True)
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    for label, seed in (('A 새 기기', None), ('B 기존 자료 있는 기기', 'keep')):
        ctx = b.new_context(viewport={'width': 430, 'height': 940}, device_scale_factor=2)
        if seed:
            # 기존 자료를 심어 두려면 같은 출처에서 한 번 연 뒤 localStorage 를 넣고 다시 연다
            pass
        pg = ctx.new_page()
        pg.on('console', lambda m: errs.append((label, m.type, m.text[:150])) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append((label, 'pageerror', str(e)[:250])))
        pg.on('response', lambda r: errs.append((label, 'http', r.status, r.url)) if r.status >= 400 else None)
        pg.goto(URL, wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=30000)
        pg.wait_for_timeout(1200)
        if seed:
            pg.evaluate("""() => {
              const D=App.D;
              D.verses=[{id:'mine1',date:'2026-12-05',passage:'내가 직접 적은 본문',note:'메모 보존 확인'}];
              D.notes=[{id:'n1',text:'목회 메모 보존 확인',date:'2026-11-28'}];
              App.save(); localStorage.removeItem('mj.seedVerses');
            }""")
            pg.reload(wait_until='load')
            pg.wait_for_function('window.__mjBooted===true', timeout=30000)
            pg.wait_for_timeout(1000)
        data = pg.evaluate("""() => {
          const D=App.D, ds=(D.verses||[]).map(v=>v.date).sort();
          return { n:ds.length, first:ds[0], last:ds[ds.length-1], dup:ds.length!==new Set(ds).size,
                   nov30:(D.verses||[]).find(v=>v.date==='2026-11-30')||null,
                   dec31:(D.verses||[]).find(v=>v.date==='2026-12-31')||null,
                   mine:(D.verses||[]).find(v=>v.id==='mine1')||null,
                   d05:(D.verses||[]).filter(v=>v.date==='2026-12-05').length,
                   notes:(D.notes||[]).length, marker:localStorage.getItem('mj.seedVerses'),
                   sw:!!navigator.serviceWorker.controller, ver:App.VERSION, file:location.pathname };
        }""")
        print(label, json.dumps(data, ensure_ascii=False))
        pg.evaluate("document.querySelector('[data-tab=\"schedule\"]').click()")
        pg.wait_for_timeout(900)
        card = pg.evaluate("""() => {
          const c=document.querySelector('.card.sch-verses');
          if(!c) return null;
          return { hint:c.querySelector('.hint').textContent.trim(),
                   shown:c.querySelectorAll('.verse').length,
                   firstP:c.querySelector('.verse .p').textContent.trim(),
                   more:(c.querySelector('[data-vshow="1"]')||{}).textContent||'' };
        }""")
        print(label, '카드:', json.dumps(card, ensure_ascii=False))
        if label.startswith('A'):
            btn = pg.query_selector('.card.sch-verses [data-vshow="1"]')
            if btn:
                btn.click()
                pg.wait_for_timeout(700)
            print(label, '펼침:', pg.evaluate("""() => {
              const c=document.querySelector('.card.sch-verses');
              const ps=[...c.querySelectorAll('.verse .p')].map(n=>n.textContent.replace('오늘','').trim());
              return {shown:c.querySelectorAll('.verse').length, hasNov30:ps.includes('이사야 42:1-42:25'),
                      hasDec31:ps.includes('이사야 66:1-66:24')};
            }"""))
            pg.locator('.card.sch-verses').screenshot(path=f'{SHOTS}/live-1-verses.png')
        pg.close()
        ctx.close()
    b.close()
print('오류/4xx:', json.dumps(errs, ensure_ascii=False))
