import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { getPublicLists, getUserLists } from "@/server/queries/lists";
import { ListCard } from "@/components/list/list-card";
import { ListEditor } from "@/components/list/list-editor";
import { ListIcon, PlusIcon } from "lucide-react";

export const metadata: Metadata = {
  title: "Game Lists — Savepoint",
  description: "Discover curated game lists from the Savepoint community.",
};

export const revalidate = 300;

type SortOption = "recent" | "popular";

interface ListsPageProps {
  searchParams: Promise<{ sort?: string; new?: string }>;
}

export default async function ListsPage({ searchParams }: ListsPageProps) {
  const { sort: rawSort } = await searchParams;
  const sort: SortOption = rawSort === "popular" ? "popular" : "recent";

  const [session, publicLists] = await Promise.all([
    auth(),
    getPublicLists({ sort, limit: 24 }),
  ]);

  const userId = session?.user?.id ?? null;

  // Also fetch the viewer's own lists for the sidebar
  const myLists = userId
    ? await getUserLists(userId, { includePrivate: true, limit: 10 })
    : [];

  // Trim to page size (we fetched limit+1)
  const hasMore = publicLists.length > 24;
  const displayLists = publicLists.slice(0, 24);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ListIcon className="size-6 text-primary" />
            Game Lists
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Curated collections from the community
          </p>
        </div>

        {userId && <ListEditor />}
      </div>

      <div className="flex gap-10">
        {/* Main column */}
        <div className="flex-1 min-w-0">
          {/* Sort tabs */}
          <div className="flex items-center gap-1 mb-6 border-b border-border pb-3">
            {(["recent", "popular"] as SortOption[]).map((s) => (
              <Link
                key={s}
                href={`/lists?sort=${s}`}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors capitalize ${
                  sort === s
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent"
                }`}
              >
                {s === "popular" ? "Most liked" : "Recently created"}
              </Link>
            ))}
          </div>

          {displayLists.length === 0 ? (
            <div className="flex flex-col items-center gap-4 py-20 text-center">
              <ListIcon className="size-12 text-muted-foreground/20" />
              <p className="text-muted-foreground text-sm">
                No public lists yet. Create the first one!
              </p>
              {userId && <ListEditor />}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
              {displayLists.map((list) => (
                <ListCard key={list.id} list={list} />
              ))}
            </div>
          )}

          {hasMore && (
            <div className="text-center pt-8">
              <Link
                href={`/lists?sort=${sort}&page=2`}
                className="text-sm text-primary hover:underline"
              >
                Load more →
              </Link>
            </div>
          )}
        </div>

        {/* Sidebar — My Lists */}
        {userId && myLists.length > 0 && (
          <aside className="hidden lg:flex flex-col gap-4 w-56 shrink-0">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">My lists</h3>
              <ListEditor
                trigger={
                  <button
                    type="button"
                    className="text-primary hover:underline text-xs"
                    aria-label="New list"
                  >
                    <PlusIcon className="size-4" />
                  </button>
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              {myLists.slice(0, 10).map((list) => (
                <Link
                  key={list.id}
                  href={`/lists/${list.id}`}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent transition-colors group"
                >
                  <span className="truncate text-muted-foreground group-hover:text-foreground transition-colors">
                    {list.title}
                  </span>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {list._count.entries}
                  </span>
                </Link>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
