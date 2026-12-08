import { describe, expect, it } from "vitest";
import { getAppUrl } from "./app-url";

describe("getAppUrl", () => {
  it("keeps preview links on the preview site", () => {
    expect(
      getAppUrl({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "dev.vercel.app", NEXT_PUBLIC_APP_URL: "https://live.example" })
    ).toBe("https://dev.vercel.app");
  });

  it("never falls back to the production address on preview", () => {
    expect(() => getAppUrl({ VERCEL_ENV: "preview", NEXT_PUBLIC_APP_URL: "https://live.example" })).toThrow();
  });

  it("uses the configured address elsewhere, without a trailing slash", () => {
    expect(getAppUrl({ NEXT_PUBLIC_APP_URL: "http://localhost:3000/" })).toBe("http://localhost:3000");
    expect(getAppUrl({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "live.vercel.app" })).toBe(
      "https://live.vercel.app"
    );
  });
});
