export default function ListsLoading() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Heading row */}
      <div className="flex items-center justify-between mb-8">
        <div className="h-8 w-32 bg-muted/50 animate-pulse rounded" />
        <div className="h-9 w-28 bg-muted/50 animate-pulse rounded-lg" />
      </div>

      {/* List cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-border bg-card overflow-hidden">
            {/* 2×2 cover grid */}
            <div className="grid grid-cols-2 h-32 bg-muted/50 animate-pulse" />
            <div className="p-3 space-y-2">
              <div className="h-4 w-3/4 bg-muted/50 animate-pulse rounded" />
              <div className="h-3 w-1/2 bg-muted/50 animate-pulse rounded" />
              <div className="flex gap-2 mt-1">
                <div className="h-3 w-16 bg-muted/50 animate-pulse rounded" />
                <div className="h-3 w-12 bg-muted/50 animate-pulse rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
