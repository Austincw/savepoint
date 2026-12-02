

// Encode a Date to a URL-safe cursor string
export function encodeCursor(date: Date): string {
  return Buffer.from(date.toISOString()).toString("base64url");
}

// Decode a cursor string back to a Date (returns null for invalid/missing cursors)
export function decodeCursor(cursor: string | null | undefined): Date | null {
  if (!cursor) return null;
  try {
    const decoded = Buffer.from(cursor, "base64url").toString("utf-8");
    const date = new Date(decoded);
    // Validate — NaN date means invalid cursor
    return isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

// Paginated result type
export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;  // null = no more pages
  hasMore: boolean;
}

// Extract a paginated result from an array that was fetched with (limit + 1)
// This avoids an extra COUNT query.
export function buildPaginatedResult<T extends { createdAt: Date }>(
  items: T[],
  limit: number
): PaginatedResult<T> {
  const hasMore = items.length > limit;
  const trimmed = hasMore ? items.slice(0, limit) : items;
  const lastItem = trimmed[trimmed.length - 1];

  return {
    items: trimmed,
    nextCursor: hasMore && lastItem ? encodeCursor(lastItem.createdAt) : null,
    hasMore,
  };
}
