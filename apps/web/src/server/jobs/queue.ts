import { after } from "next/server";

// ============================================================
// Job Queue Abstraction
//
// Current implementation: in-process execution scheduled with Next.js
// `after()`, which runs once the response has been sent and (on Vercel)
// keeps the function alive via waitUntil until the job finishes.
// enqueueJob() must therefore be called from a request scope: a route
// handler, server action or server component.
//
// The interface is designed for a drop-in swap to a real queue
// (BullMQ + Redis, Inngest, Trigger.dev) when needed without
// changing any caller code. Just replace `enqueueJob`
// and the job handlers remain the same.
//
// Scalability trigger: When achievement syncs or feed updates
// start adding measurable latency to user-facing requests, move
// to Inngest (recommended) or BullMQ + Redis Queue.
// ============================================================

export type JobType =
  | "sync-steam-achievements"
  | "sync-psn-trophies"
  | "sync-xbox-achievements"
  | "update-game-ratings"
  | "send-notification";

export interface Job<T = unknown> {
  type: JobType;
  payload: T;
  userId?: string;  // For per-user rate limiting in future queue
}

// ---- Job payload types ----

export interface SyncAchievementsPayload {
  userId: string;
  platformAccountId: string;
  gameId?: string;   // If null: sync all games for this account
}

export interface UpdateGameRatingsPayload {
  gameId: string;
}

export interface SendNotificationPayload {
  recipientId: string;
  type: string;
  actorId: string;
  actorName: string;
  actorAvatar?: string;
  message: string;
  linkUrl?: string;
}

// ---- Queue interface ----

// Enqueue a job to run after the current response is sent.
// A bare setImmediate is not used: serverless functions may be frozen as
// soon as the response returns, silently dropping the job.
// Future: push to BullMQ/Inngest queue and return job ID
export async function enqueueJob<T>(job: Job<T>): Promise<void> {
  after(async () => {
    try {
      await processJob(job);
    } catch (err) {
      // In production, this would be caught by Inngest/BullMQ and retried
      console.error(`[Job] Failed to process job ${job.type}:`, err);
    }
  });
}

// Process a job — this is what a real queue worker would also call
// Keeping the processing logic here means migrating to a queue is
// just a matter of registering processJob as the queue worker
async function processJob<T>(job: Job<T>): Promise<void> {
  switch (job.type) {
    case "sync-steam-achievements": {
      const { syncSteamAchievements } = await import("../actions/sync-achievements");
      await syncSteamAchievements(
        job.payload as SyncAchievementsPayload
      );
      break;
    }

    case "sync-psn-trophies": {
      const { syncPsnTrophies } = await import("../actions/sync-achievements");
      await syncPsnTrophies(
        job.payload as SyncAchievementsPayload
      );
      break;
    }

    case "sync-xbox-achievements": {
      const { syncXboxAchievements } = await import("../actions/sync-achievements");
      await syncXboxAchievements(
        job.payload as SyncAchievementsPayload
      );
      break;
    }

    case "update-game-ratings": {
      const { updateGameRatingStats } = await import("../igdb/sync");
      await updateGameRatingStats(
        (job.payload as UpdateGameRatingsPayload).gameId
      );
      break;
    }

    case "send-notification": {
      const { createNotification } = await import("../actions/notifications");
      await createNotification(job.payload as SendNotificationPayload);
      break;
    }

    default:
      console.warn(`[Job] Unknown job type: ${(job as Job).type}`);
  }
}
