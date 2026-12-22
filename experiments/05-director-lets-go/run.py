"""시험 05: 규칙을 걷어 내고 감독의 말로만 배우를 이끈다.

배우는 답을 raw/<이름>.json 에 저장하고, 이 스크립트가 log/ 로 옮긴다.

사용: python3 run.py prep | step <번호> | viewer | done
      prep 뒤에 감독이 배우의 해석을 읽고 director.json 에 배우별로 해 줄 말을 적은 다음 step 1을 한다
"""
import importlib.util
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
_spec = importlib.util.spec_from_file_location("exp04", HERE.parent / "04-visible-intent" / "run.py")
exp04 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(exp04)
exp03 = exp04.exp03
exp03.HERE = exp04.HERE = HERE  # 기록과 지시문은 이 폴더에 쌓는다
LINES, ROLES, SLUG, PERSONAS = exp04.LINES, exp04.ROLES, exp04.SLUG, exp04.PERSONAS

CAST = {"t8": exp03.CAST["t4"], "t9": exp03.CAST["t5"]}
SCRIPT = "\n".join(f"{who}: {line}" for who, line, _ in LINES)
SAVE = "답은 {path} 에 Write 도구로 JSON으로 저장한다(문장 안에서는 작은따옴표를 쓴다): {form}"

PREP = """너는 배우 {actor}다.
{persona}

이번에 맡은 역은 이렇다.
{role}

찍을 장면은 저녁 식탁이다.
{script}

감독이 묻는다. "이 사람, 이 저녁에 어떤 마음으로 앉아 있는 것 같아요?" 편하게 네 생각을 말해 줘.

{save}
"""

LINE = """너는 배우 {actor}, 지금 {name}로 카메라 앞에 있다.
{persona}

{role}

대본은 이렇다.
{script}

촬영 전에 너는 이렇게 말했다.
"{prep}"

감독이 네게 말했다.
"{note}"

카메라가 돈다. 지금까지 이렇게 흘러왔다.
{performed}
{inner}
이제 네 차례다. 대본의 "{line}" 대목이다. {name}로서 살아 보라.

{save}
"""

VIEWER = """너는 영화를 보는 관객이다.
{before}
{performed}

세 사람은 각각 지금 어떤 마음인 것 같나? 민호는 어떤 남편 같나? 보고 느낀 대로 말해 줘.

{save}
"""
# 관객이 외도를 먼저 아는 경우. 지은이 안다는 것은 알려 주지 않는다
VIEWERS = {
    "모름": "줄거리를 모른 채 이 장면부터 본다.",
    "외도를 앎": "앞 장면에서는 민호가 회사 계단에서 젊은 여자 후배 수아를 껴안고 있다가, 저녁에 집으로 갔다. 그리고 이 장면이 나온다.",
}
REPEAT = 2


def save_line(name, form):
    (HERE / "raw").mkdir(exist_ok=True)
    return SAVE.format(path=(HERE / "raw" / f"{name}.json").resolve(), form=form)


def raw(name):
    return json.loads((HERE / "raw" / f"{name}.json").read_text())


def prep():
    for actor, slug in SLUG.items():
        role = next(r for cast in CAST.values() for r, a in cast.items() if a == actor)
        exp03.write_prompt(f"prep-{slug}", PREP.format(
            actor=actor, persona=PERSONAS[actor], role=ROLES[role], script=SCRIPT,
            save=save_line(f"prep-{slug}", '{"말": "..."}')))


def ingest(n):
    """n번 대사의 답을 기록한다. 1번은 앞 상황이 같아 한 번만 찍어 두 테이크가 나눠 쓴다."""
    role = LINES[n - 1][0]
    for take in CAST:
        d = raw(f"{'t8' if n == 1 else take}-{n:02d}")
        log = exp03.load(take)
        assert len(log) == n - 1, f"{take}: {n}번 앞의 기록이 {len(log)}개다"
        exp04.write_log(take, log + [{"배역": role, "배우": CAST[take][role], **{k: d[k] for k in ("속마음", "대사", "행동")}}])
        print(f"{take} {n} {role}: {d['대사']} — {d['행동']}\n   속: {d['속마음']}")


def step(n):
    if n == 1:
        exp04.write_log("prep", {a: raw(f"prep-{s}")["말"] for a, s in SLUG.items()})
    else:
        ingest(n - 1)
    said, notes = exp03.load("prep"), json.loads((HERE / "director.json").read_text())
    name, line, _ = LINES[n - 1]
    for take in ["t8"] if n == 1 else CAST:
        actor = CAST[take][name]
        mine = [d["속마음"] for d in exp03.load(take) if d["배역"] == name]
        inner = "\n그동안 네 속은 이랬다.\n" + "\n".join(mine) + "\n" if mine else ""
        exp03.write_prompt(f"{take}-{n:02d}", LINE.format(
            actor=actor, name=name, persona=PERSONAS[actor], role=ROLES[name], script=SCRIPT,
            prep=said[actor], note=notes[actor], performed=exp03.performed(take, n, name), inner=inner, line=line,
            save=save_line(f"{take}-{n:02d}", '{"속마음": "...", "대사": "...", "행동": "..."}')))


def viewer_names(take):
    return [(f"viewer-{take}-{'ab'[k]}{i}", cond) for k, cond in enumerate(VIEWERS) for i in range(1, REPEAT + 1)]


def viewer():
    ingest(len(LINES))
    for take in CAST:
        for name, cond in viewer_names(take):
            exp03.write_prompt(name, VIEWER.format(
                before=VIEWERS[cond], performed=exp03.performed(take, len(LINES) + 1),
                save=save_line(name, '{"지은": "...", "민호": "...", "서윤": "...", "민호는 어떤 남편": "..."}')))


def done():
    for take in CAST:
        views = [{"관객": cond, **raw(name)} for name, cond in viewer_names(take)]
        exp04.write_log(f"viewer-{take}", views)
        print(take, json.dumps(views, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    cmd, args = sys.argv[1], [int(a) for a in sys.argv[2:]]
    {"prep": prep, "step": step, "viewer": viewer, "done": done}[cmd](*args)
