import { z } from "zod";

// Calendar days travel as "YYYY-MM-DD" strings and are stored as midnight UTC,
// so the day never shifts, whatever timezone the server runs in.

/** "2026-12-31" → midnight UTC. */
export function toDbDate(isoDay: string): Date {
  return new Date(`${isoDay}T00:00:00.000Z`);
}

/** A stored date → "2026-12-31". */
export const toIsoDay = (date: Date) => date.toISOString().slice(0, 10);

/** A real calendar day written as YYYY-MM-DD. */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must look like 2026-12-31.")
  .refine((d) => {
    // Rejects impossible days like 2026-02-30 (which Date would roll over to March)
    const date = toDbDate(d);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(d);
  }, "That date doesn't exist.");
