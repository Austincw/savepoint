import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

// The API routes (used by the mobile app) must run the same anti-spam check.
const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  guardReview: vi.fn(),
  guardList: vi.fn(),
  guardListUpdate: vi.fn(),
  release: vi.fn(),
  syncMentions: vi.fn(),
  saveReview: vi.fn(),
  listCreate: vi.fn(),
  listFind: vi.fn(),
  listUpdate: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: vi.fn(async () => null) }));
vi.mock("@/server/queries/content-guard", () => ({
  guardReview: mocks.guardReview,
  guardList: mocks.guardList,
  guardListUpdate: mocks.guardListUpdate,
  withRelease: async (v: { release: () => Promise<void> }, save: () => Promise<unknown>) => {
    try {
      return await save();
    } catch (e) {
      await v.release();
      throw e;
    }
  },
}));
vi.mock("@/server/mentions/review-mentions", () => ({ syncReviewMentions: mocks.syncMentions }));
vi.mock("@/lib/prisma", () => ({
  prisma: { gameList: { create: mocks.listCreate, findUnique: mocks.listFind, updateMany: mocks.listUpdate } },
}));
vi.mock("@/server/reviews/save-review", () => ({ saveReview: mocks.saveReview }));
vi.mock("@/server/queries/feed", () => ({ recordActivity: vi.fn(), invalidateAuthorFeeds: vi.fn() }));
vi.mock("@/server/queries/lists", () => ({ getPublicLists: vi.fn(), getUserLists: vi.fn() }));
vi.mock("@/lib/cache", () => ({ invalidateUser: vi.fn(), invalidateGame: vi.fn() }));

import { POST as postReview } from "./reviews/route";
import { POST as postList } from "./lists/route";
import { PATCH as patchList } from "./lists/[id]/route";

const req = (body: unknown) => ({ json: async () => body }) as unknown as NextRequest;
const refusal = { ok: false as const, rule: "repeat" as const, message: "You already posted this recently." };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSessionUser.mockResolvedValue({ id: "u1", username: "me" });
  const ok = { ok: true, release: mocks.release };
  mocks.guardReview.mockResolvedValue(ok);
  mocks.guardList.mockResolvedValue(ok);
  mocks.guardListUpdate.mockResolvedValue(ok);
  mocks.saveReview.mockResolvedValue({ id: "r1", isNew: true });
  mocks.listCreate.mockResolvedValue({ id: "l1" });
  mocks.listFind.mockResolvedValue({ userId: "u1", title: "Old", description: null, isPublic: true });
  mocks.listUpdate.mockResolvedValue({ count: 1 });
});

describe("POST /api/reviews", () => {
  const body = { gameId: "cabcdefghijklmnop", gameSlug: "hades", body: "A great game.", hasSpoilers: false, isPrivate: false };

  it("answers 422 with the reason and saves nothing when the text is refused", async () => {
    mocks.guardReview.mockResolvedValue(refusal);
    const res = await postReview(req(body));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe(refusal.message);
    expect(mocks.saveReview).not.toHaveBeenCalled();
  });

  it("keeps the review's mentions in step with its text after saving, and not when refused", async () => {
    await postReview(req(body));
    expect(mocks.syncMentions).toHaveBeenCalledWith({
      reviewId: "r1",
      authorId: "u1",
      gameId: body.gameId,
      text: "A great game.",
      isPrivate: false,
    });
    mocks.syncMentions.mockClear();
    mocks.guardReview.mockResolvedValue(refusal);
    await postReview(req(body));
    expect(mocks.syncMentions).not.toHaveBeenCalled();
  });

  it("keeps the reservation when saved, frees it when saving fails", async () => {
    expect((await postReview(req(body))).status).toBe(201);
    expect(mocks.release).not.toHaveBeenCalled();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.saveReview.mockRejectedValue(new Error("db down"));
    expect((await postReview(req(body))).status).toBe(500);
    expect(mocks.release).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/lists", () => {
  const body = { title: "Stealth", description: "My picks", isPublic: true };

  it("answers 422 and creates nothing when the text is refused", async () => {
    mocks.guardList.mockResolvedValue(refusal);
    const res = await postList(req(body));
    expect(res.status).toBe(422);
    expect(mocks.listCreate).not.toHaveBeenCalled();
  });

  it("keeps the reservation when saved, frees it when saving fails", async () => {
    expect((await postList(req(body))).status).toBe(201);
    expect(mocks.release).not.toHaveBeenCalled();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listCreate.mockRejectedValue(new Error("db down"));
    expect((await postList(req(body))).status).toBe(500);
    expect(mocks.release).toHaveBeenCalledTimes(1);
  });
});

describe("PATCH /api/lists/[id]", () => {
  const call = (body: unknown) => patchList(req(body), { params: Promise.resolve({ id: "l1" }) });

  it("answers 422 and changes nothing when the edited text is refused", async () => {
    mocks.guardListUpdate.mockResolvedValue(refusal);
    const res = await call({ description: "https://a.com" });
    expect(res.status).toBe(422);
    expect(mocks.listUpdate).not.toHaveBeenCalled();
  });

  it("keeps the reservation after a successful edit", async () => {
    expect((await call({ title: "New title" })).status).toBe(200);
    expect(mocks.release).not.toHaveBeenCalled();
  });

  it("writes only if the list is unchanged since it was checked; otherwise 409 and the reservation is freed", async () => {
    mocks.listFind.mockResolvedValue({ userId: "u1", title: "Old", description: "d", isPublic: true });
    mocks.listUpdate.mockResolvedValue({ count: 0 });
    const res = await call({ title: "New title" });
    expect(res.status).toBe(409);
    expect(mocks.listUpdate.mock.calls[0][0].where).toEqual({
      id: "l1",
      userId: "u1",
      title: "Old",
      description: "d",
      isPublic: true,
    });
    expect(mocks.release).toHaveBeenCalledTimes(1);
  });
});
