import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Discord from "next-auth/providers/discord";
import Twitch from "next-auth/providers/twitch";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "./prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "./ratelimit";
import { isSessionRevoked } from "./session-revocation";
import { loadProfileClaims } from "./auth-claims";

// ============================================================
// Auth.js v5 Configuration
// Session strategy: JWT. Also used by proxy.ts for route protection.
// PrismaAdapter: persists OAuth accounts and user records to Postgres
//
// Session shape: { user: { id, email, name, image, username } }
// The username field is added via JWT/session callbacks.
// ============================================================

// Credentials login schema — validate inputs before hitting the DB
const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

// bcrypt hash of a random string, used only to equalize timing for unknown emails
const DUMMY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO5qE6Bq3Tj8l3x7b0e1m8mQ1o9xC0y9a";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },

  pages: {
    signIn: "/login",
    newUser: "/onboarding/username",
    error: "/login",
  },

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

    // ---- Email / Password ----
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        // Brute-force protection (shares the "auth" limiter with mobile login)
        const { success: allowed } = await checkRateLimit(getClientIp(request.headers), "auth");
        if (!allowed) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email },
        });

        // Always run one bcrypt comparison so an unknown email and a wrong password
        // take about the same time (no account enumeration via timing).
        const passwordValid = await bcrypt.compare(
          parsed.data.password,
          user?.passwordHash ?? DUMMY_HASH
        );

        if (!user?.passwordHash) return null;

        if (!passwordValid) return null;

        // Return a shape compatible with Auth.js User type
        return {
          id: user.id,
          email: user.email,
          name: user.displayName ?? user.name,
          image: user.avatarUrl ?? user.image,
        };
      },
    }),
  ],

  callbacks: {
    // On first sign-in: fetch username/displayName from DB and store in JWT.
    // On subsequent requests: token already has these fields — passthrough.
    async jwt({ token, user, trigger }) {
      if (user?.id) {
        token.id = user.id;
        token.signedInAt = Date.now();
        const claims = await loadProfileClaims(user.id);
        token.username = claims.username;
        token.displayName = claims.displayName;
      } else if (token.id) {
        // Returning null ends the session
        const signedInAt = (token.signedInAt as number | undefined) ?? 0;
        if (await isSessionRevoked(token.id as string, signedInAt)) return null;
      }
      // `session` here is client-supplied — ignore it and re-read from the database.
      if (trigger === "update" && token.id) {
        const claims = await loadProfileClaims(token.id as string);
        token.username = claims.username;
        token.displayName = claims.displayName;
      }
      return token;
    },

    async session({ session, token }) {
      if (token) {
        session.user.id = token.id as string;
        session.user.username = (token.username as string | null) ?? null;
        session.user.displayName = (token.displayName as string | null) ?? null;
        session.signedInAt = (token.signedInAt as number | undefined) ?? 0;
      }
      return session;
    },
  },

  // Event hooks — use for post-creation side effects
  events: {
    async createUser({ user }) {
      // New OAuth users need a username — handled by the /onboarding/username redirect
      // The pages.newUser above handles this redirect automatically
      console.info(`[auth] New user created: ${user.id}`);
    },
  },
});

// ============================================================
// Type augmentation — extend Auth.js Session to include our fields
// ============================================================
declare module "next-auth" {
  interface Session {
    signedInAt: number; // ms; 0 if unknown
    user: {
      id: string;
      email: string;
      name?: string | null;
      image?: string | null;
      username: string | null;
      displayName: string | null;
    };
  }
}
