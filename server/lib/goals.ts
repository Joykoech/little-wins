import { z } from "zod";
import type { Goal, Milestone, Reward } from "@prisma/client";

// ─────────────────────────────────────────────────────────────
// Goal request validation and response shaping
//
// The API speaks the same Goal shape the frontend uses
// (src/features/little-wins/data.ts), so pages need no translation:
//   { id, title, description, category, tone, deadline: "YYYY-MM-DD",
//     reward, milestones: [{ id, title, done, date: "YYYY-MM-DD" }] }
// ─────────────────────────────────────────────────────────────

export const CATEGORIES = [
  "Personal growth",
  "Wellness",
  "Finance",
  "Adventure",
  "Creativity",
] as const;
export const TONES = ["sage", "blush", "lavender", "honey"] as const;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must look like 2026-12-31.")
  .refine((d) => {
    // Rejects impossible days like 2026-02-30 (which Date would roll over to March)
    const date = toDbDate(d);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(d);
  }, "That date doesn't exist.");

const milestoneInput = z.object({
  // Existing milestone ids are kept on edit; anything else is treated as a new milestone
  id: z.string().max(64).optional(),
  title: z.string().trim().min(1, "Every milestone needs a name.").max(120),
  done: z.boolean().default(false),
  date: isoDate.optional(),
});

export const goalInput = z.object({
  title: z.string().trim().min(1, "Give your goal a name.").max(120),
  description: z.string().trim().max(1000).default(""),
  category: z.enum(CATEGORIES),
  tone: z.enum(TONES),
  deadline: isoDate,
  reward: z.string().trim().max(120).default(""),
  milestones: z.array(milestoneInput).max(50, "A goal can have up to 50 milestones.").default([]),
});

// The client may choose the new goal's id, so it can link to the goal before the save finishes
export const createGoalInput = goalInput.extend({ id: z.uuid().optional() });

export const toggleMilestoneInput = z.object({ done: z.boolean() });

export type GoalInput = z.infer<typeof goalInput>;

/** "2026-12-31" → midnight UTC, so the calendar day survives any server timezone. */
export function toDbDate(isoDay: string): Date {
  return new Date(`${isoDay}T00:00:00.000Z`);
}

export const toIsoDay = (date: Date) => date.toISOString().slice(0, 10);

export type GoalWithDetails = Goal & { milestones: Milestone[]; reward: Reward | null };

/** Prisma `include` that loads everything toGoalDto needs, milestones in their saved order. */
export const goalDetails = {
  milestones: { orderBy: { sortOrder: "asc" as const } },
  reward: true,
};

export function toGoalDto(goal: GoalWithDetails) {
  const deadline = toIsoDay(goal.deadline);
  return {
    id: goal.id,
    title: goal.title,
    description: goal.description ?? "",
    category: goal.category,
    tone: goal.tone,
    deadline,
    reward: goal.reward?.title ?? "",
    milestones: goal.milestones.map((m) => ({
      id: m.id,
      title: m.title,
      done: m.isDone,
      date: m.targetDate ? toIsoDay(m.targetDate) : deadline,
    })),
  };
}

export const allMilestonesDone = (milestones: { done: boolean }[]) =>
  milestones.length > 0 && milestones.every((m) => m.done);

export function validationMessage(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid request.";
}
