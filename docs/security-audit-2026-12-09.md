# Security audit: 2026-12-09 (first pass)

Scope covered: `pnpm audit` on the committed lockfile, plus a targeted code scan of
`apps/web` (API routes, server actions, proxy, next.config, secrets in git history).
Second pass added: ownership checks on review/list/notification routes, mobile refresh-token
rotation, privacy on public profile routes.
Third pass added: ownership checks on logs, platform-accounts, lists, likes, follow, achievements sync
(all fine except C8 below).
Scope NOT yet covered: CSRF/origin checks on custom routes, upload/avatar handling,
Auth.js cookie/session settings, OAuth account-linking behavior, remaining routes without schema validation (C4).

## Dependency audit (`pnpm audit`)
Totals: 13 critical, 144 high, 206 moderate, 31 low (most are transitive, dev or mobile tooling).

### Reachable at runtime (web): fix first
| Pkg | Installed | Fixed in | Why it matters |
|---|---|---|---|
| `next` | 16.1.6 | >=16.4.1 (criticals), later for some highs | Unauthenticated RCE via Image Optimization (AVIF/SVG) and `use cache`; proxy/middleware bypass (the app uses `proxy.ts` as its auth gate); Server Action DoS/SSRF; rewrites SSRF |
| `next-auth` | 5.0.0-beta.30 | >=5.0.0-beta.32 | Config errors can make `auth` checks fail open (critical); email homoglyph bypass; malformed Bearer header crash in `getToken()` (we do JWT Bearer for mobile); OAuth cookies not bound to provider |
| `@auth/core` | via next-auth / `@auth/prisma-adapter` | >=0.41.3 | Same email-normalizer and `getToken()` issues |
| `expo-server-sdk` -> `undici` | 7.x | >=7.28.0 | Push sender; 32 advisories (mostly DoS/request smuggling) |
| `sharp` (via next) | | >=0.35.4 | Image processing |
| `zod` | 4.3.x | >=4.6.6 | Used for input validation at API boundaries |

### Build/dev-only or mobile-tooling (defer, record, review in 30 days)
`hono`/`@hono/node-server` (via `prisma` dev tooling), `shadcn` -> `@modelcontextprotocol/sdk`
chain (express-rate-limit, body-parser, path-to-regexp, ip-address, fast-uri, proxy-addr),
`eslint` -> `flatted`, `vitest` -> `tinypool`, and Expo CLI chain (`cross-spawn`, `node-forge`,
`@xmldom/xmldom`, `ws`, `js-yaml`, `brace-expansion`, `picomatch`). Mobile runtime: `axios`
(34 advisories; bump to >=1.15.1).

## Code findings
| # | Severity | Finding | Suggested fix |
|---|---|---|---|
| C1 | Medium | No security headers configured (`next.config.ts` has no `headers()`; `vercel.json` has none). Missing CSP, HSTS, X-Frame-Options/frame-ancestors, X-Content-Type-Options, Referrer-Policy | Add `headers()` with a CSP (start report-only), HSTS, nosniff, frame-ancestors, referrer-policy |
| C2 | Low-Med | `server/actions/sync-achievements.ts` is a `"use server"` file with no auth. Its exports (`syncSteamAchievements`, `syncPsnTrophies`, `syncXboxAchievements`) become publicly callable Server Actions. Mitigated by the `account.userId !== userId` check and unguessable ids, but anyone with a victim's ids can trigger third-party API calls | Remove `"use server"` (they are only imported by `server/jobs/queue.ts`) or move to `server/jobs/` |
| C3 | Info | Routes without a session helper are public reads or auth endpoints (search, games, check-username, register, mobile auth, followers/following/achievements). All use `withRateLimit` | Verify the followers/following/achievements routes respect `isPrivate` (not yet checked) |
| C4 | Info | Many routes have no schema validation (only query params, `cursor`, `platform` cast without check, e.g. achievements route `as ExternalPlatform`) | Validate enums/params with zod at the boundary |
| C6 | Medium | Privacy leak: `getUserAchievementsPage` (`server/queries/platform-accounts.ts`) has no viewer/privacy filter. Public `/api/users/[username]/achievements` and the achievements page list earned achievements with game titles even for games whose log is `isPrivate` | Characterization test first, then hide achievements for games the owner only logged privately (when viewer is not the owner) |
| C8 | Low | `POST /api/reviews/[id]/like` did not check `isPrivate`/`deletedAt`: anyone who knew a review id could like a private or deleted review and notify its author | FIXED: new likes refused with 404 (removing an existing like still allowed), with tests |
| C7 | Low | Invalid `?platform=` on the achievements route is cast, not validated; an unknown value reaches Prisma and 500s | Validate against the `ExternalPlatform` enum, return 400 |
| C5 | Good | No raw SQL in app code (Prisma only); no `dangerouslySetInnerHTML`/`eval`; no real `.env` ever committed (only `.env.example`); rate limiting is referenced in 43 files across `app/api` and `server`; platform tokens encrypted (`token-crypto`) | |

## Fixed in this pass (uncommitted on `development`)
- Upgraded `next` 16.5.1, `next-auth` 5.0.0-beta.32, `@auth/prisma-adapter` 2.11.3, `zod` 4.6.7,
  `eslint-config-next` 16.5.1, mobile `axios` 1.22, `vitest` 5.1.2, plus in-range transitive bumps.
  Result: 13 critical/144 high -> 2 critical/75 high. Everything left is dev/CLI tooling
  (`vitest`->`tinypool`, `prisma` CLI chain, `shadcn` chain) or the Expo/React Native build chain
  (`cross-spawn`, `shell-quote`, `@expo/cli`...); none run in the deployed web app. Review again 2027-01-09.
- Typecheck (web + mobile), 83 tests and production build pass. NOT yet verified on the dev site:
  Google/credentials login with Next 16.5 + beta.32.
- C1: security headers added (CSP is Report-Only for now; others enforced).
- C2: `sync-achievements.ts` is no longer a `"use server"` file.
- C6 FIXED (tests first): non-owners only see achievements from platforms with `isPublic` and for games not logged privately; default is restrictive. C7 FIXED: invalid `?platform=` returns 400.
- Verified: ownership checks present on `reviews/[id]`, `lists/[id]/entries`, notifications;
  mobile refresh tokens are SHA-256 hashed, single-use, rotated atomically.

## Next steps
1. Upgrade `next`, `next-auth`/`@auth/core`, `zod`, `expo-server-sdk` (preview + changelog + typecheck + manual login test on the dev site). No `audit fix --force`.
2. C1 headers, C2 sync action.
3. Finish the uncovered scope above.
4. Then enforce as a gate on new changes: `pnpm audit` for critical/high reachable, input validation, ownership checks on every mutation.
