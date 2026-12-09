import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  platformAccountFindMany: vi.fn(),
  userAchievementFindMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    platformAccount: { findMany: mocks.platformAccountFindMany },
    userAchievement: { findMany: mocks.userAchievementFindMany },
  },
}));

import { getUserAchievementsPage } from "./platform-accounts";

const userId = "user-1";

function lastWhere() {
  return mocks.userAchievementFindMany.mock.calls[0][0].where;
}

describe("getUserAchievementsPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.userAchievementFindMany.mockResolvedValue([]);
    mocks.platformAccountFindMany.mockResolvedValue([
      { platform: "STEAM" },
      { platform: "XBOX" },
    ]);
  });

  describe("for the owner", () => {
    it("is not restricted by platform visibility or private logs", async () => {
      await getUserAchievementsPage(userId, { viewerIsOwner: true });

      expect(mocks.platformAccountFindMany).not.toHaveBeenCalled();
      expect(lastWhere()).toEqual({ userId });
    });

    it("still applies the platform filter", async () => {
      await getUserAchievementsPage(userId, { viewerIsOwner: true, platform: "PSN" });

      expect(lastWhere()).toEqual({ userId, achievement: { platform: "PSN" } });
    });
  });

  describe("for anyone else (the default)", () => {
    it("only includes platforms the user has made public", async () => {
      await getUserAchievementsPage(userId);

      expect(mocks.platformAccountFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId, isPublic: true } })
      );
      expect(lastWhere().achievement.platform).toEqual({ in: ["STEAM", "XBOX"] });
    });

    it("returns nothing when no platform is public, without querying achievements", async () => {
      mocks.platformAccountFindMany.mockResolvedValue([]);

      const result = await getUserAchievementsPage(userId);

      expect(result).toEqual({ data: [], hasMore: false, nextCursor: undefined });
      expect(mocks.userAchievementFindMany).not.toHaveBeenCalled();
    });

    it("returns nothing when the requested platform is hidden", async () => {
      const result = await getUserAchievementsPage(userId, { platform: "PSN" });

      expect(result.data).toEqual([]);
      expect(mocks.userAchievementFindMany).not.toHaveBeenCalled();
    });

    it("allows the requested platform when it is public", async () => {
      await getUserAchievementsPage(userId, { platform: "STEAM" });

      expect(lastWhere().achievement.platform).toBe("STEAM");
    });

    it("excludes games the user has logged privately", async () => {
      await getUserAchievementsPage(userId);

      expect(lastWhere().achievement.game).toEqual({
        gameLogs: { none: { userId, isPrivate: true } },
      });
    });
  });
});
