# BTL 「오늘 본문」 듣기 오디오 — 규칙

앱 「오늘」 화면의 **오늘 본문 카드 머리**에 있는 「듣기」 단추가 재생하는 소리 파일입니다.
그날 BTL 영상(박재용 목사 해설 + 에스더 낭독)에서 소리만 뽑은 것입니다.

## 파일 이름·경로 규칙
- `assets/btl-audio/day-{세 자리}.mp3` — 1일차 `day-001.mp3`, 2일차 `day-002.mp3`, 100일차 `day-100.mp3`
- `assets/btl-audio/index.json` — 있는 날 목록. **여기 `days` 에 있는 날만 단추가 보인다.**

```json
{
  "days": {
    "1": { "file": "day-001.mp3", "sec": 1067.72 },
    "2": { "file": "day-002.mp3", "sec": 1080.5 }
  }
}
```
- `sec` 는 길이(초). 단추에 재생 전부터 전체 시간(`17:47`)을 보여 주는 데 쓴다(없어도 재생은 된다).
- 날을 더하는 법: mp3 를 이 폴더에 넣고 `index.json` 의 `days` 에 한 줄 더한다. 앱 코드는 고치지 않는다.
- `sw.js` 의 `SHELL` 에는 `assets/btl-audio/index.json` 만 들어 있다(오프라인 목록용). mp3 는 서비스워커가 처음 재생할 때 받아 캐시에 둔다 — 260일치를 미리 받아 두지 않는다.

## 만드는 법 (day-001 예)
원본: `/workspace/projects/청소년-성경일독/btl-videos/day001-창세기1-5장/BTL-001일차-창세기1-5장.mp4` (1067.72초, AAC 48kHz 스테레오)

```
ffmpeg -y -i "BTL-001일차-창세기1-5장.mp4" -vn -map 0:a:0 -ac 1 -ar 48000 \
  -c:a libmp3lame -b:a 56k \
  -metadata title="BTL 1일차 — 창세기 1–5장" \
  -metadata artist="박재용 목사 해설 · 에스더 낭독" \
  -metadata album="BTL 성경 타임라인" \
  bible2027/assets/btl-audio/day-001.mp3
```
- mono 48kHz 56kbps mp3 → 1067.72초에 7.47MB. ffprobe 길이 1067.72초로 원본과 같다.
- 음량: 원본 −16.2 LUFS / 결과 −16.6 LUFS, true peak −1.0 dBFS (재인코딩해도 거의 그대로).
- 다른 날도 같은 명령으로 `day-002.mp3` … 로 늘린다. (원본 영상 파일 이름의 일차 번호를 세 자리로)

## 앱 쪽 동작 (assets/app.js · `btlAudio*`)
- `<audio id="btlAudio" preload="none">` 하나를 body 에 두고, 누를 때만 `src` 를 붙여 받는다.
- 단추: 재생 전 「▶ 듣기 17:47」 → 재생 중 「❚❚ 일시정지 0:01 / 17:47」 → 멈추면 「▶ 이어 듣기 …」 → 끝나면 「▶ 다시 듣기」.
- 다른 날·다른 탭으로 가거나 `pagehide`(페이지를 떠날 때)면 소리를 멈추고 `src` 를 비운다.
- 넓은 화면(1100px 이상, 또는 1024px 이상 터치)은 표제·유튜브 단추와 한 줄, 그 밖의 폭은 표제 줄 아래 꽉 찬 재생 바.
