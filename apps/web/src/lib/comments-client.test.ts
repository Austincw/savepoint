import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commentsApi, cursorAfter } from "./comments-client";
import { decodeCursor } from "./pagination";

const fetchMock = vi.fn();

function respond(status: number, body: unknown) {
  fetchMock.mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body });
}

describe("commentsApi", () => {
  beforeEach(() => vi.stubGlobal("fetch", fetchMock));
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("lists comments with an encoded cursor", async () => {
    respond(200, { data: [], nextCursor: null });

    const result = await commentsApi.list("r1", "a+b/c");

    expect(result).toEqual({ ok: true, data: { data: [], nextCursor: null } });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/reviews/r1/comments?cursor=a%2Bb%2Fc");
  });

  it("lists replies, and omits the cursor when there is none", async () => {
    respond(200, { data: [], nextCursor: null });

    await commentsApi.replies("c1");

    expect(fetchMock.mock.calls[0][0]).toBe("/api/comments/c1/replies");
  });

  it("sends the spoiler tag only when it is ticked", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ data: {} }), { status: 201 }));
    await commentsApi.create("r1", "twist", undefined, true);
    await commentsApi.create("r1", "plain");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ body: "twist", hasSpoilers: true });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ body: "plain" });
  });

  it("creates a comment with a JSON body, and a reply with its parent", async () => {
    respond(201, { data: { id: "n1" } });

    await commentsApi.create("r1", "hello", "p1");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/reviews/r1/comments");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ body: "hello", parentId: "p1" });
    expect(init.headers["Content-Type"]).toBe("application/json");
  });

  it("deletes and votes with the right methods", async () => {
    respond(200, { success: true });
    await commentsApi.remove("c1");
    expect(fetchMock.mock.calls[0]).toEqual(["/api/comments/c1", expect.objectContaining({ method: "DELETE" })]);

    respond(200, { score: 2, myVote: 1 });
    const vote = await commentsApi.vote("c1", 1);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/comments/c1/vote");
    expect(fetchMock.mock.calls[1][1].method).toBe("PUT");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ value: 1 });
    expect(vote).toEqual({ ok: true, data: { score: 2, myVote: 1 } });
  });

  it("returns the server's error message and status", async () => {
    respond(422, { error: "Comment text is required." });

    expect(await commentsApi.create("r1", "")).toEqual({
      ok: false,
      status: 422,
      error: "Comment text is required.",
    });
  });

  it("falls back to a friendly message when the error body is unusable", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => { throw new Error("html"); } });

    const result = await commentsApi.remove("c1");

    expect(result).toMatchObject({ ok: false, status: 500 });
    expect(result.ok === false && result.error).toMatch(/something went wrong/i);
  });

  it("turns a network failure into a result instead of throwing", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await commentsApi.vote("c1", 1);

    expect(result).toMatchObject({ ok: false, status: 0 });
    expect(result.ok === false && result.error).toMatch(/connection/i);
  });
});

describe("cursorAfter", () => {
  it("produces the same cursor the server decodes back to that date", () => {
    const iso = "2026-12-09T12:34:56.789Z";

    expect(decodeCursor(cursorAfter(iso))?.toISOString()).toBe(iso);
  });

  it("is URL-safe", () => {
    expect(cursorAfter("2026-12-09T12:34:56.789Z")).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
