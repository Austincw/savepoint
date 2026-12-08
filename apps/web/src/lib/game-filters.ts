// Stable IGDB genre and platform IDs used for browse filters.
// Kept in a plain (non-client) module so both Server and Client Components can import it.

export const IGDB_GENRES = [
  { id: 12,  name: "RPG" },
  { id: 25,  name: "Adventure" },
  { id: 5,   name: "Shooter" },
  { id: 8,   name: "Platformer" },
  { id: 4,   name: "Fighting" },
  { id: 15,  name: "Strategy" },
  { id: 9,   name: "Puzzle" },
  { id: 10,  name: "Racing" },
  { id: 14,  name: "Sports" },
  { id: 13,  name: "Simulation" },
  { id: 24,  name: "Action" },
  { id: 26,  name: "Indie" },
  { id: 31,  name: "Arcade" },
  { id: 16,  name: "Turn-Based" },
] as const;

export const IGDB_PLATFORMS = [
  { id: 167, name: "PS5",         fullName: "PlayStation 5" },
  { id: 48,  name: "PS4",         fullName: "PlayStation 4" },
  { id: 169, name: "Xbox Series", fullName: "Xbox Series X|S" },
  { id: 49,  name: "Xbox One",    fullName: "Xbox One" },
  { id: 130, name: "Switch",      fullName: "Nintendo Switch" },
  { id: 6,   name: "PC",          fullName: "PC" },
  { id: 39,  name: "iOS",         fullName: "iOS" },
  { id: 34,  name: "Android",     fullName: "Android" },
] as const;

// Platforms offered in the log form. IDs are IGDB platform IDs; they must match
// IGDB_PLATFORMS above (covered by game-filters.test.ts).
export const LOG_PLATFORMS = [
  { id: 6,   label: "PC / Steam" },
  { id: 169, label: "Xbox Series X|S" },
  { id: 49,  label: "Xbox One" },
  { id: 167, label: "PlayStation 5" },
  { id: 48,  label: "PlayStation 4" },
  { id: 130, label: "Nintendo Switch" },
  { id: 39,  label: "iOS" },
  { id: 34,  label: "Android" },
] as const;
