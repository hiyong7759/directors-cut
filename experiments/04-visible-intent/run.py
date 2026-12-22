"""시험 04의 호출 지시문을 만들고 연기 결과를 기록한다.

배우는 답을 raw/<이름>.json 에 저장하고, 이 스크립트가 검사해서 log/ 로 옮긴다.

사용: python3 run.py prep           -> 배우 네 명의 준비 지시문
      python3 run.py step <번호>    -> 앞 단계의 raw를 기록하고 <번호>번 대사 지시문을 만든다
      python3 run.py viewer         -> 마지막 대사를 기록하고 관객 지시문을 만든다
      python3 run.py done           -> 관객 답을 기록한다
"""
import importlib.util
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
_spec = importlib.util.spec_from_file_location("exp03", HERE.parent / "03-inner-motive" / "run.py")
exp03 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(exp03)
PERSONAS = exp03.personas()
LINES = exp03.LINES
exp03.HERE = HERE  # 기록과 지시문은 이 폴더에 쌓는다

CAST = {"t6": exp03.CAST["t4"], "t7": exp03.CAST["t5"]}
SLUG = {"송혜교": "a", "공유": "b", "송중기": "c", "아역 배우 하린": "d"}
VIEWERS = 3

DIRECTION = {
    "지은": "끝까지 웃음을 잃지 말 것. 남편은 모르게, 그러나 관객은 네가 이미 다 안다는 걸 알게.",
    "민호": "휴대폰을 신경 쓰는 게 보이게.",
    "서윤": "아이답게 밝게, 그러나 가끔 눈치를 본다.",
}

ROLES = {
    "지은": """지은 (아내, 38살)
- 출판사 편집자였다가 딸 서윤을 낳고 그만뒀다. 어릴 때 아버지의 외도로 엄마가 무너지는 걸 보며 자랐고, "나는 절대 엄마처럼 안 산다"고 다짐했다.
- 결혼 12년 차. 남편 민호, 9살 딸 서윤과 산다. 경제권은 남편에게 있다. 서윤이 요즘 부쩍 눈치를 본다.
- 작품 전체의 목표: 서윤을 지키면서 내 인생을 되찾는다.
- 오늘 저녁, 남편이 좋아하는 갈비찜을 직접 했다. 왜 했는지는 네가 정한다.
[네가 이미 아는 것] 남편 민호가 회사 후배 수아와 바람을 피운다. 3주 전에 알았다. "야근"이 거짓말이라는 것도 안다. 너는 이혼 변호사 상담까지 받았다.
[네가 모르는 것] 남편이 앞으로 어떻게 할 생각인지. 지금 울리는 전화가 누구인지(짐작은 할 수 있다).
[상대가 모르는 것] 네가 안다는 것. 남편에게도 딸에게도 말하지 않았다.""",
    "민호": """민호 (남편, 41살)
- 중견기업 영업팀장. 가난한 집 장남으로 자라 "가장 노릇"에 대한 압박이 크다.
- 아내 지은, 9살 딸 서윤과 산다. 회사 후배 수아와 6개월째 만나고 있고, 집에는 야근이라고 핑계를 대 왔다.
- 작품 전체의 목표: 아무것도 잃지 않는다.
[네가 이미 아는 것] 울리는 전화는 수아다. 이번 주말에 수아와 끝내기로 마음먹었는데, 수아가 매달린다.
[네가 모르는 것] 아내가 이 일을 아는지.
[상대가 모르는 것] 너는 아무에게도 들키지 않았다고 생각한다.""",
    "서윤": """서윤 (딸, 9살)
- 초등학교 2학년. 그림 그리기를 좋아하고 눈치가 빠르다. 요즘 엄마 아빠가 말을 잘 안 한다.
- 작품 전체의 목표: 우리 가족이 예전처럼 같이 웃는 것.
[네가 이미 아는 것] 며칠 전 밤에 엄마가 혼자 우는 걸 봤다. 전에 아빠 휴대폰에 "수아 이모"가 뜨는 걸 본 적 있다.
[네가 모르는 것] 그게 무슨 뜻인지. 엄마가 왜 울었는지.
[상대가 모르는 것] 네가 그걸 봤다는 것.""",
}

