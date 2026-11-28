import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  API_BASE,
  ApiError,
  circlesApi,
  type CircleDetailDto,
  type CircleDto,
  type MessageDto,
  type PersonDto,
  type SharedGoalDto,
} from "./api";
import { useAuth } from "./auth";
import {
  asTone,
  goalProgress,
  initialCircleMessages,
  initialCircles,
  messageTime,
  people,
  timeAgo,
  type Circle,
  type CircleMember,
  type Goal,
  type Message,
  type SharedGoal,
} from "./data";
import { errorMessage, useReportSaveError } from "./sync-helpers";

/** Same meanings as GoalsStatus: sample (logged out), loading, ready, error. */
export type CirclesStatus = "sample" | "loading" | "ready" | "error";

export type CircleDetail = {
  status: "loading" | "ready" | "error";
  error?: string;
  members: CircleMember[];
  sharedGoals: SharedGoal[];
  hasMoreMessages: boolean;
};

// ── Converting API shapes into the shapes the pages use ──────
const truncate = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

function activityLine(last: CircleDto["lastMessage"]) {
  if (!last) return "A brand-new beginning";
  const what =
    last.kind === "goal"
      ? `${last.author} shared a goal`
      : `${last.author}: ${truncate(last.content, 60)}`;
  return `${what} · ${timeAgo(last.createdAt)}`;
}

const toCircle = (c: CircleDto): Circle => ({
  id: c.id,
  name: c.name,
  description: c.description,
  emoji: c.emoji,
  tone: asTone(c.tone),
  members: c.members,
  activity: activityLine(c.lastMessage),
  goalIds: c.goalIds,
  inviteCode: c.inviteCode,
  role: c.role,
});

const toSharedGoal = (g: SharedGoalDto): SharedGoal => ({
  id: g.id,
  title: g.title,
  category: g.category,
  tone: asTone(g.tone),
  progress: g.progress,
  owner: g.owner.displayName,
});

const toMember = (p: PersonDto & { role: string }): CircleMember => ({
  id: p.id,
  name: p.displayName,
  initials: p.initials,
  tone: asTone(p.tone, "sage"),
  role: p.role,
});

const toMessage = (m: MessageDto, myId: string | undefined): Message => ({
  id: m.id,
  author: m.author.displayName,
  authorId: m.author.id,
  initials: m.author.initials,
  tone: asTone(m.author.tone, "sage"),
  text: m.content,
  time: messageTime(m.createdAt),
  createdAt: m.createdAt,
  ...(m.kind === "goal" || m.kind === "celebration" ? { kind: m.kind } : {}),
  ...(m.goal ? { goalId: m.goal.id, goal: toSharedGoal(m.goal) } : {}),
  reactions: m.reactions,
  reacted: m.reacted,
  mine: m.author.id === myId,
});

/** Add messages to a chat, skipping ones already there, oldest first. */
function mergeMessages(existing: Message[], incoming: Message[]) {
  const seen = new Set(existing.map((m) => m.id));
  const merged = [...existing, ...incoming.filter((m) => !seen.has(m.id))];
  return merged.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
}

const upsertCircle = (list: Circle[], circle: Circle) =>
  list.some((c) => c.id === circle.id)
    ? list.map((c) => (c.id === circle.id ? circle : c))
    : [...list, circle];

/** The sample workspace's members and shared goals, built from the sample data. */
function sampleDetail(circle: Circle | undefined, goals: Goal[]): CircleDetail {
  return {
    status: "ready",
    hasMoreMessages: false,
    members: people.slice(0, Math.min(circle?.members ?? 0, 4)).map((p) => ({
      name: p.name,
      initials: p.initials,
      tone: p.tone,
      role: p.name === "Emma" ? "creator" : "member",
    })),
    sharedGoals: (circle?.goalIds ?? []).flatMap((id) => {
      const g = goals.find((goal) => goal.id === id);
      return g
        ? [
            {
              id: g.id,
              title: g.title,
              category: g.category,
              tone: g.tone,
              progress: goalProgress(g),
            },
          ]
        : [];
    }),
  };
}

const TYPING_SHOWN_MS = 3500;
const TYPING_SEND_EVERY_MS = 2000;

/**
 * Circles and chat for the shared store. Logged-out visitors get the sample Circles
 * (changes stay in the tab). Logged-in users get their own Circles from the API, with
 * live messages, reactions and typing over Socket.IO while a chat is open.
 */
