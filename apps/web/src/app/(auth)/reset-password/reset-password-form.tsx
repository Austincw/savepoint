"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitPasswordReset } from "@/server/actions/password-reset";
import { toast } from "sonner";

export function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      toast.error("The passwords don't match.");
      return;
    }
    setIsLoading(true);

    try {
      const result = await submitPasswordReset({ token, password });
      if (result.success) setDone(true);
      else toast.error(result.error);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
        Your password has been changed and you&apos;ve been signed out on all devices.{" "}
        <Link href="/login" className="text-primary underline-offset-4 hover:underline">
          Sign in with your new password
        </Link>
      </p>
    );
  }

  const fields = [
    { id: "password", label: "New password", value: password, set: setPassword },
    { id: "confirm", label: "Confirm new password", value: confirm, set: setConfirm },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {fields.map((field) => (
        <div key={field.id} className="space-y-1">
          <Label htmlFor={field.id}>{field.label}</Label>
          <Input
            id={field.id}
            type="password"
            value={field.value}
            onChange={(e) => field.set(e.target.value)}
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            disabled={isLoading}
          />
        </div>
      ))}
      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
