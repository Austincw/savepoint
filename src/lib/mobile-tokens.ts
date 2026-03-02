import { SignJWT } from "jose";
import { createHash, randomBytes } from "crypto";
import { prisma } from "./prisma";

// ============================================================
// Mobile JWT Utilities
// Access tokens: 15-day HS256 JWT signed with AUTH_SECRET
// Refresh tokens: random 40-byte hex stored SHA-256 hashed in DB
// ============================================================

const ACCESS_TTL_SECONDS = 15 * 24 * 60 * 60;  // 15 days
const REFRESH_TTL_SECONDS = 60 * 24 * 60 * 60; // 60 days

export interface MobileTokenPayload {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
}

export interface MobileAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: string; // ISO string
}

function getSecret() {
  return new TextEncoder().encode(process.env.AUTH_SECRET!);
}

export async function signAccessToken(payload: MobileTokenPayload): Promise<string> {
  return new SignJWT({
    id: payload.id,
    email: payload.email,
    username: payload.username,
    displayName: payload.displayName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(getSecret());
}

// Issues a new raw refresh token and stores its SHA-256 hash in the DB
export async function issueRefreshToken(userId: string): Promise<string> {
  const raw = randomBytes(40).toString("hex");
  const tokenHash = createHash("sha256").update(raw).digest("hex");
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

  await prisma.mobileRefreshToken.create({
    data: { userId, tokenHash, expiresAt },
  });

  return raw;
}

// Issues both tokens at once for convenience at login
export async function issueMobileTokens(payload: MobileTokenPayload): Promise<MobileAuthTokens> {
  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken(payload),
    issueRefreshToken(payload.id),
  ]);
  return {
    accessToken,
    refreshToken,
    expiresAt: new Date(Date.now() + ACCESS_TTL_SECONDS * 1000).toISOString(),
  };
}

// Validates a raw refresh token, rotates it (deletes old, issues new), and returns new tokens.
// Returns null if the token is invalid or expired.
export async function rotateRefreshToken(
  raw: string
): Promise<(MobileAuthTokens & { user: MobileTokenPayload }) | null> {
  const tokenHash = createHash("sha256").update(raw).digest("hex");

  const stored = await prisma.mobileRefreshToken.findUnique({ where: { tokenHash } });
  if (!stored || stored.expiresAt < new Date()) {
    // Expired token — clean up if it exists
    if (stored) await prisma.mobileRefreshToken.delete({ where: { tokenHash } });
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: stored.userId },
    select: { id: true, email: true, username: true, displayName: true, name: true },
  });
  if (!user || !user.email) return null;

  const payload: MobileTokenPayload = {
    id: user.id,
    email: user.email,
    username: user.username ?? null,
    displayName: user.displayName ?? user.name ?? null,
  };

  // Delete old token, issue new pair
  await prisma.mobileRefreshToken.delete({ where: { tokenHash } });
  const tokens = await issueMobileTokens(payload);

  return { ...tokens, user: payload };
}

// Revokes all refresh tokens for a user (logout)
export async function revokeAllRefreshTokens(userId: string): Promise<void> {
  await prisma.mobileRefreshToken.deleteMany({ where: { userId } });
}
