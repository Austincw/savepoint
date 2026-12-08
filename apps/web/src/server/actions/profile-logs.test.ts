import { beforeEach, describe, expect, it, vi } from "vitest";
import { encodeCursor } from "@/lib/pagination";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), getUserGameLogs: vi.fn() }));

vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/server/queries/users", () => ({
  getUserGameLogs: mocks.getUserGameLogs,
  PROFILE_LOGS_PAGE_SIZE: 24,
}));

import { loadProfileLogs } from "./profile-logs";

const owner = "cmm712a0p000mc1sb9cf4cxsz";
const input = { userId: owner, cursor: encodeCursor(new Date()) };

describe("loadProfileLogs", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getUserGameLogs.mockResolvedValue([]);
  });

  it.each([
    ["the owner", { user: { id: owner } }, true],
    ["another user", { user: { id: "someone-else" } }, false],
    ["a signed-out visitor", null, false],
  ])("includes private logs only for the owner: %s", async (_label, session, expected) => {
    mocks.auth.mockResolvedValue(session);

    await loadProfileLogs(input);

    expect(mocks.getUserGameLogs.mock.calls[0][1].includePrivate).toBe(expected);
  });
});
