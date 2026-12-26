import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { CalendarDays, Clock, MapPin, Users } from "lucide-react";
import { DAY_NAMES, addDays, occursOn, quoteBooking, todayIn, zonedTimeToUtc } from "@courtside/shared";
import { db } from "@/db";
import { bookings, coachClasses, coachProfiles } from "@/db/schema";
import { requirePlayer } from "@/lib/dal";
import { expireStaleHolds } from "@/lib/booking";
import { formatTime, formatUsd } from "@/lib/format";
import { Empty, Panel } from "@/components/ui";
import { bookClassSession } from "../../../actions";
import { QuoteLines, ReleaseHold } from "../../checkout-parts";
import { SlotPicker, type Day } from "../../slot-picker";

const isFuture = (at: Date) => at.getTime() > Date.now();

export default async function ClassPage({ params, searchParams }: PageProps<"/book/class/[code]">) {
  const { profile } = await requirePlayer();
  const { code } = await params;
  const { canceled } = await searchParams;
  const cls = await db.query.coachClasses.findFirst({ where: eq(coachClasses.joinCode, code.toUpperCase()) });
  if (!cls) notFound();
  const coach = (await db.query.coachProfiles.findFirst({ where: eq(coachProfiles.userId, cls.coachId) }))!;

  await expireStaleHolds();
  const seats = await db
    .select({
      startsAt: bookings.startsAt,
      taken: sql<number>`count(*)::int`,
      mine: sql<boolean>`bool_or(${bookings.playerId} = ${profile.userId})`,
    })
    .from(bookings)
    .where(and(eq(bookings.classId, cls.id), inArray(bookings.status, ["pending", "paid"]), gte(bookings.startsAt, new Date())))
    .groupBy(bookings.startsAt);
  const byTime = new Map(seats.map((s) => [s.startsAt.getTime(), s]));

  const today = todayIn(coach.timezone);
  const days: Day[] = Array.from({ length: 28 }, (_, i) => addDays(today, i))
    .filter((date) => occursOn(cls, date))
    .map((date) => {
      const at = zonedTimeToUtc(date, cls.startTime, coach.timezone);
      const s = byTime.get(at.getTime());
      const left = cls.playerCap - (s?.taken ?? 0);
      return { date, at, s, left };
    })
    .filter((d) => isFuture(d.at))
    .map(({ date, s, left }) => ({
      date,
      times: [
        {
          time: cls.startTime,
          note: s?.mine ? "booked" : left <= 0 ? "full" : `${left} left`,
          disabled: Boolean(s?.mine) || left <= 0,
        },
      ],
    }));

  const quote = quoteBooking(cls.pricePerSessionCents, profile.tier, coach.tier);

  return (
    <>
      {typeof canceled === "string" && <ReleaseHold bookingId={canceled} />}
      <Link href={`/book/coach/${coach.userId}`} className="text-sm text-muted hover:text-ink">← {coach.displayName}</Link>
      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <section className="panel h-fit min-w-0 lg:col-span-3">
          <p className="eyebrow">Class · code <span className="font-mono">{cls.joinCode}</span></p>
          <h1 className="text-2xl font-semibold tracking-tight">{cls.name}</h1>
          <p className="text-muted">with {coach.displayName}</p>
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <li className="flex items-center gap-2"><CalendarDays size={16} strokeWidth={1.5} aria-hidden /> {cls.daysOfWeek.map((d) => DAY_NAMES[d]).join(", ")}</li>
            <li className="flex items-center gap-2"><Clock size={16} strokeWidth={1.5} aria-hidden /> {formatTime(cls.startTime)} · {cls.durationMinutes} min</li>
            <li className="flex items-center gap-2"><MapPin size={16} strokeWidth={1.5} aria-hidden /> {cls.location}</li>
            <li className="flex items-center gap-2"><Users size={16} strokeWidth={1.5} aria-hidden /> Up to {cls.playerCap} players</li>
          </ul>
          {cls.description && <p className="mt-4 whitespace-pre-line">{cls.description}</p>}
        </section>
        <Panel title="Book a session" className="h-fit min-w-0 lg:col-span-2">
          {days.length === 0 ? (
            <Empty>No sessions in the next four weeks.</Empty>
          ) : (
            <div className="flex flex-col gap-4">
              <QuoteLines quote={quote} />
              <SlotPicker days={days} hidden={{ classId: cls.id }} action={bookClassSession} cta={quote.totalCents === 0 ? "Book free session" : `Pay ${formatUsd(quote.totalCents)}`} />
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
