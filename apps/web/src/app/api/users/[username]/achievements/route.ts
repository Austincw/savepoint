import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { getUserByUsername } from "@/server/queries/users";
import { getUserAchievementsPage } from "@/server/queries/platform-accounts";
import type { ExternalPlatform } from "@/generated/prisma/client";
import { parsePageSize } from "@/lib/pagination";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ username: string }>;
}

// GET /api/users/[username]/achievements?platform=STEAM&cursor=<id>&limit=30
export async function GET(req: NextRequest, context: RouteContext) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { username } = await context.params;
  const profile = await getUserByUsername(username);
  if (!profile) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const { searchParams } = req.nextUrl;
  const platformParam = searchParams.get("platform")?.toUpperCase() ?? null;
  if (platformParam && !["STEAM", "PSN", "XBOX"].includes(platformParam)) {
    return NextResponse.json({ error: "Invalid platform." }, { status: 400 });
  }
  const platform = platformParam as ExternalPlatform | null;
  const cursor = searchParams.get("cursor") ?? undefined;
  const limit = parsePageSize(searchParams.get("limit"), 30);

  const viewer = await getSessionUser(req);

  const { data, nextCursor } = await getUserAchievementsPage(
    profile.id,
    { platform: platform ?? undefined, cursor, limit, viewerIsOwner: viewer?.id === profile.id }
  );

  const items = data.map((ua) => ({
    id: ua.id,
    earnedAt: ua.earnedAt.toISOString(),
    isSpoiler: ua.isSpoiler,
    achievement: {
      id: ua.achievement.id,
      title: ua.achievement.title,
      description: ua.achievement.description,
      iconUrl: ua.achievement.iconUrl,
      platform: ua.achievement.platform,
      isRare: ua.achievement.isRare,
      rarityPct: ua.achievement.rarityPct,
      points: ua.achievement.points,
      game: ua.achievement.game,
    },
  }));

  return NextResponse.json({
    items,
    nextCursor: nextCursor ?? null,
  });
}
