import type { ApiComment, VoteValue } from "./comments";
import { json, request } from "./api-client";
export type { ApiResult } from "./api-client";

// Browser-side wrapper around the comment routes. Every call resolves to a result
// (never throws), so components handle errors in one way.

export interface CommentPage {
  data: ApiComment[];
  nextCursor: string | null;
}

const withCursor = (url: string, cursor?: string | null) =>
  cursor ? `${url}?cursor=${encodeURIComponent(cursor)}` : url;

export const commentsApi = {
  list: (reviewId: string, cursor?: string | null) =>
    request<CommentPage>(withCursor(`/api/reviews/${reviewId}/comments`, cursor)),

  replies: (commentId: string, cursor?: string | null) =>
    request<CommentPage>(withCursor(`/api/comments/${commentId}/replies`, cursor)),

  create: (reviewId: string, body: string, parentId?: string, hasSpoilers = false) =>
    request<{ data: ApiComment }>(
      `/api/reviews/${reviewId}/comments`,
      json("POST", {
        body,
        ...(parentId ? { parentId } : {}),
        // Only sent when ticked, so requests without a tag stay exactly as before
        ...(hasSpoilers ? { hasSpoilers: true } : {}),
      })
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
