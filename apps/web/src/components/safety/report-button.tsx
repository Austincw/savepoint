"use client";

import { useState } from "react";
import { FlagIcon } from "lucide-react";
import type { ReportTarget } from "@/lib/safety";
import { ReportDialog } from "./report-dialog";

export function ReportButton({
  targetType,
  targetId,
  label = "Report",
}: {
  targetType: ReportTarget;
  targetId: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <FlagIcon className="size-3.5" />
        {label}
      </button>
      <ReportDialog open={open} onOpenChange={setOpen} targetType={targetType} targetId={targetId} />
    </>
  );
}
