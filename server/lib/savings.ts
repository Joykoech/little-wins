import { z } from "zod";
import { isoDate, toDbDate, toIsoDay } from "./dates";

// Same limit as the frontend's "Today I saved ___ KES" form
export const MAX_DAILY_SAVING = 1_000_000;

export const savingsAmountInput = z.object({
  amount: z
    .number({ message: "Send the amount as a whole number of shillings." })
    .int("Send the amount as a whole number of shillings.")
    .min(1, "The amount must be at least KES 1.")
    .max(MAX_DAILY_SAVING, "The amount can be at most KES 1,000,000 a day."),
});

/**
 * The day being saved for, as the user's own calendar date ("YYYY-MM-DD").
 * The browser sends it because only it knows the user's timezone. Future days are
 * refused, allowing one day of slack for timezones ahead of the server.
 */
export function savingsDay(now: Date = new Date()) {
  const latest = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return isoDate.refine(
    (d) => toDbDate(d).getTime() <= toDbDate(toIsoDay(latest)).getTime(),
    "You can't record savings for a future day.",
  );
}

export const toEntryDto = (entry: { day: Date; amount: number }) => ({
  date: toIsoDay(entry.day),
  amount: entry.amount,
});
