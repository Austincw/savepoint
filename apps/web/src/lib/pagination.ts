// ============================================================
// Cursor-Based Pagination
//
// Why cursor over offset:
// - OFFSET N gets slower as N grows (DB must scan all skipped rows)
// - Cursor is O(log n) at any position via the indexed column
// - Works correctly when rows are inserted/deleted mid-session
//
// All paginated queries in Savepoint use this pattern.
// The cursor is the `createdAt` timestamp of the last item returned,
// encoded as a base64 string for URL-safety.
//
// Usage (server-side):
//   const { items, nextCursor } = await paginatedQuery({
//     query: (cursor) => prisma.activity.findMany({
//       where: { userId, createdAt: cursor ? { lt: cursor } : undefined },
//       orderBy: { createdAt: "desc" },
//       take: PAGE_SIZE + 1, // fetch one extra to detect next page
//     }),
//     cursor: decodeCursor(req.searchParams.get("cursor")),
//     limit: PAGE_SIZE,
//   });
// ============================================================

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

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

// Parse page size from URL param, clamped to [1, MAX_PAGE_SIZE]
export function parsePageSize(param: string | null, defaultSize = DEFAULT_PAGE_SIZE): number {
  if (!param) return defaultSize;
  const n = parseInt(param, 10);
  if (isNaN(n)) return defaultSize;
  return Math.min(Math.max(1, n), MAX_PAGE_SIZE);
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

// For items that don't use createdAt as cursor key (e.g., ordered by position)
// Use a numeric ID-based cursor instead
export function encodeIdCursor(id: string): string {
  return Buffer.from(id).toString("base64url");
}

export function decodeIdCursor(cursor: string | null | undefined): string | null {
  if (!cursor) return null;
  try {
    return Buffer.from(cursor, "base64url").toString("utf-8");
  } catch {
    return null;
  }
}
