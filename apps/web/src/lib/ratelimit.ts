import { Ratelimit } from "@upstash/ratelimit";
import { redis } from "./redis";
import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";

// ============================================================
// Rate Limiting — Upstash Ratelimit (sliding window algorithm)
//
// All limiters use the sliding window algorithm for smooth
// rate enforcement. The Upstash adapter is cloud-native and
// works in both Edge and Node.js runtimes.
//
// At scale, these limits can be tuned without code changes.
// The interface is designed so Upstash can be swapped for
// a self-hosted Redis instance by changing only the `redis`
// import in redis.ts.
// ============================================================

// API endpoint limiters — different endpoints have different costs
const limiters = {
  // General API: 60 requests per minute per IP
  api: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(60, "1 m"),
    prefix: "rl:api",
    analytics: true,
  }),

  // IGDB proxy: 4 req/s hard limit from IGDB's side; we enforce 10/min per user
  igdbSearch: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, "1 m"),
    prefix: "rl:igdb",
    analytics: true,
  }),

  // Auth endpoints: prevent brute force
  auth: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, "15 m"),
    prefix: "rl:auth",
    analytics: true,
  }),

  // Write operations (log, review, follow): 30/min per user
  writes: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(30, "1 m"),
    prefix: "rl:writes",
    analytics: true,
  }),

  // Contact form: 5 submissions per hour per IP
  contact: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(5, "1 h"),
    prefix: "rl:contact",
    analytics: true,
  }),
} as const;

export type LimiterKey = keyof typeof limiters;

// ---- Rate limit check helper ----

interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

// Check rate limit and return result without throwing.
// Fails open: if Redis is unreachable the request is allowed, so a cache
// outage degrades protection instead of taking down every API route.
export async function checkRateLimit(
  identifier: string,
  limiterKey: LimiterKey = "api"
): Promise<RateLimitResult> {
  try {
    const result = await limiters[limiterKey].limit(identifier);
    return {
      success: result.success,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
    };
  } catch (err) {
    unstable_rethrow(err);
    console.error(`[ratelimit] ${limiterKey} check failed; allowing request:`, err);
    return { success: true, limit: 0, remaining: 0, reset: 0 };
  }
}

// ---- Route Handler middleware helper ----

// Use in Next.js API Route Handlers to enforce rate limiting.
// Returns null if allowed, or a 429 Response if rate limited.
//
// Usage:
//   const limited = await withRateLimit(req, "api");
//   if (limited) return limited;
export async function withRateLimit(
  req: NextRequest,
  limiterKey: LimiterKey = "api",
  // Custom identifier: defaults to IP, can override with user ID for auth'd routes
  identifier?: string
): Promise<NextResponse | null> {
  // Use forwarded IP from Vercel/Cloudflare, fall back to request IP
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "anonymous";

  const key = identifier ?? ip;
  const result = await checkRateLimit(key, limiterKey);

  if (!result.success) {
    return NextResponse.json(
      { error: "Too many requests. Please slow down." },
      {
        status: 429,
        headers: {
          "X-RateLimit-Limit": result.limit.toString(),
          "X-RateLimit-Remaining": result.remaining.toString(),
          "X-RateLimit-Reset": result.reset.toString(),
          "Retry-After": Math.ceil(
            (result.reset - Date.now()) / 1000
          ).toString(),
        },
      }
    );
  }

  return null; // Not rate limited
}
