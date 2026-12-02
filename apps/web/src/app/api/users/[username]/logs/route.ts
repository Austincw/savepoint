import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { getUserByUsername } from "@/server/queries/users";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/session";
import type { CompletionStatus } from "@/lib/db";
import { parsePageSize } from "@/lib/pagination";

const VALID_STATUSES = ["PLAYING", "BEATEN", "COMPLETED", "DROPPED", "WANT_TO_PLAY", "BACKLOG", "SHELVED"];

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ username: string }>;
}

// GET /api/users/[username]/logs?status=BEATEN&cursor=<base64>&limit=20
export async function GET(req: NextRequest, context: RouteContext) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { username } = await context.params;
  const profile = await getUserByUsername(username);
  if (!profile) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const viewer = await getSessionUser(req);
  const isOwn = viewer?.id === profile.id;

  const { searchParams } = req.nextUrl;
  const status = searchParams.get("status");
  const cursor = searchParams.get("cursor");
  const limit = parsePageSize(searchParams.get("limit"), 20);

  const safeStatus = status && VALID_STATUSES.includes(status) ? (status as CompletionStatus) : undefined;

  const where = {
    userId: profile.id,
    ...(safeStatus ? { status: safeStatus } : {}),
    ...(!isOwn ? { isPrivate: false } : {}),
    ...(cursor ? { updatedAt: { lt: new Date(Buffer.from(cursor, "base64url").toString()) } } : {}),
  };

  const logs = await prisma.gameLog.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: limit + 1,
    select: {
      id: true,
      status: true,
      rating: true,
      playtimeMinutes: true,
      startDate: true,
      endDate: true,
      isPrivate: true,
      updatedAt: true,
      platforms: { select: { platformId: true } },
      game: { select: { id: true, slug: true, title: true, coverUrl: true, releaseDate: true } },
    },
  });

  const hasMore = logs.length > limit;
  const items = hasMore ? logs.slice(0, limit) : logs;
  const nextCursor = hasMore
    ? Buffer.from(items[items.length - 1].updatedAt.toISOString()).toString("base64url")
    : null;

  return NextResponse.json({ items, nextCursor });
}
