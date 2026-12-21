import { Suspense } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { PLAYER_TIERS } from "@courtside/shared";
import { signOut } from "@/auth";
import { requirePlayer } from "@/lib/dal";
import { BottomNav, NavFallback, SideNav } from "./nav";

async function PlayerBadge() {
  const { profile } = await requirePlayer();
  return (
    <Link href="/profile/membership" className="row-link -mx-1">
      <span className="min-w-0">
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
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-ink/10 p-4 md:flex">
        <Link href="/home" className="px-3 text-lg font-semibold text-accent dark:text-ink">
          Courtside
        </Link>
        <Suspense fallback={<NavFallback variant="side" />}>
          <SideNav />
        </Suspense>
        <div className="mt-auto flex flex-col gap-1 border-t border-ink/10 pt-3">
          <Suspense fallback={<div className="h-12" />}>
            <PlayerBadge />
          </Suspense>
          <form action={doSignOut}>
            <button type="submit" className="row-link -mx-1 w-full text-sm text-muted hover:text-ink">
              Sign out <LogOut size={16} strokeWidth={1.5} aria-hidden />
            </button>
          </form>
        </div>
      </aside>
      {/* Each page reads the session, so each route has a loading.tsx boundary. */}
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 sm:p-8 md:pb-8">{children}</main>
      <Suspense fallback={<NavFallback variant="bottom" />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
