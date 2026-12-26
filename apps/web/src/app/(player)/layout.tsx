import { Suspense } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { PLAYER_TIERS } from "@courtside/shared";
import { signOut } from "@/auth";
import { requirePlayer } from "@/lib/dal";
import { BrandLink } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { BottomNav, NavFallback, SideNav } from "./nav";

async function PlayerBadge() {
  const { profile } = await requirePlayer();
  return (
    <Link
      href="/profile/membership"
      className="flex items-center justify-between gap-2 rounded-xl border border-ink/8 bg-bg px-3 py-2.5 transition-colors hover:border-primary/45 dark:border-accent/35"
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-ink">{profile.displayName}</span>
        <span className="block text-[11px] font-medium text-muted">{PLAYER_TIERS[profile.tier].name}</span>
      </span>
      {profile.utr !== null && (
        <span className="rounded-md bg-accent/10 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-accent dark:bg-primary/15 dark:text-primary">
          {profile.utr.toFixed(2)}
        </span>
      )}
    </Link>
  );
}

export default function PlayerLayout({ children }: LayoutProps<"/">) {
  async function doSignOut() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <div className="flex min-h-full flex-1 bg-bg">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r border-ink/10 bg-surface/45 p-4 md:flex dark:border-accent/35 dark:bg-surface/35">
        <div className="flex items-center justify-between px-1.5 pt-1">
          <BrandLink href="/home" />
          <ThemeToggle compact />
        </div>
        <Suspense fallback={<NavFallback variant="side" />}>
          <SideNav />
        </Suspense>
        <div className="mt-auto flex flex-col gap-2 border-t border-ink/10 pt-3.5 dark:border-accent/30">
          <Suspense fallback={<div className="h-14 rounded-xl bg-surface" />}>
            <PlayerBadge />
          </Suspense>
          <form action={doSignOut}>
            <button type="submit" className="row-link w-full text-xs font-medium text-muted hover:text-ink">
              Sign out <LogOut size={15} strokeWidth={1.5} aria-hidden />
            </button>
          </form>
        </div>
      </aside>
      {/* Each page reads the session, so each route has a loading.tsx boundary. */}
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 sm:p-8 md:pb-10">{children}</main>
      <Suspense fallback={<NavFallback variant="bottom" />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
