// Stable re-export of all Prisma-generated types.
// Import model types, enums, and the Prisma namespace from here —
// not directly from @/generated/prisma/* paths which can change between
// prisma generate runs.
//
// Usage:
//   import type { User, Game, GameLog } from "@/lib/db"
//   import { CompletionStatus, ActivityType } from "@/lib/db"
//   import type { Prisma } from "@/lib/db"

export { Prisma } from "@/generated/prisma/client";
export type * from "@/generated/prisma/client";

// Enum values (need value exports, not just type exports)
export {
  CompletionStatus,
  ListType,
  ExternalPlatform,
  ActivityType,
  NotificationType,
} from "@/generated/prisma/enums";
