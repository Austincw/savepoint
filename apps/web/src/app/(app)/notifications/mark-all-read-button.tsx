"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCheckIcon, Loader2Icon } from "lucide-react";
import { markAllNotificationsRead } from "@/server/actions/notifications";
import { Button } from "@/components/ui/button";

export function MarkAllReadButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  void userId; // userId kept in props for potential future use; auth is checked server-side

  const handleClick = () => {
    startTransition(async () => {
      await markAllNotificationsRead();
      toast.success("All notifications marked as read.");
      router.refresh();
    });
  };

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      {isPending ? (
        <Loader2Icon className="size-4 animate-spin" />
      ) : (
        <CheckCheckIcon className="size-4" />
      )}
      Mark all read
    </Button>
  );
}
