import type { Metadata } from "next";

export const metadata: Metadata = { title: "Notification Settings — Savepoint" };

export default function NotificationSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold">Notification preferences</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Choose what you want to be notified about.
        </p>
      </div>

      <div className="rounded-xl border border-dashed border-border p-10 text-center">
        <p className="text-muted-foreground text-sm">
          Notification preferences coming soon.
        </p>
      </div>
    </div>
  );
}
