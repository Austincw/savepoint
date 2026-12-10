import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getHiddenUserIds: vi.fn(),
  isBlockedEitherWay: vi.fn(),
  getSessionUser: vi.fn(),
  commentsEnabled: vi.fn(),
  downvotesEnabled: vi.fn(),
  withRateLimit: vi.fn(),
  getCommentContext: vi.fn(),
  enqueueJob: vi.fn(),
  // transaction pieces
  order: [] as string[],
  queryRaw: vi.fn(),
  voteFindUnique: vi.fn(),
  voteUpsert: vi.fn(),
  commentUpdate: vi.fn(),
  commentFindUnique: vi.fn(),
  userFindUnique: vi.fn(),
}));

vi.mock("@/server/queries/safety", () => ({
  getHiddenUserIds: mocks.getHiddenUserIds,
  isBlockedEitherWay: mocks.isBlockedEitherWay,
}));
vi.mock("@/lib/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: mocks.withRateLimit }));
vi.mock("@/lib/feature-flags", () => ({
  commentsEnabled: mocks.commentsEnabled,
  commentDownvotesEnabled: mocks.downvotesEnabled,
}));
vi.mock("@/server/queries/comments", () => ({ getCommentContext: mocks.getCommentContext }));
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: mocks.enqueueJob }));
vi.mock("@/lib/prisma", () => {
  const tx = {
    $queryRaw: (...a: unknown[]) => { mocks.order.push("lock"); return mocks.queryRaw(...a); },
    commentVote: {
      findUnique: (...a: unknown[]) => { mocks.order.push("read"); return mocks.voteFindUnique(...a); },
      upsert: (...a: unknown[]) => { mocks.order.push("upsert"); return mocks.voteUpsert(...a); },
    },
    comment: {
      update: (...a: unknown[]) => { mocks.order.push("score"); return mocks.commentUpdate(...a); },
      findUnique: (...a: unknown[]) => mocks.commentFindUnique(...a),
    },
  };
  return {
    prisma: {
      $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
      user: { findUnique: mocks.userFindUnique },
    },
  };
});

import { PUT } from "./route";

const put = (body: unknown, raw?: string) =>
  PUT(
    { json: async () => { if (raw !== undefined) throw new Error("bad"); return body; } } as unknown as NextRequest,
    { params: Promise.resolve({ id: "c1" }) }
  );

const context = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  userId: "comment-author",
  reviewId: "r1",
  parentId: null,
  deletedAt: null,
  review: { userId: "author", isPrivate: false, deletedAt: null },
  ...over,
});

