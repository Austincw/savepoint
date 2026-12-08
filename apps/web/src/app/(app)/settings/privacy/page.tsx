import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { EmailForm } from "./email-form";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Privacy & Security — Savepoint" };

export default async function PrivacySettingsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/settings/privacy");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, passwordHash: true },
  });
  if (!user) redirect("/login");
  const hasPassword = !!user.passwordHash;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold">Privacy & security</h2>
        <p className="text-sm text-muted-foreground mt-1">Manage how you sign in.</p>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h3 className="font-semibold">Email address</h3>
        <p className="text-sm text-muted-foreground mt-1 mb-4">
          Your current email is <span className="text-foreground">{user.email}</span>
        </p>
        {hasPassword ? (
          <EmailForm key={user.email} />
        ) : (
          <p className="text-sm text-muted-foreground">Set a password below to change your email.</p>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h3 className="font-semibold">{hasPassword ? "Change password" : "Set a password"}</h3>
        <p className="text-sm text-muted-foreground mt-1 mb-4">
          {hasPassword
            ? "Changing it signs you out on your other devices."
            : "Add a password so you can also sign in with your email."}
        </p>
        <PasswordForm email={user.email} hasPassword={hasPassword} />
      </section>
    </div>
  );
}
