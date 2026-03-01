import { createClient } from "@supabase/supabase-js";

// Browser/server-safe client with anon key (RLS-protected).
// Lazy getter — avoids crashing at module load if env vars aren't set yet.
export function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set.");
  return createClient(url, key);
}

// Server-only admin client (bypasses RLS — only use in Server Actions / API Routes)
export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  return createClient(url, key);
}

// Storage bucket names
export const STORAGE_BUCKETS = {
  avatars: "Avatars",
  headers: "headers",     // Profile banner images
  reviews: "review-media",
} as const;

// Construct public URL for a stored file
export function getStorageUrl(bucket: string, path: string): string {
  const encodedBucket = encodeURIComponent(bucket);
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${encodedBucket}/${encodedPath}`;
}
