import { beforeEach, describe, expect, it, vi } from "vitest";

const { limit, slidingWindow } = vi.hoisted(() => ({ limit: vi.fn(), slidingWindow: vi.fn(() => ({})) }));

vi.mock("./redis", () => ({ redis: {} }));
vi.mock("@upstash/ratelimit", () => {
  class Ratelimit {
    static slidingWindow = slidingWindow;
    limit = limit;
  }
  return { Ratelimit };
});

import { checkRateLimit } from "./ratelimit";

beforeEach(() => {
  limit.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("checkRateLimit", () => {
  it("passes through the limiter result", async () => {
    limit.mockResolvedValue({ success: false, limit: 10, remaining: 0, reset: 123 });
    await expect(checkRateLimit("1.2.3.4", "igdbSearch")).resolves.toEqual({
      success: false,
      limit: 10,
      remaining: 0,
      reset: 123,
    });
  });

  it("fails open for general traffic when Redis is unreachable", async () => {
    limit.mockRejectedValue(new TypeError("fetch failed"));
    for (const key of ["api", "igdbSearch", "writes"] as const) {
      expect((await checkRateLimit("1.2.3.4", key)).success).toBe(true);
    }
    expect(console.error).toHaveBeenCalled();
  });

  it("fails closed for auth and contact when Redis is unreachable", async () => {
    limit.mockRejectedValue(new TypeError("fetch failed"));
    for (const key of ["auth", "contact"] as const) {
      expect((await checkRateLimit("1.2.3.4", key)).success).toBe(false);
    }
  });
});

describe("limits come from the anti-spam settings", () => {
  it("builds the per-user limiters from the defaults", async () => {
    slidingWindow.mockClear();
    vi.resetModules();
    await import("./ratelimit"); // builds the limiters again
    const windows = slidingWindow.mock.calls.map((c) => c.join(" "));
    expect(windows).toContain("30 1 m"); // writes per minute
    expect(windows).toContain("20 1 h"); // comments per hour
    expect(windows).toContain("10 1 h"); // reviews and lists created per hour
  });

  it("has a limiter for creating reviews and lists that fails open like the other write limits", async () => {
    limit.mockRejectedValue(new TypeError("fetch failed"));
    expect((await checkRateLimit("user-1", "creates")).success).toBe(true);
  });
});
