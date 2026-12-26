import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { signOut } from "@/auth";
import { BrandLink } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { CoachNav, NavLinks } from "./nav";

export default function CoachLayout({ children }: LayoutProps<"/coach">) {
  async function doSignOut() {
    "use server";
    await signOut({ redirectTo: "/login?next=/coach" });
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 pb-4 dark:border-accent/30">
        <BrandLink href="/coach" subtitle="for Coaches" />
        <div className="flex items-center gap-3">
          <ThemeToggle compact />
          <form action={doSignOut}>
            <button type="submit" className="btn-quiet px-3 py-1.5 text-xs">
              Sign out
              <LogOut size={14} strokeWidth={1.5} aria-hidden />
            </button>
          </form>
        </div>
      </header>
      <Suspense fallback={<NavLinks />}>
        <CoachNav />
      </Suspense>
      {/* Each coach page reads the session, so each route has a loading.tsx boundary. */}
      {children}
    </div>
  );
}
