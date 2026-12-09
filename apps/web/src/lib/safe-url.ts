import { z } from "zod";

// z.string().url() accepts any scheme that `new URL()` can parse, including
// `javascript:` and `data:`. User-supplied links must be http(s) only.
function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

export const httpUrlSchema = z
  .string()
  .max(200)
  .refine(isHttpUrl, { message: "Must be a valid http(s) URL." });

// Render-time guard for values that were stored before validation existed.
export function safeHttpUrl(value: string | null | undefined): string | null {
  return value && isHttpUrl(value) ? value : null;
}
