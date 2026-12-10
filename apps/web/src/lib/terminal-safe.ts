// Makes user-written text safe to print in a terminal: control characters (including the
// escape character that starts colour/cursor codes), line breaks, C1 controls, line/paragraph
// separators and bidirectional overrides are shown as \uXXXX instead of being acted on.
// Built from a string with escaped sequences so the file itself holds no invisible characters.
const UNSAFE = new RegExp(
  "[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069]",
  "g"
);

export function terminalSafe(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.replace(UNSAFE, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}
