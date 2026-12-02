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
