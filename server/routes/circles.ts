import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { requireAuth } from "../middleware/auth";
import { emitToCircle, isCircleMember } from "../realtime";
import {
  MESSAGE_PAGE_SIZE,
  circleSummaryInclude,
  createCircleInput,
  generateInviteCode,
  joinCircleInput,
  messageInclude,
  messageInput,
  publicUserSelect,
  shareGoalInput,
  toAuthorDto,
  toCircleDto,
  toMessageDto,
  toSharedGoalDto,
} from "../lib/circles";

export const circlesRouter = Router();

// Every route needs a login, and everything inside a Circle needs membership.
// Non-members get the same 404 as a Circle that doesn't exist.
circlesRouter.use(requireAuth);

const userIdOf = (req: Request) => req.user!.userId;

function notFound(res: Response) {
  res.status(404).json({ success: false, message: "We couldn't find that Circle." });
}

function badRequest(res: Response, error: { issues: { message: string }[] }) {
  res.status(400).json({ success: false, message: error.issues[0]?.message ?? "Invalid request." });
}

const isUniqueClash = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

async function loadSummary(circleId: string, userId: string) {
  const circle = await prisma.circle.findUnique({
    where: { id: circleId },
    include: circleSummaryInclude(userId),
  });
  return circle ? toCircleDto(circle) : null;
}

// GET /api/circles: the Circles I belong to
circlesRouter.get("/", async (req, res) => {
  const userId = userIdOf(req);
  const circles = await prisma.circle.findMany({
    where: { members: { some: { userId } } },
    orderBy: { createdAt: "asc" },
    include: circleSummaryInclude(userId),
  });
  res.json({ success: true, circles: circles.map(toCircleDto) });
});

// POST /api/circles: create a Circle; the creator is its first member
circlesRouter.post("/", async (req, res, next) => {
  const parsed = createCircleInput.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  const userId = userIdOf(req);

  // Invite codes are random; on the rare clash with an existing code, try another
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const created = await prisma.circle.create({
        data: {
          ...parsed.data,
          description: parsed.data.description || null,
          inviteCode: generateInviteCode(),
          creatorId: userId,
          members: { create: { userId, role: "creator" } },
        },
      });
      res.status(201).json({ success: true, circle: await loadSummary(created.id, userId) });
      return;
    } catch (err) {
      if (!isUniqueClash(err)) return next(err);
    }
  }
  next(new Error("Couldn't generate a unique invite code."));
});

// POST /api/circles/join  { inviteCode }: join by code (joining twice is fine)
circlesRouter.post("/join", async (req, res, next) => {
  const parsed = joinCircleInput.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);
  const userId = userIdOf(req);

  const circle = await prisma.circle.findUnique({ where: { inviteCode: parsed.data.inviteCode } });
  if (!circle) {
    res.status(404).json({
      success: false,
      message: "No Circle has that invite code. Check it with your friend and try again.",
    });
    return;
  }

  let joined = false;
  try {
    await prisma.circleMember.create({ data: { circleId: circle.id, userId } });
    joined = true;
  } catch (err) {
    if (!isUniqueClash(err)) return next(err); // already a member: that's fine
  }

  if (joined) {
    const member = await prisma.user.findUnique({
      where: { id: userId },
      select: publicUserSelect,
    });
    if (member) {
      emitToCircle(circle.id, "member:joined", {
        circleId: circle.id,
        member: { ...toAuthorDto(member), role: "member" },
      });
    }
  }
  res.status(joined ? 201 : 200).json({
    success: true,
    joined,
    circle: await loadSummary(circle.id, userId),
  });
});

// GET /api/circles/:id: a Circle with its members and shared goals
circlesRouter.get("/:id", async (req, res) => {
  const userId = userIdOf(req);
  if (!(await isCircleMember(req.params.id, userId))) return notFound(res);

  const [summary, members, shared] = await Promise.all([
    loadSummary(req.params.id, userId),
    prisma.circleMember.findMany({
      where: { circleId: req.params.id },
      orderBy: { joinedAt: "asc" },
      include: { user: { select: publicUserSelect } },
    }),
    prisma.circleGoal.findMany({
      where: { circleId: req.params.id },
      orderBy: { sharedAt: "asc" },
      include: {
        goal: {
          include: { milestones: { select: { isDone: true } }, user: { select: publicUserSelect } },
        },
      },
    }),
  ]);
  if (!summary) return notFound(res);

  res.json({
    success: true,
    circle: {
      ...summary,
      memberList: members.map((m) => ({ ...toAuthorDto(m.user), role: m.role })),
      sharedGoals: shared.map((s) => toSharedGoalDto(s.goal)),
    },
  });
});

