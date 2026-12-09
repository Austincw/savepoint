// Server-side feature flags for the social features.
//
// Default: ON everywhere except production, OFF in production unless the env var is
// explicitly "true". Merging to `main` deploys to production, and comments must stay
// hidden there until block/report ships. "true"/"false" are the only accepted values;
// anything else falls back to the default.
type Env = Record<string, string | undefined>;

function flag(name: string, env: Env): boolean {
  const value = env[name];
  if (value === "true") return true;
  if (value === "false") return false;
  return env.VERCEL_ENV !== "production";
}

export function commentsEnabled(env: Env = process.env): boolean {
  return flag("COMMENTS_ENABLED", env);
}

// Downvotes only make sense when comments are on.
export function commentDownvotesEnabled(env: Env = process.env): boolean {
  return commentsEnabled(env) && flag("COMMENT_DOWNVOTES_ENABLED", env);
}
