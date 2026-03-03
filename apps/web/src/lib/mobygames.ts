// ============================================================
// MobyGames API Client
// Used as a fallback for games not found in IGDB (retro, historical titles).
// Rate limit: 360 requests/hour on free tier.
// Docs: https://www.mobygames.com/info/api/
// ============================================================

const MOBYGAMES_BASE = "https://api.mobygames.com/v1";

// ============================================================
// Types
// ============================================================

export interface MobyGamesPlatform {
  platform_id: number;
  platform_name: string;
}

export interface MobyGamesGenre {
  genre_category: string;
  genre_category_id: number;
  genre_id: number;
  genre_name: string;
}

export interface MobyGamesGame {
  game_id: number;
  moby_url: string;
  title: string;
  moby_score?: number;        // Community rating 0-10
  num_votes?: number;
  description?: string;
  sample_cover?: {
    height: number;
    image: string;             // Full URL
    platforms: string[];
    thumbnail_image: string;
    width: number;
  };
  genres?: MobyGamesGenre[];
  platforms?: MobyGamesPlatform[];
  first_release_date?: string; // "YYYY-MM-DD" or "YYYY" or partial
}

export interface MobyGamesGameDetail extends MobyGamesGame {
  alternate_titles?: Array<{ description: string; title: string }>;
  official_url?: string;
  sample_screenshots?: Array<{
    caption: string;
    image: string;
    thumbnail_image: string;
    height: number;
    width: number;
  }>;
}

interface MobyGamesSearchResponse {
  games: MobyGamesGame[];
}

// ============================================================
// API Functions
// ============================================================

async function mobyFetch<T>(
  path: string,
  params: Record<string, string> = {}
): Promise<T | null> {
  const url = new URL(`${MOBYGAMES_BASE}${path}`);
  url.searchParams.set("api_key", process.env.MOBYGAMES_API_KEY!);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  try {
    const res = await fetch(url.toString(), {
      next: { revalidate: 60 * 60 * 24 }, // 24 hours — MobyGames data is stable
      headers: { Accept: "application/json" },
    });

    if (res.status === 429) {
      console.warn("MobyGames rate limit hit");
      return null;
    }

    if (!res.ok) return null;

    return res.json();
  } catch {
    return null;
  }
}

// Search for games by title
export async function searchMobyGames(
  query: string,
  limit = 10
): Promise<MobyGamesGame[]> {
  const data = await mobyFetch<MobyGamesSearchResponse>("/games", {
    title: query,
    limit: limit.toString(),
    format: "normal",
  });
  return data?.games ?? [];
}

// Get full game details by MobyGames ID
export async function getMobyGameById(
  id: number
): Promise<MobyGamesGameDetail | null> {
  return mobyFetch<MobyGamesGameDetail>(`/games/${id}`);
}

// Convert MobyGames rating (0-10) to Savepoint's 0-100 scale (to match IGDB)
export function normalizeMobyRating(mobyScore: number): number {
  return mobyScore * 10;
}

// Parse MobyGames date string to JS Date (handles partial dates like "1998")
export function parseMobyDate(dateStr: string): Date | null {
  if (!dateStr) return null;
  // Full date: "1998-11-23"
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return new Date(dateStr);
  }
  // Year only: "1998"
  if (/^\d{4}$/.test(dateStr)) {
    return new Date(`${dateStr}-01-01`);
  }
  // Year-month: "1998-11"
  if (/^\d{4}-\d{2}$/.test(dateStr)) {
    return new Date(`${dateStr}-01`);
  }
  return null;
}
