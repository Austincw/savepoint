import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: {
    gameLog: { groupBy: vi.fn() },
    game: { findMany: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));

import { getTrendingGames } from "./games";

const logged = (gameId: string, players: number) => ({ gameId, _count: { gameId: players } });
const ids = (games: { id: string }[]) => games.map((g) => g.id);

describe("getTrendingGames", () => {
  beforeEach(() => vi.resetAllMocks());

  it("ranks by recent players, keeping all-time order for ties", async () => {
    mocks.prisma.gameLog.groupBy.mockResolvedValue([logged("a", 1), logged("b", 3), logged("c", 1)]);
    // Database returns them in all-time order
    mocks.prisma.game.findMany
      .mockResolvedValueOnce([{ id: "c" }, { id: "a" }, { id: "b" }])
      .mockResolvedValueOnce([]);

    expect(ids(await getTrendingGames(5))).toEqual(["b", "c", "a"]);
  });

  it("fills remaining slots with all-time games, without duplicates", async () => {
    mocks.prisma.gameLog.groupBy.mockResolvedValue([logged("a", 1)]);
    mocks.prisma.game.findMany
      .mockResolvedValueOnce([{ id: "a" }])
      .mockResolvedValueOnce([{ id: "x" }, { id: "y" }]);

    expect(ids(await getTrendingGames(3))).toEqual(["a", "x", "y"]);
    expect(mocks.prisma.game.findMany.mock.calls[1][0]).toMatchObject({
      where: { id: { notIn: ["a"] } },
      take: 2,
    });
  });

  it("skips the all-time query when recent activity fills the list", async () => {
    mocks.prisma.gameLog.groupBy.mockResolvedValue([logged("a", 2), logged("b", 1)]);
    mocks.prisma.game.findMany.mockResolvedValueOnce([{ id: "a" }, { id: "b" }]);

    expect(ids(await getTrendingGames(1))).toEqual(["a"]);
    expect(mocks.prisma.game.findMany).toHaveBeenCalledTimes(1);
  });
});
