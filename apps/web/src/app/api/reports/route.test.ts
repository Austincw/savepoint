import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  limit: vi.fn(),
  resolve: vi.fn(),
  upsert: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSessionUser: mocks.session }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: mocks.limit }));
vi.mock("@/server/safety/reports", () => ({ resolveReportTarget: mocks.resolve }));
vi.mock("@/lib/prisma", () => ({ prisma: { report: { upsert: mocks.upsert, updateMany: mocks.updateMany } } }));

import { POST } from "./route";

const post = (body: unknown) => POST({ json: async () => body } as unknown as NextRequest);
const valid = { targetType: "COMMENT", targetId: "c1", reason: "SPAM", details: "  buy now  " };

describe("POST /api/reports", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.session.mockResolvedValue({ id: "viewer" });
    mocks.limit.mockResolvedValue(null);
    mocks.resolve.mockResolvedValue({ ok: true, targetUserId: "spammer", snapshot: { body: "buy" } });
    mocks.upsert.mockResolvedValue({});
    mocks.updateMany.mockResolvedValue({ count: 0 });
  });

  it("requires sign-in", async () => {
    mocks.session.mockResolvedValue(null);

    expect((await post(valid)).status).toBe(401);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("uses the daily reports limit for this user", async () => {
    mocks.limit.mockResolvedValue(new Response("slow", { status: 429 }));

    const res = await post(valid);

    expect(res.status).toBe(429);
    expect(mocks.limit.mock.calls[0].slice(1)).toEqual(["reports", "viewer"]);
  });

  it("rejects bad JSON with 400 and invalid reports with 422", async () => {
    expect((await POST({ json: async () => { throw new Error("x"); } } as unknown as NextRequest)).status).toBe(400);
    expect((await post({ ...valid, reason: "RUDE" })).status).toBe(422);
    expect(mocks.resolve).not.toHaveBeenCalled();
  });

  it("passes on the target check's refusal", async () => {
    mocks.resolve.mockResolvedValue({ ok: false, status: 404, error: "Comment not found." });

    const res = await post(valid);

    expect(res.status).toBe(404);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("stores one open report for this reporter and item, with the snapshot", async () => {
    const res = await post(valid);

    expect(res.status).toBe(201);
    expect(mocks.upsert).toHaveBeenCalledWith({
      where: { reporterId_targetType_targetId: { reporterId: "viewer", targetType: "COMMENT", targetId: "c1" } },
      create: {
        reporterId: "viewer",
        targetType: "COMMENT",
        targetId: "c1",
        targetUserId: "spammer",
        reason: "SPAM",
        details: "buy now",
        snapshot: { body: "buy" },
      },
      update: {},
    });
  });

  it("answers the same when the same item is reported again (no probing, no duplicate)", async () => {
    const first = await post(valid);
    const second = await post(valid);

    expect(second.status).toBe(first.status);
    expect(await second.json()).toEqual(await first.json());
  });

  it("ignores a status or reporter in the body", async () => {
    await post({ ...valid, status: "HANDLED", reporterId: "other" });

    const args = mocks.upsert.mock.calls[0][0];
    expect(args.create.reporterId).toBe("viewer");
    expect(args.create).not.toHaveProperty("status");
  });

  it("reopens a closed report with fresh details instead of ignoring the new one", async () => {
    mocks.updateMany.mockResolvedValue({ count: 1 });

    const res = await post(valid);

    expect(res.status).toBe(201);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: {
        reporterId: "viewer",
        targetType: "COMMENT",
        targetId: "c1",
        status: { not: "OPEN" },
      },
      data: expect.objectContaining({
        status: "OPEN",
        handledAt: null,
        reason: "SPAM",
        details: "buy now",
        snapshot: { body: "buy" },
        targetUserId: "spammer",
        createdAt: expect.any(Date),
      }),
    });
  });

  it("answers identically whether it reopened a closed report, found an open one, or made a new one", async () => {
    const fresh = await post(valid);
    mocks.updateMany.mockResolvedValue({ count: 1 });
    const reopened = await post(valid);

    expect(reopened.status).toBe(fresh.status);
    expect(await reopened.json()).toEqual(await fresh.json());
  });
});

