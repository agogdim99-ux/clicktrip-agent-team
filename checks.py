"""일정 점검 규칙. LLM 없이 코드로만 계산한다."""
import math
import re
from datetime import date, timedelta

DAILY_LIMIT_JPY = {"50만 원 이하": 8000, "50~80만 원": 12000, "80~120만 원": 18000}
TRAVEL_LIMIT_MIN, ONSEN_TRAVEL_LIMIT_MIN = 120, 300
MAX_MEALS_PER_DAY = 3
DUPLICATE_METERS = 30
WEEKDAYS = "월화수목금토일"


def url_key(url: str) -> str:
    return re.sub(r"^https?://(www\.)?", "", url.split("#")[0]).rstrip("/")


def drop_bad_coords(candidate: dict) -> dict:
    """후쿠오카·유후인·벳부 범위를 벗어난 좌표(0,0 등)는 모르는 것으로 본다."""
    lat, lng = candidate.get("lat"), candidate.get("lng")
    if lat is not None and lng is not None and 33 < lat < 34 and 130 < lng < 132:
        return candidate
    return {**candidate, "lat": None, "lng": None}


def valid_candidates(results: list[dict]) -> tuple[dict, dict]:
    """모든 라운드의 후보를 모은다. 검색에서 본 적 없는 출처의 후보는 제외한다."""
    valid, rejected = {}, {}
    for result in results:
        seen = {url_key(u) for u in result.get("seen_urls", [])}
        for candidate in result["candidates"]:
            candidate = drop_bad_coords(candidate)
            if url_key(candidate["source_url"]) in seen:
                valid[candidate["name"]] = {**candidate, "role": result["role"]}
            else:
                rejected.setdefault(result["role"], set()).add(candidate["name"])
    for names in rejected.values():
        names.difference_update(valid)
    return valid, {role: names for role, names in rejected.items() if names}


def minutes(clock: str) -> int:
    hour, minute = clock.split(":")
    return int(hour) * 60 + int(minute)


def meters(a: dict, b: dict) -> float | None:
    if None in (a.get("lat"), a.get("lng"), b.get("lat"), b.get("lng")):
        return None
    lat1, lat2 = math.radians(a["lat"]), math.radians(b["lat"])
    dlat, dlng = lat2 - lat1, math.radians(b["lng"] - a["lng"])
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def travel_minutes(distance_m: float) -> float:
    km = distance_m * 1.3 / 1000  # 직선거리의 1.3배를 길 거리로 본다
    return km / 4 * 60 if km < 1.5 else km / 20 * 60 + 10


def open_during(hours: str, start: str, end: str) -> bool | None:
    """영업시간 안이면 True, 밖이면 False, 읽을 수 없으면 None."""
    ranges = re.findall(r"(\d{1,2}:\d{2})\s*[-~–〜]\s*(\d{1,2}:\d{2})", hours or "")
    if not ranges:
        return None
    for opens, closes in ranges:
        o, c, s, e = minutes(opens), minutes(closes), minutes(start), minutes(end)
        if c <= o:
            c += 24 * 60
        if e <= s:
            e += 24 * 60
        if o <= s and e <= c:
            return True
    return False


