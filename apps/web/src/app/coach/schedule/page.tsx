import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { DAY_NAMES, occursOn, todayIn, weekOf } from "@courtside/shared";
import { db } from "@/db";
import { availabilitySlots, coachClasses } from "@/db/schema";
import { requireCoach } from "@/lib/dal";
import { formatTime, formatUsd } from "@/lib/format";
import { deleteAvailability } from "../actions";
import { AvailabilityForm } from "./availability-form";

export default async function SchedulePage() {
  const { profile } = await requireCoach();
  const [classes, slots] = await Promise.all([
    db.query.coachClasses.findMany({ where: eq(coachClasses.coachId, profile.userId), orderBy: asc(coachClasses.startTime) }),
    db.query.availabilitySlots.findMany({ where: eq(availabilitySlots.coachId, profile.userId), orderBy: asc(availabilitySlots.startTime) }),
  ]);
  const today = todayIn(profile.timezone);
  const week = weekOf(today);

  return (
    <div className="flex flex-col gap-6">
      <section className="card">
        <h2 className="mb-4 font-semibold text-accent dark:text-ink">This week</h2>
        <div className="grid gap-2 md:grid-cols-7">
          {week.map((date, day) => (
            <div key={date} className={`rounded-xl bg-bg p-3 ${date === today ? "ring-2 ring-primary" : ""}`}>
              <p className="mb-2 text-sm font-medium">
                {DAY_NAMES[day]} <span className="font-mono text-muted">{date.slice(5).replace("-", "/")}</span>
              </p>
              <ul className="flex flex-col gap-1 text-sm">
                {classes.filter((c) => occursOn(c, date)).map((c) => (
                  <li key={c.id}>
                    <Link href={`/coach/schedule/classes/${c.id}`} className="block rounded-lg bg-primary px-2 py-1 text-white">
                      <span className="font-mono">{formatTime(c.startTime)}</span> {c.name}
                    </Link>
                  </li>
                ))}
                {slots.filter((s) => s.dayOfWeek === day).map((s) => (
                  <li key={s.id} className="flex items-center justify-between rounded-lg border border-accent/40 px-2 py-1">
                    <span className="font-mono">{formatTime(s.startTime)}–{formatTime(s.endTime)}</span>
                    <form action={deleteAvailability}>
                      <input type="hidden" name="id" value={s.id} />
                      <button type="submit" aria-label="Remove these hours" className="text-muted hover:text-primary">×</button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">
          <span className="mr-1 inline-block h-3 w-3 rounded bg-primary align-middle" /> Classes
          <span className="mx-1 ml-4 inline-block h-3 w-3 rounded border border-accent/40 align-middle" /> Open for 1-on-1 lessons
        </p>
      </section>

      <section className="card">
        <h2 className="mb-4 font-semibold text-accent dark:text-ink">1-on-1 availability</h2>
        <p className="mb-4 text-sm text-muted">Weekly hours when players can book private lessons with you.</p>
        <AvailabilityForm />
      </section>

      <section className="card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold text-accent dark:text-ink">Classes</h2>
          <Link href="/coach/schedule/classes/new" className="btn">New class</Link>
        </div>
        {classes.length === 0 ? (
          <p className="text-muted">No classes yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {classes.map((c) => (
              <li key={c.id}>
                <Link href={`/coach/schedule/classes/${c.id}`} className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-bg p-4 hover:ring-1 hover:ring-primary">
                  <span className="font-medium">
                    {c.name} <span className="ml-1 font-mono text-xs text-muted">code {c.joinCode}</span>
                  </span>
                  <span className="text-sm text-muted">
                    {c.daysOfWeek.map((d) => DAY_NAMES[d]).join(", ")} ·{" "}
                    <span className="font-mono">{formatTime(c.startTime)}</span> · cap{" "}
                    <span className="font-mono">{c.playerCap}</span> ·{" "}
                    <span className="font-mono">{formatUsd(c.pricePerSessionCents)}</span>/session
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
