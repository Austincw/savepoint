import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  reviewFind: vi.fn(),
  reviewUpsert: vi.fn(),
  reviewUpdateMany: vi.fn(),
  logFind: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    review: { findUnique: mocks.reviewFind, upsert: mocks.reviewUpsert, updateMany: mocks.reviewUpdateMany },
    gameLog: { findUnique: mocks.logFind },
  },
}));

import { reviewRatingFromLog, saveReview, syncReviewRating } from "./save-review";

const input = { userId: "u1", gameId: "g1", body: "Great", hasSpoilers: false, isPrivate: false };

describe("reviewRatingFromLog", () => {
  it("uses the log's rating", () => {
    expect(reviewRatingFromLog({ rating: 4.5, isPrivate: false })).toBe(4.5);
  });
  it("is empty when there is no log or no rating", () => {
    expect(reviewRatingFromLog(null)).toBeNull();
    expect(reviewRatingFromLog({ rating: null, isPrivate: false })).toBeNull();
  });
  it("never exposes the rating of a private log on a public review", () => {
    expect(reviewRatingFromLog({ rating: 5, isPrivate: true })).toBeNull();
  });
});

describe("saveReview", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.reviewUpsert.mockResolvedValue({ id: "r1" });
    mocks.logFind.mockResolvedValue({ rating: 4, isPrivate: false });
    mocks.reviewFind.mockResolvedValue(null);
  });

  it("creates the user's one review, taking its rating from their game log", async () => {
    const result = await saveReview(input);

    expect(result).toEqual({ id: "r1", isNew: true });
    const args = mocks.reviewUpsert.mock.calls[0][0];
    expect(args.where).toEqual({ userId_gameId: { userId: "u1", gameId: "g1" } });
    expect(args.create).toMatchObject({ userId: "u1", gameId: "g1", body: "Great", rating: 4 });
  });

  it("ignores any rating the caller might send; the log is the source", async () => {
    await saveReview({ ...input, rating: 1 } as never);

    expect(mocks.reviewUpsert.mock.calls[0][0].create.rating).toBe(4);
  });

  it("editing an existing review updates it in place and is not new", async () => {
    mocks.reviewFind.mockResolvedValue({ deletedAt: null });

    const result = await saveReview(input);

    expect(result.isNew).toBe(false);
    expect(mocks.reviewUpsert.mock.calls[0][0].update).not.toHaveProperty("deletedAt");
  });

  it("writing a review after deleting one brings the row back instead of staying hidden", async () => {
    mocks.reviewFind.mockResolvedValue({ deletedAt: new Date("2026-01-01") });

    const result = await saveReview(input);

    const update = mocks.reviewUpsert.mock.calls[0][0].update;
    expect(update.deletedAt).toBeNull();
    expect(update.publishedAt).toBeInstanceOf(Date);
    expect(result.isNew).toBe(true);
  });

  it("has no rating when the user has not logged the game", async () => {
    mocks.logFind.mockResolvedValue(null);

    await saveReview(input);

    expect(mocks.reviewUpsert.mock.calls[0][0].create.rating).toBeNull();
  });
});

describe("syncReviewRating", () => {
  beforeEach(() => mocks.reviewUpdateMany.mockReset());

  it("copies a changed log rating onto the user's live review only", async () => {
    await syncReviewRating("u1", "g1", { rating: 3.5, isPrivate: false });

    expect(mocks.reviewUpdateMany).toHaveBeenCalledWith({
      where: { userId: "u1", gameId: "g1", deletedAt: null },
      data: { rating: 3.5 },
    });
  });

  it("clears it when the log becomes private or unrated", async () => {
    await syncReviewRating("u1", "g1", { rating: 3.5, isPrivate: true });

    expect(mocks.reviewUpdateMany.mock.calls[0][0].data).toEqual({ rating: null });
  });
});
