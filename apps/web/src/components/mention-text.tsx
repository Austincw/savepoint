import Link from "next/link";
import { type MentionRow, splitMentions, toMentionList } from "@/lib/mentions";
import type { RecognisedMention } from "@/lib/mentions";

// Text with recognised @names as profile links. Everything else is plain text (React escapes it).
// Accepts the API shape ({handle, username}) or the raw database rows.
export function MentionText({
  text,
  mentions,
}: {
  text: string;
  mentions?: readonly (RecognisedMention | MentionRow)[];
}) {
  const list: RecognisedMention[] = (mentions ?? []).flatMap((m) =>
    "mentionedUser" in m ? toMentionList([m]) : [m]
  );
  return (
    <>
      {splitMentions(text, list).map((piece, i) =>
        piece.type === "mention" ? (
          <Link
            key={i}
            href={`/users/${encodeURIComponent(piece.username)}`}
            className="font-medium text-primary hover:underline"
          >
            {piece.text}
          </Link>
        ) : (
          <span key={i}>{piece.text}</span>
        )
      )}
    </>
  );
}
