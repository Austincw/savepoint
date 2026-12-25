import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { encodeCursor } from "@/lib/pagination";

const mocks = vi.hoisted(() => ({
  getHiddenUserIds: vi.fn(),
  isBlockedEitherWay: vi.fn(),
  getSessionUser: vi.fn(),
  commentsEnabled: vi.fn(),
  getReviewById: vi.fn(),
  getTopLevelComments: vi.fn(),
  getCommentContext: vi.fn(),
  withRateLimit: vi.fn(),
  commentCreate: vi.fn(),
  enqueueJob: vi.fn(),
  guardContent: vi.fn(),
  release: vi.fn(),
  resolveMentions: vi.fn(),
}));

vi.mock("@/server/queries/safety", () => ({
  getHiddenUserIds: mocks.getHiddenUserIds,
  isBlockedEitherWay: mocks.isBlockedEitherWay,
}));
vi.mock("@/lib/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: mocks.withRateLimit }));
vi.mock("@/lib/prisma", () => ({ prisma: { comment: { create: mocks.commentCreate } } }));
vi.mock("@/server/queries/content-guard", () => ({
  guardContent: mocks.guardContent,
  withRelease: async (v: { release: () => Promise<void> }, save: () => Promise<unknown>) => {
    try {
      return await save();
    } catch (e) {
      await v.release();
      throw e;
    }
  },
}));
vi.mock("@/server/mentions/resolve", () => ({ resolveMentions: mocks.resolveMentions }));
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: mocks.enqueueJob }));
vi.mock("@/lib/feature-flags", () => ({ commentsEnabled: mocks.commentsEnabled }));
vi.mock("@/server/queries/reviews", () => ({ getReviewById: mocks.getReviewById }));
vi.mock("@/server/queries/comments", () => ({
  getTopLevelComments: mocks.getTopLevelComments,
  getCommentContext: mocks.getCommentContext,
}));

import { GET, POST } from "./route";

function request(query = "") {
  return { nextUrl: new URL(`http://localhost/api/reviews/r1/comments${query}`) } as unknown as NextRequest;
}
const call = (query = "") => GET(request(query), { params: Promise.resolve({ id: "r1" }) });

const review = (over: Record<string, unknown> = {}) => ({
  id: "r1",
  userId: "author",
  isPrivate: false,
  deletedAt: null,
  ...over,
});

