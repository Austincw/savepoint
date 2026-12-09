import { describe, expect, it } from "vitest";
import { httpUrlSchema, safeHttpUrl } from "./safe-url";

describe("httpUrlSchema", () => {
  it.each(["https://example.com", "http://example.com/a?b=1"])("accepts %s", (u) => {
    expect(httpUrlSchema.safeParse(u).success).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,hi",
    "vbscript:x",
    "ftp://example.com",
    "not a url",
  ])("rejects %s", (u) => {
    expect(httpUrlSchema.safeParse(u).success).toBe(false);
  });

  it("enforces the length limit", () => {
    expect(httpUrlSchema.safeParse("https://example.com/" + "a".repeat(200)).success).toBe(false);
  });
});

describe("safeHttpUrl (render-time guard for values already stored)", () => {
  it("passes http(s) URLs through", () => {
    expect(safeHttpUrl("https://example.com/x")).toBe("https://example.com/x");
  });

  it.each([null, undefined, "", "javascript:alert(1)", "data:text/html,hi", "garbage"])(
    "returns null for %s",
    (v) => {
      expect(safeHttpUrl(v)).toBeNull();
    }
  );
});
