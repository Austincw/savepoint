import { beforeEach, describe, expect, it, vi } from "vitest";

const check = vi.hoisted(() => vi.fn());
vi.mock("./ratelimit", () => ({ checkRateLimit: check }));

import { guardAction } from "./action-guard";

const ok = { success: true, limit: 30, remaining: 29, reset: 0 };
const blocked = { success: false, limit: 30, remaining: 0, reset: 0 };

beforeEach(() => check.mockReset());

describe("guardAction", () => {
  it("lets a write through under the limit", async () => {
    check.mockResolvedValue(ok);
    expect(await guardAction("u1")).toBeNull();
    expect(check).toHaveBeenCalledWith("u1", "writes");
  });

  it("refuses a write over the limit with a friendly message", async () => {
    check.mockResolvedValue(blocked);
    expect(await guardAction("u1")).toEqual({
      success: false,
      error: "You're doing that too fast. Please wait a moment and try again.",
    });
  });

  it("checks the creation limit as well when something is being created", async () => {
    check.mockResolvedValue(ok);
    expect(await guardAction("u1", "create")).toBeNull();
    expect(check.mock.calls.map((c) => c[1])).toEqual(["writes", "creates"]);
  });

  it("refuses creating too many things in an hour with its own message", async () => {
    check.mockImplementation(async (_id: string, key: string) => (key === "creates" ? blocked : ok));
    expect(await guardAction("u1", "create")).toEqual({
      success: false,
      error: "You've created a lot in the last hour. Please try again a little later.",
    });
  });

  it("does not spend the creation allowance when the per-minute limit already refused", async () => {
    check.mockResolvedValue(blocked);
    await guardAction("u1", "create");
    expect(check).toHaveBeenCalledTimes(1);
  });
});
