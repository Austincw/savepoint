import { describe, expect, it } from "vitest";
import {
  COMMENT_MAX_LENGTH,
  COLLAPSE_SCORE,
  applyVote,
  parseCommentBody,
  parseSpoilerFlag,
  presentComment,
  resolveParent,
  shouldNotifyUpvote,
  toApiComment,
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

describe("toApiComment", () => {
  const user = {
    username: "alice",
    displayName: "Alice A",
    name: "Alice Account",
    avatarUrl: "https://example.com/a.png",
    image: "https://example.com/oauth.png",
  };
  const row = {
    id: "c1",
    body: "hello",
    deletedAt: null as Date | null,
    score: 3,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    userId: "u1",
    user,
  };

  it("maps a live comment, including the viewer's own vote and reply count", () => {
    expect(
      toApiComment({ ...row, votes: [{ value: 1 }], _count: { replies: 2 } })
    ).toEqual({
      id: "c1",
      body: "hello",
      isDeleted: false,
      collapsed: false,
      createdAt: "2026-12-01T10:00:00.000Z",
      score: 3,
      myVote: 1,
      isMine: false,
      replyCount: 2,
      hasSpoilers: false,
      mentions: [],
      author: { username: "alice", displayName: "Alice A", avatarUrl: "https://example.com/a.png" },
    });
  });

  describe("mentions", () => {
    const mention = (handle: string, username: string | null) => ({ handle, mentionedUser: { username } });

    it("lists who was mentioned: the handle as typed and the person's current username", () => {
      const mapped = toApiComment({ ...row, mentions: [mention("alice", "alice_new"), mention("bob", "bob")] });
      expect(mapped.mentions).toEqual([
        { handle: "alice", username: "alice_new" },
        { handle: "bob", username: "bob" },
      ]);
    });

    it("leaves out anyone without a username", () => {
      expect(toApiComment({ ...row, mentions: [mention("ghost", null)] }).mentions).toEqual([]);
    });

    it("shows none for a deleted comment", () => {
      expect(toApiComment({ ...row, deletedAt: new Date(), mentions: [mention("bob", "bob")] }).mentions).toEqual([]);
    });

    it("never leaks the mentioned person's id", () => {
      expect(JSON.stringify(toApiComment({ ...row, mentions: [mention("bob", "bob")] }))).not.toContain("mentionedUserId");
    });
  });

  it("reports the spoiler tag of a live comment", () => {
    expect(toApiComment({ ...row, hasSpoilers: true }).hasSpoilers).toBe(true);
    expect(toApiComment({ ...row, hasSpoilers: false }).hasSpoilers).toBe(false);
  });

  it("treats a missing spoiler field (older rows) as untagged", () => {
    expect(toApiComment(row).hasSpoilers).toBe(false);
  });

  it("never reports a deleted comment as a spoiler (nothing is shown for it anyway)", () => {
    expect(toApiComment({ ...row, hasSpoilers: true, deletedAt: new Date() }).hasSpoilers).toBe(false);
  });

  it("marks the viewer's own comments (and only those) as isMine", () => {
    expect(toApiComment(row, "u1").isMine).toBe(true);
    expect(toApiComment(row, "someone-else").isMine).toBe(false);
    expect(toApiComment(row, null).isMine).toBe(false);
    expect(toApiComment(row).isMine).toBe(false);
  });

  it("never reports a deleted comment as the viewer's own", () => {
    expect(toApiComment({ ...row, deletedAt: new Date() }, "u1").isMine).toBe(false);
  });

  it("passes the viewer down to nested replies", () => {
    const mapped = toApiComment(
      { ...row, replies: [{ ...row, id: "c2", userId: "u2" }, { ...row, id: "c3", userId: "u1" }] },
      "u1"
    );

    expect(mapped.replies?.map((r) => r.isMine)).toEqual([false, true]);
  });

  it("defaults to no vote and no replies, and falls back to name/image for the author", () => {
    const mapped = toApiComment({
      ...row,
      user: { ...user, displayName: null, avatarUrl: null },
    });

    expect(mapped.myVote).toBe(0);
    expect(mapped.replyCount).toBe(0);
    expect(mapped.author).toEqual({
      username: "alice",
      displayName: "Alice Account",
      avatarUrl: "https://example.com/oauth.png",
    });
  });

  it("hides both the body and the author of a deleted comment", () => {
    const mapped = toApiComment({ ...row, deletedAt: new Date() });

    expect(mapped.body).toBeNull();
    expect(mapped.author).toBeNull();
    expect(mapped.isDeleted).toBe(true);
  });

  it("never leaks internal fields such as userId or deletedAt", () => {
    const mapped = toApiComment(row) as unknown as Record<string, unknown>;

    expect(mapped).not.toHaveProperty("userId");
    expect(mapped).not.toHaveProperty("deletedAt");
    expect(mapped).not.toHaveProperty("user");
  });

  it("maps nested replies the same way", () => {
    const mapped = toApiComment({
      ...row,
      _count: { replies: 1 },
      replies: [{ ...row, id: "c2", body: "reply" }],
    });

    expect(mapped.replies?.[0]).toMatchObject({ id: "c2", body: "reply" });
  });
});

describe("parseSpoilerFlag", () => {
  it("defaults to not a spoiler when the field is left out", () => {
    expect(parseSpoilerFlag(undefined)).toEqual({ ok: true, value: false });
  });
  it("accepts true and false", () => {
    expect(parseSpoilerFlag(true)).toEqual({ ok: true, value: true });
    expect(parseSpoilerFlag(false)).toEqual({ ok: true, value: false });
  });
  it.each([["true"], [1], [0], [null], [{}], [[]]])("rejects %j (only real booleans)", (value) => {
    expect(parseSpoilerFlag(value)).toEqual({ ok: false, error: "hasSpoilers must be true or false." });
  });
});
