export default function TrendingLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Back link */}
      <div className="h-4 w-28 bg-muted/50 animate-pulse rounded mb-6" />

      {/* Trending section */}
      <div className="mb-14">
        <div className="h-8 w-48 bg-muted/50 animate-pulse rounded mb-2" />
        <div className="h-4 w-72 bg-muted/50 animate-pulse rounded mb-8" />
        <div className="flex flex-wrap gap-5">
          {Array.from({ length: 20 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2" style={{ width: 160 }}>
              <div className="bg-muted/50 animate-pulse rounded-lg" style={{ width: 160, height: 213 }} />
              <div className="h-3.5 w-3/4 bg-muted/50 animate-pulse rounded" />
              <div className="h-3 w-1/2 bg-muted/50 animate-pulse rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* Coming soon section */}
      <div>
        <div className="h-8 w-44 bg-muted/50 animate-pulse rounded mb-2" />
        <div className="h-4 w-64 bg-muted/50 animate-pulse rounded mb-8" />
        <div className="flex flex-wrap gap-5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2" style={{ width: 160 }}>
              <div className="bg-muted/50 animate-pulse rounded-lg" style={{ width: 160, height: 213 }} />
              <div className="h-3.5 w-3/4 bg-muted/50 animate-pulse rounded" />
              <div className="h-3 w-1/2 bg-muted/50 animate-pulse rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
