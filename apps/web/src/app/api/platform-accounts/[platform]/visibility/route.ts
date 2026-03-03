import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const runtime = "nodejs";

const VALID_PLATFORMS = ["STEAM", "PSN", "XBOX"] as const;
type Platform = typeof VALID_PLATFORMS[number];

interface RouteContext {
  params: Promise<{ platform: string }>;
}

const schema = z.object({ isPublic: z.boolean() });

// PATCH /api/platform-accounts/[platform]/visibility — toggle public/private
export async function PATCH(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { platform: rawPlatform } = await context.params;
  const platform = rawPlatform.toUpperCase();
  if (!VALID_PLATFORMS.includes(platform as Platform)) {
    return NextResponse.json({ error: "Invalid platform." }, { status: 400 });
  }

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "isPublic must be a boolean." }, { status: 422 });

  try {
    await prisma.platformAccount.update({
      where: { userId_platform: { userId: user.id, platform: platform as Platform } },
      data: { isPublic: parsed.data.isPublic },
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Platform account not found." }, { status: 404 });
  }
}
