import { prisma } from "@/lib/prisma";
import { resolvePreferences } from "@/lib/notification-preferences";

// A user's notification choices with defaults (all on) filled in
export async function getNotificationPreferences(userId: string) {
  const rows = await prisma.notificationPreference.findMany({
    where: { userId },
    select: { type: true, inApp: true, push: true },
  });
  return resolvePreferences(rows);
}
