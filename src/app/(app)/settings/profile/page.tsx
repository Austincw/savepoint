import { auth } from "@/lib/auth";
import { getUserById } from "@/server/queries/users";
import { ProfileSettingsForm } from "./profile-settings-form";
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
    </div>
  );
}
