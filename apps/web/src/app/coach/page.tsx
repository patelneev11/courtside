import Link from "next/link";
import { and, asc, eq, gt, lt, sql } from "drizzle-orm";
import { CalendarClock, Lock, Video } from "lucide-react";
import { COACH_TIERS, occursOn, todayIn } from "@courtside/shared";
import { db } from "@/db";
import { bookings, coachClasses, playerProfiles } from "@/db/schema";
import { requireCoach } from "@/lib/dal";
import { formatTime } from "@/lib/format";
import { getVideoReviews } from "@/lib/sample/coach";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { NotifyForm } from "./notify-form";

export default async function DashboardPage() {
  const { profile } = await requireCoach();
  const tier = COACH_TIERS[profile.tier];
  const today = todayIn(profile.timezone);
  const [classes, lessons, reviews] = await Promise.all([
    db.query.coachClasses.findMany({
      where: eq(coachClasses.coachId, profile.userId),
      orderBy: asc(coachClasses.startTime),
    }),
    db
      .select({
        id: bookings.id,
        startsAt: bookings.startsAt,
        durationMinutes: bookings.durationMinutes,
        player: playerProfiles.displayName,
      })
      .from(bookings)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, bookings.playerId))
      .where(
        and(
          eq(bookings.coachId, profile.userId),
          eq(bookings.kind, "lesson"),
          eq(bookings.status, "paid"),
          // Wider than "today" in any timezone; filtered below.
          gt(bookings.startsAt, sql`now() - interval '36 hours'`),
          lt(bookings.startsAt, sql`now() + interval '36 hours'`),
        ),
      ),
    getVideoReviews(profile.userId),
  ]);

  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: profile.timezone, hour: "2-digit", minute: "2-digit" });
  const todays = [
    ...classes
      .filter((c) => occursOn(c, today))
      .map((c) => ({ id: c.id, time: c.startTime, minutes: c.durationMinutes, title: c.name, detail: c.location, href: `/coach/schedule/classes/${c.id}` })),
    ...lessons
      .filter((l) => todayIn(profile.timezone, l.startsAt) === today)
      .map((l) => ({ id: l.id, time: clock.format(l.startsAt), minutes: l.durationMinutes, title: `Lesson with ${l.player}`, detail: "1-on-1 lesson", href: null })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  const reviewCap = tier.videoReviewsPerMonth;

  return (
    <>
      <PageHeader eyebrow="Dashboard" title={`Hi, ${profile.displayName.split(" ")[0]}`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Today’s lessons and classes" className="lg:col-span-2">
          {todays.length === 0 ? (
            <Empty>
              No lessons or classes today.{" "}
              <Link href="/coach/schedule/classes/new" className="text-primary underline">Create a class</Link>
            </Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {todays.map((s) => {
                const row = (
                  <>
                    <span className="flex min-w-0 items-center gap-3">
                      <CalendarClock size={18} strokeWidth={1.5} className="shrink-0 text-primary" aria-hidden />
                      <span className="min-w-0">
                        <span className="block font-medium">{s.title}</span>
                        <span className="block text-sm text-muted">{s.detail}</span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right font-mono text-sm">
                      {formatTime(s.time)}
                      <span className="block text-muted">{s.minutes} min</span>
                    </span>
                  </>
                );
                return (
                  <li key={s.id}>
                    {s.href ? (
                      <Link href={s.href} className="row-link bg-surface hover:ring-1 hover:ring-primary">{row}</Link>
                    ) : (
                      <div className="row-link bg-surface">{row}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Pending 1-1 video reviews" sample>
          {reviewCap !== null && (
            <p className="mb-3 text-sm text-muted">
              <span className="font-mono">{reviews.usedThisMonth}</span> of <span className="font-mono">{reviewCap}</span> reviews used this month
            </p>
          )}
          {reviewCap !== null && reviews.usedThisMonth >= reviewCap && (
            <TierLock>You’ve used this month’s video reviews. Tour Pro Coach has unlimited reviews.</TierLock>
          )}
          {reviews.pending.length === 0 ? (
            <Empty>No videos waiting for review.</Empty>
          ) : (
            <ul className="flex flex-col">
              {reviews.pending.map((r) => (
                <li key={r.id}>
                  <Link href="/coach/students" className="row-link">
                    <span className="flex min-w-0 items-center gap-3">
                      <Video size={18} strokeWidth={1.5} className="shrink-0 text-primary" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{r.title}</span>
                        <span className="block text-sm text-muted">{r.student}</span>
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">{r.submittedAt}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Send a notification" sample>
          <NotifyForm />
          {!tier.automatedBlasts && <TierLock>Automated SMS/push blasts are part of Tour Pro Coach.</TierLock>}
        </Panel>
      </div>
    </>
  );
}

function TierLock({ children }: { children: string }) {
  return (
    <p className="my-3 flex items-start gap-2 rounded-xl bg-surface p-3 text-sm text-muted">
      <Lock size={16} strokeWidth={1.5} className="mt-0.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}
