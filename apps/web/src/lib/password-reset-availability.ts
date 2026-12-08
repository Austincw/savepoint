// Without a verified domain (EMAIL_FROM), reset emails only reach the Resend
// account owner, so the live site hides the feature. Development and preview
// keep it for testing. Setting EMAIL_FROM and redeploying turns it on.
export function isPasswordResetAvailable(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV !== "production" || !!env.EMAIL_FROM;
}
