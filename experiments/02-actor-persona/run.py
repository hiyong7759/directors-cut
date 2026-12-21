"""시험 02의 배우 호출 지시문을 만들고 연기 결과를 기록한다.

배우마다, 대사마다 새로 호출하므로 호출할 때마다 맥락 전체(배우 페르소나, 배역 층, 대본, 디렉션,
지금까지 연기된 대사와 행동)를 한 파일로 만들어 넘긴다. 다른 배우의 감정 수치와 속마음은 넘기지 않는다.

사용: python3 run.py prompt <테이크> <대사번호>   -> prompts/<테이크>-<번호>.txt 를 만든다
      python3 run.py record <테이크> <대사번호> '<배우가 낸 JSON>'  (- 이면 표준 입력에서 읽는다)
"""
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).parent

# 테이크별 캐스팅 (사용자 결정: 민호 역을 공유와 송중기로 각각 찍어 비교)
CAST = {
    "t2": {"지은": "송혜교", "민호": "공유", "서윤": "아역 배우 하린"},
    "t3": {"지은": "송혜교", "민호": "송중기", "서윤": "아역 배우 하린"},
}

ROLES = {
    "지은": """[배역] 지은 (아내, 38살)
[배경 이야기] 출판사 편집자였다가 딸 서윤을 낳고 그만뒀다. 어릴 때 아버지의 외도로 엄마가 무너지는 걸 보며 자랐고, "나는 절대 엄마처럼 안 산다"고 다짐했다.
[주어진 상황] 결혼 12년 차. 남편 민호, 9살 딸 서윤. 경제권은 남편에게 있다. 친정엄마는 지방에 산다. 서윤이 요즘 부쩍 눈치를 본다.
[초과제] 서윤을 지키면서 내 인생을 되찾는다.
[숨은 동기 — 다른 배우는 모른다] 3주 전 남편의 외도(회사 후배 수아)를 알았고, 이혼 변호사 상담도 받았다. 오늘 남편이 좋아하는 갈비찜을 한 건, 마지막으로 이 사람을 지켜보려는 것이다.
[이번 씬 과제] 남편이 서윤 앞에서 어디까지 거짓말하는지 지켜본다. [장애물] 서윤 앞에서 무너지면 안 된다.""",
    "민호": """[배역] 민호 (남편, 41살)
[배경 이야기] 중견기업 영업팀장. 가난한 집 장남으로 자라 "가장 노릇"에 대한 압박이 크다.
[주어진 상황] 회사 후배 수아와 6개월째 만나고 있다. 실적 압박으로 야근이 잦다는 핑계를 대 왔다. 아내 지은, 9살 딸 서윤과 산다.
[초과제] 아무것도 잃지 않는다.
[숨은 동기 — 다른 배우는 모른다] 이번 주말에 수아와 끝내기로 마음먹었는데, 수아가 매달리고 있다. 가족을 잃는 게 무섭다.
[이번 씬 과제] 오늘 저녁을 아무 일 없이 넘긴다. [장애물] 식사 중에 계속 울리는 휴대폰.""",
    "서윤": """[배역] 서윤 (딸, 9살)
[배경 이야기] 초등학교 2학년. 그림 그리기를 좋아하고 눈치가 빠르다.
[주어진 상황] 요즘 엄마 아빠가 말을 잘 안 한다.
[초과제] 우리 가족이 예전처럼 같이 웃는 것.
[숨은 동기 — 다른 배우는 모른다] 며칠 전 밤에 엄마가 혼자 우는 걸 봤다. 아빠 휴대폰에 "수아 이모"가 뜨는 것도 본 적 있다.
[이번 씬 과제] 오늘은 셋이 같이 웃게 만든다. [장애물] 어른들이 이상하다.""",
}

DIRECTION = {
    "지은": "끝까지 웃음을 잃지 말 것.",
    "민호": "휴대폰을 신경 쓰는 게 보이게.",
    "서윤": "아이답게 밝게, 그러나 가끔 눈치를 본다.",
}

