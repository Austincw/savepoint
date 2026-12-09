import { describe, expect, it } from "vitest";
import { commentDownvotesEnabled, commentsEnabled } from "./feature-flags";

// Defaults: ON outside production (local, preview), OFF in production, unless the
// env var says otherwise. This keeps comments hidden on the live site until the
// safety module (block/report) exists.
describe("commentsEnabled", () => {
  it.each([
    ["local dev (no VERCEL_ENV)", {}, true],
    ["preview", { VERCEL_ENV: "preview" }, true],
    ["production", { VERCEL_ENV: "production" }, false],
    ["production with the flag set to true", { VERCEL_ENV: "production", COMMENTS_ENABLED: "true" }, true],
    ["preview with the flag set to false", { VERCEL_ENV: "preview", COMMENTS_ENABLED: "false" }, false],
    ["production with a junk value", { VERCEL_ENV: "production", COMMENTS_ENABLED: "yes please" }, false],
  ])("%s", (_label, env, expected) => {
    expect(commentsEnabled(env)).toBe(expected);
  });
});

describe("commentDownvotesEnabled", () => {
  it("follows the same defaults, with its own env var", () => {
    expect(commentDownvotesEnabled({})).toBe(true);
    expect(commentDownvotesEnabled({ VERCEL_ENV: "production" })).toBe(false);
    expect(
      commentDownvotesEnabled({
        VERCEL_ENV: "production",
        COMMENTS_ENABLED: "true",
        COMMENT_DOWNVOTES_ENABLED: "true",
      })
    ).toBe(true);
  });

  it("is off whenever comments are off", () => {
    expect(commentDownvotesEnabled({ VERCEL_ENV: "preview", COMMENTS_ENABLED: "false" })).toBe(false);
    expect(commentDownvotesEnabled({ VERCEL_ENV: "production", COMMENT_DOWNVOTES_ENABLED: "true" })).toBe(false);
  });
});
