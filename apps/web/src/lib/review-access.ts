// Who may see a review (and therefore its comments). One rule, used by the review
// page and, later, every comment route, so private and deleted reviews can't leak
// through a side door.
export interface ReviewAccessFields {
  userId: string;
  isPrivate: boolean;
  deletedAt: Date | null;
}

export function canViewReview(
  review: ReviewAccessFields,
  viewerId: string | null | undefined
): boolean {
  if (review.deletedAt) return false;
  if (review.isPrivate) return !!viewerId && viewerId === review.userId;
  return true;
}
