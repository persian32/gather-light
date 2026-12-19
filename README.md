# 빛을 모으다

밤하늘의 별 12개(2월~12월 + 2027)를 하나씩 눌러 모으면 '1년의 선'이 완성되고 은하수가 나타나는 연말 메시지 웹페이지.
프레임워크 없이 HTML + canvas로 만들었다.

## 주소
| 판 | 주소 | 보는 사람 |
|---|---|---|
| 공개판 (선생님 → 학생) | https://persian32.github.io/gather-light/ | 2학년 학생 |
| 편지판 (학생 → 선생님) | https://persian32.github.io/gather-light/letters/ | 2학년 선생님 |

> ⚠️ **이 저장소와 `config.json`은 누구나 볼 수 있다.**
> 학생 실명·사진·연락처, 동의받지 않은 선생님 이름은 넣지 말 것. 한 번 올린 내용은 지워도 git 기록에 남는다.

## 내용 바꾸기
`config.json`만 고치면 된다.
- `from` / `to` / `title` — 보내는 사람, 받는 사람, 제목 (`to`에 '2학년'이 있으면 엔딩에서 '3학년'으로 바뀜)
- `items` — 달별 12개: `month`, `event`, `mood`(`up` / `mid` / `down`), `note`(한 줄 평)
- `finalMessage` — 마지막 메시지 (`\n` = 줄바꿈)
- `names` — (선택) 엔딩 은하수에서 맞춰지는 이름 목록 (예: 반 이름)
- `music` — (선택) 배경음악 파일 경로. 아래 '♪ 음악과 함께'를 눌러야 시작, '✕ 끄기'로 멈춤. `musicCredit`(선택)은 맨 아래 작은 표기(AI 곡 표기 등). 공개 저장소에 그대로 올라가므로 재배포 가능한 음원만
- `youtube` — (선택) 유튜브 영상 ID. 있으면 `music` 대신 쓰인다. 오른쪽 위 ♪를 누르면 공식 플레이어가 열리고 학생이 직접 재생. 시판 곡은 mp3로 올리지 말고 이 방식으로(퍼가기가 허용된 공식 영상만)

## 실행
```bash
python3 -m http.server 8000
```
http://localhost:8000 — 자동 재생(9:16): `/?auto=1`

## 영상 만들기 (쇼츠·전광판, 1080×1920)
자동 재생 화면을 한 장면씩 찍어 mp4로 만든다. 필요한 것: Google Chrome, ffmpeg(`brew install ffmpeg`), Node.js.
위 '실행'으로 로컬 서버를 켜 둔 상태에서:
```bash
cd tools && npm install
node record.mjs "http://localhost:8000/?auto=1" ../Ref/영상.mp4 50
```
마지막 숫자는 영상 길이(초). 소리는 없다(쇼츠 앱에서 음원을 입힌다).

## 고친 게 안 보일 때
브라우저가 예전 파일을 기억(캐시)한 것. `index.html`의 `style.css?v=1`, `main.js?v=1` 숫자를 올려서 다시 올린다.

## 글꼴
[Paperlogy](https://noonnu.cc/font_page/1456) — SIL Open Font License 1.1
