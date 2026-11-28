// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  createCircleInput,
  generateInviteCode,
  joinCircleInput,
  messageInput,
  toMessageDto,
} from "./circles";

describe("generateInviteCode", () => {
  it("makes 6-character codes without look-alike characters (0/O, 1/I)", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateInviteCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    }
  });
});

describe("Circle input", () => {
  it("needs a name and fills in friendly defaults", () => {
    expect(createCircleInput.safeParse({ name: "  " }).success).toBe(false);
    expect(createCircleInput.parse({ name: " Runners " })).toEqual({
      name: "Runners",
      description: "",
      emoji: "🌷",
      tone: "blush",
    });
  });

  it("reads invite codes in any case", () => {
    expect(joinCircleInput.parse({ inviteCode: " run26x " }).inviteCode).toBe("RUN26X");
    expect(joinCircleInput.safeParse({ inviteCode: "ab" }).success).toBe(false);
  });

  it("refuses empty messages", () => {
    expect(messageInput.safeParse({ content: "   " }).success).toBe(false);
    expect(messageInput.parse({ content: " hi " }).content).toBe("hi");
  });
});

describe("toMessageDto", () => {
  it("shares only the author's public details and whether I reacted", () => {
    const dto = toMessageDto({
      id: "m1",
      circleId: "c1",
      content: "Hello",
      kind: "text",
      reactions: 2,
      createdAt: new Date("2026-11-28T09:00:00Z"),
      referencedGoalId: null,
      // Extra fields (as if a full user row slipped through) must not reach other members
      user: {
        id: "u1",
        displayName: "Amani",
        initials: "AM",
        tone: "sage",
        email: "amani@example.com",
        passwordHash: "secret",
      } as never,
      referencedGoal: null,
      reactedBy: [{ userId: "me" }],
    });
    expect(dto.author).toEqual({ id: "u1", displayName: "Amani", initials: "AM", tone: "sage" });
    expect(JSON.stringify(dto)).not.toMatch(/amani@example|secret/);
    expect(dto.reacted).toBe(true);
  });
});
