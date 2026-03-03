export default function FeedLoading() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Page heading skeleton */}
      <div className="h-8 w-36 bg-muted/50 animate-pulse rounded mb-8" />

      <div className="lg:grid lg:grid-cols-[1fr_280px] gap-8">
        {/* Social feed skeleton */}
        <div className="divide-y divide-border">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-3 py-4">
              {/* Avatar circle */}
              <div className="size-9 shrink-0 rounded-full bg-muted/50 animate-pulse" />
              {/* Content lines */}
              <div className="flex-1 space-y-2 pt-1">
                <div className="flex gap-2">
                  <div className="h-4 w-28 bg-muted/50 animate-pulse rounded" />
                  <div className="h-4 w-16 bg-muted/50 animate-pulse rounded" />
                  <div className="h-4 w-40 bg-muted/50 animate-pulse rounded" />
                </div>
                <div className="h-3 w-3/4 bg-muted/50 animate-pulse rounded" />
                <div className="h-3 w-1/2 bg-muted/50 animate-pulse rounded" />
              </div>
            </div>
          ))}
        </div>

        {/* Sidebar skeleton (desktop) */}
        <div className="hidden lg:block space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="h-4 w-28 bg-muted/50 animate-pulse rounded" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex gap-2 items-center">
                <div className="size-9 shrink-0 rounded bg-muted/50 animate-pulse" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-3/4 bg-muted/50 animate-pulse rounded" />
                  <div className="h-2.5 w-1/2 bg-muted/50 animate-pulse rounded" />
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="h-4 w-24 bg-muted/50 animate-pulse rounded" />
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex gap-2 items-center">
                <div className="size-9 shrink-0 rounded bg-muted/50 animate-pulse" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-3/4 bg-muted/50 animate-pulse rounded" />
                  <div className="h-2.5 w-1/3 bg-muted/50 animate-pulse rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
