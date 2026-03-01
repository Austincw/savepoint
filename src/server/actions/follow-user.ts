"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enqueueJob } from "@/server/jobs/queue";
import { invalidateUser, invalidateFollowerFeeds } from "@/lib/cache";
import type { ActionResult } from "./log-game";

// Toggle follow/unfollow for a user
export async function toggleFollow(
  targetUserId: string
): Promise<ActionResult<{ following: boolean }>> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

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
      // Follow
      await prisma.follow.create({
        data: { followerId, followingId: targetUserId },
      });

      // Record activity
      await prisma.activity.create({
        data: {
          userId: followerId,
          type: "FOLLOW_USER",
          targetUserId,
        },
      });

      // Notify the followed user (via job queue — non-blocking)
      const follower = await prisma.user.findUnique({
        where: { id: followerId },
        select: { username: true, displayName: true, name: true, avatarUrl: true, image: true },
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
      const [followerUser, targetUser] = await Promise.all([
        prisma.user.findUnique({ where: { id: followerId }, select: { username: true } }),
        prisma.user.findUnique({ where: { id: targetUserId }, select: { username: true } }),
      ]);

      if (followerUser?.username) invalidateUser(followerUser.username);
      if (targetUser?.username) invalidateUser(targetUser.username);

      return { success: true, data: { following: true } };
    }
  } catch (error) {
    console.error("Failed to toggle follow:", error);
    return { success: false, error: "Failed to update. Please try again." };
  }
}
