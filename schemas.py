"""코디네이터, 워커, 종합이 주고받는 형식."""
from typing import Literal

from pydantic import BaseModel, Field

Role = Literal["맛집", "카페·디저트", "관광", "쇼핑", "야경", "온천"]


class Task(BaseModel):
    role: Role
    instruction: str = Field(description="이 담당이 무엇을 몇 곳 찾아야 하는지")


class Plan(BaseModel):
    tasks: list[Task]


class Candidate(BaseModel):
    name: str
    lat: float | None = Field(None, description="find_coords 로 확인한 값. 못 찾으면 비움")
    lng: float | None = None
    cost_jpy: int = Field(0, description="1인 예상 비용(엔)")
    opening_hours: str = Field("", description="검색으로 확인한 영업시간. 예 11:00-22:00. 모르면 빈 문자열")
    closed_days: str = Field("", description="정기휴무일. 모르면 빈 문자열")
    reservation_needed: bool = False
    reason: str = Field(description="추천 이유 한두 문장")
    source_url: str = Field(description="web_search 결과에 실제로 나온 주소")


class WorkerOutput(BaseModel):
    candidates: list[Candidate]
    not_found: str = Field("", description="찾지 못했거나 확인하지 못한 점")


class Stop(BaseModel):
    name: str = Field(description="후보 목록에 있는 이름 그대로")
    start: str = Field(description="HH:MM")
    end: str = Field(description="HH:MM")


class DayPlan(BaseModel):
    day: int
    title: str
    stops: list[Stop]


class Itinerary(BaseModel):
    days: list[DayPlan]
