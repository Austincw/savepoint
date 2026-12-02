import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  redis: { get: vi.fn(), setex: vi.fn(), del: vi.fn() },
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("./redis", () => ({ redis: mocks.redis }));

import {
  getCachedFeed,
  invalidateFollowerFeeds,
  invalidateGame,
  invalidateUser,
  setCachedFeed,
} from "./cache";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("route revalidation", () => {
  it("revalidates profile routes under /users/[username]", () => {
    invalidateUser("player");
    const paths = mocks.revalidatePath.mock.calls.map(([p]) => p);
    expect(paths).toEqual(["/users/player", "/users/player/achievements"]);
  });

  it("revalidates the game page and its reviews", () => {
    invalidateGame("hades--1");
    const paths = mocks.revalidatePath.mock.calls.map(([p]) => p);
    expect(paths).toEqual(["/games/hades--1", "/games/hades--1/reviews"]);
  });
});

describe("invalidateFollowerFeeds", () => {
  it("does nothing for an empty follower list", async () => {
    await invalidateFollowerFeeds([]);
    expect(mocks.redis.del).not.toHaveBeenCalled();
  });

  it("deletes feed keys in chunks of 100", async () => {
    const ids = Array.from({ length: 250 }, (_, i) => `u${i}`);
    await invalidateFollowerFeeds(ids);

    expect(mocks.redis.del).toHaveBeenCalledTimes(3);
    const sizes = mocks.redis.del.mock.calls.map((args) => args.length);
    expect(sizes).toEqual([100, 100, 50]);
    expect(mocks.redis.del.mock.calls[0][0]).toBe("feed:user:u0");
  });
});

describe("feed cache when Redis is down", () => {
  it("reads return null and writes/invalidations do not throw", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = new TypeError("fetch failed");
    mocks.redis.get.mockRejectedValueOnce(down);
    mocks.redis.setex.mockRejectedValueOnce(down);
    mocks.redis.del.mockRejectedValueOnce(down);

    await expect(getCachedFeed("u1")).resolves.toBeNull();
    await expect(setCachedFeed("u1", [])).resolves.toBeUndefined();
    await expect(invalidateFollowerFeeds(["u1"])).resolves.toBeUndefined();
  });
});
