export default function SearchLoading() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Search bar */}
      <div className="h-11 w-full bg-muted/50 animate-pulse rounded-lg mb-8" />

      {/* Results grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="aspect-[3/4] rounded-lg bg-muted/50 animate-pulse" />
            <div className="h-3.5 w-3/4 bg-muted/50 animate-pulse rounded" />
            <div className="h-3 w-1/2 bg-muted/50 animate-pulse rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}
