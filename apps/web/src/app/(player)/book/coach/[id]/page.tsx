import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, gte, inArray } from "drizzle-orm";
import { BadgeCheck, MapPin, MessageCircle } from "lucide-react";
import { DAY_NAMES, addDays, dayOfWeekOf, lessonStartTimes, quoteBooking, todayIn, zonedTimeToUtc, type TimeSlot } from "@courtside/shared";
import { db } from "@/db";
import { availabilitySlots, bookings, coachClasses, coachProfiles } from "@/db/schema";
import { requirePlayer } from "@/lib/dal";
import { expireStaleHolds } from "@/lib/booking";
import { formatTime, formatUsd } from "@/lib/format";
import { Empty, Panel } from "@/components/ui";
import { bookLesson } from "../../../actions";
import { QuoteLines, ReleaseHold } from "../../checkout-parts";
import { SlotPicker, type Day } from "../../slot-picker";
import { CoachReviews } from "./reviews";

/** The next 14 days' 60-minute lesson times, at least an hour out, with booked ones disabled. */
function lessonDays(today: string, timezone: string, slots: (TimeSlot & { dayOfWeek: number })[], taken: Date[]): Day[] {
  const takenAt = new Set(taken.map((t) => t.getTime()));
  const earliest = Date.now() + 60 * 60_000;
  return Array.from({ length: 14 }, (_, i) => addDays(today, i))
    .map((date) => ({
      date,
      times: lessonStartTimes(slots.filter((s) => s.dayOfWeek === dayOfWeekOf(date)), 60)
        .map((time) => ({ time, at: zonedTimeToUtc(date, time, timezone).getTime() }))
        .filter((t) => t.at >= earliest)
        .map((t) => ({ time: t.time, disabled: takenAt.has(t.at) })),
    }))
    .filter((d) => d.times.length > 0);
}

export default async function CoachPage({ params, searchParams }: PageProps<"/book/coach/[id]">) {
  const { profile } = await requirePlayer();
  const { id } = await params;
  const { canceled } = await searchParams;
  const coach = await db.query.coachProfiles.findFirst({ where: eq(coachProfiles.userId, id) });
  if (!coach) notFound();

  await expireStaleHolds();
  const [slots, classes, taken] = await Promise.all([
    db.query.availabilitySlots.findMany({ where: eq(availabilitySlots.coachId, coach.userId) }),
    db.query.coachClasses.findMany({ where: eq(coachClasses.coachId, coach.userId) }),
    db
      .select({ startsAt: bookings.startsAt })
      .from(bookings)
      .where(and(eq(bookings.coachId, coach.userId), eq(bookings.kind, "lesson"), inArray(bookings.status, ["pending", "paid"]), gte(bookings.startsAt, new Date()))),
  ]);
  const today = todayIn(coach.timezone);
  const days = lessonDays(today, coach.timezone, slots, taken.map((t) => t.startsAt));

  const quote = quoteBooking(coach.hourlyRateCents, profile.tier, coach.tier);
  const activeClasses = classes.filter((c) => c.endsOn === null || c.endsOn >= today);

  return (
    <>
      {typeof canceled === "string" && <ReleaseHold bookingId={canceled} />}
      <Link href="/book" className="text-sm text-muted hover:text-ink">← All coaches</Link>
      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-3">
          <section className="panel">
            <div className="flex items-center gap-4">
              <span className="flex size-14 items-center justify-center rounded-full bg-accent text-lg font-semibold text-white">
                {coach.displayName.split(" ").map((w) => w[0]).slice(0, 2).join("")}
              </span>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">{coach.displayName}</h1>
                <p className="flex items-center gap-1 text-sm text-muted"><MapPin size={14} strokeWidth={1.5} aria-hidden /> {coach.city}</p>
              </div>
              <p className="ml-auto font-mono text-lg font-semibold">{formatUsd(coach.hourlyRateCents)}<span className="text-sm font-normal text-muted">/hr</span></p>
            </div>
            <Link href="/messages" className="btn-quiet mt-4 gap-2 text-sm">
              <MessageCircle size={16} strokeWidth={1.5} aria-hidden /> Message {coach.displayName.split(" ")[0]}
            </Link>
            {coach.certifications.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {coach.certifications.map((c) => (
                  <li key={c.body} className="chip pointer-events-none">
                    <BadgeCheck size={14} strokeWidth={1.5} className="text-accent dark:text-primary" aria-hidden /> {c.body}{c.detail ? ` · ${c.detail}` : ""}
                  </li>
                ))}
              </ul>
            )}
            {coach.bio && <p className="mt-4 whitespace-pre-line">{coach.bio}</p>}
            {coach.playingBackground && (
              <div className="mt-4">
                <p className="eyebrow mb-1">Playing background</p>
                <p className="whitespace-pre-line text-sm">{coach.playingBackground}</p>
              </div>
            )}
          </section>

          <CoachReviews coachId={coach.userId} />

          <Panel title="Classes">
            {activeClasses.length === 0 ? (
              <Empty>No group classes right now.</Empty>
            ) : (
              <ul className="-mx-3">
                {activeClasses.map((c) => (
                  <li key={c.id}>
                    <Link href={`/book/class/${c.joinCode}`} className="row-link">
                      <span>
                        <span className="block font-medium">{c.name}</span>
                        <span className="block text-sm text-muted">
                          {c.daysOfWeek.map((d) => DAY_NAMES[d]).join(", ")} · {formatTime(c.startTime)} · {c.location}
                        </span>
                      </span>
                      <span className="font-mono text-sm">{formatUsd(c.pricePerSessionCents)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel title="Book a 1-on-1 lesson" className="h-fit min-w-0 lg:col-span-2">
          {days.length === 0 ? (
            <Empty>{coach.displayName} has no open lesson times in the next two weeks.</Empty>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted">60 minutes. Times are in {coach.displayName.split(" ")[0]}’s timezone ({coach.timezone.replace("_", " ")}).</p>
              <QuoteLines quote={quote} />
              <SlotPicker days={days} hidden={{ coachId: coach.userId }} action={bookLesson} cta={`Pay ${formatUsd(quote.totalCents)}`} />
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

