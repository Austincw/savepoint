import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  limit: vi.fn(),
  findUser: vi.fn(),
  add: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSessionUser: mocks.session }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: mocks.limit }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUser } } }));
vi.mock("./relationships", () => ({ addRelationship: mocks.add, removeRelationship: mocks.remove }));

import { relationshipHandlers } from "./relationship-handlers";

const ctx = (username = "bob") => ({ params: Promise.resolve({ username }) });
const req = {} as NextRequest;

describe.each(["block", "mute"] as const)("%s handlers", (kind) => {
  const { PUT, DELETE } = relationshipHandlers(kind);
  const flag = kind === "block" ? "blocked" : "muted";

  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.session.mockResolvedValue({ id: "me" });
    mocks.limit.mockResolvedValue(null);
    mocks.findUser.mockResolvedValue({ id: "bob-id" });
    mocks.add.mockResolvedValue({ ok: true });
  });

  it("requires sign-in", async () => {
    mocks.session.mockResolvedValue(null);

    expect((await PUT(req, ctx())).status).toBe(401);
    expect((await DELETE(req, ctx())).status).toBe(401);
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it("returns the rate limiter's response", async () => {
    mocks.limit.mockResolvedValue(new Response("slow", { status: 429 }));

    expect((await PUT(req, ctx())).status).toBe(429);
  });

  it("404s for an unknown username", async () => {
    mocks.findUser.mockResolvedValue(null);

    expect((await PUT(req, ctx("nobody"))).status).toBe(404);
    expect((await DELETE(req, ctx("nobody"))).status).toBe(404);
  });

  it("PUT applies it for the signed-in user and answers with the new state", async () => {
    const res = await PUT(req, ctx());

    expect(mocks.add).toHaveBeenCalledWith(kind, "me", "bob-id");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ [flag]: true });
  });

  it("PUT passes on the service's refusal (self, cap)", async () => {
    mocks.add.mockResolvedValue({ ok: false, status: 422, error: "You can't do that." });

    const res = await PUT(req, ctx());

    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "You can't do that." });
  });

  it("DELETE undoes it and answers with the new state", async () => {
    const res = await DELETE(req, ctx());

    expect(mocks.remove).toHaveBeenCalledWith(kind, "me", "bob-id");
    expect(await res.json()).toEqual({ [flag]: false });
  });
});
