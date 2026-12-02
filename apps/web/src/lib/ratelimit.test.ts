import { beforeEach, describe, expect, it, vi } from "vitest";

const limit = vi.hoisted(() => vi.fn());

vi.mock("./redis", () => ({ redis: {} }));
vi.mock("@upstash/ratelimit", () => {
  class Ratelimit {
    static slidingWindow = () => ({});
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
