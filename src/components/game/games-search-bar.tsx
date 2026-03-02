"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { SearchIcon, XIcon, Loader2Icon } from "lucide-react";

export function GamesSearchBar() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentQuery = params.get("q") ?? "";

  // Sync input value when URL changes externally (back/forward nav)
  useEffect(() => {
    const input = inputRef.current;
    if (input && document.activeElement !== input) {
      input.value = currentQuery;
    }
  }, [currentQuery]);

  function applyQuery(q: string) {
    const next = new URLSearchParams(params.toString());
    if (q.trim()) {
      next.set("q", q.trim());
    } else {
      next.delete("q");
    }
    startTransition(() => {
      router.replace(`${pathname}?${next.toString()}`);
    });
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const value = e.target.value;
    debounceRef.current = setTimeout(() => applyQuery(value), 400);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      applyQuery((e.target as HTMLInputElement).value);
    } else if (e.key === "Escape") {
      handleClear();
    }
  }

  function handleClear() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (inputRef.current) inputRef.current.value = "";
    applyQuery("");
    inputRef.current?.focus();
  }

  return (
    <div className={`relative transition-opacity duration-150 ${isPending ? "opacity-70" : "opacity-100"}`}>
      <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 size-5 shrink-0 text-muted-foreground pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        defaultValue={currentQuery}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder="Search for any game across Xbox, PlayStation, Switch, and PC…"
        className="w-full rounded-xl border border-border bg-card px-5 py-4 pl-12 pr-12 text-sm text-foreground placeholder:text-muted-foreground hover:border-border/70 hover:bg-accent/30 focus:border-ring focus:bg-card focus:outline-none transition-all"
      />
      {isPending && (
        <Loader2Icon className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground animate-spin" />
      )}
      {!isPending && currentQuery && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Clear search"
        >
          <XIcon className="size-4" />
        </button>
      )}
    </div>
  );
}
