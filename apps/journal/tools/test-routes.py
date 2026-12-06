"""바로 열리는 주소 확인 — ?go=snote · ?go=diary · /snote/ (390px 화면 캡처)
   실행: cd work/Church && python3 journal/tools/test-routes.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import testserver
from playwright.sync_api import sync_playwright

ROOT = '/workspace/work/Church'
SHOTS = '/workspace/work/snote-shots'
os.makedirs(SHOTS, exist_ok=True)



def main():
    base = testserver.serve()
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))

        def state():
            return pg.evaluate("""() => ({
              href: location.pathname + location.search,
              on: [...document.querySelectorAll('.screen.on')].map(s=>s.id),
              sermonPage: (App.D.ui||{}).sermonPage||'',
              title: (document.querySelector('#sc-sermons .sn-hubbar')?'허브':(document.querySelector('#sc-sermons .sd-')?'일지':'기타'))
            })""")

        # ① ?go=snote
        pg.goto(base + '/journal/?go=snote', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=25000)
        pg.wait_for_timeout(1200)
        print('① ?go=snote:', json.dumps(state(), ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/route-1-go-snote.png')
        # 뒤로 → 표지
        pg.go_back(wait_until='load')
        pg.wait_for_timeout(1200)
        print('① 뒤로:', json.dumps(pg.evaluate("""() => ({on:[...document.querySelectorAll('.screen.on')].map(s=>s.id)})"""), ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/route-1b-back.png')

        # ② ?go=diary
        pg.goto(base + '/journal/?go=diary', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=25000)
        pg.wait_for_timeout(1400)
        d = pg.evaluate("""() => ({on:[...document.querySelectorAll('.screen.on')].map(s=>s.id),
            sermonPage:(App.D.ui||{}).sermonPage||'',
            month:(App.D.ui||{}).sermonMonth||'',
            grid: document.querySelectorAll('#sc-sermons [data-action^="sd-"]').length})""")
        print('② ?go=diary:', json.dumps(d, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/route-2-go-diary.png')

        # ③ 짧은 주소 /snote/
        pg2 = ctx.new_page()
        pg2.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg2.goto(base + '/snote/', wait_until='load')
        pg2.wait_for_timeout(1800)
        try:
            pg2.wait_for_function('window.__mjBooted===true', timeout=25000)
        except Exception as e:
            print('   (부팅 신호 없음)', e)
        pg2.wait_for_timeout(1200)
        s3 = pg2.evaluate("""() => ({href: location.pathname + location.search,
            on:[...document.querySelectorAll('.screen.on')].map(s=>s.id),
            sermonPage:(App.D.ui||{}).sermonPage||'',
            hub: !!document.querySelector('#sc-sermons .sn-hubbar')})""")
        print('③ /snote/:', json.dumps(s3, ensure_ascii=False))
        pg2.screenshot(path=f'{SHOTS}/route-3-snote-short.png')

        # ④ 파라미터 없음 → 표지 그대로
        pg3 = ctx.new_page()
        pg3.goto(base + '/journal/', wait_until='load')
        pg3.wait_for_function('window.__mjBooted===true', timeout=25000)
        pg3.wait_for_timeout(1200)
        print('④ 기본 주소:', json.dumps(pg3.evaluate("""() => ({on:[...document.querySelectorAll('.screen.on')].map(s=>s.id)})"""), ensure_ascii=False))
        pg3.screenshot(path=f'{SHOTS}/route-4-default.png')
        print('오류:', json.dumps(errs[:8], ensure_ascii=False))
        b.close()


if __name__ == '__main__':
    main()
