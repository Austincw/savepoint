import { beforeEach, describe, expect, it, vi } from "vitest";
import { ANTI_SPAM_DEFAULTS } from "@/lib/anti-spam-config";

const mocks = vi.hoisted(() => ({ userFind: vi.fn(), reviewFind: vi.fn(), exists: vi.fn(), set: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.userFind }, review: { findUnique: mocks.reviewFind } },
}));
vi.mock("@/lib/redis", () => ({ redis: { exists: mocks.exists, set: mocks.set } }));

import { guardContent, guardList, guardReview, listText, rememberContent, rememberList, rememberReview } from "./content-guard";

const NOW = new Date("2026-12-18T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const base = { userId: "u1", now: NOW };
const long = "This game completely changed how I think about stealth games.";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.userFind.mockResolvedValue({ createdAt: hoursAgo(24 * 60) });
  mocks.exists.mockResolvedValue(0);
  mocks.set.mockResolvedValue("OK");
  mocks.reviewFind.mockResolvedValue(null);
});

describe("guardContent", () => {
  it("allows normal text", async () => {
    expect(await guardContent({ ...base, kind: "comment", text: "Loved the soundtrack." })).toEqual({ ok: true });
  });

  it("does no work when checks are switched off", async () => {
    const off = { ...ANTI_SPAM_DEFAULTS, checksEnabled: false };
    expect(await guardContent({ ...base, kind: "comment", text: "https://a.com", config: off })).toEqual({ ok: true });
    expect(mocks.userFind).not.toHaveBeenCalled();
    expect(mocks.exists).not.toHaveBeenCalled();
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

  describe("repeats", () => {
    it("refuses text that was recorded inside the window", async () => {
      mocks.exists.mockResolvedValue(1);
      expect(await guardContent({ ...base, kind: "comment", text: long })).toMatchObject({ ok: false, rule: "repeat" });
    });

    it("looks up a hashed key for this person and kind; the text itself never goes to Redis", async () => {
      await guardContent({ ...base, kind: "review", text: long });
      const key = mocks.exists.mock.calls[0][0] as string;
      expect(key).toMatch(/^spam:repeat:u1:review:[0-9a-f]{32}$/);
      expect(key).not.toContain("stealth");
    });

    it("gives the same key for the same text, however it is capitalised or punctuated", async () => {
      await guardContent({ ...base, kind: "comment", text: long });
      await guardContent({ ...base, kind: "comment", text: long.toUpperCase() + "!!" });
      expect(mocks.exists.mock.calls[0][0]).toBe(mocks.exists.mock.calls[1][0]);
    });

    it("keeps people and kinds apart", async () => {
      await guardContent({ ...base, kind: "comment", text: long });
      await guardContent({ ...base, userId: "u2", kind: "comment", text: long });
      await guardContent({ ...base, kind: "review", text: long });
      const keys = new Set(mocks.exists.mock.calls.map((c) => c[0]));
      expect(keys.size).toBe(3);
    });

    it("lets an edit keep its unchanged text", async () => {
      mocks.exists.mockResolvedValue(1);
      expect(await guardContent({ ...base, kind: "review", text: long, previousText: long + "  " })).toEqual({ ok: true });
    });

    it("still refuses an edit that changes to text already posted", async () => {
      mocks.exists.mockResolvedValue(1);
      expect(await guardContent({ ...base, kind: "review", text: long, previousText: "Something else" })).toMatchObject({
        rule: "repeat",
      });
    });

    it("skips the lookup when the rule is off or the text is too short", async () => {
      await guardContent({ ...base, kind: "comment", text: long, config: { ...ANTI_SPAM_DEFAULTS, repeatWindowHours: 0 } });
      await guardContent({ ...base, kind: "comment", text: "lol nice" });
      expect(mocks.exists).not.toHaveBeenCalled();
    });

    it("lets the post through if Redis is down (and says so in the log)", async () => {
      const err = vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.exists.mockRejectedValue(new Error("down"));
      expect(await guardContent({ ...base, kind: "comment", text: long })).toEqual({ ok: true });
      expect(err).toHaveBeenCalled();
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

describe("rememberContent", () => {
  it("records the text for the length of the window", async () => {
    await rememberContent({ userId: "u1", kind: "comment", text: long });
    const [key, , options] = mocks.set.mock.calls[0];
    expect(key).toMatch(/^spam:repeat:u1:comment:[0-9a-f]{32}$/);
    expect(options).toEqual({ ex: ANTI_SPAM_DEFAULTS.repeatWindowHours * 3600 });
  });

  it("records edits the same way, so a post that was edited later is still remembered", async () => {
    await rememberContent({ userId: "u1", kind: "review", text: "A completely rewritten review of the game." });
    expect(mocks.set).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the rule is off or the text is too short", async () => {
    await rememberContent({ userId: "u1", kind: "comment", text: long, config: { ...ANTI_SPAM_DEFAULTS, repeatWindowHours: 0 } });
    await rememberContent({ userId: "u1", kind: "comment", text: "lol nice" });
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("never fails the post if Redis is down", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.set.mockRejectedValue(new Error("down"));
    await expect(rememberContent({ userId: "u1", kind: "comment", text: long })).resolves.toBeUndefined();
    err.mockRestore();
  });
});

describe("guardReview", () => {
  it("checks the review text as a review", async () => {
    mocks.exists.mockResolvedValue(1);
    expect(await guardReview({ userId: "u1", gameId: "g1", body: long, isPrivate: false })).toMatchObject({ rule: "repeat" });
    expect(mocks.exists.mock.calls[0][0]).toMatch(/:review:/);
  });

  it("skips private reviews entirely (only the author can see them)", async () => {
    expect(await guardReview({ userId: "u1", gameId: "g1", body: "https://a.com ".repeat(9), isPrivate: true })).toEqual({ ok: true });
    expect(mocks.userFind).not.toHaveBeenCalled();
  });

  it("lets the same game's review keep or restore its own text (edit, or delete and rewrite)", async () => {
    mocks.exists.mockResolvedValue(1);
    mocks.reviewFind.mockResolvedValue({ body: long });
    expect(await guardReview({ userId: "u1", gameId: "g1", body: long, isPrivate: false })).toEqual({ ok: true });
  });

  it("still refuses an edit that copies text posted elsewhere", async () => {
    mocks.exists.mockResolvedValue(1);
    mocks.reviewFind.mockResolvedValue({ body: "An older, different review text." });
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
    expect(await guardList({ userId: "u1", title: "https://a.com", isPublic: false })).toEqual({ ok: true });
  });

  it("treats an edit that leaves the text unchanged as fine", async () => {
    mocks.exists.mockResolvedValue(1);
    const previous = { title: "Best stealth games ever made", description: "My ranked picks" };
    expect(await guardList({ userId: "u1", ...previous, isPublic: true, previous })).toEqual({ ok: true });
  });

  it("refuses an edit that copies text from another list", async () => {
    mocks.exists.mockResolvedValue(1);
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

describe("rememberReview / rememberList", () => {
  it("remember public text, as the right kind", async () => {
    await rememberReview({ userId: "u1", body: long, isPrivate: false });
    await rememberList({ userId: "u1", title: "Best stealth games ever made", description: "My ranked picks", isPublic: true });
    expect(mocks.set.mock.calls[0][0]).toMatch(/:review:/);
    expect(mocks.set.mock.calls[1][0]).toMatch(/:list:/);
  });

  it("remember nothing for private reviews and lists", async () => {
    await rememberReview({ userId: "u1", body: long, isPrivate: true });
    await rememberList({ userId: "u1", title: "Best stealth games ever made", description: "My ranked picks", isPublic: false });
    expect(mocks.set).not.toHaveBeenCalled();
  });
});
