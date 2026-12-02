import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { getUserByUsername } from "@/server/queries/users";
import { prisma } from "@/lib/prisma";
import { parsePageSize } from "@/lib/pagination";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ username: string }>;
}

// GET /api/users/[username]/following?cursor=<base64>&limit=20
export async function GET(req: NextRequest, context: RouteContext) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { username } = await context.params;
  const profile = await getUserByUsername(username);
  if (!profile) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { searchParams } = req.nextUrl;
  const cursor = searchParams.get("cursor");
  const limit = parsePageSize(searchParams.get("limit"), 20);

  const follows = await prisma.follow.findMany({
    where: {
      followerId: profile.id,
      ...(cursor ? { createdAt: { lt: new Date(Buffer.from(cursor, "base64url").toString()) } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    select: {
      createdAt: true,
      following: {
        select: { id: true, username: true, displayName: true, name: true, avatarUrl: true, image: true, bio: true },
      },
    },
  });

  const hasMore = follows.length > limit;
  const items = hasMore ? follows.slice(0, limit) : follows;
  const nextCursor = hasMore
    ? Buffer.from(items[items.length - 1].createdAt.toISOString()).toString("base64url")
    : null;

  return NextResponse.json({ items: items.map((f) => f.following), nextCursor });
}
