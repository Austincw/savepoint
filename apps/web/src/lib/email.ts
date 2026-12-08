import { Resend } from "resend";
import { RESET_TOKEN_TTL_MINUTES } from "./password-reset";

// Resend's test sender only delivers to the Resend account owner. Set EMAIL_FROM
// to an address on a verified domain to reach everyone else.
const DEFAULT_FROM = "Savepoint <onboarding@resend.dev>";

export async function sendEmail(message: {
  from: string;
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("Missing RESEND_API_KEY env var");

  // Resend reports most failures in `error` rather than throwing
  const { error } = await new Resend(apiKey).emails.send(message);
  if (error) throw new Error(`Resend: ${error.message}`);
}

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
  await sendEmail({
    from: process.env.EMAIL_FROM || DEFAULT_FROM,
    to,
    subject: "Reset your Savepoint password",
    text: [
      "Someone asked to reset the password for your Savepoint account.",
      "",
      `Choose a new password: ${resetUrl}`,
      "",
      `This link works once and expires in ${RESET_TOKEN_TTL_MINUTES} minutes.`,
      "If you didn't ask for this, you can ignore this email.",
    ].join("\n"),
  });
}
