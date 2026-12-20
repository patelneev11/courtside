// Coach pricing, from the spec (II.C). Money is integer cents.

export type CoachTierId = "starter" | "tourPro";

export interface CoachTier {
  id: CoachTierId;
  name: string;
  monthlyPriceCents: number;
  annualPriceCents: number | null;
  /** Platform commission on each booked lesson or class, in basis points (100 = 1%). */
  commissionBps: number;
  /** null = unlimited */
  videoReviewsPerMonth: number | null;
  /** null = unlimited */
  tutorialVideos: number | null;
  /** null = no limit */
  tutorialMaxSeconds: number | null;
  /** null = unlimited */
  smsPerMonth: number | null;
  automatedBlasts: boolean;
  prioritySearchPlacement: boolean;
}

export const COACH_TIERS: Record<CoachTierId, CoachTier> = {
  starter: {
    id: "starter",
    name: "Starter Coach",
    monthlyPriceCents: 0,
    annualPriceCents: null,
    commissionBps: 1000,
    videoReviewsPerMonth: 5,
    tutorialVideos: 3,
    tutorialMaxSeconds: 5 * 60,
    smsPerMonth: 25,
    automatedBlasts: false,
    prioritySearchPlacement: false,
  },
  tourPro: {
    id: "tourPro",
    name: "Tour Pro Coach",
    monthlyPriceCents: 2999,
    annualPriceCents: 29900,
    commissionBps: 0,
    videoReviewsPerMonth: null,
    tutorialVideos: null,
    tutorialMaxSeconds: null,
    smsPerMonth: null,
    automatedBlasts: true,
    prioritySearchPlacement: true,
  },
};

/** Courtside's commission on a coach booking, rounded to the nearest cent. Stripe fees are separate. */
export function coachCommissionCents(amountCents: number, tier: CoachTierId): number {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new Error("amountCents must be a non-negative integer");
  }
  return Math.round((amountCents * COACH_TIERS[tier].commissionBps) / 10_000);
}
