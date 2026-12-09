import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { getUserStats } from "@/server/queries/users";
import { invalidateUser } from "@/lib/cache";
import { z } from "zod";
import { httpUrlSchema } from "@/lib/safe-url";

export const runtime = "nodejs";

// GET /api/users/me — own profile + stats
export async function GET(req: NextRequest) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [profile, stats] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true, username: true, displayName: true, name: true,
        bio: true, avatarUrl: true, headerUrl: true, image: true,
        website: true, location: true, email: true, createdAt: true,
      },
    }),
    getUserStats(user.id),
  ]);

  if (!profile) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json({ ...profile, stats });
}

const updateSchema = z.object({
  displayName: z.string().min(1).max(60).trim().optional(),
  bio: z.string().max(300).trim().optional().nullable(),
  location: z.string().max(60).trim().optional().nullable(),
  website: httpUrlSchema.optional().nullable(),
});

// PATCH /api/users/me — update profile fields
export async function PATCH(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input." }, { status: 422 });

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: parsed.data,
    select: { id: true, username: true, displayName: true, name: true, bio: true, avatarUrl: true, location: true, website: true },
  });

  if (updated.username) invalidateUser(updated.username);
  return NextResponse.json(updated);
}
