import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./auth";
import { AccountMenu } from "./components";

const user = {
  id: "u1",
  email: "joy@example.com",
  displayName: "Joy Koech",
  initials: "JK",
  tone: "sage",
  savedDays: 0,
  amountSaved: 0,
};

function renderMenu(path = "/") {
  const rootRoute = createRootRoute({
    component: () => (
      <AuthProvider>
        <AccountMenu />
        <Outlet />
      </AuthProvider>
    ),
  });
  const routes = ["/", "/login", "/signup"].map((p) =>
    createRoute({ getParentRoute: () => rootRoute, path: p, component: () => <p>page {p}</p> }),
  );
  const router = createRouter({
    routeTree: rootRoute.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(<RouterProvider router={router} />);
  return router;
}

// jsdom lacks the pointer APIs Radix listens to, so open the menu from the
// keyboard instead (which also checks the menu is keyboard-accessible)
async function openMenu(name: RegExp) {
  const trigger = await screen.findByRole("button", { name });
  act(() => {
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
  });
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AccountMenu", () => {
  it("offers log in and sign up to guests", async () => {
    renderMenu();
    await openMenu(/account menu/i);
    expect(await screen.findByRole("menuitem", { name: /log in/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /create an account/i })).toBeInTheDocument();
  });

  describe("when logged in", () => {
    beforeEach(() => {
      localStorage.setItem("little-wins.token", "valid-token");
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockResolvedValue(
            new Response(JSON.stringify({ success: true, user }), { status: 200 }),
          ),
      );
    });

    it("shows the user's initials, name and email", async () => {
      renderMenu();
      const trigger = await screen.findByRole("button", { name: /account menu for joy koech/i });
      expect(trigger).toHaveTextContent("JK");
      await openMenu(/account menu for joy koech/i);
      expect(await screen.findByText("joy@example.com")).toBeInTheDocument();
    });

    it("logs out and forgets the session", async () => {
      renderMenu();
      await openMenu(/account menu for joy koech/i);
      fireEvent.click(await screen.findByRole("menuitem", { name: /log out/i }));

      await screen.findByRole("button", { name: /^account menu$/i });
      expect(localStorage.getItem("little-wins.token")).toBeNull();
    });

    it("switches account by logging out and opening the login page", async () => {
      const router = renderMenu();
      await openMenu(/account menu for joy koech/i);
      fireEvent.click(await screen.findByRole("menuitem", { name: /switch account/i }));

      await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
      expect(localStorage.getItem("little-wins.token")).toBeNull();
    });
  });
});