SAVE = "답은 아래 형식의 JSON 하나로 {path} 에 Write 도구로 저장한다. Read와 Write 말고 다른 도구는 쓰지 않는다. JSON 안의 문장에서는 큰따옴표 대신 작은따옴표를 쓴다."

PREP = """너는 배우 {actor}다. 촬영 전에 맡은 배역을 준비한다.
{save}

[배우로서의 너]
{persona}

[배역 — 바꿀 수 없는 사실]
{role}

[찍을 장면] 저녁 식탁. 민호가 오랜만에 일찍 퇴근했다. 지은, 민호, 서윤 셋이 갈비찜을 먹는다.

이 인물이 이 저녁에 무엇을 원해서 움직이는지 너의 해석을 정하라. 감정 이름이나 보여 줄 표정이 아니라 이유를 정한다. 인물의 입장에서 "나는"으로 쓴다.
- 이미 아는 것을 모르는 척 해석하지 않는다. 아는 채로 이 자리에 앉아 있다.
- 방법은 "배우로서의 너"에 적힌 방법에서 가져온다. 하나가 막히면 쓸 다음 방법까지 정한다.
- 장면은 아직 시작하지 않았다. 식탁에서 벌어질 일을 미리 본 것처럼 쓰지 않는다.

[출력 형식]
{{"이미 아는 것": "나는 무엇을 알고 이 식탁에 앉는가", "원하는 것": "오늘 저녁 누구에게서 무엇을 얻고 싶은가", "두려운 것": "무엇이 벌어지면 안 되는가, 왜", "상대에 대한 판단": "나머지 두 사람을 각각 어떻게 보고 있는가", "방법": "처음 쓸 방법과, 막히면 쓸 다음 방법들", "흔들리는 지점": "무슨 말이나 일이 생기면 흔들리는가"}}
"""

LINE = """너는 배우 {actor}이고, 지금 {name} 역을 연기하고 있다.
{save}

[배우로서의 너]
{persona}

[배역 — 바꿀 수 없는 사실. 아래 해석과 어긋나면 사실이 맞다]
{role}

[촬영 전에 네가 정한 해석]
{prep}

[감독 디렉션] 전체: 큰 소리 없이. {name}에게: {direction}

[저녁 식탁 — 지금까지 일어난 일]
{performed}

[네가 지금까지 속으로 품은 생각과 써 본 방법]
{inner}

[네 차례] 대본의 대사: "{line}"

[연기 방법]
- 방금 상대가 한 말과 행동을 받아들이고, 그것이 너를 어떻게 건드렸는지 본다. 앞에서 쓴 방법이 통했는지 따진다. 통하지 않았으면 같은 방법을 되풀이하지 말고 다른 방법을 쓴다.
- 대본 대사의 뜻과 순서는 지킨다. 그러나 글자 그대로 읽지 않는다. 이번 방법이 살아나도록 네 말로 바꾸거나, 짧은 한마디를 덧붙이거나, 말을 끊는다. 새로운 사실을 지어내거나 다른 사람의 대사를 하지 않는다.
- 네 속은 상대에게는 숨겨도 관객에게까지 숨기면 안 된다. 식탁의 상대는 지나치지만 지켜보는 관객은 "저 사람, 뭔가 있다"고 알아챌 구체적인 말이나 행동 하나를 고른다. 이 인물의 이유에서만 나올 수 있는 것으로 한다.
- 행동 칸에는 밖에서 보이고 들리는 것만 쓴다. 감정이나 뜻을 설명하지 않는다. 앞에서 이미 나온 행동(누가 했든)은 되풀이하지 않는다. "웃는다"로 때우지 않는다.
- 지문(괄호)은 대사 칸에 쓰지 않는다.

[출력 형식 — 이 순서대로 정한다]
{{"받은 것": "방금 상대에게서 보고 들은 것", "건드려진 것": "그것이 내 안의 무엇을 건드렸나. 앞의 생각에서 무엇이 달라졌나", "지난 방법의 결과": "앞에서 쓴 방법이 통했나. 처음이면 '처음'", "원하는 것": "이 순간 상대에게서 원하는 것", "이번 방법": "이 대사로 상대에게 하려는 것", "새어 나오는 것": "관객만 알아챌 말이나 행동 하나와 그 이유", "대사": "실제로 하는 말", "행동": "보이고 들리는 것. 새어 나오는 것을 포함한다"}}
"""

