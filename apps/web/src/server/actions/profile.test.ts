import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: { gameLog: { findMany: vi.fn() }, user: { delete: vi.fn() } },
  refresh: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/server/igdb/sync", () => ({ refreshGameRatingStats: mocks.refresh }));

import { deleteAccount } from "./profile";

describe("deleteAccount", () => {
  it("recalculates rated games with the shared public-only calculation", async () => {
    mocks.prisma.gameLog.findMany.mockResolvedValue([{ gameId: "g1" }, { gameId: "g2" }]);

    expect((await deleteAccount()).success).toBe(true);
    expect(mocks.refresh.mock.calls.map((call) => call[0])).toEqual(["g1", "g2"]);
  });
});
