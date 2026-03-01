import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";

export const runtime = "edge";

// 1200 × 630 is the standard OG image size
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

// Allowlisted hostnames for coverUrl — prevents SSRF via external image fetch.
// Only IGDB and our own Supabase storage are trusted image sources.
function isTrustedCoverUrl(raw: string): boolean {
  try {
    const { hostname, protocol } = new URL(raw);
    if (protocol !== "https:") return false;
    if (hostname === "images.igdb.com") return true;
    // Allow our Supabase project host (*.supabase.co)
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    if (supabaseUrl) {
      try { if (hostname === new URL(supabaseUrl).hostname) return true; } catch { /* ignore */ }
    }
    return false;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { searchParams } = req.nextUrl;
  const title    = searchParams.get("title")    ?? "Savepoint";
  const subtitle = searchParams.get("subtitle") ?? "Track every game you play. Share what you love.";
  const type     = searchParams.get("type")     ?? "default";   // "game" | "profile" | "list" | "default"
  const rawCoverUrl = searchParams.get("coverUrl") ?? null;
  // Only render cover image if URL is from a trusted domain
  const coverUrl = rawCoverUrl && isTrustedCoverUrl(rawCoverUrl) ? rawCoverUrl : null;

  // Clamp lengths to avoid overflow
  const displayTitle    = title.length > 70    ? title.slice(0, 70) + "…"    : title;
  const displaySubtitle = subtitle.length > 120 ? subtitle.slice(0, 120) + "…" : subtitle;

  // Badge label per type
  const badgeLabel: Record<string, string> = {
    game:    "Game",
    profile: "Player Profile",
    list:    "Game List",
    default: "",
  };
  const badge = badgeLabel[type] ?? "";

  return new ImageResponse(
    (
      <div
        style={{
          width: OG_WIDTH,
          height: OG_HEIGHT,
          display: "flex",
          flexDirection: "row",
          background: "#0f0f0f",
          fontFamily: "sans-serif",
          overflow: "hidden",
          position: "relative",
        }}
      >
        {/* Background gradient */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse 80% 80% at 80% 50%, rgba(139,92,246,0.18) 0%, transparent 70%)",
          }}
        />

        {/* Left content area */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "60px 56px",
            gap: 20,
          }}
        >
          {/* Savepoint wordmark */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: "rgba(139,92,246,0.9)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {/* Simple gamepad icon approximation */}
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="6" y1="12" x2="10" y2="12" />
                <line x1="8" y1="10" x2="8" y2="14" />
                <line x1="15" y1="11" x2="15" y2="11" strokeWidth="3" strokeLinecap="round" />
                <line x1="18" y1="13" x2="18" y2="13" strokeWidth="3" strokeLinecap="round" />
                <rect x="2" y="6" width="20" height="12" rx="6" />
              </svg>
            </div>
            <span style={{ color: "#a78bfa", fontSize: 20, fontWeight: 700, letterSpacing: "-0.3px" }}>
              Savepoint
            </span>
          </div>

          {/* Type badge */}
          {badge && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                background: "rgba(139,92,246,0.15)",
                border: "1px solid rgba(139,92,246,0.3)",
                borderRadius: 6,
                padding: "4px 12px",
              }}
            >
              <span style={{ color: "#a78bfa", fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                {badge}
              </span>
            </div>
          )}

          {/* Main title */}
          <div
            style={{
              fontSize: displayTitle.length > 40 ? 42 : 54,
              fontWeight: 800,
              color: "#f5f5f5",
              lineHeight: 1.1,
              letterSpacing: "-0.5px",
              maxWidth: coverUrl ? 560 : 960,
            }}
          >
            {displayTitle}
          </div>

          {/* Subtitle */}
          {displaySubtitle && (
            <div
              style={{
                fontSize: 22,
                color: "#a1a1aa",
                lineHeight: 1.4,
                maxWidth: coverUrl ? 520 : 900,
              }}
            >
              {displaySubtitle}
            </div>
          )}
        </div>

        {/* Right: game cover (only when coverUrl provided) */}
        {coverUrl && (
          <div
            style={{
              width: 280,
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "40px 48px 40px 0",
              flexShrink: 0,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt={title}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                borderRadius: 16,
                boxShadow: "0 24px 64px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.08)",
              }}
            />
          </div>
        )}
      </div>
    ),
    {
      width: OG_WIDTH,
      height: OG_HEIGHT,
    }
  );
}
