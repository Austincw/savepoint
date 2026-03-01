import { NextRequest, NextResponse } from "next/server";
import { isUsernameAvailable } from "@/server/queries/users";
import { isValidUsername } from "@/lib/utils";
import { withRateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const username = req.nextUrl.searchParams.get("username");

  if (!username || !isValidUsername(username)) {
    return NextResponse.json({ available: false, reason: "invalid" });
  }

  const available = await isUsernameAvailable(username);
  return NextResponse.json({ available });
}
