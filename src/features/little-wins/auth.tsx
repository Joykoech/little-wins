import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { ApiError, apiRequest } from "./api";

const TOKEN_KEY = "little-wins.token";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  initials: string;
  tone: string;
  savedDays: number;
  amountSaved: number;
};

type AuthResponse = { success: boolean; message?: string; token?: string; user?: AuthUser };

// Auth errors are ordinary API errors; the old name is kept for existing callers
export { ApiError as AuthError };

export const authApi = {
  register: (input: { email: string; password: string; displayName: string }) =>
    apiRequest<AuthResponse>("/auth/register", { method: "POST", body: input }),
  login: (input: { email: string; password: string }) =>
    apiRequest<AuthResponse>("/auth/login", { method: "POST", body: input }),
  me: (token: string) => apiRequest<AuthResponse>("/auth/me", { token }),
};

// The token is kept in localStorage so a refresh keeps you logged in.
// Storage can be unavailable (private mode, blocked site data), so every access is guarded.
const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string) => {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* session lasts until the tab closes */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* nothing stored */
    }
  },
};

// ─────────────────────────────────────────────────────────────
// Auth context
// ─────────────────────────────────────────────────────────────
type AuthStatus = "loading" | "authenticated" | "guest";

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (displayName: string, email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  // Restore the session on page load (runs in the browser only, never during SSR)
  useEffect(() => {
    const saved = tokenStore.get();
    if (!saved) {
      setStatus("guest");
      return;
    }
    let cancelled = false;
    authApi
      .me(saved)
      .then((res) => {
        if (cancelled || !res.user) return;
        setToken(saved);
        setUser(res.user);
        setStatus("authenticated");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // Only forget the token when the server rejected it, not when it was unreachable
        if (err instanceof ApiError && err.status === 401) tokenStore.clear();
        setStatus("guest");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const acceptSession = useCallback((res: AuthResponse) => {
    if (!res.token || !res.user)
      throw new ApiError("Something went wrong on our end. Please try again.", 500);
    tokenStore.set(res.token);
    setToken(res.token);
    setUser(res.user);
    setStatus("authenticated");
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      token,
      login: async (email, password) => acceptSession(await authApi.login({ email, password })),
      register: async (displayName, email, password) =>
        acceptSession(await authApi.register({ displayName, email, password })),
      logout: () => {
        tokenStore.clear();
        setToken(null);
        setUser(null);
        setStatus("guest");
      },
    }),
    [status, user, token, acceptSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider is missing");
  return auth;
}
