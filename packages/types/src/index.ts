// ============================================================
// Shared API Response Types
// These mirror the shape returned by the Next.js backend.
// ============================================================

// ─── Auth ────────────────────────────────────────────────────

export interface MobileUser {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
  name: string | null;
  image: string | null;
  avatarUrl: string | null;
  bio: string | null;
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: MobileUser;
  isNewUser?: boolean;
}

export interface RefreshResponse {
  accessToken: string;
  expiresAt: string;
}

// ─── Users ───────────────────────────────────────────────────

export interface UserStats {
  gamesLogged: number;
  reviewCount: number;
  listCount: number;
  followerCount: number;
  followingCount: number;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string | null;
  name: string | null;
  bio: string | null;
  avatarUrl: string | null;
  image: string | null;
  createdAt: string;
  isFollowing: boolean;
  stats: UserStats;
}

export interface FollowUser {
  id: string;
  username: string | null;
  displayName: string | null;
  name: string | null;
  avatarUrl: string | null;
  image: string | null;
}

// ─── Games ───────────────────────────────────────────────────

export interface GameSummary {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  releaseDate: string | null;
  avgRating: number | null;
  ratingCount: number;
}

export interface GameDetail extends GameSummary {
  description: string | null;
  genres: { id: string; name: string }[];
  platforms: { id: string; name: string }[];
  developer: string | null;
  publisher: string | null;
  igdbId: number | null;
  steamAppId: number | null;
  ratingHistogram: Record<string, number> | null;
  userLog?: GameLogEntry | null;
}

// ─── Logs ────────────────────────────────────────────────────

export type CompletionStatus =
  | "PLAYING"
  | "BEATEN"
  | "COMPLETED"
  | "DROPPED"
  | "WANT_TO_PLAY"
  | "BACKLOG"
  | "SHELVED";

export interface GameLogEntry {
  id: string;
  status: CompletionStatus;
  rating: number | null;
  playtimeMinutes: number | null;
  startDate: string | null;
  endDate: string | null;
  isPrivate: boolean;
  updatedAt: string;
  platforms: { platformId: string }[];
  game: GameSummary;
}

// ─── Reviews ─────────────────────────────────────────────────

export interface ReviewItem {
  id: string;
  body: string;
  rating: number | null;
  hasSpoilers: boolean;
  publishedAt: string;
  updatedAt: string;
  likedByViewer: boolean;
  _count: { likes: number };
  user: {
    id: string;
    username: string | null;
    displayName: string | null;
    name: string | null;
    avatarUrl: string | null;
    image: string | null;
  };
}

// ─── Feed ────────────────────────────────────────────────────

export interface ActivityItem {
  id: string;
  type: string;
  createdAt: string;
  actor: {
    id: string;
    username: string | null;
    displayName: string | null;
    name: string | null;
    avatarUrl: string | null;
    image: string | null;
  };
  game?: GameSummary | null;
  review?: {
    id: string;
    body: string;
    rating: number | null;
  } | null;
  list?: {
    id: string;
    title: string;
  } | null;
  targetUser?: {
    id: string;
    username: string | null;
    displayName: string | null;
  } | null;
  metadata?: {
    status?: string;
    rating?: number | null;
    playtimeMinutes?: number | null;
  } | null;
}

// ─── Notifications ───────────────────────────────────────────

export interface NotificationItem {
  id: string;
  type: string;
  actorName: string;
  actorAvatar: string | null;
  message: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

// ─── Lists ───────────────────────────────────────────────────

export interface ListItem {
  id: string;
  title: string;
  description: string | null;
  isRanked: boolean;
  isPrivate: boolean;
  updatedAt: string;
  _count: { entries: number; likes: number };
  user: {
    id: string;
    username: string | null;
    displayName: string | null;
    name: string | null;
    avatarUrl: string | null;
    image: string | null;
  };
  entries: {
    position: number;
    game: GameSummary;
  }[];
  likedByViewer?: boolean;
}

// ─── Platform Accounts ───────────────────────────────────────

export type ExternalPlatform = "STEAM" | "PSN" | "XBOX";

export interface PlatformAccount {
  id: string;
  platform: ExternalPlatform;
  externalId: string;
  username: string;
  isPublic: boolean;
  syncedAt: string | null;
}

// ─── Achievements ────────────────────────────────────────────

export interface AchievementItem {
  id: string;
  earnedAt: string;
  isSpoiler: boolean;
  achievement: {
    id: string;
    title: string;
    description: string | null;
    iconUrl: string | null;
    platform: ExternalPlatform;
    isRare: boolean;
    rarityPct: number | null;
    points: number | null;
    game: {
      id: string;
      slug: string;
      title: string;
      coverUrl: string | null;
    };
  };
}

// ─── Pagination ──────────────────────────────────────────────

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
}
