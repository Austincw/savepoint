# Savepoint

[![CI](https://github.com/Austincw/savepoint/actions/workflows/ci.yml/badge.svg)](https://github.com/Austincw/savepoint/actions/workflows/ci.yml)

A social game-tracking platform: log what you play, rate and review games, build lists, follow friends, and sync achievements from Steam, Xbox and PlayStation. Think Letterboxd, for video games.

**Live:** [savepoint-eight.vercel.app](https://savepoint-eight.vercel.app) · **Stack:** TypeScript, Next.js, PostgreSQL, Prisma, Redis, Expo (React Native)

## What it does

- **Game catalog** backed by the IGDB API, with fuzzy search that tolerates typos and partial titles
- **Logging and reviews:** completion status, play sessions, star ratings, reviews, comments and likes
- **Lists:** custom lists plus built-in wishlist, backlog and favorites, with drag-to-reorder and likes
- **Social graph:** follows, an activity feed, and in-app and push notifications
- **Platform linking:** import achievements from Steam, Xbox (OpenXBL) and PlayStation Network
- **Web and native mobile clients** sharing one REST API and one set of types

## Architecture

```mermaid
flowchart LR
  Web[Next.js web app] --> API
  Mobile[Expo mobile app] -->|Bearer JWT| API
  subgraph API[Next.js route handlers, ~40 REST endpoints]
    Auth[Auth.js sessions + mobile JWT]
    RL[Rate limiting]
  end
  API --> PG[(PostgreSQL / Supabase<br/>Prisma, RLS, pg_trgm)]
  API --> Redis[(Upstash Redis<br/>cache + rate limits)]
  API --> IGDB[IGDB / Twitch]
  API --> Platforms[Steam · Xbox · PSN]
  API --> Push[Expo push notifications]
```

The repo is a Turborepo monorepo with pnpm workspaces:

```
apps/web      Next.js app: UI, REST API (src/app/api), Prisma schema and migrations
apps/mobile   Expo Router app that consumes the same API
packages/     Shared TypeScript types
```

## Backend design highlights

- **Data model.** About 40 Prisma models covering users, games and their metadata (genres, platforms, franchises, companies), logs, reviews, lists, follows, activity, notifications and achievements, evolved through versioned migrations.
- **Two auth paths, one API.** The web app uses Auth.js sessions (credentials plus Google, Discord and Twitch OAuth). The mobile app uses HS256 access tokens with single-use refresh tokens that rotate on every refresh and are stored only as SHA-256 hashes.
- **Row-level security.** RLS is enabled on every public table, so the database stays locked down even if the Supabase API is reached directly.
- **Fuzzy search.** Search uses PostgreSQL's `pg_trgm` trigram similarity, with a fallback to IGDB for games not yet in the local catalog.
- **Caching in two layers.** Next.js ISR serves public game and profile pages. Redis holds hot shared data: the trending list, per-user feeds (invalidated on new activity) and the IGDB app token.
- **Rate limiting.** Upstash sliding-window limiters are tuned per endpoint class (general API, auth, writes, IGDB proxy, contact form) to block brute-force attempts and protect upstream API quotas.
- **Cursor pagination.** Feeds and lists use cursor pagination instead of `OFFSET`, so page cost stays flat as data grows and rows can't be skipped or duplicated between pages.
- **Encrypted third-party tokens.** PlayStation OAuth tokens are encrypted at rest with AES-256-GCM, versioned (`v1:`) for future key or algorithm changes, and migrated from plaintext by a one-off script.
- **Input validation.** Zod schemas validate request bodies in the API route handlers.

## Testing and CI

Unit tests (Vitest) cover the security- and correctness-critical library code: cursor pagination, AES-256-GCM token encryption (including tamper and wrong-key cases), and mobile auth (JWT claims and expiry, hashed storage, single-use refresh-token rotation, replay rejection). GitHub Actions runs lint, typecheck and tests on every push and pull request.

## Running locally

Requirements: Node 20+, pnpm 10, a PostgreSQL database (Supabase works), and an Upstash Redis instance.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # then fill in the values
pnpm --filter @savepoint/web db:migrate        # apply migrations
pnpm --filter @savepoint/web db:seed           # optional seed data
pnpm dev                                       # web app on http://localhost:3000
pnpm dev:mobile                                # Expo dev server
```

Other scripts: `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`.

## Status

This is a personal project, built and deployed in early 2026. Next on the roadmap: API route integration tests, more platform integrations, and public profile sharing cards.
