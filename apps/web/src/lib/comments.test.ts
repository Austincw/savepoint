import { describe, expect, it } from "vitest";
import {
  COMMENT_MAX_LENGTH,
  COLLAPSE_SCORE,
  applyVote,
  parseCommentBody,
  presentComment,
  resolveParent,
  shouldNotifyUpvote,
  visibleTopLevel,
  type VoteValue,
} from "./comments";

describe("parseCommentBody", () => {
  it("trims and accepts a normal comment", () => {
    expect(parseCommentBody("  great review!  ")).toEqual({ ok: true, body: "great review!" });
  });

  it("keeps line breaks inside the text", () => {
    expect(parseCommentBody("line one\n\nline two")).toEqual({
      ok: true,
      body: "line one\n\nline two",
    });
  });

  it.each([["" ], ["   "], ["\n\n\t"], [undefined], [null], [42], [{}]])(
    "rejects empty or non-string input: %j",
    (input) => {
      expect(parseCommentBody(input).ok).toBe(false);
    }
  );

  it("accepts exactly the maximum length and rejects one more", () => {
    expect(parseCommentBody("a".repeat(COMMENT_MAX_LENGTH)).ok).toBe(true);
    expect(parseCommentBody("a".repeat(COMMENT_MAX_LENGTH + 1)).ok).toBe(false);
  });

  it("measures length after trimming", () => {
    expect(parseCommentBody("  " + "a".repeat(COMMENT_MAX_LENGTH) + "  ").ok).toBe(true);
  });
});

describe("resolveParent", () => {
  const top = { id: "c1", reviewId: "r1", parentId: null, deletedAt: null };

  it("is a top-level comment when no parent is requested", () => {
    expect(resolveParent(undefined, null, "r1")).toEqual({ ok: true, parentId: null });
  });

  it("replies to a top-level comment", () => {
    expect(resolveParent("c1", top, "r1")).toEqual({ ok: true, parentId: "c1" });
  });

  it("attaches a reply-to-a-reply to the top-level comment (one level only)", () => {
    const reply = { id: "c2", reviewId: "r1", parentId: "c1", deletedAt: null };
    expect(resolveParent("c2", reply, "r1")).toEqual({ ok: true, parentId: "c1" });
  });

  it.each([
    ["the parent does not exist", null],
    ["the parent is on another review", { ...top, reviewId: "other" }],
    ["the parent was deleted", { ...top, deletedAt: new Date() }],
  ])("refuses when %s", (_label, parent) => {
    const result = resolveParent("c1", parent, "r1");
    expect(result.ok).toBe(false);
  });
});

describe("presentComment", () => {
  const row = {
    id: "c1",
    body: "hello",
    deletedAt: null as Date | null,
    score: 0,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    userId: "u1",
  };

  it("shows the body of a live comment", () => {
    expect(presentComment(row)).toMatchObject({ id: "c1", body: "hello", isDeleted: false, collapsed: false });
  });

  it("hides the body of a deleted comment", () => {
    const shown = presentComment({ ...row, deletedAt: new Date() });
    expect(shown.body).toBeNull();
    expect(shown.isDeleted).toBe(true);
  });

  it("collapses (but does not hide) comments at or below the collapse score", () => {
    expect(presentComment({ ...row, score: COLLAPSE_SCORE }).collapsed).toBe(true);
    expect(presentComment({ ...row, score: COLLAPSE_SCORE + 1 }).collapsed).toBe(false);
    expect(presentComment({ ...row, score: COLLAPSE_SCORE }).body).toBe("hello");
  });

  it("never marks a deleted comment as collapsed", () => {
    expect(presentComment({ ...row, deletedAt: new Date(), score: -50 }).collapsed).toBe(false);
  });
});

describe("visibleTopLevel", () => {
  const live = { id: "a", deletedAt: null, replyCount: 0 };
  const deletedWithReplies = { id: "b", deletedAt: new Date(), replyCount: 2 };
  const deletedAlone = { id: "c", deletedAt: new Date(), replyCount: 0 };

  it("keeps a deleted comment only while it still has replies", () => {
    expect(visibleTopLevel([live, deletedWithReplies, deletedAlone]).map((c) => c.id)).toEqual(["a", "b"]);
  });
});

describe("applyVote", () => {
  const ok = { isOwnComment: false, downvotesEnabled: true };

  it("moves from nothing to an upvote with delta +1", () => {
    expect(applyVote(0, 1, ok)).toEqual({ ok: true, next: 1, delta: 1 });
  });

  it("flips an upvote to a downvote with delta -2", () => {
    expect(applyVote(1, -1, ok)).toEqual({ ok: true, next: -1, delta: -2 });
  });

  it("removes a vote with the opposite delta", () => {
    expect(applyVote(1, 0, ok)).toEqual({ ok: true, next: 0, delta: -1 });
    expect(applyVote(-1, 0, ok)).toEqual({ ok: true, next: 0, delta: 1 });
  });

  it("is a no-op (delta 0) when the vote does not change", () => {
    expect(applyVote(1, 1, ok)).toEqual({ ok: true, next: 1, delta: 0 });
  });

  it("refuses to vote on your own comment", () => {
    const result = applyVote(0, 1, { ...ok, isOwnComment: true });
    expect(result).toMatchObject({ ok: false, status: 403 });
  });

  it("refuses a downvote while downvotes are off, but still allows removing one", () => {
    const off = { ...ok, downvotesEnabled: false };
    expect(applyVote(0, -1, off)).toMatchObject({ ok: false, status: 403 });
    expect(applyVote(-1, 0, off)).toEqual({ ok: true, next: 0, delta: 1 });
  });

  it.each([2, -2, 0.5, "1", null, undefined])("rejects an invalid value: %j", (value) => {
    expect(applyVote(0, value as number, ok)).toMatchObject({ ok: false, status: 422 });
  });

  it("keeps the score equal to the sum of votes over any sequence of changes", () => {
    let current: VoteValue = 0;
    let score = 0;
    const sequence = [1, -1, -1, 0, 1, 0, -1, 1, 1, 0];
    for (const requested of sequence) {
      const result = applyVote(current, requested, ok);
      if (!result.ok) throw new Error("unexpected refusal");
      score += result.delta;
      current = result.next;
      expect(score).toBe(current);
    }
  });
});

describe("shouldNotifyUpvote", () => {
  it("notifies on the first upvote only", () => {
    expect(shouldNotifyUpvote(1, null)).toBe(true);
    expect(shouldNotifyUpvote(1, new Date())).toBe(false);
    expect(shouldNotifyUpvote(0, null)).toBe(false);
    expect(shouldNotifyUpvote(-1, null)).toBe(false);
  });
});
