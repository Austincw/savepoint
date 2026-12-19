import { describe, expect, it } from "vitest";
import { ANTI_SPAM_DEFAULTS, type AntiSpamConfig } from "./anti-spam-config";
import { checkContent, countLinks, repeatKey } from "./content-check";

const config: AntiSpamConfig = ANTI_SPAM_DEFAULTS;
const OLD = 24 * 30; // hours: an established account
const NEW = 2;

describe("countLinks", () => {
  it.each([
    ["see https://example.com/page", 1],
    ["see http://example.com", 1],
    ["go to www.example.com now", 1],
    ["visit example.com/deals", 1],
    ["buy at cheap-keys.store today", 1],
    ["HTTPS://EXAMPLE.COM", 1],
    ["a https://a.com b https://b.com c www.c.net", 3],
    ["twitch.tv/somebody", 1],
    ["https://www.example.com/page", 1],
    ["https://a.com,https://b.com,https://c.com", 3],
    ["https://a.com;https://b.com|https://c.com", 3],
    ["https://a.comhttps://b.com", 2],
    ["(https://a.com) and <https://b.com>", 2],
    ["a.com,b.com,c.com", 3],
    ["www.a.com,www.b.com", 2],
    ["https://a.com,www.b.com", 2],
    // Separators tucked in front of an "@": browsers read these as a username and still open the site
    ["https://,@evil.com", 1],
    ["https://(@evil.com", 1],
    ["https://;@evil.com", 1],
    ["https://,@evil.com https://;@evil.org", 2],
  ])("counts links in %j", (text, expected) => {
    expect(countLinks(text)).toBe(expected);
  });

  it.each([
    "GOTY!!!",
    "Half-Life 2 is great.",
    "Dr. Mario and e.g. Tetris",
    "I gave it 3.5 stars.",
    "I loved it.Co-op is great",
    "Mail me at someone@example.com",
    "version 1.2.3 is out",
    "wait... what?",
    "the url starts with https:// and then",
    "",
  ])("does not count %j", (text) => {
    expect(countLinks(text)).toBe(0);
  });

  it("counts the same link written twice as two", () => {
    expect(countLinks("https://a.com https://a.com")).toBe(2);
  });
});

describe("repeatKey", () => {
  it("ignores case, spacing and punctuation", () => {
    expect(repeatKey("Great game!!  Really   great.")).toBe(repeatKey("great game really great"));
  });
  it("keeps emoji-only text distinct from empty", () => {
    expect(repeatKey("🔥🔥")).not.toBe("");
    expect(repeatKey("🔥🔥")).not.toBe(repeatKey("😂😂"));
  });
});

describe("checkContent", () => {
  const base = { text: "I really enjoyed this game.", kind: "comment" as const, accountAgeHours: OLD, repeatSeen: false };

  it("allows normal text", () => {
    expect(checkContent(base, config)).toEqual({ ok: true });
  });

  it("allows GOTY-style enthusiasm", () => {
    expect(checkContent({ ...base, text: "GOTY!!! 10/10 would play again!!!" }, config)).toEqual({ ok: true });
  });

  describe("links", () => {
    it("allows up to the comment limit", () => {
      const text = "https://a.com and https://b.com";
      expect(checkContent({ ...base, text }, config)).toEqual({ ok: true });
    });
    it("refuses one more than the comment limit", () => {
      const text = "https://a.com https://b.com https://c.com";
      expect(checkContent({ ...base, text }, config)).toMatchObject({ ok: false, rule: "too_many_links" });
    });
    it("uses a different limit for reviews and lists", () => {
      const three = "https://a.com https://b.com https://c.com";
      expect(checkContent({ ...base, text: three, kind: "review" }, config)).toEqual({ ok: true });
      expect(checkContent({ ...base, text: three, kind: "list" }, config)).toEqual({ ok: true });
      const four = three + " https://d.com";
      expect(checkContent({ ...base, text: four, kind: "review" }, config)).toMatchObject({ rule: "too_many_links" });
      expect(checkContent({ ...base, text: four, kind: "list" }, config)).toMatchObject({ rule: "too_many_links" });
    });
    it("respects an adjusted limit", () => {
      const strict = { ...config, commentMaxLinks: 0 };
      expect(checkContent({ ...base, text: "see https://a.com" }, strict)).toMatchObject({ rule: "too_many_links" });
    });
  });

  describe("new accounts", () => {
    it("refuses any link from a new account", () => {
      expect(checkContent({ ...base, text: "see https://a.com", accountAgeHours: NEW }, config)).toMatchObject({
        ok: false,
        rule: "links_new_account",
      });
    });
    it("allows plain text from a new account", () => {
      expect(checkContent({ ...base, accountAgeHours: NEW }, config)).toEqual({ ok: true });
    });
    it("treats the cutoff as exclusive: exactly old enough is allowed", () => {
      const text = "see https://a.com";
      expect(checkContent({ ...base, text, accountAgeHours: 23.99 }, config)).toMatchObject({ rule: "links_new_account" });
      expect(checkContent({ ...base, text, accountAgeHours: 24 }, config)).toEqual({ ok: true });
    });
    it("can be switched off by setting the hours to zero", () => {
      expect(
        checkContent({ ...base, text: "see https://a.com", accountAgeHours: 0 }, { ...config, newAccountHours: 0 })
      ).toEqual({ ok: true });
    });
  });

  describe("repeats", () => {
    const long = "This game completely changed how I think about stealth games.";
    it("refuses text already posted inside the window", () => {
      expect(checkContent({ ...base, text: long, repeatSeen: true }, config)).toMatchObject({ ok: false, rule: "repeat" });
    });
    it("allows text not seen before", () => {
      expect(checkContent({ ...base, text: long, repeatSeen: false }, config)).toEqual({ ok: true });
    });
    it("lets short replies repeat (lol, thanks, agreed)", () => {
      expect(checkContent({ ...base, text: "Agreed, thanks!", repeatSeen: true }, config)).toEqual({ ok: true });
    });
    it("can be switched off by setting the window to zero", () => {
      expect(checkContent({ ...base, text: long, repeatSeen: true }, { ...config, repeatWindowHours: 0 })).toEqual({ ok: true });
    });
  });

  describe("master switch", () => {
    it("lets everything through when checks are off", () => {
      const off = { ...config, checksEnabled: false };
      expect(
        checkContent({ ...base, text: "https://a.com https://b.com https://c.com https://d.com", accountAgeHours: NEW }, off)
      ).toEqual({ ok: true });
    });
  });

  describe("messages", () => {
    it("never reveal the exact numbers", () => {
      const results = [
        checkContent({ ...base, text: "https://a.com https://b.com https://c.com" }, config),
        checkContent({ ...base, text: "https://a.com", accountAgeHours: NEW }, config),
        checkContent({ ...base, text: "x".repeat(30), repeatSeen: true }, config),
      ];
      for (const r of results) {
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.message).not.toMatch(/\d/);
      }
    });
  });
});
