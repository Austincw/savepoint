// ============================================================
// Xbox Achievement Client — via OpenXBL (https://xbl.io)
//
// OpenXBL is a third-party proxy for Xbox Live API data.
// Requires an API key from https://xbl.io/app (free tier available).
//
// Limitations:
//   - Free tier: 150 req/day
//   - Requires user's XUID (Xbox User ID, a 16-digit number)
//   - User profile must have "Game Clips & Screenshots" set to Everyone
//     or at minimum their achievement list must be publicly visible
//
// Auth flow:
//   1. User provides their Xbox Gamertag
//   2. We look up the XUID via OpenXBL /account endpoint
//   3. Store XUID as externalId in PlatformAccount
//   4. For sync: GET /achievements/{xuid} to get all achievements
// ============================================================

const OPENXBL_BASE = "https://xbl.io/api/v2";

// ============================================================
// Types
// ============================================================

export interface XboxProfile {
  xuid: string;
  gamertag: string;
  gamerPicture: string | null;
  gamerscore: number;
}

export interface XboxAchievementDefinition {
  id: string;             // Numeric achievement ID as string
  name: string;
  description: string;   // Locked description (shown before unlock)
  lockedDescription: string;
  imageUrl: string | null;
  isSecret: boolean;
  gamerscore: number;     // Points awarded
  progressState: "Achieved" | "NotStarted" | "InProgress";
  timeUnlocked?: string;  // ISO string; empty string if not unlocked
  rarityCurrentCategory?: string; // "Rare", "Uncommon", "Common"
  rarityCurrentPercent?: string;  // "12.34"
}

export interface XboxTitleAchievements {
  titleId: string;
  titleName: string;
  achievements: XboxAchievementDefinition[];
}

// ============================================================
// Internal Helpers
// ============================================================

function openXblHeaders(): HeadersInit {
  return {
    "X-Authorization": process.env.OPENXBL_API_KEY ?? "",
    "Accept": "application/json",
    "Accept-Language": "en-US",
  };
}

async function openXblFetch<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${OPENXBL_BASE}${path}`, {
      headers: openXblHeaders(),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error(`[Xbox] OpenXBL request failed: ${res.status} ${path}`);
      return null;
    }
    return (await res.json()) as T;
  } catch (err) {
    console.error(`[Xbox] Fetch error: ${path}`, err);
    return null;
  }
}

// ============================================================
// Profile Functions
// ============================================================

// Look up a player's XUID and profile by Gamertag
export async function getXboxProfileByGamertag(
  gamertag: string
): Promise<XboxProfile | null> {
  // OpenXBL can look up by gamertag via /account endpoint when searching
  // The search endpoint returns player data
  const data = await openXblFetch<{
    profileUsers?: Array<{
      id: string;
      settings: Array<{ id: string; value: string }>;
    }>;
  }>(`/friends/search?gamertag=${encodeURIComponent(gamertag)}`);

  if (!data?.profileUsers?.length) return null;

  const user = data.profileUsers[0];
  const settings = Object.fromEntries(
    (user.settings ?? []).map((s) => [s.id, s.value])
  );

  return {
    xuid: user.id,
    gamertag: settings["Gamertag"] ?? gamertag,
    gamerPicture: settings["GameDisplayPicRaw"] ?? null,
    gamerscore: parseInt(settings["Gamerscore"] ?? "0", 10),
  };
}

// Get a player's profile by their XUID
export async function getXboxProfileByXuid(
  xuid: string
): Promise<XboxProfile | null> {
  const data = await openXblFetch<{
    profileUsers?: Array<{
      id: string;
      settings: Array<{ id: string; value: string }>;
    }>;
  }>(`/account/${xuid}`);

  if (!data?.profileUsers?.length) return null;
  const user = data.profileUsers[0];
  const settings = Object.fromEntries(
    (user.settings ?? []).map((s) => [s.id, s.value])
  );

  return {
    xuid: user.id,
    gamertag: settings["Gamertag"] ?? "Unknown",
    gamerPicture: settings["GameDisplayPicRaw"] ?? null,
    gamerscore: parseInt(settings["Gamerscore"] ?? "0", 10),
  };
}

// ============================================================
// Achievement Functions
// ============================================================

// Get all achievements (with earned status) for a specific title
export async function getXboxTitleAchievements(
  xuid: string,
  titleId: string
): Promise<XboxAchievementDefinition[] | null> {
  const data = await openXblFetch<{
    achievements?: XboxAchievementDefinition[];
  }>(`/achievements/player/${xuid}/${titleId}`);

  return data?.achievements ?? null;
}

// Get all titles (games) with achievements for a player
// Returns a list of title IDs and names so we can match against our Game table
export async function getXboxPlayerTitles(
  xuid: string
): Promise<Array<{ titleId: string; titleName: string; currentAchievements: number; totalAchievements: number }> | null> {
  const data = await openXblFetch<{
    titles?: Array<{
      titleId: string;
      name: string;
      achievement?: {
        currentAchievements: number;
        totalAchievements: number;
      };
    }>;
  }>(`/achievements/${xuid}`);

  if (!data?.titles) return null;

  return data.titles.map((t) => ({
    titleId: t.titleId,
    titleName: t.name,
    currentAchievements: t.achievement?.currentAchievements ?? 0,
    totalAchievements: t.achievement?.totalAchievements ?? 0,
  }));
}

// Determine if an achievement is considered "rare" based on rarity percentage
export function isXboxAchievementRare(rarityPercent: string | undefined): boolean {
  if (!rarityPercent) return false;
  const pct = parseFloat(rarityPercent);
  return !isNaN(pct) && pct < 10; // Under 10% = rare
}
