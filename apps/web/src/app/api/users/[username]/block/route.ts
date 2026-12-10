import { relationshipHandlers } from "@/server/safety/relationship-handlers";

export const runtime = "nodejs";

// PUT /api/users/[username]/block, DELETE to unblock
export const { PUT, DELETE } = relationshipHandlers("block");
