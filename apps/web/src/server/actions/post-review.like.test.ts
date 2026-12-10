import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  likeFind: vi.fn(),
  likeCreate: vi.fn(),
  likeDelete: vi.fn(),
  reviewFind: vi.fn(),
  userFind: vi.fn(),
  blocked: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/server/queries/safety", () => ({ isBlockedEitherWay: mocks.blocked }));
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: mocks.enqueue }));
vi.mock("@/server/queries/feed", () => ({ recordActivity: vi.fn(), invalidateAuthorFeeds: vi.fn() }));
vi.mock("@/server/reviews/save-review", () => ({ saveReview: vi.fn() }));
vi.mock("@/lib/cache", () => ({ invalidateUser: vi.fn(), invalidateGame: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewLike: { findUnique: mocks.likeFind, create: mocks.likeCreate, delete: mocks.likeDelete },
    review: { findUnique: mocks.reviewFind },
    user: { findUnique: mocks.userFind },
  },
}));

import { toggleReviewLike } from "./post-review";

const review = (over = {}) => ({
  userId: "author",
  isPrivate: false,
  deletedAt: null,
  user: { id: "author", username: "a" },
  game: { title: "Hades" },
  ...over,
});

describe("toggleReviewLike", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.auth.mockResolvedValue({ user: { id: "viewer" } });
    mocks.likeFind.mockResolvedValue(null);
    mocks.reviewFind.mockResolvedValue(review());
    mocks.blocked.mockResolvedValue(false);
    mocks.userFind.mockResolvedValue({ username: "viewer" });
  });

  it("likes a public review", async () => {
    expect(await toggleReviewLike("r1")).toEqual({ success: true, data: { liked: true } });
    expect(mocks.likeCreate).toHaveBeenCalled();
  });

  it("refuses a new like on someone else's private review", async () => {
    mocks.reviewFind.mockResolvedValue(review({ isPrivate: true }));

    expect(await toggleReviewLike("r1")).toMatchObject({ success: false });
    expect(mocks.likeCreate).not.toHaveBeenCalled();
  });

  it("refuses a new like on a deleted review", async () => {
    mocks.reviewFind.mockResolvedValue(review({ deletedAt: new Date() }));

    expect(await toggleReviewLike("r1")).toMatchObject({ success: false });
    expect(mocks.likeCreate).not.toHaveBeenCalled();
  });

  it("refuses a new like when blocked either way with the author", async () => {
    mocks.blocked.mockResolvedValue(true);

    expect(await toggleReviewLike("r1")).toMatchObject({ success: false });
    expect(mocks.likeCreate).not.toHaveBeenCalled();
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("still lets you remove an existing like", async () => {
    mocks.likeFind.mockResolvedValue({ userId: "viewer" });
    mocks.reviewFind.mockResolvedValue(review({ isPrivate: true }));
    mocks.blocked.mockResolvedValue(true);

    expect(await toggleReviewLike("r1")).toEqual({ success: true, data: { liked: false } });
    expect(mocks.likeDelete).toHaveBeenCalled();
  });
});
