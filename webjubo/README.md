# 웹주보 — 글로벌비전교회 (남색 판)

글로벌비전교회 주일 주보를 화면으로 보는 앱(PWA)입니다.
러버(Lovable)에서 만든 원본 웹주보의 구성·레이아웃을 기준으로 다시 만들었고, 색은 남색 계열입니다(흑금 판은 폐기).
**주차별 JSON 파일 하나만 갈아 끼우면** 예배순서·알립니다·교우소식·교회안내·UUPG·성경공부·교회비전·오시는 길이 모두 갱신되고, 성도들이 폰에 설치한 앱도 열 때 새 주보를 받아옵니다.

## 폴더

```
jubo/
├─ index.html               화면 (빈 틀 — 내용은 모두 JSON에서 채웁니다)
├─ css/style.css            화면 스타일 (남색 톤 · 큰 글자)
├─ css/admin.css            관리자 화면 스타일
├─ js/app.js                주보 그리기 · 탭 이동 · 지도 · 지난 주보 · 설치 안내
├─ js/admin.js              관리자 입력 폼
├─ data/index.json          주보 목록  { "weeks": [...], "latest": "2026-12-06" }
├─ data/2026-12-06.json     한 주치 주보 내용
├─ img/                     실제 사진(설교·비전·UUPG·청소년) · 유튜브 로고 · 교회 로고
├─ vendor/leaflet/          지도 라이브러리(자체 호스팅, CDN 불필요)
├─ sw.js                    오프라인 캐시 (CACHE 이름의 v 번호로 갱신)
├─ manifest.webmanifest     앱 이름·아이콘·색
└─ manage-jb7q2k9x.html     관리자 화면 (검색에 안 잡히게 숨긴 주소)
```

## 매주 주보 올리는 절차 (3단계)

1. **주보 파일 만들기** — `data/2026-12-06.json`을 복사해 새 날짜로 이름을 바꾸고 내용을 고칩니다.
   (관리자 화면에서 고쳐 `JSON 내려받기`를 해도 같은 파일이 나옵니다.)
2. **목록에 추가** — `data/index.json`의 `weeks`에 날짜를 넣고 `latest`를 그 주로 바꿉니다.
3. **캐시 번호 올리기** — `sw.js` 첫 줄 `const CACHE = 'gv-jubo-navy-v2';`의 번호를 올립니다.
   → 성도 앱이 다음에 열릴 때 옛 캐시를 지우고 새 주보를 받습니다.

## 관리자 화면

- 주소: `https://aichurchsystem.github.io/Church/jubo/manage-jb7q2k9x.html`
- 아이디 `Church` / 비밀번호 `Church0515` (`0515`만 쳐도 열립니다)
- 아이디는 대소문자를 가리지 않고, 앞뒤 공백·전각 숫자도 정리해서 받습니다.
- 되는 일: 항목별 우리말 입력 · 사진 고르기(자동 축소) · 미리보기 · 저장하기 · 이전 주보 불러오기

## 화면 규칙

- 폭에 따라 자연스럽게 흐르는 한 단 구성 (390 폰 ~ 1440 컴퓨터). 특정 폭에서 강제로 단을 나누지 않습니다.
- 위쪽 탭(예배순서·교우소식·교회안내·UUPG·성경공부·교회비전·오시는 길)은 눌러서 그 자리로 이동하고, 스크롤하면 지금 위치가 표시됩니다. 폰에서는 탭 줄이 옆으로 밀립니다.
- 글자 크기: 폰 본문 16.5px(목록 16px), 컴퓨터 본문 17px, 섹션 제목 26~33px. 작은 회색 글씨를 남발하지 않습니다.
- 색: 바탕 `#F3F7FA`, 남색 `#0A52B4`, 짙은 남색 `#0A2455`, 금색 강조 `#F7C243`.
- 지도: Leaflet + OpenStreetMap 타일, 오른쪽 위에서 **일반 / 위성 / 지형** 전환. 손가락 드래그·두 손가락 확대 지원, 컴퓨터에서는 마우스 휠 확대를 끕니다.
- 사진은 인쇄 주보에서 오린 컷을 쓰지 않고, 교회 홈페이지와 실제 촬영 원본만 씁니다.

## 유튜브 채널

| 이름 | 주소 |
|---|---|
| 박재용 목사 설교 | https://www.youtube.com/@박재용목사설교 |
| AI 목회 도구 | https://www.youtube.com/@aichurchsystem |
| 청소년 나라 | https://www.youtube.com/@cheongsonyeonnara |

## 사진 출처

