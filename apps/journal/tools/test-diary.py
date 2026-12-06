"""목회다이어리 검증 — 로컬 서버를 띄우고 헤드리스 크롬으로 확인한다.
   실행: python3 tools/test-diary.py [--live]
"""
import json, os, sys, threading, mimetypes, http.server, socketserver, urllib.parse

ROOT='/workspace/work/Church'
SHOTS='/workspace/shots'
os.makedirs(SHOTS,exist_ok=True)

class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        u=urllib.parse.urlsplit(self.path); p=urllib.parse.unquote(u.path)
        fp=os.path.join(ROOT,p.lstrip('/'))
        if p.endswith('/') or os.path.isdir(fp): fp=os.path.join(fp,'index.html')
        if not os.path.isfile(fp): self.send_error(404); return
        data=open(fp,'rb').read()
        ctype=mimetypes.guess_type(fp)[0] or 'application/octet-stream'
        if fp.endswith('.js'): ctype='application/javascript; charset=utf-8'
        elif fp.endswith('.json'): ctype='application/json; charset=utf-8'
        elif fp.endswith('.html'): ctype='text/html; charset=utf-8'
        elif fp.endswith('.css'): ctype='text/css; charset=utf-8'
        self.send_response(200); self.send_header('Content-Type',ctype)
        self.send_header('Content-Length',str(len(data))); self.send_header('Cache-Control','no-store')
        self.end_headers(); self.wfile.write(data)
    def log_message(self,*a): pass

srv=socketserver.TCPServer(('127.0.0.1',0),H); srv.allow_reuse_address=True
port=srv.server_address[1]
threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].startswith('http') else f'http://127.0.0.1:{port}/journal/'
print('URL',URL)

from playwright.sync_api import sync_playwright
errs=[]
out={}
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--no-sandbox'])
    for label,vp in (('mobile',{'width':390,'height':844}),('desktop',{'width':1280,'height':900})):
        ctx=b.new_context(viewport=vp,device_scale_factor=2)
        pg=ctx.new_page()
        pg.on('console',lambda m: errs.append((label,'console',m.type,m.text[:200])) if m.type=='error' else None)
        pg.on('pageerror',lambda e: errs.append((label,'pageerror',str(e)[:300])))
        pg.on('response',lambda r: errs.append((label,'http',r.status,r.url)) if r.status>=400 else None)
        pg.goto(URL,wait_until='load')
        pg.wait_for_function('window.__mjBooted===true',timeout=30000)
        pg.wait_for_timeout(1500)
        # 탭에서 들어가기
        info=pg.evaluate("""() => {
          const t=document.querySelector('[data-tab="calendar"]');
          return {tab:!!t, label:t?t.textContent.trim():'', nTabs:document.querySelectorAll('#tabs .tab').length};
        }""")
        out[label+'_tab']=info
        # 표지 → 메인(타일) → 목회다이어리 타일
        pg.evaluate("App.go('home')"); pg.wait_for_timeout(600)
        tile=pg.query_selector('.mtile[data-tab="calendar"]')
        out[label+'_tile']=bool(tile)
        if tile: tile.click()
        else: pg.evaluate("App.go('calendar')")
        pg.wait_for_timeout(1200)
        def snap(mon=None):
            if mon: pg.evaluate("(m)=>{App.D.ui.calMonth=m;App.D.ui.calDate=m+'-15';App.save();renderCalendar()} ",mon)
            pg.wait_for_timeout(500)
            return pg.evaluate("""() => {
              const grid=document.querySelector('.pcd-grid');
              const cells=[...document.querySelectorAll('.pcd-cell')];
              const bars=[...document.querySelectorAll('.pcd-cell .pcd-bars i')].map(i=>getComputedStyle(i).backgroundColor);
              const uniq=[...new Set(bars)];
              return {cells:cells.length, colors:uniq,
                sw:document.documentElement.scrollWidth, iw:window.innerWidth,
                title:(document.querySelector('.pcd-mt')||{}).textContent||'',
                seasons:[...document.querySelectorAll('.pcd-s')].slice(0,8).map(e=>e.textContent),
                evs:[...document.querySelectorAll('.pcd-ev')].slice(0,6).map(e=>e.textContent),
                panel:(document.querySelector('.pcd-ph')||{}).textContent||'',
                reads:[...document.querySelectorAll('.pcd-read li')].map(e=>e.textContent)};
            }""")
        out[label+'_dec2026']=snap('2026-12')
        pg.screenshot(path=SHOTS+f'/diary-{label}.png',full_page=False)
        out[label+'_mar2027']=snap('2027-03')
        pg.screenshot(path=SHOTS+f'/diary-{label}-mar.png',full_page=False)
        out[label+'_may2027']=snap('2027-05')
        out[label+'_nov2027']=snap('2027-11')
        # 날짜 칸 누르기 → 상세
        pg.evaluate("()=>{App.D.ui.calMonth='2026-12';App.D.ui.calDate='2026-12-25';App.save();renderCalendar()}")
        pg.wait_for_timeout(400)
        out[label+'_xmas']=pg.evaluate("""() => ({
          panel:(document.querySelector('.pcd-ph')||{}).textContent,
          season:(document.querySelector('.pcd-sbox b')||{}).textContent,
          reads:[...document.querySelectorAll('.pcd-read li')].map(e=>e.textContent),
          color:(document.querySelector('.pcd-sbox')?getComputedStyle(document.querySelector('.pcd-sbox')).getPropertyValue('--pc'):'')
        })""")
        pg.screenshot(path=SHOTS+f'/diary-{label}-xmas.png',full_page=True)
        # 다른 탭이 살아 있는지
        out[label+'_others']=pg.evaluate("""() => {
          const r={};
          ['home','journal','schedule','workout','report'].forEach(t=>{
            try{App.go(t);r[t]=(document.getElementById('sc-'+t).innerHTML.length>20)}catch(e){r[t]='ERR '+e.message}
          });
          App.go('calendar');
          return r;
        }""")
        # 다른 화면에서 하단 탭바의 「목회다이어리」 탭으로 들어가기
        pg.evaluate("App.go('journal')"); pg.wait_for_timeout(400)
        tb=pg.evaluate("""() => {
          const b=document.querySelector('#tabs [data-tab="calendar"]');
          if(!b) return {found:false};
          const r=b.getBoundingClientRect();
          return {found:true,vis:r.width>4&&r.height>4&&r.top<window.innerHeight,label:b.textContent.trim()};
        }""")
        out[label+'_tabbar']=tb
        try:
            pg.click('#tabs [data-tab="calendar"]',timeout=4000)
            pg.wait_for_timeout(700)
            out[label+'_tabclick']=pg.evaluate("()=>({tab:App.D.ui.tab, cells:document.querySelectorAll('.pcd-cell').length})")
        except Exception as e:
            out[label+'_tabclick']='ERR '+str(e)[:80]
        ctx.close()
    b.close()
srv.shutdown()
print(json.dumps(out,ensure_ascii=False,indent=1))
print('--- errors')
for e in errs[:40]: print(e)
print('errors total',len(errs))
