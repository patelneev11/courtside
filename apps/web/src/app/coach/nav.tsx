"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LayoutDashboard, PlaySquare, UsersRound, Wallet, type LucideIcon } from "lucide-react";

// Coach tabs, in spec order.
const tabs: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/coach", label: "Dashboard", icon: LayoutDashboard },
  { href: "/coach/schedule", label: "Schedule & Classes", icon: CalendarDays },
  { href: "/coach/students", label: "Students & Feedback", icon: UsersRound },
  { href: "/coach/content", label: "Content", icon: PlaySquare },
  { href: "/coach/account", label: "Earnings & Profile", icon: Wallet },
];

function Tabs({ path, variant }: { path: string; variant: "side" | "bottom" }) {
  return tabs.map(({ href, label, icon: Icon }) => {
    const active = href === "/coach" ? path === href : path === href || path.startsWith(`${href}/`);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={
          variant === "side"
            ? `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                active ? "bg-primary/10 text-primary" : "text-muted hover:bg-surface hover:text-ink"
              }`
            : `flex min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 py-2 text-center text-[11px] font-medium leading-tight ${active ? "text-primary" : "text-muted"}`
        }
      >
        <Icon size={variant === "side" ? 18 : 22} strokeWidth={1.5} className="shrink-0" aria-hidden />
        {label}
      </Link>
    );
  });
}

/** `path` is empty in the Suspense fallback, so no tab is highlighted while the URL is read. */
export function Nav({ variant, path = "" }: { variant: "side" | "bottom"; path?: string }) {
  return (
    <nav
      aria-label="Coach"
      className={
        variant === "side"
          ? "flex flex-col gap-1"
          : "fixed inset-x-0 bottom-0 z-20 flex border-t border-ink/10 bg-bg pb-[env(safe-area-inset-bottom)] md:hidden"
      }
    >
      <Tabs path={path} variant={variant} />
    </nav>
  );
}

export function CoachNav({ variant }: { variant: "side" | "bottom" }) {
  return <Nav variant={variant} path={usePathname()} />;
}
