import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  getIgdbGameBySlug: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { game: { findUnique: mocks.findUnique } } }));
vi.mock("@/lib/igdb", () => ({
  getIgdbGameBySlug: mocks.getIgdbGameBySlug,
  searchIgdbGames: vi.fn(),
}));

import { getOrSyncGame } from "./sync";

const DAY = 24 * 60 * 60 * 1000;
const game = (ageDays: number) => ({
  id: "g1",
  slug: "hades--1",
  title: "Hades",
  igdbFetchedAt: new Date(Date.now() - ageDays * DAY),
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getOrSyncGame", () => {
  it("returns a fresh cached game without calling IGDB", async () => {
    const fresh = game(1);
    mocks.findUnique.mockResolvedValue(fresh);
    await expect(getOrSyncGame("hades--1")).resolves.toBe(fresh);
    expect(mocks.getIgdbGameBySlug).not.toHaveBeenCalled();
  });

  it("serves the stale copy when IGDB is unavailable", async () => {
    const stale = game(30);
    mocks.findUnique.mockResolvedValue(stale);
    mocks.getIgdbGameBySlug.mockRejectedValue(new Error("Failed to fetch IGDB token: 400"));
    await expect(getOrSyncGame("hades--1")).resolves.toBe(stale);
    expect(console.error).toHaveBeenCalled();
  });

  it("surfaces the IGDB error when nothing is cached", async () => {
    mocks.findUnique.mockResolvedValue(null);
    mocks.getIgdbGameBySlug.mockRejectedValue(new Error("Failed to fetch IGDB token: 400"));
    await expect(getOrSyncGame("hades--1")).rejects.toThrow("IGDB token");
  });

  it("keeps the stale copy when IGDB no longer lists the game", async () => {
    const stale = game(30);
    mocks.findUnique.mockResolvedValue(stale);
    mocks.getIgdbGameBySlug.mockResolvedValue(null);
    await expect(getOrSyncGame("hades--1")).resolves.toBe(stale);
  });
});
