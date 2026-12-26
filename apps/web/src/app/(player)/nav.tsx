"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { catchError } from "next/error";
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
            ? `flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition-colors lg:flex-row lg:gap-3 lg:px-3 lg:text-sm ${
                active ? "bg-primary/10 text-primary" : "text-muted hover:bg-surface hover:text-ink"
              }`
            : `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active ? "text-primary" : "text-muted"}`
        }
      >
        <Icon size={variant === "side" ? 18 : 22} strokeWidth={1.5} aria-hidden />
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
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-ink/10 bg-bg pb-[env(safe-area-inset-bottom)] md:hidden"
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
    <nav aria-label="Player" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-ink/10 bg-bg md:hidden">
      <Tabs path="" variant="bottom" />
    </nav>
  );
}

// The badge sits in the layout, out of reach of error.tsx.
export const BadgeBoundary = catchError(() => null);
