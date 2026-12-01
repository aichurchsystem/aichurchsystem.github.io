# 모자이크 플레이어 (교회 외부 LED 스크린 · 3200 × 1920 mm / 5:3)

사진을 넣으면 **3~6장씩 자동으로 묶어 모자이크 슬라이드**를 만들고, 외부 LED 전광판에 **무한 반복 자동 재생**하는 웹앱입니다.
디자인 시안 `work/mosaic-player-design/`(다크 네이비 + 웜 골드)을 그대로 구현했습니다.

- 라이브: **https://aichurchsystem.github.io/mosaic-player/**
- 배포 위치: `aichurchsystem/aichurchsystem.github.io` 저장소의 `/mosaic-player/`
- 설치 없이 브라우저에서 열면 바로 동작합니다(크롬/엣지 권장).

## 쓰는 법

1. **사진 추가** — `사진 추가` 버튼 또는 사진을 화면에 끌어다 놓습니다. 여러 장을 한 번에 넣을 수 있습니다.
   휴대폰·카메라 원본(4000×6000, 10MB급)도 100장까지 넣어도 됩니다. 한 장씩 차례로 불러오면서
   화면에 `사진 불러오는 중 12 / 60` 처럼 진행 상황을 보여 주고, 사진은 자동으로 화면용 크기로 줄여 보관합니다.
   처음 열면 샘플 사진 15장이 들어 있어 바로 재생을 확인할 수 있습니다.
   내 사진만 쓰려면 `사진 보관함 → 샘플 비우기 / 내 사진만`을 누릅니다.
2. **자동 모자이크** — 넣은 사진의 가로·세로 비율을 읽어 칸 비율에 맞는 사진을 골라 배치합니다.
   `모자이크 자동 재배치`를 누르면 순서와 패턴이 새로 섞입니다.
3. **재생 설정** — 화면 비율(5:3 기본), 재생 방식(모자이크 자동 묶음 / 한 장씩), 슬라이드당 장수,
   전환 시간·효과, 사진 맞춤, 간격·배경색, 자막, 야외 LED 고휘도, 무한 반복.
   바꾸는 즉시 미리보기에 반영되고 브라우저에 저장됩니다.
4. **전체화면 재생** — `▶ 전체화면 재생`을 누르면 선택한 비율 그대로 화면을 채우고 무한 반복합니다.
   마우스를 움직이면 하단에 조작 막대가 잠깐 나타납니다(2.5초 뒤 자동 숨김).
   키보드: `Space` 일시정지 · `←` `→` 이전/다음 · `Esc` 나가기.
5. **사진 보관함 · 레이아웃** — 전체/가로/세로 필터, 개별 `×` 삭제, 사진을 골라 특정 슬라이드에 반영,
   모자이크 패턴(2·3·4·5·6장) 직접 지정.
   - **선택 삭제** — 사진을 몇 장 골라 두면 하단 `선택 삭제`로 그 사진들만 한꺼번에 지웁니다(확인창 → 선택 해제 → 슬라이드 갱신).
   - **전체 비우기** — 보관함 상단 툴바의 `전체 비우기`로 샘플·내 사진 구분 없이 보관함과 슬라이드를 모두 비우고
     IndexedDB 저장소까지 지웁니다(새로고침해도 되살아나지 않음). 이미 0장이면 확인창 없이 안내만 뜨고, 빈 보관함은 안내 토스트를 보여 줍니다.

## 저장 방식

- **사진**: 브라우저 IndexedDB(`mosaic-player` 데이터베이스) — 새로고침·재실행해도 남습니다.
  - 원본 해상도 그대로는 저장하지 않습니다. 넣을 때 **화면용(긴 변 1920px JPEG) + 썸네일(긴 변 360px JPEG)** 만 만들어 보관합니다.
    보관함·하단 스트립은 360px 썸네일로, 중앙 미리보기·전체화면은 1920px 화면용으로 보여 줍니다.
  - 덕분에 24MP(4000×6000) 사진 80장(원본 1.2GB)을 한꺼번에 넣어도 저장 용량이 82MB(원본의 7%)로 줄고,
    슬라이드 21개가 만들어지는 동안 브라우저 메모리는 22MB 선에서 유지되어 `Out of Memory` 가 나지 않습니다.
  - 사진을 한 번에 다 디코딩하지 않고 **1장씩 차례로** 처리하며, 장마다 화면에 `사진 불러오는 중 N / 전체` 를 표시합니다.
  - 예전 판(원본만 저장)으로 넣어 둔 사진은 앱을 열 때 자동으로 화면용으로 줄여 다시 저장합니다.
