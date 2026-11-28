import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./auth";
import { SAVINGS_BASELINE, dayKey, savingsStreak } from "./data";
import { WinsProvider, useWins } from "./store";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));

describe("savingsStreak", () => {
  const today = new Date(2026, 10, 28, 15, 0); // 28 Nov 2026, afternoon

  it("counts consecutive days ending today", () => {
    expect(savingsStreak({ "2026-11-26": 50, "2026-11-27": 100, "2026-11-28": 20 }, today)).toBe(3);
  });

  it("keeps yesterday's streak alive until today is over", () => {
    expect(savingsStreak({ "2026-11-26": 50, "2026-11-27": 100 }, today)).toBe(2);
  });

  it("stops at a missed day", () => {
    expect(savingsStreak({ "2026-11-25": 50, "2026-11-27": 100, "2026-11-28": 20 }, today)).toBe(2);
  });

  it("is zero with no recent savings", () => {
    expect(savingsStreak({}, today)).toBe(0);
    expect(savingsStreak({ "2026-11-20": 100 }, today)).toBe(0);
  });

  it("crosses month boundaries", () => {
    const dec1 = new Date(2026, 11, 1, 9, 0);
    expect(savingsStreak({ "2026-11-30": 10, "2026-12-01": 10 }, dec1)).toBe(2);
  });
});

const user = {
  id: "u1",
  email: "joy@example.com",
  displayName: "Joy Koech",
  initials: "JK",
  tone: "sage",
  savedDays: 0,
  amountSaved: 0,
};

type Route = { status?: number; body?: unknown };
function mockBackend(handler: (method: string, path: string) => Route | undefined) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const path = url.replace(/^.*\/api/, "");
      calls.push({ method, path, body: init.body ? JSON.parse(String(init.body)) : undefined });
      const route =
        path === "/auth/me"
          ? { body: { success: true, user } }
          : path === "/goals"
            ? { body: { success: true, goals: [] } }
            : handler(method, path);
      const status = route?.status ?? 200;
      return new Response(status === 204 ? null : JSON.stringify(route?.body ?? {}), { status });
    }),
  );
  return calls;
}

let store: ReturnType<typeof useWins>;
function Probe() {
  store = useWins();
  return null;
}
const renderStore = () =>
  render(
    <AuthProvider>
      <WinsProvider>
        <Probe />
      </WinsProvider>
    </AuthProvider>,
  );

const today = dayKey();
const listWith = (entries: { date: string; amount: number }[]) => (method: string, path: string) =>
  method === "GET" && path === "/savings" ? { body: { success: true, entries } } : undefined;

beforeEach(() => {
  localStorage.clear();
  toastError.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("savings when logged out", () => {
  it("shows the sample challenge and keeps changes in the tab", async () => {
    const calls = mockBackend(() => undefined);
    renderStore();
    await waitFor(() => expect(store.savingsStatus).toBe("sample"));
    expect(store.amountSaved).toBe(SAVINGS_BASELINE.amount);
    expect(store.savingsStreak).toBe(12);

    act(() => store.saveToday(200));
    expect(store.amountSaved).toBe(SAVINGS_BASELINE.amount + 200);
    expect(calls.some((c) => c.path.startsWith("/savings"))).toBe(false);
  });
});

describe("savings when logged in", () => {
  beforeEach(() => localStorage.setItem("little-wins.token", "valid-token"));

  it("starts from the user's own entries, not the sample total", async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    mockBackend(listWith([{ date: dayKey(yesterday), amount: 150 }]));
    renderStore();
    await waitFor(() => expect(store.savingsStatus).toBe("ready"));
    expect(store.savedDays).toBe(1);
    expect(store.amountSaved).toBe(150);
    expect(store.savingsStreak).toBe(1);
    expect(store.todayAmount).toBeNull();
  });

  it("saves today's amount to the account under today's date", async () => {
    const calls = mockBackend((method, path) =>
      method === "PUT" ? { body: { success: true } } : listWith([])(method, path),
    );
    renderStore();
    await waitFor(() => expect(store.savingsStatus).toBe("ready"));

    act(() => store.saveToday(300));
    expect(store.todayAmount).toBe(300);
    expect(store.amountSaved).toBe(300);
    await waitFor(() => expect(calls.find((c) => c.method === "PUT")).toBeDefined());
    expect(calls.find((c) => c.method === "PUT")).toMatchObject({
      path: `/savings/${today}`,
      body: { amount: 300 },
    });
  });

  it("puts the old amount back if an edit fails to save", async () => {
    mockBackend((method, path) =>
      method === "PUT"
        ? { status: 400, body: { success: false, message: "Nope." } }
        : listWith([{ date: today, amount: 100 }])(method, path),
    );
    renderStore();
    await waitFor(() => expect(store.todayAmount).toBe(100));

    act(() => store.saveToday(500));
    expect(store.todayAmount).toBe(500);
    await waitFor(() => expect(store.todayAmount).toBe(100));
    expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/couldn't save/i));
  });

  it("undoes today through the API, and restores it if that fails", async () => {
    let failDelete = false;
    const calls = mockBackend((method, path) =>
      method === "DELETE"
        ? failDelete
          ? { status: 503 }
          : { body: { success: true } }
        : method === "PUT"
          ? { body: { success: true } }
          : listWith([{ date: today, amount: 100 }])(method, path),
    );
    renderStore();
    await waitFor(() => expect(store.todayAmount).toBe(100));

    act(() => store.undoToday());
    expect(store.todayAmount).toBeNull();
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));

    act(() => store.saveToday(100));
    failDelete = true;
    act(() => store.undoToday());
    await waitFor(() => expect(store.todayAmount).toBe(100));
  });

  it("offers a retry when savings can't be loaded", async () => {
    let fail = true;
    mockBackend((method, path) =>
      method === "GET" && path === "/savings"
        ? fail
          ? { status: 502 }
          : { body: { success: true, entries: [] } }
        : undefined,
    );
    renderStore();
    await waitFor(() => expect(store.savingsStatus).toBe("error"));
    fail = false;
    act(() => store.reloadSavings());
    await waitFor(() => expect(store.savingsStatus).toBe("ready"));
  });
});
