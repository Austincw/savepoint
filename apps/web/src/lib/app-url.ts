// The site address to put in emails. Never taken from the request's Host header,
// which a caller can forge to point a reset link at their own site.
export function getAppUrl(env: Record<string, string | undefined> = process.env): string {
  // Preview deployments must link to themselves, even if NEXT_PUBLIC_APP_URL
  // holds the production address
  if (env.VERCEL_ENV === "preview") {
    const host = env.VERCEL_BRANCH_URL ?? env.VERCEL_URL;
    if (host) return `https://${host}`;
    throw new Error("Preview deployment has no VERCEL_BRANCH_URL or VERCEL_URL");
  }

  if (env.NEXT_PUBLIC_APP_URL) return env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  throw new Error("Set NEXT_PUBLIC_APP_URL to the site address");
}
