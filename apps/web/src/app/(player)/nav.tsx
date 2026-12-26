"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, CalendarPlus, House, Sparkles, Trophy, UserRound, type LucideIcon } from "lucide-react";

// Player tabs, in spec order.
const tabs: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/home", label: "Home", icon: House },
  { href: "/book", label: "Book", icon: CalendarPlus },
  { href: "/challenge", label: "Challenge", icon: Trophy },
  { href: "/ai-coach", label: "AI Coach", icon: Sparkles },
  { href: "/analytics", label: "Analytics", icon: Activity },
  { href: "/profile", label: "Profile", icon: UserRound },
];

function Tabs({ path, variant }: { path: string; variant: "side" | "bottom" }) {
  return tabs.map(({ href, label, icon: Icon }) => {
    const active = path === href || path.startsWith(`${href}/`);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={
          variant === "side"
            ? `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                active
                  ? "bg-primary/12 text-primary shadow-[inset_2px_0_0_var(--cs-primary)]"
                  : "text-muted hover:bg-bg/80 hover:text-ink dark:hover:bg-accent/20"
              }`
            : `flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors ${
                active ? "text-primary" : "text-muted"
              }`
        }
      >
        <Icon size={variant === "side" ? 18 : 20} strokeWidth={1.5} aria-hidden />
        {label}
      </Link>
    );
  });
}

export function SideNav() {
  return (
    <nav className="flex flex-col gap-1" aria-label="Player">
      <Tabs path={usePathname()} variant="side" />
    </nav>
  );
}

export function BottomNav() {
  return (
    <nav
      aria-label="Player"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-ink/10 bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden dark:border-accent/35"
    >
      <Tabs path={usePathname()} variant="bottom" />
    </nav>
  );
}

/** Same links without an active state, while the URL is read. */
export function NavFallback({ variant }: { variant: "side" | "bottom" }) {
  return variant === "side" ? (
    <nav className="flex flex-col gap-1" aria-label="Player">
      <Tabs path="" variant="side" />
    </nav>
  ) : (
    <nav
      aria-label="Player"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-ink/10 bg-bg/90 backdrop-blur-md md:hidden dark:border-accent/35"
    >
      <Tabs path="" variant="bottom" />
    </nav>
  );
}
