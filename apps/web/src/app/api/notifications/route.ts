import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { parsePageSize } from "@/lib/pagination";

export const runtime = "nodejs";

// GET /api/notifications?cursor=<base64>&limit=20
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { searchParams } = req.nextUrl;
  const cursor = searchParams.get("cursor");
  const limit = parsePageSize(searchParams.get("limit"), 20);

  const notifications = await prisma.notification.findMany({
    where: {
      userId: user.id,
      ...(cursor ? { createdAt: { lt: new Date(Buffer.from(cursor, "base64url").toString()) } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    select: {
      id: true, type: true, actorId: true, actorName: true, actorAvatar: true,
      message: true, linkUrl: true, isRead: true, createdAt: true,
    },
  });

  const unreadCount = await prisma.notification.count({ where: { userId: user.id, isRead: false } });

  const hasMore = notifications.length > limit;
  const items = hasMore ? notifications.slice(0, limit) : notifications;
  const nextCursor = hasMore
    ? Buffer.from(items[items.length - 1].createdAt.toISOString()).toString("base64url")
    : null;

  return NextResponse.json({ items, nextCursor, unreadCount });
}
