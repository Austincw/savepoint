import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { encodeCursor } from "@/lib/pagination";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  commentsEnabled: vi.fn(),
  getReviewById: vi.fn(),
  getTopLevelComments: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: async () => null }));
vi.mock("@/lib/feature-flags", () => ({ commentsEnabled: mocks.commentsEnabled }));
vi.mock("@/server/queries/reviews", () => ({ getReviewById: mocks.getReviewById }));
vi.mock("@/server/queries/comments", () => ({ getTopLevelComments: mocks.getTopLevelComments }));

import { GET } from "./route";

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
    mocks.commentsEnabled.mockReturnValue(true);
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
    });
  });

  it("passes the signed-in viewer and a clamped limit through", async () => {
    mocks.getSessionUser.mockResolvedValue({ id: "viewer" });

    await call("?limit=500");

    expect(mocks.getTopLevelComments).toHaveBeenCalledWith("r1", {
      limit: 50,
      cursor: null,
      viewerId: "viewer",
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
