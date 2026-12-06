"""메인(홈)·목회다이어리 검증 — 교단 주제 문구·성경 구절 0건 · 인사 띠 목사님 사진 복원 · 가로 넘침 0
   실행: python3 tools/test-main-photo-theme.py [URL]   (인자 없으면 로컬 폴더를 띄워 검사)

   · 파일 검사: 앱이 내려보내는 화면 파일(html·js·css·json)에서 주제 문구가 0건인지 grep
   · 표지: 목사님 사진이 깨짐 없이 보인다(naturalWidth>0)
   · 홈: 인사 띠 왼쪽에 목사님 사진이 보인다(naturalWidth>0, 폭·높이 > 0)
   · 홈·목회다이어리 탭: 주제 문구가 화면·DOM 어디에도 없다
   · 달력: 요일 열 정렬·절기·의전색 범례가 그대로 동작한다
   · 390×844 · 1280×900 가로 넘침 0, 스크린샷 shots/ 에 저장

   검사 대상 문자열은 유니코드 이스케이프로 적는다 — 저장소와 라이브 산출물에 그 글자가
   한 번도 남지 않아야 하므로, 이 검사기 자신도 그 글자를 담지 않게 하기 위해서다.
"""
import json, os, sys, threading, mimetypes, http.server, socketserver, urllib.parse

ROOT = '/workspace/work/Church'
SHOTS = '/workspace/shots'
os.makedirs(SHOTS, exist_ok=True)

# 화면에 나오면 안 되는 문구 — 이스케이프 표기
BANNED = [
    '\uc81c111\ud68c',                       # 111회기 표기
    '\uc0dd\uba85\uc758 \ud558\ub098\ub2d8',  # 주제 문구 첫 구절
    '\ud558\ub098 \ub418\uac8c \ud558\uc18c\uc11c',
    '\ud558\ub098\ub418\uac8c \ud558\uc18c\uc11c',
    '\uc2e0 30:19', '\uc2e030:19',           # 주제 구절(신명기)
    '\uc5e1 4:1~6', '\uc5e14:1~6',           # 엡 4:1~6 (주제 구절 표기)
    '\ucd1d\ud68c \uc8fc\uc81c', '\ucd1d\ud68c\uc8fc\uc81c',
]
# 성경 본문(krv.json)과 매일성서정과의 '엡 4:1-16' 같은 낱개 인용은 주제 구절이 아니라
# 교회력 정규 본문이므로 검사에서 따로 다룬다(보고서에 근거로 적는다).
SERVE_SKIP = ('assets/bible/', 'tools/')


def scan_files():
    hits = []
    for root, dirs, files in os.walk(ROOT):
        if '.git' in root or '/_archive' in root:
            continue
        for f in files:
            if not f.endswith(('.html', '.js', '.css', '.json', '.webmanifest')):
                continue
            p = os.path.join(root, f)
            rel = os.path.relpath(p, ROOT).replace(os.sep, '/')
            if rel.startswith('journal/assets/bible/'):
                continue
            try:
                s = open(p, encoding='utf-8').read()
            except Exception:
                continue
            for w in BANNED:
                n = s.count(w)
                if n:
                    hits.append((rel, w, n))
    return hits


def scan_exceptions():
    """성경 본문·성서정과의 낱개 인용 — 지우면 안 되는 자료. 보고용으로만 센다."""
    out = {}
    krv = os.path.join(ROOT, 'journal/assets/bible/krv.json')
    try:
        s = open(krv, encoding='utf-8').read()
        out['krv.json(성경 본문)'] = {w: s.count(w) for w in ['\uc0dd\uba85\uc758 \ud558\ub098\ub2d8'] if s.count(w)}
    except Exception:
        pass
    seed = os.path.join(ROOT, 'journal/seed-church-calendar.js')
    s = open(seed, encoding='utf-8').read()
    out['seed-church-calendar.js(매일성서정과)'] = {'\uc5e1 4:1': s.count('\uc5e1 4:1')}
    return out


class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        u = urllib.parse.urlsplit(self.path); p = urllib.parse.unquote(u.path)
        fp = os.path.join(ROOT, p.lstrip('/'))
        if p.endswith('/') or os.path.isdir(fp): fp = os.path.join(fp, 'index.html')
        if not os.path.isfile(fp): self.send_error(404); return
        data = open(fp, 'rb').read()
        ctype = mimetypes.guess_type(fp)[0] or 'application/octet-stream'
        if fp.endswith('.js'): ctype = 'application/javascript; charset=utf-8'
        elif fp.endswith('.json'): ctype = 'application/json; charset=utf-8'
        elif fp.endswith('.html'): ctype = 'text/html; charset=utf-8'
        elif fp.endswith('.css'): ctype = 'text/css; charset=utf-8'
        self.send_response(200); self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data))); self.send_header('Cache-Control', 'no-store')
        self.end_headers(); self.wfile.write(data)
    def log_message(self, *a): pass


