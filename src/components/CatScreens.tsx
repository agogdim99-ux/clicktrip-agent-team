"use client";

/* eslint-disable @next/next/no-img-element */
// 고양이 담당 화면. 상태, 장소, 출처, 반려 목록은 모두 에이전트 팀이 실제로 보낸 값이다.

import type { TeamState } from "@/lib/teamApi";

const NAME: Record<string, string> = { 맛집: "맛집냥", "카페·디저트": "디저트냥", 관광: "관광냥", 쇼핑: "쇼핑냥", 야경: "야경냥", 온천: "온천냥" };
const ART: Record<string, string> = { 맛집: "ramen", "카페·디저트": "parfait", 관광: "matcha", 쇼핑: "yatai", 야경: "yatai", 온천: "matcha" };
const CARD = "ct-rise rounded-[24px] bg-white shadow-[0_8px_28px_rgba(160,120,90,0.12)]";
const SUB = "#857A73";
const face = (i: number) => `/art/face-${i % 2 ? "orange" : "white"}.webp`;
const isLink = (url: string) => /^https?:\/\//.test(url);

export function CatLab({ team }: { team: TeamState | null }) {
  const tasks = team?.tasks ?? [];
  const results = team?.results ?? [];
  const allBack = tasks.length > 0 && tasks.every((t) => results.some((r) => r.role === t.role));
  const step = !tasks.length ? 0 : !allBack ? 1 : !team?.reviews.length ? 2 : 3;
  return (
    <div className="mt-4 text-center" aria-live="polite">
      <h2 className="text-[24px] font-extrabold tracking-tight">고양이들이 여행을 찾고 있어요</h2>
      <p className="mt-1 text-[13px]" style={{ color: SUB }}>취향에 맞는 장소를 꼼꼼히 살펴볼게요 ♡</p>
      <img src="/art/lab.webp" alt="여행을 조사하는 고양이 두 마리" className="ct-float mt-2 w-full rounded-[24px]" />

      <div className="mt-3 grid grid-cols-2 gap-3 text-left">
        {!tasks.length && <p className={`${CARD} col-span-2 p-4 text-[13px]`}>팀장냥이 담당을 나누는 중…</p>}
        {tasks.map((task, i) => {
          const result = results.findLast((r) => r.role === task.role);
          return (
            <section key={task.role} className={`${CARD} p-3`}>
              <div className="flex items-center gap-2">
                <img src={face(i)} alt="" className="h-11 w-11 object-contain" />
                <b className="text-[15px]">{NAME[task.role] ?? task.role}</b>
              </div>
              <span className="mt-1.5 inline-block rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: result ? "#E9E2FA" : "#FFE0D5" }}>
                {!result ? <><span className="mr-1 inline-block animate-spin">✳</span>검색 중</> : result.error ? "이번엔 못 찾았어요" : "✓ 찾았다!"}
              </span>
              <ul className="mt-2 space-y-1 text-[11.5px] leading-snug">
                {result
                  ? result.candidates.slice(0, 3).map((c) => <li key={c.name} className="ct-rise">✓ {c.name}</li>)
                  : <li className="line-clamp-4" style={{ color: SUB }}>{task.instruction}</li>}
              </ul>
            </section>
          );
        })}
      </div>

      <section className={`${CARD} mt-3 flex items-center gap-3 p-3 text-left`}>
        <img src="/art/inspector.webp" alt="" className={`w-[120px] ${step === 2 ? "ct-wiggle" : ""}`} />
        <div>
          <b className="text-[16px]">검사관냥</b>
          <p className="mt-1 text-[12.5px]" style={{ color: SUB }}>{step >= 2 ? "출처와 동선을 확인하고 있어요" : "담당냥의 보고를 기다려요"}</p>
        </div>
      </section>

      <ol className={`${CARD} mt-3 flex justify-between px-4 py-3 text-[11px] font-bold`}>
        {["취향 정리", "장소 찾기", "출처 검사", "일정 완성"].map((label, i) => (
          <li key={label} className="flex flex-col items-center gap-1">
            <span className={`grid h-6 w-6 place-items-center rounded-full ${i === step ? "animate-pulse" : ""}`} style={{ background: i < step ? "#B9CDB0" : "#fff", border: `3px solid ${i < step ? "#B9CDB0" : i === step ? "#FFB7A0" : "#DDD3CA"}` }}>{i < step ? "✓" : ""}</span>
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ResultHead() {
  return (
    <div className="mt-4 text-center">
      <h2 className="text-[24px] font-extrabold tracking-tight">우리의 후쿠오카, 준비 완료!</h2>
      <p className="mt-1 text-[13px]" style={{ color: SUB }}>담당냥이 찾고 검사관냥이 확인했어요 ♡</p>
    </div>
  );
}

export function RouteCard({ names, map }: { names: string[]; map: React.ReactNode }) {
  return (
    <section className={`${CARD} mt-3 p-3`}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-extrabold">📍 오늘의 루트</h3>
        <span className="text-[11px]" style={{ color: SUB }}>번호 순서대로 다녀요</span>
      </div>
      <div className="relative z-0 mt-2 h-[320px] overflow-hidden rounded-[18px]">{map}</div>
      <ol className="mt-2 flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
        {names.map((n, i) => <li key={`${n}-${i}`} className="rounded-full px-2.5 py-1" style={{ background: "#FFF0E9" }}>{i + 1}. {n}</li>)}
      </ol>
      <img src="/art/route.webp" alt="" className="mt-2 w-full rounded-[18px]" />
    </section>
  );
}

export function Findings({ team }: { team: TeamState }) {
  const rejected = [...new Set(team.reviews.flatMap((r) => Object.values(r.rejected).flat()))];
  const roles = team.tasks.map((t) => t.role);
  const last = team.reviews.at(-1);
  const again = team.results.some((r) => r.round > 1);
  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {roles.map((role, i) => {
          const found = team.results.findLast((r) => r.role === role)?.candidates.find((c) => !rejected.includes(c.name) && isLink(c.source_url));
          return (
            <section key={role} className={`${CARD} flex flex-col items-center p-3 text-center`}>
              <div className="flex items-center gap-1.5">
                <img src={face(i)} alt="" className="h-9 w-9 object-contain" />
                <b className="text-[13px]">{NAME[role] ?? role}의 발견</b>
              </div>
              <img src={`/art/${ART[role] ?? "ramen"}.webp`} alt="" className="my-2 h-[72px] object-contain" />
              {found ? (
                <>
                  <p className="w-full rounded-full px-2 py-1 text-[12px] font-bold" style={{ background: "#E9E2FA" }}>{found.name}</p>
                  <a href={found.source_url} target="_blank" rel="noreferrer noopener" className="mt-1.5 w-full rounded-full py-1.5 text-[12px] font-bold" style={{ background: "#D8E4D3" }}>출처 보기 ↗</a>
                </>
              ) : <p className="text-[12px]" style={{ color: SUB }}>확인된 곳이 없어요</p>}
            </section>
          );
        })}
      </div>

      <section className={`${CARD} mt-3 flex items-center gap-3 p-3`}>
        <img src={rejected.length ? "/art/reject.webp" : "/art/inspector.webp"} alt={rejected.length ? "반려 도장을 찍는 고양이" : "도장을 든 고양이"} className="ct-slam w-[130px] shrink-0" />
        <div className="min-w-0 text-[12px]">
          <b className="text-[14px]">{rejected.length ? "출처 없는 후보는 제외했어요" : "검사관냥의 점검 결과"}</b>
          {rejected.length > 0 && <p className="mt-1 line-through" style={{ color: SUB }}>{rejected.join(", ")}</p>}
          {again && <p className="mt-1 font-bold" style={{ color: "#B85C45" }}>→ 담당냥에게 다시 맡겼어요</p>}
          <p className="mt-1" style={{ color: SUB }}>
            {last?.issues.length ? `남은 확인 사항 ${last.issues.length}건: ${[...new Set(last.issues.map((x) => `${x.day}일차 ${x.kind}`))].join(", ")}` : "점검에서 남은 문제가 없어요."}
          </p>
        </div>
      </section>
    </>
  );
}
