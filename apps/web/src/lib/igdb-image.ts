/**
 * IGDB image URL utilities.
 *
 * IGDB serves images via a Cloudflare-backed CDN. The authoritative identifier
 * for a game cover is its `image_id` (e.g. "co4rs3"), stored in Game.igdbImageId.
 * From that ID, URLs at any supported size can be constructed deterministically.
 *
 * Storing image_id separately (rather than only the full URL) means:
 *  - Correct URLs can always be re-derived without re-querying IGDB
 *  - Different sizes can be requested without DB mutations
 *  - Stale/wrong URLs in seed data are no longer a failure mode
 */

export type IgdbImageSize =
  | "t_cover_small" //  90×128  — tiny list thumbnail
  | "t_cover_big"   // 227×320  — card (default)
  | "t_720p"        // 1280×720 — hero/banner
  | "t_1080p";      // 1920×1080 — full-size hero

/**
 * Construct an IGDB cover URL from a raw image_id.
 * Returns null if imageId is null/undefined.
 */
export function igdbCoverUrl(
  imageId: string | null | undefined,
  size: IgdbImageSize = "t_cover_big"
): string | null {
  if (!imageId) return null;
  return `https://images.igdb.com/igdb/image/upload/${size}/${imageId}.jpg`;
}

/**
 * Extract the raw image_id from an existing IGDB URL.
 * Returns null if the URL is not an IGDB image URL.
 *
 * Example:
 *   extractIgdbImageId("https://images.igdb.com/igdb/image/upload/t_cover_big/co4rs3.jpg")
 *   // → "co4rs3"
 */
export function extractIgdbImageId(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/igdb\.com\/igdb\/image\/upload\/[^/]+\/([^.]+)\.jpg/);
  return match?.[1] ?? null;
}
