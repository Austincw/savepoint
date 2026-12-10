"use client";

import { useState } from "react";
import { BanIcon, FlagIcon, MoreHorizontalIcon, VolumeXIcon, Volume2Icon } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { safetyApi } from "@/lib/safety-client";
import type { ReportTarget } from "@/lib/safety";
import { ReportDialog } from "./report-dialog";

interface UserSafetyMenuProps {
  username: string;
  /** What "Report" reports: a comment, or the user themselves */
  report: { type: ReportTarget; id: string };
  initialBlocked?: boolean;
  initialMuted?: boolean;
  /** Called after a block or mute changes, so the page can hide or show their content */
  onChange?: (state: { blocked: boolean; muted: boolean }) => void;
  size?: "sm" | "md";
}

export function UserSafetyMenu({
  username,
  report,
  initialBlocked = false,
  initialMuted = false,
  onChange,
  size = "md",
}: UserSafetyMenuProps) {
  const [blocked, setBlocked] = useState(initialBlocked);
  const [muted, setMuted] = useState(initialMuted);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  function apply(next: { blocked: boolean; muted: boolean }) {
    setBlocked(next.blocked);
    setMuted(next.muted);
    onChange?.(next);
  }

  async function toggleMute() {
    const result = muted ? await safetyApi.unmute(username) : await safetyApi.mute(username);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const next = !muted;
    apply({ blocked, muted: next });
    if (next) {
      toast.success(`Muted @${username}. You won't see their comments or get their notifications.`, {
        action: {
          label: "Undo",
          onClick: async () => {
            const undo = await safetyApi.unmute(username);
            if (undo.ok) apply({ blocked, muted: false });
            else toast.error(undo.error);
          },
        },
      });
    } else {
      toast.success(`Unmuted @${username}.`);
    }
  }

  async function confirmBlockChange() {
    setBusy(true);
    const result = blocked ? await safetyApi.unblock(username) : await safetyApi.block(username);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const next = !blocked;
    setBlockOpen(false);
    apply({ blocked: next, muted });
    toast.success(next ? `Blocked @${username}.` : `Unblocked @${username}.`);
  }

  const iconSize = size === "sm" ? "size-4" : "size-5";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`More actions for @${username}`}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreHorizontalIcon className={iconSize} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setReportOpen(true)}>
            <FlagIcon className="size-4" />
            Report
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={toggleMute}>
            {muted ? <Volume2Icon className="size-4" /> : <VolumeXIcon className="size-4" />}
            {muted ? "Unmute" : "Mute"} @{username}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setBlockOpen(true)} className="text-red-400 focus:text-red-400">
            <BanIcon className="size-4" />
            {blocked ? "Unblock" : "Block"} @{username}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ReportDialog open={reportOpen} onOpenChange={setReportOpen} targetType={report.type} targetId={report.id} />

      <Dialog open={blockOpen} onOpenChange={setBlockOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {blocked ? "Unblock" : "Block"} @{username}?
            </DialogTitle>
            <DialogDescription>
              {blocked
                ? "You'll see each other's comments again and can interact again. Follows that were removed won't come back."
                : "You won't see each other's comments, neither of you can follow, like or comment on the other, and any follows between you end. They won't be told."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setBlockOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="button" variant={blocked ? "default" : "destructive"} onClick={confirmBlockChange} disabled={busy}>
              {busy ? "Saving…" : blocked ? "Unblock" : "Block"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
