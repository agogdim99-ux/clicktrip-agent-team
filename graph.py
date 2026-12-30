"""후쿠오카 일정 에이전트 팀: 기획 → 워커(동시 실행) → 종합 → 점검.

실행: python graph.py A        (data/inputs.json 의 입력 하나)
점검에서 걸리면 후보 문제는 워커에게, 배치 문제는 종합에게 한 번씩만 다시 맡긴다.
"""
import json
import operator
import os
import sys
import time
from pathlib import Path
from typing import Annotated, TypedDict

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.agents.middleware import ToolCallLimitMiddleware
from langchain.agents.structured_output import ToolStrategy
from langchain_core.rate_limiters import InMemoryRateLimiter
from langgraph.graph import END, START, StateGraph
from langgraph.types import Send

from checks import DAILY_LIMIT_JPY, MAX_MEALS_PER_DAY, review, roles_to_redo, valid_candidates
from schemas import Itinerary, Plan, WorkerOutput
from tools import make_tools

ROOT = Path(__file__).parent
load_dotenv(ROOT / ".env")

SEARCH_LIMIT = 4
COORDS_LIMIT = 12
# 4일 이상은 배포 서버의 300초 제한에 맞추려고 검색을 줄이고 다시 맡기지 않는다
LONG_TRIP_DAYS = 4
LONG_SEARCH_LIMIT, LONG_COORDS_LIMIT = 2, 8
MAX_WORKERS = 6
MAX_CANDIDATES = 12
MAX_SYNTH_RETRIES = 1


class State(TypedDict, total=False):
    request: dict
    tasks: list[dict]
    results: Annotated[list[dict], operator.add]  # 워커 결과를 이어 붙인다
    itinerary: list[dict]
    calls: Annotated[list[dict], operator.add]  # 코디네이터와 종합의 토큰, 시간
    reviews: Annotated[list[dict], operator.add]  # 점검마다 찾은 문제와 다시 맡긴 곳
    redone: Annotated[list[str], operator.add]  # 다시 맡긴 담당 (담당마다 한 번)
    synth_retries: int
    feedback: str
    next_step: dict


def default_models() -> dict:
    from langchain_google_genai import ChatGoogleGenerativeAI

    # 워커가 동시에 부르면 분당 호출 제한에 걸리므로 호출 간격을 함께 조절한다
    limiter = InMemoryRateLimiter(requests_per_second=float(os.getenv("GEMINI_RPM", "12")) / 60,
                                  check_every_n_seconds=0.2, max_bucket_size=4)

    def make(env_name: str):
        return ChatGoogleGenerativeAI(
            model=os.getenv(env_name, "gemini-3.5-flash-lite"), timeout=90, max_retries=6,
            rate_limiter=limiter,
        )

    return {
        "coordinator": make("COORDINATOR_MODEL"),
        "worker": make("WORKER_MODEL"),
        "synthesizer": make("COORDINATOR_MODEL"),
    }


def tokens_of(messages) -> int:
    return sum((getattr(m, "usage_metadata", None) or {}).get("total_tokens", 0) for m in messages)


def ask(model, schema, prompt: str, name: str):
    """도구 없이 구조화 출력을 한 번 받는다."""
    started = time.time()
    reply = model.with_structured_output(schema, include_raw=True).invoke(prompt)
    if reply["parsed"] is None:
        raise RuntimeError(f"{name} 단계의 응답을 읽지 못했습니다: {reply.get('parsing_error')}")
    log = {"node": name, "tokens": tokens_of([reply["raw"]]), "seconds": round(time.time() - started, 1)}
    return reply["parsed"], log


