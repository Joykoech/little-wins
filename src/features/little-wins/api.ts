import type { Goal } from "./data";

// ─────────────────────────────────────────────────────────────
// HTTP client for the Express backend (server/)
//
// In development (`npm run dev`) the Vite dev server proxies /api and /socket.io
// to localhost:5000, so we call relative URLs and avoid CORS entirely. A
// production build calls VITE_API_URL, where the backend is deployed.
// ─────────────────────────────────────────────────────────────
// Checks MODE rather than DEV: in this project's production builds DEV is (wrongly) true.
// Must be written as `import.meta.env.VITE_API_URL` so the build can fill it in (see src/env.d.ts).
export const API_BASE =
  import.meta.env.MODE === "development"
    ? ""
    : // trim(): a stray space pasted into the host's dashboard would break every request
      (import.meta.env.VITE_API_URL ?? "").trim().replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export const UNREACHABLE_MESSAGE =
  "We couldn't reach the Little Wins server. Make sure the backend is running (npm run server:dev) and try again.";
const SERVER_ERROR_MESSAGE = "Something went wrong on our end. Please try again.";

type RequestOptions = { method?: string; token?: string | null; body?: unknown };

export async function apiRequest<T extends object>(
  path: string,
  { method = "GET", token, body }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(UNREACHABLE_MESSAGE, 0);
  }
  // The dev proxy (and most hosts) answer 502/503/504 when the backend is down
  if (res.status === 502 || res.status === 503 || res.status === 504) {
    throw new ApiError(UNREACHABLE_MESSAGE, res.status);
  }
  if (res.status === 204) return {} as T; // e.g. a successful delete has no body

  const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };
  if (!res.ok || !data.success) {
    // Only show the server's message for client errors; 5xx messages may be internal details
    throw new ApiError(
      res.status < 500 && data.message ? data.message : SERVER_ERROR_MESSAGE,
      res.status,
    );
  }
  return data as T;
}

// ── Goals (server/routes/goals.ts) ───────────────────────────
type GoalResponse = { goal: Goal };

export const goalsApi = {
  list: (token: string) => apiRequest<{ goals: Goal[] }>("/goals", { token }).then((r) => r.goals),
  create: (token: string, goal: Goal) =>
    apiRequest<GoalResponse>("/goals", { method: "POST", token, body: goal }).then((r) => r.goal),
  update: (token: string, goal: Goal) =>
    apiRequest<GoalResponse>(`/goals/${encodeURIComponent(goal.id)}`, {
      method: "PUT",
      token,
      body: goal,
    }).then((r) => r.goal),
  setMilestoneDone: (token: string, goalId: string, milestoneId: string, done: boolean) =>
    apiRequest<GoalResponse>(
      `/goals/${encodeURIComponent(goalId)}/milestones/${encodeURIComponent(milestoneId)}`,
      { method: "PATCH", token, body: { done } },
    ).then((r) => r.goal),
  remove: (token: string, goalId: string) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}`, { method: "DELETE", token }),
};

// ── Savings (server/routes/savings.ts) ───────────────────────
export type SavingsEntry = { date: string; amount: number };

export const savingsApi = {
  list: (token: string) =>
    apiRequest<{ entries: SavingsEntry[] }>("/savings", { token }).then((r) => r.entries),
  set: (token: string, date: string, amount: number) =>
    apiRequest(`/savings/${encodeURIComponent(date)}`, { method: "PUT", token, body: { amount } }),
  remove: (token: string, date: string) =>
    apiRequest(`/savings/${encodeURIComponent(date)}`, { method: "DELETE", token }),
};

// ── Circles and chat (server/routes/circles.ts) ──────────────
export type PersonDto = { id: string; displayName: string; initials: string; tone: string };
export type SharedGoalDto = {
  id: string;
  title: string;
  category: string;
  tone: string;
  progress: number;
  owner: PersonDto;
};
export type MessageDto = {
  id: string;
  circleId: string;
  author: PersonDto;
  content: string;
  kind: string;
  goal: SharedGoalDto | null;
  reactions: number;
  reacted: boolean;
  createdAt: string;
};
export type CircleDto = {
  id: string;
  name: string;
  description: string;
  emoji: string;
  tone: string;
  inviteCode: string;
  role: string;
  members: number;
  goalIds: string[];
  lastMessage: { author: string; content: string; kind: string; createdAt: string } | null;
  createdAt: string;
};
export type CircleDetailDto = CircleDto & {
  memberList: (PersonDto & { role: string })[];
  sharedGoals: SharedGoalDto[];
};

const circlePath = (id: string) => `/circles/${encodeURIComponent(id)}`;

export const circlesApi = {
  list: (token: string) =>
    apiRequest<{ circles: CircleDto[] }>("/circles", { token }).then((r) => r.circles),
  create: (token: string, input: { name: string; description: string }) =>
    apiRequest<{ circle: CircleDto }>("/circles", { method: "POST", token, body: input }).then(
      (r) => r.circle,
    ),
  join: (token: string, inviteCode: string) =>
    apiRequest<{ circle: CircleDto; joined: boolean }>("/circles/join", {
      method: "POST",
      token,
      body: { inviteCode },
    }),
  get: (token: string, id: string) =>
    apiRequest<{ circle: CircleDetailDto }>(circlePath(id), { token }).then((r) => r.circle),
  messages: (token: string, id: string, before?: string) =>
    apiRequest<{ messages: MessageDto[]; hasMore: boolean }>(
      `${circlePath(id)}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`,
      { token },
    ),
  send: (token: string, id: string, content: string) =>
    apiRequest<{ message: MessageDto }>(`${circlePath(id)}/messages`, {
      method: "POST",
      token,
      body: { content },
    }).then((r) => r.message),
  react: (token: string, id: string, messageId: string) =>
    apiRequest<{ reactions: number; reacted: boolean }>(
      `${circlePath(id)}/messages/${encodeURIComponent(messageId)}/reactions`,
      { method: "POST", token },
    ),
  shareGoal: (token: string, id: string, goalId: string) =>
    apiRequest<{ message: MessageDto; goal: SharedGoalDto }>(`${circlePath(id)}/goals`, {
      method: "POST",
      token,
      body: { goalId },
    }),
};
