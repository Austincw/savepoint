import { describe, expect, it } from "vitest";
import { canViewReview } from "./review-access";

const base = { userId: "author", isPrivate: false, deletedAt: null as Date | null };

describe("canViewReview", () => {
  it.each([
    ["signed-out visitor", null],
    ["another user", "someone"],
    ["the author", "author"],
  ])("lets %s see a public review", (_label, viewer) => {
    expect(canViewReview(base, viewer)).toBe(true);
  });

  it("shows a private review only to its author", () => {
    const review = { ...base, isPrivate: true };

    expect(canViewReview(review, "author")).toBe(true);
    expect(canViewReview(review, "someone")).toBe(false);
    expect(canViewReview(review, null)).toBe(false);
  });

  it("never shows a deleted review, even to its author", () => {
    const review = { ...base, deletedAt: new Date() };

    expect(canViewReview(review, "author")).toBe(false);
    expect(canViewReview(review, "someone")).toBe(false);
    expect(canViewReview(review, null)).toBe(false);
  });
});
