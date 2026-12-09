import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // IGDB cover art and screenshots
      {
        protocol: "https",
        hostname: "images.igdb.com",
        pathname: "/igdb/image/upload/**",
      },
      // Steam game images
      {
        protocol: "https",
        hostname: "cdn.akamai.steamstatic.com",
        pathname: "/steam/apps/**",
      },
      {
        protocol: "https",
        hostname: "steamcdn-a.akamaihd.net",
        pathname: "/steam/apps/**",
      },
      // Supabase Storage (user avatars, etc.)
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      // OAuth profile photos
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "cdn.discordapp.com",
      },
      {
        protocol: "https",
        hostname: "static-cdn.jtvnw.net",
      },
      {
        protocol: "https",
        hostname: "avatars.steamstatic.com",
      },
    ],
  },

  async headers() {
    // Vercel's preview toolbar/comments widget embeds vercel.live. Only allow it on
    // preview deployments (VERCEL_ENV is "preview"); production stays strict.
    const isPreview = process.env.VERCEL_ENV === "preview";
    const live = isPreview ? " https://vercel.live" : "";
    const liveConnect = isPreview
      ? " https://vercel.live wss://*.pusher.com https://*.pusher.com"
      : "";

    // Next.js inline scripts need 'unsafe-inline' until nonces are wired up. The
    // directives that matter most here are frame-ancestors, object-src, base-uri
    // and form-action.
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'" +
        (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "") +
        live,
      "style-src 'self' 'unsafe-inline'" + live,
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:" + (isPreview ? " https://vercel.live https://assets.vercel.com" : ""),
      "connect-src 'self'" + liveConnect,
      "frame-src 'self'" + live,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; ");

    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ],
      },
    ];
  },

  experimental: {
    // Enable server actions (required for Auth.js v5 + Next.js 15+)
    serverActions: {
      allowedOrigins: [
        // Dev only: never trust a localhost origin in production
        ...(process.env.NODE_ENV !== "production" ? ["localhost:3000"] : []),
        // Production domain — set NEXT_PUBLIC_APP_URL to your Vercel domain
        ...(process.env.NEXT_PUBLIC_APP_URL
          ? [new URL(process.env.NEXT_PUBLIC_APP_URL).host]
          : []),
      ],
    },
  },
};

export default nextConfig;
