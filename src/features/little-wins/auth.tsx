import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

// ─────────────────────────────────────────────────────────────
// API client for the Express backend (server/routes/auth.ts)
//
// In development the Vite dev server proxies /api to localhost:5000, so we
// call relative URLs and avoid CORS entirely. A production build calls
// VITE_API_URL, where the backend is deployed.
// ─────────────────────────────────────────────────────────────
const API_BASE = import.meta.env.DEV ? "" : (import.meta.env["VITE_API_URL"] ?? "");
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

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const UNREACHABLE_MESSAGE =
  "We couldn't reach the Little Wins server. Make sure the backend is running (npm run server:dev) and try again.";

async function request(path: string, init: RequestInit = {}): Promise<AuthResponse> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/auth${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new AuthError(UNREACHABLE_MESSAGE, 0);
  }
  // The dev proxy (and most hosts) answer 502/503/504 when the backend is down
  if (res.status === 502 || res.status === 503 || res.status === 504) {
    throw new AuthError(UNREACHABLE_MESSAGE, res.status);
  }
  const body = (await res.json().catch(() => ({}))) as AuthResponse;
  if (!res.ok || !body.success) {
    throw new AuthError(
      // Only show the server's message for client errors; 5xx messages may be internal details
      res.status < 500 && body.message
        ? body.message
        : "Something went wrong on our end. Please try again.",
      res.status,
    );
  }
  return body;
}

export const authApi = {
  register: (input: { email: string; password: string; displayName: string }) =>
    request("/register", { method: "POST", body: JSON.stringify(input) }),
  login: (input: { email: string; password: string }) =>
    request("/login", { method: "POST", body: JSON.stringify(input) }),
  me: (token: string) => request("/me", { headers: { Authorization: `Bearer ${token}` } }),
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
        if (err instanceof AuthError && err.status === 401) tokenStore.clear();
        setStatus("guest");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const acceptSession = useCallback((res: AuthResponse) => {
    if (!res.token || !res.user)
      throw new AuthError("Something went wrong on our end. Please try again.", 500);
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
