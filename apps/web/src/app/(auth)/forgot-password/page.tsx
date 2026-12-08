import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { isPasswordResetAvailable } from "@/lib/password-reset-availability";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot password",
};

export default function ForgotPasswordPage() {
  if (!isPasswordResetAvailable()) notFound();

  return (
    <AuthShell subtitle="Reset your password">
      <ForgotPasswordForm />
    </AuthShell>
  );
}
