"""점검 규칙 시험. 실행: python tests/test_checks.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.stdout.reconfigure(encoding="utf-8")

from checks import open_during, review, valid_candidates


def stop(name, start, end, **extra):
    return {"name": name, "start": start, "end": end, "in_candidates": True, "role": "맛집",
            "lat": 33.59, "lng": 130.40, "cost_jpy": 3000, "opening_hours": "11:00-22:00", **extra}


assert open_during("16:00-02:00", "23:00", "01:00") is True
assert open_during("11:00-15:00, 17:00-22:00", "15:30", "16:30") is False
assert open_during("", "12:00", "13:00") is None

request = {"days": 1, "startDate": "2027-03-16", "budget": "50만 원 이하"}  # 화요일
day = {"day": 1, "stops": [stop("가", "12:00", "13:30"), stop("나", "13:00", "14:00"),
                           stop("다", "14:00", "15:00", lat=33.20, closed_days="화요일"),
                           stop("라", "22:00", "23:00", lat=33.57)]}
kinds = {i["kind"] for i in review(request, [day], {})}
expected = {"시간 겹침", "장소 중복", "휴무일", "영업시간 밖", "이동이 너무 김", "식사가 너무 많음", "예산 초과"}
assert expected <= kinds, expected - kinds

found = [{"role": "맛집", "seen_urls": ["https://www.a.com/x/"], "candidates": [
    {"name": "있음", "source_url": "http://a.com/x"}, {"name": "없음", "source_url": "http://b.com"}]}]
valid, rejected = valid_candidates(found)
assert list(valid) == ["있음"] and rejected == {"맛집": {"없음"}}
bad, _ = valid_candidates([{"role": "맛집", "seen_urls": ["a.com"], "candidates": [
    {"name": "영", "source_url": "a.com", "lat": 0.0, "lng": 0.0}]}])
assert bad["영"]["lat"] is None
print("통과: 영업시간, 휴무일, 중복, 겹침, 이동, 식사, 예산, 출처")
