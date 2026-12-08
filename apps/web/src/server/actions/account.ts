"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { newPasswordSchema } from "@/lib/password-rules";
import { auth } from "@/lib/auth";
import { changeEmail, changePassword, type AccountResult } from "@/lib/account";
import { checkRateLimit } from "@/lib/ratelimit";

const emailSchema = z.object({
  newEmail: z.string().trim().email().max(254),
  currentPassword: z.string().max(200),
});

const passwordSchema = z.object({
  currentPassword: z.string().max(200).optional(),
  newPassword: newPasswordSchema,
});

// Signed in, and not guessing passwords too quickly
async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) return { error: "You must be signed in." } as const;
  const { success } = await checkRateLimit(`account:${session.user.id}`, "auth");
  if (!success) return { error: "Too many attempts. Please try again later." } as const;
  return { session } as const;
}

export async function updateEmail(input: { newEmail: string; currentPassword: string }): Promise<AccountResult> {
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Enter a valid email address." };

  const { session, error } = await requireUser();
  if (!session) return { success: false, error };

  try {
    const result = await changeEmail(session.user.id, parsed.data);
    if (result.success) revalidatePath("/settings/privacy");
    return result;
  } catch (err) {
    console.error("[account] Failed to change email:", err);
    return { success: false, error: "Something went wrong. Please try again." };
  }
}

export async function updatePassword(input: { currentPassword?: string; newPassword: string }): Promise<AccountResult> {
  const parsed = passwordSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Password must be 8 to 128 characters." };

  const { session, error } = await requireUser();
  if (!session) return { success: false, error };

  try {
    return await changePassword(session.user.id, { ...parsed.data, signedInAt: session.signedInAt });
  } catch (err) {
    console.error("[account] Failed to change password:", err);
    return { success: false, error: "Something went wrong. Please try again." };
  }
}
