"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  linkSteamAccount,
  linkPsnAccount,
  linkXboxAccount,
  unlinkPlatformAccount,
  triggerAchievementSync,
  togglePlatformAccountVisibility,
} from "@/server/actions/platform-accounts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import type { ExternalPlatform } from "@/lib/db";

interface LinkedAccount {
  id: string;
  platform: ExternalPlatform;
  username: string;
  isPublic: boolean;
  syncedAt: Date | null;
}

interface LinkPlatformFormProps {
  linkedAccounts: LinkedAccount[];
}

const PLATFORM_CONFIG = {
  STEAM: {
    label: "Steam",
    color: "bg-[#1b2838]",
    description:
      "Link your Steam account to sync your game achievements. Steam profiles must be set to public.",
    inputLabel: "Steam ID",
    inputPlaceholder: "e.g. 76561198012345678",
    inputHelp:
      "Find your Steam ID at steamid.io — it's a 17-digit number.",
    linkAction: linkSteamAccount,
  },
  PSN: {
    label: "PlayStation",
    color: "bg-[#003791]",
    description:
      "Link your PSN account to sync your PlayStation trophies. Requires your NPSSO token from the PlayStation website.",
    inputLabel: "NPSSO Token",
    inputPlaceholder: "Paste your NPSSO token here",
    inputHelp:
      'Get it: visit account.sony.com, log in, then navigate to /api/v1/ssocookie and copy the "npsso" value.',
    linkAction: linkPsnAccount,
  },
  XBOX: {
    label: "Xbox",
    color: "bg-[#107c10]",
    description:
      "Link your Xbox account to sync your Gamerscore and achievements. Requires your Gamertag.",
    inputLabel: "Gamertag",
    inputPlaceholder: "e.g. MasterChief117",
    inputHelp: "Enter your Xbox Gamertag exactly as it appears on your profile.",
    linkAction: linkXboxAccount,
  },
} as const;

export function LinkPlatformForm({ linkedAccounts }: LinkPlatformFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [expandedPlatform, setExpandedPlatform] = useState<ExternalPlatform | null>(null);
  const [inputValues, setInputValues] = useState<Partial<Record<ExternalPlatform, string>>>({});

  const linkedMap = Object.fromEntries(
    linkedAccounts.map((a) => [a.platform, a])
  ) as Partial<Record<ExternalPlatform, LinkedAccount>>;

  function handleLink(platform: ExternalPlatform) {
    const value = inputValues[platform]?.trim();
    if (!value) {
      toast.error(`Please enter your ${PLATFORM_CONFIG[platform].inputLabel}`);
      return;
    }

    startTransition(async () => {
      const action = PLATFORM_CONFIG[platform].linkAction as (v: string) => Promise<{ success: boolean; error?: string }>;
      const result = await action(value);
      if (!result.success) {
        toast.error(result.error ?? "Failed to link account");
        return;
      }
      toast.success(`${PLATFORM_CONFIG[platform].label} account linked! Achievement sync started.`);
      setExpandedPlatform(null);
      setInputValues((prev) => ({ ...prev, [platform]: "" }));
      router.refresh();
    });
  }

  function handleUnlink(platform: ExternalPlatform) {
    startTransition(async () => {
      const result = await unlinkPlatformAccount(platform);
      if (!result.success) {
        toast.error(result.error ?? "Failed to unlink account");
        return;
      }
      toast.success(`${PLATFORM_CONFIG[platform].label} account unlinked`);
      router.refresh();
    });
  }

  function handleSync(platform: ExternalPlatform) {
    startTransition(async () => {
      const result = await triggerAchievementSync(platform);
      if (!result.success) {
        toast.error(result.error ?? "Sync failed");
        return;
      }
      toast.success("Achievement sync started! This may take a few minutes.");
      router.refresh();
    });
  }

  function handleToggleVisibility(platform: ExternalPlatform) {
    startTransition(async () => {
      const result = await togglePlatformAccountVisibility(platform);
      if (!result.success) {
        toast.error(result.error ?? "Failed to update visibility");
        return;
      }
      const msg = result.data?.isPublic
        ? "Achievements are now visible on your profile"
        : "Achievements are now hidden from your profile";
      toast.success(msg);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {(["STEAM", "PSN", "XBOX"] as ExternalPlatform[]).map((platform) => {
        const config = PLATFORM_CONFIG[platform];
        const linked = linkedMap[platform];
        const isExpanded = expandedPlatform === platform;

        return (
          <div
            key={platform}
            className="rounded-xl border border-border bg-card overflow-hidden"
          >
            {/* Platform header */}
            <div className="flex items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-lg ${config.color} flex items-center justify-center text-white text-xs font-bold`}
                >
                  {platform === "PSN" ? "PS" : platform.charAt(0) + platform.slice(1, 2).toLowerCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{config.label}</span>
                    {linked && (
                      <Badge variant="secondary" className="text-xs">
                        {linked.username}
                      </Badge>
                    )}
                  </div>
                  {linked && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {linked.syncedAt
                        ? `Last synced ${linked.syncedAt.toLocaleDateString()}`
                        : "Never synced"}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {linked ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSync(platform)}
                      disabled={isPending}
                    >
                      Sync
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleToggleVisibility(platform)}
                      disabled={isPending}
                      className="text-xs"
                    >
                      {linked.isPublic ? "Hide" : "Show"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleUnlink(platform)}
                      disabled={isPending}
                      className="text-destructive hover:text-destructive"
                    >
                      Unlink
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setExpandedPlatform(isExpanded ? null : platform)
                    }
                    disabled={isPending}
                  >
                    {isExpanded ? "Cancel" : "Link account"}
                  </Button>
                )}
              </div>
            </div>

            {/* Link form — expanded */}
            {isExpanded && !linked && (
              <div className="border-t border-border p-4 bg-muted/20 space-y-3">
                <p className="text-sm text-muted-foreground">{config.description}</p>

                <div className="space-y-1.5">
                  <Label htmlFor={`input-${platform}`} className="text-xs">
                    {config.inputLabel}
                  </Label>
                  <Input
                    id={`input-${platform}`}
                    placeholder={config.inputPlaceholder}
                    value={inputValues[platform] ?? ""}
                    onChange={(e) =>
                      setInputValues((prev) => ({
                        ...prev,
                        [platform]: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleLink(platform);
                    }}
                    disabled={isPending}
                    className="text-sm"
                  />
                  <p className="text-xs text-muted-foreground">{config.inputHelp}</p>
                </div>

                <Button
                  size="sm"
                  onClick={() => handleLink(platform)}
                  disabled={isPending}
                >
                  {isPending ? "Linking…" : `Link ${config.label}`}
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
