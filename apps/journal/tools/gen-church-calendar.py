#!/usr/bin/env python3
"""「2027년 교회력과 매일성서정과」 달력 PDF →
   목회일지 앱의 교회력 데이터(seed-church-calendar.js).

   쓰는 법:  python3 tools/gen-church-calendar.py "/경로/2027 목회달력.pdf"

   PDF 5~17쪽(2026년 12월 ~ 2027년 12월)의 날짜 칸에서
     ① 날짜 칸 위 의전색 띠(색상 그대로)  ② 교회력 절기  ③ 기념일(교회·세계교회·국가)
     ④ 매일성서정과 본문(오른쪽 정렬 이탤릭 = 준연속 읽기) 을 뽑는다.
   2026년 11월 29일(대림절 첫째 주일)·30일은 달력에 없어 개정공동성서정과 B년으로 채운다.
"""
import pymupdf, json, re, datetime, sys, os

PDF = sys.argv[1] if len(sys.argv) > 1 else 'attachments/2026-11-30/2027 목회달력-9ad4f437dfbb43d3bb6ac575ebbc9adb.pdf'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'seed-church-calendar.js')

BOOKS = ['시','창','출','레','민','신','수','삿','룻','삼상','삼하','왕상','왕하','대상','대하','스','느','에','욥','잠','전','아','사','렘','애','겔','단','호','욜','암','옵','욘','미','나','합','습','학','슥','말',
         '마','막','눅','요','행','롬','고전','고후','갈','엡','빌','골','살전','살후','딤전','딤후','딛','몬','히','약','벧전','벧후','요일','요이','요삼','유','계']
BOOKS = sorted(BOOKS, key=len, reverse=True)
RX_READ = re.compile(r'^(또는\s*)?(?:' + '|'.join(map(re.escape, BOOKS)) + r')\s*\d')
RX_OPT = re.compile(r'^또는\s*')
# 절기(교회력) 이름에 들어가는 말 — 나머지는 기념일로 본다
SEASON_WORDS = ('대림절','성탄','주현절','주님수세','사순절','종려','고난주일','성금요일','부활','성령강림','삼위일체','왕이신그리스도','재의수요일','산상변모','승천')

COLOR_MAP = [((0.416,0.078,0.576),'purple'), ((0.612,0.110,0.161),'crimson'),
             ((0.631,0.098,0.071),'red'), ((0.086,0.408,0.200),'green'),
             ((0.118,0.455,0.322),'green'), ((1.0,1.0,1.0),'white'), ((0.0,0.0,0.0),'black')]

def colkey(f):
    r = [round(v,2) for v in f[:3]]
    for k,v in COLOR_MAP:
        if all(abs(a-b) <= 0.03 for a,b in zip(k,r)): return v
    return None

def grid(pg):
    vs, hs = [], []
    for x in pg.get_drawings():
        r = x['rect']
        if r.height > 200 and r.width < 2: vs.append(round(r.x0,1))
        if r.width > 500 and r.height < 2 and r.x1 > 700: hs.append(round(r.y0,1))
    vs = sorted(set(vs)); hs = sorted(set(hs))
    return vs, [(hs[i],hs[i+1]) for i in range(len(hs)-1) if hs[i+1]-hs[i] > 40]

def clean(t):
    t = t.replace('\x01',' ')
    t = re.sub(r'^\d{1,2}/\s*','',t)      # '1/ 주현절후넷째주일' 같은 인쇄 잔재
    t = t.strip().strip('/').strip()
    return re.sub(r'\s+',' ',t)

