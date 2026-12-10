"use client";

import { useState } from "react";
import { toast } from "sonner";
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
import {
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  type ReportReasonName,
  type ReportTarget,
} from "@/lib/safety";

const TARGET_LABEL: Record<ReportTarget, string> = {
  COMMENT: "comment",
  REVIEW: "review",
  USER: "user",
};

interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTarget;
  targetId: string;
}

export function ReportDialog({ open, onOpenChange, targetType, targetId }: ReportDialogProps) {
  const [reason, setReason] = useState<ReportReasonName | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  function close(next: boolean) {
    onOpenChange(next);
    if (!next) {
      setReason(null);
      setDetails("");
    }
  }

  async function submit() {
    if (!reason || busy) return;
    setBusy(true);
    const result = await safetyApi.report({
      targetType,
      targetId,
      reason,
      ...(details.trim() ? { details: details.trim() } : {}),
    });
    setBusy(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Thanks for letting us know. We'll take a look.");
    close(false);
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Report this {TARGET_LABEL[targetType]}</DialogTitle>
          <DialogDescription>
            Tell us what&apos;s wrong. The person you report won&apos;t be told it was you.
          </DialogDescription>
        </DialogHeader>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="sr-only">Reason</legend>
          {REPORT_REASONS.map((r) => (
            <label
              key={r}
              className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors ${
                reason === r ? "border-primary bg-primary/5" : "border-border hover:bg-accent"
              }`}
            >
              <input
                type="radio"
                name="report-reason"
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
                className="accent-[var(--color-primary,currentColor)]"
              />
              {REPORT_REASON_LABELS[r]}
            </label>
          ))}
        </fieldset>

        <div className="flex flex-col gap-1">
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={REPORT_DETAILS_MAX}
            rows={3}
            placeholder="Anything else we should know? (optional)"
            aria-label="Additional details"
            className="w-full resize-y rounded-md border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <span className="self-end text-xs tabular-nums text-muted-foreground">
            {details.length}/{REPORT_DETAILS_MAX}
          </span>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => close(false)} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" onClick={submit} disabled={!reason || busy}>
            {busy ? "Sending…" : "Send report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
