import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { CalendarClock, Plus } from "lucide-react";
import { occursOn, todayIn } from "@courtside/shared";
import { db } from "@/db";
import { coachClasses } from "@/db/schema";
import { requireCoach } from "@/lib/dal";
import { formatTime } from "@/lib/format";
import { Empty, PageHeader, Panel } from "@/components/ui";

export default async function DashboardPage() {
  const { profile } = await requireCoach();
  const today = todayIn(profile.timezone);
  const classes = await db.query.coachClasses.findMany({
    where: eq(coachClasses.coachId, profile.userId),
    orderBy: asc(coachClasses.startTime),
  });
  const todays = classes.filter((c) => occursOn(c, today));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={new Intl.DateTimeFormat("en-US", {
          timeZone: profile.timezone,
          weekday: "long",
          month: "long",
          day: "numeric",
        }).format(new Date())}
        title={`Hi, ${profile.displayName.split(" ")[0]}`}
      >
        <Link href="/coach/schedule/classes/new" className="btn text-xs">
          <Plus size={15} strokeWidth={1.5} aria-hidden />
          New class
        </Link>
      </PageHeader>

      <Panel title="Today’s schedule">
        {todays.length === 0 ? (
          <Empty>
            No classes today.{" "}
            <Link href="/coach/schedule/classes/new" className="font-medium text-primary underline underline-offset-2">
              Create a class
            </Link>
          </Empty>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {todays.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/coach/schedule/classes/${c.id}`}
                  className="flex items-center justify-between gap-4 rounded-xl border border-ink/8 bg-surface/65 px-4 py-3.5 transition-all hover:border-primary/50 dark:border-accent/35 dark:bg-bg/60"
                >
                  <span className="flex items-center gap-3">
                    <CalendarClock size={18} strokeWidth={1.5} className="shrink-0 text-primary" aria-hidden />
                    <span>
                      <span className="block font-medium text-ink">{c.name}</span>
                      <span className="block text-xs text-muted">{c.location}</span>
                    </span>
                  </span>
                  <span className="font-mono text-xs font-medium tabular-nums text-accent dark:text-primary">
                    {formatTime(c.startTime)} · {c.durationMinutes} min
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
