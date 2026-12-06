"""홈 목회다이어리·차량 다이어리 이동 검증 — 로컬 서버 + 헤드리스 크롬
   실행: python3 tools/test-home-cal.py [URL]
   · 홈: 인사 띠 아래 목회다이어리 달력이 있고, 차량 다이어리는 없다
   · 달력: 모든 칸의 요일 열이 실제 요일과 맞는다(2026-12, 2027-03 등)
   · 상세: 날짜를 누르면 그날 절기·성서정과·일정이 펼쳐진다
   · 차량 탭: 차량 다이어리가 안에서 동작한다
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

ALIGN="""() => {
  const host=document.querySelector('.pcd[data-host][data-host="hmCal"], #hmCal .pcd, .pcd');
  const root=document.querySelector('.pcd');
  if(!root) return {err:'no .pcd'};
  const cells=[...root.querySelectorAll('.pcd-cell')];
  const bad=[];
  cells.forEach((c,i)=>{
    const k=c.dataset.date, col=i%7;
    if(App.dow(k)!==col) bad.push({k,col,dow:App.dow(k)});
  });
  const at=(k)=>{const c=cells.find(x=>x.dataset.date===k);
    return c?{col:cells.indexOf(c)%7,dow:App.dow(k),cls:c.className}:null};
  return {cells:cells.length, weeks:cells.length/7, bad:bad.slice(0,10), nbad:bad.length,
    dec1:at('2026-12-01'), dec6:at('2026-12-06'), dec25:at('2026-12-25'),
    mar1:at('2027-03-01'), mar7:at('2027-03-07'), mar28:at('2027-03-28')};
}"""

errs=[]
out={}
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    for label,vp in (('mobile',{'width':390,'height':844}),('desktop',{'width':1280,'height':900})):
        b=pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote','--disable-software-rasterizer'])
        ctx=b.new_context(viewport=vp,device_scale_factor=2)
        pg=ctx.new_page()
        pg.on('console',lambda m: errs.append((label,'console',m.type,m.text[:200])) if m.type=='error' else None)
        pg.on('pageerror',lambda e: errs.append((label,'pageerror',str(e)[:300])))
        pg.on('response',lambda r: errs.append((label,'http',r.status,r.url)) if r.status>=400 else None)
        pg.goto(URL,wait_until='load')
        pg.wait_for_function('window.__mjBooted===true',timeout=30000)
        pg.wait_for_timeout(1500)          # 부팅의 마지막 화면 이동까지 기다린다
        pg.evaluate("App.go('home')"); pg.wait_for_timeout(1200)

        out[label+'_home']=pg.evaluate("""() => {
          const h=document.getElementById('sc-home');
          return {
            hero: !!h.querySelector('.mnh'),
            hmCal: !!document.getElementById('hmCal'),
            pcd: !!h.querySelector('#hmCal .pcd'),
            carDiaryOnHome: !!h.querySelector('#carDiary'),
            tiles: h.querySelectorAll('.mtile').length,
            order: [...h.children[0].children].map(e=>e.className.split(' ')[0]).slice(0,4),
            title: (h.querySelector('#hmCal .pcd-mt')||{}).textContent||'',
            theme: (h.querySelector('#hmCal .pcd-theme')||{}).textContent||'',
            legend: [...h.querySelectorAll('#hmCal .pcd-legend .lg')].map(e=>e.textContent),
            cells: h.querySelectorAll('#hmCal .pcd-cell').length,
            prompt: !!h.querySelector('#hmCal .pcd-prompt'),
            panel: !!h.querySelector('#hmCal .pcd-panel'),
            sw: document.documentElement.scrollWidth, iw: window.innerWidth,
            homeH: document.querySelector('.mnhome').getBoundingClientRect().height
          };
        }""")
        out[label+'_home_align']=pg.evaluate(ALIGN)
        pg.screenshot(path=SHOTS+f'/home-cal-{label}.png',full_page=False)

        # 홈 달력에서 날짜 누르기 → 상세 펼침
        pg.evaluate("()=>{const b=document.querySelector('#hmCal .pcd-cell[data-date=\"2026-12-06\"]');App.D.ui.hmCalMonth='2026-12';renderCalendar();window.pcdHomeRender&&pcdHomeRender()}")
        pg.wait_for_timeout(400)
        cell=pg.query_selector('#hmCal .pcd-cell[data-date="2026-12-06"]')
        if cell: cell.click()
        pg.wait_for_timeout(800)
        out[label+'_home_pick']=pg.evaluate("""() => {
          const p=document.querySelector('#hmCal .pcd-panel');
          return {panelId:p?p.id:'', head:(p&&p.querySelector('.pcd-ph')?p.querySelector('.pcd-ph').textContent:''),
                  season:(p&&p.querySelector('.pcd-sbox b')?p.querySelector('.pcd-sbox b').textContent:''),
                  reads:[...(p?p.querySelectorAll('.pcd-read li'):[])].map(e=>e.textContent).slice(0,4),
                  evs:[...(p?p.querySelectorAll('.pcd-evrow'):[])].map(e=>e.textContent.slice(0,40)),
                  sel:App.D.ui.hmCalDate, cal:App.D.ui.calDate};
        }""")
        pg.screenshot(path=SHOTS+f'/home-cal-{label}-pick.png',full_page=True)

        # 탭 쪽 달력도 요일 맞는지
        pg.evaluate("App.go('calendar')"); pg.wait_for_timeout(800)
        out[label+'_tab_align']=pg.evaluate(ALIGN)

        # 여러 달 — 칸마다 요일 열이 실제 요일과 같은지, 이름 있는 날들이 제 칸에 있는지
        SWEEP="""() => {
          const res={};
          const months=['2026-12','2027-01','2027-03','2027-04','2027-05','2027-11','2027-12'];
          const spot={'2026-12-01':2,'2026-12-06':0,'2026-12-25':5,'2027-03-01':1,'2027-03-07':0,'2027-03-28':0,'2027-04-04':0};
          const host=App.D.ui.tab==='home'?'hmCal':'sc-calendar';
          const key=App.D.ui.tab==='home'?'hmCalMonth':'calMonth';
          const draw=App.D.ui.tab==='home'?window.pcdHomeRender:renderCalendar;
          months.forEach(m=>{
            App.D.ui[key]=m; if(App.D.ui.tab==='home')App.D.ui.hmCalDate='';
            App.save(); draw();
            const root=document.getElementById(host).querySelector('.pcd');
            const cells=[...root.querySelectorAll('.pcd-cell')];
            const bad=[];
            cells.forEach((c,i)=>{ if(App.dow(c.dataset.date)!==i%7) bad.push(c.dataset.date); });
            const first=cells[0]?cells[0].dataset.date:'';
            const sp={};
            Object.keys(spot).forEach(k=>{
              const c=cells.find(x=>x.dataset.date===k);
              if(c) sp[k]={col:cells.indexOf(c)%7,want:spot[k],ok:cells.indexOf(c)%7===spot[k]};
            });
            res[m]={cells:cells.length,weeks:cells.length/7,first,bad:bad.slice(0,5),nbad:bad.length,spot:sp};
          });
          return res;
        }"""
        out[label+'_home_sweep']=pg.evaluate("App.go('home');"+SWEEP)
        out[label+'_tab_sweep']=pg.evaluate("App.go('calendar');"+SWEEP)

        # 상세 패널의 요일 글자가 실제 요일과 같은지
        out[label+'_panel_wd']=pg.evaluate("""()=>{
          App.go('calendar');
          const out={};
          [['2026-12-06','일요일'],['2026-12-25','금요일'],['2027-03-01','월요일'],['2027-03-28','일요일']].forEach(([k,want])=>{
            App.D.ui.calMonth=k.slice(0,7); App.D.ui.calDate=k; App.save(); renderCalendar();
            const ph=document.querySelector('#sc-calendar .pcd-ph');
            out[k]={text:ph?ph.textContent.replace(/\s+/g,' ').trim():'', want, ok:!!ph&&ph.textContent.indexOf(want)>=0};
          });
          return out;
        }""")
        out[label+'_tab_sw']=pg.evaluate("()=>({sw:document.documentElement.scrollWidth,iw:window.innerWidth})")
        pg.screenshot(path=SHOTS+f'/home-cal-{label}-tab.png',full_page=False)

        # 차량 탭
        pg.evaluate("App.go('vehicle')"); pg.wait_for_timeout(900)
        out[label+'_vehicle']=pg.evaluate("""() => {
          const v=document.getElementById('sc-vehicle');
          const d=v.querySelector('#carDiary');
          return {carDiary:!!d, cells:d?d.querySelectorAll('.cd-d[data-action]').length:0,
                  head:d?(d.querySelector('.cd-h')||{}).textContent:'',
                  hero:!!v.querySelector('.car-hero'),
                  sw:document.documentElement.scrollWidth, iw:window.innerWidth};
        }""")
        pg.screenshot(path=SHOTS+f'/vehicle-diary-{label}.png',full_page=False)

        ctx.close(); b.close()
srv.shutdown()
print(json.dumps(out,ensure_ascii=False,indent=1))
print('--- errors')
for e in errs[:40]: print(e)
print('errors total',len(errs))
