import { Redis } from "@upstash/redis";

// Upstash Redis client — used for:
// 1. IGDB access token caching (see igdb.ts)
// 2. API rate limiting (see ratelimit.ts)
// 3. Per-user activity feed cache (see cache.ts)
//
// All callers treat Redis as best-effort: an outage degrades caching and
// rate limiting but never fails a request on its own.

export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

export const CACHE_KEYS = {
  igdbToken: "igdb:access_token",
} as const;

// TTL constants in seconds
export const CACHE_TTL = {
  igdbToken: 60 * 60 * 24 * 50, // 50 days (IGDB tokens last ~60 days, refresh early)
} as const;
