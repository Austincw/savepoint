// ============================================================
// PlayStation Network (PSN) Trophy Client
// Uses the `psn-api` npm package.
//
// Auth flow:
//   1. User provides NPSSO token (found in PSN website cookies:
//      visit https://ca.account.sony.com/api/v1/ssocookie in browser)
//   2. Exchange NPSSO → access code → auth tokens
//   3. Store accessToken + refreshToken in PlatformAccount
//   4. Refresh with exchangeRefreshTokenForAuthTokens when needed
//
// Trophy data:
//   - getTitleTrophies: trophy definitions (name, desc, icon, type)
//   - getUserTrophiesEarnedForTitle: user's earned status + rarity
//   - Merge both responses by trophyId for full info
// ============================================================

import {
  exchangeNpssoForCode,
  exchangeCodeForAccessToken,
  exchangeRefreshTokenForAuthTokens,
  getUserTrophiesEarnedForTitle,
  getTitleTrophies,
  getUserTrophyProfileSummary,
  getProfileFromAccountId,
} from "psn-api";
import type {
  AuthTokensResponse,
  ProfileFromAccountIdResponse,
} from "psn-api";

// ============================================================
// Types
// ============================================================

export interface PsnAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number; // seconds
}

export interface PsnTrophyDefinition {
  trophyId: number;
  trophyName: string | null;
  trophyDetail: string | null;
  trophyIconUrl: string | null;
  trophyType: "bronze" | "silver" | "gold" | "platinum";
  trophyHidden: boolean;
}

export interface PsnEarnedTrophy {
  trophyId: number;
  earned: boolean;
  earnedDateTime?: string; // ISO string
  trophyType: "bronze" | "silver" | "gold" | "platinum";
  trophyRare?: number; // 0=common, 1=uncommon, 2=rare, 3=very rare
  trophyEarnedRate?: string; // % as string, e.g. "12.5"
}

export interface PsnProfile {
  onlineId: string; // PSN username — used as externalId
  avatarUrl: string | null;
}

// Trophy type → points (approximate PSN trophy values used for sorting)
export const PSN_TROPHY_POINTS: Record<string, number> = {
  bronze: 1,
  silver: 2,
  gold: 3,
  platinum: 4,
};

// ============================================================
// Auth Functions
// ============================================================

// Exchange NPSSO token for PSN API auth tokens.
// NPSSO is obtained from visiting:
// https://ca.account.sony.com/api/v1/ssocookie in a browser logged in to PSN.
export async function exchangeNpssoForTokens(
  npsso: string
): Promise<PsnAuthTokens | null> {
  try {
    const accessCode = await exchangeNpssoForCode(npsso);
    const authTokens = await exchangeCodeForAccessToken(accessCode);
    return tokensToPsn(authTokens);
  } catch (err) {
    console.error("[PSN] Failed to exchange NPSSO:", err);
    return null;
  }
}

// Refresh an expired access token using the refresh token
export async function refreshPsnTokens(
  refreshToken: string
): Promise<PsnAuthTokens | null> {
  try {
    const authTokens = await exchangeRefreshTokenForAuthTokens(refreshToken);
    return tokensToPsn(authTokens);
  } catch (err) {
    console.error("[PSN] Failed to refresh tokens:", err);
    return null;
  }
}

function tokensToPsn(tokens: AuthTokensResponse): PsnAuthTokens {
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresIn: tokens.expiresIn,
  };
}

// ============================================================
// Profile Functions
// ============================================================

// Get the authenticated user's own profile (pass "me" as accountId)
export async function getMyPsnProfile(
  accessToken: string
): Promise<PsnProfile | null> {
  try {
    const profile: ProfileFromAccountIdResponse = await getProfileFromAccountId(
      { accessToken },
      "me"
    );
    const avatarUrl =
      profile.avatars?.find((a) => a.size === "m")?.url ?? null;
    return { onlineId: profile.onlineId, avatarUrl };
  } catch (err) {
    console.error("[PSN] Failed to get profile:", err);
    return null;
  }
}

// ============================================================
// Trophy Functions
// ============================================================

// Get trophy definitions (name, desc, icon, type) for a PSN game title.
// npCommunicationId: e.g. "PPSA01560_00" (PS5) or "NPWR12345_00" (PS3/PS4)
// npServiceName: "trophy" for PS3/PS4/Vita, "trophy2" for PS5
export async function getPsnTitleTrophies(
  accessToken: string,
  npCommunicationId: string,
  npServiceName: "trophy" | "trophy2" = "trophy2"
): Promise<PsnTrophyDefinition[] | null> {
  try {
    const result = await getTitleTrophies(
      { accessToken },
      npCommunicationId,
      "all",
      { npServiceName }
    );

    return (result.trophies ?? []).map((t) => ({
      trophyId: t.trophyId,
      trophyName: t.trophyName ?? null,
      trophyDetail: t.trophyDetail ?? null,
      trophyIconUrl: t.trophyIconUrl ?? null,
      trophyType: (t.trophyType as PsnTrophyDefinition["trophyType"]) ?? "bronze",
      trophyHidden: t.trophyHidden ?? false,
    }));
  } catch (err) {
    console.error("[PSN] Failed to get title trophies:", err);
    return null;
  }
}

// Get the authenticated user's earned trophies for a specific game title.
// accountId: pass "me" for the authenticated user, or a numeric account ID for other users.
export async function getPsnUserTrophies(
  accessToken: string,
  accountId: string,
  npCommunicationId: string,
  npServiceName: "trophy" | "trophy2" = "trophy2"
): Promise<PsnEarnedTrophy[] | null> {
  try {
    const result = await getUserTrophiesEarnedForTitle(
      { accessToken },
      accountId,
      npCommunicationId,
      "all",
      { npServiceName }
    );

    return (result.trophies ?? []).map((t) => ({
      trophyId: t.trophyId,
      earned: t.earned ?? false,
      earnedDateTime: t.earnedDateTime,
      trophyType: (t.trophyType as PsnEarnedTrophy["trophyType"]) ?? "bronze",
      trophyRare: t.trophyRare,
      trophyEarnedRate: t.trophyEarnedRate,
    }));
  } catch (err) {
    console.error("[PSN] Failed to get user trophies:", err);
    return null;
  }
}

// Get user's overall trophy summary
export async function getPsnTrophySummary(
  accessToken: string,
  accountId: string
) {
  try {
    return await getUserTrophyProfileSummary({ accessToken }, accountId);
  } catch (err) {
    console.error("[PSN] Failed to get trophy summary:", err);
    return null;
  }
}
