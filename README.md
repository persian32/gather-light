# 빛을 모으다

밤하늘의 별 12개(2월~12월 + 2027)를 하나씩 눌러 모으면 '1년의 선'이 완성되고 은하수가 나타나는 연말 메시지 웹페이지.
프레임워크 없이 HTML + canvas로 만들었다.

> ⚠️ **이 저장소와 `config.json`은 누구나 볼 수 있다.**
> 학생 실명·사진·연락처, 동의받지 않은 선생님 이름은 넣지 말 것. 한 번 올린 내용은 지워도 git 기록에 남는다.

## 내용 바꾸기
`config.json`만 고치면 된다.
- `from` / `to` / `title` — 보내는 사람, 받는 사람, 제목 (`to`에 '2학년'이 있으면 엔딩에서 '3학년'으로 바뀜)
- `items` — 달별 12개: `month`, `event`, `mood`(`up` / `mid` / `down`), `note`(한 줄 평)
- `finalMessage` — 마지막 메시지 (`\n` = 줄바꿈)
- `names` — (선택) 엔딩 은하수에서 맞춰지는 이름 목록 (예: 반 이름)
- `music` — (선택) 배경음악 파일 이름. 첫 별을 누를 때 시작, 오른쪽 위 ♪로 끄기. 공개 저장소에 그대로 올라가므로 재배포 가능한 음원만

## 실행
```bash
python3 -m http.server 8000
```
http://localhost:8000 — 자동 재생(9:16): `/?auto=1`

## 고친 게 안 보일 때
브라우저가 예전 파일을 기억(캐시)한 것. `index.html`의 `style.css?v=1`, `main.js?v=1` 숫자를 올려서 다시 올린다.

## 글꼴
[Paperlogy](https://noonnu.cc/font_page/1456) — SIL Open Font License 1.1
