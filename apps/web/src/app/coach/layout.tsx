import { Suspense } from "react";
import Link from "next/link";
import { signOut } from "@/auth";
import { CoachNav, NavLinks } from "./nav";

export default function CoachLayout({ children }: LayoutProps<"/coach">) {
  async function doSignOut() {
    "use server";
    await signOut({ redirectTo: "/login?next=/coach" });
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/coach" className="text-xl font-semibold text-accent dark:text-ink">
          Courtside <span className="font-normal text-muted">for Coaches</span>
        </Link>
        <form action={doSignOut}>
          <button type="submit" className="text-sm text-muted hover:text-ink">Sign out</button>
        </form>
      </header>
      <Suspense fallback={<NavLinks />}>
        <CoachNav />
      </Suspense>
      {/* Each coach page reads the session, so each route has a loading.tsx boundary. */}
      {children}
    </div>
  );
}
