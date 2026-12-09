import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  commentsEnabled: vi.fn(),
  withRateLimit: vi.fn(),
  getCommentContext: vi.fn(),
  commentUpdate: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: mocks.withRateLimit }));
vi.mock("@/lib/feature-flags", () => ({ commentsEnabled: mocks.commentsEnabled }));
vi.mock("@/lib/prisma", () => ({ prisma: { comment: { update: mocks.commentUpdate } } }));
vi.mock("@/server/queries/comments", () => ({ getCommentContext: mocks.getCommentContext }));

import { DELETE } from "./route";

const call = () =>
  DELETE({} as NextRequest, { params: Promise.resolve({ id: "c1" }) });

const context = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  userId: "owner",
  reviewId: "r1",
  parentId: null,
  deletedAt: null,
  review: { userId: "author", isPrivate: false, deletedAt: null },
  ...over,
});

describe("DELETE /api/comments/[id]", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.commentsEnabled.mockReturnValue(true);
    mocks.withRateLimit.mockResolvedValue(null);
    mocks.getSessionUser.mockResolvedValue({ id: "owner" });
    mocks.getCommentContext.mockResolvedValue(context());
    mocks.commentUpdate.mockResolvedValue({});
  });

  it("is a 404 when comments are switched off", async () => {
    mocks.commentsEnabled.mockReturnValue(false);

    expect((await call()).status).toBe(404);
    expect(mocks.commentUpdate).not.toHaveBeenCalled();
  });

  it("requires sign-in", async () => {
    mocks.getSessionUser.mockResolvedValue(null);

    expect((await call()).status).toBe(401);
    expect(mocks.commentUpdate).not.toHaveBeenCalled();
  });

  it("soft-deletes the author's own comment", async () => {
    const res = await call();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    const args = mocks.commentUpdate.mock.calls[0][0];
    expect(args.where).toEqual({ id: "c1" });
    expect(args.data.deletedAt).toBeInstanceOf(Date);
  });

  it("never hard-deletes (replies keep their thread)", async () => {
    await call();

    expect(mocks.commentUpdate).toHaveBeenCalledTimes(1);
  });

  it("is idempotent: deleting an already-deleted comment succeeds without writing", async () => {
    mocks.getCommentContext.mockResolvedValue(context({ deletedAt: new Date() }));

    const res = await call();

    expect(res.status).toBe(200);
    expect(mocks.commentUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ["someone else's comment", context({ userId: "someone-else" })],
    ["a comment that does not exist", null],
  ])("is a 404 for %s, and writes nothing", async (_label, found) => {
    mocks.getCommentContext.mockResolvedValue(found);

    expect((await call()).status).toBe(404);
    expect(mocks.commentUpdate).not.toHaveBeenCalled();
  });

  it("does not let the review's author delete other people's comments here", async () => {
    mocks.getSessionUser.mockResolvedValue({ id: "author" });

    expect((await call()).status).toBe(404);
    expect(mocks.commentUpdate).not.toHaveBeenCalled();
  });

  it("returns the limiter's response when over the write limit", async () => {
    const tooMany = new Response("slow down", { status: 429 });
    mocks.withRateLimit.mockResolvedValue(tooMany);

    expect(await call()).toBe(tooMany);
    expect(mocks.commentUpdate).not.toHaveBeenCalled();
  });
});
