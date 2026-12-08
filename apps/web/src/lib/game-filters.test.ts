import { describe, expect, it } from "vitest";
import { IGDB_PLATFORMS, LOG_PLATFORMS } from "./game-filters";

describe("LOG_PLATFORMS", () => {
  it("gives every button its own platform ID", () => {
    expect(new Set(LOG_PLATFORMS.map((p) => p.id)).size).toBe(LOG_PLATFORMS.length);
  });

  it("matches the IGDB ID for each platform name", () => {
    for (const { id, label } of LOG_PLATFORMS) {
      const known = IGDB_PLATFORMS.find((p) => p.id === id)!;
      expect(label.startsWith(known.fullName)).toBe(true);
    }
  });
});
