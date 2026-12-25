import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  blockMany: vi.fn(),
  blockFirst: vi.fn(),
  muteMany: vi.fn(),
  muteFirst: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    userBlock: { findMany: mocks.blockMany, findFirst: mocks.blockFirst },
    userMute: { findMany: mocks.muteMany, findFirst: mocks.muteFirst },
  },
}));

import {
  getBlockedAndMuted,
  getBlockedEitherWayIds,
  getHiddenUserIds,
  getRelationshipState,
  isBlockedEitherWay,
  shouldSuppressNotification,
} from "./safety";

describe("safety queries", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.blockMany.mockResolvedValue([]);
    mocks.muteMany.mockResolvedValue([]);
    mocks.blockFirst.mockResolvedValue(null);
    mocks.muteFirst.mockResolvedValue(null);
  });

  describe("getHiddenUserIds", () => {
    it("returns people I blocked, people who blocked me, and people I muted", async () => {
      mocks.blockMany.mockResolvedValue([
        { blockerId: "me", blockedId: "a" },
        { blockerId: "b", blockedId: "me" },
      ]);
      mocks.muteMany.mockResolvedValue([{ mutedId: "c" }]);

      const ids = await getHiddenUserIds("me");

      expect(ids.sort()).toEqual(["a", "b", "c"]);
      expect(mocks.blockMany).toHaveBeenCalledWith({
        where: { OR: [{ blockerId: "me" }, { blockedId: "me" }] },
        select: { blockerId: true, blockedId: true },
      });
      expect(mocks.muteMany).toHaveBeenCalledWith({
        where: { muterId: "me" },
        select: { mutedId: true },
      });
    });

    it("returns nothing for a signed-out viewer without querying", async () => {
      expect(await getHiddenUserIds(null)).toEqual([]);
      expect(mocks.blockMany).not.toHaveBeenCalled();
    });
  });

  describe("isBlockedEitherWay", () => {
    it("checks both directions", async () => {
      mocks.blockFirst.mockResolvedValue({ blockerId: "b" });

      expect(await isBlockedEitherWay("a", "b")).toBe(true);
      expect(mocks.blockFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { blockerId: "a", blockedId: "b" },
            { blockerId: "b", blockedId: "a" },
          ],
        },
        select: { blockerId: true },
      });
    });

    it("is false when there is no block", async () => {
      expect(await isBlockedEitherWay("a", "b")).toBe(false);
    });
  });

  describe("shouldSuppressNotification", () => {
    it("suppresses when either person blocked the other", async () => {
      mocks.blockFirst.mockResolvedValue({ blockerId: "actor" });

      expect(await shouldSuppressNotification("recipient", "actor")).toBe(true);
    });

    it("suppresses when the recipient muted the actor", async () => {
      mocks.muteFirst.mockResolvedValue({ muterId: "recipient" });

      expect(await shouldSuppressNotification("recipient", "actor")).toBe(true);
      expect(mocks.muteFirst).toHaveBeenCalledWith({
        where: { muterId: "recipient", mutedId: "actor" },
        select: { muterId: true },
      });
    });

    it("does not suppress when the ACTOR muted the recipient (mute is one-way)", async () => {
      // Only the recipient's mutes are consulted; a mute by the actor is not looked up at all
      expect(await shouldSuppressNotification("recipient", "actor")).toBe(false);
      expect(mocks.muteFirst.mock.calls[0][0].where).toEqual({ muterId: "recipient", mutedId: "actor" });
    });
  });

  describe("getBlockedAndMuted", () => {
    it("lists only the user's own blocks and mutes with display info", async () => {
      const user = { id: "a", username: "alice", displayName: "Alice", name: null, avatarUrl: null, image: null };
      mocks.blockMany.mockResolvedValue([{ blocked: user, createdAt: new Date("2026-12-01") }]);
      mocks.muteMany.mockResolvedValue([{ muted: user, createdAt: new Date("2026-12-02") }]);

      const result = await getBlockedAndMuted("me");

      expect(result.blocked[0]).toMatchObject({ id: "a", username: "alice" });
      expect(result.muted[0]).toMatchObject({ id: "a" });
      expect(mocks.blockMany.mock.calls[0][0].where).toEqual({ blockerId: "me" });
      expect(mocks.muteMany.mock.calls[0][0].where).toEqual({ muterId: "me" });
    });
  });

  describe("getRelationshipState", () => {
    it("says whether the viewer blocked or muted this person, and nothing about the reverse", async () => {
      mocks.blockFirst.mockResolvedValue({ blockerId: "me" });
      mocks.muteFirst.mockResolvedValue(null);

      const state = await getRelationshipState("me", "you");

      expect(state).toEqual({ blocked: true, muted: false });
      expect(mocks.blockFirst).toHaveBeenCalledWith({
        where: { blockerId: "me", blockedId: "you" },
        select: { blockerId: true },
      });
      expect(mocks.muteFirst).toHaveBeenCalledWith({
        where: { muterId: "me", mutedId: "you" },
        select: { muterId: true },
      });
    });
  });
});


describe("getBlockedEitherWayIds", () => {
  it("returns the other people, from either direction, in one query", async () => {
    mocks.blockMany.mockResolvedValue([
      { blockerId: "me", blockedId: "bob" },
      { blockerId: "carol", blockedId: "me" },
    ]);
    const result = await getBlockedEitherWayIds("me", ["alice", "bob", "carol"]);
    expect([...result].sort()).toEqual(["bob", "carol"]);
    expect(mocks.blockMany).toHaveBeenCalledTimes(1);
  });

  it("does not query for an empty list", async () => {
    mocks.blockMany.mockClear();
    expect((await getBlockedEitherWayIds("me", [])).size).toBe(0);
    expect(mocks.blockMany).not.toHaveBeenCalled();
  });
});