- **재생 설정**: localStorage — 브라우저에 마지막 설정이 유지됩니다.
- 사진은 서버로 올라가지 않고 **그 컴퓨터 안에만** 저장됩니다. 다른 PC로 옮기려면 그 PC에서 사진을 다시 넣습니다.

## 전광판에 계속 띄우려면

- PC에서 위 주소를 열고 `전체화면 재생` → `F11`(브라우저 전체화면)로 두면 상시 송출됩니다.
- 화면 절전/디스플레이 끄기를 '사용 안 함'으로 설정하세요.

## 오프라인 USB판 (인터넷 없는 스크린 PC용)

`downloads/모자이크-플레이어-USB용.html` — 이 파일 **하나만** USB에 담아 더블클릭하면 됩니다.
외부 요청이 0건이라 인터넷이 없어도 그대로 실행됩니다(Chrome / Edge 권장).

```
python3 tools/build-offline.py            # 빌드 → downloads/모자이크-플레이어-USB용.html
export LD_LIBRARY_PATH=/workspace/.libs-chromium/root/usr/lib/x86_64-linux-gnu:/workspace/.libs-chromium/root/usr/lib:/workspace/work/pwlib/usr/lib/x86_64-linux-gnu
python3 tools/offline-e2e.py              # file:// 검증 60항목(USB 폴더에 한 파일만 두고 시험)
```

빌드가 하는 일: CSS/JS 인라인, Pretendard 4종 · 아이콘 data URI, 샘플 사진 15장을
긴 변 1400px JPEG(data URI)로 내장, 본문 폰트 스택에 `Malgun Gothic`·`Apple SD Gothic Neo` 폴백 추가.
현재 결과: **3.71 MB**, 외부 요청 0건, 콘솔 오류 0건(Chromium file:// 기준).

- 사진·설정 저장: IndexedDB(`file://`에서도 동작). 열지 못하는 브라우저에서는 메모리로 자동 전환되고,
  그때는 창을 닫으면 넣은 사진이 사라진다는 안내가 한 번 뜹니다.
- IE 모드로 열리면 "Edge/Chrome으로 열어 주세요" 안내 화면이 대신 보입니다.

## 파일 구성

```
index.html            앱 본체
assets/app.css        디자인 시스템 + 화면
assets/app.js         슬라이드 생성 엔진(패턴·비율 배정·재생·IndexedDB)
assets/fonts/*.woff2  Pretendard
assets/photos/*.jpg   샘플 사진 15장(제46차 바이블컨퍼런스 현장)
assets/icon.svg        앱 아이콘
tools/                검증 스크립트 (e2e.py, edge.py, viewports.py, smoke.py, shots.py, run.sh,
                      build-offline.py, offline-e2e.py, legacy-e2e.py, stress.py)
shots/                검증 스크린샷
```

## 검증

```
bash tools/run.sh tools/e2e.py        # 로컬 E2E 69개 항목
bash tools/run.sh tools/edge.py       # 빈 상태·사진 1장·2장 등 경계 확인
bash tools/run.sh tools/viewports.py  # 1920/1600/1366/태블릿/휴대폰 레이아웃
BASE=https://aichurchsystem.github.io/mosaic-player/ python3 tools/e2e.py  # 라이브 확인

python3 tools/offline-e2e.py          # USB용 HTML 60개 항목(file:// 한 파일만)
python3 tools/legacy-e2e.py           # 예전 판 사진 자동 정리(원본 → 화면용) 확인 6개 항목
python3 tools/stress.py               # 24MP 사진 80장 대량 업로드 스트레스(오프라인 + 온라인) 22개 항목
```

`stress.py` 는 4000×3000 ~ 4000×6000px 사진 80장(합계 1.2GB)을 한꺼번에 넣고
크래시·콘솔 오류 0, 저장 용량 원본 대비 7%, 보이는 슬라이드만 1920px(나머지는 360px 썸네일),
JS 힙 300MB 이하, 새로고침 후 유지까지 확인합니다(장수는 `COUNT=32` 처럼 바꿀 수 있습니다).
시험용 사진은 `tools/fixtures/stress/` 에 하드링크로 만듭니다(디스크 절약).
