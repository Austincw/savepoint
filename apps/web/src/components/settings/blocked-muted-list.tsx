"use client";

import { useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { safetyApi } from "@/lib/safety-client";

interface Person {
  username: string | null;
  name: string;
  avatarUrl: string | null;
}

function Section({
  title,
  empty,
  people,
  actionLabel,
  onUndo,
  busy,
}: {
  title: string;
  empty: string;
  people: Person[];
  actionLabel: string;
  onUndo: (person: Person) => void;
  busy: string | null;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">
        {title} <span className="font-normal text-muted-foreground">({people.length})</span>
      </h3>
      {people.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {people.map((p) => (
            <li key={p.username} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative size-8 shrink-0 overflow-hidden rounded-full bg-muted">
                  {p.avatarUrl ? (
                    <Image src={p.avatarUrl} alt="" fill sizes="32px" className="object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center text-[10px] font-semibold text-muted-foreground">
                      {p.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  {p.username && <p className="truncate text-xs text-muted-foreground">@{p.username}</p>}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy === `${title}:${p.username}`}
                onClick={() => onUndo(p)}
              >
                {actionLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function BlockedMutedList({
  initialBlocked,
  initialMuted,
}: {
  initialBlocked: Person[];
  initialMuted: Person[];
}) {
  const [blocked, setBlocked] = useState(initialBlocked);
  const [muted, setMuted] = useState(initialMuted);
  const [busy, setBusy] = useState<string | null>(null);

  async function undo(kind: "Blocked" | "Muted", person: Person) {
    if (!person.username) return;
    setBusy(`${kind}:${person.username}`);
    const result =
      kind === "Blocked" ? await safetyApi.unblock(person.username) : await safetyApi.unmute(person.username);
    setBusy(null);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const remove = (list: Person[]) => list.filter((p) => p.username !== person.username);
    if (kind === "Blocked") setBlocked(remove);
    else setMuted(remove);
    toast.success(kind === "Blocked" ? `Unblocked @${person.username}.` : `Unmuted @${person.username}.`);
  }

  return (
    <div className="flex flex-col gap-8">
      <Section
        title="Blocked"
        empty="You haven't blocked anyone."
        people={blocked}
        actionLabel="Unblock"
        onUndo={(p) => undo("Blocked", p)}
        busy={busy}
      />
      <Section
        title="Muted"
        empty="You haven't muted anyone."
        people={muted}
        actionLabel="Unmute"
        onUndo={(p) => undo("Muted", p)}
        busy={busy}
      />
    </div>
  );
}
