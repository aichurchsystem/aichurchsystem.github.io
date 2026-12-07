# 판매용 교회 웹주보 앱 키트

같은 앱을 다른 교회가 사서 쓰는 판입니다. **교회 정보·주보 내용·사진만 바꾸면** 그 교회 앱이 됩니다.

- 미리보기: **https://aichurchsystem.github.io/webjubo-kit/**
- 사용설명서: [`사용설명서.md`](사용설명서.md)
- 설정 도우미: `setup.html` — 값을 넣으면 `config.js` 와 아이콘을 만들어 줍니다.

## 우리 교회 자료는 들어 있지 않습니다
- 교회 이름·주소·전화·사진·주보는 모두 **은혜교회(가상)** 예시입니다.
- 사진은 AI로 만든 일반 예배·말씀·선교 이미지이며, 성도 얼굴·이름·연락처·헌금 명단은 한 건도 없습니다.
- 「판매용 미리보기」 띠가 위에 뜨는 것은 `js/config.js` 의 `demo: true` 때문입니다. 실제 교회 앱에서는 `false` 로 두면 사라집니다.

## 바꾸는 곳 세 군데
| 파일 | 바꾸는 것 |
|---|---|
| `js/config.js` | 교회 이름·교단·담임목사·주소·전화·지도 좌표·예배 시간·색 |
| `manifest.webmanifest` | 홈 화면에 보이는 앱 이름(`name`, `short_name`) |
| `data/`, `img/` | 주보 내용과 사진 |

## 폴더
```
webjubo-kit/
├─ index.html · archive.html     화면
├─ setup.html                    설정 도우미 (config.js·아이콘 만들기)
├─ js/config.js                  ★ 교회 정보 — 여기만 고치면 됩니다
├─ js/app.js · js/archive.js     화면 조립
├─ js/sections.js                주보 칸(섹션) 그리기 — 이번 주·지난 주보가 함께 씁니다
├─ css/style.css                 스타일
├─ data/ · archive/              주보 내용(예시 3주) — 지난 주보는 data를 먼저 읽고 archive로 대체
├─ img/                          예시 사진 — 그 교회 사진으로 교체
├─ icons/                        앱 아이콘 (기본 십자가)
├─ vendor/leaflet/               지도
├─ sw.js                         오프라인 캐시
├─ manifest.webmanifest          앱 이름·아이콘·색
├─ manage-jb7q2k9x.html          관리자 화면
└─ 사용설명서.md
```

## 품질 점검
- 폭 390(폰) · 1440(컴퓨터) 모두 가로 넘침 0
- 서비스워커 오프라인 캐시, 설치 프롬프트, iOS 홈 화면 추가 안내 포함
- 라이브 HTTP 200
