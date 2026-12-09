import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  followFind: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    activity: { findFirst: mocks.findFirst, update: mocks.update, create: mocks.create },
    follow: { findMany: mocks.followFind },
  },
}));
vi.mock("@/lib/cache", () => ({
  getCachedFeed: vi.fn(),
  setCachedFeed: vi.fn(),
  invalidateFollowerFeeds: vi.fn(),
}));

import { recordActivity } from "./feed";

const review = { userId: "u1", type: "POST_REVIEW" as const, gameId: "g1", reviewId: "r1", metadata: { hasSpoilers: false } };

describe("recordActivity for reviews", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.followFind.mockResolvedValue([]);
  });

  it("creates one feed item for a new review", async () => {
    mocks.findFirst.mockResolvedValue(null);

    await recordActivity({ ...review, bump: true });

    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create.mock.calls[0][0].data).not.toHaveProperty("bump");
  });

  it("editing a review does not move its feed item", async () => {
    mocks.findFirst.mockResolvedValue({ id: "a1" });

    await recordActivity({ ...review, bump: false });

    expect(mocks.create).not.toHaveBeenCalled();
    const data = mocks.update.mock.calls[0][0].data;
    expect(data).not.toHaveProperty("createdAt");
    expect(data.metadata).toEqual({ hasSpoilers: false });
  });

  it("a review written again after deletion moves back to the top", async () => {
    mocks.findFirst.mockResolvedValue({ id: "a1" });

    await recordActivity({ ...review, bump: true });

    expect(mocks.update.mock.calls[0][0].data.createdAt).toBeInstanceOf(Date);
  });
});
