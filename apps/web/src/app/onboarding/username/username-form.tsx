"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isValidUsername } from "@/lib/utils";
import { toast } from "sonner";

type AvailabilityStatus = "idle" | "checking" | "available" | "taken" | "invalid";

export function UsernameForm() {
  const router = useRouter();
  const { update: updateSession } = useSession();
  const [username, setUsername] = useState("");
  // Result of the server availability check, tagged with the username it was for.
  // `status` is derived below, so no state is set synchronously inside the effect.
  const [checked, setChecked] = useState<{
    username: string;
    result: "available" | "taken" | "unknown";
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const status: AvailabilityStatus = !username
    ? "idle"
    : !isValidUsername(username)
      ? "invalid"
      : checked?.username !== username
        ? "checking"
        : checked.result === "unknown"
          ? "idle"
          : checked.result;

  // Debounced availability check
  useEffect(() => {
    if (!username || !isValidUsername(username)) return;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/auth/check-username?username=${encodeURIComponent(username)}`
        );
        const data = await res.json();
        setChecked({ username, result: data.available ? "available" : "taken" });
      } catch {
        setChecked({ username, result: "unknown" });
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [username]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (status !== "available") return;

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/set-username", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Failed to set username.");
        return;
      }

      // Update the session with the new username
      await updateSession({ username });
      router.push("/feed");
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const statusMessages: Record<AvailabilityStatus, string | null> = {
    idle: null,
    checking: "Checking…",
    available: "Username is available",
    taken: "This username is already taken",
    invalid: "3-20 characters, letters, numbers, and underscores only",
  };

  const statusColors: Record<AvailabilityStatus, string> = {
    idle: "",
    checking: "text-muted-foreground",
    available: "text-green-400",
    taken: "text-destructive",
    invalid: "text-yellow-400",
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="username">Username</Label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
            @
          </span>
          <Input
            id="username"
            placeholder="yourhandle"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            className="pl-7"
            maxLength={20}
            autoComplete="off"
            spellCheck={false}
            disabled={isSubmitting}
          />
        </div>

        {statusMessages[status] && (
          <p className={`text-xs ${statusColors[status]}`}>
            {statusMessages[status]}
          </p>
        )}

        <p className="text-xs text-muted-foreground">
          Your profile will be at{" "}
          <span className="text-foreground">
            savepoint.gg/{username || "yourhandle"}
          </span>
        </p>
      </div>

      <Button
        type="submit"
        className="w-full"
        disabled={status !== "available" || isSubmitting}
      >
        {isSubmitting ? "Saving…" : "Claim username"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Pick carefully: your username can&apos;t be changed for now. People tag you with it, as @username.
      </p>
    </form>
  );
}
