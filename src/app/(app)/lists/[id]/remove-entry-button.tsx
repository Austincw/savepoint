"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { XIcon, Loader2Icon } from "lucide-react";
import { removeGameFromList } from "@/server/actions/lists";

interface RemoveEntryButtonProps {
  listId: string;
  gameId: string;
}

export function RemoveEntryButtonClient({ listId, gameId }: RemoveEntryButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleRemove = () => {
    startTransition(async () => {
      const result = await removeGameFromList(listId, gameId);
      if (!result.success) {
        toast.error(result.error ?? "Failed to remove.");
      } else {
        router.refresh();
      }
    });
  };

  return (
    <button
      type="button"
      onClick={handleRemove}
      disabled={isPending}
      aria-label="Remove from list"
      className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive disabled:opacity-50"
    >
      {isPending ? (
        <Loader2Icon className="size-4 animate-spin" />
      ) : (
        <XIcon className="size-4" />
      )}
    </button>
  );
}
