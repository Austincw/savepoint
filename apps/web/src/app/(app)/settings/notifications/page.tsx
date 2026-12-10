import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getNotificationPreferences } from "@/server/queries/notification-preferences";
import { NotificationPreferences } from "@/components/settings/notification-preferences";

export const metadata: Metadata = { title: "Notification Settings — Savepoint" };

// Always the signed-in user's own, current choices
export const dynamic = "force-dynamic";

export default async function NotificationSettingsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/settings/notifications");

  const preferences = await getNotificationPreferences(session.user.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold">Notification preferences</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Choose what you want to be notified about. Everything is on until you switch it off.
        </p>
      </div>

      <NotificationPreferences initial={preferences} />

      <p className="text-xs text-muted-foreground">
        In-app notifications appear under the bell. Push notifications go to the mobile app.
        Turning off in-app means those notifications are not created at all.
      </p>
    </div>
  );
}
