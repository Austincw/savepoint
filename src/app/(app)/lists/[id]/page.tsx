import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { getListById, isListLikedByUser } from "@/server/queries/lists";
import { getUserLists } from "@/server/queries/lists";
import { ListEditor } from "@/components/list/list-editor";
import { ListLikeButton } from "@/components/list/list-like-button";
import { AddToListButton } from "@/components/list/add-to-list-button";
import { StarRatingDisplay } from "@/components/rating/star-rating-display";
import {
  CalendarIcon,
  GamepadIcon,
  ListIcon,
  PenLineIcon,
  LockIcon,
} from "lucide-react";

export const revalidate = 300;

interface ListPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: ListPageProps): Promise<Metadata> {
  const { id } = await params;
  const list = await getListById(id);
  if (!list) return { title: "List Not Found" };
  const owner = list.user.displayName ?? list.user.name ?? list.user.username ?? "User";
  return {
    title: `${list.title} — ${owner}'s list on Savepoint`,
    description: list.description ?? `${owner}'s ${list._count.entries}-game list on Savepoint.`,
  };
}

export default async function ListDetailPage({ params }: ListPageProps) {
  const { id } = await params;

  const [list, session] = await Promise.all([getListById(id), auth()]);
  if (!list) notFound();

  const userId = session?.user?.id ?? null;
  const isOwner = userId === list.user.id;

  // Private list — only owner can view
  if (!list.isPublic && !isOwner) notFound();

  const [viewerLiked, userLists] = await Promise.all([
    userId ? isListLikedByUser(userId, list.id) : Promise.resolve(false),
    userId && !isOwner
      ? getUserLists(userId, { includePrivate: true, limit: 50 })
      : Promise.resolve([]),
  ]);

  const owner = list.user.displayName ?? list.user.name ?? list.user.username ?? "User";
  const ownerUsername = list.user.username;
  const ownerAvatar = list.user.avatarUrl ?? list.user.image;

  const createdDate = new Date(list.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8">
      {/* ---- List header ---- */}
      <div className="mb-8">
        {/* Owner */}
        <div className="flex items-center gap-2 mb-4">
          <Link
            href={ownerUsername ? `/users/${ownerUsername}` : "#"}
            className="flex items-center gap-2 group"
          >
            <div className="relative size-7 overflow-hidden rounded-full bg-muted shrink-0">
              {ownerAvatar ? (
                <Image
                  src={ownerAvatar}
                  alt={owner}
                  fill
                  sizes="28px"
                  className="object-cover"
                />
              ) : (
                <div className="flex size-full items-center justify-center text-[10px] font-semibold text-muted-foreground">
                  {owner.slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>
            <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">
              {owner}
            </span>
          </Link>

          {!list.isPublic && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <LockIcon className="size-3" />
              Private
            </span>
          )}
        </div>

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold leading-tight mb-2">
              {list.title}
            </h1>
            {list.description && (
              <p className="text-muted-foreground text-sm leading-relaxed max-w-xl">
                {list.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <GamepadIcon className="size-3.5" />
                {list._count.entries} game{list._count.entries !== 1 ? "s" : ""}
              </span>
              <span className="flex items-center gap-1">
                <CalendarIcon className="size-3.5" />
                {createdDate}
              </span>
              {list.isRanked && (
                <span className="rounded-full bg-yellow-500/10 text-yellow-500 border border-yellow-500/30 px-2 py-0.5">
                  Ranked
                </span>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {!isOwner && userId && (
              <ListLikeButton
                listId={list.id}
                initialCount={list._count.likes}
                initialLiked={viewerLiked}
                isAuthenticated={true}
              />
            )}

            {isOwner && (
              <ListEditor
                existingList={{
                  id: list.id,
                  title: list.title,
                  description: list.description,
                  type: list.type as "CUSTOM" | "WISHLIST" | "BACKLOG" | "FAVORITES",
                  isPublic: list.isPublic,
                  isRanked: list.isRanked,
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* ---- Game entries ---- */}
      {list.entries.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-16 rounded-xl border border-dashed border-border text-center">
          <ListIcon className="size-10 text-muted-foreground/20" />
          <p className="text-muted-foreground text-sm">
            {isOwner ? "Add some games to get started!" : "This list is empty."}
          </p>
          {isOwner && (
            <Link
              href="/search"
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <GamepadIcon className="size-4" />
              Browse games
            </Link>
          )}
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-border rounded-xl border border-border overflow-hidden">
          {list.entries.map((entry, idx) => {
            const game = entry.game as {
              id: string;
              slug: string;
              title: string;
              coverUrl: string | null;
              releaseDate: Date | null;
              avgRating: number | null;
              ratingCount: number;
              platforms: Array<{ platform: { name: string; abbreviation: string | null; slug: string } }>;
            };

            return (
              <div key={entry.id} className="flex items-center gap-4 p-4 hover:bg-accent/40 transition-colors group">
                {/* Rank number (ranked lists) */}
                {list.isRanked && (
                  <span className="w-6 shrink-0 text-right text-sm font-bold tabular-nums text-muted-foreground">
                    {idx + 1}
                  </span>
                )}

                {/* Cover */}
                <Link href={`/games/${game.slug}`} className="shrink-0">
                  <div className="relative size-14 overflow-hidden rounded-md border border-border/50 bg-muted hover:ring-2 hover:ring-primary/50 transition-all">
                    {game.coverUrl ? (
                      <Image
                        src={game.coverUrl}
                        alt={`${game.title} cover`}
                        fill
                        sizes="56px"
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center">
                        <GamepadIcon className="size-5 text-muted-foreground/40" />
                      </div>
                    )}
                  </div>
                </Link>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <Link
                    href={`/games/${game.slug}`}
                    className="text-sm font-medium hover:text-primary transition-colors line-clamp-1"
                  >
                    {game.title}
                  </Link>
                  <div className="flex items-center gap-3 mt-0.5">
                    {game.releaseDate && (
                      <span className="text-xs text-muted-foreground">
                        {new Date(game.releaseDate).getFullYear()}
                      </span>
                    )}
                    {game.avgRating !== null && (
                      <StarRatingDisplay rating={game.avgRating} size="sm" showText />
                    )}
                  </div>
                  {entry.note && (
                    <p className="mt-1 text-xs text-muted-foreground italic line-clamp-2">
                      {entry.note}
                    </p>
                  )}
                </div>

                {/* Platforms */}
                <div className="hidden sm:flex flex-wrap gap-1 shrink-0">
                  {game.platforms?.slice(0, 2).map((p) => (
                    <span
                      key={p.platform.slug}
                      className="rounded-sm border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground"
                    >
                      {p.platform.abbreviation ?? p.platform.name}
                    </span>
                  ))}
                </div>

                {/* Remove (owner only) */}
                {isOwner && (
                  <RemoveEntryButton listId={list.id} gameId={game.id} />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add more games CTA for owner */}
      {isOwner && list.entries.length > 0 && (
        <div className="mt-4 text-center">
          <Link
            href="/search"
            className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
          >
            <PenLineIcon className="size-4" />
            Add more games
          </Link>
        </div>
      )}

      {/* Non-owner: "Add to my list" widget */}
      {!isOwner && userId && userLists.length > 0 && (
        <div className="mt-8 p-4 rounded-xl border border-border bg-card">
          <p className="text-sm text-muted-foreground mb-3">Save games from this list</p>
          <div className="flex flex-wrap gap-2">
            {list.entries.slice(0, 5).map((entry) => {
              const userListsForGame = userLists.map((l) => ({
                id: l.id,
                title: l.title,
                _count: l._count,
              }));

              return (
                <AddToListButton
                  key={entry.id}
                  gameId={entry.game.id}
                  gameTitle={entry.game.title}
                  initialListIdsWithGame={[]}
                  userLists={userListsForGame}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Remove entry button (client component) ----
// Inline to keep the list page file self-contained for the simple case
import { RemoveEntryButtonClient } from "./remove-entry-button";
const RemoveEntryButton = RemoveEntryButtonClient;