// GET /api/circles/:id/messages?before=<ISO date>: newest 50 (oldest first), paging backwards
circlesRouter.get("/:id/messages", async (req, res) => {
  const userId = userIdOf(req);
  if (!(await isCircleMember(req.params.id, userId))) return notFound(res);

  const beforeParam = typeof req.query["before"] === "string" ? req.query["before"] : undefined;
  const before = beforeParam ? new Date(beforeParam) : undefined;
  if (before && Number.isNaN(before.getTime())) {
    res.status(400).json({ success: false, message: "`before` must be a date." });
    return;
  }

  const rows = await prisma.message.findMany({
    where: { circleId: req.params.id, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: "desc" },
    take: MESSAGE_PAGE_SIZE + 1,
    include: messageInclude(userId),
  });
  const hasMore = rows.length > MESSAGE_PAGE_SIZE;
  res.json({
    success: true,
    messages: rows.slice(0, MESSAGE_PAGE_SIZE).reverse().map(toMessageDto),
    hasMore,
  });
});

// POST /api/circles/:id/messages  { content }: send a message to the Circle
circlesRouter.post("/:id/messages", async (req, res) => {
  const userId = userIdOf(req);
  if (!(await isCircleMember(req.params.id, userId))) return notFound(res);
  const parsed = messageInput.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);

  const row = await prisma.message.create({
    data: { circleId: req.params.id, userId, content: parsed.data.content },
    include: messageInclude(userId),
  });
  const message = toMessageDto(row);
  emitToCircle(req.params.id, "message:new", message);
  res.status(201).json({ success: true, message });
});

// POST /api/circles/:id/messages/:messageId/reactions: react, or take a reaction back
circlesRouter.post("/:id/messages/:messageId/reactions", async (req, res) => {
  const userId = userIdOf(req);
  const { id: circleId, messageId } = req.params;
  if (!(await isCircleMember(circleId, userId))) return notFound(res);
  const message = await prisma.message.findFirst({ where: { id: messageId, circleId } });
  if (!message) {
    res.status(404).json({ success: false, message: "We couldn't find that message." });
    return;
  }

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.messageReaction.findUnique({
      where: { messageId_userId: { messageId, userId } },
    });
    if (existing) {
      await tx.messageReaction.delete({ where: { messageId_userId: { messageId, userId } } });
    } else {
      await tx.messageReaction.create({ data: { messageId, userId } });
    }
    // Recount rather than +1/-1, so the stored count can never drift
    const reactions = await tx.messageReaction.count({ where: { messageId } });
    await tx.message.update({ where: { id: messageId }, data: { reactions } });
    return { reactions, reacted: !existing };
  });

  emitToCircle(circleId, "message:reactions", { circleId, messageId, reactions: result.reactions });
  res.json({ success: true, ...result });
});

// POST /api/circles/:id/goals  { goalId }: share one of my goals with the Circle
circlesRouter.post("/:id/goals", async (req, res, next) => {
  const userId = userIdOf(req);
  const circleId = req.params.id;
  if (!(await isCircleMember(circleId, userId))) return notFound(res);
  const parsed = shareGoalInput.safeParse(req.body);
  if (!parsed.success) return badRequest(res, parsed.error);

  // Only your own goals can be shared
  const goal = await prisma.goal.findFirst({
    where: { id: parsed.data.goalId, userId },
    include: { milestones: { select: { isDone: true } }, user: { select: publicUserSelect } },
  });
  if (!goal) {
    res.status(404).json({ success: false, message: "We couldn't find that goal." });
    return;
  }

  try {
    const message = await prisma.$transaction(async (tx) => {
      await tx.circleGoal.create({ data: { circleId, goalId: goal.id } });
      return tx.message.create({
        data: { circleId, userId, kind: "goal", content: goal.title, referencedGoalId: goal.id },
        include: messageInclude(userId),
      });
    });
    const dto = toMessageDto(message);
    emitToCircle(circleId, "message:new", dto);
    res.status(201).json({ success: true, message: dto, goal: toSharedGoalDto(goal) });
  } catch (err) {
    if (isUniqueClash(err)) {
      res.status(409).json({ success: false, message: "That goal is already shared here." });
      return;
    }
    next(err);
  }
});
