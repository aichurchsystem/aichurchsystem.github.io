# 글로벌비전교회 홈페이지 시안 — 아름다운은혜교회 스타일 (gvch-home-bg)

- 라이브: https://aichurchsystem.github.io/gvch-home-bg/
- 배포 소스: `work/_pages-aichurchsystem/gvch-home-bg/`
- 2026-12-26 밤(v3) — 주보 펼침면·영상·웹툰·교회 소개 탭 개편 (커밋 `0418d8`)
- 2026-12-26 17시(v4) — **12-27 주보(제49주) 반영 → 556회** · **UUPG 중보 전체 548편 이전**(`uupg-data.js`, 목록·검색·상세) — 배포 전

## 페이지

| 파일 | 내용 |
|---|---|
| `index.html` | 홈 — 히어로 → **영상**(메인 mp4·BTL 3분·청소년 찬양) → 5카드 → **새벽예배/설교 채널**(유튜브 썸네일·5채널 QR) → **교회 주보 미리보기**(가로 3단 펼침면 → `jubo.html`) → **목사님 저서**(자동 흐르는 슬라이드) → **웹툰 「빛을 삼킨 소년」** → 교회 소식 → 오시는 길(교회 외관) |
| `jubo.html` | **교회 주보 전용 페이지** — 가로 3단 펼침면(앞면: 알립니다·교회안내·주일예배 순서 / 뒷면: UUPG·성경공부·교회비전), 3D 책장 넘김, 모바일 한 쪽씩, **지난 주보 게시판 556회**(2016-04-03~2026-12-27) |
| `about.html` | 교회 소개 — 5탭: 담임목사 소개(공식 사진·5채널 QR) / 중직자 소개 / 교회 소식 / 교회 안내(외관·카드·예배시간) / 교회 연혁 |
| `worship.html` | 예배 안내 — 예배 시간·주일예배 순서 |
| `uupg.html` | UUPG 선교 — 이번 주 UUPG 중보(제564번째 본도 포라자)·선포와 기도·**지난 UUPG 중보 전체 548편**(연도 필터·검색·상세 모달, `uupg-data.js`·`assets/uupg/`) |
| `btl.html` | BTL — 앱 스크린샷 3장·「박재용 목사가 직접 기획·제작」·앱 열기 |
| `welcome.html` | 새가족 안내 — 3D 디오라마 3장 |
| `toon.html` | 웹툰 「빛을 삼킨 소년」 — 메인 포스터·1~7장 포스터·182화 완결·웹툰 앱/gvmission.org/toon |

## 데이터·생성 스크립트 (`build/`)
- `make_bulletin.py` → `jubo-data.js`(556회), `build/out/jubo-latest-front.html`, `assets/jubo/*`
  - 입력: `work/hub-deploy/jubo-preview/data/*.json`(2026-11-29~12-27, 5주) + `work/webjubo/archive/20*.json`(551회)
  - 주간 JSON 생성: `work/jubo-weekly-build/build_2026-12-27.py` (원문 `seclab_bulletin_board/13626`, 2026.12.26 14:03 게시)
- `uupg_crawl.py` → `uupg_imgs.py` → `make_uupg.py` → `uupg-data.js` (gvch.kr `mission_uupg_board` 548편, 2016-03-26~2026-12-22, 사진 504편)
- `verify_1227.py` → `preview/*` (v4 검증·스크린샷)
  - 개인정보: 성도·교역자 실명→역할, 전화·이메일·헌금 명단 제외
- `make_subpages.py` → about/worship/uupg/btl/welcome/toon.html
- `patch_index_v3.py` → `build/index.v2.html` → `index.html`
- `make_previews_v3.py` → `preview/*.jpg`, `test_jubo.py`·`test_all.py`·`live_check_v3.py` 검증

## 자산
- `assets/pastor-official.jpg`(박재용 목사 공식 사진), `assets/church-exterior(-clean).jpg`(외관 — 좌우 아파트·전봇대 정리, images 편집), `assets/channel-qr-5.jpg`, `assets/main-video.mp4`(H.264 1280×720, 30초), `assets/yt/*.jpg`(유튜브 썸네일), `assets/btl/btl-app-*.jpg`, `assets/toon/*`, `assets/welcome-step1~3.jpg`, `assets/jubo/*`
- 글꼴·색: NanumSquare · 초록 `#0aa653` · 주보 펼침면(네이비 `#1c3f7a`, 크림 `#fffdf8`)

## 검증 (2026-12-26)
- 1440·768·390: 가로 넘침 0(scrollWidth=뷰포트), 콘솔 오류 0, 404 0
- 주보: 2026-12-20/12-13 펼침면, 3D 책장 넘김(앞면↔뒷면), 모바일 6쪽 넘김, 555회 목록·연도 필터, 회차 클릭 이동
- 라이브 md5 일치(19개 파일), 라이브 Playwright 점검 통과
- 개인정보: 성도·교역자 실명(주보 데이터)·전화번호·이메일·헌금 명단 0건 — 단 about 중직자 탭의 교역자·섬김 담당 성함은 지시대로 주보 기준 반영(공개 동의 확인 필요)
