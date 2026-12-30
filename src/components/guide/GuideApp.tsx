"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CatSticker, HeroArt, Icon, RouteMap, type Stop } from "./art";
import s from "./guide.module.css";

type Day = {
  area: string;
  weather: string;
  hero: { title: string; sub: string; guide: string[] };
  route: Stop[];
  food: { title: string; desc: string; rating: string };
  budget: { food: number; shopping: number; transit: number };
  stamps: string[];
};

const LIMIT = 30000;

const DAYS: Day[] = [
  {
    area: "하카타 & 나카스", weather: "⛅ 16°C 살짝 구름",
    hero: { title: "하카타 골목 산책과 나카스의 밤", sub: "쿠시다 신사에서 야타이까지 · 16°C", guide: ["쿠시다 신사에서 천천히 시작해요.", "캐널시티에서 분수쇼를 보고 쉬어 가요.", "해가 지면 나카스 야타이에서 라멘 한 그릇!"] },
    route: [{ name: "하카타역", icon: "bag" }, { name: "쿠시다 신사", icon: "torii" }, { name: "캐널시티", icon: "tree" }, { name: "나카스 야타이", icon: "ramen" }],
    food: { title: "하카타 라멘 & 야타이", desc: "진한 돈코츠와 포장마차 감성", rating: "4.8" },
    budget: { food: 5400, shopping: 3000, transit: 1200 },
    stamps: ["하카타 라멘", "쿠시다 신사", "캐널시티 분수쇼", "나카스 야타이"],
  },
  {
    area: "텐진 & 다이묘", weather: "☀️ 18°C 맑고 산들바람",
    hero: { title: "햇살 가득 오호리 공원 & 후쿠오카 타워", sub: "포근한 물가 산책 · 22°C", guide: ["오전에는 오호리 공원 호숫가를 걸어요.", "점심 뒤 다이묘 골목의 카페와 편집숍을 둘러봐요.", "노을 시간에 맞춰 후쿠오카 타워로 가요."] },
    route: [{ name: "오호리 공원", icon: "tree" }, { name: "다이묘", icon: "matcha" }, { name: "텐진", icon: "ramen" }, { name: "돈키호테", icon: "bag" }],
    food: { title: "하카타 맛집 & 카페", desc: "꼭 먹어볼 라멘과 달콤한 간식", rating: "4.9" },
    budget: { food: 6200, shopping: 4300, transit: 2000 },
    stamps: ["하카타 라멘", "돈키호테 쇼핑", "다이묘 카페", "나카스 야타이"],
  },
  {
    area: "다자이후", weather: "🌸 17°C 꽃바람",
    hero: { title: "매화 향 따라 다자이후 나들이", sub: "참배길 간식 산책 · 17°C", guide: ["텐진에서 니시테쓰 전철을 타고 출발해요.", "참배길에서 따끈한 우메가에모치를 맛봐요.", "텐만구를 둘러보고 규슈 국립박물관까지."] },
    route: [{ name: "텐진역", icon: "bag" }, { name: "참배길", icon: "parfait" }, { name: "다자이후", icon: "torii" }, { name: "박물관", icon: "tree" }],
    food: { title: "참배길 디저트", desc: "우메가에모치와 말차 한 잔", rating: "4.7" },
    budget: { food: 3800, shopping: 2500, transit: 1100 },
    stamps: ["우메가에모치", "다자이후 텐만구", "말차 카페", "규슈 국립박물관"],
  },
];

const EXTRA: Day = {
  area: "자유 일정", weather: "🌤️ 날씨 확인 전",
  hero: { title: "마음 가는 대로, 여유로운 하루", sub: "가고 싶은 곳을 담아 보세요", guide: ["아래 + 버튼으로 장소를 추가해 보세요."] },
  route: [{ name: "하카타", icon: "bag" }, { name: "텐진", icon: "yatai" }],
  food: { title: "새로운 맛 찾기", desc: "오늘 먹고 싶은 걸 골라요", rating: "-" },
  budget: { food: 0, shopping: 0, transit: 0 },
  stamps: [],
};

