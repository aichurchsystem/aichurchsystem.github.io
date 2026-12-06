"""블록 편집 세부 동작 시험 — 엔터·백스페이스·체크·구분선·상태·정보 칸
   실행: cd work/Church && python3 journal/tools/test-snote-keys.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from testserver import serve
from playwright.sync_api import sync_playwright

SHOTS = '/workspace/work/snote-shots'
ERRS = []


def log(t, o):
    print(t, json.dumps(o, ensure_ascii=False))


def main():
    base = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: ERRS.append('pageerror: ' + str(e)[:250]))
        pg.on('console', lambda m: ERRS.append('console: ' + m.text[:200]) if m.type == 'error' else None)
        pg.goto(base + '/journal/?go=snote', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg.wait_for_timeout(1000)
        pg.evaluate("""() => { const n=App.D.snotes.filter(x=>x.cat==='sun')[5];
          n.title=''; n.blocks=[]; n.body=''; n.scripture=''; n.passage='요 14:1-3';
          window.SNOTE.openEditor(n.id); window.__ID=n.id; }""")
        pg.wait_for_timeout(600)
        pg.click('#snbBlocks .bk-t')
        pg.keyboard.type('첫 블록입니다')
        pg.keyboard.press('Enter'); pg.wait_for_timeout(140)
        # 빈 블록에서 백스페이스 → 앞 블록과 합쳐진다
        pg.keyboard.press('Backspace'); pg.wait_for_timeout(200)
        r = pg.evaluate("""() => ({blocks:SNCORE.ED.blocks.length, text:(SNCORE.ED.blocks[0]||{}).text})""")
        log('① 빈 블록 백스페이스', r)
        # 체크박스 블록
        pg.keyboard.type('할 일 하나'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
        pg.keyboard.type('[] '); pg.wait_for_timeout(150)
        pg.keyboard.type('기도 준비'); pg.wait_for_timeout(200)
        r = pg.evaluate("() => SNCORE.ED.blocks.map(b=>b.type)")
        log('② 체크 블록', r)
        pg.click('#snbBlocks .bk.t-todo .bk-cb'); pg.wait_for_timeout(300)
        r = pg.evaluate("""() => ({checked:(SNCORE.ED.blocks.find(b=>b.type==='todo')||{}).checked,
          dom:!!document.querySelector('#snbBlocks .bk.t-todo.done')})""")
        log('③ 체크 표시', r)
        # 구분선 ---
        pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
        pg.keyboard.type('---'); pg.wait_for_timeout(300)
        r = pg.evaluate("() => SNCORE.ED.blocks.map(b=>b.type)")
        log('④ 구분선', r)
        # ／ 로 종류 고르기
        pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
        pg.keyboard.press('/'); pg.wait_for_timeout(300)
        r = pg.evaluate("""() => ({menu:!document.getElementById('snbMenu').hidden,
          kinds:document.querySelectorAll('#snbMenu .snb-mb').length})""")
        log('⑤ ／ 메뉴', r)
        pg.click('#snbMenu .snb-mb[data-type="h2"]'); pg.wait_for_timeout(300)
        pg.keyboard.type('소제목입니다'); pg.wait_for_timeout(200)
        r = pg.evaluate("() => SNCORE.ED.blocks.map(b=>b.type+':'+(b.text||''))")
        log('⑥ 소제목', r)
        # 위로 이동·복제·삭제
        pg.evaluate("""() => { const bs=[...document.querySelectorAll('#snbBlocks .bk')];
          bs[bs.length-1].querySelector('.bk-h').click(); }""")
        pg.wait_for_timeout(250)
        pg.click('#snbMenu [data-action="snb-up"]'); pg.wait_for_timeout(300)
        r = pg.evaluate("() => SNCORE.ED.blocks.map(b=>b.type)")
        log('⑦ 위로', r)
        pg.evaluate("""() => { const bs=[...document.querySelectorAll('#snbBlocks .bk')];
          bs[bs.length-1].querySelector('.bk-h').click(); }""")
        pg.wait_for_timeout(250)
        pg.click('#snbMenu [data-action="snb-dup"]'); pg.wait_for_timeout(300)
        r = pg.evaluate("() => SNCORE.ED.blocks.length")
        log('⑧ 복제', r)
        pg.evaluate("""() => { const bs=[...document.querySelectorAll('#snbBlocks .bk')];
          bs[bs.length-1].querySelector('.bk-h').click(); }""")
        pg.wait_for_timeout(250)
        pg.click('#snbMenu [data-action="snb-del"]'); pg.wait_for_timeout(300)
        r = pg.evaluate("() => SNCORE.ED.blocks.length")
        log('⑨ 삭제', r)
        pg.screenshot(path=f'{SHOTS}/k1-blocks-390.png')
        # 상태 칩 순환 · 정보 칸
        r0 = pg.evaluate("() => App.D.snotes.find(x=>x.id===window.__ID).status")
        pg.click('#snbProps [data-action="snb-cycle"]'); pg.wait_for_timeout(400)
        r1 = pg.evaluate("() => App.D.snotes.find(x=>x.id===window.__ID).status")
        log('⑩ 상태 순환', {'before': r0, 'after': r1})
        pg.click('#snbProps [data-action="snb-info"]'); pg.wait_for_timeout(300)
        r = pg.evaluate("() => ({open:document.getElementById('snbInfo').className, h:document.getElementById('snbInfo').offsetHeight})")
        log('⑪ 정보 칸', r)
        pg.screenshot(path=f'{SHOTS}/k2-info-390.png')
        # 저장 → 미리보기 → 교재 → 낭독
        pg.evaluate("() => window.SNOTE.saveEditorNow()")
        pg.wait_for_timeout(300)
        r = pg.evaluate("""() => { const n=App.D.snotes.find(x=>x.id===window.__ID);
          return {blocks:(n.blocks||[]).map(b=>b.type), body:(n.body||'').slice(0,40), title:n.title}; }""")
        log('⑫ 저장 결과', r)
        pg.click('[data-action="snb-prev"]'); pg.wait_for_timeout(600)
        pg.click('#snPrev [data-action="stu-open"]'); pg.wait_for_timeout(600)
        r = pg.evaluate("() => ({stu:!document.getElementById('snStudy').hidden, nid:document.getElementById('snStudy').dataset.nid})")
        log('⑬ 미리보기→교재', r)
        pg.evaluate("() => SNSTY.close()")
        pg.evaluate("() => window.SNOTE.openRead(window.__ID)"); pg.wait_for_timeout(600)
        r = pg.evaluate("""() => ({nodes:document.querySelectorAll('#snRDoc .sn-r-body > *').length,
          todo:document.querySelectorAll('#snRDoc .snb-td').length,
          hr:document.querySelectorAll('#snRDoc .snb-hr').length})""")
        log('⑭ 낭독에 블록', r)
        pg.screenshot(path=f'{SHOTS}/k3-read-390.png')
        print('ERRS', json.dumps(ERRS[:10], ensure_ascii=False))
        b.close()


if __name__ == '__main__':
    main()
