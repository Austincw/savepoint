import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { applyNewPassword, passwordResetIdentifier } from "./password-reset";

// Account changes made while signed in. Callers supply the user ID from the session.

// A social-login account has no password to confirm, so setting its first one
// requires having signed in this recently
export const RECENT_SIGN_IN_MINUTES = 10;

export type AccountResult = { success: true } | { success: false; error: string };

const fail = (error: string): AccountResult => ({ success: false, error });
const WRONG_PASSWORD = "Your current password is incorrect.";

async function findUser(userId: string) {
  return prisma.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } });
}

export async function changeEmail(
  userId: string,
  input: { newEmail: string; currentPassword: string }
): Promise<AccountResult> {
  const user = await findUser(userId);
  if (!user) return fail("Account not found.");
  if (!user.passwordHash) return fail("Set a password before changing your email.");
  if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) return fail(WRONG_PASSWORD);
  if (input.newEmail === user.email) return fail("That is already your email address.");

  const taken = await prisma.user.findFirst({
    where: { email: { equals: input.newEmail, mode: "insensitive" }, id: { not: userId } },
    select: { id: true },
  });
  if (taken) return fail("That email address is already in use.");

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { email: input.newEmail, emailVerified: null } }),
    // A reset link already sent to the old address must stop working
    prisma.verificationToken.deleteMany({ where: { identifier: passwordResetIdentifier(userId) } }),
  ]);
  return { success: true };
}

// Signs out every session, including the caller's: the client signs in again
export async function changePassword(
  userId: string,
  input: { currentPassword?: string; newPassword: string; signedInAt: number }
): Promise<AccountResult> {
  const user = await findUser(userId);
  if (!user) return fail("Account not found.");

  if (user.passwordHash) {
    if (!(await bcrypt.compare(input.currentPassword ?? "", user.passwordHash))) return fail(WRONG_PASSWORD);
  } else if (Date.now() - input.signedInAt > RECENT_SIGN_IN_MINUTES * 60 * 1000) {
    return fail("For security, sign out and back in, then set your password.");
  }

  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.deleteMany({ where: { identifier: passwordResetIdentifier(userId) } });
    await applyNewPassword(tx, userId, passwordHash);
  });
  return { success: true };
}
