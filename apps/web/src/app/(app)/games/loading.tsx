export default function GamesLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Heading */}
      <div className="h-8 w-48 bg-muted/50 animate-pulse rounded mb-2" />
      <div className="h-4 w-64 bg-muted/50 animate-pulse rounded mb-8" />

      {/* Section: Trending */}
      <div className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <div className="h-6 w-40 bg-muted/50 animate-pulse rounded" />
          <div className="h-4 w-16 bg-muted/50 animate-pulse rounded" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="aspect-[3/4] rounded-lg bg-muted/50 animate-pulse" />
              <div className="h-3.5 w-3/4 bg-muted/50 animate-pulse rounded" />
              <div className="h-3 w-1/2 bg-muted/50 animate-pulse rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* Section: Recently logged */}
      <div>
        <div className="h-6 w-44 bg-muted/50 animate-pulse rounded mb-4" />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="aspect-[3/4] rounded-lg bg-muted/50 animate-pulse" />
              <div className="h-3.5 w-3/4 bg-muted/50 animate-pulse rounded" />
              <div className="h-3 w-1/2 bg-muted/50 animate-pulse rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
