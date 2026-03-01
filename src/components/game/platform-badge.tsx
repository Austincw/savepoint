import { cn } from "@/lib/utils";

// Known platform slugs → display config
interface PlatformConfig {
  label: string;
  abbr: string;
  /** Tailwind color classes for background + text */
  colorClass: string;
}

const PLATFORM_CONFIGS: Record<string, PlatformConfig> = {
  // PlayStation
  ps5:        { label: "PlayStation 5", abbr: "PS5",    colorClass: "bg-blue-600/15 text-blue-500 border-blue-500/30" },
  ps4:        { label: "PlayStation 4", abbr: "PS4",    colorClass: "bg-blue-600/15 text-blue-500 border-blue-500/30" },
  ps3:        { label: "PlayStation 3", abbr: "PS3",    colorClass: "bg-blue-600/15 text-blue-500 border-blue-500/30" },
  ps2:        { label: "PlayStation 2", abbr: "PS2",    colorClass: "bg-blue-600/15 text-blue-500 border-blue-500/30" },
  ps1:        { label: "PlayStation",   abbr: "PS1",    colorClass: "bg-blue-600/15 text-blue-500 border-blue-500/30" },
  psvita:     { label: "PS Vita",       abbr: "Vita",   colorClass: "bg-blue-600/15 text-blue-500 border-blue-500/30" },
  psp:        { label: "PSP",           abbr: "PSP",    colorClass: "bg-blue-600/15 text-blue-500 border-blue-500/30" },

  // Xbox
  "series-x": { label: "Xbox Series X|S", abbr: "XSX",  colorClass: "bg-green-600/15 text-green-500 border-green-500/30" },
  xboxone:    { label: "Xbox One",       abbr: "XOne",  colorClass: "bg-green-600/15 text-green-500 border-green-500/30" },
  xbox360:    { label: "Xbox 360",       abbr: "X360",  colorClass: "bg-green-600/15 text-green-500 border-green-500/30" },
  xbox:       { label: "Xbox",           abbr: "Xbox",  colorClass: "bg-green-600/15 text-green-500 border-green-500/30" },

  // Nintendo
  switch:     { label: "Nintendo Switch", abbr: "NSW",  colorClass: "bg-red-600/15 text-red-500 border-red-500/30" },
  "switch-2": { label: "Switch 2",       abbr: "NSW2", colorClass: "bg-red-600/15 text-red-500 border-red-500/30" },
  wiiu:       { label: "Wii U",          abbr: "WiiU", colorClass: "bg-red-600/15 text-red-500 border-red-500/30" },
  wii:        { label: "Wii",            abbr: "Wii",  colorClass: "bg-red-600/15 text-red-500 border-red-500/30" },
  "3ds":      { label: "Nintendo 3DS",   abbr: "3DS",  colorClass: "bg-red-600/15 text-red-500 border-red-500/30" },
  ds:         { label: "Nintendo DS",    abbr: "DS",   colorClass: "bg-red-600/15 text-red-500 border-red-500/30" },

  // PC
  win:        { label: "PC / Steam",     abbr: "PC",   colorClass: "bg-violet-600/15 text-violet-400 border-violet-400/30" },
  mac:        { label: "Mac",            abbr: "Mac",  colorClass: "bg-violet-600/15 text-violet-400 border-violet-400/30" },
  linux:      { label: "Linux",          abbr: "Linux",colorClass: "bg-violet-600/15 text-violet-400 border-violet-400/30" },

  // Mobile
  ios:        { label: "iOS",            abbr: "iOS",  colorClass: "bg-zinc-500/15 text-zinc-400 border-zinc-400/30" },
  android:    { label: "Android",        abbr: "And",  colorClass: "bg-zinc-500/15 text-zinc-400 border-zinc-400/30" },
};

// Fallback for unknown slugs
const DEFAULT_CONFIG: PlatformConfig = {
  label: "",
  abbr: "",
  colorClass: "bg-muted/60 text-muted-foreground border-border/60",
};

export interface PlatformBadgeProps {
  /** IGDB platform slug (e.g. "ps5", "win", "switch") */
  slug: string;
  /** Platform name from DB — used as label fallback */
  name?: string;
  /** Display mode: "abbr" shows abbreviated label (default), "full" shows full name */
  display?: "abbr" | "full";
  className?: string;
}

export function PlatformBadge({
  slug,
  name,
  display = "abbr",
  className,
}: PlatformBadgeProps) {
  const config = PLATFORM_CONFIGS[slug.toLowerCase()] ?? DEFAULT_CONFIG;
  const label =
    display === "full"
      ? (config.label || name || slug)
      : (config.abbr || name || slug);

  if (!label) return null;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border px-1.5 py-px text-[10px] font-semibold leading-none tracking-wide",
        config.colorClass,
        className
      )}
      title={config.label || name || slug}
    >
      {label}
    </span>
  );
}

/**
 * Renders a row of platform badges from a platforms array (from Prisma include).
 * Accepts the shape returned by gameCardInclude.
 */
export interface PlatformBadgeRowProps {
  platforms: Array<{
    platform: { slug: string; name: string; abbreviation: string | null };
  }>;
  limit?: number;
  display?: "abbr" | "full";
  className?: string;
}

export function PlatformBadgeRow({
  platforms,
  limit = 4,
  display = "abbr",
  className,
}: PlatformBadgeRowProps) {
  const shown = platforms.slice(0, limit);
  const overflow = platforms.length - shown.length;

  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {shown.map((p) => (
        <PlatformBadge
          key={p.platform.slug}
          slug={p.platform.slug}
          name={p.platform.abbreviation ?? p.platform.name}
          display={display}
        />
      ))}
      {overflow > 0 && (
        <span className="text-[10px] text-muted-foreground">+{overflow}</span>
      )}
    </div>
  );
}
