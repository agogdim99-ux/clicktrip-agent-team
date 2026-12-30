// 팀이 만든 일정에 날씨, 환율, "다른 곳" 후보를 덧붙인다.
import type { AgentResult, AlternativePlace, DayPlan } from "@/lib/agent";
import type { TeamState } from "@/lib/teamApi";

const CATEGORY: Record<string, string> = { 맛집: "food", "카페·디저트": "cafe", 관광: "tourism", 쇼핑: "shopping", 야경: "tourism", 온천: "onsen" };

// 담당이 찾았지만 일정에 안 들어간 후보. AI를 더 부르지 않는다.
export function withAlternatives(data: AgentResult, team: TeamState | null): AgentResult {
  if (!team) return data;
  const used = new Set(data.itinerary.flatMap((d) => d.places.map((p) => p.name)));
  const rejected = new Set(team.reviews.flatMap((r) => Object.values(r.rejected).flat()));
  const pool = new Map<string, AlternativePlace>();
  for (const result of team.results) {
    for (const c of result.candidates) {
      if (used.has(c.name) || rejected.has(c.name) || c.lat == null || c.lng == null) continue;
      pool.set(c.name, { name: c.name, lat: c.lat, lng: c.lng, category: CATEGORY[result.role] ?? "tourism", description: c.reason ?? "", costJpy: c.cost_jpy } as AlternativePlace);
    }
  }
  const all = [...pool.values()];
  return {
    ...data,
    itinerary: data.itinerary.map((d) => ({
      ...d,
      places: d.places.map((p) => ({ ...p, alternatives: all.filter((a) => a.category === p.category).slice(0, 3) })),
    })) as DayPlan[],
  };
}

export async function withExtras(data: AgentResult): Promise<AgentResult> {
  try {
    const res = await fetch(`/api/extras?days=${data.itinerary.length}`);
    if (!res.ok) return data;
    const extra = await res.json();
    return {
      ...data,
      exchangeRate: extra.exchangeRate ?? undefined,
      itinerary: data.itinerary.map((d, i) => ({ ...d, weather: extra.weather[i] })),
    };
  } catch {
    return data; // 날씨나 환율을 못 받아도 일정은 보여 준다
  }
}
