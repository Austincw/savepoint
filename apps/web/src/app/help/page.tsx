import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/layout/footer";
import { ImageIcon } from "lucide-react";

export const metadata: Metadata = {
  title: "Help — Savepoint",
  description: "Learn how to use every part of Savepoint.",
};

const SECTIONS = [
  {
    id: "games",
    title: "Browsing Games",
    url: "/games",
    summary:
      "The Games page is your starting point for discovering what to play next.",
    bullets: [
      "Browse trending games and recently logged titles from the community",
      "Filter by genre (RPG, Shooter, Platformer, and more) and platform (PS5, Xbox, Switch, PC, etc.)",
      "Select multiple genres and platforms at once to narrow results",
      "Click any game card to open its full detail page",
    ],
  },
  {
    id: "game-detail",
    title: "Game Detail",
    url: "/games/[slug]",
    summary:
      "The game detail page is the hub for everything about a specific title.",
    bullets: [
      "View the game's summary, release year, genres, platforms, developer, and publisher",
      "See the IGDB critic score alongside Savepoint's community average rating",
      "Log the game using the Log button — set your status (Playing, Beaten, Completed, etc.), rating, and playtime",
      "Write or edit a review directly on this page",
      "Browse recent community reviews and see rating distribution",
      "View your synced achievements for this game if you have a linked platform account",
      "See which public lists feature this game",
    ],
  },
  {
    id: "trending",
    title: "Trending & Coming Soon",
    url: "/games/trending",
    summary: "Discover what's hot right now and what's on the horizon.",
    bullets: [
      "Trending across gaming is sourced from IGDB based on recent releases and hype",
      "Trending on Savepoint (View all on the Games page) shows the games the Savepoint community plays most",
      "Coming Soon shows the most anticipated upcoming releases with their expected dates",
      "IGDB data refreshes hourly — check back often for the latest",
    ],
  },
  {
    id: "search",
    title: "Search",
    url: "/search",
    summary: "Find games, players, and lists all from one search bar.",
    bullets: [
      "Type any game title to search IGDB's full catalog — millions of games across all platforms",
      "Switch to the Players tab to find other Savepoint users by username",
      "The Lists tab searches all public community lists by title",
      "Click a result to go directly to that game, profile, or list",
      "You can also use the search bar in the navbar for a quick inline lookup",
    ],
  },
  {
    id: "feed",
    title: "Activity Feed",
    url: "/feed",
    summary:
      "Your feed shows a live stream of activity from everyone you follow.",
    bullets: [
      "See when friends log a new game, update their status, post a review, or create a list",
      "The 'Now in Gaming' sidebar shows trending and anticipated games from IGDB",
      "Follow more users to make your feed more active",
      "Feed requires an account — sign up to get started",
    ],
  },
  {
    id: "profiles",
    title: "User Profiles",
    url: "/users/[username]",
    summary: "Every Savepoint user has a public profile showing their gaming history.",
    bullets: [
      "View stats: total games logged, reviews written, followers, following count, and total playtime",
      "Browse their game log, reviews, and public lists via tabs",
      "Your own private logs appear on your profile marked Private — only you can see them",
      "Follow or unfollow the user with the Follow button",
      "Visit /users/[username]/achievements to see their earned trophies and achievements",
      "Edit your own profile from Settings → Profile",
    ],
  },
  {
    id: "lists",
    title: "Game Lists",
    url: "/lists",
    summary: "Create and browse curated collections of games.",
    bullets: [
      "Browse all public community lists sorted by newest or most liked",
      "Create your own list from the Lists page or from any game detail page",
      "Lists can be ranked (numbered) or unranked, and public or private",
      "Add a note to each game in your list to explain why it's included",
      "Like other users' lists to save them and show appreciation",
    ],
  },
  {
    id: "notifications",
    title: "Notifications",
    url: "/notifications",
    summary: "Stay up to date when people interact with your content.",
    bullets: [
      "Get notified when someone follows you, likes your review, or likes your list",
      "The bell icon in the navbar shows your unread count",
      "Click a notification to go directly to the relevant page",
      "Use Mark all as read to clear your inbox in one click",
    ],
  },
  {
    id: "settings",
    title: "Profile Settings",
    url: "/settings/profile",
    summary: "Customize how your profile appears to other users.",
    bullets: [
      "Set your display name, bio, location, and website",
      "Upload a custom avatar image (JPEG, PNG, WebP, or GIF, max 2 MB)",
      "Danger zone: permanently delete your account and all associated data",
    ],
  },
  {
    id: "privacy",
    title: "Privacy & Security",
    url: "/settings/privacy",
    summary: "Manage how you sign in.",
    bullets: [
      "Change your email address — you'll need your current password",
      "Change your password, which signs you out on your other devices",
      "If you signed up with Google, Discord, or Twitch, you can add a password shortly after signing in",
    ],
  },
  {
    id: "linked-accounts",
    title: "Linked Accounts",
    url: "/settings/accounts",
    summary:
      "Connect your gaming platform accounts to sync achievements automatically.",
    bullets: [
      "Link Steam using your Steam ID — requires a public Steam profile",
      "Link PlayStation using your NPSSO token from the PSN website",
      "Link Xbox using your public gamertag via the OpenXBL service",
      "Once linked, achievements sync automatically and appear on game detail pages",
      "Unlink any account at any time from this page",
    ],
  },
] as const;

