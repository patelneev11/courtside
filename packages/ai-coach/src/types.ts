import { z } from "zod";
import { backhandStyles, dominantHands, surfaces } from "../../shared/src/playerSchemas";
import type { PlayerTierId } from "../../shared/src/playerTiers";

export type { PlayerTierId };

export const PLAYSTYLE_TYPES = [
  "Aggressive Baseliner",
  "Defensive Baseliner",
  "Counterpuncher",
  "All-Court",
  "Serve and Volley",
  "Big Server",
] as const;
export const playstyleSchema = z.enum(PLAYSTYLE_TYPES);
export type Playstyle = z.infer<typeof playstyleSchema>;

export type WorkoutPlanDays = 3 | 5 | 7;
export type AiCoachFeature =
  | "clip_analysis"
  | "playstyle_analysis"
  | "drill_generator"
  | "workout_log"
  | "gear_matching"
  | "in_app_chat"
  | "sms_chat"
  | "mms_video_review";
export type UntrustedInputSource = "chat" | "sms" | "caption" | "coach_note";

export const injuryContextSchema = z.object({
  area: z.string().trim().min(1).max(120),
});
export type InjuryContext = z.infer<typeof injuryContextSchema>;

export const playerContextSchema = z.object({
  playerId: z.string().trim().min(1),
  tier: z.enum(["qualis", "masters", "grandSlam"] satisfies PlayerTierId[]),
  utr: z.number().min(1).max(16.5).multipleOf(0.01).optional(),
  dominantHand: z.enum(dominantHands).optional(),
  backhandStyle: z.enum(backhandStyles).optional(),
  preferredSurface: z.enum(surfaces).optional(),
  injuries: z.array(injuryContextSchema).default([]),
  rackets: z.array(z.object({
    racket: z.string().trim().min(1).max(120),
    strings: z.string().trim().max(120),
    mainsLbs: z.number().int().min(30).max(80).nullable(),
    crossesLbs: z.number().int().min(30).max(80).nullable(),
  })).optional(),
});
export type PlayerContext = z.infer<typeof playerContextSchema>;
