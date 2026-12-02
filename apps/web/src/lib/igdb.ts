import { redis, CACHE_KEYS, CACHE_TTL } from "./redis";
import { unstable_rethrow } from "next/navigation";

// ============================================================
// IGDB API Client
// Twitch/IGDB uses the Apicalypse query language over POST requests.
// Access token is app-level (not user-level) — fetched once and cached in Redis.
// Rate limit: 4 requests/second
// ============================================================

const IGDB_BASE = "https://api.igdb.com/v4";
const TWITCH_TOKEN_URL = "https://id.twitch.tv/oauth2/token";

interface TwitchTokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
}

// Fetch a new Twitch/IGDB access token and cache it in Redis
async function fetchIgdbToken(): Promise<string> {
  const params = new URLSearchParams({
    client_id: process.env.IGDB_CLIENT_ID!,
    client_secret: process.env.IGDB_CLIENT_SECRET!,
    grant_type: "client_credentials",
  });

  const res = await fetch(`${TWITCH_TOKEN_URL}?${params}`, {
    method: "POST",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch IGDB token: ${res.status} ${res.statusText}`);
  }

  const data: TwitchTokenResponse = await res.json();

  // Expire the cache at least an hour before the token does (capped at the
  // configured TTL) so we refresh early rather than serve an expired token.
  const ttl = Math.max(60, Math.min(data.expires_in - 3600, CACHE_TTL.igdbToken));
  memoryToken = { value: data.access_token, expiresAt: Date.now() + ttl * 1000 };
  await redis
    .setex(CACHE_KEYS.igdbToken, ttl, data.access_token)
    .catch((err) => {
      unstable_rethrow(err); // let Next.js dynamic-rendering signals propagate
      console.error("[igdb] token cache write failed:", err);
    });

  return data.access_token;
}

// Per-instance fallback so a Redis outage doesn't request a new Twitch token
// on every call.
let memoryToken: { value: string; expiresAt: number } | null = null;

// Get cached IGDB token, refreshing if expired
async function getIgdbToken(): Promise<string> {
  if (memoryToken && memoryToken.expiresAt > Date.now()) return memoryToken.value;
  const cached = await redis
    .get<string>(CACHE_KEYS.igdbToken)
    .catch((err) => {
      unstable_rethrow(err); // let Next.js dynamic-rendering signals propagate
      console.error("[igdb] token cache read failed:", err);
      return null;
    });
  if (cached) return cached;
  return fetchIgdbToken();
}

// Generic Apicalypse query runner
// All IGDB endpoints use POST with the query as the request body
// Pass revalidate to enable Next.js fetch cache (e.g. for trending/anticipated queries).
// Omit it (or pass undefined) for search and other real-time queries that must not be cached.
export async function igdbQuery<T>(
  endpoint: string,
  query: string,
  options?: { revalidate?: number }
): Promise<T[]> {
  const token = await getIgdbToken();

  const nextOpts = options?.revalidate != null ? { revalidate: options.revalidate } : undefined;

  const res = await fetch(`${IGDB_BASE}/${endpoint}`, {
    method: "POST",
    headers: {
      "Client-ID": process.env.IGDB_CLIENT_ID!,
      Authorization: `Bearer ${token}`,
      "Content-Type": "text/plain",
    },
    body: query,
    cache: nextOpts ? undefined : "no-store",
    next: nextOpts,
  });

  if (res.status === 401) {
    // Token expired mid-request (unlikely but handle it) — force refresh and retry once
    memoryToken = null;
    await redis.del(CACHE_KEYS.igdbToken).catch((err) => unstable_rethrow(err));
    const freshToken = await fetchIgdbToken();

    const retryRes = await fetch(`${IGDB_BASE}/${endpoint}`, {
      method: "POST",
      headers: {
        "Client-ID": process.env.IGDB_CLIENT_ID!,
        Authorization: `Bearer ${freshToken}`,
        "Content-Type": "text/plain",
      },
      body: query,
      cache: nextOpts ? undefined : "no-store",
      next: nextOpts,
    });

    if (!retryRes.ok) {
      throw new Error(`IGDB API error: ${retryRes.status}`);
    }
    return retryRes.json();
  }

  if (!res.ok) {
    throw new Error(`IGDB API error on ${endpoint}: ${res.status} ${res.statusText}`);
  }

  return res.json();
}

// ============================================================
// IGDB Response Types
// ============================================================

export interface IgdbGame {
  id: number;
  name: string;
  slug: string;
  summary?: string;
  storyline?: string;
  first_release_date?: number;   // Unix timestamp
  rating?: number;                // 0-100 aggregated rating
  rating_count?: number;
  hypes?: number;
  cover?: { id: number; image_id: string };
  screenshots?: Array<{ id: number; image_id: string }>;
  artworks?: Array<{ id: number; image_id: string }>;
  genres?: Array<{ id: number; name: string; slug: string }>;
  platforms?: Array<{
    id: number;
    name: string;
    slug: string;
    abbreviation?: string;
  }>;
  themes?: Array<{ id: number; name: string; slug: string }>;
  game_modes?: Array<{ id: number; name: string; slug: string }>;
  involved_companies?: Array<{
    id: number;
    developer: boolean;
    publisher: boolean;
    company: {
      id: number;
      name: string;
      slug: string;
    };
  }>;
  franchises?: Array<{ id: number; name: string; slug: string }>;
  collection?: { id: number; name: string; slug: string };
  similar_games?: Array<{
    id: number;
    name: string;
    slug: string;
    cover?: { id: number; image_id: string };
  }>;
}

// Standard fields for a compact game card (used in search results, lists)
const GAME_CARD_FIELDS = `
  fields id, name, slug, summary, cover.image_id,
         first_release_date, rating, rating_count, hypes,
         genres.name, genres.slug,
         platforms.name, platforms.abbreviation, platforms.slug;
`;

// Full fields for a game detail page
const GAME_DETAIL_FIELDS = `
  fields id, name, slug, summary, storyline,
         cover.image_id, screenshots.image_id, artworks.image_id,
         first_release_date, rating, rating_count, hypes,
         genres.name, genres.slug,
         platforms.name, platforms.slug, platforms.abbreviation,
         themes.name, themes.slug,
         game_modes.name, game_modes.slug,
         involved_companies.developer, involved_companies.publisher,
         involved_companies.company.id, involved_companies.company.name,
         involved_companies.company.slug,
         franchises.name, franchises.slug,
         collection.name, collection.slug,
         similar_games.name, similar_games.slug, similar_games.cover.image_id;
`;

// IGDB game category enum values
// 0=main_game, 1=dlc, 2=expansion, 3=bundle, 4=standalone_expansion,
// 5=mod, 6=episode, 7=season, 8=remake, 9=remaster, 10=expanded_game,
// 11=port, 12=fork
// We include everything except dlc(1), expansion(2), mod(5), episode(6), season(7).
// IMPORTANT: Many games (especially indie/early-access) have no category set (null).
// We must explicitly allow null to avoid silently excluding them.
const SEARCHABLE_CATEGORIES_FILTER =
  "(category = null | category = (0,3,4,8,9,10,11,12))";

// Search games by text query.
// Fetches 2× limit from IGDB (for re-ranking), then re-sorts locally by:
//   1. Exact title match (highest boost)
//   2. Title starts-with match (medium boost)
//   3. Popularity signal: rating_count × (rating/100)
// This ensures "Elden Ring" surfaces above "Elden Ring: Collector's Edition" etc.
export async function searchIgdbGames(
  query: string,
  limit = 10
): Promise<IgdbGame[]> {
  const results = await searchIgdbDirect(query, limit);

  // If IGDB returned nothing and the query has multiple words, try the longest
  // individual word. This handles cases like "mario krat" (typo in "kart")
  // where splitting to "mario" still surfaces the right franchise.
  if (results.length === 0) {
    const words = query.trim().split(/\s+/).filter((w) => w.length >= 4);
    if (words.length > 1) {
      const longestWord = words.reduce((a, b) => (a.length >= b.length ? a : b));
      return searchIgdbDirect(longestWord, limit).catch(() => []);
    }
  }

  return results;
}

async function searchIgdbDirect(query: string, limit: number): Promise<IgdbGame[]> {
  // Escape backslashes first, then quotes, to avoid double-escaping
  const safeQuery = query.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const fetchLimit = Math.min(limit * 2, 40);

  const results = await igdbQuery<IgdbGame>(
    "games",
    `${GAME_CARD_FIELDS}
     search "${safeQuery}";
     where ${SEARCHABLE_CATEGORIES_FILTER} & version_parent = null;
     limit ${fetchLimit};`
  );

  // Re-rank by exact/prefix match first, then by popularity
  const normalized = query.toLowerCase().trim();
  const scored = results.map((game) => {
    const title = game.name.toLowerCase();
    let boost = 0;
    if (title === normalized) boost = 1_000_000;
    else if (title.startsWith(normalized + ":") || title.startsWith(normalized + " ")) boost = 500_000;
    else if (title.startsWith(normalized)) boost = 100_000;
    const popularity = (game.rating_count ?? 0) * ((game.rating ?? 50) / 100);
    return { game, score: boost + popularity };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.game);
}

// Get a single game by IGDB slug
export async function getIgdbGameBySlug(slug: string): Promise<IgdbGame | null> {
  // Validate slug — IGDB slugs are always lowercase alphanumeric + hyphens
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const results = await igdbQuery<IgdbGame>(
    "games",
    `${GAME_DETAIL_FIELDS}
     where slug = "${slug}";
     limit 1;`
  );
  return results[0] ?? null;
}

// Get trending/popular games (based on hypes + recent release)
export async function getTrendingIgdbGames(limit = 20): Promise<IgdbGame[]> {
  const thirtyDaysAgo = Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60;

  return igdbQuery<IgdbGame>(
    "games",
    `${GAME_CARD_FIELDS}
     where (first_release_date > ${thirtyDaysAgo} | hypes > 5)
       & version_parent = null & rating_count > 5;
     sort hypes desc;
     limit ${limit};`,
    { revalidate: 3600 }
  );
}

// Get upcoming/anticipated games
export async function getAnticipatedIgdbGames(limit = 20): Promise<IgdbGame[]> {
  const now = Math.floor(Date.now() / 1000);

  return igdbQuery<IgdbGame>(
    "games",
    `${GAME_CARD_FIELDS}
     where first_release_date > ${now} & hypes > 1 & version_parent = null;
     sort hypes desc;
     limit ${limit};`,
    { revalidate: 3600 }
  );
}

// Get games filtered by genre IDs and/or platform IDs (multi-select, OR within each group).
// Fetches 2× limit from IGDB then re-ranks locally by a composite popularity score:
//   rating_count × (rating / 100) — surfaces games that are both widely played and well-rated.
export async function getIgdbGamesByFilter(opts: {
  genreIds?: number[];
  platformIds?: number[];
  limit?: number;
}): Promise<IgdbGame[]> {
  const { genreIds = [], platformIds = [], limit = 40 } = opts;

  // Sanitize: ensure every ID is a safe positive integer before interpolating
  const safeGenreIds    = genreIds.filter((id) => Number.isInteger(id) && id > 0);
  const safePlatformIds = platformIds.filter((id) => Number.isInteger(id) && id > 0);

  const conditions: string[] = [
    SEARCHABLE_CATEGORIES_FILTER,
    "version_parent = null",
    "rating_count > 5",
  ];
  if (safeGenreIds.length > 0)    conditions.push(`genres = (${safeGenreIds.join(",")})`);
  if (safePlatformIds.length > 0) conditions.push(`platforms = (${safePlatformIds.join(",")})`);

  // Fetch 2× so we have enough to re-rank meaningfully
  const fetchLimit = Math.min(limit * 2, 80);

  const games = await igdbQuery<IgdbGame>(
    "games",
    `${GAME_CARD_FIELDS}
     where ${conditions.join(" & ")};
     sort rating_count desc;
     limit ${fetchLimit};`,
    { revalidate: 1800 }
  );

  // Re-rank: rating_count × (rating / 100) — most-played + well-rated wins
  return games
    .map((g) => ({ g, score: (g.rating_count ?? 0) * ((g.rating ?? 50) / 100) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.g);
}
