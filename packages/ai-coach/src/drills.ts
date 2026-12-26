import { z } from "zod";
import { detectMedicalOrInjuryConcern, enforceOutputSafety, minimizePlayerContext, sanitizeUntrustedInput } from "./safety";
import { playerContextSchema, playstyleSchema, type Playstyle } from "./types";

const inputSchema = z.object({
  player: playerContextSchema,
  weaknesses: z.array(z.string().trim().min(1)),
  coachNotes: z.array(z.string()).default([]),
  playstyle: playstyleSchema.optional(),
  count: z.number().int().positive().default(3),
});

const drills = [
  {
    id: "serve-targets", name: "Serve to two targets", objective: "Build repeatable serve placement",
    match: /\bserv(?:e|es|ing)\b/i, durationMinutes: 10, targetWeakness: "Serve placement",
    steps: ["Pick a wide or T target in the service box.", "Alternate targets every five serves.", "Record how many land in the intended half."],
    courtZones: ["baseline", "service box"],
  },
  {
    id: "crosscourt-depth", name: "Crosscourt depth ladder", objective: "Hold depth without forcing winners",
    match: /\b(?:backhands?|forehands?|rall(?:y|ies)|consistency|depth)\b/i, durationMinutes: 12, targetWeakness: "Groundstroke depth and consistency",
    steps: ["Rally crosscourt at a comfortable pace.", "Aim past the service line.", "After five consecutive deep balls, switch diagonals."],
    courtZones: ["baseline", "crosscourt deep zone"],
  },
  {
    id: "first-volley", name: "Approach and first volley", objective: "Choose a target before moving forward",
    match: /\b(?:volley|volleys|net|approach|transition)\b/i, durationMinutes: 10, targetWeakness: "Net transition",
    steps: ["Start at the baseline with a short feed.", "Approach down the line.", "Split-step and volley the next feed into the open court."],
    courtZones: ["baseline", "service line", "net"],
  },
  {
    id: "recover-to-center", name: "Wide ball and recover", objective: "Improve positioning between shots",
    match: /\b(?:footwork|recover\w*|retriev\w*|position\w*|defen[cs]\w*)\b/i, durationMinutes: 8, targetWeakness: "Recovery positioning",
    steps: ["Have a partner alternate wide and central feeds.", "Play each wide ball crosscourt.", "Recover toward the middle and split-step before the next feed."],
    courtZones: ["baseline center", "singles sidelines"],
  },
  {
    id: "short-ball", name: "Short ball decision", objective: "Recognize and use an attackable ball",
    match: /\b(?:attack\w*|winners?|short balls?)\b/i, durationMinutes: 10, targetWeakness: "Shot selection on short balls",
    steps: ["Ask a partner to mix deep and short feeds.", "Rally crosscourt on the deep ball.", "On a short feed, step inside the baseline and pick a large open target."],
    courtZones: ["baseline", "midcourt"],
  },
];

const playstyleFocus = {
  "Aggressive Baseliner": "crosscourt-depth",
  "Defensive Baseliner": "short-ball",
  Counterpuncher: "short-ball",
  "All-Court": "first-volley",
  "Serve and Volley": "first-volley",
  "Big Server": "serve-targets",
} satisfies Record<Playstyle, string>;

export function generateDrills(raw: unknown) {
  const { player, weaknesses, coachNotes, playstyle, count } = inputSchema.parse(raw);
  const { injuries, tier } = minimizePlayerContext(player);
  if (tier === "qualis") throw new Error("Custom drills require Masters or Grand Slam.");
  const notes = coachNotes.map((note) => sanitizeUntrustedInput(note, "coach_note"));
  const flaggedInjection = notes.some((note) => note.flaggedInjection);
  const concern = detectMedicalOrInjuryConcern(
    [...weaknesses, ...coachNotes].join("\n").normalize("NFKC").replace(/\p{Cf}/gu, ""), injuries,
  );
  const { requiresProfessionalReferral, referralNotice } = concern;
  if (requiresProfessionalReferral) {
    return { drills: [], flaggedInjection, requiresProfessionalReferral, referralNotice, safetyNotice: enforceOutputSafety("", concern).text };
  }

  const focus = [...weaknesses, ...notes.filter((note) => !note.flaggedInjection).map((note) => note.sanitized)];
  const ranked = [...drills].sort((a, b) => {
    const score = (drill: (typeof drills)[number]) => focus.filter((item) => drill.match.test(item)).length * 2
      + Number(!!playstyle && drill.id === playstyleFocus[playstyle]);
    return score(b) - score(a);
  });
  return {
    drills: ranked.slice(0, count).map(({ match: _match, steps, courtZones, ...drill }) =>
      ({ ...drill, steps: [...steps], courtZones: [...courtZones] })),
    flaggedInjection, requiresProfessionalReferral, referralNotice, safetyNotice: null,
  };
}