def build_graph(models: dict | None = None, tool_factory=make_tools):
    models = models or default_models()

    def plan(state: State):
        request = state["request"]
        prompt = f"""당신은 후쿠오카 여행 일정 팀의 코디네이터입니다.
아래 여행 조건에 꼭 필요한 담당만 고르고, 담당마다 지시를 쓰세요.

- 담당은 맛집, 카페·디저트, 관광, 쇼핑, 야경, 온천 중에서 고릅니다.
- 관심사와 요청에 없는 담당은 넣지 않습니다. 작은 여행은 담당 1~2명이면 충분합니다.
- 2일 이상이면 카페·디저트 담당을 넣을 수 있습니다.
- 온천 담당은 onsenIncluded 가 true 일 때만 넣습니다.
- 지시에는 찾을 후보 수(최대 {MAX_CANDIDATES}곳)를 일수에 맞게 적습니다.

여행 조건: {json.dumps(request, ensure_ascii=False)}"""
        result, log = ask(models["coordinator"], Plan, prompt, "plan")
        tasks = {}
        for task in result.tasks:
            if task.role == "온천" and not request.get("onsenIncluded"):
                continue
            tasks.setdefault(task.role, task.model_dump())  # 같은 담당은 한 번만
        return {"tasks": list(tasks.values())[:MAX_WORKERS], "calls": [log]}

    def dispatch(state: State):
        roles = [t["role"] for t in state["tasks"]]
        return [
            Send("worker", {"task": task, "request": state["request"],
                            "others": [r for r in roles if r != task["role"]]})
            for task in state["tasks"]
        ] or "synthesize"

    def worker(payload: dict):
        task, request = payload["task"], payload["request"]
        seen_urls: set[str] = set()
        record = {"role": task["role"], "instruction": task["instruction"], "started": time.time(),
                  "round": 2 if payload.get("feedback") else 1, "feedback": payload.get("feedback", "")}
        saved = [p for p in request.get("savedPlaces", [])]
        prompt = f"""당신은 후쿠오카 여행 팀의 '{task['role']}' 담당입니다.
지시: {task['instruction']}
여행 조건: {json.dumps({k: v for k, v in request.items() if k != 'savedPlaces'}, ensure_ascii=False)}
저장한 장소(당신 분야만 우선 반영): {json.dumps(saved, ensure_ascii=False)}
다른 담당: {', '.join(payload['others']) or '없음'} (그 분야는 찾지 마세요)

규칙:
- web_search 는 {LONG_SEARCH_LIMIT if request['days'] >= LONG_TRIP_DAYS else SEARCH_LIMIT}번까지입니다. 한 번에 여러 곳을 확인할 수 있게 검색어를 쓰세요.
- 좌표는 find_coords 로 확인하고, 못 찾으면 비워 두세요. 지어내지 마세요.
- source_url 은 검색 결과에 실제로 나온 주소만 씁니다.
- 영업시간과 휴무일은 확인한 것만 적습니다.
- 후보는 {MAX_CANDIDATES}곳 이하입니다."""
        if payload.get("feedback"):
            prompt += f"\n\n지난 결과의 문제: {payload['feedback']}"
        try:
            agent = create_agent(
                models["worker"],
                tools=tool_factory(seen_urls),
                middleware=[
                    ToolCallLimitMiddleware(tool_name="web_search", run_limit=LONG_SEARCH_LIMIT if request["days"] >= LONG_TRIP_DAYS else SEARCH_LIMIT, exit_behavior="continue"),
                    ToolCallLimitMiddleware(tool_name="find_coords", run_limit=LONG_COORDS_LIMIT if request["days"] >= LONG_TRIP_DAYS else COORDS_LIMIT, exit_behavior="continue"),
                ],
                response_format=ToolStrategy(WorkerOutput),
            )
            state = agent.invoke({"messages": [{"role": "user", "content": prompt}]},
                                 {"recursion_limit": 60})
            output: WorkerOutput = state["structured_response"]
            used = [m for m in state["messages"] if m.type == "tool" and m.status != "error"]
            record.update(
                candidates=[c.model_dump() for c in output.candidates[:MAX_CANDIDATES]],
                not_found=output.not_found,
                searches=sum(m.name == "web_search" for m in used),
                coord_lookups=sum(m.name == "find_coords" for m in used),
                tokens=tokens_of(state["messages"]),
                error="",
            )
        except Exception as error:  # 워커 하나가 실패해도 나머지 결과는 쓴다
            record.update(candidates=[], not_found="", searches=0, coord_lookups=0, tokens=0,
                          error=f"{type(error).__name__}: {error}"[:300])
        record["ended"] = time.time()
        record["seen_urls"] = sorted(seen_urls)
        return {"results": [record]}

    def synthesize(state: State):
        request = state["request"]
        candidates, _ = valid_candidates(state.get("results", []))
        if not candidates:
            errors = "; ".join(r["error"] for r in state.get("results", []) if r["error"])
            raise RuntimeError(f"후보가 하나도 없습니다. {errors}")
        prompt = f"""당신은 후쿠오카 여행 팀의 코디네이터입니다. 담당들이 찾은 후보로 {request['days']}일 일정을 만드세요.

- 후보 목록에 있는 장소만, 이름을 글자 그대로 씁니다.
- 같은 장소는 한 번만 넣습니다. 좌표가 가까운 곳끼리 같은 날에 묶습니다.
- 일정끼리 시간이 겹치지 않게 하고, 영업시간 안에 배치합니다.
- 점심은 11~15시, 저녁은 17~22시에 둡니다.
- 2일 이상이면 첫날은 12시 이후에 시작하고 마지막 날은 12시 전에 끝냅니다.
- 온천(유후인·벳부)은 첫날과 마지막 날을 피해 하루에 모읍니다.
- 맛집은 하루 {MAX_MEALS_PER_DAY}번까지입니다.
- 하루 현지 지출(쇼핑 제외) 상한: {DAILY_LIMIT_JPY.get(request.get('budget', ''), '없음')}

여행 조건: {json.dumps(request, ensure_ascii=False)}
후보: {json.dumps(list(candidates.values()), ensure_ascii=False)}"""
        if state.get("feedback"):
            prompt += (f"\n\n지난 일정: {json.dumps(state['itinerary'], ensure_ascii=False)}"
                       f"\n점검에서 걸린 문제를 고치세요: {state['feedback']}")
        result, log = ask(models["synthesizer"], Itinerary, prompt, "synthesize")
        days = []
        for day in result.days:
            stops = []
            for stop in day.stops:
                info = candidates.get(stop.name)
                # 장소 정보는 워커 결과에서 그대로 가져와 종합 단계가 바꾸지 못하게 한다
                stops.append({**(info or {}), **stop.model_dump(), "in_candidates": info is not None})
            days.append({"day": day.day, "title": day.title, "stops": stops})
        return {"itinerary": days, "calls": [log]}

    def check(state: State):
        request, itinerary = state["request"], state["itinerary"]
        candidates, rejected = valid_candidates(state["results"])
        issues = review(request, itinerary, candidates)
        redone = set(state.get("redone", []))
        roles = {r: why for r, why in roles_to_redo(request, issues, candidates, rejected).items()
                 if r not in redone and any(t["role"] == r for t in state["tasks"])}
        retries = state.get("synth_retries", 0)
        if request["days"] >= LONG_TRIP_DAYS:
            roles, retries = {}, MAX_SYNTH_RETRIES
        entry = {"issues": issues, "redo_workers": roles, "redo_synthesize": False,
                 "rejected": {r: sorted(n) for r, n in rejected.items()}}
        update = {"reviews": [entry], "itinerary": itinerary, "next_step": {},
                  "feedback": "; ".join(f"{i['day']}일차 {i['kind']} ({i['detail']})" for i in issues)}
        if roles:
            update.update(redone=list(roles), next_step={"workers": roles})
        elif issues and retries < MAX_SYNTH_RETRIES:
            entry["redo_synthesize"] = True
            update.update(synth_retries=retries + 1, next_step={"synthesize": True})
        else:  # 더 고치지 않는다. 지어낸 장소만 빼고 남은 문제는 그대로 보여 준다
            for day in itinerary:
                day["stops"] = [s for s in day["stops"] if s["in_candidates"]]
        return update

    def after_check(state: State):
        step = state.get("next_step") or {}
        if step.get("synthesize"):
            return "synthesize"
        if "workers" not in step:
            return END
        roles = [t["role"] for t in state["tasks"]]
        return [
            Send("worker", {"task": task, "request": state["request"], "feedback": step["workers"][task["role"]],
                            "others": [r for r in roles if r != task["role"]]})
            for task in state["tasks"] if task["role"] in step["workers"]
        ]

    builder = StateGraph(State)
    builder.add_node("plan", plan)
    builder.add_node("worker", worker)
    builder.add_node("synthesize", synthesize)
    builder.add_edge(START, "plan")
    builder.add_conditional_edges("plan", dispatch, ["worker", "synthesize"])
    builder.add_edge("worker", "synthesize")
    builder.add_node("review", check)
    builder.add_edge("synthesize", "review")
    builder.add_conditional_edges("review", after_check, ["worker", "synthesize", END])
    return builder.compile()


