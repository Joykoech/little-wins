import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthError, authApi } from "./auth";

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("authApi", () => {
  it("posts credentials to the login endpoint as JSON", async () => {
    const fetchMock = mockFetch(200, { success: true, token: "t", user: { id: "1" } });
    const res = await authApi.login({ email: "joy@example.com", password: "password123" });

    expect(res.token).toBe("t");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/auth/login");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      email: "joy@example.com",
      password: "password123",
    });
  });

  it("sends the bearer token to /me", async () => {
    const fetchMock = mockFetch(200, { success: true, user: { id: "1" } });
    await authApi.me("abc");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/auth/me");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe("Bearer abc");
  });

  it("surfaces the server's message for client errors", async () => {
    mockFetch(409, { success: false, message: "An account with this email already exists." });
    await expect(
      authApi.register({ email: "a@b.co", password: "password123", displayName: "A" }),
    ).rejects.toMatchObject({ status: 409, message: "An account with this email already exists." });
  });

  it("hides internal details on server errors", async () => {
    mockFetch(500, { success: false, message: "Invalid prisma.user.findUnique() invocation" });
    const err = await authApi.login({ email: "a@b.co", password: "x" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AuthError);
    expect((err as AuthError).message).not.toMatch(/prisma/i);
  });

  it("treats a 502 from the dev proxy as an unreachable backend", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 502 })));
    await expect(authApi.login({ email: "a@b.co", password: "x" })).rejects.toMatchObject({
      status: 502,
      message: expect.stringMatching(/couldn't reach/i),
    });
  });

  it("reports an unreachable server clearly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(authApi.login({ email: "a@b.co", password: "x" })).rejects.toMatchObject({
      status: 0,
      message: expect.stringMatching(/couldn't reach/i),
    });
  });
});
