import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

// ============================================================
// Next.js Proxy — Node.js Runtime
//
// Uses the full auth config, so a session revoked by a password reset is
// rejected (and its cookie cleared) here too. Without that, the guard and
// the pages would disagree and redirect back and forth.
//
// Responsibilities:
// 1. Auth-gate protected routes (redirect to /login)
// 2. Onboarding gate (redirect to /onboarding/username if no username)
// 3. Public route passthrough
// ============================================================

// Page routes requiring authentication (prefix match).
// NOTE: API routes (/api/*) are intentionally excluded — they handle their own
// auth via getSessionUser(req) and return JSON 401 responses. Including API routes
// here would cause Bearer-token mobile requests to get 307 redirects instead of 401.
const PROTECTED_PREFIXES = [
  "/feed",
  "/settings",
  "/onboarding",
];

// Routes that authenticated users should NOT access (redirect to /feed)
const AUTH_REDIRECTS = ["/login", "/register"];

export default auth((req) => {
  const { nextUrl, auth: session } = req;
  const user = session?.user;
  const isLoggedIn = !!user;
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
    !user?.username &&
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
