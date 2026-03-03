export default function ListDetailLoading() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8">
      {/* List header */}
      <div className="space-y-3 mb-8">
        <div className="h-9 w-64 bg-muted/50 animate-pulse rounded" />
        <div className="flex items-center gap-3">
          <div className="size-6 rounded-full bg-muted/50 animate-pulse" />
          <div className="h-4 w-28 bg-muted/50 animate-pulse rounded" />
          <div className="h-4 w-20 bg-muted/50 animate-pulse rounded" />
        </div>
        <div className="h-4 w-full max-w-lg bg-muted/50 animate-pulse rounded" />
        <div className="h-4 w-3/4 max-w-md bg-muted/50 animate-pulse rounded" />
      </div>

      {/* Game entries */}
      <div className="space-y-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 rounded-lg border border-border bg-card p-3">
            <div className="text-muted-foreground/30 w-6 text-center text-sm font-medium">{i + 1}</div>
            <div className="size-14 rounded bg-muted/50 animate-pulse shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-48 bg-muted/50 animate-pulse rounded" />
              <div className="h-3 w-24 bg-muted/50 animate-pulse rounded" />
            </div>
            <div className="h-5 w-16 bg-muted/50 animate-pulse rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
