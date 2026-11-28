import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./auth";
import { initialGoals, type Goal } from "./data";
import { WinsProvider, useWins } from "./store";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));

const user = {
  id: "u1",
  email: "joy@example.com",
  displayName: "Joy Koech",
  initials: "JK",
  tone: "sage",
  savedDays: 0,
  amountSaved: 0,
};

const serverGoal: Goal = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Run a 10K",
  description: "",
  category: "Wellness",
  tone: "blush",
  deadline: "2027-03-01",
  reward: "New trainers",
  milestones: [{ id: "ms-1", title: "Run 2K", done: false, date: "2027-03-01" }],
};

type Route = { status?: number; body?: unknown };
type Handler = (method: string, path: string, body: unknown) => Route | undefined;

/** Fake backend: /auth/me always succeeds; goals routes are answered by `handler`. */
function mockBackend(handler: Handler) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const path = url.replace(/^.*\/api/, "");
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const route =
      path === "/auth/me" ? { body: { success: true, user } } : handler(method, path, body);
    const status = route?.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(route?.body ?? {}), { status });
  });
  vi.stubGlobal("fetch", fetchMock);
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

const logIn = () => localStorage.setItem("little-wins.token", "valid-token");

beforeEach(() => {
  localStorage.clear();
  toastError.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("goals when logged out", () => {
  it("shows the sample goals and never calls the API", async () => {
    const calls = mockBackend(() => undefined);
    renderStore();
    await waitFor(() => expect(store.goalsStatus).toBe("sample"));
    expect(store.goals).toEqual(initialGoals);
    expect(calls).toHaveLength(0);
  });
});

describe("goals when logged in", () => {
  it("loads the user's own goals instead of the samples", async () => {
    logIn();
    mockBackend((method, path) =>
      method === "GET" && path === "/goals"
        ? { body: { success: true, goals: [serverGoal] } }
        : undefined,
    );
    renderStore();
    await waitFor(() => expect(store.goalsStatus).toBe("ready"));
    expect(store.goals).toEqual([serverGoal]);
  });

  it("creates a new goal through the API and keeps the server's version", async () => {
    logIn();
    const saved = { ...serverGoal, id: "22222222-2222-4222-8222-222222222222", title: "Read more" };
    const calls = mockBackend((method, path) => {
      if (method === "GET" && path === "/goals") return { body: { success: true, goals: [] } };
      if (method === "POST" && path === "/goals")
        return {
          status: 201,
          body: {
            success: true,
            goal: { ...saved, milestones: [{ ...saved.milestones[0]!, id: "server-ms" }] },
          },
        };
      return undefined;
    });
    renderStore();
    await waitFor(() => expect(store.goalsStatus).toBe("ready"));

    act(() => store.saveGoal({ ...saved, milestones: [{ ...saved.milestones[0]!, id: "m-0" }] }));
    // Shows straight away…
    expect(store.goals.map((g) => g.title)).toEqual(["Read more"]);
    // …then picks up the ids the server assigned
    await waitFor(() => expect(store.goals[0]!.milestones[0]!.id).toBe("server-ms"));
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
      id: saved.id,
      title: "Read more",
    });
  });

  it("undoes a milestone tick the server rejected and says so", async () => {
    logIn();
    mockBackend((method, path) => {
      if (method === "GET" && path === "/goals")
        return { body: { success: true, goals: [serverGoal] } };
      if (method === "PATCH")
        return { status: 404, body: { success: false, message: "We couldn't find that goal." } };
      return undefined;
    });
    renderStore();
    await waitFor(() => expect(store.goalsStatus).toBe("ready"));

    act(() => store.toggleMilestone(serverGoal.id, "ms-1"));
    expect(store.goals[0]!.milestones[0]!.done).toBe(true);
    await waitFor(() => expect(store.goals[0]!.milestones[0]!.done).toBe(false));
    expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/couldn't save/i));
  });

  it("puts a goal back if deleting it fails", async () => {
    logIn();
    mockBackend((method, path) => {
      if (method === "GET" && path === "/goals")
        return { body: { success: true, goals: [serverGoal] } };
      if (method === "DELETE") return { status: 503 };
      return undefined;
    });
    renderStore();
    await waitFor(() => expect(store.goalsStatus).toBe("ready"));

    act(() => store.deleteGoal(serverGoal.id));
    expect(store.goals).toHaveLength(0);
    await waitFor(() => expect(store.goals).toEqual([serverGoal]));
  });

  it("deletes a goal when the server confirms (204 No Content)", async () => {
    logIn();
    const calls = mockBackend((method, path) => {
      if (method === "GET" && path === "/goals")
        return { body: { success: true, goals: [serverGoal] } };
      if (method === "DELETE") return { status: 204 };
      return undefined;
    });
    renderStore();
    await waitFor(() => expect(store.goalsStatus).toBe("ready"));

    act(() => store.deleteGoal(serverGoal.id));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));
    expect(store.goals).toHaveLength(0);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("shows an error with a retry when goals can't be loaded", async () => {
    logIn();
    let fail = true;
    mockBackend((method, path) =>
      method === "GET" && path === "/goals"
        ? fail
          ? { status: 502 }
          : { body: { success: true, goals: [serverGoal] } }
        : undefined,
    );
    renderStore();
    await waitFor(() => expect(store.goalsStatus).toBe("error"));
    expect(store.goalsError).toMatch(/couldn't reach/i);

    fail = false;
    act(() => store.reloadGoals());
    await waitFor(() => expect(store.goalsStatus).toBe("ready"));
  });

  it("logs out when the session has expired", async () => {
    logIn();
    mockBackend((method, path) =>
      method === "GET" && path === "/goals"
        ? { status: 401, body: { success: false, message: "Your session has expired." } }
        : undefined,
    );
    renderStore();
    await waitFor(() => expect(store.goalsStatus).toBe("sample"));
    expect(localStorage.getItem("little-wins.token")).toBeNull();
  });
});
