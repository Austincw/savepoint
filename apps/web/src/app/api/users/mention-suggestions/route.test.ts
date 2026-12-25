import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  withRateLimit: vi.fn(),
  getMentionSuggestions: vi.fn(),
}));
vi.mock("@/lib/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: mocks.withRateLimit }));
vi.mock("@/server/queries/mention-suggestions", () => ({ getMentionSuggestions: mocks.getMentionSuggestions }));

import { GET } from "./route";

const call = (query: string) =>
  GET({ nextUrl: new URL(`http://localhost/api/users/mention-suggestions${query}`) } as unknown as NextRequest);

describe("GET /api/users/mention-suggestions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getSessionUser.mockResolvedValue({ id: "me" });
    mocks.withRateLimit.mockResolvedValue(null);
    mocks.getMentionSuggestions.mockResolvedValue([]);
  });

  it("needs a signed-in person", async () => {
    mocks.getSessionUser.mockResolvedValue(null);
    expect((await call("?q=al")).status).toBe(401);
    expect(mocks.getMentionSuggestions).not.toHaveBeenCalled();
  });

  it("is rate limited per person", async () => {
    mocks.withRateLimit.mockResolvedValue(new Response(null, { status: 429 }));
    expect((await call("?q=al")).status).toBe(429);
    expect(mocks.withRateLimit).toHaveBeenCalledWith(expect.anything(), "api", "me");
    expect(mocks.getMentionSuggestions).not.toHaveBeenCalled();
  });

  it.each(["", "?q=", "?q=a-b", "?q=a%25", "?q=a%20b", "?q=%C3%A9", `?q=${"a".repeat(21)}`])(
    "refuses %j",
    async (query) => {
      expect((await call(query)).status).toBe(400);
      expect(mocks.getMentionSuggestions).not.toHaveBeenCalled();
    }
  );

  it("returns the suggestions, accepting capitals", async () => {
    const people = [{ username: "alice", displayName: "Alice", avatarUrl: null }];
    mocks.getMentionSuggestions.mockResolvedValue(people);

    const res = await call("?q=AL");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: people });
    expect(mocks.getMentionSuggestions).toHaveBeenCalledWith("me", "al");
  });
});
