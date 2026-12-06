"""성구 사전 씨앗(journal/seed-topics.js) 구절 검증.
   앱의 parseRef(view-sermon-notes.js)와 같은 규칙으로 권·장·절을 읽고,
   journal/assets/bible/krv.json 에 실제로 있는 절인지 확인한다.
   실행: python3 journal/tools/verify-topics.py
"""
import json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SEED = os.path.join(ROOT, 'journal', 'seed-topics.js')
KRV  = os.path.join(ROOT, 'journal', 'assets', 'bible', 'krv.json')

BOOKS = ['창세기','출애굽기','레위기','민수기','신명기','여호수아','사사기','룻기','사무엘상','사무엘하',
 '열왕기상','열왕기하','역대상','역대하','에스라','느헤미야','에스더','욥기','시편','잠언','전도서',
 '아가','이사야','예레미야','예레미야애가','에스겔','다니엘','호세아','요엘','아모스','오바댜','요나',
 '미가','나훔','하박국','스바냐','학개','스가랴','말라기','마태복음','마가복음','누가복음','요한복음',
 '사도행전','로마서','고린도전서','고린도후서','갈라디아서','에베소서','빌립보서','골로새서',
 '데살로니가전서','데살로니가후서','디모데전서','디모데후서','디도서','빌레몬서','히브리서','야고보서',
 '베드로전서','베드로후서','요한일서','요한이서','요한삼서','유다서','요한계시록']

ALIAS = [
 ('창세기','창'),('출애굽기','출'),('레위기','레'),('민수기','민'),('신명기','신'),('여호수아','수'),
 ('사사기','삿'),('룻기','룻'),('사무엘상','삼상'),('사무엘하','삼하'),('열왕기상','왕상'),('열왕기하','왕하'),
 ('역대상','대상'),('역대하','대하'),('에스라','스'),('느헤미야','느'),('에스더','에'),('욥기','욥'),
 ('시편','시'),('잠언','잠'),('전도서','전'),('아가','아'),('이사야','사'),('예레미야','렘'),
 ('예레미야애가','애가'),('예레미야애가','애'),('에스겔','겔'),('다니엘','단'),('호세아','호'),('요엘','욜'),
 ('아모스','암'),('오바댜','옵'),('요나','욘'),('미가','미'),('나훔','나'),('하박국','합'),('스바냐','습'),
 ('학개','학'),('스가랴','슥'),('말라기','말'),('마태복음','마태'),('마태복음','마'),('마가복음','마가'),
 ('마가복음','막'),('누가복음','누가'),('누가복음','눅'),('요한복음','요'),('사도행전','행'),('로마서','롬'),
 ('고린도전서','고전'),('고린도후서','고후'),('갈라디아서','갈'),('에베소서','엡'),('빌립보서','빌'),
 ('골로새서','골'),('데살로니가전서','살전'),('데살로니가후서','살후'),('디모데전서','딤전'),
 ('디모데후서','딤후'),('디도서','딛'),('빌레몬서','몬'),('히브리서','히'),('야고보서','약'),
 ('베드로전서','벧전'),('베드로후서','벧후'),('요한일서','요일'),('요한이서','요이'),('요한삼서','요삼'),
 ('유다서','유'),('요한계시록','계시록'),('요한계시록','계'),
]
# 앱과 같이 책의 정식 이름도 약어로 받는다 (예: '요나 1:4')
ALIAS += [(b, b) for b in BOOKS]
ALIAS.sort(key=lambda t: -len(t[1]))


def parse_ref(q):
    s = re.sub(r'\s+', '', str(q or ''))
    s = s.replace('~', '-').replace('〜', '-').replace('–', '-')
    if not s:
        return None
    hit = None
    for book, k in ALIAS:
        if s.startswith(k):
            hit = (book, k); break
    if not hit:
        return None
    rest = s[len(hit[1]):]
    rest = rest.replace('장', ':').replace('편', ':').replace('절', '')
    rest = re.sub(r'^:+', ':', rest); rest = re.sub(r':+$', '', rest)
    m = re.match(r'^(\d+)(?::(\d+)(?:-(\d+))?)?$', rest)
    if not m:
        return None
    ch = int(m.group(1))
    v1 = int(m.group(2)) if m.group(2) else 0
    v2 = int(m.group(3)) if m.group(3) else v1
    if not ch:
        return None
    if v1 and v2 and v2 < v1:
        v1, v2 = v2, v1
    return hit[0], ch, v1, v2


def main():
    raw = open(SEED, encoding='utf-8').read()
    j = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])
    krv = json.load(open(KRV, encoding='utf-8'))
    idx = {b[0]: b[1] for b in krv['books']}
    fails, total, names, dup = [], 0, {}, []
    counts = {}
    for ax in j['axes']:
        seen = set()
        for it in ax['items']:
            if it['n'] in seen:
                dup.append('%s: %s' % (ax['id'], it['n']))
            seen.add(it['n'])
            if it['n'] in names.setdefault(ax['id'], set()):
                pass
            for ref in it['refs']:
                total += 1
                p = parse_ref(ref)
                if not p:
                    fails.append((ax['id'], it['n'], ref, '표기 해석 실패')); continue
                book, ch, v1, v2 = p
                if book not in idx:
                    fails.append((ax['id'], it['n'], ref, '권 없음')); continue
                chs = idx[book]
                if ch < 1 or ch > len(chs):
                    fails.append((ax['id'], it['n'], ref, '장 범위 밖 (%s장=%d)' % (book, len(chs)))); continue
                arr = chs[ch - 1]
                if v1:
                    if v2 > len(arr):
                        fails.append((ax['id'], it['n'], ref,
                                      '절 범위 밖 (%s %d장=%d절, 요청 %d)' % (book, ch, len(arr), v2)))
                        continue
                    for v in range(v1, v2 + 1):
                        if not (arr[v - 1] or '').strip():
                            fails.append((ax['id'], it['n'], ref, '%d절 본문 비어 있음' % v))
        counts[ax['id']] = len(ax['items'])
    print('버전:', j.get('v'))
    print('축별 주제:', json.dumps(counts, ensure_ascii=False), '합계', sum(counts.values()))
    print('구절 수:', total)
    if dup:
        print('같은 축 안 중복 주제:', dup)
    if fails:
        print('실패 %d건:' % len(fails))
        for f in fails:
            print('  -', ' | '.join(f))
        sys.exit(1)
    print('실패 0건 — 모든 구절이 krv.json 에 실제로 있습니다.')


if __name__ == '__main__':
    main()
