// What a player pays for a booking and how it splits. Money is integer cents.
import { coachCommissionCents, type CoachTierId } from "./coachTiers";
import { PLAYER_TIERS, type PlayerTierId } from "./playerTiers";

/** Stripe's standard US card pricing: 2.9% + 30¢. Passed through to the player ("+ Stripe fees"). */
export const STRIPE_PERCENT_BPS = 290;
export const STRIPE_FIXED_CENTS = 30;

export interface BookingQuote {
  priceCents: number;
  playerFeeCents: number;
  stripeFeeCents: number;
  totalCents: number;
  coachCommissionCents: number;
  /** What the coach receives. */
  coachPayoutCents: number;
  /** Stripe application fee: everything that stays with Courtside before Stripe takes its cut. */
  applicationFeeCents: number;
}

export function quoteBooking(priceCents: number, playerTier: PlayerTierId, coachTier: CoachTierId): BookingQuote {
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new Error("priceCents must be a non-negative integer");
  }
  const playerFeeCents = Math.round((priceCents * PLAYER_TIERS[playerTier].platformFeeBps) / 10_000);
  const beforeStripe = priceCents + playerFeeCents;
  // Gross up so that after Stripe takes 2.9% + 30¢ of the total, beforeStripe is left.
  const totalCents =
    beforeStripe === 0
      ? 0
      : Math.ceil(((beforeStripe + STRIPE_FIXED_CENTS) * 10_000) / (10_000 - STRIPE_PERCENT_BPS));
  const commission = coachCommissionCents(priceCents, coachTier);
  return {
    priceCents,
    playerFeeCents,
    stripeFeeCents: totalCents - beforeStripe,
    totalCents,
    coachCommissionCents: commission,
    coachPayoutCents: priceCents - commission,
    applicationFeeCents: totalCents - (priceCents - commission),
  };
}
