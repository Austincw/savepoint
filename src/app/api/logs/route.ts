import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/ratelimit";
import { logGame, type LogGameInput } from "@/server/actions/log-game";

// ============================================================
// POST /api/logs
// Create or update a game log for the authenticated user.
//
// This route delegates all business logic to the logGame server
// action (which handles auth, validation, DB writes, and cache
// invalidation). The route layer adds HTTP rate limiting and
// wraps the response in a standard envelope.
//
// Rate limit: "writes" limiter — 30 writes/min per user/IP.
// ============================================================

export async function POST(req: NextRequest) {
  // Auth check first — use user ID as rate limit key for authenticated users
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "You must be signed in to log a game." },
      { status: 401 }
    );
  }

  // Rate limit per user ID (not just IP — prevents multi-IP bypass)
  const limited = await withRateLimit(req, "writes", session.user.id);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  // Delegate to the server action — it handles all validation and DB logic
  try {
    const result = await logGame(body as LogGameInput);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 422 } // Unprocessable entity — validation or business logic failure
      );
    }

    return NextResponse.json(
      { success: true, data: result.data },
      { status: 200 }
    );
  } catch (error) {
    console.error("[/api/logs POST] Unexpected error:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 }
    );
  }
}

// ============================================================
// DELETE /api/logs?logId=<id>
// Phase 2: Delete a game log by ID.
// ============================================================
// export async function DELETE(req: NextRequest) { ... }
