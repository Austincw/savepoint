import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRateLimit } from "@/lib/ratelimit";
import { issueMobileTokens } from "@/lib/mobile-tokens";
import bcrypt from "bcryptjs";
import { z } from "zod";

// ============================================================
// POST /api/mobile/auth/login
// Email + password login for mobile app — returns Bearer JWT tokens.
// Rate limit: auth limiter (10 attempts / 15 min per IP).
// ============================================================

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().email().toLowerCase(),
  password: z.string().min(1).max(200),
});

export async function POST(req: NextRequest) {
  const limited = await withRateLimit(req, "auth");
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      username: true,
      displayName: true,
      name: true,
      passwordHash: true,
    },
  });

  // Constant-time: always compare even if user not found (prevents user enumeration)
  const dummyHash = "$2b$10$wXq5J4RQ8j6ZQj5J4RQ8je";
  const valid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);

  if (!user || !user.passwordHash || !valid) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  const tokens = await issueMobileTokens({
    id: user.id,
    email: user.email,
    username: user.username ?? null,
    displayName: user.displayName ?? user.name ?? null,
  });

  return NextResponse.json({
    ...tokens,
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName ?? user.name,
    },
  });
}
