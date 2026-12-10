import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { UserIcon, BellIcon, ShieldIcon, GamepadIcon, BanIcon } from "lucide-react";

const NAV_ITEMS = [
  { href: "/settings/profile", label: "Profile", icon: UserIcon },
  { href: "/settings/notifications", label: "Notifications", icon: BellIcon },
  { href: "/settings/accounts", label: "Linked accounts", icon: GamepadIcon },
  { href: "/settings/privacy", label: "Privacy & security", icon: ShieldIcon },
  { href: "/settings/blocked", label: "Blocked & muted", icon: BanIcon },
] as const;

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/settings/profile");

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-bold mb-8">Settings</h1>

      <div className="flex flex-col sm:flex-row gap-8">
        {/* Sidebar nav */}
        <nav className="flex sm:flex-col gap-1 sm:w-48 shrink-0 overflow-x-auto sm:overflow-visible">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors whitespace-nowrap"
            >
              <Icon className="size-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>

        {/* Page content */}
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
