#!/usr/bin/env python3
"""성서유니온선교회 매일성경 묵상일정표에서 날짜별 본문을 받아 tools/qt-verses.json 으로 저장합니다.

사용: python3 tools/qt-fetch.py 2026-11 2026-12      (기본값도 2026-11 2026-12)
      START_DATE=2026-11-30 python3 tools/qt-fetch.py 2026-11 2026-12

· 달력 페이지: https://www.su.or.kr/03bible/daily/bibleCalendar.do?year=YYYY&month=M
· 달력의 각 날짜 칸에는 책 이름(이사야)과 본문 범위(43:1 - 43:13)가 따로 들어 있습니다.
  책 이름은 책이 바뀌는 날에만 나오므로 앞 날짜의 책 이름을 이어받아 씁니다.
· 말씀 전문은 받지 않습니다 — 날짜·본문 범위만 저장합니다(저작권).
"""
import html
import json
import os
import re
import sys
import urllib.request

BASE = 'https://www.su.or.kr/03bible/daily/bibleCalendar.do?year={y}&month={m}'
HERE = os.path.dirname(os.path.abspath(__file__))


def fetch(year, month):
    url = BASE.format(y=year, m=month)
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8', 'replace')


def cells(page_html):
    out = {}
    for m in re.finditer(r'fnReturnDay\((\d+)\s*\);(.*?)</td>', page_html, re.S):
        day = int(m.group(1))
        subs = [html.unescape(re.sub(r'<[^>]+>', '', s)).strip()
                for s in re.findall(r'<div class="subj">(.*?)</div>', m.group(2), re.S)]
        out[day] = subs
    return out


def month_items(year, month, book):
    items = []
    for day, subs in sorted(cells(fetch(year, month)).items()):
        rng = None
        for s in subs:
            if not s:
                continue
            if ':' not in s:
                book = s
            else:
                rng = s
        if not rng or not book:
            raise SystemExit('parse failed: %04d-%02d-%02d %r' % (year, month, day, subs))
        items.append({'date': '%04d-%02d-%02d' % (year, month, day),
                      'passage': '%s %s' % (book, re.sub(r'\s*-\s*', '-', rng).replace(' ', ''))})
    return items, book


def main():
    args = sys.argv[1:] or ['2026-11', '2026-12']
    start, end = args[0], (args[1] if len(args) > 1 else args[0])
    sy, sm = map(int, start.split('-'))
    ey, em = map(int, end.split('-'))
    start_date = os.environ.get('START_DATE', '')
    items, book = [], ''
    y, m = sy, sm
    while (y, m) <= (ey, em):
        got, book = month_items(y, m, book)
        items += got
        m += 1
        if m > 12:
            y, m = y + 1, 1
    if start_date:
        items = [i for i in items if i['date'] >= start_date]
    path = os.path.join(HERE, 'qt-verses.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(items, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('%d건 %s ~ %s → %s' % (len(items), items[0]['date'], items[-1]['date'], path))


if __name__ == '__main__':
    main()
