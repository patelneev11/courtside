import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { playerProfiles } from "@/db/schema";
import { requireUser } from "@/lib/dal";
import { PlayerCardForm } from "../(player)/player-card-form";

export default async function WelcomePage() {
  const user = await requireUser();
  const existing = await db.query.playerProfiles.findFirst({ where: eq(playerProfiles.userId, user.id) });
  if (existing) redirect("/home");
  return (
    <main className="mx-auto w-full max-w-xl p-4 py-10">
      <p className="eyebrow">Welcome to Courtside</p>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Build your Player Card</h1>
      <p className="mb-6 text-muted">It takes a minute. We use it to find coaches near you and tailor your AI Coach.</p>
      <div className="panel">
        <PlayerCardForm profile={null} stepped />
      </div>
    </main>
  );
}
