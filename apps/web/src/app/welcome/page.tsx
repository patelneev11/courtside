import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { playerProfiles } from "@/db/schema";
import { requireUser } from "@/lib/dal";
import { BrandLink } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { PlayerCardForm } from "../(player)/player-card-form";

export default async function WelcomePage() {
  const user = await requireUser();
  const existing = await db.query.playerProfiles.findFirst({ where: eq(playerProfiles.userId, user.id) });
  if (existing) redirect("/home");
  return (
    <div className="court-grid flex min-h-full flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5 sm:px-8">
        <BrandLink href="/" />
        <ThemeToggle compact />
      </header>

      <main className="mx-auto w-full max-w-xl px-5 pb-16 pt-4">
        <p className="eyebrow mb-1.5 flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-primary" aria-hidden />
          Welcome to Courtside
        </p>
        <h1 className="mb-1.5 text-3xl font-semibold tracking-[-0.03em] text-accent dark:text-ink">
          Build your Player Card
        </h1>
        <p className="mb-6 text-sm leading-relaxed text-muted">
          It takes a minute. We use it to find coaches near you and tailor your AI Coach.
        </p>
        <div className="panel">
          <PlayerCardForm profile={null} stepped />
        </div>
      </main>
    </div>
  );
}
