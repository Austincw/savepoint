import { describe, expect, it } from "vitest";
import { isPasswordResetAvailable } from "./password-reset-availability";

describe("isPasswordResetAvailable", () => {
  it("is off on the live site until a sender domain is configured", () => {
    expect(isPasswordResetAvailable({ VERCEL_ENV: "production" })).toBe(false);
    expect(isPasswordResetAvailable({ VERCEL_ENV: "production", EMAIL_FROM: "a@example.com" })).toBe(true);
  });

  it("stays on for preview and local testing", () => {
    expect(isPasswordResetAvailable({ VERCEL_ENV: "preview" })).toBe(true);
    expect(isPasswordResetAvailable({})).toBe(true);
  });
});
