import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("./prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));

import { loadProfileClaims } from "./auth-claims";

describe("loadProfileClaims", () => {
  beforeEach(() => vi.resetAllMocks());

  it("reads username and displayName from the database, never from the client", async () => {
    mocks.findUnique.mockResolvedValue({ username: "alice", displayName: "Alice A" });

    const claims = await loadProfileClaims("user-1");

    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: { username: true, displayName: true },
    });
    expect(claims).toEqual({ username: "alice", displayName: "Alice A" });
  });

  it("returns nulls when the user has no username yet or does not exist", async () => {
    mocks.findUnique.mockResolvedValue(null);

    expect(await loadProfileClaims("ghost")).toEqual({ username: null, displayName: null });
  });
});
