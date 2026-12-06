"""라이브 확인 — aichurchsystem.github.io 의 ?go=snote · /snote/ · ?go=diary
   실행: cd work/Church && python3 journal/tools/test-live-snote.py
"""
import json, os
from playwright.sync_api import sync_playwright

SHOTS = '/workspace/work/snote-shots'
LIVE = 'https://aichurchsystem.github.io/Church'
os.makedirs(SHOTS, exist_ok=True)


def main():
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.on('console', lambda m: errs.append(m.text[:160]) if m.type == 'error' else None)

        pg.goto(LIVE + '/journal/?go=snote', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg.wait_for_timeout(2500)
        r1 = pg.evaluate("""() => {
          const t=App.D.snTopics||{};
          const cnt={}; (t.items||[]).forEach(x=>{cnt[x.axis]=(cnt[x.axis]||0)+1});
          return {ver:App.VERSION, href:location.pathname+location.search,
            on:[...document.querySelectorAll('.screen.on')].map(s=>s.id),
            hub:!!document.querySelector('#sc-sermons .sn-hubbar'),
            topics:t.items.length, cnt, seed:t.v};
        }""")
        print('① 라이브 ?go=snote:', json.dumps(r1, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/live-1-go-snote.png')

        # 성구 사전 열어 주제 수와 두 칸 화면
        pg.evaluate("SNOTE.openTopics('')")
        pg.wait_for_timeout(900)
        pg.evaluate("() => document.querySelector('[data-action=\"sn-topic-axis\"][data-axis=\"season\"]').click()")
        pg.wait_for_timeout(400)
        pg.evaluate("""() => { const q=document.getElementById('snTpQ'); q.value='부활'; q.dispatchEvent(new Event('input')); }""")
        pg.wait_for_timeout(600)
        r2 = pg.evaluate("""() => [...document.querySelectorAll('#snTpPane .sn-season')].map(b=>b.textContent.trim())""")
        print('② 라이브 주제 검색 「부활」:', json.dumps(r2[:8], ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/live-2-topics.png')
        pg.evaluate("() => document.querySelector('#snTopic [data-action=\"sn-topic-open\"]').click()")
        pg.wait_for_timeout(1200)
        r3 = pg.evaluate("""() => ({duals:document.querySelectorAll('#snTopic .sn-dual').length,
            cols:document.querySelectorAll('#snTopic .sn-dual-col').length})""")
        print('③ 라이브 두 칸:', json.dumps(r3, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/live-3-dual.png')
        pg.evaluate("() => { const e=document.getElementById('snTopic'); if(e){e.hidden=true;e.innerHTML=''} document.body.style.overflow='' }")

        # /snote/ 짧은 주소
        pg2 = ctx.new_page()
        pg2.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg2.goto(LIVE + '/snote/', wait_until='load')
        pg2.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg2.wait_for_timeout(2500)
        print('④ 라이브 /snote/:', json.dumps(pg2.evaluate("""() => ({href:location.pathname+location.search,
            on:[...document.querySelectorAll('.screen.on')].map(s=>s.id),
            hub:!!document.querySelector('#sc-sermons .sn-hubbar')})"""), ensure_ascii=False))
        pg2.screenshot(path=f'{SHOTS}/live-4-snote-short.png')

        # ?go=diary
        pg3 = ctx.new_page()
        pg3.goto(LIVE + '/journal/?go=diary', wait_until='load')
        pg3.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg3.wait_for_timeout(2500)
        print('⑤ 라이브 ?go=diary:', json.dumps(pg3.evaluate("""() => ({on:[...document.querySelectorAll('.screen.on')].map(s=>s.id),
            sp:App.D.ui.sermonPage, diary:!!document.querySelector('#sc-sermons .sj-grid, #sc-sermons [data-action="sj-move"]')})"""), ensure_ascii=False))
        pg3.screenshot(path=f'{SHOTS}/live-5-go-diary.png')
        print('오류:', json.dumps(errs[:8], ensure_ascii=False))
        b.close()


if __name__ == '__main__':
    main()
