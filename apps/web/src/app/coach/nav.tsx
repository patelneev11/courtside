"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LayoutDashboard, Wallet, type LucideIcon } from "lucide-react";

// Thin Coach Portal tabs (spec II.D 1, 2, 5). Students & Feedback and Content come later.
const tabs: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/coach", label: "Dashboard", icon: LayoutDashboard },
  { href: "/coach/schedule", label: "Schedule & Classes", icon: CalendarDays },
  { href: "/coach/account", label: "Earnings & Profile", icon: Wallet },
];

/** Tabs with no active highlight. Used as the Suspense fallback while the URL is read. */
export function NavLinks({ path = "" }: { path?: string }) {
  return (
    <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Coach">
      {tabs.map(({ href, label, icon: Icon }) => {
        const active = href === "/coach" ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-medium transition-all ${
              active
                ? "border-primary bg-primary text-white"
                : "border-ink/12 bg-bg text-muted hover:border-primary/50 hover:text-ink dark:border-accent/40"
            }`}
          >
            <Icon size={15} strokeWidth={1.5} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function CoachNav() {
  return <NavLinks path={usePathname()} />;
}
