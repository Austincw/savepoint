export default function UserProfileLoading() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Profile header */}
      <div className="flex items-start gap-5 mb-8">
        <div className="size-20 rounded-full bg-muted/50 animate-pulse shrink-0" />
        <div className="flex-1 space-y-3 pt-1">
          <div className="h-7 w-40 bg-muted/50 animate-pulse rounded" />
          <div className="h-4 w-24 bg-muted/50 animate-pulse rounded" />
          <div className="flex gap-2 mt-2">
            <div className="h-5 w-20 bg-muted/50 animate-pulse rounded" />
            <div className="h-5 w-20 bg-muted/50 animate-pulse rounded" />
            <div className="h-5 w-20 bg-muted/50 animate-pulse rounded" />
          </div>
        </div>
        <div className="h-9 w-24 bg-muted/50 animate-pulse rounded-lg" />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border mb-6">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-9 w-20 bg-muted/50 animate-pulse rounded-t" />
        ))}
      </div>

      {/* Game grid */}
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
        {Array.from({ length: 18 }).map((_, i) => (
          <div key={i} className="aspect-[3/4] rounded-md bg-muted/50 animate-pulse" />
        ))}
      </div>
    </div>
  );
}
