"use client";

// 코디네이터가 나눈 일, 담당마다 받은 지시와 돌려준 결과, 동시 실행 시간 막대, 점검 결과를 보여 준다.

import type { TeamState } from "@/lib/teamApi";

const ICON: Record<string, string> = {
  맛집: "🍜", "카페·디저트": "🍰", 관광: "⛩️", 쇼핑: "🛍️", 야경: "🌃", 온천: "♨️",
};
const C = { ink: "#3E3835", sub: "#857A73", border: "#F3E7DC", bg: "#FFFBF6", btn: "#B85C45", warn: "#B45309", bad: "#DC2626" };

export function TeamBoard({ team }: { team: TeamState }) {
  const origin = team.results.length ? Math.min(...team.results.map((r) => r.started)) : 0;
  const span = team.results.length ? Math.max(1, Math.max(...team.results.map((r) => r.ended)) - origin) : 1;
  const waiting = team.tasks.filter((t) => !team.results.some((r) => r.role === t.role));
  const status = team.done
    ? "일정 완성"
    : !team.tasks.length
      ? "코디네이터가 일을 나누는 중…"
      : waiting.length
        ? `담당 ${waiting.length}명이 동시에 조사 중…`
        : "일정을 묶고 점검하는 중…";

  return (
    <section className="mt-4 rounded-xl p-4" style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold">에이전트 팀</h2>
        <span className="text-[12px] font-semibold" style={{ color: C.sub }} aria-live="polite">{status}</span>
      </div>
      {team.replay && (
        <p className="mt-1 text-[12px] font-semibold" style={{ color: C.warn }}>저장해 둔 실행을 다시 보여 주는 중이에요 (AI를 새로 호출하지 않아요)</p>
      )}

      <ul className="mt-3 space-y-2">
        {waiting.map((task) => (
          <li key={task.role} className="rounded-lg bg-white p-3">
            <p className="text-[13px] font-bold">{ICON[task.role]} {task.role} 담당 <span className="animate-pulse font-medium" style={{ color: C.sub }}>조사 중</span></p>
            <p className="mt-1 text-[12px]" style={{ color: C.sub }}>받은 일: {task.instruction}</p>
          </li>
        ))}
        {team.results.map((r, i) => (
          <li key={`${r.role}-${r.round}-${i}`} className="rounded-lg bg-white p-3">
            <p className="text-[13px] font-bold">
              {ICON[r.role]} {r.role} 담당
              {r.round > 1 && <span className="ml-1.5" style={{ color: C.warn }}>다시 맡김</span>}
              <span className="ml-1.5 font-medium" style={{ color: r.error ? C.bad : C.sub }}>
                {r.error ? "실패" : `후보 ${r.candidates.length}곳`} · 검색 {r.searches}번 · 토큰 {r.tokens.toLocaleString()} · {(r.ended - r.started).toFixed(0)}초
              </span>
            </p>
            <div className="relative mt-2 h-2 rounded-full" style={{ background: C.bg }} role="img" aria-label={`${r.role} 담당 작업 시간`}>
              <div
                className="absolute h-2 rounded-full"
                style={{
                  left: `${((r.started - origin) / span) * 100}%`,
                  width: `${Math.max(2, ((r.ended - r.started) / span) * 100)}%`,
                  background: r.error ? C.bad : C.btn,
                }}
              />
            </div>
            <details className="mt-2 text-[12px]" style={{ color: C.sub }}>
              <summary className="cursor-pointer font-semibold">받은 일과 돌려준 결과</summary>
              <p className="mt-1">받은 일: {r.instruction}</p>
              {r.feedback && <p className="mt-1" style={{ color: C.warn }}>다시 맡긴 이유: {r.feedback}</p>}
              <ul className="mt-1 list-disc pl-4">
                {r.candidates.map((c) => (
                  <li key={c.name}>
                    {c.name} · {c.cost_jpy.toLocaleString()}엔{" "}
                    {/^https?:\/\//.test(c.source_url) && (
                      <a href={c.source_url} target="_blank" rel="noreferrer noopener" className="underline">출처</a>
                    )}
                  </li>
                ))}
              </ul>
              {r.not_found && <p className="mt-1">찾지 못한 점: {r.not_found}</p>}
              {r.error && <p className="mt-1" style={{ color: C.bad }}>{r.error}</p>}
            </details>
          </li>
        ))}
      </ul>

      {team.reviews.map((review, i) => {
        const again = [...Object.keys(review.redo_workers), ...(review.redo_synthesize ? ["종합"] : [])];
        const rejected = Object.values(review.rejected).flat();
        return (
          <div key={i} className="mt-2 rounded-lg bg-white p-3 text-[12px]" style={{ color: C.sub }}>
            <p className="text-[13px] font-bold" style={{ color: C.ink }}>
              🔎 점검 {i + 1}: {review.issues.length ? `문제 ${review.issues.length}건` : "문제 없음"}
              {again.length > 0 && <span className="ml-1.5" style={{ color: C.warn }}>→ {again.join(", ")}에게 다시 맡김</span>}
            </p>
            {review.issues.map((x, j) => (
              <p key={j} className="mt-0.5">{x.day}일차 {x.kind}: {x.detail}</p>
            ))}
            {rejected.length > 0 && <p className="mt-0.5">출처를 확인하지 못해 뺀 곳: {rejected.join(", ")}</p>}
          </div>
        );
      })}
    </section>
  );
}
