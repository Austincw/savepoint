import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { auth } from "./auth";
import { isSessionRevoked } from "./session-revocation";

// ============================================================
// Dual Auth Helper
// Supports both:
//   - Cookie-based sessions (web, Auth.js JWT) — unchanged behavior
//   - Bearer token sessions (mobile, signed with same AUTH_SECRET)
//
// Usage in API route handlers:
//   const user = await getSessionUser(req);
//   if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
// ============================================================

export interface SessionUser {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
  name?: string | null;
  image?: string | null;
}

export async function getSessionUser(req?: NextRequest): Promise<SessionUser | null> {
  // 1. Try cookie-based session (web — unchanged Auth.js behavior)
  const session = await auth();
  if (session?.user?.id) {
    return session.user as SessionUser;
  }

  // 2. Try Bearer token (mobile)
  if (!req) return null;
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7);

  try {
    const secret = new TextEncoder().encode(process.env.AUTH_SECRET!);
    const { payload } = await jwtVerify(token, secret);

    if (!payload.id || typeof payload.id !== "string") return null;
    if (!payload.email || typeof payload.email !== "string") return null;
    // iat is in whole seconds. Rounding down means a token from the same second as a
    // reset is rejected, even if it was issued just after.
    if (await isSessionRevoked(payload.id, (payload.iat ?? 0) * 1000)) return null;

    return {
      id: payload.id,
      email: payload.email,
      username: typeof payload.username === "string" ? payload.username : null,
      displayName: typeof payload.displayName === "string" ? payload.displayName : null,
    };
  } catch {
    return null;
  }
}
