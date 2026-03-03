import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import {
  getUserNotifications,
  markAllNotificationsRead,
} from "@/server/actions/notifications";
import { BellIcon, BellOffIcon } from "lucide-react";
import { MarkAllReadButton } from "./mark-all-read-button";

export const metadata: Metadata = {
  title: "Notifications — Savepoint",
};

// Always fresh
export const dynamic = "force-dynamic";

const NOTIFICATION_ICONS: Record<string, string> = {
  NEW_FOLLOWER: "👤",
  REVIEW_LIKED: "❤️",
  REVIEW_COMMENTED: "💬",
  LIST_LIKED: "♥",
  COMMENT_LIKED: "👍",
  MENTIONED: "🔔",
};

export default async function NotificationsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/notifications");

  const userId = session.user.id;
  const notifications = await getUserNotifications(userId, null, 40);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const displayNotifs = notifications.slice(0, 40);

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <BellIcon className="size-6 text-primary" />
          Notifications
          {unreadCount > 0 && (
            <span className="ml-1 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
              {unreadCount}
            </span>
          )}
        </h1>

        {unreadCount > 0 && (
          <MarkAllReadButton userId={userId} />
        )}
      </div>

      {displayNotifs.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <BellOffIcon className="size-12 text-muted-foreground/20" />
          <p className="text-muted-foreground text-sm">
            No notifications yet — follow people and interact with reviews to get started.
          </p>
        </div>
      ) : (
        <div className="flex flex-col rounded-xl border border-border overflow-hidden divide-y divide-border">
          {displayNotifs.map((notif) => {
            const icon = NOTIFICATION_ICONS[notif.type] ?? "🔔";
            const timeAgo = (() => {
              const diff = Date.now() - new Date(notif.createdAt).getTime();
              const mins = Math.floor(diff / 60000);
              if (mins < 1) return "just now";
              if (mins < 60) return `${mins}m ago`;
              const hours = Math.floor(mins / 60);
              if (hours < 24) return `${hours}h ago`;
              const days = Math.floor(hours / 24);
              return days < 7 ? `${days}d ago` : new Date(notif.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
            })();

            const content = (
              <div
                className={`flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-accent/40 ${
                  !notif.isRead ? "bg-primary/5" : ""
                }`}
              >
                {/* Actor avatar or icon */}
                <div className="relative size-9 shrink-0 overflow-hidden rounded-full bg-muted flex items-center justify-center text-base">
                  {notif.actorAvatar ? (
                    <Image
                      src={notif.actorAvatar}
                      alt={notif.actorName}
                      fill
                      sizes="36px"
                      className="object-cover"
                    />
                  ) : (
                    <span>{icon}</span>
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground leading-snug">
                    <span className="font-semibold">{notif.actorName}</span>
                    {" "}
                    {notif.message}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">{timeAgo}</p>
                </div>

                {/* Unread dot */}
                {!notif.isRead && (
                  <div className="size-2 rounded-full bg-primary mt-1.5 shrink-0" />
                )}
              </div>
            );

            return notif.linkUrl ? (
              <Link key={notif.id} href={notif.linkUrl}>
                {content}
              </Link>
            ) : (
              <div key={notif.id}>{content}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
