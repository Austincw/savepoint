export default function NotificationsLoading() {
  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Heading row */}
      <div className="flex items-center justify-between mb-6">
        <div className="h-8 w-40 bg-muted/50 animate-pulse rounded" />
        <div className="h-8 w-24 bg-muted/50 animate-pulse rounded-lg" />
      </div>

      {/* Notification rows */}
      <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-start gap-3 px-4 py-3">
            <div className="size-9 rounded-full bg-muted/50 animate-pulse shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1.5 pt-0.5">
              <div className="h-4 w-3/4 bg-muted/50 animate-pulse rounded" />
              <div className="h-3 w-24 bg-muted/50 animate-pulse rounded" />
            </div>
            <div className="size-2 rounded-full bg-muted/50 animate-pulse mt-2 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
