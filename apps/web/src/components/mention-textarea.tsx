"use client";

import { type ComponentProps, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { request } from "@/lib/api-client";
import { insertMention, type MentionDraft, mentionAtCursor } from "@/lib/mentions";
import type { MentionSuggestion } from "@/server/queries/mention-suggestions";

const DEBOUNCE_MS = 200;

/** For windows that close on Escape: is this a mention textarea with its list showing? */
export function isMentionListOpen(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLTextAreaElement &&
    target.getAttribute("aria-haspopup") === "listbox" &&
    target.hasAttribute("aria-activedescendant")
  );
}

type MentionTextareaProps = Omit<ComponentProps<"textarea">, "value" | "onChange" | "ref"> & {
  value: string;
  onValueChange: (value: string) => void;
};

// A textarea that offers people while "@name" is being typed. Arrow keys move, Enter or Tab
// picks, Escape closes, and a click or tap picks. Focus never leaves the textarea.
// If suggestions cannot be loaded, it is simply a textarea.
export function MentionTextarea({
  value,
  onValueChange,
  onKeyDown,
  onSelect,
  onBlur,
  ...props
}: MentionTextareaProps) {
  const listId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const cursorAfterPick = useRef<number | null>(null);

  const [draft, setDraft] = useState<MentionDraft | null>(null);
  // Where the "@" was when Escape was pressed, so typing on does not reopen the list
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const [people, setPeople] = useState<MentionSuggestion[]>([]);
  const [activeName, setActiveName] = useState<string | null>(null);

  const query = draft && draft.start !== dismissedAt ? draft.query : null;

  useEffect(() => {
    if (query === null) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const result = await request<{ data: MentionSuggestion[] }>(
        `/api/users/mention-suggestions?q=${encodeURIComponent(query)}`,
        { signal: controller.signal }
      );
      if (!controller.signal.aborted) setPeople(result.ok ? result.data.data : []);
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // After a pick the text is replaced from outside the textarea, which would drop the cursor at the end
  useLayoutEffect(() => {
    if (cursorAfterPick.current === null) return;
    textareaRef.current?.setSelectionRange(cursorAfterPick.current, cursorAfterPick.current);
    cursorAfterPick.current = null;
  }, [value]);

  // The last answer is narrowed while the next one loads, so a name that no longer fits is never offered
  const options = query === null ? [] : people.filter((p) => p.username.startsWith(query));
  const open = options.length > 0;
  const activeIndex = Math.max(0, options.findIndex((p) => p.username === activeName));
  const optionId = (index: number) => `${listId}-${index}`;

  // Near the bottom of the screen or of a scrolling window, bring the whole list into view
  useEffect(() => {
    if (options.length > 0) listRef.current?.scrollIntoView({ block: "nearest" });
  }, [options.length]);

  function track(next: MentionDraft | null) {
    setDraft(next);
    if (next?.start !== dismissedAt) setDismissedAt(null);
    if (next?.query !== draft?.query) setActiveName(null);
  }

  function pick(person: MentionSuggestion) {
    if (!draft) return;
    const result = insertMention(value, draft, person.username);
    cursorAfterPick.current = result.cursor;
    onValueChange(result.text);
    track(null);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const plainKey = !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.nativeEvent.isComposing;
    if (open && draft && plainKey) {
      const move = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (move !== 0) {
        e.preventDefault();
        setActiveName(options[(activeIndex + move + options.length) % options.length].username);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(options[activeIndex]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setDismissedAt(draft.start);
        return;
      }
    }
    onKeyDown?.(e);
  }

  return (
    <div className="relative">
      <textarea
        {...props}
        ref={textareaRef}
        value={value}
        onChange={(e) => {
          onValueChange(e.target.value);
          track(mentionAtCursor(e.target.value, e.target.selectionStart));
        }}
        onSelect={(e) => {
          // Moving the cursor can close the list or change the search, but only typing opens it
          const { selectionStart, selectionEnd, value: text } = e.currentTarget;
          if (draft) {
            const next = selectionStart === selectionEnd ? mentionAtCursor(text, selectionStart) : null;
            track(next?.start === draft.start ? next : null);
          }
          onSelect?.(e);
        }}
        onKeyDown={handleKeyDown}
        onBlur={(e) => {
          track(null);
          onBlur?.(e);
        }}
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? optionId(activeIndex) : undefined}
      />

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="People to mention"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md sm:right-auto sm:max-h-72 sm:w-72"
        >
          {options.map((person, index) => (
            <li
              key={person.username}
              id={optionId(index)}
              role="option"
              aria-selected={index === activeIndex}
              ref={index === activeIndex ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
              // Keeps focus (and the phone keyboard) on the textarea
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(person)}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${
                index === activeIndex ? "bg-accent text-accent-foreground" : "hover:bg-accent/50"
              }`}
            >
              <Avatar size="sm">
                {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt="" />}
                <AvatarFallback aria-hidden>{person.username[0].toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">@{person.username}</span>
                {person.displayName && <span className="ml-1.5 text-muted-foreground">{person.displayName}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}

      <span role="status" className="sr-only">
        {open ? `${options.length} ${options.length === 1 ? "person" : "people"} to mention. Use the arrow keys to choose.` : ""}
      </span>
    </div>
  );
}
