"""설치(홈 화면에 추가) 동작 점검 — 로컬(http) 또는 배포 주소 모두.

   실행:
     LD_LIBRARY_PATH=/workspace/work/chromelibs/root/usr/lib/x86_64-linux-gnu:/workspace/.local/lib \
       python3 tools/test-install.py [URL|local]
   URL 을 비우면 'local'(/workspace/work 를 8811 포트로 띄움).
   결과: JSON 한 덩어리 + 캡처(/workspace/shots/install-*.png)
"""
import functools, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ARG = sys.argv[1] if len(sys.argv) > 1 else 'local'
SHOTS = '/workspace/shots'
os.makedirs(SHOTS, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = None
if ARG == 'local':
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(('127.0.0.1', 8811), functools.partial(Quiet, directory='/workspace/work'))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    URL = 'http://127.0.0.1:8811/Church/journal/'
else:
    URL = ARG

UA_CHROME = ('Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) '
             'Chrome/131.0.0.0 Mobile Safari/537.36')
UA_KAKAO = ('Mozilla/5.0 (Linux; Android 14; SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) '
            'Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.5.0')
UA_NAVER = ('Mozilla/5.0 (Linux; Android 14; SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) '
            'Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 NAVER(inapp; search; 1100; 12.5.0)')

INIT = "window.__bipSeen=null;window.addEventListener('beforeinstallprompt',function(e){window.__bipSeen={platform:e.platform}});"

STATE_JS = """() => {
  const btn=document.getElementById('btnInstall'), fab=document.getElementById('ibFab'),
        bar=document.getElementById('ibBar'), tb=document.querySelector('.topbar');
  const box=e=>{ if(!e) return null; const r=e.getBoundingClientRect();
    return {w:Math.round(r.width), h:Math.round(r.height), top:Math.round(r.top), vis:getComputedStyle(e).display!=='none'}; };
  return {
    bip: window.__mjBIP?'object':null, bipSeen: window.__bipSeen,
    bodyClass: document.body.className,
    btn: box(btn), fab: box(fab), bar: box(bar),
    barText: bar ? (bar.innerText||'').replace(/\\n/g,' | ') : null,
    barVar: getComputedStyle(document.documentElement).getPropertyValue('--ib-h').trim(),
    bodyPadTop: getComputedStyle(document.body).paddingTop,
    topbarTop: tb ? getComputedStyle(tb).top : null,
    standalone: matchMedia('(display-mode: standalone)').matches,
    sw: !!navigator.serviceWorker.controller, booted: !!window.__mjBooted,
    tabs: document.querySelectorAll('.tabbar .tab').length,
    cover: (document.getElementById('sc-cover')||{}).innerText ? 'yes' : 'no',
    mjInstall: typeof window.mjInstall
  };
}"""


def open_page(ctx, url=URL):
    pg = ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append([m.type, m.text[:200]]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(['pageerror', str(e)[:250]]))
    pg.on('response', lambda r: errs.append(['http', r.status, r.url]) if r.status >= 400 else None)
    pg.add_init_script(INIT)
    pg.goto(url, wait_until='load')
    try:
        pg.wait_for_function('window.__mjBooted===true', timeout=30000)
    except Exception:
        errs.append(['boot', 'window.__mjBooted not set'])
    pg.wait_for_timeout(1500)
    return pg, errs


out = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])

    # ① 크롬(안드로이드) — 표지의 설치 단추 + 설치 가능성
    ctx = b.new_context(viewport={'width': 430, 'height': 940}, device_scale_factor=2, user_agent=UA_CHROME)
    pg, errs = open_page(ctx)
    cdp = ctx.new_cdp_session(pg)
    man = cdp.send('Page.getAppManifest')
    inst = cdp.send('Page.getInstallabilityErrors')
    parsed = json.loads(man.get('data') or '{}')
    r = {'tag': 'chrome-cover', 'console_errors': errs, 'manifest_url': man.get('url'),
         'manifest': {k: parsed.get(k) for k in ('id', 'start_url', 'scope', 'display')},
         'installability_errors': inst.get('installabilityErrors'),
         'page': pg.evaluate(STATE_JS)}
    pg.screenshot(path=f'{SHOTS}/install-1-chrome-cover.png')

    # 설치 신호가 오면(가짜 이벤트) 단추를 누를 때 prompt() 가 불리는지
    r['dispatch'] = pg.evaluate("""() => {
      window.__prompted=0;
      const ev=new Event('beforeinstallprompt');
      ev.prompt=function(){window.__prompted++;};
      ev.userChoice=new Promise(function(res){setTimeout(function(){res({outcome:'accepted'});},80);});
      window.dispatchEvent(ev);
      return {bip:!!window.__mjBIP};
    }""")
    pg.wait_for_timeout(200)
    pg.click('#ibFab')
    pg.wait_for_timeout(700)
    r['prompt_called'] = pg.evaluate('() => window.__prompted')
    pg.wait_for_timeout(300)
    r['fab_after_accept'] = pg.evaluate("() => document.getElementById('ibFab') ? 'still-there' : 'gone'")
    r['body_after_accept'] = pg.evaluate('() => document.body.className')
    pg.screenshot(path=f'{SHOTS}/install-1b-after-accept.png')
    out.append(r)

    # ② 상단 줄(비표지 화면)의 설치 버튼 — 표지에서 들어간 뒤
    pg2, errs2 = open_page(ctx)
    pg2.click('.cv-go')
    pg2.wait_for_timeout(900)
    r2 = {'tag': 'chrome-home', 'console_errors': errs2, 'page': pg2.evaluate(STATE_JS)}
    pg2.screenshot(path=f'{SHOTS}/install-2-chrome-home.png')
    # 신호 없이 누르면 크롬 메뉴 안내
    pg2.click('#btnInstall')
    pg2.wait_for_timeout(500)
    r2['menu_guide'] = pg2.evaluate("""() => { const sc=document.getElementById('scrim');
      return {on:sc.classList.contains('on'), text:(sc.innerText||'').replace(/\\n/g,' | ').slice(0,400)}; }""")
    pg2.screenshot(path=f'{SHOTS}/install-3-menu-guide.png')
    out.append(r2)

    # ③ 기록 보존 — localStorage 에 값 심고 새로 열어 확인
    pg2.evaluate("() => localStorage.setItem('mj.keepTest','2026-11-29 보존 확인')")
    pg3, errs3 = open_page(ctx)
    out.append({'tag': 'localstorage-kept', 'console_errors': errs3,
                'keep': pg3.evaluate("() => localStorage.getItem('mj.keepTest')")})

    # ④ standalone 모드 — (a) 목회일지 앱으로 열린 경우 → 단추 감춤
    #     (b) 같은 사이트의 다른 앱(운동일지) 창에 열린 경우 → 설치 길을 남긴다
    MM = """const _mm=window.matchMedia.bind(window);
      window.matchMedia=function(q){ if(String(q).indexOf('display-mode: standalone')>=0){
        return {matches:true, media:q, addEventListener:function(){}, removeEventListener:function(){}, addListener:function(){}, removeListener:function(){}}; }
        return _mm(q); };"""
    for tag, url in (('standalone-own', URL + 'index.html?src=pwa2'), ('standalone-other-app', URL)):
        ctx_sa = b.new_context(viewport={'width': 430, 'height': 940}, device_scale_factor=2, user_agent=UA_CHROME)
        ctx_sa.add_init_script(MM)
        pg4, errs4 = open_page(ctx_sa, url)
        pg4.wait_for_timeout(600)
        r4 = {'tag': tag, 'console_errors': errs4, 'url': pg4.url, 'page': pg4.evaluate(STATE_JS)}
        pg4.screenshot(path=f'{SHOTS}/install-5-{tag}.png')
        if tag == 'standalone-other-app':
            pg4.click('#ibFab')
            pg4.wait_for_timeout(400)
            r4['guide'] = pg4.evaluate("""() => { const sc=document.getElementById('scrim');
              return {on:sc.classList.contains('on'), text:(sc.innerText||'').split(String.fromCharCode(10)).join(' | ').slice(0,300)}; }""")
            pg4.screenshot(path=f'{SHOTS}/install-5-other-app-guide.png')
        out.append(r4)
        ctx_sa.close()

    # ⑤ 카카오톡 안 브라우저 — 한 줄 띠 · 크롬으로 열기 · 설치 버튼 안내
    ctx_k = b.new_context(viewport={'width': 430, 'height': 940}, device_scale_factor=2, user_agent=UA_KAKAO)
    pgk, errsk = open_page(ctx_k)
    rk = {'tag': 'kakaotalk', 'console_errors': errsk, 'page': pgk.evaluate(STATE_JS)}
    rk['cover_top'] = pgk.evaluate("""() => { const el=document.querySelector('#sc-cover .cv-top');
      return el?Math.round(el.getBoundingClientRect().top):null; }""")
    pgk.screenshot(path=f'{SHOTS}/install-4-kakao-cover.png')
    pgk.click('.cv-go')          # 메인으로 들어가 상단 설치 버튼을 눌러 본다
    pgk.wait_for_timeout(800)
    rk['page_home'] = pgk.evaluate(STATE_JS)
    pgk.click('#btnInstall')
    pgk.wait_for_timeout(500)
    rk['app_guide'] = pgk.evaluate("""() => { const sc=document.getElementById('scrim');
      return {on:sc.classList.contains('on'), text:(sc.innerText||'').replace(/\\n/g,' | ').slice(0,420)}; }""")
    pgk.screenshot(path=f'{SHOTS}/install-4b-kakao-guide.png')
    pgk.click('[data-ib-open]')
    pgk.wait_for_timeout(1900)
    rk['after_open_attempt'] = {'url': pgk.url,
                                'toast': pgk.evaluate("() => (document.getElementById('toast')||{}).textContent"),
                                'bar_alive': pgk.evaluate("() => !!document.getElementById('ibBar')")}
    out.append(rk)
    ctx_k.close()

    # ⑥ 네이버 앱 안 브라우저
    ctx_n = b.new_context(viewport={'width': 430, 'height': 940}, device_scale_factor=2, user_agent=UA_NAVER)
    pgn, errsn = open_page(ctx_n)
    out.append({'tag': 'naver', 'console_errors': errsn,
                'bar': pgn.evaluate("() => (document.getElementById('ibBar')||{}).innerText")})
    ctx_n.close()

    # ⑦ 좁은 화면(360)
    ctx_s = b.new_context(viewport={'width': 360, 'height': 800}, device_scale_factor=2, user_agent=UA_KAKAO)
    pgs, errss = open_page(ctx_s)
    out.append({'tag': 'kakao-360', 'console_errors': errss,
                'bar_h': pgs.evaluate("() => Math.round(document.getElementById('ibBar').getBoundingClientRect().height)"),
                'lines': pgs.evaluate("""() => { const t=document.querySelector('#ibBar .ib-t b');
                  const lh=parseFloat(getComputedStyle(t).lineHeight)||20;
                  return Math.round(t.getBoundingClientRect().height/lh); }"""),
                'overflow': pgs.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")})
    pgs.screenshot(path=f'{SHOTS}/install-6-kakao-360.png')
    ctx_s.close()

    b.close()

if srv:
    srv.shutdown()

print(json.dumps(out, ensure_ascii=False, indent=1))
