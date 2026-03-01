"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ListIcon, Loader2Icon } from "lucide-react";
import { createList, updateList, deleteList } from "@/server/actions/lists";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ExistingList {
  id: string;
  title: string;
  description: string | null;
  type: "CUSTOM" | "WISHLIST" | "BACKLOG" | "FAVORITES";
  isPublic: boolean;
  isRanked: boolean;
}

interface ListEditorProps {
  existingList?: ExistingList | null;
  trigger?: React.ReactNode;
  onSuccess?: (listId: string) => void;
}

const LIST_TYPES = [
  { value: "CUSTOM", label: "Custom" },
  { value: "WISHLIST", label: "Wishlist" },
  { value: "BACKLOG", label: "Backlog" },
  { value: "FAVORITES", label: "Favorites" },
] as const;

type ListTypeValue = (typeof LIST_TYPES)[number]["value"];

export function ListEditor({ existingList, trigger, onSuccess }: ListEditorProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [isDeletePending, startDeleteTransition] = useTransition();

  const [title, setTitle] = useState(existingList?.title ?? "");
  const [description, setDescription] = useState(existingList?.description ?? "");
  const [type, setType] = useState<ListTypeValue>(existingList?.type ?? "CUSTOM");
  const [isPublic, setIsPublic] = useState(existingList?.isPublic ?? true);
  const [isRanked, setIsRanked] = useState(existingList?.isRanked ?? false);

  const isValid = title.trim().length > 0 && title.trim().length <= 120;

  const handleSubmit = () => {
    if (!isValid) return;
    startTransition(async () => {
      if (existingList) {
        const result = await updateList(existingList.id, {
          title: title.trim(),
          description: description.trim() || undefined,
          type,
          isPublic,
          isRanked,
        });
        if (!result.success) {
          toast.error(result.error);
          return;
        }
        toast.success("List updated!");
        setOpen(false);
        router.refresh();
        onSuccess?.(existingList.id);
      } else {
        const result = await createList({
          title: title.trim(),
          description: description.trim() || undefined,
          type,
          isPublic,
          isRanked,
        });
        if (!result.success) {
          toast.error(result.error);
          return;
        }
        toast.success("List created!");
        setOpen(false);
        router.push(`/lists/${result.data.listId}`);
        onSuccess?.(result.data.listId);
      }
    });
  };

  const handleDelete = () => {
    if (!existingList) return;
    startDeleteTransition(async () => {
      const result = await deleteList(existingList.id);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("List deleted.");
      setOpen(false);
      router.push("/lists");
    });
  };

  const defaultTrigger = (
    <Button size="sm">
      <ListIcon className="size-4" />
      {existingList ? "Edit list" : "New list"}
    </Button>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger ?? defaultTrigger}</DialogTrigger>

      <DialogContent className="max-w-md bg-card border-border">
        <DialogHeader>
          <DialogTitle>{existingList ? "Edit list" : "Create a new list"}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-5 pt-2">
          {/* Title */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="list-title">Title</Label>
            <Input
              id="list-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="My favorite games…"
              maxLength={120}
              autoFocus
            />
            {title.length > 100 && (
              <p className="text-xs text-muted-foreground text-right">{title.length}/120</p>
            )}
          </div>

          {/* Description */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="list-desc">Description <span className="text-muted-foreground">(optional)</span></Label>
            <textarea
              id="list-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="What's this list about?"
              className="w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          {/* Type */}
          <div className="flex flex-col gap-1.5">
            <Label>Type</Label>
            <div className="flex flex-wrap gap-2">
              {LIST_TYPES.map((lt) => (
                <button
                  key={lt.value}
                  type="button"
                  onClick={() => setType(lt.value)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all ${
                    type === lt.value
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:border-border/80 hover:text-foreground"
                  }`}
                >
                  {lt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Options */}
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2.5 cursor-pointer text-sm">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="size-4 accent-primary"
              />
              Public list
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-sm">
              <input
                type="checkbox"
                checked={isRanked}
                onChange={(e) => setIsRanked(e.target.checked)}
                className="size-4 accent-primary"
              />
              Ranked (ordered by position)
            </label>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-3 pt-1 border-t border-border">
            {existingList && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDelete}
                disabled={isDeletePending || isPending}
                className="text-destructive hover:text-destructive hover:bg-destructive/10"
              >
                {isDeletePending ? <Loader2Icon className="size-4 animate-spin" /> : "Delete list"}
              </Button>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSubmit} disabled={!isValid || isPending}>
                {isPending ? (
                  <Loader2Icon className="size-4 animate-spin" />
                ) : existingList ? (
                  "Save changes"
                ) : (
                  "Create list"
                )}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
