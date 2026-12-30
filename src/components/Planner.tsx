"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import { savedPlaces, categoryStyle, catEmoji, catLabel, catTagStyle } from "@/data/savedPlaces";
import type { AgentResult, AgentLog, DayPlan, AlternativePlace } from "@/lib/agent";
import type { SurveyData } from "@/components/Survey";
import { exportItineraryPdf } from "@/lib/exportPdf";
import { startBgm, stopBgm } from "@/lib/sound";
import { FlightTicket } from "@/components/FlightTicket";
import { TeamBoard } from "@/components/TeamBoard";
import { DayBento } from "@/components/DayBento";
import { CatSticker } from "@/components/guide/art";
import { CatLab, Findings, ResultHead, RouteCard } from "@/components/CatScreens";
import { withAlternatives, withExtras } from "@/lib/extras";
import { runTeam, type TeamState } from "@/lib/teamApi";
import { AVATARS, getAvatarSvgDataUri } from "@/data/avatars";
import {
  createTrip, loadTrip, loadTripByToken, saveItinerary, savePlaceSwap,
  subscribeToTrip, subscribePresence, getChanges,
  getMyAvatar as getColabAvatar,
  type Participant,
} from "@/lib/collaboration";

const FukuokaMap = dynamic(
  () => import("@/components/FukuokaMap").then((m) => m.FukuokaMap),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full w-full place-items-center" style={{ background: "#FFFBF6" }}>
        <span className="text-[14px] font-medium" style={{ color: "#857A73" }}>지도 불러오는 중</span>
      </div>
    ),
  }
);

const MAX_DAYS = 5;

const budgetLabel: Record<string, string> = {
  "under-50": "50만 원 이하", "50-80": "50~80만 원",
  "80-120": "80~120만 원", "unknown": "상관없음",
};

const P = {
  bg: "#FFFBF6",
  surface: "#FFFFFF",
  ink: "#3E3835",
  sub: "#857A73",
  mute: "#B3A79F",
  border: "#F3E7DC",
  btn: "#FFCBB8",
  btnHover: "#FFB9A2",
  selected: "#FFF0E9",
  accent: "#B85C45",
  accentLight: "#FFF0E9",
  apricot: "#FFFBF6",
  white: "#FFFFFF",
} as const;

type PlannerProps = {
  survey: SurveyData;
  onResetSurvey: () => void;
};

