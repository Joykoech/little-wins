import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CircleDto, MessageDto } from "./api";
import { AuthProvider } from "./auth";
import { initialCircles } from "./data";
import { WinsProvider, useWins } from "./store";

// ── A fake Socket.IO connection we can drive from the test ──
const fake = vi.hoisted(() => {
  class FakeSocket {
    handlers: Record<string, ((payload: unknown) => void)[]> = {};
    emitted: unknown[][] = [];
    closed = false;
    constructor(readonly options: unknown) {}
    on(event: string, fn: (payload: unknown) => void) {
      (this.handlers[event] ??= []).push(fn);
      return this;
    }
    emit(...args: unknown[]) {
      this.emitted.push(args);
      return this;
    }
    close() {
      this.closed = true;
    }
    /** Pretend the server sent `event`. */
    serverSends(event: string, payload: unknown) {
      for (const fn of this.handlers[event] ?? []) fn(payload);
    }
  }
  return { FakeSocket, sockets: [] as InstanceType<typeof FakeSocket>[] };
});
vi.mock("socket.io-client", () => ({
  io: vi.fn((_url: unknown, options: unknown) => {
    const socket = new fake.FakeSocket(options);
    fake.sockets.push(socket);
    return socket;
  }),
}));
const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));

const me = {
  id: "u-me",
  email: "me@example.com",
  displayName: "Amani Wekesa",
  initials: "AW",
  tone: "sage",
  savedDays: 0,
  amountSaved: 0,
};
const friend = { id: "u-friend", displayName: "Zawadi Njeri", initials: "ZN", tone: "blush" };

const circle: CircleDto = {
  id: "c1",
  name: "Nairobi Runners",
  description: "Morning runs",
  emoji: "🏃",
  tone: "honey",
  inviteCode: "RUN26X",
  role: "creator",
  members: 2,
  goalIds: [],
  lastMessage: {
    author: "Zawadi Njeri",
    content: "See you at 6!",
    kind: "text",
    createdAt: new Date().toISOString(),
  },
  createdAt: new Date().toISOString(),
};

const msg = (
  id: string,
  author: typeof friend,
  content: string,
  extra: Partial<MessageDto> = {},
): MessageDto => ({
  id,
  circleId: "c1",
  author: {
    id: author.id,
    displayName: author.displayName,
    initials: author.initials,
    tone: author.tone,
  },
  content,
  kind: "text",
  goal: null,
  reactions: 0,
  reacted: false,
  createdAt: new Date().toISOString(),
  ...extra,
});

type Route = { status?: number; body?: unknown };
function mockBackend(handler: (method: string, path: string, body: unknown) => Route | undefined) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const path = url.replace(/^.*\/api/, "");
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, path, body });
      const route =
        path === "/auth/me"
          ? { body: { success: true, user: me } }
          : path === "/goals"
            ? { body: { success: true, goals: [] } }
            : path === "/savings"
              ? { body: { success: true, entries: [] } }
              : handler(method, path, body);
      const status = route?.status ?? 200;
      return new Response(JSON.stringify(route?.body ?? {}), { status });
    }),
  );
  return calls;
}

/** The normal live backend for these tests; `extra` can answer other requests first. */
const liveBackend =
  (extra?: (method: string, path: string, body: unknown) => Route | undefined) =>
  (method: string, path: string, body: unknown): Route | undefined =>
    extra?.(method, path, body) ??
    (method === "GET" && path === "/circles"
      ? { body: { success: true, circles: [circle] } }
      : method === "GET" && path === "/circles/c1"
        ? {
            body: {
              success: true,
              circle: {
                ...circle,
                memberList: [
                  { ...me, role: "creator" },
                  { ...friend, role: "member" },
                ],
                sharedGoals: [],
              },
            },
          }
        : method === "GET" && path === "/circles/c1/messages"
          ? {
              body: {
                success: true,
                messages: [msg("m1", friend, "See you at 6!"), msg("m2", me, "On my way")],
                hasMore: false,
              },
            }
          : undefined);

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