describe("PUT /api/comments/[id]/vote", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getHiddenUserIds.mockResolvedValue([]);
    mocks.isBlockedEitherWay.mockResolvedValue(false);
    mocks.order.length = 0;
    mocks.commentsEnabled.mockReturnValue(true);
    mocks.downvotesEnabled.mockReturnValue(true);
    mocks.withRateLimit.mockResolvedValue(null);
    mocks.getSessionUser.mockResolvedValue({ id: "voter" });
    mocks.getCommentContext.mockResolvedValue(context());
    mocks.voteFindUnique.mockResolvedValue(null);
    mocks.voteUpsert.mockResolvedValue({});
    mocks.commentUpdate.mockResolvedValue({ score: 1 });
    mocks.commentFindUnique.mockResolvedValue({ score: 0 });
    mocks.userFindUnique.mockResolvedValue({ username: "voter", displayName: "Voter V", name: null, avatarUrl: null, image: null });
  });

  it("is a 404 when comments are switched off", async () => {
    mocks.commentsEnabled.mockReturnValue(false);

    expect((await put({ value: 1 })).status).toBe(404);
    expect(mocks.voteUpsert).not.toHaveBeenCalled();
  });

  it("requires sign-in", async () => {
    mocks.getSessionUser.mockResolvedValue(null);

    expect((await put({ value: 1 })).status).toBe(401);
  });

  it("returns the limiter's response when over the write limit", async () => {
    const tooMany = new Response("slow", { status: 429 });
    mocks.withRateLimit.mockResolvedValue(tooMany);

    expect(await put({ value: 1 })).toBe(tooMany);
    expect(mocks.voteUpsert).not.toHaveBeenCalled();
  });

  it.each([
    ["does not exist", null],
    ["was deleted", context({ deletedAt: new Date() })],
    ["is on a deleted review", context({ review: { userId: "author", isPrivate: false, deletedAt: new Date() } })],
    ["is on a private review", context({ review: { userId: "author", isPrivate: true, deletedAt: null } })],
  ])("is a 404 when the comment %s", async (_label, found) => {
    mocks.getCommentContext.mockResolvedValue(found);

    expect((await put({ value: 1 })).status).toBe(404);
    expect(mocks.voteUpsert).not.toHaveBeenCalled();
  });

  it("rejects an unreadable body (400) and a bad value (422)", async () => {
    expect((await put(null, "garbage")).status).toBe(400);
    expect((await put({ value: 5 })).status).toBe(422);
    expect((await put({})).status).toBe(422);
  });

  it("refuses votes on your own comment (403)", async () => {
    mocks.getCommentContext.mockResolvedValue(context({ userId: "voter" }));

    expect((await put({ value: 1 })).status).toBe(403);
    expect(mocks.voteUpsert).not.toHaveBeenCalled();
  });

  it("refuses a downvote while downvotes are off (403) but allows removing one", async () => {
    mocks.downvotesEnabled.mockReturnValue(false);
    expect((await put({ value: -1 })).status).toBe(403);

    mocks.voteFindUnique.mockResolvedValue({ value: -1, notifiedAt: null });
    mocks.commentUpdate.mockResolvedValue({ score: 0 });
    expect((await put({ value: 0 })).status).toBe(200);
  });

  it("locks the comment row before reading the current vote, then writes vote and score", async () => {
    await put({ value: 1 });

    expect(mocks.order).toEqual(["lock", "read", "upsert", "score"]);
  });

  it("records an upvote, adds the delta to the score, and reports both back", async () => {
    mocks.commentUpdate.mockResolvedValue({ score: 4 });

    const res = await put({ value: 1 });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ score: 4, myVote: 1 });
    expect(mocks.commentUpdate.mock.calls[0][0].data).toEqual({ score: { increment: 1 } });
    const upsert = mocks.voteUpsert.mock.calls[0][0];
    expect(upsert.where).toEqual({ userId_commentId: { userId: "voter", commentId: "c1" } });
    expect(upsert.update.value).toBe(1);
  });

  it("flips an upvote to a downvote with delta -2", async () => {
    mocks.voteFindUnique.mockResolvedValue({ value: 1, notifiedAt: new Date() });
    mocks.commentUpdate.mockResolvedValue({ score: -1 });

    const res = await put({ value: -1 });

    expect(await res.json()).toEqual({ score: -1, myVote: -1 });
    expect(mocks.commentUpdate.mock.calls[0][0].data).toEqual({ score: { increment: -2 } });
  });

  it("does not touch the score when the vote does not change", async () => {
    mocks.voteFindUnique.mockResolvedValue({ value: 1, notifiedAt: new Date() });
    mocks.commentFindUnique.mockResolvedValue({ score: 3 });

    const res = await put({ value: 1 });

    expect(await res.json()).toEqual({ score: 3, myVote: 1 });
    expect(mocks.commentUpdate).not.toHaveBeenCalled();
  });

  describe("notifications", () => {
    it("tells the comment's author on the first upvote, and remembers it was sent", async () => {
      await put({ value: 1 });

      expect(mocks.voteUpsert.mock.calls[0][0].update.notifiedAt).toBeInstanceOf(Date);
      expect(mocks.enqueueJob).toHaveBeenCalledTimes(1);
      expect(mocks.enqueueJob.mock.calls[0][0].payload).toMatchObject({
        recipientId: "comment-author",
        type: "COMMENT_LIKED",
        actorId: "voter",
        actorName: "Voter V",
        linkUrl: "/reviews/r1#comment-c1",
      });
    });

    it("does not notify again after a vote was removed and re-added", async () => {
      mocks.voteFindUnique.mockResolvedValue({ value: 0, notifiedAt: new Date() });

      await put({ value: 1 });

      expect(mocks.enqueueJob).not.toHaveBeenCalled();
    });

    it("never notifies for downvotes or removals", async () => {
      await put({ value: -1 });
      mocks.voteFindUnique.mockResolvedValue({ value: 1, notifiedAt: new Date() });
      await put({ value: 0 });

      expect(mocks.enqueueJob).not.toHaveBeenCalled();
    });
  });

  it("is a 404 and changes nothing when blocked either way with the comment's author", async () => {
    mocks.isBlockedEitherWay.mockResolvedValue(true);

    const res = await put({ value: 1 });

    expect(res.status).toBe(404);
    expect(mocks.isBlockedEitherWay).toHaveBeenCalledWith("voter", "comment-author");
    expect(mocks.voteUpsert).not.toHaveBeenCalled();
    expect(mocks.enqueueJob).not.toHaveBeenCalled();
  });
});

