"use server";

import { isBlockedEitherWay } from "@/server/queries/safety";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enqueueJob } from "@/server/jobs/queue";
import { invalidateUser, invalidateFollowerFeeds } from "@/lib/cache";
import type { ActionResult } from "./log-game";
import { guardAction } from "@/lib/action-guard";

// Toggle follow/unfollow for a user
export async function toggleFollow(
  targetUserId: string
): Promise<ActionResult<{ following: boolean }>> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

  const tooFast = await guardAction(session.user.id);
  if (tooFast) return tooFast;

  const followerId = session.user.id;

  if (followerId === targetUserId) {
    return { success: false, error: "You cannot follow yourself." };
  }

  try {
    const existing = await prisma.follow.findUnique({
      where: {
        followerId_followingId: { followerId, followingId: targetUserId },
      },
    });

    if (existing) {
      // Unfollow
      await prisma.follow.delete({
        where: {
          followerId_followingId: { followerId, followingId: targetUserId },
        },
      });

      // Invalidate the follower's feed so they stop seeing the unfollowed user's content
      await invalidateFollowerFeeds([followerId]);

      return { success: true, data: { following: false } };
    } else {
      // No new follow while either person has blocked the other
      if (await isBlockedEitherWay(followerId, targetUserId)) {
        return { success: false, error: "User not found." };
      }

      // Follow — fetch both users in parallel for activity metadata + notifications
      const [follower, targetUser] = await Promise.all([
        prisma.user.findUnique({
          where: { id: followerId },
          select: { username: true, displayName: true, name: true, avatarUrl: true, image: true },
        }),
        prisma.user.findUnique({
          where: { id: targetUserId },
          select: { username: true, displayName: true, name: true },
        }),
      ]);

      await prisma.follow.create({
        data: { followerId, followingId: targetUserId },
      });

      // Record activity — store target user name in metadata so the feed can
      // display "Alex followed Jordan" without a separate DB join.
      await prisma.activity.create({
        data: {
          userId: followerId,
          type: "FOLLOW_USER",
          targetUserId,
          metadata: {
            targetUsername: targetUser?.username ?? null,
            targetDisplayName: targetUser?.displayName ?? targetUser?.name ?? targetUser?.username ?? null,
          },
        },
      });

      await enqueueJob({
        type: "send-notification",
        payload: {
          recipientId: targetUserId,
          type: "NEW_FOLLOWER",
          actorId: followerId,
          actorName: follower?.displayName ?? follower?.name ?? follower?.username ?? "Someone",
          actorAvatar: follower?.avatarUrl ?? follower?.image ?? undefined,
          message: `started following you`,
          linkUrl: `/${follower?.username}`,
        },
      });

      // Invalidate the follower's feed cache (they now see the new followee's content)
      await invalidateFollowerFeeds([followerId]);

      // Invalidate profile caches for both users (follower/following counts change)
      if (follower?.username) invalidateUser(follower.username);
      if (targetUser?.username) invalidateUser(targetUser.username);

      return { success: true, data: { following: true } };
    }
  } catch (error) {
    console.error("Failed to toggle follow:", error);
    return { success: false, error: "Failed to update. Please try again." };
  }
}
