import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { enqueueJob } from "@/server/jobs/queue";
import { isBlockedEitherWay } from "@/server/queries/safety";
import { invalidateUser, invalidateFollowerFeeds } from "@/lib/cache";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ username: string }>;
}

// POST /api/users/[username]/follow — toggle follow/unfollow
export async function POST(req: NextRequest, context: RouteContext) {
  const viewer = await getSessionUser(req);
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", viewer.id);
  if (limited) return limited;

  const { username } = await context.params;

  const target = await prisma.user.findUnique({
    where: { username },
    select: { id: true, username: true, displayName: true, name: true, avatarUrl: true, image: true },
  });
  if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (target.id === viewer.id) return NextResponse.json({ error: "You cannot follow yourself." }, { status: 422 });

  const followerId = viewer.id;
  const followingId = target.id;

  const existing = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId, followingId } },
  });

  if (existing) {
    await prisma.follow.delete({ where: { followerId_followingId: { followerId, followingId } } });
    await invalidateFollowerFeeds([followerId]);
    if (viewer.username) invalidateUser(viewer.username);
    if (target.username) invalidateUser(target.username);
    return NextResponse.json({ following: false });
  }

  // No new follow while either person has blocked the other (same answer as a missing user)
  if (await isBlockedEitherWay(followerId, followingId)) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  await prisma.follow.create({ data: { followerId, followingId } });

  await prisma.activity.create({ data: { userId: followerId, type: "FOLLOW_USER", targetUserId: followingId } });

  const follower = await prisma.user.findUnique({
    where: { id: followerId },
    select: { username: true, displayName: true, name: true, avatarUrl: true, image: true },
  });

  await enqueueJob({
    type: "send-notification",
    payload: {
      recipientId: followingId,
      type: "NEW_FOLLOWER",
      actorId: followerId,
      actorName: follower?.displayName ?? follower?.name ?? follower?.username ?? "Someone",
      actorAvatar: follower?.avatarUrl ?? follower?.image ?? undefined,
      message: "started following you",
      linkUrl: `/${follower?.username}`,
    },
  });

  await invalidateFollowerFeeds([followerId]);
  if (viewer.username) invalidateUser(viewer.username);
  if (target.username) invalidateUser(target.username);

  return NextResponse.json({ following: true });
}
