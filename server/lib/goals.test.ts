// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  allMilestonesDone,
  createGoalInput,
  goalInput,
  toDbDate,
  toGoalDto,
  type GoalWithDetails,
} from "./goals";

const valid = {
  title: "  Run a 10K  ",
  category: "Wellness",
  tone: "blush",
  deadline: "2027-03-01",
};

describe("goalInput", () => {
  it("accepts a minimal goal and fills in defaults", () => {
    const parsed = goalInput.parse(valid);
    expect(parsed).toEqual({
      title: "Run a 10K",
      description: "",
      category: "Wellness",
      tone: "blush",
      deadline: "2027-03-01",
      reward: "",
      milestones: [],
    });
  });

  it("requires a title", () => {
    const result = goalInput.safeParse({ ...valid, title: "   " });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Give your goal a name.");
  });

  it("only allows known categories and tones", () => {
    expect(goalInput.safeParse({ ...valid, category: "Gaming" }).success).toBe(false);
    expect(goalInput.safeParse({ ...valid, tone: "neon" }).success).toBe(false);
  });

  it.each(["2026-02-30", "2026-13-45", "31/12/2026", "tomorrow"])(
    "rejects the date %s",
    (deadline) => {
      expect(goalInput.safeParse({ ...valid, deadline }).success).toBe(false);
    },
  );

  it("caps milestones at 50", () => {
    const milestones = Array.from({ length: 51 }, (_, i) => ({ title: `Step ${i}` }));
    expect(goalInput.safeParse({ ...valid, milestones }).success).toBe(false);
  });

  it("only accepts a UUID as a new goal's id", () => {
    expect(createGoalInput.safeParse({ ...valid, id: "not-a-uuid" }).success).toBe(false);
    expect(
      createGoalInput.safeParse({ ...valid, id: "11111111-1111-4111-8111-111111111111" }).success,
    ).toBe(true);
  });
});

describe("toGoalDto", () => {
  const row: GoalWithDetails = {
    id: "g1",
    userId: "u1",
    title: "Run a 10K",
    description: null,
    category: "Wellness",
    tone: "blush",
    deadline: toDbDate("2027-03-01"),
    createdAt: new Date(),
    updatedAt: new Date(),
    reward: {
      id: "r1",
      goalId: "g1",
      title: "New trainers",
      isUnlocked: false,
      unlockedAt: null,
      createdAt: new Date(),
    },
    milestones: [
      {
        id: "m1",
        goalId: "g1",
        title: "Run 2K",
        isDone: true,
        targetDate: toDbDate("2027-01-15"),
        sortOrder: 0,
        completedAt: new Date(),
        createdAt: new Date(),
      },
      {
        id: "m2",
        goalId: "g1",
        title: "Run 5K",
        isDone: false,
        targetDate: null,
        sortOrder: 1,
        completedAt: null,
        createdAt: new Date(),
      },
    ],
  };

  it("returns the shape the frontend uses, without internal fields", () => {
    expect(toGoalDto(row)).toEqual({
      id: "g1",
      title: "Run a 10K",
      description: "",
      category: "Wellness",
      tone: "blush",
      deadline: "2027-03-01",
      reward: "New trainers",
      milestones: [
        { id: "m1", title: "Run 2K", done: true, date: "2027-01-15" },
        // No target date of its own: falls back to the goal's deadline
        { id: "m2", title: "Run 5K", done: false, date: "2027-03-01" },
      ],
    });
  });

  it("uses an empty reward when there is none", () => {
    expect(toGoalDto({ ...row, reward: null }).reward).toBe("");
  });
});

describe("allMilestonesDone", () => {
  it("is true only when there are milestones and all are done", () => {
    expect(allMilestonesDone([])).toBe(false);
    expect(allMilestonesDone([{ done: true }, { done: false }])).toBe(false);
    expect(allMilestonesDone([{ done: true }, { done: true }])).toBe(true);
  });
});
