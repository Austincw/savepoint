import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  reviewFindUnique: vi.fn(),
  likeFindUnique: vi.fn(),
  likeCreate: vi.fn(),
  likeDelete: vi.fn(),
  userFindUnique: vi.fn(),
  enqueueJob: vi.fn(),
  isBlockedEitherWay: vi.fn(),
}));

vi.mock("@/server/queries/safety", () => ({ isBlockedEitherWay: mocks.isBlockedEitherWay }));
vi.mock("@/lib/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: async () => null }));
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: mocks.enqueueJob }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    review: { findUnique: mocks.reviewFindUnique },
    reviewLike: {
      findUnique: mocks.likeFindUnique,
      create: mocks.likeCreate,
      delete: mocks.likeDelete,
    },
    user: { findUnique: mocks.userFindUnique },
  },
}));

import { POST } from "./route";

const call = () =>
  POST({} as NextRequest, { params: Promise.resolve({ id: "review-1" }) });

const review = (over: Record<string, unknown> = {}) => ({
  id: "review-1",
  userId: "author",
  isPrivate: false,
  deletedAt: null,
  user: {},
  ...over,
});

describe("POST /api/reviews/[id]/like", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.isBlockedEitherWay.mockResolvedValue(false);
    mocks.getSessionUser.mockResolvedValue({ id: "viewer" });
    mocks.likeFindUnique.mockResolvedValue(null);
    mocks.userFindUnique.mockResolvedValue({ username: "viewer" });
  });

  it("likes a public review", async () => {
    mocks.reviewFindUnique.mockResolvedValue(review());

    const res = await call();

    expect(res.status).toBe(200);
    expect(mocks.likeCreate).toHaveBeenCalled();
  });

  it("notifies the author with a type that exists in the NotificationType enum", async () => {
    mocks.reviewFindUnique.mockResolvedValue(review());

    await call();

    expect(mocks.enqueueJob).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ type: "REVIEW_LIKED", recipientId: "author" }),
      })
    );
  });

  it("refuses to like another user's private review", async () => {
    mocks.reviewFindUnique.mockResolvedValue(review({ isPrivate: true }));

    const res = await call();

    expect(res.status).toBe(404);
    expect(mocks.likeCreate).not.toHaveBeenCalled();
    expect(mocks.enqueueJob).not.toHaveBeenCalled();
  });

  it("refuses to like a deleted review", async () => {
    mocks.reviewFindUnique.mockResolvedValue(review({ deletedAt: new Date() }));

    const res = await call();

    expect(res.status).toBe(404);
    expect(mocks.likeCreate).not.toHaveBeenCalled();
  });

  it("still lets a viewer remove an existing like after the review became private", async () => {
    mocks.reviewFindUnique.mockResolvedValue(review({ isPrivate: true }));
    mocks.likeFindUnique.mockResolvedValue({ userId: "viewer", reviewId: "review-1" });

    const res = await call();

    expect(res.status).toBe(200);
    expect(mocks.likeDelete).toHaveBeenCalled();
  });

  it("is a 404 and creates nothing when blocked either way with the author", async () => {
    mocks.reviewFindUnique.mockResolvedValue(review());
    mocks.isBlockedEitherWay.mockResolvedValue(true);

    const res = await call();

    expect(res.status).toBe(404);
    expect(mocks.likeCreate).not.toHaveBeenCalled();
    expect(mocks.enqueueJob).not.toHaveBeenCalled();
  });

  it("still lets you remove an existing like after a block", async () => {
    mocks.reviewFindUnique.mockResolvedValue(review());
    mocks.likeFindUnique.mockResolvedValue({ userId: "viewer" });
    mocks.isBlockedEitherWay.mockResolvedValue(true);

    const res = await call();

    expect(await res.json()).toEqual({ liked: false });
    expect(mocks.likeDelete).toHaveBeenCalled();
  });
});

