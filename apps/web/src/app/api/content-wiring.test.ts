import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

// The API routes (used by the mobile app) must run the same anti-spam check.
const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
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

vi.mock("@/lib/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: vi.fn(async () => null) }));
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
  mocks.guardReview.mockResolvedValue({ ok: true });
  mocks.guardList.mockResolvedValue({ ok: true });
  mocks.guardListUpdate.mockResolvedValue({ ok: true });
  mocks.saveReview.mockResolvedValue({ id: "r1", isNew: true });
  mocks.listCreate.mockResolvedValue({ id: "l1" });
  mocks.listFind.mockResolvedValue({ userId: "u1", title: "Old", description: null, isPublic: true });
  mocks.listUpdate.mockResolvedValue({});
});

describe("POST /api/reviews", () => {
  const body = { gameId: "cabcdefghijklmnop", gameSlug: "hades", body: "A great game.", hasSpoilers: false, isPrivate: false };

  it("answers 422 with the reason and saves nothing when the text is refused", async () => {
    mocks.guardReview.mockResolvedValue(refusal);
    const res = await postReview(req(body));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe(refusal.message);
    expect(mocks.saveReview).not.toHaveBeenCalled();
    expect(mocks.rememberReview).not.toHaveBeenCalled();
  });

  it("remembers the text after saving", async () => {
    expect((await postReview(req(body))).status).toBe(201);
    expect(mocks.rememberReview).toHaveBeenCalledWith({ userId: "u1", body: "A great game.", isPrivate: false });
  });
});

describe("POST /api/lists", () => {
  const body = { title: "Stealth", description: "My picks", isPublic: true };

  it("answers 422 and creates nothing when the text is refused", async () => {
    mocks.guardList.mockResolvedValue(refusal);
    const res = await postList(req(body));
    expect(res.status).toBe(422);
    expect(mocks.listCreate).not.toHaveBeenCalled();
    expect(mocks.rememberList).not.toHaveBeenCalled();
  });

  it("remembers the text after saving", async () => {
    expect((await postList(req(body))).status).toBe(201);
    expect(mocks.rememberList).toHaveBeenCalledWith({ userId: "u1", title: "Stealth", description: "My picks", isPublic: true });
  });
});

describe("PATCH /api/lists/[id]", () => {
  const call = (body: unknown) => patchList(req(body), { params: Promise.resolve({ id: "l1" }) });

  it("answers 422 and changes nothing when the edited text is refused", async () => {
    mocks.guardListUpdate.mockResolvedValue(refusal);
    const res = await call({ description: "https://a.com" });
    expect(res.status).toBe(422);
    expect(mocks.listUpdate).not.toHaveBeenCalled();
    expect(mocks.rememberListUpdate).not.toHaveBeenCalled();
  });

  it("remembers the new text after a successful edit", async () => {
    expect((await call({ title: "New title" })).status).toBe(200);
    expect(mocks.rememberListUpdate).toHaveBeenCalled();
  });
});
