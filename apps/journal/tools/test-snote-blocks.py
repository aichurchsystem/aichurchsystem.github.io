"""설교 노트 — 블록 편집기·미리보기·낭독·교재·녹음 시험 (390/375/360, 헤드리스 크롬)
   실행: cd work/Church && python3 journal/tools/test-snote-blocks.py
"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from testserver import serve
from playwright.sync_api import sync_playwright

SHOTS = '/workspace/work/snote-shots'
os.makedirs(SHOTS, exist_ok=True)
ERRS = []


def log(tag, obj):
    print(tag, json.dumps(obj, ensure_ascii=False))


def main():
    base = serve()
    print('서버', base)
    with sync_playwright() as p:
        b = p.chromium.launch(args=[
            '--no-sandbox', '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            permissions=['microphone'])
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: ERRS.append('pageerror: ' + str(e)[:300]))
        pg.on('console', lambda m: ERRS.append('console: ' + m.text[:200]) if m.type == 'error' else None)

        pg.goto(base + '/journal/?go=snote', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg.wait_for_timeout(1200)
        r = pg.evaluate("""() => ({ver:App.VERSION, n:(App.D.snotes||[]).length,
            hub:!!document.querySelector('.sn-hubbar'),
            blocksJs:typeof window.SNBK, recJs:typeof window.REC, stuJs:typeof window.SNSTY,
            sw:!!navigator.serviceWorker.controller})""")
        log('① 부팅', r)

        # ── 편집기 열기(첫 주일 노트)
        pg.evaluate("""() => {
          const n = App.D.snotes.filter(x=>x.cat==='sun')[0];
          window.SNOTE.openEditor(n.id, {isNew:false});
        }""")
        pg.wait_for_timeout(700)
        r = pg.evaluate("""() => ({open:!document.getElementById('snEdit').hidden,
          title:document.getElementById('snETitle').value,
          blocks:document.querySelectorAll('#snbBlocks .bk').length,
          info:document.getElementById('snbInfo').className,
          font:document.getElementById('snbBlocks').className,
          body:document.body.style.overflow})""")
        log('② 편집기', r)

        # 제목·블록 입력 — 제목, 본문 2줄, 제목1 마크다운, 목록
        pg.fill('#snETitle', '두려움 앞에서')
        pg.click('#snbBlocks .bk[data-type="p"] .bk-t')
        pg.keyboard.type('오늘 우리는 두려움 앞에 서 있습니다.')
        pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
        pg.keyboard.type('그러나 주님은 함께 계십니다.')
        pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
        pg.keyboard.type('# 먼저 살펴볼 것')
        pg.keyboard.press(' '); pg.wait_for_timeout(160)
        pg.keyboard.type('두려움은 어디에서 오는가')
        pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
        pg.keyboard.type('- 사도행전의 증인들')
        pg.keyboard.press(' '); pg.wait_for_timeout(160)
        pg.keyboard.type('기도하는 공동체')
        pg.wait_for_timeout(900)
        r = pg.evaluate("""() => ({
          types:[...document.querySelectorAll('#snbBlocks .bk')].map(b=>b.getAttribute('data-type')),
          texts:[...document.querySelectorAll('#snbBlocks .bk-t')].map(t=>t.textContent.trim()),
          savedBlocks:(SNCORE.ED.rec.blocks||[]).length})""")
        log('③ 블록 입력', r)
        pg.screenshot(path=f'{SHOTS}/b1-editor-390.png')

        # 블록 메뉴 · 종류 바꾸기 · 위로
        pg.evaluate("""() => {
          const bs=[...document.querySelectorAll('#snbBlocks .bk')];
          const b=bs[bs.length-1];
          b.querySelector('.bk-h').click();
        }""")
        pg.wait_for_timeout(350)
        r = pg.evaluate("""() => ({menu:!document.getElementById('snbMenu').hidden,
          types:document.querySelectorAll('#snbMenu .snb-mb').length})""")
        log('④ 블록 메뉴', r)
        pg.screenshot(path=f'{SHOTS}/b2-menu-390.png')
        pg.click('#snbMenu .snb-mb[data-type="quote"]')
        pg.wait_for_timeout(350)
        r = pg.evaluate("""() => [...document.querySelectorAll('#snbBlocks .bk')].map(b=>b.getAttribute('data-type'))""")
        log('⑤ 인용으로 바꿈', r)

        # 성경 구절 블록 — 본문 검색에서 넣기
        pg.evaluate("""() => { window.SNOTE.openBible({noteId:SNCORE.ED.rec.id}); }""")
        pg.wait_for_timeout(500)
        pg.fill('#snBibQ', '시 23:1-3')
        pg.click('[data-action="sn-bib-go"]')
        pg.wait_for_timeout(900)
        pg.click('[data-action="sn-bib-insert"]')
        pg.wait_for_timeout(700)
        r = pg.evaluate("""() => ({scr:(SNCORE.ED.rec.blocks||[]).filter(b=>b.type==='scr').map(b=>b.ref),
           scrBlocks:document.querySelectorAll('#snbBlocks .bk.t-scr').length,
           bibleOpen:!document.getElementById('snBib').hidden,
           duals:document.querySelectorAll('#snbBlocks .bk.t-scr .sn-dual').length})""")
        log('⑥ 성경 구절(성경 말씀 칸)', r)
        # 블록으로 구절 넣기
        pg.evaluate("""() => {
          SNCORE.ED.blocks.push({id:'btest', type:'scr', ref:'', text:''});
          SNBK.render('btest','end');
          document.querySelector('#snbBlocks .bk[data-bid="btest"] .bk-scr-pick').click();
        }""")
        pg.wait_for_timeout(600)
        pg.fill('#snBibQ', '롬 8:28')
        pg.click('[data-action="sn-bib-go"]')
        pg.wait_for_timeout(700)
        pg.click('[data-action="sn-bib-insert"]')
        pg.wait_for_timeout(700)
        r = pg.evaluate("""() => ({scr:(SNCORE.ED.rec.id, (SNCORE.ED.blocks||[]).filter(b=>b.type==='scr').map(b=>b.ref)),
           duals:document.querySelectorAll('#snbBlocks .bk.t-scr .sn-dual').length})""")
        log('⑦ 구절 블록', r)
        pg.screenshot(path=f'{SHOTS}/b3-editor-scr-390.png')

        # 저장 → 미리보기
        pg.click('[data-action="snb-done"]')
        pg.wait_for_timeout(900)
        r = pg.evaluate("""() => {
          const el=document.getElementById('snPrev');
          const n=App.D.snotes.find(x=>x.title==='두려움 앞에서');
          return {prev:!el.hidden, editHidden:document.getElementById('snEdit').hidden,
            h1:el.querySelector('h1')&&el.querySelector('h1').textContent,
            body:el.querySelectorAll('.sn-prev-body .sn-doc > *').length,
            blocks:(n&&n.blocks||[]).length, hasBody:SNCORE.hasBody(n),
            bodyHTML:(n&&n.body||'').slice(0,60), body0:n&&n.body0!==undefined};
        }""")
        log('⑧ 저장→미리보기', r)
        pg.screenshot(path=f'{SHOTS}/b4-preview-390.png')

        # 낭독
        pg.click('.sn-prev-bar [data-action="sn-prev-read"]')
        pg.wait_for_timeout(900)
        r = pg.evaluate("""() => ({read:!document.getElementById('snRead').hidden,
          dark:document.getElementById('snRead').className,
          nodes:document.querySelectorAll('#snRDoc .sn-r-body > *').length,
          dim:document.querySelectorAll('#snRDoc .sn-r-body > .sn-dim').length,
          tools:document.querySelectorAll('.sn-r-tools .sn-tbtn').length})""")
        log('⑨ 낭독', r)
        pg.screenshot(path=f'{SHOTS}/b5-read-390.png')
        pg.evaluate("() => window.SNOTE.closeRead()")
        pg.wait_for_timeout(300)

        # 새로고침 후 유지
        pg.reload(wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg.wait_for_timeout(900)
        r = pg.evaluate("""() => {
          const n=App.D.snotes.find(x=>x.title==='두려움 앞에서');
          return {n:(App.D.snotes||[]).length, blocks:(n&&n.blocks||[]).length,
            types:(n&&n.blocks||[]).map(b=>b.type), body:(n&&n.body||'').length};
        }""")
        log('⑩ 새로고침 유지', r)

        # 찾기 — 블록 글자로
        r = pg.evaluate("""() => {
          const n=App.D.snotes.find(x=>x.title==='두려움 앞에서');
          return {hit:SNCORE.noteSearchText(n).indexOf('기도하는 공동체')>=0,
            hubHit:SNCORE.hubSearchHTML('기도하는 공동체').indexOf('두려움 앞에서')>=0};
        }""")
        log('⑪ 블록 글자 찾기', r)

        # 옛 원고(body 만 있는 노트) 마이그레이션
        r = pg.evaluate("""() => {
          const D=App.D;
          D.snotes.push({id:'legacy1', cat:'sun', date:'2026-11-16', title:'옛 원고 시험',
            body:'<div>첫 문단입니다.</div><div>둘째 문단입니다.<br>같은 문단 둘째 줄</div><h2>제목 둘</h2><ul><li>목록 하나</li><li>목록 둘</li></ul><blockquote>인용 한 줄</blockquote>'});
          App.save(); window.SNOTE.openEditor('legacy1');
          const n=D.snotes.find(x=>x.id==='legacy1');
          return {blocks:(n.blocks||[]).map(b=>b.type+':'+String(b.text).slice(0,12)), body0:(n.body0||'').slice(0,20)};
        }""")
        log('⑫ 옛 원고 변환', r)
        pg.screenshot(path=f'{SHOTS}/b6-legacy-390.png')
        pg.evaluate("() => window.SNOTE.closeEditor()")

        # 375 · 360 가로 넘침
        for w in (375, 360):
            pg.set_viewport_size({'width': w, 'height': 800})
            pg.wait_for_timeout(250)
            r = pg.evaluate("""() => {
              const doc=document.documentElement;
              return {w:innerWidth, over:doc.scrollWidth-innerWidth};
            }""")
            log(f'⑬ 폭 {w} 허브', r)
            pg.evaluate("""() => { const n=App.D.snotes.find(x=>x.title==='두려움 앞에서'); window.SNOTE.openEditor(n.id); }""")
            pg.wait_for_timeout(500)
            r = pg.evaluate("""() => {
              const e=document.getElementById('snEdit');
              return {over:e.scrollWidth-e.clientWidth, docOver:document.documentElement.scrollWidth-innerWidth,
                h:e.scrollWidth};
            }""")
            log(f'⑬ 폭 {w} 편집', r)
            pg.screenshot(path=f'{SHOTS}/b7-editor-{w}.png')
            pg.evaluate("() => window.SNOTE.closeEditor()")
            pg.evaluate("""() => { const n=App.D.snotes.find(x=>x.title==='두려움 앞에서'); window.SNOTE.openPreview(n.id); }""")
            pg.wait_for_timeout(400)
            r = pg.evaluate("""() => { const e=document.getElementById('snPrev');
              return {over:e.scrollWidth-e.clientWidth, docOver:document.documentElement.scrollWidth-innerWidth}; }""")
            log(f'⑬ 폭 {w} 미리보기', r)
            pg.screenshot(path=f'{SHOTS}/b8-preview-{w}.png')
            pg.evaluate("() => window.SNOTE.closePreview()")
        pg.set_viewport_size({'width': 390, 'height': 844})

        print('ERRS', json.dumps(ERRS[:12], ensure_ascii=False))
        b.close()


if __name__ == '__main__':
    main()
