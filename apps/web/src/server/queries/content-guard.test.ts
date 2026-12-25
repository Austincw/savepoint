import { beforeEach, describe, expect, it, vi } from "vitest";
import { ANTI_SPAM_DEFAULTS } from "@/lib/anti-spam-config";

const mocks = vi.hoisted(() => ({ userFind: vi.fn(), reviewFind: vi.fn(), set: vi.fn(), del: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.userFind }, review: { findUnique: mocks.reviewFind } },
}));
vi.mock("@/lib/redis", () => ({ redis: { set: mocks.set, del: mocks.del } }));

import { guardContent, guardList, guardListUpdate, guardReview, listText } from "./content-guard";

const NOW = new Date("2026-12-18T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const base = { userId: "u1", now: NOW };
const long = "This game completely changed how I think about stealth games.";
const WINDOW_SECONDS = ANTI_SPAM_DEFAULTS.repeatWindowHours * 3600;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.userFind.mockResolvedValue({ createdAt: hoursAgo(24 * 60) });
  mocks.reviewFind.mockResolvedValue(null);
  mocks.set.mockResolvedValue("OK"); // "OK" = the text was new and is now reserved; null = already reserved
  mocks.del.mockResolvedValue(1);
});

describe("guardContent", () => {
  it("allows normal text", async () => {
    expect(await guardContent({ ...base, kind: "comment", text: "Loved the soundtrack." })).toMatchObject({ ok: true });
  });

  it("does no work when checks are switched off", async () => {
    const off = { ...ANTI_SPAM_DEFAULTS, checksEnabled: false };
    expect(await guardContent({ ...base, kind: "comment", text: "https://a.com", config: off })).toMatchObject({ ok: true });
    expect(mocks.userFind).not.toHaveBeenCalled();
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("refuses links from a new account", async () => {
    mocks.userFind.mockResolvedValue({ createdAt: hoursAgo(3) });
    expect(await guardContent({ ...base, kind: "comment", text: "see https://a.com" })).toMatchObject({
      ok: false,
      rule: "links_new_account",
    });
  });

  it("treats a missing account as new", async () => {
    mocks.userFind.mockResolvedValue(null);
    expect(await guardContent({ ...base, kind: "comment", text: "see https://a.com" })).toMatchObject({
      rule: "links_new_account",
    });
  });

  describe("repeats (reserved atomically)", () => {
    it("reserves the text for the length of the window, and only if nobody has it yet", async () => {
      await guardContent({ ...base, kind: "comment", text: long });
      const [key, value, options] = mocks.set.mock.calls[0];
      expect(key).toMatch(/^spam:repeat:u1:comment:[0-9a-f]{32}$/);
      expect(value).toBe("1");
      expect(options).toEqual({ nx: true, ex: WINDOW_SECONDS });
    });

    it("refuses text that is already reserved", async () => {
      mocks.set.mockResolvedValue(null);
      expect(await guardContent({ ...base, kind: "comment", text: long })).toMatchObject({ ok: false, rule: "repeat" });
    });

    it("lets only one of two simultaneous identical posts through", async () => {
      mocks.set.mockResolvedValueOnce("OK").mockResolvedValueOnce(null);
      const [a, b] = await Promise.all([
        guardContent({ ...base, kind: "comment", text: long }),
        guardContent({ ...base, kind: "comment", text: long }),
      ]);
      expect([a.ok, b.ok].sort()).toEqual([false, true]);
    });

    it("never sends the text itself to Redis", async () => {
      await guardContent({ ...base, kind: "review", text: long });
      expect(mocks.set.mock.calls[0][0]).not.toContain("stealth");
    });

    it("uses the same key however the text is capitalised or punctuated, and separate keys per person and kind", async () => {
      await guardContent({ ...base, kind: "comment", text: long });
      await guardContent({ ...base, kind: "comment", text: long.toUpperCase() + "!!" });
      await guardContent({ ...base, userId: "u2", kind: "comment", text: long });
      await guardContent({ ...base, kind: "review", text: long });
      const keys = mocks.set.mock.calls.map((c) => c[0]);
      expect(keys[0]).toBe(keys[1]);
      expect(new Set(keys).size).toBe(3);
    });

    it("does not reserve text that another rule refused (a corrected retry must not be called a repeat)", async () => {
      const spam = `${long} https://a.com https://b.com https://c.com`;
      expect(await guardContent({ ...base, kind: "comment", text: spam })).toMatchObject({ rule: "too_many_links" });
      expect(mocks.set).not.toHaveBeenCalled();
    });

    it("lets an edit keep its unchanged text without reserving anything", async () => {
      const result = await guardContent({ ...base, kind: "review", text: long, previousText: long + "  " });
      expect(result).toMatchObject({ ok: true });
      expect(mocks.set).not.toHaveBeenCalled();
    });

    it("still refuses an edit that changes to text already used", async () => {
      mocks.set.mockResolvedValue(null);
      expect(await guardContent({ ...base, kind: "review", text: long, previousText: "Something else" })).toMatchObject({
        rule: "repeat",
      });
    });

    it("skips the rule when it is off or the text is too short", async () => {
      await guardContent({ ...base, kind: "comment", text: long, config: { ...ANTI_SPAM_DEFAULTS, repeatWindowHours: 0 } });
      await guardContent({ ...base, kind: "comment", text: "lol nice" });
      expect(mocks.set).not.toHaveBeenCalled();
    });

    it("lets the post through if Redis is down (and says so in the log)", async () => {
      const err = vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.set.mockRejectedValue(new Error("down"));
      expect(await guardContent({ ...base, kind: "comment", text: long })).toMatchObject({ ok: true });
      expect(err).toHaveBeenCalled();
      err.mockRestore();
    });
  });

  describe("release (when saving fails)", () => {
    it("frees the reservation so a retry is not called a repeat", async () => {
      const result = await guardContent({ ...base, kind: "comment", text: long });
      expect(result.ok && (await result.release())).toBeFalsy();
      expect(mocks.del).toHaveBeenCalledWith(mocks.set.mock.calls[0][0]);
    });

    it("does nothing when nothing was reserved", async () => {
      const result = await guardContent({ ...base, kind: "comment", text: "lol nice" });
      if (result.ok) await result.release();
      expect(mocks.del).not.toHaveBeenCalled();
    });

    it("never throws if Redis is down", async () => {
      const err = vi.spyOn(console, "error").mockImplementation(() => {});
      const result = await guardContent({ ...base, kind: "comment", text: long });
      mocks.del.mockRejectedValue(new Error("down"));
      await expect(result.ok ? result.release() : Promise.resolve()).resolves.toBeUndefined();
      err.mockRestore();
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

describe("guardReview", () => {
  it("checks the review text as a review", async () => {
    mocks.set.mockResolvedValue(null);
    expect(await guardReview({ userId: "u1", gameId: "g1", body: long, isPrivate: false })).toMatchObject({ rule: "repeat" });
    expect(mocks.set.mock.calls[0][0]).toMatch(/:review:/);
  });

  it("skips private reviews entirely (only the author can see them)", async () => {
    const result = await guardReview({ userId: "u1", gameId: "g1", body: "https://a.com ".repeat(9), isPrivate: true });
    expect(result).toMatchObject({ ok: true });
    expect(mocks.userFind).not.toHaveBeenCalled();
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("lets the same game's public review keep or restore its own text (edit, or delete and rewrite)", async () => {
    mocks.reviewFind.mockResolvedValue({ body: long, isPrivate: false });
    expect(await guardReview({ userId: "u1", gameId: "g1", body: long, isPrivate: false })).toMatchObject({ ok: true });
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("still refuses an edit that copies text posted elsewhere", async () => {
    mocks.set.mockResolvedValue(null);
    mocks.reviewFind.mockResolvedValue({ body: "An older, different review text.", isPrivate: false });
    expect(await guardReview({ userId: "u1", gameId: "g1", body: long, isPrivate: false })).toMatchObject({ rule: "repeat" });
  });

  it("checks a private review that is being made public against everything else posted (no free pass for its old text)", async () => {
    mocks.set.mockResolvedValue(null); // the same text was already posted publicly elsewhere
    mocks.reviewFind.mockResolvedValue({ body: long, isPrivate: true });
    expect(await guardReview({ userId: "u1", gameId: "g1", body: long, isPrivate: false })).toMatchObject({ rule: "repeat" });
  });
});

describe("guardList", () => {
  it("joins title and description", () => {
    expect(listText("Stealth", "My picks")).toBe("Stealth\nMy picks");
    expect(listText("Stealth", null)).toBe("Stealth");
    expect(listText("Stealth", "")).toBe("Stealth");
  });

  it("refuses a new list with too many links in the description", async () => {
    const description = "https://a.com https://b.com https://c.com https://d.com";
    expect(await guardList({ userId: "u1", title: "My list", description, isPublic: true })).toMatchObject({
      rule: "too_many_links",
    });
  });

  it("skips private lists", async () => {
    mocks.userFind.mockResolvedValue({ createdAt: hoursAgo(1) });
    expect(await guardList({ userId: "u1", title: "https://a.com", isPublic: false })).toMatchObject({ ok: true });
  });

  it("treats an edit that leaves the text unchanged as fine", async () => {
    const previous = { title: "Best stealth games ever made", description: "My ranked picks" };
    expect(await guardList({ userId: "u1", ...previous, isPublic: true, previous })).toMatchObject({ ok: true });
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("refuses an edit that copies text from another list", async () => {
    mocks.set.mockResolvedValue(null);
    expect(
      await guardList({
        userId: "u1",
        title: "Best stealth games ever made",
        description: "My ranked picks",
        isPublic: true,
        previous: { title: "Old title", description: null },
      })
    ).toMatchObject({ rule: "repeat" });
  });
});

describe("guardListUpdate", () => {
  const existing = { title: "Best stealth games ever made", description: "My ranked picks", isPublic: true };

  it("does nothing for an edit that touches no text or visibility", async () => {
    expect(await guardListUpdate("u1", existing, {})).toMatchObject({ ok: true });
    expect(mocks.userFind).not.toHaveBeenCalled();
  });

  it("checks the list as it will be after the patch", async () => {
    const result = await guardListUpdate("u1", existing, { description: "https://a.com https://b.com https://c.com https://d.com" });
    expect(result).toMatchObject({ rule: "too_many_links" });
  });

  it("lets a public list keep its own text", async () => {
    expect(await guardListUpdate("u1", existing, { isPublic: true })).toMatchObject({ ok: true });
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("checks a private list that is being made public against everything else posted", async () => {
    mocks.set.mockResolvedValue(null);
    const result = await guardListUpdate("u1", { ...existing, isPublic: false }, { isPublic: true });
    expect(result).toMatchObject({ rule: "repeat" });
  });
});
