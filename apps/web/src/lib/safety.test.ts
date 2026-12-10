import { describe, expect, it } from "vitest";
import {
  MAX_BLOCKS,
  MAX_MUTES,
  REPORT_DETAILS_MAX,
  checkRelationshipChange,
  hiddenUserIds,
  parseReport,
} from "./safety";

describe("hiddenUserIds", () => {
  it("combines people I blocked, people who blocked me, and people I muted, once each", () => {
    const hidden = hiddenUserIds({ blocked: ["a", "b"], blockedBy: ["b", "c"], muted: ["d", "a"] });

    expect([...hidden].sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("is empty when there is nothing", () => {
    expect(hiddenUserIds({ blocked: [], blockedBy: [], muted: [] }).size).toBe(0);
  });
});

describe("checkRelationshipChange", () => {
  const base = { actorId: "me", targetId: "you", alreadyExists: false, currentCount: 0 };

  it("allows a normal block or mute", () => {
    expect(checkRelationshipChange({ ...base, kind: "block" })).toEqual({ ok: true });
    expect(checkRelationshipChange({ ...base, kind: "mute" })).toEqual({ ok: true });
  });

  it("refuses doing it to yourself", () => {
    const result = checkRelationshipChange({ ...base, kind: "block", targetId: "me" });

    expect(result).toMatchObject({ ok: false, status: 422 });
  });

  it("refuses a new block or mute past the cap, but repeating an existing one is fine", () => {
    expect(checkRelationshipChange({ ...base, kind: "block", currentCount: MAX_BLOCKS })).toMatchObject({
      ok: false,
      status: 422,
    });
    expect(checkRelationshipChange({ ...base, kind: "mute", currentCount: MAX_MUTES })).toMatchObject({
      ok: false,
    });
    expect(
      checkRelationshipChange({ ...base, kind: "block", currentCount: MAX_BLOCKS, alreadyExists: true })
    ).toEqual({ ok: true });
  });
});

describe("parseReport", () => {
  const valid = { targetType: "COMMENT", targetId: "c1", reason: "SPAM" };

  it("accepts a report without details", () => {
    expect(parseReport(valid)).toEqual({ ok: true, data: { ...valid } });
  });

  it("trims details and drops empty ones", () => {
    expect(parseReport({ ...valid, details: "  spammy  " })).toEqual({
      ok: true,
      data: { ...valid, details: "spammy" },
    });
    expect(parseReport({ ...valid, details: "   " })).toEqual({ ok: true, data: { ...valid } });
  });

  it("rejects details over the limit", () => {
    expect(parseReport({ ...valid, details: "x".repeat(REPORT_DETAILS_MAX + 1) }).ok).toBe(false);
  });

  it.each([
    ["unknown target type", { ...valid, targetType: "LIST" }],
    ["unknown reason", { ...valid, reason: "RUDE" }],
    ["missing target id", { targetType: "COMMENT", reason: "SPAM" }],
    ["empty target id", { ...valid, targetId: "" }],
    ["non-string target id", { ...valid, targetId: 5 }],
    ["not an object", "spam"],
    ["null", null],
  ])("rejects %s", (_name, input) => {
    expect(parseReport(input).ok).toBe(false);
  });

  it("ignores unknown extra fields such as a status or reporter", () => {
    const result = parseReport({ ...valid, status: "HANDLED", reporterId: "other" });

    expect(result).toEqual({ ok: true, data: { ...valid } });
  });
});
