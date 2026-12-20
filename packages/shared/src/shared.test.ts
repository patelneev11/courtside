import { describe, expect, it } from "vitest";
import {
  availabilitySlotSchema,
  coachProfileSchema,
  coachClassSchema,
  coachCommissionCents,
  COACH_TIERS,
} from "./index";

describe("coach tiers (spec II.C)", () => {
  it("Starter: free, 10% commission, 5 reviews, 3 tutorials of 5 min, 25 SMS", () => {
    const t = COACH_TIERS.starter;
    expect([t.monthlyPriceCents, t.commissionBps, t.videoReviewsPerMonth]).toEqual([0, 1000, 5]);
    expect([t.tutorialVideos, t.tutorialMaxSeconds, t.smsPerMonth]).toEqual([3, 300, 25]);
  });

  it("Tour Pro: $29.99/mo or $299/yr, 0% commission, unlimited", () => {
    const t = COACH_TIERS.tourPro;
    expect([t.monthlyPriceCents, t.annualPriceCents, t.commissionBps]).toEqual([2999, 29900, 0]);
    expect([t.videoReviewsPerMonth, t.tutorialVideos, t.smsPerMonth]).toEqual([null, null, null]);
  });

  it("commission rounds to the nearest cent", () => {
    expect(coachCommissionCents(8000, "starter")).toBe(800);
    expect(coachCommissionCents(4995, "starter")).toBe(500); // 499.5 -> 500
    expect(coachCommissionCents(8000, "tourPro")).toBe(0);
  });

  it("commission rejects bad amounts", () => {
    expect(() => coachCommissionCents(-1, "starter")).toThrow();
    expect(() => coachCommissionCents(10.5, "starter")).toThrow();
  });
});

const validClass = {
  name: "Tuesday Cardio Clinic",
  description: "",
  location: "Court 3",
  daysOfWeek: [2],
  startTime: "18:00",
  durationMinutes: 90,
  startsOn: "2027-01-05",
  endsOn: null,
  playerCap: 8,
  pricePerSessionCents: 3500,
};

describe("class schema", () => {
  it("accepts a valid recurring clinic", () => {
    expect(coachClassSchema.safeParse(validClass).success).toBe(true);
  });

  it.each([
    ["duplicate days", { daysOfWeek: [2, 2] }],
    ["end before start", { endsOn: "2027-01-01" }],
    ["past midnight", { startTime: "23:00", durationMinutes: 90 }],
    ["zero cap", { playerCap: 0 }],
    ["bad time", { startTime: "6pm" }],
    ["fractional cents", { pricePerSessionCents: 35.5 }],
  ])("rejects %s", (_, patch) => {
    expect(coachClassSchema.safeParse({ ...validClass, ...patch }).success).toBe(false);
  });
});

describe("availability schema", () => {
  it("requires end after start", () => {
    expect(availabilitySlotSchema.safeParse({ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }).success).toBe(true);
    expect(availabilitySlotSchema.safeParse({ dayOfWeek: 1, startTime: "12:00", endTime: "12:00" }).success).toBe(false);
  });
});

describe("coach profile schema", () => {
  const profile = {
    displayName: "Sam Rivera",
    city: "Arlington Heights, IL",
    timezone: "America/Chicago",
    bio: "",
    playingBackground: "",
    hourlyRateCents: 8000,
    certifications: [{ body: "USPTA", detail: "Elite" }],
  };
  it("accepts a valid profile", () => {
    expect(coachProfileSchema.safeParse(profile).success).toBe(true);
  });
  it("rejects an unknown timezone and unknown certification bodies", () => {
    expect(coachProfileSchema.safeParse({ ...profile, timezone: "Chicago" }).success).toBe(false);
    expect(coachProfileSchema.safeParse({ ...profile, certifications: [{ body: "ITF", detail: "" }] }).success).toBe(false);
  });
});
