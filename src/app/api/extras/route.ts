// 일정에 덧붙이는 날씨와 환율 (키 없이 쓰는 무료 API)
import { getExchangeRate } from "@/lib/tools/getExchangeRate";
import { getWeather } from "@/lib/tools/getWeather";

export async function GET(req: Request) {
  const days = Math.min(5, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 1));
  const [weather, rate] = await Promise.allSettled([
    getWeather({ startDate: "2027-03-15", days }),
    getExchangeRate(),
  ]);
  return Response.json({
    weather: weather.status === "fulfilled" ? weather.value : [],
    exchangeRate: rate.status === "fulfilled" ? rate.value : null,
  });
}
