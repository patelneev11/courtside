import { Suspense } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { PLAYER_TIERS } from "@courtside/shared";
import { signOut } from "@/auth";
import { requirePlayer } from "@/lib/dal";
import { BadgeBoundary, BottomNav, NavFallback, SideNav } from "./nav";

async function PlayerBadge() {
  const { profile } = await requirePlayer();
  return (
    <Link href="/profile/membership" className="row-link -mx-1 md:flex-col md:gap-0 md:px-1 md:text-center lg:flex-row lg:gap-3 lg:px-3 lg:text-left">
      <span className="min-w-0 max-w-full">
        <span className="block truncate text-sm font-medium">{profile.displayName}</span>
        <span className="block text-xs text-muted">{PLAYER_TIERS[profile.tier].name}</span>
      </span>
      {profile.utr !== null && <span className="font-mono text-sm text-accent dark:text-primary">{profile.utr.toFixed(2)}</span>}
    </Link>
  );
}

export default function PlayerLayout({ children }: LayoutProps<"/">) {
  async function doSignOut() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <div className="flex min-h-full flex-1">
      <aside className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col gap-6 overflow-y-auto border-r border-ink/10 px-2 py-4 md:flex lg:w-60 lg:p-4">
        <Link href="/home" className="text-center text-sm font-semibold text-accent dark:text-ink lg:px-3 lg:text-left lg:text-lg">
          Courtside
        </Link>
        <Suspense fallback={<NavFallback variant="side" />}>
          <SideNav />
        </Suspense>
        <div className="mt-auto flex flex-col gap-1 border-t border-ink/10 pt-3">
          <BadgeBoundary>
            <Suspense fallback={<div className="h-12" />}>
              <PlayerBadge />
            </Suspense>
          </BadgeBoundary>
          <form action={doSignOut}>
            <button type="submit" className="row-link -mx-1 w-full text-sm text-muted hover:text-ink md:flex-col md:gap-1 md:px-1 md:text-[11px] lg:flex-row lg:gap-3 lg:px-3 lg:text-sm">
              Sign out <LogOut size={16} strokeWidth={1.5} aria-hidden />
            </button>
          </form>
        </div>
      </aside>
      {/* Each page reads the session, so each route has a loading.tsx boundary. */}
      <main className="mx-auto w-full min-w-0 max-w-5xl flex-1 p-4 pb-24 sm:p-8 md:pb-8 xl:max-w-6xl">{children}</main>
      <Suspense fallback={<NavFallback variant="bottom" />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
