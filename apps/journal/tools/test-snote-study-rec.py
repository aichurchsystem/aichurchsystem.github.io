"""교재·녹음·백업 시험 — 390px 헤드리스 크롬 (가짜 마이크)
   실행: cd work/Church && python3 journal/tools/test-snote-study-rec.py
"""
import json, os, sys, base64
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
    with sync_playwright() as p:
        b = p.chromium.launch(args=[
            '--no-sandbox', '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                            permissions=['microphone'], accept_downloads=True)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: ERRS.append('pageerror: ' + str(e)[:300]))
        pg.on('console', lambda m: ERRS.append('console: ' + m.text[:200]) if m.type == 'error' else None)
        pg.goto(base + '/journal/?go=snote', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg.wait_for_timeout(1200)
        log('⓪ 부팅', pg.evaluate("() => ({n:(App.D.snotes||[]).length, ver:App.VERSION})"))

        # 원고를 가진 노트를 만든다
        pg.evaluate("""() => {
          const D=App.D;
          const n=D.snotes.filter(x=>x.cat==='sun')[3];
          n.title='부활의 첫 열매';
          n.date='2026-04-05'; n.time='11:00'; n.passage='고전 15:20-23';
          n.audience='청년'; n.audiences=['청년','성도']; n.tags=['부활','소망']; n.minutes=35;
          n.status='done';
          n.blocks=[
            {id:'b1',type:'h1',text:'부활의 첫 열매'},
            {id:'b2',type:'p',text:'그리스도께서 죽은 자 가운데서 다시 살아나셨습니다.'},
            {id:'b3',type:'p',text:'이것이 우리의 소망입니다.'},
            {id:'b4',type:'ul',text:'첫째, 부활은 사실입니다'},
            {id:'b5',type:'ul',text:'둘째, 부활은 우리의 미래입니다'},
            {id:'b6',type:'scr',ref:'고린도전서 15:20-23',text:'부활의 첫 열매 — 원고 메모'}
          ];
          n.study={summary:'부활은 믿음의 근거이며 우리의 소망입니다. 바울은 고린도 교회에 부활을 다시 확인합니다.',
            obs:'그리스도께서 첫 열매로 일컬어집니다.', interp:'첫 열매는 나머지 수확을 보장합니다.',
            apply:'오늘 두려움 대신 부활의 소망으로 삽니다.',
            qs:['부활을 어떻게 경험했나요?','소망이 사라질 때 무엇이 붙드나요?'],
            days:[], prayer:'부활의 소망으로 살게 하소서.', at:''};
          App.save();
          window.__NID=n.id;
        }""")
        pg.wait_for_timeout(300)

        # ── 교재 페이지
        pg.evaluate("() => SNSTY_stub = null")
        pg.evaluate("""() => { const n=App.D.snotes.find(x=>x.title='') }""") if False else None
        pg.evaluate("() => { window.SNSTY.open(window.__NID); }")
        pg.wait_for_timeout(900)
        r = pg.evaluate("""() => ({
          open:!document.getElementById('snStudy').hidden,
          secs:[...document.querySelectorAll('#snStudy .stu-sec h2')].map(h=>h.textContent.trim().slice(0,14)),
          duals:document.querySelectorAll('#snStudy .sn-dual').length,
          days:document.querySelectorAll('#snStudy .stu-day').length,
          qs:document.querySelectorAll('#snStudy .stu-q').length,
          head:document.querySelector('#snStudy h1').textContent,
          over:document.getElementById('snStudy').scrollWidth-document.getElementById('snStudy').clientWidth
        })""")
        log('① 교재 화면', r)
        pg.screenshot(path=f'{SHOTS}/c1-study-390.png')

        # 질문 더하기 · 묵상 입력 · 저장
        pg.click('#snStudy [data-action="stu-qadd"]')
        pg.wait_for_timeout(500)
        r = pg.evaluate("""() => ({qs:document.querySelectorAll('#snStudy .stu-q').length,
          data:(App.D.snotes.find(x=>x.id===window.__NID).study.qs||[]).length})""")
        log('② 질문 더하기', r)
        pg.fill('#snStudy [data-stud="0"]', '부활의 소망을 나눕니다')
        pg.wait_for_timeout(700)
        r = pg.evaluate("""() => { const s=App.D.snotes.find(x=>x.id===window.__NID).study;
          return {day0:s.days[0].t, days:s.days.map(d=>d.w+' '+d.d)} }""")
        log('③ 묵상 입력·저장', r)

        # PDF — 브라우저 안에서 그린 쪽을 PNG 로 받아 확인
        os.makedirs(f'{SHOTS}/pdf', exist_ok=True)
        data = pg.evaluate("""() => {
          const n=App.D.snotes.find(x=>x.id===window.__NID);
          const pages=SNSTY.renderPages(n);
          return {n:pages.length, imgs:pages.map(c=>c.toDataURL('image/png'))};
        }""")
        for i, im in enumerate(data['imgs']):
            with open(f'{SHOTS}/pdf/page{i+1}.png', 'wb') as f:
                f.write(base64.b64decode(im.split(',')[1]))
        log('④ PDF 쪽', {'pages': data['n']})

        # PDF 파일 내려받기
        pg.evaluate("() => SNSTY.dlSheet(window.__NID)")
        pg.wait_for_timeout(300)
        with pg.expect_download(timeout=20000) as dl:
            pg.click('#scrim [data-action="stu-save"][data-kind="pdf"][data-how="down"]')
        d = dl.value
        path = '/workspace/work/snote-shots/교재시험.pdf'
        d.save_as(path)
        raw = open(path, 'rb').read()
        log('⑤ PDF 내려받기', {'name': d.suggested_filename, 'size': len(raw),
                             'pdf': raw[:5].decode('latin1'), 'pages': raw.count(b'/Type /Page') - raw.count(b'/Type /Pages'),
                             'eof': raw.rstrip().endswith(b'%%EOF')})

        # 글 파일
        pg.wait_for_timeout(300)
        pg.evaluate("() => SNSTY.dlSheet(window.__NID)")
        pg.wait_for_timeout(250)
        with pg.expect_download(timeout=20000) as dl2:
            pg.click('#scrim [data-action="stu-save"][data-kind="txt"][data-how="down"]')
        d2 = dl2.value
        path2 = '/workspace/work/snote-shots/교재시험.txt'
        d2.save_as(path2)
        txt = open(path2, 'rb').read().decode('utf-8-sig')
        log('⑥ 글 파일', {'name': d2.suggested_filename, 'len': len(txt),
                         'has': ('1. 설교 요약' in txt and '기도제목' in txt and '개역한글' in txt)})

        # 원고 넘겨 교재 받기 — 글이 만들어지는지
        r = pg.evaluate("""() => { const n=App.D.snotes.find(x=>x.id===window.__NID);
          const t=SNSTY.bundle(n); return {len:t.length, head:t.slice(0,60), hasBlocks:t.indexOf('부활의 첫 열매')>=0}; }""")
        log('⑦ 교재 요청 글', r)
        pg.screenshot(path=f'{SHOTS}/c2-study-mid.png')
        pg.evaluate("() => SNSTY.close()")

        # ── 녹음 (설교 노트)
        pg.evaluate("""() => REC.open('snote', window.__NID, {theme:'light', label:'부활의 첫 열매'})""")
        pg.wait_for_timeout(500)
        pg.screenshot(path=f'{SHOTS}/r1-rec-390.png')
        pg.click('[data-action="rec-start"]')
        pg.wait_for_timeout(1800)
        r = pg.evaluate("""() => ({txt:document.getElementById('recTime').textContent,
          stat:document.getElementById('recStatTx').textContent, btns:document.querySelectorAll('.rec-b').length})""")
        log('⑧ 녹음 시작', r)
        pg.screenshot(path=f'{SHOTS}/r2-recording-390.png')
        pg.click('[data-action="rec-pause"]')
        pg.wait_for_timeout(700)
        r = pg.evaluate("() => document.getElementById('recStatTx').textContent")
        log('⑨ 일시정지', r)
        pg.click('[data-action="rec-resume"]')
        pg.wait_for_timeout(900)
        pg.click('[data-action="rec-stop"]')
        pg.wait_for_timeout(800)
        r = pg.evaluate("""() => ({title:(document.getElementById('recTitle')||{}).value,
          info:document.querySelector('.rec-saveinfo')&&document.querySelector('.rec-saveinfo').textContent})""")
        log('⑩ 정지 후 저장 준비', r)
        pg.screenshot(path=f'{SHOTS}/r3-save-390.png')
        pg.click('[data-action="rec-save"]')
        pg.wait_for_timeout(1200)
        r = pg.evaluate("""() => ({rows:document.querySelectorAll('#recList .rec-row').length,
          metas:(App.D.recs||[]).length, sub:document.querySelector('.rec-sub')&&document.querySelector('.rec-sub').textContent})""")
        log('⑪ 저장', r)
        pg.screenshot(path=f'{SHOTS}/r4-list-390.png')

        # 재생
        pg.click('#recList .rec-p')
        pg.wait_for_timeout(900)
        r = pg.evaluate("""() => { const a=document.getElementById('recAudio');
          return {paused:a?a.paused:null, dur:a?a.duration:null, t:a?a.currentTime:null, label:document.querySelector('.rec-p').textContent}; }""")
        log('⑫ 재생', r)
        # IndexedDB 저장 확인
        r = pg.evaluate("""async () => {
          const all = await REC.all();
          const one = all.filter(r=>r.kind==='snote')[0] || {};
          return {count:all.length, size:(one.blob&&one.blob.size)||0, mime:one.mime, status:one.status,
                  title:one.title, inD:(App.D.recs||[]).length};
        }""")
        log('⑬ IndexedDB', r)

        # 녹음 오디오 내려받기
        pg.evaluate("() => REC.menu(document.querySelector('#recList .rec-row').dataset.rid)")
        pg.wait_for_timeout(300)
        with pg.expect_download(timeout=20000) as dl3:
            pg.click('#scrim [data-action="rec-down"]')
        d3 = dl3.value
        p3 = '/workspace/work/snote-shots/녹음시험.' + d3.suggested_filename.split('.')[-1]
        d3.save_as(p3)
        log('⑭ 녹음 내려받기', {'name': d3.suggested_filename, 'size': os.path.getsize(p3)})
        pg.evaluate("() => App.closeSheet()")
        pg.evaluate("() => REC.close()")
        pg.wait_for_timeout(300)

        # 새로고침 뒤 녹음 유지
        pg.reload(wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg.wait_for_timeout(1000)
        r = pg.evaluate("""async () => { const all=await REC.all();
          return {count:all.length, metas:(App.D.recs||[]).length, blocks:(App.D.snotes.find(x=>x.title==='부활의 첫 열매').blocks||[]).length,
            study:!!(App.D.snotes.find(x=>x.title==='부활의 첫 열매').study||{}).summary}; }""")
        log('⑮ 새로고침 뒤 유지', r)

        # ── 상담 녹음 (대상자를 하나 만들어 둔다)
        pg.evaluate("""() => {
          const D=App.D;
          D.people = D.people || [];
          if(!D.people.length) D.people.push({id:'p_test1', name:'김○○ (청년부)', category:'youth',
            contact:'010-0000-0000', note:'시험용'});
          D.records = D.records || [];
          D.records.push({id:'r_test1', personId:'p_test1', date:'2026-11-20', topic:'진로 고민',
            content:'상담 내용', next:'12/3 오후 2시'});
          D.ui.counselId = 'p_test1';
          App.save();
          App.go('counsel');
        }""")
        pg.wait_for_timeout(800)
        has = pg.evaluate("""() => ({people:(App.D.people||[]).length})""")
        log('⑯ 상담 화면', has)
        if has['people'] and has['people'] > 0:
            pg.evaluate("() => { const b=document.querySelector('[data-p]'); if(b) b.click(); }")
            pg.wait_for_timeout(700)
            r = pg.evaluate("""() => ({rec:!!document.querySelector('[data-prec]'),
              mic:document.querySelectorAll('[data-rrec]').length,
              over:document.documentElement.scrollWidth-innerWidth})""")
            log('⑰ 상담 녹음 버튼', r)
            pg.screenshot(path=f'{SHOTS}/r5-counsel-390.png')
            if r['rec']:
                pg.click('[data-prec]')
                pg.wait_for_timeout(400)
                pg.click('[data-action="rec-start"]')
                pg.wait_for_timeout(1500)
                pg.click('[data-action="rec-stop"]')
                pg.wait_for_timeout(700)
                pg.click('[data-action="rec-save"]')
                pg.wait_for_timeout(1000)
                r = pg.evaluate("""async () => { const all=await REC.all();
                  return {rows:document.querySelectorAll('#recList .rec-row').length,
                    counsel:all.filter(r=>r.kind==='counsel').length,
                    theme:document.getElementById('recOv').className}; }""")
                log('⑱ 상담 녹음 저장', r)
                pg.screenshot(path=f'{SHOTS}/r6-counsel-list-390.png')
                pg.evaluate("() => REC.close()")

        # ── 백업 (녹음 목록 포함·드라이브로 보내기)
        pg.evaluate("() => window.SNOTE.backupSheet()")
        pg.wait_for_timeout(400)
        r = pg.evaluate("""() => ({note:!!document.querySelector('.sn-bk-note'),
          noteTx:document.querySelector('.sn-bk-note')&&document.querySelector('.sn-bk-note').textContent,
          share:!!document.querySelector('[data-action="sn-backup-share"]')})""")
        log('⑲ 백업 화면', r)
        pg.screenshot(path=f'{SHOTS}/b9-backup-390.png')
        with pg.expect_download(timeout=20000) as dl4:
            pg.click('[data-action="sn-backup-share"]')
        d4 = dl4.value
        p4 = '/workspace/work/snote-shots/백업시험.json'
        d4.save_as(p4)
        js = json.load(open(p4, encoding='utf-8'))
        log('⑳ 백업 파일', {'name': d4.suggested_filename, 'v': js.get('v'),
                          'notes': len(js.get('notes', [])), 'recs': len(js.get('recs', [])),
                          'blocks': len((js['notes'][0] or {}).get('blocks') or []),
                          'has_blob': 'blob' in json.dumps(js.get('recs', []))})

        # 옛 백업(HTML 만) 되살리기
        pg.evaluate("() => App.closeSheet()")
        old = {"kind": "sermon-notes", "v": 2,
               "notes": [{"id": "oldbk1", "cat": "sun", "date": "2025-03-02", "title": "옛 백업 노트",
                          "body": "<div>옛 백업의 첫 문단</div><div>둘째 문단</div>"}]}
        pg.evaluate("() => window.SNOTE.backupSheet()")
        pg.wait_for_timeout(300)
        pg.fill('#snBkText', json.dumps(old, ensure_ascii=False))
        pg.click('[data-action="sn-backup-load"]')
        pg.wait_for_timeout(800)
        r = pg.evaluate("""() => { const n=App.D.snotes.find(x=>x.id==='oldbk1');
          return {added:!!n, body:n&&n.body, n:(App.D.snotes||[]).length}; }""")
        log('㉑ 옛 백업 복원', r)
        # 옛 백업 노트를 열면 블록으로 바뀐다
        pg.evaluate("() => window.SNOTE.openEditor('oldbk1')")
        pg.wait_for_timeout(700)
        r = pg.evaluate("""() => { const n=App.D.snotes.find(x=>x.id==='oldbk1');
          return {blocks:(n.blocks||[]).map(b=>b.type+':'+b.text.slice(0,16)), body0:(n.body0||'').slice(0,20)}; }""")
        log('㉒ 옛 백업 노트 변환', r)
        pg.screenshot(path=f'{SHOTS}/b10-old-backup-390.png')
        pg.evaluate("() => window.SNOTE.closeEditor()")

        # ── 회귀: D-day·상태·분류·필터·?go=diary
        pg.evaluate("""() => { const d=App.D;
          d.snotes.push({id:'future1', cat:'sun', date:App.addDays(App.todayKey(), 5), title:'다음 주일 설교', passage:'요 3:16'});
          App.save(); window.SNOTE.render(); }""")
        pg.wait_for_timeout(400)
        r = pg.evaluate("""() => {
          const d=App.D;
          const dd=[...document.querySelectorAll('.sn-gcard .dd')].map(x=>x.textContent);
          return {n:d.snotes.length, cats:(d.snotes||[]).reduce((m,x)=>{m[x.cat]=(m[x.cat]||0)+1;return m},{}),
            dday:dd, hub:!!document.querySelector('.sn-hubbar')};
        }""")
        log('㉓ 허브 회귀', r)
        pg.evaluate("() => App.go('sermons')")
        pg.wait_for_timeout(400)
        pg.evaluate("() => { const d=App.D; d.ui.sermonPage='list'; d.ui.snoteCat='sun'; App.save(); window.SNOTE.render(); }")
        pg.wait_for_timeout(700)
        r = pg.evaluate("""() => ({cards:document.querySelectorAll('.sn-note').length,
          chips:document.querySelectorAll('.sn-fc').length,
          over:document.documentElement.scrollWidth-innerWidth})""")
        log('㉔ 목록 회귀', r)
        pg.screenshot(path=f'{SHOTS}/b11-list-390.png')

        pg.goto(base + '/journal/?go=diary', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg.wait_for_timeout(1500)
        r = pg.evaluate("""() => ({page:App.D.ui.sermonPage,
          on:[...document.querySelectorAll('.screen.on')].map(s=>s.id),
          diary:!!document.querySelector('.sj-grid'), wd:!!document.querySelector('.sj-wd')})""")
        log('㉕ ?go=diary', r)

        # 360 · 교재 · 편집기 위쪽
        pg.goto(base + '/journal/?go=snote', wait_until='load')
        pg.wait_for_function('window.__mjBooted===true', timeout=40000)
        pg.wait_for_timeout(1000)
        for w in (390, 375, 360):
            pg.set_viewport_size({'width': w, 'height': 820})
            pg.wait_for_timeout(200)
            pg.evaluate("() => { const n=App.D.snotes.find(x=>x.title==='부활의 첫 열매'); window.SNSTY.open(n.id); }")
            pg.wait_for_timeout(600)
            r = pg.evaluate("""() => { const e=document.getElementById('snStudy'); const h=e.querySelector('.stu-h');
              return {over:e.scrollWidth-e.clientWidth, headOver:h.scrollWidth-h.clientWidth,
                docOver:document.documentElement.scrollWidth-innerWidth}; }""")
            log(f'㉖ 폭 {w} 교재', r)
            if w == 390:
                pg.screenshot(path=f'{SHOTS}/c3-study-top-390.png')
            if w == 360:
                pg.screenshot(path=f'{SHOTS}/c4-study-360.png')
            pg.evaluate("() => SNSTY.close()")
            pg.evaluate("() => { const n=App.D.snotes.find(x=>x.title==='부활의 첫 열매'); window.SNOTE.openEditor(n.id); }")
            pg.wait_for_timeout(500)
            r = pg.evaluate("""() => { const e=document.getElementById('snEdit');
              return {over:e.scrollWidth-e.clientWidth, docOver:document.documentElement.scrollWidth-innerWidth}; }""")
            log(f'㉖ 폭 {w} 편집', r)
            pg.screenshot(path=f'{SHOTS}/e1-editor-top-{w}.png')
            pg.evaluate("() => window.SNOTE.closeEditor()")
        pg.set_viewport_size({'width': 390, 'height': 844})

        print('ERRS', json.dumps(ERRS[:15], ensure_ascii=False))
        b.close()


if __name__ == '__main__':
    main()
