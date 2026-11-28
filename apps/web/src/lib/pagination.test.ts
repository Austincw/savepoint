import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  buildPaginatedResult,
  decodeCursor,
  decodeIdCursor,
  encodeCursor,
  encodeIdCursor,
  parsePageSize,
} from "./pagination";

describe("date cursors", () => {
  it("round-trips a timestamp exactly", () => {
    const date = new Date("2026-03-01T12:34:56.789Z");
    expect(decodeCursor(encodeCursor(date))?.toISOString()).toBe(date.toISOString());
  });

  it("produces URL-safe cursors", () => {
    expect(encodeCursor(new Date())).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it.each([null, undefined, "", "not-a-cursor", Buffer.from("garbage").toString("base64url")])(
    "returns null for missing or invalid cursor %j",
    (cursor) => {
      expect(decodeCursor(cursor)).toBeNull();
    },
  );
});

describe("id cursors", () => {
  it("round-trips an id", () => {
    expect(decodeIdCursor(encodeIdCursor("clx123abc"))).toBe("clx123abc");
  });

  it("returns null for a missing cursor", () => {
    expect(decodeIdCursor(null)).toBeNull();
  });
});

describe("parsePageSize", () => {
  it("falls back to the default when missing or not a number", () => {
    expect(parsePageSize(null)).toBe(DEFAULT_PAGE_SIZE);
    expect(parsePageSize("abc")).toBe(DEFAULT_PAGE_SIZE);
    expect(parsePageSize(null, 5)).toBe(5);
  });

  it("clamps to the allowed range", () => {
    expect(parsePageSize("0")).toBe(1);
    expect(parsePageSize("-10")).toBe(1);
    expect(parsePageSize("10000")).toBe(MAX_PAGE_SIZE);
    expect(parsePageSize("25")).toBe(25);
  });
});

describe("buildPaginatedResult", () => {
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: i, createdAt: new Date(Date.UTC(2026, 0, 31 - i)) }));

  it("detects another page from the extra row and trims it", () => {
    const result = buildPaginatedResult(rows(4), 3);
    expect(result.hasMore).toBe(true);
    expect(result.items).toHaveLength(3);
    expect(decodeCursor(result.nextCursor)?.toISOString()).toBe(rows(3)[2].createdAt.toISOString());
  });

  it("returns no cursor on the last page", () => {
    const result = buildPaginatedResult(rows(2), 3);
    expect(result).toMatchObject({ hasMore: false, nextCursor: null });
    expect(result.items).toHaveLength(2);
  });

  it("handles an empty page", () => {
    expect(buildPaginatedResult([], 20)).toEqual({ items: [], nextCursor: null, hasMore: false });
  });
});
