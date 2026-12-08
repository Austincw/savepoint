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
const game = (id: string, ratingCount = 0) => ({ id, ratingCount, hypes: null, avgRating: null });

// First groupBy is all-time, second is the last 30 days
function setup(total: unknown[], recent: unknown[], games: { id: string }[]) {
  mocks.prisma.gameLog.groupBy.mockResolvedValueOnce(total).mockResolvedValueOnce(recent);
  mocks.prisma.game.findMany.mockImplementation(async ({ where }) =>
    where.id ? games.filter((g) => where.id.in.includes(g.id)) : games
  );
}

const rank = async (limit = 10) => (await getTrendingGames(limit)).map((g) => g.id);

describe("getTrendingGames", () => {
  beforeEach(() => vi.resetAllMocks());

  it("never ranks a newly logged game above one with more players", async () => {
    setup([logged("new", 1), logged("old", 3)], [logged("new", 1)], [game("new"), game("old")]);

    expect(await rank()).toEqual(["old", "new"]);
  });

  it("breaks ties on total players with recent activity", async () => {
    setup(
      [logged("quiet", 2), logged("active", 2)],
      [logged("active", 1)],
      [game("quiet", 2), game("active")]
    );

    expect(await rank()).toEqual(["active", "quiet"]);
  });

  it("falls back to rating count, then applies the limit", async () => {
    setup([], [], [game("a", 1), game("b", 3), game("c", 2)]);

    expect(await rank(2)).toEqual(["b", "c"]);
  });
});