def norm_season(s):
    s = clean(s)
    s = re.sub(r'([가-힣])\s+([가-힣])(?=\s*\d)', r'\1\2', s)
    KNOWN = {'왕이신그리스도주일':'왕이신 그리스도 주일','주님수세주일':'주님수세 주일',
             '산상변모주일':'산상변모 주일','삼위일체주일':'삼위일체 주일',
             '성령강림주일':'성령강림 주일','성령강림절':'성령강림절'}
    if s in KNOWN: return KNOWN[s]
    s = re.sub(r'^(성령강림절후|주현절후|성탄절 후|대림절|사순절|부활절)\s*(.+?)주일$', r'\1 \2 주일', s)
    return re.sub(r'\s+',' ',s).strip()

def norm_read(t):
    t = clean(t)
    opt = ''
    m = re.match(r'^또는\s*', t)
    if m:
        opt, t = '또는 ', t[m.end():]
    t = re.sub(r'([가-힣])\s+([가-힣])(?=\s*\d)', r'\1\2', t)   # '삼 상2:18' → '삼상 2:18'
    t = re.sub(r'^([가-힣]{1,3})(\d)', r'\1 \2', t)             # '시79' → '시 79'
    t = re.sub(r'또는\s*', '또는 ', t).strip()                     # '또는겔' → '또는 겔'
    return (opt + t).strip()

doc = pymupdf.open(PDF)
MONTHS = [(2026,12)] + [(2027,m) for m in range(1,13)]
days = {}

for idx, pn in enumerate(range(4,17)):
    y, m = MONTHS[idx]
    pg = doc[pn]
    vs, rows = grid(pg)
    notes, bands = [], []
    for x in pg.get_drawings():
        r, f = x['rect'], x.get('fill')
        if not f: continue
        if 12 < r.height < 25 and r.width > 300 and abs(f[0]-0.922) < 0.03 and abs(f[2]-0.945) < 0.03:
            notes.append((r.x0-1, r.y0-1, r.x1+1, r.y1+1))
        elif 9 < r.height < 20 and r.width >= 15 and r.y0 > 80:
            k = colkey(f)
            if k: bands.append((r.y0, r.x0, r.x1, k))

    spans = []
    for b in pg.get_text('dict')['blocks']:
        if b['type'] != 0: continue
        for l in b.get('lines',[]):
            for s in l['spans']:
                t = s['text'].replace('\x01',' ').strip()
                if not t: continue
                if s['bbox'][1] > 555 or s['bbox'][1] < 88: continue
                if any(n[0] <= s['bbox'][0] <= n[2] and n[1] <= s['bbox'][1] <= n[3] for n in notes): continue
                spans.append({'t':t,'x0':s['bbox'][0],'y0':s['bbox'][1],'x1':s['bbox'][2],
                              'size':round(s['size'],1),'font':s['font']})

    cells = []
    for d in [s for s in spans if s['size'] >= 13.5 and re.fullmatch(r'\d{1,2}', s['t'])]:
        ci = next((i for i in range(7) if vs[i] <= d['x0'] < vs[i+1]), None)
        ri = next((i for i, r in enumerate(rows) if r[0] <= d['y0'] < r[1]), None)
        if ci is None or ri is None: continue
        cells.append({'row':ri,'col':ci,'day':int(d['t']),'span':d})
    cells.sort(key=lambda c:(c['row'], c['col']))

    first = datetime.date(y, m, 1)
    if cells:
        d0 = cells[0]['day']
        if d0 == 1: cur = first
        elif d0 > 20:
            prev_last = (first - datetime.timedelta(days=1)).day
            cur = first - datetime.timedelta(days=prev_last - d0 + 1)
        else: cur = first.replace(day=d0)

    for c in cells:
        d = c['span']; L, R = vs[c['col']], vs[c['col'] + 1]; top, bot = rows[c['row']]
        inside = [s for s in spans if L-1 <= s['x0'] < R and top <= s['y0'] < bot and s is not d]
        inside = [s for s in inside if not (abs(s['y0']-d['y0']) < 2 and s['x0'] < d['x1']+16 and s['x0'] >= d['x0']-2)]
        inside.sort(key=lambda s:(round(s['y0']/2), s['x0']))
        lines = []
        for s in inside:
            if lines and abs(lines[-1]['y'] - s['y0']) < 3.2: lines[-1]['sp'].append(s)
            else: lines.append({'y':s['y0'],'sp':[s]})

        rec = {'c':[], 's':'', 'm':[], 'r':[], 'a':[]}
        for ln in lines:
            txt = re.sub(r'\s+',' ', ' '.join(x['t'] for x in ln['sp'])).strip()
            alt = any('Batang' in x['font'] for x in ln['sp']) or ln['sp'][0]['x0'] > (L+R)/2 + 14
            if RX_READ.match(norm_read(txt)):
                txt = norm_read(txt)
                if alt: rec['a'].append(txt)
                elif RX_OPT.match(txt) and rec['r']: rec['r'][-1] += ' ' + txt
                else: rec['r'].append(txt)
            elif re.fullmatch(r'[0-9:,\-()a-z\s]+', txt) and rec['r']:
                rec['r'][-1] += ' ' + txt
            else:
                lab = clean(txt)
                if not lab: continue
                if any(w in lab for w in SEASON_WORDS) and not rec['s']: rec['s'] = norm_season(lab)
                else: rec['m'] += [p.strip() for p in lab.split('/') if p.strip()]
        cs = []
        for bnd in bands:
            if bnd[0] >= top-2 and bnd[0] < top+22 and bnd[1] >= L-2 and bnd[1] < R+2 and bnd[3] not in cs:
                cs.append(bnd[3])
        cs = [x for x in cs if x != 'white']
        rec['c'] = cs if cs else ['white']
        days[cur.isoformat()] = rec
        cur += datetime.timedelta(days=1)

