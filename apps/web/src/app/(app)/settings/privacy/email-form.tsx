"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { updateEmail } from "@/server/actions/account";
import { Field } from "./field";

export function EmailForm() {
  const [newEmail, setNewEmail] = useState("");
  const [confirm, setConfirm] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // No confirmation email yet, so typing it twice is the typo check
    if (newEmail.trim() !== confirm.trim()) {
      toast.error("The email addresses don't match.");
      return;
    }
    startTransition(async () => {
      try {
        const result = await updateEmail({ newEmail, currentPassword });
        if (result.success) toast.success("Email updated. Use it the next time you sign in.");
        else toast.error(result.error);
      } catch {
        toast.error("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-sm flex-col gap-3">
      <Field id="new-email" label="New email" type="email" autoComplete="email"
        value={newEmail} onChange={(e) => setNewEmail(e.target.value)} disabled={isPending} />
      <Field id="confirm-email" label="Confirm new email" type="email" autoComplete="off"
        value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={isPending} />
      <Field id="email-password" label="Current password" type="password" autoComplete="current-password"
        value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} disabled={isPending} />
      <Button type="submit" className="self-start" disabled={isPending}>
        {isPending ? "Saving…" : "Update email"}
      </Button>
    </form>
  );
}
