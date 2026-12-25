import { beforeEach, describe, expect, it, vi } from "vitest";
import { ANTI_SPAM_DEFAULTS } from "@/lib/anti-spam-config";

const mocks = vi.hoisted(() => ({ userMany: vi.fn(), blockedIds: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { user: { findMany: mocks.userMany } } }));
vi.mock("@/server/queries/safety", () => ({ getBlockedEitherWayIds: mocks.blockedIds }));

import { resolveMentions } from "./resolve";

const people = [
  { id: "u-alice", username: "alice" },
  { id: "u-bob", username: "bob" },
  { id: "u-carol", username: "carol" },
  { id: "u-me", username: "me_myself" },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.userMany.mockImplementation(async ({ where }: { where: { username: { in: string[] } } }) =>
    people.filter((p) => where.username.in.includes(p.username))
  );
  mocks.blockedIds.mockResolvedValue(new Set<string>());
});

const resolve = (text: string, over: Record<string, unknown> = {}) =>
  resolveMentions({ authorId: "u-me", text, ...over });

describe("resolveMentions", () => {
  it("finds real people and says who they are", async () => {
    expect(await resolve("hi @alice and @bob!")).toEqual([
      { userId: "u-alice", handle: "alice", username: "alice" },
      { userId: "u-bob", handle: "bob", username: "bob" },
    ]);
  });

  it("looks everyone up in one query", async () => {
    await resolve("@alice @bob @carol");
    expect(mocks.userMany).toHaveBeenCalledTimes(1);
    expect(mocks.userMany.mock.calls[0][0].where).toEqual({ username: { in: ["alice", "bob", "carol"] } });
    expect(mocks.blockedIds).toHaveBeenCalledTimes(1);
  });

  it("does no database work when the text has no mention", async () => {
    expect(await resolve("just words, an email a@b.com, no mentions")).toEqual([]);
    expect(mocks.userMany).not.toHaveBeenCalled();
  });

  it("ignores names that are not people", async () => {
    expect(await resolve("@alice and @nobody_here")).toEqual([{ userId: "u-alice", handle: "alice", username: "alice" }]);
  });

  it("matches whatever capitals were typed, and reports the handle in lower case", async () => {
    expect(await resolve("@ALICE")).toEqual([{ userId: "u-alice", handle: "alice", username: "alice" }]);
  });

  it("never counts yourself", async () => {
    expect(await resolve("@me_myself and @alice")).toEqual([{ userId: "u-alice", handle: "alice", username: "alice" }]);
    expect(await resolve("@me_myself")).toEqual([]);
  });

  it("drops anyone blocked either way, silently", async () => {
    mocks.blockedIds.mockResolvedValue(new Set(["u-bob"]));
    expect(await resolve("@alice @bob")).toEqual([{ userId: "u-alice", handle: "alice", username: "alice" }]);
    expect(mocks.blockedIds).toHaveBeenCalledWith("u-me", ["u-alice", "u-bob"]);
  });

  it("returns nothing for a post nobody else can see", async () => {
    expect(await resolve("@alice", { visible: false })).toEqual([]);
    expect(mocks.userMany).not.toHaveBeenCalled();
  });

  it("keeps the first people in the order written, up to the cap", async () => {
    const many = ["alice", "bob", "carol"];
    const result = await resolve("@alice @bob @carol", { config: { ...ANTI_SPAM_DEFAULTS, mentionsPerPost: 2 } });
    expect(result.map((m) => m.handle)).toEqual(many.slice(0, 2));
  });

  it("fills the cap with real, unblocked people, not with names that were skipped", async () => {
    mocks.blockedIds.mockResolvedValue(new Set(["u-alice"]));
    const result = await resolve("@ghost @alice @bob @carol", { config: { ...ANTI_SPAM_DEFAULTS, mentionsPerPost: 2 } });
    expect(result.map((m) => m.handle)).toEqual(["bob", "carol"]);
  });

  it("defaults to the configured cap of 5", async () => {
    const lots = Array.from({ length: 8 }, (_, i) => ({ id: `u${i}`, username: `person${i}` }));
    mocks.userMany.mockResolvedValue(lots);
    const result = await resolve(lots.map((p) => `@${p.username}`).join(" "));
    expect(result).toHaveLength(ANTI_SPAM_DEFAULTS.mentionsPerPost);
  });
});