# 달력에 빠진 2027-07-31 (7월 31일 토요일 칸이 인쇄되지 않았다) — 절기 색만 채운다
days.setdefault('2027-07-31', {'c':['green'], 's':'', 'm':[], 'r':[], 'a':[]})
# 2026년 11월 마지막 주 — 달력은 12월부터 시작하지만 한 주가 끊기지 않게 대림절로 이어 둔다
days['2026-11-29'] = {'c':['purple'], 's':'대림절 첫째 주일', 'm':[],
                      'r':['사 64:1-9','시 80:1-7, 17-19','고전 1:3-9','막 13:24-37'], 'a':[]}
days['2026-11-30'] = {'c':['purple'], 's':'', 'm':[], 'r':[], 'a':[]}

days = {k: days[k] for k in sorted(days)}

META = {
  'title': '2027년 교회력과 매일성서정과 달력',
  'cycle': '개정공동성서정과 B년',
  'range': ['2026-11-29','2027-12-31'],
  'count': len(days),
}

body = json.dumps({'meta':META, 'days':days}, ensure_ascii=False, separators=(',',':'))

head = """/* 교회력·매일성서정과 — 2027년 교회력·매일성서정과 달력(2026년 12월 ~ 2027년 12월)
   tools/gen-church-calendar.py 가 PDF에서 그대로 뽑아 만든 파일 — 손으로 고치지 말고 원본을 다시 뽑는다.

   days['YYYY-MM-DD'] = {
     c: 의전색 ['purple' 대림·사순 보라 | 'white' 흰색 | 'green' 녹색 | 'red' 성령강림 붉은색
                | 'crimson' 고난주간 검붉은색 | 'black' 성금요일 검은색]  (두 색이면 고난주간처럼 둘 다)
     s: 교회력 절기 이름
     m: 기념일 (교회·세계교회·국가)
     r: 매일성서정과 본문 (구약·시편·서신·복음)
     a: 준연속 읽기(달력 오른쪽 이탤릭) 본문
   } */
window.CHURCH_CAL = """
open(OUT,'w',encoding='utf-8').write(head + body + ';\n')
print('wrote', os.path.normpath(OUT), len(body), 'bytes,', len(days), 'days')
