import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { requireAuth } from "../middleware/auth";
import {
  allMilestonesDone,
  createGoalInput,
  goalDetails,
  goalInput,
  toDbDate,
  toGoalDto,
  toggleMilestoneInput,
  validationMessage,
  type GoalInput,
} from "../lib/goals";

export const goalsRouter = Router();

// Every goal route needs a logged-in user, and every query is scoped to
// that user's id, so one person can never read or change another's goals.
goalsRouter.use(requireAuth);

const userIdOf = (req: Request) => req.user!.userId;

function notFound(res: Response) {
  // Same answer whether the goal doesn't exist or belongs to someone else
  res.status(404).json({ success: false, message: "We couldn't find that goal." });
}

async function loadGoal(id: string, userId: string) {
  return prisma.goal.findFirst({ where: { id, userId }, include: goalDetails });
}

/** Keep the reward's unlocked state in step with the milestones (unlocked when all are done). */
async function syncReward(tx: Prisma.TransactionClient, goalId: string) {
  const milestones = await tx.milestone.findMany({ where: { goalId }, select: { isDone: true } });
  const unlocked = allMilestonesDone(milestones.map((m) => ({ done: m.isDone })));
  await tx.reward.updateMany({
    where: { goalId, isUnlocked: !unlocked },
    data: { isUnlocked: unlocked, unlockedAt: unlocked ? new Date() : null },
  });
}

const goalFields = (input: GoalInput) => ({
  title: input.title,
  description: input.description || null,
  category: input.category,
  tone: input.tone,
  deadline: toDbDate(input.deadline),
});

// GET /api/goals: all of the logged-in user's goals, oldest first
goalsRouter.get("/", async (req, res) => {
  const goals = await prisma.goal.findMany({
    where: { userId: userIdOf(req) },
    orderBy: { createdAt: "asc" },
    include: goalDetails,
  });
  res.json({ success: true, goals: goals.map(toGoalDto) });
});

// GET /api/goals/:id
goalsRouter.get("/:id", async (req, res) => {
  const goal = await loadGoal(req.params.id, userIdOf(req));
  if (!goal) return notFound(res);
  res.json({ success: true, goal: toGoalDto(goal) });
});

// POST /api/goals: create a goal with its milestones and reward
goalsRouter.post("/", async (req, res, next) => {
  const parsed = createGoalInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: validationMessage(parsed.error) });
    return;
  }
  const input = parsed.data;
  const now = new Date();

  try {
    const goal = await prisma.goal.create({
      data: {
        ...(input.id ? { id: input.id } : {}),
        userId: userIdOf(req),
        ...goalFields(input),
        milestones: {
          create: input.milestones.map((m, i) => ({
            title: m.title,
            isDone: m.done,
            completedAt: m.done ? now : null,
            targetDate: m.date ? toDbDate(m.date) : null,
            sortOrder: i,
          })),
        },
        ...(input.reward
          ? {
              reward: {
                create: {
                  title: input.reward,
                  isUnlocked: allMilestonesDone(input.milestones),
                  unlockedAt: allMilestonesDone(input.milestones) ? now : null,
                },
              },
            }
          : {}),
      },
      include: goalDetails,
    });
    res.status(201).json({ success: true, goal: toGoalDto(goal) });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      res.status(409).json({ success: false, message: "A goal with that id already exists." });
      return;
    }
    next(err);
  }
});

// PUT /api/goals/:id: replace a goal's details, milestones and reward
goalsRouter.put("/:id", async (req, res) => {
  const parsed = goalInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: validationMessage(parsed.error) });
    return;
  }
  const input = parsed.data;
  const existing = await loadGoal(req.params.id, userIdOf(req));
  if (!existing) return notFound(res);

  const now = new Date();
  const previous = new Map(existing.milestones.map((m) => [m.id, m]));
  const keptIds = new Set(
    input.milestones.flatMap((m) => (m.id && previous.has(m.id) ? [m.id] : [])),
  );

  await prisma.$transaction(async (tx) => {
    await tx.goal.update({ where: { id: existing.id }, data: goalFields(input) });

    // Milestones: remove the ones left out, update the ones kept, create the new ones
    await tx.milestone.deleteMany({ where: { goalId: existing.id, id: { notIn: [...keptIds] } } });
    for (const [i, m] of input.milestones.entries()) {
      const before = m.id ? previous.get(m.id) : undefined;
      const data = {
        title: m.title,
        isDone: m.done,
        targetDate: m.date ? toDbDate(m.date) : null,
        sortOrder: i,
        // Keep the original completion time unless the milestone was just ticked or unticked
        completedAt: m.done ? (before?.isDone ? before.completedAt : now) : null,
      };
      if (before) await tx.milestone.update({ where: { id: before.id }, data });
      else await tx.milestone.create({ data: { ...data, goalId: existing.id } });
    }

    if (input.reward) {
      await tx.reward.upsert({
        where: { goalId: existing.id },
        update: { title: input.reward },
        create: { goalId: existing.id, title: input.reward },
      });
    } else {
      await tx.reward.deleteMany({ where: { goalId: existing.id } });
    }
    await syncReward(tx, existing.id);
  });

  const goal = await loadGoal(existing.id, userIdOf(req));
  res.json({ success: true, goal: toGoalDto(goal!) });
});

// PATCH /api/goals/:id/milestones/:milestoneId: tick or untick one milestone
goalsRouter.patch("/:id/milestones/:milestoneId", async (req, res) => {
  const parsed = toggleMilestoneInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Send { done: true } or { done: false }." });
    return;
  }
  const userId = userIdOf(req);
  const milestone = await prisma.milestone.findFirst({
    where: { id: req.params.milestoneId, goalId: req.params.id, goal: { userId } },
  });
  if (!milestone) return notFound(res);

  const { done } = parsed.data;
  await prisma.$transaction(async (tx) => {
    if (milestone.isDone !== done) {
      await tx.milestone.update({
        where: { id: milestone.id },
        data: { isDone: done, completedAt: done ? new Date() : null },
      });
    }
    await syncReward(tx, milestone.goalId);
  });

  const goal = await loadGoal(milestone.goalId, userId);
  res.json({ success: true, goal: toGoalDto(goal!) });
});

// DELETE /api/goals/:id: milestones and reward are removed with it (cascade)
goalsRouter.delete("/:id", async (req, res) => {
  const { count } = await prisma.goal.deleteMany({
    where: { id: req.params.id, userId: userIdOf(req) },
  });
  if (count === 0) return notFound(res);
  res.status(204).end();
});
