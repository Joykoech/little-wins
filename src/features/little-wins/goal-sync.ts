import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ApiError, goalsApi } from "./api";
import { useAuth } from "./auth";
import { initialGoals, toggleGoalMilestone, type Goal } from "./data";

/**
 * - "sample":  logged out, showing the sample workspace goals (changes stay in the tab)
 * - "loading": fetching the logged-in user's goals
 * - "ready":   showing the user's own goals; changes are saved to the backend
 * - "error":   the user's goals couldn't be loaded (see goalsError, retry with reloadGoals)
 */
export type GoalsStatus = "sample" | "loading" | "ready" | "error";

const upsert = (goals: Goal[], goal: Goal) =>
  goals.some((g) => g.id === goal.id)
    ? goals.map((g) => (g.id === goal.id ? goal : g))
    : [...goals, goal];

const errorMessage = (err: unknown) =>
  err instanceof ApiError ? err.message : "Something went wrong. Please try again.";

/**
 * Goals for the shared store. Logged-out visitors get the sample goals; logged-in
 * users get their own goals from the API. Changes appear immediately ("optimistic")
 * and are saved in the background; a failed save is rolled back with a message.
 */
export function useGoalSync() {
  const { status, token, logout } = useAuth();
  const live = status === "authenticated" && token !== null;

  // Start with the sample goals so the server-rendered page and first client render match
  const [goals, setGoals] = useState<Goal[]>(initialGoals);
  const [goalsStatus, setGoalsStatus] = useState<GoalsStatus>("sample");
  const [goalsError, setGoalsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Latest goals for rollbacks, without re-creating every callback on each change
  const goalsRef = useRef(goals);
  goalsRef.current = goals;

  useEffect(() => {
    if (status === "loading") {
      setGoalsStatus("loading");
      setGoals([]);
      return;
    }
    if (!live) {
      setGoals(initialGoals);
      setGoalsStatus("sample");
      setGoalsError(null);
      return;
    }
    let cancelled = false;
    setGoalsStatus("loading");
    setGoals([]);
    setGoalsError(null);
    goalsApi
      .list(token)
      .then((loaded) => {
        if (cancelled) return;
        setGoals(loaded);
        setGoalsStatus("ready");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) return logout();
        setGoalsError(errorMessage(err));
        setGoalsStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [status, live, token, logout, reloadKey]);

  const reportSaveError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        toast.error("Your session has ended. Please log in again.");
        logout();
        return;
      }
      toast.error(`Couldn't save your change. ${errorMessage(err)}`);
    },
    [logout],
  );

  const saveGoal = useCallback(
    (goal: Goal) => {
      const previous = goalsRef.current.find((g) => g.id === goal.id);
      setGoals((prev) => upsert(prev, goal));
      if (!live) return;

      const request = previous ? goalsApi.update(token, goal) : goalsApi.create(token, goal);
      request
        // The saved version carries the server's milestone ids
        .then((saved) => setGoals((prev) => upsert(prev, saved)))
        .catch((err: unknown) => {
          setGoals((prev) =>
            previous ? upsert(prev, previous) : prev.filter((g) => g.id !== goal.id),
          );
          reportSaveError(err);
        });
    },
    [live, token, reportSaveError],
  );

  const toggleMilestone = useCallback(
    (goalId: string, milestoneId: string) => {
      const milestone = goalsRef.current
        .find((g) => g.id === goalId)
        ?.milestones.find((m) => m.id === milestoneId);
      if (!milestone) return;
      const done = !milestone.done;
      setGoals((prev) =>
        prev.map((g) => (g.id === goalId ? toggleGoalMilestone(g, milestoneId) : g)),
      );
      if (!live) return;

      // Keep the local state on success (it's already right, and quick repeated clicks
      // could otherwise be overwritten by an older response); undo just this tick on failure
      goalsApi.setMilestoneDone(token, goalId, milestoneId, done).catch((err: unknown) => {
        setGoals((prev) =>
          prev.map((g) =>
            g.id === goalId
              ? {
                  ...g,
                  milestones: g.milestones.map((m) =>
                    m.id === milestoneId ? { ...m, done: !done } : m,
                  ),
                }
              : g,
          ),
        );
        reportSaveError(err);
      });
    },
    [live, token, reportSaveError],
  );

  const deleteGoal = useCallback(
    (goalId: string) => {
      const index = goalsRef.current.findIndex((g) => g.id === goalId);
      const removed = goalsRef.current[index];
      if (!removed) return;
      setGoals((prev) => prev.filter((g) => g.id !== goalId));
      if (!live) return;

      goalsApi.remove(token, goalId).catch((err: unknown) => {
        // Put it back where it was
        setGoals((prev) => [...prev.slice(0, index), removed, ...prev.slice(index)]);
        reportSaveError(err);
      });
    },
    [live, token, reportSaveError],
  );

  const reloadGoals = useCallback(() => setReloadKey((k) => k + 1), []);

  return { goals, goalsStatus, goalsError, saveGoal, toggleMilestone, deleteGoal, reloadGoals };
}
