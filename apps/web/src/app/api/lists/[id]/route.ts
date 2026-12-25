import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { getListById } from "@/server/queries/lists";
import { invalidateUser } from "@/lib/cache";
import { invalidateAuthorFeeds } from "@/server/queries/feed";
import { guardListUpdate, withRelease } from "@/server/queries/content-guard";
import { z } from "zod";
import type { ListType } from "@/lib/db";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// GET /api/lists/[id]
export async function GET(req: NextRequest, context: RouteContext) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { id } = await context.params;
  const [list, viewer] = await Promise.all([getListById(id), getSessionUser(req)]);

  if (!list) return NextResponse.json({ error: "List not found." }, { status: 404 });
  if (!list.isPublic && list.user.id !== viewer?.id) {
    return NextResponse.json({ error: "List not found." }, { status: 404 });
  }

  return NextResponse.json(list);
}

const updateSchema = z.object({
  title: z.string().min(1).max(120).trim().optional(),
  description: z.string().max(2000).optional().nullable(),
  type: z.enum(["CUSTOM", "WISHLIST", "BACKLOG", "FAVORITES"]).optional(),
  isPublic: z.boolean().optional(),
  isRanked: z.boolean().optional(),
});

// PATCH /api/lists/[id]
export async function PATCH(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id } = await context.params;

  const list = await prisma.gameList.findUnique({
    where: { id },
    select: { userId: true, title: true, description: true, isPublic: true },
  });
  if (!list || list.userId !== user.id) return NextResponse.json({ error: "List not found." }, { status: 404 });

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input." }, { status: 422 });

  // Anti-spam: check the list as it will be after this edit
  const verdict = await guardListUpdate(user.id, list, parsed.data);
  if (!verdict.ok) return NextResponse.json({ error: verdict.message }, { status: 422 });

  // Write only if the list is still as it was when it was checked (two edits at once
  // must not both pass the check against the same old text)
  const written = await withRelease(verdict, () =>
    prisma.gameList.updateMany({
      where: { id, userId: user.id, title: list.title, description: list.description, isPublic: list.isPublic },
      data: { ...parsed.data, type: parsed.data.type as ListType | undefined, updatedAt: new Date() },
    })
  );
  if (written.count === 0) {
    await verdict.release();
    return NextResponse.json({ error: "This list was changed somewhere else. Please reload and try again." }, { status: 409 });
  }

  if (parsed.data.isPublic === false) await invalidateAuthorFeeds(user.id);
  if (user.username) invalidateUser(user.username);
  return NextResponse.json({ success: true });
}

// DELETE /api/lists/[id]
export async function DELETE(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id } = await context.params;

  const list = await prisma.gameList.findUnique({ where: { id }, select: { userId: true } });
  if (!list || list.userId !== user.id) return NextResponse.json({ error: "List not found." }, { status: 404 });

  await prisma.gameList.delete({ where: { id } });
  await invalidateAuthorFeeds(user.id);
  if (user.username) invalidateUser(user.username);
  return NextResponse.json({ success: true });
}
