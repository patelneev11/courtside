import { describe, expect, it } from "vitest";
import { addDays, lessonStartTimes, playerProfileSchema, quoteBooking, zonedTimeToUtc } from "./index";

describe("quoteBooking", () => {
  it("Qualis player, Starter coach: 8% player fee, 10% coach commission, Stripe grossed up", () => {
    const q = quoteBooking(10_000, "qualis", "starter");
    expect(q.playerFeeCents).toBe(800);
    expect(q.coachCommissionCents).toBe(1000);
    expect(q.coachPayoutCents).toBe(9000);
    // After Stripe takes 2.9% + 30¢ of the total, price + player fee must remain.
    const stripeTakes = Math.round(q.totalCents * 0.029) + 30;
    expect(q.totalCents - stripeTakes).toBeGreaterThanOrEqual(10_800);
    expect(q.totalCents - stripeTakes).toBeLessThanOrEqual(10_801);
    expect(q.applicationFeeCents).toBe(q.totalCents - 9000);
  });

  it("Grand Slam player, Tour Pro coach: no platform fees, Stripe only", () => {
    const q = quoteBooking(5_000, "grandSlam", "tourPro");
    expect(q.playerFeeCents).toBe(0);
    expect(q.coachCommissionCents).toBe(0);
    expect(q.totalCents).toBe(Math.ceil(((5_000 + 30) * 10_000) / 9_710));
  });

  it("Masters is 1.5%", () => {
    expect(quoteBooking(10_000, "masters", "tourPro").playerFeeCents).toBe(150);
  });

  it("free sessions cost nothing", () => {
    expect(quoteBooking(0, "qualis", "starter").totalCents).toBe(0);
  });
});

describe("zonedTimeToUtc", () => {
  it("handles Chicago standard and daylight time", () => {
    expect(zonedTimeToUtc("2027-01-15", "18:30", "America/Chicago").toISOString()).toBe("2027-01-16T00:30:00.000Z");
    expect(zonedTimeToUtc("2027-07-15", "18:30", "America/Chicago").toISOString()).toBe("2027-07-15T23:30:00.000Z");
  });
  it("addDays crosses months", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
  });
});

describe("lessonStartTimes", () => {
  it("fits 60-minute lessons in 30-minute steps", () => {
    expect(lessonStartTimes([{ startTime: "09:00", endTime: "11:00" }], 60)).toEqual(["09:00", "09:30", "10:00"]);
  });
});

describe("playerProfileSchema", () => {
  const base = {
    displayName: "Sam",
    utr: 6.25,
    dominantHand: "right",
    backhand: "two-handed",
    preferredSurface: "hard",
    homeLocation: "Arlington Heights, IL",
    radiusMiles: 15,
    timezone: "America/Chicago",
  };
  it("accepts a valid card and a missing UTR", () => {
    expect(playerProfileSchema.safeParse(base).success).toBe(true);
    expect(playerProfileSchema.safeParse({ ...base, utr: null }).success).toBe(true);
  });
  it("rejects UTR outside 1–16.5", () => {
    expect(playerProfileSchema.safeParse({ ...base, utr: 17 }).success).toBe(false);
  });
});
