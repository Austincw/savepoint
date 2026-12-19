import { beforeEach, describe, expect, it, vi } from "vitest";

// The website actions must run the anti-spam check before saving, refuse with its
// message, and record the text only after a successful save.
const mocks = vi.hoisted(() => ({
  guardReview: vi.fn(),
  rememberReview: vi.fn(),
  guardList: vi.fn(),
  rememberList: vi.fn(),
  guardListUpdate: vi.fn(),
  rememberListUpdate: vi.fn(),
  saveReview: vi.fn(),
  listCreate: vi.fn(),
  listFind: vi.fn(),
  listUpdate: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => ({ user: { id: "u1", username: "me" } })) }));
vi.mock("@/lib/action-guard", () => ({ guardAction: vi.fn(async () => null) }));
vi.mock("@/server/queries/content-guard", () => ({
  guardReview: mocks.guardReview,
  rememberReview: mocks.rememberReview,
  guardList: mocks.guardList,
  rememberList: mocks.rememberList,
  guardListUpdate: mocks.guardListUpdate,
  rememberListUpdate: mocks.rememberListUpdate,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { gameList: { create: mocks.listCreate, findUnique: mocks.listFind, update: mocks.listUpdate } },
}));
vi.mock("@/server/reviews/save-review", () => ({ saveReview: mocks.saveReview, syncReviewRating: vi.fn() }));
vi.mock("@/server/queries/feed", () => ({ recordActivity: vi.fn(), invalidateAuthorFeeds: vi.fn() }));
vi.mock("@/server/queries/safety", () => ({ isBlockedEitherWay: vi.fn() }));
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: vi.fn() }));
vi.mock("@/lib/cache", () => ({ invalidateUser: vi.fn(), invalidateGame: vi.fn(), invalidateFollowerFeeds: vi.fn() }));

import { createReview } from "./post-review";
import { createList, updateList } from "./lists";

const refusal = { ok: false as const, rule: "too_many_links" as const, message: "There are too many links in this post." };
const review = { gameId: "cabcdefghijklmnop", gameSlug: "hades", body: "A great game.", hasSpoilers: false, isPrivate: false };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.guardReview.mockResolvedValue({ ok: true });
  mocks.guardList.mockResolvedValue({ ok: true });
  mocks.guardListUpdate.mockResolvedValue({ ok: true });
  mocks.saveReview.mockResolvedValue({ id: "r1", isNew: true });
  mocks.listCreate.mockResolvedValue({ id: "l1" });
  mocks.listFind.mockResolvedValue({ userId: "u1", title: "Old", description: null, isPublic: true });
  mocks.listUpdate.mockResolvedValue({});
});

describe("createReview", () => {
  it("refuses with the check's message and saves nothing", async () => {
    mocks.guardReview.mockResolvedValue(refusal);
    expect(await createReview(review)).toEqual({ success: false, error: refusal.message });
    expect(mocks.saveReview).not.toHaveBeenCalled();
    expect(mocks.rememberReview).not.toHaveBeenCalled();
  });

  it("checks the right person, game, text and privacy, then remembers the text after saving", async () => {
    await createReview({ ...review, isPrivate: true });
    expect(mocks.guardReview).toHaveBeenCalledWith({ userId: "u1", gameId: review.gameId, body: "A great game.", isPrivate: true });
    expect(mocks.rememberReview).toHaveBeenCalledWith({ userId: "u1", body: "A great game.", isPrivate: true });
    expect(mocks.saveReview.mock.invocationCallOrder[0]).toBeLessThan(mocks.rememberReview.mock.invocationCallOrder[0]);
  });
});

describe("createList", () => {
  const input = { title: "Stealth", description: "My picks", type: "CUSTOM" as const, isPublic: true, isRanked: false };

  it("refuses with the check's message and creates nothing", async () => {
    mocks.guardList.mockResolvedValue(refusal);
    expect(await createList(input)).toEqual({ success: false, error: refusal.message });
    expect(mocks.listCreate).not.toHaveBeenCalled();
    expect(mocks.rememberList).not.toHaveBeenCalled();
  });

  it("checks title, description and visibility, and remembers the text after saving", async () => {
    await createList(input);
    expect(mocks.guardList).toHaveBeenCalledWith({ userId: "u1", title: "Stealth", description: "My picks", isPublic: true });
    expect(mocks.rememberList).toHaveBeenCalledWith({ userId: "u1", title: "Stealth", description: "My picks", isPublic: true });
  });
});

describe("updateList", () => {
  it("checks the edit against the list as it was, and refuses without saving", async () => {
    mocks.guardListUpdate.mockResolvedValue(refusal);
    expect(await updateList("l1", { description: "https://a.com" })).toEqual({ success: false, error: refusal.message });
    expect(mocks.guardListUpdate).toHaveBeenCalledWith(
      "u1",
      { userId: "u1", title: "Old", description: null, isPublic: true },
      { description: "https://a.com" }
    );
    expect(mocks.listUpdate).not.toHaveBeenCalled();
    expect(mocks.rememberListUpdate).not.toHaveBeenCalled();
  });

  it("an edit that changes only the title leaves visibility, type and ranking alone", async () => {
    mocks.listFind.mockResolvedValue({ userId: "u1", title: "Old", description: null, isPublic: false });
    await updateList("l1", { title: "New title" });
    const data = mocks.listUpdate.mock.calls[0][0].data;
    expect(data).toMatchObject({ title: "New title" });
    // undefined values are ignored by the database layer, so these fields are left as they were
    expect(data.isPublic).toBeUndefined();
    expect(data.type).toBeUndefined();
    expect(data.isRanked).toBeUndefined();
    expect(mocks.guardListUpdate.mock.calls[0][2]).toEqual({ title: "New title" });
  });

  it("remembers the new text after a successful edit", async () => {
    await updateList("l1", { title: "New title" });
    expect(mocks.listUpdate).toHaveBeenCalled();
    expect(mocks.rememberListUpdate).toHaveBeenCalled();
  });
});
