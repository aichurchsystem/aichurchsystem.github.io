#!/usr/bin/env python3
"""교회 인명부 앱 — 화면 검증 + 캡처.

  python3 tools/capture.py

찍는 것 (attachments/2026-12-04)
  교회인명부앱-표지.png             390×844 (권사 12명 · 부교역자 4명)
  교회인명부앱-표지-권사많음.png     같은 상태(권사 12명 → 외 N명)
  교회인명부앱-표지-부교역자없음.png
  교회인명부앱-표지-담임만.png
  교회인명부앱-표지-360.png         360×640
  교회인명부앱-PC.png               1440×1000
  교회인명부앱-검색-초성.png / 교회인명부앱-상세.png
  교회인명부앱-직분별명단.png
  교회인명부앱-예배안내.png
  교회인명부앱-관리자-업로드.png
  교회인명부앱-관리자-통계.png

검증값(가로 넘침·표지 스크롤·콘솔 오류)은 표준출력으로 찍는다.
"""
import functools
import http.server
import json
import os
import socketserver
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORKSPACE = os.path.abspath(os.path.join(ROOT, "..", ".."))
OUT = os.path.join(WORKSPACE, "attachments", "2026-12-04")
PORT = 8795

MEASURE = """() => {
  const d = document.documentElement;
  const cover = document.querySelector('#page-cover');
  const box = (sel) => { const el = document.querySelector(sel); if (!el) return null;
    const b = el.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.width)]; };
  return {
    vw: innerWidth, vh: innerHeight,
    overflowX: d.scrollWidth - innerWidth,
    docScroll: Math.max(0, d.scrollHeight - innerHeight),
    coverScroll: cover ? cover.scrollHeight - cover.clientHeight : null,
    photo: box('.scene-photo'), head: box('.scene-head'), group: box('.scene-group'),
    roll: box('.scene-roll'), left: box('.scene-org-left'), right: box('.scene-org-right'),
    ad: box('.scene-ad'), search: box('.scene-search'), links: box('.scene-links'), sig: box('.scene-sig'),
    cells: [...document.querySelectorAll('.scene-cell')].map((el) => el.textContent.trim()),
    staff: [...document.querySelectorAll('.scene-org-staff li')].map((el) => el.textContent.trim()),
  };
}"""

