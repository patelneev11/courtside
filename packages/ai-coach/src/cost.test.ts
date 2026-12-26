import { describe, expect, it } from "vitest";
import { DEFAULT_TIER_CAP_POLICY, InMemoryCostLedger, type AiCallCostRecord } from "./index";

const month = new Date("2026-01-15T00:00:00Z");
const record: AiCallCostRecord = {
  callId: "c1", playerId: "p1", tier: "qualis", feature: "clip_analysis", model: "test-model",
  inputTokens: 50, outputTokens: 25, costCents: 3, timestampIso: "2026-01-01T01:00:00+01:00",
};

describe("in-memory cost ledger", () => {
  it("isolates UTC months, players and features and starts at zero", () => {
    const ledger = new InMemoryCostLedger();
    expect(ledger.getMonthlySpendCents("p1", month)).toBe(0);
    ledger.logCall(record);
    ledger.logCall({ ...record, callId: "c2", timestampIso: "2026-02-01T00:00:00Z" });
    ledger.logCall({ ...record, callId: "c3", playerId: "p2" });
    expect(ledger.getMonthlySpendCents("p1", month)).toBe(3);
    expect(ledger.getMonthlyFeatureCount("p1", "clip_analysis", month)).toBe(1);
    expect(ledger.getMonthlyFeatureCount("p1", "drill_generator", month)).toBe(0);
  });

  it("enforces configured budget and feature checks before a call", () => {
    const ledger = new InMemoryCostLedger({
      ...DEFAULT_TIER_CAP_POLICY, qualis: { maxCostCents: 5, featureLimits: { clip_analysis: 1 } },
    });
    ledger.logCall(record);
    expect(ledger.checkTierCap("p1", "qualis", "drill_generator", 2, month)).toEqual({ allowed: true, remainingBudgetCents: 2 });
    expect(ledger.checkTierCap("p1", "qualis", "drill_generator", 3, month)).toMatchObject({ allowed: false, reason: "budget_exceeded" });
    expect(ledger.checkTierCap("p1", "qualis", "clip_analysis", 1, month)).toMatchObject({ allowed: false, reason: "feature_limit" });
  });

  it("enforces existing SMS, MMS and shared Qualis analysis caps", () => {
    const ledger = new InMemoryCostLedger();
    expect(ledger.checkTierCap("p1", "qualis", "sms_chat", 0, month).allowed).toBe(false);
    expect(ledger.checkTierCap("p1", "masters", "mms_video_review", 0, month).allowed).toBe(false);
    expect(ledger.checkTierCap("p1", "grandSlam", "mms_video_review", 0, month).allowed).toBe(true);
    for (let i = 0; i < 25; i++) {
      expect(ledger.checkTierCap("p1", "masters", "sms_chat", 0, month).allowed).toBe(true);
      ledger.logCall({ ...record, callId: `sms-${i}`, tier: "masters", feature: "sms_chat" });
    }
    expect(ledger.checkTierCap("p1", "masters", "sms_chat", 0, month).allowed).toBe(false);
    ledger.logCall(record);
    ledger.logCall({ ...record, callId: "c2", feature: "in_app_chat" });
    ledger.logCall({ ...record, callId: "c3", feature: "workout_log" });
    expect(ledger.checkTierCap("p1", "qualis", "gear_matching", 0, month)).toMatchObject({ allowed: false, reason: "analysis_limit" });
    expect(ledger.checkTierCap("p1", "masters", "gear_matching", 0, month).allowed).toBe(true);
  });

  it("rejects duplicate, non-integer and invalid-time records", () => {
    const ledger = new InMemoryCostLedger();
    ledger.logCall(record);
    expect(() => ledger.logCall(record)).toThrow("AI call already logged");
    expect(() => ledger.logCall({ ...record, callId: "c2", costCents: 1.5 })).toThrow();
    expect(() => ledger.logCall({ ...record, callId: "c2", timestampIso: "" })).toThrow();
    expect(() => ledger.checkTierCap("p1", "qualis", "in_app_chat", -1, month)).toThrow();
    expect(ledger.getMonthlySpendCents("p1", month)).toBe(3);
  });
});
