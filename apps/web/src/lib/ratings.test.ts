import { describe, expect, it } from "vitest";
import { publicRatingChanged } from "./ratings";

const pub = (rating: number | null) => ({ rating, isPrivate: false });
const priv = (rating: number | null) => ({ rating, isPrivate: true });

describe("publicRatingChanged", () => {
  it("is true when a rated private log is made public", () => {
    expect(publicRatingChanged(priv(5), pub(5))).toBe(true);
  });

  it("is true when a rated public log is made private", () => {
    expect(publicRatingChanged(pub(5), priv(5))).toBe(true);
  });

  it("is true for a new, changed or removed public rating", () => {
    expect(publicRatingChanged(null, pub(4))).toBe(true);
    expect(publicRatingChanged(pub(4), pub(5))).toBe(true);
    expect(publicRatingChanged(pub(4), pub(null))).toBe(true);
  });

  it("is false when the public rating is unaffected", () => {
    expect(publicRatingChanged(pub(4), pub(4))).toBe(false);
    expect(publicRatingChanged(null, pub(null))).toBe(false);
    expect(publicRatingChanged(null, priv(5))).toBe(false);
    expect(publicRatingChanged(priv(3), priv(5))).toBe(false);
  });
});
