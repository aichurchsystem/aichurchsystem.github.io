#!/usr/bin/env python3
"""관리자 화면 실제 클릭 검증 — 로그인 · 엑셀 양식 내려받기 · 엑셀 업로드 · 등록 · 검색 반영.

  python3 tools/admin-check.py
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
PORT = 8799

GOOD = os.path.join(WORKSPACE, "tmp", "명부-정상.xlsx")
BAD = os.path.join(WORKSPACE, "tmp", "명부-오류.xlsx")


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    server = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def main():
    serve()
    from playwright.sync_api import sync_playwright
    errors = []
    out = {}

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append((m.type, m.text)) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(("pageerror", str(e))))
        page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle")
        page.wait_for_timeout(500)

        # ① 관리자 문 → 로그인
        page.click("#open-admin")
        page.wait_for_timeout(400)
        out["login_open"] = page.is_visible("#login-layer")
        page.fill("#login-id", "Church")
        page.fill("#login-pw", "1004")
        page.click("#login-submit")
        page.wait_for_timeout(600)
        out["admin_enter"] = page.is_visible("#view-admin")
        out["admin_meta"] = page.text_content("#admin-meta")
        out["member_rows"] = page.locator("#admin-member-list .admin-row").count()
        page.screenshot(path=os.path.join(OUT, "교회인명부앱-관리자-인물.png"))

        # ② 엑셀 탭 — 공통 양식 내려받기
        page.click('.admin-tabs .tab[data-tab="excel"]')
        page.wait_for_timeout(300)
        with page.expect_download() as dl:
            page.click("#tpl-download")
        download = dl.value
        tpl_path = os.path.join(WORKSPACE, "tmp", "내려받은-공통양식.xlsx")
        download.save_as(tpl_path)
        out["template_saved"] = os.path.exists(tpl_path)

        # ③ 잘못된 파일 → 오류 검사
        page.set_input_files("#excel-input", BAD)
        page.wait_for_timeout(700)
        out["bad_summary"] = page.text_content("#excel-result").strip()[:160]
        out["bad_apply_disabled"] = page.is_disabled("#excel-apply")
        page.locator("#excel-result").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "교회인명부앱-관리자-엑셀-오류.png"))

        # ④ 정상 파일 → 등록
        page.set_input_files("#excel-input", GOOD)
        page.wait_for_timeout(700)
        out["good_summary"] = page.text_content("#excel-result").strip()[:160]
        page.locator("#excel-preview-card").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "교회인명부앱-관리자-업로드.png"))
        page.click("#excel-apply")
        page.wait_for_timeout(800)
        out["after_meta"] = page.text_content("#admin-meta")
        out["after_rows"] = page.locator("#admin-member-list .admin-row").count()

        # ④-2 교인 추가 시트 (직접 입력)
        page.click('.admin-tabs .tab[data-tab="member"]')
        page.wait_for_timeout(300)
        page.click("#member-add")
        page.wait_for_timeout(500)
        out["member_form_open"] = page.is_visible("#member-layer")
        page.fill('#member-form [name="name"]', "한소망")
        page.fill('#member-form [name="mobile"]', "010-9876-5432")
        page.select_option('#member-form [name="rank"]', "집사")
        page.fill('#member-form [name="baptizedAt"]', "2012-04-15")
        page.screenshot(path=os.path.join(OUT, "교회인명부앱-관리자-교인추가.png"))
        page.click('#member-form .btn-primary')
        page.wait_for_timeout(700)
        out["after_add_meta"] = page.text_content("#admin-meta")

        # ④-3 교회 설정 (첫 화면 조직도)
        page.click('.admin-tabs .tab[data-tab="org"]')
        page.wait_for_timeout(400)
        page.locator("#admin-cover-rank-list").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "교회인명부앱-관리자-조직도설정.png"))

        # ⑤ 통계
        page.click('.admin-tabs .tab[data-tab="stats"]')
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, "교회인명부앱-관리자-통계.png"))

        # ⑥ 표지로 돌아가 새 교인 검색
        page.click("#admin-to-cover")
        page.wait_for_timeout(500)
        page.click("#cover-q")
        page.keyboard.type("김하늘", delay=40)
        page.wait_for_timeout(400)
        out["search_new"] = page.evaluate("() => [...document.querySelectorAll('.member-card .member-name')].map(n => n.textContent)")
        # 직접 추가한 교인도 검색되는지
        page.fill("#q-result", "한소망")
        page.wait_for_timeout(300)
        out["search_added"] = page.evaluate("() => [...document.querySelectorAll('.member-card .member-name')].map(n => n.textContent)")
        page.locator(".member-card").first.click()
        page.wait_for_timeout(700)
        out["detail_rows"] = page.evaluate("() => [...document.querySelectorAll('#detail-info .row')].map(r => r.textContent.trim())")
        page.click("#detail-close")
        page.wait_for_timeout(200)

        # ⑦ 로그인 상태에서는 바로 들어가고, 로그아웃하면 다시 비밀번호를 묻는다
        page.click("#open-admin")
        page.wait_for_timeout(400)
        out["reopen_without_pw"] = page.is_visible("#view-admin")
        page.click("#admin-logout")
        page.wait_for_timeout(300)
        page.click("#open-admin")
        page.wait_for_timeout(300)
        out["login_after_logout"] = page.is_visible("#login-layer")
        page.click("#login-cancel")
        page.wait_for_timeout(200)

        ctx.close()

        # ⑧ PC 관리자
        ctx2 = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1)
        page2 = ctx2.new_page()
        page2.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle")
        page2.wait_for_timeout(400)
        page2.click("#open-admin")
        page2.fill("#login-id", "Church")
        page2.fill("#login-pw", "0000")
        page2.click("#login-submit")
        page2.wait_for_timeout(500)
        out["wrong_pw_blocked"] = page2.is_visible("#login-error")
        page2.fill("#login-pw", "1004")
        page2.click("#login-submit")
        page2.wait_for_timeout(600)
        page2.screenshot(path=os.path.join(OUT, "교회인명부앱-관리자-PC.png"))
        ctx2.close()
        browser.close()

    out["errors"] = errors
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