function ScreenshotPlaceholder({ label }: { label: string }) {
  return (
    <div className="mt-4 rounded-lg border-2 border-dashed border-border bg-card/30 aspect-video flex flex-col items-center justify-center gap-2 text-muted-foreground/50">
      <ImageIcon className="size-6" />
      <span className="text-xs">{label}</span>
    </div>
  );
}

export default function HelpPage() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex-1 mx-auto w-full max-w-5xl px-6 py-16">
        {/* Header */}
        <div className="mb-12">
          <Link
            href="/"
            className="text-sm text-muted-foreground hover:text-primary transition-colors"
          >
            ← Back to Savepoint
          </Link>
          <h1 className="mt-6 text-4xl font-bold tracking-tight">Help</h1>
          <p className="mt-2 text-muted-foreground">
            A guide to every page and feature on Savepoint.
          </p>
        </div>

        <div className="flex gap-12">
          {/* Sticky sidebar — desktop only */}
          <aside className="hidden lg:block w-44 shrink-0">
            <nav className="sticky top-24 space-y-1">
              {SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="block text-sm text-muted-foreground hover:text-primary transition-colors py-0.5"
                >
                  {s.title}
                </a>
              ))}
            </nav>
          </aside>

          {/* Main content */}
          <div className="flex-1 space-y-16">
            {SECTIONS.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-24">
                <div className="flex items-baseline gap-3 flex-wrap">
                  <h2 className="text-xl font-semibold text-foreground">
                    {section.title}
                  </h2>
                  <Link
                    href={section.url.includes("[") ? "#" : section.url}
                    className="text-xs text-muted-foreground hover:text-primary transition-colors font-mono"
                  >
                    {section.url}
                  </Link>
                </div>
                <p className="mt-2 text-muted-foreground text-sm leading-relaxed">
                  {section.summary}
                </p>
                <ul className="mt-3 space-y-1.5">
                  {section.bullets.map((b) => (
                    <li
                      key={b}
                      className="flex gap-2 text-sm text-foreground/80"
                    >
                      <span className="text-primary mt-0.5 shrink-0">→</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <ScreenshotPlaceholder label={`${section.title} screenshot`} />
              </section>
            ))}

            {/* Still need help? */}
            <section className="rounded-lg border border-border bg-card p-6 space-y-2">
              <h2 className="text-base font-semibold">Still need help?</h2>
              <p className="text-sm text-muted-foreground">
                Can&apos;t find what you&apos;re looking for? Send a message and I&apos;ll get
                back to you.
              </p>
              <Link
                href="/contact"
                className="inline-flex items-center text-sm text-primary hover:underline underline-offset-4 mt-1"
              >
                Contact us →
              </Link>
            </section>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
