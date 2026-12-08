interface LoggedRating {
  rating?: number | null;
  isPrivate?: boolean;
}

// Only public ratings count toward a game's average, so its stats need
// recalculating when that public value changes — including when a log is
// switched between private and public with the same rating.
export function publicRatingChanged(before: LoggedRating | null, after: LoggedRating): boolean {
  const publicRating = (log: LoggedRating | null) =>
    log && !log.isPrivate ? (log.rating ?? null) : null;

  return publicRating(before) !== publicRating(after);
}