/** Log in, load the Circles, and open Nairobi Runners. */
async function openLiveChat() {
  localStorage.setItem("little-wins.token", "valid-token");
  renderStore();
  await waitFor(() => expect(store.circlesStatus).toBe("ready"));
  let close: () => void = () => {};
  act(() => {
    close = store.openCircle("c1");
  });
  await waitFor(() => expect(store.messages["c1"]).toHaveLength(2));
  return { socket: fake.sockets.at(-1)!, close };
}

beforeEach(() => {
  localStorage.clear();
  fake.sockets.length = 0;
  toastError.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Circles when logged out", () => {
  it("shows the sample Circles without connecting or calling the API", async () => {
    const calls = mockBackend(() => undefined);
    renderStore();
    await waitFor(() => expect(store.circlesStatus).toBe("sample"));
    expect(store.circles).toEqual(initialCircles);
    expect(fake.sockets).toHaveLength(0);

    await act(async () => {
      await store.sendMessage("bloom-together", "Hello sample world");
    });
    expect(store.messages["bloom-together"]!.at(-1)).toMatchObject({
      text: "Hello sample world",
      mine: true,
    });
    expect(calls.some((c) => c.path.startsWith("/circles"))).toBe(false);
  });
});

describe("Circles when logged in", () => {
  it("loads my Circles, with a readable last-activity line", async () => {
    mockBackend(liveBackend());
    localStorage.setItem("little-wins.token", "valid-token");
    renderStore();
    await waitFor(() => expect(store.circlesStatus).toBe("ready"));
    expect(store.circles).toHaveLength(1);
    expect(store.circles[0]).toMatchObject({
      name: "Nairobi Runners",
      inviteCode: "RUN26X",
      tone: "honey",
    });
    expect(store.circles[0]!.activity).toBe("Zawadi Njeri: See you at 6! · just now");
  });

  it("opens a chat: loads history and members, marks my messages, joins the live room", async () => {
    mockBackend(liveBackend());
    const { socket, close } = await openLiveChat();

    expect(store.messages["c1"]!.map((m) => [m.text, m.mine])).toEqual([
      ["See you at 6!", false],
      ["On my way", true],
    ]);
    expect(store.circleDetail("c1")?.members.map((m) => m.name)).toEqual([
      "Amani Wekesa",
      "Zawadi Njeri",
    ]);
    expect(socket.options).toMatchObject({ auth: { token: "valid-token" } });
    expect(socket.emitted).toContainEqual(["circle:join", "c1"]);

    act(() => close());
    expect(socket.emitted).toContainEqual(["circle:leave", "c1"]);
  });

  it("shows a sent message straight away, then swaps in the server's copy (no duplicates)", async () => {
    // Sent a moment after the history was loaded
    const sent = msg("m3", me, "Run done!", {
      createdAt: new Date(Date.now() + 60_000).toISOString(),
    });
    mockBackend(
      liveBackend((method, path) =>
        method === "POST" && path === "/circles/c1/messages"
          ? { status: 201, body: { success: true, message: sent } }
          : undefined,
      ),
    );
    const { socket } = await openLiveChat();

    let result: Promise<boolean> = Promise.resolve(false);
    act(() => {
      result = store.sendMessage("c1", "Run done!");
    });
    expect(store.messages["c1"]!.at(-1)).toMatchObject({
      text: "Run done!",
      pending: true,
      mine: true,
    });

    // The socket echo can arrive before the POST response; it must not duplicate the message
    act(() => socket.serverSends("message:new", sent));
    await act(async () => {
      expect(await result).toBe(true);
    });
    const texts = store.messages["c1"]!.map((m) => m.text);
    expect(texts.filter((t) => t === "Run done!")).toHaveLength(1);
    expect(store.messages["c1"]!.at(-1)).toMatchObject({ id: "m3", mine: true });
    expect(store.messages["c1"]!.at(-1)!.pending).toBeUndefined();
  });

  it("takes back a message that couldn't be sent and reports it", async () => {
    mockBackend(liveBackend((method) => (method === "POST" ? { status: 502 } : undefined)));
    await openLiveChat();

    let ok = true;
    await act(async () => {
      ok = await store.sendMessage("c1", "Lost in the void");
    });
    expect(ok).toBe(false);
    expect(store.messages["c1"]!.some((m) => m.text === "Lost in the void")).toBe(false);
    expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/couldn't send/i));
  });

  it("shows live messages, reaction counts, typing and new members from the Circle", async () => {
    mockBackend(liveBackend());
    const { socket } = await openLiveChat();

    act(() =>
      socket.serverSends("typing", {
        circleId: "c1",
        userId: friend.id,
        displayName: "Zawadi Njeri",
      }),
    );
    expect(store.typingIn("c1")).toBe("Zawadi Njeri");

    act(() => socket.serverSends("message:new", msg("m9", friend, "Coffee after?")));
    expect(store.messages["c1"]!.at(-1)).toMatchObject({ text: "Coffee after?", mine: false });
    expect(store.typingIn("c1")).toBeNull(); // their message arrived, so they're done typing
    expect(store.circles[0]!.activity).toMatch(/^Zawadi Njeri: Coffee after\?/);

    act(() =>
      socket.serverSends("message:reactions", { circleId: "c1", messageId: "m1", reactions: 4 }),
    );
    expect(store.messages["c1"]!.find((m) => m.id === "m1")!.reactions).toBe(4);

    act(() =>
      socket.serverSends("member:joined", {
        circleId: "c1",
        member: {
          id: "u-new",
          displayName: "Baraka Otieno",
          initials: "BO",
          tone: "lavender",
          role: "member",
        },
      }),
    );
    expect(store.circleDetail("c1")?.members.map((m) => m.name)).toContain("Baraka Otieno");
    expect(store.circles[0]!.members).toBe(3);
  });

  it("undoes a reaction the server refused", async () => {
    mockBackend(
      liveBackend((method, path) =>
        method === "POST" && path.endsWith("/reactions")
          ? { status: 404, body: { success: false, message: "We couldn't find that message." } }
          : undefined,
      ),
    );
    await openLiveChat();

    act(() => store.reactToMessage("c1", "m1"));
    expect(store.messages["c1"]!.find((m) => m.id === "m1")).toMatchObject({
      reacted: true,
      reactions: 1,
    });
    await waitFor(() =>
      expect(store.messages["c1"]!.find((m) => m.id === "m1")).toMatchObject({
        reacted: false,
        reactions: 0,
      }),
    );
  });

  it("explains a wrong invite code", async () => {
    mockBackend(
      liveBackend((method, path) =>
        method === "POST" && path === "/circles/join"
          ? { status: 404, body: { success: false, message: "No Circle has that invite code." } }
          : undefined,
      ),
    );
    localStorage.setItem("little-wins.token", "valid-token");
    renderStore();
    await waitFor(() => expect(store.circlesStatus).toBe("ready"));
    await expect(store.joinCircle("NOPE99")).rejects.toMatchObject({
      message: "No Circle has that invite code.",
    });
  });

  it("closes the live connection on logout", async () => {
    mockBackend(liveBackend());
    localStorage.setItem("little-wins.token", "valid-token");
    let logout: () => void = () => {};
    function LogoutProbe() {
      store = useWins();
      return null;
    }
    const { useAuth } = await import("./auth");
    function GrabLogout() {
      logout = useAuth().logout;
      return null;
    }
    render(
      <AuthProvider>
        <WinsProvider>
          <LogoutProbe />
          <GrabLogout />
        </WinsProvider>
      </AuthProvider>,
    );
    await waitFor(() => expect(fake.sockets).toHaveLength(1));
    act(() => logout());
    await waitFor(() => expect(store.circlesStatus).toBe("sample"));
    expect(fake.sockets[0]!.closed).toBe(true);
  });
});
