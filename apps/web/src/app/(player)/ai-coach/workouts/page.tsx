import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { todayIn } from "@courtside/shared";
import { db } from "@/db";
import { workoutPlans } from "@/db/schema";
import { requirePlayer } from "@/lib/dal";
import { aiAnalysesThisMonth } from "@/lib/ai";
import { formatDate } from "@/lib/format";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { WorkoutForm } from "./workout-form";
import { UsageMeter } from "../usage";

export default async function WorkoutsPage() {
  const { profile } = await requirePlayer();
  const [plan, used] = await Promise.all([
    db.query.workoutPlans.findFirst({ where: eq(workoutPlans.playerId, profile.userId), orderBy: [desc(workoutPlans.createdAt)] }),
    aiAnalysesThisMonth(profile),
  ]);
  const today = todayIn(profile.timezone);
  const todayIndex = plan ? Math.round((Date.parse(today) - Date.parse(plan.startsOn)) / 86_400_000) : -1;

  return (
    <>
      <Link href="/ai-coach" className="text-sm text-muted hover:text-ink">← AI Coach</Link>
      <PageHeader eyebrow="AI Coach" title="Workout plans" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="New plan" className="h-fit">
          <WorkoutForm />
          <div className="mt-4"><UsageMeter profile={profile} used={used} /></div>
        </Panel>
        <div className="lg:col-span-2">
          {!plan ? (
            <Empty>Your plan shows up here, one card per day.</Empty>
          ) : (
            <section className="flex flex-col gap-3">
              <p className="text-sm text-muted">
                {plan.days}-day plan from {formatDate(plan.startsOn)} · {plan.equipment}
              </p>
              <ol className="grid gap-3 sm:grid-cols-2">
                {plan.plan.map((d, i) => (
                  <li key={d.day} className={`panel ${i === todayIndex ? "border-primary ring-1 ring-primary" : ""}`}>
                    <p className="eyebrow">Day {d.day}{i === todayIndex ? " · today" : ""}</p>
                    <h3 className="mb-2 font-semibold">{d.title}</h3>
                    <ul className="flex flex-col gap-2">
                      {d.exercises.map((e, j) => (
                        <li key={j}>
                          <p className="flex justify-between gap-3 text-sm font-medium">
                            <span>{e.name}</span>
                            <span className="shrink-0 font-mono text-muted">{e.prescription}</span>
                          </p>
                          {e.notes && <p className="text-xs text-muted">{e.notes}</p>}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
