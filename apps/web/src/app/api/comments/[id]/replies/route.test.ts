import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getHiddenUserIds: vi.fn(),
  isBlockedEitherWay: vi.fn(),
  getSessionUser: vi.fn(),
  commentsEnabled: vi.fn(),
  getCommentContext: vi.fn(),
  getReplies: vi.fn(),
}));

vi.mock("@/server/queries/safety", () => ({
  getHiddenUserIds: mocks.getHiddenUserIds,
  isBlockedEitherWay: mocks.isBlockedEitherWay,
}));
vi.mock("@/lib/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: async () => null }));
vi.mock("@/lib/feature-flags", () => ({ commentsEnabled: mocks.commentsEnabled }));
vi.mock("@/server/queries/comments", () => ({
  getCommentContext: mocks.getCommentContext,
  getReplies: mocks.getReplies,
}));

import { GET } from "./route";

const request = (query = "") =>
  ({ nextUrl: new URL(`http://localhost/api/comments/c1/replies${query}`) }) as unknown as NextRequest;
const call = (query = "") => GET(request(query), { params: Promise.resolve({ id: "c1" }) });

const context = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  userId: "u1",
  reviewId: "r1",
  parentId: null,
  deletedAt: null,
  review: { userId: "author", isPrivate: false, deletedAt: null },
  ...over,
});

describe("GET /api/comments/[id]/replies", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getHiddenUserIds.mockResolvedValue([]);
    mocks.isBlockedEitherWay.mockResolvedValue(false);
    mocks.commentsEnabled.mockReturnValue(true);
    mocks.getSessionUser.mockResolvedValue(null);
    mocks.getCommentContext.mockResolvedValue(context());
    mocks.getReplies.mockResolvedValue({ data: [], nextCursor: null });
  });

  it("is a 404 when comments are switched off", async () => {
    mocks.commentsEnabled.mockReturnValue(false);

    expect((await call()).status).toBe(404);
    expect(mocks.getCommentContext).not.toHaveBeenCalled();
  });

  it("returns replies for a top-level comment, even a deleted one (the thread stays readable)", async () => {
    mocks.getCommentContext.mockResolvedValue(context({ deletedAt: new Date() }));
    mocks.getReplies.mockResolvedValue({ data: [{ id: "c2" }], nextCursor: null });

    const res = await call();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: [{ id: "c2" }], nextCursor: null });
    expect(mocks.getReplies).toHaveBeenCalledWith("c1", { limit: 20, cursor: null, viewerId: null, excludeUserIds: [] });
  });

  it.each([
    ["does not exist", null],
    ["is itself a reply (threads are one level deep)", context({ parentId: "c0" })],
    ["belongs to a deleted review", context({ review: { userId: "author", isPrivate: false, deletedAt: new Date() } })],
    ["belongs to a private review and the viewer is signed out", context({ review: { userId: "author", isPrivate: true, deletedAt: null } })],
  ])("is a 404 when the comment %s", async (_label, found) => {
    mocks.getCommentContext.mockResolvedValue(found);

    expect((await call()).status).toBe(404);
    expect(mocks.getReplies).not.toHaveBeenCalled();
  });

  it("lets the author of a private review read its replies, but not other users", async () => {
    mocks.getCommentContext.mockResolvedValue(
      context({ review: { userId: "author", isPrivate: true, deletedAt: null } })
    );

    mocks.getSessionUser.mockResolvedValue({ id: "someone" });
    expect((await call()).status).toBe(404);

    mocks.getSessionUser.mockResolvedValue({ id: "author" });
    expect((await call()).status).toBe(200);
  });

  it("rejects a malformed cursor with 400", async () => {
    expect((await call("?cursor=%%%")).status).toBe(400);
  });

  it("hides replies from blocked and muted people", async () => {
    mocks.getSessionUser.mockResolvedValue({ id: "viewer" });
    mocks.getHiddenUserIds.mockResolvedValue(["blocked-1"]);

    await call();

    expect(mocks.getReplies.mock.calls[0][1].excludeUserIds).toEqual(["blocked-1"]);
  });
});

