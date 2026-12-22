"""시험 06: 시험 05와 같은 조건에서 감독의 말만 바꿔 다시 찍는다.

배우의 준비 답(log/prep.json)과 서윤의 1번 대사는 시험 05 것을 그대로 쓴다.
사용: python3 run.py step <번호> (2부터) | viewer | done
      python3 run.py ng <테이크> <번호> "<감독의 말>" [덮기]
        방금 찍은 대사를 NG로 남기고, 감독의 말을 더한 지시문으로 그 대사만 다시 찍는다.
        다시 찍은 뒤 step <번호+1>을 한 번 더 한다
      python3 run.py compare | compared
        두 테이크를 나란히 본 관객에게 두 민호의 차이를 묻는다. 시험 05의 두 테이크에도 똑같이 묻는다
"""
import importlib.util
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
_spec = importlib.util.spec_from_file_location("exp05", HERE.parent / "05-director-lets-go" / "run.py")
exp05 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(exp05)
exp05.HERE = exp05.exp04.HERE = exp05.exp03.HERE = HERE
exp05.CAST = {"t10": exp05.CAST["t8"], "t11": exp05.CAST["t9"]}


def step(n):
    if n == 2:  # 1번은 시험 05에서 찍은 것을 이어 쓴다
        first = json.loads((HERE.parent / "05-director-lets-go" / "log" / "t8.json").read_text())[0]
        (HERE / "raw" / "t8-01.json").write_text(json.dumps(first, ensure_ascii=False))
    exp05.step(n)


COMPARE = """너는 영화를 보는 관객이다. 같은 장면을 민호 역 배우만 바꿔 두 번 찍었다.

[첫 번째]
{a}

[두 번째]
{b}

두 민호는 다른 사람처럼 느껴지나, 비슷한가? 느낀 대로 말해 줘.

{save}
"""
PAIRS = {  # 순서 때문에 생기는 차이를 줄이려고 앞뒤를 바꿔 한 번씩 묻는다
    "05-ab": ("05", "t8", "t9"), "05-ba": ("05", "t9", "t8"),
    "06-ab": ("06", "t10", "t11"), "06-ba": ("06", "t11", "t10"),
}


def compare():
    for name, (exp, a, b) in PAIRS.items():
        folder = HERE if exp == "06" else HERE.parent / "05-director-lets-go"
        exp05.exp03.HERE = folder
        shown = [exp05.exp03.performed(t, len(exp05.LINES) + 1) for t in (a, b)]
        exp05.exp03.HERE = HERE
        exp05.exp03.write_prompt(f"compare-{name}", COMPARE.format(
            a=shown[0], b=shown[1], save=exp05.save_line(
                f"compare-{name}", '{"다른가": "...", "첫 번째 민호": "...", "두 번째 민호": "..."}')))


def compared():
    out = {name: {"첫 번째": a, "두 번째": b, **exp05.raw(f"compare-{name}")} for name, (_, a, b) in PAIRS.items()}
    exp05.exp04.write_log("compare", out)
    print(json.dumps(out, ensure_ascii=False, indent=1))


def ng(take, n, word, cover=False):
    """cover면 배우가 앞일을 의식하지 않게 대본의 뒷장을 치운다."""
    write, load = exp05.exp04.write_log, exp05.exp03.load
    bad = load(take)[n - 1]
    write("ng", load("ng") + [{"테이크": take, "번호": n, "감독의 말": word, "대본 덮기": cover, **bad}])
    for t in exp05.CAST:  # 두 테이크 모두 n번 앞으로 되감는다. NG가 아닌 테이크의 답은 raw에 남아 있다
        write(t, load(t)[: n - 1])
    p = HERE / "prompts" / f"{take}-{n:02d}.txt"
    said = f"방금 이렇게 했다.\n\"{bad['대사']}\" — {bad['행동']}\n\n감독이 컷을 하고 말했다.\n\"{word}\"\n\n이제 다시 네 차례다."
    text = p.read_text()
    if cover:
        lines = exp05.SCRIPT.split("\n")
        text = text.replace(exp05.SCRIPT, "\n".join(lines[:n]) + "\n(뒷장은 덮어 두었다)")
    if "이제 네 차례다." in text:
        text = text.replace("이제 네 차례다.", said)
    else:  # 이미 한 번 다시 찍은 대사면 지난 NG를 새 NG로 바꾼다
        head, _, rest = text.partition("방금 이렇게 했다.")
        text = head + said + rest.partition("이제 다시 네 차례다.")[2]
    p.write_text(text)
    (HERE / "raw" / f"{take}-{n:02d}.json").unlink()
    print(p)


if __name__ == "__main__":
    if sys.argv[1] == "ng":
        ng(sys.argv[2], int(sys.argv[3]), sys.argv[4], "덮기" in sys.argv[5:])
        sys.exit()
    cmd, args = sys.argv[1], [int(a) for a in sys.argv[2:]]
    {"step": step, "viewer": exp05.viewer, "done": exp05.done, "compare": compare, "compared": compared}[cmd](*args)
