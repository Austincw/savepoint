import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./prisma";

// ============================================================
// Password reset tokens
//
// Stored in VerificationToken as a SHA-256 hash, so a database leak does
// not expose usable links. One live link per user, single use, 1 hour.
// Accounts without a password (Google/Discord/Twitch) can use this to
// set one: receiving the email proves they control the address.
// ============================================================

export const RESET_TOKEN_TTL_MINUTES = 60;

const IDENTIFIER_PREFIX = "password-reset:";

export const passwordResetIdentifier = (userId: string) => `${IDENTIFIER_PREFIX}${userId}`;

// Stores a new password hash and signs the user out everywhere. Run in a transaction.
export async function applyNewPassword(
  tx: Prisma.TransactionClient,
  userId: string,
  passwordHash: string
): Promise<void> {
  // Wait for any in-progress token refresh before taking the timestamp, so every
  // token it issued is older than passwordChangedAt
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId} FOR UPDATE`;
  await tx.user.update({
    where: { id: userId },
    data: { passwordHash, passwordChangedAt: new Date() },
  });
  await tx.mobileRefreshToken.deleteMany({ where: { userId } });
}

const hashToken = (raw: string) => createHash("sha256").update(raw).digest("hex");

// Returns the raw token to email, or null if no account uses this address.
// Callers must respond the same way in both cases.
export async function createPasswordResetToken(email: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) return null;

  const identifier = passwordResetIdentifier(user.id);
  const raw = randomBytes(32).toString("hex");

  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: {
        identifier,
        token: hashToken(raw),
        expires: new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000),
      },
    }),
  ]);

  return raw;
}

// Sets the new password and signs the user out everywhere.
// Returns false if the link is invalid, expired or already used.
export async function resetPassword(rawToken: string, newPassword: string): Promise<boolean> {
  const token = hashToken(rawToken);
  const passwordHash = await bcrypt.hash(newPassword, 12);

  return prisma.$transaction(async (tx) => {
    const found = await tx.verificationToken.findFirst({
      where: { token, identifier: { startsWith: IDENTIFIER_PREFIX }, expires: { gt: new Date() } },
    });
    if (!found) return false;

    // Deleting first makes the link single-use even if submitted twice at once
    const { count } = await tx.verificationToken.deleteMany({
      where: { identifier: found.identifier, token },
    });
    if (count !== 1) return false;

    const userId = found.identifier.slice(IDENTIFIER_PREFIX.length);
    await applyNewPassword(tx, userId, passwordHash);
    return true;
  });
}
