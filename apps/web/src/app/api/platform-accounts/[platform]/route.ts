import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const VALID_PLATFORMS = ["STEAM", "PSN", "XBOX"] as const;
type Platform = typeof VALID_PLATFORMS[number];

interface RouteContext {
  params: Promise<{ platform: string }>;
}

// DELETE /api/platform-accounts/[platform] — unlink a platform account
export async function DELETE(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { platform: rawPlatform } = await context.params;
  const platform = rawPlatform.toUpperCase();
  if (!VALID_PLATFORMS.includes(platform as Platform)) {
    return NextResponse.json({ error: "Invalid platform." }, { status: 400 });
  }

  try {
    await prisma.platformAccount.delete({
      where: { userId_platform: { userId: user.id, platform: platform as Platform } },
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Platform account not found." }, { status: 404 });
  }
}
