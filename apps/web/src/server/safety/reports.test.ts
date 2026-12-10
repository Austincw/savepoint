import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  comment: vi.fn(),
  review: vi.fn(),
  user: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    comment: { findUnique: mocks.comment },
    review: { findUnique: mocks.review },
    user: { findUnique: mocks.user },
  },
}));

import { resolveReportTarget } from "./reports";

const publicReview = { userId: "author", isPrivate: false, deletedAt: null };

describe("resolveReportTarget", () => {
  beforeEach(() => Object.values(mocks).forEach((m) => m.mockReset()));

  describe("comments", () => {
    const row = (over = {}) => ({
      id: "c1",
      body: "buy cheap stuff",
      userId: "spammer",
      reviewId: "r1",
      deletedAt: null,
      review: publicReview,
      ...over,
    });

    it("snapshots the text and records who wrote it", async () => {
      mocks.comment.mockResolvedValue(row());

      expect(await resolveReportTarget("COMMENT", "c1", "viewer")).toEqual({
        ok: true,
        targetUserId: "spammer",
        snapshot: { body: "buy cheap stuff", reviewId: "r1" },
      });
    });

    it("404s for a missing, deleted, or unviewable comment (no hint which)", async () => {
      mocks.comment.mockResolvedValue(null);
      expect(await resolveReportTarget("COMMENT", "x", "viewer")).toMatchObject({ ok: false, status: 404 });

      mocks.comment.mockResolvedValue(row({ deletedAt: new Date() }));
      expect(await resolveReportTarget("COMMENT", "c1", "viewer")).toMatchObject({ ok: false, status: 404 });

      mocks.comment.mockResolvedValue(row({ review: { ...publicReview, isPrivate: true } }));
      expect(await resolveReportTarget("COMMENT", "c1", "viewer")).toMatchObject({ ok: false, status: 404 });
    });

    it("refuses to report your own comment", async () => {
      mocks.comment.mockResolvedValue(row({ userId: "viewer" }));

      expect(await resolveReportTarget("COMMENT", "c1", "viewer")).toMatchObject({ ok: false, status: 422 });
    });
  });

  describe("reviews", () => {
    const row = (over = {}) => ({
      id: "r1",
      userId: "author",
      body: "spoilers inside",
      rating: 4,
      isPrivate: false,
      deletedAt: null,
      game: { title: "Hades" },
      ...over,
    });

    it("snapshots the review text and game", async () => {
      mocks.review.mockResolvedValue(row());

      expect(await resolveReportTarget("REVIEW", "r1", "viewer")).toEqual({
        ok: true,
        targetUserId: "author",
        snapshot: { body: "spoilers inside", rating: 4, game: "Hades" },
      });
    });

    it("404s for a private review of someone else, 422 for your own", async () => {
      mocks.review.mockResolvedValue(row({ isPrivate: true }));
      expect(await resolveReportTarget("REVIEW", "r1", "viewer")).toMatchObject({ ok: false, status: 404 });

      mocks.review.mockResolvedValue(row({ userId: "viewer" }));
      expect(await resolveReportTarget("REVIEW", "r1", "viewer")).toMatchObject({ ok: false, status: 422 });
    });
  });

  describe("users", () => {
    it("snapshots the profile names", async () => {
      mocks.user.mockResolvedValue({ id: "u2", username: "troll", displayName: "Troll" });

      expect(await resolveReportTarget("USER", "u2", "viewer")).toEqual({
        ok: true,
        targetUserId: "u2",
        snapshot: { username: "troll", displayName: "Troll" },
      });
    });

    it("404s for an unknown user and 422 for yourself", async () => {
      mocks.user.mockResolvedValue(null);
      expect(await resolveReportTarget("USER", "nope", "viewer")).toMatchObject({ ok: false, status: 404 });

      mocks.user.mockResolvedValue({ id: "viewer", username: "me", displayName: null });
      expect(await resolveReportTarget("USER", "viewer", "viewer")).toMatchObject({ ok: false, status: 422 });
    });
  });
});
