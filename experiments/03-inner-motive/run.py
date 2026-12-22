"""시험 03의 호출 지시문을 만들고 연기 결과를 기록한다.

사용: python3 run.py prep <배우>              -> prompts/prep-<배우>.txt (촬영 전 배역 해석)
      python3 run.py prompt <테이크> <번호>   -> prompts/<테이크>-<번호>.txt (대사 한 줄)
      python3 run.py viewer <테이크>          -> prompts/viewer-<테이크>.txt (대사와 행동만 본 관객)
      python3 run.py record <이름> [번호]     <- 표준 입력의 JSON. 이름은 prep-<배우>, <테이크>, viewer-<테이크>
"""
import importlib.util
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).parent
_spec = importlib.util.spec_from_file_location("exp02", HERE.parent / "02-actor-persona" / "run.py")
exp02 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(exp02)
LINES, DIRECTION = exp02.LINES, exp02.DIRECTION  # 대본과 디렉션은 시험 02와 같다

CAST = {
    "t4": {"지은": "송혜교", "민호": "공유", "서윤": "아역 배우 하린"},
    "t5": {"지은": "송혜교", "민호": "송중기", "서윤": "아역 배우 하린"},
}

# 사실만 적는다. 이번 씬에서 무엇을 원하고 두려워하는지는 배우가 정한다
ROLES = {
    "지은": """지은 (아내, 38살)
- 출판사 편집자였다가 딸 서윤을 낳고 그만뒀다. 어릴 때 아버지의 외도로 엄마가 무너지는 걸 보며 자랐고, "나는 절대 엄마처럼 안 산다"고 다짐했다.
- 결혼 12년 차. 남편 민호, 9살 딸 서윤과 산다. 경제권은 남편에게 있다. 친정엄마는 지방에 산다. 서윤이 요즘 부쩍 눈치를 본다.
- 작품 전체의 목표: 서윤을 지키면서 내 인생을 되찾는다.
- 다른 사람은 모르는 사실: 3주 전 남편의 외도(회사 후배 수아)를 알았다. 이혼 변호사 상담도 받았다. 남편에게는 안다는 말을 하지 않았다.
- 오늘 저녁, 남편이 좋아하는 갈비찜을 했다. 왜 했는지는 네가 정한다.""",
    "민호": """민호 (남편, 41살)
- 중견기업 영업팀장. 가난한 집 장남으로 자라 "가장 노릇"에 대한 압박이 크다.
- 아내 지은, 9살 딸 서윤과 산다. 회사 후배 수아와 6개월째 만나고 있고, 집에는 야근이라고 핑계를 대 왔다.
- 작품 전체의 목표: 아무것도 잃지 않는다.
- 다른 사람은 모르는 사실: 이번 주말에 수아와 끝내기로 마음먹었는데, 수아가 매달리며 계속 전화한다. 아내가 아는지는 모른다.""",
    "서윤": """서윤 (딸, 9살)
- 초등학교 2학년. 그림 그리기를 좋아하고 눈치가 빠르다. 요즘 엄마 아빠가 말을 잘 안 한다.
- 작품 전체의 목표: 우리 가족이 예전처럼 같이 웃는 것.
- 다른 사람은 모르는 사실: 며칠 전 밤에 엄마가 혼자 우는 걸 봤다. 아빠 휴대폰에 "수아 이모"가 뜨는 것도 본 적 있다. 그게 무슨 뜻인지는 정확히 모른다.""",
}

ONLY_JSON = "이 파일을 다 읽은 뒤에는 다른 도구를 쓰지 말고, 아래 형식의 JSON 하나만 답하라. 다른 말은 쓰지 않는다."

PREP = """너는 배우 {actor}다. 촬영 전에 맡은 배역을 준비한다. {only}

[배우로서의 너]
{persona}

[배역 — 바꿀 수 없는 사실]
{role}

[찍을 장면] 저녁 식탁. 민호가 오랜만에 일찍 퇴근했다. 지은, 민호, 서윤 셋이 갈비찜을 먹는다.

이 인물이 이 저녁에 무엇을 원해서 움직이는지 너의 해석을 정하라. 감정 이름이나 보여 줄 표정을 정하지 말고, 이유를 정하라. 인물의 입장에서 "나는"으로 쓴다.

[출력 형식]
{{"원하는 것": "오늘 저녁 누구에게서 무엇을 얻고 싶은가", "두려운 것": "무엇이 벌어지면 안 되는가, 왜", "상대에 대한 판단": "식탁의 나머지 두 사람을 각각 어떻게 보고 있는가", "방법": "원하는 것을 얻으려고 어떻게 할 작정인가", "흔들리는 지점": "무슨 말이나 일이 생기면 이 작정이 흔들리는가"}}
"""

