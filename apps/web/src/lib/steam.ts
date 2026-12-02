// ============================================================
// Steam Web API Client
// Valve's official API — no rate limit documented but treat with respect.
// Used for: PC game metadata, achievement definitions, player achievements.
// ============================================================

const STEAM_API_BASE = "https://api.steampowered.com";

export interface SteamAchievementSchema {
  gameName: string;
  gameVersion: string;
  availableGameStats: {
    achievements: Array<{
      name: string;          // API ID
      defaultvalue: number;
      displayName: string;   // Display title
      hidden: number;        // 0 = visible, 1 = hidden until unlocked
      description: string;
      icon: string;          // URL for unlocked icon
      icongray: string;      // URL for locked (gray) icon
    }>;
  };
}

export interface SteamPlayerAchievement {
  apiname: string;
  achieved: number;   // 0 or 1
  unlocktime: number; // Unix timestamp (0 if not achieved)
  name?: string;      // Display name (only present if include_display_info=1)
  description?: string;
}

export interface SteamPlayerSummary {
  steamid: string;
  communityvisibilitystate: number; // 3 = public, 1/2 = private
  profilestate: number;
  personaname: string;
  profileurl: string;
  avatar: string;
  avatarmedium: string;
  avatarfull: string;
  personastate: number;
  gameid?: string;               // Current game if playing
  gameextrainfo?: string;
  loccountrycode?: string;
}

// ============================================================
// API Functions
// ============================================================

function steamApiUrl(endpoint: string, params: Record<string, string>): string {
  const url = new URL(`${STEAM_API_BASE}/${endpoint}`);
  url.searchParams.set("key", process.env.STEAM_API_KEY!);
  url.searchParams.set("format", "json");
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return url.toString();
}

// Get achievement schema (definitions) for a Steam game
export async function getSteamAchievementSchema(
  appId: number
): Promise<SteamAchievementSchema["availableGameStats"]["achievements"] | null> {
  try {
    const url = steamApiUrl("ISteamUserStats/GetSchemaForGame/v2", {
      appid: appId.toString(),
      l: "en",
    });

    const res = await fetch(url, { next: { revalidate: 60 * 60 * 24 } });
    if (!res.ok) return null;

    const data: { game?: SteamAchievementSchema } = await res.json();
    return data.game?.availableGameStats?.achievements ?? null;
  } catch {
    return null;
  }
}

// Get a player's earned achievements for a specific game
// Requires: public Steam profile and game ownership
export async function getPlayerSteamAchievements(
  steamId: string,
  appId: number
): Promise<SteamPlayerAchievement[] | null> {
  try {
    const url = steamApiUrl("ISteamUserStats/GetPlayerAchievements/v1", {
      steamid: steamId,
      appid: appId.toString(),
      l: "en",
      include_display_info: "1",
    });

    const res = await fetch(url, { cache: "no-store" }); // Always fresh for user data
    if (!res.ok) return null;

    const data: {
      playerstats: {
        success: boolean;
        achievements?: SteamPlayerAchievement[];
      };
    } = await res.json();

    return data.playerstats.success
      ? (data.playerstats.achievements ?? null)
      : null;
  } catch {
    return null;
  }
}

// Get player profile information by Steam ID
export async function getSteamPlayerSummary(
  steamId: string
): Promise<SteamPlayerSummary | null> {
  try {
    const url = steamApiUrl("ISteamUser/GetPlayerSummaries/v2", {
      steamids: steamId,
    });

    const res = await fetch(url, { next: { revalidate: 300 } });
    if (!res.ok) return null;

    const data: {
      response: { players: SteamPlayerSummary[] };
    } = await res.json();

    return data.response.players[0] ?? null;
  } catch {
    return null;
  }
}

// Validate that a Steam profile is public (needed for achievement sync)
export async function isSteamProfilePublic(steamId: string): Promise<boolean> {
  const player = await getSteamPlayerSummary(steamId);
  // communityvisibilitystate 3 = public profile
  return player?.communityvisibilitystate === 3;
}
