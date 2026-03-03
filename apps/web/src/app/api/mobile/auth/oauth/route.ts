import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRateLimit } from "@/lib/ratelimit";
import { issueMobileTokens } from "@/lib/mobile-tokens";
import { z } from "zod";

// ============================================================
// POST /api/mobile/auth/oauth
// Exchange an OAuth authorization code (from expo-auth-session) for mobile JWT tokens.
// The mobile app performs the OAuth flow itself, then sends the code here
// to exchange it server-side and get a Bearer token pair.
//
// Supported providers: google, discord, twitch
// Body: { provider, code, redirectUri }
// ============================================================

export const runtime = "nodejs";

const schema = z.object({
  provider: z.enum(["google", "discord", "twitch"]),
  code: z.string().min(1),
  redirectUri: z.string().url(),
});

interface OAuthProfile {
  id: string;
  email: string;
  name?: string;
  image?: string;
}

async function exchangeGoogleCode(code: string, redirectUri: string): Promise<OAuthProfile> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.AUTH_GOOGLE_ID!,
      client_secret: process.env.AUTH_GOOGLE_SECRET!,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error("Google token exchange failed");
  const tokens = await tokenRes.json() as { access_token: string };

  const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileRes.ok) throw new Error("Google profile fetch failed");
  const profile = await profileRes.json() as { id: string; email: string; name?: string; picture?: string };
  return { id: profile.id, email: profile.email, name: profile.name, image: profile.picture };
}

async function exchangeDiscordCode(code: string, redirectUri: string): Promise<OAuthProfile> {
  const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.AUTH_DISCORD_ID!,
      client_secret: process.env.AUTH_DISCORD_SECRET!,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error("Discord token exchange failed");
  const tokens = await tokenRes.json() as { access_token: string };

  const profileRes = await fetch("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileRes.ok) throw new Error("Discord profile fetch failed");
  const profile = await profileRes.json() as { id: string; email: string; username: string; avatar?: string };
  const image = profile.avatar
    ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
    : undefined;
  return { id: profile.id, email: profile.email, name: profile.username, image };
}

async function exchangeTwitchCode(code: string, redirectUri: string): Promise<OAuthProfile> {
  const tokenRes = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.AUTH_TWITCH_ID!,
      client_secret: process.env.AUTH_TWITCH_SECRET!,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error("Twitch token exchange failed");
  const tokens = await tokenRes.json() as { access_token: string };

  const profileRes = await fetch("https://api.twitch.tv/helix/users", {
    headers: {
      Authorization: `Bearer ${tokens.access_token}`,
      "Client-Id": process.env.AUTH_TWITCH_ID!,
    },
  });
  if (!profileRes.ok) throw new Error("Twitch profile fetch failed");
  const data = await profileRes.json() as { data: Array<{ id: string; email: string; display_name: string; profile_image_url?: string }> };
  const profile = data.data[0];
  if (!profile) throw new Error("No Twitch profile returned");
  return { id: profile.id, email: profile.email, name: profile.display_name, image: profile.profile_image_url };
}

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

  const { provider, code, redirectUri } = parsed.data;

  let profile: OAuthProfile;
  try {
    if (provider === "google") profile = await exchangeGoogleCode(code, redirectUri);
    else if (provider === "discord") profile = await exchangeDiscordCode(code, redirectUri);
    else profile = await exchangeTwitchCode(code, redirectUri);
  } catch (err) {
    console.error("[/api/mobile/auth/oauth] OAuth exchange failed:", err);
    return NextResponse.json({ error: "OAuth authentication failed." }, { status: 401 });
  }

  if (!profile.email) {
    return NextResponse.json({ error: "OAuth account has no email address." }, { status: 422 });
  }

  // Upsert user — same logic as PrismaAdapter would do
  const existingUser = await prisma.user.findUnique({
    where: { email: profile.email },
    select: { id: true, username: true, displayName: true, name: true },
  });

  let userId: string;
  let isNewUser: boolean;

  if (existingUser) {
    userId = existingUser.id;
    isNewUser = !existingUser.username; // treat as new if no username set
    // Update image if provided
    if (profile.image) {
      await prisma.user.update({
        where: { id: userId },
        data: { image: profile.image, name: profile.name ?? undefined },
      });
    }
  } else {
    const newUser = await prisma.user.create({
      data: {
        email: profile.email,
        name: profile.name,
        image: profile.image,
        emailVerified: new Date(), // OAuth emails are pre-verified
      },
    });
    userId = newUser.id;
    isNewUser = true;
  }

  // Upsert OAuth account record
  await prisma.account.upsert({
    where: {
      provider_providerAccountId: {
        provider,
        providerAccountId: profile.id,
      },
    },
    create: {
      userId,
      type: "oauth",
      provider,
      providerAccountId: profile.id,
    },
    update: {},
  });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, username: true, displayName: true, name: true },
  });
  if (!user?.email) {
    return NextResponse.json({ error: "User not found." }, { status: 500 });
  }

  const tokens = await issueMobileTokens({
    id: user.id,
    email: user.email,
    username: user.username ?? null,
    displayName: user.displayName ?? user.name ?? null,
  });

  return NextResponse.json({
    ...tokens,
    isNewUser,
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName ?? user.name,
    },
  });
}