def review(request: dict, itinerary: list[dict], candidates: dict) -> list[dict]:
    """위반 목록을 돌려준다. 각 항목은 {day, kind, detail}."""
    issues = []
    total_days = request["days"]
    start_date = date.fromisoformat(request.get("startDate") or "2027-03-15")
    limit = DAILY_LIMIT_JPY.get(request.get("budget", ""))
    visited: list[dict] = []

    def add(day, kind, detail):
        issues.append({"day": day, "kind": kind, "detail": detail})

    for number in sorted(set(range(1, total_days + 1)) - {d["day"] for d in itinerary}):
        add(number, "빠진 날", f"{number}일차 일정이 없음")

    for day in itinerary:
        n, stops = day["day"], sorted(day["stops"], key=lambda s: minutes(s["start"]))
        weekday = WEEKDAYS[(start_date + timedelta(days=n - 1)).weekday()] + "요일"
        for stop in stops:
            name = stop["name"]
            if not stop.get("in_candidates"):
                add(n, "후보에 없는 장소", name)
                continue
            if weekday in stop.get("closed_days", ""):
                add(n, "휴무일", f"{name}: {weekday} 휴무")
            if open_during(stop.get("opening_hours", ""), stop["start"], stop["end"]) is False:
                add(n, "영업시간 밖", f"{name}: {stop['start']}~{stop['end']} / 영업 {stop['opening_hours']}")
            for other in visited:
                distance = meters(stop, other)
                if name == other["name"] or (distance is not None and distance < DUPLICATE_METERS):
                    add(n, "장소 중복", f"{name} 와 {other['name']}")
                    break
            visited.append(stop)

        for before, after in zip(stops, stops[1:]):
            if minutes(after["start"]) < minutes(before["end"]):
                add(n, "시간 겹침", f"{before['name']} 와 {after['name']}")

        moved = sum(travel_minutes(d) for a, b in zip(stops, stops[1:]) if (d := meters(a, b)) is not None)
        allowed = ONSEN_TRAVEL_LIMIT_MIN if any(s.get("role") == "온천" for s in stops) else TRAVEL_LIMIT_MIN
        day["travel_minutes"] = round(moved)
        if moved > allowed:
            add(n, "이동이 너무 김", f"약 {moved:.0f}분 (상한 {allowed}분)")

        meals = [s for s in stops if s.get("role") == "맛집"]
        if len(meals) > MAX_MEALS_PER_DAY:
            add(n, "식사가 너무 많음", f"{len(meals)}번 (상한 {MAX_MEALS_PER_DAY}번)")
        if total_days == 1 or 1 < n < total_days:  # 하루가 다 차는 날
            starts = [minutes(s["start"]) for s in meals]
            if not any(11 * 60 <= t <= 15 * 60 for t in starts):
                add(n, "식사 누락", "점심이 없음")
            if not any(17 * 60 <= t <= 22 * 60 for t in starts):
                add(n, "식사 누락", "저녁이 없음")

        if total_days > 1 and stops:
            if n == 1 and minutes(stops[0]["start"]) < 12 * 60:
                add(n, "공항 시간", f"첫날 {stops[0]['start']} 시작 (12시 이후여야 함)")
            if n == total_days and max(minutes(s["end"]) for s in stops) > 12 * 60:
                add(n, "공항 시간", "마지막 날은 12시 전에 끝나야 함")

        spent = sum(s.get("cost_jpy", 0) for s in stops if s.get("role") != "쇼핑")
        day["spent_jpy"] = spent
        if limit and spent > limit:
            add(n, "예산 초과", f"{spent:,}엔 (상한 {limit:,}엔)")

        day["unverified"] = [s["name"] for s in stops
                             if not s.get("opening_hours") or s.get("lat") is None]
    return issues


def roles_to_redo(request: dict, issues: list[dict], candidates: dict, rejected: dict) -> dict[str, str]:
    """후보 자체가 문제인 담당만 골라 이유와 함께 돌려준다."""
    redo = {}
    for role, names in rejected.items():
        have = sum(c["role"] == role for c in candidates.values())
        need = request["days"] * (2 if role == "맛집" else 1)
        if have < need:
            redo[role] = f"출처가 확인되지 않아 제외됨: {', '.join(sorted(names))}. 검색 결과에 나온 주소를 그대로 쓰세요."
    meals = sorted(c["cost_jpy"] for c in candidates.values() if c["role"] == "맛집")
    limit = DAILY_LIMIT_JPY.get(request.get("budget", ""))
    if any(i["kind"] == "식사 누락" for i in issues) and len(meals) < 2:
        redo["맛집"] = "식사 후보가 부족합니다. 더 찾으세요."
    elif any(i["kind"] == "예산 초과" for i in issues) and limit and len(meals) >= 2 and sum(meals[:2]) > limit * 0.8:
        redo["맛집"] = f"후보가 너무 비쌉니다. 하루 {limit:,}엔에 맞는 저렴한 곳을 찾으세요."
    return redo
