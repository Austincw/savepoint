import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { getPublicLists, getUserLists } from "@/server/queries/lists";
import { recordActivity } from "@/server/queries/feed";
import { invalidateUser } from "@/lib/cache";
import { guardList, rememberList } from "@/server/queries/content-guard";
import { z } from "zod";
import type { ListType } from "@/lib/db";
import { parsePageSize } from "@/lib/pagination";

export const runtime = "nodejs";

// GET /api/lists?sort=recent|popular&mine=true
export async function GET(req: NextRequest) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { searchParams } = req.nextUrl;
  const sort = searchParams.get("sort") === "popular" ? "popular" : "recent";
  const mine = searchParams.get("mine") === "true";
  const limit = parsePageSize(searchParams.get("limit"), 20);

  const cursor = searchParams.get("cursor");
  const cursorDate = cursor ? new Date(cursor) : null;

  if (mine) {
    const user = await getSessionUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const raw = await getUserLists(user.id, { includePrivate: true, limit, cursor: cursorDate });
    const hasMore = raw.length > limit;
    const items = hasMore ? raw.slice(0, limit) : raw;
    const nextCursor = hasMore ? items[items.length - 1]?.createdAt.toISOString() ?? null : null;
    return NextResponse.json({ items, nextCursor });
  }

  const raw = await getPublicLists({ sort, limit, cursor: cursorDate });
  const hasMore = raw.length > limit;
  const items = hasMore ? raw.slice(0, limit) : raw;
  const nextCursor = hasMore ? items[items.length - 1]?.createdAt.toISOString() ?? null : null;
  return NextResponse.json({ items, nextCursor });
}

const createListSchema = z.object({
  title: z.string().min(1).max(120).trim(),
  description: z.string().max(2000).optional(),
  type: z.enum(["CUSTOM", "WISHLIST", "BACKLOG", "FAVORITES"]).default("CUSTOM"),
  isPublic: z.boolean().default(true),
  isRanked: z.boolean().default(false),
});

// POST /api/lists — create a new list
export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited =
    (await withRateLimit(req, "writes", user.id)) ?? (await withRateLimit(req, "creates", user.id));
  if (limited) return limited;

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = createListSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input." }, { status: 422 });

  const { title, description, type, isPublic, isRanked } = parsed.data;
  try {
    // Anti-spam: refused text is never saved or announced
    const verdict = await guardList({ userId: user.id, title, description, isPublic });
    if (!verdict.ok) return NextResponse.json({ error: verdict.message }, { status: 422 });

    const list = await prisma.gameList.create({
      data: {
        userId: user.id,
        title,
        description: description ?? null,
        type: type as ListType,
        isPublic,
        isRanked,
      },
    });

    await rememberList({ userId: user.id, title, description, isPublic });

    if (isPublic) {
      await recordActivity({ userId: user.id, type: "CREATE_LIST", listId: list.id, metadata: { title } });
    }

    if (user.username) invalidateUser(user.username);
    return NextResponse.json({ success: true, data: { listId: list.id } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/lists]", error);
    return NextResponse.json({ error: "Failed to create list." }, { status: 500 });
  }
}
