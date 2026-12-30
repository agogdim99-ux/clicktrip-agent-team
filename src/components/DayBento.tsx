"use client";

import { useState } from "react";
import { catLabel } from "@/data/savedPlaces";
import type { DayPlan } from "@/lib/agent";

// 만들어진 하루 일정을 다이어리 카드로 보여 준다. 숫자와 장소는 모두 일정에서 가져온다.
const CARD = "ct-rise rounded-[24px] bg-white p-3.5 shadow-[0_8px_28px_rgba(160,120,90,0.12)]";

export function DayBento({ day, plan }: { day: number; plan: DayPlan }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const places = plan.places;
  const cost = { 식비: 0, 쇼핑: 0, "관광·기타": 0 };
  for (const p of places) {
    const jpy = (p as unknown as { costJpy?: number }).costJpy ?? 0;
    const label = catLabel(p.category);
    const key = ["맛집", "카페", "디저트", "이자카야"].includes(label) ? "식비" : label === "쇼핑" ? "쇼핑" : "관광·기타";
    cost[key] += jpy;
  }
  const total = cost.식비 + cost.쇼핑 + cost["관광·기타"];
  const stamped = places.filter((p) => done[`${day}:${p.name}`]).length;

  return (
    <div>
      <div className="mt-3 grid grid-cols-2 items-start gap-3">
        <div className="flex flex-col gap-3">
          <section className={CARD}>
            <h3 className="mb-1 text-[14px] font-extrabold">오늘의 예산</h3>
            <p className="text-[18px] font-extrabold">¥{total.toLocaleString()}</p>
            <p className="text-[11px]" style={{ color: "#857A73" }}>1인 · 장소 예상 비용</p>
            {Object.entries(cost).map(([name, value], i) => (
              <div key={name} className="mt-2 text-[11.5px]">
                <div className="flex justify-between"><span>{name}</span><span>¥{value.toLocaleString()}</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full" style={{ background: "#F8F0E8" }}>
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${total ? (value / total) * 100 : 0}%`, background: ["#FFCBB8", "#FFE89E", "#E9E2FA"][i] }} />
                </div>
              </div>
            ))}
          </section>
        </div>

        <section className={CARD}>
          <h3 className="text-[14px] font-extrabold">스탬프 체크</h3>
          <p className="mb-1 text-[11px]" style={{ color: "#857A73" }}>{stamped} / {places.length}곳 다녀왔어요</p>
          <ul>
            {places.map((p, i) => {
              const key = `${day}:${p.name}`;
              return (
                <li key={`${p.name}-${i}`}>
                  <button aria-pressed={!!done[key]} onClick={() => setDone((m) => ({ ...m, [key]: !m[key] }))} className="flex w-full items-center gap-2 py-1.5 text-left text-[12.5px] font-semibold">
                    <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full border-dashed" style={{ borderWidth: done[key] ? 0 : 1.5, borderColor: "#D9C7B8" }}>
                      {done[key] && <span className="ct-stamp">DONE</span>}
                    </span>
                    {p.name}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
