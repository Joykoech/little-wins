import { useCallback } from "react";
import { toast } from "sonner";
import { ApiError } from "./api";
import { useAuth } from "./auth";

export const errorMessage = (err: unknown) =>
  err instanceof ApiError ? err.message : "Something went wrong. Please try again.";

/**
 * Reports a failed background save: logs out if the session has expired,
 * otherwise shows a short "couldn't save" message.
 */
export function useReportSaveError() {
  const { logout } = useAuth();
  return useCallback(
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
}