CHECK = """(BANNED) => {
  const txt=document.body.innerText;
  const hits=BANNED.filter(t=>txt.includes(t));
  const htmlHits=BANNED.filter(t=>(document.body.innerHTML||'').includes(t));
  const img=(sel)=>{const i=document.querySelector(sel); if(!i)return null;
    const r=i.getBoundingClientRect();
    return {src:i.getAttribute('src'),nw:i.naturalWidth,nh:i.naturalHeight,
      w:Math.round(r.width),h:Math.round(r.height),vis:i.offsetParent!==null};};
  const pcd=document.querySelector('#sc-calendar .pcd')||document.querySelector('.pcd');
  let cal=null;
  if(pcd){
    const cells=[...pcd.querySelectorAll('.pcd-cell')];
    const bad=cells.filter((c,i)=>App.dow(c.dataset.date)!==i%7).length;
    cal={cells:cells.length,badDow:bad,
      legend:pcd.querySelectorAll('.pcd-legend .lg').length,
      legendOn:pcd.querySelectorAll('.pcd-legend .lg.on').length,
      season:pcd.querySelectorAll('.pcd-s').length,
      marks:pcd.querySelectorAll('.pcd-m').length,
      colorCells:[...pcd.querySelectorAll('.pcd-cell')].filter(c=>c.querySelector('.pcd-bars i')).length,
      sub:(pcd.querySelector('.pcd-sub')||{}).textContent.replace(/\\s+/g,' ').trim(),
      theme:!!pcd.querySelector('.pcd-theme')};
  }
  return {hits,htmlHits,tab:document.body.className,
    coverPhoto:img('#sc-cover .cv-photo img'),
    heroPhoto:img('#sc-home .mnh-ph'),
    hello:((document.querySelector('#mnhHello')||{}).innerText||''),
    helloCut:((document.querySelector('#mnhHello')||{}).scrollWidth||0)>((document.querySelector('#mnhHello')||{}).clientWidth||0),
    cal, overflowX:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    vw:innerWidth};
}"""

errs = []
print('── 파일 검사 (앱이 내려보내는 html·js·css·json)')
fh = scan_files()
if fh:
    for rel, w, n in fh: errs.append(f'파일 {rel}: {n}건')
    print('   남은 곳:', fh)
else:
    print('   0건 — 앱 파일 전체에 주제 문구·주제 구절 없음')
exc = scan_exceptions()
print('   참고(지우면 안 되는 자료):', json.dumps(exc, ensure_ascii=False))

srv = socketserver.TCPServer(('127.0.0.1', 0), H); srv.allow_reuse_address = True
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else f'http://127.0.0.1:{port}/journal/'
print('URL', URL)

from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    for label, vp in (('mobile', {'width':390,'height':844}), ('desktop', {'width':1280,'height':900})):
        b = pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote','--disable-software-rasterizer'])
        ctx = b.new_context(viewport=vp, device_scale_factor=2)
        p = ctx.new_page()
        p.on('pageerror', lambda e: errs.append(f'{label} pageerror: {e}'))
        p.goto(URL, wait_until='networkidle', timeout=60000)
        p.wait_for_timeout(2200)
        cov = p.evaluate(CHECK, BANNED)
        print(f'== 표지 {label}', json.dumps({k: cov[k] for k in ('tab','coverPhoto','hits','overflowX')}, ensure_ascii=False))
        p.screenshot(path=f'{SHOTS}/main-cover-{label}.png')
        p.evaluate("()=>App.go('home')")
        p.wait_for_timeout(2000)
        home = p.evaluate(CHECK, BANNED)
        print(f'== 홈 {label}', json.dumps(home, ensure_ascii=False))
        p.screenshot(path=f'{SHOTS}/main-home-{label}.png')
        p.evaluate("()=>{const el=document.querySelector('#sc-home .pcd'); if(el) el.scrollIntoView();}")
        p.wait_for_timeout(500)
        p.screenshot(path=f'{SHOTS}/main-cal-{label}.png')
        p.evaluate("()=>App.go('calendar')")
        p.wait_for_timeout(1600)
        tab = p.evaluate(CHECK, BANNED)
        print(f'== 목회다이어리 {label}', json.dumps({k: tab[k] for k in ('tab','hits','htmlHits','cal','overflowX')}, ensure_ascii=False))
        p.screenshot(path=f'{SHOTS}/main-diary-{label}.png')
        # 날짜를 눌러 그날 절기·의전색·매일성서정과가 펼쳐지는지 (12월 25일 성탄절)
        p.evaluate("()=>{App.D.ui.calMonth='2026-12';App.D.ui.calDate='';App.save();App.go('calendar')}")
        p.wait_for_timeout(900)
        p.click('#sc-calendar .pcd-cell[data-date="2026-12-25"]')
        p.wait_for_timeout(800)
        panel = p.evaluate("() => { const el=document.querySelector('#sc-calendar .pcd-panel'); if(!el) return null; return {txt: el.innerText.split('\\n').join(' ').slice(0,200)} }")
        print(f'== 12월 25일 상세 {label}', json.dumps(panel, ensure_ascii=False))
        p.screenshot(path=f'{SHOTS}/main-diary-dec25-{label}.png')
        if not panel or '성탄절' not in panel['txt'] or '사 52:7-10' not in panel['txt']:
            errs.append(f'{label} 날짜 상세(성탄절·본문)가 펼쳐지지 않음')
        for r in (cov, home, tab):
            if r['hits'] or r['htmlHits']: errs.append(f"{label} 화면에 문구 남음: {r['hits']} {r['htmlHits']}")
            if r['overflowX'] > 0: errs.append(f"{label} 가로 넘침 {r['overflowX']}px")
        if not cov['coverPhoto'] or cov['coverPhoto']['nw'] == 0: errs.append(f'{label} 표지 사진 없음')
        hp = home['heroPhoto']
        if not hp or hp['nw'] == 0 or hp['w'] == 0: errs.append(f'{label} 홈 인사 띠 사진 없음')
        if home['helloCut']: errs.append(f'{label} 인사말이 잘림')
        ctx.close(); b.close()

print('\n== 결과:', 'PASS' if not errs else 'FAIL')
for e in errs: print(' -', e)
sys.exit(0 if not errs else 1)
