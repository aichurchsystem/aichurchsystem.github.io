# 글로벌비전교회 홈페이지 시안 — 아름다운은혜교회 스타일 (gvch-home-bg)

- 라이브: https://aichurchsystem.github.io/gvch-home-bg/
- 배포 소스: `work/_pages-aichurchsystem/gvch-home-bg/`
- 2026-12-26 밤(v3) — 주보 펼침면·영상·웹툰·교회 소개 탭 개편 (커밋 `0418d8`)
- 2026-12-26 17시(v4) — **12-27 주보(제49주) 반영 → 556회** · **UUPG 중보 전체 548편 이전**(`uupg-data.js`, 목록·검색·상세) — 배포 전
- 2026-12-26 밤(v5) — **배포 전(로컬만)** · 모자이크 15타일 전부 영상(유아세례 `hero-baptism.mp4`·단체사진 `20-church-group-2024.jpg` 포함) · 히어로 맨 꼭대기 꽉 채움(로고 삭제·상단 반투명 알약) · **청색 메뉴 띠**(`#hdnav`, 히어로 바로 아래) · BTL 카드=일독 배지(`card-btl-badge.jpg`) · UUPG 카드=종족 사진 콜라주(`card-uupg-mosaic.jpg`) · AI 목회 도구·웨스트민스터 한 줄 전체 카드 · snsban QR 5장 각각 링크+오렌지 호버 · 검증 `build/check_v5.py` · **v5b** 단체사진 ↔ 찬양 클립 자리 맞바꿈 — hm-r1 맨 위 큰 타일=단체사진 `kb-r1-church-group.mp4`·`20-church-group-2024.jpg`(720×478, 원본 전체 폭 유지·위아래 블러 배경), hm-r3 맨 아래 작은 타일=찬양 `clip-r3-praise.mp4`(470×230, main-video 24.6~29.9s) · 생성 `build/make_r1swap.py` · 검증 `build/check_v5_v3.py`
- 2026-12-26 밤(v6) — **주메뉴 「선교 소식」**(`uupg.html`) 추가 · `uupg.html` = **두 탭**(「UUPG 중보」 그대로 + 「선교 현황」: 한국 중심 세계 지도·동아시아 16곳 점 + 연도별 기록 13차례, 중국·일본·필리핀) · **관리자 페이지 `admin.html`** 신설(마스터키 `Church0515`, 「주보 자료실」·「주일 헌금 내역」 잠금 뒤에만) · 대표전화 자리표 → **02-429-1318** 전면 치환 · `sub.css?v=20261226c` · `admin.css` 신설

## 페이지

| 파일 | 내용 |
|---|---|
| `index.html` | 홈 — 히어로 → **영상**(메인 mp4·BTL 3분·청소년 찬양) → 5카드 → **새벽예배/설교 채널**(유튜브 썸네일·5채널 QR) → **교회 주보 미리보기**(가로 3단 펼침면 → `jubo.html`) → **목사님 저서**(자동 흐르는 슬라이드) → **웹툰 「빛을 삼킨 소년」** → 교회 소식 → 오시는 길(교회 외관) |
| `jubo.html` | **교회 주보 전용 페이지** — **실제 교회 주보 발행본 이미지(앞면·뒷면 펼침면, 2026-03-22~12-20 40주)**을 크게 보여 주고 누르면 원본 크기(1588×832)로 확대하는 라이트박스, 모바일은 앞면·뒷면 탭, **지난 주보 게시판 556회**(2016-04-03~2026-12-27; 발행본 없는 주차는 글씨 재구성 3단 펼침면·3D 책장 넘김) |
| `about.html` | 교회 소개 — 5탭: 담임목사 소개(공식 사진·5채널 QR) / 중직자 소개 / 교회 소식 / 교회 안내(외관·카드·예배시간) / 교회 연혁 |
| `worship.html` | 예배 안내 — 예배 시간·주일예배 순서 |
| `uupg.html` | **선교 소식** — 두 탭: ① 「UUPG 중보」 이번 주 UUPG 중보(제564번째 본도 포라자)·선포와 기도·**지난 UUPG 중보 전체 548편**(연도 필터·검색·상세 모달, `uupg-data.js`·`assets/uupg/`) ② 「선교 현황」 세계 지도·동아시아 16곳·**연도별 기록 13차례**(2008~2019 중국·일본·필리핀, `uupg.html#status`) |
| `admin.html` | **관리자 페이지**(`noindex`) — 마스터키 `Church0515`(대소문자·공백 무관)로 잠금해제. ① 「주보 자료실」 556회 목록·검색·본문(예배 순서·기도제목·UUPG·요리문답)·발행본 앞뒤 이미지·**새 주보 올리기(추가/수정)** ② 「주일 헌금 내역」 향기로운 예물 주차별 성명·인원수. 잠금 전에는 데이터 스크립트를 불러오지 않음 |
| `btl.html` | BTL — 앱 스크린샷 3장·「박재용 목사가 직접 기획·제작」·앱 열기 |
| `welcome.html` | 새가족 안내 — 3D 디오라마 3장 |
| `toon.html` | 웹툰 「빛을 삼킨 소년」 — 메인 포스터·1~7장 포스터·182화 완결·웹툰 앱/gvmission.org/toon |

