import type { Goal } from "./data";

// ─────────────────────────────────────────────────────────────
// HTTP client for the Express backend (server/)
//
// In development the Vite dev server proxies /api to localhost:5000, so we
// call relative URLs and avoid CORS entirely. A production build calls
// VITE_API_URL, where the backend is deployed.
// ─────────────────────────────────────────────────────────────
const API_BASE = import.meta.env.DEV ? "" : (import.meta.env["VITE_API_URL"] ?? "");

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
