"""팀과 단일 에이전트를 같은 입력으로 비교한다.

python compare.py            입력 A, B, C 를 2번씩 (이미 있는 결과는 건너뜀)
python compare.py A 1        입력 A 를 1번
"""
import json
import sys
import time
from pathlib import Path

from baseline import run_single
from graph import COORDS_LIMIT, build_graph, load_input

RUNS = Path(__file__).parent / "output" / "runs"


def run_team(request: dict) -> dict:
    started = time.time()
    try:
        state = build_graph().invoke({"request": request, "results": [], "calls": []})
    except Exception as exc:
        return {"error": f"{type(exc).__name__}: {exc}"[:300], "total_seconds": round(time.time() - started, 1)}
    state["total_seconds"] = round(time.time() - started, 1)
    state["tokens"] = sum(r["tokens"] for r in state["results"]) + sum(c["tokens"] for c in state["calls"])
    state["searches"] = sum(r["searches"] for r in state["results"])
    state["coord_lookups"] = sum(r["coord_lookups"] for r in state["results"])
    state["error"] = "; ".join(r["error"] for r in state["results"] if r["error"])
    return state


def cached(path: Path, make) -> dict:
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    time.sleep(60)  # 앞 실행의 분당 사용량이 풀린 뒤에 시작한다
    result = make()
    if result.get("itinerary"):  # 실패한 실행은 저장하지 않아 다시 돌릴 수 있게 한다
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    return result


def metrics(run: dict) -> dict:
    days = run.get("itinerary") or []
    stops = [s for d in days for s in d["stops"]]
    last = (run.get("reviews") or [{"issues": []}])[-1]
    return {
        "남은 위반": len(last["issues"]) if days else "실패",
        "하루 장소 수": round(len(stops) / len(days), 1) if days else 0,
        "영업시간 확인 비율": f"{sum(bool(s.get('opening_hours')) for s in stops) / len(stops):.0%}" if stops else "-",
        "검색": run.get("searches", 0),
        "토큰": run.get("tokens", 0),
        "초": run.get("total_seconds", 0),
    }


def table() -> str:
    rows = []
    for path in sorted(RUNS.glob("*.json")):
        system, input_id, number = path.stem.split("-")
        rows.append((input_id, number, "팀" if system == "team" else "단일",
                     metrics(json.loads(path.read_text(encoding="utf-8")))))
    if not rows:
        return "결과 없음"
    keys = list(rows[0][3])
    lines = ["| 입력 | 회차 | 방식 | " + " | ".join(keys) + " |", "|" + "---|" * (3 + len(keys))]
    lines += [f"| {i} | {n} | {s} | " + " | ".join(str(m[k]) for k in keys) + " |" for i, n, s, m in sorted(rows, key=lambda r: r[:3])]
    return "\n".join(lines)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    ids = [sys.argv[1]] if len(sys.argv) > 1 else ["A", "B", "C"]
    repeats = int(sys.argv[2]) if len(sys.argv) > 2 else 2
    for input_id in ids:
        for n in range(1, repeats + 1):
            request = load_input(input_id)
            team = cached(RUNS / f"team-{input_id}-{n}.json", lambda: run_team(request))
            print(f"팀 {input_id}-{n}: {metrics(team)} {team.get('error', '')[:150]}", flush=True)
            if not team.get("itinerary"):
                continue
            single = cached(RUNS / f"single-{input_id}-{n}.json", lambda: run_single(
                request, team["searches"], max(team["coord_lookups"], COORDS_LIMIT)))
            print(f"단일 {input_id}-{n}: {metrics(single)} {single.get('error', '')[:150]}", flush=True)
    (RUNS.parent / "compare.md").write_text(table() + "\n", encoding="utf-8")
    print(table())
