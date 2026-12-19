# 구글 폼 응답 CSV → letters/letters.json (편지판의 학생 글)
# 사용법 (프로젝트 폴더에서):  python3 tools/letters_csv.py "Ref/응답파일.csv"
#
# 원칙 (2026-12-19 화선 결정)
#   - 학생 글은 고치지 않는다. 앞뒤 빈칸만 지운다 (맞춤법·이모티콘·줄바꿈 그대로)
#   - 뺄 글은 아래 EXCLUDE에 응답 번호로 적는다. 번호 = CSV에서 몇 번째 응답인지(제목 줄 빼고 1부터)
#   - 타임스탬프는 버리고, 달 안의 순서를 섞는다 → 언제 썼는지로 누가 썼는지 짐작하지 못하게
#   - 원본 CSV는 Ref/에만 둔다 (git에서 빠짐). 커밋되는 건 결과 letters.json뿐
import csv, json, random, sys

# 검토 후 뺀 응답 번호와 이유 (글 내용은 적지 않는다 — 이 파일은 공개 저장소에 올라가므로)
EXCLUDE = {
    18, 19, 21, 26, 32,   # 내용 없음 ('.', 자음만, '없다')
    31, 42, 45,           # 특정 선생님이 드러남 (성 호칭, 과목+외모)
    60, 22, 24,           # 한 분을 겨냥한 지적·항의로 읽힘
}

MONTHS = ['2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월']

rows = list(csv.reader(open(sys.argv[1], encoding='utf-8-sig')))  # utf-8-sig: 파일 맨 앞의 보이지 않는 표시(BOM)가 있어도 읽힘
header, rows = rows[0], rows[1:]
# 열은 이름으로 찾는다: '달'이 들어간 열 = 고른 달, '말'이 들어간 열 = 글 (폼 문항 제목이 조금 바뀌어도 찾을 수 있게)
month_col = next(i for i, h in enumerate(header) if '달' in h)
text_col = next(i for i, h in enumerate(header) if '말' in h and i != month_col)

out = {m: [] for m in MONTHS}
for n, r in enumerate(rows, 1):
    if n in EXCLUDE:
        continue
    out[r[month_col].strip()].append(r[text_col].strip())  # 폼에 없는 달 이름이 오면 여기서 에러로 멈춘다

random.seed(2026)  # 순서는 섞되, 다시 돌려도 같은 순서가 나오게
for m in MONTHS:
    random.shuffle(out[m])

json.dump(out, open('letters/letters.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('넣은 글', sum(map(len, out.values())), '/ 응답', len(rows), '/ 뺀 글', len(EXCLUDE))
print({m: len(v) for m, v in out.items()})
