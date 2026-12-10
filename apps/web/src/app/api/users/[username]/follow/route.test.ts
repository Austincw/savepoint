import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  userFind: vi.fn(),
  followFind: vi.fn(),
  followCreate: vi.fn(),
  followDelete: vi.fn(),
  activityCreate: vi.fn(),
  enqueue: vi.fn(),
  blocked: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSessionUser: mocks.session }));
vi.mock("@/lib/ratelimit", () => ({ withRateLimit: async () => null }));
vi.mock("@/lib/cache", () => ({ invalidateUser: vi.fn(), invalidateFollowerFeeds: vi.fn() }));
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: mocks.enqueue }));
vi.mock("@/server/queries/safety", () => ({ isBlockedEitherWay: mocks.blocked }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.userFind },
    follow: { findUnique: mocks.followFind, create: mocks.followCreate, delete: mocks.followDelete },
    activity: { create: mocks.activityCreate },
  },
}));

import { POST } from "./route";

const call = () => POST({} as NextRequest, { params: Promise.resolve({ username: "bob" }) });

describe("POST /api/users/[username]/follow", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ id: "me", username: "me" });
    mocks.userFind.mockResolvedValue({ id: "bob-id", username: "bob" });
    mocks.followFind.mockResolvedValue(null);
    mocks.blocked.mockResolvedValue(false);
  });

  it("follows someone", async () => {
    const res = await call();

    expect(await res.json()).toEqual({ following: true });
    expect(mocks.followCreate).toHaveBeenCalledWith({ data: { followerId: "me", followingId: "bob-id" } });
  });

  it("answers 'user not found' and follows nobody when blocked either way", async () => {
    mocks.blocked.mockResolvedValue(true);

    const res = await call();

    expect(res.status).toBe(404);
    expect(mocks.blocked).toHaveBeenCalledWith("me", "bob-id");
    expect(mocks.followCreate).not.toHaveBeenCalled();
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("still lets you unfollow someone", async () => {
    mocks.followFind.mockResolvedValue({ followerId: "me" });
    mocks.blocked.mockResolvedValue(true);

    const res = await call();

    expect(await res.json()).toEqual({ following: false });
    expect(mocks.followDelete).toHaveBeenCalled();
  });
});
