// Player pricing, from the spec (Player pricing table). Money is integer cents.

export type PlayerTierId = "qualis" | "masters" | "grandSlam";

export interface PlayerTier {
  id: PlayerTierId;
  name: string;
  monthlyPriceCents: number;
  annualPriceCents: number | null;
  freeTrialDays: number;
  /** Courtside's fee on each booking, in basis points (100 = 1%). Stripe fees are separate. */
  platformFeeBps: number;
  /** null = no monthly cap. */
  aiAnalysesPerMonth: number | null;
  weatherAlerts: boolean;
  /** Texts to the AI Coach per month. 0 = none, null = unlimited. */
  aiCoachSmsPerMonth: number | null;
  mmsVideoReviews: boolean;
  calendarSync: boolean;
  priorityAccess: boolean;
}

export const PLAYER_TIERS: Record<PlayerTierId, PlayerTier> = {
  qualis: {
    id: "qualis",
    name: "Qualis",
    monthlyPriceCents: 0,
    annualPriceCents: null,
    freeTrialDays: 0,
    platformFeeBps: 800,
    aiAnalysesPerMonth: 3,
    weatherAlerts: false,
    aiCoachSmsPerMonth: 0,
    mmsVideoReviews: false,
    calendarSync: false,
    priorityAccess: false,
  },
  masters: {
    id: "masters",
    name: "Masters",
    monthlyPriceCents: 999,
    annualPriceCents: 7999,
    freeTrialDays: 0,
    platformFeeBps: 150,
    // The spec gives no number for Masters ("expanded AI toolkit"). Open question for the user.
    aiAnalysesPerMonth: null,
    weatherAlerts: true,
    aiCoachSmsPerMonth: 25,
    mmsVideoReviews: false,
    calendarSync: false,
    priorityAccess: false,
  },
  grandSlam: {
    id: "grandSlam",
    name: "Grand Slam",
    monthlyPriceCents: 1999,
    annualPriceCents: 14999,
    freeTrialDays: 30,
    platformFeeBps: 0,
    aiAnalysesPerMonth: null,
    weatherAlerts: true,
    aiCoachSmsPerMonth: null,
    mmsVideoReviews: true,
    calendarSync: true,
    priorityAccess: true,
  },
};

export const PLAYER_TIER_ORDER: PlayerTierId[] = ["qualis", "masters", "grandSlam"];
