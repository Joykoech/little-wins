import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "./auth";
import { initialMemories, type Memory } from "./data";
import { useCircleSync } from "./circle-sync";
import { useGoalSync } from "./goal-sync";
import { useSavingsSync } from "./savings-sync";

// The app's shared data, above the route outlet so changes carry between screens.
// Logged in, goals, savings and Circles come from the API (see the *-sync.ts hooks);
// logged out, everything is the sample workspace. Memories are always kept in the tab.
type Store = ReturnType<typeof useGoalSync> &
  ReturnType<typeof useSavingsSync> &
  ReturnType<typeof useCircleSync> & {
    memories: Memory[];
    addMemory: (memory: Memory) => void;
    updateMemory: (id: string, changes: Partial<Omit<Memory, "id">>) => void;
    notificationRead: boolean;
    markRead: () => void;
  };

const Context = createContext<Store | null>(null);

export function WinsProvider({ children }: { children: ReactNode }) {
  const goalState = useGoalSync();
  const savingsState = useSavingsSync();
  // Sample Circles show progress for the sample goals they share
  const circleState = useCircleSync(goalState.goals);
  const [memories, setMemories] = useState(initialMemories);
  // A real account starts with no memories; the sample ones are only for logged-out demos
  const { status } = useAuth();
  useEffect(() => {
    setMemories(status === "authenticated" ? [] : initialMemories);
  }, [status]);
  const [notificationRead, setNotificationRead] = useState(false);

  const value: Store = {
    ...goalState,
    ...savingsState,
    ...circleState,
    memories,
    addMemory: (memory) => setMemories((prev) => [memory, ...prev]),
    updateMemory: (id, changes) =>
      setMemories((prev) => prev.map((m) => (m.id === id ? { ...m, ...changes } : m))),
    notificationRead,
    markRead: () => setNotificationRead(true),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useWins() {
  const store = useContext(Context);
  if (!store) throw new Error("Little Wins provider is missing");
  return store;
}
