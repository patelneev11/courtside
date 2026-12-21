import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Dumbbell, Target } from "lucide-react";
import { db } from "@/db";
import { aiMessages } from "@/db/schema";
import { requirePlayer } from "@/lib/dal";
import { aiAnalysesThisMonth } from "@/lib/ai";
import { PageHeader, Panel } from "@/components/ui";
import { Chat } from "./chat";
import { UsageMeter } from "./usage";
import { TextCoach } from "./text-coach";

export default async function AiCoachPage() {
  const { profile } = await requirePlayer();
  const [history, used] = await Promise.all([
    db.query.aiMessages.findMany({ where: eq(aiMessages.playerId, profile.userId), orderBy: [asc(aiMessages.createdAt)] }),
    aiAnalysesThisMonth(profile),
  ]);

  return (
    <>
      <PageHeader eyebrow="AI Coach" title="Ask your coach" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Chat messages={history.map((m) => ({ id: m.id, role: m.role, content: m.content }))} firstName={profile.displayName.split(" ")[0]} />
        </div>
        <div className="flex flex-col gap-4">
          <Panel><UsageMeter profile={profile} used={used} /></Panel>
          <TextCoach playerId={profile.userId} tier={profile.tier} />
          <Link href="/ai-coach/drills" className="panel flex items-start gap-3 transition hover:border-primary">
            <Target size={20} strokeWidth={1.5} className="mt-0.5 text-primary" aria-hidden />
            <span>
              <span className="block font-medium">Drill Generator</span>
              <span className="block text-sm text-muted">On-court drills for what you want to fix, with a court diagram.</span>
            </span>
          </Link>
          <Link href="/ai-coach/workouts" className="panel flex items-start gap-3 transition hover:border-primary">
            <Dumbbell size={20} strokeWidth={1.5} className="mt-0.5 text-primary" aria-hidden />
            <span>
              <span className="block font-medium">Workout plans</span>
              <span className="block text-sm text-muted">3-, 5- or 7-day plans from your equipment, a photo of it, or your gym.</span>
            </span>
          </Link>
        </div>
      </div>
    </>
  );
}
