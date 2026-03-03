import { Redis } from "@upstash/redis";

// Upstash Redis client — used for:
// 1. IGDB access token caching (TTL = token expiry)
// 2. API rate limiting (IGDB 4 req/s, MobyGames 360 req/hr)
// 3. Short-lived caches (trending games, hot searches)

export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

// Cache key constants — centralised to avoid typos
export const CACHE_KEYS = {
  igdbToken: "igdb:access_token",
  igdbTokenExpiry: "igdb:token_expiry",
  trendingGames: "trending:games",
  gameSearch: (query: string) => `game:search:${query.toLowerCase().trim()}`,
  gameSlug: (slug: string) => `game:slug:${slug}`,
} as const;

// TTL constants in seconds
export const CACHE_TTL = {
  igdbToken: 60 * 60 * 24 * 50,  // 50 days (IGDB tokens last ~60 days, refresh early)
  gameSearch: 60 * 5,              // 5 minutes for search results
  trendingGames: 60 * 60,          // 1 hour for trending
} as const;
