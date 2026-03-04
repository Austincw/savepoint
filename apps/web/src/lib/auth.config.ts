import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Discord from "next-auth/providers/discord";
import Twitch from "next-auth/providers/twitch";

// ============================================================
// Edge-safe auth config — no Node.js-only modules.
// Used by middleware.ts (runs in Edge Runtime).
//
// Does NOT include:
//   - PrismaAdapter (requires Node.js)
//   - Credentials provider (requires bcrypt, a Node.js module)
//   - DB lookups in jwt callback (Prisma not available at Edge)
//
// The full auth config in auth.ts extends this with those additions.
// JWT token fields (id, username) are already persisted in the token
// from the initial sign-in via auth.ts — middleware just reads them.
// ============================================================

export const authConfig: NextAuthConfig = {
  session: { strategy: "jwt" },

  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
    }),
    ...(process.env.AUTH_DISCORD_ID && process.env.AUTH_DISCORD_SECRET
      ? [Discord({
          clientId: process.env.AUTH_DISCORD_ID,
          clientSecret: process.env.AUTH_DISCORD_SECRET,
        })]
      : []),
    ...(process.env.AUTH_TWITCH_ID && process.env.AUTH_TWITCH_SECRET
      ? [Twitch({
          clientId: process.env.AUTH_TWITCH_ID,
          clientSecret: process.env.AUTH_TWITCH_SECRET,
        })]
      : []),
    // Credentials omitted — bcrypt is not edge-compatible
  ],

  callbacks: {
    // JWT callback: edge-safe passthrough — no DB access.
    // The full jwt callback in auth.ts handles initial DB lookup on first sign-in.
    async jwt({ token, user, trigger, session }) {
      if (user?.id) {
        token.id = user.id;
      }
      if (trigger === "update" && session) {
        if (session.username) token.username = session.username;
        if (session.displayName) token.displayName = session.displayName;
      }
      return token;
    },

    async session({ session, token }) {
      if (token) {
        session.user.id = token.id as string;
        session.user.username = (token.username as string | null) ?? null;
        session.user.displayName = (token.displayName as string | null) ?? null;
      }
      return session;
    },
  },

  pages: {
    signIn: "/login",
    newUser: "/onboarding/username",
    error: "/login",
  },
};
