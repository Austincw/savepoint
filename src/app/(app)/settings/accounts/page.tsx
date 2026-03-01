import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { getUserPlatformAccounts } from "@/server/queries/platform-accounts";
import { LinkPlatformForm } from "./link-platform-form";

export const metadata: Metadata = { title: "Linked Accounts — Savepoint" };

export default async function LinkedAccountsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const accounts = await getUserPlatformAccounts(session.user.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold">Linked accounts</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Connect your gaming platform accounts to automatically sync achievements and trophies.
        </p>
      </div>

      <LinkPlatformForm linkedAccounts={accounts} />

      <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground space-y-1">
        <p className="font-medium text-foreground">About achievement sync</p>
        <ul className="list-disc list-inside space-y-0.5">
          <li>Steam: requires your profile to be set to Public</li>
          <li>PlayStation: requires your NPSSO session token</li>
          <li>Xbox: requires a public gamertag and achievement visibility</li>
          <li>Syncs run automatically every 24 hours for active users</li>
        </ul>
      </div>
    </div>
  );
}