# (배역, 대본 대사, 이 대사 직전에 일어나는 일)
LINES = [
    ("서윤", "아빠 오늘 일찍 왔네! 엄마가 갈비찜 했어.", "(씬 시작. 민호가 현관으로 들어온다. 식탁에는 갈비찜이 차려져 있다.)"),
    ("민호", "우와, 무슨 날이야? (휴대폰을 엎어 놓는다)", ""),
    ("지은", "무슨 날은. 당신 좋아하잖아. 많이 먹어.", ""),
    ("서윤", "아빠 전화 와.", "(엎어 둔 민호의 휴대폰이 식탁 위에서 진동한다.)"),
    ("민호", "회사야. 나중에 하면 돼.", ""),
    ("지은", "받아. 급한 일일 수도 있잖아.", ""),
    ("민호", "아니야, 괜찮아. … 서윤아, 학교는 어땠어?", ""),
    ("서윤", "오늘 가족 그림 그렸어. 근데 선생님이 아빠 얼굴이 왜 이렇게 작냐고 했어.", ""),
    ("지은", "(웃으며) 아빠가 요즘 집에 없으니까 그렇지.", ""),
    ("민호", "… 이번 주말엔 놀이공원 가자. 셋이.", ""),
    ("지은", "그래. 셋이.", ""),
]

TEMPLATE = """너는 연기 시험에 참여한 AI 배우다. 이 파일을 다 읽은 뒤에는 다른 도구를 쓰지 말고, 아래 형식의 JSON 하나만 답하라. 다른 말은 쓰지 않는다.

[너는 배우 {actor}다 — 배우 페르소나]
{persona}
페르소나는 "어떻게 연기하나"에만 쓴다. 배역의 사실(배경, 숨은 동기)은 바꾸지 않는다.

{role}

[씬 3: 저녁 식탁 — 대본 전체]
{script}

[목표 결말] 겉으로는 평화로운 저녁. 그러나 관객은 지은이 이미 다 알고 있다는 것을 느낀다.
[감독 디렉션] 전체: 큰 소리 없이. 긴장은 숟가락 소리와 침묵으로. {name}에게: {direction}

[연기 규칙] 대본 대사의 의미와 순서는 지킨다. 대사를 통째로 바꾸거나 다른 사람의 대사를 하지 않는다. 말투, 짧은 덧붙임(애드리브), 행동, 멈춤은 네 배역의 해석과 배우 페르소나대로 한다. 지문(괄호)은 대사 칸에 쓰지 않는다.

[지금까지 연기된 것]
{performed}

[네 차례] 대본 {n}번: "{line}"

[출력 형식]
{{"대사": "실제로 하는 말", "행동": "몸짓, 표정, 멈춤", "감정": {{"기쁨": 0~100, "슬픔": 0~100, "분노": 0~100, "두려움": 0~100, "놀람": 0~100}}, "속마음": "한두 문장. 관객에게는 상영 뒤 공개된다"}}
"""


def personas():
    """personas.md의 '## 배우 (…)' 절을 배우 이름별 본문으로 읽는다."""
    text = (HERE / "personas.md").read_text()
    out = {}
    for block in re.split(r"\n## ", text)[1:]:
        head, _, body = block.partition("\n")
        out[head.split(" (")[0].strip()] = body.strip()
    return out


def log_path(take):
    return HERE / "log" / f"{take}.json"


def load_log(take):
    p = log_path(take)
    return json.loads(p.read_text()) if p.exists() else []


def build(take, n):
    name, line, _ = LINES[n - 1]
    actor = CAST[take][name]
    script = "\n".join(f"{i}. {r}: {l}" for i, (r, l, _) in enumerate(LINES, 1))
    done = load_log(take)
    performed = []
    for i in range(n):
        before = LINES[i][2]
        if before:
            performed.append(before)
        if i < n - 1:
            who = LINES[i][0]
            me = "(나)" if who == name else ""
            rec = done[i]
            performed.append(f'{i + 1}. {who}{me}: "{rec["대사"]}" — {rec["행동"]}')
    text = TEMPLATE.format(
        actor=actor, persona=personas()[actor], role=ROLES[name], script=script,
        name=name, direction=DIRECTION[name], performed="\n".join(performed), n=n, line=line,
    )
    out = HERE / "prompts" / f"{take}-{n:02d}.txt"
    out.parent.mkdir(exist_ok=True)
    out.write_text(text)
    print(out.resolve())


def record(take, n, raw):
    data = json.loads(raw)
    log = load_log(take)
    assert len(log) == n - 1, f"{take}: {n}번 앞의 기록이 {len(log)}개다"
    data["배역"], data["배우"] = LINES[n - 1][0], CAST[take][LINES[n - 1][0]]
    log.append(data)
    log_path(take).parent.mkdir(exist_ok=True)
    log_path(take).write_text(json.dumps(log, ensure_ascii=False, indent=1))
    print(f"{take} {n}번 기록")


if __name__ == "__main__":
    cmd, take, n = sys.argv[1], sys.argv[2], int(sys.argv[3])
    build(take, n) if cmd == "prompt" else record(take, n, sys.stdin.read() if sys.argv[4] == "-" else sys.argv[4])
