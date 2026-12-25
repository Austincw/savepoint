// Every anti-spam number lives here, with its default. Nothing else in the code
// hard-codes a limit. Each value can be overridden with an environment variable
// (set in Vercel, applied by a redeploy). A missing, blank, non-numeric or
// out-of-range override is ignored and the default is used, so a typo can never
// switch protection off or lock everyone out.
type Env = Record<string, string | undefined>;

export interface AntiSpamConfig {
  /** Master switch for the content check (rate limits are not affected). */
  checksEnabled: boolean;
  /** Links allowed in one comment or reply. */
  commentMaxLinks: number;
  /** Links allowed in one review. */
  reviewMaxLinks: number;
  /** Links allowed in a list title plus description. */
  listMaxLinks: number;
  /** Accounts younger than this many hours may not post links. 0 turns the rule off. */
  newAccountHours: number;
  /** The same text posted again within this many hours is refused. 0 turns the rule off. */
  repeatWindowHours: number;
  /** Repeats only count for text at least this long (letters and digits), so "lol" or "thanks" can repeat. */
  repeatMinChars: number;
  /** Actions per minute per person from the website and API (follow, like, log, ...). */
  writesPerMinute: number;
  /** Reviews and lists a person may create per hour (combined). */
  createsPerHour: number;
  /** Comments and replies a person may post per hour. */
  commentsPerHour: number;
  /** People who count as mentioned in one comment or review (the rest stay plain text). */
  mentionsPerPost: number;
}

export const ANTI_SPAM_DEFAULTS: Readonly<AntiSpamConfig> = Object.freeze({
  checksEnabled: true,
  commentMaxLinks: 2,
  reviewMaxLinks: 3,
  listMaxLinks: 3,
  newAccountHours: 24,
  repeatWindowHours: 24,
  repeatMinChars: 20,
  writesPerMinute: 30,
  createsPerHour: 10,
  commentsPerHour: 20,
  mentionsPerPost: 5,
});

// [environment variable, key, smallest allowed, largest allowed]
const NUMBERS: ReadonlyArray<readonly [string, Exclude<keyof AntiSpamConfig, "checksEnabled">, number, number]> = [
  ["SPAM_COMMENT_MAX_LINKS", "commentMaxLinks", 0, 50],
  ["SPAM_REVIEW_MAX_LINKS", "reviewMaxLinks", 0, 50],
  ["SPAM_LIST_MAX_LINKS", "listMaxLinks", 0, 50],
  ["SPAM_NEW_ACCOUNT_HOURS", "newAccountHours", 0, 720],
  ["SPAM_REPEAT_WINDOW_HOURS", "repeatWindowHours", 0, 168],
  ["SPAM_REPEAT_MIN_CHARS", "repeatMinChars", 1, 1000],
  // A rate limit of zero would block everyone, so these start at 1.
  ["SPAM_WRITES_PER_MINUTE", "writesPerMinute", 1, 1000],
  ["SPAM_CREATES_PER_HOUR", "createsPerHour", 1, 1000],
  ["SPAM_COMMENTS_PER_HOUR", "commentsPerHour", 1, 1000],
  ["SPAM_MENTIONS_PER_POST", "mentionsPerPost", 1, 20],
];

function parseWhole(raw: string | undefined, min: number, max: number): number | null {
  const text = raw?.trim();
  if (!text || !/^\d+$/.test(text)) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}

export function getAntiSpamConfig(env: Env = process.env): AntiSpamConfig {
  const config: AntiSpamConfig = {
    ...ANTI_SPAM_DEFAULTS,
    // Off only for exactly "false"; any typo keeps protection on.
    checksEnabled: env.SPAM_CHECKS_ENABLED !== "false",
  };
  for (const [name, key, min, max] of NUMBERS) {
    const value = parseWhole(env[name], min, max);
    if (value !== null) config[key] = value;
  }
  return config;
}
