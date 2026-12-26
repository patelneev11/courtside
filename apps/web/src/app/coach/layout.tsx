import { Suspense } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/auth";
import { CoachNav, Nav } from "./nav";

export default function CoachLayout({ children }: LayoutProps<"/coach">) {
  async function doSignOut() {
    "use server";
    await signOut({ redirectTo: "/login?next=/coach" });
  }

  const brand = (
    <Link href="/coach" className="text-lg font-semibold text-accent dark:text-ink">
      Courtside <span className="font-normal text-muted">for Coaches</span>
    </Link>
  );
  const signOutButton = (
    <form action={doSignOut}>
      <button type="submit" className="row-link min-h-11 w-full text-sm text-muted hover:text-ink">
        Sign out <LogOut size={16} strokeWidth={1.5} aria-hidden />
      </button>
    </form>
  );

  return (
    <div className="flex min-h-full flex-1">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-ink/10 p-4 md:flex">
        <div className="px-3">{brand}</div>
        <Suspense fallback={<Nav variant="side" />}>
          <CoachNav variant="side" />
        </Suspense>
        <div className="mt-auto border-t border-ink/10 pt-3">{signOutButton}</div>
      </aside>
      {/* Each coach page reads the session, so each route has a loading.tsx boundary. */}
      <main className="mx-auto w-full min-w-0 max-w-5xl flex-1 p-4 pb-24 sm:p-8 md:pb-8">
        <header className="mb-4 flex items-center justify-between gap-3 md:hidden">
          {brand}
          {signOutButton}
        </header>
        {children}
      </main>
      <Suspense fallback={<Nav variant="bottom" />}>
        <CoachNav variant="bottom" />
      </Suspense>
    </div>
  );
}
