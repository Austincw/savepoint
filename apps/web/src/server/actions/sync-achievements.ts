"use server";

import { prisma } from "@/lib/prisma";
import {
  getSteamAchievementSchema,
  getPlayerSteamAchievements,
  isSteamProfilePublic,
} from "@/lib/steam";
import type { SyncAchievementsPayload } from "@/server/jobs/queue";
import { encryptToken, decryptToken } from "@/lib/token-crypto";

// ============================================================
// Achievement Sync Actions
//
// These are called by the job queue — not directly by users.
// Each platform has its own sync function with the same signature
// so the queue.ts dispatcher stays clean.
//
// Each sync:
// 1. Fetches achievement definitions for the game (if not already in DB)
// 2. Fetches the user's earned achievements from the platform
// 3. Upserts UserAchievement rows
// 4. Updates the PlatformAccount.syncedAt timestamp
//
// Designed to be idempotent — can be run multiple times safely.
// ============================================================

// ---- Steam ----

export async function syncSteamAchievements(
  payload: SyncAchievementsPayload
): Promise<void> {
  const { userId, platformAccountId, gameId } = payload;

  const account = await prisma.platformAccount.findUnique({
    where: { id: platformAccountId },
  });

  if (!account || account.platform !== "STEAM") return;
  if (account.userId !== userId) {
    console.error(`[Steam sync] platformAccount ${platformAccountId} does not belong to user ${userId}`);
    return;
  }

  // Verify the Steam profile is public (required for achievement API)
  const isPublic = await isSteamProfilePublic(account.externalId);
  if (!isPublic) {
    console.warn(`Steam profile ${account.externalId} is not public — cannot sync achievements`);
    return;
  }

  // Get all games with a Steam App ID that this user has logged
  const gamesToSync = await prisma.game.findMany({
    where: {
      steamAppId: { not: null },
      ...(gameId ? { id: gameId } : {}),
      gameLogs: { some: { userId } },
    },
    select: { id: true, steamAppId: true },
  });

  for (const game of gamesToSync) {
    if (!game.steamAppId) continue;

    await syncSteamGameAchievements({
      userId,
      platformAccountId,
      gameId: game.id,
      steamAppId: game.steamAppId,
      steamUserId: account.externalId,
    });
  }

  // Update sync timestamp
  await prisma.platformAccount.update({
    where: { id: platformAccountId },
    data: { syncedAt: new Date() },
  });
}

async function syncSteamGameAchievements(opts: {
  userId: string;
  platformAccountId: string;
  gameId: string;
  steamAppId: number;
  steamUserId: string;
}) {
  const { userId, platformAccountId, gameId, steamAppId, steamUserId } = opts;

  // 1. Fetch achievement schema (definitions) — cache-friendly, rarely changes
  const schema = await getSteamAchievementSchema(steamAppId);
  if (!schema || schema.length === 0) return;

  // 2. Upsert achievement definitions into local DB
  for (const achDef of schema) {
    await prisma.achievement.upsert({
      where: {
        gameId_platform_externalId: {
          gameId,
          platform: "STEAM",
          externalId: achDef.name,
        },
      },
      create: {
        gameId,
        platform: "STEAM",
        externalId: achDef.name,
        title: achDef.displayName || achDef.name,
        description: achDef.description || null,
        iconUrl: achDef.icon || null,
        lockedIconUrl: achDef.icongray || null,
        isRare: false, // Updated below if we have rarity data
      },
      update: {
        title: achDef.displayName || achDef.name,
        description: achDef.description || null,
        iconUrl: achDef.icon || null,
        lockedIconUrl: achDef.icongray || null,
      },
    });
  }

  // 3. Fetch user's earned achievements from Steam
  const playerAchievements = await getPlayerSteamAchievements(steamUserId, steamAppId);
  if (!playerAchievements) return;

  const earned = playerAchievements.filter(
    (a) => a.achieved === 1 && a.unlocktime > 0
  );

  // 4. Upsert UserAchievement rows for earned achievements
  for (const earned_ach of earned) {
    const achievement = await prisma.achievement.findUnique({
      where: {
        gameId_platform_externalId: {
          gameId,
          platform: "STEAM",
          externalId: earned_ach.apiname,
        },
      },
      select: { id: true },
    });

    if (!achievement) continue;

    await prisma.userAchievement.upsert({
      where: { userId_achievementId: { userId, achievementId: achievement.id } },
      create: {
        userId,
        achievementId: achievement.id,
        platformAccountId,
        earnedAt: new Date(earned_ach.unlocktime * 1000),
        syncedAt: new Date(),
      },
      update: {
        earnedAt: new Date(earned_ach.unlocktime * 1000),
        syncedAt: new Date(),
      },
    });
  }
}

// ---- PSN (PlayStation) ----