| 파일 | 출처 |
|---|---|
| `img/hero.jpg`, `img/pastor.jpg` | 언론 보도용 설교 사진(`work/press-46/기사사진/`) |
| `img/vision-worship.jpg` · `vision-disciple.jpg` · `vision-mission.jpg` | 교회 홈페이지 `www.gvch.kr/gvch_vision` 교회비전 코너 |
| `img/uupg.jpg` | 교회 홈페이지 UUPG 중보 — 투빈 종족 글의 사진·지도 |
| `img/youth.jpg` | 2024 제40차 청소년 바이블컨퍼런스 단체 사진 |
| `img/logo-icon.png` · `logo-mark.png` | 교회 공식 로고 파일(홈페이지) |

## 다른 교회용으로 만들 때

이 폴더를 복사한 뒤 `data/`와 `img/`만 그 교회 자료로 바꾸면 그 교회 웹주보가 됩니다.

## 지난 주보 보기 (`archive.html`)
- 2026년 1월 4일 ~ 이번 주 주보 49주를 `archive/archive.json`(목록)과 `archive/YYYY-MM-DD.json`(주차별 주보)로 보관합니다.
- 내용 출처: 글로벌비전교회 홈페이지 `주보 자료실`(gvch.kr, 로그인 필요)의 그 주 게시글. 원문 게시글은 각 주보 화면 아래 「원문 게시글 열기」로 연결됩니다.
- 주차 번호는 2026-01-04을 제1주로 계산합니다(게시글 제목의 주차 표기와 다를 수 있음).
- 새 주를 더할 때: `work/jubo-archive-data/`의 `posts.txt`에 게시글 번호·주소·주일 날짜를 적고 `build.py`를 돌려 `archive/*.json`을 다시 만든 뒤 복사합니다.
- 이름 표기는 진영옥·신창목으로 통일합니다.

## 지난 주보 전체 보기 (2016 ~ )

`archive.html` 은 교회 홈페이지 주보 자료실(`gvch.kr/seclab_bulletin_board`)의 주보를 **2016년부터 연도별로 골라 보고, 전체 연도에서 검색**하는 화면입니다.

- 목록 파일: `archive/archive.json` — 주차마다 `week`(주일 날짜)·`year`·`issue`(주차)·`season`(절기)·`sermon`·`scripture`·`uupg`·`post`(원문 주소)·`full`(본문을 옮겼는지)을 담습니다.
- 본문 파일: `archive/<주>.json` — 이번 주 주보와 같은 21칸 스키마. 있으면 `js/sections.js` 가 이번 주 주보와 **같은 구성·디자인**으로 그리고, 없으면(`full:false`) 목록에 있는 말씀·원문 링크만 같은 머리 디자인으로 보여 줍니다. **없는 내용은 만들지 않습니다.**
- 주소로 바로 열기: `archive.html#2026-11-22` (그 주), `archive.html?y=2019` (그 해), `#2019` 도 됩니다.
- 연도 탭은 그 해 건수를 함께 보여 주고, 찾기(`#q`)는 연도를 넘겨 전체에서 찾습니다(날짜·주차·절기·설교 제목·본문·UUPG).

### 자료가 늘면 이렇게 다시 만듭니다

```bash
python3 work/webjubo/tools/convert_archive.py      # 원문(주보.md) → archive/<주>.json (21칸)
python3 work/webjubo/tools/build_archive_index.py  # 555건 목록 → archive/archive.json
```

- `convert_archive.py` 는 `Church/jubo-archive/<연도>/<날짜…>/주보.md` 원문이 있는 주만 새로 채웁니다. 이미 옮긴 파일은 건드리지 않고(멱등), 원본은 처음 한 번 `tools/_legacy_backup/` 에 남깁니다. `--force` 를 주면 원문으로 다시 채웁니다.
- `build_archive_index.py` 는 `Church/jubo-archive/_raw/listing.csv`(555건)를 읽어 목록을 다시 만듭니다. 수집 작업이 끝난 뒤 이 두 줄만 다시 돌리고 배포하면 됩니다.
- 제목의 날짜가 주일이 아니거나 달력에 없는 글(예: 2026년 2월 29일)은 같은 주수의 주보 날짜로 맞춥니다. 같은 날짜에 글이 둘 이상이면 그 주 주보가 가리키는 글을 씁니다.
- 원문에 없는 값은 비워 둡니다. 지금 비어 있는 칸: **성경공부(교리문답)** — 주보 원문에는 없고 관리자 화면에서 넣는 값이라, 옮긴 주에서는 이 칸이 나오지 않습니다. **헌금 명단(향기로운 예물)** — 주일 헌금 내역 게시판 자료라 주보 원문에 없습니다.
