"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Thin Coach Portal tabs (spec II.D 1, 2, 5). Students & Feedback and Content come later.
const tabs = [
  { href: "/coach", label: "Dashboard" },
  { href: "/coach/schedule", label: "Schedule & Classes" },
  { href: "/coach/account", label: "Earnings & Profile" },
];

/** Tabs with no active highlight. Used as the Suspense fallback while the URL is read. */
export function NavLinks({ path = "" }: { path?: string }) {
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {tabs.map((t) => {
        const active = t.href === "/coach" ? path === t.href : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium ${
              active ? "bg-primary text-white" : "text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function CoachNav() {
  return <NavLinks path={usePathname()} />;
}
