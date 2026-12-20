import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { occursOn, todayIn } from "@courtside/shared";
import { db } from "@/db";
import { coachClasses } from "@/db/schema";
import { requireCoach } from "@/lib/dal";
import { formatTime } from "@/lib/format";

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
      <h1 className="text-2xl font-semibold">Hi, {profile.displayName.split(" ")[0]}</h1>
      <section className="card">
        <h2 className="mb-4 font-semibold text-accent dark:text-ink">Today’s schedule</h2>
        {todays.length === 0 ? (
          <p className="text-muted">
            No classes today. <Link href="/coach/schedule/classes/new" className="text-primary underline">Create a class</Link>
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {todays.map((c) => (
              <li key={c.id}>
                <Link href={`/coach/schedule/classes/${c.id}`} className="flex items-baseline justify-between gap-4 rounded-xl bg-bg p-4 hover:ring-1 hover:ring-primary">
                  <span>
                    <span className="font-medium">{c.name}</span>
                    <span className="block text-sm text-muted">{c.location}</span>
                  </span>
                  <span className="font-mono text-sm">{formatTime(c.startTime)} · {c.durationMinutes} min</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
