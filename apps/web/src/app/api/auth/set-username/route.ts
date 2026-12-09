import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { isValidUsername } from "@/lib/utils";
import { isUsernameAvailable } from "@/server/queries/users";
import { withRateLimit } from "@/lib/ratelimit";
import { z } from "zod";

export const runtime = "nodejs";

const schema = z.object({
  username: z.string().min(3).max(20),
});

export async function POST(req: NextRequest) {
  const limited = await withRateLimit(req, "writes");
  if (limited) return limited;

  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid username format." }, { status: 400 });
  }

  // Normalize to lowercase before validation so "Alice" → "alice"
  const username = parsed.data.username.toLowerCase();

  if (!isValidUsername(username)) {
    return NextResponse.json({ error: "Invalid username format." }, { status: 400 });
  }

  // Check if user already has a username (set-once)
  const currentUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { username: true },
  });

  if (currentUser?.username) {
    return NextResponse.json(
      { error: "Username has already been set and cannot be changed." },
      { status: 403 }
    );
  }

  // Check availability (race condition safety — DB has unique constraint as backup)
  const available = await isUsernameAvailable(username);
  if (!available) {
    return NextResponse.json({ error: "Username is already taken." }, { status: 409 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { username },
  });

  return NextResponse.json({ success: true, username });
}