export async function syncPsnTrophies(
  payload: SyncAchievementsPayload
): Promise<void> {
  const { userId, platformAccountId, gameId } = payload;

  const account = await prisma.platformAccount.findUnique({
    where: { id: platformAccountId },
  });

  if (!account || account.platform !== "PSN") return;
  if (account.userId !== userId) {
    console.error(`[PSN sync] platformAccount ${platformAccountId} does not belong to user ${userId}`);
    return;
  }
  if (!account.accessToken) {
    console.warn("[PSN sync] No access token stored for account", platformAccountId);
    return;
  }

  const { getPsnTitleTrophies, getPsnUserTrophies, PSN_TROPHY_POINTS, refreshPsnTokens } = await import("@/lib/psn");

  // Decrypt stored tokens before use
  let accessToken = decryptToken(account.accessToken);

  // Refresh token if expired or close to expiry
  if (
    account.tokenExpiresAt &&
    account.tokenExpiresAt.getTime() - Date.now() < 5 * 60 * 1000 &&
    account.refreshToken
  ) {
    const decryptedRefreshToken = decryptToken(account.refreshToken);
    const refreshed = await refreshPsnTokens(decryptedRefreshToken);
    if (refreshed) {
      accessToken = refreshed.accessToken;
      // Re-encrypt new tokens before writing back to DB
      await prisma.platformAccount.update({
        where: { id: platformAccountId },
        data: {
          accessToken: encryptToken(refreshed.accessToken),
          refreshToken: encryptToken(refreshed.refreshToken),
          tokenExpiresAt: new Date(Date.now() + refreshed.expiresIn * 1000),
        },
      });
    }
  }

  // Use "me" for the authenticated user's trophy data — the access token identifies them.
  // externalId stores the PSN onlineId (username) for display; not needed for API calls.

  // Get games to sync — Games in local DB that have a PSN title mapping
  // PSN uses a "communicationId" stored in game metadata or matched by title.
  // For MVP: sync games where user has a GameLog and we have PSN achievement records.
  // The game must have been added to Achievement table manually or via previous sync.
  const existingAchievementGames = await prisma.achievement.findMany({
    where: {
      platform: "PSN",
      ...(gameId ? { gameId } : {}),
      game: { gameLogs: { some: { userId } } },
    },
    select: { gameId: true, externalId: true },
    distinct: ["gameId"],
  });

  // For each game that already has PSN achievement definitions, sync earned status
  for (const { gameId: gId, externalId } of existingAchievementGames) {
    // externalId for PSN achievements is "titleId:trophyId" format
    // Extract titleId from the first achievement's externalId
    const titleId = externalId.split(":")[0];
    if (!titleId) continue;

    const npServiceName = titleId.startsWith("PPSA") ? "trophy2" : "trophy";

    const earnedTrophies = await getPsnUserTrophies(
      accessToken,
      "me",
      titleId,
      npServiceName
    );
    if (!earnedTrophies) continue;

    for (const trophy of earnedTrophies) {
      if (!trophy.earned || !trophy.earnedDateTime) continue;

      const trophyExternalId = `${titleId}:${trophy.trophyId}`;
      const achievement = await prisma.achievement.findUnique({
        where: {
          gameId_platform_externalId: {
            gameId: gId,
            platform: "PSN",
            externalId: trophyExternalId,
          },
        },
        select: { id: true },
      });

      if (!achievement) continue;

      await prisma.userAchievement.upsert({
        where: { userId_achievementId: { userId, achievementId: achievement.id } },
        create: {
          userId,
          achievementId: achievement.id,
          platformAccountId,
          earnedAt: new Date(trophy.earnedDateTime),
          syncedAt: new Date(),
        },
        update: {
          earnedAt: new Date(trophy.earnedDateTime),
          syncedAt: new Date(),
        },
      });
    }
  }

  await prisma.platformAccount.update({
    where: { id: platformAccountId },
    data: { syncedAt: new Date() },
  });
}

// Sync PSN trophy definitions for a specific game (call when adding a game)
export async function syncPsnTrophyDefinitions(opts: {
  gameId: string;
  psnTitleId: string;   // e.g. "PPSA01560_00" for PS5, "NPWR12345_00" for PS4
  accessToken: string;
}): Promise<void> {
  const { gameId, psnTitleId, accessToken } = opts;
  const { getPsnTitleTrophies, PSN_TROPHY_POINTS } = await import("@/lib/psn");

  const npServiceName = psnTitleId.startsWith("PPSA") ? "trophy2" : "trophy";
  const trophies = await getPsnTitleTrophies(accessToken, psnTitleId, npServiceName);
  if (!trophies) return;

  for (const trophy of trophies) {
    const externalId = `${psnTitleId}:${trophy.trophyId}`;
    // TitleThinTrophy doesn't include rarity — set null; will be filled on first earned sync
    const rarityPct = NaN;

    await prisma.achievement.upsert({
      where: {
        gameId_platform_externalId: {
          gameId,
          platform: "PSN",
          externalId,
        },
      },
      create: {
        gameId,
        platform: "PSN",
        externalId,
        title: trophy.trophyName ?? `Trophy ${trophy.trophyId}`,
        description: trophy.trophyDetail ?? null,
        iconUrl: trophy.trophyIconUrl ?? null,
        isRare: rarityPct < 10,
        rarityPct: isNaN(rarityPct) ? null : rarityPct,
        points: PSN_TROPHY_POINTS[trophy.trophyType] ?? 1,
      },
      update: {
        title: trophy.trophyName ?? `Trophy ${trophy.trophyId}`,
        description: trophy.trophyDetail ?? null,
        iconUrl: trophy.trophyIconUrl ?? null,
        isRare: rarityPct < 10,
        rarityPct: isNaN(rarityPct) ? null : rarityPct,
      },
    });
  }
}