## 데이터·생성 스크립트 (`build/`)
- `make_bulletin.py` → `jubo-data.js`(556회), `build/out/jubo-latest-front.html`, `assets/jubo/*`
  - 입력: `work/hub-deploy/jubo-preview/data/*.json`(2026-11-29~12-27, 5주) + `work/webjubo/archive/20*.json`(551회)
  - 주간 JSON 생성: `work/jubo-weekly-build/build_2026-12-27.py` (원문 `seclab_bulletin_board/13626`, 2026.12.26 14:03 게시)
  - `FIX_META`: 최근 5주 호수·주차를 발행본 머리띠 값으로 보정(11-29=제17권 48호 제48주 … 12-20=51호 제51주, 12-27=52호 제52주)
- `make_jubo_images.py` → `assets/jubo/YYYY-MM-DD-앞|뒤.jpg`(1588×832 q86) + `-thumb.jpg` + `jubo-images.js` (`window.JUBO_IMG`)
  - 원본: `work/주보-재제작/발행/2026/주보-YYYYMMDD-앞|뒤.png|jpg` — **그 폴더에 새 회차 파일이 들어오면 이 스크립트만 다시 돌리면** 주보 첫 화면에 바로 붙는다(최신 = 발행본 이미지가 있는 가장 최근 주차)
  - `test_jubo_v4.py`·`check_jubo_widths.py` — 발행본 펼침면·라이트박스·목록·모바일 검증, `preview/v4-*.jpg`
- `uupg_crawl.py` → `uupg_imgs.py` → `make_uupg.py` → `uupg-data.js` (gvch.kr `mission_uupg_board` 548편, 2016-03-26~2026-12-22, 사진 504편)
- `verify_1227.py` → `preview/*` (v4 검증·스크린샷)
  - 개인정보: 성도·교역자 실명→역할, 전화·이메일·헌금 명단 제외
- `make_subpages.py` → about/worship/uupg/btl/welcome/toon.html
- `patch_index_v3.py` → `build/index.v2.html` → `index.html`
- `make_previews_v3.py` → `preview/*.jpg`, `test_jubo.py`·`test_all.py`·`live_check_v3.py` 검증
- **선교 현황**: `make_mission_status.py` → `build/out/world_map_paths.json` (Natural Earth 110m 퍼블릭 도메인 세계 지도 → 인라인 SVG 경로) · `build/data/mission_status.json` (옛 홈페이지 `gvch.kr/mission_status` 표) · `make_uupg_v2.py` → `uupg.html` 두 탭 판 (한 번만 실행) · 검증 `shot_mission.py` → `preview/mission-*.jpg`
- **관리자 자료**: `make_admin_offering.py` → `admin-data/offering-enc.js` (AES-256-GCM 암호문, 키 = 관리자 키)
  - 입력: `work/hub-deploy/jubo-preview/data/*.json` 의 `offering`(주차 W → 직전 주일 W−7일 헌금) + `build/offering-extra.json`(옛 홈페이지 게시판 `gvch.kr/seclab_offering_board`에서 확인해 옮긴 주차)
  - `admin-data/jubo-extra.js` — 손으로 덧붙이는 주보(`window.JUBO_EXTRA = {issues:[], images:{}}`)
  - 검증 `test_admin.py`, 전 페이지 `smoke_all.py` → `preview/admin-*.jpg`

