import type { AntiSpamConfig } from "./anti-spam-config";

// The shared check for text people post (comments, replies, reviews, list text).
// Pure: callers pass in the account age and the person's recent text; it returns
// whether the post may be saved. Messages name the rule but never the number.

export type ContentKind = "comment" | "review" | "list";
export type ContentRule = "too_many_links" | "links_new_account" | "repeat";
export type ContentCheckResult = { ok: true } | { ok: false; rule: ContentRule; message: string };

// Links with a protocol or "www." (any capitalisation). Each occurrence counts once:
// a link ends at whitespace, a separator (, ; | < > quotes brackets) or the start of
// the next "http(s)://", so "https://a.com,https://b.com" and glued-together links
// are counted separately rather than as one long word.
const URL_RE = /(?:https?:\/\/|\bwww\.)(?:(?!https?:\/\/)[^\s,;|<>"'()[\]])+/gi;

// Bare domains such as "cheap-keys.store/deals". Matched case-sensitively and only
// with an all-lowercase or all-uppercase ending, so a sentence missing its space
// ("loved it.Live is great") is not mistaken for a link. Ignores the domain part
// of an email address ("a@b.com").
const TLDS = "com|net|org|io|gg|tv|app|dev|xyz|ly|link|info|biz|shop|store|site|online|top|club|ru|cn|vip|live|fun|click";
const BARE_RE = new RegExp(
  `(?<![@\\w.-])[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.(?:${TLDS}|${TLDS.toUpperCase()})(?![\\w-])`,
  "g"
);

// Every "http://" or "https://" counts, whatever follows it. This is what catches
// tricks such as "https://,@evil.com" (browsers read the part before "@" as a username).
const PROTOCOL_RE = /https?:\/\/(?=\S)/gi;

export function countLinks(text: string): number {
  let count = text.match(PROTOCOL_RE)?.length ?? 0;
  // "www." links that are not already part of a protocol link
  for (const match of text.matchAll(URL_RE)) {
    if (/^www\./i.test(match[0])) count++;
  }
  const rest = text.replace(URL_RE, " ");
  return count + (rest.match(BARE_RE)?.length ?? 0);
}

/** Text with case, spacing and punctuation removed, for spotting repeats. */
export function repeatKey(text: string): string {
  const letters = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  // Emoji-only text has no letters: fall back to the trimmed text so different emoji stay different.
  return letters || text.trim().toLowerCase().replace(/\s+/g, " ");
}

const MESSAGES: Record<ContentRule, string> = {
  too_many_links: "There are too many links in this post. Remove some and try again.",
  links_new_account: "Links aren't allowed on new accounts yet. Try again a little later, or remove the link.",
  repeat: "You already posted this recently.",
};

function refuse(rule: ContentRule): ContentCheckResult {
  return { ok: false, rule, message: MESSAGES[rule] };
}

export interface ContentInput {
  text: string;
  kind: ContentKind;
  /** Hours since the account was created. */
  accountAgeHours: number;
  /** True when this person already posted the same text (of this kind) inside the repeat window. */
  repeatSeen: boolean;
}

const LINK_LIMIT: Record<ContentKind, keyof Pick<AntiSpamConfig, "commentMaxLinks" | "reviewMaxLinks" | "listMaxLinks">> = {
  comment: "commentMaxLinks",
  review: "reviewMaxLinks",
  list: "listMaxLinks",
};

export function checkContent(input: ContentInput, config: AntiSpamConfig): ContentCheckResult {
  if (!config.checksEnabled) return { ok: true };

  const links = countLinks(input.text);
  if (links > 0 && config.newAccountHours > 0 && input.accountAgeHours < config.newAccountHours) {
    return refuse("links_new_account");
  }
  if (links > config[LINK_LIMIT[input.kind]]) return refuse("too_many_links");

  if (config.repeatWindowHours > 0) {
    if (input.repeatSeen && repeatKey(input.text).length >= config.repeatMinChars) return refuse("repeat");
  }
  return { ok: true };
}
