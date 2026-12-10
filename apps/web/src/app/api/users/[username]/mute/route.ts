import { relationshipHandlers } from "@/server/safety/relationship-handlers";

export const runtime = "nodejs";

// PUT /api/users/[username]/mute, DELETE to unmute
export const { PUT, DELETE } = relationshipHandlers("mute");
