"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { exchangeNpssoForTokens } from "@/lib/psn";
import { getSteamPlayerSummary } from "@/lib/steam";
import { getXboxProfileByGamertag } from "@/lib/xbox";
import type { ExternalPlatform } from "@/lib/db";
import { enqueueJob } from "@/server/jobs/queue";
import type { ActionResult } from "@/server/actions/log-game";
import { encryptToken } from "@/lib/token-crypto";

// ============================================================
// Platform Account Linking Actions
// ============================================================

// ---- Steam ----
// NOTE: despite older comments, there is no Steam OpenID flow: the user types their
// SteamID64 and we do NOT verify they own it (see audit finding C15).
export async function linkSteamAccount(steamId: string): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "Not authenticated" };

  // SteamID64 is exactly 17 digits. Reject anything else before it reaches the
  // Steam API or the database.
  if (!/^\d{17}$/.test(steamId)) {
    return { success: false, error: "Steam ID must be the 17-digit number from steamid.io." };
  }

  try {
    // Fetch the player's profile to get their display name
    const profile = await getSteamPlayerSummary(steamId);
    const username = profile?.personaname ?? `Steam (${steamId.slice(-6)})`;

    const account = await prisma.platformAccount.upsert({
      where: { userId_platform: { userId: session.user.id, platform: "STEAM" } },
      create: {
        userId: session.user.id,
        platform: "STEAM",
        externalId: steamId,
        username,
        isPublic: true,
      },
      update: {
        externalId: steamId,
        username,
        updatedAt: new Date(),
      },
      select: { id: true },
    });

    // Trigger initial achievement sync in background
    await enqueueJob({
      type: "sync-steam-achievements",
      userId: session.user.id,
      payload: { userId: session.user.id, platformAccountId: account.id },
    });

    return { success: true, data: account };
  } catch (err) {
    console.error("[linkSteamAccount]", err);
    return { success: false, error: "Failed to link Steam account" };
  }
}

// ---- PSN ----
// PSN linking uses the user's NPSSO cookie token.
// Users can get it from: https://ca.account.sony.com/api/v1/ssocookie
// (visit that URL in a browser while logged in to PSN)
export async function linkPsnAccount(npsso: string): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "Not authenticated" };

  if (!npsso.trim()) return { success: false, error: "NPSSO token is required" };

  try {
    // Exchange NPSSO for PSN API tokens
    const tokens = await exchangeNpssoForTokens(npsso.trim());
    if (!tokens) {
      return { success: false, error: "Invalid NPSSO token. Please copy the correct value from your PSN account page." };
    }

    // Get profile info using the new access token
    const { getMyPsnProfile } = await import("@/lib/psn");
    const profile = await getMyPsnProfile(tokens.accessToken);
    if (!profile) {
      return { success: false, error: "Could not retrieve PSN profile. Is your PSN account public?" };
    }

    const tokenExpiresAt = new Date(Date.now() + tokens.expiresIn * 1000);

    const encryptedAccessToken  = encryptToken(tokens.accessToken);
    const encryptedRefreshToken = encryptToken(tokens.refreshToken);

    const account = await prisma.platformAccount.upsert({
      where: { userId_platform: { userId: session.user.id, platform: "PSN" } },
      create: {
        userId: session.user.id,
        platform: "PSN",
        externalId: profile.onlineId,
        username: profile.onlineId,
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        tokenExpiresAt,
        isPublic: true,
      },
      update: {
        externalId: profile.onlineId,
        username: profile.onlineId,
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        tokenExpiresAt,
        updatedAt: new Date(),
      },
      select: { id: true },
    });

    // Trigger initial trophy sync in background
    await enqueueJob({
      type: "sync-psn-trophies",
      userId: session.user.id,
      payload: { userId: session.user.id, platformAccountId: account.id },
    });

    return { success: true, data: account };
  } catch (err) {
    console.error("[linkPsnAccount]", err);
    return { success: false, error: "Failed to link PSN account" };
  }
}

// ---- Xbox ----
// Xbox linking uses the user's Gamertag. We look up the XUID via OpenXBL.
export async function linkXboxAccount(gamertag: string): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "Not authenticated" };

  const trimmedGamertag = gamertag.trim();
  if (!trimmedGamertag) return { success: false, error: "Gamertag is required" };

  try {
    const profile = await getXboxProfileByGamertag(trimmedGamertag);
    if (!profile) {
      return { success: false, error: "Xbox profile not found. Check your Gamertag and ensure your profile is public." };
    }

    const account = await prisma.platformAccount.upsert({
      where: { userId_platform: { userId: session.user.id, platform: "XBOX" } },
      create: {
        userId: session.user.id,
        platform: "XBOX",
        externalId: profile.xuid,
        username: profile.gamertag,
        isPublic: true,
      },
      update: {
        externalId: profile.xuid,
        username: profile.gamertag,
        updatedAt: new Date(),
      },
      select: { id: true },
    });

    // Trigger initial achievement sync in background
    await enqueueJob({
      type: "sync-xbox-achievements",
      userId: session.user.id,
      payload: { userId: session.user.id, platformAccountId: account.id },
    });

    return { success: true, data: account };
  } catch (err) {
    console.error("[linkXboxAccount]", err);
    return { success: false, error: "Failed to link Xbox account" };
  }
}

// ---- Unlink any platform ----
export async function unlinkPlatformAccount(
  platform: ExternalPlatform
): Promise<ActionResult<void>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "Not authenticated" };

  try {
    await prisma.platformAccount.delete({
      where: { userId_platform: { userId: session.user.id, platform } },
    });
    return { success: true, data: undefined };
  } catch (err) {
    console.error("[unlinkPlatformAccount]", err);
    return { success: false, error: "Failed to unlink account" };
  }
}

// ---- Manual sync trigger ----
export async function triggerAchievementSync(
  platform: ExternalPlatform,
  gameId?: string
): Promise<ActionResult<void>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "Not authenticated" };

  try {
    const account = await prisma.platformAccount.findUnique({
      where: { userId_platform: { userId: session.user.id, platform } },
      select: { id: true },
    });

    if (!account) {
      return { success: false, error: "No linked account for this platform" };
    }

    const jobType =
      platform === "STEAM"
        ? "sync-steam-achievements"
        : platform === "PSN"
          ? "sync-psn-trophies"
          : "sync-xbox-achievements";

    await enqueueJob({
      type: jobType,
      userId: session.user.id,
      payload: { userId: session.user.id, platformAccountId: account.id, gameId },
    });

    return { success: true, data: undefined };
  } catch (err) {
    console.error("[triggerAchievementSync]", err);
    return { success: false, error: "Failed to trigger sync" };
  }
}

// ---- Toggle achievement visibility ----
export async function togglePlatformAccountVisibility(
  platform: ExternalPlatform
): Promise<ActionResult<{ isPublic: boolean }>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "Not authenticated" };

  try {
    const account = await prisma.platformAccount.findUnique({
      where: { userId_platform: { userId: session.user.id, platform } },
      select: { id: true, isPublic: true },
    });

    if (!account) {
      return { success: false, error: "No linked account for this platform" };
    }

    const updated = await prisma.platformAccount.update({
      where: { id: account.id },
      data: { isPublic: !account.isPublic },
      select: { isPublic: true },
    });

    return { success: true, data: updated };
  } catch (err) {
    console.error("[togglePlatformAccountVisibility]", err);
    return { success: false, error: "Failed to update visibility" };
  }
}
