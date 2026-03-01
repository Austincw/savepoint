import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { UsernameForm } from "./username-form";

export const metadata: Metadata = {
  title: "Choose your username",
};

export default async function UsernamePage() {
  const session = await auth();

  // If not logged in, send to login
  if (!session?.user?.id) {
    redirect("/login");
  }

  // Already has a username — go to feed
  if (session.user.username) {
    redirect("/feed");
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-bold tracking-tight">
            Choose your username
          </h1>
          <p className="text-sm text-muted-foreground">
            This is your public handle on Savepoint. It&apos;s used in your
            profile URL and can&apos;t be changed later.
          </p>
        </div>

        <UsernameForm />
      </div>
    </div>
  );
}