## 자산
- `assets/pastor-official.jpg`(박재용 목사 공식 사진), `assets/church-exterior(-clean).jpg`(외관 — 좌우 아파트·전봇대 정리, images 편집), `assets/channel-qr-5.jpg`, `assets/main-video.mp4`(H.264 1280×720, 30초), `assets/yt/*.jpg`(유튜브 썸네일), `assets/btl/btl-app-*.jpg`, `assets/toon/*`, `assets/welcome-step1~3.jpg`, `assets/jubo/*`
- 글꼴·색: NanumSquare · 초록 `#0aa653` · 주보 펼침면(네이비 `#1c3f7a`, 크림 `#fffdf8`)

## 새 주보 올리기 (짧게)

1. **주간 JSON이 들어오면**(`work/hub-deploy/jubo-preview/data/YYYY-MM-DD.json` — `offering` 포함):
   - `python3 build/make_bulletin.py` → `jubo-data.js`(556→557회)
   - (발행본 이미지가 있으면) `build/make_jubo_images.py` → `assets/jubo/*`, `jubo-images.js`
   - `python3 build/make_admin_offering.py` → `admin-data/offering-enc.js` (헌금 내역 자동으로 한 주 추가)
2. **관리자 페이지에서 바로**: `admin.html` → 「주보 자료실」 → [+ 새 주보 올리기] → 양식 입력 → [임시 저장](이 브라우저에만 보임) → [JSON 내려받기]. 그 JSON 파일을 에스더에게 주면 1번 절차로 반영한다.
   - 급하게 한 건만 덧붙이려면: 받은 JSON의 `issue`를 `admin-data/jubo-extra.js`의 `issues` 배열에 넣는다(관리자 페이지에 바로 보임).
   - 헌금(성명)은 `admin-data/jubo-extra.js`에 적지 않는다(공개 파일). 같은 JSON의 `offering`을 `build/offering-extra.json` `days`에 넣고 `make_admin_offering.py`를 돌린다.
3. 지금 「주일 헌금 내역」은 **5주**(2026-11-22 ~ 2026-12-20). 옛 홈페이지 `gvch.kr/seclab_offering_board`에는 565편이 더 있으니 필요하면 같은 방법으로 옮긴다.

## 검증 (2026-12-26 밤 v6)
- 1440·390: 9개 페이지(홈·소개·예배·주보·선교·BTL·새가족·웹툰·관리자) 가로 넘침 0 · 콘솔 오류 0 · 404 0 · `02-0000-0000` 잔존 0
- 선교 소식: 두 탭 전환·`#status` 딥링크·연도 선택(2017 → 2건, 점 4곳, 지역 2곳) · UUPG 548편 필터·검색·상세 모달·`#13622` 딥링크 통과

## 검증 (2026-12-26)
- 1440·768·390: 가로 넘침 0(scrollWidth=뷰포트), 콘솔 오류 0, 404 0
- 주보: 2026-12-20/12-13 펼침면, 3D 책장 넘김(앞면↔뒷면), 모바일 6쪽 넘김, 555회 목록·연도 필터, 회차 클릭 이동
- 라이브 md5 일치(19개 파일), 라이브 Playwright 점검 통과
- 개인정보: 성도·교역자 실명(주보 데이터)·전화번호·이메일·헌금 명단 0건 — 단 about 중직자 탭의 교역자·섬김 담당 성함은 지시대로 주보 기준 반영(공개 동의 확인 필요)
- 관리자: 잠금 전 자료 노출 0(데이터 스크립트 요청 0) · 틀린 키 거부 · `CHURCH 0515` 통과 · 새 주보 임시 저장/새로고침 유지/지우기 · 헌금 5주(9구분 41명 등) · 주일 헌금은 **암호문**(AES-256-GCM, 키=관리자 키)으로만 배포된다
