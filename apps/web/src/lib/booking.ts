import "server-only";
import type Stripe from "stripe";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import { stripe } from "@/lib/stripe";
import { applySubscription } from "@/lib/billing";

/** Checkout holds a spot for 30 minutes; after that an unpaid booking frees it. */
export const HOLD_MINUTES = 31;

export async function expireStaleHolds() {
  await db
    .update(bookings)
    .set({ status: "expired" })
    .where(and(eq(bookings.status, "pending"), lt(bookings.createdAt, sql`now() - make_interval(mins => ${HOLD_MINUTES})`)));
}

/** Apply a completed Checkout session: mark a booking paid or update a membership. Safe to call twice. */
export async function applyCheckoutSession(session: Stripe.Checkout.Session) {
  if (session.mode === "payment" && session.payment_status === "paid" && session.metadata?.bookingId) {
    await db
      .update(bookings)
      .set({ status: "paid" })
      .where(and(eq(bookings.id, session.metadata.bookingId), eq(bookings.stripeCheckoutSessionId, session.id)));
  }
  if (session.mode === "subscription" && session.subscription) {
    const sub =
      typeof session.subscription === "string" ? await stripe!.subscriptions.retrieve(session.subscription) : session.subscription;
    await applySubscription(sub);
  }
}
