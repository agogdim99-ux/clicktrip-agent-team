// 가이드 화면의 일러스트. 모두 SVG라 어느 해상도에서도 선명하다.

const LINE = "#8A6F62";
const line = { stroke: LINE, strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function CatSticker() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/art/cats.webp" alt="베레모를 쓰고 손잡은 고양이 두 마리" width={118} height={92} style={{ height: "auto" }} />;
}

export function HeroArt() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/art/hero.webp" alt="오호리 공원과 후쿠오카 타워, 고양이 두 마리" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "70% center", display: "block" }} />;
}

// 지도 위에서도 쓰는 작은 아이콘 (중심이 0,0)
export function Icon({ name }: { name: "torii" | "ramen" | "tree" | "bag" | "matcha" | "parfait" | "yatai" }) {
  const p = { ...line, strokeWidth: 1.4 };
  switch (name) {
    case "torii":
      return <g {...p} fill="#FFB7A3"><path d="M-14-11q14 4 28 0l-1 5h-26zM-9-6h4v17h-4zM5-6h4v17H5zM-11-1h22v3h-22z" /></g>;
    case "ramen":
      return <g {...p}><path d="M-3-13q4 3 0 7M4-13q4 3 0 7" fill="none" /><path d="M-13-3h26q-1 14-13 14t-13-14z" fill="#FFE3D6" /><ellipse cy="-3" rx="13" ry="4" fill="#FFF0C9" /><circle cx="4" cy="-3" r="3" fill="#fff" /><path d="M3 -6l11-8M6-4l11-7" fill="none" /></g>;
    case "tree":
      return <g {...p}><path d="M0 4v9" fill="none" /><path d="M-11 4q-6-8 3-11 0-9 8-7 9-2 8 7 9 3 3 11z" fill="#C4DAB4" /></g>;
    case "bag":
      return <g {...p}><path d="M-10-5h20l2 17h-24z" fill="#FFE89E" /><path d="M-5-3v-5q0-5 5-5t5 5v5" fill="none" /><path d="M0 5c3-4 7 0 0 4-7-4-3-8 0-4z" fill="#FFAFA0" stroke="none" /></g>;
    case "matcha":
      return <g {...p}><path d="M-8-6h16l-3 18h-10z" fill="#D8E4D3" /><path d="M-9-6q2-6 9-6t9 6z" fill="#F4FAEF" /><path d="M2-10l5-8" fill="none" /></g>;
    case "parfait":
      return <g {...p}><path d="M-9-2h18l-7 9v5h5m-10 0h5v-5z" fill="#FFF" /><circle cx="-4" cy="-6" r="5" fill="#E9E2FA" /><circle cx="4" cy="-6" r="5" fill="#FFCBD4" /><circle cy="-11" r="3" fill="#FF9C8F" /></g>;
    case "yatai":
      return <g {...p}><path d="M-13-4l3-8h20l3 8z" fill="#FFB7A3" /><path d="M-13-4q3 5 6.500 0 3 5 6.500 0 3 5 6.500 0 3 5 6.500 0" fill="#FFF3EC" /><path d="M-10 0v12M10 0v12" fill="none" /><path d="M-12 4h24v5h-24z" fill="#F4D9B5" /></g>;
  }
}

export type IconName = Parameters<typeof Icon>[0]["name"];
export type Stop = { name: string; icon: IconName };

// 수채화 느낌의 동선 지도. 장소를 순서대로 점선으로 잇는다.
export function RouteMap({ stops, labels = false }: { stops: Stop[]; labels?: boolean }) {
  const spots = [[30, 92], [68, 40], [116, 78], [148, 30], [152, 104], [96, 118]].slice(0, stops.length);
  const path = spots.map(([x, y], i) => (i ? `Q${(spots[i - 1][0] + x) / 2 + (i % 2 ? -18 : 18)} ${(spots[i - 1][1] + y) / 2} ${x} ${y}` : `M${x} ${y}`)).join(" ");
  return (
    <svg viewBox="0 0 180 140" width="100%" role="img" aria-label={`동선 지도: ${stops.map((s) => s.name).join(", ")}`}>
      <rect width="180" height="140" rx="16" fill="#FBF6EA" />
      <path d="M-5 20q40-18 62 4t-8 38Q8 76-5 58zM120 140q-8-34 30-40t35 6v34z" fill="#D8E4D3" opacity=".8" />
      <path d="M180 0v52q-30 8-46-14T96 0zM0 112q30-8 46 8t30 20H0z" fill="#CFE6EE" opacity=".8" />
      <path d="M0 70q50 14 92-4t88 4M62 0q-8 60 24 140" fill="none" stroke="#fff" strokeWidth="6" />
      <path d={path} fill="none" stroke="#E58E78" strokeWidth="2.200" strokeDasharray="1 6" strokeLinecap="round" />
      {stops.slice(0, spots.length).map((s, i) => (
        <g key={`${i}-${s.name}`} transform={`translate(${spots[i][0]} ${spots[i][1]})`}>
          <circle r="16" fill="#fff" opacity=".85" />
          <g transform="scale(.85)"><Icon name={s.icon} /></g>
          {labels && <text y="25" textAnchor="middle" fontSize="7.500" fontWeight="700" fill="#3E3835" stroke="#fff" strokeWidth="2.500" paintOrder="stroke">{i + 1}. {s.name}</text>}
        </g>
      ))}
    </svg>
  );
}
