import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { CircleCheck, Clock } from "lucide-react";
import { db } from "@/db";
import { bookings, coachClasses, coachProfiles } from "@/db/schema";
import { requirePlayer } from "@/lib/dal";
import { stripe } from "@/lib/stripe";
import { applyCheckoutSession } from "@/lib/booking";
import { formatUsd, formatWhen } from "@/lib/format";
import { isUuid } from "@/lib/forms";

export default async function ConfirmedPage({ searchParams }: PageProps<"/book/confirmed">) {
  const { profile } = await requirePlayer();
  const { session_id, booking } = await searchParams;

  let where;
  if (typeof session_id === "string" && session_id.startsWith("cs_")) {
    const own = await db.query.bookings.findFirst({
      where: and(eq(bookings.stripeCheckoutSessionId, session_id), eq(bookings.playerId, profile.userId)),
    });
    // The webhook may not have arrived yet (or isn't set up locally), so confirm with Stripe directly.
    if (own && own.status === "pending" && stripe) await applyCheckoutSession(await stripe.checkout.sessions.retrieve(session_id));
    where = and(eq(bookings.stripeCheckoutSessionId, session_id), eq(bookings.playerId, profile.userId));
  } else if (typeof booking === "string" && isUuid(booking)) {
    where = and(eq(bookings.id, booking), eq(bookings.playerId, profile.userId));
  }

  const [row] = where
    ? await db
        .select({ b: bookings, coach: coachProfiles, cls: coachClasses })
        .from(bookings)
        .innerJoin(coachProfiles, eq(coachProfiles.userId, bookings.coachId))
        .leftJoin(coachClasses, eq(coachClasses.id, bookings.classId))
        .where(where)
    : [];

  if (!row) {
    return (
      <div className="panel mx-auto max-w-md text-center">
        <p>We couldn’t find that booking.</p>
        <Link href="/home" className="btn mt-4">Go home</Link>
      </div>
    );
  }
  const paid = row.b.status === "paid";
  const title = row.b.kind === "lesson" ? `Lesson with ${row.coach.displayName}` : `${row.cls?.name} with ${row.coach.displayName}`;

  return (
    <div className="panel mx-auto flex max-w-md flex-col items-center gap-3 py-10 text-center">
      {paid ? (
        <CircleCheck size={40} strokeWidth={1.5} className="text-accent dark:text-primary" aria-hidden />
      ) : (
        <Clock size={40} strokeWidth={1.5} className="text-muted" aria-hidden />
      )}
      <h1 className="text-xl font-semibold">{paid ? "You’re booked" : "Payment is processing"}</h1>
      <p className="font-medium">{title}</p>
      <p className="text-muted">{formatWhen(row.b.startsAt, row.coach.timezone)} · {row.b.durationMinutes} min</p>
      {row.cls && <p className="text-sm text-muted">{row.cls.location}</p>}
      <p className="font-mono text-sm">{formatUsd(row.b.totalCents)}</p>
      <Link href="/home" className="btn mt-2">Back to Home</Link>
    </div>
  );
}
