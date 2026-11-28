import { useCallback } from "react";
import { toast } from "sonner";
import { ApiError } from "./api";
import { useAuth } from "./auth";

export const errorMessage = (err: unknown) =>
  err instanceof ApiError ? err.message : "Something went wrong. Please try again.";

/**
 * Reports a failed background save: logs out if the session has expired,
 * otherwise shows a short message, e.g. "Couldn't save your change. <why>".
 */
export function useReportSaveError() {
  const { logout } = useAuth();
  return useCallback(
    (err: unknown, what = "Couldn't save your change.") => {
      if (err instanceof ApiError && err.status === 401) {
        toast.error("Your session has ended. Please log in again.");
        logout();
        return;
      }
      toast.error(`${what} ${errorMessage(err)}`);
    },
    [logout],
  );
}
