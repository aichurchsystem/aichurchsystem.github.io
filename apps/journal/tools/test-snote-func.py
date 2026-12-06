"""성구 사전 기존 기능 확인 — 초성 검색·최근 쓴 주제·주제 추가/이름/구절/축 옮기기/삭제·원고 넣기.
   실행: cd work/Church && python3 journal/tools/test-snote-func.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import testserver
from playwright.sync_api import sync_playwright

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
        pg.on('console', lambda m: errs.append(m.text[:160]) if m.type == 'error' else None)
        pg.goto(base + '/journal/?go=snote', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=25000)
        pg.wait_for_timeout(1500)

        # ① 초성 검색 'ㅇㄹ' → 위로, 외로움
        pg.evaluate("SNOTE.openTopics('')")
        pg.wait_for_timeout(500)
        pg.evaluate("""() => { const q=document.getElementById('snTpQ'); q.value='ㅇㄹ'; q.dispatchEvent(new Event('input')); }""")
        pg.wait_for_timeout(400)
        r1 = pg.evaluate("""() => [...document.querySelectorAll('#snTpPane .sn-season')].map(b=>b.textContent.trim().split(' ')[0])""")
        print('① 초성 ㅇㄹ:', json.dumps(r1, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/func-1-chosung.png')

        # ② 이름 검색 '감사'
        pg.evaluate("""() => { const q=document.getElementById('snTpQ'); q.value='감사'; q.dispatchEvent(new Event('input')); }""")
        pg.wait_for_timeout(400)
        r2 = pg.evaluate("""() => { const q=document.getElementById('snTpQ'); q.value='광야'; q.dispatchEvent(new Event('input')); }""")
        pg.wait_for_timeout(400)

        # ③ 새 주제 만들기 (프롬프트) → 구절 추가 → 이름 바꾸기 → 축 옮기기
        pg.evaluate("() => document.querySelector('[data-action=\"sn-topic-new\"]').click()")
        pg.wait_for_timeout(600)
        pg.fill('#snAskT', '내가 시험하는 주제')
        pg.click('[data-yes]')
        pg.wait_for_timeout(700)
        made = pg.evaluate("""() => { const t=App.D.snTopics.items; const x=t[t.length-1]; return {name:x.name, axis:x.axis, refs:x.refs.length, detail:!!document.querySelector('#snTopic .sn-dual')}; }""")
        print('③ 새 주제:', json.dumps(made, ensure_ascii=False))

        # 구절 추가
        pg.evaluate("() => document.querySelector('[data-action=\"sn-topic-addref\"]').click()")
        pg.wait_for_timeout(500)
        pg.fill('#snAskT', '롬 8:28')
        pg.click('[data-yes]')
        pg.wait_for_timeout(800)
        added = pg.evaluate("""() => { const t=App.D.snTopics.items; const x=t[t.length-1]; return {refs:x.refs, duals:document.querySelectorAll('#snTopic .sn-dual').length}; }""")
        print('③ 구절 추가:', json.dumps(added, ensure_ascii=False))

        # 이름 바꾸기
        pg.evaluate("() => document.querySelector('[data-action=\"sn-topic-rename\"]').click()")
        pg.wait_for_timeout(500)
        pg.fill('#snAskT', '이름 바꾼 주제')
        pg.click('[data-yes]')
        pg.wait_for_timeout(600)
        print('③ 이름 바꾸기:', pg.evaluate("() => { const t=App.D.snTopics.items; return t[t.length-1].name }"))

        # 축 옮기기 (상황 → 대상)
        pg.evaluate("() => document.querySelector('[data-action=\"sn-topic-move\"]').click()")
        pg.wait_for_timeout(600)
        print('③ 축 옮기기:', pg.evaluate("() => { const t=App.D.snTopics.items; const x=t[t.length-1]; return x.axis+' / '+x.sk }"))

        # ④ 최근 쓴 주제에 뜨는지
        pg.evaluate("() => document.querySelector('[data-action=\"sn-topic-back\"]').click()")
        pg.wait_for_timeout(600)
        recent = pg.evaluate("""() => { const h=[...document.querySelectorAll('#snTpPane .sn-h2')].map(x=>x.textContent.trim()); return h; }""")
        print('④ 목록 머리글:', json.dumps(recent, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/func-2-list.png')

        # ⑤ 주제 상세 → 원고에 넣기 (편집 중인 노트의 「성경 말씀」)
        pg.evaluate("""() => {
          const d=App.D; const r=SNOTE.newNote('sun',{title:'기능 확인', passage:'롬 8:28'});
          window.__nid=r.id;
        }""")
        pg.wait_for_timeout(900)
        pg.evaluate("() => document.querySelector('[data-action=\"sn-topic\"]').click()")
        pg.wait_for_timeout(600)
        pg.evaluate("""() => { const q=document.getElementById('snTpQ'); q.value='소망'; q.dispatchEvent(new Event('input')); }""")
        pg.wait_for_timeout(400)
        pg.evaluate("() => document.querySelector('#snTopic [data-action=\"sn-topic-open\"]').click()")
        pg.wait_for_timeout(600)
        pg.evaluate("() => document.querySelector('#snTopic [data-action=\"sn-topic-insert\"]').click()")
        pg.wait_for_timeout(600)
        ins = pg.evaluate("""() => { const n=App.D.snotes.find(x=>x.title==='기능 확인'); return {sc:(n.scripture||'').slice(0,90), taHas:document.getElementById('snEScr').value.length>10}; }""")
        print('⑤ 원고에 넣기:', json.dumps(ins, ensure_ascii=False))

        # ⑥ 주제 지우기 (씨앗 주제) 후 「지운 씨앗」 기록
        pg.evaluate("() => document.querySelector('[data-action=\"sn-topic-del\"]').click()")
        pg.wait_for_timeout(600)
        pg.click('[data-yes]')
        pg.wait_for_timeout(700)
        dele = pg.evaluate("""() => ({sos:App.D.snTopics.items.filter(x=>x.name==='소망').length, del:App.D.snTopics.del, total:App.D.snTopics.items.length})""")
        print('⑥ 주제 지우기:', json.dumps(dele, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/func-3-after-delete.png')

        print('오류:', json.dumps(errs[:8], ensure_ascii=False))
        b.close()


if __name__ == '__main__':
    main()
