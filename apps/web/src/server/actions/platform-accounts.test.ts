import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getSteamPlayerSummary: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/steam", () => ({ getSteamPlayerSummary: mocks.getSteamPlayerSummary }));
vi.mock("@/lib/prisma", () => ({ prisma: { platformAccount: { upsert: mocks.upsert } } }));
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: vi.fn() }));
vi.mock("@/lib/psn", () => ({ exchangeNpssoForTokens: vi.fn() }));
vi.mock("@/lib/xbox", () => ({ getXboxProfileByGamertag: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { linkSteamAccount } from "./platform-accounts";

describe("linkSteamAccount input validation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: "user-1" } });
    mocks.getSteamPlayerSummary.mockResolvedValue({ personaname: "tester" });
    mocks.upsert.mockResolvedValue({ id: "acc-1" });
  });

  it.each(["", "abc", "1234", "7656119801234567", "765611980123456789", "../x", "76561198012345678&key=1"])(
    "rejects %j without calling Steam or the database",
    async (bad) => {
      const result = await linkSteamAccount(bad);

      expect(result.success).toBe(false);
      expect(mocks.getSteamPlayerSummary).not.toHaveBeenCalled();
      expect(mocks.upsert).not.toHaveBeenCalled();
    }
  );

  it("accepts a 17-digit Steam ID", async () => {
    const result = await linkSteamAccount("76561198012345678");

    expect(result.success).toBe(true);
    expect(mocks.upsert).toHaveBeenCalled();
  });
});
