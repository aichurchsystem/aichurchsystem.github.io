# 대나무 숲

청소년 익명 이야기 — 마음 충전소 · GV청소년선교회
(2026-12-17 확정 C안 캐릭터 · 대나무 숲 표기로 교체. 영문 표기는 쓰지 않습니다.)

- 공개 주소: https://gvmission.org/reeds/ · https://aichurchsystem.github.io/reeds/
- 앱 설치 주소: https://aichurchsystem.github.io/reeds/?app=1
- PWA(manifest·service worker) 포함. `assets/config.js`에서 사연 저장 서버 주소·연결 링크를 고칩니다.
- 캐시 판올림: `reeds.css`·`reeds.js`·`sha256.js`·`config.js`·`pwa.js`를 고치면 `index.html`의 `?v=`와 `sw.js`의 `VERSION`·`CORE` 목록을 함께 올립니다.

## 2027-01-02 픽스 시안 적용 (v14 · 진짜 숲)

- 목사님이 픽스한 `work/reeds-숲-시안/앱-시안.png`(390×844) 그대로 — 해 질 녘 대나무 숲 사진 히어로(활짝 웃는 죽순이 **B안**) → 찢긴 종이 제목 락업 「대나무 숲」 → 민트 테이프 「여긴 대나무 숲이에요」 → 「아무 말이나 털어놔도 돼요」 → 찢긴 종이 이야기 카드(사연 세 칸) → 하단 크레딧+관리자 페이지.
- 색 기준은 `work/reeds-숲-시안/README.md` §2 그대로 — 종이 `#FBF4E4`, 숲 먹색 `#103A2F`, 민트 포인트 `#2F9A83`. `.page.home` 안에서만 이 팔레트를 덮어쓰고, 관리자 페이지(`.page`)는 예전 변수·크기를 그대로 쓴다.
- 히어로는 정지 사진 `assets/hero-soonsun-b.webp`(+`jpg` 대체) — 원본 `downloads/죽순이-3d-B안-웃는얼굴.png`(864×1152). **옛 14차 3D 연결은 꺼 둠** — `soonsun-3d.js`·`soonsun-14.glb`·`vendor/three` 파일은 지우지 않고 남겨 두었다. **새 3D 준비되면 다시 연결** (index.html의 `importmap`·module script 한 줄, sw CORE 목록).
- 사연 목록은 시안처럼 한 줄 세 칸(`.stories` 그리드) — 처음 세 건, 「이야기 더 보기」로 여섯 건씩 더 보여 준다(옛 가로 마퀴 흐름은 시안에 맞춰 없앰).
- 찢긴 종이 테두리(제목 위 찢김·이야기 카드·폼 카드)는 `reeds.js`의 `paintTorn()`이 카드의 실제 크기에 맞춰 고정 씨앗 난수로 그린다(시안과 같은 모양).
- 글꼴·종이 질감은 그대로(Jua·Nanum Pen·Gowun Dodum·Pretendard · `assets/paper-grain.png`).
- 사연 저장 서버 (2026-12-23 연결): `https://reeds-api.netlify.app/api` — Netlify Function + Netlify Blobs(store `reeds`, us-east-2). 서버 소스·배포 스크립트·시험은 `work/reeds-api-20261223/`. 사이트(`work/gvmission-site/reeds`, `aichurchsystem/gvmission` main)와 `aichurchsystem/aichurchsystem.github.io` `reeds/`를 같이 맞춥니다.
- 저장처는 `assets/config.js`의 `appsScriptUrl` 하나로 갈립니다 — 비어 있으면 이 브라우저(localStorage, 검수용), 주소가 있으면 그 서버.
- 관리자 페이지(`admin/`)는 저장처를 본 화면과 같이 씁니다. 서버에 연결되면 관리자 페이지가 `action=full`로 전체 사연을 받아 같은 양식으로 그리고, 비밀번호 다시 정하기·상담 완료 표시·삭제도 서버(`setpw`·`answered`·`delete`)에 저장합니다.

## 그림 자산

| 파일 | 내용 |
| --- | --- |
| `assets/hero-soonsun-b.webp` · `.jpg` | **지금 히어로** 864×1152 — 대나무 숲에서 활짝 웃는 죽순이 B안 (2027-01-02 픽스) |
| `assets/hero-bamboo.svg` · `hero-soonsun.svg` · `hero-soonsun-3d-still.png` · `footer-bamboo.svg` | 옛 히어로·하단 띠(2026-12 v10~13). 안 쓰지만 남겨 둠 |
| `assets/soonsun-14.glb` · `soonsun-3d.js` · `vendor/three` | 옛 14차 3D(연결 꺼 둠 — 새 3D 준비되면 다시 연결) |
| `assets/favicon.svg` | 파비콘 — 캐릭터 얼굴 |
| `assets/icon-180/192/512(-maskable).png` | 홈 화면 아이콘 |

