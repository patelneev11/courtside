import { z } from "zod";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const dayOfWeek = z.number().int().min(0).max(6); // 0 = Sunday

export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const isTimezone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const certificationBodies = ["USPTA", "PTR"] as const;

export const coachProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  city: z.string().trim().min(1).max(120),
  timezone: z.string().refine(isTimezone, "Use a timezone like America/Chicago"),
  bio: z.string().trim().max(2000),
  playingBackground: z.string().trim().max(2000),
  hourlyRateCents: z.number().int().positive().max(100_000_00),
  certifications: z
    .array(
      z.object({
        body: z.enum(certificationBodies),
        detail: z.string().trim().max(120),
      }),
    )
    .max(10),
});
export type CoachProfileInput = z.infer<typeof coachProfileSchema>;

export const coachClassSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000),
    location: z.string().trim().min(1).max(200),
    daysOfWeek: z.array(dayOfWeek).min(1).max(7),
    startTime: time,
    durationMinutes: z.number().int().min(15).max(480),
    startsOn: date,
    endsOn: date.nullable(),
    playerCap: z.number().int().min(1).max(100),
    pricePerSessionCents: z.number().int().min(0).max(100_000_00),
  })
  .refine((c) => new Set(c.daysOfWeek).size === c.daysOfWeek.length, {
    message: "Each day can only be picked once",
    path: ["daysOfWeek"],
  })
  .refine((c) => c.endsOn === null || c.endsOn >= c.startsOn, {
    message: "End date must be on or after the start date",
    path: ["endsOn"],
  })
  .refine((c) => minutesOf(c.startTime) + c.durationMinutes <= 24 * 60, {
    message: "Class must end by midnight",
    path: ["durationMinutes"],
  });
export type CoachClassInput = z.infer<typeof coachClassSchema>;

export const availabilitySlotSchema = z
  .object({
    dayOfWeek,
    startTime: time,
    endTime: time,
  })
  .refine((s) => minutesOf(s.endTime) > minutesOf(s.startTime), {
    message: "End time must be after start time",
    path: ["endTime"],
  });
export type AvailabilitySlotInput = z.infer<typeof availabilitySlotSchema>;
