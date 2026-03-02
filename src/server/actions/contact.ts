"use server";

import { z } from "zod";
import { Resend } from "resend";
import type { ActionResult } from "./log-game";

const contactSchema = z.object({
  name: z.string().min(1, "Name is required.").max(100).trim(),
  email: z.string().email("Enter a valid email address.").max(200),
  message: z
    .string()
    .min(10, "Message must be at least 10 characters.")
    .max(2000)
    .trim(),
});

export async function sendContactMessage(
  input: unknown
): Promise<ActionResult<void>> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "Invalid input.";
    return { success: false, error: first };
  }

  const { name, email, message } = parsed.data;

  const contactEmail = process.env.CONTACT_EMAIL;
  const apiKey = process.env.RESEND_API_KEY;

  if (!contactEmail || !apiKey) {
    console.error("[contact] Missing CONTACT_EMAIL or RESEND_API_KEY env var");
    return { success: false, error: "Contact form is not configured. Please try again later." };
  }

  try {
    const resend = new Resend(apiKey);

    await resend.emails.send({
      from: "Savepoint Contact <onboarding@resend.dev>",
      to: contactEmail,
      replyTo: email,
      subject: `Savepoint contact form: ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
    });

    return { success: true, data: undefined };
  } catch (error) {
    console.error("[contact] Failed to send email:", error);
    return { success: false, error: "Failed to send your message. Please try again." };
  }
}
