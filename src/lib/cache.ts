import { revalidatePath } from "next/cache";
import { redis } from "./redis";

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
//    - Trending games list (1 hour TTL)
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
  revalidatePath(`/${username}`);
  revalidatePath(`/${username}/games`);
  revalidatePath(`/${username}/reviews`);
  revalidatePath(`/${username}/lists`);
}

export function invalidateUserFeed(_userId: string) {
  // Feed is Redis-cached; invalidation handled by invalidateFeedCache()
  // No ISR path needed since feed is always user-specific (not CDN-cacheable)
}

// ---- Redis cache helpers ----

const REDIS_TTL = {
  feed: 60 * 5,       // 5 minutes
  trending: 60 * 60,  // 1 hour
  search: 60 * 5,     // 5 minutes
  userStats: 60 * 10, // 10 minutes
} as const;

// Generic Redis get-or-set with TTL
export async function cachedRedis<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttl: number
): Promise<T> {
  const cached = await redis.get<T>(key);
  if (cached !== null) return cached;

  const fresh = await fetcher();
  await redis.setex(key, ttl, JSON.stringify(fresh));
  return fresh;
}

export async function invalidateRedisCache(key: string) {
  await redis.del(key);
}

// ---- Feed cache ----

const FEED_CACHE_KEY = (userId: string) => `feed:user:${userId}`;

export async function getCachedFeed<T>(userId: string): Promise<T | null> {
  return redis.get<T>(FEED_CACHE_KEY(userId));
}

export async function setCachedFeed<T>(userId: string, data: T): Promise<void> {
  await redis.setex(FEED_CACHE_KEY(userId), REDIS_TTL.feed, JSON.stringify(data));
}

export async function invalidateFeedCache(userId: string): Promise<void> {
  await redis.del(FEED_CACHE_KEY(userId));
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
    await redis.del(...keys);
  }
}

// ---- Trending cache ----

const TRENDING_CACHE_KEY = "trending:games";

export async function getCachedTrending<T>(): Promise<T | null> {
  return redis.get<T>(TRENDING_CACHE_KEY);
}

export async function setCachedTrending<T>(data: T): Promise<void> {
  await redis.setex(TRENDING_CACHE_KEY, REDIS_TTL.trending, JSON.stringify(data));
}
