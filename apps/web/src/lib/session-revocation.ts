import { prisma } from "./prisma";

// A password reset signs the user out everywhere: any login that started
// before the password last changed is no longer accepted.
export async function isSessionRevoked(userId: string, signedInAtMs: number): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { passwordChangedAt: true },
    });
    return !!user?.passwordChangedAt && signedInAtMs < user.passwordChangedAt.getTime();
  } catch (err) {
    // A database blip should not sign everyone out
    console.error("[auth] Could not check session revocation:", err);
    return false;
  }
}
