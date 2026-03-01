import type { IgdbGame } from "@/lib/igdb";
import type { Prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";

// ============================================================
// Normalize IGDB API response → Prisma Game upsert payload
// This is the transformation layer between external API data and our DB schema.
// ============================================================

type GameCreateInput = Omit<
  Prisma.GameCreateInput,
  | "gameLogs"
  | "reviews"
  | "listEntries"
  | "activities"
  | "achievements"
  | "genres"
  | "platforms"
  | "themes"
  | "gameModes"
  | "developers"
  | "publishers"
  | "franchises"
  | "collections"
>;

export function normalizeIgdbGame(igdb: IgdbGame): GameCreateInput {
  // Build the cover URL — store the full URL so we don't need the image helper at query time
  // Using cover_big (264x374) as the stored URL; we'll request different sizes with URL manipulation
  const coverUrl = igdb.cover?.image_id
    ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${igdb.cover.image_id}.jpg`
    : null;

  // Use the first screenshot or artwork as the background/hero image
  const backgroundImageId =
    igdb.screenshots?.[0]?.image_id ?? igdb.artworks?.[0]?.image_id ?? null;

  const backgroundUrl = backgroundImageId
    ? `https://images.igdb.com/igdb/image/upload/t_1080p/${backgroundImageId}.jpg`
    : null;

  // Convert Unix timestamp to Date
  const releaseDate = igdb.first_release_date
    ? new Date(igdb.first_release_date * 1000)
    : null;

  return {
    igdbId: igdb.id,
    slug: igdb.slug,
    title: igdb.name,
    summary: igdb.summary ?? null,
    storyline: igdb.storyline ?? null,
    releaseDate,
    coverUrl,
    backgroundUrl,
    igdbRating: igdb.rating ?? null,
    igdbRatingCount: igdb.rating_count ?? 0,
    hypes: igdb.hypes ?? 0,
    igdbFetchedAt: new Date(),
  };
}

// ============================================================
// Extract relation data from IGDB response for separate upserts
// ============================================================

export interface NormalizedIgdbRelations {
  genres: Array<{ id: number; name: string; slug: string }>;
  platforms: Array<{
    id: number;
    name: string;
    slug: string;
    abbreviation?: string;
  }>;
  themes: Array<{ id: number; name: string; slug: string }>;
  gameModes: Array<{ id: number; name: string; slug: string }>;
  developers: Array<{ id: number; name: string; slug: string }>;
  publishers: Array<{ id: number; name: string; slug: string }>;
  franchises: Array<{ id: number; name: string; slug: string }>;
  collections: Array<{ id: number; name: string; slug: string }>;
}

export function extractIgdbRelations(igdb: IgdbGame): NormalizedIgdbRelations {
  const genres = (igdb.genres ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    slug: g.slug,
  }));

  const platforms = (igdb.platforms ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    abbreviation: p.abbreviation,
  }));

  const themes = (igdb.themes ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
  }));

  const gameModes = (igdb.game_modes ?? []).map((m) => ({
    id: m.id,
    name: m.name,
    slug: m.slug,
  }));

  const developers: NormalizedIgdbRelations["developers"] = [];
  const publishers: NormalizedIgdbRelations["publishers"] = [];

  for (const ic of igdb.involved_companies ?? []) {
    const company = {
      id: ic.company.id,
      name: ic.company.name,
      slug: ic.company.slug,
    };
    if (ic.developer) developers.push(company);
    if (ic.publisher) publishers.push(company);
  }

  const franchises = (igdb.franchises ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    slug: f.slug,
  }));

  const collections = igdb.collection
    ? [
        {
          id: igdb.collection.id,
          name: igdb.collection.name,
          slug: igdb.collection.slug,
        },
      ]
    : [];

  return {
    genres,
    platforms,
    themes,
    gameModes,
    developers,
    publishers,
    franchises,
    collections,
  };
}

// Build a URL-safe slug from a game title + year for Steam/MobyGames games
// that don't have an IGDB-provided slug
export function buildGameSlug(title: string, releaseYear?: number): string {
  const base = slugify(title);
  return releaseYear ? `${base}-${releaseYear}` : base;
}