SEED = """(cfg) => {
  const s = JSON.parse(JSON.stringify(window.CHURCH_DATA));
  if (cfg.mode === 'no-staff') {
    /* 부교역자가 아예 없는 교회 — 교역자 자체가 명단에 없다 */
    s.members = s.members.filter((m) => m.group !== 'staff');
    s.roster.staffIds = [];
  }
  if (cfg.mode === 'lead-only') {
    s.members = s.members.filter((m) => m.id === s.roster.seniorId);
    s.roster.staffIds = [];
  }
  if (cfg.mode === 'many-elders') {
    for (let i = 0; i < 8; i += 1) {
      s.members.push({
        id: 'x' + i, no: 100 + i, name: '권사' + (i + 1), rank: '권사', group: 'member',
        unit: 'u1', dept: '장년부', role: '', birth: '', mobile: '010-9000-00' + (10 + i),
        phone: '', address: '', registeredAt: '', baptizedAt: '', photo: '', photoFile: '', note: ''
      });
    }
  }
  if (cfg.coverRanks) s.roster.coverRanks = cfg.coverRanks;
  localStorage.setItem('church-directory:v1', JSON.stringify(s));
}"""


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    server = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def main():
    os.makedirs(OUT, exist_ok=True)
    serve()
    from playwright.sync_api import sync_playwright

    errors = []
    report = {}

    def new_page(browser, w, h, cfg=None):
        ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2,
                                  accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append((m.type, m.text)) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(("pageerror", str(e))))
        page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle")
        if cfg:
            page.evaluate(SEED, cfg)
            page.reload(wait_until="networkidle")
        page.wait_for_timeout(650)
        return ctx, page

    def shot(page, name):
        page.screenshot(path=os.path.join(OUT, name))

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # ① 기본 표지 (권사 12명)
        ctx, page = new_page(browser, 390, 844)
        m = page.evaluate(MEASURE)
        report["390x844 표지"] = m
        shot(page, "교회인명부앱-표지.png")
        shot(page, "교회인명부앱-표지-권사많음.png")

        # ①-2 권사 20명 → 인원수로 접힘
        ctx2, page2 = new_page(browser, 390, 844, {"mode": "many-elders"})
        report["권사20"] = page2.evaluate("() => [...document.querySelectorAll('.scene-cell')].map(e => e.textContent.trim())")
        shot(page2, "교회인명부앱-표지-권사20.png")
        ctx2.close()

        # ② 부교역자 없음
        ctx3, page3 = new_page(browser, 390, 844, {"mode": "no-staff"})
        report["부교역자없음"] = page3.evaluate(MEASURE)
        shot(page3, "교회인명부앱-표지-부교역자없음.png")
        ctx3.close()

        # ③ 담임만
        ctx4, page4 = new_page(browser, 390, 844, {"mode": "lead-only"})
        report["담임만"] = page4.evaluate(MEASURE)
        shot(page4, "교회인명부앱-표지-담임만.png")
        ctx4.close()

        # ④ 360×640 · 360×844
        ctx5, page5 = new_page(browser, 360, 640)
        report["360x640"] = page5.evaluate(MEASURE)
        shot(page5, "교회인명부앱-표지-360.png")
        ctx5.close()

        ctx5b, page5b = new_page(browser, 360, 844)
        report["360x844"] = page5b.evaluate(MEASURE)
        ctx5b.close()

        # ⑤ 직분별 명단 (권사 줄을 누름)
        page.click(".scene-cell.is-wide")
        page.wait_for_timeout(500)
        shot(page, "교회인명부앱-직분별명단.png")
        page.click("#rank-sheet-close")
        page.wait_for_timeout(250)

        # ⑥ 예배 · 교육 · 광고 시트
        page.click('.scene-link[data-sheet="worship"]')
        page.wait_for_timeout(500)
        report["예배시트"] = page.text_content("#cv-sheet-body")
        shot(page, "교회인명부앱-예배안내.png")
        page.click("#cv-sheet-close")
        page.wait_for_timeout(250)

        page.click('.scene-link[data-sheet="education"]')
        page.wait_for_timeout(450)
        report["교육시트"] = page.text_content("#cv-sheet-body")[:80]
        shot(page, "교회인명부앱-교육안내.png")
        page.click("#cv-sheet-close")
        page.wait_for_timeout(250)

        page.click('.scene-link[data-sheet="ads"]')
        page.wait_for_timeout(450)
        report["광고시트"] = page.text_content("#cv-sheet-body")[:80]
        shot(page, "교회인명부앱-광고.png")
        page.click("#cv-sheet-close")
        page.wait_for_timeout(250)

        # ⑦ 검색 → 결과 → 상세
        page.click("#cover-q")
        page.keyboard.type("ㅂㅈㅇ", delay=60)
        page.wait_for_timeout(450)
        report["ㅂㅈㅇ"] = page.evaluate("() => [...document.querySelectorAll('.member-card .member-name')].map(n => n.textContent)")
        shot(page, "교회인명부앱-검색-초성.png")
        page.locator(".member-card").first.click()
        page.wait_for_timeout(800)
        report["tel"] = page.evaluate("() => (document.querySelector('#detail-info a[href^=\"tel:\"]') || {}).getAttribute && document.querySelector('#detail-info a[href^=\"tel:\"]').getAttribute('href')")
        shot(page, "교회인명부앱-상세.png")
        ctx.close()

        # ⑧ PC
        ctx6, page6 = new_page(browser, 1440, 1000)
        report["1440x1000"] = page6.evaluate(MEASURE)
        shot(page6, "교회인명부앱-PC.png")
        ctx6.close()

        report["errors"] = errors
        browser.close()

    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