// ---- Xbox ----

export async function syncXboxAchievements(
  payload: SyncAchievementsPayload
): Promise<void> {
  const { userId, platformAccountId, gameId } = payload;

  const account = await prisma.platformAccount.findUnique({
    where: { id: platformAccountId },
  });

  if (!account || account.platform !== "XBOX") return;
  if (account.userId !== userId) {
    console.error(`[Xbox sync] platformAccount ${platformAccountId} does not belong to user ${userId}`);
    return;
  }

  const { getXboxTitleAchievements, getXboxPlayerTitles, isXboxAchievementRare } =
    await import("@/lib/xbox");

  const xuid = account.externalId;

  if (gameId) {
    // Sync a specific game — look up its Xbox title ID from existing Achievement records
    const firstAchievement = await prisma.achievement.findFirst({
      where: { gameId, platform: "XBOX" },
      select: { externalId: true },
    });

    if (firstAchievement) {
      const titleId = firstAchievement.externalId.split(":")[0];
      if (titleId) {
        await syncXboxGameAchievements({ userId, platformAccountId, gameId, xuid, titleId });
      }
    }
  } else {
    // Sync all games — get player's titles from Xbox then match against local DB
    const titles = await getXboxPlayerTitles(xuid);
    if (!titles) return;

    for (const title of titles) {
      if (title.currentAchievements === 0) continue;

      // Try to find matching game in local DB by Xbox title ID
      const existingAchievements = await prisma.achievement.findFirst({
        where: { platform: "XBOX", externalId: { startsWith: `${title.titleId}:` } },
        select: { gameId: true },
      });

      if (existingAchievements?.gameId) {
        await syncXboxGameAchievements({
          userId,
          platformAccountId,
          gameId: existingAchievements.gameId,
          xuid,
          titleId: title.titleId,
        });
      }
    }
  }

  await prisma.platformAccount.update({
    where: { id: platformAccountId },
    data: { syncedAt: new Date() },
  });
}

async function syncXboxGameAchievements(opts: {
  userId: string;
  platformAccountId: string;
  gameId: string;
  xuid: string;
  titleId: string;
}) {
  const { userId, platformAccountId, gameId, xuid, titleId } = opts;
  const { getXboxTitleAchievements, isXboxAchievementRare } = await import("@/lib/xbox");

  const achievements = await getXboxTitleAchievements(xuid, titleId);
  if (!achievements) return;

  for (const ach of achievements) {
    const externalId = `${titleId}:${ach.id}`;
    const isRare = isXboxAchievementRare(ach.rarityCurrentPercent);
    const rarityPct = ach.rarityCurrentPercent ? parseFloat(ach.rarityCurrentPercent) : null;

    // Upsert achievement definition
    const achievement = await prisma.achievement.upsert({
      where: {
        gameId_platform_externalId: {
          gameId,
          platform: "XBOX",
          externalId,
        },
      },
      create: {
        gameId,
        platform: "XBOX",
        externalId,
        title: ach.name,
        description: ach.description || null,
        iconUrl: ach.imageUrl ?? null,
        isRare,
        rarityPct: rarityPct && !isNaN(rarityPct) ? rarityPct : null,
        points: ach.gamerscore,
      },
      update: {
        title: ach.name,
        description: ach.description || null,
        iconUrl: ach.imageUrl ?? null,
        isRare,
        rarityPct: rarityPct && !isNaN(rarityPct) ? rarityPct : null,
        points: ach.gamerscore,
      },
      select: { id: true },
    });

    // Upsert user earned status
    if (ach.progressState === "Achieved" && ach.timeUnlocked) {
      const earnedAt = new Date(ach.timeUnlocked);
      if (!isNaN(earnedAt.getTime())) {
        await prisma.userAchievement.upsert({
          where: { userId_achievementId: { userId, achievementId: achievement.id } },
          create: {
            userId,
            achievementId: achievement.id,
            platformAccountId,
            earnedAt,
            syncedAt: new Date(),
          },
          update: { earnedAt, syncedAt: new Date() },
        });
      }
    }
  }
}