옛 자산은 `work/youth-mind-page/pwa/bamboo-assets.py`가 확정 C안 원본(`work/youth-mind-page/홍보용/캐릭터-당나귀-시안/`)에서 다시 만듭니다(원본은 읽기만 함).

## 사연 비밀번호 — 쓰는 사람이 정하고, 자기 사연만 열린다 (2026-12-17)

- 사연을 남길 때 **「내 사연 비밀번호」**(숫자 4자리 권장, 4자 이상)를 함께 정합니다.
- 목록 아래 「내 사연 보기」에 그 비밀번호를 넣으면 **그 비밀번호로 쓴 사연만** 제목·본문·전화번호가 열립니다. 남의 사연은 목록에도 내용이 뜨지 않습니다.
- 저장은 SHA-256 해시(`pwHash`)만 합니다 — 평문은 어디에도 남기지 않습니다. 해시 계산은 `assets/sha256.js` 한 곳(본 화면·관리자 페이지 공용).
- 비밀번호를 잊은 사람의 사연은 관리자 페이지에서 새 비밀번호로 다시 정해 줄 수 있습니다.
- 예시 사연(`REEDS_SAMPLES`)에는 본문이 없고, 관리자 목록에도 넣지 않습니다.

## 관리자 페이지 — `/reeds/admin/`

- 본 화면 목록에는 관리자 메뉴가 없습니다. 주소를 아는 사람만 들어옵니다(`noindex`).
- 관리자 비밀번호의 SHA-256 해시는 `admin/admin-key.js` 상수 한 곳에만 있습니다. 평문은 파일·문서·채팅 어디에도 쓰지 않습니다.
- 들어가면 사연 전체(제목·닉네임·구분·상담 상태·날짜·본문·전화번호)가 보이고, 사연마다 **비밀번호 다시 정하기**(그 사연의 `pwHash`만 교체)·**상담 완료 표시**·**삭제**를 할 수 있습니다.
- 「비밀번호 바꾸기」로 새 관리자 비밀번호(영문+숫자+특수문자 8자 이상)를 정하면 그 해시가 `localStorage`(`reeds_admin_hash_v1`)에 저장되어 상수를 덮어씁니다. 서버가 아니라 **그 브라우저**에만 저장됩니다.
- 관리자 페이지는 `sw.js`의 미리 저장 목록(CORE)에 넣지 않습니다.

## 상담 등급·전화 상담

- 사연마다 `level`(`urgent` 긴급 · `normal` 일반 · `phone` 전화)이 있어 카드에 배지로 나옵니다. 값이 없으면 일반 상담.
- 전화 상담을 고르면 번호 칸이 열리고, 번호는 `phone` 필드로 저장됩니다. **목록·공개 응답에는 절대 넣지 않습니다.**
- 로컬(테스트) 모드에서는 본문·번호를 `localStorage`의 `reeds_local_bodies_v1`·`reeds_local_phones_v1`에 따로 둡니다(목록 데이터와 섞지 않음).

## 서버가 지켜야 할 것 — 지금 서버(reeds-api)가 구현한 동작

- `action=ping` — `{ok:true, service:'reeds', version, time}`
- `action=list` — 제목·닉네임·성별·구분·`level`·`answered`·`id`·`createdAt`만. **body·phone·pwHash는 절대 넣지 않음.** JSONP(`callback`) 지원.
- `action=mine&key=<SHA-256 해시>` — 서버의 `pwHash`가 이 해시와 같은 사연만 `{ok:true, stories:[{id, title, nickname, gender, school, createdAt, level, answered, body, phone}]}`로. 모르는 해시면 `{ok:false, error:'key'}`. 화면이 아니라 서버가 걸러야 진짜 잠금입니다. (목록에 pwHash가 없으므로 원격 모드의 「내 사연 보기」는 이 응답을 그대로 씁니다.)
- `action=full&key=<관리자 열쇠>` — 관리자 페이지용 전체(본문·phone·pwHash 포함). 열쇠가 틀리면 `{ok:false, error:'forbidden'}`.
- `action=add`(POST) — `level`·`phone`·`pwHash`를 함께 받아 저장하고, 공개 목록 응답에는 다시 내보내지 않습니다. `hp`(숨은 칸)가 차 있으면 조용히 버립니다.
- `action=setpw`·`answered`·`delete`(POST, 관리자 열쇠 필요) — 관리자 페이지의 사연별 비밀번호 변경·상담 완료 표시·삭제.
- 관리자 열쇠 = `sha256('reeds-admin:v1|' + 관리자 페이지에서 들어온 비밀번호)`. 평문 열쇠는 어떤 공개 파일에도 없다. 서버는 관리자 비밀번호에서 파생한 해시와 마스터키(소문자)에서 파생한 해시 두 개만 안다.
- 서버 소스: `work/reeds-api-20261223/server/src/server.js` · `api.js`. 배포: `node server/build-function.cjs` → `python3 deploy.py`.



