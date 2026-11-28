import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { requireAuth } from "../middleware/auth";
import { toDbDate } from "../lib/dates";
import { savingsAmountInput, savingsDay, toEntryDto } from "../lib/savings";

export const savingsRouter = Router();

// Every route is for the logged-in user's own savings only
savingsRouter.use(requireAuth);

const userIdOf = (req: Request) => req.user!.userId;

function badRequest(res: Response, message: string) {
  res.status(400).json({ success: false, message });
}

/**
 * Recalculate the user's running totals from their entries and store them on the
 * user (so /api/auth/me stays accurate). Runs inside the same transaction as the change.
 */
async function refreshTotals(tx: Prisma.TransactionClient, userId: string) {
  const [sum, latest] = await Promise.all([
    tx.savingsEntry.aggregate({ where: { userId }, _sum: { amount: true }, _count: true }),
    tx.savingsEntry.findFirst({ where: { userId }, orderBy: { updatedAt: "desc" } }),
  ]);
  const totals = { savedDays: sum._count, amountSaved: sum._sum.amount ?? 0 };
  await tx.user.update({
    where: { id: userId },
    data: { ...totals, lastSavedAt: latest?.updatedAt ?? null },
  });
  return totals;
}

// GET /api/savings: every saved day (oldest first) and the totals
savingsRouter.get("/", async (req, res) => {
  const userId = userIdOf(req);
  const entries = await prisma.savingsEntry.findMany({
    where: { userId },
    orderBy: { day: "asc" },
  });
  res.json({
    success: true,
    entries: entries.map(toEntryDto),
    totals: {
      savedDays: entries.length,
      amountSaved: entries.reduce((sum, e) => sum + e.amount, 0),
    },
  });
});

// PUT /api/savings/:date  { amount }: record or change what was saved that day
savingsRouter.put("/:date", async (req, res) => {
  const day = savingsDay().safeParse(req.params.date);
  if (!day.success) return badRequest(res, day.error.issues[0]?.message ?? "Invalid date.");
  const body = savingsAmountInput.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error.issues[0]?.message ?? "Invalid amount.");

  const userId = userIdOf(req);
  const where = { userId_day: { userId, day: toDbDate(day.data) } };
  const { entry, totals } = await prisma.$transaction(async (tx) => {
    const entry = await tx.savingsEntry.upsert({
      where,
      update: { amount: body.data.amount },
      create: { userId, day: toDbDate(day.data), amount: body.data.amount },
    });
    return { entry, totals: await refreshTotals(tx, userId) };
  });
  res.json({ success: true, entry: toEntryDto(entry), totals });
});

// DELETE /api/savings/:date: undo a day. Safe to repeat: deleting a missing day is fine.
savingsRouter.delete("/:date", async (req, res) => {
  const day = savingsDay().safeParse(req.params.date);
  if (!day.success) return badRequest(res, day.error.issues[0]?.message ?? "Invalid date.");

  const userId = userIdOf(req);
  const totals = await prisma.$transaction(async (tx) => {
    await tx.savingsEntry.deleteMany({ where: { userId, day: toDbDate(day.data) } });
    return refreshTotals(tx, userId);
  });
  res.json({ success: true, totals });
});
