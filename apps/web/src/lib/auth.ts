import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "./prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { checkRateLimit, getClientIp } from "./ratelimit";
import { isSessionRevoked } from "./session-revocation";

// ============================================================
// Auth.js v5 Configuration
// Session strategy: JWT (recommended for Next.js edge middleware)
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

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),

  providers: [
    // Spread OAuth providers from edge-safe config
    ...authConfig.providers,

    // ---- Email / Password (Node.js only — bcrypt not edge-compatible) ----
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

        if (!user?.passwordHash) return null;

        const passwordValid = await bcrypt.compare(
          parsed.data.password,
          user.passwordHash
        );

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

  // Override the edge-safe callbacks with full Node.js versions that can hit the DB
  callbacks: {
    // On first sign-in: fetch username/displayName from DB and store in JWT.
    // On subsequent requests: token already has these fields — passthrough.
    async jwt({ token, user, trigger, session }) {
      if (user?.id) {
        token.id = user.id;
        token.signedInAt = Date.now();
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { username: true, displayName: true },
        });
        token.username = dbUser?.username ?? null;
        token.displayName = dbUser?.displayName ?? null;
      } else if (token.id) {
        // Returning null ends the session
        const signedInAt = (token.signedInAt as number | undefined) ?? 0;
        if (await isSessionRevoked(token.id as string, signedInAt)) return null;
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
