# 대나무 숲

청소년 익명 이야기 — 마음 충전소 · GV청소년선교회
(2026-12-17 확정 C안 캐릭터 · 대나무 숲 표기로 교체. 영문 표기는 쓰지 않습니다.)

- 공개 주소: https://gvmission.org/reeds/ · https://aichurchsystem.github.io/reeds/
- 앱 설치 주소: https://aichurchsystem.github.io/reeds/?app=1
- PWA(manifest·service worker) 포함. `assets/config.js`에서 구글 시트(Apps Script) 주소·연결 링크를 고칩니다.
- 캐시 판올림: `reeds.css`·`reeds.js`·`config.js`·`pwa.js`를 고치면 `index.html`의 `?v=`와 `sw.js`의 `VERSION`·`CORE` 목록을 함께 올립니다.

## 그림 자산

| 파일 | 내용 |
| --- | --- |
| `assets/hero-bamboo.svg` | 상단 배너 1080×570 — 대나무 숲 + 확정 C안 캐릭터(아기 당나귀) |
| `assets/footer-bamboo.svg` | 하단 띠 1080×320 — 대나무 |
| `assets/favicon.svg` | 파비콘 — 캐릭터 얼굴 |
| `assets/icon-180/192/512(-maskable).png` | 홈 화면 아이콘 |

자산은 `work/youth-mind-page/pwa/bamboo-assets.py`가 확정 C안 원본
(`work/youth-mind-page/홍보용/캐릭터-당나귀-시안/`)에서 다시 만듭니다(원본은 읽기만 함).

## 전체 사연 보기 — 비밀번호

목록 아래 「전체 사연 보기」를 누르면 비밀번호를 묻고, 맞으면 모든 사연의 제목·본문·전화번호를 보여 줍니다.
비밀번호는 `assets/config.js`의 `viewerKeys`에 SHA-256 해시 한 줄로만 둡니다(평문은 파일·문서 어디에도 쓰지 않음).
바꿀 때는 `printf %s '새비번' | shasum -a 256` 로 나온 64자리로 바꾸고 `?v=`·`sw.js` 판을 올려 다시 배포합니다.

## 상담 등급·전화 상담

- 사연마다 `level`(`urgent` 긴급 · `normal` 일반 · `phone` 전화)이 있어 카드에 배지로 나옵니다. 값이 없으면 일반 상담.
- 전화 상담을 고르면 번호 칸이 열리고, 번호는 `phone` 필드로 저장됩니다. **목록·공개 응답에는 절대 넣지 않습니다.**
- 로컬(테스트) 모드에서는 본문·번호를 `localStorage`의 `reeds_local_bodies_v1`·`reeds_local_phones_v1`에 따로 둡니다(목록 데이터와 섞지 않음).

## 시트(Apps Script)로 옮길 때 서버가 지켜야 할 것

- `action=list` — 제목·닉네임·성별·구분·`level`·`answered`·`id`만. **body·phone은 절대 넣지 않음.**
- `action=full&key=<SHA-256 해시>` — 서버가 가진 해시와 같을 때만 `{ok:true, stories:[{id, title, nickname, gender, school, createdAt, level, answered, body, phone}]}`,
  모르는 해시면 `{ok:false, error:'key'}`. 화면이 아니라 서버가 본문·번호를 지켜야 진짜 잠금입니다.
- `action=add` — `level`·`phone`을 함께 받아 시트에 저장하고, 공개 목록 응답에는 다시 내보내지 않습니다.

