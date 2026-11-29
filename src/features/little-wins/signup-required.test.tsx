import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./auth";
import { AppShell } from "./components";
import { WinsProvider } from "./store";

const user = {
  id: "u1",
  email: "wanjiku@example.com",
  displayName: "Wanjiku Mwangi",
  initials: "WM",
  tone: "sage",
  savedDays: 0,
  amountSaved: 0,
};

function renderApp() {
  const rootRoute = createRootRoute({
    component: () => (
      <AuthProvider>
        <WinsProvider>
          <Outlet />
        </WinsProvider>
      </AuthProvider>
    ),
  });
  const home = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => (
      <AppShell title="Overview">
        <p>My private dashboard</p>
      </AppShell>
    ),
  });
  const signup = createRoute({
    getParentRoute: () => rootRoute,
    path: "/signup",
    component: () => <p>Sign up page</p>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([home, signup]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("sign-up required", () => {
  it("sends logged-out visitors to sign up instead of showing the app", async () => {
    const router = renderApp();
    await waitFor(() => expect(router.state.location.pathname).toBe("/signup"));
    expect(screen.getByText("Sign up page")).toBeInTheDocument();
    expect(screen.queryByText("My private dashboard")).not.toBeInTheDocument();
  });

  it("shows the app to logged-in users", async () => {
    localStorage.setItem("little-wins.token", "valid-token");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const path = url.replace(/^.*\/api/, "");
        const body =
          path === "/auth/me"
            ? { success: true, user }
            : path === "/goals"
              ? { success: true, goals: [] }
              : path === "/savings"
                ? { success: true, entries: [] }
                : { success: true, circles: [] };
        return new Response(JSON.stringify(body), { status: 200 });
      }),
    );
    const router = renderApp();
    expect(await screen.findByText("My private dashboard")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });
});
