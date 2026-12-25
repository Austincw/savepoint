import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { getUserByUsername } from "@/server/queries/users";
import { prisma } from "@/lib/prisma";
import { MENTIONS_SELECT, toMentionList } from "@/lib/mentions";
import { getSessionUser } from "@/lib/session";
import { parsePageSize } from "@/lib/pagination";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ username: string }>;
}

// GET /api/users/[username]/reviews?cursor=<base64>&limit=20
export async function GET(req: NextRequest, context: RouteContext) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { username } = await context.params;
  const profile = await getUserByUsername(username);
  if (!profile) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const viewer = await getSessionUser(req);
  const isOwn = viewer?.id === profile.id;

  const { searchParams } = req.nextUrl;
  const cursor = searchParams.get("cursor");
  const limit = parsePageSize(searchParams.get("limit"), 20);

  const where = {
    userId: profile.id,
    deletedAt: null,
    ...(!isOwn ? { isPrivate: false } : {}),
    ...(cursor ? { publishedAt: { lt: new Date(Buffer.from(cursor, "base64url").toString()) } } : {}),
  };

  const reviews = await prisma.review.findMany({
    where,
    orderBy: { publishedAt: "desc" },
    take: limit + 1,
    select: {
      id: true,
      body: true,
      rating: true,
      hasSpoilers: true,
      isPrivate: true,
      publishedAt: true,
      updatedAt: true,
      _count: { select: { likes: true } },
      ...MENTIONS_SELECT,
      game: { select: { id: true, slug: true, title: true, coverUrl: true } },
    },
  });

  const hasMore = reviews.length > limit;
  const items = hasMore ? reviews.slice(0, limit) : reviews;
  const nextCursor = hasMore
    ? Buffer.from(items[items.length - 1].publishedAt.toISOString()).toString("base64url")
    : null;

  return NextResponse.json({
    items: items.map(({ mentions, ...review }) => ({ ...review, mentions: toMentionList(mentions) })),
    nextCursor,
  });
}
