// ============================================================
// "Trending on Savepoint" ranking — change the algorithm here.
//
// RANKING_RULES are applied in order: the first rule decides, and
// each later rule only breaks ties left by the ones above it.
// Higher scores rank first.
//
//   Change priority   → reorder the lines
//   Blend signals     → return a weighted sum from one rule, e.g.
//                       (g) => g.totalPlayers + 2 * g.recentPlayers
//   Change "recent"   → RECENT_WINDOW_DAYS
//
// After changing the rules, update RANKING_DESCRIPTION (shown to
// users) and the expectations in server/queries/games.test.ts.
// ============================================================

export const RECENT_WINDOW_DAYS = 30;

export interface GameStats {
  id: string;
  totalPlayers: number; // public logs, one per user per game
  recentPlayers: number; // public logs created within the recent window
  ratingCount: number;
  hypes: number; // from IGDB
  avgRating: number;
}

const RANKING_RULES: ((game: GameStats) => number)[] = [
  (g) => g.totalPlayers,
  (g) => g.recentPlayers,
  (g) => g.ratingCount,
  (g) => g.hypes,
  (g) => g.avgRating,
];

export const RANKING_DESCRIPTION = `Ranked by how many players have logged each game. Activity from the last ${RECENT_WINDOW_DAYS} days breaks ties.`;

export function compareTrending(a: GameStats, b: GameStats): number {
  for (const score of RANKING_RULES) {
    const difference = score(b) - score(a);
    if (difference !== 0) return difference;
  }
  return a.id.localeCompare(b.id); // same order on every page
}
