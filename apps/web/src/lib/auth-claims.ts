import { prisma } from "./prisma";

// The username/displayName stored in the JWT must always come from the database.
// Auth.js lets the client call `useSession().update(data)` and hands that data to
// the jwt callback, so copying it into the token would let anyone forge their own
// session username (e.g. to skip onboarding or point cache invalidation at
// another user's profile).
export async function loadProfileClaims(userId: string) {
  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { username: true, displayName: true },
  });
  return {
    username: dbUser?.username ?? null,
    displayName: dbUser?.displayName ?? null,
  };
}
