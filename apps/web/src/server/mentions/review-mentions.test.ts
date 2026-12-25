import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolve: vi.fn(),
  existing: vi.fn(),
  deleteMany: vi.fn(),
  upsert: vi.fn(),
  userFind: vi.fn(),
  gameFind: vi.fn(),
  enqueue: vi.fn(),
  reserve: vi.fn(),
}));

vi.mock("@/lib/redis", () => ({ redis: { set: mocks.reserve } }));
vi.mock("./resolve", () => ({ resolveMentions: mocks.resolve }));
vi.mock("@/server/jobs/queue", () => ({ enqueueJob: mocks.enqueue }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewMention: { findMany: mocks.existing, deleteMany: mocks.deleteMany, upsert: mocks.upsert },
    user: { findUnique: mocks.userFind },
    game: { findUnique: mocks.gameFind },
  },
}));

import { syncReviewMentions } from "./review-mentions";

const alice = { userId: "u-alice", handle: "alice", username: "alice" };
const bob = { userId: "u-bob", handle: "bob", username: "bob" };
const input = { reviewId: "r1", authorId: "me", gameId: "g1", text: "great, thanks @alice", isPrivate: false };
const notified = () => mocks.enqueue.mock.calls.map((c) => c[0].payload);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.resolve.mockResolvedValue([]);
  mocks.existing.mockResolvedValue([]);
  mocks.deleteMany.mockResolvedValue({ count: 0 });
  mocks.upsert.mockResolvedValue({});
  mocks.userFind.mockResolvedValue({ username: "me", displayName: "Me M", name: null, avatarUrl: null, image: null });
  mocks.gameFind.mockResolvedValue({ title: "Hades" });
  mocks.enqueue.mockResolvedValue(undefined);
  mocks.reserve.mockResolvedValue("OK"); // "OK" = never notified about this review before
});

describe("syncReviewMentions", () => {
  it("saves new mentions and notifies each new person once, linking to the review", async () => {
    mocks.resolve.mockResolvedValue([alice, bob]);
    await syncReviewMentions({ ...input, text: "@alice @bob" });
    expect(mocks.upsert).toHaveBeenCalledTimes(2);
    expect(mocks.upsert.mock.calls[0][0]).toMatchObject({
      where: { reviewId_mentionedUserId: { reviewId: "r1", mentionedUserId: "u-alice" } },
      create: { reviewId: "r1", mentionedUserId: "u-alice", handle: "alice" },
      update: { handle: "alice" },
    });
    expect(notified().map((p) => p.recipientId).sort()).toEqual(["u-alice", "u-bob"]);
    expect(notified()[0]).toMatchObject({
      type: "MENTIONED",
      actorId: "me",
      actorName: "Me M",
      message: "mentioned you in a review of Hades",
      linkUrl: "/reviews/r1",
    });
  });

  it("notifies only people who were not already mentioned in this review", async () => {
    mocks.resolve.mockResolvedValue([alice, bob]);
    mocks.existing.mockResolvedValue([{ mentionedUserId: "u-alice" }]);
    await syncReviewMentions({ ...input, text: "@alice @bob" });
    expect(notified().map((p) => p.recipientId)).toEqual(["u-bob"]);
  });

  it("notifies nobody when an edit leaves the mentions unchanged", async () => {
    mocks.resolve.mockResolvedValue([alice]);
    mocks.existing.mockResolvedValue([{ mentionedUserId: "u-alice" }]);
    await syncReviewMentions(input);
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("removes people who are no longer mentioned", async () => {
    mocks.resolve.mockResolvedValue([alice]);
    mocks.existing.mockResolvedValue([{ mentionedUserId: "u-alice" }, { mentionedUserId: "u-bob" }]);
    await syncReviewMentions(input);
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { reviewId: "r1", mentionedUserId: { notIn: ["u-alice"] } } });
  });

  it("clears every mention when the text no longer mentions anyone, without reading them first", async () => {
    mocks.resolve.mockResolvedValue([]);
    await syncReviewMentions({ ...input, text: "no mentions now" });
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { reviewId: "r1" } });
    expect(mocks.existing).not.toHaveBeenCalled();
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("keeps the handle current when the same person is mentioned under a new name", async () => {
    mocks.resolve.mockResolvedValue([{ userId: "u-alice", handle: "alice_new", username: "alice_new" }]);
    mocks.existing.mockResolvedValue([{ mentionedUserId: "u-alice" }]);
    await syncReviewMentions({ ...input, text: "@alice_new" });
    expect(mocks.upsert.mock.calls[0][0].update).toEqual({ handle: "alice_new" });
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("a private review mentions and notifies nobody, and drops any earlier mentions", async () => {
    await syncReviewMentions({ ...input, isPrivate: true });
    expect(mocks.resolve).toHaveBeenCalledWith(expect.objectContaining({ visible: false }));
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { reviewId: "r1" } });
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("asks the resolver about this author and text", async () => {
    await syncReviewMentions(input);
    expect(mocks.resolve).toHaveBeenCalledWith({ authorId: "me", text: "great, thanks @alice", visible: true });
  });

  it("does not look up the game or the author when nobody new needs a notification", async () => {
    mocks.resolve.mockResolvedValue([alice]);
    mocks.existing.mockResolvedValue([{ mentionedUserId: "u-alice" }]);
    await syncReviewMentions(input);
    expect(mocks.userFind).not.toHaveBeenCalled();
    expect(mocks.gameFind).not.toHaveBeenCalled();
  });

  describe("one notification per person per review, even if the mention is removed and added back", () => {
    it("reserves a long-lived record per review and person before notifying", async () => {
      mocks.resolve.mockResolvedValue([alice]);
      await syncReviewMentions(input);
      const [key, value, options] = mocks.reserve.mock.calls[0];
      expect(key).toBe("mention:notified:review:r1:u-alice");
      expect(value).toBe("1");
      expect(options).toMatchObject({ nx: true });
      expect(options.ex).toBeGreaterThanOrEqual(30 * 24 * 3600);
    });

    it("does not notify again when the record says the person was already notified", async () => {
      mocks.resolve.mockResolvedValue([alice, bob]);
      mocks.reserve.mockImplementation(async (key: string) => (key.endsWith("u-alice") ? null : "OK"));
      await syncReviewMentions({ ...input, text: "@alice @bob" });
      expect(notified().map((p) => p.recipientId)).toEqual(["u-bob"]);
    });

    it("still saves the mention (the link works) even when no notification is sent", async () => {
      mocks.resolve.mockResolvedValue([alice]);
      mocks.reserve.mockResolvedValue(null);
      await syncReviewMentions(input);
      expect(mocks.upsert).toHaveBeenCalledTimes(1);
      expect(mocks.enqueue).not.toHaveBeenCalled();
    });

    it("does not look up the game or author when everyone was already notified", async () => {
      mocks.resolve.mockResolvedValue([alice]);
      mocks.reserve.mockResolvedValue(null);
      await syncReviewMentions(input);
      expect(mocks.userFind).not.toHaveBeenCalled();
    });

    it("falls back to notifying (once per new mention) if the record store is down", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.resolve.mockResolvedValue([alice]);
      mocks.reserve.mockRejectedValue(new Error("redis down"));
      await syncReviewMentions(input);
      expect(notified().map((p) => p.recipientId)).toEqual(["u-alice"]);
    });
  });

  it("never throws if a notification cannot be queued", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.resolve.mockResolvedValue([alice]);
    mocks.enqueue.mockRejectedValue(new Error("queue down"));
    await expect(syncReviewMentions(input)).resolves.toBeUndefined();
  });
});
