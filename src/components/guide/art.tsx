// 가이드 화면의 일러스트. 모두 SVG라 어느 해상도에서도 선명하다.

const LINE = "#8A6F62";
const line = { stroke: LINE, strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Cat({ x, y, s = 1, fur, patch, beret, flip = false }: { x: number; y: number; s?: number; fur: string; patch: string; beret: string; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d="M17 28c10-2 14-10 10-16" fill="none" stroke={fur} strokeWidth="7" strokeLinecap="round" />
      <path d="M-17 40c-2-20 6-28 17-28s19 8 17 28z" fill={fur} {...line} />
      <ellipse cx="-8" cy="40" rx="6" ry="3.5" fill="#fff" {...line} />
      <ellipse cx="8" cy="40" rx="6" ry="3.5" fill="#fff" {...line} />
      <path d="M-21 -2l-2-19 15 8zM21 -2l2-19-15 8z" fill={fur} {...line} />
      <path d="M-19 -5l-1-10 8 5zM19 -5l1-10-8 5z" fill="#FFCBB8" />
      <ellipse cx="0" cy="3" rx="23" ry="19" fill={fur} {...line} />
      <path d="M-20 -5q9-11 19-10-2 11-19 10z" fill={patch} />
      <path d="M-12 2q3-3.500 6 0M6 2q3-3.500 6 0" fill="none" {...line} />
      <path d="M-4 8q2 3 4 0 2 3 4 0" fill="none" {...line} />
      <ellipse cx="-15" cy="9" rx="4.500" ry="2.800" fill="#FFB3A7" opacity=".75" />
      <ellipse cx="15" cy="9" rx="4.500" ry="2.800" fill="#FFB3A7" opacity=".75" />
      <path d="M-15 -13c-1-10 24-15 30-4 1 4-4 5-8 4q-11-3-22 0z" fill={beret} {...line} />
      <path d="M2 -22l2-4" fill="none" {...line} />
    </g>
  );
}

function Pair({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <Cat x={0} y={0} fur="#FFF6E6" patch="#F4E3C6" beret="#C9BFE4" />
      <Cat x={42} y={2} fur="#F9CE92" patch="#EFB36C" beret="#B9A8D6" flip />
      <ellipse cx="21" cy="27" rx="8" ry="4" fill="#fff" {...line} />
    </g>
  );
}

export function CatSticker() {
  return (
    <svg viewBox="-32 -34 112 84" width="108" height="81" role="img" aria-label="베레모를 쓰고 손잡은 고양이 두 마리">
      <g style={{ filter: "drop-shadow(0 3px 5px rgba(120,90,70,.18))" }}>
        <g stroke="#fff" strokeWidth="9" strokeLinejoin="round" fill="#fff">
          <ellipse cx="0" cy="4" rx="24" ry="22" /><ellipse cx="42" cy="6" rx="24" ry="22" />
          <rect x="-16" y="14" width="74" height="28" rx="14" />
        </g>
        <Pair x={0} y={0} />
      </g>
      <path d="M17 -26c4-5 9 0 4 4l-4 3-4-3c-5-4 0-9 4-4z" fill="#FFAFA0" />
    </svg>
  );
}

const petal = (x: number, y: number, r = 6, c = "#FFC9CC") => (
  <g key={`${x}-${y}`} fill={c}>
    {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx={x} cy={y - r * 0.7} rx={r * 0.45} ry={r * 0.7} transform={`rotate(${a} ${x} ${y})`} />)}
    <circle cx={x} cy={y} r={r * 0.25} fill="#FFE89E" />
  </g>
);

export function HeroArt() {
  return (
    <svg viewBox="0 0 360 180" width="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="오호리 공원 호수와 후쿠오카 타워, 고양이 두 마리">
      <rect width="360" height="180" fill="#DDEFF6" />
      <path d="M20 42q8-14 22-6 10-12 22 0 14-2 14 10H20zM210 28q8-12 20-4 10-10 20 2 12 0 10 8h-52z" fill="#fff" opacity=".9" />
      <g fill="#C7D9E4">
        {[[20, 70, 18, 40], [42, 82, 22, 30], [68, 62, 16, 50], [150, 78, 20, 34], [174, 66, 14, 46], [192, 84, 24, 28]].map(([x, y, w, h]) => <rect key={x} x={x} y={y} width={w} height={h} rx="2" />)}
      </g>
      <g>
        <path d="M108 112L116 28l8 84z" fill="#A9CBE0" {...line} strokeWidth="1.2" />
        <path d="M116 28V10M112 50h8M111 68h10M110 86h12" fill="none" {...line} strokeWidth="1.2" />
      </g>
      <path d="M0 108q40-20 82-4t90-2q50-14 100 0t88-6v30H0z" fill="#CBDDB9" />
      <path d="M0 118q90-10 180 0t180-4v66H0z" fill="#BFE0EA" />
      <path d="M30 136h40M96 150h54M50 164h30M170 134h28" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" />
      <path d="M0 162q70-22 150-6t210-8v32H0z" fill="#E9E0C4" />

      <path d="M340 180q-22-60-2-124M336 100l-30-24M338 82l20-22" fill="none" stroke="#B68F7E" strokeWidth="5" strokeLinecap="round" />
      {[[300, 66], [318, 52], [336, 44], [354, 56], [344, 80], [308, 86], [326, 72], [356, 30], [286, 50]].map(([x, y]) => petal(x, y, 11))}
      {[[258, 34], [270, 92], [232, 56]].map(([x, y]) => petal(x, y, 4))}
      <Pair x={244} y={122} s={1.05} />
      <g {...line} strokeWidth="1.200">
        <path d="M309 140l6 16 6-16z" fill="#F4D3A0" /><circle cx="315" cy="136" r="7" fill="#FFCBD4" />
      </g>
    </svg>
  );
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
        <g key={s.name} transform={`translate(${spots[i][0]} ${spots[i][1]})`}>
          <circle r="16" fill="#fff" opacity=".85" />
          <g transform="scale(.85)"><Icon name={s.icon} /></g>
          {labels && <text y="25" textAnchor="middle" fontSize="7.500" fontWeight="700" fill="#3E3835" stroke="#fff" strokeWidth="2.500" paintOrder="stroke">{i + 1}. {s.name}</text>}
        </g>
      ))}
    </svg>
  );
}
