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
