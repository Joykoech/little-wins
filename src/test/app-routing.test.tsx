import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { initialGoals, initialCircles } from "@/features/little-wins/data";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it.each(["/goals", "/circles", "/savings", "/memories", "/welcome", "/login", "/signup"])(
    "registers the linked page %s", (path) => {
      const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
      expect(router.matchRoutes(path).at(-1)?.routeId).toBe(path);
    },
  );

  it.each(initialGoals)("resolves goal $id to its detail page, not the goal list", (goal) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const match = router.matchRoutes(`/goals/${goal.id}`).at(-1);
    expect(match?.routeId).toBe("/goals_/$goalId");
    expect(match?.params).toMatchObject({ goalId: goal.id });
  });

  it.each(initialCircles)("resolves Circle $id to its chat, not the Circle list", (circle) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const match = router.matchRoutes(`/circles/${circle.id}`).at(-1);
    expect(match?.routeId).toBe("/circles_/$circleId");
    expect(match?.params).toMatchObject({ circleId: circle.id });
  });
});
