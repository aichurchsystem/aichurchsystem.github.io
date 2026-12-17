# 대나무 숲

청소년 익명 이야기 — 마음 충전소 · GV청소년선교회
(2026-12-17 확정 C안 캐릭터 · 대나무 숲 표기로 교체. 영문 표기는 쓰지 않습니다.)

- 공개 주소: https://gvmission.org/reeds/ · https://aichurchsystem.github.io/reeds/
- 앱 설치 주소: https://aichurchsystem.github.io/reeds/?app=1
- PWA(manifest·service worker) 포함. `assets/config.js`에서 구글 시트(Apps Script) 주소·연결 링크를 고칩니다.
- 캐시 판올림: `reeds.css`·`reeds.js`·`sha256.js`·`config.js`·`pwa.js`를 고치면 `index.html`의 `?v=`와 `sw.js`의 `VERSION`·`CORE` 목록을 함께 올립니다.
- 관리자 페이지(`admin/`)는 본 화면과 저장처(localStorage)를 같이 씁니다 — 같은 주소(사이트) 안에서만 보입니다.

## 그림 자산

| 파일 | 내용 |
| --- | --- |
| `assets/hero-bamboo.svg` | 상단 배너 1080×570 — 대나무 숲 + 확정 C안 캐릭터(아기 당나귀) |
| `assets/footer-bamboo.svg` | 하단 띠 1080×320 — 대나무 |
| `assets/favicon.svg` | 파비콘 — 캐릭터 얼굴 |
| `assets/icon-180/192/512(-maskable).png` | 홈 화면 아이콘 |

자산은 `work/youth-mind-page/pwa/bamboo-assets.py`가 확정 C안 원본
(`work/youth-mind-page/홍보용/캐릭터-당나귀-시안/`)에서 다시 만듭니다(원본은 읽기만 함).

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

## 시트(Apps Script)로 옮길 때 서버가 지켜야 할 것

- `action=list` — 제목·닉네임·성별·구분·`level`·`answered`·`id`만. **body·phone·pwHash는 절대 넣지 않음.**
- `action=mine&key=<SHA-256 해시>` — 시트의 `pwHash`가 이 해시와 같은 사연만 `{ok:true, stories:[{id, title, nickname, gender, school, createdAt, level, answered, body, phone}]}`로. 모르는 해시면 `{ok:false, error:'key'}`. 화면이 아니라 서버가 걸러야 진짜 잠금입니다.
- `action=add` — `level`·`phone`·`pwHash`를 함께 받아 시트에 저장하고, 공개 목록 응답에는 다시 내보내지 않습니다.
- 관리자 페이지의 사연별 비밀번호 변경·삭제·상담 완료 표시는 아직 **로컬(브라우저 저장) 모드에서만** 됩니다. 시트 모드에서 쓰려면 서버에 관리자 함수(`setpw`·`delete`·`answered`)를 넣어야 하고, 그때는 관리자 해시를 서버가 검증하도록 함께 바꾸어야 합니다.


