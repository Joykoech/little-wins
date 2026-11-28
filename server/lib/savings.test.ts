// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toDbDate } from "./dates";
import { MAX_DAILY_SAVING, savingsAmountInput, savingsDay, toEntryDto } from "./savings";

describe("savingsAmountInput", () => {
  it("accepts whole shillings", () => {
    expect(savingsAmountInput.parse({ amount: 250 })).toEqual({ amount: 250 });
    expect(savingsAmountInput.parse({ amount: MAX_DAILY_SAVING }).amount).toBe(MAX_DAILY_SAVING);
  });

  it.each([0, -5, 12.5, MAX_DAILY_SAVING + 1, "200", null])("rejects %j", (amount) => {
    expect(savingsAmountInput.safeParse({ amount }).success).toBe(false);
  });
});

describe("savingsDay", () => {
  const now = new Date("2026-11-28T10:00:00Z");

  it("accepts today, past days, and tomorrow (for timezones ahead of the server)", () => {
    for (const d of ["2026-11-28", "2025-01-01", "2026-11-29"]) {
      expect(savingsDay(now).safeParse(d).success).toBe(true);
    }
  });

  it("refuses days further in the future", () => {
    const result = savingsDay(now).safeParse("2026-11-30");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/future/);
  });

  it("refuses impossible dates", () => {
    expect(savingsDay(now).safeParse("2026-02-30").success).toBe(false);
  });
});

describe("toEntryDto", () => {
  it("returns the calendar day and amount", () => {
    expect(toEntryDto({ day: toDbDate("2026-11-28"), amount: 300 })).toEqual({
      date: "2026-11-28",
      amount: 300,
    });
  });
});
