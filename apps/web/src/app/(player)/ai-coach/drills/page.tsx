import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Check, Circle } from "lucide-react";
import { db } from "@/db";
import { drills } from "@/db/schema";
import { requirePlayer } from "@/lib/dal";
import { aiAnalysesThisMonth } from "@/lib/ai";
import { CourtDiagram } from "@/components/court-diagram";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { toggleDrillDone } from "../../actions";
import { DrillForm } from "./drill-form";
import { UsageMeter } from "../usage";

export default async function DrillsPage({ searchParams }: PageProps<"/ai-coach/drills">) {
  const { profile } = await requirePlayer();
  const { drill: selectedId } = await searchParams;
  const [list, used] = await Promise.all([
    db.query.drills.findMany({ where: eq(drills.playerId, profile.userId), orderBy: [desc(drills.createdAt)], limit: 30 }),
    aiAnalysesThisMonth(profile),
  ]);
  const selected = list.find((d) => d.id === selectedId) ?? list[0];

  return (
    <>
      <Link href="/ai-coach" className="text-sm text-muted hover:text-ink">← AI Coach</Link>
      <PageHeader eyebrow="AI Coach" title="Drill Generator" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4">
          <Panel title="New drill">
            <DrillForm />
            <div className="mt-4"><UsageMeter profile={profile} used={used} /></div>
          </Panel>
          <Panel title="Your drills">
            {list.length === 0 ? (
              <Empty>Your drills show up here.</Empty>
            ) : (
              <ul className="-mx-3">
                {list.map((d) => (
                  <li key={d.id}>
                    <Link href={`/ai-coach/drills?drill=${d.id}`} aria-current={d.id === selected?.id ? "page" : undefined} className={`row-link ${d.id === selected?.id ? "bg-surface" : ""}`}>
                      <span className={d.done ? "text-muted line-through" : ""}>{d.title}</span>
                      <span className="font-mono text-xs text-muted">{d.content.durationMinutes}m</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        {selected && (
          <section className="panel lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">{selected.focus}</p>
                <h2 className="text-xl font-semibold">{selected.title}</h2>
                <p className="text-sm text-muted"><span className="font-mono">{selected.content.durationMinutes}</span> min</p>
              </div>
              <form action={toggleDrillDone}>
                <input type="hidden" name="id" value={selected.id} />
                <button type="submit" className={selected.done ? "btn gap-2" : "btn-quiet gap-2"}>
                  {selected.done ? <Check size={16} strokeWidth={1.5} aria-hidden /> : <Circle size={16} strokeWidth={1.5} aria-hidden />}
                  {selected.done ? "Done" : "Mark done"}
                </button>
              </form>
            </div>
            <div className="mt-4 grid gap-6 sm:grid-cols-[minmax(0,15rem)_1fr]">
              <div className="flex justify-center"><CourtDiagram drill={selected.content} title={selected.title} /></div>
              <div className="flex flex-col gap-4">
                <p>{selected.content.summary}</p>
                <div>
                  <p className="eyebrow mb-2">Steps</p>
                  <ol className="flex flex-col gap-2">
                    {selected.content.steps.map((s, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">{i + 1}</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ol>
                </div>
                <div>
                  <p className="eyebrow mb-2">Coaching cues</p>
                  <ul className="flex flex-wrap gap-2">
                    {selected.content.coachingCues.map((c, i) => <li key={i} className="rounded-full bg-surface px-3 py-1 text-sm">{c}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
