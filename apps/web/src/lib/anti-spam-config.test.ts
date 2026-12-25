import { describe, expect, it } from "vitest";
import { ANTI_SPAM_DEFAULTS, getAntiSpamConfig } from "./anti-spam-config";

describe("getAntiSpamConfig", () => {
  it("uses the defaults when nothing is set", () => {
    expect(getAntiSpamConfig({})).toEqual(ANTI_SPAM_DEFAULTS);
  });

  it("has the values from the spec as defaults", () => {
    expect(ANTI_SPAM_DEFAULTS).toMatchObject({
      checksEnabled: true,
      commentMaxLinks: 2,
      reviewMaxLinks: 3,
      listMaxLinks: 3,
      newAccountHours: 24,
      repeatWindowHours: 24,
      repeatMinChars: 20,
      writesPerMinute: 30,
      createsPerHour: 10,
      commentsPerHour: 20,
      mentionsPerPost: 5,
    });
  });

  it("applies valid overrides", () => {
    const config = getAntiSpamConfig({
      SPAM_COMMENT_MAX_LINKS: "5",
      SPAM_REVIEW_MAX_LINKS: "0",
      SPAM_NEW_ACCOUNT_HOURS: "48",
      SPAM_WRITES_PER_MINUTE: "60",
    });
    expect(config.commentMaxLinks).toBe(5);
    expect(config.reviewMaxLinks).toBe(0); // zero links allowed is a valid choice
    expect(config.newAccountHours).toBe(48);
    expect(config.writesPerMinute).toBe(60);
    expect(config.listMaxLinks).toBe(ANTI_SPAM_DEFAULTS.listMaxLinks);
  });

  it.each(["", "  ", "abc", "-1", "1.5", "2e3", "NaN", "Infinity", "0x10", "99999999"])(
    "ignores the unusable value %j",
    (value) => {
      const config = getAntiSpamConfig({ SPAM_COMMENT_MAX_LINKS: value, SPAM_WRITES_PER_MINUTE: value });
      expect(config.commentMaxLinks).toBe(ANTI_SPAM_DEFAULTS.commentMaxLinks);
      expect(config.writesPerMinute).toBe(ANTI_SPAM_DEFAULTS.writesPerMinute);
    }
  );

  it("never lets a rate limit be set to zero (that would block everyone)", () => {
    const config = getAntiSpamConfig({
      SPAM_WRITES_PER_MINUTE: "0",
      SPAM_CREATES_PER_HOUR: "0",
      SPAM_COMMENTS_PER_HOUR: "0",
    });
    expect(config.writesPerMinute).toBe(ANTI_SPAM_DEFAULTS.writesPerMinute);
    expect(config.createsPerHour).toBe(ANTI_SPAM_DEFAULTS.createsPerHour);
    expect(config.commentsPerHour).toBe(ANTI_SPAM_DEFAULTS.commentsPerHour);
  });

  it("lets the mention cap be adjusted within 1 to 20", () => {
    expect(getAntiSpamConfig({ SPAM_MENTIONS_PER_POST: "8" }).mentionsPerPost).toBe(8);
    for (const bad of ["0", "21", "-1", "x", ""]) {
      expect(getAntiSpamConfig({ SPAM_MENTIONS_PER_POST: bad }).mentionsPerPost).toBe(5);
    }
  });

  it("trims whitespace around a valid number", () => {
    expect(getAntiSpamConfig({ SPAM_NEW_ACCOUNT_HOURS: " 12 " }).newAccountHours).toBe(12);
  });

  describe("master switch", () => {
    it("is on by default", () => {
      expect(getAntiSpamConfig({}).checksEnabled).toBe(true);
    });
    it('turns off only for exactly "false"', () => {
      expect(getAntiSpamConfig({ SPAM_CHECKS_ENABLED: "false" }).checksEnabled).toBe(false);
    });
    it.each(["FALSE", "0", "no", "off", "", "flase"])("stays on for %j (a typo must not disable protection)", (v) => {
      expect(getAntiSpamConfig({ SPAM_CHECKS_ENABLED: v }).checksEnabled).toBe(true);
    });
  });
});
