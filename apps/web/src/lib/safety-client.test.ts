import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { safetyApi } from "./safety-client";

const fetchMock = vi.fn();
const respond = (status: number, body: unknown) =>
  fetchMock.mockResolvedValue({ ok: status < 300, status, json: async () => body });

describe("safetyApi", () => {
  beforeEach(() => vi.stubGlobal("fetch", fetchMock));
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("blocks and unblocks with the right method, encoding the username", async () => {
    respond(200, { blocked: true });
    expect(await safetyApi.block("a b")).toEqual({ ok: true, data: { blocked: true } });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/users/a%20b/block");
    expect(fetchMock.mock.calls[0][1].method).toBe("PUT");

    respond(200, { blocked: false });
    await safetyApi.unblock("bob");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/users/bob/block");
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });

  it("mutes and unmutes", async () => {
    respond(200, { muted: true });
    await safetyApi.mute("bob");
    expect(fetchMock.mock.calls[0]).toEqual(["/api/users/bob/mute", expect.objectContaining({ method: "PUT" })]);

    respond(200, { muted: false });
    await safetyApi.unmute("bob");
    expect(fetchMock.mock.calls[1]).toEqual(["/api/users/bob/mute", expect.objectContaining({ method: "DELETE" })]);
  });

  it("sends a report as JSON, leaving out empty details", async () => {
    respond(201, { success: true });

    await safetyApi.report({ targetType: "COMMENT", targetId: "c1", reason: "SPAM" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/reports");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ targetType: "COMMENT", targetId: "c1", reason: "SPAM" });
  });

  it("returns the server's error message", async () => {
    respond(422, { error: "You can't block yourself." });

    expect(await safetyApi.block("me")).toEqual({ ok: false, status: 422, error: "You can't block yourself." });
  });
});