export function Planner({ survey, onResetSurvey }: PlannerProps) {
  const [days, setDays] = useState(survey.days);
  const [day, setDay] = useState(1);
  const [loading, setLoading] = useState(false);
  const [team, setTeam] = useState<TeamState | null>(null);
  const [result, setResult] = useState<AgentResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showLogs, setShowLogs] = useState(false);
  const [bgmOn, setBgmOn] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [showFlight, setShowFlight] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<number | null>(null);
  const [showAlternatives, setShowAlternatives] = useState<number | null>(null);
  const [showSharePopup, setShowSharePopup] = useState(false);
  const [shareCopied, setShareCopied] = useState<string | null>(null);
  const [tripId, setTripId] = useState<string | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [viewToken, setViewToken] = useState<string | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [changes, setChanges] = useState<{ participant_name: string; action: string; detail: string; created_at: string }[]>([]);
  const [showChanges, setShowChanges] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "offline">("saved");

  // Supabase 여행 초기화 + 실시간 구독
  useEffect(() => {
    let unsub1: (() => void) | null = null;
    let unsub2: { unsubscribe: () => void; updateStatus: (s: string) => void } | null = null;

    async function init() {
      const params = new URLSearchParams(window.location.search);
      const token = params.get("t");

      let trip;
      if (token) {
        trip = await loadTripByToken(token);
      }

      if (!trip) {
        // 로컬에 저장된 trip_id가 있으면 불러오기
        const savedId = localStorage.getItem("ct-trip-id");
        if (savedId) trip = await loadTrip(savedId);
      }

      if (!trip) {
        // 새 여행 만들기
        trip = await createTrip(survey);
        localStorage.setItem("ct-trip-id", trip.id);
      }

      setTripId(trip.id);
      setShareToken(trip.share_token);
      setViewToken(trip.view_token);
      localStorage.setItem("ct-trip-id", trip.id);

      if (trip.itinerary) {
        setResult(trip.itinerary as AgentResult);
        setDay(1);
      }

      // 실시간 일정 구독
      unsub1 = subscribeToTrip(trip.id, (newItinerary) => {
        setResult(newItinerary);
      });

      // 실시간 접속자 구독
      unsub2 = subscribePresence(trip.id, (ps) => {
        setParticipants(ps);
      });

      // 변경 기록
      const ch = await getChanges(trip.id);
      setChanges(ch);
    }

    init().catch(() => {
      setSaveStatus("offline");
      // Supabase 연결 실패 시 로컬 모드로 동작
      const avatar = getColabAvatar();
      setParticipants([{
        id: "local",
        avatar,
        isMe: true,
        status: "오프라인",
        lastSeen: Date.now(),
      }]);
    });

    return () => {
      unsub1?.();
      unsub2?.unsubscribe();
    };
  }, [survey]);

  // URL에서 공유된 일정 데이터 불러오기 (기존 호환)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const shared = params.get("shared");
    if (shared) {
      try {
        const data = JSON.parse(decodeURIComponent(atob(shared)));
        if (data?.itinerary?.length) {
          setResult(data);
          setDay(1);
          if (data.itinerary.length <= MAX_DAYS) setDays(data.itinerary.length);
        }
      } catch { /* 잘못된 공유 링크는 무시 */ }
    }
  }, []);

  const handleShare = useCallback(async () => {
    if (!result?.itinerary?.length) return;
    try {
      const payload = btoa(encodeURIComponent(JSON.stringify(result)));
      const url = `${window.location.origin}${window.location.pathname}?shared=${payload}`;
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.style.cssText = "position:fixed;opacity:0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setShareMsg("링크 복사됨! 친구에게 보내세요 ✈");
      setTimeout(() => setShareMsg(null), 3000);
    } catch {
      setShareMsg("링크가 너무 길어요. PDF로 공유해주세요.");
      setTimeout(() => setShareMsg(null), 3000);
    }
  }, [result]);

  const toggleBgm = useCallback(() => {
    if (bgmOn) { stopBgm(); setBgmOn(false); }
    else { startBgm(); setBgmOn(true); }
  }, [bgmOn]);

  const pins = useMemo(() => {
    const dayPlan = result?.itinerary?.find((d: DayPlan) => d.day === day);
    if (dayPlan?.places?.length) {
      return dayPlan.places.filter((p) => p.lat != null && p.lng != null).map((p, i) => ({
        name: p.name, lat: p.lat, lng: p.lng,
        emoji: catEmoji(p.category),
        kind: p.description ?? catLabel(p.category),
        order: i + 1,
        category: p.category,
      }));
    }
    return savedPlaces.map((p, i) => ({
      name: p.name, lat: p.lat, lng: p.lng,
      emoji: categoryStyle[p.category].emoji,
      kind: p.kind, order: i + 1,
      category: p.category,
    }));
  }, [result, day]);

  const handleGenerate = useCallback(async () => {
    setLoading(true);
    setError(null);
    setTeam(null);
    try {
      const replay = new URLSearchParams(window.location.search).get("replay");
      let last: TeamState | null = null;
      const done = await runTeam({
        days, travelers: survey.travelers,
        budget: budgetLabel[survey.budget] ?? survey.budget,
        interests: survey.interests, foodStyle: survey.foodStyle,
        onsenIncluded: survey.onsenIncluded, customRequest: survey.customRequest,
        savedPlaces: savedPlaces.map((p) => ({
          name: p.name, lat: p.lat, lng: p.lng, category: p.category, kind: p.kind,
        })),
      }, replay, (state) => { last = state; setTeam(state); });
      const raw = { itinerary: done.itinerary as DayPlan[], logs: [], totalDurationMs: done.totalDurationMs } as AgentResult;
      const data = await withExtras(withAlternatives(raw, last));
      if (replay) {
        setDays(data.itinerary.length);
        setResult(data);
        setDay(1);
        return;
      }
      setResult(data);
      setDay(1);
      // Supabase에 저장
      if (tripId) {
        setSaveStatus("saving");
        try {
          await saveItinerary(tripId, data);
          const ch = await getChanges(tripId);
          setChanges(ch);
          setSaveStatus("saved");
        } catch { setSaveStatus("offline"); }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "알 수 없는 오류");
    } finally {
      setLoading(false);
    }
  }, [days, survey]);

  const swapPlace = useCallback((dayNum: number, placeIndex: number, alt: AlternativePlace) => {
    if (!result) return;
    const newItinerary = result.itinerary.map((d: DayPlan) => {
      if (d.day !== dayNum) return d;
      const newPlaces = [...d.places];
      const original = newPlaces[placeIndex];
      newPlaces[placeIndex] = {
        ...original,
        name: alt.name,
        lat: alt.lat,
        lng: alt.lng,
        category: alt.category,
        description: alt.description,
        costJpy: alt.costJpy ?? 0,
        estimatedCost: alt.costJpy ? `${alt.costJpy.toLocaleString()}엔` : (original.estimatedCost || "무료"),
      } as typeof original;
      return { ...d, places: newPlaces };
    });
    const updated = { ...result, itinerary: newItinerary };
    setResult(updated);
    setShowAlternatives(null);
    // Supabase에 저장
    if (tripId) {
      const original = result.itinerary.find((d: DayPlan) => d.day === dayNum)?.places[placeIndex];
      setSaveStatus("saving");
      savePlaceSwap(tripId, dayNum, original?.name ?? "", alt.name, updated)
        .then(() => getChanges(tripId))
        .then((ch) => { setChanges(ch); setSaveStatus("saved"); })
        .catch(() => setSaveStatus("offline"));
    }
  }, [result, tripId]);

  const openGoogleMaps = useCallback((name: string, lat: number, lng: number) => {
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=&center=${lat},${lng}`, "_blank");
  }, []);

  const currentDayPlan = result?.itinerary?.find((d: DayPlan) => d.day === day);
  const rate = result?.exchangeRate?.krwPerJpy;

  return (
    <div data-screen="planner" className="flex min-h-screen flex-col" style={{ background: P.bg, color: P.ink, fontFamily: "'Pretendard Variable', Pretendard, 'Noto Sans KR', system-ui, sans-serif" }}>

      {/* ── 헤더 ── */}
      <header className="sticky top-0 z-30 mx-auto w-full max-w-[430px] lg:max-w-[1080px] px-4 pb-2 pt-4" style={{ background: P.bg }}>
        <div className="flex items-center justify-between gap-2" style={{ borderBottom: `1px solid ${P.border}` }}>
          <div className="pb-2">
            <p className="text-[22px] font-extrabold tracking-tight">ClickTrip <span style={{ color: "#FFAB93" }}>✿</span></p>
            <h1 className="text-[17px] font-extrabold">후쿠오카 여행 연구소</h1>
          </div>
          <CatSticker />
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[12px] font-bold">
          <select
            value={days}
            onChange={(e) => { const n = Number(e.target.value); setDays(n); setDay((d) => Math.min(d, n)); }}
            className="h-9 cursor-pointer rounded-full bg-white px-2 shadow-sm"
            aria-label="여행 일수"
          >
            {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n === 1 ? "당일치기" : `${n - 1}박 ${n}일`}</option>
            ))}
          </select>
          <button onClick={() => setShowFlight(true)} className="h-9 w-9 rounded-full bg-white shadow-sm" aria-label="항공편 보기">✈️</button>
          <button onClick={toggleBgm} className="h-9 w-9 rounded-full bg-white shadow-sm" aria-label={bgmOn ? "BGM 끄기" : "BGM 켜기"}>{bgmOn ? "🔊" : "🔇"}</button>
          <button onClick={onResetSurvey} className="h-9 rounded-full bg-white px-3 shadow-sm">⚙ 설정</button>
          <button onClick={handleGenerate} disabled={loading} className="ml-auto h-9 rounded-full px-4 disabled:opacity-50" style={{ background: P.btn }}>
            {loading ? "짜는 중…" : "일정 짜기"}
          </button>
        </div>
      </header>

      {/* ── 공유 팝업 ── */}
      {showSharePopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowSharePopup(false)}>
          <div className="mx-4 w-full max-w-[400px] rounded-2xl p-6" style={{ background: P.white }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[18px] font-bold" style={{ color: P.ink }}>여행 공유하기</h3>
              <button onClick={() => setShowSharePopup(false)} className="text-[20px]" style={{ color: P.mute }}>×</button>
            </div>
            <p className="text-[13px] mb-4" style={{ color: P.sub }}>편집 링크를 받은 사람은 일정을 수정할 수 있어요.</p>

            <div className="space-y-2">
              <button
                onClick={async () => {
                  const token = shareToken;
                  if (!token) { setShareCopied("여행을 먼저 만들어주세요"); setTimeout(() => setShareCopied(null), 2000); return; }
                  const url = `${window.location.origin}${window.location.pathname}?t=${token}`;
                  try { await navigator.clipboard.writeText(url); } catch {}
                  setShareCopied("편집 링크 복사 완료!");
                  setTimeout(() => setShareCopied(null), 3000);
                }}
                className="flex w-full items-center gap-3 rounded-xl p-3 transition hover:bg-gray-50"
                style={{ border: `1px solid ${P.border}` }}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg text-[16px]" style={{ background: "#E9E2FA" }}>✏️</span>
                <div className="text-left">
                  <p className="text-[14px] font-semibold" style={{ color: P.ink }}>함께 수정할 수 있는 링크</p>
                  <p className="text-[12px]" style={{ color: P.sub }}>친구도 일정을 바꿀 수 있어요</p>
                </div>
              </button>

              <button
                onClick={async () => {
                  const token = viewToken;
                  if (!token) { setShareCopied("여행을 먼저 만들어주세요"); setTimeout(() => setShareCopied(null), 2000); return; }
                  const url = `${window.location.origin}${window.location.pathname}?t=${token}`;
                  try { await navigator.clipboard.writeText(url); } catch {}
                  setShareCopied("보기 전용 링크 복사 완료!");
                  setTimeout(() => setShareCopied(null), 3000);
                }}
                className="flex w-full items-center gap-3 rounded-xl p-3 transition hover:bg-gray-50"
                style={{ border: `1px solid ${P.border}` }}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg text-[16px]" style={{ background: "#F0FDF4" }}>👁️</span>
                <div className="text-left">
                  <p className="text-[14px] font-semibold" style={{ color: P.ink }}>보기 전용 링크</p>
                  <p className="text-[12px]" style={{ color: P.sub }}>일정만 볼 수 있어요</p>
                </div>
              </button>
            </div>

            {shareCopied && (
              <div className="mt-3 rounded-lg py-2 text-center text-[13px] font-semibold" style={{ background: P.selected, color: P.accent }}>
                {shareCopied}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 에러 ── */}
      {error && (
        <div className="flex items-center gap-2 px-5 py-2.5 text-[13px] font-medium lg:px-8" style={{ background: "#FEF2F2", color: "#DC2626", borderBottom: `1px solid ${P.border}` }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#DC2626" }} />
          {error}
          <button onClick={handleGenerate} className="ml-auto rounded-md px-3 py-1 text-[12px] font-semibold transition" style={{ background: "#DC2626", color: P.white }}>다시 시도</button>
        </div>
      )}

      {/* ── 메인 ── */}
      <main className={`mx-auto w-full max-w-[430px] flex-1 px-4 pb-32 ${!loading && currentDayPlan ? "lg:max-w-[1080px]" : "lg:max-w-[600px]"}`}>
        <div>
            {!loading && currentDayPlan && <ResultHead />}

            {/* 날짜 탭 */}
            <div className={loading ? "hidden" : "flex items-center gap-2 overflow-x-auto px-0.5 py-4"}>
              {Array.from({ length: days }, (_, i) => i + 1).map((n) => {
                const active = day === n;
                return (
                  <button
                    key={n}
                    onClick={() => { setDay(n); setShowAlternatives(null); setSelectedPlace(null); }}
                    className="relative flex-1 shrink-0 whitespace-nowrap rounded-full px-3 py-2.5 text-[14px] font-bold transition-all duration-300"
                    style={{
                      color: active ? P.ink : P.sub,
                      background: active ? P.btn : P.white,
                      boxShadow: active ? "0 6px 14px rgba(255,160,130,0.35)" : "inset 0 0 0 1px #F3E3D3",
                    }}
                    aria-pressed={active}
                  >
                    {active ? "☆ " : ""}DAY {n}
                  </button>
                );
              })}
            </div>

            {loading && <CatLab team={team} />}

            {/* 빈 상태 */}
            {!loading && !currentDayPlan && (
              <div className="py-12 text-center">
                <img src="/art/hero.webp" alt="" className="mb-4 w-full rounded-[24px]" />
                <h2 className="text-[20px] font-semibold" style={{ color: P.ink }}>어떤 하루를 보내고 싶나요?</h2>
                <p className="mx-auto mt-2 max-w-[320px] text-[14px] leading-relaxed" style={{ color: P.sub }}>
                  저장한 장소와 여행 취향을 바탕으로 동선을 정리해드릴게요.
                </p>
                <button
                  onClick={handleGenerate}
                  disabled={loading}
                  className="mt-5 inline-flex h-[44px] items-center gap-2 rounded-lg px-6 text-[14px] font-semibold transition disabled:opacity-40"
                  style={{ background: P.btn, color: P.ink }}
                  onMouseEnter={(e) => { if (!loading) (e.currentTarget.style.background = P.btnHover); }}
                  onMouseLeave={(e) => { (e.currentTarget.style.background = P.btn); }}
                >
                  내 여행 일정 만들기
                </button>
                {renderSavedPlaces()}
              </div>
            )}

            {/* 일정 타임라인 */}
            {!loading && currentDayPlan && (
              <div className="pb-8">
                {/* 날씨 배너 */}
                {currentDayPlan.weather && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg px-4 py-2.5" style={{ background: "#FFF3C9" }}>
                    <span className="text-[13px]" style={{ color: "#7A5B12" }}>
                      {currentDayPlan.weather.description} · {currentDayPlan.weather.tempMin}~{currentDayPlan.weather.tempMax}°C
                    </span>
                  </div>
                )}

                <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
                <div className="min-w-0">
                <RouteCard names={currentDayPlan.places.map((p) => p.name)} map={<FukuokaMap pins={pins} day={day} />} />
                {team && <Findings team={team} />}
                <DayBento day={day} plan={currentDayPlan} />
                </div>
                <div className="min-w-0">
                {team && (
                  <details className="mt-3 rounded-[24px] bg-white p-3 shadow-sm">
                    <summary className="cursor-pointer text-[13px] font-bold">담당냥들이 일한 기록 자세히 보기</summary>
                    <TeamBoard team={team} />
                  </details>
                )}

                {/* 타임라인 */}
                <div className="relative mt-5">
                  {/* 세로 연결선 */}
                  <div className="absolute left-[19px] top-6 bottom-6 w-[2px]" style={{ background: P.border }} />

                  {currentDayPlan.places.map((place, i) => {
                    const isSelected = selectedPlace === i;
                    const isAltOpen = showAlternatives === i;
                    const costJpy = (place as unknown as { costJpy?: number }).costJpy;
                    const alternatives = (place as unknown as { alternatives?: AlternativePlace[] }).alternatives;
                    const time = place.timeSlot?.split("~")[0] || "";

                    return (
                      <div key={i} className="relative pl-12 pb-6">
                        {/* 번호 원 */}
                        <div
                          className="absolute left-[7px] top-0.5 flex h-[26px] w-[26px] items-center justify-center rounded-full text-[12px] font-bold"
                          style={{
                            background: isSelected ? P.accent : P.btn,
                            color: isSelected ? P.white : P.ink,
                            boxShadow: isSelected ? `0 0 0 3px ${P.accentLight}` : "none",
                          }}
                        >
                          {i + 1}
                        </div>

                        {/* 시간 */}
                        {time && (
                          <div className="mb-1 text-[12px] font-semibold" style={{ color: P.mute }}>{time}</div>
                        )}

                        {/* 장소 카드 */}
                        <div
                          className="cursor-pointer rounded-[24px] p-4 transition-all"
                          style={{
                            background: isSelected ? P.selected : P.white,
                            border: `1.5px solid ${isSelected ? "#FFCBB8" : "transparent"}`,
                            boxShadow: "0 8px 28px rgba(160,120,90,0.12)",
                          }}
                          onClick={() => setSelectedPlace(isSelected ? null : i)}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: catTagStyle(place.category).bg, color: catTagStyle(place.category).color, border: `1.5px solid ${catTagStyle(place.category).color}30` }}>
                                  {catTagStyle(place.category).emoji} {catLabel(place.category)}
                                </span>
                                {place.timeSlot && (
                                  <span className="text-[11px]" style={{ color: P.mute }}>{place.timeSlot}</span>
                                )}
                              </div>
                              <h3 className="mt-1.5 text-[16px] font-semibold leading-snug" style={{ color: P.ink }}>
                                {place.name}
                              </h3>
                              <p className="mt-1 text-[13px] leading-relaxed" style={{ color: P.sub }}>{place.description}</p>
                            </div>
                          </div>

                          {/* 하단: 비용 + 액션 버튼 */}
                          <div className="mt-3 flex flex-wrap items-center gap-2 whitespace-nowrap">
                            {costJpy && rate ? (
                              <span className="rounded-md px-2 py-0.5 text-[12px] font-bold" style={{
                                background: costJpy >= 15000 ? "#FEF2F2" : "#FBF4EC",
                                color: costJpy >= 15000 ? "#DC2626" : P.ink,
                              }}>
                                ¥{costJpy.toLocaleString()} (₩{Math.round(costJpy * rate).toLocaleString()})
                              </span>
                            ) : place.estimatedCost ? (
                              <span className="rounded-md px-2 py-0.5 text-[12px]" style={{ background: "#FBF4EC", color: P.ink }}>{place.estimatedCost}</span>
                            ) : null}

                            <div className="ml-auto flex items-center gap-1.5">
                              {alternatives && alternatives.length > 0 && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setShowAlternatives(isAltOpen ? null : i); }}
                                  className="rounded-md px-2 py-1 text-[11px] font-semibold transition hover:opacity-80"
                                  style={{ background: isAltOpen ? P.accent : "#FBF4EC", color: isAltOpen ? P.white : P.sub }}
                                >
                                  다른 곳 {alternatives.length}
                                </button>
                              )}
                              {/^https?:\/\//.test((place as unknown as { source?: string }).source ?? "") && (
                                <a href={(place as unknown as { source: string }).source} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} className="rounded-full px-2 py-1 text-[11px] font-semibold" style={{ background: "#D8E4D3" }}>출처 ↗</a>
                              )}
                              <button
                                onClick={(e) => { e.stopPropagation(); openGoogleMaps(place.name, place.lat, place.lng); }}
                                className="rounded-md px-2 py-1 text-[11px] font-semibold transition hover:opacity-80"
                                style={{ background: "#E9E2FA", color: "#6B55B5" }}
                              >
                                📍 지도
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* 대안 선택지 패널 */}
                        {isAltOpen && alternatives && alternatives.length > 0 && (
                          <div className="mt-2 rounded-xl p-3" style={{ background: "#FBF4EC", border: `1px solid ${P.border}` }}>
                            <p className="mb-2 text-[12px] font-semibold" style={{ color: P.sub }}>이런 곳도 있어요 — 클릭하면 교체돼요</p>
                            <div className="space-y-1.5">
                              {alternatives.map((alt, ai) => (
                                <button
                                  key={ai}
                                  onClick={() => swapPlace(day, i, alt)}
                                  className="flex w-full items-start gap-3 rounded-lg p-2.5 text-left transition hover:bg-white"
                                  style={{ border: `1px solid transparent` }}
                                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = P.accent; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = "transparent"; }}
                                >
                                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold" style={{ background: P.accentLight, color: P.accent }}>
                                    {String.fromCharCode(65 + ai)}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-semibold" style={{ color: P.ink }}>{alt.name}</p>
                                    <p className="mt-0.5 text-[12px] leading-relaxed" style={{ color: P.sub }}>{alt.description}</p>
                                    {alt.costJpy && (
                                      <span className="mt-1 inline-block text-[11px] font-medium" style={{ color: P.mute }}>¥{alt.costJpy.toLocaleString()}</span>
                                    )}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 저장한 장소 */}
                {renderSavedPlaces()}

                {/* PDF + 공유 + 로그 */}
                <div className="mt-8 flex flex-col gap-3">
                  {result?.itinerary && result.itinerary.length > 0 && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => exportItineraryPdf(result, `${days - 1}박 ${days}일 후쿠오카 여행`)}
                        className="flex h-[40px] flex-1 items-center justify-center gap-2 rounded-lg border text-[13px] font-semibold transition hover:bg-gray-50"
                        style={{ borderColor: P.border, color: P.sub }}
                      >
                        📄 PDF
                      </button>
                      <button
                        onClick={handleShare}
                        className="flex h-[40px] flex-1 items-center justify-center gap-2 rounded-lg text-[13px] font-semibold transition"
                        style={{ background: P.btn, color: P.ink }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = P.btnHover; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = P.btn; }}
                      >
                        🔗 공유
                      </button>
                    </div>
                  )}

                  {shareMsg && (
                    <div className="rounded-lg px-3 py-2 text-center text-[13px] font-semibold" style={{ background: P.selected, color: P.accent }}>
                      {shareMsg}
                    </div>
                  )}

                  {result?.logs && result.logs.length > 0 && (
                    <div className="rounded-xl p-3" style={{ background: "#FBF4EC", border: `1px solid ${P.border}` }}>
                      <button onClick={() => setShowLogs((v) => !v)} className="flex w-full items-center justify-between">
                        <span className="text-[13px] font-semibold" style={{ color: P.sub }}>에이전트 로그</span>
                        <span className="text-[12px]" style={{ color: P.mute }}>
                          {result.logs.length}번 · {(result.totalDurationMs / 1000).toFixed(1)}초 {showLogs ? "▲" : "▼"}
                        </span>
                      </button>
                      {showLogs && (
                        <ul className="mt-2 space-y-1.5">
                          {result.logs.map((log: AgentLog, i: number) => (
                            <li key={i} className="rounded-lg px-3 py-2" style={{ background: P.white }}>
                              <div className="flex items-center justify-between">
                                <span className="text-[12px] font-bold" style={{ color: P.ink }}>{log.tool}</span>
                                <span className="text-[11px]" style={{ color: P.mute }}>{log.durationMs}ms</span>
                              </div>
                              <p className="mt-0.5 break-all text-[11px] leading-relaxed" style={{ color: P.sub }}>
                                {log.output.slice(0, 160)}{log.output.length > 160 ? "…" : ""}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {/* 변경 기록 */}
                  {changes.length > 0 && (
                    <div className="rounded-xl p-3" style={{ background: "#FBF4EC", border: `1px solid ${P.border}` }}>
                      <button onClick={() => setShowChanges((v) => !v)} className="flex w-full items-center justify-between">
                        <span className="text-[13px] font-semibold" style={{ color: P.sub }}>📝 변경 기록</span>
                        <span className="text-[12px]" style={{ color: P.mute }}>{changes.length}건 {showChanges ? "▲" : "▼"}</span>
                      </button>
                      {showChanges && (
                        <ul className="mt-2 space-y-1">
                          {changes.slice(0, 10).map((c, i) => (
                            <li key={i} className="text-[12px] py-1" style={{ color: P.sub, borderBottom: `1px solid ${P.border}20` }}>
                              <span className="font-semibold" style={{ color: P.ink }}>{c.participant_name}</span>
                              {" · "}{c.action}{c.detail ? ` · ${c.detail}` : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
                </div>
                </div>
              </div>
            )}
        </div>
      </main>

      {/* ── 하단 탭바 ── */}
      <nav className="fixed bottom-3 left-1/2 z-40 flex w-[min(400px,calc(100%-24px))] -translate-x-1/2 items-center justify-around rounded-full bg-white px-2 py-2 text-[11px] font-bold shadow-[0_12px_32px_rgba(150,110,80,0.22)]" aria-label="하단 메뉴">
        <button onClick={onResetSurvey} className="flex flex-col items-center"><span className="text-[20px]">🏠</span>홈</button>
        <button onClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex flex-col items-center"><span className="text-[20px]">🗓️</span>일정</button>
        <button onClick={handleGenerate} disabled={loading} aria-label="일정 짜기" className="grid h-12 w-12 place-items-center rounded-full text-[26px] disabled:opacity-50" style={{ background: "#FFE89E" }}>＋</button>
        <button onClick={() => { document.getElementById("saved-places")?.scrollIntoView({ behavior: "smooth" }); }} className="flex flex-col items-center"><span className="text-[20px]">🔖</span>저장</button>
        <button onClick={() => setShowSharePopup(true)} className="flex flex-col items-center"><span className="text-[20px]">🐱</span>공유</button>
      </nav>

      {/* 비행기표 모달 */}
      <FlightTicket open={showFlight} onClose={() => setShowFlight(false)} />
    </div>
  );

  function renderSavedPlaces() {
    return (
      <div id="saved-places" className="mt-8">
        <div className="flex items-baseline justify-between pb-2" style={{ borderBottom: `1px solid ${P.border}` }}>
          <h3 className="text-[14px] font-semibold" style={{ color: P.ink }}>📌 저장한 곳</h3>
          <span className="text-[12px]" style={{ color: P.mute }}>{savedPlaces.length}곳</span>
        </div>
        <ul className="mt-1">
          {savedPlaces.map((p) => (
            <li key={p.name} className="flex items-center gap-3 py-3" style={{ borderBottom: `1px solid ${P.border}20` }}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[15px]" style={{ background: "#FBF4EC" }}>
                {categoryStyle[p.category].emoji}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold" style={{ color: P.ink }}>
                  {p.name}
                  <span className="ml-1.5 font-normal text-[12px]" style={{ color: P.sub }}>· {p.kind}</span>
                </p>
              </div>
              <span className="shrink-0 rounded px-2 py-0.5 text-[11px] font-medium" style={{ background: p.placeId ? "#DCFCE7" : "#FBF4EC", color: p.placeId ? "#16A34A" : P.mute }}>
                {p.placeId ? "확인됨" : "미확인"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
}