describe("GET /api/reviews/[id]/comments", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getHiddenUserIds.mockResolvedValue([]);
    mocks.isBlockedEitherWay.mockResolvedValue(false);
    mocks.commentsEnabled.mockReturnValue(true);
    mocks.withRateLimit.mockResolvedValue(null);
    mocks.getSessionUser.mockResolvedValue(null);
    mocks.getReviewById.mockResolvedValue(review());
    mocks.getTopLevelComments.mockResolvedValue({ data: [], nextCursor: null });
  });

  it("is a 404 when comments are switched off, without touching the database", async () => {
    mocks.commentsEnabled.mockReturnValue(false);

    const res = await call();

    expect(res.status).toBe(404);
    expect(mocks.getReviewById).not.toHaveBeenCalled();
  });

  it("returns the comments of a public review to a signed-out visitor", async () => {
    mocks.getTopLevelComments.mockResolvedValue({ data: [{ id: "c1" }], nextCursor: "next" });

    const res = await call();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: [{ id: "c1" }], nextCursor: "next" });
    expect(mocks.getTopLevelComments).toHaveBeenCalledWith("r1", {
      limit: 20,
      cursor: null,
      viewerId: null,
      excludeUserIds: [],
    });
  });

  it("hides comments from blocked and muted people", async () => {
    mocks.getSessionUser.mockResolvedValue({ id: "viewer" });
    mocks.getHiddenUserIds.mockResolvedValue(["blocked-1", "muted-1"]);

    await call();

    expect(mocks.getHiddenUserIds).toHaveBeenCalledWith("viewer");
    expect(mocks.getTopLevelComments.mock.calls[0][1].excludeUserIds).toEqual(["blocked-1", "muted-1"]);
  });

  it("passes the signed-in viewer and a clamped limit through", async () => {
    mocks.getSessionUser.mockResolvedValue({ id: "viewer" });

    await call("?limit=500");

    expect(mocks.getTopLevelComments).toHaveBeenCalledWith("r1", {
      limit: 50,
      cursor: null,
      viewerId: "viewer",
      excludeUserIds: [],
    });
  });

  it.each([
    ["is missing", null],
    ["was deleted", review({ deletedAt: new Date() })],
    ["is private and the viewer is signed out", review({ isPrivate: true })],
  ])("is a 404 when the review %s", async (_label, found) => {
    mocks.getReviewById.mockResolvedValue(found);

    const res = await call();

    expect(res.status).toBe(404);
    expect(mocks.getTopLevelComments).not.toHaveBeenCalled();
  });

  it("is a 404 on a private review for another user, but works for its author", async () => {
    mocks.getReviewById.mockResolvedValue(review({ isPrivate: true }));

    mocks.getSessionUser.mockResolvedValue({ id: "someone" });
    expect((await call()).status).toBe(404);

    mocks.getSessionUser.mockResolvedValue({ id: "author" });
    expect((await call()).status).toBe(200);
  });

  it("rejects a malformed cursor with 400", async () => {
    const res = await call("?cursor=not-a-cursor");

    expect(res.status).toBe(400);
    expect(mocks.getTopLevelComments).not.toHaveBeenCalled();
  });

  it("accepts a valid cursor", async () => {
    const cursor = encodeCursor(new Date("2026-12-01T00:00:00Z"));

    expect((await call(`?cursor=${cursor}`)).status).toBe(200);
  });
});


// ---------------------------------------------------------------------------
// POST
// ---------------------------------------------------------------------------

const post = (body: unknown, raw?: string) =>
  POST(
    { json: async () => { if (raw !== undefined) throw new Error("bad json"); return body; } } as unknown as NextRequest,
    { params: Promise.resolve({ id: "r1" }) }
  );

const author = {
  username: "viewer",
  displayName: "Viewer V",
  name: null,
  avatarUrl: "https://example.com/v.png",
  image: null,
};
const created = (over: Record<string, unknown> = {}) => ({
  id: "new1",
  body: "nice take",
  deletedAt: null,
  score: 0,
  createdAt: new Date("2026-12-09T12:00:00Z"),
  userId: "viewer",
  parentId: null,
  user: author,
  ...over,
});

