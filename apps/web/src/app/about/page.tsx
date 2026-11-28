import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/layout/footer";
import {
  GamepadIcon,
  StarIcon,
  TrophyIcon,
  UsersIcon,
  SearchIcon,
  LinkIcon,
} from "lucide-react";

export const metadata: Metadata = {
  title: "About — Savepoint",
  description:
    "Savepoint is your personal gaming journal — log, rate, and review every game you play.",
};

const FEATURES = [
  {
    icon: GamepadIcon,
    label: "Log Your Games",
    description:
      "Track every game you've played, are playing, or want to play — with status, playtime, and personal notes.",
  },
  {
    icon: StarIcon,
    label: "Rate & Review",
    description:
      "Give games a 5-star rating and write reviews to share your thoughts with the community.",
  },
  {
    icon: TrophyIcon,
    label: "Track Achievements",
    description:
      "Link your Steam, PlayStation, and Xbox accounts to sync trophies and achievements automatically.",
  },
  {
    icon: UsersIcon,
    label: "Follow Friends",
    description:
      "See what your friends are playing in real time via a personalized activity feed.",
  },
  {
    icon: SearchIcon,
    label: "Discover Games",
    description:
      "Browse trending releases, filter by genre and platform, and find your next obsession.",
  },
  {
    icon: LinkIcon,
    label: "Link Your Platforms",
    description:
      "Connect Steam, PSN, and Xbox to unify your gaming history across every platform you play on.",
  },
] as const;

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex-1">
        {/* Hero */}
        <div className="border-b border-border bg-card/30">
          <div className="mx-auto max-w-3xl px-6 py-20 text-center">
            <h1 className="text-5xl font-bold tracking-tight text-primary">
              Savepoint
            </h1>
            <p className="mt-4 text-xl text-muted-foreground">
              Your personal gaming journal.
            </p>
          </div>
        </div>

        <div className="mx-auto max-w-3xl px-6 py-14 space-y-10">
          {/* What it is */}
          <section className="space-y-4 text-foreground/90 leading-relaxed">
            <h2 className="text-2xl font-semibold text-foreground">
              What is Savepoint?
            </h2>
            <p>
              Savepoint is a social platform for gamers who want more than just a
              backlog. Inspired by Letterboxd for film, it gives every game you&apos;ve
              played its own entry — a place to record your status, rate it, write a
              review, and look back on your gaming history years from now.
            </p>
            <p>
              Whether you&apos;re tracking 10 games or 1,000, Savepoint keeps everything
              organized across PlayStation, Xbox, Nintendo Switch, PC, and mobile — in
              one place, under your username.
            </p>
            <p>
              The social layer lets you follow friends and see exactly what they&apos;re
              playing, what they loved, and what they dropped. It&apos;s the gaming
              conversation you&apos;ve been having in group chats — just better organized
              and permanently saved.
            </p>
          </section>

          {/* Features grid */}
          <section>
            <h2 className="text-2xl font-semibold text-foreground mb-6">
              What you can do
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {FEATURES.map((f) => (
                <div
                  key={f.label}
                  className="rounded-lg border border-border bg-card p-5 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <f.icon className="size-4 text-primary" />
                    <span className="text-sm font-semibold text-foreground">
                      {f.label}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {f.description}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* CTA */}
          <section className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/register"
              className="inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground font-medium px-6 py-2.5 text-sm hover:bg-primary/90 transition-colors"
            >
              Create an account
            </Link>
            <Link
              href="/games"
              className="inline-flex items-center justify-center rounded-md border border-border text-foreground font-medium px-6 py-2.5 text-sm hover:bg-card transition-colors"
            >
              Browse games
            </Link>
          </section>
        </div>
      </div>

      <Footer />
    </div>
  );
}
