# Savepoint

Letterboxd-style app for video games (Xbox, PlayStation, Switch, PC). Turborepo + pnpm workspaces.

- `apps/web` — Next.js 16 (App Router), React 19, TypeScript 5, Tailwind v4, shadcn/ui v3
- `apps/mobile` — Expo SDK 55 / React Native 0.83 (back burner; web is the priority)
- `packages/types` — shared API types (`@savepoint/types`)

## Commands
- pnpm is not on the default PATH: use `/Users/awashington/Library/pnpm/pnpm`
- Web dev (from root): `pnpm dev`
- Mobile (run directly, turbo breaks the Expo menu): `cd apps/mobile && pnpm start`
- Build: `turbo run build --filter=@savepoint/web`
- Seed: `pnpm --filter @savepoint/web db:seed` (idempotent)
- Run node/npm/pnpm commands without asking

## Git workflow
- All changes go on `development`; push; open a PR `development` → `main`
- NEVER commit or push directly to `main`

## Conventions
- Path alias: `@/*` → `src/*` (never `@/src/`)
- Server Actions in `apps/web/src/server/actions/`, cached queries in `server/queries/` (React `cache()`)
- Pagination is cursor-based (base64url Date), never offset
- Rate limiting via Upstash sliding window per route
- Auth: Auth.js v5 (`lib/auth.ts`); `lib/session.ts` `getSessionUser()` handles cookie + mobile Bearer JWT
- Route protection lives in `proxy.ts` (Next 16 rename of middleware)
- Game data comes from IGDB only. Always verify `igdbId` against the live API (slugs like `hades--1` disambiguate duplicates)

## Prisma 7 gotchas
- `new PrismaClient({ adapter })` with `@prisma/adapter-pg`; zero-arg is a type error
- Client generates to `apps/web/src/generated/prisma/`; import types via `lib/db.ts`
- Config in `apps/web/prisma.config.ts`; `directUrl` is not valid there
- `revalidateTag()` needs 2 args in Next 16, so prefer `revalidatePath()`

## Databases and migrations
- Two Supabase projects: dev (`.env.local`, Vercel Preview) and prod (Vercel Production)
- After any new migration, run `prisma migrate deploy` against BOTH. Prod is run by the user from their terminal

## Boundaries
- Ask before downloading new tools/dependencies
- Never commit `.env*` or secrets
- Only read files relevant to the task; ask before broad exploration
