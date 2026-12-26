import { z } from "zod";
import { PLAYER_TIERS } from "../../shared/src/playerTiers";
import type { AiCoachFeature, PlayerTierId } from "./types";

export interface AiCallCostRecord {
  callId: string;
  playerId: string;
  tier: PlayerTierId;
  feature: AiCoachFeature;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
  timestampIso: string;
}

export type TierCapPolicy = Record<PlayerTierId, {
  maxCostCents: number | null;
  featureLimits?: Partial<Record<AiCoachFeature, number>>;
}>;

function defaultTierCap(tier: PlayerTierId): TierCapPolicy[PlayerTierId] {
  const { aiCoachSmsPerMonth, mmsVideoReviews } = PLAYER_TIERS[tier];
  return {
    maxCostCents: null,
    featureLimits: {
      ...(aiCoachSmsPerMonth === null ? {} : { sms_chat: aiCoachSmsPerMonth }),
      ...(mmsVideoReviews ? {} : { mms_video_review: 0 }),
    },
  };
}

export const DEFAULT_TIER_CAP_POLICY: TierCapPolicy = {
  qualis: defaultTierCap("qualis"),
  masters: defaultTierCap("masters"),
  grandSlam: defaultTierCap("grandSlam"),
};

export interface TierCapCheck {
  allowed: boolean;
  reason?: "budget_exceeded" | "feature_limit" | "analysis_limit";
  remainingBudgetCents: number | null;
}

export interface CostLedger {
  logCall(record: AiCallCostRecord): void;
  getMonthlySpendCents(playerId: string, at?: Date): number;
  getMonthlyFeatureCount(playerId: string, feature: AiCoachFeature, at?: Date): number;
  checkTierCap(
    playerId: string, tier: PlayerTierId, feature: AiCoachFeature, estimatedCostCents: number, at?: Date,
  ): TierCapCheck;
}

const countSchema = z.int().nonnegative();
const timestampSchema = z.iso.datetime({ offset: true });

export class InMemoryCostLedger implements CostLedger {
  private readonly calls = new Map<string, AiCallCostRecord>();

  constructor(private readonly policy: TierCapPolicy = DEFAULT_TIER_CAP_POLICY) {
    for (const { maxCostCents, featureLimits } of Object.values(policy)) {
      countSchema.nullable().parse(maxCostCents);
      for (const limit of Object.values(featureLimits ?? {})) countSchema.parse(limit);
    }
  }

  logCall(record: AiCallCostRecord): void {
    countSchema.parse(record.costCents);
    countSchema.parse(record.inputTokens);
    countSchema.parse(record.outputTokens);
    const timestampIso = new Date(timestampSchema.parse(record.timestampIso)).toISOString();
    if (this.calls.has(record.callId)) throw new Error("AI call already logged");
    this.calls.set(record.callId, { ...record, timestampIso });
  }

  private monthlyCalls(playerId: string, at: Date): AiCallCostRecord[] {
    const month = at.toISOString().slice(0, 7);
    return [...this.calls.values()].filter((call) => call.playerId === playerId && call.timestampIso.startsWith(month));
  }

  getMonthlySpendCents(playerId: string, at = new Date()): number {
    return this.monthlyCalls(playerId, at).reduce((total, call) => total + call.costCents, 0);
  }

  getMonthlyFeatureCount(playerId: string, feature: AiCoachFeature, at = new Date()): number {
    return this.monthlyCalls(playerId, at).filter((call) => call.feature === feature).length;
  }

  checkTierCap(
    playerId: string, tier: PlayerTierId, feature: AiCoachFeature, estimatedCostCents: number, at = new Date(),
  ): TierCapCheck {
    countSchema.parse(estimatedCostCents);
    const calls = this.monthlyCalls(playerId, at);
    const { maxCostCents, featureLimits } = this.policy[tier];
    const spent = calls.reduce((total, call) => total + call.costCents, 0);
    const remainingBudgetCents = maxCostCents === null ? null : Math.max(0, maxCostCents - spent);
    const featureLimit = Math.min(
      DEFAULT_TIER_CAP_POLICY[tier].featureLimits?.[feature] ?? Infinity,
      featureLimits?.[feature] ?? Infinity,
    );
    if (calls.filter((call) => call.feature === feature).length >= featureLimit) {
      return { allowed: false, reason: "feature_limit", remainingBudgetCents };
    }
    const analysisLimit = PLAYER_TIERS[tier].aiAnalysesPerMonth;
    if (analysisLimit !== null && isAnalysis(feature) && calls.filter((call) => isAnalysis(call.feature)).length >= analysisLimit) {
      return { allowed: false, reason: "analysis_limit", remainingBudgetCents };
    }
    if (maxCostCents !== null && (spent > maxCostCents || estimatedCostCents > maxCostCents - spent)) {
      return { allowed: false, reason: "budget_exceeded", remainingBudgetCents };
    }
    return { allowed: true, remainingBudgetCents };
  }
}

function isAnalysis(feature: AiCoachFeature): boolean {
  return feature !== "sms_chat" && feature !== "mms_video_review";
}
