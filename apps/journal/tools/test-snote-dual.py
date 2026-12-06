"""성구 사전 두 칸(개역한글·개역개정) 확인 — 로컬 서버 + 크로미움.
   실행: cd work/Church && python3 journal/tools/test-snote-dual.py
"""
import json, os, sys, sys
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
        pg.on('console', lambda m: errs.append((m.type, m.text[:200])) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append(('pageerror', str(e)[:400])))
        pg.goto(base + '/journal/index.html', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=25000)
        pg.wait_for_timeout(1500)

        info = pg.evaluate("""() => {
          const D=App.D, t=D.snTopics||{};
          const cnt={}; (t.items||[]).forEach(x=>{cnt[x.axis]=(cnt[x.axis]||0)+1});
          return {ver:t.v, total:(t.items||[]).length, cnt,
                  withSk:(t.items||[]).filter(x=>x.sk).length,
                  del:(t.del||[]).length};
        }""")
        print('① 새 기기 주제:', json.dumps(info, ensure_ascii=False))

        # ── 성구 사전: 주제 상세 두 칸
        pg.evaluate("SNOTE.openTopics('')")
        pg.wait_for_timeout(700)
        pg.screenshot(path=f'{SHOTS}/dual-1-topics.png')
        pg.evaluate("""() => {
          const b=[...document.querySelectorAll('#snTopic [data-action="sn-topic-open"]')];
          const x=b.find(n=>n.textContent.indexOf('풍랑')>=0)||b[0]; x.click();
        }""")
        pg.wait_for_timeout(900)
        dual = pg.evaluate("""() => {
          const p=document.querySelector('#snTopic .sn-bib-pane');
          const d=p.querySelector('.sn-dual');
          const cols=p.querySelectorAll('.sn-dual-col');
          const r=k=>{const b=k.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}};
          return {duals:p.querySelectorAll('.sn-dual').length,
                  cols:cols.length,
                  left:r(cols[0]), right:r(cols[1]),
                  heads:[...cols].map(c=>c.querySelector('.sn-dual-h').textContent.trim()),
                  leftLines:cols[0].querySelectorAll('li').length,
                  rightText:cols[1].querySelector('.sn-dual-empty')?cols[1].querySelector('.sn-dual-empty').textContent.trim():'',
                  src:p.querySelector('.sn-bib-src').textContent.trim().slice(0,80)};
        }""")
        print('② 주제 상세 두 칸:', json.dumps(dual, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/dual-2-topic-detail.png')

        # ── 개역개정 붙여넣기 → 저장 → 두 칸에 함께
        pg.click('#snTopic .sn-dual-empty')
        pg.wait_for_timeout(400)
        pg.fill('#snKr2Ta', '1 그 후에 예수께서 제자들과 함께 배에 오르시매\n2 큰 광풍이 일어나며 물결이 배에 부딪히매\n3 예수께서 깨어 바람을 꾸짖으시니')
        pg.screenshot(path=f'{SHOTS}/dual-3-paste-open.png')
        pg.click('#snTopic [data-action="sn-kr2-save"]')
        pg.wait_for_timeout(700)
        after = pg.evaluate("""() => {
          const p=document.querySelector('#snTopic .sn-bib-pane');
          const cols=p.querySelectorAll('.sn-dual-col');
          return {kr2Lines:cols[1].querySelectorAll('li').length,
                  kr2First:(cols[1].querySelector('li')||{textContent:''}).textContent.trim(),
                  saved:!!(App.D.snBible['마가복음 4:37-41']||{}).kr2,
                  empty:!!p.querySelector('.sn-dual-empty')};
        }""")
        print('③ 붙여넣기 저장:', json.dumps(after, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/dual-4-topic-both.png')

        # ── 본문 검색
        pg.evaluate("SNOTE.openBible({})")
        pg.wait_for_timeout(500)
        pg.fill('#snBibQ', '요 3:16')
        pg.click('[data-action="sn-bib-go"]')
        pg.wait_for_timeout(700)
        bib = pg.evaluate("""() => {
          const p=document.getElementById('snBibPane');
          const cols=p.querySelectorAll('.sn-dual-col');
          return {duals:p.querySelectorAll('.sn-dual').length, cols:cols.length,
                  left:[...cols[0].querySelectorAll('li')].map(l=>l.textContent.trim().slice(0,18)),
                  right:cols[1].querySelector('.sn-dual-empty')?'빈칸':'본문'};
        }""")
        print('④ 본문 검색:', json.dumps(bib, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/dual-5-bible.png')
        # 그 구절의 개역개정을 저장해 두고 다시 보기
        pg.click('#snBibPane .sn-dual-empty')
        pg.wait_for_timeout(300)
        pg.fill('#snKr2Ta', '16 하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니')
        pg.click('#snBibPane [data-action="sn-kr2-save"]')
        pg.wait_for_timeout(600)
        pg.screenshot(path=f'{SHOTS}/dual-6-bible-both.png')
        pg.click('[data-action="sn-bib-close"]')
        pg.wait_for_timeout(300)

        # ── 편집 화면 ⑥ 성경 말씀
        pg.evaluate("""() => {
          const d=App.D; d.ui.sermonPage='hub'; App.save();
          SNOTE.newNote('sun', {title:'두 칸 확인', passage:'요 3:16'});
        }""")
        pg.wait_for_timeout(1200)
        ed = pg.evaluate("""() => {
          const box=document.getElementById('snEScrDual');
          const cols=box.querySelectorAll('.sn-dual-col');
          return {has:!!box, cols:cols.length,
                  leftLines:cols[0]?cols[0].querySelectorAll('li').length:0,
                  rightLines:cols[1]?cols[1].querySelectorAll('li').length:0,
                  h:[...cols].map(c=>Math.round(c.getBoundingClientRect().height))};
        }""")
        print('⑤ 편집 ⑥ 두 칸:', json.dumps(ed, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/dual-7-editor.png')
        # 원고에 넣기 → 낭독 화면
        pg.click('[data-action="sn-bible"]')
        pg.wait_for_timeout(500)
        pg.fill('#snBibQ', '요 3:16')
        pg.click('[data-action="sn-bib-go"]')
        pg.wait_for_timeout(500)
        pg.click('[data-action="sn-bib-insert"]')
        pg.wait_for_timeout(500)
        pg.click('[data-action="sn-bib-close"]')
        pg.wait_for_timeout(300)
        script = pg.evaluate("() => { const n=App.D.snotes[App.D.snotes.length-1]; return {sc:n.scripture} }")
        print('⑥ 넣은 본문:', json.dumps(script, ensure_ascii=False))
        pg.evaluate("""() => { const n=App.D.snotes[App.D.snotes.length-1]; SNOTE.closeEditor(); SNOTE.openRead(n.id) }""")
        pg.wait_for_timeout(900)
        rd = pg.evaluate("""() => {
          const scr=document.querySelector('#snRDoc .sn-r-scr');
          const cols=scr?scr.querySelectorAll('.sn-dual-col'):[];
          return {dualScr:!!scr&&scr.classList.contains('sn-r-scr-dual'),
                  cols:cols.length,
                  h:[...cols].map(c=>Math.round(c.getBoundingClientRect().height)),
                  fs:cols.length?getComputedStyle(cols[0].querySelector('.sn-verses')).fontSize:''};
        }""")
        print('⑦ 낭독 본문:', json.dumps(rd, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/dual-8-read.png')

        print('콘솔 오류:', json.dumps(errs[:12], ensure_ascii=False))
        b.close()


if __name__ == '__main__':
    main()
