import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { getUserByUsername, getUserStats } from "@/server/queries/users";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ username: string }>;
}

// GET /api/users/[username] — public profile + stats + follow status
export async function GET(req: NextRequest, context: RouteContext) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { username } = await context.params;

  const [profile, viewer] = await Promise.all([
    getUserByUsername(username),
    getSessionUser(req),
  ]);

  if (!profile) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const [stats, isFollowing] = await Promise.all([
    getUserStats(profile.id),
    viewer?.id
      ? prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: viewer.id, followingId: profile.id } },
          select: { followerId: true },
        }).then(Boolean)
      : false,
  ]);

  return NextResponse.json({ ...profile, stats, isFollowing, isOwnProfile: viewer?.id === profile.id });
}
