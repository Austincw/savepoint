import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  limit: vi.fn(),
  findMany: vi.fn(),
  upsert: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSessionUser: mocks.session }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: mocks.limit }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    notificationPreference: { findMany: mocks.findMany, upsert: mocks.upsert },
    $transaction: mocks.transaction,
  },
}));

import { GET, PUT } from "./route";

const put = (body: unknown) =>
  PUT({ json: async () => body } as unknown as NextRequest);
const get = () => GET({} as unknown as NextRequest);

describe("notification preferences API", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.session.mockResolvedValue({ id: "u1" });
    mocks.limit.mockResolvedValue(null);
    mocks.findMany.mockResolvedValue([]);
    mocks.upsert.mockImplementation((args) => args);
    mocks.transaction.mockResolvedValue([]);
  });

  describe("GET", () => {
    it("requires sign-in", async () => {
      mocks.session.mockResolvedValue(null);

      expect((await get()).status).toBe(401);
    });

    it("returns every type with defaults filled in, reading only the caller's rows", async () => {
      mocks.findMany.mockResolvedValue([{ type: "NEW_FOLLOWER", inApp: false, push: true }]);

      const res = await get();
      const body = await res.json();

      expect(mocks.findMany).toHaveBeenCalledWith({
        where: { userId: "u1" },
        select: { type: true, inApp: true, push: true },
      });
      expect(body.data.NEW_FOLLOWER).toEqual({ inApp: false, push: true });
      expect(body.data.REVIEW_LIKED).toEqual({ inApp: true, push: true });
    });
  });

  describe("PUT", () => {
    it("requires sign-in", async () => {
      mocks.session.mockResolvedValue(null);

      expect((await put({ group: "likes", inApp: false })).status).toBe(401);
    });

    it("returns the rate limiter's response when limited", async () => {
      mocks.limit.mockResolvedValue(new Response("slow down", { status: 429 }));

      expect((await put({ group: "likes", inApp: false })).status).toBe(429);
    });

    it("rejects bad JSON with 400", async () => {
      const res = await PUT({ json: async () => { throw new Error("bad"); } } as unknown as NextRequest);

      expect(res.status).toBe(400);
    });

    it.each([
      [{ group: "likes" }],
      [{ group: "nope", inApp: true }],
      [{ type: "ADMIN", inApp: true }],
      [{ inApp: true }],
    ])("rejects an invalid update %j with 422", async (body) => {
      expect((await put(body)).status).toBe(422);
      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("saves a group change as one row per type, for the signed-in user only", async () => {
      mocks.findMany.mockResolvedValue([]);

      const res = await put({ group: "likes", inApp: false, userId: "someone-else" });

      expect(res.status).toBe(200);
      const ops = mocks.transaction.mock.calls[0][0] as { where: unknown; create: unknown; update: unknown }[];
      expect(ops).toHaveLength(3);
      expect(ops[0]).toMatchObject({
        where: { userId_type: { userId: "u1", type: expect.any(String) } },
        create: { userId: "u1", inApp: false, push: true },
        update: { inApp: false },
      });
      // nothing ever targets another user
      for (const op of ops) expect(JSON.stringify(op)).not.toContain("someone-else");
    });

    it("returns the resulting preferences", async () => {
      mocks.findMany.mockResolvedValue([{ type: "MENTIONED", inApp: true, push: false }]);

      const body = await (await put({ type: "MENTIONED", push: false })).json();

      expect(body.data.MENTIONED).toEqual({ inApp: true, push: false });
    });
  });
});
