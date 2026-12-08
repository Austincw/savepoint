"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { updatePassword } from "@/server/actions/account";
import { Field } from "./field";

export function PasswordForm({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirm) {
      toast.error("The passwords don't match.");
      return;
    }
    startTransition(async () => {
      try {
        const result = await updatePassword({
          currentPassword: hasPassword ? currentPassword : undefined,
          newPassword,
        });
        if (!result.success) {
          toast.error(result.error);
          return;
        }

        // The change ended every session; start a fresh one on this device
        const signedIn = await signIn("credentials", { email, password: newPassword, redirect: false });
        if (signedIn?.error) {
          router.push("/login");
          return;
        }
        setCurrentPassword("");
        setNewPassword("");
        setConfirm("");
        toast.success("Password saved.");
        router.refresh();
      } catch {
        toast.error("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-sm flex-col gap-3">
      {hasPassword && (
        <Field id="current-password" label="Current password" type="password" autoComplete="current-password"
          value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} disabled={isPending} />
      )}
      <Field id="new-password" label="New password" type="password" autoComplete="new-password" minLength={8} maxLength={128}
        value={newPassword} onChange={(e) => setNewPassword(e.target.value)} disabled={isPending} />
      <Field id="confirm-password" label="Confirm new password" type="password" autoComplete="new-password" minLength={8} maxLength={128}
        value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={isPending} />
      <Button type="submit" className="self-start" disabled={isPending}>
        {isPending ? "Saving…" : hasPassword ? "Change password" : "Set password"}
      </Button>
    </form>
  );
}
