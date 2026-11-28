import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, savingsApi } from "./api";
import { useAuth } from "./auth";
import {
  NO_SAVINGS_BASELINE,
  SAMPLE_SAVINGS_STREAK,
  SAVINGS_BASELINE,
  dayKey,
  savingsStreak,
  savingsTotals,
  type SavingsLog,
} from "./data";
import { errorMessage, useReportSaveError } from "./sync-helpers";

/** Same meanings as GoalsStatus: sample (logged out), loading, ready, error. */
export type SavingsStatus = "sample" | "loading" | "ready" | "error";

/**
 * Savings for the shared store. Logged-out visitors get the sample challenge
 * (KES 14,800 over 148 days) and changes stay in the tab. Logged-in users start
 * from zero and every day they record is saved to their account.
 */
export function useSavingsSync() {
  const { status, token, logout } = useAuth();
  const live = status === "authenticated" && token !== null;
  const reportSaveError = useReportSaveError();

  const [log, setLog] = useState<SavingsLog>({});
  const [savingsStatus, setSavingsStatus] = useState<SavingsStatus>("sample");
  const [savingsError, setSavingsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const logRef = useRef(log);
  logRef.current = log;

  useEffect(() => {
    if (status === "loading") {
      setSavingsStatus("loading");
      return;
    }
    setLog({});
    setSavingsError(null);
    if (!live) {
      setSavingsStatus("sample");
      return;
    }
    let cancelled = false;
    setSavingsStatus("loading");
    savingsApi
      .list(token)
      .then((entries) => {
        if (cancelled) return;
        setLog(Object.fromEntries(entries.map((e) => [e.date, e.amount])));
        setSavingsStatus("ready");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) return logout();
        setSavingsError(errorMessage(err));
        setSavingsStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [status, live, token, logout, reloadKey]);

  /** Put one day back the way it was (undefined = no entry). */
  const restoreDay = (day: string, amount: number | undefined) =>
    setLog((prev) => {
      const next = { ...prev };
      if (amount === undefined) delete next[day];
      else next[day] = amount;
      return next;
    });

  const saveToday = useCallback(
    (amount: number) => {
      const day = dayKey();
      const previous = logRef.current[day];
      setLog((prev) => ({ ...prev, [day]: amount }));
      if (!live) return;
      savingsApi.set(token, day, amount).catch((err: unknown) => {
        restoreDay(day, previous);
        reportSaveError(err);
      });
    },
    [live, token, reportSaveError],
  );

  const undoToday = useCallback(() => {
    const day = dayKey();
    const previous = logRef.current[day];
    if (previous === undefined) return;
    restoreDay(day, undefined);
    if (!live) return;
    savingsApi.remove(token, day).catch((err: unknown) => {
      restoreDay(day, previous);
      reportSaveError(err);
    });
  }, [live, token, reportSaveError]);

  const reloadSavings = useCallback(() => setReloadKey((k) => k + 1), []);

  const sample = savingsStatus === "sample";
  return {
    ...savingsTotals(log, sample ? SAVINGS_BASELINE : NO_SAVINGS_BASELINE),
    savingsStreak: sample ? SAMPLE_SAVINGS_STREAK : savingsStreak(log),
    todayAmount: log[dayKey()] ?? null,
    saveToday,
    undoToday,
    savingsStatus,
    savingsError,
    reloadSavings,
  };
}
