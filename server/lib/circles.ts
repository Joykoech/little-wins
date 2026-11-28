import { randomInt } from "node:crypto";
import { z } from "zod";
import type { Goal, Milestone, User } from "@prisma/client";
import { TONES } from "./goals";

// ─────────────────────────────────────────────────────────────
// Circle and message validation and response shaping
// ─────────────────────────────────────────────────────────────

export const createCircleInput = z.object({
  name: z.string().trim().min(1, "Give your Circle a name.").max(60),
  description: z.string().trim().max(280).default(""),
  emoji: z.string().trim().min(1).max(8).default("🌷"),
  tone: z.enum(TONES).default("blush"),
});

export const joinCircleInput = z.object({
  inviteCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, "Enter an invite code with at least 4 characters.")
    .max(12, "That invite code is too long."),
});

export const messageInput = z.object({
  content: z.string().trim().min(1, "Write a little something first.").max(2000),
});

export const shareGoalInput = z.object({ goalId: z.string().min(1).max(64) });

// No 0/O or 1/I, so codes are easy to read out to a friend
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function generateInviteCode(length = 6) {
  return Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

type PublicUser = Pick<User, "id" | "displayName" | "initials" | "tone">;

/** The only user fields other members ever see (never email or password hash). */
export const publicUserSelect = {
  id: true,
  displayName: true,
  initials: true,
  tone: true,
} as const;

export const toAuthorDto = (u: PublicUser) => ({
  id: u.id,
  displayName: u.displayName,
  initials: u.initials,
  tone: u.tone,
});

type GoalWithProgress = Goal & { milestones: Pick<Milestone, "isDone">[]; user: PublicUser };

export function toSharedGoalDto(goal: GoalWithProgress) {
  const done = goal.milestones.filter((m) => m.isDone).length;
  return {
    id: goal.id,
    title: goal.title,
    category: goal.category,
    tone: goal.tone,
    progress: goal.milestones.length ? Math.round((done / goal.milestones.length) * 100) : 0,
    owner: toAuthorDto(goal.user),
  };
}

/** Prisma `include` for a message: its author, any shared goal, and whether *this* user reacted. */
export const messageInclude = (userId: string) => ({
  user: { select: publicUserSelect },
  referencedGoal: {
    include: { milestones: { select: { isDone: true } }, user: { select: publicUserSelect } },
  },
  reactedBy: { where: { userId }, select: { userId: true } },
});

type MessageRow = {
  id: string;
  circleId: string;
  content: string;
  kind: string;
  reactions: number;
  createdAt: Date;
  referencedGoalId: string | null;
  user: PublicUser;
  referencedGoal: GoalWithProgress | null;
  reactedBy: { userId: string }[];
};

export const toMessageDto = (m: MessageRow) => ({
  id: m.id,
  circleId: m.circleId,
  author: toAuthorDto(m.user),
  content: m.content,
  kind: m.kind,
  goal: m.referencedGoal ? toSharedGoalDto(m.referencedGoal) : null,
  reactions: m.reactions,
  reacted: m.reactedBy.length > 0,
  createdAt: m.createdAt.toISOString(),
});

export type MessageDto = ReturnType<typeof toMessageDto>;

/** Prisma `include` for a Circle summary as seen by `userId`. */
export const circleSummaryInclude = (userId: string) => ({
  _count: { select: { members: true } },
  sharedGoals: { select: { goalId: true } },
  members: { where: { userId }, select: { role: true } },
  messages: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    include: { user: { select: publicUserSelect } },
  },
});

type CircleRow = {
  id: string;
  name: string;
  description: string | null;
  emoji: string;
  tone: string;
  inviteCode: string;
  createdAt: Date;
  _count: { members: number };
  sharedGoals: { goalId: string }[];
  members: { role: string }[];
  messages: { content: string; kind: string; createdAt: Date; user: PublicUser }[];
};

export function toCircleDto(c: CircleRow) {
  const last = c.messages[0];
  return {
    id: c.id,
    name: c.name,
    description: c.description ?? "",
    emoji: c.emoji,
    tone: c.tone,
    inviteCode: c.inviteCode,
    role: c.members[0]?.role ?? "member",
    members: c._count.members,
    goalIds: c.sharedGoals.map((g) => g.goalId),
    lastMessage: last
      ? {
          author: last.user.displayName,
          content: last.content,
          kind: last.kind,
          createdAt: last.createdAt.toISOString(),
        }
      : null,
    createdAt: c.createdAt.toISOString(),
  };
}

export const MESSAGE_PAGE_SIZE = 50;