KEYS = {
    "prep": ["이미 아는 것", "원하는 것", "두려운 것", "상대에 대한 판단", "방법", "흔들리는 지점"],
    "line": ["받은 것", "건드려진 것", "지난 방법의 결과", "원하는 것", "이번 방법", "새어 나오는 것", "대사", "행동"],
    "viewer": ["지은", "민호", "서윤", "민호는 어떤 사람", "장면의 느낌"],
}


def raw(name, kind):
    data = json.loads((HERE / "raw" / f"{name}.json").read_text())
    missing = [k for k in KEYS[kind] if k not in data]
    assert not missing, f"{name}: 빠진 칸 {missing}"
    return {k: data[k] for k in KEYS[kind]}


def save_line(name):
    (HERE / "raw").mkdir(exist_ok=True)
    return SAVE.format(path=(HERE / "raw" / f"{name}.json").resolve())


def write_log(name, data):
    (HERE / "log").mkdir(exist_ok=True)
    (HERE / "log" / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")


def prep():
    for actor, slug in SLUG.items():
        role = next(r for cast in CAST.values() for r, a in cast.items() if a == actor)
        exp03.write_prompt(f"prep-{slug}", PREP.format(
            actor=actor, save=save_line(f"prep-{slug}"), persona=PERSONAS[actor], role=ROLES[role]))


def ingest(n):
    """n번 대사의 답을 두 테이크에 기록한다. 1번은 앞 상황이 같아 한 번만 찍어 나눠 쓴다."""
    role = LINES[n - 1][0]
    for take in CAST:
        data = raw(f"{'t6' if n == 1 else take}-{n:02d}", "line")
        log = exp03.load(take)
        assert len(log) == n - 1, f"{take}: {n}번 앞의 기록이 {len(log)}개다"
        write_log(take, log + [{"배역": role, "배우": CAST[take][role], **data}])
        print(f"{take} {n} {role}: {data['대사']} — {data['행동']}\n   방법: {data['이번 방법']}\n   건드려진 것: {data['건드려진 것']}")


def step(n):
    if n == 1:
        for actor, slug in SLUG.items():
            write_log(f"prep-{slug}", {"배우": actor, **raw(f"prep-{slug}", "prep")})
    else:
        ingest(n - 1)
    name, line, _ = LINES[n - 1]
    for take in ["t6"] if n == 1 else CAST:
        actor = CAST[take][name]
        mine = [d for d in exp03.load(take) if d["배역"] == name]
        inner = "\n".join(f'- "{d["대사"]}" 때: {d["건드려진 것"]} / 쓴 방법: {d["이번 방법"]}' for d in mine)
        own = exp03.load(f"prep-{SLUG[actor]}")
        exp03.write_prompt(f"{take}-{n:02d}", LINE.format(
            actor=actor, name=name, save=save_line(f"{take}-{n:02d}"), persona=PERSONAS[actor], role=ROLES[name],
            prep=exp03.as_list(own, KEYS["prep"]), direction=DIRECTION[name],
            performed=exp03.performed(take, n, name), inner=inner or "(아직 없음)", line=line))


def viewer():
    ingest(len(LINES))
    for take in CAST:
        for i in range(1, VIEWERS + 1):
            name = f"viewer-{take}-{i}"
            exp03.write_prompt(name, exp03.VIEWER.format(
                only=save_line(name), performed=exp03.performed(take, len(LINES) + 1)))


def done():
    for take in CAST:
        views = [raw(f"viewer-{take}-{i}", "viewer") for i in range(1, VIEWERS + 1)]
        write_log(f"viewer-{take}", views)
        print(take, json.dumps(views, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    cmd, args = sys.argv[1], [int(a) for a in sys.argv[2:]]
    {"prep": prep, "step": step, "viewer": viewer, "done": done}[cmd](*args)
