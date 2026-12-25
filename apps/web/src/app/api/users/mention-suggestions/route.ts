import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { getMentionSuggestions } from "@/server/queries/mention-suggestions";

export const runtime = "nodejs";

// GET /api/users/mention-suggestions?q=abc -> { data: [{ username, displayName, avatarUrl }] }
// Up to 6 people whose username starts with q, for the list shown while typing "@abc".
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "api", user.id);
  if (limited) return limited;

  const q = (req.nextUrl.searchParams.get("q") ?? "").toLowerCase();
  if (!/^[a-z0-9_]{1,20}$/.test(q)) {
    return NextResponse.json(
      { error: "q must be 1 to 20 letters, numbers or underscores." },
      { status: 400 }
    );
  }

  return NextResponse.json({ data: await getMentionSuggestions(user.id, q) });
}
