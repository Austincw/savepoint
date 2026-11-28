import { describe, expect, it } from "vitest";
import { extractIgdbImageId, igdbCoverUrl } from "./igdb-image";

describe("IGDB image URLs", () => {
  it("builds a cover URL at the default size", () => {
    expect(igdbCoverUrl("co4rs3")).toBe("https://images.igdb.com/igdb/image/upload/t_cover_big/co4rs3.jpg");
  });

  it("builds a cover URL at a requested size", () => {
    expect(igdbCoverUrl("co4rs3", "t_720p")).toContain("/t_720p/co4rs3.jpg");
  });

  it("returns null without an image id", () => {
    expect(igdbCoverUrl(null)).toBeNull();
    expect(igdbCoverUrl(undefined)).toBeNull();
  });

  it("extracts the image id from any size of URL", () => {
    expect(extractIgdbImageId("https://images.igdb.com/igdb/image/upload/t_1080p/co4rs3.jpg")).toBe("co4rs3");
  });

  it("round-trips through build and extract", () => {
    expect(extractIgdbImageId(igdbCoverUrl("abc123"))).toBe("abc123");
  });

  it("returns null for non-IGDB or missing URLs", () => {
    expect(extractIgdbImageId("https://example.com/image.jpg")).toBeNull();
    expect(extractIgdbImageId(null)).toBeNull();
  });
});
