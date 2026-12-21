import { z } from "zod";
import { minutesOf } from "./schemas";

export const dominantHands = ["right", "left"] as const;
export const backhandStyles = ["one-handed", "two-handed"] as const;
export const surfaces = ["hard", "clay", "grass", "indoor"] as const;

const isTimezone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Player Card & Skill Rating (Profile tab). */
export const playerProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  // UTR runs 1.00–16.50. Optional: new players may not have one.
  utr: z.number().min(1).max(16.5).multipleOf(0.01).nullable(),
  dominantHand: z.enum(dominantHands),
  backhand: z.enum(backhandStyles),
  preferredSurface: z.enum(surfaces),
  homeLocation: z.string().trim().min(2).max(160),
  radiusMiles: z.number().int().min(1).max(100),
  timezone: z.string().refine(isTimezone, "Use a timezone like America/Chicago"),
});
export type PlayerProfileInput = z.infer<typeof playerProfileSchema>;

/** One racket in the Virtual Tennis Bag. */
export const bagRacketSchema = z.object({
  racket: z.string().trim().min(1).max(120),
  strings: z.string().trim().max(120),
  mainsLbs: z.number().int().min(30).max(80).nullable(),
  crossesLbs: z.number().int().min(30).max(80).nullable(),
  strungOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});
export type BagRacketInput = z.infer<typeof bagRacketSchema>;

export const workoutDayOptions = [3, 5, 7] as const;

/** Dynamic Workout Logs: equipment as text, a photo, or the name of the local gym. */
export const workoutRequestSchema = z.object({
  days: z.union([z.literal(3), z.literal(5), z.literal(7)]),
  equipment: z.string().trim().max(1000),
  gymName: z.string().trim().max(160),
});

/** Personalized Drill Generator. */
export const drillRequestSchema = z.object({
  focus: z.string().trim().min(3).max(500),
});

export interface TimeSlot {
  startTime: string; // "HH:MM"
  endTime: string;
}

/** Lesson start times (every 30 min) that fit `durationMinutes` inside one of the slots. */
export function lessonStartTimes(slots: TimeSlot[], durationMinutes: number): string[] {
  const out = new Set<number>();
  for (const s of slots) {
    for (let t = minutesOf(s.startTime); t + durationMinutes <= minutesOf(s.endTime); t += 30) out.add(t);
  }
  return [...out]
    .sort((a, b) => a - b)
    .map((t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`);
}
