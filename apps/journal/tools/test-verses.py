"""새벽 예배 본문 채우기 확인 — 로컬 서버 + 크로미움(플레이라이트).
   실행: LD_LIBRARY_PATH=/workspace/work/chromelibs/root/usr/lib/x86_64-linux-gnu:/workspace/.local/lib:$LD_LIBRARY_PATH python3 tools/test-verses.py
   저장소 루트(work/Church)를 그대로 올려 ../report/data 도 함께 열린다. 캡처는 /workspace/shots/ 에 남는다. """
import json, os, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SHOTS = '/workspace/shots'
socketserver.TCPServer.allow_reuse_address = True


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    port = httpd.server_address[1]
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{port}/journal/index.html'
    os.makedirs(SHOTS, exist_ok=True)
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 430, 'height': 940}, device_scale_factor=2)

        # ── ① 처음 여는 기기: 32건이 심기고 목록에 다 보이는지
        pg = ctx.new_page()
        pg.on('console', lambda m: errs.append((m.type, m.text[:160])) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append(('pageerror', str(e)[:300])))
        pg.on('response', lambda r: errs.append(('http', r.status, r.url)) if r.status >= 400 else None)
        pg.goto(url, wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=20000)
        pg.wait_for_timeout(1200)
        info = pg.evaluate("""() => {
          const D=App.D, ds=(D.verses||[]).map(v=>v.date).sort();
          return { n:ds.length, first:ds[0], last:ds[ds.length-1],
            dup: ds.length!==new Set(ds).size,
            nov30:(D.verses||[]).find(v=>v.date==='2026-11-30'),
            dec25:(D.verses||[]).find(v=>v.date==='2026-12-25'),
            dec31:(D.verses||[]).find(v=>v.date==='2026-12-31'),
            allNotesEmpty:(D.verses||[]).every(v=>v.note===''),
            marker:localStorage.getItem('mj.seedVerses'),
            sw: !!navigator.serviceWorker.controller, ver: App.VERSION };
        }""")
        print('① 새 기기:', json.dumps(info, ensure_ascii=False))

        pg.evaluate("document.querySelector('[data-tab=\"schedule\"]').click()")
        pg.wait_for_timeout(700)
        card = pg.evaluate("""() => {
          const c=document.querySelector('.card.sch-verses');
          return { hint:c.querySelector('.hint').textContent.trim(),
                   shown:c.querySelectorAll('.verse').length,
                   firstP:c.querySelector('.verse .p').textContent.trim(),
                   more:(c.querySelector('[data-vshow="1"]')||{}).textContent||'' };
        }""")
        print('① 카드(접힘):', json.dumps(card, ensure_ascii=False))
        pg.locator('.card.sch-verses').screenshot(path=f'{SHOTS}/1-verses-collapsed.png')

        btn = pg.query_selector('.card.sch-verses [data-vshow="1"]')
        if btn:
            btn.click()
            pg.wait_for_timeout(600)
        full = pg.evaluate("""() => {
          const c=document.querySelector('.card.sch-verses');
          const ps=[...c.querySelectorAll('.verse .p')].map(n=>n.textContent.replace('오늘','').trim());
          return { shown:c.querySelectorAll('.verse').length,
                   hasNov30:ps.includes('이사야 42:1-42:25'),
                   hasDec31:ps.includes('이사야 66:1-66:24'),
                   first4:ps.slice(0,4), last2:ps.slice(-2),
                   collapse:!!c.querySelector('[data-vshow="0"]') };
        }""")
        print('① 카드(펼침):', json.dumps(full, ensure_ascii=False))
        pg.locator('.card.sch-verses').screenshot(path=f'{SHOTS}/2-verses-expanded.png')
        pg.screenshot(path=f'{SHOTS}/3-schedule-full.png', full_page=False)
        pg.close()

        # ── ② 이미 넣어 둔 본문·메모가 있는 기기
        pg2 = ctx.new_page()
        pg2.on('console', lambda m: errs.append(('c2', m.text[:160])) if m.type == 'error' else None)
        pg2.on('pageerror', lambda e: errs.append(('pageerror2', str(e)[:300])))
        pg2.on('response', lambda r: errs.append(('http2', r.status, r.url)) if r.status >= 400 else None)
        pg2.goto(url, wait_until='load')
        pg2.wait_for_function('window.__mjBooted===true', timeout=20000)
        pg2.evaluate("""() => {
          const D=App.D;
          D.verses=[{id:'mine1',date:'2026-12-05',passage:'내가 직접 적은 본문',note:'메모 보존 확인'},
                    {id:'mine2',date:'2026-11-25',passage:'지난 본문 그대로',note:''}];
          D.notes=[{id:'n1',text:'목회 메모 보존 확인',date:'2026-11-28'}];
          App.save(); localStorage.removeItem('mj.seedVerses');
        }""")
        pg2.reload(wait_until='load')
        pg2.wait_for_function('window.__mjBooted===true', timeout=20000)
        pg2.wait_for_timeout(900)
        kept = pg2.evaluate("""() => {
          const D=App.D;
          return { n:D.verses.length,
            mine1:D.verses.find(v=>v.id==='mine1')||null,
            mine2:D.verses.find(v=>v.id==='mine2')||null,
            d05:D.verses.filter(v=>v.date==='2026-12-05').length,
            seededAtD05:!!D.verses.find(v=>v.id==='vqt_20261205'),
            notes:D.notes.length, marker:localStorage.getItem('mj.seedVerses') };
        }""")
        print('② 기존 자료 보존:', json.dumps(kept, ensure_ascii=False))

        pg2.evaluate("localStorage.removeItem('mj.seedVerses')")   # 표시를 지워도 날짜 기준으로 중복 없이
        pg2.reload(wait_until='load')
        pg2.wait_for_function('window.__mjBooted===true', timeout=20000)
        pg2.wait_for_timeout(600)
        again = pg2.evaluate("""() => ({ n:App.D.verses.length,
          dup:App.D.verses.length!==new Set(App.D.verses.map(v=>v.date)).size,
          marker:localStorage.getItem('mj.seedVerses') })""")
        print('② 표시 지우고 다시 열기:', json.dumps(again, ensure_ascii=False))
        pg2.close()

        # ── ③ 앱에서 지운 본문은 다시 심겨도 되살아나지 않는지
        pg3 = ctx.new_page()
        pg3.on('pageerror', lambda e: errs.append(('pageerror3', str(e)[:300])))
        pg3.goto(url, wait_until='load')
        pg3.wait_for_function('window.__mjBooted===true', timeout=20000)
        pg3.evaluate("""() => {
          const D=App.D; const v=D.verses.find(x=>x.date==='2026-12-25');
          D.verses=D.verses.filter(x=>x.id!==v.id);
          D.removedVerses=[v.id]; App.save();
          localStorage.removeItem('mj.seedVerses');   // 달이 바뀌어 다시 심는 상황
        }""")
        pg3.reload(wait_until='load')
        pg3.wait_for_function('window.__mjBooted===true', timeout=20000)
        pg3.wait_for_timeout(600)
        gone = pg3.evaluate("() => ({n:App.D.verses.length, back:!!App.D.verses.find(v=>v.date==='2026-12-25'), removed:App.D.removedVerses})")
        print('③ 지운 본문:', json.dumps(gone, ensure_ascii=False))
        pg3.close()
        b.close()
    httpd.shutdown()
    print('오류/경고/4xx:', json.dumps(errs, ensure_ascii=False))


if __name__ == '__main__':
    main()
