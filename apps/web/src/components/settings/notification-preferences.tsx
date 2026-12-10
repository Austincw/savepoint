"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  NOTIFICATION_GROUPS,
  groupDelivery,
  type NotificationGroupId,
  type ResolvedPreferences,
} from "@/lib/notification-preferences";

type Channel = "inApp" | "push";

function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${
        checked ? "bg-primary" : "bg-muted"
      }`}
    >
      <span
        className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

export function NotificationPreferences({ initial }: { initial: ResolvedPreferences }) {
  const [prefs, setPrefs] = useState(initial);
  const [saving, setSaving] = useState<string | null>(null);

  async function change(group: NotificationGroupId, channel: Channel, value: boolean) {
    const key = `${group}:${channel}`;
    const before = prefs;
    const types = NOTIFICATION_GROUPS.find((g) => g.id === group)!.types;

    // Optimistic: flip every type in the group, roll back if the save fails
    setPrefs({
      ...prefs,
      ...Object.fromEntries(types.map((t) => [t, { ...prefs[t], [channel]: value }])),
    });
    setSaving(key);

    try {
      const res = await fetch("/api/users/me/notification-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group, [channel]: value }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Couldn't save your choice.");
      setPrefs(body.data);
    } catch (error) {
      setPrefs(before);
      toast.error(error instanceof Error ? error.message : "Couldn't save your choice.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card divide-y divide-border">
      <div className="hidden sm:grid grid-cols-[1fr_auto_auto] items-center gap-6 px-5 py-3 text-xs font-medium text-muted-foreground">
        <span>Notify me about</span>
        <span className="w-11 text-center">In-app</span>
        <span className="w-11 text-center">Push</span>
      </div>

      {NOTIFICATION_GROUPS.map((group) => {
        const delivery = groupDelivery(prefs, group.id);
        return (
          <div
            key={group.id}
            className="flex flex-col gap-3 px-5 py-4 sm:grid sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-6"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">{group.label}</p>
              <p className="text-xs text-muted-foreground">{group.description}</p>
            </div>
            <label className="flex items-center justify-between gap-3 sm:justify-center text-xs text-muted-foreground">
              <span className="sm:hidden">In-app</span>
              <Toggle
                checked={delivery.inApp}
                disabled={saving === `${group.id}:inApp`}
                onChange={(v) => change(group.id, "inApp", v)}
                label={`${group.label}: in-app notifications`}
              />
            </label>
            <label className="flex items-center justify-between gap-3 sm:justify-center text-xs text-muted-foreground">
              <span className="sm:hidden">Push (mobile app)</span>
              <Toggle
                checked={delivery.push}
                disabled={saving === `${group.id}:push`}
                onChange={(v) => change(group.id, "push", v)}
                label={`${group.label}: push notifications`}
              />
            </label>
          </div>
        );
      })}
    </div>
  );
}
