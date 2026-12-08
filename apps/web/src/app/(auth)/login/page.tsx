import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./login-form";
import { isPasswordResetAvailable } from "@/lib/password-reset-availability";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-6">
        {/* Brand */}
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-primary">
            Savepoint
          </h1>
          <p className="text-sm text-muted-foreground">
            Sign in to track your gaming journey
          </p>
        </div>

        <LoginForm showForgotPassword={isPasswordResetAvailable()} />

        <p className="text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className="text-primary underline-offset-4 hover:underline"
          >
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
