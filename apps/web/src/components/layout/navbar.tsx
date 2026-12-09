import Link from "next/link";
import { auth } from "@/lib/auth";
import { signOutAction } from "@/server/actions/sign-out";
import { getUserById } from "@/server/queries/users";
import { Button } from "@/components/ui/button";
import { NavSearchBox } from "./nav-search-box";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  BellIcon,
  GamepadIcon,
  ListIcon,
  RssIcon,
  UserIcon,
  SettingsIcon,
  LogOutIcon,
} from "lucide-react";
import { getUnreadNotificationCount } from "@/server/actions/notifications";

function getInitials(name: string | null | undefined, username: string | null | undefined): string {
  if (name) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (username) return username.slice(0, 2).toUpperCase();
  return "SP";
}

export async function Navbar() {
  const session = await auth();
  const user = session?.user ?? null;

  const [unreadCount, dbUser] = await Promise.all([
    user?.id ? getUnreadNotificationCount(user.id) : Promise.resolve(0),
    user?.id ? getUserById(user.id) : Promise.resolve(null),
  ]);

  // Always use DB avatarUrl so it reflects uploads without requiring a re-login
  const avatarSrc = dbUser?.avatarUrl ?? dbUser?.image ?? user?.image ?? undefined;
  const displayName = user?.displayName ?? user?.name ?? undefined;
  const username = user?.username ?? undefined;
  const initials = getInitials(displayName, username);

  return (
    <header className="sticky top-0 z-50 w-full bg-card/80 backdrop-blur-md border-b border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center gap-2 sm:gap-4">
          {/* Logo */}
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0 font-bold text-lg tracking-tight text-foreground hover:text-primary transition-colors"
          >
            <GamepadIcon className="size-5 text-primary" />
            <span>Savepoint</span>
          </Link>

          {/* Primary nav links */}
          <nav className="hidden sm:flex items-center gap-1 ml-2">
            <Link
              href="/games"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <GamepadIcon className="size-4" />
              Games
            </Link>
            <Link
              href="/lists"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <ListIcon className="size-4" />
              Lists
            </Link>
            {user && (
              <Link
                href="/feed"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                <RssIcon className="size-4" />
                Feed
              </Link>
            )}
          </nav>

          {/* Search bar — center */}
          <div className="flex-1 min-w-0 flex justify-center px-0 sm:px-4">
            <NavSearchBox />
          </div>

          {/* Right side */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {user ? (
              <>
                {/* Notification bell */}
                <Link
                  href="/notifications"
                  className="relative flex items-center justify-center size-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                  aria-label="Notifications"
                >
                  <BellIcon className="size-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold leading-none">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </Link>

                {/* User dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label="User menu"
                    >
                      <Avatar className="size-8 cursor-pointer hover:ring-2 hover:ring-primary/60 transition-all">
                        <AvatarImage src={avatarSrc} alt={displayName ?? username ?? "User"} />
                        <AvatarFallback className="bg-primary/20 text-primary text-xs font-semibold">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                    </button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-foreground truncate">
                          {displayName ?? username ?? "User"}
                        </span>
                        {username && (
                          <span className="text-xs text-muted-foreground truncate">
                            @{username}
                          </span>
                        )}
                      </div>
                    </DropdownMenuLabel>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem asChild>
                      <Link href={username ? `/users/${username}` : "/profile"}>
                        <UserIcon />
                        Profile
                      </Link>
                    </DropdownMenuItem>

                    <DropdownMenuItem asChild>
                      <Link href="/settings">
                        <SettingsIcon />
                        Settings
                      </Link>
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem asChild variant="destructive">
                      <form action={signOutAction}>
                        <button type="submit" className="flex w-full items-center gap-2">
                          <LogOutIcon className="size-4" />
                          Sign out
                        </button>
                      </form>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button size="sm" asChild>
                  <Link href="/register">
                    <span className="sm:hidden">Sign up</span>
                    <span className="hidden sm:inline">Create account</span>
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
