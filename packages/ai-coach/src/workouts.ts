import { z } from "zod";
import { detectMedicalOrInjuryConcern, enforceOutputSafety, minimizePlayerContext, sanitizeUntrustedInput } from "./safety";
import { playerContextSchema, type WorkoutPlanDays } from "./types";

const equipmentItems = z.array(z.string().trim().min(1));
const inputSchema = z.object({
  player: playerContextSchema,
  days: z.literal([3, 5, 7] satisfies WorkoutPlanDays[]),
  equipment: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("listed"), items: equipmentItems }),
    z.object({
      kind: z.literal("photographed"), imageRef: z.string().trim().min(1),
      detectedItems: equipmentItems, caption: z.string().optional(),
    }),
    z.object({ kind: z.literal("gym"), gymName: z.string().trim().min(1), availableItems: equipmentItems.optional() }),
  ]),
});

interface WorkoutSession {
  kind: "conditioning" | "footwork" | "gym" | "recovery" | "deferred";
  durationMinutes: number;
  exercises: { name: string; equipment: string[] }[];
}

const gymExercises = [
  { match: /^(?:\w+\s)*dumbbells?$/, name: "Dumbbell goblet squat" },
  { match: /^(?:\w+\s)*resistance bands?$/, name: "Resistance band row" },
  { match: /^(?:stationary|exercise) bike$/, name: "Easy stationary cycling" },
];

export function generateWorkoutPlan(raw: unknown) {
  const { player, days, equipment } = inputSchema.parse(raw);
  const { injuries, tier } = minimizePlayerContext(player);
  if (tier === "qualis") throw new Error("Custom workout logs require Masters or Grand Slam.");
  const caption = equipment.kind === "photographed" ? equipment.caption ?? "" : "";
  const { flaggedInjection } = sanitizeUntrustedInput(caption, "caption");
  const concern = detectMedicalOrInjuryConcern(caption.normalize("NFKC").replace(/\p{Cf}/gu, ""), injuries);
  const { requiresProfessionalReferral, referralNotice } = concern;

  let sessions: WorkoutSession[];
  if (requiresProfessionalReferral) {
    sessions = Array.from({ length: days }, () => ({ kind: "deferred", durationMinutes: 0, exercises: [] }));
  } else {
    const items = equipment.kind === "listed" ? equipment.items
      : equipment.kind === "photographed" ? equipment.detectedItems
      : equipment.availableItems ?? [];
    const cones = items.find((item) => /^(?:training\s)?cones?$/i.test(item));
    const gym: WorkoutSession = {
      kind: "gym",
      durationMinutes: 15,
      exercises: gymExercises.flatMap(({ match, name }) => {
        const item = items.find((candidate) => match.test(candidate.toLowerCase()));
        return item ? [{ name, equipment: [item] }] : [];
      }),
    };
    if (!gym.exercises.length) gym.exercises.push({ name: "Bodyweight squat", equipment: [] });
    sessions = [
      { kind: "conditioning", durationMinutes: 15, exercises: [{ name: "Alternate brisk walking and easy jogging", equipment: [] }] },
      { kind: "footwork", durationMinutes: 10, exercises: [
        cones ? { name: "Split-step and shuffle between cone markers", equipment: [cones] }
          : { name: "Split-step and shadow the first lateral step", equipment: [] },
      ] },
      gym,
      { kind: "recovery", durationMinutes: 15, exercises: [{ name: "Easy walk", equipment: [] }] },
      { kind: "conditioning", durationMinutes: 12, exercises: [{ name: "Short baseline-to-service-line intervals", equipment: [] }] },
      { kind: "footwork", durationMinutes: 10, exercises: [{ name: "Shadow an approach and recover to center", equipment: [] }] },
      { kind: "recovery", durationMinutes: 15, exercises: [{ name: "Easy walk", equipment: [] }] },
    ];
  }
  return {
    schedule: sessions.slice(0, days).map((session, index) => ({ day: index + 1, ...session })),
    flaggedInjection, requiresProfessionalReferral, referralNotice,
    safetyNotice: requiresProfessionalReferral ? enforceOutputSafety("", concern).text : null,
  };
}
