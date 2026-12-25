import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findMany: mocks.findMany } } }));

import { getMentionSuggestions } from "./mention-suggestions";

const person = (username: string, over: Record<string, unknown> = {}) => ({
  username,
  displayName: null,
  name: null,
  avatarUrl: null,
  image: null,
  ...over,
});

describe("getMentionSuggestions", () => {
  beforeEach(() => {
    mocks.findMany.mockReset();
    mocks.findMany.mockResolvedValue([]);
  });

  it("puts people I follow first, then others", async () => {
    mocks.findMany.mockResolvedValueOnce([person("alz")]).mockResolvedValueOnce([person("ala"), person("alb")]);

    expect((await getMentionSuggestions("me", "al")).map((p) => p.username)).toEqual(["alz", "ala", "alb"]);
    expect(mocks.findMany.mock.calls[0][0].where.followers).toEqual({ some: { followerId: "me" } });
    expect(mocks.findMany.mock.calls[1][0].where.followers).toEqual({ none: { followerId: "me" } });
    expect(mocks.findMany.mock.calls[1][0].take).toBe(5);
  });

  it("does not look further when the people I follow fill the list", async () => {
    mocks.findMany.mockResolvedValueOnce(["a1", "a2", "a3", "a4", "a5", "a6"].map((u) => person(u)));

    expect(await getMentionSuggestions("me", "a")).toHaveLength(6);
    expect(mocks.findMany).toHaveBeenCalledTimes(1);
  });

  it("leaves out myself and anyone blocked either way, in both searches", async () => {
    await getMentionSuggestions("me", "al");

    expect(mocks.findMany).toHaveBeenCalledTimes(2);
    for (const [query] of mocks.findMany.mock.calls) {
      expect(query.where).toMatchObject({
        id: { not: "me" },
        blocksMade: { none: { blockedId: "me" } },
        blockedBy: { none: { blockerId: "me" } },
      });
    }
  });

  it("treats an underscore as an underscore, not a wildcard", async () => {
    await getMentionSuggestions("me", "a_b");
    expect(mocks.findMany.mock.calls[0][0].where.username).toEqual({ startsWith: "a\\_b" });
  });

  it("returns only username, display name and avatar, with the sign-in name and photo as fallbacks", async () => {
    mocks.findMany.mockResolvedValueOnce([person("al", { name: "Al", image: "photo", id: "secret", email: "e" })]);
    expect(await getMentionSuggestions("me", "al")).toEqual([{ username: "al", displayName: "Al", avatarUrl: "photo" }]);
  });
});
