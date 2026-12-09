"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import { deleteAccount } from "@/server/actions/profile";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2Icon, TriangleAlertIcon } from "lucide-react";

export function DeleteAccountButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(async () => {
      const result = await deleteAccount();
      if (!result.success) {
        toast.error(result.error ?? "Failed to delete account.");
        return;
      }
      toast.success("Account deleted.");
      // redirect:false + a relative navigation keeps the user on the current host
      // (callbackUrl would be resolved against AUTH_URL, which may be another site).
      await signOut({ redirect: false });
      router.push("/");
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!isPending) setOpen(o); }}>
      <DialogTrigger asChild>
        <Button variant="destructive" size="sm">
          Delete account
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TriangleAlertIcon className="size-5 text-destructive" />
            Delete your account?
          </DialogTitle>
          <DialogDescription>
            This is permanent and <strong>cannot be undone</strong>. The following will be deleted:
          </DialogDescription>
          <ul className="list-disc list-inside text-sm space-y-0.5 text-muted-foreground mt-2">
            <li>Your profile and all personal data</li>
            <li>Your game logs, ratings, and playtime</li>
            <li>Your reviews and comments</li>
            <li>Your lists and follows</li>
            <li>Your linked platform accounts and achievements</li>
          </ul>
        </DialogHeader>

        <DialogFooter className="flex-col-reverse sm:flex-row gap-2 pt-2">
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            className="w-full sm:w-auto"
            onClick={handleDelete}
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Loader2Icon className="size-4 animate-spin" />
                Deleting…
              </>
            ) : (
              "Yes, delete my account"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
