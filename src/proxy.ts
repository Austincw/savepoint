import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";
import { NextResponse } from "next/server";

// ============================================================
// Next.js Proxy — Node.js Runtime
//
// Uses the edge-safe authConfig (no Prisma, no bcrypt).
// JWT verification only — no DB queries.
//
// Responsibilities:
// 1. Auth-gate protected routes (redirect to /login)
// 2. Onboarding gate (redirect to /onboarding/username if no username)
// 3. Public route passthrough
// ============================================================

// Routes requiring authentication (prefix match)
const PROTECTED_PREFIXES = [
  "/feed",
  "/settings",
  "/onboarding",
  "/api/logs",
  "/api/feed",
  "/api/notifications",
  "/api/achievements",
  "/api/steam",
  // /api/reviews, /api/lists, /api/users have public GET endpoints;
  // their route handlers check auth on write operations individually
];

// Routes that authenticated users should NOT access (redirect to /feed)
const AUTH_REDIRECTS = ["/login", "/register"];

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { nextUrl, auth: session } = req;
  const isLoggedIn = !!session;
  const pathname = nextUrl.pathname;

  // 1. Authenticated users visiting login/register → send to feed
  if (isLoggedIn && AUTH_REDIRECTS.some((r) => pathname.startsWith(r))) {
    return NextResponse.redirect(new URL("/feed", req.url));
  }

  // 2. Unauthenticated users on protected routes → login with callbackUrl
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  if (isProtected && !isLoggedIn) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // 3. Authenticated users without a username → onboarding
  if (
    isLoggedIn &&
    !session.user.username &&
    !pathname.startsWith("/onboarding") &&
    !pathname.startsWith("/api") &&
    !pathname.startsWith("/_next")
  ) {
    return NextResponse.redirect(new URL("/onboarding/username", req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons|og|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
