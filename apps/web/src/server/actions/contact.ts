"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { Resend } from "resend";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";
import type { ActionResult } from "./log-game";

// ── Sanitization helpers ─────────────────────────────────────────────────────

/** Strip HTML/XML tags so no markup reaches the email body. */
function stripTags(s: string): string {
  return s.replace(/<[^>]*>/g, "");
}

/** Remove non-printable / control characters (keep normal whitespace). */
function stripControlChars(s: string): string {
  return s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
}

/**
 * Remove CR/LF from header-injected fields (name, email).
 * A malicious actor could inject extra headers via these values.
 */
function stripNewlines(s: string): string {
  return s.replace(/[\r\n]+/g, " ").trim();
}

/** Count URLs in a string (http, https, www). */
function countUrls(s: string): number {
  return (s.match(/https?:\/\/|www\./gi) ?? []).length;
}

// Common spam phrases — keep the list small and obvious
const SPAM_KEYWORDS = [
  "casino",
  "free money",
  "click here",
  "make money fast",
  "earn \\$",
  "binary options",
  "crypto investment",
  "buy followers",
  "seo service",
  "weight loss",
  "viagra",
  "cialis",
  "payday loan",
];
const SPAM_RE = new RegExp(SPAM_KEYWORDS.join("|"), "i");

// ── Schema ───────────────────────────────────────────────────────────────────

const contactSchema = z.object({
  name: z.string().min(1, "Name is required.").max(100).trim(),
  email: z.string().email("Enter a valid email address.").max(200),
  message: z
    .string()
    .min(10, "Message must be at least 10 characters.")
    .max(2000)
    .trim(),
  // Honeypot — should always be empty; bots fill it in
  website: z.string().max(0, "").optional(),
});

// ── Action ───────────────────────────────────────────────────────────────────

export async function sendContactMessage(
  input: unknown
): Promise<ActionResult<void>> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? "Invalid input.";
    return { success: false, error: first };
  }

  // Honeypot check — silently succeed so bots don't know they were blocked
  if (parsed.data.website) {
    return { success: true, data: undefined };
  }

  const { success: allowed } = await checkRateLimit(getClientIp(await headers()), "contact");
  if (!allowed) {
    return { success: false, error: "Too many messages. Please try again later." };
  }

  // Sanitize all fields
  const name = stripNewlines(stripTags(stripControlChars(parsed.data.name)));
  const email = stripNewlines(parsed.data.email);
  const message = stripTags(stripControlChars(parsed.data.message));

  // URL flood check — more than 5 URLs is almost certainly spam
  if (countUrls(message) > 5) {
    return {
      success: false,
      error: "Your message contains too many links. Please remove some and try again.",
    };
  }

  // Spam keyword check
  if (SPAM_RE.test(message) || SPAM_RE.test(name)) {
    return {
      success: false,
      error: "Your message was flagged as spam. If this is a mistake, please email us directly.",
    };
  }

  const contactEmail = process.env.CONTACT_EMAIL;
  const apiKey = process.env.RESEND_API_KEY;

  if (!contactEmail || !apiKey) {
    console.error("[contact] Missing CONTACT_EMAIL or RESEND_API_KEY env var");
    return {
      success: false,
      error: "Contact form is not configured. Please try again later.",
    };
  }

  try {
    const resend = new Resend(apiKey);

    await resend.emails.send({
      from: "Savepoint Contact <onboarding@resend.dev>",
      to: contactEmail,
      replyTo: email,
      subject: `Savepoint contact: ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
    });

    return { success: true, data: undefined };
  } catch (error) {
    console.error("[contact] Failed to send email:", error);
    return {
      success: false,
      error: "Failed to send your message. Please try again.",
    };
  }
}
