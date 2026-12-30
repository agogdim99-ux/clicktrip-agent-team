"""비교 대상: 에이전트 하나가 장소 검색부터 일정 배치까지 한다.

팀과 같은 모델, 같은 도구, 팀이 그 입력에서 실제로 쓴 만큼의 검색 횟수를 준다.
코드 점검과 '한 번 다시 하기'도 똑같이 준다. 다른 것은 일을 나누지 않는다는 점뿐이다.
"""
import json
import time

from langchain.agents import create_agent
from langchain.agents.middleware import ToolCallLimitMiddleware
from langchain.agents.structured_output import ToolStrategy
from pydantic import BaseModel

from checks import DAILY_LIMIT_JPY, MAX_MEALS_PER_DAY, review, valid_candidates
from graph import default_models, tokens_of
from schemas import Candidate, DayPlan, Role
from tools import make_tools


class SingleCandidate(Candidate):
    role: Role  # 점검(식사 횟수, 예산)에 필요한 분류. 팀에서는 담당이 정해 준다


class SingleOutput(BaseModel):
    candidates: list[SingleCandidate]
    days: list[DayPlan]


def run_single(request: dict, search_budget: int, coords_budget: int, model=None, tool_factory=make_tools) -> dict:
    model = model or default_models()["worker"]
    started = time.time()
    seen_urls: set[str] = set()
    used = {"web_search": 0, "find_coords": 0}
    budget = {"web_search": search_budget, "find_coords": coords_budget}
    prompt = f"""당신은 후쿠오카 여행 일정을 혼자 짜는 에이전트입니다.
여행 조건: {json.dumps(request, ensure_ascii=False)}
장소 후보를 직접 찾고(candidates), 그 후보로 {request['days']}일 일정(days)을 만드세요.

규칙:
- web_search 는 {search_budget}번, find_coords 는 {coords_budget}번까지입니다.
- 좌표는 find_coords 로 확인하고, 못 찾으면 비워 두세요. 지어내지 마세요.
- source_url 은 검색 결과에 실제로 나온 주소만 씁니다.
- 영업시간과 휴무일은 확인한 것만 적습니다.
- 일정에는 candidates 의 장소만, 이름을 글자 그대로 씁니다.
- 같은 장소는 한 번만 넣습니다. 좌표가 가까운 곳끼리 같은 날에 묶습니다.
- 일정끼리 시간이 겹치지 않게 하고, 영업시간 안에 배치합니다.
- 점심은 11~15시, 저녁은 17~22시에 둡니다. 식당은 하루 {MAX_MEALS_PER_DAY}번까지입니다.
- 2일 이상이면 첫날은 12시 이후에 시작하고 마지막 날은 12시 전에 끝냅니다.
- 온천(유후인·벳부)은 onsenIncluded 일 때만, 첫날과 마지막 날을 피해 하루에 모읍니다.
- 하루 현지 지출(쇼핑 제외) 상한: {DAILY_LIMIT_JPY.get(request.get('budget', ''), '없음')}"""

    messages = [{"role": "user", "content": prompt}]
    reviews, tokens, counted = [], 0, 0
    itinerary, error = [], ""
    for attempt in range(2):
        tools = [t for t in tool_factory(seen_urls) if budget[t.name] - used[t.name] > 0]
        try:
            agent = create_agent(
                model, tools=tools, response_format=ToolStrategy(SingleOutput),
                middleware=[ToolCallLimitMiddleware(tool_name=t.name, run_limit=budget[t.name] - used[t.name],
                                                    exit_behavior="continue") for t in tools],
            )
            state = agent.invoke({"messages": messages}, {"recursion_limit": 250})
            output: SingleOutput = state["structured_response"]
        except Exception as exc:
            error = f"{type(exc).__name__}: {exc}"[:300]
            break
        messages = state["messages"]
        new, counted = messages[counted:], len(messages)
        tokens += tokens_of(new)
        for m in new:
            if m.type == "tool" and m.status != "error" and m.name in used:
                used[m.name] += 1

        found = [c.model_dump() for c in output.candidates]
        # valid_candidates 는 담당별 결과를 받으므로 분류별로 묶어 넘긴다
        candidates, _ = valid_candidates([
            {"role": role, "seen_urls": sorted(seen_urls), "candidates": [c for c in found if c["role"] == role]}
            for role in {c["role"] for c in found}])
        itinerary = [{"day": d.day, "title": d.title, "stops": [
            {**candidates.get(s.name, {}), **s.model_dump(), "in_candidates": s.name in candidates}
            for s in d.stops]} for d in output.days]
        issues = review(request, itinerary, candidates)
        reviews.append({"issues": issues, "candidates_found": len(found), "candidates_valid": len(candidates)})
        if not issues or attempt == 1:
            break
        messages = messages + [{"role": "user", "content": "점검에서 걸린 문제를 고쳐 다시 내세요: " + "; ".join(
            f"{i['day']}일차 {i['kind']} ({i['detail']})" for i in issues)}]

    for day in itinerary:
        day["stops"] = [s for s in day["stops"] if s["in_candidates"]]
    return {"request": request, "itinerary": itinerary, "reviews": reviews, "tokens": tokens,
            "searches": used["web_search"], "coord_lookups": used["find_coords"], "error": error,
            "total_seconds": round(time.time() - started, 1)}
