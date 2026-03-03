"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { invalidateUser } from "@/lib/cache";
import { createServiceClient, STORAGE_BUCKETS, getStorageUrl } from "@/lib/supabase";
import type { ActionResult } from "./log-game";

export async function deleteAccount(): Promise<ActionResult<void>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const userId = session.user.id;

  try {
    // 1. Collect game IDs where this user had a rating so we can
    //    recalculate community averages after their data is removed.
    const ratedLogs = await prisma.gameLog.findMany({
      where: { userId, rating: { not: null } },
      select: { gameId: true },
    });
    const affectedGameIds = [...new Set(ratedLogs.map((l) => l.gameId))];

    // 2. Delete the user — onDelete: Cascade handles all child records:
    //    GameLog, Review, ReviewLike, Comment, CommentLike, GameList,
    //    GameListLike, Follow, Activity, Notification, PlatformAccount,
    //    UserAchievement, Session, Account, MobileRefreshToken.
    await prisma.user.delete({ where: { id: userId } });

    // 3. Recalculate avgRating + ratingCount + ratingHistogram for
    //    every game the user had rated (their GameLog rows are now gone).
    if (affectedGameIds.length > 0) {
      await Promise.all(
        affectedGameIds.map(async (gameId) => {
          const remaining = await prisma.gameLog.findMany({
            where: { gameId, rating: { not: null } },
            select: { rating: true },
          });
          const ratings = remaining.map((l) => l.rating as number);
          const avg =
            ratings.length > 0
              ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length
              : 0;
          const histogram: Record<string, number> = {};
          ratings.forEach((r) => {
            const key = r.toFixed(1);
            histogram[key] = (histogram[key] ?? 0) + 1;
          });
          await prisma.game.update({
            where: { id: gameId },
            data: {
              avgRating: avg,
              ratingCount: ratings.length,
              ratingHistogram: ratings.length > 0 ? histogram : undefined,
            },
          });
        })
      );
    }

    return { success: true, data: undefined };
  } catch (error) {
    console.error("[deleteAccount]", error);
    return { success: false, error: "Failed to delete account. Please try again." };
  }
}

const profileSchema = z.object({
  displayName: z.string().min(1).max(60).trim().optional(),
  bio: z.string().max(300).trim().optional().nullable(),
  // avatarUrl and headerUrl are intentionally excluded — use uploadAvatar() instead.
  // Accepting arbitrary URLs here would allow users to set any external URL as their
  // avatar, creating a potential SSRF surface if the URL is ever fetched server-side.
  location: z.string().max(60).trim().optional().nullable(),
  website: z.string().url().max(200).optional().nullable(),
});

export type UpdateProfileInput = z.infer<typeof profileSchema>;

// Upload an avatar image to Supabase Storage and update the user's avatarUrl.
// Accepts a FormData with a single "file" field.
export async function uploadAvatar(
  formData: FormData
): Promise<ActionResult<{ avatarUrl: string }>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const file = formData.get("file");
  if (!(file instanceof File)) return { success: false, error: "No file provided." };

  // Validate type + size (max 2 MB)
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!allowed.includes(file.type)) {
    return { success: false, error: "File must be a JPEG, PNG, WebP, or GIF." };
  }
  if (file.size > 2 * 1024 * 1024) {
    return { success: false, error: "File must be under 2 MB." };
  }

  try {
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${session.user.id}/avatar.${ext}`;

    const supabase = createServiceClient();
    const { error } = await supabase.storage
      .from(STORAGE_BUCKETS.avatars)
      .upload(path, file, { upsert: true, contentType: file.type });

    if (error) throw error;

    const avatarUrl = getStorageUrl(STORAGE_BUCKETS.avatars, path);

    await prisma.user.update({
      where: { id: session.user.id },
      data: { avatarUrl },
    });

    if (session.user.username) invalidateUser(session.user.username);

    return { success: true, data: { avatarUrl } };
  } catch (error) {
    console.error("Failed to upload avatar:", error);
    return { success: false, error: "Upload failed. Please try again." };
  }
}

export async function updateProfile(
  input: UpdateProfileInput
): Promise<ActionResult<{ username: string }>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid input." };

  try {
    const updated = await prisma.user.update({
      where: { id: session.user.id },
      data: parsed.data,
      select: { username: true },
    });

    if (updated.username) invalidateUser(updated.username);

    return { success: true, data: { username: updated.username ?? "" } };
  } catch (error) {
    console.error("Failed to update profile:", error);
    return { success: false, error: "Failed to update profile." };
  }
}