describe("POST /api/reviews/[id]/comments", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getHiddenUserIds.mockResolvedValue([]);
    mocks.isBlockedEitherWay.mockResolvedValue(false);
    mocks.commentsEnabled.mockReturnValue(true);
    mocks.withRateLimit.mockResolvedValue(null);
    mocks.guardContent.mockResolvedValue({ ok: true, release: mocks.release });
    mocks.resolveMentions.mockResolvedValue([]);
    mocks.getSessionUser.mockResolvedValue({ id: "viewer" });
    mocks.getReviewById.mockResolvedValue({
      ...review(),
      game: { title: "Hades" },
    });
    mocks.commentCreate.mockResolvedValue(created());
    mocks.getCommentContext.mockResolvedValue(null);
  });

  describe("mentions", () => {
    const alice = { userId: "u-alice", handle: "alice", username: "alice" };
    const bob = { userId: "u-bob", handle: "bob", username: "bob" };
    const mentionJobs = () =>
      mocks.enqueueJob.mock.calls.map((c) => c[0]).filter((j) => j.payload.type === "MENTIONED");

    it("asks who the text mentions, as the signed-in author, for a public review", async () => {
      await post({ body: "hi @alice" });
      expect(mocks.resolveMentions).toHaveBeenCalledWith({ authorId: "viewer", text: "hi @alice", visible: true });
    });

    it("saves the mention rows together with the comment", async () => {
      mocks.resolveMentions.mockResolvedValue([alice, bob]);
      await post({ body: "hi @alice @bob" });
      expect(mocks.commentCreate.mock.calls[0][0].data.mentions).toEqual({
        create: [
          { mentionedUserId: "u-alice", handle: "alice" },
          { mentionedUserId: "u-bob", handle: "bob" },
        ],
      });
    });

    it("saves no mention rows when nobody was mentioned", async () => {
      await post({ body: "hi there" });
      expect(mocks.commentCreate.mock.calls[0][0].data.mentions).toBeUndefined();
    });

    it("notifies each mentioned person once, linking to the comment", async () => {
      mocks.resolveMentions.mockResolvedValue([alice, bob]);
      await post({ body: "hi @alice @bob" });
      const jobs = mentionJobs();
      expect(jobs.map((j) => j.payload.recipientId).sort()).toEqual(["u-alice", "u-bob"]);
      expect(jobs[0].payload).toMatchObject({
        type: "MENTIONED",
        actorId: "viewer",
        message: "mentioned you in a comment on Hades",
        linkUrl: "/reviews/r1#comment-new1",
      });
    });

    it("does not ping the review author twice for a top-level comment that mentions them", async () => {
      mocks.resolveMentions.mockResolvedValue([{ userId: "author", handle: "authorname", username: "authorname" }, alice]);
      await post({ body: "@authorname @alice" });
      const all = mocks.enqueueJob.mock.calls.map((c) => c[0].payload);
      expect(all.filter((p) => p.recipientId === "author").map((p) => p.type)).toEqual(["REVIEW_COMMENTED"]);
      expect(mentionJobs().map((j) => j.payload.recipientId)).toEqual(["u-alice"]);
    });

    it("does not ping the person being replied to twice", async () => {
      mocks.getCommentContext.mockResolvedValue({ id: "p1", userId: "u-alice", reviewId: "r1", parentId: null, deletedAt: null });
      mocks.resolveMentions.mockResolvedValue([alice, bob]);
      await post({ body: "@alice @bob", parentId: "p1" });
      const all = mocks.enqueueJob.mock.calls.map((c) => c[0].payload);
      expect(all.filter((p) => p.recipientId === "u-alice").map((p) => p.type)).toEqual(["COMMENT_REPLIED"]);
      expect(mentionJobs().map((j) => j.payload.recipientId)).toEqual(["u-bob"]);
    });

    it("does not treat the review author as already notified when replying to someone else", async () => {
      mocks.getCommentContext.mockResolvedValue({ id: "p1", userId: "u-alice", reviewId: "r1", parentId: null, deletedAt: null });
      mocks.resolveMentions.mockResolvedValue([{ userId: "author", handle: "authorname", username: "authorname" }]);
      await post({ body: "@authorname", parentId: "p1" });
      expect(mentionJobs().map((j) => j.payload.recipientId)).toEqual(["author"]);
    });

    it("mentions nobody in a private review", async () => {
      mocks.getReviewById.mockResolvedValue({ ...review({ userId: "viewer", isPrivate: true }), game: { title: "Hades" } });
      await post({ body: "hi @alice" });
      expect(mocks.resolveMentions).toHaveBeenCalledWith(expect.objectContaining({ visible: false }));
    });

    it("never fails the comment if looking up mentions breaks", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.resolveMentions.mockRejectedValue(new Error("db down"));
      const res = await post({ body: "hi @alice" });
      expect(res.status).toBe(201);
      expect(mocks.commentCreate.mock.calls[0][0].data.mentions).toBeUndefined();
    });

    it("never fails the comment if a mention notification cannot be queued", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.resolveMentions.mockResolvedValue([alice]);
      mocks.enqueueJob.mockImplementation(async (job: { payload: { type: string } }) => {
        if (job.payload.type === "MENTIONED") throw new Error("queue down");
      });
      expect((await post({ body: "hi @alice" })).status).toBe(201);
    });

    it("sends nothing about mentions for a refused comment", async () => {
      mocks.guardContent.mockResolvedValue({ ok: false, rule: "repeat", message: "You already posted this recently." });
      await post({ body: "hi @alice" });
      expect(mocks.resolveMentions).not.toHaveBeenCalled();
      expect(mocks.enqueueJob).not.toHaveBeenCalled();
    });
  });

  describe("spoiler tag", () => {
    it("saves a comment tagged as a spoiler", async () => {
      await post({ body: "the twist is wild", hasSpoilers: true });
      expect(mocks.commentCreate.mock.calls[0][0].data).toMatchObject({ body: "the twist is wild", hasSpoilers: true });
    });

    it("defaults to not a spoiler", async () => {
      await post({ body: "nice take" });
      expect(mocks.commentCreate.mock.calls[0][0].data.hasSpoilers).toBe(false);
    });

    it("returns the tag in the response", async () => {
      mocks.commentCreate.mockResolvedValue(created({ hasSpoilers: true }));
      const res = await post({ body: "the twist is wild", hasSpoilers: true });
      expect((await res.json()).data.hasSpoilers).toBe(true);
    });

    it.each([["true"], [1], [null]])("rejects %j with a 422 and saves nothing", async (value) => {
      const res = await post({ body: "hi", hasSpoilers: value });
      expect(res.status).toBe(422);
      expect(mocks.commentCreate).not.toHaveBeenCalled();
    });

    it("works the same for replies", async () => {
      mocks.getCommentContext.mockResolvedValue({ id: "p1", userId: "author", reviewId: "r1", parentId: null, deletedAt: null });
      await post({ body: "agreed, wow", parentId: "p1", hasSpoilers: true });
      expect(mocks.commentCreate.mock.calls[0][0].data).toMatchObject({ parentId: "p1", hasSpoilers: true });
    });
  });

  describe("anti-spam content check", () => {
    it("refuses text the check rejects: 422 with the reason, nothing saved, nobody notified", async () => {
      mocks.guardContent.mockResolvedValue({
        ok: false,
        rule: "too_many_links",
        message: "There are too many links in this post. Remove some and try again.",
      });

      const res = await post({ body: "spam https://a.com https://b.com https://c.com" });

      expect(res.status).toBe(422);
      expect((await res.json()).error).toMatch(/too many links/);
      expect(mocks.commentCreate).not.toHaveBeenCalled();
      expect(mocks.enqueueJob).not.toHaveBeenCalled();
    });

    it("checks the signed-in user's text as a comment", async () => {
      await post({ body: "nice take" });
      expect(mocks.guardContent).toHaveBeenCalledWith({ userId: "viewer", kind: "comment", text: "nice take" });
    });

    it("keeps the reservation when the comment is saved", async () => {
      await post({ body: "nice take" });
      expect(mocks.release).not.toHaveBeenCalled();
    });

    it("frees the reservation if saving fails, so a retry is not called a repeat", async () => {
      mocks.commentCreate.mockRejectedValue(new Error("db down"));
      await expect(post({ body: "nice take" })).rejects.toThrow("db down");
      expect(mocks.release).toHaveBeenCalledTimes(1);
    });

    it("does not run the check for a request that is already refused (blocked, missing review)", async () => {
      mocks.getReviewById.mockResolvedValue(null);
      await post({ body: "nice take" });
      expect(mocks.guardContent).not.toHaveBeenCalled();
    });
  });

  it("is a 404 when comments are switched off", async () => {
    mocks.commentsEnabled.mockReturnValue(false);

    expect((await post({ body: "hi" })).status).toBe(404);
    expect(mocks.commentCreate).not.toHaveBeenCalled();
  });

  it("requires sign-in", async () => {
    mocks.getSessionUser.mockResolvedValue(null);

    expect((await post({ body: "hi" })).status).toBe(401);
    expect(mocks.commentCreate).not.toHaveBeenCalled();
  });

  it("applies both the general write limit and the hourly comment cap to this user", async () => {
    await post({ body: "hi" });

    const keys = mocks.withRateLimit.mock.calls.map((c) => [c[1], c[2]]);
    expect(keys).toContainEqual(["writes", "viewer"]);
    expect(keys).toContainEqual(["comments", "viewer"]);
  });

  it("returns the limiter's response when the user is over the cap", async () => {
    const tooMany = new Response("slow down", { status: 429 });
    mocks.withRateLimit.mockResolvedValue(tooMany);

    expect(await post({ body: "hi" })).toBe(tooMany);
    expect(mocks.commentCreate).not.toHaveBeenCalled();
  });

  it.each([
    ["is missing", null],
    ["was deleted", { ...review({ deletedAt: new Date() }), game: { title: "Hades" } }],
    ["is private to someone else", { ...review({ isPrivate: true }), game: { title: "Hades" } }],
  ])("is a 404 when the review %s", async (_label, found) => {
    mocks.getReviewById.mockResolvedValue(found);

    expect((await post({ body: "hi" })).status).toBe(404);
    expect(mocks.commentCreate).not.toHaveBeenCalled();
  });

  it("rejects an unreadable body with 400", async () => {
    expect((await post(null, "garbage")).status).toBe(400);
  });

  it.each([[{}], [{ body: "" }], [{ body: "   " }], [{ body: "x".repeat(1001) }], [{ body: 5 }]])(
    "rejects invalid comment text %j with 422",
    async (payload) => {
      expect((await post(payload)).status).toBe(422);
      expect(mocks.commentCreate).not.toHaveBeenCalled();
    }
  );

  it("rejects a non-string parentId with 422", async () => {
    expect((await post({ body: "hi", parentId: 5 })).status).toBe(422);
  });

  it("creates a trimmed top-level comment and returns it as the API shape (201)", async () => {
    const res = await post({ body: "  nice take  " });

    expect(res.status).toBe(201);
    expect(mocks.commentCreate.mock.calls[0][0].data).toEqual({
      userId: "viewer",
      reviewId: "r1",
      body: "nice take",
      hasSpoilers: false,
      parentId: null,
    });
    const json = await res.json();
    expect(json.data).toMatchObject({
      id: "new1",
      body: "nice take",
      isDeleted: false,
      score: 0,
      myVote: 0,
      isMine: true,
      replyCount: 0,
      author: { username: "viewer", displayName: "Viewer V" },
    });
    expect(json.data).not.toHaveProperty("userId");
  });

  it("notifies the review author about a top-level comment", async () => {
    await post({ body: "nice take" });

    expect(mocks.enqueueJob).toHaveBeenCalledTimes(1);
    expect(mocks.enqueueJob.mock.calls[0][0]).toMatchObject({
      type: "send-notification",
      payload: {
        recipientId: "author",
        type: "REVIEW_COMMENTED",
        actorId: "viewer",
        actorName: "Viewer V",
        linkUrl: "/reviews/r1#comment-new1",
      },
    });
  });

  it("does not notify anyone when the review author comments on their own review", async () => {
    mocks.getSessionUser.mockResolvedValue({ id: "author" });
    mocks.commentCreate.mockResolvedValue(created({ userId: "author" }));

    await post({ body: "thanks all" });

    expect(mocks.enqueueJob).not.toHaveBeenCalled();
  });

  describe("replies", () => {
    const parentRow = (over: Record<string, unknown> = {}) => ({
      id: "p1",
      userId: "parent-author",
      reviewId: "r1",
      parentId: null,
      deletedAt: null,
      ...over,
    });

    it("attaches a reply to its top-level comment and notifies only the replied-to author", async () => {
      mocks.getCommentContext.mockResolvedValue(parentRow());
      mocks.commentCreate.mockResolvedValue(created({ parentId: "p1" }));

      const res = await post({ body: "agreed", parentId: "p1" });

      expect(res.status).toBe(201);
      expect(mocks.commentCreate.mock.calls[0][0].data.parentId).toBe("p1");
      expect(mocks.enqueueJob).toHaveBeenCalledTimes(1);
      expect(mocks.enqueueJob.mock.calls[0][0].payload).toMatchObject({
        recipientId: "parent-author",
        type: "COMMENT_REPLIED",
        actorId: "viewer",
      });
    });

    it("keeps threads one level deep: a reply to a reply attaches to the top-level comment", async () => {
      mocks.getCommentContext.mockResolvedValue(parentRow({ id: "reply1", parentId: "top1" }));

      await post({ body: "me too", parentId: "reply1" });

      expect(mocks.commentCreate.mock.calls[0][0].data.parentId).toBe("top1");
      // ...but the notification goes to the person actually replied to
      expect(mocks.enqueueJob.mock.calls[0][0].payload.recipientId).toBe("parent-author");
    });

    it("does not notify when replying to your own comment", async () => {
      mocks.getCommentContext.mockResolvedValue(parentRow({ userId: "viewer" }));

      await post({ body: "adding more", parentId: "p1" });

      expect(mocks.enqueueJob).not.toHaveBeenCalled();
    });

    it.each([
      ["does not exist", null],
      ["is on another review", parentRow({ reviewId: "other" })],
      ["was deleted", parentRow({ deletedAt: new Date() })],
    ])("is a 404 when the comment replied to %s", async (_label, parent) => {
      mocks.getCommentContext.mockResolvedValue(parent);

      const res = await post({ body: "agreed", parentId: "p1" });

      expect(res.status).toBe(404);
      expect(mocks.commentCreate).not.toHaveBeenCalled();
    });
  });

  it("is a 404 (same as a missing review) when blocked either way with the review's author", async () => {
    mocks.isBlockedEitherWay.mockResolvedValue(true);

    const res = await post({ body: "hi" });

    expect(res.status).toBe(404);
    expect(mocks.isBlockedEitherWay).toHaveBeenCalledWith("viewer", "author");
    expect(mocks.commentCreate).not.toHaveBeenCalled();
    expect(mocks.enqueueJob).not.toHaveBeenCalled();
  });

  it("is a 404 when replying to a comment whose author is blocked either way", async () => {
    mocks.getCommentContext.mockResolvedValue({
      id: "p1",
      userId: "comment-author",
      reviewId: "review-1",
      parentId: null,
      deletedAt: null,
      review: { userId: "author", isPrivate: false, deletedAt: null },
    });
    mocks.isBlockedEitherWay.mockImplementation(async (_a: string, b: string) => b === "comment-author");

    const res = await post({ body: "hi", parentId: "p1" });

    expect(res.status).toBe(404);
    expect(mocks.commentCreate).not.toHaveBeenCalled();
  });

  it("does not check blocks against yourself when you comment on your own review", async () => {
    mocks.getReviewById.mockResolvedValue({ ...review({ userId: "viewer" }), game: { title: "Hades" } });

    await post({ body: "hi" });

    expect(mocks.isBlockedEitherWay).not.toHaveBeenCalled();
  });

  it("is a 404 when replying to a reply inside a thread started by someone blocked either way", async () => {
    const row = (over: Record<string, unknown>) => ({
      id: "x",
      reviewId: "review-1",
      deletedAt: null,
      review: { userId: "author", isPrivate: false, deletedAt: null },
      ...over,
    });
    mocks.getCommentContext.mockImplementation(async (id: string) =>
      id === "reply-1"
        ? row({ id: "reply-1", userId: "friendly", parentId: "top-1" })
        : row({ id: "top-1", userId: "blocker", parentId: null })
    );
    mocks.isBlockedEitherWay.mockImplementation(async (_a: string, b: string) => b === "blocker");

    const res = await post({ body: "hi", parentId: "reply-1" });

    expect(res.status).toBe(404);
    expect(mocks.commentCreate).not.toHaveBeenCalled();
  });
});

