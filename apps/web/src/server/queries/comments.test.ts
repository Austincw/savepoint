import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { comment: { findMany: mocks.findMany } } }));

import { getReplies, getTopLevelComments } from "./comments";
import { encodeCursor } from "@/lib/pagination";

const user = { username: "alice", displayName: null, name: "Alice", avatarUrl: null, image: null };
const row = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  body: `body ${id}`,
  deletedAt: null,
  score: 0,
  createdAt: new Date(`2026-12-0${id.slice(1)}T00:00:00Z`),
  userId: "u1",
  user,
  votes: [],
  _count: { replies: 0 },
  replies: [],
  ...over,
});

describe("getTopLevelComments", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findMany.mockResolvedValue([]);
  });

  it("reads top-level comments of one review, newest first, one extra row to detect a next page", async () => {
    await getTopLevelComments("r1", { limit: 10 });

    const args = mocks.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ reviewId: "r1", parentId: null });
    expect(args.orderBy).toEqual({ createdAt: "desc" });
    expect(args.take).toBe(11);
  });

  it("continues after the cursor", async () => {
    const cursorDate = new Date("2026-12-05T00:00:00Z");

    await getTopLevelComments("r1", { limit: 10, cursor: encodeCursor(cursorDate) });

    expect(mocks.findMany.mock.calls[0][0].where.createdAt).toEqual({ lt: cursorDate });
  });

  it("hides authors the caller asked to exclude (hook for blocks)", async () => {
    await getTopLevelComments("r1", { limit: 10, excludeUserIds: ["bad"] });

    const args = mocks.findMany.mock.calls[0][0];
    expect(args.where.userId).toEqual({ notIn: ["bad"] });
    expect(args.include.replies.where.userId).toEqual({ notIn: ["bad"] });
    // mentions come along with the comments and their replies (one query, no extra round trips)
    expect(args.include.mentions).toEqual({ select: { handle: true, mentionedUser: { select: { username: true } } } });
    expect(args.include.replies.include.mentions).toBeDefined();
  });

  it("loads only the viewer's own vote, and none when signed out", async () => {
    await getTopLevelComments("r1", { limit: 10, viewerId: "viewer" });
    expect(mocks.findMany.mock.calls[0][0].include.votes).toEqual({
      where: { userId: "viewer" },
      select: { value: true },
    });

    await getTopLevelComments("r1", { limit: 10 });
    expect(mocks.findMany.mock.calls[1][0].include.votes).toBeUndefined();
  });

  it("only previews live replies, oldest first, three at most", async () => {
    await getTopLevelComments("r1", { limit: 10 });

    const replies = mocks.findMany.mock.calls[0][0].include.replies;
    expect(replies.where.deletedAt).toBeNull();
    expect(replies.orderBy).toEqual({ createdAt: "asc" });
    expect(replies.take).toBe(3);
  });

  it("drops deleted comments with no replies but keeps deleted ones that have replies", async () => {
    mocks.findMany.mockResolvedValue([
      row("c3", { deletedAt: new Date(), _count: { replies: 0 } }),
      row("c2", { deletedAt: new Date(), _count: { replies: 2 } }),
      row("c1"),
    ]);

    const result = await getTopLevelComments("r1", { limit: 10 });

    expect(result.data.map((c) => c.id)).toEqual(["c2", "c1"]);
    expect(result.data[0]).toMatchObject({ body: null, isDeleted: true, author: null });
  });

  it("marks the viewer's own comments", async () => {
    mocks.findMany.mockResolvedValue([row("c2", { userId: "viewer" }), row("c1")]);

    const result = await getTopLevelComments("r1", { limit: 10, viewerId: "viewer" });

    expect(result.data.map((c) => c.isMine)).toEqual([true, false]);
  });

  it("returns a cursor when more comments exist, based on the last returned row", async () => {
    mocks.findMany.mockResolvedValue([row("c3"), row("c2"), row("c1")]); // limit 2 -> 3 rows

    const result = await getTopLevelComments("r1", { limit: 2 });

    expect(result.data.map((c) => c.id)).toEqual(["c3", "c2"]);
    expect(result.nextCursor).toBe(encodeCursor(new Date("2026-12-02T00:00:00Z")));
  });

  it("has no cursor on the last page", async () => {
    mocks.findMany.mockResolvedValue([row("c1")]);

    expect((await getTopLevelComments("r1", { limit: 2 })).nextCursor).toBeNull();
  });
});

describe("getReplies", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findMany.mockResolvedValue([]);
  });

  it("reads live replies of one comment, oldest first, continuing after the cursor", async () => {
    const cursorDate = new Date("2026-12-05T00:00:00Z");

    await getReplies("c1", { limit: 10, cursor: encodeCursor(cursorDate) });

    const args = mocks.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ parentId: "c1", deletedAt: null, createdAt: { gt: cursorDate } });
    expect(args.orderBy).toEqual({ createdAt: "asc" });
    expect(args.take).toBe(11);
  });
});
