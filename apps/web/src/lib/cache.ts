import { revalidatePath } from "next/cache";
import { redis } from "./redis";
import { unstable_rethrow } from "next/navigation";

// ============================================================
// Cache Strategy
//
// Two complementary caching layers:
//
// 1. NEXT.JS ISR (for page-level data)
//    - Game detail pages: `export const revalidate = 3600` (1 hour)
//    - User profiles: `export const revalidate = 300` (5 minutes)
//    - On mutation: revalidatePath() forces immediate revalidation
//    - Note: Next.js 16 changed revalidateTag() to require a second
//      "profile" argument (new use cache directive system). We use
//      revalidatePath() for simplicity and predictability.
//
// 2. REDIS CACHE (for shared hot data across requests)
//    - Activity feed per user (5 minute TTL, invalidated on new activity)
//    - IGDB token (handled in igdb.ts)
//
// At scale:
// - Public game pages: ISR-served from Vercel CDN (~0ms cache hits)
// - Social feed: Redis-cached (~5ms)
// - Fresh DB queries: ~50-100ms
// ============================================================

// ---- Next.js Route Revalidation ----

export function invalidateGame(slug: string) {
  revalidatePath(`/games/${slug}`);
  revalidatePath(`/games/${slug}/reviews`);
}

export function invalidateUser(username: string) {
  // Profile routes live under /users/[username]
  revalidatePath(`/users/${username}`);
  revalidatePath(`/users/${username}/achievements`);
}

// ---- Redis cache ----

const REDIS_TTL = {
  feed: 60 * 5, // 5 minutes
} as const;

// ---- Feed cache ----

const FEED_CACHE_KEY = (userId: string) => `feed:user:${userId}`;

// Cache operations are best-effort: a Redis outage falls back to the database
// rather than failing the request.

export async function getCachedFeed<T>(userId: string): Promise<T | null> {
  try {
    return await redis.get<T>(FEED_CACHE_KEY(userId));
  } catch (err) {
    unstable_rethrow(err);
    console.error("[cache] feed read failed:", err);
    return null;
  }
}

export async function setCachedFeed<T>(userId: string, data: T): Promise<void> {
  try {
    await redis.setex(FEED_CACHE_KEY(userId), REDIS_TTL.feed, JSON.stringify(data));
  } catch (err) {
    unstable_rethrow(err);
    console.error("[cache] feed write failed:", err);
  }
}

// Invalidate feeds for multiple users (followers of someone who just posted).
// At large scale (>1000 followers), switch to lazy TTL expiry rather than
// active fan-out invalidation — the interface stays the same.
export async function invalidateFollowerFeeds(followerIds: string[]): Promise<void> {
  if (followerIds.length === 0) return;

  // Batch delete in chunks of 100 to avoid oversized Redis commands
  const CHUNK_SIZE = 100;
  for (let i = 0; i < followerIds.length; i += CHUNK_SIZE) {
    const chunk = followerIds.slice(i, i + CHUNK_SIZE);
    const keys = chunk.map(FEED_CACHE_KEY);
    try {
      await redis.del(...keys);
    } catch (err) {
      unstable_rethrow(err);
      // Stale feeds expire via TTL anyway
      console.error("[cache] feed invalidation failed:", err);
    }
  }
}
