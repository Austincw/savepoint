import { describe, expect, it } from "vitest";
import {
  NOTIFICATION_GROUPS,
  NOTIFICATION_TYPES,
  groupDelivery,
  parsePreferenceUpdate,
  resolvePreferences,
} from "./notification-preferences";
import { NotificationType } from "./db";

describe("NOTIFICATION_TYPES", () => {
  it("matches the database enum exactly", () => {
    expect([...NOTIFICATION_TYPES].sort()).toEqual(Object.values(NotificationType).sort());
  });
});

describe("NOTIFICATION_GROUPS", () => {
  it("covers every notification type exactly once (a new type must be placed in a group)", () => {
    const all = NOTIFICATION_GROUPS.flatMap((g) => g.types).sort();

    expect(all).toEqual(Object.values(NotificationType).sort());
  });

  it("keeps all likes in a single group", () => {
    const likes = NOTIFICATION_GROUPS.find((g) => g.id === "likes");

    expect([...(likes?.types ?? [])].sort()).toEqual(["COMMENT_LIKED", "LIST_LIKED", "REVIEW_LIKED"]);
  });
});

describe("resolvePreferences", () => {
  it("defaults every type to on, in-app and push", () => {
    const prefs = resolvePreferences([]);

    for (const type of Object.values(NotificationType)) {
      expect(prefs[type]).toEqual({ inApp: true, push: true });
    }
  });

  it("applies only the rows the user changed", () => {
    const prefs = resolvePreferences([{ type: "NEW_FOLLOWER", inApp: false, push: true }]);

    expect(prefs.NEW_FOLLOWER).toEqual({ inApp: false, push: true });
    expect(prefs.REVIEW_LIKED).toEqual({ inApp: true, push: true });
  });
});

describe("groupDelivery", () => {
  it("is on only when every type in the group is on", () => {
    const prefs = resolvePreferences([{ type: "LIST_LIKED", inApp: false, push: true }]);

    expect(groupDelivery(prefs, "likes")).toEqual({ inApp: false, push: true });
    expect(groupDelivery(prefs, "follows")).toEqual({ inApp: true, push: true });
  });
});

describe("parsePreferenceUpdate", () => {
  it("expands a group to its types", () => {
    const result = parsePreferenceUpdate({ group: "likes", inApp: false });

    expect(result).toEqual({
      ok: true,
      types: expect.arrayContaining(["REVIEW_LIKED", "LIST_LIKED", "COMMENT_LIKED"]),
      change: { inApp: false },
    });
  });

  it("accepts a single type", () => {
    expect(parsePreferenceUpdate({ type: "MENTIONED", push: false })).toEqual({
      ok: true,
      types: ["MENTIONED"],
      change: { push: false },
    });
  });

  it.each([
    ["nothing to change", { group: "likes" }],
    ["neither type nor group", { inApp: true }],
    ["both type and group", { type: "MENTIONED", group: "likes", inApp: true }],
    ["unknown group", { group: "everything", inApp: true }],
    ["unknown type", { type: "ADMIN_ALERT", inApp: true }],
    ["non-boolean value", { group: "likes", inApp: "yes" }],
    ["not an object", "likes"],
    ["null", null],
  ])("rejects %s", (_name, input) => {
    expect(parsePreferenceUpdate(input).ok).toBe(false);
  });

  it("ignores unknown extra fields rather than storing them", () => {
    const result = parsePreferenceUpdate({ type: "MENTIONED", push: true, userId: "someone-else" });

    expect(result).toEqual({ ok: true, types: ["MENTIONED"], change: { push: true } });
  });
});
