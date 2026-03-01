export default function GameDetailLoading() {
  return (
    <div>
      {/* Hero banner */}
      <div className="relative h-64 sm:h-80 w-full bg-muted/50 animate-pulse" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="lg:grid lg:grid-cols-[240px_1fr] gap-8">
          {/* Left: cover + log button */}
          <div className="flex flex-col items-center gap-4">
            <div className="w-40 aspect-[3/4] rounded-lg bg-muted/50 animate-pulse" />
            <div className="h-10 w-40 bg-muted/50 animate-pulse rounded-lg" />
            <div className="h-4 w-24 bg-muted/50 animate-pulse rounded" />
          </div>

          {/* Right: metadata */}
          <div className="space-y-5 mt-6 lg:mt-0">
            {/* Title + year */}
            <div className="space-y-2">
              <div className="h-9 w-3/4 bg-muted/50 animate-pulse rounded" />
              <div className="h-5 w-32 bg-muted/50 animate-pulse rounded" />
            </div>

            {/* Rating row */}
            <div className="flex items-center gap-4">
              <div className="h-6 w-28 bg-muted/50 animate-pulse rounded" />
              <div className="h-5 w-20 bg-muted/50 animate-pulse rounded" />
            </div>

            {/* Genre / platform chips */}
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-6 w-20 bg-muted/50 animate-pulse rounded-full" />
              ))}
            </div>

            {/* Summary */}
            <div className="space-y-2">
              <div className="h-4 w-full bg-muted/50 animate-pulse rounded" />
              <div className="h-4 w-5/6 bg-muted/50 animate-pulse rounded" />
              <div className="h-4 w-4/6 bg-muted/50 animate-pulse rounded" />
            </div>

            {/* Rating histogram */}
            <div className="h-28 w-full bg-muted/50 animate-pulse rounded-lg" />
          </div>
        </div>

        {/* Reviews section */}
        <div className="mt-12 space-y-4">
          <div className="h-6 w-36 bg-muted/50 animate-pulse rounded" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="size-8 rounded-full bg-muted/50 animate-pulse" />
                <div className="h-4 w-28 bg-muted/50 animate-pulse rounded" />
                <div className="h-4 w-20 bg-muted/50 animate-pulse rounded ml-auto" />
              </div>
              <div className="space-y-2">
                <div className="h-3.5 w-full bg-muted/50 animate-pulse rounded" />
                <div className="h-3.5 w-5/6 bg-muted/50 animate-pulse rounded" />
                <div className="h-3.5 w-3/4 bg-muted/50 animate-pulse rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
