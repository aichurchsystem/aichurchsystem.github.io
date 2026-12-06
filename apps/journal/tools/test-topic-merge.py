"""성구 사전 씨앗 병합 시험 — 예전 기기 상태(182주제)를 심어 두고 새 씨앗을 읽힌다.
   (가) 없는 새 주제만 더해지는가 (나) 이름 바꾼·지운·축 옮긴 주제가 그대로인가
   실행: cd work/Church && python3 journal/tools/test-topic-merge.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import testserver
from playwright.sync_api import sync_playwright

ROOT = '/workspace/work/Church'
SHOTS = '/workspace/work/snote-shots'
BASE_SEED = '/workspace/work/tmp/seed-base.js'
os.makedirs(SHOTS, exist_ok=True)



def old_state():
    """2026-11-29a 씨앗이 심긴 기기 — 목사님이 이름을 바꾸고, 지우고, 축을 옮긴 상태."""
    raw = open(BASE_SEED, encoding='utf-8').read()
    seed = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])
    items, i = [], 0
    for ax in seed['axes']:
        for it in ax['items']:
            i += 1
            name, refs, axis = it['n'], list(it['refs']), ax['id']
            if name == '슬픔':
                continue                                  # 지운 주제
            if name == '위로':
                name = '위로 (내가 고침)'                   # 이름만 바꿈 — 구절은 그대로
            if name == '감사':
                axis = 'audience'                          # 축을 옮김
            if name == '질병':
                refs = refs + ['시 6:2']                   # 구절을 하나 더함
            items.append({'id': 'tp_old%03d' % i, 'axis': axis, 'name': name,
                          'refs': refs, 'built': 1})
    items.append({'id': 'tp_my1', 'axis': 'situation', 'name': '내가 만든 주제',
                  'refs': ['롬 8:28'], 'custom': 1})
    return {'ui': {'tab': 'cover'}, 'snTopics': {'v': '20261129a', 'items': items, 'recent': []}}


def main():
    base = testserver.serve()
    st = old_state()
    print('심은 예전 상태: 주제', len(st['snTopics']['items']), '· v', st['snTopics']['v'])
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        ctx.add_init_script('localStorage.setItem("mj.v1", %s)'
                            % json.dumps(json.dumps(st, ensure_ascii=False)))
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(('pageerror', str(e)[:300])))
        pg.on('console', lambda m: errs.append((m.type, m.text[:160])) if m.type == 'error' else None)
        pg.goto(base + '/journal/index.html', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=25000)
        pg.wait_for_timeout(1800)

        r = pg.evaluate("""() => {
          const t=App.D.snTopics, items=t.items;
          const f=n=>items.filter(x=>x.name===n);
          const w=f('위로')[0]||null, wp=f('위로 (내가 고침)')[0]||null;
          const g=f('감사'), j=f('질병')[0];
          const cnt={}; items.forEach(x=>{cnt[x.axis]=(cnt[x.axis]||0)+1});
          return {v:t.v, total:items.length, cnt,
            del:(t.del||[]),
            위로_원래이름:!!w,
            위로_바꾼이름:wp?{axis:wp.axis, refs:wp.refs.length, sk:wp.sk||''}:null,
            슬픔: f('슬픔').length,
            감사: g.map(x=>x.axis), 감사refs: g.length?g[0].refs.length:0,
            질병refs: j?j.refs:[],
            내주제: f('내가 만든 주제').length,
            새주제_있음: ['요셉의 길','송구영신','원로 목사','3.1절','치매 환자를 돌보는 이']
              .filter(n=>items.some(x=>x.name===n)),
            sk있음: items.filter(x=>x.sk).length,
            dupNames: Object.entries(items.reduce((a,x)=>{a[x.axis+'|'+x.name]=(a[x.axis+'|'+x.name]||0)+1;return a},{})).filter(([k,v])=>v>1)
          };
        }""")
        print('① 병합 뒤:', json.dumps(r, ensure_ascii=False))

        # 같은 기기에서 한 번 더 열기 — 두 번 더해지지 않는지
        pg.reload(wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=25000)
        pg.wait_for_timeout(1500)
        r2 = pg.evaluate("""() => {
          const t=App.D.snTopics, items=t.items;
          return {v:t.v, total:items.length, del:t.del.length,
            dupNames: Object.entries(items.reduce((a,x)=>{a[x.axis+'|'+x.name]=(a[x.axis+'|'+x.name]||0)+1;return a},{})).filter(([k,v])=>v>1),
            sak: document.querySelectorAll('.sn-season').length};
        }""")
        print('② 다시 열기:', json.dumps(r2, ensure_ascii=False))

        # ── 화면에서 주제를 지우고 다시 열기 (씨앗이 되살리지 않는지)
        #    앞 시험의 초기 주입(add_init_script)이 다시 돌지 않도록 새 창에서 한다
        pg.close()
        ctx2 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = ctx2.new_page()
        pg.on('pageerror', lambda e: errs.append(('pageerror', str(e)[:300])))
        pg.goto(base + '/journal/index.html', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=25000)
        pg.wait_for_timeout(1500)
        pg.evaluate("SNOTE.openTopics('')")
        pg.wait_for_timeout(600)
        pg.evaluate("""() => {
          document.getElementById('snTpQ').value='광야';
          document.getElementById('snTpQ').dispatchEvent(new Event('input'));
        }""")
        pg.wait_for_timeout(500)
        pg.evaluate("() => document.querySelector('#snTopic [data-action=\"sn-topic-open\"]').click()")
        pg.wait_for_timeout(500)
        pg.evaluate("() => document.querySelector('[data-action=\"sn-topic-del\"]').click()")
        pg.wait_for_timeout(600)
        pg.screenshot(path=f'{SHOTS}/merge-1-delete-ask.png')
        ok = pg.evaluate("""() => {
          const b=document.querySelector('[data-yes]'); if(b){b.click();return true} return false;
        }""")
        pg.wait_for_timeout(800)
        print('③ 화면에서 「광야」 지우기:', ok,
              pg.evaluate("() => JSON.stringify({has:App.D.snTopics.items.some(x=>x.name==='광야'), del:App.D.snTopics.del})"))
        pg.reload(wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=25000)
        pg.wait_for_timeout(1500)
        r3 = pg.evaluate("""() => {
          const t=App.D.snTopics;
          return {total:t.items.length, 광야:t.items.filter(x=>x.name==='광야').length, del:t.del};
        }""")
        print('④ 지운 뒤 다시 열기:', json.dumps(r3, ensure_ascii=False))
        pg.screenshot(path=f'{SHOTS}/merge-2-after.png')
        print('오류:', json.dumps(errs[:10], ensure_ascii=False))
        b.close()


if __name__ == '__main__':
    main()
