import type { ApiComment, VoteValue } from "./comments";

// Browser-side wrapper around the comment routes. Every call resolves to a result
// (never throws), so components handle errors in one way.

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

export interface CommentPage {
  data: ApiComment[];
  nextCursor: string | null;
}

async function request<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, init);
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const error =
        body && typeof body.error === "string" ? body.error : "Something went wrong. Please try again.";
      return { ok: false, status: res.status, error };
    }
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, status: 0, error: "Couldn't reach the server. Check your connection." };
  }
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const withCursor = (url: string, cursor?: string | null) =>
  cursor ? `${url}?cursor=${encodeURIComponent(cursor)}` : url;

export const commentsApi = {
  list: (reviewId: string, cursor?: string | null) =>
    request<CommentPage>(withCursor(`/api/reviews/${reviewId}/comments`, cursor)),

  replies: (commentId: string, cursor?: string | null) =>
    request<CommentPage>(withCursor(`/api/comments/${commentId}/replies`, cursor)),

  create: (reviewId: string, body: string, parentId?: string) =>
    request<{ data: ApiComment }>(
      `/api/reviews/${reviewId}/comments`,
      json("POST", parentId ? { body, parentId } : { body })
    ),

  remove: (commentId: string) =>
    request<{ success: true }>(`/api/comments/${commentId}`, { method: "DELETE" }),

  vote: (commentId: string, value: VoteValue) =>
    request<{ score: number; myVote: VoteValue }>(
      `/api/comments/${commentId}/vote`,
      json("PUT", { value })
    ),
};

// Cursor that continues just after a given createdAt (same encoding as lib/pagination,
// built with btoa so it works in the browser). Used to fetch the replies that come
// after the preview the server already sent.
export function cursorAfter(createdAtIso: string): string {
  return btoa(createdAtIso).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
