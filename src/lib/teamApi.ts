// 에이전트 팀 서버(app.py)를 부르고 진행 상황을 한 줄씩 받는다.

export type TeamTask = { role: string; instruction: string };

export type WorkerResult = {
  role: string;
  instruction: string;
  round: number;
  feedback: string;
  started: number;
  ended: number;
  candidates: { name: string; cost_jpy: number; source_url: string; lat?: number | null; lng?: number | null; reason?: string }[];
  not_found: string;
  searches: number;
  coord_lookups: number;
  tokens: number;
  error: string;
};

export type Review = {
  issues: { day: number; kind: string; detail: string }[];
  redo_workers: Record<string, string>;
  redo_synthesize: boolean;
  rejected: Record<string, string[]>;
};

export type TeamState = {
  startedAt: number;
  tasks: TeamTask[];
  results: WorkerResult[];
  reviews: Review[];
  done: boolean;
  replay: boolean;
};

type TeamEvent =
  | { type: "start"; at: number }
  | { type: "plan"; tasks: TeamTask[] }
  | { type: "worker"; result: WorkerResult }
  | { type: "synthesize" }
  | { type: "review"; review: Review }
  | { type: "done"; itinerary: unknown[]; totalDurationMs: number }
  | { type: "error"; message: string };

const API = process.env.NEXT_PUBLIC_TEAM_API ?? "http://localhost:8000";

export async function runTeam(
  body: unknown,
  replay: string | null,
  onState: (state: TeamState) => void,
): Promise<{ itinerary: unknown[]; totalDurationMs: number }> {
  const res = replay
    ? await fetch(`${API}/replay/${encodeURIComponent(replay)}`)
    : await fetch(`${API}/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail ?? "에이전트 팀 서버에 연결하지 못했어요.");
  }

  let state: TeamState = { startedAt: 0, tasks: [], results: [], reviews: [], done: false, replay: !!replay };
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const raw of lines.filter(Boolean)) {
      const event = JSON.parse(raw) as TeamEvent;
      if (event.type === "error") throw new Error(event.message);
      if (event.type === "done") {
        onState({ ...state, done: true });
        return event;
      }
      if (event.type === "start") state = { ...state, startedAt: event.at };
      if (event.type === "plan") state = { ...state, tasks: event.tasks };
      if (event.type === "worker") state = { ...state, results: [...state.results, event.result] };
      if (event.type === "review") state = { ...state, reviews: [...state.reviews, event.review] };
      onState(state);
    }
  }
  throw new Error("연결이 중간에 끊겼어요. 다시 시도해 주세요.");
}
