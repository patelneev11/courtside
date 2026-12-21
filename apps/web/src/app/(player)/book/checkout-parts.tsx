"use client";

import { useEffect } from "react";
import type { BookingQuote } from "@courtside/shared";
import { formatUsd } from "@/lib/format";
import { releaseHold } from "../actions";

/** Price breakdown shown before paying. */
export function QuoteLines({ quote }: { quote: BookingQuote }) {
  return (
    <dl className="flex flex-col gap-1 text-sm">
      <div className="flex justify-between"><dt className="text-muted">Session</dt><dd className="font-mono">{formatUsd(quote.priceCents)}</dd></div>
      {quote.playerFeeCents > 0 && (
        <div className="flex justify-between"><dt className="text-muted">Courtside booking fee</dt><dd className="font-mono">{formatUsd(quote.playerFeeCents)}</dd></div>
      )}
      {quote.stripeFeeCents > 0 && (
        <div className="flex justify-between"><dt className="text-muted">Card processing</dt><dd className="font-mono">{formatUsd(quote.stripeFeeCents)}</dd></div>
      )}
      <div className="mt-1 flex justify-between border-t border-ink/10 pt-2 font-semibold"><dt>Total</dt><dd className="font-mono">{formatUsd(quote.totalCents)}</dd></div>
    </dl>
  );
}

/** When the player backs out of Stripe Checkout, free the spot they were holding. */
export function ReleaseHold({ bookingId }: { bookingId: string }) {
  useEffect(() => {
    releaseHold(bookingId);
  }, [bookingId]);
  return null;
}
