import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy & Security — Savepoint" };

export default function PrivacySettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold">Privacy & security</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your account security and privacy settings.
        </p>
      </div>

      <div className="rounded-xl border border-dashed border-border p-10 text-center">
        <p className="text-muted-foreground text-sm">
          Privacy controls coming soon.
        </p>
      </div>
    </div>
  );
}
