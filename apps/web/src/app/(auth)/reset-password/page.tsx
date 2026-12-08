import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { isPasswordResetAvailable } from "@/lib/password-reset-availability";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Choose a new password",
  referrer: "no-referrer", // the URL carries the reset token
};

interface ResetPasswordPageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  if (!isPasswordResetAvailable()) notFound();
  const { token } = await searchParams;

  return (
    <AuthShell subtitle="Choose a new password">
      {typeof token === "string" && token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <p className="text-center text-sm text-muted-foreground">
          This reset link is incomplete.{" "}
          <Link href="/forgot-password" className="text-primary underline-offset-4 hover:underline">
            Request a new one
          </Link>
        </p>
      )}
    </AuthShell>
  );
}
