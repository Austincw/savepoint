import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBlockedAndMuted } from "@/server/queries/safety";
import { BlockedMutedList } from "@/components/settings/blocked-muted-list";

export const metadata: Metadata = { title: "Blocked & muted — Savepoint" };

// Always the signed-in user's own, current lists
export const dynamic = "force-dynamic";

export default async function BlockedSettingsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/settings/blocked");

  const { blocked, muted } = await getBlockedAndMuted(session.user.id);
  const serialize = (people: typeof blocked) =>
    people.map((p) => ({
      username: p.username,
      name: p.displayName ?? p.name ?? p.username ?? "User",
      avatarUrl: p.avatarUrl ?? p.image ?? null,
    }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold">Blocked &amp; muted</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Blocking is two-way and silent: you won&apos;t see each other&apos;s comments, and neither of you can follow,
          like or comment on the other. Muting hides someone&apos;s comments and their notifications, and they never
          know.
        </p>
      </div>

      <BlockedMutedList initialBlocked={serialize(blocked)} initialMuted={serialize(muted)} />
    </div>
  );
}