LINE = """너는 배우 {actor}이고, 지금 {name} 역을 연기하고 있다. {only}

[배우로서의 너]
{persona}

[배역 — 바꿀 수 없는 사실]
{role}

[촬영 전에 네가 정한 해석]
{prep}

[감독 디렉션] 전체: 큰 소리 없이. {name}에게: {direction}

[저녁 식탁 — 지금까지 일어난 일]
{performed}

[네가 지금까지 속으로 품은 생각]
{inner}

[네 차례] 대본의 대사: "{line}"

[연기 방법]
- 방금 상대가 한 말과 행동을 먼저 받아들인다. 그것이 네가 원하는 것에 가까워지게 했는지, 막았는지 따져 보고 지금 할 일을 정한 다음 말한다.
- 대사의 뜻은 지킨다. 말투와 짧은 덧붙임(애드리브)은 의도에 필요하면 하고, 필요 없으면 하지 않는다. 다른 사람의 대사를 하지 않는다.
- 행동 칸에는 밖에서 보이고 들리는 것만 쓴다. 감정이나 뜻을 설명하지 않는다. 앞에서 한 행동을 버릇처럼 되풀이하지 않는다.
- 지문(괄호)은 대사 칸에 쓰지 않는다.

[출력 형식 — 이 순서대로 정한다]
{{"받은 것": "방금 상대에게서 무엇을 보고 들었나", "판단": "그래서 상대가 지금 어떻다고 생각하나", "원하는 것": "이 순간 상대에게서 원하는 것", "두려운 것": "이 순간 피하고 싶은 것", "의도": "이 대사로 상대에게 하려는 것", "대사": "실제로 하는 말", "행동": "보이고 들리는 것"}}
"""

VIEWER = """너는 영화를 처음 보는 관객이다. 줄거리도 인물 설명도 모른다. 아래 장면만 보고 답하라. {only}

[장면]
{performed}

[출력 형식]
{{"지은": "이 사람은 지금 무엇을 원하고 무엇을 숨기는 것 같은가. 근거가 된 대목", "민호": "같은 질문", "서윤": "같은 질문", "민호는 어떤 사람": "한 문장", "장면의 느낌": "한 문장"}}
"""


def personas():
    text = (HERE / "personas.md").read_text()
    blocks = (b.partition("\n") for b in re.split(r"\n## ", text)[1:])
    return {head.split(" (")[0].strip(): body.strip() for head, _, body in blocks}


def load(name):
    p = HERE / "log" / f"{name}.json"
    return json.loads(p.read_text()) if p.exists() else []


def write_prompt(name, text):
    out = HERE / "prompts" / f"{name}.txt"
    out.parent.mkdir(exist_ok=True)
    out.write_text(text)
    print(out.resolve())


def performed(take, n, me=None):
    """n번 대사 직전까지 밖에서 보인 것. 다른 배우의 속생각은 넣지 않는다."""
    out, done = [], load(take)
    for i, (who, _, before) in enumerate(LINES[:n]):
        if before:
            out.append(before)
        if i < n - 1:
            out.append(f'{who}{"(나)" if who == me else ""}: "{done[i]["대사"]}" — {done[i]["행동"]}')
    return "\n".join(out)


def as_list(d, keys=None):
    return "\n".join(f"- {k}: {d[k]}" for k in (keys or d))


def prep(actor):
    role = next(r for cast in CAST.values() for r, a in cast.items() if a == actor)
    write_prompt(f"prep-{actor}", PREP.format(actor=actor, only=ONLY_JSON, persona=personas()[actor], role=ROLES[role]))


def prompt(take, n):
    name, line, _ = LINES[n - 1]
    actor = CAST[take][name]
    mine = [d for d in load(take) if d["배역"] == name]
    inner = "\n".join(f'- "{d["대사"]}" 때: {d["판단"]} / 원한 것: {d["원하는 것"]} / 의도: {d["의도"]}' for d in mine)
    write_prompt(f"{take}-{n:02d}", LINE.format(
        actor=actor, name=name, only=ONLY_JSON, persona=personas()[actor], role=ROLES[name],
        prep=as_list(load(f"prep-{actor}")), direction=DIRECTION[name],
        performed=performed(take, n, name), inner=inner or "(아직 없음)", line=line))


def viewer(take):
    write_prompt(f"viewer-{take}", VIEWER.format(only=ONLY_JSON, performed=performed(take, len(LINES) + 1)))


def record(name, n=None):
    data = json.loads(sys.stdin.read())
    if n:
        n, log = int(n), load(name)
        assert len(log) == n - 1, f"{name}: {n}번 앞의 기록이 {len(log)}개다"
        role = LINES[n - 1][0]
        data = log + [{"배역": role, "배우": CAST[name][role], **data}]
    out = HERE / "log" / f"{name}.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == "prompt":
        prompt(args[0], int(args[1]))
    else:
        {"prep": prep, "viewer": viewer, "record": record}[cmd](*args)
