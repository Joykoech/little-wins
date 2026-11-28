import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  Copy,
  Heart,
  Link2,
  Loader2,
  MoreHorizontal,
  Plus,
  RotateCw,
  Send,
  Smile,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AppShell, Avatar, AvatarStack, PageHeading, Progress } from "./components";
import { useAuth } from "./auth";
import { ApiError } from "./api";
import { useWins } from "./store";
import { chatDayLabel, goalProgress, type Goal, type Message, type SharedGoal } from "./data";

// ─────────────────────────────────────────────────────────────
// Circles list
// ─────────────────────────────────────────────────────────────
export function CirclesPage() {
  const { circles, circlesStatus, circlesError, reloadCircles, createCircle, joinCircle } =
    useWins();
  const navigate = useNavigate();
  const [modal, setModal] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError("");
    if (modal === "join") {
      const code = String(f.get("code") ?? "").trim();
      if (code.length < 4) return setError("Enter an invite code with at least 4 characters.");
    } else if (!String(f.get("name") ?? "").trim()) {
      return setError("Give your Circle a name.");
    }
    setPending(true);
    try {
      const circle =
        modal === "join"
          ? await joinCircle(String(f.get("code")).trim())
          : await createCircle({
              name: String(f.get("name")).trim(),
              description: String(f.get("description") ?? "").trim(),
            });
      setModal(null);
      void navigate({ to: "/circles/$circleId", params: { circleId: circle.id } });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const settled = circlesStatus === "sample" || circlesStatus === "ready";

  return (
    <AppShell title="My Circles">
      <PageHeading
        title="Good things grow together"
        subtitle="Your people. Your dreams. A little encouragement along the way."
        action={
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setModal("join")}>
              <Link2 />
              Join a Circle
            </Button>
            <Button onClick={() => setModal("create")}>
              <Plus />
              Create Circle
            </Button>
          </div>
        }
      />
      <section className="greeting-banner mb-7">
        <div className="flex gap-5 items-center">
          <span className="text-5xl hidden sm:block">🌷</span>
          <div>
            <h2 className="font-display text-2xl">A circle of people, a world of possibility.</h2>
            <p className="text-xs mt-3 text-secondary-foreground leading-relaxed">
              Celebrate the small stuff, share the honest stuff, and keep each other growing.
            </p>
          </div>
        </div>
      </section>
      <div className="flex items-center justify-between mb-5">
        <h2 className="section-title">Your Circles</h2>
        {settled && (
          <span className="text-xs text-muted-foreground">
            {circles.length} little {circles.length === 1 ? "community" : "communities"}
          </span>
        )}
      </div>

      {circlesStatus === "loading" && (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground py-6">
          <Loader2 className="size-4 animate-spin" />
          Loading your Circles…
        </p>
      )}
      {circlesStatus === "error" && (
        <div role="alert" className="surface p-5 flex flex-wrap items-center gap-3 !bg-blush/30">
          <p className="text-xs flex-1 min-w-48">We couldn’t load your Circles. {circlesError}</p>
          <Button size="sm" variant="outline" onClick={reloadCircles}>
            <RotateCw />
            Try again
          </Button>
        </div>
      )}
      {settled && circles.length === 0 && (
        <div className="surface p-10 text-center">
          <span className="text-4xl">🌱</span>
          <h3 className="section-title mt-4">Your people are out there</h3>
          <p className="text-xs text-muted-foreground mt-2">
            Start a Circle and invite friends, or join one with an invite code.
          </p>
          <div className="flex justify-center gap-3 mt-5">
            <Button variant="outline" onClick={() => setModal("join")}>
              <Link2 />
              Join with a code
            </Button>
            <Button onClick={() => setModal("create")}>
              <Plus />
              Create Circle
            </Button>
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {circles.map((c) => (
          <article key={c.id} className="surface p-6">
            <div className="flex justify-between items-center">
              <span className={`soft-icon !w-12 !h-12 tone-${c.tone} text-2xl`}>{c.emoji}</span>
              <span className={`badge tone-${c.tone}`}>Private Circle</span>
            </div>
            <h3 className="text-lg font-semibold mt-5">{c.name}</h3>
            <p className="text-xs text-muted-foreground leading-relaxed mt-2 min-h-10">
              {c.description}
            </p>
            <div className="flex gap-3 items-center mt-5">
              <AvatarStack count={c.members} />
              <span className="text-[10px] text-muted-foreground">
                {c.members} {c.members === 1 ? "member" : "members"}
              </span>
            </div>
            <div className="border-t border-b py-4 mt-5">
              <div className="flex gap-2 text-xs">
                <Target className="size-3.5 text-primary" />
                {c.goalIds.length} shared {c.goalIds.length === 1 ? "goal" : "goals"}
              </div>
              <p className="text-[10px] text-muted-foreground mt-3 leading-relaxed">{c.activity}</p>
            </div>
            <Button
              asChild
              variant="ghost"
              className="w-full justify-between px-0 text-primary text-xs mt-3"
            >
              <Link to="/circles/$circleId" params={{ circleId: c.id }}>
                Step into your Circle
                <ArrowUpRight />
              </Link>
            </Button>
          </article>
        ))}
      </div>

      <Dialog
        open={modal !== null}
        onOpenChange={(open) => {
          if (!open) {
            setModal(null);
            setError("");
          }
        }}
      >
        <DialogContent className="w-[calc(100%-32px)] rounded-xl">
          <DialogTitle>
            {modal === "join" ? "Find your people" : "Make a little room for your people"} 🌷
          </DialogTitle>
          <DialogDescription>
            {modal === "join"
              ? "Enter the invite code your friend shared with you."
              : "A private space for encouragement, dreams, and little wins."}
          </DialogDescription>
          <form onSubmit={submit} className="space-y-4" noValidate>
            {modal === "join" ? (
              <label className="field">
                Circle invite code
                <input
                  name="code"
                  required
                  autoComplete="off"
                  placeholder="e.g. BLOOM26"
                  className="uppercase tracking-[2px]"
                />
              </label>
            ) : (
              <>
                <label className="field">
                  Circle name
                  <input
                    name="name"
                    required
                    maxLength={60}
                    placeholder="What will your little community be called?"
                  />
                </label>
                <label className="field">
                  A little introduction
                  <textarea
                    name="description"
                    maxLength={280}
                    placeholder="What brings you together?"
                  />
                </label>
              </>
            )}
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              {modal === "join" ? "Join Circle" : "Create Circle"}
              {!pending && <ArrowUpRight />}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

// ─────────────────────────────────────────────────────────────
// Circle chat
// ─────────────────────────────────────────────────────────────
export function CircleChat({ circleId }: { circleId: string }) {
  const {
    circles,
    circlesStatus,
    goals,
    messages,
    openCircle,
    circleDetail,
    loadEarlierMessages,
    sendMessage,
    reactToMessage,
    shareGoal,
    sendTyping,
    typingIn,
  } = useWins();
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [members, setMembers] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [invite, setInvite] = useState(false);
  const [copied, setCopied] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  // Load the chat and join its live room while this page is open
  useEffect(() => openCircle(circleId), [openCircle, circleId]);

  const circle = circles.find((c) => c.id === circleId);
  const detail = circleDetail(circleId);
  const list = messages[circleId] ?? [];
  const typingName = typingIn(circleId);

  useEffect(() => {
    if (list.length > 7) bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [list.length]);

  if (!circle) {
    const loading = circlesStatus === "loading" || detail?.status === "loading";
    return (
      <AppShell title="My Circles">
        {loading ? (
          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground py-6">
            <Loader2 className="size-4 animate-spin" />
            Opening your Circle…
          </p>
        ) : (
          <>
            <PageHeading
              title="This Circle isn’t here yet"
              subtitle={
                detail?.status === "error" && detail.error && !/couldn't find/i.test(detail.error)
                  ? detail.error
                  : "There’s a little community waiting for you."
              }
            />
            <Button asChild>
              <Link to="/circles">Back to Circles</Link>
            </Button>
          </>
        )}
      </AppShell>
    );
  }

  const isMine = (m: Message) => m.mine ?? m.author === "Joy";
  const myGoalIds = new Set(goals.map((g) => g.id));
  const sharedGoals = detail?.sharedGoals ?? [];
  const shareable = goals.filter((g) => !circle.goalIds.includes(g.id));
  const inviteCode = circle.inviteCode ?? "BLOOM26";

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const message = text.trim();
    if (!message) return;
    setText("");
    setEmoji(false);
    // If it couldn't be sent, put the words back so nothing is lost
    if (!(await sendMessage(circleId, message))) setText((current) => current || message);
  }

  // Shared goal shown in a chat message: from the message itself, or (sample) from my goals
  const goalFor = (m: Message): SharedGoal | undefined => {
    if (m.goal) return m.goal;
    const g = goals.find((goal) => goal.id === m.goalId);
    return g
      ? { id: g.id, title: g.title, category: g.category, tone: g.tone, progress: goalProgress(g) }
      : undefined;
  };

  return (
    <AppShell title="Circle chat">
      <div className="flex items-center justify-between mb-5">
        <Button asChild variant="link" className="px-0 text-xs">
          <Link to="/circles">
            <ArrowLeft />
            Back to my Circles
          </Link>
        </Button>
        <span className="badge tone-sage">
          <Users className="size-3" />
          Your private little corner
        </span>
      </div>
      <section className="surface chat-layout">
        <div className="min-w-0 flex flex-col">
          <header className="flex items-center justify-between px-5 sm:px-6 py-5 border-b gap-3">
            <div className="flex gap-3 items-center">
              <span className={`soft-icon tone-${circle.tone} text-2xl`}>{circle.emoji}</span>
              <div>
                <h1 className="text-lg font-semibold">{circle.name}</h1>
                <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-primary" />
                  {circle.members} {circle.members === 1 ? "member" : "members"} · A little space to
                  grow
                </p>
              </div>
            </div>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Show members and shared goals"
                className="lg:hidden"
                onClick={() => setMembers(!members)}
              >
                <Users />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Invite friends"
                onClick={() => setInvite(true)}
              >
                <MoreHorizontal />
              </Button>
            </div>
          </header>

          <div
            className="flex-1 p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[650px]"
            aria-label="Circle messages"
          >
            {detail?.hasMoreMessages && (
              <div className="text-center">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-[10px]"
                  onClick={() => void loadEarlierMessages(circleId)}
                >
                  Load earlier messages
                </Button>
              </div>
            )}
            {detail?.status === "loading" && list.length === 0 && (
              <p
                role="status"
                className="flex items-center justify-center gap-2 text-xs text-muted-foreground py-12"
              >
                <Loader2 className="size-4 animate-spin" />
                Loading messages…
              </p>
            )}
            {detail?.status !== "loading" && list.length === 0 && (
              <div className="text-center py-12">
                <span className="text-4xl">🌱</span>
                <h2 className="font-display text-xl mt-4">Every Circle starts with a hello.</h2>
                <p className="text-xs text-muted-foreground mt-3">
                  Send your first little message below.
                </p>
              </div>
            )}
            {list.map((m, i) => {
              const day = chatDayLabel(m.createdAt);
              const divider =
                i === 0 || chatDayLabel(list[i - 1]?.createdAt) !== day ? (
                  <div className="text-center flex items-center gap-4 text-[9px] text-muted-foreground uppercase">
                    <span className="flex-1 border-t" />
                    {day}
                    <span className="flex-1 border-t" />
                  </div>
                ) : null;
              return (
                <Fragment key={m.id}>
                  {divider}
                  <ChatMessage
                    message={m}
                    mine={isMine(m)}
                    goal={m.kind === "goal" ? goalFor(m) : undefined}
                    goalIsMine={m.goalId ? myGoalIds.has(m.goalId) : false}
                    onReact={() => reactToMessage(circleId, m.id)}
                  />
                </Fragment>
              );
            })}
            <div ref={bottom} />
          </div>

          <div
            className="px-6 text-[9px] text-muted-foreground flex gap-1.5 items-center h-6"
            aria-live="polite"
          >
            {typingName && (
              <>
                <span className="flex gap-0.5">
                  {[1, 2, 3].map((d) => (
                    <span key={d} className="size-1 rounded-full bg-primary/40" />
                  ))}
                </span>
                {typingName} is typing…
              </>
            )}
          </div>
          <form
            onSubmit={send}
            className="m-4 sm:m-5 mt-2 border rounded-xl bg-background flex items-end gap-2 p-2 relative"
          >
            {emoji && (
              <div className="surface absolute bottom-16 left-0 flex p-2 gap-1">
                {["💚", "🌷", "🎉", "✨", "☀️", "☕"].map((v) => (
                  <Button
                    key={v}
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setText((t) => t + v)}
                  >
                    {v}
                  </Button>
                ))}
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Add emoji"
              onClick={() => setEmoji(!emoji)}
            >
              <Smile className="text-muted-foreground" />
            </Button>
            <textarea
              aria-label="Message your Circle"
              placeholder="Share a little update…"
              rows={1}
              maxLength={2000}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (e.target.value.trim()) sendTyping(circleId);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              className="flex-1 min-w-0 resize-none bg-transparent py-2 text-xs outline-none max-h-24"
            />
            <Button size="icon" type="submit" disabled={!text.trim()} aria-label="Send message">
              <Send />
            </Button>
          </form>
        </div>

        <aside
          className={`chat-members ${members ? "visible" : ""} border-l bg-background p-5 space-y-7`}
        >
          <div>
            <h2 className="text-sm font-semibold">Our little Circle</h2>
            <p className="text-xs text-muted-foreground leading-relaxed mt-3">
              {circle.description}
            </p>
            <Button
              variant="outline"
              className="text-[10px] w-full mt-4"
              onClick={() => setInvite(true)}
            >
              <Link2 />
              Invite a friend
            </Button>
          </div>
          <div>
            <div className="flex justify-between">
              <h2 className="text-xs font-semibold">Shared goals</h2>
              <span className="text-[10px] text-muted-foreground">{sharedGoals.length}</span>
            </div>
            <div className="space-y-3 mt-4">
              {sharedGoals.map((g) => {
                const body = (
                  <>
                    <span className={`badge tone-${g.tone}`}>{g.category}</span>
                    <h3 className="text-xs font-medium mt-2 mb-3">{g.title}</h3>
                    <Progress value={g.progress} tone={g.tone} />
                    <p className="text-[9px] text-muted-foreground mt-2">
                      {g.progress}% of the way there
                      {g.owner ? ` · ${myGoalIds.has(g.id) ? "yours" : g.owner}` : ""}
                    </p>
                  </>
                );
                return myGoalIds.has(g.id) ? (
                  <Link
                    key={g.id}
                    to="/goals/$goalId"
                    params={{ goalId: g.id }}
                    className="block surface p-3"
                  >
                    {body}
                  </Link>
                ) : (
                  <div key={g.id} className="surface p-3">
                    {body}
                  </div>
                );
              })}
              {sharedGoals.length === 0 && (
                <p className="text-xs text-muted-foreground">A little space for shared dreams.</p>
              )}
              {shareable.length > 0 && (
                <ShareGoal goals={shareable} onShare={(g) => shareGoal(circleId, g)} />
              )}
            </div>
          </div>
          <div>
            <h2 className="text-xs font-semibold">
              Members{" "}
              <span className="text-muted-foreground font-normal ml-1">({circle.members})</span>
            </h2>
            <div className="space-y-4 mt-4">
              {(detail?.members ?? []).map((p) => {
                const you = p.id ? p.id === user?.id : p.name === "Joy";
                return (
                  <div key={p.id ?? p.name} className="flex gap-3 items-center">
                    <Avatar name={p.name} initials={p.initials} tone={p.tone} />
                    <span className="text-xs min-w-0 truncate">
                      {p.name}
                      {you ? " (you)" : ""}
                    </span>
                    {p.role === "creator" && (
                      <span className="badge tone-sage ml-auto !text-[8px]">Creator</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="border-t pt-5">
            <p className="font-display italic text-xs leading-loose text-muted-foreground text-center">
              “Alone we can do so little;
              <br />
              together we can do so much.”
            </p>
            <Heart className="size-3 text-blush-foreground mx-auto mt-3" />
          </div>
        </aside>
      </section>

      <Dialog
        open={invite}
        onOpenChange={(open) => {
          setInvite(open);
          if (!open) setCopied(false);
        }}
      >
        <DialogContent className="w-[calc(100%-32px)] rounded-xl">
          <DialogTitle>A little invitation</DialogTitle>
          <DialogDescription>
            Share this code with someone who makes your world a little brighter. They can join from{" "}
            <strong>My Circles → Join a Circle</strong>.
          </DialogDescription>
          <div className="p-5 bg-secondary rounded-lg text-center font-semibold tracking-[3px]">
            {inviteCode}
          </div>
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(inviteCode);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            <Copy />
            {copied ? "Code copied" : "Copy invite code"}
          </Button>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function ChatMessage({
  message: m,
  mine,
  goal,
  goalIsMine,
  onReact,
}: {
  message: Message;
  mine: boolean;
  goal: SharedGoal | undefined;
  goalIsMine: boolean;
  onReact: () => void;
}) {
  const avatar = <Avatar name={m.author} initials={m.initials} tone={m.tone} />;

  if (m.kind === "celebration") {
    return (
      <div className="mx-auto max-w-[85%] bg-honey/65 rounded-xl p-4 text-center">
        <Sparkles className="size-5 text-honey-foreground mx-auto" />
        <p className="text-xs font-semibold mt-2">{m.text}</p>
        <p className="text-[10px] text-muted-foreground mt-1.5">
          One more little win. A whole Circle cheering.
        </p>
        <Button
          variant="ghost"
          size="sm"
          className={`h-6 text-[10px] mt-2 ${m.reacted ? "bg-blush" : "bg-card/70"}`}
          onClick={onReact}
          aria-label="Celebrate milestone"
        >
          🎉 {m.reactions ?? 0}
        </Button>
      </div>
    );
  }

  if (m.kind === "goal" && goal) {
    const card = (
      <>
        <div className="flex gap-2 text-[10px] text-muted-foreground">
          <Target className="size-3" />A shared little goal
        </div>
        <p className="text-sm font-medium mt-2">{goal.title}</p>
        <div className="mt-3">
          <Progress value={goal.progress} tone="blush" />
        </div>
        <p className="text-[9px] text-blush-foreground mt-2 flex items-center gap-1">
          {goalIsMine ? "View your goal" : `Cheer ${mine ? "yourself" : "them"} on`}
          {goalIsMine && <ArrowUpRight className="size-3" />}
        </p>
      </>
    );
    return (
      <div className="flex gap-3">
        {avatar}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold mb-2">
            {mine ? "You" : m.author}{" "}
            <span className="font-normal text-muted-foreground ml-2">{m.time}</span>
          </p>
          {goalIsMine ? (
            <Link
              to="/goals/$goalId"
              params={{ goalId: goal.id }}
              className="surface p-4 max-w-80 block !bg-blush/35"
            >
              {card}
            </Link>
          ) : (
            <div className="surface p-4 max-w-80 !bg-blush/35">{card}</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex gap-3 ${mine ? "flex-row-reverse" : ""} ${m.pending ? "opacity-60" : ""}`}
    >
      {avatar}
      <div className={`flex flex-col flex-1 min-w-0 ${mine ? "items-end" : ""}`}>
        <p className="text-[10px] font-semibold mb-1.5">
          {mine ? "You" : m.author}
          <span className="font-normal text-muted-foreground ml-2">
            {m.pending ? "Sending…" : m.time}
          </span>
        </p>
        <div className={`chat-message ${mine ? "own" : ""} whitespace-pre-wrap break-words`}>
          {m.text}
        </div>
        {!m.pending && (
          <Button
            variant="ghost"
            size="sm"
            className={`h-6 px-2 text-[10px] mt-1.5 ${m.reacted ? "bg-blush text-blush-foreground" : "text-muted-foreground"}`}
            onClick={onReact}
            aria-label={`Love ${mine ? "your" : `${m.author}'s`} message`}
            aria-pressed={m.reacted ?? false}
          >
            <Heart className={`!size-3 ${m.reacted ? "fill-current" : ""}`} />
            {m.reactions || "React"}
          </Button>
        )}
      </div>
    </div>
  );
}

function ShareGoal({
  goals,
  onShare,
}: {
  goals: Goal[];
  onShare: (goal: Goal) => Promise<boolean>;
}) {
  const [goalId, setGoalId] = useState("");
  const [sharing, setSharing] = useState(false);
  const chosen = goals.find((g) => g.id === goalId);
  return (
    <div className="surface p-3 space-y-2 !bg-secondary/40">
      <label className="field !text-[10px]">
        Share one of your goals
        <select
          value={goalId}
          onChange={(e) => setGoalId(e.target.value)}
          className="!py-2 !text-xs"
        >
          <option value="">Choose a goal…</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
      </label>
      <Button
        size="sm"
        className="w-full text-[10px]"
        disabled={!chosen || sharing}
        onClick={async () => {
          if (!chosen) return;
          setSharing(true);
          if (await onShare(chosen)) setGoalId("");
          setSharing(false);
        }}
      >
        {sharing ? <Loader2 className="animate-spin" /> : <Target />}
        Share with the Circle
      </Button>
    </div>
  );
}
