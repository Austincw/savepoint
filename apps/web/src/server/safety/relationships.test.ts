import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  blockFind: vi.fn(),
  blockCount: vi.fn(),
  blockUpsert: vi.fn(),
  blockDeleteMany: vi.fn(),
  muteFind: vi.fn(),
  muteCount: vi.fn(),
  muteUpsert: vi.fn(),
  muteDeleteMany: vi.fn(),
  followDeleteMany: vi.fn(),
  transaction: vi.fn(),
  invalidate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    userBlock: { findUnique: mocks.blockFind, count: mocks.blockCount, upsert: mocks.blockUpsert, deleteMany: mocks.blockDeleteMany },
    userMute: { findUnique: mocks.muteFind, count: mocks.muteCount, upsert: mocks.muteUpsert, deleteMany: mocks.muteDeleteMany },
    follow: { deleteMany: mocks.followDeleteMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/lib/cache", () => ({ invalidateFollowerFeeds: mocks.invalidate }));

import { addRelationship, removeRelationship } from "./relationships";

describe("addRelationship", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.blockFind.mockResolvedValue(null);
    mocks.muteFind.mockResolvedValue(null);
    mocks.blockCount.mockResolvedValue(0);
    mocks.muteCount.mockResolvedValue(0);
    mocks.transaction.mockResolvedValue([]);
    mocks.blockUpsert.mockImplementation((a) => ({ op: "blockUpsert", a }));
    mocks.followDeleteMany.mockImplementation((a) => ({ op: "followDelete", a }));
  });

  it("refuses to block yourself", async () => {
    expect(await addRelationship("block", "me", "me")).toMatchObject({ ok: false, status: 422 });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("blocking saves the block and removes follows in both directions, in one transaction", async () => {
    const result = await addRelationship("block", "me", "you");

    expect(result).toEqual({ ok: true });
    const ops = mocks.transaction.mock.calls[0][0] as { op: string; a: Record<string, unknown> }[];
    expect(ops.map((o) => o.op)).toEqual(["blockUpsert", "followDelete"]);
    expect(ops[0].a).toMatchObject({
      where: { blockerId_blockedId: { blockerId: "me", blockedId: "you" } },
      create: { blockerId: "me", blockedId: "you" },
    });
    expect(ops[1].a).toEqual({
      where: {
        OR: [
          { followerId: "me", followingId: "you" },
          { followerId: "you", followingId: "me" },
        ],
      },
    });
  });

  it("clears both people's cached feeds after blocking", async () => {
    await addRelationship("block", "me", "you");

    expect(mocks.invalidate).toHaveBeenCalledWith(["me", "you"]);
  });

  it("muting does not touch follows", async () => {
    mocks.muteUpsert.mockImplementation((a) => ({ op: "muteUpsert", a }));

    await addRelationship("mute", "me", "you");

    const ops = mocks.transaction.mock.calls[0][0] as { op: string }[];
    expect(ops.map((o) => o.op)).toEqual(["muteUpsert"]);
  });

  it("repeating an existing block is fine even at the cap", async () => {
    mocks.blockFind.mockResolvedValue({ blockerId: "me" });
    mocks.blockCount.mockResolvedValue(1000);

    expect(await addRelationship("block", "me", "you")).toEqual({ ok: true });
  });

  it("refuses a new block past the cap", async () => {
    mocks.blockCount.mockResolvedValue(1000);

    expect(await addRelationship("block", "me", "you")).toMatchObject({ ok: false, status: 422 });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});

describe("removeRelationship", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
  });

  it("removes only the caller's own block, and is fine if there is none", async () => {
    mocks.blockDeleteMany.mockResolvedValue({ count: 0 });

    await removeRelationship("block", "me", "you");

    expect(mocks.blockDeleteMany).toHaveBeenCalledWith({ where: { blockerId: "me", blockedId: "you" } });
  });

  it("removes only the caller's own mute", async () => {
    mocks.muteDeleteMany.mockResolvedValue({ count: 1 });

    await removeRelationship("mute", "me", "you");

    expect(mocks.muteDeleteMany).toHaveBeenCalledWith({ where: { muterId: "me", mutedId: "you" } });
  });

  it("clears the caller's cached feed so content comes back", async () => {
    mocks.blockDeleteMany.mockResolvedValue({ count: 1 });

    await removeRelationship("block", "me", "you");

    expect(mocks.invalidate).toHaveBeenCalledWith(["me", "you"]);
  });
});
