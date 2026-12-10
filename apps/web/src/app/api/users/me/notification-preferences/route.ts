import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { parsePreferenceUpdate } from "@/lib/notification-preferences";
import { getNotificationPreferences } from "@/server/queries/notification-preferences";

export const runtime = "nodejs";

// GET /api/users/me/notification-preferences
// -> { data: { [type]: { inApp, push } } } with defaults (all on) filled in
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({ data: await getNotificationPreferences(user.id) });
}

// PUT /api/users/me/notification-preferences
// { type | group, inApp?, push? } -> the full preferences after the change
export async function PUT(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const update = parsePreferenceUpdate(payload);
  if (!update.ok) return NextResponse.json({ error: update.error }, { status: 422 });

  // Only ever the signed-in user's rows; the body can't name a user
  await prisma.$transaction(
    update.types.map((type) =>
      prisma.notificationPreference.upsert({
        where: { userId_type: { userId: user.id, type } },
        create: { userId: user.id, type, inApp: update.change.inApp ?? true, push: update.change.push ?? true },
        update: update.change,
      })
    )
  );

  return NextResponse.json({ data: await getNotificationPreferences(user.id) });
}
