import { auth } from "@/lib/auth";
import { getUserById } from "@/server/queries/users";
import { ProfileSettingsForm } from "./profile-settings-form";
import { DeleteAccountButton } from "./delete-account-button";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Profile Settings — Savepoint" };

export default async function ProfileSettingsPage() {
  const session = await auth();
  // Layout already guards auth — session will always be present here
  const user = session?.user?.id ? await getUserById(session.user.id) : null;

  if (!user) return null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold">Profile</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Update your public profile information.
        </p>
      </div>

      <ProfileSettingsForm
        initialValues={{
          displayName: user.displayName ?? "",
          bio: user.bio ?? "",
          avatarUrl: user.avatarUrl ?? user.image ?? "",
          headerUrl: user.headerUrl ?? "",
          location: user.location ?? "",
          website: user.website ?? "",
        }}
        username={user.username ?? ""}
      />

      {/* Danger zone */}
      <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-5">
        <h3 className="text-sm font-semibold text-destructive">Danger zone</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Permanently delete your account and all associated data. This cannot be undone.
        </p>
        <div className="mt-4">
          <DeleteAccountButton />
        </div>
      </div>
    </div>
  );
}
