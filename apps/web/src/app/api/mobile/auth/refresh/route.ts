import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { rotateRefreshToken } from "@/lib/mobile-tokens";
import { z } from "zod";

// ============================================================
// POST /api/mobile/auth/refresh
// Exchange a valid refresh token for a new access token + rotated refresh token.
// Refresh tokens are single-use (rotated on every call).
// Rate limit: auth limiter.
// ============================================================

export const runtime = "nodejs";

const schema = z.object({
  refreshToken: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const limited = await withRateLimit(req, "auth");
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const result = await rotateRefreshToken(parsed.data.refreshToken);
  if (!result) {
    return NextResponse.json(
      { error: "Refresh token is invalid or expired. Please log in again." },
      { status: 401 }
    );
  }

  return NextResponse.json({
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    expiresAt: result.expiresAt,
    user: result.user,
  });
}
