import { z } from "zod";
import type { NotificationType } from "./db";

// What a user can switch on or off. Likes are one switch in the UI but stored per
// type, so the group can be split into separate switches later without a migration.

export type NotificationTypeName = `${NotificationType}`;

// Plain list (not the Prisma enum object) so this file is safe to import in the browser.
// A test checks it matches the database enum, so a new type cannot be forgotten.
export const NOTIFICATION_TYPES = [
  "NEW_FOLLOWER",
  "REVIEW_LIKED",
  "REVIEW_COMMENTED",
  "LIST_LIKED",
  "COMMENT_LIKED",
  "COMMENT_REPLIED",
  "MENTIONED",
] as const satisfies readonly NotificationTypeName[];

export interface Delivery {
  inApp: boolean;
  push: boolean;
}

export const NOTIFICATION_GROUPS = [
  {
    id: "follows",
    label: "New followers",
    description: "When someone follows you",
    types: ["NEW_FOLLOWER"],
  },
  {
    id: "likes",
    label: "Likes",
    description: "When someone likes your review, list or comment",
    types: ["REVIEW_LIKED", "LIST_LIKED", "COMMENT_LIKED"],
  },
  {
    id: "comments",
    label: "Comments and replies",
    description: "When someone comments on your review or replies to your comment",
    types: ["REVIEW_COMMENTED", "COMMENT_REPLIED"],
  },
  {
    id: "mentions",
    label: "Mentions",
    description: "When someone mentions you",
    types: ["MENTIONED"],
  },
] as const satisfies readonly {
  id: string;
  label: string;
  description: string;
  types: readonly NotificationTypeName[];
}[];

export type NotificationGroupId = (typeof NOTIFICATION_GROUPS)[number]["id"];

export type ResolvedPreferences = Record<NotificationTypeName, Delivery>;

interface PreferenceRow {
  type: NotificationTypeName;
  inApp: boolean;
  push: boolean;
}

const ALL_ON: Delivery = { inApp: true, push: true };

// Rows exist only where the user changed something; everything else is on
export function resolvePreferences(rows: readonly PreferenceRow[]): ResolvedPreferences {
  const prefs = Object.fromEntries(
    NOTIFICATION_TYPES.map((type) => [type, { ...ALL_ON }])
  ) as ResolvedPreferences;

  for (const row of rows) {
    if (row.type in prefs) prefs[row.type] = { inApp: row.inApp, push: row.push };
  }
  return prefs;
}

// A group switch is on only while every type inside it is on
export function groupDelivery(prefs: ResolvedPreferences, groupId: NotificationGroupId): Delivery {
  const group = NOTIFICATION_GROUPS.find((g) => g.id === groupId)!;
  return {
    inApp: group.types.every((t) => prefs[t].inApp),
    push: group.types.every((t) => prefs[t].push),
  };
}

const updateSchema = z
  .object({
    type: z.enum(NOTIFICATION_TYPES).optional(),
    group: z.enum(NOTIFICATION_GROUPS.map((g) => g.id) as [NotificationGroupId, ...NotificationGroupId[]]).optional(),
    inApp: z.boolean().optional(),
    push: z.boolean().optional(),
  })
  .refine((v) => (v.type === undefined) !== (v.group === undefined), "Give either type or group.")
  .refine((v) => v.inApp !== undefined || v.push !== undefined, "Nothing to change.");

export type PreferenceUpdate =
  | { ok: true; types: NotificationTypeName[]; change: Partial<Delivery> }
  | { ok: false; error: string };

export function parsePreferenceUpdate(input: unknown): PreferenceUpdate {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid preference update." };

  const { type, group, inApp, push } = parsed.data;
  const types: NotificationTypeName[] = type
    ? [type]
    : [...NOTIFICATION_GROUPS.find((g) => g.id === group)!.types];

  return {
    ok: true,
    types,
    change: { ...(inApp !== undefined ? { inApp } : {}), ...(push !== undefined ? { push } : {}) },
  };
}