def load_input(input_id: str) -> dict:
    inputs = json.loads((ROOT / "data" / "inputs.json").read_text(encoding="utf-8"))
    request = next(i for i in inputs if i["id"] == input_id)
    return {k: v for k, v in request.items() if k not in ("id", "humanSplit")}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    input_id = sys.argv[1] if len(sys.argv) > 1 else "A"
    missing = [k for k in ("GEMINI_API_KEY", "TAVILY_API_KEY") if not os.getenv(k)]
    if missing:
        sys.exit(f".env 파일에 {', '.join(missing)} 값이 필요합니다.")
    started = time.time()
    state = build_graph().invoke({"request": load_input(input_id), "results": [], "calls": []})
    state["total_seconds"] = round(time.time() - started, 1)
    out = ROOT / "output" / f"team-{input_id}.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    for r in state["results"]:
        print(f"[{r['role']}] 후보 {len(r['candidates'])} / 검색 {r['searches']} / {r['ended'] - r['started']:.0f}초 {r['error']}")
    for day in state["itinerary"]:
        print(f"DAY {day['day']} {day['title']}: " + " → ".join(s["name"] for s in day["stops"]))
    for i, entry in enumerate(state["reviews"], 1):
        found = ", ".join(f"{x['day']}일차 {x['kind']}" for x in entry["issues"]) or "문제 없음"
        again = list(entry["redo_workers"]) + (["종합"] if entry["redo_synthesize"] else [])
        print(f"점검 {i}: {found} | 다시 맡김: {', '.join(again) or '없음'}")
    print(f"저장: {out}")