const NAV: [string, string][] = [["홈", "M4 11l8-7 8 7v9h-5v-6H9v6H4z"], ["일정", "M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11zm0-8.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z"], ["저장", "M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zm0 0v13"], ["마이", "M5 9V4l4 3h6l4-3v5c2 6-2 11-7 11S3 15 5 9zm4 3h0m6 0h0m-5 3q2 2 4 0"]];

const rise = (i: number) => ({ "--d": `${i * 90}ms` }) as CSSProperties;

export function GuideApp() {
  const [days, setDays] = useState(DAYS);
  const [day, setDay] = useState(1);
  const [query, setQuery] = useState("");
  const [done, setDone] = useState<Record<string, boolean>>({ "1:하카타 라멘": true, "1:돈키호테 쇼핑": true });
  const [sheet, setSheet] = useState<null | "guide" | "map" | "add" | "저장" | "마이">(null);
  const [nav, setNav] = useState("홈");
  const [draft, setDraft] = useState("");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [pill, setPill] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const el = tabs.current[day];
    if (!el) return;
    setPill({ left: el.offsetLeft, width: el.offsetWidth });
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [day, days.length]);

  const d = days[day];
  const spent = d.budget.food + d.budget.shopping + d.budget.transit;
  const q = query.trim();
  const found = q ? days.flatMap((x, i) => x.stamps.concat(x.route.map((r) => r.name)).filter((n) => n.includes(q)).map((n) => ({ i, n }))) : [];
  const checked = days.flatMap((x, i) => x.stamps.filter((n) => done[`${i}:${n}`]).map((n) => `Day ${i + 1} · ${n}`));

  const addSpot = () => {
    const name = draft.trim();
    if (!name || d.stamps.includes(name)) return;
    setDays((all) => all.map((x, i) => (i === day ? { ...x, stamps: [...x.stamps, name] } : x)));
    setDraft("");
    setSheet(null);
  };

  const sheetBody: Record<string, [string, ReactNode]> = {
    guide: [d.hero.title, <ol key="g" className={s.list}>{d.hero.guide.map((g, i) => <li key={g}><b>{i + 1}</b>{g}</li>)}</ol>],
    map: [`${d.area} 동선`, <RouteMap key="m" stops={d.route} labels />],
    add: [`Day ${day + 1}에 장소 추가`, (
      <form key="a" className={s.addForm} onSubmit={(e) => { e.preventDefault(); addSpot(); }}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="예: 텐진 지하상가" aria-label="장소 이름" autoFocus maxLength={20} />
        <button className={s.peach}>담기</button>
      </form>
    )],
    저장: ["도장 찍은 곳", checked.length ? <ul key="s" className={s.list}>{checked.map((n) => <li key={n}>🌸 {n}</li>)}</ul> : <p key="s">아직 찍은 도장이 없어요.</p>],
    마이: ["나의 여행", <p key="p">후쿠오카 {days.length}일 · 도장 {checked.length}개를 모았어요.</p>],
  };

  return (
    <div className={s.page}>
      <div className={s.app}>
        <header className={s.header}>
          <div className={s.headMain}>
            <h1>Fukuoka Guide <span aria-hidden>✿</span></h1>
            <label className={s.search}>
              <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="6.500" /><path d="M16 16l4 4" /></svg>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="장소, 카페, 라멘 검색…" aria-label="장소 검색" />
            </label>
          </div>
          <div className={s.sticker}><CatSticker /></div>
          {q && (
            <ul className={s.results}>
              {found.length ? found.slice(0, 5).map((f) => (
                <li key={`${f.i}${f.n}`}><button onClick={() => { setDay(f.i); setQuery(""); }}><span>Day {f.i + 1}</span>{f.n}</button></li>
              )) : <li className={s.empty}>찾는 곳이 없어요</li>}
            </ul>
          )}
        </header>

        <div className={s.tabs} role="tablist" aria-label="여행 날짜">
          <span className={s.pill} style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} />
          {days.map((_, i) => (
            <button key={i} ref={(el) => { tabs.current[i] = el; }} role="tab" aria-selected={i === day} onClick={() => setDay(i)}>
              {i === day && "☆ "}Day {i + 1}
            </button>
          ))}
          {days.length < 7 && <button aria-label="날짜 추가" className={s.addDay} onClick={() => { setDays([...days, EXTRA]); setDay(days.length); }}>＋</button>}
        </div>

        <p className={s.summary}>Day {day + 1} · {d.area}<span>{d.weather}</span></p>

        <main key={day}>
          <section className={`${s.card} ${s.hero} ${s.rise}`} style={rise(0)}>
            <i className={s.tape} aria-hidden />
            <div className={s.art}><HeroArt /></div>
            <h2>{d.hero.title}</h2>
            <div className={s.heroFoot}>
              <p>{d.hero.sub}</p>
              <button className={s.peach} onClick={() => setSheet("guide")}>가이드 보기 ›</button>
            </div>
          </section>

          <div className={s.bento}>
            <div className={s.col}>
              <section className={`${s.card} ${s.rise}`} style={rise(1)}>
                <h3>오늘의 루트</h3>
                <RouteMap stops={d.route} />
                <button className={s.sage} onClick={() => setSheet("map")}>전체 지도 보기</button>
              </section>

              <section className={`${s.card} ${s.rise}`} style={rise(3)}>
                <h3>여행 예산</h3>
                <p className={s.money}><b>¥{spent.toLocaleString()}</b> / ¥{LIMIT.toLocaleString()}</p>
                {([["식비", d.budget.food, "#FFCBB8"], ["쇼핑", d.budget.shopping, "#FFE89E"], ["교통", d.budget.transit, "#E9E2FA"]] as const).map(([name, value, color]) => (
                  <div key={name} className={s.bar}>
                    <span>{name}</span><em>¥{value.toLocaleString()}</em>
                    <div><i style={{ width: `${spent ? (value / spent) * 100 : 0}%`, background: color }} /></div>
                  </div>
                ))}
              </section>
            </div>

            <div className={s.col}>
              <section className={`${s.card} ${s.rise}`} style={rise(2)}>
                <svg viewBox="-18 -20 144 40" width="100%" aria-hidden>
                  {(["ramen", "matcha", "parfait", "yatai"] as const).map((n, i) => <g key={n} transform={`translate(${i * 36} 0)`}><Icon name={n} /></g>)}
                </svg>
                <h3>{d.food.title}</h3>
                <p className={s.desc}>{d.food.desc}</p>
                <p className={s.rating}>★ {d.food.rating}</p>
              </section>

              <section className={`${s.card} ${s.rise}`} style={rise(4)}>
                <h3>오늘의 스탬프</h3>
                {d.stamps.length === 0 && <p className={s.desc}>+ 버튼으로 장소를 담아 보세요.</p>}
                <ul className={s.stamps}>
                  {d.stamps.map((name) => {
                    const key = `${day}:${name}`;
                    return (
                      <li key={name}>
                        <button aria-pressed={!!done[key]} onClick={() => setDone((m) => ({ ...m, [key]: !m[key] }))}>
                          <span className={s.check}>{done[key] && <span className={s.stamp}>DONE</span>}</span>
                          {name}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          </div>
        </main>

        <nav className={s.dock} aria-label="하단 메뉴">
          {NAV.map(([label, path], i) => (
            <FragmentWithAdd key={label} add={i === 2} onAdd={() => setSheet("add")}>
              <button
                aria-current={nav === label}
                onClick={() => {
                  setNav(label);
                  if (label === "저장" || label === "마이") setSheet(label);
                  else window.scrollTo({ top: label === "홈" ? 0 : 420, behavior: "smooth" });
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden><path d={path} /></svg>
                {label}
              </button>
            </FragmentWithAdd>
          ))}
        </nav>

        {sheet && (
          <div className={s.dim} onClick={() => { setSheet(null); setNav("홈"); }}>
            <div className={s.sheet} role="dialog" aria-label={sheetBody[sheet][0]} onClick={(e) => e.stopPropagation()}>
              <div className={s.sheetHead}>
                <h2>{sheetBody[sheet][0]}</h2>
                <button aria-label="닫기" onClick={() => { setSheet(null); setNav("홈"); }}>✕</button>
              </div>
              {sheetBody[sheet][1]}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FragmentWithAdd({ add, onAdd, children }: { add: boolean; onAdd: () => void; children: ReactNode }) {
  return (
    <>
      {add && <button className={s.plus} aria-label="장소 추가" onClick={onAdd}>＋</button>}
      {children}
    </>
  );
}
