"""데모 화면이 부르는 서버. 팀의 진행 상황을 한 줄에 JSON 하나씩 보낸다.

실행: uvicorn app:app --port 8000
/replay/{이름} 은 저장해 둔 실행을 다시 보여 준다(AI 를 호출하지 않는다).
"""
import json
import os
import re
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from graph import build_graph

ROOT = Path(__file__).parent
CATEGORY = {"맛집": "food", "카페·디저트": "cafe", "관광": "tourism", "쇼핑": "shopping", "야경": "tourism", "온천": "onsen"}
PER_IP_PER_HOUR = int(os.getenv("PER_IP_PER_HOUR", "3"))
PER_DAY = int(os.getenv("PER_DAY", "30"))
# 배포 환경은 한 요청이 300초를 넘기면 끊겨서 긴 일정을 막아 둔다
MAX_TRIP_DAYS = int(os.getenv("MAX_TRIP_DAYS", "3" if os.getenv("VERCEL") else "5"))

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:3210").split(","),
                   allow_methods=["GET", "POST"], allow_headers=["Content-Type"])
_by_ip: dict[str, deque] = defaultdict(deque)
_all: deque = deque()


class TripRequest(BaseModel):
    days: int = Field(ge=1, le=5)
    startDate: str = "2027-03-15"
    travelers: int = Field(2, ge=1, le=10)
    budget: str = Field("상관없음", max_length=20)
    interests: list[str] = Field(default_factory=list, max_length=10)
    foodStyle: list[str] = Field(default_factory=list, max_length=10)
    onsenIncluded: bool = False
    customRequest: str = Field("", max_length=300)
    savedPlaces: list[dict] = Field(default_factory=list, max_length=20)


def limit_use(ip: str) -> None:
    """다른 사람이 써도 내 API 사용량이 한없이 나가지 않게 한다."""
    now = time.time()
    for queue, window in ((_by_ip[ip], 3600), (_all, 86400)):
        while queue and now - queue[0] > window:
            queue.popleft()
    if len(_by_ip[ip]) >= PER_IP_PER_HOUR or len(_all) >= PER_DAY:
        raise HTTPException(429, "지금은 일정 만들기 사용 횟수를 다 썼어요. 잠시 뒤에 다시 시도해 주세요.")
    _by_ip[ip].append(now)
    _all.append(now)


def places_of(itinerary: list[dict]) -> list[dict]:
    days = []
    for day in itinerary:
        places = []
        for s in day["stops"]:
            cost = s.get("cost_jpy") or 0
            places.append({
                "name": s["name"], "lat": s.get("lat"), "lng": s.get("lng"),
                "category": CATEGORY.get(s.get("role"), "tourism"),
                "timeSlot": f"{s['start']}~{s['end']}",
                "description": s.get("reason", ""),
                "costJpy": cost, "estimatedCost": f"{cost:,}엔" if cost else "무료/미정",
                "source": s.get("source_url", ""), "openingHours": s.get("opening_hours", ""),
                "closedDays": s.get("closed_days", ""), "reservationNeeded": s.get("reservation_needed", False),
            })
        days.append({"day": day["day"], "title": day.get("title", ""), "places": places})
    return days


def line(kind: str, **data) -> str:
    return json.dumps({"type": kind, **data}, ensure_ascii=False) + "\n"


def events(node: str, update: dict):
    if node == "plan":
        yield line("plan", tasks=update["tasks"], log=update["calls"][0])
    elif node == "worker":
        for record in update["results"]:
            yield line("worker", result={k: v for k, v in record.items() if k != "seen_urls"})
    elif node == "synthesize":
        yield line("synthesize", log=update["calls"][0])
    elif node == "review":
        yield line("review", review=update["reviews"][0])


@app.post("/plan")
def plan(trip: TripRequest, request: Request):
    if trip.days > MAX_TRIP_DAYS:
        raise HTTPException(400, f"지금은 {MAX_TRIP_DAYS}일 일정까지만 만들 수 있어요. 일수를 줄여 주세요.")
    limit_use((request.headers.get("x-forwarded-for") or request.client.host).split(",")[0])

    def stream():
        started, itinerary = time.time(), []
        yield line("start", at=started)
        try:
            state = {"request": trip.model_dump(), "results": [], "calls": []}
            for chunk in build_graph().stream(state, stream_mode="updates"):
                for node, update in chunk.items():
                    itinerary = update.get("itinerary", itinerary)
                    yield from events(node, update)
            yield line("done", itinerary=places_of(itinerary), totalDurationMs=int((time.time() - started) * 1000))
        except Exception as error:
            print(f"plan 실패: {type(error).__name__}: {error}", flush=True)  # 자세한 내용은 서버에만 남긴다
            busy = "RESOURCE_EXHAUSTED" in str(error) or "429" in str(error)
            yield line("error", message="AI 사용량 제한에 걸렸어요. 1분 뒤 다시 시도해 주세요." if busy
                       else "일정을 만들지 못했어요. 다시 시도해 주세요.")

    return StreamingResponse(stream(), media_type="application/x-ndjson")


@app.get("/replay/{name}")
def replay(name: str):
    if not re.fullmatch(r"(runs(-v1)?/)?[\w-]+", name.replace("~", "/")):
        raise HTTPException(404)
    path = ROOT / "output" / f"{name.replace('~', '/')}.json"
    if not path.is_file():
        raise HTTPException(404, "저장된 실행이 없어요.")
    saved = json.loads(path.read_text(encoding="utf-8"))

    def stream():
        yield line("start", at=min(r["started"] for r in saved["results"]))
        yield line("plan", tasks=saved["tasks"], log=saved["calls"][0])
        for record in sorted(saved["results"], key=lambda r: r["ended"]):
            time.sleep(0.6)
            yield from events("worker", {"results": [record]})
        for entry in saved.get("reviews", []):
            time.sleep(0.6)
            yield line("review", review=entry)
        yield line("done", itinerary=places_of(saved["itinerary"]),
                   totalDurationMs=int(saved.get("total_seconds", 0) * 1000))

    return StreamingResponse(stream(), media_type="application/x-ndjson")
