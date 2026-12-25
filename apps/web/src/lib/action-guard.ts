import { checkRateLimit } from "./ratelimit";

// Rate limit for the website's own server actions (the API routes use withRateLimit).
// Call right after confirming the user is signed in; if it returns a value, return it
// from the action and save nothing. Uses the same per-user "writes" allowance as the
// API, so one person gets one budget wherever they act from.
export type GuardFailure = { success: false; error: string };

export async function guardAction(userId: string, kind: "write" | "create" = "write"): Promise<GuardFailure | null> {
  const writes = await checkRateLimit(userId, "writes");
  if (!writes.success) {
    return { success: false, error: "You're doing that too fast. Please wait a moment and try again." };
  }
  if (kind === "create") {
    const creates = await checkRateLimit(userId, "creates");
    if (!creates.success) {
      return { success: false, error: "You've created a lot in the last hour. Please try again a little later." };
    }
  }
  return null;
}
