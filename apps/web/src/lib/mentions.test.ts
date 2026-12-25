import { describe, expect, it } from "vitest";
import { MENTIONS_SELECT, extractHandles, splitMentions, toMentionList } from "./mentions";

describe("extractHandles", () => {
  it.each([
    ["@alice loved this", ["alice"]],
    ["loved this @alice", ["alice"]],
    ["hey (@alice) and \"@bob_99\"!", ["alice", "bob_99"]],
    ["@Alice and @ALICE", ["alice"]], // capitals accepted, one person once
    ["thanks @alice, @bob; @carol.", ["alice", "bob", "carol"]],
    ["@alice's review", ["alice"]],
    ["line one\n@alice\nline three", ["alice"]],
    ["-@alice", ["alice"]],
    ["@bob_", ["bob_"]],
    ["@abc", ["abc"]], // shortest allowed
    ["@aaaaaaaaaaaaaaaaaaaa", ["aaaaaaaaaaaaaaaaaaaa"]], // longest allowed (20)
  ])("finds the handles in %j", (text, expected) => {
    expect(extractHandles(text)).toEqual(expected);
  });

  it.each([
    "email me at someone@example.com",
    "a@b.com",
    "user@@alice",
    "@@alice",
    "@ab", // too short
    "@aaaaaaaaaaaaaaaaaaaaa", // 21 characters: too long, not cut short
    "@",
    "@ alice",
    "@-alice",
    "https://medium.com/@alice",
    "price@5",
    "",
    "no mentions here",
  ])("does not treat %j as a mention", (text) => {
    expect(extractHandles(text)).toEqual([]);
  });

  it("keeps the order of first appearance and mentions each person once", () => {
    expect(extractHandles("@bob @alice @bob @carol @alice")).toEqual(["bob", "alice", "carol"]);
  });

  it("stops looking after the candidate limit so lookups stay small", () => {
    const text = Array.from({ length: 50 }, (_, i) => `@user${String(i).padStart(2, "0")}`).join(" ");
    expect(extractHandles(text)).toHaveLength(20);
    expect(extractHandles(text, 3)).toEqual(["user00", "user01", "user02"]);
  });

  it("is not fooled by a handle followed by a letter from another alphabet", () => {
    expect(extractHandles("@alicé")).toEqual([]); // not a plain username, so not a mention
  });

  it("handles long text without slowing down", () => {
    const text = "@".repeat(5000) + " " + "a".repeat(5000) + " @alice";
    const start = Date.now();
    expect(extractHandles(text)).toEqual(["alice"]);
    expect(Date.now() - start).toBeLessThan(200);
  });
});

describe("splitMentions", () => {
  const alice = { handle: "alice", username: "alice" };
  const join = (parts: ReturnType<typeof splitMentions>) => parts.map((p) => p.text).join("");

  it("returns the whole text as one piece when there are no mentions", () => {
    expect(splitMentions("plain text @alice", [])).toEqual([{ type: "text", text: "plain text @alice" }]);
  });

  it("turns a recognised name into a link piece and keeps the text around it", () => {
    expect(splitMentions("hi @alice, nice!", [alice])).toEqual([
      { type: "text", text: "hi " },
      { type: "mention", text: "@alice", username: "alice" },
      { type: "text", text: ", nice!" },
    ]);
  });

  it("leaves names that were not recognised when posting as plain text", () => {
    const parts = splitMentions("@alice and @ghost", [alice]);
    expect(parts.filter((p) => p.type === "mention")).toHaveLength(1);
    expect(join(parts)).toBe("@alice and @ghost");
  });

  it("matches names whatever capitals were typed", () => {
    const parts = splitMentions("hi @ALICE", [alice]);
    expect(parts[1]).toEqual({ type: "mention", text: "@alice", username: "alice" });
  });

  it("links every occurrence of a mentioned person", () => {
    const parts = splitMentions("@alice and again @alice", [alice]);
    expect(parts.filter((p) => p.type === "mention")).toHaveLength(2);
  });

  it("shows and links the person's CURRENT username after a rename", () => {
    const parts = splitMentions("hi @alice", [{ handle: "alice", username: "alice_new" }]);
    expect(parts[1]).toEqual({ type: "mention", text: "@alice_new", username: "alice_new" });
  });

  it("keeps line breaks and spacing exactly", () => {
    const text = "line one\n\n  @alice\tend";
    expect(join(splitMentions(text, [alice]))).toBe(text);
  });

  it("never treats markup as anything but text", () => {
    const text = "<script>alert(1)</script> @alice <b>x</b>";
    const parts = splitMentions(text, [alice]);
    expect(join(parts)).toBe(text);
    expect(parts.every((p) => p.type === "text" || p.text === "@alice")).toBe(true);
  });

  it("does not link email-like or URL-like text", () => {
    const parts = splitMentions("a@alice.com and https://x.com/@alice", [alice]);
    expect(parts).toEqual([{ type: "text", text: "a@alice.com and https://x.com/@alice" }]);
  });
});

describe("toMentionList", () => {
  const row = (handle: string, username: string | null) => ({ handle, mentionedUser: { username } });

  it("gives the handle as typed and the person's current username", () => {
    expect(toMentionList([row("alice", "alice_new")])).toEqual([{ handle: "alice", username: "alice_new" }]);
  });
  it("leaves out people without a username, and copes with no rows", () => {
    expect(toMentionList([row("ghost", null)])).toEqual([]);
    expect(toMentionList(undefined)).toEqual([]);
  });
  it("never carries the person's id", () => {
    expect(JSON.stringify(toMentionList([row("bob", "bob")]))).not.toContain("mentionedUserId");
  });
  it("asks the database for just the handle and the username", () => {
    expect(MENTIONS_SELECT).toEqual({ mentions: { select: { handle: true, mentionedUser: { select: { username: true } } } } });
  });
});
