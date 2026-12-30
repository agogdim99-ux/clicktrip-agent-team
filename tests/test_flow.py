"""API 키 없이 가짜 모델로 그래프 흐름과 상한을 확인한다. 실행: python tests/test_flow.py"""
import sys, time, itertools
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.stdout.reconfigure(encoding="utf-8")

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.runnables import RunnableLambda
from langchain_core.tools import tool

import graph
from schemas import Itinerary, Plan

ids = itertools.count()
executed = []


class FakeModel(BaseChatModel):
    @property
    def _llm_type(self):
        return "fake"

    def bind_tools(self, tools, **kwargs):
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        time.sleep(0.2)
        role = messages[0].content.split("'")[1]
        if role == "쇼핑":
            raise RuntimeError("일부러 낸 오류")
        asked = sum(1 for m in messages if m.type == "tool")
        if asked < 6:  # 상한 4번을 넘겨 6번 부르려고 한다
            call = {"name": "web_search", "args": {"query": "q"}}
        else:
            call = {"name": "WorkerOutput", "args": {"candidates": [
                {"name": f"{role}-가게", "reason": "r", "source_url": "https://example.com"}]}}
        message = AIMessage(content="", tool_calls=[{**call, "id": str(next(ids))}])
        return ChatResult(generations=[ChatGeneration(message=message)])

    def with_structured_output(self, schema, include_raw=False, **kwargs):
        def answer(prompt):
            if schema is Plan:
                parsed = Plan(tasks=[{"role": r, "instruction": "i"} for r in ["맛집", "관광", "쇼핑", "온천", "맛집"]])
            else:
                parsed = Itinerary(days=[{"day": 1, "title": "t", "stops": [
                    {"name": "맛집-가게", "start": "12:00", "end": "13:00"},
                    {"name": "없는 곳", "start": "14:00", "end": "15:00"}]}])
            return {"raw": AIMessage(content=""), "parsed": parsed, "parsing_error": None}
        return RunnableLambda(answer)


def fake_tools(seen):
    @tool
    def web_search(query: str) -> str:
        """검색"""
        executed.append(query)
        seen.add("https://example.com")
        return "ok"

    @tool
    def find_coords(place_name: str) -> str:
        """좌표"""
        return "ok"

    return [web_search, find_coords]


model = FakeModel()
app = graph.build_graph({"coordinator": model, "worker": model, "synthesizer": model}, fake_tools)
state = app.invoke({"request": {"days": 1, "onsenIncluded": False}, "results": [], "calls": []})
results = {r["role"]: r for r in state["results"] if r["round"] == 1}

assert set(results) == {"맛집", "관광", "쇼핑"}, "중복 담당과 온천은 빠져야 한다"
assert results["맛집"]["searches"] == graph.SEARCH_LIMIT == results["관광"]["searches"]
assert len(executed) == graph.SEARCH_LIMIT * (2 + len(state["redone"])), "상한을 넘는 검색은 실행되지 않아야 한다"
assert results["쇼핑"]["error"] and results["맛집"]["candidates"], "한 워커가 실패해도 나머지는 남는다"
a, b = results["맛집"], results["관광"]
assert a["started"] < b["ended"] and b["started"] < a["ended"], "워커는 동시에 실행되어야 한다"
assert [s["name"] for s in state["itinerary"][0]["stops"]] == ["맛집-가게"], "마지막에는 후보 밖 장소가 빠진다"
assert state["reviews"][0]["issues"] and state["synth_retries"] == 1, "종합은 한 번만 다시 한다"
assert len(state["redone"]) == len(set(state["redone"])), "담당마다 한 번만 다시 맡긴다"
print("통과: 담당 선택, 검색 상한, 동시 실행, 워커 실패 격리, 후보 밖 장소 제거, 다시 맡기기 상한")
