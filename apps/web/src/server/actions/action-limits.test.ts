import { beforeEach, describe, expect, it, vi } from "vitest";

// When the rate limit says no, every website action must answer with that refusal
// and touch nothing: no database access, no queued jobs.
const mocks = vi.hoisted(() => ({ guard: vi.fn(), touched: vi.fn() }));

vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => ({ user: { id: "u1" } })) }));
vi.mock("@/lib/action-guard", () => ({ guardAction: mocks.guard }));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy({}, { get: () => new Proxy({}, { get: () => mocks.touched }) }),
}));
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: mocks.touched }));
vi.mock("@/server/queries/feed", () => ({ recordActivity: mocks.touched, invalidateAuthorFeeds: mocks.touched }));
vi.mock("@/server/queries/safety", () => ({ isBlockedEitherWay: mocks.touched }));
vi.mock("@/server/reviews/save-review", () => ({ saveReview: mocks.touched, syncReviewRating: mocks.touched }));
vi.mock("@/lib/cache", () => ({
  invalidateUser: mocks.touched,
  invalidateGame: mocks.touched,
  invalidateFollowerFeeds: mocks.touched,
}));

import { toggleFollow } from "./follow-user";
import { logGame } from "./log-game";
import { createReview, deleteReview, toggleReviewLike } from "./post-review";
import {
  addGameToList,
  createList,
  deleteList,
  removeGameFromList,
  reorderListEntries,
  toggleListLike,
  updateList,
} from "./lists";

const refusal = { success: false as const, error: "You're doing that too fast. Please wait a moment and try again." };

// [name, call, kind of guard expected]
const calls: Array<[string, () => Promise<unknown>, "write" | "create"]> = [
  ["toggleFollow", () => toggleFollow("u2"), "write"],
  ["logGame", () => logGame({} as never), "write"],
  ["createReview", () => createReview({} as never), "create"],
  ["deleteReview", () => deleteReview("r1"), "write"],
  ["toggleReviewLike", () => toggleReviewLike("r1"), "write"],
  ["createList", () => createList({} as never), "create"],
  ["updateList", () => updateList("l1", {} as never), "write"],
  ["deleteList", () => deleteList("l1"), "write"],
  ["addGameToList", () => addGameToList("l1", "g1" as never), "write"],
  ["removeGameFromList", () => removeGameFromList("l1", "g1"), "write"],
  ["toggleListLike", () => toggleListLike("l1"), "write"],
  ["reorderListEntries", () => reorderListEntries("l1", [] as never), "write"],
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.guard.mockResolvedValue(refusal);
});

describe("website actions respect the rate limit", () => {
  it.each(calls)("%s refuses and saves nothing when rate limited", async (_name, call, kind) => {
    const result = await call();
    expect(result).toEqual(refusal);
    expect(mocks.touched).not.toHaveBeenCalled();
    expect(mocks.guard).toHaveBeenCalledWith("u1", ...(kind === "create" ? ["create"] : []));
  });
});