export function useCircleSync(goals: Goal[]) {
  const { status, token, user, logout } = useAuth();
  const live = status === "authenticated" && token !== null;
  const myId = user?.id;
  const reportSaveError = useReportSaveError();

  const [circles, setCircles] = useState<Circle[]>(initialCircles);
  const [circlesStatus, setCirclesStatus] = useState<CirclesStatus>("sample");
  const [circlesError, setCirclesError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [messages, setMessages] = useState<Record<string, Message[]>>(initialCircleMessages);
  const [details, setDetails] = useState<Record<string, CircleDetail>>({});
  const [typing, setTyping] = useState<Record<string, string>>({});

  const socketRef = useRef<Socket | null>(null);
  const openCircles = useRef(new Set<string>()); // chats on screen, rejoined after a reconnect
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const lastTypingSent = useRef<Record<string, number>>({});
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const myIdRef = useRef(myId);
  myIdRef.current = myId;

  // ── Load the Circle list whenever the login changes ────────
  useEffect(() => {
    setDetails({});
    setTyping({});
    if (status === "loading") {
      setCirclesStatus("loading");
      return;
    }
    if (!live) {
      setCircles(initialCircles);
      setMessages(initialCircleMessages);
      setCirclesStatus("sample");
      setCirclesError(null);
      return;
    }
    let cancelled = false;
    setCircles([]);
    setMessages({});
    setCirclesStatus("loading");
    setCirclesError(null);
    circlesApi
      .list(token)
      .then((list) => {
        if (cancelled) return;
        setCircles(list.map(toCircle));
        setCirclesStatus("ready");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) return logout();
        setCirclesError(errorMessage(err));
        setCirclesStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [status, live, token, logout, reloadKey]);

  const clearTyping = useCallback((circleId: string) => {
    clearTimeout(typingTimers.current[circleId]);
    setTyping((prev) => {
      if (!(circleId in prev)) return prev;
      const next = { ...prev };
      delete next[circleId];
      return next;
    });
  }, []);

  /** A message from the server (our own send, or someone else's via the socket). */
  const receive = useCallback(
    (dto: MessageDto, replacingId?: string) => {
      const message = toMessage(dto, myIdRef.current);
      setMessages((prev) => {
        const list = prev[dto.circleId];
        if (!list) return prev; // chat not loaded yet; it will load fresh
        const without = replacingId ? list.filter((m) => m.id !== replacingId) : list;
        return { ...prev, [dto.circleId]: mergeMessages(without, [message]) };
      });
      setCircles((prev) =>
        prev.map((c) =>
          c.id === dto.circleId
            ? {
                ...c,
                activity: activityLine({
                  author: dto.author.displayName,
                  content: dto.content,
                  kind: dto.kind,
                  createdAt: dto.createdAt,
                }),
                goalIds:
                  dto.goal && !c.goalIds.includes(dto.goal.id)
                    ? [...c.goalIds, dto.goal.id]
                    : c.goalIds,
              }
            : c,
        ),
      );
      if (dto.goal) {
        const shared = toSharedGoal(dto.goal);
        setDetails((prev) => {
          const d = prev[dto.circleId];
          if (!d || d.sharedGoals.some((g) => g.id === shared.id)) return prev;
          return { ...prev, [dto.circleId]: { ...d, sharedGoals: [...d.sharedGoals, shared] } };
        });
      }
      if (dto.author.id !== myIdRef.current) clearTyping(dto.circleId);
    },
    [clearTyping],
  );

  // ── Live connection while logged in ────────────────────────
  useEffect(() => {
    if (!live) return;
    const socket = io(API_BASE || undefined, { auth: { token } });
    socketRef.current = socket;

    socket.on("connect", () => {
      for (const id of openCircles.current) socket.emit("circle:join", id);
    });
    socket.on("message:new", (dto: MessageDto) => receive(dto));
    socket.on(
      "message:reactions",
      ({
        circleId,
        messageId,
        reactions,
      }: {
        circleId: string;
        messageId: string;
        reactions: number;
      }) =>
        setMessages((prev) => {
          const list = prev[circleId];
          if (!list) return prev;
          return {
            ...prev,
            [circleId]: list.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
          };
        }),
    );
    socket.on(
      "member:joined",
      ({ circleId, member }: { circleId: string; member: PersonDto & { role: string } }) => {
        setDetails((prev) => {
          const d = prev[circleId];
          if (!d || d.members.some((m) => m.id === member.id)) return prev;
          return { ...prev, [circleId]: { ...d, members: [...d.members, toMember(member)] } };
        });
        setCircles((prev) =>
          prev.map((c) => (c.id === circleId ? { ...c, members: c.members + 1 } : c)),
        );
      },
    );
    socket.on("typing", ({ circleId, displayName }: { circleId: string; displayName: string }) => {
      setTyping((prev) => ({ ...prev, [circleId]: displayName }));
      clearTimeout(typingTimers.current[circleId]);
      typingTimers.current[circleId] = setTimeout(() => clearTyping(circleId), TYPING_SHOWN_MS);
    });

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [live, token, receive, clearTyping]);

  // ── Opening a chat: history, members, shared goals, live room ──
  const openCircle = useCallback(
    (circleId: string) => {
      if (!live) return () => {};
      openCircles.current.add(circleId);
      socketRef.current?.emit("circle:join", circleId);
      setDetails((prev) => ({
        ...prev,
        [circleId]: {
          members: [],
          sharedGoals: [],
          hasMoreMessages: false,
          ...prev[circleId],
          status: prev[circleId]?.status === "ready" ? "ready" : "loading",
        },
      }));

      let cancelled = false;
      Promise.all([circlesApi.get(token, circleId), circlesApi.messages(token, circleId)])
        .then(([detail, page]: [CircleDetailDto, { messages: MessageDto[]; hasMore: boolean }]) => {
          if (cancelled) return;
          setCircles((prev) => upsertCircle(prev, toCircle(detail)));
          setDetails((prev) => ({
            ...prev,
            [circleId]: {
              status: "ready",
              members: detail.memberList.map(toMember),
              sharedGoals: detail.sharedGoals.map(toSharedGoal),
              hasMoreMessages: page.hasMore,
            },
          }));
          const loaded = page.messages.map((m) => toMessage(m, myIdRef.current));
          setMessages((prev) => ({
            ...prev,
            [circleId]: mergeMessages(prev[circleId] ?? [], loaded),
          }));
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          if (err instanceof ApiError && err.status === 401) return logout();
          setDetails((prev) => ({
            ...prev,
            [circleId]: {
              members: [],
              sharedGoals: [],
              hasMoreMessages: false,
              status: "error",
              error: errorMessage(err),
            },
          }));
        });

      return () => {
        cancelled = true;
        openCircles.current.delete(circleId);
        socketRef.current?.emit("circle:leave", circleId);
      };
    },
    [live, token, logout],
  );

  const loadEarlierMessages = useCallback(
    async (circleId: string) => {
      const oldest = messagesRef.current[circleId]?.find((m) => m.createdAt);
      if (!live || !oldest?.createdAt) return;
      try {
        const page = await circlesApi.messages(token, circleId, oldest.createdAt);
        const older = page.messages.map((m) => toMessage(m, myIdRef.current));
        setMessages((prev) => ({
          ...prev,
          [circleId]: mergeMessages(prev[circleId] ?? [], older),
        }));
        setDetails((prev) => {
          const d = prev[circleId];
          return d ? { ...prev, [circleId]: { ...d, hasMoreMessages: page.hasMore } } : prev;
        });
      } catch (err) {
        reportSaveError(err, "Couldn't load earlier messages.");
      }
    },
    [live, token, reportSaveError],
  );

  // ── Creating and joining Circles (errors are thrown for the dialog to show) ──
  const createCircle = useCallback(
    async (input: { name: string; description: string }): Promise<Circle> => {
      if (!live) {
        const circle: Circle = {
          id: crypto.randomUUID(),
          name: input.name,
          description: input.description || "A little space to grow together.",
          emoji: "🌷",
          tone: "blush",
          members: 1,
          activity: "A brand-new beginning · Just now",
          goalIds: [],
        };
        setCircles((prev) => [...prev, circle]);
        return circle;
      }
      const circle = toCircle(await circlesApi.create(token, input));
      setCircles((prev) => upsertCircle(prev, circle));
      return circle;
    },
    [live, token],
  );

  const joinCircle = useCallback(
    async (inviteCode: string): Promise<Circle> => {
      if (!live) {
        const circle: Circle = {
          id: crypto.randomUUID(),
          name: "My New Circle",
          description: "A new place to grow together.",
          emoji: "🌱",
          tone: "sage",
          members: 2,
          activity: "You joined this Circle · Just now",
          goalIds: [],
        };
        setCircles((prev) => [...prev, circle]);
        return circle;
      }
      const { circle } = await circlesApi.join(token, inviteCode);
      const joined = toCircle(circle);
      setCircles((prev) => upsertCircle(prev, joined));
      return joined;
    },
    [live, token],
  );

  // ── Chatting ───────────────────────────────────────────────
  /** Shows the message straight away; resolves false (and removes it) if sending failed. */
  const sendMessage = useCallback(
    async (circleId: string, text: string): Promise<boolean> => {
      const now = new Date().toISOString();
      const temp: Message = {
        id: `temp-${crypto.randomUUID()}`,
        author: live ? (user?.displayName ?? "You") : "Joy",
        text,
        time: messageTime(now),
        createdAt: now,
        mine: true,
        ...(live && user
          ? { authorId: user.id, initials: user.initials, tone: asTone(user.tone, "sage") }
          : {}),
        ...(live ? { pending: true } : {}),
      };
      setMessages((prev) => ({ ...prev, [circleId]: [...(prev[circleId] ?? []), temp] }));
      if (!live) return true;

      try {
        receive(await circlesApi.send(token, circleId, text), temp.id);
        return true;
      } catch (err) {
        setMessages((prev) => ({
          ...prev,
          [circleId]: (prev[circleId] ?? []).filter((m) => m.id !== temp.id),
        }));
        reportSaveError(err, "Couldn't send your message.");
        return false;
      }
    },
    [live, token, user, receive, reportSaveError],
  );

  const reactToMessage = useCallback(
    (circleId: string, messageId: string) => {
      const before = messagesRef.current[circleId]?.find((m) => m.id === messageId);
      if (!before || before.pending) return;
      const reacted = !before.reacted;
      const patch = (changes: Partial<Message>) =>
        setMessages((prev) => ({
          ...prev,
          [circleId]: (prev[circleId] ?? []).map((m) =>
            m.id === messageId ? { ...m, ...changes } : m,
          ),
        }));
      patch({ reacted, reactions: Math.max(0, (before.reactions ?? 0) + (reacted ? 1 : -1)) });
      if (!live) return;

      circlesApi
        .react(token, circleId, messageId)
        .then((r) => patch({ reacted: r.reacted, reactions: r.reactions }))
        .catch((err: unknown) => {
          patch({ reacted: before.reacted ?? false, reactions: before.reactions ?? 0 });
          reportSaveError(err);
        });
    },
    [live, token, reportSaveError],
  );

  /** Share one of my goals into a Circle (posts it in the chat). */
  const shareGoal = useCallback(
    async (circleId: string, goal: Goal): Promise<boolean> => {
      if (!live) {
        setCircles((prev) =>
          prev.map((c) =>
            c.id === circleId && !c.goalIds.includes(goal.id)
              ? { ...c, goalIds: [...c.goalIds, goal.id] }
              : c,
          ),
        );
        setMessages((prev) => ({
          ...prev,
          [circleId]: [
            ...(prev[circleId] ?? []),
            {
              id: crypto.randomUUID(),
              author: "Joy",
              text: goal.title,
              time: messageTime(new Date().toISOString()),
              kind: "goal",
              goalId: goal.id,
              mine: true,
            },
          ],
        }));
        return true;
      }
      try {
        const { message } = await circlesApi.shareGoal(token, circleId, goal.id);
        receive(message);
        return true;
      } catch (err) {
        reportSaveError(err, "Couldn't share your goal.");
        return false;
      }
    },
    [live, token, receive, reportSaveError],
  );

  /** Tell the Circle "I'm typing" (sent at most every couple of seconds). */
  const sendTyping = useCallback(
    (circleId: string) => {
      if (!live) return;
      const now = Date.now();
      if (now - (lastTypingSent.current[circleId] ?? 0) < TYPING_SEND_EVERY_MS) return;
      lastTypingSent.current[circleId] = now;
      socketRef.current?.emit("typing", { circleId });
    },
    [live],
  );

  const circleDetail = (circleId: string): CircleDetail | undefined =>
    live
      ? details[circleId]
      : sampleDetail(
          circles.find((c) => c.id === circleId),
          goals,
        );

  // In the sample workspace, Emma is always "typing" in Bloom Together
  const typingIn = (circleId: string): string | null =>
    live ? (typing[circleId] ?? null) : circleId === "bloom-together" ? "Emma" : null;

  return {
    circles,
    circlesStatus,
    circlesError,
    reloadCircles: useCallback(() => setReloadKey((k) => k + 1), []),
    messages,
    openCircle,
    circleDetail,
    loadEarlierMessages,
    createCircle,
    joinCircle,
    sendMessage,
    reactToMessage,
    shareGoal,
    sendTyping,
    typingIn,
  };
}
