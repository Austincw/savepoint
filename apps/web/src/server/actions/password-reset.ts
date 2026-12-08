"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { newPasswordSchema } from "@/lib/password-rules";
import { getAppUrl } from "@/lib/app-url";
import { sendPasswordResetEmail } from "@/lib/email";
import { createPasswordResetToken, resetPassword } from "@/lib/password-reset";
import { isPasswordResetAvailable } from "@/lib/password-reset-availability";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";

type Result = { success: true } | { success: false; error: string };

const requestSchema = z.object({ email: z.string().trim().email().max(254) });

const resetSchema = z.object({
  token: z.string().min(1).max(200),
  password: newPasswordSchema,
});

export async function requestPasswordReset(input: { email: string }): Promise<Result> {
  if (!isPasswordResetAvailable()) return { success: false, error: "Password reset is not available yet." };

  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Enter a valid email address." };
  const { email } = parsed.data;

  // Limit by sender and by target, so one inbox can't be flooded from many addresses
  const ip = getClientIp(await headers());
  for (const key of [`ip:${ip}`, `email:${email.toLowerCase()}`]) {
    const { success } = await checkRateLimit(key, "passwordReset");
    if (!success) return { success: false, error: "Too many requests. Please try again later." };
  }

  // Runs after the response, so the reply takes the same time whether or not
  // the account exists
  after(async () => {
    try {
      const token = await createPasswordResetToken(email);
      if (token) await sendPasswordResetEmail(email, `${getAppUrl()}/reset-password?token=${token}`);
    } catch (err) {
      console.error("[password-reset] Failed to send reset email:", err);
    }
  });

  return { success: true };
}

export async function submitPasswordReset(input: { token: string; password: string }): Promise<Result> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Password must be 8 to 128 characters." };

  const { success: allowed } = await checkRateLimit(getClientIp(await headers()), "auth");
  if (!allowed) return { success: false, error: "Too many attempts. Please try again later." };

  try {
    const ok = await resetPassword(parsed.data.token, parsed.data.password);
    return ok
      ? { success: true }
      : { success: false, error: "This link has expired or was already used. Request a new one." };
  } catch (err) {
    console.error("[password-reset] Failed to reset password:", err);
    return { success: false, error: "Something went wrong. Please try again." };
  }
}
