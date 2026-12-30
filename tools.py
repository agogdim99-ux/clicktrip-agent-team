"""워커와 단일 에이전트가 함께 쓰는 도구."""
import os
import threading
import time

import httpx
from langchain_core.tools import tool

_nominatim_lock = threading.Lock()
_nominatim_last = 0.0

FUKUOKA_AND_ONSEN_VIEWBOX = "130.20,33.75,131.55,33.20"


def make_tools(seen_urls: set[str]):
    """에이전트 하나가 쓸 도구를 만든다. 검색에서 본 주소는 seen_urls 에 남긴다."""

    @tool
    def web_search(query: str) -> str:
        """후쿠오카 장소의 존재 여부, 영업시간, 휴무일, 가격을 웹에서 검색한다."""
        from tavily import TavilyClient

        try:
            data = TavilyClient(api_key=os.environ["TAVILY_API_KEY"]).search(query, max_results=6)
        except Exception as error:  # 검색 한 번의 실패로 워커가 멈추지 않게 한다
            return f"검색 실패: {type(error).__name__}"
        rows = []
        for item in data.get("results", []):
            seen_urls.add(item["url"])
            rows.append(f"- {item['title']}\n  {item['url']}\n  {item.get('content', '')[:500]}")
        return "\n".join(rows) or "결과 없음"

    @tool
    def find_coords(place_name: str) -> str:
        """장소 이름(일본어나 영어 이름이 잘 찾아짐)의 좌표를 OpenStreetMap에서 찾는다."""
        global _nominatim_last
        with _nominatim_lock:  # Nominatim 은 초당 1회까지만 허용한다
            time.sleep(max(0.0, 1.1 - (time.monotonic() - _nominatim_last)))
            try:
                response = httpx.get(
                    "https://nominatim.openstreetmap.org/search",
                    params={"q": place_name, "format": "json", "limit": 3,
                            "viewbox": FUKUOKA_AND_ONSEN_VIEWBOX, "bounded": 1},
                    headers={"User-Agent": "ClickTripFukuoka/1.0 (travel-planner)"},
                    timeout=15,
                )
                response.raise_for_status()
                found = response.json()
            except Exception as error:
                return f"좌표 검색 실패: {type(error).__name__}"
            finally:
                _nominatim_last = time.monotonic()
        return "\n".join(f"{p['display_name']} | lat={p['lat']} lng={p['lon']}" for p in found) or "결과 없음"

    return [web_search, find_coords]
