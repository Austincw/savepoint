"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookmarkPlusIcon, CheckIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { addGameToList, removeGameFromList } from "@/server/actions/lists";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

interface UserList {
  id: string;
  title: string;
  _count: { entries: number };
}

interface AddToListButtonProps {
  gameId: string;
  gameTitle: string;
  /** IDs of lists that already contain this game */
  initialListIdsWithGame: string[];
  /** All lists owned by the current user */
  userLists: UserList[];
}

export function AddToListButton({
  gameId,
  gameTitle,
  initialListIdsWithGame,
  userLists,
}: AddToListButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [listIdsWithGame, setListIdsWithGame] = useState<Set<string>>(
    new Set(initialListIdsWithGame)
  );

  // Re-sync when the server sends fresh data (e.g. after router.refresh()).
  // Adjusting state during render avoids an extra effect-driven re-render.
  const [syncedFrom, setSyncedFrom] = useState(initialListIdsWithGame);
  if (syncedFrom !== initialListIdsWithGame) {
    setSyncedFrom(initialListIdsWithGame);
    setListIdsWithGame(new Set(initialListIdsWithGame));
  }

  const setMembership = (listId: string, included: boolean) => {
    setListIdsWithGame((prev) => {
      const next = new Set(prev);
      if (included) next.add(listId);
      else next.delete(listId);
      return next;
    });
  };

  const handleToggle = (listId: string, listTitle: string) => {
    const isInList = listIdsWithGame.has(listId);

    setMembership(listId, !isInList); // optimistic

    startTransition(async () => {
      const result = isInList
        ? await removeGameFromList(listId, gameId)
        : await addGameToList(listId, gameId);

      if (!result.success) {
        setMembership(listId, isInList); // revert
        toast.error(result.error ?? "Something went wrong.");
      } else {
        toast.success(
          isInList
            ? `Removed from "${listTitle}"`
            : `Added to "${listTitle}"`
        );
        router.refresh();
      }
    });
  };

  if (userLists.length === 0) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link href="/lists">
          <BookmarkPlusIcon className="size-4" />
          Add to list
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={isPending}>
          {isPending ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : (
            <BookmarkPlusIcon className="size-4" />
          )}
          Add to list
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
          Save {gameTitle} to…
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        {userLists.map((list) => {
          const isInList = listIdsWithGame.has(list.id);
          return (
            <DropdownMenuItem
              key={list.id}
              onSelect={() => handleToggle(list.id, list.title)}
              className="flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="truncate text-sm">{list.title}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs text-muted-foreground">
                  {list._count.entries}
                </span>
                {isInList ? (
                  <CheckIcon className="size-3.5 text-primary" />
                ) : (
                  <PlusIcon className="size-3.5 text-muted-foreground" />
                )}
              </div>
            </DropdownMenuItem>
          );
        })}

        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/lists?new=1" className="flex items-center gap-2 text-primary">
            <PlusIcon className="size-3.5" />
            Create new list
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
