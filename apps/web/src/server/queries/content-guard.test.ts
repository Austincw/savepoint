import { beforeEach, describe, expect, it, vi } from "vitest";
import { ANTI_SPAM_DEFAULTS } from "@/lib/anti-spam-config";

const mocks = vi.hoisted(() => ({
  userFind: vi.fn(),
  commentMany: vi.fn(),
  reviewMany: vi.fn(),
  listMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.userFind },
    comment: { findMany: mocks.commentMany },
    review: { findMany: mocks.reviewMany },
    gameList: { findMany: mocks.listMany },
  },
}));

import { guardContent } from "./content-guard";

const NOW = new Date("2026-12-18T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const base = { userId: "u1", now: NOW };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.userFind.mockResolvedValue({ createdAt: hoursAgo(24 * 60) });
  mocks.commentMany.mockResolvedValue([]);
  mocks.reviewMany.mockResolvedValue([]);
  mocks.listMany.mockResolvedValue([]);
});

describe("guardContent", () => {
  it("allows normal text", async () => {
    expect(await guardContent({ ...base, kind: "comment", text: "Loved the soundtrack." })).toEqual({ ok: true });
  });

  it("does no database work when checks are switched off", async () => {
    const off = { ...ANTI_SPAM_DEFAULTS, checksEnabled: false };
    expect(await guardContent({ ...base, kind: "comment", text: "https://a.com", config: off })).toEqual({ ok: true });
    expect(mocks.userFind).not.toHaveBeenCalled();
  });

  it("refuses links from a new account", async () => {
    mocks.userFind.mockResolvedValue({ createdAt: hoursAgo(3) });
    const result = await guardContent({ ...base, kind: "comment", text: "see https://a.com" });
    expect(result).toMatchObject({ ok: false, rule: "links_new_account" });
  });

  it("treats a missing account as new", async () => {
    mocks.userFind.mockResolvedValue(null);
    expect(await guardContent({ ...base, kind: "comment", text: "see https://a.com" })).toMatchObject({
      rule: "links_new_account",
    });
  });

  describe("repeats", () => {
    const long = "This game completely changed how I think about stealth games.";

    it("looks at the person's own comments inside the window, deleted ones included", async () => {
      mocks.commentMany.mockResolvedValue([{ body: long }]);
      const result = await guardContent({ ...base, kind: "comment", text: long });
      expect(result).toMatchObject({ ok: false, rule: "repeat" });
      const where = mocks.commentMany.mock.calls[0][0].where;
      expect(where.userId).toBe("u1");
      expect(where.createdAt.gte).toEqual(hoursAgo(ANTI_SPAM_DEFAULTS.repeatWindowHours));
      expect(where).not.toHaveProperty("deletedAt"); // deleting and reposting is still a repeat
    });

    it("looks at reviews, leaving out the review being edited", async () => {
      mocks.reviewMany.mockResolvedValue([]);
      await guardContent({ ...base, kind: "review", text: long, excludeId: "r1" });
      const where = mocks.reviewMany.mock.calls[0][0].where;
      expect(where.userId).toBe("u1");
      expect(where.id).toEqual({ not: "r1" });
    });

    it("compares lists by title plus description", async () => {
      mocks.listMany.mockResolvedValue([{ title: "Best stealth games ever made", description: "My ranked picks" }]);
      const result = await guardContent({
        ...base,
        kind: "list",
        text: "Best stealth games ever made\nMy ranked picks",
      });
      expect(result).toMatchObject({ ok: false, rule: "repeat" });
    });

    it("handles a list without a description", async () => {
      mocks.listMany.mockResolvedValue([{ title: "Best stealth games ever made", description: null }]);
      expect(
        await guardContent({ ...base, kind: "list", text: "Best stealth games ever made" })
      ).toMatchObject({ rule: "repeat" });
    });

    it("skips the history lookup when the repeat rule is off", async () => {
      const config = { ...ANTI_SPAM_DEFAULTS, repeatWindowHours: 0 };
      await guardContent({ ...base, kind: "comment", text: long, config });
      expect(mocks.commentMany).not.toHaveBeenCalled();
    });

    it("skips the history lookup for text too short to count as a repeat", async () => {
      await guardContent({ ...base, kind: "comment", text: "lol nice" });
      expect(mocks.commentMany).not.toHaveBeenCalled();
    });
  });

  it("logs the rule name but never the text", async () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.userFind.mockResolvedValue({ createdAt: hoursAgo(1) });
    await guardContent({ ...base, kind: "comment", text: "secret words https://a.com" });
    const logged = spy.mock.calls.flat().join(" ");
    expect(logged).toContain("links_new_account");
    expect(logged).not.toContain("secret");
    spy.mockRestore();
  });
});
